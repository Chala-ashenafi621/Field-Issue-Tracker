import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  clearTestDatabase,
  connectDatabase,
  disconnectDatabase,
  getDb,
  setTestDatabase,
  type AppDatabase,
} from '../../src/config/db.js';
import * as schema from '../../src/db/schema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, '../../drizzle');

let pgliteClient: PGlite | null = null;

export async function startTestDb(): Promise<string> {
  const externalTestUrl = process.env.DATABASE_TEST_URL?.trim();
  if (externalTestUrl) {
    const db = await connectDatabase(externalTestUrl);
    await migratePg(db as never, { migrationsFolder });
    return externalTestUrl;
  }

  pgliteClient = new PGlite();
  const pgliteDb = drizzlePglite(pgliteClient, { schema });
  await migratePglite(pgliteDb, { migrationsFolder });
  setTestDatabase(pgliteDb as unknown as AppDatabase, async () => {
    if (pgliteClient) {
      await pgliteClient.close();
      pgliteClient = null;
    }
  });
  return 'pglite://memory';
}

export async function clearTestDb(): Promise<void> {
  const db = getDb();
  await db.execute(
    sql`TRUNCATE TABLE notifications, activities, sync_logs, assignments, password_reset_tokens, report_status_history, reports, account_status_history, users RESTART IDENTITY CASCADE`
  );
}

export async function stopTestDb(): Promise<void> {
  await disconnectDatabase();
  clearTestDatabase();
  if (pgliteClient) {
    await pgliteClient.close();
    pgliteClient = null;
  }
}
