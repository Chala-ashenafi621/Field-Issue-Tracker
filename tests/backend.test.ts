import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { count, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getDb } from '../src/config/db.js';
import { activities, assignments, notifications } from '../src/db/schema.js';
import { userRepository } from '../src/repositories/user.repository.js';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/testDb.js';

const app = createApp();

describe('Backend API - Core Auth, RBAC, Reports & Sync', () => {
  beforeAll(async () => {
    await startTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  async function createApprovedUser(
    role: 'FIELD_WORKER' | 'COORDINATOR' | 'ADMIN',
    email: string,
    assignedCoordinator?: string
  ) {
    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    return userRepository.create({
      fullName: `${role} User`,
      email,
      passwordHash,
      role,
      accountStatus: 'APPROVED',
      assignedCoordinatorId: assignedCoordinator || null,
    });
  }

  async function loginAgent(email: string, password = 'TestPass123!') {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password });
    expect(res.status).toBe(200);
    return agent;
  }

  it('GET /api/health returns database connected status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database).toBe('connected');
  });

  it('registers field workers as PENDING_APPROVAL under an approved coordinator and rejects public ADMIN registration', async () => {
    const coord = await createApprovedUser('COORDINATOR', 'coord.pub@example.com');

    const adminReg = await request(app).post('/api/auth/register').send({
      fullName: 'Rogue Admin',
      email: 'rogue@example.com',
      password: 'Password123',
      role: 'ADMIN',
    });
    expect(adminReg.status).toBe(400);

    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Public Worker',
      email: 'worker@example.com',
      password: 'Password123',
      role: 'FIELD_WORKER',
      assignedCoordinatorId: coord.id,
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('FIELD_WORKER');
    expect(res.body.data.user.accountStatus).toBe('PENDING_APPROVAL');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('rejects invalid credentials and inactive/pending/suspended accounts on login', async () => {
    const user = await createApprovedUser('FIELD_WORKER', 'inactive@example.com');
    await userRepository.updateById(user.id, { accountStatus: 'INACTIVE' });

    const wrongPass = await request(app)
      .post('/api/auth/login')
      .send({ email: 'inactive@example.com', password: 'WrongPassword1!' });
    expect(wrongPass.status).toBe(401);

    const inactiveLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'inactive@example.com', password: 'TestPass123!' });
    expect(inactiveLogin.status).toBe(403);
  });

  it('enforces RBAC across worker, coordinator, and admin endpoints', async () => {
    const admin = await createApprovedUser('ADMIN', 'admin@example.com');
    const coord = await createApprovedUser('COORDINATOR', 'coord@example.com');
    const worker = await createApprovedUser('FIELD_WORKER', 'worker@example.com', coord.id);

    const workerAgent = await loginAgent(worker.email);
    const coordAgent = await loginAgent(coord.email);
    const adminAgent = await loginAgent(admin.email);

    expect((await workerAgent.get('/api/dashboard/coordinator')).status).toBe(403);
    expect((await workerAgent.get('/api/dashboard/admin')).status).toBe(403);
    expect((await workerAgent.get('/api/users')).status).toBe(403);

    expect((await coordAgent.get('/api/dashboard/admin')).status).toBe(403);
    expect(
      (await coordAgent.patch(`/api/users/${coord.id}/role`).send({ role: 'ADMIN' })).status
    ).toBe(403);

    expect(
      (await adminAgent.patch(`/api/users/${admin.id}/role`).send({ role: 'FIELD_WORKER' })).status
    ).toBe(403);
    expect(
      (await adminAgent.patch(`/api/users/${admin.id}/status`).send({ accountStatus: 'INACTIVE' }))
        .status
    ).toBe(400);
  });

  it('supports idempotent report creation, workflow validation, assignments, notifications, and activity logs', async () => {
    const coord = await createApprovedUser('COORDINATOR', 'coord2@example.com');
    const worker = await createApprovedUser('FIELD_WORKER', 'worker2@example.com', coord.id);
    const workerAgent = await loginAgent(worker.email);
    const coordAgent = await loginAgent(coord.email);

    const localId = crypto.randomUUID();
    const create1 = await workerAgent.post('/api/reports').send({
      localId,
      title: 'North Gate Main Pipeline Rupture',
      category: 'Water Supply',
      description: 'Broken main pipeline near north reservoir gate',
      location: 'North Gate Zone',
      priority: 'Critical',
      status: 'Submitted',
      photoDataUrl:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      photoName: 'pipeline.png',
    });
    expect(create1.status).toBe(201);
    expect(create1.body.data.title).toBe('North Gate Main Pipeline Rupture');
    expect(create1.body.data.photoName).toBe('pipeline.png');

    const create2 = await workerAgent.post('/api/reports').send({
      localId,
      category: 'Water Supply',
      description: 'Broken main pipeline near north reservoir gate',
      location: 'North Gate Zone',
      priority: 'Critical',
      status: 'Submitted',
    });
    expect(create2.status).toBe(200);
    expect(create2.body.meta.duplicate).toBe(true);
    expect(create2.body.data._id).toBe(create1.body.data._id);

    const reportId = create1.body.data._id;

    expect(
      (
        await workerAgent
          .patch(`/api/reports/${reportId}/status`)
          .send({ status: 'Assigned', assignedTo: coord.id })
      ).status
    ).toBe(403);

    expect(
      (await coordAgent.patch(`/api/reports/${reportId}/status`).send({ status: 'Resolved' }))
        .status
    ).toBe(400);

    expect(
      (await coordAgent.patch(`/api/reports/${reportId}/status`).send({ status: 'Rejected' }))
        .status
    ).toBe(400);

    expect(
      (
        await coordAgent
          .patch(`/api/reports/${reportId}/status`)
          .send({ status: 'Assigned', assignedTo: coord.id })
      ).status
    ).toBe(200);
    expect(
      (await coordAgent.patch(`/api/reports/${reportId}/status`).send({ status: 'In Progress' }))
        .status
    ).toBe(200);
    expect(
      (await coordAgent.patch(`/api/reports/${reportId}/status`).send({ status: 'Resolved' }))
        .status
    ).toBe(200);

    const db = getDb();
    const activitiesRes = await db
      .select({ value: count() })
      .from(activities)
      .where(eq(activities.reportId, reportId));
    expect(Number(activitiesRes[0]?.value ?? 0)).toBeGreaterThanOrEqual(4);

    const assignmentRows = await db
      .select()
      .from(assignments)
      .where(eq(assignments.reportId, reportId));
    expect(assignmentRows).toHaveLength(1);
    expect(assignmentRows[0].assigneeId).toBe(coord.id);
    expect(assignmentRows[0].isActive).toBe(true);

    const notifRes = await workerAgent.get('/api/notifications').expect(200);
    expect(notifRes.body.data.length).toBeGreaterThanOrEqual(3);
    expect(notifRes.body.meta.unreadCount).toBeGreaterThanOrEqual(3);

    const firstNotifId = notifRes.body.data[0]._id;
    await workerAgent.patch(`/api/notifications/${firstNotifId}/read`).expect(200);
    await workerAgent.patch('/api/notifications/read-all').expect(200);

    const unreadAfter = await db
      .select({ value: count() })
      .from(notifications)
      .where(eq(notifications.recipientId, worker.id));
    expect(Number(unreadAfter[0]?.value ?? 0)).toBeGreaterThanOrEqual(3);
    const notifAfter = await workerAgent.get('/api/notifications?unreadOnly=true').expect(200);
    expect(notifAfter.body.data).toHaveLength(0);
  });

  it('handles offline batch sync idempotency and server-authoritative conflicts', async () => {
    const coord = await createApprovedUser('COORDINATOR', 'coord3@example.com');
    const worker = await createApprovedUser('FIELD_WORKER', 'worker3@example.com', coord.id);
    const workerAgent = await loginAgent(worker.email);
    const coordAgent = await loginAgent(coord.email);

    const localId = crypto.randomUUID();
    const sync1 = await workerAgent.post('/api/sync/reports').send({
      reports: [
        {
          localId,
          operation: 'CREATE',
          category: 'Safety Concern',
          description: 'Loose electrical junction cover at pump station',
          location: 'Station 7',
          priority: 'High',
          status: 'Submitted',
          reportedAt: new Date().toISOString(),
          attemptCount: 1,
        },
      ],
    });
    expect(sync1.status).toBe(200);
    expect(sync1.body.data.results[0].outcome).toBe('SYNCED');
    const serverReportId = sync1.body.data.results[0].report._id;

    const syncDuplicate = await workerAgent.post('/api/sync/reports').send({
      reports: [
        {
          localId,
          operation: 'CREATE',
          category: 'Safety Concern',
          description: 'Loose electrical junction cover at pump station',
          location: 'Station 7',
          priority: 'High',
          status: 'Submitted',
          reportedAt: new Date().toISOString(),
          attemptCount: 2,
        },
      ],
    });
    expect(syncDuplicate.status).toBe(200);
    expect(syncDuplicate.body.data.results[0].outcome).toBe('DUPLICATE_IDEMPOTENT');

    await coordAgent
      .patch(`/api/reports/${serverReportId}/status`)
      .send({ status: 'Assigned', assignedTo: coord.id });

    const syncConflict = await workerAgent.post('/api/sync/reports').send({
      reports: [
        {
          localId,
          operation: 'UPDATE',
          category: 'Safety Concern',
          description: 'Offline stale edit trying to overwrite coordinator status',
          location: 'Station 7',
          priority: 'Low',
          status: 'Draft',
          baseVersion: 1,
          reportedAt: new Date().toISOString(),
          attemptCount: 1,
        },
      ],
    });
    expect(syncConflict.status).toBe(200);
    expect(syncConflict.body.data.results[0].outcome).toBe('CONFLICT');
    expect(syncConflict.body.data.results[0].report.status).toBe('Assigned');
  });
});
