import type { NextFunction, Request, Response } from 'express';
import type { AccountStatus, UserRole } from '../constants/domain.js';
import { User } from '../models/User.js';
import { userService } from '../services/user.service.js';
import { sendSuccess } from '../utils/response.js';

export const userController = {
  async listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const q = res.locals.validatedQuery as {
        role?: UserRole;
        accountStatus?: AccountStatus;
        assignedCoordinator?: string;
        search?: string;
        page: number;
        limit: number;
      };
      const result = await userService.listUsers(
        req.user!,
        {
          role: q.role,
          accountStatus: q.accountStatus,
          assignedCoordinator: q.assignedCoordinator,
          search: q.search,
        },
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

  async listAssignees(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.user?.role === 'COORDINATOR') {
        sendSuccess(res, [
          { _id: req.user.id, fullName: req.user.fullName, role: req.user.role },
        ]);
        return;
      }

      const assignees = await User.find({
        role: { $in: ['COORDINATOR', 'ADMIN'] },
        accountStatus: 'APPROVED',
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
      const user = await userService.getUserById(req.user!, String(req.params.id));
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
        req.body.accountStatus,
        req.body.reason
      );
      sendSuccess(res, user, 200, 'Account status updated');
    } catch (err) {
      next(err);
    }
  },

  async assignCoordinator(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await userService.assignOrTransferWorker(
        req.user!,
        String(req.params.id),
        req.body.coordinatorId,
        req.body.reason
      );
      sendSuccess(res, user, 200, 'Worker Coordinator assignment updated');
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
