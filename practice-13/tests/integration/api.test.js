import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { createFakeStore } from '../support/fake-store.js';
import { request, startServer } from '../support/http.js';

async function withApi(options, run) {
  const running = await startServer(createApp(options));
  try {
    await run(running.origin);
  } finally {
    await running.close();
  }
}

function json(value, method = 'POST') {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  };
}

test('health подтверждает БД и не раскрывает Express', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const { response, body } = await request(origin, '/api/health');
    assert.equal(response.status, 200);
    assert.deepEqual(body, { data: { status: 'ok', database: 'connected' } });
    assert.equal(response.headers.get('x-powered-by'), null);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  });
});

test('GET списка применяет четыре фильтра', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const answer = await request(
      origin,
      '/api/tasks?completed=false&priority=high&categoryId=2&q=%D0%BC%D0%BE%D0%B4%D0%B5%D0%BB%D1%8C',
    );
    assert.equal(answer.response.status, 200);
    assert.deepEqual(
      answer.body.data.map((task) => task.id),
      [4],
    );
    assert.equal(answer.body.meta.total, 1);
  });
});

test('GET по id различает неверный, отсутствующий и существующий id', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    assert.equal((await request(origin, '/api/tasks/0')).response.status, 400);
    assert.equal((await request(origin, '/api/tasks/999')).response.status, 404);
    const found = await request(origin, '/api/tasks/4');
    assert.equal(found.response.status, 200);
    assert.equal(found.body.data.title, 'Подготовить модель задач');
  });
});

test('POST → PATCH → DELETE сохраняет контракт', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const created = await request(
      origin,
      '/api/tasks',
      json({ title: '  Проверить тесты  ', priority: 'high', categoryId: 2 }),
    );
    assert.equal(created.response.status, 201);
    assert.equal(created.body.data.title, 'Проверить тесты');
    assert.equal(created.response.headers.get('location'), `/api/tasks/${created.body.data.id}`);

    const updated = await request(
      origin,
      `/api/tasks/${created.body.data.id}`,
      json({ completed: true }, 'PATCH'),
    );
    assert.equal(updated.response.status, 200);
    assert.equal(updated.body.data.completed, true);
    assert.equal(updated.body.data.title, 'Проверить тесты');

    const deleted = await request(origin, `/api/tasks/${created.body.data.id}`, {
      method: 'DELETE',
    });
    assert.equal(deleted.response.status, 204);
    assert.equal(deleted.body, null);
  });
});

test('debug reset доступен только при явном включении', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    assert.equal(
      (await request(origin, '/api/debug/reset', { method: 'POST' })).response.status,
      404,
    );
  });
  await withApi({ store: createFakeStore(), enableDebugReset: true }, async (origin) => {
    const answer = await request(origin, '/api/debug/reset', { method: 'POST' });
    assert.equal(answer.response.status, 200);
    assert.deepEqual(answer.body, { data: { reset: true, total: 3 } });
  });
});

test('POST отклоняет неверный media type, пустой и сломанный JSON', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const cases = [
      [
        { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' },
        415,
        'UNSUPPORTED_MEDIA_TYPE',
      ],
      [
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '' },
        400,
        'INVALID_JSON',
      ],
      [
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"title":' },
        400,
        'INVALID_JSON',
      ],
    ];
    for (const [options, status, code] of cases) {
      const answer = await request(origin, '/api/tasks', options);
      assert.equal(answer.response.status, status);
      assert.equal(answer.body.error.code, code);
    }
  });
});
test('валидация отклоняет неизвестное поле и несуществующую категорию без изменения данных', async () => {
  const store = createFakeStore();
  const before = await store.listTasks();
  await withApi({ store }, async (origin) => {
    for (const extra of [{ extra: 1 }, { categoryId: 999 }]) {
      const answer = await request(
        origin,
        '/api/tasks',
        json({ title: 'X', priority: 'medium', categoryId: 1, ...extra }),
      );
      assert.equal(answer.response.status, 400);
      assert.equal(answer.body.error.code, 'VALIDATION_ERROR');
      assert.deepEqual(await store.listTasks(), before);
    }
  });
});
test('405 содержит Allow, а OPTIONS возвращает CORS-заголовки', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const answer = await request(origin, '/api/tasks/4', { method: 'PUT' });
    assert.equal(answer.response.status, 405);
    assert.equal(answer.body.error.code, 'METHOD_NOT_ALLOWED');
    assert.equal(answer.response.headers.get('allow'), 'GET, HEAD, PATCH, DELETE, OPTIONS');
    const options = await request(origin, '/api/tasks', { method: 'OPTIONS' });
    assert.equal(options.response.status, 204);
    assert.equal(options.body, null);
    assert.equal(options.response.headers.get('access-control-allow-origin'), '*');
    assert.match(options.response.headers.get('access-control-allow-methods'), /PATCH/);
  });
});
test('SQLSTATE внешнего ключа и соединения переводятся в безопасные ошибки API', async () => {
  for (const [code, status, publicCode] of [
    ['23503', 400, 'VALIDATION_ERROR'],
    ['08006', 503, 'DATABASE_UNAVAILABLE'],
  ]) {
    const store = createFakeStore();
    store.listTasks = async () => {
      throw Object.assign(new Error('private database detail'), { code });
    };
    await withApi({ store }, async (origin) => {
      const answer = await request(origin, '/api/tasks');
      assert.equal(answer.response.status, status);
      assert.equal(answer.body.error.code, publicCode);
      assert.equal(JSON.stringify(answer.body).includes('private database detail'), false);
      assert.equal(JSON.stringify(answer.body).includes(code), false);
    });
  }
});
test('гонка удаления между requireTask и PATCH возвращает 404', async () => {
  const store = createFakeStore();
  store.updateTask = async (id) => {
    await store.deleteTask(id);
    return null;
  };
  await withApi({ store }, async (origin) => {
    const answer = await request(origin, '/api/tasks/4', json({ title: 'X' }, 'PATCH'));
    assert.equal(answer.response.status, 404);
    assert.equal(answer.body.error.code, 'TASK_NOT_FOUND');
    assert.equal(await store.getTask(4), null);
  });
});

test('Вариант 4: PATCH completed=false возвращает задачу в работу, остальные поля сохранены', async () => {
  const store = createFakeStore();
  const before = await store.getTask(1);
  assert.equal(before.completed, true);
  await withApi({ store }, async (origin) => {
    const answer = await request(origin, '/api/tasks/1', json({ completed: false }, 'PATCH'));
    assert.equal(answer.response.status, 200);
    assert.deepEqual(answer.body.data, { ...before, completed: false });
    assert.deepEqual(await store.getTask(1), { ...before, completed: false });
  });
});
