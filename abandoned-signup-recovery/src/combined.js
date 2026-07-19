// Combined entry point: runs the HTTP API and the queue worker in ONE process.
//
// Use this for a simple, low-cost deployment (a single always-on service).
// For higher volume, run the API (src/server.js) and worker (src/workers/index.js)
// as separate processes instead so they scale independently.

import { createApp } from './app.js';
import { config } from './config/index.js';
import { logger } from './utils/logger.js';
import { disconnectPrisma } from './db/prisma.js';
import { closeConnection } from './queue/connection.js';
import { createRecoveryWorker } from './workers/recovery.worker.js';

const app = createApp();
const server = app.listen(config.port, () => {
  logger.info({ port: config.port, env: config.nodeEnv }, 'API listening (combined mode)');
});

const worker = createRecoveryWorker();
logger.info('recovery worker started (combined mode)');

async function shutdown(signal) {
  logger.info({ signal }, 'shutting down (combined)');
  try {
    await worker.close();
    await new Promise((resolve) => server.close(resolve));
    await closeConnection();
    await disconnectPrisma();
  } catch (err) {
    logger.error({ err }, 'error during shutdown');
  } finally {
    process.exit(0);
  }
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
