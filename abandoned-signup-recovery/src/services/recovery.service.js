// Core recovery funnel orchestration, invoked by the queue worker.
//
// This is where the kill switch and duplicate-prevention guarantees live:
//   1. Re-read the latest DB state and stop immediately if the customer paid.
//   2. Atomically claim the stage transition (updateMany with an expected
//      `from` stage). Only the caller that performs the transition proceeds,
//      so an email for a stage is generated and sent at most once even under
//      retries or concurrency.
//   3. Generate the email via the LLM abstraction and send it via the email
//      abstraction, using a provider idempotency key as a second layer of
//      duplicate protection.

import { signupRepository } from '../repositories/signup.repository.js';
import { llmService } from './llm/index.js';
import { emailService } from './email/index.js';
import { FunnelStage, RecoveryStage, emailIdempotencyKey } from '../utils/constants.js';
import { logger } from '../utils/logger.js';

// Maps a recovery stage to the funnel transition it performs.
const STAGE_TRANSITIONS = {
  [RecoveryStage.DAY_3]: { from: FunnelStage.PENDING, to: FunnelStage.STAGE_1_EMAILED },
  [RecoveryStage.DAY_5]: { from: FunnelStage.STAGE_1_EMAILED, to: FunnelStage.STAGE_2_EMAILED },
};

export class RecoveryService {
  constructor({ repository = signupRepository, llm = llmService, email = emailService } = {}) {
    this.repository = repository;
    this.llm = llm;
    this.email = email;
  }

  /**
   * Process one recovery job.
   *
   * @param {object} job
   * @param {string} job.signupId
   * @param {number} job.stage  RecoveryStage.DAY_3 | RecoveryStage.DAY_5
   * @returns {Promise<{ outcome: 'sent' | 'skipped_paid' | 'skipped_not_found' | 'skipped_stage', signupId: string }>}
   */
  async processRecovery({ signupId, stage }) {
    const log = logger.child({ signupId, stage });

    const signup = await this.repository.findById(signupId);
    if (!signup) {
      log.warn('recovery job for unknown signup; skipping');
      return { outcome: 'skipped_not_found', signupId };
    }

    // --- Global kill switch -------------------------------------------------
    if (signup.isPaid) {
      log.info('customer already paid; terminating recovery (kill switch)');
      return { outcome: 'skipped_paid', signupId };
    }

    const transition = STAGE_TRANSITIONS[stage];
    if (!transition) {
      log.error('unknown recovery stage; skipping');
      return { outcome: 'skipped_stage', signupId };
    }

    // --- Atomic claim: idempotency + duplicate prevention -------------------
    // Only one caller can move the row out of the expected `from` stage. If the
    // transition does not apply (already emailed, converted, or paid between
    // read and write), we stop without sending.
    const claimed = await this.repository.advanceStage(signupId, transition.from, transition.to);
    if (!claimed) {
      log.info('stage already handled or no longer eligible; skipping to avoid duplicate');
      return { outcome: 'skipped_stage', signupId };
    }

    // --- Generate + send ----------------------------------------------------
    const content = await this.llm.generateRecoveryEmail(
      { name: signup.name, email: signup.email, commentsField: signup.commentsField },
      stage,
    );

    await this.email.sendEmail({
      to: signup.email,
      subject: content.subject,
      html: content.html,
      text: content.text,
      previewText: content.previewText,
      // Second layer of dedupe: even if this job is retried after a send that
      // succeeded but crashed before acking, the provider drops the duplicate.
      idempotencyKey: emailIdempotencyKey(signupId, stage),
    });

    log.info('recovery email sent');
    return { outcome: 'sent', signupId };
  }
}

export const recoveryService = new RecoveryService();
export default recoveryService;
