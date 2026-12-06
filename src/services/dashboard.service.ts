import { and, count, desc, eq, inArray, isNotNull, ne, or } from 'drizzle-orm';
import { getDatabaseStatus, getDb } from '../config/db.js';
import {
  REPORT_CATEGORIES,
  REPORT_PRIORITIES,
  REPORT_STATUSES,
} from '../constants/domain.js';
import { activities, reports, syncLogs, users } from '../db/schema.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { reportRepository } from '../repositories/report.repository.js';
import { syncLogRepository } from '../repositories/syncLog.repository.js';
import { userRepository } from '../repositories/user.repository.js';

export const dashboardService = {
  async getWorkerDashboard(userId: string) {
    const db = getDb();

    const [
      workerUser,
      totalRes,
      draftRes,
      submittedRes,
      assignedRes,
      inProgressRes,
      resolvedRes,
      rejectedRes,
      reopenedRes,
      recentReportRows,
      recentActivityRows,
      priorityCounts,
    ] = await Promise.all([
      userRepository.findSerializedById(userId),
      db.select({ value: count() }).from(reports).where(eq(reports.createdById, userId)),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(eq(reports.createdById, userId), eq(reports.status, 'Draft'))),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(eq(reports.createdById, userId), eq(reports.status, 'Submitted'))),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(eq(reports.createdById, userId), eq(reports.status, 'Assigned'))),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(eq(reports.createdById, userId), eq(reports.status, 'In Progress'))),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(eq(reports.createdById, userId), eq(reports.status, 'Resolved'))),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(eq(reports.createdById, userId), eq(reports.status, 'Rejected'))),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(eq(reports.createdById, userId), eq(reports.status, 'Reopened'))),
      db
        .select()
        .from(reports)
        .where(eq(reports.createdById, userId))
        .orderBy(desc(reports.updatedAt))
        .limit(6),
      db
        .select()
        .from(activities)
        .where(eq(activities.actorId, userId))
        .orderBy(desc(activities.timestamp))
        .limit(8),
      Promise.all(
        REPORT_PRIORITIES.map(async (priority) => {
          const rows = await db
            .select({ value: count() })
            .from(reports)
            .where(and(eq(reports.createdById, userId), eq(reports.priority, priority)));
          return { priority, count: Number(rows[0]?.value ?? 0) };
        })
      ),
    ]);

    const [recentReports, recentActivities] = await Promise.all([
      reportRepository.hydrateReports(recentReportRows),
      activityRepository.hydrateActivities(recentActivityRows),
    ]);

    return {
      stats: {
        totalReports: Number(totalRes[0]?.value ?? 0),
        draftReports: Number(draftRes[0]?.value ?? 0),
        submittedReports: Number(submittedRes[0]?.value ?? 0),
        assignedReports: Number(assignedRes[0]?.value ?? 0),
        inProgressReports: Number(inProgressRes[0]?.value ?? 0),
        resolvedReports: Number(resolvedRes[0]?.value ?? 0),
        rejectedReports: Number(rejectedRes[0]?.value ?? 0),
        reopenedReports: Number(reopenedRes[0]?.value ?? 0),
      },
      assignedCoordinator: workerUser?.assignedCoordinator || null,
      priorityDistribution: priorityCounts,
      recentReports,
      recentActivities,
    };
  },

  async getCoordinatorDashboard(coordinatorId: string) {
    const db = getDb();
    const teamWorkerIds = await userRepository.findTeamWorkerIds(coordinatorId);
    const teamAccessExpr =
      teamWorkerIds.length > 0
        ? or(inArray(reports.createdById, teamWorkerIds), eq(reports.assignedToId, coordinatorId))!
        : eq(reports.assignedToId, coordinatorId);
    const teamScope = and(ne(reports.status, 'Draft'), teamAccessExpr)!;
    const teamUserIds = [...teamWorkerIds, coordinatorId];

    const [
      totalTeamWorkersRes,
      pendingWorkerApprovalsRes,
      approvedWorkersRes,
      totalReportsRes,
      awaitingReviewRes,
      assignedRes,
      inProgressRes,
      resolvedRes,
      rejectedRes,
      reopenedRes,
      criticalPriorityRes,
      failedSyncRes,
      latestSubmissionRows,
      attentionReportRows,
      pendingWorkersList,
      categoryBreakdown,
      priorityBreakdown,
      recentActivityRows,
    ] = await Promise.all([
      db
        .select({ value: count() })
        .from(users)
        .where(
          and(eq(users.role, 'FIELD_WORKER'), eq(users.assignedCoordinatorId, coordinatorId))
        ),
      db
        .select({ value: count() })
        .from(users)
        .where(
          and(
            eq(users.role, 'FIELD_WORKER'),
            eq(users.assignedCoordinatorId, coordinatorId),
            eq(users.accountStatus, 'PENDING_APPROVAL')
          )
        ),
      db
        .select({ value: count() })
        .from(users)
        .where(
          and(
            eq(users.role, 'FIELD_WORKER'),
            eq(users.assignedCoordinatorId, coordinatorId),
            eq(users.accountStatus, 'APPROVED')
          )
        ),
      db.select({ value: count() }).from(reports).where(teamScope),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(teamScope, eq(reports.status, 'Submitted'))),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(teamScope, eq(reports.status, 'Assigned'))),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(teamScope, eq(reports.status, 'In Progress'))),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(teamScope, eq(reports.status, 'Resolved'))),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(teamScope, eq(reports.status, 'Rejected'))),
      db
        .select({ value: count() })
        .from(reports)
        .where(and(teamScope, eq(reports.status, 'Reopened'))),
      db
        .select({ value: count() })
        .from(reports)
        .where(
          and(
            teamAccessExpr,
            inArray(reports.status, ['Submitted', 'Assigned', 'In Progress', 'Reopened']),
            eq(reports.priority, 'Critical')
          )
        ),
      db
        .select({ value: count() })
        .from(syncLogs)
        .where(and(inArray(syncLogs.userId, teamUserIds), eq(syncLogs.result, 'FAILED'))),
      db
        .select()
        .from(reports)
        .where(and(teamScope, eq(reports.status, 'Submitted')))
        .orderBy(desc(reports.createdAt))
        .limit(6),
      db
        .select()
        .from(reports)
        .where(
          and(
            teamScope,
            inArray(reports.status, ['Submitted', 'Reopened', 'Assigned']),
            inArray(reports.priority, ['Critical', 'High'])
          )
        )
        .orderBy(desc(reports.createdAt))
        .limit(6),
      userRepository.listPendingWorkersForCoordinator(coordinatorId, 10),
      Promise.all(
        REPORT_CATEGORIES.map(async (category) => {
          const rows = await db
            .select({ value: count() })
            .from(reports)
            .where(and(teamScope, eq(reports.category, category)));
          return { category, count: Number(rows[0]?.value ?? 0) };
        })
      ),
      Promise.all(
        REPORT_PRIORITIES.map(async (priority) => {
          const rows = await db
            .select({ value: count() })
            .from(reports)
            .where(and(teamScope, eq(reports.priority, priority)));
          return { priority, count: Number(rows[0]?.value ?? 0) };
        })
      ),
      db
        .select()
        .from(activities)
        .where(inArray(activities.actorId, teamUserIds))
        .orderBy(desc(activities.timestamp))
        .limit(10),
    ]);

    const [latestSubmissions, attentionReports, recentActivities] = await Promise.all([
      reportRepository.hydrateReports(latestSubmissionRows),
      reportRepository.hydrateReports(attentionReportRows),
      activityRepository.hydrateActivities(recentActivityRows),
    ]);

    return {
      stats: {
        totalTeamWorkers: Number(totalTeamWorkersRes[0]?.value ?? 0),
        pendingWorkerApprovals: Number(pendingWorkerApprovalsRes[0]?.value ?? 0),
        approvedWorkers: Number(approvedWorkersRes[0]?.value ?? 0),
        totalReports: Number(totalReportsRes[0]?.value ?? 0),
        awaitingReview: Number(awaitingReviewRes[0]?.value ?? 0),
        assigned: Number(assignedRes[0]?.value ?? 0),
        inProgress: Number(inProgressRes[0]?.value ?? 0),
        resolved: Number(resolvedRes[0]?.value ?? 0),
        rejected: Number(rejectedRes[0]?.value ?? 0),
        reopened: Number(reopenedRes[0]?.value ?? 0),
        criticalPriority: Number(criticalPriorityRes[0]?.value ?? 0),
        failedSyncCount: Number(failedSyncRes[0]?.value ?? 0),
      },
      pendingWorkersList,
      latestSubmissions,
      attentionReports,
      categoryBreakdown,
      priorityBreakdown,
      recentActivities,
    };
  },

  async getAdminDashboard() {
    const db = getDb();

    const [
      userStats,
      totalReportsRes,
      synchronizedReportsRes,
      failedSyncRes,
      conflictSyncRes,
      totalSyncLogsRes,
      pendingApprovals,
      recentActivityRows,
      recentSyncLogRows,
      statusBreakdown,
    ] = await Promise.all([
      userRepository.getStats(),
      db.select({ value: count() }).from(reports),
      db.select({ value: count() }).from(reports).where(isNotNull(reports.lastSyncedAt)),
      db.select({ value: count() }).from(syncLogs).where(eq(syncLogs.result, 'FAILED')),
      db.select({ value: count() }).from(syncLogs).where(eq(syncLogs.result, 'CONFLICT')),
      db.select({ value: count() }).from(syncLogs),
      userRepository.listPendingApprovals(15),
      db.select().from(activities).orderBy(desc(activities.timestamp)).limit(12),
      db.select().from(syncLogs).orderBy(desc(syncLogs.timestamp)).limit(10),
      Promise.all(
        REPORT_STATUSES.map(async (status) => {
          const rows = await db
            .select({ value: count() })
            .from(reports)
            .where(eq(reports.status, status));
          return { status, count: Number(rows[0]?.value ?? 0) };
        })
      ),
    ]);

    const [recentActivities, recentSyncLogs] = await Promise.all([
      activityRepository.hydrateActivities(recentActivityRows),
      syncLogRepository.hydrateSyncLogs(recentSyncLogRows),
    ]);

    return {
      stats: {
        ...userStats,
        totalReports: Number(totalReportsRes[0]?.value ?? 0),
        synchronizedReports: Number(synchronizedReportsRes[0]?.value ?? 0),
        failedSyncCount: Number(failedSyncRes[0]?.value ?? 0),
        conflictSyncCount: Number(conflictSyncRes[0]?.value ?? 0),
        totalSyncLogs: Number(totalSyncLogsRes[0]?.value ?? 0),
        databaseStatus: getDatabaseStatus(),
      },
      pendingApprovals,
      statusBreakdown,
      recentActivities,
      recentSyncLogs,
    };
  },
};
