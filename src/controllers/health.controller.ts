import type { Request, Response } from 'express';
import { getDatabaseStatus, pingDatabase } from '../config/db.js';

export const healthController = {
  async getHealth(_req: Request, res: Response): Promise<void> {
    let dbStatus = getDatabaseStatus();
    let isConnected = dbStatus === 'connected';

    if (isConnected) {
      const alive = await pingDatabase();
      if (!alive) {
        isConnected = false;
        dbStatus = 'disconnected';
      }
    }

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
