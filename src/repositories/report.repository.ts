import type { ClientSession } from 'mongoose';
import { Report, type ReportDocument } from '../models/Report.js';
import type { ReportCategory, ReportPriority, ReportStatus } from '../constants/domain.js';

export interface ReportFilter {
  status?: ReportStatus;
  category?: ReportCategory;
  priority?: ReportPriority;
  assignedTo?: string;
  createdBy?: string;
  search?: string;
}

export const reportRepository = {
  async findById(id: string): Promise<ReportDocument | null> {
    return Report.findById(id)
      .populate('createdBy', 'fullName email role')
      .populate('assignedTo', 'fullName email role')
      .exec();
  },

  async findByLocalId(localId: string, session: ClientSession | null = null): Promise<ReportDocument | null> {
    const query = Report.findOne({ localId })
      .populate('createdBy', 'fullName email role')
      .populate('assignedTo', 'fullName email role');
    if (session) query.session(session);
    return query.exec();
  },

  async create(data: Partial<ReportDocument>, session: ClientSession | null = null): Promise<ReportDocument> {
    const [created] = await Report.create([data], session ? { session } : undefined);
    return created;
  },

  async list(
    filter: ReportFilter,
    sortBy: string,
    sortOrder: 'asc' | 'desc',
    page: number,
    limit: number
  ) {
    const query: Record<string, unknown> = {};
    if (filter.status) query.status = filter.status;
    if (filter.category) query.category = filter.category;
    if (filter.priority) query.priority = filter.priority;
    if (filter.assignedTo) query.assignedTo = filter.assignedTo;
    if (filter.createdBy) query.createdBy = filter.createdBy;
    if (filter.search) {
      const regex = new RegExp(filter.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ description: regex }, { location: regex }, { localId: regex }];
    }

    const skip = (page - 1) * limit;
    const sortDir = sortOrder === 'asc' ? 1 : -1;

    const [items, total] = await Promise.all([
      Report.find(query)
        .populate('createdBy', 'fullName email role')
        .populate('assignedTo', 'fullName email role')
        .sort({ [sortBy]: sortDir })
        .skip(skip)
        .limit(limit)
        .exec(),
      Report.countDocuments(query).exec(),
    ]);

    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  },

  async deleteById(id: string, session: ClientSession | null = null): Promise<void> {
    await Report.findByIdAndDelete(id, session ? { session } : undefined).exec();
  },
};
