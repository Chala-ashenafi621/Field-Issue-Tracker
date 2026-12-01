import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { withOptionalTransaction } from '../config/db.js';
import type { AccountStatus, ActivityAction, UserRole } from '../constants/domain.js';
import { userRepository } from '../repositories/user.repository.js';
import { activityService } from './activity.service.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';

function getCoordinatorId(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === 'object' && '_id' in val) {
    return String((val as { _id: unknown })._id);
  }
  return String(val);
}

export const userService = {
  async listUsers(
    actor: { id: string; role: UserRole },
    filter: {
      role?: UserRole;
      accountStatus?: AccountStatus;
      assignedCoordinator?: string;
      search?: string;
    },
    page: number,
    limit: number
  ) {
    if (actor.role === 'COORDINATOR') {
      // Coordinators can ONLY list field workers assigned to their own team
      return userRepository.list(
        {
          role: 'FIELD_WORKER',
          accountStatus: filter.accountStatus,
          assignedCoordinator: actor.id,
          search: filter.search,
        },
        page,
        limit
      );
    }

    return userRepository.list(filter, page, limit);
  },

  async getUserById(actor: { id: string; role: UserRole }, id: string) {
    const user = await userRepository.findById(id);
    if (!user) {
      throw notFound('User not found');
    }

    if (actor.role === 'COORDINATOR') {
      const coordId = getCoordinatorId(user.assignedCoordinator);
      if (user.role !== 'FIELD_WORKER' || coordId !== actor.id) {
        throw forbidden('Coordinators can only view workers assigned to their own team');
      }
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
      assignedCoordinatorId?: string;
    }
  ) {
    const normalizedEmail = input.email.toLowerCase().trim();
    const existing = await userRepository.findByEmail(normalizedEmail);
    if (existing) {
      throw conflict('A user with this email already exists', undefined, 'EMAIL_EXISTS');
    }

    let coordinatorObjId: mongoose.Types.ObjectId | null = null;
    if (input.role === 'FIELD_WORKER' && input.assignedCoordinatorId) {
      const coord = await userRepository.findById(input.assignedCoordinatorId);
      if (!coord || coord.role !== 'COORDINATOR' || coord.accountStatus !== 'APPROVED') {
        throw badRequest('Assigned Coordinator must be an approved Coordinator account');
      }
      coordinatorObjId = coord._id;
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const now = new Date();

    const created = await withOptionalTransaction(async (session) => {
      const user = await userRepository.create(
        {
          fullName: input.fullName,
          email: normalizedEmail,
          passwordHash,
          role: input.role,
          accountStatus: input.accountStatus,
          assignedCoordinator: coordinatorObjId,
          approvedBy: input.accountStatus === 'APPROVED' ? actor.id : null,
          approvalDate: input.accountStatus === 'APPROVED' ? now : null,
          accountStatusHistory: [
            {
              previousStatus: null,
              newStatus: input.accountStatus,
              changedBy: new mongoose.Types.ObjectId(actor.id),
              assignedCoordinator: coordinatorObjId,
              reason: 'Account provisioned by Administrator',
              changedAt: now,
            },
          ],
        },
        session
      );

      await activityService.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'USER_CREATED',
          description: `Administrator created ${user.role} account for ${user.fullName} (${user.accountStatus})`,
          metadata: {
            targetUserId: user._id.toString(),
            targetRole: user.role,
            accountStatus: user.accountStatus,
          },
        },
        session
      );

      return user;
    });

    const populated = await userRepository.findById(created._id.toString());
    return (populated ?? created).toJSON();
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
    nextStatus: AccountStatus,
    reason?: string
  ) {
    const user = await userRepository.findById(targetUserId);
    if (!user) {
      throw notFound('User not found');
    }

    // Strict hierarchy checks
    if (actor.role === 'COORDINATOR') {
      const coordId = getCoordinatorId(user.assignedCoordinator);
      if (user.role !== 'FIELD_WORKER') {
        throw forbidden('Only an Administrator can approve, reject, or manage Coordinator accounts');
      }
      if (coordId !== actor.id) {
        throw forbidden('You cannot approve, reject, or manage workers belonging to another Coordinator');
      }
      if (nextStatus === 'PENDING_APPROVAL') {
        throw badRequest('Cannot revert an account back to PENDING_APPROVAL');
      }
    }

    if (targetUserId === actor.id && nextStatus !== 'APPROVED') {
      throw badRequest('You cannot suspend, reject, or deactivate your own active account');
    }

    if (user.role === 'ADMIN' && user.accountStatus === 'APPROVED' && nextStatus !== 'APPROVED') {
      const activeAdmins = await userRepository.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw badRequest('Cannot deactivate or suspend the last active administrator account');
      }
    }

    const previousStatus = user.accountStatus;
    const now = new Date();

    user.accountStatus = nextStatus;

    if (nextStatus === 'APPROVED') {
      user.approvedBy = new mongoose.Types.ObjectId(actor.id);
      user.approvalDate = now;
      user.rejectionReason = undefined;
    } else if (nextStatus === 'REJECTED') {
      user.rejectedBy = new mongoose.Types.ObjectId(actor.id);
      user.rejectionDate = now;
      user.rejectionReason = reason;
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    } else if (nextStatus === 'SUSPENDED' || nextStatus === 'INACTIVE') {
      if (reason) user.rejectionReason = reason;
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    }

    user.accountStatusHistory.push({
      previousStatus,
      newStatus: nextStatus,
      changedBy: new mongoose.Types.ObjectId(actor.id),
      reason,
      assignedCoordinator: user.assignedCoordinator
        ? new mongoose.Types.ObjectId(getCoordinatorId(user.assignedCoordinator)!)
        : null,
      changedAt: now,
    });

    await user.save();

    let action: ActivityAction = 'USER_UPDATED';
    if (nextStatus === 'APPROVED' && previousStatus === 'PENDING_APPROVAL') action = 'USER_APPROVED';
    else if (nextStatus === 'APPROVED') action = 'USER_REACTIVATED';
    else if (nextStatus === 'REJECTED') action = 'USER_REJECTED';
    else if (nextStatus === 'SUSPENDED') action = 'USER_SUSPENDED';
    else if (nextStatus === 'INACTIVE') action = 'USER_DEACTIVATED';

    await activityService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action,
      description: `${actor.role} changed ${user.fullName} (${user.role}) status from ${previousStatus} to ${nextStatus}${reason ? `: ${reason}` : ''}`,
      metadata: {
        targetUserId: user._id.toString(),
        targetRole: user.role,
        previousStatus,
        newStatus: nextStatus,
        reason,
      },
    });

    const populated = await userRepository.findById(user._id.toString());
    return (populated ?? user).toJSON();
  },

  async assignOrTransferWorker(
    actor: { id: string; role: UserRole },
    workerId: string,
    coordinatorId: string,
    reason?: string
  ) {
    if (actor.role !== 'ADMIN') {
      throw forbidden('Only Administrators can assign or transfer workers between Coordinators');
    }

    const worker = await userRepository.findById(workerId);
    if (!worker) {
      throw notFound('Field Worker not found');
    }
    if (worker.role !== 'FIELD_WORKER') {
      throw badRequest('Only Field Worker accounts can be assigned to a Coordinator');
    }

    const coordinator = await userRepository.findById(coordinatorId);
    if (!coordinator || coordinator.role !== 'COORDINATOR' || coordinator.accountStatus !== 'APPROVED') {
      throw badRequest('Target Coordinator must be an approved Coordinator account');
    }

    const previousCoordId = getCoordinatorId(worker.assignedCoordinator);
    const isTransfer = Boolean(previousCoordId && previousCoordId !== coordinatorId);
    const now = new Date();

    worker.assignedCoordinator = coordinator._id;
    worker.accountStatusHistory.push({
      previousStatus: worker.accountStatus,
      newStatus: worker.accountStatus,
      changedBy: new mongoose.Types.ObjectId(actor.id),
      assignedCoordinator: coordinator._id,
      reason:
        reason ||
        (isTransfer
          ? `Transferred to Coordinator ${coordinator.fullName}`
          : `Assigned to Coordinator ${coordinator.fullName}`),
      changedAt: now,
    });

    await worker.save();

    await activityService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: isTransfer ? 'WORKER_TRANSFERRED' : 'WORKER_ASSIGNED_TO_COORDINATOR',
      description: `${isTransfer ? 'Transferred' : 'Assigned'} worker ${worker.fullName} to Coordinator ${coordinator.fullName}`,
      metadata: {
        workerId: worker._id.toString(),
        previousCoordinatorId: previousCoordId,
        newCoordinatorId: coordinator._id.toString(),
        reason,
      },
    });

    const populated = await userRepository.findById(worker._id.toString());
    return (populated ?? worker).toJSON();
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

    if (user.role === 'ADMIN' && newRole !== 'ADMIN' && user.accountStatus === 'APPROVED') {
      const activeAdmins = await userRepository.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw badRequest('Cannot demote the last active administrator');
      }
    }

    const previousRole = user.role;
    user.role = newRole;
    if (newRole !== 'FIELD_WORKER') {
      user.assignedCoordinator = null;
    }
    await user.save();

    await activityService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'USER_ROLE_CHANGED',
      description: `Changed role for ${user.fullName} from ${previousRole} to ${newRole}`,
      metadata: { targetUserId: user._id.toString(), previousRole, newRole },
    });

    const populated = await userRepository.findById(user._id.toString());
    return (populated ?? user).toJSON();
  },
};
