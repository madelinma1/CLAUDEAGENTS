// Configurable HMAC webhook provider.
//
// Correct for any gateway that signs the *raw request body* with a shared
// secret and sends the digest in a header (Razorpay, Paystack, Checkout.com,
// LemonSqueezy, and many others). The exact header name, hash algorithm, and
// digest encoding are configured per provider in presets.js.
//
// NOTE: providers that sign something other than the raw body (e.g. Square
// signs URL+body, Adyen/Airwallex sign specific concatenations) are NOT covered
// by this adapter — route those through the canonical webhook, or add a
// dedicated adapter.

import crypto from 'node:crypto';
import { PaymentProvider } from './PaymentProvider.js';
import { extractPaymentFields, looksSuccessful } from './extractors.js';
import { UnauthorizedError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

export class HmacPaymentProvider extends PaymentProvider {
  /**
   * @param {object} options
   * @param {string} options.slug
   * @param {string} options.secret
   * @param {string} options.header            Header carrying the signature.
   * @param {string} [options.algorithm='sha256']
   * @param {'hex'|'base64'} [options.encoding='hex']
   * @param {string} [options.signaturePrefix] e.g. "sha256=" to strip before compare.
   * @param {object} [options.hints]           Field-extraction overrides.
   */
  constructor({ slug, secret, header, algorithm = 'sha256', encoding = 'hex', signaturePrefix, hints }) {
    super(slug);
    this.secret = secret;
    this.header = header;
    this.algorithm = algorithm;
    this.encoding = encoding;
    this.signaturePrefix = signaturePrefix;
    this.hints = hints ?? {};
  }

  async verifyAndParse({ rawBody, getHeader }) {
    const provided = getHeader(this.header);
    if (!provided) {
      throw new UnauthorizedError(`Missing ${this.header} signature header`);
    }

    const providedSig = this.signaturePrefix && provided.startsWith(this.signaturePrefix)
      ? provided.slice(this.signaturePrefix.length)
      : provided;

    const expected = crypto
      .createHmac(this.algorithm, this.secret)
      .update(rawBody)
      .digest(this.encoding);

    const a = Buffer.from(providedSig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new UnauthorizedError(`Invalid ${this.slug} webhook signature`);
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new UnauthorizedError('Invalid JSON body');
    }

    if (!looksSuccessful(payload, this.hints)) {
      logger.info({ provider: this.slug }, 'payment webhook ignored (not a successful payment)');
      return null;
    }

    const fields = extractPaymentFields(payload, this.hints);
    return { provider: this.slug, eventId: fields.paymentProviderId, ...fields };
  }
}

export default HmacPaymentProvider;
