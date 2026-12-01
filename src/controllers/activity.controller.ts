import type { NextFunction, Request, Response } from 'express';
import type { ActivityAction } from '../constants/domain.js';
import { activityService } from '../services/activity.service.js';
import { sendSuccess } from '../utils/response.js';

export const activityController = {
  async listActivities(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
      const action = req.query.action as ActivityAction | undefined;

      const result = await activityService.listActivities(req.user!, { action }, page, limit);
      sendSuccess(res, result.items, 200, undefined, {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      });
    } catch (err) {
      next(err);
    }
  },

  async listReportActivities(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
      const result = await activityService.listReportActivities(
        req.user!,
        String(req.params.reportId),
        page,
        limit
      );
      sendSuccess(res, result.items, 200, undefined, {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      });
    } catch (err) {
      next(err);
    }
  },
};
