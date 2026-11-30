import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { createApp } from '../../src/app.js';
import { startServer } from '../support/http.js';
import { createFakeStore } from '../support/fake-store.js';

test('smoke проверяет настоящий контракт списка без неподдерживаемого limit', async () => {
  const running = await startServer(
    createApp({ store: createFakeStore(), releaseVersion: '1.0.0' }),
  );
  try {
    const child = spawn(process.execPath, ['tools/smoke.mjs'], {
      env: { ...process.env, SMOKE_BASE_URL: running.origin },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (value) => {
      output += value;
    });
    child.stderr.on('data', (value) => {
      output += value;
    });
    const code = await new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', resolve);
    });
    assert.equal(code, 0, output);
    assert.match(output, /завершена успешно/);
  } finally {
    await running.close();
  }
});
