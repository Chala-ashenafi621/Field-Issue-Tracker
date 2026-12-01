import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../constants/domain.js';
import { forbidden, unauthorized } from '../utils/errors.js';

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(unauthorized('Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(forbidden(`Access denied for role ${req.user.role}`));
      return;
    }

    next();
  };
}
