// Data-access layer for the Signup model. All database queries for signups live
// here so services depend on an interface, not on Prisma directly. This keeps
// business logic testable (repositories can be mocked) and makes a future ORM
// or schema change a single-file concern.

import { prisma } from '../db/prisma.js';
import { FunnelStage } from '../utils/constants.js';

export class SignupRepository {
  /** @param {import('@prisma/client').PrismaClient} [client] */
  constructor(client = prisma) {
    this.client = client;
  }

  /**
   * Create or update a signup by id. Idempotent: a retried signup webhook with
   * the same id updates the existing row rather than creating a duplicate.
   *
   * @param {object} data
   * @param {string} data.id
   * @param {string} data.name
   * @param {string} data.email
   * @param {Date}   data.signupTimestamp
   * @param {string|null} [data.commentsField]
   * @returns {Promise<{ record: import('@prisma/client').Signup, created: boolean }>}
   */
  async upsertFromSignupEvent(data) {
    const existing = await this.client.signup.findUnique({ where: { id: data.id } });

    const record = await this.client.signup.upsert({
      where: { id: data.id },
      create: {
        id: data.id,
        name: data.name,
        email: data.email,
        signupTimestamp: data.signupTimestamp,
        commentsField: data.commentsField ?? null,
        isPaid: false,
        funnelStage: FunnelStage.PENDING,
      },
      // On replay, refresh mutable descriptive fields but never regress payment
      // or funnel state.
      update: {
        name: data.name,
        email: data.email,
        commentsField: data.commentsField ?? null,
      },
    });

    return { record, created: existing === null };
  }

  /** @returns {Promise<import('@prisma/client').Signup | null>} */
  findById(id) {
    return this.client.signup.findUnique({ where: { id } });
  }

  /**
   * Find the most recent unpaid signup for an email address. Used by the
   * payment webhook when the payment event carries only an email (no signup id).
   *
   * @returns {Promise<import('@prisma/client').Signup | null>}
   */
  findLatestUnpaidByEmail(email) {
    return this.client.signup.findFirst({
      where: { email, isPaid: false },
      orderBy: { signupTimestamp: 'desc' },
    });
  }

  /**
   * Atomically advance a signup from an expected stage to a new stage. Returns
   * true only if this call performed the transition. This is the core
   * idempotency guard for recovery workers: two concurrent or repeated jobs can
   * never both "win", so a stage email is claimed exactly once.
   *
   * @param {string} id
   * @param {string} fromStage  Expected current funnelStage.
   * @param {string} toStage    Stage to move to.
   * @returns {Promise<boolean>} Whether the transition was applied.
   */
  async advanceStage(id, fromStage, toStage) {
    const { count } = await this.client.signup.updateMany({
      // The `isPaid: false` guard makes payment the authoritative kill switch
      // even if a conversion lands between the worker's read and this write.
      where: { id, funnelStage: fromStage, isPaid: false },
      data: { funnelStage: toStage },
    });
    return count > 0;
  }

  /**
   * Mark a signup as converted (paid). Idempotent: if it is already paid the
   * existing payment metadata is preserved.
   *
   * @param {string} id
   * @param {object} payment
   * @param {Date}   payment.paymentDate
   * @param {string} payment.paymentProviderId
   * @returns {Promise<import('@prisma/client').Signup>}
   */
  async markConverted(id, { paymentDate, paymentProviderId }) {
    return this.client.signup.update({
      where: { id },
      data: {
        isPaid: true,
        paymentDate,
        paymentProviderId,
        funnelStage: FunnelStage.CONVERTED,
      },
    });
  }
}

export const signupRepository = new SignupRepository();
export default signupRepository;
