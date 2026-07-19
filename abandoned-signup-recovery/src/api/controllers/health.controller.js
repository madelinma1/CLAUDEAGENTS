// Liveness / readiness probe. Checks DB and Redis connectivity so orchestrators
// (Docker, Kubernetes) can gate traffic on a healthy instance.

import { prisma } from '../../db/prisma.js';
import { connection } from '../../queue/connection.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const healthCheck = asyncHandler(async (_req, res) => {
  const checks = { database: 'unknown', redis: 'unknown' };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = 'ok';
  } catch {
    checks.database = 'error';
  }

  try {
    const pong = await connection.ping();
    checks.redis = pong === 'PONG' ? 'ok' : 'error';
  } catch {
    checks.redis = 'error';
  }

  const healthy = checks.database === 'ok' && checks.redis === 'ok';
  res.status(healthy ? 200 : 503).json({ status: healthy ? 'ok' : 'degraded', checks });
});

export default healthCheck;
