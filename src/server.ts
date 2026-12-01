import { createApp } from './app.js';
import { bootstrapInitialAdmin } from './config/bootstrapAdmin.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`Backend API running on http://localhost:${env.port} (${env.nodeEnv})`);
});

connectDatabase()
  .then(async () => {
    console.log('Connected to MongoDB');
    await bootstrapInitialAdmin();
  })
  .catch((err) => {
    console.error(
      'MongoDB initial connection failed (health endpoint running in degraded mode):',
      err
    );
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

export default app;
