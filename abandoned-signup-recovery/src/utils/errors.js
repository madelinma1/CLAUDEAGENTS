// Application error types. Throwing a typed error lets the centralized error
// middleware map failures to the correct HTTP status without string matching.

export class AppError extends Error {
  /**
   * @param {string} message  Human-readable message.
   * @param {number} statusCode  HTTP status to return.
   * @param {object} [options]
   * @param {boolean} [options.expose=true]  Whether the message is safe to
   *   return to the client. Internal errors set this to false.
   * @param {unknown} [options.cause]  Underlying error, for logging.
   */
  constructor(message, statusCode = 500, { expose = true, cause } = {}) {
    super(message, { cause });
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.expose = expose;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Invalid request', details) {
    super(message, 400);
    this.details = details;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404);
  }
}

/** Wraps an unexpected/underlying error as a 500 without exposing its message. */
export class InternalError extends AppError {
  constructor(message = 'Internal server error', cause) {
    super(message, 500, { expose: false, cause });
  }
}
