// Verifies the signup webhook signature: HMAC-SHA256 over the raw request body
// using the shared SIGNUP_WEBHOOK_SECRET, compared in constant time. The sender
// must include the hex digest in the `x-signup-signature` header.
//
// Requires rawJsonBody() to run first so `req.rawBody` is populated.

import crypto from 'node:crypto';
import { config } from '../../config/index.js';
import { UnauthorizedError } from '../../utils/errors.js';

export function verifySignupSignature(req, _res, next) {
  const provided = req.get('x-signup-signature');
  if (!provided) {
    return next(new UnauthorizedError('Missing x-signup-signature header'));
  }
  if (!req.rawBody) {
    return next(new UnauthorizedError('Raw body unavailable for signature verification'));
  }

  const expected = crypto
    .createHmac('sha256', config.signup.webhookSecret)
    .update(req.rawBody)
    .digest('hex');

  // Constant-time comparison; length guard avoids a throw in timingSafeEqual.
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return next(new UnauthorizedError('Invalid signup webhook signature'));
  }

  // Body was raw for signing; parse JSON for the controller.
  try {
    req.body = JSON.parse(req.rawBody.toString('utf8'));
  } catch {
    return next(new UnauthorizedError('Invalid JSON body'));
  }
  return next();
}

export default verifySignupSignature;
