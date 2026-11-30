import assert from 'node:assert/strict';
import test from 'node:test';
import { createShutdown } from '../../src/lifecycle.js';
const log = (events) => ({
  info: (event) => events.push(event),
  error: (event) => events.push(event),
});

test('shutdown прекращает приём запросов, закрывает pool и пишет итоговый лог', async () => {
  const events = [];
  const server = {
    close(done) {
      events.push('close');
      done();
    },
  };
  const pool = {
    async end() {
      events.push('end');
    },
  };
  await createShutdown({ server, pool, logger: log(events) })('SIGTERM');
  assert.deepEqual(events, ['shutdown_started', 'close', 'end', 'shutdown_completed']);
});
test('повторный shutdown возвращает тот же promise и не закрывает ресурсы дважды', async () => {
  const events = [];
  let close;
  const server = {
    close(done) {
      events.push('close');
      close = done;
    },
  };
  const pool = {
    async end() {
      events.push('end');
    },
  };
  const shutdown = createShutdown({ server, pool, logger: log(events) });
  const first = shutdown('SIGINT');
  const second = shutdown('SIGTERM');
  assert.equal(first, second);
  await Promise.resolve();
  close();
  await first;
  assert.equal(events.filter((event) => event === 'close').length, 1);
  assert.equal(events.filter((event) => event === 'end').length, 1);
});
test('shutdown завершается ошибкой после ограниченного таймаута', async () => {
  const events = [];
  const server = {
    close() {},
    closeAllConnections() {
      events.push('force');
    },
  };
  const pool = {
    async end() {
      events.push('end');
    },
  };
  await assert.rejects(
    createShutdown({ server, pool, logger: log(events), timeoutMs: 20 })('SIGTERM'),
    /время/,
  );
  assert.ok(events.includes('force'));
  assert.ok(events.includes('end'));
  assert.ok(events.includes('shutdown_failed'));
});
