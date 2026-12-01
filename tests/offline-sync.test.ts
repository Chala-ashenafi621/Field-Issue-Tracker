import { describe, it, expect, beforeEach, vi } from 'vitest';
import { db } from '../src/database/db';
import {
  createLocalReport,
  recoverInterruptedSyncs,
  updateLocalReport,
} from '../src/database/reportStore';
import { calculateBackoffMs, runSynchronization } from '../src/sync/syncEngine';
import * as connectivityMod from '../src/sync/connectivity';
import { reportsApi, syncApi } from '../src/services/api';
import type { UserProfile } from '../src/types';

const workerUser: UserProfile = {
  _id: '507f1f77bcf86cd799439011',
  fullName: 'Amina Worker',
  email: 'amina@test.org',
  role: 'FIELD_WORKER',
  accountStatus: 'ACTIVE',
};

describe('Offline IndexedDB Storage & Synchronization Engine', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await db.reports.clear();
    await db.syncQueue.clear();
    await db.activities.clear();
    await db.cachedUsers.clear();
    await db.syncMetadata.clear();
  });

  it('creates an offline report in IndexedDB, queues it, and survives simulated reload', async () => {
    vi.spyOn(connectivityMod, 'probeConnectivity').mockResolvedValue('offline');

    const created = await createLocalReport(workerUser, {
      category: 'Water Supply',
      description: 'Leaking main valve in Sector 4',
      location: 'Sector 4 Junction',
      priority: 'Critical',
      status: 'Submitted',
      reportedAt: new Date().toISOString(),
    });

    expect(created.localId).toBeTruthy();
    expect(created.syncStatus).toBe('PENDING');

    // Attempt sync while offline -> safely skipped, report & queue preserved
    const offlineSummary = await runSynchronization(workerUser);
    expect(offlineSummary.skippedReason).toBe('Device is offline');

    const storedReport = await db.reports.get(created.localId);
    const queued = await db.syncQueue.where('localId').equals(created.localId).first();
    expect(storedReport?.description).toBe('Leaking main valve in Sector 4');
    expect(storedReport?.syncStatus).toBe('PENDING');
    expect(queued?.operation).toBe('SUBMIT');
  });

  it('automatically synchronizes queued offline reports when connectivity returns', async () => {
    const created = await createLocalReport(workerUser, {
      category: 'Safety Concern',
      description: 'Downed power line near school fence',
      location: 'Primary School East Gate',
      priority: 'Critical',
      status: 'Submitted',
      reportedAt: new Date().toISOString(),
    });

    vi.spyOn(connectivityMod, 'probeConnectivity').mockResolvedValue('online');
    vi.spyOn(syncApi, 'syncBatch').mockResolvedValue({
      results: [
        {
          localId: created.localId,
          outcome: 'SYNCED',
          message: 'Report synchronized to server',
          report: {
            _id: '607f1f77bcf86cd799439022',
            localId: created.localId,
            category: created.category,
            description: created.description,
            location: created.location,
            priority: created.priority,
            status: 'Submitted',
            reportedAt: created.reportedAt,
            createdBy: { _id: workerUser._id, fullName: workerUser.fullName },
            assignedTo: null,
            version: 1,
            createdAt: created.createdAt,
            updatedAt: new Date().toISOString(),
          },
        },
      ],
      serverUpdates: [],
    });
    vi.spyOn(reportsApi, 'list').mockResolvedValue({ items: [], meta: {} });

    const summary = await runSynchronization(workerUser);
    expect(summary.synced).toBe(1);
    expect(summary.failed).toBe(0);

    const updated = await db.reports.get(created.localId);
    expect(updated?.syncStatus).toBe('SYNCED');
    expect(updated?.serverId).toBe('607f1f77bcf86cd799439022');
    expect(await db.syncQueue.count()).toBe(0);
  });

  it('handles failed synchronization, exponential backoff, and recovery of interrupted SYNCING items', async () => {
    const created = await createLocalReport(workerUser, {
      category: 'Maintenance',
      description: 'Generator filter replacement overdue',
      location: 'Clinic Annex',
      priority: 'Medium',
      status: 'Draft',
      reportedAt: new Date().toISOString(),
    });

    // Simulate interrupted browser close mid-sync
    const q = await db.syncQueue.where('localId').equals(created.localId).first();
    await db.syncQueue.update(q!.id!, { status: 'SYNCING' });
    await db.reports.update(created.localId, { syncStatus: 'SYNCING' });

    const recoveredCount = await recoverInterruptedSyncs();
    expect(recoveredCount).toBe(1);
    expect((await db.reports.get(created.localId))?.syncStatus).toBe('PENDING');

    // Simulate server failure during sync
    vi.spyOn(connectivityMod, 'probeConnectivity').mockResolvedValue('online');
    vi.spyOn(syncApi, 'syncBatch').mockRejectedValue(new Error('503 Service Unavailable'));
    vi.spyOn(reportsApi, 'list').mockResolvedValue({ items: [], meta: {} });

    const failedSummary = await runSynchronization(workerUser);
    expect(failedSummary.failed).toBe(1);

    const failedReport = await db.reports.get(created.localId);
    const failedQueue = await db.syncQueue.where('localId').equals(created.localId).first();
    expect(failedReport?.syncStatus).toBe('FAILED');
    expect(failedQueue?.retryCount).toBe(1);
    expect(failedQueue?.lastError).toContain('503');
    expect(calculateBackoffMs(1)).toBe(1500);
    expect(calculateBackoffMs(3)).toBe(6000);
  });

  it('preserves authoritative server state when a status conflict is returned', async () => {
    const created = await createLocalReport(workerUser, {
      category: 'Equipment Damage',
      description: 'Broken pump coupling',
      location: 'Well #2',
      priority: 'High',
      status: 'Draft',
      reportedAt: new Date().toISOString(),
    });

    await updateLocalReport(workerUser, created.localId, {
      category: 'Equipment Damage',
      description: 'Broken pump coupling updated offline',
      location: 'Well #2',
      priority: 'High',
      status: 'Draft',
      reportedAt: new Date().toISOString(),
    });

    vi.spyOn(connectivityMod, 'probeConnectivity').mockResolvedValue('online');
    vi.spyOn(syncApi, 'syncBatch').mockResolvedValue({
      results: [
        {
          localId: created.localId,
          outcome: 'CONFLICT',
          errorCode: 'SYNC_CONFLICT',
          message: 'Server report is already "Assigned" (coordinator-controlled). Server state preserved.',
          report: {
            _id: '607f1f77bcf86cd799439055',
            localId: created.localId,
            category: 'Equipment Damage',
            description: 'Broken pump coupling',
            location: 'Well #2',
            priority: 'High',
            status: 'Assigned',
            reportedAt: created.reportedAt,
            createdBy: { _id: workerUser._id, fullName: workerUser.fullName },
            assignedTo: { _id: 'coord1', fullName: 'District Coordinator' },
            version: 2,
            createdAt: created.createdAt,
            updatedAt: new Date().toISOString(),
          },
        },
      ],
      serverUpdates: [],
    });
    vi.spyOn(reportsApi, 'list').mockResolvedValue({ items: [], meta: {} });

    const summary = await runSynchronization(workerUser);
    expect(summary.conflicts).toBe(1);

    const localAfter = await db.reports.get(created.localId);
    expect(localAfter?.status).toBe('Assigned');
    expect(localAfter?.conflictMessage).toContain('Server state preserved');
    expect(await db.syncQueue.count()).toBe(0);
  });
});
