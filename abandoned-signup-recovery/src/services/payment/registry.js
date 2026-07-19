// Payment-provider registry. Resolves a provider slug to a configured
// PaymentProvider instance, choosing native verification when available and
// falling back to the canonical (generic) webhook otherwise.
//
// A provider is only "enabled" when its required config is present:
//   - stripe:        STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET
//   - paypal:        PAYPAL_CLIENT_ID + PAYPAL_CLIENT_SECRET + PAYPAL_WEBHOOK_ID
//   - native HMAC:   PAYMENT_SECRET_<SLUG>            (e.g. PAYMENT_SECRET_RAZORPAY)
//   - everything else / any slug: PAYMENT_GENERIC_SECRET (canonical webhook)

import { config } from '../../config/index.js';
import { StripePaymentProvider } from './StripePaymentProvider.js';
import { PaypalPaymentProvider } from './PaypalPaymentProvider.js';
import { HmacPaymentProvider } from './HmacPaymentProvider.js';
import { GenericPaymentProvider } from './GenericPaymentProvider.js';
import { NATIVE_HMAC, resolveSlug } from './presets.js';
import { logger } from '../../utils/logger.js';

// Lazily-built, cached provider instances (one per slug).
const cache = new Map();

function buildProvider(slug) {
  // Stripe (native signature verification)
  if (slug === 'stripe' && config.stripe.secretKey && config.stripe.webhookSecret) {
    return new StripePaymentProvider({
      secretKey: config.stripe.secretKey,
      webhookSecret: config.stripe.webhookSecret,
    });
  }

  // PayPal (native API verification)
  if (
    slug === 'paypal' &&
    config.paypal.clientId &&
    config.paypal.clientSecret &&
    config.paypal.webhookId
  ) {
    return new PaypalPaymentProvider({
      clientId: config.paypal.clientId,
      clientSecret: config.paypal.clientSecret,
      webhookId: config.paypal.webhookId,
      environment: config.paypal.environment,
    });
  }

  // Native HMAC providers (secret from PAYMENT_SECRET_<SLUG>)
  const hmac = NATIVE_HMAC[slug];
  const hmacSecret = config.paymentSecrets[slug];
  if (hmac && hmacSecret) {
    return new HmacPaymentProvider({ slug, secret: hmacSecret, ...hmac });
  }

  // Canonical webhook fallback — backs any known slug when a generic secret is set.
  if (config.payment.genericSecret) {
    return new GenericPaymentProvider({ slug, secret: config.payment.genericSecret });
  }

  return null;
}

/**
 * @param {string} rawSlug  Provider name from the route (e.g. "stripe", "wix").
 * @returns {import('./PaymentProvider.js').PaymentProvider | null}
 *   The configured provider, or null if the slug is unknown/unconfigured.
 */
export function getProvider(rawSlug) {
  const slug = resolveSlug(rawSlug);
  if (!slug) return null;

  if (cache.has(slug)) return cache.get(slug);

  const provider = buildProvider(slug);
  cache.set(slug, provider);
  if (!provider) {
    logger.warn({ slug }, 'payment provider requested but not configured');
  }
  return provider;
}

export default getProvider;
