import type { ClientSession } from 'mongoose';
import { User, type UserDocument } from '../models/User.js';
import type { AccountStatus, UserRole } from '../constants/domain.js';

export interface UserFilter {
  role?: UserRole;
  accountStatus?: AccountStatus;
  search?: string;
}

export const userRepository = {
  async findByEmail(email: string, includePassword = false): Promise<UserDocument | null> {
    const query = User.findOne({ email: email.toLowerCase().trim() });
    if (includePassword) {
      query.select('+passwordHash');
    }
    return query.exec();
  },

  async findById(id: string): Promise<UserDocument | null> {
    return User.findById(id).exec();
  },

  async create(
    data: {
      fullName: string;
      email: string;
      passwordHash: string;
      role: UserRole;
      accountStatus: AccountStatus;
    },
    session: ClientSession | null = null
  ): Promise<UserDocument> {
    const [created] = await User.create([data], session ? { session } : undefined);
    return created;
  },

  async countActiveAdmins(): Promise<number> {
    return User.countDocuments({ role: 'ADMIN', accountStatus: 'ACTIVE' }).exec();
  },

  async list(filter: UserFilter, page: number, limit: number) {
    const query: Record<string, unknown> = {};
    if (filter.role) query.role = filter.role;
    if (filter.accountStatus) query.accountStatus = filter.accountStatus;
    if (filter.search) {
      const regex = new RegExp(filter.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ fullName: regex }, { email: regex }];
    }

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      User.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).exec(),
      User.countDocuments(query).exec(),
    ]);

    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  },

  async getStats() {
    const [totalUsers, fieldWorkers, coordinators, admins, activeUsers, inactiveUsers] =
      await Promise.all([
        User.countDocuments().exec(),
        User.countDocuments({ role: 'FIELD_WORKER' }).exec(),
        User.countDocuments({ role: 'COORDINATOR' }).exec(),
        User.countDocuments({ role: 'ADMIN' }).exec(),
        User.countDocuments({ accountStatus: 'ACTIVE' }).exec(),
        User.countDocuments({ accountStatus: 'INACTIVE' }).exec(),
      ]);

    return {
      totalUsers,
      fieldWorkers,
      coordinators,
      admins,
      activeUsers,
      inactiveUsers,
    };
  },
};
