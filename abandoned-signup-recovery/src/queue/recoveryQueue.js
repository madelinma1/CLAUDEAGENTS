// The recovery queue and helpers for scheduling / cancelling delayed jobs.
//
// Scheduling is idempotent via deterministic job ids (one per signup+stage), so
// a replayed signup webhook cannot create duplicate delayed jobs. Cancellation
// is best-effort defense-in-depth — the authoritative "stop" is the isPaid
// check performed inside the worker (see workers/recovery.worker.js).

import { Queue } from 'bullmq';
import { connection } from './connection.js';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import {
  RECOVERY_QUEUE_NAME,
  RECOVERY_JOB_NAME,
  RecoveryStage,
  recoveryJobId,
} from '../utils/constants.js';

export const recoveryQueue = new Queue(RECOVERY_QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    attempts: config.queue.attempts,
    backoff: { type: 'exponential', delay: config.queue.backoffMs },
    removeOnComplete: { age: 60 * 60 * 24 * 7, count: 1000 },
    removeOnFail: { age: 60 * 60 * 24 * 30 },
  },
});

/**
 * Schedule the two recovery follow-ups for a signup. Safe to call more than
 * once for the same signup — existing jobs with the same id are not duplicated.
 *
 * @param {string} signupId
 */
export async function scheduleRecoveryJobs(signupId) {
  const jobs = [
    { stage: RecoveryStage.DAY_3, delay: config.recovery.stage1DelayMs },
    { stage: RecoveryStage.DAY_5, delay: config.recovery.stage2DelayMs },
  ];

  await Promise.all(
    jobs.map(({ stage, delay }) =>
      recoveryQueue.add(
        RECOVERY_JOB_NAME,
        { signupId, stage },
        { delay, jobId: recoveryJobId(signupId, stage) },
      ),
    ),
  );

  logger.info({ signupId }, 'scheduled recovery jobs (day 3 + day 5)');
}

/**
 * Best-effort removal of any pending recovery jobs for a signup. Called when a
 * customer converts so cleanup is automatic and no operator action is required.
 * If a job has already started, the worker's own isPaid check still prevents
 * any email from being sent.
 *
 * @param {string} signupId
 */
export async function cancelRecoveryJobs(signupId) {
  const stages = [RecoveryStage.DAY_3, RecoveryStage.DAY_5];
  const results = await Promise.allSettled(
    stages.map(async (stage) => {
      const job = await recoveryQueue.getJob(recoveryJobId(signupId, stage));
      if (job) await job.remove();
    }),
  );

  const removed = results.filter((r) => r.status === 'fulfilled').length;
  logger.info({ signupId, removed }, 'cancelled pending recovery jobs on conversion');
}

export default recoveryQueue;
