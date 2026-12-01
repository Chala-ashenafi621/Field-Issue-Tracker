import type { NextFunction, Request, Response } from 'express';
import { reportService } from '../services/report.service.js';
import { sendSuccess } from '../utils/response.js';

export const reportController = {
  async listReports(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const q = res.locals.validatedQuery as Parameters<typeof reportService.listReports>[1];
      const result = await reportService.listReports(req.user!, q);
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

  async getReportById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const report = await reportService.getReportById(req.user!, String(req.params.id));
      sendSuccess(res, report);
    } catch (err) {
      next(err);
    }
  },

  async createReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { report, duplicate } = await reportService.createReport(req.user!, req.body);
      sendSuccess(
        res,
        report,
        duplicate ? 200 : 201,
        duplicate ? 'Existing report returned (idempotent)' : 'Report created successfully',
        { duplicate }
      );
    } catch (err) {
      next(err);
    }
  },

  async updateReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const report = await reportService.updateReport(req.user!, String(req.params.id), req.body);
      sendSuccess(res, report, 200, 'Report updated successfully');
    } catch (err) {
      next(err);
    }
  },

  async updateReportStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const report = await reportService.updateReportStatus(
        req.user!,
        String(req.params.id),
        req.body
      );
      sendSuccess(res, report, 200, 'Report status updated');
    } catch (err) {
      next(err);
    }
  },

  async deleteReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await reportService.deleteReport(req.user!, String(req.params.id));
      sendSuccess(res, { deleted: true }, 200, 'Draft report deleted');
    } catch (err) {
      next(err);
    }
  },
};
