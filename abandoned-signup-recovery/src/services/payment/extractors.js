// Shared helpers for pulling normalized fields out of heterogeneous provider
// payloads. Provider payloads vary widely, so extraction tries a list of known
// field paths (overridable per provider via "hints") plus sensible fallbacks.

/** Safely read a dotted path (e.g. "data.customer.email") from an object. */
export function getPath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

/** Return the first non-empty string found at any of the given paths. */
export function firstString(payload, paths) {
  for (const path of paths) {
    const value = getPath(payload, path);
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return null;
}

// Default field locations, covering the common shapes across gateways.
const DEFAULT_SIGNUP_ID_PATHS = [
  'metadata.signupId',
  'metadata.signup_id',
  'data.metadata.signupId',
  'data.metadata.signup_id',
  'meta.custom_data.signup_id',
  'client_reference_id',
  'data.object.client_reference_id',
  'custom_fields.signup_id',
  'reference',
];

const DEFAULT_EMAIL_PATHS = [
  'email',
  'customer_email',
  'customer.email',
  'customer_details.email',
  'data.customer.email',
  'data.object.customer_email',
  'data.object.customer_details.email',
  'payer.email_address',
  'resource.payer.email_address',
  'data.attributes.user_email',
  'payload.payment.entity.email',
  'buyer_email_address',
  'billing.email',
];

const DEFAULT_PAYMENT_ID_PATHS = [
  'id',
  'payment_id',
  'transaction_id',
  'reference',
  'data.id',
  'data.object.id',
  'resource.id',
  'data.reference',
  'payload.payment.entity.id',
  'order_id',
];

const DEFAULT_DATE_PATHS = [
  'payment_date',
  'created',
  'created_at',
  'data.created_at',
  'data.object.created',
  'resource.create_time',
  'event_time',
  'timestamp',
];

// Substrings/values that indicate a completed payment. Matched case-insensitively
// against both status fields and event-type fields.
const SUCCESS_TOKENS = [
  'succeeded',
  'success',
  'paid',
  'completed',
  'complete',
  'captured',
  'settled',
  'approved',
  'active',
];

const DEFAULT_STATUS_PATHS = [
  'status',
  'type',
  'event',
  'event_type',
  'data.status',
  'data.object.status',
  'data.object.payment_status',
  'data.attributes.status',
  'payload.payment.entity.status',
  'resource.status',
];

/**
 * @param {object} payload
 * @param {object} [hints]
 * @param {string[]} [hints.signupIdPaths]
 * @param {string[]} [hints.emailPaths]
 * @param {string[]} [hints.paymentIdPaths]
 * @param {string[]} [hints.datePaths]
 * @param {string} [fallbackId]  Used when no payment id can be found.
 */
export function extractPaymentFields(payload, hints = {}, fallbackId) {
  const signupId = firstString(payload, hints.signupIdPaths ?? DEFAULT_SIGNUP_ID_PATHS);
  const email = firstString(payload, hints.emailPaths ?? DEFAULT_EMAIL_PATHS);
  const paymentProviderId =
    firstString(payload, hints.paymentIdPaths ?? DEFAULT_PAYMENT_ID_PATHS) ??
    fallbackId ??
    `unknown_${Date.now()}`;

  const rawDate = firstStringOrNumber(payload, hints.datePaths ?? DEFAULT_DATE_PATHS);
  const paymentDate = coerceDate(rawDate);

  return { signupId, email, paymentProviderId, paymentDate };
}

function firstStringOrNumber(payload, paths) {
  for (const path of paths) {
    const value = getPath(payload, path);
    if (typeof value === 'string' && value.trim() !== '') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return null;
}

/** Parse a Date from an ISO string, epoch seconds, or epoch millis. */
export function coerceDate(value) {
  if (value == null) return new Date();
  if (typeof value === 'number') {
    // Heuristic: 10-digit values are seconds, 13-digit are millis.
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

/**
 * Heuristically decide whether a payload represents a successful payment.
 * Providers with an explicit status field should pass `statusPaths`; the
 * canonical/generic webhook uses an explicit status instead of this helper.
 */
export function looksSuccessful(payload, hints = {}) {
  const paths = hints.statusPaths ?? DEFAULT_STATUS_PATHS;
  const tokens = hints.successTokens ?? SUCCESS_TOKENS;
  for (const path of paths) {
    const value = getPath(payload, path);
    if (typeof value === 'string') {
      const lower = value.toLowerCase();
      if (tokens.some((t) => lower.includes(t))) return true;
    }
  }
  return false;
}

export { SUCCESS_TOKENS };
