// Universal canonical webhook provider.
//
// This is the integration path for every payment source that does not expose a
// standard signed merchant webhook — payment links (Wix, Squarespace), no-code
// funnels (PayFunnels, MoonClerk), CRMs (HubSpot), wallets and P2P (Venmo,
// Zelle, Cash App, Google Pay), payout platforms (Payoneer), and any gateway
// wired up through an automation tool (Zapier / Make / n8n).
//
// You map the source's "payment succeeded" event to our canonical JSON shape
// and POST it here with a shared bearer token. Because we define the schema,
// field extraction is exact and the success signal is explicit — no guessing.
//
// Canonical payload:
//   {
//     "event_id":     "optional-idempotency-id",
//     "signup_id":    "signup_...",              // one of signup_id / email required
//     "email":        "customer@example.com",
//     "payment_id":   "provider-transaction-id", // optional; falls back to event_id
//     "payment_date": "2025-08-03T10:00:00Z",    // optional; defaults to now
//     "status":       "succeeded"                 // required; see SUCCESS set
//   }
//
// Auth: header `x-payment-token: <PAYMENT_GENERIC_SECRET>` (constant-time compare).

import crypto from 'node:crypto';
import { PaymentProvider } from './PaymentProvider.js';
import { coerceDate } from './extractors.js';
import { UnauthorizedError, ValidationError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

const SUCCESS_STATUSES = new Set([
  'succeeded',
  'success',
  'paid',
  'completed',
  'complete',
  'captured',
  'settled',
  'approved',
]);

export class GenericPaymentProvider extends PaymentProvider {
  /**
   * @param {object} options
   * @param {string} options.slug    Label for the source (any provider name).
   * @param {string} options.secret  Shared token expected in x-payment-token.
   */
  constructor({ slug, secret }) {
    super(slug);
    this.secret = secret;
  }

  async verifyAndParse({ rawBody, getHeader }) {
    const provided = getHeader('x-payment-token');
    if (!provided) throw new UnauthorizedError('Missing x-payment-token header');

    const a = Buffer.from(provided);
    const b = Buffer.from(this.secret);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new UnauthorizedError('Invalid payment token');
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new ValidationError('Invalid JSON body');
    }

    if (!payload.signup_id && !payload.email) {
      throw new ValidationError('Canonical payment payload requires signup_id or email');
    }

    const status = String(payload.status ?? '').toLowerCase();
    if (!SUCCESS_STATUSES.has(status)) {
      logger.info({ provider: this.slug, status }, 'canonical payment ignored (non-success status)');
      return null;
    }

    return {
      provider: this.slug,
      eventId: payload.event_id ?? undefined,
      signupId: payload.signup_id ?? null,
      email: payload.email ?? null,
      paymentProviderId: payload.payment_id ?? payload.event_id ?? `${this.slug}_${Date.now()}`,
      paymentDate: coerceDate(payload.payment_date),
    };
  }
}

export default GenericPaymentProvider;
