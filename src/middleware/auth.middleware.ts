import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { userRepository } from '../repositories/user.repository.js';
import { verifyAuthToken } from '../services/auth.service.js';
import { forbidden, unauthorized } from '../utils/errors.js';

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

    if (user.accountStatus !== 'ACTIVE') {
      throw forbidden('Account is inactive');
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    };

    next();
  } catch (err) {
    if (err instanceof Error && (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError')) {
      next(unauthorized('Invalid or expired authentication token'));
      return;
    }
    next(err);
  }
}
