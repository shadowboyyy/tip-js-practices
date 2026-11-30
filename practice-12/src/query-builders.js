export const taskColumns = `
  id,
  title,
  completed,
  priority,
  category_id AS "categoryId"`;

// В LIKE/ILIKE символы %, _ и \ имеют специальный смысл. API ПР10 выполнял
// буквальный поиск подстроки, поэтому перед добавлением % их нужно экранировать.
export function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function buildListTasksQuery(filters) {
  const where = [];
  const values = [];
  // Номер параметра — длина values: условия добавляются в фиксированном порядке.
  const add = (column, operator, value, suffix = '') => {
    values.push(value);
    where.push(`${column} ${operator} $${values.length}${suffix}`);
  };
  if (filters.completed !== null) add('completed', '=', filters.completed);
  if (filters.priority !== null) add('priority', '=', filters.priority);
  if (filters.categoryId !== null) add('category_id', '=', filters.categoryId);
  if (filters.q !== '') add('title', 'ILIKE', `%${escapeLikePattern(filters.q)}%`, " ESCAPE '\\'");
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return { text: `SELECT ${taskColumns} FROM public.tasks ${whereSql} ORDER BY id`, values };
}

// Порядок SET фиксирован и не зависит от порядка ключей JSON; в SQL попадают только эти имена.
const updatableColumns = [['title', 'title'], ['completed', 'completed'], ['priority', 'priority'], ['categoryId', 'category_id']];

export function buildUpdateTaskQuery(id, changes) {
  const unknown = Object.keys(changes).filter(key => !updatableColumns.some(([field]) => field === key));
  if (unknown.length) throw new TypeError(`Неизвестные поля: ${unknown.join(', ')}.`);
  const set = [];
  const values = [];
  for (const [field, column] of updatableColumns) {
    if (!Object.hasOwn(changes, field)) continue; // не truthy-проверка: false тоже изменение
    values.push(changes[field]);
    set.push(`${column} = $${values.length}`);
  }
  if (!set.length) throw new TypeError('Нет полей для изменения.');
  values.push(id);
  return { text: `UPDATE public.tasks SET ${set.join(', ')} WHERE id = $${values.length} RETURNING ${taskColumns}`, values };
}
