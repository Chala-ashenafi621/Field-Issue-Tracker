import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { count } from 'drizzle-orm';
import { bootstrapInitialAdmin } from '../config/bootstrapAdmin.js';
import { connectDatabase, disconnectDatabase, getDb, withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import {
  accountStatusHistory,
  activities,
  assignments,
  notifications,
  passwordResetTokens,
  reportStatusHistory,
  reports,
  syncLogs,
  users,
} from '../db/schema.js';
import { assignmentRepository } from '../repositories/assignment.repository.js';
import { notificationRepository } from '../repositories/notification.repository.js';
import { reportRepository } from '../repositories/report.repository.js';
import { syncLogRepository } from '../repositories/syncLog.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { activityService } from '../services/activity.service.js';

function getRequiredSeedCreds(prefix: string) {
  const name = process.env[`${prefix}_NAME`];
  const email = process.env[`${prefix}_EMAIL`];
  const password = process.env[`${prefix}_PASSWORD`];
  if (!name || !email || !password) {
    throw new Error(
      `Missing seed environment variables for ${prefix} (${prefix}_NAME, ${prefix}_EMAIL, ${prefix}_PASSWORD). Check .env.`
    );
  }
  return { name, email: email.toLowerCase().trim(), password };
}

export async function runSeed() {
  if (env.isProduction || !env.allowSeed) {
    throw new Error(
      'Seeding is disabled. Set ALLOW_SEED=true in a non-production environment to run development seed.'
    );
  }

  if (!env.adminEmail || !env.adminInitialPassword) {
    throw new Error(
      'Missing ADMIN_EMAIL or ADMIN_INITIAL_PASSWORD environment variables for initial Administrator.'
    );
  }

  const coordCreds = getRequiredSeedCreds('SEED_COORDINATOR');
  const worker1Creds = getRequiredSeedCreds('SEED_WORKER1');
  const worker2Creds = getRequiredSeedCreds('SEED_WORKER2');

  await connectDatabase();
  const db = getDb();

  const existingUsers = await db.select({ value: count() }).from(users);
  if (Number(existingUsers[0]?.value ?? 0) > 0) {
    console.log('Clearing development tables for clean re-seed...');
    await withTransaction(async (tx) => {
      await tx.delete(notifications);
      await tx.delete(activities);
      await tx.delete(syncLogs);
      await tx.delete(assignments);
      await tx.delete(passwordResetTokens);
      await tx.delete(reportStatusHistory);
      await tx.delete(reports);
      await tx.delete(accountStatusHistory);
      await tx.delete(users);
    });
  }

  await bootstrapInitialAdmin();
  const admin = await userRepository.findByEmail(env.adminEmail);
  if (!admin) {
    throw new Error('Failed to bootstrap initial Administrator');
  }

  const [coordHash, w1Hash, w2Hash] = await Promise.all([
    bcrypt.hash(coordCreds.password, 12),
    bcrypt.hash(worker1Creds.password, 12),
    bcrypt.hash(worker2Creds.password, 12),
  ]);

  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000);

  const result = await withTransaction(async (tx) => {
    const coordinator = await userRepository.create(
      {
        fullName: coordCreds.name,
        email: coordCreds.email,
        passwordHash: coordHash,
        role: 'COORDINATOR',
        accountStatus: 'APPROVED',
        approvedById: admin.id,
        approvalDate: hoursAgo(80),
        statusHistoryEntry: {
          previousStatus: 'PENDING_APPROVAL',
          newStatus: 'APPROVED',
          changedById: admin.id,
          reason: 'Approved District Coordinator for development seed',
          changedAt: hoursAgo(80),
        },
      },
      tx
    );

    const worker1 = await userRepository.create(
      {
        fullName: worker1Creds.name,
        email: worker1Creds.email,
        passwordHash: w1Hash,
        role: 'FIELD_WORKER',
        accountStatus: 'APPROVED',
        assignedCoordinatorId: coordinator.id,
        approvedById: coordinator.id,
        approvalDate: hoursAgo(76),
        statusHistoryEntry: {
          previousStatus: 'PENDING_APPROVAL',
          newStatus: 'APPROVED',
          changedById: coordinator.id,
          assignedCoordinatorId: coordinator.id,
          reason: 'Approved by District Coordinator',
          changedAt: hoursAgo(76),
        },
      },
      tx
    );

    const worker2 = await userRepository.create(
      {
        fullName: worker2Creds.name,
        email: worker2Creds.email,
        passwordHash: w2Hash,
        role: 'FIELD_WORKER',
        accountStatus: 'APPROVED',
        assignedCoordinatorId: coordinator.id,
        approvedById: admin.id,
        approvalDate: hoursAgo(76),
        statusHistoryEntry: {
          previousStatus: 'PENDING_APPROVAL',
          newStatus: 'APPROVED',
          changedById: admin.id,
          assignedCoordinatorId: coordinator.id,
          reason: 'Approved by Administrator',
          changedAt: hoursAgo(76),
        },
      },
      tx
    );

    const pendingCoord = await userRepository.create(
      {
        fullName: 'Pending South Coordinator',
        email: 'pending.coord@nilepixel.local',
        passwordHash: coordHash,
        role: 'COORDINATOR',
        accountStatus: 'PENDING_APPROVAL',
        statusHistoryEntry: {
          previousStatus: null,
          newStatus: 'PENDING_APPROVAL',
          reason: 'Awaiting Administrator approval',
          changedAt: hoursAgo(5),
        },
      },
      tx
    );

    const pendingWorker = await userRepository.create(
      {
        fullName: 'Pending Field Technician',
        email: 'pending.worker@nilepixel.local',
        passwordHash: w1Hash,
        role: 'FIELD_WORKER',
        accountStatus: 'PENDING_APPROVAL',
        assignedCoordinatorId: coordinator.id,
        statusHistoryEntry: {
          previousStatus: null,
          newStatus: 'PENDING_APPROVAL',
          assignedCoordinatorId: coordinator.id,
          reason: 'Awaiting Coordinator or Administrator approval',
          changedAt: hoursAgo(3),
        },
      },
      tx
    );

    await assignmentRepository.recordWorkerCoordinatorAssignment(
      {
        workerId: worker1.id,
        coordinatorId: coordinator.id,
        assignedById: coordinator.id,
        reason: 'Initial team assignment',
      },
      tx
    );
    await assignmentRepository.recordWorkerCoordinatorAssignment(
      {
        workerId: worker2.id,
        coordinatorId: coordinator.id,
        assignedById: admin.id,
        reason: 'Initial team assignment',
      },
      tx
    );
    await assignmentRepository.recordWorkerCoordinatorAssignment(
      {
        workerId: pendingWorker.id,
        coordinatorId: coordinator.id,
        assignedById: pendingWorker.id,
        reason: 'Pending coordinator registration selection',
      },
      tx
    );

    const r1 = await reportRepository.create(
      {
        localId: crypto.randomUUID(),
        title: 'Ruptured Borehole #4 Hand-Pump Seal',
        category: 'Water Supply',
        description:
          'Main borehole hand-pump seal ruptured, water pressure lost across Borehole #4.',
        location: 'Sector North - Borehole #4',
        priority: 'Critical',
        status: 'Submitted',
        reportedAt: hoursAgo(6),
        createdById: worker1.id,
        assignedToId: null,
        version: 1,
        lastSyncedAt: hoursAgo(5),
        statusHistoryEntry: {
          previousStatus: null,
          newStatus: 'Submitted',
          changedById: worker1.id,
          changedAt: hoursAgo(6),
        },
      },
      tx
    );

    const r2 = await reportRepository.create(
      {
        localId: crypto.randomUUID(),
        title: 'Solar Inverter Housing Crack at Clinic',
        category: 'Equipment Damage',
        description: 'Solar inverter housing cracked during windstorm; output voltage fluctuating.',
        location: 'Kibera Clinic Substation',
        priority: 'High',
        status: 'Assigned',
        reportedAt: hoursAgo(20),
        createdById: worker1.id,
        assignedToId: coordinator.id,
        version: 2,
        lastSyncedAt: hoursAgo(19),
        statusHistoryEntry: {
          previousStatus: null,
          newStatus: 'Submitted',
          changedById: worker1.id,
          changedAt: hoursAgo(20),
        },
      },
      tx
    );
    await reportRepository.addStatusHistoryEntry(
      {
        reportId: r2.id,
        previousStatus: 'Submitted',
        newStatus: 'Assigned',
        changedById: coordinator.id,
        changedAt: hoursAgo(18),
      },
      tx
    );
    await assignmentRepository.recordReportAssignment(
      {
        reportId: r2.id,
        assigneeId: coordinator.id,
        assignedById: coordinator.id,
        reason: 'Assigned for inverter inspection',
      },
      tx
    );

    const r3 = await reportRepository.create(
      {
        localId: crypto.randomUUID(),
        title: 'East Market Feeder Line B Breaker Trip',
        category: 'Service Interruption',
        description: 'Distribution line feeder breaker tripped repeatedly serving East Market block.',
        location: 'East Market Feeder Line B',
        priority: 'High',
        status: 'In Progress',
        reportedAt: hoursAgo(36),
        createdById: worker2.id,
        assignedToId: coordinator.id,
        version: 3,
        lastSyncedAt: hoursAgo(35),
        statusHistoryEntry: {
          previousStatus: null,
          newStatus: 'Submitted',
          changedById: worker2.id,
          changedAt: hoursAgo(36),
        },
      },
      tx
    );
    await reportRepository.addStatusHistoryEntry(
      {
        reportId: r3.id,
        previousStatus: 'Submitted',
        newStatus: 'Assigned',
        changedById: coordinator.id,
        changedAt: hoursAgo(32),
      },
      tx
    );
    await reportRepository.addStatusHistoryEntry(
      {
        reportId: r3.id,
        previousStatus: 'Assigned',
        newStatus: 'In Progress',
        changedById: coordinator.id,
        changedAt: hoursAgo(28),
      },
      tx
    );
    await assignmentRepository.recordReportAssignment(
      {
        reportId: r3.id,
        assigneeId: coordinator.id,
        assignedById: coordinator.id,
      },
      tx
    );

    const r4 = await reportRepository.create(
      {
        localId: crypto.randomUUID(),
        title: 'Exposed Underground Cable Near Footbridge',
        category: 'Safety Concern',
        description:
          'Exposed underground cable conduit near pedestrian footbridge after heavy rainfall.',
        location: 'River Crossing Footbridge',
        priority: 'Critical',
        status: 'Resolved',
        reportedAt: hoursAgo(72),
        createdById: worker2.id,
        assignedToId: coordinator.id,
        version: 4,
        lastSyncedAt: hoursAgo(70),
        statusHistoryEntry: {
          previousStatus: null,
          newStatus: 'Submitted',
          changedById: worker2.id,
          changedAt: hoursAgo(72),
        },
      },
      tx
    );
    await reportRepository.addStatusHistoryEntry(
      {
        reportId: r4.id,
        previousStatus: 'Submitted',
        newStatus: 'Assigned',
        changedById: coordinator.id,
        changedAt: hoursAgo(68),
      },
      tx
    );
    await reportRepository.addStatusHistoryEntry(
      {
        reportId: r4.id,
        previousStatus: 'Assigned',
        newStatus: 'In Progress',
        changedById: coordinator.id,
        changedAt: hoursAgo(60),
      },
      tx
    );
    await reportRepository.addStatusHistoryEntry(
      {
        reportId: r4.id,
        previousStatus: 'In Progress',
        newStatus: 'Resolved',
        changedById: coordinator.id,
        changedAt: hoursAgo(48),
      },
      tx
    );
    await assignmentRepository.recordReportAssignment(
      {
        reportId: r4.id,
        assigneeId: coordinator.id,
        assignedById: coordinator.id,
      },
      tx
    );

    const r5 = await reportRepository.create(
      {
        localId: crypto.randomUUID(),
        title: 'Tank 2 Quarterly Valve & Gauge Maintenance',
        category: 'Maintenance',
        description: 'Quarterly valve greasing and pressure gauge calibration overdue on Tank 2.',
        location: 'Reservoir Storage Tank 2',
        priority: 'Low',
        status: 'Draft',
        reportedAt: hoursAgo(2),
        createdById: worker1.id,
        assignedToId: null,
        version: 1,
        lastSyncedAt: hoursAgo(2),
        statusHistoryEntry: {
          previousStatus: null,
          newStatus: 'Draft',
          changedById: worker1.id,
          changedAt: hoursAgo(2),
        },
      },
      tx
    );

    const r6 = await reportRepository.create(
      {
        localId: crypto.randomUUID(),
        title: 'West Zone Gatehouse Meter Verification',
        category: 'Other',
        description: 'Duplicate meter reading request lacking serial plate verification.',
        location: 'West Zone Gatehouse',
        priority: 'Medium',
        status: 'Rejected',
        rejectionReason: 'Missing asset serial number and exact pole identifier.',
        reportedAt: hoursAgo(40),
        createdById: worker2.id,
        assignedToId: null,
        version: 2,
        lastSyncedAt: hoursAgo(39),
        statusHistoryEntry: {
          previousStatus: null,
          newStatus: 'Submitted',
          changedById: worker2.id,
          changedAt: hoursAgo(40),
        },
      },
      tx
    );
    await reportRepository.addStatusHistoryEntry(
      {
        reportId: r6.id,
        previousStatus: 'Submitted',
        newStatus: 'Rejected',
        changedById: coordinator.id,
        reason: 'Missing asset serial number and exact pole identifier.',
        changedAt: hoursAgo(30),
      },
      tx
    );

    const seededReports = [r1, r2, r3, r4, r5, r6];

    await activityService.record(
      {
        actorId: admin.id,
        actorRole: 'ADMIN',
        action: 'USER_APPROVED',
        description: `Administrator approved Coordinator ${coordinator.fullName}`,
      },
      tx
    );
    await activityService.record(
      {
        actorId: pendingCoord.id,
        actorRole: 'COORDINATOR',
        action: 'USER_REGISTERED',
        description: `New Coordinator ${pendingCoord.fullName} registered and is awaiting Administrator approval`,
      },
      tx
    );
    await activityService.record(
      {
        actorId: pendingWorker.id,
        actorRole: 'FIELD_WORKER',
        action: 'USER_REGISTERED',
        description: `New Field Worker ${pendingWorker.fullName} registered under ${coordinator.fullName} (pending approval)`,
      },
      tx
    );
    await activityService.record(
      {
        reportId: r1.id,
        actorId: worker1.id,
        actorRole: 'FIELD_WORKER',
        action: 'REPORT_SUBMITTED',
        description: 'Submitted Water Supply report at Sector North - Borehole #4',
      },
      tx
    );
    await activityService.record(
      {
        reportId: r2.id,
        actorId: coordinator.id,
        actorRole: 'COORDINATOR',
        action: 'REPORT_ASSIGNED',
        description: 'Assigned Equipment Damage report at Kibera Clinic Substation',
      },
      tx
    );
    await activityService.record(
      {
        reportId: r4.id,
        actorId: coordinator.id,
        actorRole: 'COORDINATOR',
        action: 'REPORT_RESOLVED',
        description: 'Resolved Safety Concern report at River Crossing Footbridge',
      },
      tx
    );

    await notificationRepository.create(
      {
        recipientId: worker1.id,
        reportId: r2.id,
        actorId: coordinator.id,
        type: 'REPORT_ASSIGNED',
        title: 'Report Assigned',
        message: 'Solar Inverter Housing Crack at Clinic was assigned for inspection.',
      },
      tx
    );
    await notificationRepository.create(
      {
        recipientId: worker2.id,
        reportId: r6.id,
        actorId: coordinator.id,
        type: 'REPORT_REJECTED',
        title: 'Report Rejected',
        message:
          'West Zone Gatehouse Meter Verification was rejected: Missing asset serial number and exact pole identifier.',
      },
      tx
    );

    for (const report of seededReports) {
      await syncLogRepository.create(
        {
          reportLocalId: report.localId,
          reportId: report.id,
          userId: report.createdById,
          operation: 'CREATE',
          result: 'SUCCESS',
          attemptCount: 1,
          timestamp: report.lastSyncedAt || now,
        },
        tx
      );
    }

    return { coordinator, worker1, worker2, pendingCoord, pendingWorker, seededReports };
  });

  console.log('Development seed completed:');
  console.log(`- Initial Admin: ${admin.email} (mustChangePassword: true)`);
  console.log(
    `- Approved Coordinator: ${result.coordinator.email} | Pending Coordinator: ${result.pendingCoord.email}`
  );
  console.log(
    `- Approved Workers: ${result.worker1.email}, ${result.worker2.email} | Pending Worker: ${result.pendingWorker.email}`
  );
  console.log(`- Sample reports created: ${result.seededReports.length}`);

  await disconnectDatabase();
}
