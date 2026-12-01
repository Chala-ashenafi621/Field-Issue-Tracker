import type { ClientSession } from 'mongoose';
import mongoose from 'mongoose';
import { SyncLog, type SyncLogDocument, type SyncOperation, type SyncResult } from '../models/SyncLog.js';

export const syncLogRepository = {
  async create(
    data: {
      reportLocalId: string;
      reportId?: mongoose.Types.ObjectId | string | null;
      userId: mongoose.Types.ObjectId | string;
      operation: SyncOperation;
      result: SyncResult;
      errorMessage?: string;
      attemptCount?: number;
      timestamp?: Date;
    },
    session: ClientSession | null = null
  ): Promise<SyncLogDocument> {
    const [created] = await SyncLog.create(
      [
        {
          reportLocalId: data.reportLocalId,
          reportId: data.reportId ?? null,
          userId: data.userId,
          operation: data.operation,
          result: data.result,
          errorMessage: data.errorMessage,
          attemptCount: data.attemptCount ?? 1,
          timestamp: data.timestamp ?? new Date(),
        },
      ],
      session ? { session } : undefined
    );
    return created;
  },

  async list(filter: { userId?: string; result?: SyncResult }, page: number, limit: number) {
    const query: Record<string, unknown> = {};
    if (filter.userId) query.userId = filter.userId;
    if (filter.result) query.result = filter.result;

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      SyncLog.find(query)
        .populate('userId', 'fullName email role')
        .populate('reportId', 'localId category status')
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      SyncLog.countDocuments(query).exec(),
    ]);

    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  },
};
