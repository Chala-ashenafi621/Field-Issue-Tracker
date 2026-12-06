import { and, count, desc, eq, inArray, type SQL } from 'drizzle-orm';
import { getDb, type DbExecutor } from '../config/db.js';
import type { SyncOperation, SyncResult } from '../constants/domain.js';
import { serializeSyncLog, type UserSummaryDto } from '../db/serializers.js';
import {
  reports,
  syncLogs,
  users,
  type ReportRow,
  type SyncLogRow,
  type UserRow,
} from '../db/schema.js';

export const syncLogRepository = {
  async create(
    data: {
      reportLocalId: string;
      reportId?: string | null;
      userId: string;
      operation: SyncOperation;
      result: SyncResult;
      errorMessage?: string;
      attemptCount?: number;
      timestamp?: Date;
    },
    executor: DbExecutor = getDb()
  ): Promise<SyncLogRow> {
    const [created] = await executor
      .insert(syncLogs)
      .values({
        reportLocalId: data.reportLocalId,
        reportId: data.reportId ?? null,
        userId: data.userId,
        operation: data.operation,
        result: data.result,
        errorMessage: data.errorMessage ?? null,
        attemptCount: data.attemptCount ?? 1,
        timestamp: data.timestamp ?? new Date(),
      })
      .returning();
    return created;
  },

  async hydrateSyncLogs(rows: SyncLogRow[], executor: DbExecutor = getDb()) {
    if (rows.length === 0) return [];

    const userIds = Array.from(new Set(rows.map((r) => r.userId)));
    const reportIds = Array.from(
      new Set(rows.map((r) => r.reportId).filter((id): id is string => Boolean(id)))
    );

    const [userRows, reportRows] = await Promise.all([
      userIds.length > 0
        ? executor.select().from(users).where(inArray(users.id, userIds))
        : Promise.resolve([] as UserRow[]),
      reportIds.length > 0
        ? executor.select().from(reports).where(inArray(reports.id, reportIds))
        : Promise.resolve([] as ReportRow[]),
    ]);

    const userMap = new Map<string, UserSummaryDto>();
    for (const u of userRows) {
      userMap.set(u.id, {
        _id: u.id,
        fullName: u.fullName,
        email: u.email,
        role: u.role,
      });
    }

    const reportMap = new Map<
      string,
      { _id: string; localId: string; category: string; status: string }
    >();
    for (const r of reportRows) {
      reportMap.set(r.id, {
        _id: r.id,
        localId: r.localId,
        category: r.category,
        status: r.status,
      });
    }

    return rows.map((row) =>
      serializeSyncLog(row, {
        user: userMap.get(row.userId) ?? null,
        report: row.reportId ? reportMap.get(row.reportId) ?? null : null,
      })
    );
  },

  async list(
    filter: { userId?: string; userIds?: string[]; result?: SyncResult },
    page: number,
    limit: number,
    executor: DbExecutor = getDb()
  ) {
    const conditions: SQL[] = [];
    if (filter.userId) conditions.push(eq(syncLogs.userId, filter.userId));
    if (filter.userIds && filter.userIds.length > 0) {
      conditions.push(inArray(syncLogs.userId, filter.userIds));
    }
    if (filter.result) conditions.push(eq(syncLogs.result, filter.result));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (page - 1) * limit;

    const [rows, totalRows] = await Promise.all([
      executor
        .select()
        .from(syncLogs)
        .where(whereClause)
        .orderBy(desc(syncLogs.timestamp))
        .limit(limit)
        .offset(offset),
      executor.select({ value: count() }).from(syncLogs).where(whereClause),
    ]);

    const items = await this.hydrateSyncLogs(rows, executor);
    const total = Number(totalRows[0]?.value ?? 0);

    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  },

  async getStats(userId?: string, executor: DbExecutor = getDb()) {
    const baseWhere = userId ? eq(syncLogs.userId, userId) : undefined;
    const withResult = (result: SyncResult) =>
      baseWhere ? and(baseWhere, eq(syncLogs.result, result)) : eq(syncLogs.result, result);

    const [totalRes, successRes, duplicateRes, conflictRes, failedRes, latestRows] =
      await Promise.all([
        executor.select({ value: count() }).from(syncLogs).where(baseWhere),
        executor.select({ value: count() }).from(syncLogs).where(withResult('SUCCESS')),
        executor
          .select({ value: count() })
          .from(syncLogs)
          .where(withResult('DUPLICATE_IDEMPOTENT')),
        executor.select({ value: count() }).from(syncLogs).where(withResult('CONFLICT')),
        executor.select({ value: count() }).from(syncLogs).where(withResult('FAILED')),
        executor
          .select({ timestamp: syncLogs.timestamp })
          .from(syncLogs)
          .where(baseWhere)
          .orderBy(desc(syncLogs.timestamp))
          .limit(1),
      ]);

    return {
      totalSyncs: Number(totalRes[0]?.value ?? 0),
      successCount: Number(successRes[0]?.value ?? 0),
      duplicateCount: Number(duplicateRes[0]?.value ?? 0),
      conflictCount: Number(conflictRes[0]?.value ?? 0),
      failedCount: Number(failedRes[0]?.value ?? 0),
      lastSyncAt: latestRows[0]?.timestamp?.toISOString() ?? null,
    };
  },
};
