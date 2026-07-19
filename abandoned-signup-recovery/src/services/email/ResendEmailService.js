// Concrete email implementation backed by Resend.
//
// Responsibilities (no business logic): validate the recipient, send, retry
// transient failures with backoff, log the outcome, and surface failures to
// the caller. Provider-level idempotency keys ensure retries never produce a
// duplicate delivery.

import { Resend } from 'resend';
import { EmailService, isValidEmail } from './EmailService.js';
import { withRetry } from '../../utils/retry.js';
import { ValidationError, InternalError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

// Resend/network conditions worth retrying. Validation and auth errors are not.
function isTransient(error) {
  const status = error?.statusCode ?? error?.status;
  if (typeof status === 'number') return status === 429 || status >= 500;
  // No HTTP status → treat as a network-level error and retry.
  return true;
}

export class ResendEmailService extends EmailService {
  /**
   * @param {object} options
   * @param {string} options.apiKey
   * @param {string} options.from     Default From header (e.g. "Team <t@acme.com>").
   * @param {string} [options.replyTo]
   */
  constructor({ apiKey, from, replyTo }) {
    super();
    this.client = new Resend(apiKey);
    this.from = from;
    this.replyTo = replyTo;
  }

  /**
   * @param {import('./EmailService.js').SendEmailParams} params
   * @returns {Promise<import('./EmailService.js').SendEmailResult>}
   */
  async sendEmail({ to, subject, html, text, previewText, idempotencyKey }) {
    if (!isValidEmail(to)) {
      throw new ValidationError(`Invalid recipient email address: ${to}`);
    }

    const payload = {
      from: this.from,
      to: [to],
      subject,
      html,
      text,
      ...(this.replyTo ? { replyTo: this.replyTo } : {}),
      // Resend supports a preheader via a headers hint; keep it simple and
      // rely on the previewText baked into the HTML by the generator. Passing
      // it here documents intent for providers that support a dedicated field.
      ...(previewText ? { headers: { 'X-Entity-Preview': previewText } } : {}),
    };

    const requestOptions = idempotencyKey ? { idempotencyKey } : undefined;

    const result = await withRetry(
      async () => {
        // The Resend SDK returns { data, error } rather than throwing for API
        // errors. Normalize both into thrown errors so retry/backoff applies.
        const { data, error } = await this.client.emails.send(payload, requestOptions);
        if (error) {
          const err = new Error(error.message || 'Resend send failed');
          err.statusCode = error.statusCode ?? error.status;
          err.name = error.name;
          throw err;
        }
        return data;
      },
      {
        retries: 3,
        baseDelayMs: 500,
        shouldRetry: isTransient,
        onRetry: ({ attempt, error, delayMs }) =>
          logger.warn({ attempt, delayMs, err: error?.message, to }, 'retrying email send'),
      },
    ).catch((error) => {
      logger.error({ err: error, to, subject }, 'email send failed permanently');
      throw new InternalError('Failed to send email', error);
    });

    logger.info({ to, subject, messageId: result?.id }, 'email sent');
    return { id: result?.id, provider: 'resend' };
  }
}

export default ResendEmailService;
