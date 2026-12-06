import { Pool as NeonPool, neonConfig } from '@neondatabase/serverless';
import { sql } from 'drizzle-orm';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import { Pool as PgPool } from 'pg';
import ws from 'ws';
import * as schema from '../db/schema.js';
import { env } from './env.js';

export type DbConnectionState = 'connected' | 'connecting' | 'disconnected' | 'disconnecting';

// Common Drizzle executor type accepted by both root DB instances and transactions
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DbExecutor = PgDatabase<any, typeof schema>;
export type AppDatabase = DbExecutor;

interface GlobalPgState {
  pool: PgPool | NeonPool | null;
  db: AppDatabase | null;
  status: DbConnectionState;
  connectionUrl: string | null;
  connectPromise: Promise<AppDatabase> | null;
  isTestOverride: boolean;
}

const globalForPg = globalThis as typeof globalThis & {
  __fieldTrackPgState?: GlobalPgState;
};

function getState(): GlobalPgState {
  if (!globalForPg.__fieldTrackPgState) {
    globalForPg.__fieldTrackPgState = {
      pool: null,
      db: null,
      status: 'disconnected',
      connectionUrl: null,
      connectPromise: null,
      isTestOverride: false,
    };
  }
  return globalForPg.__fieldTrackPgState;
}

function isNeonConnectionUrl(url: string): boolean {
  return /neon\.tech|neon\.database/i.test(url);
}

export function getDatabaseStatus(): DbConnectionState {
  return getState().status;
}

export function getDb(): AppDatabase {
  const state = getState();
  if (!state.db) {
    throw new Error('PostgreSQL database has not been initialized. Call connectDatabase() first.');
  }
  return state.db;
}

export function setTestDatabase(testDb: AppDatabase, customClose?: () => Promise<void>): void {
  const state = getState();
  state.db = testDb;
  state.pool = customClose
    ? ({ end: customClose } as unknown as PgPool)
    : null;
  state.status = 'connected';
  state.connectionUrl = 'pglite://memory';
  state.connectPromise = null;
  state.isTestOverride = true;
}

export function clearTestDatabase(): void {
  const state = getState();
  state.db = null;
  state.pool = null;
  state.status = 'disconnected';
  state.connectionUrl = null;
  state.connectPromise = null;
  state.isTestOverride = false;
}

export async function connectDatabase(uri?: string): Promise<AppDatabase> {
  const state = getState();

  if (state.isTestOverride && state.db) {
    state.status = 'connected';
    return state.db;
  }

  const targetUri = (uri || env.databaseUrl).trim();
  if (!targetUri) {
    throw new Error(
      'Missing DATABASE_URL environment variable. Set DATABASE_URL to a PostgreSQL connection string.'
    );
  }

  if (state.db && state.status === 'connected' && state.connectionUrl === targetUri) {
    return state.db;
  }

  if (state.connectPromise) {
    return state.connectPromise;
  }

  state.status = 'connecting';
  state.connectPromise = (async () => {
    try {
      let dbInstance: AppDatabase;
      let poolInstance: PgPool | NeonPool;

      if (isNeonConnectionUrl(targetUri)) {
        neonConfig.webSocketConstructor = ws;
        const neonPool = new NeonPool({
          connectionString: targetUri,
          max: env.isVercel ? 5 : 10,
          idleTimeoutMillis: 10000,
          connectionTimeoutMillis: 10000,
        });
        neonPool.on('error', (poolErr: Error) => {
          console.error('[Neon Pool Error]', poolErr.message);
        });
        poolInstance = neonPool;
        dbInstance = drizzleNeon(neonPool, { schema }) as unknown as AppDatabase;
      } else {
        const pgPool = new PgPool({
          connectionString: targetUri,
          max: env.isVercel ? 5 : 10,
          idleTimeoutMillis: env.isVercel ? 10000 : 30000,
          connectionTimeoutMillis: 5000,
        });
        pgPool.on('error', (poolErr) => {
          console.error('[PostgreSQL Pool Error]', poolErr.message);
        });
        poolInstance = pgPool;
        dbInstance = drizzlePg(pgPool, { schema }) as unknown as AppDatabase;
      }

      // Verify connectivity immediately
      await dbInstance.execute(sql`SELECT 1`);

      state.pool = poolInstance;
      state.db = dbInstance;
      state.connectionUrl = targetUri;
      state.status = 'connected';
      return dbInstance;
    } catch (err) {
      state.status = 'disconnected';
      throw err;
    } finally {
      state.connectPromise = null;
    }
  })();

  return state.connectPromise;
}

export async function pingDatabase(): Promise<boolean> {
  const state = getState();
  if (!state.db || state.status !== 'connected') {
    return false;
  }
  try {
    await state.db.execute(sql`SELECT 1`);
    return true;
  } catch {
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  const state = getState();
  if (state.status === 'disconnected' && !state.pool && !state.db) {
    return;
  }

  state.status = 'disconnecting';
  try {
    if (state.pool && typeof state.pool.end === 'function') {
      await state.pool.end();
    }
  } finally {
    state.pool = null;
    state.db = null;
    state.connectionUrl = null;
    state.connectPromise = null;
    state.isTestOverride = false;
    state.status = 'disconnected';
  }
}

export async function withTransaction<T>(
  operation: (tx: DbExecutor) => Promise<T>
): Promise<T> {
  const db = getDb();
  return db.transaction(async (tx) => operation(tx as unknown as DbExecutor));
}
