import { db } from './db';
import type {
  ReportCategory,
  ReportPriority,
  ReportRecord,
  UserProfile,
} from '../types';

export function generateLocalUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function createLocalReport(
  user: UserProfile,
  input: {
    title?: string;
    category: ReportCategory;
    description: string;
    location: string;
    priority: ReportPriority;
    status: 'Draft' | 'Submitted';
    photoDataUrl?: string;
    photoName?: string;
    reportedAt: string;
  }
): Promise<ReportRecord> {
  const now = new Date().toISOString();
  const localId = generateLocalUuid();

  const report: ReportRecord = {
    localId,
    title: input.title?.trim() || `${input.category} Issue — ${input.location}`,
    category: input.category,
    description: input.description,
    location: input.location,
    priority: input.priority,
    status: input.status,
    syncStatus: 'PENDING',
    photoDataUrl: input.photoDataUrl,
    photoName: input.photoName,
    reportedAt: input.reportedAt,
    createdById: user._id,
    createdByName: user.fullName,
    createdByEmail: user.email,
    assignedToId: null,
    assignedToName: null,
    version: 1,
    statusHistory: [
      {
        previousStatus: null,
        newStatus: input.status,
        changedBy: { _id: user._id, fullName: user.fullName },
        changedAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction('rw', db.reports, db.syncQueue, db.activities, async () => {
    await db.reports.put(report);
    await db.syncQueue.put({
      localId,
      operation: input.status === 'Submitted' ? 'SUBMIT' : 'CREATE',
      status: 'PENDING',
      retryCount: 0,
      maxRetries: 5,
      nextRetryAt: now,
      createdAt: now,
      updatedAt: now,
    });
    await db.activities.put({
      activityId: generateLocalUuid(),
      reportLocalId: localId,
      actorId: user._id,
      actorName: user.fullName,
      actorRole: user.role,
      action: input.status === 'Submitted' ? 'REPORT_SUBMITTED' : 'REPORT_CREATED',
      description: `Saved ${input.status.toLowerCase()} ${input.category} report locally (${input.location})`,
      timestamp: now,
      isLocalOnly: true,
    });
  });

  return report;
}

export async function updateLocalReport(
  user: UserProfile,
  localId: string,
  input: {
    title?: string;
    category: ReportCategory;
    description: string;
    location: string;
    priority: ReportPriority;
    status: 'Draft' | 'Submitted';
    photoDataUrl?: string;
    photoName?: string;
    reportedAt: string;
    resubmit?: boolean;
    correctionNote?: string;
  }
): Promise<ReportRecord> {
  const existing = await db.reports.get(localId);
  if (!existing) {
    throw new Error('Report not found in local database');
  }

  const now = new Date().toISOString();
  const isResubmit = existing.status === 'Rejected' && Boolean(input.resubmit);
  const operation: 'CREATE' | 'UPDATE' | 'SUBMIT' | 'RESUBMIT' = isResubmit
    ? 'RESUBMIT'
    : !existing.serverId
      ? input.status === 'Submitted'
        ? 'SUBMIT'
        : 'CREATE'
      : input.status === 'Submitted' && existing.status === 'Draft'
        ? 'SUBMIT'
        : 'UPDATE';

  const updated: ReportRecord = {
    ...existing,
    title: input.title?.trim() || existing.title || `${input.category} Issue — ${input.location}`,
    category: input.category,
    description: input.description,
    location: input.location,
    priority: input.priority,
    status: isResubmit ? 'Submitted' : input.status,
    syncStatus: 'PENDING',
    photoDataUrl: input.photoDataUrl !== undefined ? input.photoDataUrl : existing.photoDataUrl,
    photoName: input.photoName !== undefined ? input.photoName : existing.photoName,
    reportedAt: input.reportedAt,
    correctionNote: input.correctionNote ?? existing.correctionNote,
    syncError: undefined,
    updatedAt: now,
  };

  await db.transaction('rw', db.reports, db.syncQueue, db.activities, async () => {
    await db.reports.put(updated);
    const existingQueue = await db.syncQueue.where('localId').equals(localId).first();
    if (existingQueue?.id) {
      await db.syncQueue.update(existingQueue.id, {
        operation,
        status: 'PENDING',
        retryCount: 0,
        permanentFailure: false,
        lastError: undefined,
        nextRetryAt: now,
        baseVersion: existing.serverId ? existing.version : undefined,
        correctionNote: input.correctionNote,
        updatedAt: now,
      });
    } else {
      await db.syncQueue.put({
        localId,
        operation,
        status: 'PENDING',
        retryCount: 0,
        maxRetries: 5,
        nextRetryAt: now,
        baseVersion: existing.serverId ? existing.version : undefined,
        correctionNote: input.correctionNote,
        createdAt: now,
        updatedAt: now,
      });
    }

    await db.activities.put({
      activityId: generateLocalUuid(),
      reportId: existing.serverId ?? null,
      reportLocalId: localId,
      actorId: user._id,
      actorName: user.fullName,
      actorRole: user.role,
      action: isResubmit ? 'REPORT_RESUBMITTED' : 'REPORT_EDITED',
      description: isResubmit
        ? `Queued offline correction and resubmission for ${input.category}`
        : `Updated local report (${input.category})`,
      timestamp: now,
      isLocalOnly: true,
    });
  });

  return updated;
}

export async function deleteLocalDraft(localId: string): Promise<void> {
  await db.transaction('rw', db.reports, db.syncQueue, async () => {
    await db.reports.delete(localId);
    await db.syncQueue.where('localId').equals(localId).delete();
  });
}

export async function mergeServerReports(serverReports: ReportRecord[]): Promise<void> {
  await db.transaction('rw', db.reports, db.syncQueue, async () => {
    const queuedItems = await db.syncQueue.toArray();
    const queuedLocalIds = new Set(queuedItems.map((q) => q.localId));

    for (const serverReport of serverReports) {
      if (queuedLocalIds.has(serverReport.localId)) {
        // Keep local pending changes untouched until sync resolves or detects conflict
        continue;
      }
      await db.reports.put({
        ...serverReport,
        syncStatus: 'SYNCED',
      });
    }
  });
}

export async function recoverInterruptedSyncs(): Promise<number> {
  const now = new Date().toISOString();
  let recovered = 0;

  await db.transaction('rw', db.reports, db.syncQueue, async () => {
    const stuckQueue = await db.syncQueue.where('status').equals('SYNCING').toArray();
    for (const item of stuckQueue) {
      if (item.id !== undefined) {
        await db.syncQueue.update(item.id, {
          status: 'PENDING',
          nextRetryAt: now,
          updatedAt: now,
        });
        recovered += 1;
      }
    }

    const stuckReports = await db.reports.where('syncStatus').equals('SYNCING').toArray();
    for (const report of stuckReports) {
      await db.reports.update(report.localId, { syncStatus: 'PENDING' });
    }
  });

  return recovered;
}
