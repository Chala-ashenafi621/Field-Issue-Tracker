import bcrypt from 'bcryptjs';
import { withTransaction } from '../config/db.js';
import type { AccountStatus, ActivityAction, UserRole } from '../constants/domain.js';
import { assignmentRepository } from '../repositories/assignment.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { activityService } from './activity.service.js';
import { notificationService } from './notification.service.js';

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
    const user = await userRepository.findSerializedById(id);
    if (!user) {
      throw notFound('User not found');
    }

    if (actor.role === 'COORDINATOR') {
      const coordId =
        user.assignedCoordinator && typeof user.assignedCoordinator === 'object'
          ? user.assignedCoordinator._id
          : user.assignedCoordinator;
      if (user.role !== 'FIELD_WORKER' || coordId !== actor.id) {
        throw forbidden('Coordinators can only view workers assigned to their own team');
      }
    }

    return user;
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

    let coordinatorId: string | null = null;
    if (input.role === 'FIELD_WORKER' && input.assignedCoordinatorId) {
      const coord = await userRepository.findById(input.assignedCoordinatorId);
      if (!coord || coord.role !== 'COORDINATOR' || coord.accountStatus !== 'APPROVED') {
        throw badRequest('Assigned Coordinator must be an approved Coordinator account');
      }
      coordinatorId = coord.id;
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const now = new Date();

    const created = await withTransaction(async (tx) => {
      const user = await userRepository.create(
        {
          fullName: input.fullName,
          email: normalizedEmail,
          passwordHash,
          role: input.role,
          accountStatus: input.accountStatus,
          assignedCoordinatorId: coordinatorId,
          approvedById: input.accountStatus === 'APPROVED' ? actor.id : null,
          approvalDate: input.accountStatus === 'APPROVED' ? now : null,
          statusHistoryEntry: {
            previousStatus: null,
            newStatus: input.accountStatus,
            changedById: actor.id,
            assignedCoordinatorId: coordinatorId,
            reason: 'Account provisioned by Administrator',
            changedAt: now,
          },
        },
        tx
      );

      if (input.role === 'FIELD_WORKER' && coordinatorId) {
        await assignmentRepository.recordWorkerCoordinatorAssignment(
          {
            workerId: user.id,
            coordinatorId,
            assignedById: actor.id,
            reason: 'Assigned during Administrator account creation',
          },
          tx
        );
      }

      await activityService.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'USER_CREATED',
          description: `Administrator created ${user.role} account for ${user.fullName} (${user.accountStatus})`,
          metadata: {
            targetUserId: user.id,
            targetRole: user.role,
            accountStatus: user.accountStatus,
          },
        },
        tx
      );

      return user;
    });

    return (await userRepository.findSerializedById(created.id))!;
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

    const patch: { fullName?: string; email?: string } = {};
    if (input.email) {
      const normalizedEmail = input.email.toLowerCase().trim();
      const existing = await userRepository.findByEmail(normalizedEmail);
      if (existing && existing.id !== targetUserId) {
        throw conflict('Email address is already in use', undefined, 'EMAIL_EXISTS');
      }
      patch.email = normalizedEmail;
    }

    if (input.fullName) {
      patch.fullName = input.fullName;
    }

    await withTransaction(async (tx) => {
      if (Object.keys(patch).length > 0) {
        await userRepository.updateById(user.id, patch, tx);
      }

      await activityService.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'USER_UPDATED',
          description: `Updated profile details for ${patch.fullName || user.fullName}`,
          metadata: { targetUserId: user.id },
        },
        tx
      );
    });

    return (await userRepository.findSerializedById(user.id))!;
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

    if (actor.role === 'COORDINATOR') {
      if (user.role !== 'FIELD_WORKER') {
        throw forbidden('Only an Administrator can approve, reject, or manage Coordinator accounts');
      }
      if (user.assignedCoordinatorId !== actor.id) {
        throw forbidden(
          'You cannot approve, reject, or manage workers belonging to another Coordinator'
        );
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

    const patch: Parameters<typeof userRepository.updateById>[1] = {
      accountStatus: nextStatus,
    };

    if (nextStatus === 'APPROVED') {
      patch.approvedById = actor.id;
      patch.approvalDate = now;
      patch.rejectionReason = null;
    } else if (nextStatus === 'REJECTED') {
      patch.rejectedById = actor.id;
      patch.rejectionDate = now;
      patch.rejectionReason = reason ?? null;
      patch.tokenVersion = (user.tokenVersion ?? 0) + 1;
    } else if (nextStatus === 'SUSPENDED' || nextStatus === 'INACTIVE') {
      if (reason) patch.rejectionReason = reason;
      patch.tokenVersion = (user.tokenVersion ?? 0) + 1;
    }

    let action: ActivityAction = 'USER_UPDATED';
    if (nextStatus === 'APPROVED' && previousStatus === 'PENDING_APPROVAL') action = 'USER_APPROVED';
    else if (nextStatus === 'APPROVED') action = 'USER_REACTIVATED';
    else if (nextStatus === 'REJECTED') action = 'USER_REJECTED';
    else if (nextStatus === 'SUSPENDED') action = 'USER_SUSPENDED';
    else if (nextStatus === 'INACTIVE') action = 'USER_DEACTIVATED';

    await withTransaction(async (tx) => {
      await userRepository.updateById(user.id, patch, tx);

      await userRepository.addStatusHistoryEntry(
        {
          userId: user.id,
          previousStatus,
          newStatus: nextStatus,
          changedById: actor.id,
          reason,
          assignedCoordinatorId: user.assignedCoordinatorId ?? null,
          changedAt: now,
        },
        tx
      );

      if (nextStatus === 'APPROVED' || nextStatus === 'REJECTED' || nextStatus === 'SUSPENDED') {
        const notifType =
          nextStatus === 'APPROVED'
            ? 'ACCOUNT_APPROVED'
            : nextStatus === 'REJECTED'
              ? 'ACCOUNT_REJECTED'
              : 'ACCOUNT_SUSPENDED';
        await notificationService.create(
          {
            recipientId: user.id,
            actorId: actor.id,
            type: notifType,
            title: `Account ${nextStatus.toLowerCase()}`,
            message: `Your account status changed from ${previousStatus} to ${nextStatus}${reason ? `: ${reason}` : ''}`,
          },
          tx
        );
      }

      await activityService.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action,
          description: `${actor.role} changed ${user.fullName} (${user.role}) status from ${previousStatus} to ${nextStatus}${reason ? `: ${reason}` : ''}`,
          metadata: {
            targetUserId: user.id,
            targetRole: user.role,
            previousStatus,
            newStatus: nextStatus,
            reason,
          },
        },
        tx
      );
    });

    return (await userRepository.findSerializedById(user.id))!;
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

    const previousCoordId = worker.assignedCoordinatorId;
    const isTransfer = Boolean(previousCoordId && previousCoordId !== coordinatorId);
    const now = new Date();
    const resolvedReason =
      reason ||
      (isTransfer
        ? `Transferred to Coordinator ${coordinator.fullName}`
        : `Assigned to Coordinator ${coordinator.fullName}`);

    await withTransaction(async (tx) => {
      await userRepository.updateById(
        worker.id,
        { assignedCoordinatorId: coordinator.id },
        tx
      );

      await userRepository.addStatusHistoryEntry(
        {
          userId: worker.id,
          previousStatus: worker.accountStatus,
          newStatus: worker.accountStatus,
          changedById: actor.id,
          assignedCoordinatorId: coordinator.id,
          reason: resolvedReason,
          changedAt: now,
        },
        tx
      );

      await assignmentRepository.recordWorkerCoordinatorAssignment(
        {
          workerId: worker.id,
          coordinatorId: coordinator.id,
          assignedById: actor.id,
          reason: resolvedReason,
        },
        tx
      );

      await notificationService.create(
        {
          recipientId: worker.id,
          actorId: actor.id,
          type: 'WORKER_TRANSFERRED',
          title: isTransfer ? 'Coordinator Team Transfer' : 'Coordinator Assigned',
          message: resolvedReason,
        },
        tx
      );

      await activityService.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: isTransfer ? 'WORKER_TRANSFERRED' : 'WORKER_ASSIGNED_TO_COORDINATOR',
          description: `${isTransfer ? 'Transferred' : 'Assigned'} worker ${worker.fullName} to Coordinator ${coordinator.fullName}`,
          metadata: {
            workerId: worker.id,
            previousCoordinatorId: previousCoordId,
            newCoordinatorId: coordinator.id,
            reason,
          },
        },
        tx
      );
    });

    return (await userRepository.findSerializedById(worker.id))!;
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

    await withTransaction(async (tx) => {
      await userRepository.updateById(
        user.id,
        {
          role: newRole,
          assignedCoordinatorId: newRole !== 'FIELD_WORKER' ? null : user.assignedCoordinatorId,
        },
        tx
      );

      if (newRole !== 'FIELD_WORKER') {
        await assignmentRepository.deactivateWorkerCoordinatorAssignment(user.id, tx);
      }

      await activityService.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'USER_ROLE_CHANGED',
          description: `Changed role for ${user.fullName} from ${previousRole} to ${newRole}`,
          metadata: { targetUserId: user.id, previousRole, newRole },
        },
        tx
      );
    });

    return (await userRepository.findSerializedById(user.id))!;
  },
};
