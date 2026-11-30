import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../../src/config.js';
const base = { DATABASE_URL: 'postgresql://example' };

test('readConfig читает API_HOST и отклоняет пробельное значение', () => {
  assert.equal(readConfig({ ...base, API_HOST: '0.0.0.0' }).host, '0.0.0.0');
  assert.equal(readConfig(base).host, '127.0.0.1');
  for (const host of ['', ' ', 'local host', 'x'.repeat(256)]) {
    assert.throws(() => readConfig({ ...base, API_HOST: host }), /API_HOST/);
  }
});
test('readConfig применяет безопасные значения NODE_ENV, LOG_LEVEL и RELEASE_VERSION', () => {
  const config = readConfig(base);
  assert.equal(config.environment, 'development');
  assert.equal(config.logLevel, 'info');
  assert.equal(config.releaseVersion, '0.0.0-local');
  const explicit = readConfig({
    ...base,
    NODE_ENV: 'test',
    LOG_LEVEL: 'warn',
    RELEASE_VERSION: '1.0.0',
  });
  assert.equal(explicit.environment, 'test');
  assert.equal(explicit.logLevel, 'warn');
  assert.equal(explicit.releaseVersion, '1.0.0');
});
test('readConfig отклоняет неизвестные environment, log level и release version', () => {
  for (const [key, values] of Object.entries({
    NODE_ENV: ['unknown', ''],
    LOG_LEVEL: ['TRACE', ''],
    RELEASE_VERSION: ['', 'v 1', 'a'.repeat(65)],
  })) {
    for (const value of values) {
      assert.throws(() => readConfig({ ...base, [key]: value }), new RegExp(key));
    }
  }
});
test('readConfig запрещает ENABLE_DEBUG_RESET=true в production', () => {
  assert.throws(
    () => readConfig({ ...base, NODE_ENV: 'production', ENABLE_DEBUG_RESET: 'true' }),
    /production/,
  );
  assert.equal(
    readConfig({ ...base, NODE_ENV: 'production', ENABLE_DEBUG_RESET: 'false' }).enableDebugReset,
    false,
  );
});
