import type http from 'http';
import { createApp } from './app.js';
import { bootstrapInitialAdmin } from './config/bootstrapAdmin.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';

const app = createApp();
let server: http.Server | null = null;
let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.log(`Received ${signal}. Shutting down gracefully...`);

  try {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }
    await disconnectDatabase();
    process.exit(0);
  } catch (err) {
    console.error('Error during graceful shutdown:', err);
    process.exit(1);
  }
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

async function startServer(): Promise<void> {
  try {
    console.log('Connecting to PostgreSQL...');
    await connectDatabase();
    console.log('Connected to PostgreSQL');

    await bootstrapInitialAdmin();

    await new Promise<void>((resolve, reject) => {
      let listening = false;
      const httpServer = app.listen(env.port, () => {
        listening = true;
        server = httpServer;
        console.log(`Backend API ready on http://localhost:${env.port} (${env.nodeEnv})`);
        resolve();
      });

      httpServer.on('error', (err: NodeJS.ErrnoException) => {
        if (!listening) {
          reject(err);
          return;
        }
        console.error(`Backend HTTP server runtime error on port ${env.port}:`, err.message);
      });
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(
      `Backend startup failed on port ${env.port} (PostgreSQL or HTTP server initialization error): ${message}`
    );
    await disconnectDatabase().catch(() => undefined);
    process.exit(1);
  }
}

void startServer();

export default app;
