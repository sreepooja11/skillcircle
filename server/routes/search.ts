import { Router } from 'express';
import { db } from '../db/store.ts';
import { optionalAuth, sanitizePublicUser } from '../middleware/auth.ts';
import { enrichUser, getBlockedUserIds } from '../services/helpers.ts';
import { getOnlineUserIds } from '../socket.ts';

export const searchRouter = Router();

searchRouter.get('/', optionalAuth, async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.toLowerCase() : '';
  const level = typeof req.query.level === 'string' ? req.query.level : '';
  const liveNow = req.query.liveNow === 'true';
  const upcoming = req.query.upcoming === 'true';
  const availableTeachers = req.query.availableTeachers === 'true';

  const onlineSet = getOnlineUserIds();
  const blocked = req.user ? await getBlockedUserIds(req.user.id) : new Set<string>();

  const [allUsers, allPosts, allSessions] = await Promise.all([
    db.users.find((u) => !u.accountDisabled && u.role !== 'admin' && !blocked.has(u.id)),
    db.posts.find((p) => !p.hidden && p.type === 'skill' && !blocked.has(p.authorId)),
    db.liveSessions.find((s) => s.status !== 'cancelled' && !blocked.has(s.hostId)),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));

  // People results
  const matchedUsersRaw = allUsers.filter((u) => {
    if (availableTeachers && !u.availableToTeach) return false;
    if (category && category !== 'all') {
      const hasPostInCat = allPosts.some(
        (p) => p.authorId === u.id && p.category.toLowerCase() === category
      );
      const hasSkillText = [...(u.skillsOffered || []), ...(u.skillsWanted || [])]
        .join(' ')
        .toLowerCase()
        .includes(category);
      if (!hasPostInCat && !hasSkillText) return false;
    }
    if (q) {
      const hay = [
        u.name,
        u.username,
        u.bio,
        u.privacy?.showCollege ? u.college || '' : '',
        u.privacy?.showBranchYear ? u.branch || '' : '',
        ...(u.skillsOffered || []),
        ...(u.skillsWanted || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const people = await Promise.all(
    matchedUsersRaw.slice(0, 30).map((u) => enrichUser(u, req.user?.id, onlineSet))
  );

  // Posts results
  const matchedPosts = allPosts
    .filter((p) => {
      if (category && category !== 'all' && p.category.toLowerCase() !== category) return false;
      if (level && level !== 'all' && p.level !== level) return false;
      if (availableTeachers) {
        const author = userMap.get(p.authorId);
        if (!author?.availableToTeach) return false;
      }
      if (q) {
        const hay = [p.title, p.description, p.category, ...p.teachSkills, ...p.learnSkills]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 30)
    .map((p) => ({
      ...p,
      author: userMap.get(p.authorId) ? sanitizePublicUser(userMap.get(p.authorId)!, req.user?.id) : null,
    }));

  // Live & Upcoming results
  const matchedSessions = allSessions
    .filter((s) => {
      if (liveNow && s.status !== 'live') return false;
      if (upcoming && s.status !== 'scheduled') return false;
      if (!liveNow && !upcoming && s.status !== 'live' && s.status !== 'scheduled' && s.status !== 'ended') {
        return false;
      }
      if (category && category !== 'all' && s.category.toLowerCase() !== category) return false;
      if (level && level !== 'all' && s.level !== level) return false;
      if (q) {
        const host = userMap.get(s.hostId);
        const hay = [s.title, s.description, s.category, host?.name || '', host?.username || '']
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.status === 'live' && b.status !== 'live') return -1;
      if (a.status !== 'live' && b.status === 'live') return 1;
      return new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime();
    })
    .slice(0, 30)
    .map((s) => ({
      ...s,
      host: userMap.get(s.hostId) ? sanitizePublicUser(userMap.get(s.hostId)!, req.user?.id) : null,
    }));

  res.json({
    people,
    posts: matchedPosts,
    liveSessions: matchedSessions,
  });
});
