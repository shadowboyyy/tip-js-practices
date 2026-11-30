-- Вариант 4: число задач каждого приоритета, порядок high, medium, low через CASE.
-- Ожидается: high 5; medium 4; low 3. Только чтение.
SELECT t.priority, count(t.id) AS task_count
FROM public.tasks AS t
GROUP BY t.priority
ORDER BY CASE t.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 END;
