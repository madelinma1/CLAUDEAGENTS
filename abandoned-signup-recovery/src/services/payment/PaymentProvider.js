// Abstract payment-provider interface.
//
// Every payment integration (Stripe, PayPal, an HMAC-signed gateway, or the
// universal canonical webhook) implements this contract. The webhook controller
// depends only on this interface, so new providers are added without touching
// business logic — exactly like the LLM and email abstractions.

/**
 * @typedef {object} NormalizedPaymentEvent
 * @property {string} provider           Provider slug that produced the event.
 * @property {string|null} signupId      Signup id if the event carries one.
 * @property {string|null} email         Payer email if available.
 * @property {string} paymentProviderId  The provider's transaction/reference id.
 * @property {Date} paymentDate          When the payment completed.
 * @property {string} [eventId]          Provider event id (for logging/idempotency).
 */

export class PaymentProvider {
  /** @param {string} slug */
  constructor(slug) {
    this.slug = slug;
  }

  /**
   * Verify authenticity and parse a webhook request.
   *
   * Implementations MUST verify the request came from the provider (signature,
   * HMAC, or shared secret) and throw UnauthorizedError otherwise. They return
   * a NormalizedPaymentEvent for a *successful* payment, or `null` for any event
   * that should be acknowledged but ignored (non-payment, not-yet-paid, etc.).
   *
   * @param {object} req
   * @param {Buffer} req.rawBody   Raw request body bytes (for signature checks).
   * @param {(name: string) => string|undefined} req.getHeader
   * @param {Record<string, unknown>} [req.query]
   * @returns {Promise<NormalizedPaymentEvent | null>}
   */
  // eslint-disable-next-line class-methods-use-this, no-unused-vars
  async verifyAndParse(_req) {
    throw new Error('PaymentProvider.verifyAndParse() must be implemented by a subclass');
  }
}

export default PaymentProvider;
