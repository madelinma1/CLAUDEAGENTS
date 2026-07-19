// Worker process entry point. Run separately from the API (`npm run start:worker`
// or the `worker` service in docker-compose) so queue processing scales
// independently of HTTP traffic.

import { createRecoveryWorker } from './recovery.worker.js';
import { closeConnection } from '../queue/connection.js';
import { disconnectPrisma } from '../db/prisma.js';
import { logger } from '../utils/logger.js';

const worker = createRecoveryWorker();
logger.info('recovery worker started');

async function shutdown(signal) {
  logger.info({ signal }, 'shutting down worker');
  try {
    await worker.close();
    await closeConnection();
    await disconnectPrisma();
  } catch (err) {
    logger.error({ err }, 'error during worker shutdown');
  } finally {
    process.exit(0);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
