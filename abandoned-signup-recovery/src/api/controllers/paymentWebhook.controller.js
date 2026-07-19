// Payment webhook controller (Stripe). Verifies the event signature over the
// raw body, maps it to our domain shape, and delegates to the payment service.

import Stripe from 'stripe';
import { config } from '../../config/index.js';
import { paymentService } from '../../services/payment.service.js';
import { extractPaymentFromStripeEvent } from '../validators/payment.validator.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { UnauthorizedError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

const stripe = new Stripe(config.stripe.secretKey);

export const handlePaymentWebhook = asyncHandler(async (req, res) => {
  const signature = req.get('stripe-signature');
  if (!signature || !req.rawBody) {
    throw new UnauthorizedError('Missing Stripe signature or raw body');
  }

  let event;
  try {
    // Verifies the signature over the exact raw bytes Stripe signed.
    event = stripe.webhooks.constructEvent(req.rawBody, signature, config.stripe.webhookSecret);
  } catch (err) {
    logger.warn({ err: err.message }, 'stripe signature verification failed');
    throw new UnauthorizedError('Invalid Stripe webhook signature');
  }

  const payment = extractPaymentFromStripeEvent(event);
  if (!payment) {
    // Event type we don't act on — acknowledge so Stripe stops retrying.
    return res.status(200).json({ received: true, ignored: event.type });
  }

  const result = await paymentService.handleSuccessfulPayment(payment);
  return res.status(200).json({ received: true, ...result });
});

export default handlePaymentWebhook;
