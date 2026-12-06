import crypto from 'crypto';
import { withTransaction } from '../config/db.js';
import {
  isValidStatusTransition,
  type NotificationType,
  type ReportCategory,
  type ReportPriority,
  type ReportStatus,
  type UserRole,
} from '../constants/domain.js';
import type { ReportRow } from '../db/schema.js';
import { assignmentRepository } from '../repositories/assignment.repository.js';
import { reportRepository, type ReportFilter } from '../repositories/report.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { activityService } from './activity.service.js';
import { notificationService } from './notification.service.js';

async function assertCoordinatorCanAccessReport(coordinatorId: string, report: ReportRow) {
  if (report.status === 'Draft') {
    throw forbidden('Draft reports are private to their creator');
  }
  if (report.assignedToId === coordinatorId) return;

  const teamIds = await userRepository.findTeamWorkerIds(coordinatorId);
  if (!teamIds.includes(report.createdById)) {
    throw forbidden('You can only access reports submitted by workers assigned to your team');
  }
}

function getNotificationTypeForStatus(status: ReportStatus): NotificationType | null {
  switch (status) {
    case 'Assigned':
      return 'REPORT_ASSIGNED';
    case 'In Progress':
      return 'REPORT_IN_PROGRESS';
    case 'Resolved':
      return 'REPORT_RESOLVED';
    case 'Rejected':
      return 'REPORT_REJECTED';
    case 'Reopened':
      return 'REPORT_REOPENED';
    default:
      return null;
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
      if (existing.createdById !== actor.id) {
        throw conflict('Report UUID already exists for another user', undefined, 'DUPLICATE_LOCAL_ID');
      }
      const hydrated = await reportRepository.findSerializedById(existing.id);
      return { report: hydrated!, duplicate: true };
    }

    const now = new Date();
    const created = await withTransaction(async (tx) => {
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
          createdById: actor.id,
          assignedToId: null,
          version: 1,
          lastSyncedAt: now,
          statusHistoryEntry: {
            previousStatus: null,
            newStatus: input.status,
            changedById: actor.id,
            changedAt: now,
          },
        },
        tx
      );

      await activityService.record(
        {
          reportId: report.id,
          actorId: actor.id,
          actorRole: actor.role,
          action: input.status === 'Submitted' ? 'REPORT_SUBMITTED' : 'REPORT_CREATED',
          description: `${input.status === 'Submitted' ? 'Submitted' : 'Saved draft'} ${input.category} report at ${input.location}`,
          metadata: { localId, status: input.status, priority: input.priority },
        },
        tx
      );

      return report;
    });

    const populated = await reportRepository.findSerializedById(created.id);
    return { report: populated!, duplicate: false };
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
    const filter: ReportFilter = {
      category: query.category,
      priority: query.priority,
      assignedTo: query.assignedTo,
      search: query.search,
    };

    if (actor.role === 'FIELD_WORKER') {
      filter.createdBy = actor.id;
      if (query.status) filter.status = query.status;
    } else if (actor.role === 'COORDINATOR') {
      if (query.status === 'Draft') {
        throw forbidden('Coordinators cannot access private field-worker drafts');
      }
      const teamIds = await userRepository.findTeamWorkerIds(actor.id);
      if (query.createdBy) {
        if (!teamIds.includes(query.createdBy)) {
          throw forbidden('Cannot filter by workers outside your assigned team');
        }
        filter.createdBy = query.createdBy;
      } else {
        filter.teamScope = { workerIds: teamIds, coordinatorId: actor.id };
      }
      if (query.status) {
        filter.status = query.status;
      } else {
        filter.excludeDraft = true;
      }
    } else {
      if (query.createdBy) filter.createdBy = query.createdBy;
      if (query.status) filter.status = query.status;
    }

    return reportRepository.list(filter, query.sortBy, query.sortOrder, query.page, query.limit);
  },

  async getReportById(actor: { id: string; role: UserRole }, reportId: string) {
    const report = await reportRepository.findById(reportId);
    if (!report) {
      throw notFound('Report not found');
    }

    if (actor.role === 'FIELD_WORKER' && report.createdById !== actor.id) {
      throw forbidden('You can only view your own reports');
    }
    if (actor.role === 'COORDINATOR') {
      await assertCoordinatorCanAccessReport(actor.id, report);
    }

    return (await reportRepository.findSerializedById(report.id))!;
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

    if (report.createdById !== actor.id && actor.role !== 'ADMIN') {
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
    const nextVersion = report.version + 1;
    const nextCategory = input.category ?? report.category;
    const nextCorrectionNote = isRejectedResubmit
      ? input.correctionNote || 'Corrected and resubmitted by field worker'
      : report.correctionNote;

    await withTransaction(async (tx) => {
      await reportRepository.updateById(
        report.id,
        {
          ...(input.title ? { title: input.title } : {}),
          ...(input.category ? { category: input.category } : {}),
          ...(input.description ? { description: input.description } : {}),
          ...(input.location ? { location: input.location } : {}),
          ...(input.priority ? { priority: input.priority } : {}),
          ...(input.photoDataUrl !== undefined ? { photoDataUrl: input.photoDataUrl } : {}),
          ...(input.photoName !== undefined ? { photoName: input.photoName } : {}),
          ...(input.reportedAt ? { reportedAt: input.reportedAt } : {}),
          version: nextVersion,
          lastSyncedAt: now,
          ...(isRejectedResubmit
            ? {
                status: 'Submitted',
                correctionNote: nextCorrectionNote,
              }
            : {}),
        },
        tx
      );

      if (isRejectedResubmit) {
        await reportRepository.addStatusHistoryEntry(
          {
            reportId: report.id,
            previousStatus: report.status,
            newStatus: 'Submitted',
            changedById: actor.id,
            reason: nextCorrectionNote ?? undefined,
            changedAt: now,
          },
          tx
        );
      }

      await activityService.record(
        {
          reportId: report.id,
          actorId: actor.id,
          actorRole: actor.role,
          action: isRejectedResubmit ? 'REPORT_RESUBMITTED' : 'REPORT_EDITED',
          description: isRejectedResubmit
            ? `Corrected and resubmitted rejected report (${nextCategory})`
            : `Updated draft report (${nextCategory})`,
          metadata: {
            version: nextVersion,
            status: isRejectedResubmit ? 'Submitted' : report.status,
          },
        },
        tx
      );
    });

    return (await reportRepository.findSerializedById(report.id))!;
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
      if (report.createdById !== actor.id) {
        throw forbidden('Only the report creator can submit or resubmit their report');
      }
    } else if (actor.role !== 'COORDINATOR' && actor.role !== 'ADMIN') {
      throw forbidden(
        'Only coordinators or administrators can perform workflow reviews and status updates'
      );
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
      if (actor.role === 'COORDINATOR' && assignee.id !== actor.id) {
        throw forbidden(
          'Coordinators can only assign team reports to themselves; Administrators handle cross-coordinator transfers'
        );
      }
    }

    const now = new Date();
    const nextVersion = report.version + 1;

    await withTransaction(async (tx) => {
      await reportRepository.updateById(
        report.id,
        {
          status: toStatus,
          version: nextVersion,
          lastSyncedAt: now,
          ...(toStatus === 'Assigned' && input.assignedTo
            ? { assignedToId: input.assignedTo }
            : {}),
          ...(toStatus === 'Rejected' ? { rejectionReason: input.reason ?? null } : {}),
          ...(toStatus === 'Reopened' ? { reopenReason: input.reason ?? null } : {}),
        },
        tx
      );

      await reportRepository.addStatusHistoryEntry(
        {
          reportId: report.id,
          previousStatus: fromStatus,
          newStatus: toStatus,
          changedById: actor.id,
          reason: input.reason,
          changedAt: now,
        },
        tx
      );

      if (toStatus === 'Assigned' && input.assignedTo) {
        await assignmentRepository.recordReportAssignment(
          {
            reportId: report.id,
            assigneeId: input.assignedTo,
            assignedById: actor.id,
            reason: input.reason,
          },
          tx
        );
      }

      const notifType = getNotificationTypeForStatus(toStatus);
      if (notifType && report.createdById !== actor.id) {
        await notificationService.create(
          {
            recipientId: report.createdById,
            reportId: report.id,
            actorId: actor.id,
            type: notifType,
            title: `Report ${toStatus}`,
            message: `${report.title} moved from ${fromStatus} to ${toStatus}${input.reason ? `: ${input.reason}` : ''}`,
          },
          tx
        );
      }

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
          reportId: report.id,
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
        tx
      );
    });

    return (await reportRepository.findSerializedById(report.id))!;
  },

  async deleteReport(actor: { id: string; role: UserRole }, reportId: string) {
    const report = await reportRepository.findById(reportId);
    if (!report) {
      throw notFound('Report not found');
    }

    if (report.createdById !== actor.id && actor.role !== 'ADMIN') {
      throw forbidden('You do not have permission to delete this report');
    }

    if (report.status !== 'Draft') {
      throw badRequest('Only Draft reports can be deleted');
    }

    await withTransaction(async (tx) => {
      await activityService.record(
        {
          reportId: report.id,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'REPORT_DELETED',
          description: `Deleted draft report (${report.category} at ${report.location})`,
          metadata: { localId: report.localId },
        },
        tx
      );
      await reportRepository.deleteById(reportId, tx);
    });
  },
};
