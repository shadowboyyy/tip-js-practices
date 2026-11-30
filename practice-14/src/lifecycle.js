export function createShutdown({
  server,
  pool,
  logger,
  timeoutMs = 10000,
  state = { shuttingDown: false },
}) {
  let promise;
  let poolClosing;
  const closePool = () => {
    poolClosing ??= Promise.resolve().then(() => pool.end());
    return poolClosing;
  };
  return function shutdown(signal) {
    if (promise) {
      return promise;
    }
    // Вариант 4: readiness меняется синхронно, раньше server.close().
    state.shuttingDown = true;
    logger.info('shutdown_started', { signal });
    let timer;
    const work = Promise.resolve().then(async () => {
      try {
        await new Promise((resolve, reject) =>
          server.close((error) => (error ? reject(error) : resolve())),
        );
      } finally {
        await closePool();
      }
    });
    const deadline = new Promise((_resolve, reject) => {
      timer = setTimeout(() => {
        server.closeAllConnections?.();
        void closePool().catch(() => {});
        reject(new Error('Превышено время завершения сервера.'));
      }, timeoutMs);
    });
    promise = Promise.race([work, deadline])
      .then(
        () => {
          logger.info('shutdown_completed', { signal });
        },
        (error) => {
          logger.error('shutdown_failed', { signal });
          throw error;
        },
      )
      .finally(() => clearTimeout(timer));
    return promise;
  };
}
