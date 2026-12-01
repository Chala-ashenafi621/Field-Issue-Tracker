import crypto from 'crypto';
import mongoose from 'mongoose';
import { withOptionalTransaction } from '../config/db.js';
import {
  isValidStatusTransition,
  type ReportCategory,
  type ReportPriority,
  type ReportStatus,
  type UserRole,
} from '../constants/domain.js';
import { Report, type ReportDocument } from '../models/Report.js';
import { reportRepository } from '../repositories/report.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { activityService } from './activity.service.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';

function getOwnerId(report: ReportDocument): string {
  if (typeof report.createdBy === 'object' && '_id' in report.createdBy) {
    return report.createdBy._id.toString();
  }
  return String(report.createdBy);
}

function getAssignedToId(report: ReportDocument): string | null {
  if (!report.assignedTo) return null;
  if (typeof report.assignedTo === 'object' && '_id' in report.assignedTo) {
    return report.assignedTo._id.toString();
  }
  return String(report.assignedTo);
}

async function assertCoordinatorCanAccessReport(coordinatorId: string, report: ReportDocument) {
  if (report.status === 'Draft') {
    throw forbidden('Draft reports are private to their creator');
  }
  const ownerId = getOwnerId(report);
  const assignedToId = getAssignedToId(report);
  if (assignedToId === coordinatorId) return;

  const teamIds = await userRepository.findTeamWorkerIds(coordinatorId);
  const inTeam = teamIds.some((id) => id.toString() === ownerId);
  if (!inTeam) {
    throw forbidden('You can only access reports submitted by workers assigned to your team');
  }
}

export const reportService = {
  async createReport(
    actor: { id: string; role: UserRole },
    input: {
      localId?: string;
      title?: string;
      category: ReportCategory;
      description: string;
      location: string;
      priority: ReportPriority;
      status: 'Draft' | 'Submitted';
      photoDataUrl?: string;
      photoName?: string;
      reportedAt?: Date;
    }
  ) {
    const localId = input.localId || crypto.randomUUID();
    const resolvedTitle =
      input.title?.trim() || `${input.category} Issue — ${input.location}`.slice(0, 160);

    const existing = await reportRepository.findByLocalId(localId);
    if (existing) {
      if (getOwnerId(existing) !== actor.id) {
        throw conflict('Report UUID already exists for another user', undefined, 'DUPLICATE_LOCAL_ID');
      }
      return { report: existing.toJSON(), duplicate: true };
    }

    const now = new Date();
    const created = await withOptionalTransaction(async (session) => {
      const report = await reportRepository.create(
        {
          localId,
          title: resolvedTitle,
          category: input.category,
          description: input.description,
          location: input.location,
          priority: input.priority,
          status: input.status,
          photoDataUrl: input.photoDataUrl,
          photoName: input.photoName,
          reportedAt: input.reportedAt || now,
          createdBy: new mongoose.Types.ObjectId(actor.id),
          assignedTo: null,
          version: 1,
          lastSyncedAt: now,
          statusHistory: [
            {
              previousStatus: null,
              newStatus: input.status,
              changedBy: new mongoose.Types.ObjectId(actor.id),
              changedAt: now,
            },
          ],
        },
        session
      );

      await activityService.record(
        {
          reportId: report._id,
          actorId: actor.id,
          actorRole: actor.role,
          action: input.status === 'Submitted' ? 'REPORT_SUBMITTED' : 'REPORT_CREATED',
          description: `${input.status === 'Submitted' ? 'Submitted' : 'Saved draft'} ${input.category} report at ${input.location}`,
          metadata: { localId, status: input.status, priority: input.priority },
        },
        session
      );

      return report;
    });

    const populated = await reportRepository.findById(created._id.toString());
    return { report: (populated ?? created).toJSON(), duplicate: false };
  },

  async listReports(
    actor: { id: string; role: UserRole },
    query: {
      status?: ReportStatus;
      category?: ReportCategory;
      priority?: ReportPriority;
      assignedTo?: string;
      createdBy?: string;
      search?: string;
      sortBy: string;
      sortOrder: 'asc' | 'desc';
      page: number;
      limit: number;
    }
  ) {
    const filter: Record<string, unknown> = {};
    if (query.category) filter.category = query.category;
    if (query.priority) filter.priority = query.priority;
    if (query.assignedTo) filter.assignedTo = query.assignedTo;
    if (query.search) {
      const regex = new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: regex }, { description: regex }, { location: regex }, { localId: regex }];
    }

    if (actor.role === 'FIELD_WORKER') {
      filter.createdBy = actor.id;
      if (query.status) filter.status = query.status;
    } else if (actor.role === 'COORDINATOR') {
      if (query.status === 'Draft') {
        throw forbidden('Coordinators cannot access private field-worker drafts');
      }
      const teamIds = await userRepository.findTeamWorkerIds(actor.id);
      if (query.createdBy) {
        const allowed = teamIds.some((id) => id.toString() === query.createdBy);
        if (!allowed) {
          throw forbidden('Cannot filter by workers outside your assigned team');
        }
        filter.createdBy = query.createdBy;
      } else {
        filter.$and = [
          {
            $or: [{ createdBy: { $in: teamIds } }, { assignedTo: actor.id }],
          },
        ];
      }
      filter.status = query.status ? query.status : { $ne: 'Draft' };
    } else {
      if (query.createdBy) filter.createdBy = query.createdBy;
      if (query.status) filter.status = query.status;
    }

    const skip = (query.page - 1) * query.limit;
    const sortDir = query.sortOrder === 'asc' ? 1 : -1;

    const [items, total] = await Promise.all([
      Report.find(filter)
        .populate('createdBy', 'fullName email role assignedCoordinator')
        .populate('assignedTo', 'fullName email role')
        .sort({ [query.sortBy]: sortDir })
        .skip(skip)
        .limit(query.limit)
        .exec(),
      Report.countDocuments(filter).exec(),
    ]);

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };
  },

  async getReportById(actor: { id: string; role: UserRole }, reportId: string) {
    const report = await reportRepository.findById(reportId);
    if (!report) {
      throw notFound('Report not found');
    }

    const ownerId = getOwnerId(report);
    if (actor.role === 'FIELD_WORKER' && ownerId !== actor.id) {
      throw forbidden('You can only view your own reports');
    }
    if (actor.role === 'COORDINATOR') {
      await assertCoordinatorCanAccessReport(actor.id, report);
    }

    return report.toJSON();
  },

  async updateReport(
    actor: { id: string; role: UserRole },
    reportId: string,
    input: {
      title?: string;
      category?: ReportCategory;
      description?: string;
      location?: string;
      priority?: ReportPriority;
      photoDataUrl?: string;
      photoName?: string;
      reportedAt?: Date;
      version?: number;
      resubmit?: boolean;
      correctionNote?: string;
    }
  ) {
    const report = await reportRepository.findById(reportId);
    if (!report) {
      throw notFound('Report not found');
    }

    const ownerId = getOwnerId(report);
    if (ownerId !== actor.id && actor.role !== 'ADMIN') {
      throw forbidden('Only the report owner can edit this report');
    }

    if (input.version !== undefined && input.version !== report.version) {
      throw conflict(
        'Report was modified on the server. Refresh to see the latest version.',
        { serverVersion: report.version, currentStatus: report.status },
        'VERSION_CONFLICT'
      );
    }

    const isDraftEdit = report.status === 'Draft';
    const isRejectedResubmit = report.status === 'Rejected' && input.resubmit === true;

    if (!isDraftEdit && !isRejectedResubmit) {
      throw badRequest(
        'Submitted or active reports cannot be silently edited. Rejected reports require explicit resubmission.',
        undefined,
        'REPORT_NOT_EDITABLE'
      );
    }

    const now = new Date();
    const updated = await withOptionalTransaction(async (session) => {
      if (input.title) report.title = input.title;
      if (input.category) report.category = input.category;
      if (input.description) report.description = input.description;
      if (input.location) report.location = input.location;
      if (input.priority) report.priority = input.priority;
      if (input.photoDataUrl !== undefined) report.photoDataUrl = input.photoDataUrl;
      if (input.photoName !== undefined) report.photoName = input.photoName;
      if (input.reportedAt) report.reportedAt = input.reportedAt;
      report.version += 1;
      report.lastSyncedAt = now;

      if (isRejectedResubmit) {
        const previousStatus = report.status;
        report.status = 'Submitted';
        report.correctionNote = input.correctionNote || 'Corrected and resubmitted by field worker';
        report.statusHistory.push({
          previousStatus,
          newStatus: 'Submitted',
          changedBy: new mongoose.Types.ObjectId(actor.id),
          reason: report.correctionNote,
          changedAt: now,
        });
      }

      await report.save(session ? { session } : undefined);

      await activityService.record(
        {
          reportId: report._id,
          actorId: actor.id,
          actorRole: actor.role,
          action: isRejectedResubmit ? 'REPORT_RESUBMITTED' : 'REPORT_EDITED',
          description: isRejectedResubmit
            ? `Corrected and resubmitted rejected report (${report.category})`
            : `Updated draft report (${report.category})`,
          metadata: { version: report.version, status: report.status },
        },
        session
      );

      return report;
    });

    const refreshed = await reportRepository.findById(updated._id.toString());
    return (refreshed ?? updated).toJSON();
  },

  async updateReportStatus(
    actor: { id: string; role: UserRole },
    reportId: string,
    input: {
      status: ReportStatus;
      assignedTo?: string;
      reason?: string;
      version?: number;
    }
  ) {
    const report = await reportRepository.findById(reportId);
    if (!report) {
      throw notFound('Report not found');
    }

    if (actor.role === 'COORDINATOR') {
      await assertCoordinatorCanAccessReport(actor.id, report);
    }

    if (input.version !== undefined && input.version !== report.version) {
      throw conflict(
        'Report status has changed on the server',
        { serverVersion: report.version, currentStatus: report.status },
        'VERSION_CONFLICT'
      );
    }

    const ownerId = getOwnerId(report);
    const fromStatus = report.status;
    const toStatus = input.status;

    if (!isValidStatusTransition(fromStatus, toStatus)) {
      throw badRequest(
        `Invalid status transition from "${fromStatus}" to "${toStatus}"`,
        { fromStatus, toStatus },
        'INVALID_STATUS_TRANSITION'
      );
    }

    if (toStatus === 'Submitted') {
      if (ownerId !== actor.id) {
        throw forbidden('Only the report creator can submit or resubmit their report');
      }
    } else {
      if (actor.role !== 'COORDINATOR' && actor.role !== 'ADMIN') {
        throw forbidden('Only coordinators or administrators can perform workflow reviews and status updates');
      }
    }

    if (toStatus === 'Assigned') {
      if (!input.assignedTo) {
        throw badRequest('assignedTo coordinator is required');
      }
      const assignee = await userRepository.findById(input.assignedTo);
      if (!assignee || assignee.accountStatus !== 'APPROVED') {
        throw badRequest('Assigned user must be an approved active account');
      }
      if (assignee.role !== 'COORDINATOR' && assignee.role !== 'ADMIN') {
        throw badRequest('Reports can only be assigned to an approved coordinator or administrator');
      }
      if (actor.role === 'COORDINATOR' && assignee._id.toString() !== actor.id) {
        throw forbidden('Coordinators can only assign team reports to themselves; Administrators handle cross-coordinator transfers');
      }
    }

    const now = new Date();
    const updated = await withOptionalTransaction(async (session) => {
      report.status = toStatus;
      report.version += 1;
      report.lastSyncedAt = now;

      if (toStatus === 'Assigned' && input.assignedTo) {
        report.assignedTo = new mongoose.Types.ObjectId(input.assignedTo);
      }
      if (toStatus === 'Rejected') {
        report.rejectionReason = input.reason;
      }
      if (toStatus === 'Reopened') {
        report.reopenReason = input.reason;
      }

      report.statusHistory.push({
        previousStatus: fromStatus,
        newStatus: toStatus,
        changedBy: new mongoose.Types.ObjectId(actor.id),
        reason: input.reason,
        changedAt: now,
      });

      await report.save(session ? { session } : undefined);

      let action:
        | 'REPORT_SUBMITTED'
        | 'REPORT_RESUBMITTED'
        | 'REPORT_ASSIGNED'
        | 'REPORT_REJECTED'
        | 'REPORT_RESOLVED'
        | 'REPORT_REOPENED'
        | 'REPORT_STATUS_CHANGED' = 'REPORT_STATUS_CHANGED';

      if (toStatus === 'Submitted' && fromStatus === 'Draft') action = 'REPORT_SUBMITTED';
      else if (toStatus === 'Submitted' && fromStatus === 'Rejected') action = 'REPORT_RESUBMITTED';
      else if (toStatus === 'Assigned') action = 'REPORT_ASSIGNED';
      else if (toStatus === 'Rejected') action = 'REPORT_REJECTED';
      else if (toStatus === 'Resolved') action = 'REPORT_RESOLVED';
      else if (toStatus === 'Reopened') action = 'REPORT_REOPENED';

      await activityService.record(
        {
          reportId: report._id,
          actorId: actor.id,
          actorRole: actor.role,
          action,
          description: `Report status changed from ${fromStatus} to ${toStatus}${input.reason ? `: ${input.reason}` : ''}`,
          metadata: {
            previousStatus: fromStatus,
            newStatus: toStatus,
            assignedTo: input.assignedTo,
            reason: input.reason,
          },
        },
        session
      );

      return report;
    });

    const refreshed = await reportRepository.findById(updated._id.toString());
    return (refreshed ?? updated).toJSON();
  },

  async deleteReport(actor: { id: string; role: UserRole }, reportId: string) {
    const report = await reportRepository.findById(reportId);
    if (!report) {
      throw notFound('Report not found');
    }

    const ownerId = getOwnerId(report);
    if (ownerId !== actor.id && actor.role !== 'ADMIN') {
      throw forbidden('You do not have permission to delete this report');
    }

    if (report.status !== 'Draft') {
      throw badRequest('Only Draft reports can be deleted');
    }

    await withOptionalTransaction(async (session) => {
      await activityService.record(
        {
          reportId: report._id,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'REPORT_DELETED',
          description: `Deleted draft report (${report.category} at ${report.location})`,
          metadata: { localId: report.localId },
        },
        session
      );
      await reportRepository.deleteById(reportId, session);
    });
  },
};
