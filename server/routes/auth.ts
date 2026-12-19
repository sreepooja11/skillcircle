import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { db } from '../db/store.ts';
import { config, getServiceStatus } from '../config.ts';
import {
  clearAuthCookie,
  requireAuth,
  sanitizeSelfUser,
  setAuthCookie,
  signAuthToken,
  isSafeMediaUrl,
} from '../middleware/auth.ts';
import { safeCsvSkills } from '../services/helpers.ts';

export const authRouter = Router();

const signupSchema = z.object({
  name: z.string().trim().min(2).max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(30)
    .regex(/^[a-z0-9._]+$/, 'Username may contain only lowercase letters, numbers, dots, and underscores.'),
  email: z.string().trim().toLowerCase().email().max(120),
  phone: z.string().trim().max(25).optional(),
  password: z.string().min(8).max(128),
  avatarUrl: z.string().trim().max(500).optional(),
  bio: z.string().trim().max(300).optional(),
  college: z.string().trim().max(120).optional(),
  branch: z.string().trim().max(80).optional(),
  year: z.string().trim().max(40).optional(),
  skillsOffered: z.union([z.array(z.string()), z.string()]).optional(),
  skillsWanted: z.union([z.array(z.string()), z.string()]).optional(),
  availableToTeach: z.boolean().optional(),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(2).max(120), // email or username
  password: z.string().min(1).max(128),
});

function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

authRouter.get('/status', async (_req, res) => {
  const adminCount = await db.admins.count();
  res.json({
    adminInitialized: adminCount > 0,
    envAdminPasswordConfigured: Boolean(config.adminSetupPassword),
    services: getServiceStatus(),
  });
});

authRouter.post('/signup', async (req, res) => {
  try {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid signup fields.' });
    }
    const data = parsed.data;
    if (data.avatarUrl && !isSafeMediaUrl(data.avatarUrl)) {
      return res.status(400).json({ error: 'Invalid avatar URL.' });
    }

    const existingUsername = await db.users.findOne((u) => u.username.toLowerCase() === data.username);
    if (existingUsername) {
      return res.status(409).json({ error: 'That username is already taken.' });
    }
    const existingEmail = await db.users.findOne((u) => u.email.toLowerCase() === data.email);
    if (existingEmail) {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const code = generateSixDigitCode();
    const verificationCodeHash = await bcrypt.hash(code, 8);
    const verificationExpiresAt = new Date(Date.now() + 15 * 60000).toISOString();

    const user = await db.users.insert(
      {
        name: data.name,
        username: data.username,
        email: data.email,
        phone: data.phone || '',
        passwordHash,
        avatarUrl: data.avatarUrl || '',
        bio: data.bio || '',
        college: data.college || '',
        branch: data.branch || '',
        year: data.year || '',
        skillsOffered: safeCsvSkills(data.skillsOffered),
        skillsWanted: safeCsvSkills(data.skillsWanted),
        availableToTeach: data.availableToTeach !== false,
        role: 'student',
        emailVerified: false,
        verificationCodeHash,
        verificationExpiresAt,
        privacy: {
          showCollege: true,
          showBranchYear: true,
          allowMessagesFrom: 'everyone',
          showOnlineStatus: true,
        },
        missedSessionsCount: 0,
        liveWarningsCount: 0,
        gracePeriodEndsAt: null,
        liveSuspended: false,
        accountDisabled: false,
        isShowcase: false,
      },
      'usr'
    );

    // Sync offered skills into Skills collection
    for (const sName of user.skillsOffered) {
      const exists = await db.skills.findOne((s) => s.name.toLowerCase() === sName.toLowerCase());
      if (!exists) {
        await db.skills.insert(
          { name: sName, category: 'others', level: 'All Levels', createdBy: user.id },
          'skl'
        );
      }
    }

    const token = signAuthToken(user);
    setAuthCookie(req, res, token);

    const smtpConfigured = getServiceStatus().email.configured;
    res.status(201).json({
      user: sanitizeSelfUser(user),
      token,
      verification: {
        sentViaEmail: smtpConfigured,
        // Returned only when SMTP is unset so users can test verification cleanly without faking email delivery
        ...(!smtpConfigured && !config.isProd ? { previewCode: code } : {}),
        message: smtpConfigured
          ? 'Verification code sent to your email.'
          : 'SMTP is not configured yet. Use the preview verification code shown below to verify your account.',
      },
    });
  } catch (err) {
    console.error('[auth/signup]', err);
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter your email/username and password.' });
    }
    const idf = parsed.data.identifier.toLowerCase();
    const user = await db.users.findOne(
      (u) => u.email.toLowerCase() === idf || u.username.toLowerCase() === idf
    );
    if (!user || user.isShowcase) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    if (user.accountDisabled) {
      return res.status(403).json({ error: 'This account has been disabled by an administrator.' });
    }
    const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const token = signAuthToken(user);
    setAuthCookie(req, res, token);
    res.json({
      user: sanitizeSelfUser(user),
      token,
    });
  } catch (err) {
    console.error('[auth/login]', err);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

authRouter.post('/logout', (req, res) => {
  clearAuthCookie(req, res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = req.user!;
  const [followersCount, followingCount, postsCount, unreadNotifications, unreadChats] =
    await Promise.all([
      db.follows.count((f) => f.followingId === user.id),
      db.follows.count((f) => f.followerId === user.id),
      db.posts.count((p) => p.authorId === user.id && p.type === 'skill' && !p.hidden),
      db.notifications.count((n) => n.userId === user.id && !n.read),
      db.chats.find((c) => c.participants.includes(user.id) && c.status !== 'declined'),
    ]);

  const unreadMessagesCount = unreadChats.reduce(
    (acc, c) => acc + (c.unreadBy?.[user.id] || 0),
    0
  );

  res.json({
    user: {
      ...sanitizeSelfUser(user),
      followersCount,
      followingCount,
      postsCount,
    },
    unreadNotifications,
    unreadMessagesCount,
  });
});

authRouter.post('/verify/request', requireAuth, async (req, res) => {
  const code = generateSixDigitCode();
  const verificationCodeHash = await bcrypt.hash(code, 8);
  const verificationExpiresAt = new Date(Date.now() + 15 * 60000).toISOString();
  await db.users.updateById(req.user!.id, {
    verificationCodeHash,
    verificationExpiresAt,
  });
  const smtpConfigured = getServiceStatus().email.configured;
  res.json({
    sentViaEmail: smtpConfigured,
    ...(!smtpConfigured && !config.isProd ? { previewCode: code } : {}),
    message: smtpConfigured
      ? 'Verification code sent to your email address.'
      : 'SMTP is not configured yet. Use this verification code to complete testing.',
  });
});

authRouter.post('/verify/confirm', requireAuth, async (req, res) => {
  const code = String(req.body?.code || '').trim();
  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Enter the 6-digit verification code.' });
  }
  const user = req.user!;
  if (!user.verificationCodeHash || !user.verificationExpiresAt) {
    return res.status(400).json({ error: 'Request a verification code first.' });
  }
  if (new Date(user.verificationExpiresAt).getTime() < Date.now()) {
    return res.status(400).json({ error: 'That verification code expired. Request a new one.' });
  }
  const ok = await bcrypt.compare(code, user.verificationCodeHash);
  if (!ok) {
    return res.status(400).json({ error: 'Incorrect verification code.' });
  }
  const updated = await db.users.updateById(user.id, {
    emailVerified: true,
    verificationCodeHash: '',
    verificationExpiresAt: '',
  });
  res.json({ user: sanitizeSelfUser(updated!) });
});

authRouter.post('/forgot-password', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    return res.status(400).json({ error: 'Enter your registered email address.' });
  }
  const user = await db.users.findOne((u) => u.email.toLowerCase() === email && !u.isShowcase);
  const smtpConfigured = getServiceStatus().email.configured;
  if (!user) {
    // Avoid user enumeration when SMTP is live
    return res.json({
      message: smtpConfigured
        ? 'If an account matches that email, a reset code has been sent.'
        : 'No matching account found for that email address.',
      sentViaEmail: smtpConfigured,
    });
  }
  const code = generateSixDigitCode();
  const resetCodeHash = await bcrypt.hash(code, 8);
  const resetExpiresAt = new Date(Date.now() + 15 * 60000).toISOString();
  await db.users.updateById(user.id, { resetCodeHash, resetExpiresAt });
  res.json({
    sentViaEmail: smtpConfigured,
    ...(!smtpConfigured && !config.isProd ? { previewCode: code } : {}),
    message: smtpConfigured
      ? 'Password reset code sent to your email.'
      : 'SMTP is not configured yet. Use this preview reset code to complete the password reset.',
  });
});

authRouter.post('/reset-password', async (req, res) => {
  const schema = z.object({
    email: z.string().trim().toLowerCase().email(),
    code: z.string().trim().regex(/^\d{6}$/),
    newPassword: z.string().min(8).max(128),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide a valid email, 6-digit code, and 8+ character password.' });
  }
  const user = await db.users.findOne((u) => u.email.toLowerCase() === parsed.data.email && !u.isShowcase);
  if (!user || !user.resetCodeHash || !user.resetExpiresAt) {
    return res.status(400).json({ error: 'Invalid or expired reset code.' });
  }
  if (new Date(user.resetExpiresAt).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Reset code expired. Request a new one.' });
  }
  const ok = await bcrypt.compare(parsed.data.code, user.resetCodeHash);
  if (!ok) {
    return res.status(400).json({ error: 'Invalid reset code.' });
  }
  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  await db.users.updateById(user.id, {
    passwordHash,
    resetCodeHash: '',
    resetExpiresAt: '',
  });
  res.json({ ok: true, message: 'Password updated. You can sign in now.' });
});

// One-time first-run Admin Claim flow (locks automatically once an admin exists)
authRouter.post('/admin/claim', async (req, res) => {
  try {
    const existingAdmins = await db.admins.count();
    if (existingAdmins > 0) {
      return res.status(403).json({
        error: 'An administrator account has already been configured. Sign in with your admin email and password.',
      });
    }
    const schema = z.object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().toLowerCase().email().max(120),
      username: z
        .string()
        .trim()
        .toLowerCase()
        .min(3)
        .max(30)
        .regex(/^[a-z0-9._]+$/),
      password: z.string().min(8).max(128),
      setupPasscode: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin setup fields.' });
    }
    if (config.adminSetupPassword && parsed.data.setupPasscode !== config.adminSetupPassword) {
      return res.status(403).json({ error: 'Invalid ADMIN_SETUP_PASSWORD.' });
    }

    const existingUser = await db.users.findOne(
      (u) => u.email.toLowerCase() === parsed.data.email || u.username.toLowerCase() === parsed.data.username
    );
    if (existingUser) {
      return res.status(409).json({ error: 'Email or username is already registered.' });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const adminUser = await db.users.insert(
      {
        name: parsed.data.name,
        username: parsed.data.username,
        email: parsed.data.email,
        passwordHash,
        avatarUrl: '',
        bio: 'SkillCircle Platform Administrator',
        skillsOffered: [],
        skillsWanted: [],
        availableToTeach: false,
        role: 'admin',
        emailVerified: true,
        privacy: {
          showCollege: false,
          showBranchYear: false,
          allowMessagesFrom: 'requests',
          showOnlineStatus: false,
        },
        missedSessionsCount: 0,
        liveWarningsCount: 0,
        gracePeriodEndsAt: null,
        liveSuspended: false,
        accountDisabled: false,
        isShowcase: false,
      },
      'usr'
    );

    await db.admins.insert(
      {
        userId: adminUser.id,
        email: adminUser.email,
        name: adminUser.name,
        permissions: ['all'],
        setupMethod: config.adminSetupPassword ? 'env' : 'claim',
      },
      'adm'
    );

    const token = signAuthToken(adminUser);
    setAuthCookie(req, res, token);
    res.status(201).json({ user: sanitizeSelfUser(adminUser), token });
  } catch (err) {
    console.error('[auth/admin/claim]', err);
    res.status(500).json({ error: 'Unable to complete admin setup.' });
  }
});
