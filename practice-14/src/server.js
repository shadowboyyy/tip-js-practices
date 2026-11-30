import { createApp } from './app.js';
import { readConfig } from './config.js';
import { createPool } from './db.js';
import { createPostgresStore } from './store.js';
import { createLogger } from './logger.js';
import { createShutdown } from './lifecycle.js';

let pool;
let logger = createLogger();
try {
  const config = readConfig();
  logger = createLogger({ level: config.logLevel });
  pool = createPool(config.connectionString, { logger });
  const store = createPostgresStore(pool);
  await store.ping();
  const state = { shuttingDown: false };
  const server = createApp({
    store,
    logger,
    state,
    releaseVersion: config.releaseVersion,
    enableDebugReset: config.enableDebugReset,
  }).listen(config.port, config.host, () => {
    logger.info('server_started', {
      host: config.host,
      port: config.port,
      version: config.releaseVersion,
    });
  });
  server.on('error', () => {
    logger.error('server_error');
    void pool.end().finally(() => {
      process.exitCode = 1;
    });
  });
  const shutdown = createShutdown({ server, pool, logger, state });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      void shutdown(signal).then(
        () => {
          process.exitCode = 0;
        },
        () => {
          process.exitCode = 1;
        },
      );
    });
  }
} catch {
  logger.error('startup_failed');
  if (pool) {
    await pool.end().catch(() => {});
  }
  process.exitCode = 1;
}
