// Native Stripe provider. Uses the Stripe SDK's signature verification over the
// raw body, and treats a paid Checkout Session or a succeeded PaymentIntent as
// a conversion.

import Stripe from 'stripe';
import { PaymentProvider } from './PaymentProvider.js';
import { UnauthorizedError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

export class StripePaymentProvider extends PaymentProvider {
  /**
   * @param {object} options
   * @param {string} options.secretKey
   * @param {string} options.webhookSecret
   */
  constructor({ secretKey, webhookSecret }) {
    super('stripe');
    this.stripe = new Stripe(secretKey);
    this.webhookSecret = webhookSecret;
  }

  async verifyAndParse({ rawBody, getHeader }) {
    const signature = getHeader('stripe-signature');
    if (!signature) throw new UnauthorizedError('Missing Stripe signature');

    let event;
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
    } catch (err) {
      logger.warn({ err: err.message }, 'stripe signature verification failed');
      throw new UnauthorizedError('Invalid Stripe webhook signature');
    }

    const paymentDate = new Date((event.created ?? Math.floor(Date.now() / 1000)) * 1000);

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      if (session.payment_status !== 'paid') return null;
      return {
        provider: 'stripe',
        eventId: event.id,
        signupId: session.metadata?.signupId ?? session.client_reference_id ?? null,
        email: session.customer_details?.email ?? session.customer_email ?? null,
        paymentProviderId:
          typeof session.payment_intent === 'string' ? session.payment_intent : session.id,
        paymentDate,
      };
    }

    if (event.type === 'payment_intent.succeeded') {
      const intent = event.data.object;
      return {
        provider: 'stripe',
        eventId: event.id,
        signupId: intent.metadata?.signupId ?? null,
        email: intent.receipt_email ?? null,
        paymentProviderId: intent.id,
        paymentDate,
      };
    }

    return null; // event we don't act on
  }
}

export default StripePaymentProvider;
