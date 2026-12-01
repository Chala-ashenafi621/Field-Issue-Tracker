import type { Request, Response } from 'express';
import { getDatabaseStatus } from '../config/db.js';

export const healthController = {
  getHealth(_req: Request, res: Response): void {
    const dbStatus = getDatabaseStatus();
    const isConnected = dbStatus === 'connected';

    res.status(isConnected ? 200 : 503).json({
      success: isConnected,
      ...(isConnected ? {} : { message: `Database is ${dbStatus}` }),
      data: {
        status: isConnected ? 'ok' : 'degraded',
        uptimeSeconds: Math.round(process.uptime()),
        database: dbStatus,
        timestamp: new Date().toISOString(),
      },
    });
  },
};
