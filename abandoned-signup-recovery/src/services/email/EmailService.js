// Abstract email interface. Callers depend on this contract only; the concrete
// provider is chosen by the factory in ./index.js. The email layer contains no
// business logic — it validates, sends, retries transient failures, and logs.

/**
 * @typedef {object} SendEmailParams
 * @property {string} to           Recipient email address.
 * @property {string} subject
 * @property {string} html
 * @property {string} text
 * @property {string} [previewText] Preheader text.
 * @property {string} [idempotencyKey] Provider-level dedupe key. Guarantees the
 *   same logical email is not delivered twice even if send() is retried.
 */

/**
 * @typedef {object} SendEmailResult
 * @property {string} id       Provider message id.
 * @property {string} provider Provider name.
 */

export class EmailService {
  /**
   * @param {SendEmailParams} _params
   * @returns {Promise<SendEmailResult>}
   */
  // eslint-disable-next-line class-methods-use-this, no-unused-vars
  async sendEmail(_params) {
    throw new Error('EmailService.sendEmail() must be implemented by a subclass');
  }
}

/** Minimal, dependency-free email validation. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value) {
  return typeof value === 'string' && EMAIL_RE.test(value);
}

export default EmailService;
