// Single shared PrismaClient instance. Both the API process and the worker
// process import this so connection pooling is centralized.

import { PrismaClient } from '@prisma/client';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

export const prisma = new PrismaClient({
  log: config.isProduction
    ? [{ level: 'warn', emit: 'event' }, { level: 'error', emit: 'event' }]
    : [{ level: 'query', emit: 'event' }, { level: 'warn', emit: 'event' }, { level: 'error', emit: 'event' }],
});

prisma.$on('warn', (e) => logger.warn({ prisma: e }, 'prisma warning'));
prisma.$on('error', (e) => logger.error({ prisma: e }, 'prisma error'));

/** Gracefully disconnect. Call from process shutdown hooks. */
export async function disconnectPrisma() {
  await prisma.$disconnect();
}

export default prisma;
