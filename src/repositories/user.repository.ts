import { and, asc, count, desc, eq, ilike, inArray, ne, or, type SQL } from 'drizzle-orm';
import { getDb, type DbExecutor } from '../config/db.js';
import type { AccountStatus, UserRole } from '../constants/domain.js';
import { serializeUser, type SerializedUser, type UserSummaryDto } from '../db/serializers.js';
import {
  accountStatusHistory,
  users,
  type AccountStatusHistoryRow,
  type UserRow,
} from '../db/schema.js';

export interface UserFilter {
  role?: UserRole;
  accountStatus?: AccountStatus;
  assignedCoordinator?: string;
  search?: string;
}

function toSummary(row: UserRow | undefined): UserSummaryDto | null {
  if (!row) return null;
  return {
    _id: row.id,
    fullName: row.fullName,
    email: row.email,
    role: row.role,
    accountStatus: row.accountStatus,
  };
}

export const userRepository = {
  async findByEmail(email: string, executor: DbExecutor = getDb()): Promise<UserRow | null> {
    const normalized = email.toLowerCase().trim();
    const rows = await executor
      .select()
      .from(users)
      .where(eq(users.email, normalized))
      .limit(1);
    return rows[0] ?? null;
  },

  async findById(id: string, executor: DbExecutor = getDb()): Promise<UserRow | null> {
    const rows = await executor.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async hydrateUsers(
    rows: UserRow[],
    options: { includeHistory?: boolean } = {},
    executor: DbExecutor = getDb()
  ): Promise<SerializedUser[]> {
    if (rows.length === 0) return [];

    const relatedIds = new Set<string>();
    for (const row of rows) {
      if (row.assignedCoordinatorId) relatedIds.add(row.assignedCoordinatorId);
      if (row.approvedById) relatedIds.add(row.approvedById);
      if (row.rejectedById) relatedIds.add(row.rejectedById);
    }

    const relatedMap = new Map<string, UserRow>();
    if (relatedIds.size > 0) {
      const relatedRows = await executor
        .select()
        .from(users)
        .where(inArray(users.id, Array.from(relatedIds)));
      for (const rel of relatedRows) {
        relatedMap.set(rel.id, rel);
      }
    }

    const historyMap = new Map<string, AccountStatusHistoryRow[]>();
    if (options.includeHistory) {
      const userIds = rows.map((r) => r.id);
      const historyRows = await executor
        .select()
        .from(accountStatusHistory)
        .where(inArray(accountStatusHistory.userId, userIds))
        .orderBy(asc(accountStatusHistory.changedAt));

      for (const h of historyRows) {
        const list = historyMap.get(h.userId) ?? [];
        list.push(h);
        historyMap.set(h.userId, list);
      }
    }

    return rows.map((row) =>
      serializeUser(row, {
        assignedCoordinator: row.assignedCoordinatorId
          ? toSummary(relatedMap.get(row.assignedCoordinatorId))
          : null,
        approvedBy: row.approvedById ? toSummary(relatedMap.get(row.approvedById)) : null,
        rejectedBy: row.rejectedById ? toSummary(relatedMap.get(row.rejectedById)) : null,
        accountStatusHistory: historyMap.get(row.id) ?? [],
      })
    );
  },

  async findSerializedById(
    id: string,
    executor: DbExecutor = getDb()
  ): Promise<SerializedUser | null> {
    const row = await this.findById(id, executor);
    if (!row) return null;
    const [hydrated] = await this.hydrateUsers([row], { includeHistory: true }, executor);
    return hydrated;
  },

  async findSerializedByEmail(
    email: string,
    executor: DbExecutor = getDb()
  ): Promise<SerializedUser | null> {
    const row = await this.findByEmail(email, executor);
    if (!row) return null;
    const [hydrated] = await this.hydrateUsers([row], { includeHistory: true }, executor);
    return hydrated;
  },

  async create(
    data: {
      fullName: string;
      email: string;
      passwordHash: string;
      role: UserRole;
      accountStatus: AccountStatus;
      assignedCoordinatorId?: string | null;
      approvedById?: string | null;
      approvalDate?: Date | null;
      mustChangePassword?: boolean;
      statusHistoryEntry?: {
        previousStatus: AccountStatus | null;
        newStatus: AccountStatus;
        changedById?: string | null;
        assignedCoordinatorId?: string | null;
        reason?: string;
        changedAt?: Date;
      };
    },
    executor: DbExecutor = getDb()
  ): Promise<UserRow> {
    const now = new Date();
    const [created] = await executor
      .insert(users)
      .values({
        fullName: data.fullName.trim(),
        email: data.email.toLowerCase().trim(),
        passwordHash: data.passwordHash,
        role: data.role,
        accountStatus: data.accountStatus,
        assignedCoordinatorId: data.assignedCoordinatorId ?? null,
        approvedById: data.approvedById ?? null,
        approvalDate: data.approvalDate ?? null,
        mustChangePassword: data.mustChangePassword ?? false,
        tokenVersion: 0,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (data.statusHistoryEntry) {
      await executor.insert(accountStatusHistory).values({
        userId: created.id,
        previousStatus: data.statusHistoryEntry.previousStatus,
        newStatus: data.statusHistoryEntry.newStatus,
        changedById: data.statusHistoryEntry.changedById ?? null,
        assignedCoordinatorId: data.statusHistoryEntry.assignedCoordinatorId ?? null,
        reason: data.statusHistoryEntry.reason,
        changedAt: data.statusHistoryEntry.changedAt ?? now,
      });
    }

    return created;
  },

  async updateById(
    id: string,
    patch: Partial<{
      fullName: string;
      email: string;
      passwordHash: string;
      role: UserRole;
      accountStatus: AccountStatus;
      assignedCoordinatorId: string | null;
      approvedById: string | null;
      approvalDate: Date | null;
      rejectedById: string | null;
      rejectionDate: Date | null;
      rejectionReason: string | null;
      mustChangePassword: boolean;
      tokenVersion: number;
      lastLoginAt: Date | null;
    }>,
    executor: DbExecutor = getDb()
  ): Promise<UserRow | null> {
    const [updated] = await executor
      .update(users)
      .set({
        ...patch,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();
    return updated ?? null;
  },

  async addStatusHistoryEntry(
    entry: {
      userId: string;
      previousStatus: AccountStatus | null;
      newStatus: AccountStatus;
      changedById?: string | null;
      assignedCoordinatorId?: string | null;
      reason?: string;
      changedAt?: Date;
    },
    executor: DbExecutor = getDb()
  ): Promise<void> {
    await executor.insert(accountStatusHistory).values({
      userId: entry.userId,
      previousStatus: entry.previousStatus,
      newStatus: entry.newStatus,
      changedById: entry.changedById ?? null,
      assignedCoordinatorId: entry.assignedCoordinatorId ?? null,
      reason: entry.reason,
      changedAt: entry.changedAt ?? new Date(),
    });
  },

  async countByRole(role?: UserRole, executor: DbExecutor = getDb()): Promise<number> {
    const rows = role
      ? await executor.select({ value: count() }).from(users).where(eq(users.role, role))
      : await executor.select({ value: count() }).from(users);
    return Number(rows[0]?.value ?? 0);
  },

  async countActiveAdmins(executor: DbExecutor = getDb()): Promise<number> {
    const rows = await executor
      .select({ value: count() })
      .from(users)
      .where(and(eq(users.role, 'ADMIN'), eq(users.accountStatus, 'APPROVED')));
    return Number(rows[0]?.value ?? 0);
  },

  async findTeamWorkerIds(
    coordinatorId: string,
    executor: DbExecutor = getDb()
  ): Promise<string[]> {
    const rows = await executor
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, 'FIELD_WORKER'), eq(users.assignedCoordinatorId, coordinatorId)));
    return rows.map((r) => r.id);
  },

  async listApprovedCoordinators(executor: DbExecutor = getDb()) {
    const rows = await executor
      .select({ _id: users.id, fullName: users.fullName })
      .from(users)
      .where(and(eq(users.role, 'COORDINATOR'), eq(users.accountStatus, 'APPROVED')))
      .orderBy(asc(users.fullName));
    return rows;
  },

  async listAssignees(executor: DbExecutor = getDb()) {
    const rows = await executor
      .select({ _id: users.id, fullName: users.fullName, role: users.role })
      .from(users)
      .where(
        and(
          inArray(users.role, ['COORDINATOR', 'ADMIN']),
          eq(users.accountStatus, 'APPROVED')
        )
      )
      .orderBy(asc(users.fullName));
    return rows;
  },

  async list(
    filter: UserFilter,
    page: number,
    limit: number,
    executor: DbExecutor = getDb()
  ) {
    const conditions: SQL[] = [];
    if (filter.role) conditions.push(eq(users.role, filter.role));
    if (filter.accountStatus) conditions.push(eq(users.accountStatus, filter.accountStatus));
    if (filter.assignedCoordinator) {
      conditions.push(eq(users.assignedCoordinatorId, filter.assignedCoordinator));
    }
    if (filter.search) {
      const pattern = `%${filter.search.trim()}%`;
      conditions.push(or(ilike(users.fullName, pattern), ilike(users.email, pattern))!);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (page - 1) * limit;

    const [rows, totalRows] = await Promise.all([
      executor
        .select()
        .from(users)
        .where(whereClause)
        .orderBy(desc(users.createdAt))
        .limit(limit)
        .offset(offset),
      executor.select({ value: count() }).from(users).where(whereClause),
    ]);

    const items = await this.hydrateUsers(rows, { includeHistory: false }, executor);
    const total = Number(totalRows[0]?.value ?? 0);

    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  },

  async listPendingApprovals(limit = 15, executor: DbExecutor = getDb()): Promise<SerializedUser[]> {
    const rows = await executor
      .select()
      .from(users)
      .where(eq(users.accountStatus, 'PENDING_APPROVAL'))
      .orderBy(desc(users.createdAt))
      .limit(limit);
    return this.hydrateUsers(rows, { includeHistory: false }, executor);
  },

  async listPendingWorkersForCoordinator(
    coordinatorId: string,
    limit = 10,
    executor: DbExecutor = getDb()
  ): Promise<SerializedUser[]> {
    const rows = await executor
      .select()
      .from(users)
      .where(
        and(
          eq(users.role, 'FIELD_WORKER'),
          eq(users.assignedCoordinatorId, coordinatorId),
          eq(users.accountStatus, 'PENDING_APPROVAL')
        )
      )
      .orderBy(desc(users.createdAt))
      .limit(limit);
    return this.hydrateUsers(rows, { includeHistory: false }, executor);
  },

  async getStats(executor: DbExecutor = getDb()) {
    const [
      totalUsersRes,
      totalCoordinatorsRes,
      pendingCoordinatorsRes,
      approvedCoordinatorsRes,
      totalWorkersRes,
      pendingWorkersRes,
      approvedWorkersRes,
      activeUsersRes,
      inactiveUsersRes,
    ] = await Promise.all([
      executor.select({ value: count() }).from(users),
      executor.select({ value: count() }).from(users).where(eq(users.role, 'COORDINATOR')),
      executor
        .select({ value: count() })
        .from(users)
        .where(and(eq(users.role, 'COORDINATOR'), eq(users.accountStatus, 'PENDING_APPROVAL'))),
      executor
        .select({ value: count() })
        .from(users)
        .where(and(eq(users.role, 'COORDINATOR'), eq(users.accountStatus, 'APPROVED'))),
      executor.select({ value: count() }).from(users).where(eq(users.role, 'FIELD_WORKER')),
      executor
        .select({ value: count() })
        .from(users)
        .where(and(eq(users.role, 'FIELD_WORKER'), eq(users.accountStatus, 'PENDING_APPROVAL'))),
      executor
        .select({ value: count() })
        .from(users)
        .where(and(eq(users.role, 'FIELD_WORKER'), eq(users.accountStatus, 'APPROVED'))),
      executor.select({ value: count() }).from(users).where(eq(users.accountStatus, 'APPROVED')),
      executor.select({ value: count() }).from(users).where(ne(users.accountStatus, 'APPROVED')),
    ]);

    const totalCoordinators = Number(totalCoordinatorsRes[0]?.value ?? 0);
    const totalWorkers = Number(totalWorkersRes[0]?.value ?? 0);

    return {
      totalUsers: Number(totalUsersRes[0]?.value ?? 0),
      totalCoordinators,
      pendingCoordinators: Number(pendingCoordinatorsRes[0]?.value ?? 0),
      approvedCoordinators: Number(approvedCoordinatorsRes[0]?.value ?? 0),
      fieldWorkers: totalWorkers,
      totalWorkers,
      pendingWorkers: Number(pendingWorkersRes[0]?.value ?? 0),
      approvedWorkers: Number(approvedWorkersRes[0]?.value ?? 0),
      coordinators: totalCoordinators,
      activeUsers: Number(activeUsersRes[0]?.value ?? 0),
      inactiveUsers: Number(inactiveUsersRes[0]?.value ?? 0),
    };
  },
};
