// Business logic for ingesting a new signup: persist the customer and schedule
// the recovery funnel. Controllers call this; they contain no logic themselves.

import { signupRepository } from '../repositories/signup.repository.js';
import { scheduleRecoveryJobs } from '../queue/recoveryQueue.js';
import { logger } from '../utils/logger.js';

export class SignupService {
  constructor({ repository = signupRepository, scheduleJobs = scheduleRecoveryJobs } = {}) {
    this.repository = repository;
    this.scheduleJobs = scheduleJobs;
  }

  /**
   * Handle a validated signup event: store the record (idempotently) and, on
   * first creation, schedule the Day-3 and Day-5 recovery jobs.
   *
   * @param {object} event
   * @param {string} event.id
   * @param {string} event.name
   * @param {string} event.email
   * @param {Date}   event.signupTimestamp
   * @param {string|null} [event.commentsField]
   * @returns {Promise<import('@prisma/client').Signup>}
   */
  async handleSignup(event) {
    const { record, created } = await this.repository.upsertFromSignupEvent(event);

    if (created) {
      await this.scheduleJobs(record.id);
      logger.info({ signupId: record.id }, 'new signup ingested and funnel scheduled');
    } else {
      // Replayed webhook: jobs already scheduled (and idempotent anyway). Do
      // not reschedule or reset funnel state.
      logger.info({ signupId: record.id }, 'signup webhook replay ignored (already ingested)');
    }

    return record;
  }
}

export const signupService = new SignupService();
export default signupService;
