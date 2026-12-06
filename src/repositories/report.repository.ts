import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { getDb, type DbExecutor } from '../config/db.js';
import type { ReportCategory, ReportPriority, ReportStatus } from '../constants/domain.js';
import { serializeReport, type SerializedReport, type UserSummaryDto } from '../db/serializers.js';
import {
  reports,
  reportStatusHistory,
  users,
  type ReportRow,
  type ReportStatusHistoryRow,
  type UserRow,
} from '../db/schema.js';

export interface ReportFilter {
  status?: ReportStatus;
  excludeDraft?: boolean;
  category?: ReportCategory;
  priority?: ReportPriority;
  assignedTo?: string;
  createdBy?: string;
  teamScope?: {
    workerIds: string[];
    coordinatorId: string;
  };
  search?: string;
}

function toUserSummary(row: UserRow | undefined): UserSummaryDto | null {
  if (!row) return null;
  return {
    _id: row.id,
    fullName: row.fullName,
    email: row.email,
    role: row.role,
  };
}

export const reportRepository = {
  async findById(id: string, executor: DbExecutor = getDb()): Promise<ReportRow | null> {
    const rows = await executor.select().from(reports).where(eq(reports.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async findByLocalId(localId: string, executor: DbExecutor = getDb()): Promise<ReportRow | null> {
    const rows = await executor
      .select()
      .from(reports)
      .where(eq(reports.localId, localId))
      .limit(1);
    return rows[0] ?? null;
  },

  async hydrateReports(
    rows: ReportRow[],
    executor: DbExecutor = getDb()
  ): Promise<SerializedReport[]> {
    if (rows.length === 0) return [];

    const reportIds = rows.map((r) => r.id);
    const historyRows = await executor
      .select()
      .from(reportStatusHistory)
      .where(inArray(reportStatusHistory.reportId, reportIds))
      .orderBy(asc(reportStatusHistory.changedAt));

    const userIds = new Set<string>();
    for (const r of rows) {
      userIds.add(r.createdById);
      if (r.assignedToId) userIds.add(r.assignedToId);
    }
    for (const h of historyRows) {
      userIds.add(h.changedById);
    }

    const userMap = new Map<string, UserRow>();
    if (userIds.size > 0) {
      const userRows = await executor
        .select()
        .from(users)
        .where(inArray(users.id, Array.from(userIds)));
      for (const u of userRows) {
        userMap.set(u.id, u);
      }
    }

    const historyMap = new Map<
      string,
      Array<ReportStatusHistoryRow & { changedByName?: string | null }>
    >();
    for (const h of historyRows) {
      const list = historyMap.get(h.reportId) ?? [];
      list.push({
        ...h,
        changedByName: userMap.get(h.changedById)?.fullName ?? null,
      });
      historyMap.set(h.reportId, list);
    }

    return rows.map((row) =>
      serializeReport(row, {
        createdBy: toUserSummary(userMap.get(row.createdById)),
        assignedTo: row.assignedToId ? toUserSummary(userMap.get(row.assignedToId)) : null,
        statusHistory: historyMap.get(row.id) ?? [],
      })
    );
  },

  async findSerializedById(
    id: string,
    executor: DbExecutor = getDb()
  ): Promise<SerializedReport | null> {
    const row = await this.findById(id, executor);
    if (!row) return null;
    const [hydrated] = await this.hydrateReports([row], executor);
    return hydrated;
  },

  async findSerializedByLocalId(
    localId: string,
    executor: DbExecutor = getDb()
  ): Promise<SerializedReport | null> {
    const row = await this.findByLocalId(localId, executor);
    if (!row) return null;
    const [hydrated] = await this.hydrateReports([row], executor);
    return hydrated;
  },

  async create(
    data: {
      localId: string;
      title: string;
      category: ReportCategory;
      description: string;
      location: string;
      priority: ReportPriority;
      status: ReportStatus;
      photoDataUrl?: string | null;
      photoName?: string | null;
      reportedAt: Date;
      createdById: string;
      assignedToId?: string | null;
      version?: number;
      rejectionReason?: string | null;
      reopenReason?: string | null;
      correctionNote?: string | null;
      lastSyncedAt?: Date | null;
      statusHistoryEntry?: {
        previousStatus: ReportStatus | null;
        newStatus: ReportStatus;
        changedById: string;
        reason?: string;
        changedAt?: Date;
      };
    },
    executor: DbExecutor = getDb()
  ): Promise<ReportRow> {
    const now = new Date();
    const [created] = await executor
      .insert(reports)
      .values({
        localId: data.localId,
        title: data.title,
        category: data.category,
        description: data.description,
        location: data.location,
        priority: data.priority,
        status: data.status,
        photoDataUrl: data.photoDataUrl ?? null,
        photoName: data.photoName ?? null,
        reportedAt: data.reportedAt,
        createdById: data.createdById,
        assignedToId: data.assignedToId ?? null,
        version: data.version ?? 1,
        rejectionReason: data.rejectionReason ?? null,
        reopenReason: data.reopenReason ?? null,
        correctionNote: data.correctionNote ?? null,
        lastSyncedAt: data.lastSyncedAt ?? now,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (data.statusHistoryEntry) {
      await executor.insert(reportStatusHistory).values({
        reportId: created.id,
        previousStatus: data.statusHistoryEntry.previousStatus,
        newStatus: data.statusHistoryEntry.newStatus,
        changedById: data.statusHistoryEntry.changedById,
        reason: data.statusHistoryEntry.reason,
        changedAt: data.statusHistoryEntry.changedAt ?? now,
      });
    }

    return created;
  },

  async updateById(
    id: string,
    patch: Partial<{
      title: string;
      category: ReportCategory;
      description: string;
      location: string;
      priority: ReportPriority;
      status: ReportStatus;
      photoDataUrl: string | null;
      photoName: string | null;
      reportedAt: Date;
      assignedToId: string | null;
      version: number;
      rejectionReason: string | null;
      reopenReason: string | null;
      correctionNote: string | null;
      lastSyncedAt: Date | null;
    }>,
    executor: DbExecutor = getDb()
  ): Promise<ReportRow | null> {
    const [updated] = await executor
      .update(reports)
      .set({
        ...patch,
        updatedAt: new Date(),
      })
      .where(eq(reports.id, id))
      .returning();
    return updated ?? null;
  },

  async addStatusHistoryEntry(
    entry: {
      reportId: string;
      previousStatus: ReportStatus | null;
      newStatus: ReportStatus;
      changedById: string;
      reason?: string;
      changedAt?: Date;
    },
    executor: DbExecutor = getDb()
  ): Promise<void> {
    await executor.insert(reportStatusHistory).values({
      reportId: entry.reportId,
      previousStatus: entry.previousStatus,
      newStatus: entry.newStatus,
      changedById: entry.changedById,
      reason: entry.reason,
      changedAt: entry.changedAt ?? new Date(),
    });
  },

  buildFilterWhere(filter: ReportFilter): SQL | undefined {
    const conditions: SQL[] = [];
    if (filter.status) {
      conditions.push(eq(reports.status, filter.status));
    } else if (filter.excludeDraft) {
      conditions.push(ne(reports.status, 'Draft'));
    }

    if (filter.category) conditions.push(eq(reports.category, filter.category));
    if (filter.priority) conditions.push(eq(reports.priority, filter.priority));
    if (filter.assignedTo) conditions.push(eq(reports.assignedToId, filter.assignedTo));
    if (filter.createdBy) conditions.push(eq(reports.createdById, filter.createdBy));

    if (filter.teamScope) {
      const { workerIds, coordinatorId } = filter.teamScope;
      if (workerIds.length > 0) {
        conditions.push(
          or(inArray(reports.createdById, workerIds), eq(reports.assignedToId, coordinatorId))!
        );
      } else {
        conditions.push(eq(reports.assignedToId, coordinatorId));
      }
    }

    if (filter.search) {
      const pattern = `%${filter.search.trim()}%`;
      conditions.push(
        or(
          ilike(reports.title, pattern),
          ilike(reports.description, pattern),
          ilike(reports.location, pattern),
          ilike(sql`${reports.localId}::text`, pattern)
        )!
      );
    }

    return conditions.length > 0 ? and(...conditions) : undefined;
  },

  async list(
    filter: ReportFilter,
    sortBy: string,
    sortOrder: 'asc' | 'desc',
    page: number,
    limit: number,
    executor: DbExecutor = getDb()
  ) {
    const whereClause = this.buildFilterWhere(filter);
    const offset = (page - 1) * limit;

    const sortColumn =
      sortBy === 'updatedAt'
        ? reports.updatedAt
        : sortBy === 'reportedAt'
          ? reports.reportedAt
          : sortBy === 'priority'
            ? reports.priority
            : reports.createdAt;
    const orderExpr = sortOrder === 'asc' ? asc(sortColumn) : desc(sortColumn);

    const [rows, totalRows] = await Promise.all([
      executor
        .select()
        .from(reports)
        .where(whereClause)
        .orderBy(orderExpr)
        .limit(limit)
        .offset(offset),
      executor.select({ value: count() }).from(reports).where(whereClause),
    ]);

    const items = await this.hydrateReports(rows, executor);
    const total = Number(totalRows[0]?.value ?? 0);

    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  },

  async listIdsForCoordinatorScope(
    workerIds: string[],
    coordinatorId: string,
    executor: DbExecutor = getDb()
  ): Promise<string[]> {
    const scopeExpr =
      workerIds.length > 0
        ? or(inArray(reports.createdById, workerIds), eq(reports.assignedToId, coordinatorId))
        : eq(reports.assignedToId, coordinatorId);
    const rows = await executor.select({ id: reports.id }).from(reports).where(scopeExpr);
    return rows.map((r) => r.id);
  },

  async listIdsForCreator(creatorId: string, executor: DbExecutor = getDb()): Promise<string[]> {
    const rows = await executor
      .select({ id: reports.id })
      .from(reports)
      .where(eq(reports.createdById, creatorId));
    return rows.map((r) => r.id);
  },

  async deleteById(id: string, executor: DbExecutor = getDb()): Promise<void> {
    await executor.delete(reports).where(eq(reports.id, id));
  },
};
