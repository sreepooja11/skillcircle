import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createServer as createViteServer } from 'vite';

import { config, getServiceStatus } from './config.ts';
import { initDatabase, getDbMode } from './db/store.ts';
import { seedIfEmpty } from './db/seed.ts';
import { initSocket } from './socket.ts';

import { authRouter } from './routes/auth.ts';
import { postsRouter } from './routes/posts.ts';
import { usersRouter } from './routes/users.ts';
import { searchRouter } from './routes/search.ts';
import { chatsRouter } from './routes/chats.ts';
import { liveRouter } from './routes/live.ts';
import { adminRouter } from './routes/admin.ts';
import { uploadsRouter } from './routes/uploads.ts';

export async function startServer() {
  await initDatabase();
  await seedIfEmpty();

  const app = express();
  app.set('trust proxy', 1);

  const server = http.createServer(app);
  initSocket(server);

  // Security headers configured for AI Studio iframe + LiveKit WebRTC
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: false,
    })
  );

  app.use(
    cors({
      origin: true,
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Rate limiting
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please wait a moment and try again.' },
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 240,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/signup', authLimiter);
  app.use('/api/auth/forgot-password', authLimiter);
  app.use('/api/auth/reset-password', authLimiter);
  app.use('/api/auth/admin/claim', authLimiter);

  // Serve validated local preview uploads safely
  app.use(
    '/uploads',
    express.static(config.uploadDir, {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  // System health & external service configuration status (no secrets exposed)
  app.get('/api/system/status', (_req, res) => {
    res.json({
      ok: true,
      db: getDbMode(),
      services: getServiceStatus(),
    });
  });

  // API routes
  app.use('/api/auth', authRouter);
  app.use('/api/posts', postsRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/search', searchRouter);
  app.use('/api/chats', chatsRouter);
  app.use('/api/live', liveRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/uploads', uploadsRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Vite dev middleware OR built static SPA
  if (!config.isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distAssets = path.resolve(process.cwd(), 'dist/src/assets');
    const srcAssets = path.resolve(process.cwd(), 'src/assets');
    if (fs.existsSync(srcAssets) && !fs.existsSync(distAssets)) {
      app.use('/src/assets', express.static(srcAssets));
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(config.port, '0.0.0.0', () => {
    console.log(`[SkillCircle] Server listening on http://localhost:${config.port}`);
  });
}
