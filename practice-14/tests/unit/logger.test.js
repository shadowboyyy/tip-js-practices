import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { createLogger, requestLogger } from '../../src/logger.js';

test('logger пишет одну JSON-запись с обязательными полями', () => {
  const lines = [];
  const logger = createLogger({
    output: (line) => lines.push(line),
    clock: () => new Date('2026-11-30T10:00:00Z'),
  });
  logger.info('server_started', { port: 5505 });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].split('\n').length, 2);
  assert.deepEqual(JSON.parse(lines[0]), {
    port: 5505,
    timestamp: '2026-11-30T10:00:00.000Z',
    level: 'info',
    event: 'server_started',
  });
});
test('logger отбрасывает события ниже настроенного уровня', () => {
  const lines = [];
  const logger = createLogger({ level: 'warn', output: (line) => lines.push(JSON.parse(line)) });
  logger.debug('debug');
  logger.info('info');
  logger.warn('warn');
  logger.error('error');
  assert.deepEqual(
    lines.map((line) => line.level),
    ['warn', 'error'],
  );
  assert.throws(() => createLogger({ level: 'trace' }), TypeError);
});
test('logger скрывает password, authorization, cookie и connectionString', () => {
  const lines = [];
  const logger = createLogger({ output: (line) => lines.push(JSON.parse(line)) });
  logger.info('safe', {
    PASSWORD: 'secret1',
    nested: { Authorization: 'secret2', cookie: 'secret3' },
    items: [{ connectionString: 'secret4', count: 2 }],
    value: null,
  });
  const data = lines[0];
  assert.equal(data.PASSWORD, '[REDACTED]');
  assert.deepEqual(data.nested, { Authorization: '[REDACTED]', cookie: '[REDACTED]' });
  assert.deepEqual(data.items, [{ connectionString: '[REDACTED]', count: 2 }]);
  assert.equal(data.value, null);
  assert.equal(JSON.stringify(data).includes('secret'), false);
});
test('requestLogger возвращает X-Request-Id и фиксирует метод, путь, статус и durationMs', () => {
  const lines = [];
  const logger = createLogger({ output: (line) => lines.push(JSON.parse(line)) });
  const req = { method: 'GET', originalUrl: '/api/tasks?q=private' };
  const headers = {};
  const res = new EventEmitter();
  res.statusCode = 404;
  res.setHeader = (name, value) => {
    headers[name] = value;
  };
  let tick = 10;
  let nextCalls = 0;
  requestLogger({
    logger,
    createRequestId: () => 'request-4',
    clock: () => {
      tick += 2;
      return tick;
    },
  })(req, res, () => {
    nextCalls += 1;
  });
  assert.equal(lines.length, 0);
  res.emit('finish');
  assert.equal(nextCalls, 1);
  assert.equal(headers['X-Request-Id'], 'request-4');
  assert.equal(req.requestId, 'request-4');
  assert.equal(lines[0].event, 'http_request');
  assert.equal(lines[0].requestId, 'request-4');
  assert.equal(lines[0].method, 'GET');
  assert.equal(lines[0].path, '/api/tasks');
  assert.equal(lines[0].status, 404);
  assert.equal(lines[0].durationMs, 2);
  assert.equal(JSON.stringify(lines).includes('private'), false);
});
