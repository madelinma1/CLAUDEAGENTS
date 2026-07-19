// Centralized, validated application configuration.
//
// All environment access happens here. The rest of the codebase imports the
// frozen `config` object rather than reading `process.env` directly, so a
// missing or malformed variable fails fast at startup with a clear message.

import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const HOURS = 60 * 60 * 1000;

// Coerce helpers keep the schema readable.
const intFromEnv = (fallback) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? fallback : Number(v)))
    .pipe(z.number().int().nonnegative());

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: intFromEnv(3000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),

  // Infrastructure
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),

  // Stripe (payments)
  STRIPE_SECRET_KEY: z.string().min(1, 'STRIPE_SECRET_KEY is required'),
  STRIPE_WEBHOOK_SECRET: z.string().min(1, 'STRIPE_WEBHOOK_SECRET is required'),

  // Signup webhook signing secret (HMAC-SHA256 over the raw request body)
  SIGNUP_WEBHOOK_SECRET: z.string().min(1, 'SIGNUP_WEBHOOK_SECRET is required'),

  // LLM provider (abstracted — see src/services/llm)
  LLM_PROVIDER: z.enum(['anthropic']).default('anthropic'),
  LLM_API_KEY: z.string().min(1, 'LLM_API_KEY is required'),
  LLM_MODEL: z.string().default('claude-opus-4-8'),

  // Email provider (abstracted — see src/services/email)
  EMAIL_PROVIDER: z.enum(['resend']).default('resend'),
  RESEND_API_KEY: z.string().min(1, 'RESEND_API_KEY is required'),
  EMAIL_FROM: z.string().min(1, 'EMAIL_FROM is required (e.g. "Team <team@acme.com>")'),
  EMAIL_REPLY_TO: z.string().optional(),

  // Program context injected into recovery emails
  PROGRAM_NAME: z.string().default('the program'),
  CHECKOUT_URL: z.string().url().default('https://example.com/checkout'),
  SUPPORT_EMAIL: z.string().default('support@example.com'),
  COHORT_START_DATE: z.string().optional(),
  REGISTRATION_DEADLINE: z.string().optional(),

  // Recovery schedule (configurable; defaults to 72h and 120h after signup)
  RECOVERY_STAGE1_DELAY_MS: intFromEnv(72 * HOURS),
  RECOVERY_STAGE2_DELAY_MS: intFromEnv(120 * HOURS),

  // Queue retry policy
  JOB_ATTEMPTS: intFromEnv(5),
  JOB_BACKOFF_MS: intFromEnv(30_000),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('\n');
  // eslint-disable-next-line no-console
  console.error(`Invalid environment configuration:\n${issues}`);
  process.exit(1);
}

const env = parsed.data;

export const config = Object.freeze({
  nodeEnv: env.NODE_ENV,
  isProduction: env.NODE_ENV === 'production',
  port: env.PORT,
  logLevel: env.LOG_LEVEL,

  database: { url: env.DATABASE_URL },
  redis: { url: env.REDIS_URL },

  stripe: {
    secretKey: env.STRIPE_SECRET_KEY,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
  },

  signup: { webhookSecret: env.SIGNUP_WEBHOOK_SECRET },

  llm: {
    provider: env.LLM_PROVIDER,
    apiKey: env.LLM_API_KEY,
    model: env.LLM_MODEL,
  },

  email: {
    provider: env.EMAIL_PROVIDER,
    resendApiKey: env.RESEND_API_KEY,
    from: env.EMAIL_FROM,
    replyTo: env.EMAIL_REPLY_TO,
  },

  program: {
    name: env.PROGRAM_NAME,
    checkoutUrl: env.CHECKOUT_URL,
    supportEmail: env.SUPPORT_EMAIL,
    cohortStartDate: env.COHORT_START_DATE,
    registrationDeadline: env.REGISTRATION_DEADLINE,
  },

  recovery: {
    stage1DelayMs: env.RECOVERY_STAGE1_DELAY_MS,
    stage2DelayMs: env.RECOVERY_STAGE2_DELAY_MS,
  },

  queue: {
    attempts: env.JOB_ATTEMPTS,
    backoffMs: env.JOB_BACKOFF_MS,
  },
});

export default config;
