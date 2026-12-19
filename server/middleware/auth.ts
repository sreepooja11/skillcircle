import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.ts';
import { db } from '../db/store.ts';
import type { PublicUser, UserDoc } from '../types.ts';

export const AUTH_COOKIE = 'sc_token';

export interface AuthPayload {
  sub: string;
  role: 'student' | 'admin';
  username: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: UserDoc;
      authViaCookie?: boolean;
    }
  }
}

export function signAuthToken(user: UserDoc): string {
  const payload: AuthPayload = {
    sub: user.id,
    role: user.role,
    username: user.username,
  };
  return jwt.sign(payload, config.jwtSecret, { expiresIn: '7d' });
}

export function verifyAuthToken(token: string): AuthPayload | null {
  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    if (typeof decoded === 'string') return null;
    if (!decoded.sub || typeof decoded.sub !== 'string') return null;
    return decoded as AuthPayload;
  } catch {
    return null;
  }
}

export function setAuthCookie(req: Request, res: Response, token: string) {
  const isHttps =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').includes('https') ||
    config.appUrl.startsWith('https://');

  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `${AUTH_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${7 * 86400}`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${AUTH_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 86400}`
    );
  }
}

export function clearAuthCookie(req: Request, res: Response) {
  const isHttps =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').includes('https') ||
    config.appUrl.startsWith('https://');

  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `${AUTH_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
    );
  } else {
    res.setHeader('Set-Cookie', `${AUTH_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  }
}

export function extractToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookieToken = req.cookies?.[AUTH_COOKIE];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return { token: cookieToken.trim(), viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const { token, viaCookie } = extractToken(req);
    if (token) {
      const payload = verifyAuthToken(token);
      if (payload) {
        const user = await db.users.findById(payload.sub);
        if (user && !user.accountDisabled) {
          req.user = user;
          req.authViaCookie = viaCookie;
        }
      }
    }
  } catch {
    // Ignore optional auth failures
  }
  next();
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const { token, viaCookie } = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Please sign in to continue.' });
  }
  const payload = verifyAuthToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
  const user = await db.users.findById(payload.sub);
  if (!user || user.accountDisabled) {
    return res.status(401).json({ error: 'Account unavailable or disabled.' });
  }

  // CSRF check for state-changing requests authenticated via cookie
  if (
    viaCookie &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())
  ) {
    const origin = req.headers.origin;
    const xRequested = req.headers['x-requested-with'];
    const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
    if (origin) {
      try {
        const originHost = new URL(origin).host;
        if (host && originHost !== host && xRequested !== 'SkillCircle') {
          return res.status(403).json({ error: 'Cross-origin request rejected.' });
        }
      } catch {
        return res.status(403).json({ error: 'Invalid request origin.' });
      }
    }
  }

  req.user = user;
  req.authViaCookie = viaCookie;
  next();
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  await requireAuth(req, res, async () => {
    if (!req.user) return;
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Administrator access required.' });
    }
    const adminRec = await db.admins.findOne((a) => a.userId === req.user!.id);
    if (!adminRec) {
      return res.status(403).json({ error: 'Administrator record not found.' });
    }
    next();
  });
}

// Strips private contact info (email, phone) and auth hashes from public responses
export function sanitizePublicUser(user: UserDoc, viewerId?: string): PublicUser {
  const isSelf = viewerId === user.id;
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    avatarUrl: user.avatarUrl || '',
    bio: user.bio || '',
    college: isSelf || user.privacy?.showCollege ? user.college : undefined,
    branch: isSelf || user.privacy?.showBranchYear ? user.branch : undefined,
    year: isSelf || user.privacy?.showBranchYear ? user.year : undefined,
    skillsOffered: user.skillsOffered || [],
    skillsWanted: user.skillsWanted || [],
    availableToTeach: Boolean(user.availableToTeach),
    role: user.role,
    emailVerified: Boolean(user.emailVerified),
    missedSessionsCount: user.missedSessionsCount || 0,
    liveWarningsCount: user.liveWarningsCount || 0,
    gracePeriodEndsAt: user.gracePeriodEndsAt || null,
    liveSuspended: Boolean(user.liveSuspended),
    privacy: user.privacy || {
      showCollege: true,
      showBranchYear: true,
      allowMessagesFrom: 'everyone',
      showOnlineStatus: true,
    },
    createdAt: user.createdAt,
  };
}

export function sanitizeSelfUser(user: UserDoc) {
  return {
    ...sanitizePublicUser(user, user.id),
    email: user.email,
    phone: user.phone || '',
    liveSuspensionReason: user.liveSuspensionReason || '',
  };
}

export function isSafeMediaUrl(url?: string): boolean {
  if (!url) return true;
  if (url.startsWith('/uploads/') || url.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
