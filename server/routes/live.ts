import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { db } from '../db/store.ts';
import { isSafeMediaUrl, optionalAuth, requireAuth, sanitizePublicUser } from '../middleware/auth.ts';
import { createLiveKitToken } from '../services/livekit.ts';
import { createNotification, getBlockedUserIds } from '../services/helpers.ts';
import { emitGlobal, emitToLiveRoom } from '../socket.ts';

export const liveRouter = Router();

liveRouter.get('/', optionalAuth, async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category.toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const blocked = req.user ? await getBlockedUserIds(req.user.id) : new Set<string>();

  const [sessions, users, reminders] = await Promise.all([
    db.liveSessions.find((s) => {
      if (s.status === 'cancelled') return false;
      if (blocked.has(s.hostId)) return false;
      if (category && category !== 'all' && s.category.toLowerCase() !== category) return false;
      if (status && status !== 'all' && s.status !== status) return false;
      return true;
    }),
    db.users.all(),
    req.user ? db.reminders.find((r) => r.userId === req.user!.id) : Promise.resolve([]),
  ]);

  const userMap = new Map(users.map((u) => [u.id, u]));
  const remindedIds = new Set(
    reminders.filter((r) => r.type === 'session_reminder').map((r) => r.sessionId)
  );
  const subscribedCreators = new Set(
    reminders.filter((r) => r.type === 'creator_subscription' && r.targetUserId).map((r) => r.targetUserId!)
  );

  sessions.sort((a, b) => {
    const rank = (st: string) => (st === 'live' ? 0 : st === 'scheduled' ? 1 : st === 'ended' ? 2 : 3);
    const diff = rank(a.status) - rank(b.status);
    if (diff !== 0) return diff;
    return new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime();
  });

  res.json({
    sessions: sessions.map((s) => ({
      ...s,
      host: userMap.get(s.hostId) ? sanitizePublicUser(userMap.get(s.hostId)!, req.user?.id) : null,
      remindedByMe: remindedIds.has(s.id),
      subscribedToHost: subscribedCreators.has(s.hostId),
      hasConsented: req.user ? s.consentParticipantIds.includes(req.user.id) : false,
    })),
  });
});

liveRouter.post('/', requireAuth, async (req, res) => {
  // Enforce missed-session suspension on live-hosting ONLY
  if (req.user!.liveSuspended) {
    return res.status(403).json({
      error:
        'Your live-hosting privileges are paused after 5 verified missed sessions. Posts and chat remain active. Submit an appeal from your profile to request reinstatement.',
    });
  }

  const schema = z.object({
    title: z.string().trim().min(4).max(120),
    description: z.string().trim().max(800).optional(),
    category: z.string().trim().min(2).max(40),
    level: z.enum(['Beginner', 'Intermediate', 'Advanced', 'All Levels']).default('All Levels'),
    scheduledFor: z.string().trim(),
    startNow: z.boolean().optional(),
    thumbnailUrl: z.string().trim().max(500).optional(),
    recordWithConsent: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid session details.' });
  }
  const d = parsed.data;
  if (d.thumbnailUrl && !isSafeMediaUrl(d.thumbnailUrl)) {
    return res.status(400).json({ error: 'Invalid thumbnail URL.' });
  }
  const scheduledMs = d.startNow ? Date.now() : new Date(d.scheduledFor).getTime();
  if (Number.isNaN(scheduledMs)) {
    return res.status(400).json({ error: 'Choose a valid schedule date and time.' });
  }

  const roomName = `sc-${req.user!.username.replace(/[^a-z0-9]/g, '')}-${crypto.randomBytes(4).toString('hex')}`;
  const session = await db.liveSessions.insert(
    {
      hostId: req.user!.id,
      title: d.title,
      description: d.description || '',
      category: d.category.toLowerCase(),
      level: d.level,
      roomName,
      thumbnailUrl: d.thumbnailUrl || '',
      status: d.startNow ? 'live' : 'scheduled',
      scheduledFor: new Date(scheduledMs).toISOString(),
      startedAt: d.startNow ? new Date().toISOString() : undefined,
      recordWithConsent: Boolean(d.recordWithConsent),
      consentParticipantIds: d.recordWithConsent ? [req.user!.id] : [],
      recordingPublished: false,
      viewerIds: [],
      missedVerified: false,
      technicalFailureRequested: false,
      technicalFailureStatus: 'none',
    },
    'live'
  );

  // Notify subscribers if starting live immediately
  if (d.startNow) {
    const subs = await db.reminders.find(
      (r) => r.type === 'creator_subscription' && r.targetUserId === req.user!.id
    );
    for (const sub of subs) {
      await createNotification({
        userId: sub.userId,
        actorId: req.user!.id,
        type: 'live_started',
        title: `${req.user!.name} is live now`,
        body: session.title,
        linkType: 'live',
        linkId: session.id,
      });
    }
    emitGlobal('live:status', { sessionId: session.id, status: 'live' });
  }

  res.status(201).json({
    session: { ...session, host: sanitizePublicUser(req.user!, req.user!.id) },
  });
});

liveRouter.get('/:id', optionalAuth, async (req, res) => {
  const session = await db.liveSessions.findById(req.params.id);
  if (!session) return res.status(404).json({ error: 'Live session not found.' });
  const host = await db.users.findById(session.hostId);
  const [reminded, subscribed] = req.user
    ? await Promise.all([
        db.reminders.findOne(
          (r) => r.userId === req.user!.id && r.sessionId === session.id && r.type === 'session_reminder'
        ),
        db.reminders.findOne(
          (r) => r.userId === req.user!.id && r.targetUserId === session.hostId && r.type === 'creator_subscription'
        ),
      ])
    : [null, null];

  res.json({
    session: {
      ...session,
      host: host ? sanitizePublicUser(host, req.user?.id) : null,
      remindedByMe: Boolean(reminded),
      subscribedToHost: Boolean(subscribed),
      hasConsented: req.user ? session.consentParticipantIds.includes(req.user.id) : false,
    },
  });
});

// Mint real LiveKit access token (returns configured: false honestly if LiveKit keys are missing)
liveRouter.post('/:id/token', requireAuth, async (req, res) => {
  const session = await db.liveSessions.findById(req.params.id);
  if (!session) return res.status(404).json({ error: 'Live session not found.' });
  const isHost = session.hostId === req.user!.id;

  if (!session.viewerIds.includes(req.user!.id) && !isHost) {
    await db.liveSessions.updateById(session.id, {
      viewerIds: [...session.viewerIds, req.user!.id],
    });
  }

  const lk = await createLiveKitToken({
    roomName: session.roomName,
    participantIdentity: req.user!.id,
    participantName: req.user!.name,
    isHost,
  });

  res.json({
    ...lk,
    roomName: session.roomName,
    isHost,
  });
});

liveRouter.post('/:id/status', requireAuth, async (req, res) => {
  const session = await db.liveSessions.findById(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found.' });
  if (session.hostId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Only the host or an admin can change session status.' });
  }
  const status = String(req.body?.status || '');
  if (!['live', 'ended', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status transition.' });
  }
  if (status === 'live' && req.user!.liveSuspended && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Live-hosting privileges are currently paused.' });
  }

  const updated = await db.liveSessions.updateById(session.id, {
    status: status as 'live' | 'ended' | 'cancelled',
    ...(status === 'live' && !session.startedAt ? { startedAt: new Date().toISOString() } : {}),
    ...(status === 'ended' ? { endedAt: new Date().toISOString() } : {}),
  });

  if (status === 'live') {
    const [rems, subs] = await Promise.all([
      db.reminders.find((r) => r.sessionId === session.id && r.type === 'session_reminder'),
      db.reminders.find((r) => r.targetUserId === session.hostId && r.type === 'creator_subscription'),
    ]);
    const notifyIds = new Set([...rems.map((r) => r.userId), ...subs.map((r) => r.userId)]);
    for (const uid of notifyIds) {
      if (uid === session.hostId) continue;
      await createNotification({
        userId: uid,
        actorId: session.hostId,
        type: 'live_started',
        title: `${req.user!.name} started a live session`,
        body: session.title,
        linkType: 'live',
        linkId: session.id,
      });
    }
  }

  emitToLiveRoom(session.id, 'live:status', { sessionId: session.id, status });
  emitGlobal('live:status', { sessionId: session.id, status });
  res.json({ session: updated });
});

liveRouter.post('/:id/reminder', requireAuth, async (req, res) => {
  const session = await db.liveSessions.findById(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found.' });
  const existing = await db.reminders.findOne(
    (r) => r.userId === req.user!.id && r.sessionId === session.id && r.type === 'session_reminder'
  );
  if (existing) {
    await db.reminders.deleteById(existing.id);
    return res.json({ reminded: false });
  }
  await db.reminders.insert(
    { userId: req.user!.id, sessionId: session.id, type: 'session_reminder', targetUserId: session.hostId },
    'rem'
  );
  await createNotification({
    userId: req.user!.id,
    type: 'live_reminder',
    title: 'Reminder set',
    body: `We will notify you when "${session.title}" goes live.`,
    linkType: 'live',
    linkId: session.id,
  });
  res.json({ reminded: true });
});

liveRouter.post('/creators/:hostId/subscribe', requireAuth, async (req, res) => {
  const hostId = req.params.hostId;
  if (hostId === req.user!.id) return res.status(400).json({ error: 'Cannot subscribe to yourself.' });
  const existing = await db.reminders.findOne(
    (r) => r.userId === req.user!.id && r.targetUserId === hostId && r.type === 'creator_subscription'
  );
  if (existing) {
    await db.reminders.deleteById(existing.id);
    return res.json({ subscribed: false });
  }
  await db.reminders.insert(
    { userId: req.user!.id, sessionId: '', type: 'creator_subscription', targetUserId: hostId },
    'rem'
  );
  res.json({ subscribed: true });
});

liveRouter.post('/:id/consent', requireAuth, async (req, res) => {
  const session = await db.liveSessions.findById(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found.' });
  const consent = Boolean(req.body?.consent);
  const current = new Set(session.consentParticipantIds || []);
  if (consent) current.add(req.user!.id);
  else current.delete(req.user!.id);
  const updated = await db.liveSessions.updateById(session.id, {
    consentParticipantIds: Array.from(current),
  });
  emitToLiveRoom(session.id, 'live:consent', {
    sessionId: session.id,
    count: current.size,
  });
  res.json({ consented: consent, consentCount: current.size, session: updated });
});

liveRouter.post('/:id/recording', requireAuth, async (req, res) => {
  const session = await db.liveSessions.findById(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found.' });
  if (session.hostId !== req.user!.id) {
    return res.status(403).json({ error: 'Only the host can publish a session recording.' });
  }
  const recordingUrl = String(req.body?.recordingUrl || '').trim();
  const publish = Boolean(req.body?.publish);
  if (publish && !session.recordWithConsent) {
    return res.status(400).json({ error: 'Recording consent must be enabled on this session before publishing.' });
  }
  if (recordingUrl && !isSafeMediaUrl(recordingUrl)) {
    return res.status(400).json({ error: 'Invalid recording URL.' });
  }
  if (publish && !recordingUrl) {
    return res.status(400).json({ error: 'Upload or link a recording video before publishing.' });
  }
  const updated = await db.liveSessions.updateById(session.id, {
    recordingUrl,
    recordingPublished: publish,
  });
  res.json({ session: updated });
});
