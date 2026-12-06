import { and, count, desc, eq, inArray, or, type SQL } from 'drizzle-orm';
import { getDb, type DbExecutor } from '../config/db.js';
import type { ActivityAction, UserRole } from '../constants/domain.js';
import { serializeActivity, type UserSummaryDto } from '../db/serializers.js';
import {
  activities,
  reports,
  users,
  type ActivityRow,
  type ReportRow,
  type UserRow,
} from '../db/schema.js';

export interface ActivityListFilter {
  reportId?: string;
  actorId?: string;
  action?: ActivityAction;
  actorIdsScope?: string[];
  reportIdsScope?: string[];
}

export const activityRepository = {
  async create(
    data: {
      reportId?: string | null;
      actorId: string;
      actorRole: UserRole;
      action: ActivityAction;
      description: string;
      metadata?: Record<string, unknown>;
      timestamp?: Date;
    },
    executor: DbExecutor = getDb()
  ): Promise<ActivityRow> {
    const [created] = await executor
      .insert(activities)
      .values({
        reportId: data.reportId ?? null,
        actorId: data.actorId,
        actorRole: data.actorRole,
        action: data.action,
        description: data.description,
        metadata: data.metadata ?? {},
        timestamp: data.timestamp ?? new Date(),
      })
      .returning();
    return created;
  },

  async hydrateActivities(rows: ActivityRow[], executor: DbExecutor = getDb()) {
    if (rows.length === 0) return [];

    const actorIds = Array.from(new Set(rows.map((r) => r.actorId)));
    const reportIds = Array.from(
      new Set(rows.map((r) => r.reportId).filter((id): id is string => Boolean(id)))
    );

    const [actorRows, reportRows] = await Promise.all([
      actorIds.length > 0
        ? executor.select().from(users).where(inArray(users.id, actorIds))
        : Promise.resolve([] as UserRow[]),
      reportIds.length > 0
        ? executor.select().from(reports).where(inArray(reports.id, reportIds))
        : Promise.resolve([] as ReportRow[]),
    ]);

    const actorMap = new Map<string, UserSummaryDto>();
    for (const u of actorRows) {
      actorMap.set(u.id, {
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
      serializeActivity(row, {
        actor: actorMap.get(row.actorId) ?? null,
        report: row.reportId ? reportMap.get(row.reportId) ?? null : null,
      })
    );
  },

  async list(
    filter: ActivityListFilter,
    page: number,
    limit: number,
    executor: DbExecutor = getDb()
  ) {
    const conditions: SQL[] = [];
    if (filter.reportId) conditions.push(eq(activities.reportId, filter.reportId));
    if (filter.actorId) conditions.push(eq(activities.actorId, filter.actorId));
    if (filter.action) conditions.push(eq(activities.action, filter.action));

    if (filter.actorIdsScope || filter.reportIdsScope) {
      const orClauses: SQL[] = [];
      if (filter.actorIdsScope && filter.actorIdsScope.length > 0) {
        orClauses.push(inArray(activities.actorId, filter.actorIdsScope));
      }
      if (filter.reportIdsScope && filter.reportIdsScope.length > 0) {
        orClauses.push(inArray(activities.reportId, filter.reportIdsScope));
      }
      if (orClauses.length === 0) {
        return { items: [], total: 0, page, limit, totalPages: 1 };
      }
      conditions.push(or(...orClauses)!);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (page - 1) * limit;

    const [rows, totalRows] = await Promise.all([
      executor
        .select()
        .from(activities)
        .where(whereClause)
        .orderBy(desc(activities.timestamp))
        .limit(limit)
        .offset(offset),
      executor.select({ value: count() }).from(activities).where(whereClause),
    ]);

    const items = await this.hydrateActivities(rows, executor);
    const total = Number(totalRows[0]?.value ?? 0);

    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  },
};
