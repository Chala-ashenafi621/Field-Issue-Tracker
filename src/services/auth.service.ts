import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import type { UserRole } from '../constants/domain.js';
import { assignmentRepository } from '../repositories/assignment.repository.js';
import { passwordResetTokenRepository } from '../repositories/passwordResetToken.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { AppError, badRequest, conflict, forbidden, unauthorized } from '../utils/errors.js';
import { activityService } from './activity.service.js';
import { emailService } from './email.service.js';

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  email: string;
  tokenVersion: number;
}

export function signAuthToken(payload: AuthTokenPayload, expiresIn?: string): string {
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: (expiresIn || env.jwtExpiresIn) as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
}

function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export const authService = {
  async listApprovedCoordinators() {
    return userRepository.listApprovedCoordinators();
  },

  async register(input: {
    fullName: string;
    email: string;
    password: string;
    role: 'FIELD_WORKER' | 'COORDINATOR';
    assignedCoordinatorId?: string;
  }) {
    const normalizedEmail = input.email.toLowerCase().trim();
    const existing = await userRepository.findByEmail(normalizedEmail);
    if (existing) {
      throw conflict('An account with this email already exists', undefined, 'EMAIL_EXISTS');
    }

    if ((input.role as string) === 'ADMIN') {
      throw forbidden('Public administrator registration is not permitted');
    }

    let coordinatorId: string | null = null;
    let coordinatorName: string | null = null;

    if (input.role === 'FIELD_WORKER') {
      if (!input.assignedCoordinatorId) {
        throw badRequest('Field Workers must select an approved Coordinator');
      }
      const coordinator = await userRepository.findById(input.assignedCoordinatorId);
      if (
        !coordinator ||
        coordinator.role !== 'COORDINATOR' ||
        coordinator.accountStatus !== 'APPROVED'
      ) {
        throw badRequest(
          'Selected Coordinator is not valid or has not been approved yet',
          undefined,
          'INVALID_COORDINATOR'
        );
      }
      coordinatorId = coordinator.id;
      coordinatorName = coordinator.fullName;
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const now = new Date();

    const createdUser = await withTransaction(async (tx) => {
      const created = await userRepository.create(
        {
          fullName: input.fullName,
          email: normalizedEmail,
          passwordHash,
          role: input.role,
          accountStatus: 'PENDING_APPROVAL',
          assignedCoordinatorId: coordinatorId,
          statusHistoryEntry: {
            previousStatus: null,
            newStatus: 'PENDING_APPROVAL',
            reason:
              input.role === 'COORDINATOR'
                ? 'Coordinator registration submitted for Administrator review'
                : `Field Worker registration submitted for review (${coordinatorName || 'Coordinator'})`,
            assignedCoordinatorId: coordinatorId,
            changedAt: now,
          },
        },
        tx
      );

      if (input.role === 'FIELD_WORKER' && coordinatorId) {
        await assignmentRepository.recordWorkerCoordinatorAssignment(
          {
            workerId: created.id,
            coordinatorId,
            assignedById: created.id,
            reason: 'Initial coordinator selection during registration',
          },
          tx
        );
      }

      await activityService.record(
        {
          actorId: created.id,
          actorRole: created.role,
          action: 'USER_REGISTERED',
          description:
            input.role === 'COORDINATOR'
              ? `New Coordinator ${created.fullName} registered and is awaiting Administrator approval`
              : `New Field Worker ${created.fullName} registered under Coordinator ${coordinatorName} (pending approval)`,
          metadata: {
            email: created.email,
            role: created.role,
            accountStatus: 'PENDING_APPROVAL',
            assignedCoordinatorId: coordinatorId,
          },
        },
        tx
      );

      return created;
    });

    const populated = await userRepository.findSerializedById(createdUser.id);
    return {
      user: populated!,
      requiresApproval: true,
    };
  },

  async login(input: { email: string; password: string; rememberMe?: boolean }) {
    const normalizedEmail = input.email.toLowerCase().trim();
    const user = await userRepository.findByEmail(normalizedEmail);
    if (!user) {
      throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (user.accountStatus === 'PENDING_APPROVAL') {
      const reviewerLabel =
        user.role === 'COORDINATOR'
          ? 'an Administrator'
          : 'your assigned Coordinator or an Administrator';
      throw new AppError(
        403,
        'ACCOUNT_PENDING_APPROVAL',
        `Your ${user.role === 'COORDINATOR' ? 'Coordinator' : 'Field Worker'} account is currently PENDING_APPROVAL. Please wait for approval by ${reviewerLabel}.`,
        { accountStatus: 'PENDING_APPROVAL', role: user.role }
      );
    }

    if (user.accountStatus === 'REJECTED') {
      throw new AppError(
        403,
        'ACCOUNT_REJECTED',
        `Your account registration was rejected${user.rejectionReason ? `: ${user.rejectionReason}` : '.'}`,
        {
          accountStatus: 'REJECTED',
          rejectionReason: user.rejectionReason,
          rejectionDate: user.rejectionDate,
        }
      );
    }

    if (user.accountStatus === 'SUSPENDED') {
      throw new AppError(
        403,
        'ACCOUNT_SUSPENDED',
        `Your account has been suspended${user.rejectionReason ? `: ${user.rejectionReason}` : '. Contact an Administrator.'}`,
        { accountStatus: 'SUSPENDED', reason: user.rejectionReason }
      );
    }

    if (user.accountStatus !== 'APPROVED') {
      throw new AppError(
        403,
        'ACCOUNT_INACTIVE',
        'Your account is currently inactive. Contact your Administrator or Coordinator.',
        { accountStatus: user.accountStatus }
      );
    }

    await withTransaction(async (tx) => {
      await userRepository.updateById(user.id, { lastLoginAt: new Date() }, tx);
      await activityService.record(
        {
          actorId: user.id,
          actorRole: user.role,
          action: 'USER_LOGGED_IN',
          description: `${user.fullName} logged in`,
          metadata: { role: user.role },
        },
        tx
      );
    });

    const token = signAuthToken(
      {
        sub: user.id,
        role: user.role,
        email: user.email,
        tokenVersion: user.tokenVersion ?? 0,
      },
      input.rememberMe === false ? '12h' : env.jwtExpiresIn
    );

    const serialized = await userRepository.findSerializedById(user.id);
    return { user: serialized!, token, rememberMe: input.rememberMe !== false };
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
    const user = await userRepository.findSerializedById(userId);
    if (!user) {
      throw unauthorized('User account no longer exists');
    }
    if (user.accountStatus !== 'APPROVED') {
      throw forbidden(`Account is ${user.accountStatus}`);
    }
    return user;
  },

  async forgotPassword(email: string) {
    if (!emailService.isConfigured()) {
      throw new AppError(
        503,
        'EMAIL_NOT_CONFIGURED',
        'Password recovery email delivery is not configured on this server. Please configure SMTP settings or contact an administrator.'
      );
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await userRepository.findByEmail(normalizedEmail);

    if (user && user.accountStatus !== 'REJECTED') {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashResetToken(rawToken);
      const expiresAt = new Date(Date.now() + env.resetTokenTtlMinutes * 60 * 1000);

      await withTransaction(async (tx) => {
        await passwordResetTokenRepository.invalidateUnusedForUser(user.id, new Date(), tx);
        await passwordResetTokenRepository.create(
          {
            userId: user.id,
            tokenHash,
            expiresAt,
          },
          tx
        );
        await activityService.record(
          {
            actorId: user.id,
            actorRole: user.role,
            action: 'PASSWORD_RESET_REQUESTED',
            description: `Password reset email requested for ${user.fullName}`,
          },
          tx
        );
      });

      const resetUrl = `${env.appBaseUrl.replace(/\/$/, '')}/reset-password?token=${rawToken}`;

      await emailService.sendMail({
        to: user.email,
        subject: 'FieldTracker — Password Reset Request',
        text: `Hello ${user.fullName},\n\nYou requested a password reset. Open the link below within ${env.resetTokenTtlMinutes} minutes to set a new password:\n\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
        html: `<p>Hello ${user.fullName},</p><p>You requested a password reset for your FieldTracker account. Click the link below within ${env.resetTokenTtlMinutes} minutes:</p><p><a href="${resetUrl}">Reset your password</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
      });
    }

    return {
      message:
        'If an account is registered with that email address, a password reset link has been sent.',
    };
  },

  async resetPassword(rawToken: string, newPassword: string) {
    const tokenHash = hashResetToken(rawToken);
    const tokenDoc = await passwordResetTokenRepository.findByTokenHash(tokenHash);

    if (!tokenDoc || tokenDoc.usedAt !== null || tokenDoc.expiresAt.getTime() <= Date.now()) {
      throw badRequest(
        'This password reset link is invalid, expired, or has already been used.',
        undefined,
        'INVALID_OR_EXPIRED_TOKEN'
      );
    }

    const user = await userRepository.findById(tokenDoc.userId);
    if (!user) {
      throw badRequest('Associated user account no longer exists');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await withTransaction(async (tx) => {
      await userRepository.updateById(
        user.id,
        {
          passwordHash,
          mustChangePassword: false,
          tokenVersion: (user.tokenVersion ?? 0) + 1,
        },
        tx
      );

      await passwordResetTokenRepository.markUsed(tokenDoc.id, new Date(), tx);

      await activityService.record(
        {
          actorId: user.id,
          actorRole: user.role,
          action: 'PASSWORD_RESET_COMPLETED',
          description: `${user.fullName} completed a password reset and existing sessions were invalidated`,
        },
        tx
      );
    });

    return { reset: true };
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw unauthorized('User account not found');
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw unauthorized('Current password is incorrect', 'INVALID_CREDENTIALS');
    }

    if (currentPassword === newPassword) {
      throw badRequest('New password must be different from your current password');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    const nextTokenVersion = (user.tokenVersion ?? 0) + 1;

    await withTransaction(async (tx) => {
      await userRepository.updateById(
        user.id,
        {
          passwordHash,
          mustChangePassword: false,
          tokenVersion: nextTokenVersion,
        },
        tx
      );

      await activityService.record(
        {
          actorId: user.id,
          actorRole: user.role,
          action: 'PASSWORD_CHANGED',
          description: `${user.fullName} changed their password`,
        },
        tx
      );
    });

    const freshToken = signAuthToken({
      sub: user.id,
      role: user.role,
      email: user.email,
      tokenVersion: nextTokenVersion,
    });

    const refreshed = await userRepository.findSerializedById(user.id);
    return {
      user: refreshed!,
      token: freshToken,
    };
  },
};
