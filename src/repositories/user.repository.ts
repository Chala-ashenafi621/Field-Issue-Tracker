import type { ClientSession } from 'mongoose';
import mongoose from 'mongoose';
import {
  User,
  type IAccountStatusHistoryEntry,
  type UserDocument,
} from '../models/User.js';
import type { AccountStatus, UserRole } from '../constants/domain.js';

export interface UserFilter {
  role?: UserRole;
  accountStatus?: AccountStatus;
  assignedCoordinator?: string;
  search?: string;
}

export const userRepository = {
  async findByEmail(email: string, includePassword = false): Promise<UserDocument | null> {
    const query = User.findOne({ email: email.toLowerCase().trim() })
      .populate('assignedCoordinator', 'fullName email role accountStatus');
    if (includePassword) {
      query.select('+passwordHash');
    }
    return query.exec();
  },

  async findById(id: string): Promise<UserDocument | null> {
    return User.findById(id)
      .populate('assignedCoordinator', 'fullName email role accountStatus')
      .populate('approvedBy', 'fullName email')
      .populate('rejectedBy', 'fullName email')
      .exec();
  },

  async create(
    data: {
      fullName: string;
      email: string;
      passwordHash: string;
      role: UserRole;
      accountStatus: AccountStatus;
      assignedCoordinator?: mongoose.Types.ObjectId | string | null;
      approvedBy?: mongoose.Types.ObjectId | string | null;
      approvalDate?: Date | null;
      mustChangePassword?: boolean;
      accountStatusHistory?: IAccountStatusHistoryEntry[];
    },
    session: ClientSession | null = null
  ): Promise<UserDocument> {
    const [created] = await User.create([data], session ? { session } : undefined);
    return created;
  },

  async countActiveAdmins(): Promise<number> {
    return User.countDocuments({ role: 'ADMIN', accountStatus: 'APPROVED' }).exec();
  },

  async findTeamWorkerIds(coordinatorId: string): Promise<mongoose.Types.ObjectId[]> {
    const workers = await User.find({
      role: 'FIELD_WORKER',
      assignedCoordinator: coordinatorId,
    })
      .select('_id')
      .exec();
    return workers.map((w) => w._id);
  },

  async listApprovedCoordinators() {
    return User.find({ role: 'COORDINATOR', accountStatus: 'APPROVED' })
      .select('_id fullName')
      .sort({ fullName: 1 })
      .exec();
  },

  async list(filter: UserFilter, page: number, limit: number) {
    const query: Record<string, unknown> = {};
    if (filter.role) query.role = filter.role;
    if (filter.accountStatus) query.accountStatus = filter.accountStatus;
    if (filter.assignedCoordinator) query.assignedCoordinator = filter.assignedCoordinator;
    if (filter.search) {
      const regex = new RegExp(filter.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ fullName: regex }, { email: regex }];
    }

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      User.find(query)
        .populate('assignedCoordinator', 'fullName email role accountStatus')
        .populate('approvedBy', 'fullName')
        .populate('rejectedBy', 'fullName')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      User.countDocuments(query).exec(),
    ]);

    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  },

  async getStats() {
    const [
      totalUsers,
      totalCoordinators,
      pendingCoordinators,
      approvedCoordinators,
      totalWorkers,
      pendingWorkers,
      approvedWorkers,
      activeUsers,
      inactiveUsers,
    ] = await Promise.all([
      User.countDocuments().exec(),
      User.countDocuments({ role: 'COORDINATOR' }).exec(),
      User.countDocuments({ role: 'COORDINATOR', accountStatus: 'PENDING_APPROVAL' }).exec(),
      User.countDocuments({ role: 'COORDINATOR', accountStatus: 'APPROVED' }).exec(),
      User.countDocuments({ role: 'FIELD_WORKER' }).exec(),
      User.countDocuments({ role: 'FIELD_WORKER', accountStatus: 'PENDING_APPROVAL' }).exec(),
      User.countDocuments({ role: 'FIELD_WORKER', accountStatus: 'APPROVED' }).exec(),
      User.countDocuments({ accountStatus: 'APPROVED' }).exec(),
      User.countDocuments({ accountStatus: { $ne: 'APPROVED' } }).exec(),
    ]);

    return {
      totalUsers,
      totalCoordinators,
      pendingCoordinators,
      approvedCoordinators,
      fieldWorkers: totalWorkers,
      totalWorkers,
      pendingWorkers,
      approvedWorkers,
      coordinators: totalCoordinators,
      activeUsers,
      inactiveUsers,
    };
  },
};
