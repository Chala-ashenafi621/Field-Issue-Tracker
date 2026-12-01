import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { withOptionalTransaction } from '../config/db.js';
import { userRepository } from '../repositories/user.repository.js';
import { activityService } from './activity.service.js';
import { conflict, forbidden, unauthorized } from '../utils/errors.js';
import type { UserRole } from '../constants/domain.js';

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  email: string;
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
}

export const authService = {
  async registerFieldWorker(input: { fullName: string; email: string; password: string }) {
    const normalizedEmail = input.email.toLowerCase().trim();
    const existing = await userRepository.findByEmail(normalizedEmail);
    if (existing) {
      throw conflict('An account with this email already exists', undefined, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    const user = await withOptionalTransaction(async (session) => {
      // Public registration is strictly restricted to FIELD_WORKER
      const created = await userRepository.create(
        {
          fullName: input.fullName,
          email: normalizedEmail,
          passwordHash,
          role: 'FIELD_WORKER',
          accountStatus: 'ACTIVE',
        },
        session
      );

      await activityService.record(
        {
          actorId: created._id,
          actorRole: created.role,
          action: 'USER_REGISTERED',
          description: `Field worker ${created.fullName} registered an account`,
          metadata: { email: created.email },
        },
        session
      );

      return created;
    });

    const token = signAuthToken({
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
    });

    return { user: user.toJSON(), token };
  },

  async login(input: { email: string; password: string }) {
    const normalizedEmail = input.email.toLowerCase().trim();
    const user = await userRepository.findByEmail(normalizedEmail, true);
    if (!user) {
      throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (user.accountStatus !== 'ACTIVE') {
      throw forbidden('Your account is currently inactive. Contact an administrator.');
    }

    user.lastLoginAt = new Date();
    await user.save();

    await activityService.record({
      actorId: user._id,
      actorRole: user.role,
      action: 'USER_LOGGED_IN',
      description: `${user.fullName} logged in`,
      metadata: { role: user.role },
    });

    const token = signAuthToken({
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
    });

    return { user: user.toJSON(), token };
  },

  async logout(user?: { id: string; role: UserRole; fullName: string }) {
    if (user) {
      await activityService.record({
        actorId: user.id,
        actorRole: user.role,
        action: 'USER_LOGGED_OUT',
        description: `${user.fullName} logged out`,
      });
    }
  },

  async getCurrentUser(userId: string) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw unauthorized('User account no longer exists');
    }
    if (user.accountStatus !== 'ACTIVE') {
      throw forbidden('Account is inactive');
    }
    return user.toJSON();
  },
};
