import type { NextFunction, Request, Response } from 'express';
import { dashboardService } from '../services/dashboard.service.js';
import { sendSuccess } from '../utils/response.js';

export const dashboardController = {
  async getWorkerDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await dashboardService.getWorkerDashboard(req.user!.id);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },

  async getCoordinatorDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await dashboardService.getCoordinatorDashboard(req.user!.id);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },

  async getAdminDashboard(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await dashboardService.getAdminDashboard();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
};
