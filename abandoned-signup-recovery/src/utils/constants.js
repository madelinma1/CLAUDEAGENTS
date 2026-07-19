// Shared constants and small enums used across services, queue, and workers.

/** Funnel stages — mirrors the Prisma `FunnelStage` enum. */
export const FunnelStage = Object.freeze({
  PENDING: 'PENDING',
  STAGE_1_EMAILED: 'STAGE_1_EMAILED',
  STAGE_2_EMAILED: 'STAGE_2_EMAILED',
  CONVERTED: 'CONVERTED',
});

/** Recovery funnel stage identifiers passed to the LLM and used in job data. */
export const RecoveryStage = Object.freeze({
  DAY_3: 1,
  DAY_5: 2,
});

/** Name of the BullMQ queue that drives recovery emails. */
export const RECOVERY_QUEUE_NAME = 'recovery-emails';

/** Job name used for every recovery job (stage is carried in the job data). */
export const RECOVERY_JOB_NAME = 'send-recovery-email';

/**
 * Deterministic job id per (signup, stage). BullMQ ignores an `add()` for a
 * jobId that already exists, which makes scheduling idempotent and lets us
 * target specific jobs for removal when a customer converts.
 */
export const recoveryJobId = (signupId, stage) => `recovery:${signupId}:stage:${stage}`;

/** Idempotency key for the email provider, per (signup, stage). */
export const emailIdempotencyKey = (signupId, stage) => `email:${signupId}:stage:${stage}`;
