import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { getEnv } from './config/env.js';
import { generalApiLimiter } from './middleware/rateLimit.js';
import { errorHandler } from './middleware/errorHandler.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { reportsRouter } from './routes/reports.js';
import { uploadsRouter } from './routes/uploads.js';
import { matchesRouter } from './routes/matches.js';
import { verificationsRouter } from './routes/verifications.js';
import { recoveriesRouter } from './routes/recoveries.js';
import { messagesRouter } from './routes/messages.js';
import { notificationsRouter } from './routes/notifications.js';
import { adminRouter } from './routes/admin.js';
import { visionRouter } from './routes/vision.js';

export function createApp() {
  const app = express();
  const env = getEnv();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const isDev = env.nodeEnv === 'development' || env.nodeEnv === 'test';
    const host = req.headers.host;
    const isSameHost =
      Boolean(origin) &&
      Boolean(host) &&
      (origin === `https://${host}` || origin === `http://${host}`);

    const isAllowed =
      !origin ||
      isDev ||
      isSameHost ||
      (env.hasExplicitCorsOrigin && env.corsOrigins.includes(origin));

    return cors({
      origin: isAllowed ? origin || true : false,
      credentials: true,
    })(req, res, next);
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/api', generalApiLimiter);
  app.use('/api', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/uploads', uploadsRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/verifications', verificationsRouter);
  app.use('/api/recoveries', recoveriesRouter);
  app.use('/api', messagesRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/vision', visionRouter);

  // Serve built frontend in production (Cloud Run single container)
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
