// Shared Redis connection for BullMQ. BullMQ requires `maxRetriesPerRequest`
// to be null on the connection it uses for blocking commands.

import IORedis from 'ioredis';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

export const connection = new IORedis(config.redis.url, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
});

connection.on('error', (err) => logger.error({ err }, 'redis connection error'));
connection.on('connect', () => logger.info('redis connected'));

export async function closeConnection() {
  await connection.quit();
}

export default connection;
