// Per-provider configuration.
//
// - NATIVE_HMAC:   providers with a standard "HMAC of the raw body in a header"
//                  webhook. These verify natively once their secret is set.
//                  The header/algorithm/encoding here are best-effort scaffolds
//                  — confirm each against the provider's current webhook docs
//                  and adjust as needed.
// - KNOWN_PROVIDERS: every provider slug the system accepts. Any slug here that
//                  is not a native adapter is served by the canonical webhook
//                  (GenericPaymentProvider) when PAYMENT_GENERIC_SECRET is set.
// - ALIASES:       maps human/normalized spellings to a canonical slug.

/** Normalize any provider name to a slug: lowercase, alphanumeric only. */
export function normalizeSlug(input) {
  return String(input ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Native HMAC-signed webhooks (secret read from PAYMENT_SECRET_<SLUG>).
export const NATIVE_HMAC = {
  razorpay: {
    header: 'x-razorpay-signature',
    algorithm: 'sha256',
    encoding: 'hex',
    hints: {
      emailPaths: ['payload.payment.entity.email'],
      paymentIdPaths: ['payload.payment.entity.id'],
      statusPaths: ['event', 'payload.payment.entity.status'],
    },
  },
  paystack: {
    header: 'x-paystack-signature',
    algorithm: 'sha512',
    encoding: 'hex',
    hints: {
      emailPaths: ['data.customer.email'],
      paymentIdPaths: ['data.reference', 'data.id'],
      statusPaths: ['event', 'data.status'],
    },
  },
  checkout: {
    header: 'cko-signature',
    algorithm: 'sha256',
    encoding: 'hex',
    hints: {
      emailPaths: ['data.customer.email', 'customer.email'],
      paymentIdPaths: ['data.id', 'data.payment_id'],
      statusPaths: ['type', 'data.status'],
    },
  },
  lemonsqueezy: {
    header: 'x-signature',
    algorithm: 'sha256',
    encoding: 'hex',
    hints: {
      signupIdPaths: ['meta.custom_data.signup_id'],
      emailPaths: ['data.attributes.user_email'],
      paymentIdPaths: ['data.id'],
      statusPaths: ['meta.event_name', 'data.attributes.status'],
    },
  },
};

// Alias table: normalized spelling -> canonical slug.
export const ALIASES = {
  checkoutcom: 'checkout',
  dpopaybynetwork: 'dpo',
  dpopay: 'dpo',
  paybynetwork: 'dpo',
  fondyio: 'fondy',
  noonpayments: 'noon',
  wixpaymentlinks: 'wix',
  squarespacepaymentlinks: 'squarespace',
  lemonsqueezy: 'lemonsqueezy',
};

// Every accepted provider slug. Native = Stripe, PayPal, and the NATIVE_HMAC
// keys; all others are served by the canonical (generic) webhook.
export const KNOWN_PROVIDERS = new Set([
  // native / signed
  'stripe',
  'paypal',
  ...Object.keys(NATIVE_HMAC),
  // canonical-webhook providers (from the requested list)
  'wix',
  'squarespace',
  'payfunnels',
  'moonclerk',
  'recurly',
  'venmo',
  'square',
  'adyen',
  'dpo',
  'noon',
  'easebuzz',
  'abzer',
  'ecommpay',
  'tranzzo',
  'fondy',
  'airwallex',
  'hubspot',
  'paystars',
  'worldpay',
  'cashapp',
  'googlepay',
  'zelle',
  'payoneer',
  // explicit canonical endpoint
  'generic',
]);

/** Resolve any provider name to its canonical slug (or null if unknown). */
export function resolveSlug(input) {
  const normalized = normalizeSlug(input);
  const canonical = ALIASES[normalized] ?? normalized;
  return KNOWN_PROVIDERS.has(canonical) ? canonical : null;
}
