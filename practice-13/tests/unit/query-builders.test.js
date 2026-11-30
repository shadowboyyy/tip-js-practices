import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildListTasksQuery,
  buildUpdateTaskQuery,
  escapeLikePattern,
} from '../../src/query-builders.js';

const compact = (value) => value.replace(/\s+/g, ' ').trim();
const empty = { completed: null, priority: null, categoryId: null, q: '' };

test('escapeLikePattern не изменяет обычный текст', () => {
  assert.equal(escapeLikePattern('обычный текст'), 'обычный текст');
});

test('SELECT без фильтров не содержит WHERE и имеет порядок', () => {
  const query = buildListTasksQuery(empty);
  assert.deepEqual(query.values, []);
  assert.doesNotMatch(query.text, /\bWHERE\b/i);
  assert.match(compact(query.text), /FROM public\.tasks ORDER BY id$/i);
});

test('SELECT нумерует все параметры в фиксированном порядке', () => {
  const query = buildListTasksQuery({
    completed: false,
    priority: 'high',
    categoryId: 2,
    q: 'api',
  });
  assert.deepEqual(query.values, [false, 'high', 2, '%api%']);
  assert.match(compact(query.text), /completed = \$1.*priority = \$2.*category_id = \$3/i);
  assert.match(compact(query.text), /title ILIKE \$4 ESCAPE '\\'/i);
});

test('UPDATE использует фиксированный порядок независимо от JSON', () => {
  const query = buildUpdateTaskQuery(34, {
    categoryId: 3,
    priority: 'low',
    title: 'Готово',
  });
  assert.deepEqual(query.values, ['Готово', 'low', 3, 34]);
  assert.match(
    compact(query.text),
    /SET title = \$1, priority = \$2, category_id = \$3 WHERE id = \$4/i,
  );
});

test('escapeLikePattern экранирует %, _ и обратную косую черту', () => {
  assert.equal(escapeLikePattern('50%_\\'), '50\\%\\_\\\\');
  const query = buildListTasksQuery({ ...empty, q: '50%_\\' });
  assert.deepEqual(query.values, ['%50\\%\\_\\\\%']);
  assert.match(query.text, /ESCAPE/);
});
test('SELECT не помещает пользовательский q в SQL-текст', () => {
  const q = "'; DROP TABLE tasks; --";
  const query = buildListTasksQuery({ ...empty, q });
  assert.equal(query.text.includes(q), false);
  assert.deepEqual(query.values, ['%' + q + '%']);
  assert.match(compact(query.text), /title ILIKE \$1/);
});
test('UPDATE одного completed сохраняет значение false', () => {
  const query = buildUpdateTaskQuery(4, { completed: false });
  assert.deepEqual(query.values, [false, 4]);
  assert.match(compact(query.text), /SET completed = \$1 WHERE id = \$2 RETURNING/);
  assert.match(query.text, /category_id AS "categoryId"/);
});
test('UPDATE отклоняет пустой и неизвестный набор изменений', () => {
  for (const changes of [{}, { id: 1 }, { title: 'X', extra: 1 }]) {
    assert.throws(() => buildUpdateTaskQuery(4, changes), TypeError);
  }
});
