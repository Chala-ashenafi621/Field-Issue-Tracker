import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { authService } from '../services/auth.service.js';
import { sendSuccess } from '../utils/response.js';

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

export const authController = {
  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { user, token } = await authService.registerFieldWorker(req.body);
      res.cookie(env.cookieName, token, getCookieOptions());
      sendSuccess(res, { user, offlineSessionTtlHours: env.offlineSessionTtlHours }, 201, 'Registration successful');
    } catch (err) {
      next(err);
    }
  },

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { user, token } = await authService.login(req.body);
      res.cookie(env.cookieName, token, getCookieOptions());
      sendSuccess(res, { user, offlineSessionTtlHours: env.offlineSessionTtlHours }, 200, 'Login successful');
    } catch (err) {
      next(err);
    }
  },

  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await authService.logout(req.user);
      res.clearCookie(env.cookieName, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.cookieSecure,
        path: '/',
      });
      sendSuccess(res, { loggedOut: true }, 200, 'Logged out successfully');
    } catch (err) {
      next(err);
    }
  },

  async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await authService.getCurrentUser(req.user!.id);
      sendSuccess(res, { user, offlineSessionTtlHours: env.offlineSessionTtlHours });
    } catch (err) {
      next(err);
    }
  },
};
