import { ApiError } from './errors.js';

const PRIORITIES = new Set(['low', 'medium', 'high']);
const EDITABLE = ['title', 'priority', 'categoryId'];

// categoryIds — Set существующих id категорий.
// Возвращает НОВЫЙ объект только с нормализованными разрешёнными полями.
export function validateTaskInput(value, { partial = false, categoryIds } = {}) {
  // Имена полей приходят извне: словарь без прототипа хранит "__proto__" как обычный ключ.
  const details = Object.create(null);
  const fail = () => { throw new ApiError(400, 'VALIDATION_ERROR', 'Данные не прошли проверку.', details); };

  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    details.body = 'Тело запроса должно быть JSON-объектом.';
    fail();
  }
  const allowed = partial ? [...EDITABLE, 'completed'] : EDITABLE;
  const keys = Object.keys(value);
  if (partial && keys.length === 0) {
    details.body = 'Нужно передать хотя бы одно поле.';
    fail();
  }
  for (const key of keys) {
    if (!allowed.includes(key)) details[key] = key === 'id' ? 'Id назначается сервером.' : 'Поле не поддерживается.';
  }

  const result = {};
  const has = key => Object.hasOwn(value, key);
  const check = (key, isValid, normalize, message) => {
    if (!has(key)) {
      if (!partial && key !== 'completed') details[key] = 'Поле обязательно.';
      return;
    }
    if (isValid(value[key])) result[key] = normalize(value[key]);
    else details[key] = message;
  };

  check('title', v => typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= 100,
    v => v.trim(), 'Название: строка от 1 до 100 символов после удаления пробелов.');
  check('priority', v => PRIORITIES.has(v), v => v, 'Приоритет: low, medium или high.');
  check('categoryId', v => Number.isSafeInteger(v) && v > 0 && categoryIds.has(v), v => v, 'Неизвестная категория.');
  if (partial) check('completed', v => typeof v === 'boolean', v => v, 'Статус должен быть true или false.');

  if (Object.keys(details).length > 0) fail();
  return result;
}
