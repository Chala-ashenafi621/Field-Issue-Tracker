import Dexie, { type Table } from 'dexie';
import type {
  ActivityRecord,
  ReportRecord,
  SyncQueueItem,
  UserProfile,
} from '../types';

export interface CachedUserRecord {
  id: string;
  user: UserProfile;
  authenticatedAt: string;
  expiresAt: string;
}

export interface SyncMetadataRecord {
  key: string;
  value: string;
  updatedAt: string;
}

export class FieldTrackerDatabase extends Dexie {
  reports!: Table<ReportRecord, string>;
  syncQueue!: Table<SyncQueueItem, number>;
  activities!: Table<ActivityRecord, string>;
  cachedUsers!: Table<CachedUserRecord, string>;
  syncMetadata!: Table<SyncMetadataRecord, string>;

  constructor() {
    super('offline_field_issue_tracker_db');
    this.version(1).stores({
      reports: '&localId, serverId, status, syncStatus, category, priority, createdById, updatedAt',
      syncQueue: '++id, &localId, operation, status, retryCount, nextRetryAt, createdAt',
      activities: '&activityId, reportId, reportLocalId, actorId, action, timestamp',
      cachedUsers: '&id, expiresAt',
      syncMetadata: '&key, updatedAt',
    });
  }
}

export const db = new FieldTrackerDatabase();

export async function getSyncMetadata(key: string): Promise<string | null> {
  const record = await db.syncMetadata.get(key);
  return record ? record.value : null;
}

export async function setSyncMetadata(key: string, value: string): Promise<void> {
  await db.syncMetadata.put({
    key,
    value,
    updatedAt: new Date().toISOString(),
  });
}
