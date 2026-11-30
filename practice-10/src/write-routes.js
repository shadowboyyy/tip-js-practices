import { ApiError } from './errors.js';
import { jsonBody } from './json-body.js';
import { requireTask } from './task-resource.js';
import { validateTaskInput } from './task-validation.js';

const categoryIdsOf = store => new Set(store.listCategories().map(item => item.id));
const notFound = id => new ApiError(404, 'TASK_NOT_FOUND', 'Задача не найдена.', { id });

export function registerWriteRoutes(router, store) {
  router.post('/tasks', ...jsonBody, (req, res) => {
    const value = validateTaskInput(req.body, { categoryIds: categoryIdsOf(store) });
    const task = store.createTask(value);
    res.status(201).location(`/api/tasks/${task.id}`).json({ data: task });
  });
  router.patch('/tasks/:id', requireTask(store), ...jsonBody, (req, res) => {
    const changes = validateTaskInput(req.body, { partial: true, categoryIds: categoryIdsOf(store) });
    // Пока читалось тело, запись могла быть удалена другим запросом.
    const task = store.updateTask(req.task.id, changes);
    if (!task) throw notFound(req.task.id);
    res.json({ data: task });
  });
  router.delete('/tasks/:id', requireTask(store), (req, res) => {
    if (!store.deleteTask(req.task.id)) throw notFound(req.task.id);
    res.status(204).end();
  });
}
