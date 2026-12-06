import dotenv from 'dotenv';
import http from 'http';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface HealthProbeResult {
  ready: boolean;
  reason: string;
}

export interface WaitForBackendOptions {
  healthUrl?: string;
  timeoutMs?: number;
  intervalMs?: number;
  requestTimeoutMs?: number;
  signal?: AbortSignal;
  log?: (message: string) => void;
}

export function resolveHealthUrlFromEnv(): string {
  dotenv.config({ path: path.resolve(__dirname, '../.env') });
  dotenv.config();

  if (process.env.BACKEND_HEALTH_URL?.trim()) {
    return process.env.BACKEND_HEALTH_URL.trim();
  }

  const port = Number(process.env.PORT) || 5000;
  return `http://127.0.0.1:${port}/api/health`;
}

export async function probeBackendHealth(
  healthUrl: string,
  requestTimeoutMs = 2000
): Promise<HealthProbeResult> {
  let parsed: URL;
  try {
    parsed = new URL(healthUrl);
  } catch {
    return { ready: false, reason: `Invalid health URL: ${healthUrl}` };
  }

  const client = parsed.protocol === 'https:' ? https : http;

  return new Promise<HealthProbeResult>((resolve) => {
    const req = client.get(parsed, { timeout: requestTimeoutMs }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let body: {
          success?: boolean;
          message?: string;
          data?: { status?: string; database?: string };
        } | null = null;

        try {
          body = JSON.parse(raw);
        } catch {
          body = null;
        }

        const statusCode = res.statusCode ?? 0;
        if (
          statusCode === 200 &&
          body?.success === true &&
          body?.data?.status === 'ok' &&
          body?.data?.database === 'connected'
        ) {
          resolve({ ready: true, reason: 'ok' });
          return;
        }

        const detail =
          body?.message ||
          (body?.data
            ? `status=${body.data.status ?? 'unknown'}, database=${body.data.database ?? 'unknown'}`
            : raw.slice(0, 120) || 'empty response');

        resolve({
          ready: false,
          reason: `HTTP ${statusCode} from ${healthUrl} (${detail})`,
        });
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error(`Request timed out after ${requestTimeoutMs}ms`));
    });

    req.on('error', (err: NodeJS.ErrnoException) => {
      const code = err.code ? `${err.code}: ` : '';
      resolve({
        ready: false,
        reason: `${code}${err.message}`,
      });
    });
  });
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Wait cancelled'));
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Wait cancelled'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function waitForBackend(options: WaitForBackendOptions = {}): Promise<void> {
  const healthUrl = options.healthUrl || resolveHealthUrlFromEnv();
  const timeoutMs = options.timeoutMs ?? (Number(process.env.BACKEND_WAIT_TIMEOUT_MS) || 20000);
  const intervalMs = options.intervalMs ?? (Number(process.env.BACKEND_POLL_INTERVAL_MS) || 250);
  const requestTimeoutMs = options.requestTimeoutMs ?? 2000;
  const log = options.log ?? ((msg: string) => console.log(msg));

  const startedAt = Date.now();
  const deadline = startedAt + timeoutMs;
  let lastReason = 'No probe attempted';
  let lastProgressLogAt = 0;

  log(`Waiting for backend API & PostgreSQL health at ${healthUrl} (timeout: ${timeoutMs}ms)...`);

  while (true) {
    if (options.signal?.aborted) {
      throw new Error('Backend readiness check aborted');
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      break;
    }

    const probe = await probeBackendHealth(
      healthUrl,
      Math.max(100, Math.min(requestTimeoutMs, remainingMs))
    );

    if (probe.ready) {
      const elapsed = Date.now() - startedAt;
      log(`Backend API and PostgreSQL are ready (${elapsed}ms). Starting Vite dev server...`);
      return;
    }

    lastReason = probe.reason;

    const now = Date.now();
    if (now - lastProgressLogAt >= 3000) {
      lastProgressLogAt = now;
      log(`Still waiting for backend readiness (${lastReason})...`);
    }

    const nextRemaining = deadline - Date.now();
    if (nextRemaining <= 0) {
      break;
    }

    await sleep(Math.min(intervalMs, nextRemaining), options.signal);
  }

  throw new Error(
    `Backend readiness check timed out after ${timeoutMs}ms for ${healthUrl}. Last check failed with: ${lastReason}. Ensure PostgreSQL is reachable via DATABASE_URL and check the [api] output above for backend startup errors.`
  );
}

const isCliEntry =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isCliEntry) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  process.on('SIGINT', abort);
  process.on('SIGTERM', abort);

  waitForBackend({ signal: controller.signal })
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      if (controller.signal.aborted) {
        process.exit(0);
      }
      const message = err instanceof Error ? err.message : String(err);
      console.error(`\n[startup error] ${message}\n`);
      process.exit(1);
    });
}
