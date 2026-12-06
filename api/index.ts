/// <reference path="../src/types/express.d.ts" />
import type { Request, Response } from 'express';
import { createApp } from '../src/app.js';
import { bootstrapInitialAdmin } from '../src/config/bootstrapAdmin.js';
import { connectDatabase } from '../src/config/db.js';

const app = createApp();

let initPromise: Promise<void> | null = null;

async function ensureServerlessInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await connectDatabase();
      await bootstrapInitialAdmin();
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export default async function handler(req: Request, res: Response): Promise<void> {
  try {
    await ensureServerlessInitialized();
  } catch (err) {
    console.error('[Vercel Serverless Initialization Error]', err);
    res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database connection could not be established',
      },
    });
    return;
  }

  await new Promise<void>((resolve) => {
    res.once('finish', resolve);
    res.once('close', resolve);
    app(req, res);
  });
}
