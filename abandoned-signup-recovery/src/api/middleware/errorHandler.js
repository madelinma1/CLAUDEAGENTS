// Centralized error handling. Maps typed AppErrors and zod validation errors to
// HTTP responses; anything unexpected becomes a safe 500. Never leaks internal
// error details to clients in production.

import { ZodError } from 'zod';
import { AppError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

/** 404 handler for unmatched routes. */
export function notFoundHandler(req, res) {
  res.status(404).json({ error: { message: `Not found: ${req.method} ${req.originalUrl}` } });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    logger.warn({ issues: err.issues, path: req.originalUrl }, 'request validation failed');
    return res.status(400).json({
      error: { message: 'Invalid request payload', details: err.issues },
    });
  }

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err, path: req.originalUrl }, 'application error');
    } else {
      logger.warn({ err: err.message, path: req.originalUrl }, 'client error');
    }
    return res.status(err.statusCode).json({
      error: { message: err.expose ? err.message : 'Internal server error', ...(err.details ? { details: err.details } : {}) },
    });
  }

  logger.error({ err, path: req.originalUrl }, 'unhandled error');
  return res.status(500).json({ error: { message: 'Internal server error' } });
}

export default errorHandler;
