import type { NextFunction, Request, Response } from 'express';
import { User } from '../models/User.js';
import { userService } from '../services/user.service.js';
import { sendSuccess } from '../utils/response.js';

export const userController = {
  async listUsers(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const q = res.locals.validatedQuery as {
        role?: 'FIELD_WORKER' | 'COORDINATOR' | 'ADMIN';
        accountStatus?: 'ACTIVE' | 'INACTIVE';
        search?: string;
        page: number;
        limit: number;
      };
      const result = await userService.listUsers(
        { role: q.role, accountStatus: q.accountStatus, search: q.search },
        q.page,
        q.limit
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

  async listAssignees(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const assignees = await User.find({
        role: { $in: ['COORDINATOR', 'ADMIN'] },
        accountStatus: 'ACTIVE',
      })
        .select('_id fullName role')
        .sort({ fullName: 1 })
        .exec();
      sendSuccess(res, assignees);
    } catch (err) {
      next(err);
    }
  },

  async getUserById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await userService.getUserById(String(req.params.id));
      sendSuccess(res, user);
    } catch (err) {
      next(err);
    }
  },

  async createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await userService.createUser(req.user!, req.body);
      sendSuccess(res, user, 201, 'User created successfully');
    } catch (err) {
      next(err);
    }
  },

  async updateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await userService.updateUser(req.user!, String(req.params.id), req.body);
      sendSuccess(res, user, 200, 'User updated successfully');
    } catch (err) {
      next(err);
    }
  },

  async updateUserStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await userService.updateUserStatus(
        req.user!,
        String(req.params.id),
        req.body.accountStatus
      );
      sendSuccess(res, user, 200, 'User status updated');
    } catch (err) {
      next(err);
    }
  },

  async updateUserRole(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await userService.updateUserRole(
        req.user!,
        String(req.params.id),
        req.body.role
      );
      sendSuccess(res, user, 200, 'User role updated');
    } catch (err) {
      next(err);
    }
  },
};
