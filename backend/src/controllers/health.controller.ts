import type { Request, Response } from 'express';
import { getDatabaseStatus } from '../config/db.js';
import { sendSuccess } from '../utils/response.js';

export const healthController = {
  getHealth(_req: Request, res: Response): void {
    const dbStatus = getDatabaseStatus();
    sendSuccess(res, {
      status: dbStatus === 'connected' ? 'ok' : 'degraded',
      uptimeSeconds: Math.round(process.uptime()),
      database: dbStatus,
      timestamp: new Date().toISOString(),
    });
  },
};
