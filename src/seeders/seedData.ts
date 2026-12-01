import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { Activity } from '../models/Activity.js';
import { Report } from '../models/Report.js';
import { SyncLog } from '../models/SyncLog.js';
import { User } from '../models/User.js';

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

  const adminCreds = getRequiredSeedCreds('SEED_ADMIN');
  const coordCreds = getRequiredSeedCreds('SEED_COORDINATOR');
  const worker1Creds = getRequiredSeedCreds('SEED_WORKER1');
  const worker2Creds = getRequiredSeedCreds('SEED_WORKER2');

  await connectDatabase();

  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) {
    console.log('Database already has users. Clearing development collections for clean re-seed...');
    await Promise.all([
      Activity.deleteMany({}),
      SyncLog.deleteMany({}),
      Report.deleteMany({}),
      User.deleteMany({}),
    ]);
  }

  const [adminHash, coordHash, w1Hash, w2Hash] = await Promise.all([
    bcrypt.hash(adminCreds.password, 12),
    bcrypt.hash(coordCreds.password, 12),
    bcrypt.hash(worker1Creds.password, 12),
    bcrypt.hash(worker2Creds.password, 12),
  ]);

  const [admin, coordinator, worker1, worker2] = await User.create([
    {
      fullName: adminCreds.name,
      email: adminCreds.email,
      passwordHash: adminHash,
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
    },
    {
      fullName: coordCreds.name,
      email: coordCreds.email,
      passwordHash: coordHash,
      role: 'COORDINATOR',
      accountStatus: 'ACTIVE',
    },
    {
      fullName: worker1Creds.name,
      email: worker1Creds.email,
      passwordHash: w1Hash,
      role: 'FIELD_WORKER',
      accountStatus: 'ACTIVE',
    },
    {
      fullName: worker2Creds.name,
      email: worker2Creds.email,
      passwordHash: w2Hash,
      role: 'FIELD_WORKER',
      accountStatus: 'ACTIVE',
    },
  ]);

  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000);

  const reports = await Report.create([
    {
      localId: crypto.randomUUID(),
      category: 'Water Supply',
      description: 'Main borehole hand-pump seal ruptured, water pressure lost across Borehole #4.',
      location: 'Sector North - Borehole #4',
      priority: 'Critical',
      status: 'Submitted',
      reportedAt: hoursAgo(6),
      createdBy: worker1._id,
      assignedTo: null,
      version: 1,
      lastSyncedAt: hoursAgo(5),
      statusHistory: [
        { previousStatus: null, newStatus: 'Submitted', changedBy: worker1._id, changedAt: hoursAgo(6) },
      ],
    },
    {
      localId: crypto.randomUUID(),
      category: 'Equipment Damage',
      description: 'Solar inverter housing cracked during windstorm; output voltage fluctuating.',
      location: 'Kibera Clinic Substation',
      priority: 'High',
      status: 'Assigned',
      reportedAt: hoursAgo(20),
      createdBy: worker1._id,
      assignedTo: coordinator._id,
      version: 2,
      lastSyncedAt: hoursAgo(19),
      statusHistory: [
        { previousStatus: null, newStatus: 'Submitted', changedBy: worker1._id, changedAt: hoursAgo(20) },
        { previousStatus: 'Submitted', newStatus: 'Assigned', changedBy: coordinator._id, changedAt: hoursAgo(18) },
      ],
    },
    {
      localId: crypto.randomUUID(),
      category: 'Service Interruption',
      description: 'Distribution line feeder breaker tripped repeatedly serving East Market block.',
      location: 'East Market Feeder Line B',
      priority: 'High',
      status: 'In Progress',
      reportedAt: hoursAgo(36),
      createdBy: worker2._id,
      assignedTo: coordinator._id,
      version: 3,
      lastSyncedAt: hoursAgo(35),
      statusHistory: [
        { previousStatus: null, newStatus: 'Submitted', changedBy: worker2._id, changedAt: hoursAgo(36) },
        { previousStatus: 'Submitted', newStatus: 'Assigned', changedBy: coordinator._id, changedAt: hoursAgo(32) },
        { previousStatus: 'Assigned', newStatus: 'In Progress', changedBy: coordinator._id, changedAt: hoursAgo(28) },
      ],
    },
    {
      localId: crypto.randomUUID(),
      category: 'Safety Concern',
      description: 'Exposed underground cable conduit near pedestrian footbridge after heavy rainfall.',
      location: 'River Crossing Footbridge',
      priority: 'Critical',
      status: 'Resolved',
      reportedAt: hoursAgo(72),
      createdBy: worker2._id,
      assignedTo: coordinator._id,
      version: 4,
      lastSyncedAt: hoursAgo(70),
      statusHistory: [
        { previousStatus: null, newStatus: 'Submitted', changedBy: worker2._id, changedAt: hoursAgo(72) },
        { previousStatus: 'Submitted', newStatus: 'Assigned', changedBy: coordinator._id, changedAt: hoursAgo(68) },
        { previousStatus: 'Assigned', newStatus: 'In Progress', changedBy: coordinator._id, changedAt: hoursAgo(60) },
        { previousStatus: 'In Progress', newStatus: 'Resolved', changedBy: coordinator._id, changedAt: hoursAgo(48) },
      ],
    },
    {
      localId: crypto.randomUUID(),
      category: 'Maintenance',
      description: 'Quarterly valve greasing and pressure gauge calibration overdue on Tank 2.',
      location: 'Reservoir Storage Tank 2',
      priority: 'Low',
      status: 'Draft',
      reportedAt: hoursAgo(2),
      createdBy: worker1._id,
      assignedTo: null,
      version: 1,
      lastSyncedAt: hoursAgo(2),
      statusHistory: [
        { previousStatus: null, newStatus: 'Draft', changedBy: worker1._id, changedAt: hoursAgo(2) },
      ],
    },
    {
      localId: crypto.randomUUID(),
      category: 'Other',
      description: 'Duplicate meter reading request lacking serial plate verification.',
      location: 'West Zone Gatehouse',
      priority: 'Medium',
      status: 'Rejected',
      rejectionReason: 'Missing asset serial number and exact pole identifier.',
      reportedAt: hoursAgo(40),
      createdBy: worker2._id,
      assignedTo: null,
      version: 2,
      lastSyncedAt: hoursAgo(39),
      statusHistory: [
        { previousStatus: null, newStatus: 'Submitted', changedBy: worker2._id, changedAt: hoursAgo(40) },
        {
          previousStatus: 'Submitted',
          newStatus: 'Rejected',
          changedBy: coordinator._id,
          reason: 'Missing asset serial number and exact pole identifier.',
          changedAt: hoursAgo(30),
        },
      ],
    },
  ]);

  await Activity.create([
    {
      actorId: admin._id,
      actorRole: 'ADMIN',
      action: 'USER_CREATED',
      description: 'Development seed initialized administrator, coordinator, and field worker accounts',
      timestamp: hoursAgo(75),
    },
    {
      reportId: reports[0]._id,
      actorId: worker1._id,
      actorRole: 'FIELD_WORKER',
      action: 'REPORT_SUBMITTED',
      description: 'Submitted Water Supply report at Sector North - Borehole #4',
      timestamp: hoursAgo(6),
    },
    {
      reportId: reports[1]._id,
      actorId: coordinator._id,
      actorRole: 'COORDINATOR',
      action: 'REPORT_ASSIGNED',
      description: 'Assigned Equipment Damage report at Kibera Clinic Substation',
      timestamp: hoursAgo(18),
    },
    {
      reportId: reports[3]._id,
      actorId: coordinator._id,
      actorRole: 'COORDINATOR',
      action: 'REPORT_RESOLVED',
      description: 'Resolved Safety Concern report at River Crossing Footbridge',
      timestamp: hoursAgo(48),
    },
  ]);

  await SyncLog.create(
    reports.map((report) => ({
      reportLocalId: report.localId,
      reportId: report._id,
      userId: report.createdBy,
      operation: 'CREATE',
      result: 'SUCCESS',
      attemptCount: 1,
      timestamp: report.lastSyncedAt || now,
    }))
  );

  console.log('Development seed completed:');
  console.log(`- Users created: 4 (Admin: ${admin.email}, Coordinator: ${coordinator.email}, Workers: ${worker1.email}, ${worker2.email})`);
  console.log(`- Sample reports created: ${reports.length}`);

  await disconnectDatabase();
}
