// Express application factory. Wires security headers, request logging, routes,
// and centralized error handling. Kept free of process concerns (listen,
// signals) so it can be imported by tests without starting a server.

import express from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { apiRouter } from './api/routes/index.js';
import { notFoundHandler, errorHandler } from './api/middleware/errorHandler.js';
import { logger } from './utils/logger.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(pinoHttp({ logger }));

  // NOTE: body parsing is deliberately NOT applied globally. Webhook routes
  // install their own raw-body parser so signatures verify against exact bytes.
  // Add express.json() on non-webhook routers here if/when they are introduced.

  app.use('/', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
