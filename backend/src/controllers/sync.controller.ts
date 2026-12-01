import type { NextFunction, Request, Response } from 'express';
import { syncService } from '../services/sync.service.js';
import { sendSuccess } from '../utils/response.js';

export const syncController = {
  async syncReports(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await syncService.syncReportsBatch(req.user!, req.body.reports);
      sendSuccess(res, data, 200, 'Synchronization batch processed');
    } catch (err) {
      next(err);
    }
  },

  async getSyncStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const status = await syncService.getSyncStatus(req.user!);
      sendSuccess(res, status);
    } catch (err) {
      next(err);
    }
  },

  async getSyncLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const q = res.locals.validatedQuery as {
        result?: 'SUCCESS' | 'FAILED' | 'CONFLICT' | 'DUPLICATE_IDEMPOTENT';
        page: number;
        limit: number;
      };
      const logs = await syncService.getSyncLogs(req.user!, { result: q.result }, q.page, q.limit);
      sendSuccess(res, logs.items, 200, undefined, {
        total: logs.total,
        page: logs.page,
        limit: logs.limit,
        totalPages: logs.totalPages,
      });
    } catch (err) {
      next(err);
    }
  },
};
