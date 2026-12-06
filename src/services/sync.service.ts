import { withTransaction } from '../config/db.js';
import type {
  ReportCategory,
  ReportPriority,
  ReportStatus,
  UserRole,
} from '../constants/domain.js';
import { reportRepository, type ReportFilter } from '../repositories/report.repository.js';
import { syncLogRepository } from '../repositories/syncLog.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { activityService } from './activity.service.js';
import { notificationService } from './notification.service.js';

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

          const created = await withTransaction(async (tx) => {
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
                createdById: actor.id,
                assignedToId: null,
                version: 1,
                lastSyncedAt: now,
                statusHistoryEntry: {
                  previousStatus: null,
                  newStatus: safeInitialStatus,
                  changedById: actor.id,
                  changedAt: now,
                },
              },
              tx
            );

            await syncLogRepository.create(
              {
                reportLocalId: item.localId,
                reportId: report.id,
                userId: actor.id,
                operation: item.operation,
                result: 'SUCCESS',
                attemptCount: item.attemptCount,
              },
              tx
            );

            await activityService.record(
              {
                reportId: report.id,
                actorId: actor.id,
                actorRole: actor.role,
                action: safeInitialStatus === 'Submitted' ? 'REPORT_SUBMITTED' : 'REPORT_CREATED',
                description: `Synchronized offline ${safeInitialStatus.toLowerCase()} report (${item.category})`,
                metadata: { localId: item.localId, attemptCount: item.attemptCount },
              },
              tx
            );

            return report;
          });

          const populated = await reportRepository.findSerializedById(created.id);
          results.push({
            localId: item.localId,
            outcome: 'SYNCED',
            report: populated as unknown as Record<string, unknown>,
            message: 'Report synchronized to server',
          });
          continue;
        }

        if (existing.createdById !== actor.id) {
          await syncLogRepository.create({
            reportLocalId: item.localId,
            reportId: existing.id,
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

        const existingSerialized = await reportRepository.findSerializedById(existing.id);

        if (
          item.operation === 'CREATE' ||
          (item.operation === 'SUBMIT' &&
            existing.version === 1 &&
            existing.status === item.status &&
            !item.baseVersion)
        ) {
          await syncLogRepository.create({
            reportLocalId: item.localId,
            reportId: existing.id,
            userId: actor.id,
            operation: item.operation,
            result: 'DUPLICATE_IDEMPOTENT',
            attemptCount: item.attemptCount,
          });
          results.push({
            localId: item.localId,
            outcome: 'DUPLICATE_IDEMPOTENT',
            report: existingSerialized as unknown as Record<string, unknown>,
            message: 'Report was already synchronized; returned authoritative server record',
          });
          continue;
        }

        const coordinatorControlled = ['Assigned', 'In Progress', 'Resolved', 'Reopened'].includes(
          existing.status
        );
        const versionMismatch =
          item.baseVersion !== undefined && item.baseVersion < existing.version;

        if (coordinatorControlled || versionMismatch) {
          const reason = coordinatorControlled
            ? `Server report is already "${existing.status}" (coordinator-controlled). Server state preserved.`
            : `Version conflict: client baseVersion ${item.baseVersion} is behind server version ${existing.version}.`;

          await withTransaction(async (tx) => {
            await syncLogRepository.create(
              {
                reportLocalId: item.localId,
                reportId: existing.id,
                userId: actor.id,
                operation: 'CONFLICT_CHECK',
                result: 'CONFLICT',
                errorMessage: reason,
                attemptCount: item.attemptCount,
              },
              tx
            );

            await notificationService.create(
              {
                recipientId: actor.id,
                reportId: existing.id,
                actorId: actor.id,
                type: 'SYNC_CONFLICT',
                title: 'Synchronization Conflict',
                message: reason,
              },
              tx
            );

            await activityService.record(
              {
                reportId: existing.id,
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
              },
              tx
            );
          });

          results.push({
            localId: item.localId,
            outcome: 'CONFLICT',
            report: existingSerialized as unknown as Record<string, unknown>,
            errorCode: 'SYNC_CONFLICT',
            message: reason,
          });
          continue;
        }

        const canUpdateDraft = existing.status === 'Draft';
        const canResubmitRejected =
          existing.status === 'Rejected' && item.operation === 'RESUBMIT';

        if (!canUpdateDraft && !canResubmitRejected) {
          await syncLogRepository.create({
            reportLocalId: item.localId,
            reportId: existing.id,
            userId: actor.id,
            operation: item.operation,
            result: 'CONFLICT',
            errorMessage: `Report in status "${existing.status}" cannot be modified via offline update`,
            attemptCount: item.attemptCount,
          });
          results.push({
            localId: item.localId,
            outcome: 'CONFLICT',
            report: existingSerialized as unknown as Record<string, unknown>,
            errorCode: 'SYNC_CONFLICT',
            message: `Report is currently "${existing.status}" on the server and cannot be overwritten.`,
          });
          continue;
        }

        const nextVersion = existing.version + 1;
        const transitionToSubmitted =
          canResubmitRejected || (canUpdateDraft && item.status === 'Submitted');
        const nextCorrectionNote = canResubmitRejected
          ? item.correctionNote || 'Resubmitted after offline correction'
          : existing.correctionNote;

        await withTransaction(async (tx) => {
          const previousStatus = existing.status;

          await reportRepository.updateById(
            existing.id,
            {
              ...(item.title ? { title: item.title } : {}),
              category: item.category,
              description: item.description,
              location: item.location,
              priority: item.priority,
              ...(item.photoDataUrl !== undefined ? { photoDataUrl: item.photoDataUrl } : {}),
              ...(item.photoName !== undefined ? { photoName: item.photoName } : {}),
              reportedAt: item.reportedAt,
              version: nextVersion,
              lastSyncedAt: now,
              ...(transitionToSubmitted ? { status: 'Submitted' } : {}),
              ...(canResubmitRejected ? { correctionNote: nextCorrectionNote } : {}),
            },
            tx
          );

          if (transitionToSubmitted) {
            await reportRepository.addStatusHistoryEntry(
              {
                reportId: existing.id,
                previousStatus,
                newStatus: 'Submitted',
                changedById: actor.id,
                reason: canResubmitRejected ? nextCorrectionNote ?? undefined : undefined,
                changedAt: now,
              },
              tx
            );
          }

          await syncLogRepository.create(
            {
              reportLocalId: item.localId,
              reportId: existing.id,
              userId: actor.id,
              operation: item.operation,
              result: 'SUCCESS',
              attemptCount: item.attemptCount,
            },
            tx
          );

          await activityService.record(
            {
              reportId: existing.id,
              actorId: actor.id,
              actorRole: actor.role,
              action: canResubmitRejected
                ? 'REPORT_RESUBMITTED'
                : transitionToSubmitted && previousStatus === 'Draft'
                  ? 'REPORT_SUBMITTED'
                  : 'REPORT_EDITED',
              description: `Synchronized update for report (${item.category})`,
              metadata: { localId: item.localId, version: nextVersion },
            },
            tx
          );
        });

        const refreshed = await reportRepository.findSerializedById(existing.id);
        results.push({
          localId: item.localId,
          outcome: 'SYNCED',
          report: refreshed as unknown as Record<string, unknown>,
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

    const scopeFilter: ReportFilter = {};
    if (actor.role === 'FIELD_WORKER') {
      scopeFilter.createdBy = actor.id;
    } else if (actor.role === 'COORDINATOR') {
      const teamIds = await userRepository.findTeamWorkerIds(actor.id);
      scopeFilter.excludeDraft = true;
      scopeFilter.teamScope = { workerIds: teamIds, coordinatorId: actor.id };
    }

    const serverReports = await reportRepository.list(scopeFilter, 'updatedAt', 'desc', 1, 200);

    return {
      results,
      serverUpdates: serverReports.items as unknown as Record<string, unknown>[],
    };
  },

  async getSyncStatus(actor: { id: string; role: UserRole }) {
    return syncLogRepository.getStats(actor.role === 'ADMIN' ? undefined : actor.id);
  },

  async getSyncLogs(
    actor: { id: string; role: UserRole },
    filter: { result?: 'SUCCESS' | 'FAILED' | 'CONFLICT' | 'DUPLICATE_IDEMPOTENT' },
    page: number,
    limit: number
  ) {
    if (actor.role === 'COORDINATOR') {
      const teamIds = await userRepository.findTeamWorkerIds(actor.id);
      return syncLogRepository.list(
        {
          userIds: [...teamIds, actor.id],
          result: filter.result,
        },
        page,
        limit
      );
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
