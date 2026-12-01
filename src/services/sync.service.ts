import mongoose from 'mongoose';
import { withOptionalTransaction } from '../config/db.js';
import type {
  ReportCategory,
  ReportPriority,
  ReportStatus,
  UserRole,
} from '../constants/domain.js';
import { Report } from '../models/Report.js';
import { SyncLog } from '../models/SyncLog.js';
import { reportRepository } from '../repositories/report.repository.js';
import { syncLogRepository } from '../repositories/syncLog.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { activityService } from './activity.service.js';

export interface SyncItemInput {
  localId: string;
  operation: 'CREATE' | 'UPDATE' | 'SUBMIT' | 'RESUBMIT';
  title?: string;
  category: ReportCategory;
  description: string;
  location: string;
  priority: ReportPriority;
  status: ReportStatus;
  photoDataUrl?: string;
  photoName?: string;
  reportedAt: Date;
  baseVersion?: number;
  clientUpdatedAt?: Date;
  correctionNote?: string;
  attemptCount: number;
}

export interface SyncItemResult {
  localId: string;
  outcome: 'SYNCED' | 'DUPLICATE_IDEMPOTENT' | 'CONFLICT' | 'FAILED';
  report?: Record<string, unknown>;
  errorCode?: string;
  message: string;
}

function getOwnerId(createdBy: unknown): string {
  if (createdBy && typeof createdBy === 'object' && '_id' in createdBy) {
    return String((createdBy as { _id: unknown })._id);
  }
  return String(createdBy);
}

export const syncService = {
  async syncReportsBatch(
    actor: { id: string; role: UserRole },
    items: SyncItemInput[]
  ): Promise<{ results: SyncItemResult[]; serverUpdates: Record<string, unknown>[] }> {
    const results: SyncItemResult[] = [];
    const now = new Date();

    await activityService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'SYNC_STARTED',
      description: `Started batch synchronization of ${items.length} report(s)`,
      metadata: { count: items.length },
    });

    for (const item of items) {
      try {
        const existing = await reportRepository.findByLocalId(item.localId);

        if (!existing) {
          // New offline report: only Draft or Submitted allowed from client
          const safeInitialStatus: 'Draft' | 'Submitted' =
            item.status === 'Draft' ? 'Draft' : 'Submitted';

          if (item.status !== 'Draft' && item.status !== 'Submitted') {
            await syncLogRepository.create({
              reportLocalId: item.localId,
              userId: actor.id,
              operation: item.operation,
              result: 'FAILED',
              errorMessage: `Invalid initial status "${item.status}" for offline report`,
              attemptCount: item.attemptCount,
            });
            results.push({
              localId: item.localId,
              outcome: 'FAILED',
              errorCode: 'INVALID_INITIAL_STATUS',
              message: `Offline created reports can only be Draft or Submitted (received "${item.status}").`,
            });
            continue;
          }

          const resolvedTitle =
            item.title?.trim() || `${item.category} Issue — ${item.location}`.slice(0, 160);

          const created = await withOptionalTransaction(async (session) => {
            const report = await reportRepository.create(
              {
                localId: item.localId,
                title: resolvedTitle,
                category: item.category,
                description: item.description,
                location: item.location,
                priority: item.priority,
                status: safeInitialStatus,
                photoDataUrl: item.photoDataUrl,
                photoName: item.photoName,
                reportedAt: item.reportedAt,
                createdBy: new mongoose.Types.ObjectId(actor.id),
                assignedTo: null,
                version: 1,
                lastSyncedAt: now,
                statusHistory: [
                  {
                    previousStatus: null,
                    newStatus: safeInitialStatus,
                    changedBy: new mongoose.Types.ObjectId(actor.id),
                    changedAt: now,
                  },
                ],
              },
              session
            );

            await syncLogRepository.create(
              {
                reportLocalId: item.localId,
                reportId: report._id,
                userId: actor.id,
                operation: item.operation,
                result: 'SUCCESS',
                attemptCount: item.attemptCount,
              },
              session
            );

            await activityService.record(
              {
                reportId: report._id,
                actorId: actor.id,
                actorRole: actor.role,
                action: safeInitialStatus === 'Submitted' ? 'REPORT_SUBMITTED' : 'REPORT_CREATED',
                description: `Synchronized offline ${safeInitialStatus.toLowerCase()} report (${item.category})`,
                metadata: { localId: item.localId, attemptCount: item.attemptCount },
              },
              session
            );

            return report;
          });

          const populated = await reportRepository.findById(created._id.toString());
          results.push({
            localId: item.localId,
            outcome: 'SYNCED',
            report: (populated ?? created).toJSON(),
            message: 'Report synchronized to server',
          });
          continue;
        }

        // Existing report found by localId -> verify ownership
        if (getOwnerId(existing.createdBy) !== actor.id) {
          await syncLogRepository.create({
            reportLocalId: item.localId,
            reportId: existing._id,
            userId: actor.id,
            operation: item.operation,
            result: 'FAILED',
            errorMessage: 'Report belongs to another user',
            attemptCount: item.attemptCount,
          });
          results.push({
            localId: item.localId,
            outcome: 'FAILED',
            errorCode: 'FORBIDDEN',
            message: 'Cannot modify a report owned by another user',
          });
          continue;
        }

        // Idempotent retry of a CREATE/SUBMIT that already succeeded earlier (e.g. interrupted sync)
        if (
          item.operation === 'CREATE' ||
          (item.operation === 'SUBMIT' &&
            existing.version === 1 &&
            existing.status === item.status &&
            !item.baseVersion)
        ) {
          await syncLogRepository.create({
            reportLocalId: item.localId,
            reportId: existing._id,
            userId: actor.id,
            operation: item.operation,
            result: 'DUPLICATE_IDEMPOTENT',
            attemptCount: item.attemptCount,
          });
          results.push({
            localId: item.localId,
            outcome: 'DUPLICATE_IDEMPOTENT',
            report: existing.toJSON(),
            message: 'Report was already synchronized; returned authoritative server record',
          });
          continue;
        }

        // Conflict checks: server is authoritative for coordinator-controlled statuses & versions
        const coordinatorControlled = ['Assigned', 'In Progress', 'Resolved', 'Reopened'].includes(
          existing.status
        );
        const versionMismatch =
          item.baseVersion !== undefined && item.baseVersion < existing.version;

        if (coordinatorControlled || versionMismatch) {
          const reason = coordinatorControlled
            ? `Server report is already "${existing.status}" (coordinator-controlled). Server state preserved.`
            : `Version conflict: client baseVersion ${item.baseVersion} is behind server version ${existing.version}.`;

          await syncLogRepository.create({
            reportLocalId: item.localId,
            reportId: existing._id,
            userId: actor.id,
            operation: 'CONFLICT_CHECK',
            result: 'CONFLICT',
            errorMessage: reason,
            attemptCount: item.attemptCount,
          });

          await activityService.record({
            reportId: existing._id,
            actorId: actor.id,
            actorRole: actor.role,
            action: 'SYNC_CONFLICT',
            description: reason,
            metadata: {
              localId: item.localId,
              serverStatus: existing.status,
              serverVersion: existing.version,
              clientBaseVersion: item.baseVersion,
            },
          });

          results.push({
            localId: item.localId,
            outcome: 'CONFLICT',
            report: existing.toJSON(),
            errorCode: 'SYNC_CONFLICT',
            message: reason,
          });
          continue;
        }

        // Eligible update on Draft, Draft->Submitted, or Rejected->Submitted (RESUBMIT)
        const canUpdateDraft = existing.status === 'Draft';
        const canResubmitRejected =
          existing.status === 'Rejected' && item.operation === 'RESUBMIT';

        if (!canUpdateDraft && !canResubmitRejected) {
          await syncLogRepository.create({
            reportLocalId: item.localId,
            reportId: existing._id,
            userId: actor.id,
            operation: item.operation,
            result: 'CONFLICT',
            errorMessage: `Report in status "${existing.status}" cannot be modified via offline update`,
            attemptCount: item.attemptCount,
          });
          results.push({
            localId: item.localId,
            outcome: 'CONFLICT',
            report: existing.toJSON(),
            errorCode: 'SYNC_CONFLICT',
            message: `Report is currently "${existing.status}" on the server and cannot be overwritten.`,
          });
          continue;
        }

        const updated = await withOptionalTransaction(async (session) => {
          const previousStatus = existing.status;
          if (item.title) existing.title = item.title;
          existing.category = item.category;
          existing.description = item.description;
          existing.location = item.location;
          existing.priority = item.priority;
          if (item.photoDataUrl !== undefined) existing.photoDataUrl = item.photoDataUrl;
          if (item.photoName !== undefined) existing.photoName = item.photoName;
          existing.reportedAt = item.reportedAt;
          existing.version += 1;
          existing.lastSyncedAt = now;

          if (canResubmitRejected || (canUpdateDraft && item.status === 'Submitted')) {
            existing.status = 'Submitted';
            if (canResubmitRejected) {
              existing.correctionNote = item.correctionNote || 'Resubmitted after offline correction';
            }
            existing.statusHistory.push({
              previousStatus,
              newStatus: 'Submitted',
              changedBy: new mongoose.Types.ObjectId(actor.id),
              reason: canResubmitRejected ? existing.correctionNote : undefined,
              changedAt: now,
            });
          }

          await existing.save(session ? { session } : undefined);

          await syncLogRepository.create(
            {
              reportLocalId: item.localId,
              reportId: existing._id,
              userId: actor.id,
              operation: item.operation,
              result: 'SUCCESS',
              attemptCount: item.attemptCount,
            },
            session
          );

          await activityService.record(
            {
              reportId: existing._id,
              actorId: actor.id,
              actorRole: actor.role,
              action: canResubmitRejected
                ? 'REPORT_RESUBMITTED'
                : existing.status === 'Submitted' && previousStatus === 'Draft'
                  ? 'REPORT_SUBMITTED'
                  : 'REPORT_EDITED',
              description: `Synchronized update for report (${existing.category})`,
              metadata: { localId: item.localId, version: existing.version },
            },
            session
          );

          return existing;
        });

        const refreshed = await reportRepository.findById(updated._id.toString());
        results.push({
          localId: item.localId,
          outcome: 'SYNCED',
          report: (refreshed ?? updated).toJSON(),
          message: 'Report update synchronized',
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unexpected synchronization failure';
        await syncLogRepository.create({
          reportLocalId: item.localId,
          userId: actor.id,
          operation: item.operation,
          result: 'FAILED',
          errorMessage: message,
          attemptCount: item.attemptCount,
        });
        results.push({
          localId: item.localId,
          outcome: 'FAILED',
          errorCode: 'SYNC_ITEM_ERROR',
          message,
        });
      }
    }

    const failedCount = results.filter((r) => r.outcome === 'FAILED').length;
    await activityService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: failedCount > 0 ? 'SYNC_FAILED' : 'SYNC_COMPLETED',
      description: `Synchronization finished: ${results.length - failedCount} succeeded/resolved, ${failedCount} failed`,
      metadata: { total: results.length, failedCount },
    });

    // Fetch authoritative server state scoped to user role/team
    let queryFilter: Record<string, unknown> = {};
    if (actor.role === 'FIELD_WORKER') {
      queryFilter = { createdBy: actor.id };
    } else if (actor.role === 'COORDINATOR') {
      const teamIds = await userRepository.findTeamWorkerIds(actor.id);
      queryFilter = {
        status: { $ne: 'Draft' },
        $or: [{ createdBy: { $in: teamIds } }, { assignedTo: actor.id }],
      };
    }

    const serverReports = await Report.find(queryFilter)
      .populate('createdBy', 'fullName email role')
      .populate('assignedTo', 'fullName email role')
      .sort({ updatedAt: -1 })
      .limit(200)
      .exec();

    return {
      results,
      serverUpdates: serverReports.map((r) => r.toJSON()),
    };
  },

  async getSyncStatus(actor: { id: string; role: UserRole }) {
    const userFilter = actor.role === 'ADMIN' ? {} : { userId: actor.id };
    const [totalSyncs, successCount, duplicateCount, conflictCount, failedCount, latestLog] =
      await Promise.all([
        SyncLog.countDocuments(userFilter).exec(),
        SyncLog.countDocuments({ ...userFilter, result: 'SUCCESS' }).exec(),
        SyncLog.countDocuments({ ...userFilter, result: 'DUPLICATE_IDEMPOTENT' }).exec(),
        SyncLog.countDocuments({ ...userFilter, result: 'CONFLICT' }).exec(),
        SyncLog.countDocuments({ ...userFilter, result: 'FAILED' }).exec(),
        SyncLog.findOne(userFilter).sort({ timestamp: -1 }).exec(),
      ]);

    return {
      totalSyncs,
      successCount,
      duplicateCount,
      conflictCount,
      failedCount,
      lastSyncAt: latestLog?.timestamp || null,
    };
  },

  async getSyncLogs(
    actor: { id: string; role: UserRole },
    filter: { result?: 'SUCCESS' | 'FAILED' | 'CONFLICT' | 'DUPLICATE_IDEMPOTENT' },
    page: number,
    limit: number
  ) {
    if (actor.role === 'COORDINATOR') {
      const teamIds = await userRepository.findTeamWorkerIds(actor.id);
      const query: Record<string, unknown> = {
        userId: { $in: [...teamIds, actor.id] },
      };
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
    }

    return syncLogRepository.list(
      {
        userId: actor.role === 'ADMIN' ? undefined : actor.id,
        result: filter.result,
      },
      page,
      limit
    );
  },
};
