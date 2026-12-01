import mongoose from 'mongoose';
import type { ClientSession } from 'mongoose';
import type { ActivityAction, UserRole } from '../constants/domain.js';
import { Activity } from '../models/Activity.js';
import { Report } from '../models/Report.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { reportRepository } from '../repositories/report.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { forbidden, notFound } from '../utils/errors.js';

const SENSITIVE_KEYS = new Set(['password', 'passwordhash', 'token', 'jwt', 'secret', 'cookie', 'resettok']);

function stripSensitiveMetadata(metadata: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) continue;
    clean[key] = value;
  }
  return clean;
}

export const activityService = {
  async record(
    params: {
      reportId?: mongoose.Types.ObjectId | string | null;
      actorId: mongoose.Types.ObjectId | string;
      actorRole: UserRole;
      action: ActivityAction;
      description: string;
      metadata?: Record<string, unknown>;
    },
    session: ClientSession | null = null
  ) {
    return activityRepository.create(
      {
        ...params,
        metadata: stripSensitiveMetadata(params.metadata ?? {}),
      },
      session
    );
  },

  async listActivities(
    user: { id: string; role: UserRole },
    filter: { action?: ActivityAction },
    page: number,
    limit: number
  ) {
    if (user.role === 'ADMIN') {
      return activityRepository.list(filter, page, limit);
    }

    if (user.role === 'COORDINATOR') {
      const teamIds = await userRepository.findTeamWorkerIds(user.id);
      const teamReportIds = await Report.find({
        $or: [{ createdBy: { $in: teamIds } }, { assignedTo: user.id }],
      })
        .distinct('_id')
        .exec();

      const query: Record<string, unknown> = {
        $or: [
          { actorId: user.id },
          { actorId: { $in: teamIds } },
          { reportId: { $in: teamReportIds } },
        ],
      };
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
    }

    // Field workers only see their own activities or activities on reports they created
    const workerReportIds = await Report.find({ createdBy: user.id }).distinct('_id').exec();
    const query: Record<string, unknown> = {
      $or: [{ actorId: user.id }, { reportId: { $in: workerReportIds } }],
    };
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

  async listReportActivities(
    user: { id: string; role: UserRole },
    reportId: string,
    page: number,
    limit: number
  ) {
    const report = await reportRepository.findById(reportId);
    if (!report) {
      throw notFound('Report not found');
    }

    const ownerId =
      typeof report.createdBy === 'object' && '_id' in report.createdBy
        ? report.createdBy._id.toString()
        : String(report.createdBy);

    if (user.role === 'FIELD_WORKER' && ownerId !== user.id) {
      throw forbidden('You can only view activity for your own reports');
    }
    if (user.role === 'COORDINATOR') {
      if (report.status === 'Draft') {
        throw forbidden('Draft reports are private to their creator');
      }
      const teamIds = await userRepository.findTeamWorkerIds(user.id);
      const assignedId =
        report.assignedTo && typeof report.assignedTo === 'object' && '_id' in report.assignedTo
          ? report.assignedTo._id.toString()
          : report.assignedTo
            ? String(report.assignedTo)
            : null;
      if (assignedId !== user.id && !teamIds.some((id) => id.toString() === ownerId)) {
        throw forbidden('You can only view activity for reports in your team');
      }
    }

    return activityRepository.list({ reportId }, page, limit);
  },
};
