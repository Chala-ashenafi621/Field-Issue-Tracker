import bcrypt from 'bcryptjs';
import { withOptionalTransaction } from '../config/db.js';
import type { AccountStatus, UserRole } from '../constants/domain.js';
import { userRepository } from '../repositories/user.repository.js';
import { activityService } from './activity.service.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';

export const userService = {
  async listUsers(
    filter: { role?: UserRole; accountStatus?: AccountStatus; search?: string },
    page: number,
    limit: number
  ) {
    return userRepository.list(filter, page, limit);
  },

  async getUserById(id: string) {
    const user = await userRepository.findById(id);
    if (!user) {
      throw notFound('User not found');
    }
    return user.toJSON();
  },

  async createUser(
    actor: { id: string; role: UserRole },
    input: {
      fullName: string;
      email: string;
      password: string;
      role: UserRole;
      accountStatus: AccountStatus;
    }
  ) {
    const normalizedEmail = input.email.toLowerCase().trim();
    const existing = await userRepository.findByEmail(normalizedEmail);
    if (existing) {
      throw conflict('A user with this email already exists', undefined, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    const created = await withOptionalTransaction(async (session) => {
      const user = await userRepository.create(
        {
          fullName: input.fullName,
          email: normalizedEmail,
          passwordHash,
          role: input.role,
          accountStatus: input.accountStatus,
        },
        session
      );

      await activityService.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'USER_CREATED',
          description: `Administrator created ${user.role} account for ${user.fullName}`,
          metadata: { targetUserId: user._id.toString(), targetRole: user.role },
        },
        session
      );

      return user;
    });

    return created.toJSON();
  },

  async updateUser(
    actor: { id: string; role: UserRole },
    targetUserId: string,
    input: { fullName?: string; email?: string }
  ) {
    const user = await userRepository.findById(targetUserId);
    if (!user) {
      throw notFound('User not found');
    }

    if (input.email) {
      const normalizedEmail = input.email.toLowerCase().trim();
      const existing = await userRepository.findByEmail(normalizedEmail);
      if (existing && existing._id.toString() !== targetUserId) {
        throw conflict('Email address is already in use', undefined, 'EMAIL_EXISTS');
      }
      user.email = normalizedEmail;
    }

    if (input.fullName) {
      user.fullName = input.fullName;
    }

    await user.save();

    await activityService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'USER_UPDATED',
      description: `Updated profile details for ${user.fullName}`,
      metadata: { targetUserId: user._id.toString() },
    });

    return user.toJSON();
  },

  async updateUserStatus(
    actor: { id: string; role: UserRole },
    targetUserId: string,
    accountStatus: AccountStatus
  ) {
    const user = await userRepository.findById(targetUserId);
    if (!user) {
      throw notFound('User not found');
    }

    if (targetUserId === actor.id && accountStatus === 'INACTIVE') {
      throw badRequest('You cannot deactivate your own active administrator account');
    }

    if (user.role === 'ADMIN' && user.accountStatus === 'ACTIVE' && accountStatus === 'INACTIVE') {
      const activeAdmins = await userRepository.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw badRequest('Cannot deactivate the last active administrator account');
      }
    }

    user.accountStatus = accountStatus;
    await user.save();

    await activityService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: accountStatus === 'ACTIVE' ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      description: `${accountStatus === 'ACTIVE' ? 'Activated' : 'Deactivated'} account for ${user.fullName}`,
      metadata: { targetUserId: user._id.toString(), accountStatus },
    });

    return user.toJSON();
  },

  async updateUserRole(
    actor: { id: string; role: UserRole },
    targetUserId: string,
    newRole: UserRole
  ) {
    const user = await userRepository.findById(targetUserId);
    if (!user) {
      throw notFound('User not found');
    }

    if (targetUserId === actor.id) {
      throw forbidden('Users cannot change their own role');
    }

    if (user.role === 'ADMIN' && newRole !== 'ADMIN' && user.accountStatus === 'ACTIVE') {
      const activeAdmins = await userRepository.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw badRequest('Cannot demote the last active administrator');
      }
    }

    const previousRole = user.role;
    user.role = newRole;
    await user.save();

    await activityService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'USER_ROLE_CHANGED',
      description: `Changed role for ${user.fullName} from ${previousRole} to ${newRole}`,
      metadata: { targetUserId: user._id.toString(), previousRole, newRole },
    });

    return user.toJSON();
  },
};
