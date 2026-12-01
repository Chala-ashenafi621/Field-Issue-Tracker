import mongoose from 'mongoose';
import { env } from './env.js';

export type DbConnectionState = 'connected' | 'connecting' | 'disconnected' | 'disconnecting';

const READY_STATE_MAP: Record<number, DbConnectionState> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function getDatabaseStatus(): DbConnectionState {
  return READY_STATE_MAP[mongoose.connection.readyState] || 'disconnected';
}

export async function connectDatabase(uri?: string): Promise<typeof mongoose> {
  const targetUri = uri || env.mongodbUri;
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  mongoose.set('strictQuery', true);
  return mongoose.connect(targetUri, {
    serverSelectionTimeoutMS: 5000,
  });
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export async function supportsTransactions(): Promise<boolean> {
  try {
    const admin = mongoose.connection.db?.admin();
    if (!admin) return false;
    const hello = await admin.command({ hello: 1 });
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    return false;
  }
}

export async function withOptionalTransaction<T>(
  operation: (session: mongoose.ClientSession | null) => Promise<T>
): Promise<T> {
  const canTransact = await supportsTransactions();
  if (!canTransact) {
    return operation(null);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
