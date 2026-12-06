import http from 'http';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { probeBackendHealth, waitForBackend } from '../scripts/waitForBackend.js';
import { createApp } from '../src/app.js';
import * as dbModule from '../src/config/db.js';

describe('Backend Startup Readiness & Health Probe', () => {
  const activeServers: http.Server[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(
      activeServers.splice(0).map(
        (srv) =>
          new Promise<void>((resolve) => {
            srv.close(() => resolve());
          })
      )
    );
  });

  it('returns HTTP 503 with degraded status on GET /api/health when PostgreSQL is not connected', async () => {
    vi.spyOn(dbModule, 'getDatabaseStatus').mockReturnValue('disconnected');
    const app = createApp();

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.data.status).toBe('degraded');
    expect(res.body.data.database).toBe('disconnected');
  });

  it('waits until /api/health transitions from 503 degraded to 200 connected', async () => {
    let probeCount = 0;
    const server = http.createServer((req, res) => {
      if (req.url === '/api/health') {
        probeCount += 1;
        res.setHeader('Content-Type', 'application/json');
        if (probeCount < 3) {
          res.statusCode = 503;
          res.end(
            JSON.stringify({
              success: false,
              message: 'Database is connecting',
              data: { status: 'degraded', database: 'connecting' },
            })
          );
          return;
        }
        res.statusCode = 200;
        res.end(
          JSON.stringify({
            success: true,
            data: { status: 'ok', database: 'connected' },
          })
        );
        return;
      }
      res.statusCode = 404;
      res.end();
    });
    activeServers.push(server);

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Failed to bind ephemeral HTTP server');
    }
    const healthUrl = `http://127.0.0.1:${address.port}/api/health`;
    const logs: string[] = [];

    await waitForBackend({
      healthUrl,
      timeoutMs: 3000,
      intervalMs: 40,
      log: (msg) => logs.push(msg),
    });

    expect(probeCount).toBeGreaterThanOrEqual(3);
    expect(logs.some((line) => line.includes('Starting Vite dev server'))).toBe(true);
  });

  it('fails with a clear diagnostic error on timeout when backend is unreachable', async () => {
    const server = http.createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Failed to bind ephemeral port');
    }
    const unusedPort = address.port;
    await new Promise<void>((resolve) => server.close(() => resolve()));

    const healthUrl = `http://127.0.0.1:${unusedPort}/api/health`;
    const singleProbe = await probeBackendHealth(healthUrl, 500);
    expect(singleProbe.ready).toBe(false);
    expect(singleProbe.reason).toContain('ECONNREFUSED');

    await expect(
      waitForBackend({
        healthUrl,
        timeoutMs: 250,
        intervalMs: 50,
        log: () => undefined,
      })
    ).rejects.toThrow(/timed out after 250ms.*ECONNREFUSED/);
  });
});
