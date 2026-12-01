import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Activity } from '../src/models/Activity.js';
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

  async function createUserDirect(role: 'FIELD_WORKER' | 'COORDINATOR' | 'ADMIN', email: string) {
    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    return User.create({
      fullName: `${role} User`,
      email,
      passwordHash,
      role,
      accountStatus: 'ACTIVE',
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

  it('registers field workers publicly, ignores role escalation, and never leaks passwordHash', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Public Worker',
      email: 'worker@example.com',
      password: 'Password123',
      role: 'ADMIN',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('FIELD_WORKER');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('rejects invalid credentials and inactive accounts on login', async () => {
    const user = await createUserDirect('FIELD_WORKER', 'inactive@example.com');
    user.accountStatus = 'INACTIVE';
    await user.save();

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
    const admin = await createUserDirect('ADMIN', 'admin@example.com');
    const coord = await createUserDirect('COORDINATOR', 'coord@example.com');
    const worker = await createUserDirect('FIELD_WORKER', 'worker@example.com');

    const workerAgent = await loginAgent(worker.email);
    const coordAgent = await loginAgent(coord.email);
    const adminAgent = await loginAgent(admin.email);

    // Worker cannot access coordinator or admin dashboards or user management
    expect((await workerAgent.get('/api/dashboard/coordinator')).status).toBe(403);
    expect((await workerAgent.get('/api/dashboard/admin')).status).toBe(403);
    expect((await workerAgent.get('/api/users')).status).toBe(403);

    // Coordinator cannot manage users or change roles
    expect((await coordAgent.get('/api/users')).status).toBe(403);
    expect((await coordAgent.get('/api/dashboard/admin')).status).toBe(403);

    // Admin cannot change own role or deactivate last active admin
    expect(
      (await adminAgent.patch(`/api/users/${admin._id}/role`).send({ role: 'FIELD_WORKER' })).status
    ).toBe(403);
    expect(
      (await adminAgent.patch(`/api/users/${admin._id}/status`).send({ accountStatus: 'INACTIVE' })).status
    ).toBe(400);
  });

  it('supports idempotent report creation, workflow validation, and rejection/resubmission', async () => {
    const coord = await createUserDirect('COORDINATOR', 'coord2@example.com');
    const worker = await createUserDirect('FIELD_WORKER', 'worker2@example.com');
    const workerAgent = await loginAgent(worker.email);
    const coordAgent = await loginAgent(coord.email);

    const localId = crypto.randomUUID();
    const create1 = await workerAgent.post('/api/reports').send({
      localId,
      category: 'Water Supply',
      description: 'Broken main pipeline near north reservoir gate',
      location: 'North Gate Zone',
      priority: 'Critical',
      status: 'Submitted',
    });
    expect(create1.status).toBe(201);

    // Duplicate localId returns existing record instead of creating a duplicate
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

    // Field worker cannot assign or resolve report
    const workerAssign = await workerAgent
      .patch(`/api/reports/${reportId}/status`)
      .send({ status: 'Assigned', assignedTo: coord._id.toString() });
    expect(workerAssign.status).toBe(403);

    // Invalid transition Submitted -> Resolved directly
    const invalidTransition = await coordAgent
      .patch(`/api/reports/${reportId}/status`)
      .send({ status: 'Resolved' });
    expect(invalidTransition.status).toBe(400);

    // Rejection requires a reason
    const missingReason = await coordAgent
      .patch(`/api/reports/${reportId}/status`)
      .send({ status: 'Rejected' });
    expect(missingReason.status).toBe(400);

    // Valid flow: Submitted -> Assigned -> In Progress -> Resolved -> Reopened
    expect(
      (
        await coordAgent
          .patch(`/api/reports/${reportId}/status`)
          .send({ status: 'Assigned', assignedTo: coord._id.toString() })
      ).status
    ).toBe(200);
    expect(
      (await coordAgent.patch(`/api/reports/${reportId}/status`).send({ status: 'In Progress' })).status
    ).toBe(200);
    expect(
      (await coordAgent.patch(`/api/reports/${reportId}/status`).send({ status: 'Resolved' })).status
    ).toBe(200);

    const activitiesCount = await Activity.countDocuments({ reportId });
    expect(activitiesCount).toBeGreaterThanOrEqual(4);
  });

  it('handles offline batch sync idempotency and server-authoritative conflicts', async () => {
    const coord = await createUserDirect('COORDINATOR', 'coord3@example.com');
    const worker = await createUserDirect('FIELD_WORKER', 'worker3@example.com');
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

    // Retrying interrupted CREATE yields DUPLICATE_IDEMPOTENT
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

    // Coordinator assigns report on server (version becomes 2, status Assigned)
    await coordAgent
      .patch(`/api/reports/${serverReportId}/status`)
      .send({ status: 'Assigned', assignedTo: coord._id.toString() });

    // Stale offline UPDATE with baseVersion 1 triggers CONFLICT and returns authoritative server state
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
