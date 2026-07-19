// Business logic for payment completion. Locates the customer, marks them
// converted, and cancels pending recovery jobs. Marking `isPaid = true` is the
// global kill switch that recovery workers honor on their next run; job
// cancellation here is best-effort cleanup so nothing lingers in the queue.

import { signupRepository } from '../repositories/signup.repository.js';
import { cancelRecoveryJobs } from '../queue/recoveryQueue.js';
import { logger } from '../utils/logger.js';

export class PaymentService {
  constructor({ repository = signupRepository, cancelJobs = cancelRecoveryJobs } = {}) {
    this.repository = repository;
    this.cancelJobs = cancelJobs;
  }

  /**
   * Handle a successful payment. Resolves the signup either by an explicit
   * signupId (preferred, from payment metadata) or by the payer's email.
   *
   * @param {object} payment
   * @param {string|null} payment.signupId
   * @param {string|null} payment.email
   * @param {string} payment.paymentProviderId
   * @param {Date}   payment.paymentDate
   * @returns {Promise<{ status: 'converted' | 'already_converted' | 'not_found', signupId?: string }>}
   */
  async handleSuccessfulPayment({ signupId, email, paymentProviderId, paymentDate }) {
    const signup = signupId
      ? await this.repository.findById(signupId)
      : email
        ? await this.repository.findLatestUnpaidByEmail(email)
        : null;

    if (!signup) {
      // Not an error: the payment may belong to a customer who never went
      // through this signup flow. Log and acknowledge so the provider stops
      // retrying the webhook.
      logger.warn({ signupId, email }, 'payment received but no matching signup found');
      return { status: 'not_found' };
    }

    if (signup.isPaid) {
      logger.info({ signupId: signup.id }, 'payment webhook replay ignored (already converted)');
      return { status: 'already_converted', signupId: signup.id };
    }

    await this.repository.markConverted(signup.id, { paymentDate, paymentProviderId });
    await this.cancelJobs(signup.id);

    logger.info({ signupId: signup.id, paymentProviderId }, 'signup converted; recovery halted');
    return { status: 'converted', signupId: signup.id };
  }
}

export const paymentService = new PaymentService();
export default paymentService;
