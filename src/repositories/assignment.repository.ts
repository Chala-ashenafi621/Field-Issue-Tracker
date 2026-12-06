import { and, desc, eq } from 'drizzle-orm';
import { getDb, type DbExecutor } from '../config/db.js';
import { serializeAssignment } from '../db/serializers.js';
import { assignments, type AssignmentRow } from '../db/schema.js';

export const assignmentRepository = {
  async recordReportAssignment(
    input: {
      reportId: string;
      assigneeId: string;
      assignedById: string;
      reason?: string;
    },
    executor: DbExecutor = getDb()
  ): Promise<AssignmentRow> {
    const now = new Date();
    await executor
      .update(assignments)
      .set({ isActive: false, unassignedAt: now })
      .where(
        and(
          eq(assignments.assignmentType, 'REPORT_ASSIGNMENT'),
          eq(assignments.reportId, input.reportId),
          eq(assignments.isActive, true)
        )
      );

    const [created] = await executor
      .insert(assignments)
      .values({
        assignmentType: 'REPORT_ASSIGNMENT',
        reportId: input.reportId,
        workerId: null,
        assigneeId: input.assigneeId,
        assignedById: input.assignedById,
        reason: input.reason ?? null,
        isActive: true,
        assignedAt: now,
      })
      .returning();

    return created;
  },

  async recordWorkerCoordinatorAssignment(
    input: {
      workerId: string;
      coordinatorId: string;
      assignedById?: string | null;
      reason?: string;
    },
    executor: DbExecutor = getDb()
  ): Promise<AssignmentRow> {
    const now = new Date();
    await executor
      .update(assignments)
      .set({ isActive: false, unassignedAt: now })
      .where(
        and(
          eq(assignments.assignmentType, 'WORKER_COORDINATOR'),
          eq(assignments.workerId, input.workerId),
          eq(assignments.isActive, true)
        )
      );

    const [created] = await executor
      .insert(assignments)
      .values({
        assignmentType: 'WORKER_COORDINATOR',
        reportId: null,
        workerId: input.workerId,
        assigneeId: input.coordinatorId,
        assignedById: input.assignedById ?? null,
        reason: input.reason ?? null,
        isActive: true,
        assignedAt: now,
      })
      .returning();

    return created;
  },

  async deactivateWorkerCoordinatorAssignment(
    workerId: string,
    executor: DbExecutor = getDb()
  ): Promise<void> {
    await executor
      .update(assignments)
      .set({ isActive: false, unassignedAt: new Date() })
      .where(
        and(
          eq(assignments.assignmentType, 'WORKER_COORDINATOR'),
          eq(assignments.workerId, workerId),
          eq(assignments.isActive, true)
        )
      );
  },

  async listByReport(reportId: string, executor: DbExecutor = getDb()) {
    const rows = await executor
      .select()
      .from(assignments)
      .where(
        and(
          eq(assignments.assignmentType, 'REPORT_ASSIGNMENT'),
          eq(assignments.reportId, reportId)
        )
      )
      .orderBy(desc(assignments.assignedAt));
    return rows.map(serializeAssignment);
  },

  async listByWorker(workerId: string, executor: DbExecutor = getDb()) {
    const rows = await executor
      .select()
      .from(assignments)
      .where(
        and(
          eq(assignments.assignmentType, 'WORKER_COORDINATOR'),
          eq(assignments.workerId, workerId)
        )
      )
      .orderBy(desc(assignments.assignedAt));
    return rows.map(serializeAssignment);
  },
};
