import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { createShutdown } from '../../src/lifecycle.js';
import { createFakeStore } from '../support/fake-store.js';
import { startServer, request } from '../support/http.js';

async function withHealth(store, run, state = { shuttingDown: false }) {
  const running = await startServer(createApp({ store, state, releaseVersion: '1.0.0' }));
  try {
    await run(running.origin);
  } finally {
    await running.close();
  }
}
test('GET /health/live отвечает 200 без обращения к PostgreSQL', async () => {
  const store = new Proxy(
    {},
    {
      get() {
        throw new Error('База не должна вызываться');
      },
    },
  );
  await withHealth(store, async (origin) => {
    const answer = await request(origin, '/health/live');
    assert.equal(answer.response.status, 200);
    assert.deepEqual(answer.body, { status: 'ok' });
    assert.ok(answer.response.headers.get('x-request-id'));
  });
});
test('GET /health/ready отвечает 200 и сообщает версию при доступной базе', async () => {
  await withHealth(createFakeStore(), async (origin) => {
    const answer = await request(origin, '/health/ready');
    assert.equal(answer.response.status, 200);
    assert.deepEqual(answer.body, { status: 'ready', version: '1.0.0' });
  });
});
test('GET /health/ready отвечает 503 без внутренних деталей при отказе базы', async () => {
  for (const ping of [
    async () => false,
    async () => {
      throw Object.assign(new Error('private-host password'), { code: '08006' });
    },
  ]) {
    await withHealth({ ping }, async (origin) => {
      const answer = await request(origin, '/health/ready');
      assert.equal(answer.response.status, 503);
      assert.deepEqual(answer.body, { status: 'not_ready', version: '1.0.0' });
      assert.doesNotMatch(JSON.stringify(answer.body), /private-host|password|08006/);
    });
  }
});
test('Вариант 4: readiness возвращает 503 с начала shutdown до закрытия HTTP', async () => {
  const state = { shuttingDown: false };
  let finish;
  let serverClosed = false;
  let pingCalls = 0;
  const store = {
    async ping() {
      pingCalls += 1;
      return true;
    },
  };
  await withHealth(
    store,
    async (origin) => {
      assert.equal((await request(origin, '/health/ready')).response.status, 200);
      const shutdown = createShutdown({
        state,
        server: {
          close(done) {
            assert.equal(state.shuttingDown, true);
            finish = () => {
              serverClosed = true;
              done();
            };
          },
        },
        pool: { async end() {} },
        logger: { info() {}, error() {} },
      });
      const closing = shutdown('SIGTERM');
      assert.equal(state.shuttingDown, true);
      try {
        const answer = await request(origin, '/health/ready');
        assert.equal(serverClosed, false);
        assert.equal(answer.response.status, 503);
        assert.deepEqual(answer.body, { status: 'not_ready', version: '1.0.0' });
        assert.equal((await request(origin, '/health/live')).response.status, 200);
        assert.equal(pingCalls, 1);
      } finally {
        finish();
        await closing;
      }
    },
    state,
  );
});
