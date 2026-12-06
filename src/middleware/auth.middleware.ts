import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { userRepository } from '../repositories/user.repository.js';
import { verifyAuthToken } from '../services/auth.service.js';
import { AppError, forbidden, unauthorized } from '../utils/errors.js';

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[env.cookieName];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    return token.length > 0 ? token : null;
  }

  return null;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw unauthorized('Authentication token missing');
    }

    const payload = verifyAuthToken(token);
    const user = await userRepository.findById(payload.sub);
    if (!user) {
      throw unauthorized('User account not found');
    }

    if (user.accountStatus !== 'APPROVED') {
      throw new AppError(
        403,
        `ACCOUNT_${user.accountStatus}`,
        user.accountStatus === 'PENDING_APPROVAL'
          ? 'Your account is pending approval'
          : user.accountStatus === 'REJECTED'
            ? `Your account registration was rejected${user.rejectionReason ? `: ${user.rejectionReason}` : ''}`
            : `Your account is ${user.accountStatus.toLowerCase()}. Contact an administrator.`,
        { accountStatus: user.accountStatus, rejectionReason: user.rejectionReason }
      );
    }

    if ((payload.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
      throw unauthorized('Session has been invalidated. Please sign in again.');
    }

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      mustChangePassword: Boolean(user.mustChangePassword),
    };

    next();
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError')
    ) {
      next(unauthorized('Invalid or expired authentication token'));
      return;
    }
    next(err);
  }
}

export function requirePasswordUpdated(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (req.user?.mustChangePassword) {
    next(
      forbidden(
        'Initial password must be changed before accessing this resource',
        'PASSWORD_CHANGE_REQUIRED'
      )
    );
    return;
  }
  next();
}
