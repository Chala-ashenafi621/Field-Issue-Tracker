import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import activityRoutes from './routes/activity.routes.js';
import authRoutes from './routes/auth.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import healthRoutes from './routes/health.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import reportRoutes from './routes/report.routes.js';
import syncRoutes from './routes/sync.routes.js';
import userRoutes from './routes/user.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function buildAllowedOrigins(): Set<string> {
  const origins = new Set<string>(
    env.corsOrigin
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean)
  );
  if (env.appBaseUrl) {
    origins.add(env.appBaseUrl.replace(/\/$/, ''));
  }
  for (const vercelHost of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (vercelHost && vercelHost.trim()) {
      origins.add(`https://${vercelHost.trim().replace(/^https?:\/\//, '')}`);
    }
  }
  return origins;
}

export function createApp() {
  const app = express();
  const allowedOrigins = buildAllowedOrigins();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );
  app.use(
    cors((req, callback) => {
      const origin = req.header('Origin');
      if (!origin) {
        callback(null, { origin: false, credentials: true });
        return;
      }

      const host = req.header('Host');
      const proto = req.header('X-Forwarded-Proto') || req.protocol;
      const sameOrigin = host ? origin === `${proto}://${host}` : false;

      if (sameOrigin || allowedOrigins.has(origin)) {
        callback(null, { origin: true, credentials: true });
        return;
      }

      callback(null, { origin: false, credentials: true });
    })
  );
  app.use(express.json({ limit: '4mb' }));
  app.use(cookieParser());

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/sync', syncRoutes);
  app.use('/api/activities', activityRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/dashboard', dashboardRoutes);

  app.use('/api', notFoundHandler);

  // Serve the compiled Vite production build from dist/public when present
  const publicDistDir = path.resolve(__dirname, 'public');
  const indexHtmlPath = path.join(publicDistDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    app.use(express.static(publicDistDir));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.sendFile(indexHtmlPath);
        return;
      }
      next();
    });
  } else {
    app.use(notFoundHandler);
  }

  app.use(errorHandler);

  return app;
}
