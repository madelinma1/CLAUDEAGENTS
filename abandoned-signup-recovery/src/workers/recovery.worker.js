// Recovery worker. Consumes delayed jobs from the recovery queue and delegates
// each one to the recovery service. The worker is intentionally thin: all
// funnel logic, the kill switch, and duplicate prevention live in the service.

import { Worker } from 'bullmq';
import { connection } from '../queue/connection.js';
import { recoveryService } from '../services/recovery.service.js';
import { RECOVERY_QUEUE_NAME } from '../utils/constants.js';
import { logger } from '../utils/logger.js';

/**
 * Create (but do not implicitly start extra config on) the recovery worker.
 * BullMQ workers begin processing as soon as they are constructed.
 *
 * @returns {import('bullmq').Worker}
 */
export function createRecoveryWorker() {
  const worker = new Worker(
    RECOVERY_QUEUE_NAME,
    async (job) => {
      const { signupId, stage } = job.data;
      return recoveryService.processRecovery({ signupId, stage });
    },
    {
      connection,
      // Tune concurrency for your LLM/email rate limits.
      concurrency: 5,
    },
  );

  worker.on('completed', (job, result) => {
    logger.info({ jobId: job.id, result }, 'recovery job completed');
  });

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, attemptsMade: job?.attemptsMade, err }, 'recovery job failed');
  });

  return worker;
}

export default createRecoveryWorker;
