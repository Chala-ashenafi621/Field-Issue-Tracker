import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { PasswordResetToken } from '../src/models/PasswordResetToken.js';
import { User } from '../src/models/User.js';
import { setMailSenderForTesting, type MailPayload } from '../src/services/email.service.js';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/testDb.js';

const app = createApp();

describe('Approval Hierarchy, Team Isolation & Password Recovery', () => {
  beforeAll(async () => {
    await startTestDb();
  });

  afterAll(async () => {
    setMailSenderForTesting(null);
    await stopTestDb();
  });

  beforeEach(async () => {
    setMailSenderForTesting(null);
    await clearTestDb();
  });

  async function createAdmin(mustChangePassword = false) {
    const hash = await bcrypt.hash('AdminPass1!', 10);
    return User.create({
      fullName: 'Chief Admin',
      email: 'chief.admin@test.org',
      passwordHash: hash,
      role: 'ADMIN',
      accountStatus: 'APPROVED',
      mustChangePassword,
    });
  }

  async function loginAs(email: string, password: string) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password });
    return { agent, res };
  }

  it('enforces complete Coordinator -> Worker approval hierarchy and cross-team isolation', async () => {
    await createAdmin();
    const { agent: adminAgent } = await loginAs('chief.admin@test.org', 'AdminPass1!');

    // 1. Coordinator A & B register -> remain PENDING_APPROVAL and cannot log in
    const coordAReg = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Coordinator Alpha',
        email: 'coord.a@test.org',
        password: 'CoordPass1!',
        role: 'COORDINATOR',
      })
      .expect(201);
    expect(coordAReg.body.data.user.accountStatus).toBe('PENDING_APPROVAL');

    const coordBReg = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Coordinator Beta',
        email: 'coord.b@test.org',
        password: 'CoordPass1!',
        role: 'COORDINATOR',
      })
      .expect(201);

    // 2. Unapproved Coordinator cannot log in
    const pendingCoordLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'coord.a@test.org', password: 'CoordPass1!' });
    expect(pendingCoordLogin.status).toBe(403);
    expect(pendingCoordLogin.body.error.code).toBe('ACCOUNT_PENDING_APPROVAL');

    // Field Worker cannot register under an UNAPPROVED Coordinator
    const badWorkerReg = await request(app).post('/api/auth/register').send({
      fullName: 'Early Worker',
      email: 'early.worker@test.org',
      password: 'WorkerPass1!',
      role: 'FIELD_WORKER',
      assignedCoordinatorId: coordAReg.body.data.user._id,
    });
    expect(badWorkerReg.status).toBe(400);

    // 3. Administrator approves both Coordinators
    await adminAgent
      .patch(`/api/users/${coordAReg.body.data.user._id}/status`)
      .send({ accountStatus: 'APPROVED' })
      .expect(200);
    await adminAgent
      .patch(`/api/users/${coordBReg.body.data.user._id}/status`)
      .send({ accountStatus: 'APPROVED' })
      .expect(200);

    // 4. Coordinator A & B can now log in
    const { agent: coordAAgent, res: coordALogin } = await loginAs(
      'coord.a@test.org',
      'CoordPass1!'
    );
    expect(coordALogin.status).toBe(200);
    await coordAAgent.get('/api/dashboard/coordinator').expect(200);

    const { agent: coordBAgent } = await loginAs('coord.b@test.org', 'CoordPass1!');

    // Public approved coordinators endpoint lists both
    const publicCoords = await request(app).get('/api/auth/coordinators').expect(200);
    expect(publicCoords.body.data).toHaveLength(2);

    // 5. Worker A registers under Coordinator A -> PENDING_APPROVAL
    const workerAReg = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Worker Alpha',
        email: 'worker.a@test.org',
        password: 'WorkerPass1!',
        role: 'FIELD_WORKER',
        assignedCoordinatorId: coordAReg.body.data.user._id,
      })
      .expect(201);
    expect(workerAReg.body.data.user.accountStatus).toBe('PENDING_APPROVAL');

    // Cannot log in before approval
    const pendingWorkerLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'worker.a@test.org', password: 'WorkerPass1!' });
    expect(pendingWorkerLogin.status).toBe(403);

    // 8a. Coordinator B CANNOT approve Worker A (belongs to Coordinator A)
    await coordBAgent
      .patch(`/api/users/${workerAReg.body.data.user._id}/status`)
      .send({ accountStatus: 'APPROVED' })
      .expect(403);

    // Coordinator A CANNOT approve/modify Coordinator B
    await coordAAgent
      .patch(`/api/users/${coordBReg.body.data.user._id}/status`)
      .send({ accountStatus: 'SUSPENDED', reason: 'Unauthorized attempt' })
      .expect(403);

    // 6. Assigned Coordinator A approves Worker A
    await coordAAgent
      .patch(`/api/users/${workerAReg.body.data.user._id}/status`)
      .send({ accountStatus: 'APPROVED' })
      .expect(200);

    // 7. Worker A can now log in and submit reports
    const { agent: workerAAgent, res: workerALogin } = await loginAs(
      'worker.a@test.org',
      'WorkerPass1!'
    );
    expect(workerALogin.status).toBe(200);
    const createdReport = await workerAAgent
      .post('/api/reports')
      .send({
        localId: crypto.randomUUID(),
        category: 'Water Supply',
        description: 'Valve cracked at Sector 1 pump',
        location: 'Sector 1',
        priority: 'High',
        status: 'Submitted',
      })
      .expect(201);

    // 8b. Coordinator B CANNOT access Worker A's report; Coordinator A CAN
    await coordBAgent.get(`/api/reports/${createdReport.body.data._id}`).expect(403);
    await coordAAgent.get(`/api/reports/${createdReport.body.data._id}`).expect(200);

    // 9. Administrator can transfer Worker A to Coordinator B
    await adminAgent
      .patch(`/api/users/${workerAReg.body.data.user._id}/coordinator`)
      .send({ coordinatorId: coordBReg.body.data.user._id, reason: 'District rebalancing' })
      .expect(200);

    // Now Coordinator B sees Worker A in their team and can access the report
    const coordBTeam = await coordBAgent.get('/api/users').expect(200);
    expect(coordBTeam.body.data.some((u: { _id: string }) => u._id === workerAReg.body.data.user._id)).toBe(true);
    await coordBAgent.get(`/api/reports/${createdReport.body.data._id}`).expect(200);
  });

  it('blocks rejected and suspended accounts with rejection reasons and enforces initial admin password change', async () => {
    await createAdmin(true);
    const { agent: adminAgent, res: adminLogin } = await loginAs(
      'chief.admin@test.org',
      'AdminPass1!'
    );
    expect(adminLogin.body.data.user.mustChangePassword).toBe(true);

    // Operational routes blocked until initial password changed
    await adminAgent.get('/api/users').expect(403);

    // Change initial password
    await adminAgent
      .post('/api/auth/change-password')
      .send({ currentPassword: 'AdminPass1!', newPassword: 'UpdatedAdminPass2!' })
      .expect(200);

    // Operational routes now unlocked
    await adminAgent.get('/api/users').expect(200);

    // Register a Coordinator and reject with reason
    const coordReg = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Rejected Applicant',
        email: 'rejected.coord@test.org',
        password: 'CoordPass1!',
        role: 'COORDINATOR',
      })
      .expect(201);

    await adminAgent
      .patch(`/api/users/${coordReg.body.data.user._id}/status`)
      .send({ accountStatus: 'REJECTED', reason: 'Unverified regional credentials' })
      .expect(200);

    const rejectedLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'rejected.coord@test.org', password: 'CoordPass1!' });
    expect(rejectedLogin.status).toBe(403);
    expect(rejectedLogin.body.error.code).toBe('ACCOUNT_REJECTED');
    expect(rejectedLogin.body.error.details.rejectionReason).toBe(
      'Unverified regional credentials'
    );
  });

  it('handles forgot-password SMTP guard, hashed single-use reset tokens, expiration, and session invalidation', async () => {
    const admin = await createAdmin();
    const { agent: activeAgent } = await loginAs('chief.admin@test.org', 'AdminPass1!');
    await activeAgent.get('/api/auth/me').expect(200);

    // Without SMTP configured, backend truthfully returns 503 instead of pretending email was sent
    const unconfigured = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: admin.email });
    expect(unconfigured.status).toBe(503);
    expect(unconfigured.body.error.code).toBe('EMAIL_NOT_CONFIGURED');

    // Configure test mail sender
    const sentMails: MailPayload[] = [];
    setMailSenderForTesting(async (payload) => {
      sentMails.push(payload);
    });

    // Request for unknown email still returns generic 200 without leaking existence
    const unknownReq = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@test.org' })
      .expect(200);
    expect(sentMails).toHaveLength(0);

    // Request for real user sends reset link and stores SHA-256 hash only
    const realReq = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: admin.email })
      .expect(200);
    expect(realReq.body.data.message).toBe(unknownReq.body.data.message);
    expect(sentMails).toHaveLength(1);

    const match = sentMails[0].text.match(/token=([a-f0-9]+)/i);
    expect(match).not.toBeNull();
    const rawToken = match![1];

    const tokenDoc = await PasswordResetToken.findOne({ userId: admin._id }).exec();
    expect(tokenDoc).not.toBeNull();
    expect(tokenDoc!.tokenHash).not.toBe(rawToken);
    expect(tokenDoc!.tokenHash).toBe(crypto.createHash('sha256').update(rawToken).digest('hex'));

    // Reset password succeeds
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawToken, password: 'BrandNewPass9!' })
      .expect(200);

    // Previously active session cookie is invalidated
    await activeAgent.get('/api/auth/me').expect(401);

    // Reusing the same reset token fails
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawToken, password: 'AnotherPass9!' })
      .expect(400);

    // New password works for login
    const { res: newLogin } = await loginAs(admin.email, 'BrandNewPass9!');
    expect(newLogin.status).toBe(200);

    // Expired token is rejected
    const expiredRaw = crypto.randomBytes(32).toString('hex');
    await PasswordResetToken.create({
      userId: admin._id,
      tokenHash: crypto.createHash('sha256').update(expiredRaw).digest('hex'),
      expiresAt: new Date(Date.now() - 60_000),
    });
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: expiredRaw, password: 'ExpiredTryPass9!' })
      .expect(400);
  });
});
