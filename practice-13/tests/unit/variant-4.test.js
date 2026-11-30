import assert from 'node:assert/strict';
import test from 'node:test';
import { buildUpdateTaskQuery } from '../../src/query-builders.js';
import { validateTaskInput } from '../../src/task-validation.js';

test('Вариант 4: completed=false проходит из JSON в SQL без потери поля', () => {
  const input = Object.freeze({ completed: false });
  const value = validateTaskInput(input, { partial: true, categoryIds: new Set([1]) });
  assert.deepEqual(value, { completed: false });
  const query = buildUpdateTaskQuery(1, value);
  assert.deepEqual(query.values, [false, 1]);
  assert.match(query.text, /SET completed = \$1 WHERE id = \$2/);
  assert.deepEqual(input, { completed: false });
});
