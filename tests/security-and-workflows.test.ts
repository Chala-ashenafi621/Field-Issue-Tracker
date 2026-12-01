import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Activity } from '../src/models/Activity.js';
import { User } from '../src/models/User.js';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/testDb.js';

const app = createApp();

describe('Security, Ownership, User Management & Edge-Case Workflows', () => {
  beforeAll(async () => {
    await startTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  async function seedUsers() {
    const hash = await bcrypt.hash('StrongPass1!', 10);
    const [admin, coord, workerA, workerB] = await User.create([
      { fullName: 'Admin User', email: 'admin@test.org', passwordHash: hash, role: 'ADMIN', accountStatus: 'ACTIVE' },
      { fullName: 'Coord User', email: 'coord@test.org', passwordHash: hash, role: 'COORDINATOR', accountStatus: 'ACTIVE' },
      { fullName: 'Worker A', email: 'workera@test.org', passwordHash: hash, role: 'FIELD_WORKER', accountStatus: 'ACTIVE' },
      { fullName: 'Worker B', email: 'workerb@test.org', passwordHash: hash, role: 'FIELD_WORKER', accountStatus: 'ACTIVE' },
    ]);
    return { admin, coord, workerA, workerB };
  }

  async function agentFor(email: string) {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email, password: 'StrongPass1!' }).expect(200);
    return agent;
  }

  it('prevents unauthorized report access, edits, or deletions across different field workers', async () => {
    const { workerA, workerB, coord } = await seedUsers();
    const agentA = await agentFor(workerA.email);
    const agentB = await agentFor(workerB.email);
    const agentCoord = await agentFor(coord.email);

    const draftRes = await agentA
      .post('/api/reports')
      .send({
        localId: crypto.randomUUID(),
        category: 'Maintenance',
        description: 'Pump bearing lubrication needed at Station 3',
        location: 'Station 3',
        priority: 'Low',
        status: 'Draft',
      })
      .expect(201);

    const reportId = draftRes.body.data._id;

    // Worker B cannot view, edit, or delete Worker A's draft
    await agentB.get(`/api/reports/${reportId}`).expect(403);
    await agentB.put(`/api/reports/${reportId}`).send({ description: 'Hijacked description' }).expect(403);
    await agentB.delete(`/api/reports/${reportId}`).expect(403);

    // Coordinator cannot view private Drafts
    await agentCoord.get(`/api/reports/${reportId}`).expect(403);
    await agentCoord.get('/api/reports?status=Draft').expect(403);

    // Worker A submits draft -> then cannot silently edit or delete it
    await agentA.patch(`/api/reports/${reportId}/status`).send({ status: 'Submitted' }).expect(200);
    await agentA.put(`/api/reports/${reportId}`).send({ description: 'Silent edit attempt' }).expect(400);
    await agentA.delete(`/api/reports/${reportId}`).expect(400);
  });

  it('supports rejected report correction & resubmission, and reopening resolved reports', async () => {
    const { coord, workerA } = await seedUsers();
    const agentA = await agentFor(workerA.email);
    const agentCoord = await agentFor(coord.email);

    const created = await agentA
      .post('/api/reports')
      .send({
        localId: crypto.randomUUID(),
        category: 'Equipment Damage',
        description: 'Damaged transformer pole near market',
        location: 'Market Road',
        priority: 'High',
        status: 'Submitted',
      })
      .expect(201);

    const reportId = created.body.data._id;

    // Coordinator rejects with mandatory reason
    await agentCoord
      .patch(`/api/reports/${reportId}/status`)
      .send({ status: 'Rejected', reason: 'Missing transformer pole number' })
      .expect(200);

    // Worker A corrects & explicitly resubmits
    const resubmitted = await agentA
      .put(`/api/reports/${reportId}`)
      .send({
        location: 'Market Road - Pole #TX-42',
        resubmit: true,
        correctionNote: 'Added pole identifier TX-42',
      })
      .expect(200);
    expect(resubmitted.body.data.status).toBe('Submitted');

    // Coordinator assigns -> In Progress -> Resolved -> Reopened
    await agentCoord
      .patch(`/api/reports/${reportId}/status`)
      .send({ status: 'Assigned', assignedTo: coord._id.toString() })
      .expect(200);
    await agentCoord
      .patch(`/api/reports/${reportId}/status`)
      .send({ status: 'In Progress' })
      .expect(200);
    await agentCoord
      .patch(`/api/reports/${reportId}/status`)
      .send({ status: 'Resolved' })
      .expect(200);

    // Reopen requires mandatory reason and cannot be done by field worker
    await agentA
      .patch(`/api/reports/${reportId}/status`)
      .send({ status: 'Reopened', reason: 'Still leaking' })
      .expect(403);
    await agentCoord
      .patch(`/api/reports/${reportId}/status`)
      .send({ status: 'Reopened' })
      .expect(400);
    const reopened = await agentCoord
      .patch(`/api/reports/${reportId}/status`)
      .send({ status: 'Reopened', reason: 'Post-repair voltage inspection failed' })
      .expect(200);
    expect(reopened.body.data.status).toBe('Reopened');
  });

  it('blocks deactivated users immediately even with a previously issued session cookie', async () => {
    const { admin, workerA } = await seedUsers();
    const adminAgent = await agentFor(admin.email);
    const workerAgent = await agentFor(workerA.email);

    // Initially works
    await workerAgent.get('/api/auth/me').expect(200);

    // Admin deactivates Worker A
    await adminAgent
      .patch(`/api/users/${workerA._id}/status`)
      .send({ accountStatus: 'INACTIVE' })
      .expect(200);

    // Existing worker session is immediately blocked on protected endpoints
    await workerAgent.get('/api/auth/me').expect(403);
    await workerAgent.get('/api/reports').expect(403);
  });

  it('allows administrator user management and never exposes sensitive data in activities', async () => {
    const { admin, coord } = await seedUsers();
    const adminAgent = await agentFor(admin.email);
    const coordAgent = await agentFor(coord.email);

    // Coordinator cannot create users or view admin user list
    await coordAgent
      .post('/api/users')
      .send({
        fullName: 'Rogue Admin',
        email: 'rogue@test.org',
        password: 'StrongPass1!',
        role: 'ADMIN',
      })
      .expect(403);

    // Admin creates a new Coordinator
    const created = await adminAgent
      .post('/api/users')
      .send({
        fullName: 'North Coordinator',
        email: 'north.coord@test.org',
        password: 'StrongPass1!',
        role: 'COORDINATOR',
      })
      .expect(201);
    expect(created.body.data.passwordHash).toBeUndefined();
    expect(created.body.data.role).toBe('COORDINATOR');

    // Verify activity logs contain zero password hashes or secrets
    const logs = await Activity.find().lean();
    expect(logs.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(logs);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('StrongPass1!');
  });
});
