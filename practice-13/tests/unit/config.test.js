import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../../src/config.js';

test('readConfig читает полную корректную конфигурацию', () => {
  const config = readConfig({
    API_PORT: '5513',
    DATABASE_URL: 'postgresql://user:password@127.0.0.1:5432/test',
    ENABLE_DEBUG_RESET: 'true',
  });
  assert.deepEqual(config, {
    port: 5513,
    connectionString: 'postgresql://user:password@127.0.0.1:5432/test',
    enableDebugReset: true,
  });
});

test('readConfig использует безопасные значения по умолчанию', () => {
  const config = readConfig({ DATABASE_URL: 'postgresql://example' });
  assert.equal(config.port, 5505);
  assert.equal(config.enableDebugReset, false);
});

test('readConfig отклоняет отсутствие DATABASE_URL и строку из пробелов', () => {
  for (const value of [undefined, '', '   ']) {
    assert.throws(() => readConfig({ DATABASE_URL: value }), /DATABASE_URL/);
  }
});
test('readConfig отклоняет порт вне диапазона и нечисловой порт', () => {
  const env = { DATABASE_URL: 'postgresql://example' };
  for (const value of ['abc', '1023', '65536', '1.5', '-1', ' 5505 ', '']) {
    assert.throws(() => readConfig({ ...env, API_PORT: value }), /API_PORT/, value);
  }
  for (const value of ['1024', '65535']) {
    assert.equal(readConfig({ ...env, API_PORT: value }).port, Number(value));
  }
});
test('readConfig принимает только true или false для ENABLE_DEBUG_RESET', () => {
  const env = { DATABASE_URL: 'postgresql://example' };
  for (const value of ['true', 'false']) {
    assert.equal(
      readConfig({ ...env, ENABLE_DEBUG_RESET: value }).enableDebugReset,
      value === 'true',
    );
  }
  for (const value of ['', '1', 'TRUE', 'yes']) {
    assert.throws(() => readConfig({ ...env, ENABLE_DEBUG_RESET: value }), /ENABLE_DEBUG_RESET/);
  }
});
