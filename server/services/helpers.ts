import { db } from '../db/store.ts';
import { config } from '../config.ts';
import { sanitizePublicUser } from '../middleware/auth.ts';
import type { NotificationDoc, PublicUser, UserDoc } from '../types.ts';
import { emitToUser } from '../socket.ts';

export async function isBlockedBetween(userA: string, userB: string): Promise<boolean> {
  if (!userA || !userB || userA === userB) return false;
  const block = await db.blocks.findOne(
    (b) =>
      (b.blockerId === userA && b.blockedId === userB) ||
      (b.blockerId === userB && b.blockedId === userA)
  );
  return Boolean(block);
}

export async function getBlockedUserIds(userId: string): Promise<Set<string>> {
  const blocks = await db.blocks.find(
    (b) => b.blockerId === userId || b.blockedId === userId
  );
  const set = new Set<string>();
  for (const b of blocks) {
    set.add(b.blockerId === userId ? b.blockedId : b.blockerId);
  }
  return set;
}

export async function createNotification(
  data: Omit<NotificationDoc, 'id' | 'createdAt' | 'updatedAt' | 'read'>
): Promise<NotificationDoc> {
  const notif = await db.notifications.insert(
    {
      ...data,
      read: false,
    },
    'ntf'
  );
  emitToUser(data.userId, 'notification:new', notif);
  return notif;
}

export async function enrichUser(
  user: UserDoc,
  viewerId?: string,
  onlineSet?: Set<string>
): Promise<PublicUser> {
  const base = sanitizePublicUser(user, viewerId);
  const [followers, following, posts, reviews, isFollowing] = await Promise.all([
    db.follows.count((f) => f.followingId === user.id),
    db.follows.count((f) => f.followerId === user.id),
    db.posts.count((p) => p.authorId === user.id && p.type === 'skill' && !p.hidden),
    db.reviews.find((r) => r.targetUserId === user.id),
    viewerId && viewerId !== user.id
      ? db.follows.findOne((f) => f.followerId === viewerId && f.followingId === user.id)
      : Promise.resolve(null),
  ]);

  const ratingCount = reviews.length;
  const ratingAvg =
    ratingCount > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / ratingCount).toFixed(1))
      : 0;

  return {
    ...base,
    followersCount: followers,
    followingCount: following,
    postsCount: posts,
    ratingAvg,
    ratingCount,
    isFollowing: Boolean(isFollowing),
    isOnline: Boolean(
      onlineSet?.has(user.id) && (viewerId === user.id || user.privacy?.showOnlineStatus !== false)
    ),
  };
}

/**
 * Enforces SkillCircle's 5-verified-missed-sessions rule:
 * - Warnings at 1..4 missed sessions
 * - Grace period window set on 3rd & 4th missed session (24h review window)
 * - Live-hosting ONLY suspended at >= 5 verified missed sessions (posts/chat remain active)
 */
export async function applyVerifiedMissedSession(
  hostId: string,
  sessionTitle: string,
  sessionId: string
): Promise<UserDoc | null> {
  const host = await db.users.findById(hostId);
  if (!host) return null;

  const newCount = (host.missedSessionsCount || 0) + 1;
  const newWarnings = (host.liveWarningsCount || 0) + 1;
  const suspendNow = newCount >= config.missedSessionSuspensionLimit;
  const gracePeriodEndsAt =
    newCount >= 3 && !suspendNow
      ? new Date(Date.now() + config.gracePeriodHours * 3600000).toISOString()
      : host.gracePeriodEndsAt;

  const updated = await db.users.updateById(hostId, {
    missedSessionsCount: newCount,
    liveWarningsCount: newWarnings,
    gracePeriodEndsAt: suspendNow ? null : gracePeriodEndsAt,
    liveSuspended: suspendNow ? true : host.liveSuspended,
    liveSuspensionReason: suspendNow
      ? `Live-hosting paused after ${newCount} verified missed sessions. Posts, search, and chat remain active. You can submit an appeal from Profile or Live Studio.`
      : host.liveSuspensionReason,
  });

  await createNotification({
    userId: hostId,
    type: suspendNow ? 'suspension' : 'warning',
    title: suspendNow
      ? 'Live-hosting paused (5 missed sessions)'
      : `Missed live session warning (${newCount}/${config.missedSessionSuspensionLimit})`,
    body: suspendNow
      ? `Your session "${sessionTitle}" was verified as missed. Live-hosting privileges are paused until an appeal is approved; regular posts and chat are unaffected.`
      : `"${sessionTitle}" was verified as missed. ${config.missedSessionSuspensionLimit - newCount} remaining before live-hosting is paused. Submit a technical-failure review if needed.`,
    linkType: 'live',
    linkId: sessionId,
  });

  return updated;
}

export function safeCsvSkills(input: unknown): string[] {
  if (Array.isArray(input)) {
    return input
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 12);
  }
  if (typeof input === 'string') {
    return input
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
  }
  return [];
}
