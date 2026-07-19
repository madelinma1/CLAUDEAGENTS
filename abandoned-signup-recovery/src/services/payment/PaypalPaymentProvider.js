// Native PayPal provider. PayPal does not sign the body with a shared HMAC;
// instead you verify authenticity by calling PayPal's verify-webhook-signature
// API with the transmission headers. This adapter does exactly that.
//
// Treats PAYMENT.CAPTURE.COMPLETED (and CHECKOUT.ORDER.APPROVED) as conversions.

import { PaymentProvider } from './PaymentProvider.js';
import { extractPaymentFields } from './extractors.js';
import { UnauthorizedError, InternalError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

const API_BASE = {
  live: 'https://api-m.paypal.com',
  sandbox: 'https://api-m.sandbox.paypal.com',
};

const SUCCESS_EVENTS = new Set(['PAYMENT.CAPTURE.COMPLETED', 'CHECKOUT.ORDER.APPROVED']);

export class PaypalPaymentProvider extends PaymentProvider {
  /**
   * @param {object} options
   * @param {string} options.clientId
   * @param {string} options.clientSecret
   * @param {string} options.webhookId
   * @param {'live'|'sandbox'} [options.environment='live']
   */
  constructor({ clientId, clientSecret, webhookId, environment = 'live' }) {
    super('paypal');
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.webhookId = webhookId;
    this.apiBase = API_BASE[environment] ?? API_BASE.live;
  }

  async #accessToken() {
    const auth = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
    const res = await fetch(`${this.apiBase}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    if (!res.ok) throw new InternalError('PayPal auth failed');
    const json = await res.json();
    return json.access_token;
  }

  async verifyAndParse({ rawBody, getHeader }) {
    const event = JSON.parse(rawBody.toString('utf8'));

    const verificationBody = {
      auth_algo: getHeader('paypal-auth-algo'),
      cert_url: getHeader('paypal-cert-url'),
      transmission_id: getHeader('paypal-transmission-id'),
      transmission_sig: getHeader('paypal-transmission-sig'),
      transmission_time: getHeader('paypal-transmission-time'),
      webhook_id: this.webhookId,
      webhook_event: event,
    };

    const token = await this.#accessToken();
    const res = await fetch(`${this.apiBase}/v1/notifications/verify-webhook-signature`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(verificationBody),
    });
    const result = await res.json();
    if (result.verification_status !== 'SUCCESS') {
      logger.warn({ status: result.verification_status }, 'paypal webhook verification failed');
      throw new UnauthorizedError('Invalid PayPal webhook signature');
    }

    if (!SUCCESS_EVENTS.has(event.event_type)) return null;

    const resource = event.resource ?? {};
    const fields = extractPaymentFields(event, {
      emailPaths: ['resource.payer.email_address', 'resource.payer.payer_info.email'],
      paymentIdPaths: ['resource.id'],
      datePaths: ['resource.create_time', 'create_time'],
      signupIdPaths: ['resource.custom_id', 'resource.custom', 'resource.invoice_id'],
    });

    return {
      provider: 'paypal',
      eventId: event.id,
      ...fields,
      paymentProviderId: fields.paymentProviderId ?? resource.id,
    };
  }
}

export default PaypalPaymentProvider;
