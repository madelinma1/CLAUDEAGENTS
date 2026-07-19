// Structured logger (pino). A single shared instance is used across the app so
// logs are consistent and machine-parseable in production. Use `logger.child`
// to attach request- or job-scoped context.

import pino from 'pino';
import { config } from '../config/index.js';

export const logger = pino({
  level: config.logLevel,
  // Pretty-print in development for readability; JSON in production for
  // ingestion by log aggregators.
  transport: config.isProduction
    ? undefined
    : { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:standard' } },
  redact: {
    // Never leak secrets or full PII payloads into logs.
    paths: ['req.headers.authorization', 'req.headers["stripe-signature"]', 'req.headers["x-signup-signature"]'],
    remove: true,
  },
});

export default logger;
