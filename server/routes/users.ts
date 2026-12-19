import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/store.ts';
import {
  isSafeMediaUrl,
  optionalAuth,
  requireAuth,
  sanitizePublicUser,
  sanitizeSelfUser,
} from '../middleware/auth.ts';
import { createNotification, enrichUser, safeCsvSkills } from '../services/helpers.ts';
import { getOnlineUserIds } from '../socket.ts';

export const usersRouter = Router();

usersRouter.get('/me/saved', requireAuth, async (req, res) => {
  const saved = await db.savedItems.find((s) => s.userId === req.user!.id);
  saved.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const posts = await db.posts.all();
  const users = await db.users.all();
  const postMap = new Map(posts.map((p) => [p.id, p]));
  const userMap = new Map(users.map((u) => [u.id, u]));

  const savedPosts = saved
    .filter((s) => s.itemType === 'post' || s.itemType === 'ad')
    .map((s) => {
      const p = postMap.get(s.itemId);
      if (!p) return null;
      const author = userMap.get(p.authorId);
      return {
        savedId: s.id,
        itemType: s.itemType,
        savedAt: s.createdAt,
        post: {
          ...p,
          author: author ? sanitizePublicUser(author, req.user!.id) : null,
          savedByMe: true,
        },
      };
    })
    .filter(Boolean);

  const savedSkills = saved
    .filter((s) => s.itemType === 'skill')
    .map((s) => ({ savedId: s.id, skill: s.label || s.itemId, savedAt: s.createdAt }));

  res.json({ savedPosts, savedSkills });
});

usersRouter.post('/me/saved-skills', requireAuth, async (req, res) => {
  const skill = String(req.body?.skill || '').trim().slice(0, 60);
  if (!skill) return res.status(400).json({ error: 'Enter a skill name.' });
  const key = skill.toLowerCase();
  const existing = await db.savedItems.findOne(
    (s) => s.userId === req.user!.id && s.itemType === 'skill' && s.itemId === key
  );
  if (existing) {
    await db.savedItems.deleteById(existing.id);
    return res.json({ saved: false });
  }
  const item = await db.savedItems.insert(
    { userId: req.user!.id, itemType: 'skill', itemId: key, label: skill },
    'sav'
  );
  res.status(201).json({ saved: true, item });
});

usersRouter.get('/me/blocks', requireAuth, async (req, res) => {
  const blocks = await db.blocks.find((b) => b.blockerId === req.user!.id);
  const users = await db.users.all();
  const map = new Map(users.map((u) => [u.id, u]));
  res.json({
    blocked: blocks
      .map((b) => ({
        id: b.id,
        createdAt: b.createdAt,
        user: map.get(b.blockedId) ? sanitizePublicUser(map.get(b.blockedId)!, req.user!.id) : null,
      }))
      .filter((x) => x.user),
  });
});

usersRouter.get('/me/notifications', requireAuth, async (req, res) => {
  const list = await db.notifications.find((n) => n.userId === req.user!.id);
  list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ notifications: list.slice(0, 80) });
});

usersRouter.post('/me/notifications/read-all', requireAuth, async (req, res) => {
  const unread = await db.notifications.find((n) => n.userId === req.user!.id && !n.read);
  for (const n of unread) {
    await db.notifications.updateById(n.id, { read: true });
  }
  res.json({ ok: true });
});

usersRouter.post('/me/notifications/:id/read', requireAuth, async (req, res) => {
  const notif = await db.notifications.findById(req.params.id);
  if (!notif || notif.userId !== req.user!.id) {
    return res.status(404).json({ error: 'Notification not found.' });
  }
  await db.notifications.updateById(notif.id, { read: true });
  res.json({ ok: true });
});

usersRouter.patch('/me', requireAuth, async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    bio: z.string().trim().max(300).optional(),
    avatarUrl: z.string().trim().max(500).optional(),
    phone: z.string().trim().max(25).optional(),
    college: z.string().trim().max(120).optional(),
    branch: z.string().trim().max(80).optional(),
    year: z.string().trim().max(40).optional(),
    skillsOffered: z.union([z.array(z.string()), z.string()]).optional(),
    skillsWanted: z.union([z.array(z.string()), z.string()]).optional(),
    availableToTeach: z.boolean().optional(),
    privacy: z
      .object({
        showCollege: z.boolean(),
        showBranchYear: z.boolean(),
        allowMessagesFrom: z.enum(['everyone', 'followers', 'requests']),
        showOnlineStatus: z.boolean(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update.' });
  }
  const d = parsed.data;
  if (d.avatarUrl && !isSafeMediaUrl(d.avatarUrl)) {
    return res.status(400).json({ error: 'Invalid avatar URL.' });
  }

  const updated = await db.users.updateById(req.user!.id, {
    ...(d.name !== undefined ? { name: d.name } : {}),
    ...(d.bio !== undefined ? { bio: d.bio } : {}),
    ...(d.avatarUrl !== undefined ? { avatarUrl: d.avatarUrl } : {}),
    ...(d.phone !== undefined ? { phone: d.phone } : {}),
    ...(d.college !== undefined ? { college: d.college } : {}),
    ...(d.branch !== undefined ? { branch: d.branch } : {}),
    ...(d.year !== undefined ? { year: d.year } : {}),
    ...(d.skillsOffered !== undefined ? { skillsOffered: safeCsvSkills(d.skillsOffered) } : {}),
    ...(d.skillsWanted !== undefined ? { skillsWanted: safeCsvSkills(d.skillsWanted) } : {}),
    ...(d.availableToTeach !== undefined ? { availableToTeach: d.availableToTeach } : {}),
    ...(d.privacy !== undefined ? { privacy: d.privacy } : {}),
  });

  res.json({ user: sanitizeSelfUser(updated!) });
});

usersRouter.get('/announcements', async (_req, res) => {
  const list = await db.announcements.all();
  list.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  res.json({ announcements: list.slice(0, 10) });
});

usersRouter.get('/learning-requests', optionalAuth, async (req, res) => {
  const list = await db.learningRequests.all();
  list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const users = await db.users.all();
  const map = new Map(users.map((u) => [u.id, u]));
  res.json({
    requests: list.map((r) => ({
      ...r,
      requester: map.get(r.requesterId) ? sanitizePublicUser(map.get(r.requesterId)!, req.user?.id) : null,
      teacher: r.teacherId && map.get(r.teacherId) ? sanitizePublicUser(map.get(r.teacherId)!, req.user?.id) : null,
    })),
  });
});

usersRouter.post('/learning-requests', requireAuth, async (req, res) => {
  const schema = z.object({
    teacherId: z.string().trim().optional(),
    skill: z.string().trim().min(2).max(80),
    category: z.string().trim().min(2).max(40),
    level: z.enum(['Beginner', 'Intermediate', 'Advanced', 'All Levels']).default('Beginner'),
    message: z.string().trim().min(5).max(500),
    preferredTime: z.string().trim().max(120).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request fields.' });
  }
  const created = await db.learningRequests.insert(
    {
      requesterId: req.user!.id,
      teacherId: parsed.data.teacherId || '',
      skill: parsed.data.skill,
      category: parsed.data.category.toLowerCase(),
      level: parsed.data.level,
      message: parsed.data.message,
      preferredTime: parsed.data.preferredTime || '',
      status: 'open',
    },
    'req'
  );
  if (parsed.data.teacherId && parsed.data.teacherId !== req.user!.id) {
    await createNotification({
      userId: parsed.data.teacherId,
      actorId: req.user!.id,
      type: 'learning_request',
      title: `New learning request for ${parsed.data.skill}`,
      body: `${req.user!.name}: ${parsed.data.message.slice(0, 100)}`,
      linkType: 'requests',
      linkId: created.id,
    });
  }
  res.status(201).json({ request: { ...created, requester: sanitizePublicUser(req.user!, req.user!.id) } });
});

usersRouter.patch('/learning-requests/:id', requireAuth, async (req, res) => {
  const reqItem = await db.learningRequests.findById(req.params.id);
  if (!reqItem) return res.status(404).json({ error: 'Learning request not found.' });
  const status = String(req.body?.status || '');
  if (!['accepted', 'completed', 'declined'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }
  const isOwner = reqItem.requesterId === req.user!.id || reqItem.teacherId === req.user!.id;
  if (!isOwner && status !== 'accepted' && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized to update this request.' });
  }
  const updated = await db.learningRequests.updateById(reqItem.id, {
    status: status as 'accepted' | 'completed' | 'declined',
    teacherId: reqItem.teacherId || (status === 'accepted' ? req.user!.id : ''),
  });
  res.json({ request: updated });
});

usersRouter.post('/reports', requireAuth, async (req, res) => {
  const schema = z.object({
    targetType: z.enum(['user', 'post', 'comment', 'live', 'message']),
    targetId: z.string().trim().min(1).max(100),
    reason: z.string().trim().min(3).max(100),
    details: z.string().trim().max(600).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Provide a reason for this report.' });
  }
  const report = await db.reports.insert(
    {
      reporterId: req.user!.id,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      reason: parsed.data.reason,
      details: parsed.data.details || '',
      status: 'open',
    },
    'rpt'
  );
  res.status(201).json({ report });
});

usersRouter.get('/me/appeals', requireAuth, async (req, res) => {
  const appeals = await db.appeals.find((a) => a.userId === req.user!.id);
  appeals.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ appeals });
});

usersRouter.post('/appeals', requireAuth, async (req, res) => {
  const schema = z.object({
    sessionId: z.string().trim().optional(),
    type: z.enum(['suspension_appeal', 'technical_failure']),
    reason: z.string().trim().min(10).max(800),
    evidenceUrl: z.string().trim().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Explain your appeal in at least 10 characters.' });
  }
  if (parsed.data.evidenceUrl && !isSafeMediaUrl(parsed.data.evidenceUrl)) {
    return res.status(400).json({ error: 'Invalid evidence URL.' });
  }
  const appeal = await db.appeals.insert(
    {
      userId: req.user!.id,
      sessionId: parsed.data.sessionId || '',
      type: parsed.data.type,
      reason: parsed.data.reason,
      evidenceUrl: parsed.data.evidenceUrl || '',
      status: 'pending',
    },
    'apl'
  );

  if (parsed.data.type === 'technical_failure' && parsed.data.sessionId) {
    await db.liveSessions.updateById(parsed.data.sessionId, {
      technicalFailureRequested: true,
      technicalFailureReason: parsed.data.reason,
      technicalFailureStatus: 'pending',
    });
  }
  res.status(201).json({ appeal });
});

usersRouter.get('/:idOrUsername', optionalAuth, async (req, res) => {
  const key = req.params.idOrUsername.toLowerCase();
  const user = await db.users.findOne(
    (u) => u.id === req.params.idOrUsername || u.username.toLowerCase() === key
  );
  if (!user || user.accountDisabled) {
    return res.status(404).json({ error: 'Student profile not found.' });
  }
  const onlineSet = getOnlineUserIds();
  const [profile, posts, liveSessions, reviews, users, isBlockedByMe] = await Promise.all([
    enrichUser(user, req.user?.id, onlineSet),
    db.posts.find((p) => p.authorId === user.id && p.type === 'skill' && !p.hidden),
    db.liveSessions.find((s) => s.hostId === user.id && s.status !== 'cancelled'),
    db.reviews.find((r) => r.targetUserId === user.id),
    db.users.all(),
    req.user ? db.blocks.findOne((b) => b.blockerId === req.user!.id && b.blockedId === user.id) : Promise.resolve(null),
  ]);
  const userMap = new Map(users.map((u) => [u.id, u]));
  posts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  liveSessions.sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime());
  reviews.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  res.json({
    profile,
    isBlockedByMe: Boolean(isBlockedByMe),
    posts: posts.map((p) => ({ ...p, author: profile })),
    liveSessions: liveSessions.map((s) => ({ ...s, host: profile })),
    reviews: reviews.map((r) => ({
      ...r,
      reviewer: userMap.get(r.reviewerId) ? sanitizePublicUser(userMap.get(r.reviewerId)!, req.user?.id) : null,
    })),
  });
});

usersRouter.post('/:id/follow', requireAuth, async (req, res) => {
  const target = await db.users.findById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  if (target.id === req.user!.id) return res.status(400).json({ error: 'You cannot follow yourself.' });

  const existing = await db.follows.findOne(
    (f) => f.followerId === req.user!.id && f.followingId === target.id
  );
  if (existing) {
    await db.follows.deleteById(existing.id);
    const followersCount = await db.follows.count((f) => f.followingId === target.id);
    return res.json({ following: false, followersCount });
  }
  await db.follows.insert(
    { followerId: req.user!.id, followingId: target.id },
    'flw'
  );
  await createNotification({
    userId: target.id,
    actorId: req.user!.id,
    type: 'follow',
    title: `${req.user!.name} started following you`,
    body: `@${req.user!.username}`,
    linkType: 'profile',
    linkId: req.user!.id,
  });
  const followersCount = await db.follows.count((f) => f.followingId === target.id);
  res.json({ following: true, followersCount });
});

usersRouter.post('/:id/reviews', requireAuth, async (req, res) => {
  const target = await db.users.findById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  if (target.id === req.user!.id) return res.status(400).json({ error: 'You cannot review yourself.' });

  const schema = z.object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().min(5).max(500),
    sessionId: z.string().trim().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Provide a 1–5 rating and brief review.' });
  }

  const review = await db.reviews.insert(
    {
      reviewerId: req.user!.id,
      targetUserId: target.id,
      sessionId: parsed.data.sessionId || '',
      rating: parsed.data.rating,
      comment: parsed.data.comment,
    },
    'rev'
  );
  await createNotification({
    userId: target.id,
    actorId: req.user!.id,
    type: 'review',
    title: `New ${parsed.data.rating}-star review from ${req.user!.name}`,
    body: parsed.data.comment.slice(0, 120),
    linkType: 'profile',
    linkId: target.id,
  });

  res.status(201).json({
    review: { ...review, reviewer: sanitizePublicUser(req.user!, req.user!.id) },
  });
});

usersRouter.post('/:id/block', requireAuth, async (req, res) => {
  const target = await db.users.findById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  if (target.id === req.user!.id) return res.status(400).json({ error: 'You cannot block yourself.' });

  const existing = await db.blocks.findOne(
    (b) => b.blockerId === req.user!.id && b.blockedId === target.id
  );
  if (existing) {
    await db.blocks.deleteById(existing.id);
    return res.json({ blocked: false });
  }
  await db.blocks.insert(
    { blockerId: req.user!.id, blockedId: target.id },
    'blk'
  );
  res.json({ blocked: true });
});
