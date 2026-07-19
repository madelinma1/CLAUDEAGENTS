// Captures the raw request body so webhook signatures can be verified over the
// exact bytes the sender signed. Standard JSON body parsing mutates/reserializes
// the payload, which breaks HMAC/Stripe signature checks — so signed webhook
// routes use this instead of express.json().

import express from 'express';

/**
 * Returns an express.raw() parser that also stashes the raw Buffer on
 * `req.rawBody` for signature-verification middleware, and parses JSON into
 * `req.body` for the controller.
 */
export function rawJsonBody() {
  return express.raw({
    type: 'application/json',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  });
}

export default rawJsonBody;
