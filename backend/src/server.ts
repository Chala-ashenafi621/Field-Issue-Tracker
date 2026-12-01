import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';

const app = createApp();

async function startServer() {
  try {
    await connectDatabase();
    console.log('Connected to MongoDB');
  } catch (err) {
    console.error('Failed to connect to MongoDB on startup:', err);
  }

  const server = app.listen(env.port, () => {
    console.log(`Backend API running on http://localhost:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async () => {
    console.log('Shutting down gracefully...');
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer();

export default app;
