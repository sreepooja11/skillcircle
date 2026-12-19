import { Router } from 'express';
import { z } from 'zod';
import { db, getDbMode } from '../db/store.ts';
import { getServiceStatus } from '../config.ts';
import { requireAdmin, sanitizePublicUser } from '../middleware/auth.ts';
import { applyVerifiedMissedSession, createNotification } from '../services/helpers.ts';
import { emitGlobal } from '../socket.ts';

export const adminRouter = Router();

adminRouter.use(requireAdmin);

adminRouter.get('/overview', async (_req, res) => {
  const [
    usersCount,
    postsCount,
    adsCount,
    liveNowCount,
    scheduledCount,
    openReports,
    pendingAppeals,
    suspendedHosts,
    missedSessions,
  ] = await Promise.all([
    db.users.count((u) => !u.accountDisabled),
    db.posts.count((p) => p.type === 'skill' && !p.hidden),
    db.posts.count((p) => p.type === 'ad' && !p.hidden),
    db.liveSessions.count((s) => s.status === 'live'),
    db.liveSessions.count((s) => s.status === 'scheduled'),
    db.reports.count((r) => r.status === 'open' || r.status === 'reviewing'),
    db.appeals.count((a) => a.status === 'pending'),
    db.users.count((u) => u.liveSuspended),
    db.liveSessions.count((s) => s.status === 'missed'),
  ]);

  res.json({
    stats: {
      usersCount,
      postsCount,
      adsCount,
      liveNowCount,
      scheduledCount,
      openReports,
      pendingAppeals,
      suspendedHosts,
      missedSessions,
    },
    db: getDbMode(),
    services: getServiceStatus(),
  });
});

adminRouter.get('/users', async (_req, res) => {
  const users = await db.users.all();
  users.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({
    users: users.map((u) => ({
      ...sanitizePublicUser(u, u.id),
      email: u.email,
      accountDisabled: u.accountDisabled,
      isShowcase: Boolean(u.isShowcase),
    })),
  });
});

adminRouter.patch('/users/:id', async (req, res) => {
  const target = await db.users.findById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  const schema = z.object({
    liveSuspended: z.boolean().optional(),
    accountDisabled: z.boolean().optional(),
    missedSessionsCount: z.number().int().min(0).max(20).optional(),
    reason: z.string().trim().max(300).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid update.' });

  const patch: Record<string, unknown> = {};
  if (parsed.data.liveSuspended !== undefined) {
    patch.liveSuspended = parsed.data.liveSuspended;
    if (!parsed.data.liveSuspended) {
      patch.liveSuspensionReason = '';
      patch.gracePeriodEndsAt = null;
    } else if (parsed.data.reason) {
      patch.liveSuspensionReason = parsed.data.reason;
    }
  }
  if (parsed.data.accountDisabled !== undefined) {
    patch.accountDisabled = parsed.data.accountDisabled;
  }
  if (parsed.data.missedSessionsCount !== undefined) {
    patch.missedSessionsCount = parsed.data.missedSessionsCount;
  }

  const updated = await db.users.updateById(target.id, patch);

  if (parsed.data.liveSuspended === false && target.liveSuspended) {
    await createNotification({
      userId: target.id,
      actorId: req.user!.id,
      type: 'appeal_update',
      title: 'Live-hosting restored',
      body: parsed.data.reason || 'Your live-hosting access has been reinstated by an administrator.',
      linkType: 'profile',
      linkId: target.id,
    });
  }
  res.json({ user: sanitizePublicUser(updated!, req.user!.id) });
});

adminRouter.get('/posts', async (req, res) => {
  const [posts, users] = await Promise.all([db.posts.all(), db.users.all()]);
  const map = new Map(users.map((u) => [u.id, u]));
  posts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({
    posts: posts.map((p) => ({
      ...p,
      author: map.get(p.authorId) ? sanitizePublicUser(map.get(p.authorId)!, req.user!.id) : null,
    })),
  });
});

adminRouter.patch('/posts/:id', async (req, res) => {
  const post = await db.posts.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const hidden = Boolean(req.body?.hidden);
  const updated = await db.posts.updateById(post.id, { hidden });
  res.json({ post: updated });
});

adminRouter.delete('/posts/:id', async (req, res) => {
  await db.posts.deleteById(req.params.id);
  res.json({ ok: true });
});

adminRouter.get('/reports', async (req, res) => {
  const [reports, users] = await Promise.all([db.reports.all(), db.users.all()]);
  const map = new Map(users.map((u) => [u.id, u]));
  reports.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({
    reports: reports.map((r) => ({
      ...r,
      reporter: map.get(r.reporterId) ? sanitizePublicUser(map.get(r.reporterId)!, req.user!.id) : null,
    })),
  });
});

adminRouter.patch('/reports/:id', async (req, res) => {
  const report = await db.reports.findById(req.params.id);
  if (!report) return res.status(404).json({ error: 'Report not found.' });
  const status = String(req.body?.status || '');
  if (!['open', 'reviewing', 'resolved', 'dismissed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }
  const updated = await db.reports.updateById(report.id, {
    status: status as 'open' | 'reviewing' | 'resolved' | 'dismissed',
    adminNote: String(req.body?.adminNote || '').trim().slice(0, 400),
  });
  res.json({ report: updated });
});

adminRouter.get('/live', async (req, res) => {
  const [sessions, users] = await Promise.all([db.liveSessions.all(), db.users.all()]);
  const map = new Map(users.map((u) => [u.id, u]));
  sessions.sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime());
  res.json({
    sessions: sessions.map((s) => ({
      ...s,
      host: map.get(s.hostId) ? sanitizePublicUser(map.get(s.hostId)!, req.user!.id) : null,
    })),
  });
});

// Verify a missed session (increments host strike count, warns, triggers live-only suspension at 5)
adminRouter.post('/live/:id/verify-missed', async (req, res) => {
  const session = await db.liveSessions.findById(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found.' });
  if (session.missedVerified) {
    return res.status(400).json({ error: 'This session has already been verified as missed.' });
  }
  await db.liveSessions.updateById(session.id, {
    status: 'missed',
    missedVerified: true,
    moderatorNote: String(req.body?.note || '').trim().slice(0, 300),
  });
  const host = await applyVerifiedMissedSession(session.hostId, session.title, session.id);
  emitGlobal('live:status', { sessionId: session.id, status: 'missed' });
  res.json({ ok: true, host: host ? sanitizePublicUser(host, req.user!.id) : null });
});

adminRouter.post('/live/:id/end', async (req, res) => {
  const session = await db.liveSessions.findById(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found.' });
  const updated = await db.liveSessions.updateById(session.id, {
    status: 'ended',
    endedAt: new Date().toISOString(),
    moderatorNote: String(req.body?.note || 'Ended by moderator').trim().slice(0, 300),
  });
  emitGlobal('live:status', { sessionId: session.id, status: 'ended' });
  res.json({ session: updated });
});

adminRouter.get('/appeals', async (req, res) => {
  const [appeals, users] = await Promise.all([db.appeals.all(), db.users.all()]);
  const map = new Map(users.map((u) => [u.id, u]));
  appeals.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({
    appeals: appeals.map((a) => ({
      ...a,
      user: map.get(a.userId) ? sanitizePublicUser(map.get(a.userId)!, req.user!.id) : null,
    })),
  });
});

adminRouter.patch('/appeals/:id', async (req, res) => {
  const appeal = await db.appeals.findById(req.params.id);
  if (!appeal) return res.status(404).json({ error: 'Appeal not found.' });
  const status = String(req.body?.status || '');
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Choose approved or rejected.' });
  }
  const adminResponse = String(req.body?.adminResponse || '').trim().slice(0, 500);
  const updated = await db.appeals.updateById(appeal.id, {
    status: status as 'approved' | 'rejected',
    adminResponse,
    reviewedBy: req.user!.id,
  });

  const user = await db.users.findById(appeal.userId);
  if (user && status === 'approved') {
    if (appeal.type === 'suspension_appeal') {
      await db.users.updateById(user.id, {
        liveSuspended: false,
        liveSuspensionReason: '',
        missedSessionsCount: Math.max(0, (user.missedSessionsCount || 0) - 2),
        gracePeriodEndsAt: null,
      });
    } else if (appeal.type === 'technical_failure' && appeal.sessionId) {
      const sess = await db.liveSessions.findById(appeal.sessionId);
      if (sess) {
        await db.liveSessions.updateById(sess.id, {
          technicalFailureStatus: 'approved',
          missedVerified: false,
          status: 'ended',
        });
        if (sess.missedVerified) {
          await db.users.updateById(user.id, {
            missedSessionsCount: Math.max(0, (user.missedSessionsCount || 0) - 1),
          });
        }
      }
    }
  } else if (appeal.type === 'technical_failure' && appeal.sessionId && status === 'rejected') {
    await db.liveSessions.updateById(appeal.sessionId, { technicalFailureStatus: 'rejected' });
  }

  await createNotification({
    userId: appeal.userId,
    actorId: req.user!.id,
    type: 'appeal_update',
    title: `Appeal ${status}`,
    body: adminResponse || `Your ${appeal.type.replace('_', ' ')} has been ${status}.`,
    linkType: 'profile',
    linkId: appeal.userId,
  });

  res.json({ appeal: updated });
});

adminRouter.get('/categories', async (_req, res) => {
  const cats = await db.categories.all();
  cats.sort((a, b) => a.order - b.order);
  res.json({ categories: cats });
});

adminRouter.post('/categories', async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(40),
    description: z.string().trim().max(200).optional(),
    accent: z.enum(['violet', 'rose', 'mint', 'gold']).default('violet'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid category name.' });
  const slug = parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const existing = await db.categories.findOne((c) => c.slug === slug);
  if (existing) return res.status(409).json({ error: 'Category already exists.' });
  const count = await db.categories.count();
  const cat = await db.categories.insert(
    {
      slug,
      name: parsed.data.name,
      description: parsed.data.description || '',
      accent: parsed.data.accent,
      order: count + 1,
      active: true,
    },
    'cat'
  );
  res.status(201).json({ category: cat });
});

adminRouter.delete('/categories/:id', async (req, res) => {
  await db.categories.deleteById(req.params.id);
  res.json({ ok: true });
});

adminRouter.get('/announcements', async (_req, res) => {
  const list = await db.announcements.all();
  list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ announcements: list });
});

adminRouter.post('/announcements', async (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(3).max(120),
    body: z.string().trim().min(5).max(800),
    audience: z.enum(['all', 'hosts', 'students']).default('all'),
    pinned: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Provide a title and message.' });
  const ann = await db.announcements.insert(
    {
      authorId: req.user!.id,
      title: parsed.data.title,
      body: parsed.data.body,
      audience: parsed.data.audience,
      pinned: Boolean(parsed.data.pinned),
    },
    'ann'
  );
  emitGlobal('announcement:new', ann);
  res.status(201).json({ announcement: ann });
});

adminRouter.delete('/announcements/:id', async (req, res) => {
  await db.announcements.deleteById(req.params.id);
  res.json({ ok: true });
});
