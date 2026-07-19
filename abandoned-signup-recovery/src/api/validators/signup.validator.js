// Validation + normalization for the signup webhook payload. Uses zod so the
// controller receives a typed, trusted object and never touches raw input.

import { z } from 'zod';

const signupEventSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  // Accept ISO 8601 strings or epoch millis; normalize to a Date.
  timestamp: z.union([z.string().datetime(), z.number().int()]),
  comments_field: z.string().nullish(),
});

/**
 * @param {unknown} body
 * @returns {{ id: string, name: string, email: string, signupTimestamp: Date, commentsField: string|null }}
 */
export function parseSignupEvent(body) {
  const data = signupEventSchema.parse(body);
  return {
    id: data.id,
    name: data.name.trim(),
    email: data.email.trim().toLowerCase(),
    signupTimestamp: new Date(data.timestamp),
    commentsField: data.comments_field?.trim() || null,
  };
}

export default parseSignupEvent;
