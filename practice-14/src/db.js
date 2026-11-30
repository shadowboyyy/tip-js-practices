import { Pool } from 'pg';
import { createLogger } from './logger.js';

export function createPool(connectionString, { logger = createLogger() } = {}) {
  const pool = new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 10000,
    allowExitOnIdle: true,
  });
  pool.on('error', () => logger.error('database_pool_error'));
  return pool;
}
