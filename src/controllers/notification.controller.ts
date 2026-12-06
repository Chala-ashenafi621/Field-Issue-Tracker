import type { NextFunction, Request, Response } from 'express';
import { notificationService } from '../services/notification.service.js';
import { sendSuccess } from '../utils/response.js';

export const notificationController = {
  async listNotifications(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const unreadOnly = req.query.unreadOnly === 'true';
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

      const result = await notificationService.listForUser(req.user!.id, unreadOnly, page, limit);
      sendSuccess(res, result.items, 200, undefined, {
        total: result.total,
        unreadCount: result.unreadCount,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      });
    } catch (err) {
      next(err);
    }
  },

  async markRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updated = await notificationService.markRead(req.user!.id, String(req.params.id));
      sendSuccess(res, updated, 200, 'Notification marked as read');
    } catch (err) {
      next(err);
    }
  },

  async markAllRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await notificationService.markAllRead(req.user!.id);
      sendSuccess(res, result, 200, 'All notifications marked as read');
    } catch (err) {
      next(err);
    }
  },
};
