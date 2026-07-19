// Root router. Mounts feature routers and the health check.

import { Router } from 'express';
import { webhooksRouter } from './webhooks.routes.js';
import { healthCheck } from '../controllers/health.controller.js';

export const apiRouter = Router();

apiRouter.get('/health', healthCheck);
apiRouter.use('/webhooks', webhooksRouter);

export default apiRouter;
