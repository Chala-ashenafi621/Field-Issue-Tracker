import type { ClientSession } from 'mongoose';
import mongoose from 'mongoose';
import { Activity, type ActivityDocument } from '../models/Activity.js';
import type { ActivityAction, UserRole } from '../constants/domain.js';

export const activityRepository = {
  async create(
    data: {
      reportId?: mongoose.Types.ObjectId | string | null;
      actorId: mongoose.Types.ObjectId | string;
      actorRole: UserRole;
      action: ActivityAction;
      description: string;
      metadata?: Record<string, unknown>;
      timestamp?: Date;
    },
    session: ClientSession | null = null
  ): Promise<ActivityDocument> {
    const [created] = await Activity.create(
      [
        {
          reportId: data.reportId ?? null,
          actorId: data.actorId,
          actorRole: data.actorRole,
          action: data.action,
          description: data.description,
          metadata: data.metadata ?? {},
          timestamp: data.timestamp ?? new Date(),
        },
      ],
      session ? { session } : undefined
    );
    return created;
  },

  async list(
    filter: { reportId?: string; actorId?: string; action?: ActivityAction },
    page: number,
    limit: number
  ) {
    const query: Record<string, unknown> = {};
    if (filter.reportId) query.reportId = filter.reportId;
    if (filter.actorId) query.actorId = filter.actorId;
    if (filter.action) query.action = filter.action;

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      Activity.find(query)
        .populate('actorId', 'fullName email role')
        .populate('reportId', 'localId category status')
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      Activity.countDocuments(query).exec(),
    ]);

    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  },
};
