// Extracts the fields we care about from a verified Stripe event. Signature
// verification happens in middleware; this only maps the trusted event into our
// domain shape.

/**
 * @param {import('stripe').Stripe.Event} event
 * @returns {null | {
 *   signupId: string | null,
 *   email: string | null,
 *   paymentProviderId: string,
 *   paymentDate: Date,
 * }}  Returns null for event types we do not act on.
 */
export function extractPaymentFromStripeEvent(event) {
  const paymentDate = new Date((event.created ?? Math.floor(Date.now() / 1000)) * 1000);

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = /** @type {import('stripe').Stripe.Checkout.Session} */ (event.data.object);
      // Only treat a paid session as a conversion.
      if (session.payment_status !== 'paid') return null;
      return {
        signupId: session.metadata?.signupId ?? session.client_reference_id ?? null,
        email: session.customer_details?.email ?? session.customer_email ?? null,
        paymentProviderId:
          typeof session.payment_intent === 'string'
            ? session.payment_intent
            : session.id,
        paymentDate,
      };
    }

    case 'payment_intent.succeeded': {
      const intent = /** @type {import('stripe').Stripe.PaymentIntent} */ (event.data.object);
      return {
        signupId: intent.metadata?.signupId ?? null,
        email: intent.receipt_email ?? null,
        paymentProviderId: intent.id,
        paymentDate,
      };
    }

    default:
      return null;
  }
}

export default extractPaymentFromStripeEvent;
