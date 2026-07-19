// Payment webhook controller. Provider-agnostic: it resolves the provider from
// the route (or the configured default), delegates verification + parsing to
// that provider adapter, and hands a normalized event to the payment service.
// All provider-specific logic lives in the adapters (src/services/payment).

import { getProvider } from '../../services/payment/registry.js';
import { paymentService } from '../../services/payment.service.js';
import { config } from '../../config/index.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { NotFoundError } from '../../utils/errors.js';

export const handlePaymentWebhook = asyncHandler(async (req, res) => {
  const slug = req.params.provider || config.payment.defaultProvider;
  const provider = getProvider(slug);
  if (!provider) {
    throw new NotFoundError(`Unknown or unconfigured payment provider: ${slug}`);
  }

  const event = await provider.verifyAndParse({
    rawBody: req.rawBody,
    getHeader: (name) => req.get(name),
    query: req.query,
  });

  // A successful, actionable payment yields a normalized event; anything else
  // is acknowledged and ignored so the provider stops retrying.
  if (!event) {
    return res.status(200).json({ received: true, ignored: true, provider: provider.slug });
  }

  const result = await paymentService.handleSuccessfulPayment(event);
  return res.status(200).json({ received: true, provider: provider.slug, ...result });
});

export default handlePaymentWebhook;
