import axios from 'axios';
import { db, setSyncMetadata } from '../database/db';
import {
  generateLocalUuid,
  mergeServerReports,
  recoverInterruptedSyncs,
} from '../database/reportStore';
import {
  getApiErrorMessage,
  normalizeServerReport,
  reportsApi,
  syncApi,
} from '../services/api';
import type { UserProfile } from '../types';
import { probeConnectivity } from './connectivity';

export interface SyncRunSummary {
  processed: number;
  synced: number;
  conflicts: number;
  failed: number;
  skippedReason?: string;
  completedAt: string;
}

let syncInFlight: Promise<SyncRunSummary> | null = null;

export function calculateBackoffMs(retryCount: number): number {
  const baseMs = 1500;
  return Math.min(60_000, baseMs * Math.pow(2, Math.max(0, retryCount - 1)));
}

function isPermanentHttpError(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  const status = err.response?.status;
  return status === 400 || status === 401 || status === 403 || status === 422;
}

export async function runSynchronization(
  user: UserProfile,
  options: { forceRetryFailed?: boolean } = {}
): Promise<SyncRunSummary> {
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = (async (): Promise<SyncRunSummary> => {
    const nowIso = new Date().toISOString();

    await recoverInterruptedSyncs();

    const connectivity = await probeConnectivity();
    if (connectivity !== 'online') {
      return {
        processed: 0,
        synced: 0,
        conflicts: 0,
        failed: 0,
        skippedReason:
          connectivity === 'offline' ? 'Device is offline' : 'Backend server is unavailable',
        completedAt: nowIso,
      };
    }

    const allQueue = await db.syncQueue.toArray();
    const nowMs = Date.now();
    const eligibleQueue = allQueue.filter((item) => {
      if (item.permanentFailure && !options.forceRetryFailed) return false;
      if (options.forceRetryFailed) return true;
      if (item.retryCount >= item.maxRetries) return false;
      return new Date(item.nextRetryAt).getTime() <= nowMs;
    });

    let synced = 0;
    let conflicts = 0;
    let failed = 0;

    if (eligibleQueue.length > 0) {
      const payloadItems = [];
      for (const qItem of eligibleQueue) {
        const localReport = await db.reports.get(qItem.localId);
        if (!localReport) {
          if (qItem.id !== undefined) await db.syncQueue.delete(qItem.id);
          continue;
        }
        // Filter to owner's records if worker, so one device account doesn't try pushing another user's queued draft
        if (localReport.createdById !== user._id && user.role !== 'ADMIN') {
          continue;
        }

        if (qItem.id !== undefined) {
          await db.syncQueue.update(qItem.id, { status: 'SYNCING', updatedAt: nowIso });
        }
        await db.reports.update(localReport.localId, { syncStatus: 'SYNCING' });

        payloadItems.push({
          queueItem: qItem,
          localReport,
          payload: {
            localId: localReport.localId,
            operation: qItem.operation,
            title: localReport.title,
            category: localReport.category,
            description: localReport.description,
            location: localReport.location,
            priority: localReport.priority,
            status: localReport.status,
            photoDataUrl: localReport.photoDataUrl,
            photoName: localReport.photoName,
            reportedAt: localReport.reportedAt,
            baseVersion: qItem.baseVersion,
            clientUpdatedAt: localReport.updatedAt,
            correctionNote: qItem.correctionNote || localReport.correctionNote,
            attemptCount: qItem.retryCount + 1,
          },
        });
      }

      if (payloadItems.length > 0) {
        try {
          const response = await syncApi.syncBatch(payloadItems.map((p) => p.payload));

          for (const result of response.results) {
            const match = payloadItems.find((p) => p.localReport.localId === result.localId);
            if (!match) continue;
            const qId = match.queueItem.id;

            if (result.outcome === 'SYNCED' || result.outcome === 'DUPLICATE_IDEMPOTENT') {
              synced += 1;
              if (result.report) {
                const normalized = normalizeServerReport(result.report);
                await db.reports.put({
                  ...normalized,
                  syncStatus: 'SYNCED',
                  syncError: undefined,
                  conflictMessage: undefined,
                });
              } else {
                await db.reports.update(result.localId, {
                  syncStatus: 'SYNCED',
                  lastSyncedAt: new Date().toISOString(),
                  syncError: undefined,
                });
              }
              if (qId !== undefined) await db.syncQueue.delete(qId);
            } else if (result.outcome === 'CONFLICT') {
              conflicts += 1;
              if (result.report) {
                const normalized = normalizeServerReport(result.report);
                await db.reports.put({
                  ...normalized,
                  syncStatus: 'SYNCED',
                  conflictMessage: result.message,
                  syncError: undefined,
                });
              }
              if (qId !== undefined) await db.syncQueue.delete(qId);
              await db.activities.put({
                activityId: generateLocalUuid(),
                reportId: result.report?._id ?? null,
                reportLocalId: result.localId,
                actorId: user._id,
                actorName: user.fullName,
                actorRole: user.role,
                action: 'SYNC_CONFLICT',
                description: result.message,
                timestamp: new Date().toISOString(),
                isLocalOnly: true,
              });
            } else {
              failed += 1;
              const nextRetry = match.queueItem.retryCount + 1;
              const permanent =
                result.errorCode === 'INVALID_INITIAL_STATUS' || result.errorCode === 'FORBIDDEN';
              const nextRetryAt = new Date(
                Date.now() + calculateBackoffMs(nextRetry)
              ).toISOString();

              if (qId !== undefined) {
                await db.syncQueue.update(qId, {
                  status: 'FAILED',
                  retryCount: nextRetry,
                  permanentFailure: permanent,
                  lastError: result.message,
                  nextRetryAt,
                  updatedAt: new Date().toISOString(),
                });
              }
              await db.reports.update(result.localId, {
                syncStatus: 'FAILED',
                syncError: result.message,
                retryCount: nextRetry,
              });
            }
          }

          if (response.serverUpdates && response.serverUpdates.length > 0) {
            await mergeServerReports(response.serverUpdates.map(normalizeServerReport));
          }
        } catch (err) {
          const message = getApiErrorMessage(err, 'Batch synchronization request failed');
          const permanent = isPermanentHttpError(err);

          for (const item of payloadItems) {
            failed += 1;
            const nextRetry = item.queueItem.retryCount + 1;
            const nextRetryAt = new Date(Date.now() + calculateBackoffMs(nextRetry)).toISOString();

            if (item.queueItem.id !== undefined) {
              await db.syncQueue.update(item.queueItem.id, {
                status: 'FAILED',
                retryCount: nextRetry,
                permanentFailure: permanent,
                lastError: message,
                nextRetryAt,
                updatedAt: new Date().toISOString(),
              });
            }
            await db.reports.update(item.localReport.localId, {
              syncStatus: 'FAILED',
              syncError: message,
              retryCount: nextRetry,
            });
          }
        }
      }
    }

    // Pull latest server reports to refresh cached statuses (e.g., coordinator updates)
    try {
      const serverData = await reportsApi.list({ limit: 100 });
      await mergeServerReports(serverData.items);
    } catch {
      // Non-fatal if pull refresh fails after push
    }

    const completedAt = new Date().toISOString();
    await setSyncMetadata('lastSyncAt', completedAt);

    return {
      processed: eligibleQueue.length,
      synced,
      conflicts,
      failed,
      completedAt,
    };
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}
