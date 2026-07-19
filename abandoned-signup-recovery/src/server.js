// API process entry point. Starts the HTTP server and wires graceful shutdown.
// The queue worker runs as a separate process (src/workers/index.js).

import { createApp } from './app.js';
import { config } from './config/index.js';
import { logger } from './utils/logger.js';
import { disconnectPrisma } from './db/prisma.js';
import { closeConnection } from './queue/connection.js';

const app = createApp();

const server = app.listen(config.port, () => {
  logger.info({ port: config.port, env: config.nodeEnv }, 'API server listening');
});

async function shutdown(signal) {
  logger.info({ signal }, 'shutting down API');
  server.close(async () => {
    try {
      await closeConnection();
      await disconnectPrisma();
    } catch (err) {
      logger.error({ err }, 'error during API shutdown');
    } finally {
      process.exit(0);
    }
  });

  // Force-exit if graceful shutdown stalls.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => logger.error({ reason }, 'unhandled promise rejection'));
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'uncaught exception');
  process.exit(1);
});
