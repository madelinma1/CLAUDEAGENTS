// Dev helper: compute the x-signup-signature header for a signup payload so you
// can test POST /webhooks/signup locally.
//
// Usage:
//   node scripts/sign-signup-payload.js examples/signup-webhook.json
//
// It prints a ready-to-run curl command. SIGNUP_WEBHOOK_SECRET must be set
// (dotenv loads it from .env).

import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import dotenv from 'dotenv';

dotenv.config();

const secret = process.env.SIGNUP_WEBHOOK_SECRET;
if (!secret) {
  console.error('SIGNUP_WEBHOOK_SECRET is not set (add it to .env).');
  process.exit(1);
}

const file = process.argv[2] ?? 'examples/signup-webhook.json';
const raw = readFileSync(file, 'utf8');
// Sign the exact bytes that will be sent on the wire.
const signature = crypto.createHmac('sha256', secret).update(raw).digest('hex');
const baseUrl = process.env.BASE_URL ?? 'http://localhost:3000';

console.log('Signature:', signature);
console.log('\nExample request:\n');
console.log(
  `curl -X POST ${baseUrl}/webhooks/signup \\\n` +
    `  -H "Content-Type: application/json" \\\n` +
    `  -H "x-signup-signature: ${signature}" \\\n` +
    `  --data @${file}`,
);
