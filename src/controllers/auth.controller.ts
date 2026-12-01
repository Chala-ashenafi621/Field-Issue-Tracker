import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { authService } from '../services/auth.service.js';
import { sendSuccess } from '../utils/response.js';

function getCookieOptions(rememberMe = true) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.cookieSecure,
    ...(rememberMe ? { maxAge: 7 * 24 * 60 * 60 * 1000 } : {}),
    path: '/',
  };
}

export const authController = {
  async listApprovedCoordinators(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const coordinators = await authService.listApprovedCoordinators();
      sendSuccess(res, coordinators);
    } catch (err) {
      next(err);
    }
  },

  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.register(req.body);
      sendSuccess(
        res,
        result,
        201,
        'Registration submitted. Your account is pending approval before sign-in.'
      );
    } catch (err) {
      next(err);
    }
  },

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { user, token, rememberMe } = await authService.login(req.body);
      res.cookie(env.cookieName, token, getCookieOptions(rememberMe));
      sendSuccess(
        res,
        { user, offlineSessionTtlHours: env.offlineSessionTtlHours },
        200,
        'Login successful'
      );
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

  async forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await authService.forgotPassword(req.body.email);
      sendSuccess(res, data, 200, data.message);
    } catch (err) {
      next(err);
    }
  },

  async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await authService.resetPassword(req.body.token, req.body.password);
      sendSuccess(res, data, 200, 'Password reset successful. You may now sign in.');
    } catch (err) {
      next(err);
    }
  },

  async changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { user, token } = await authService.changePassword(
        req.user!.id,
        req.body.currentPassword,
        req.body.newPassword
      );
      res.cookie(env.cookieName, token, getCookieOptions());
      sendSuccess(res, { user }, 200, 'Password changed successfully');
    } catch (err) {
      next(err);
    }
  },
};
