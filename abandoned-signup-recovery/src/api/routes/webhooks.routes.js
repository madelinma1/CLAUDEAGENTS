// Webhook routes. Each signed webhook uses the raw-body parser so signatures
// can be verified over the exact bytes the sender signed.

import { Router } from 'express';
import { rawJsonBody } from '../middleware/rawBody.js';
import { verifySignupSignature } from '../middleware/verifySignupSignature.js';
import { handleSignupWebhook } from '../controllers/signupWebhook.controller.js';
import { handlePaymentWebhook } from '../controllers/paymentWebhook.controller.js';

export const webhooksRouter = Router();

// POST /webhooks/signup — HMAC-signed by the signup source.
webhooksRouter.post('/signup', rawJsonBody(), verifySignupSignature, handleSignupWebhook);

// POST /webhooks/payment            — uses the configured default provider.
// POST /webhooks/payment/:provider  — routes to a specific provider adapter
//   (stripe, paypal, razorpay, paystack, checkout, lemonsqueezy, or any
//   canonical-webhook provider such as wix, squarespace, hubspot, generic, ...).
// Each provider adapter verifies authenticity over the raw body.
webhooksRouter.post('/payment', rawJsonBody(), handlePaymentWebhook);
webhooksRouter.post('/payment/:provider', rawJsonBody(), handlePaymentWebhook);

export default webhooksRouter;
