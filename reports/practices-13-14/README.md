# Практики 13–14 и итоговый релиз

Захаров Артём, ЭФБО-14-25, вариант 4. Проверено 30 ноября 2026 года.

- [Отчёт Word](./Захаров_Артём_Отчёт_ТИП_Практики_13–14.docx).
- [Отчёт PDF](./Захаров_Артём_Отчёт_ТИП_Практики_13–14.pdf).
- [ПР13: исходники, команды, карта рисков, 20 ответов](../../practice-13/README.md).
- [ПР14: запуск, диагностика, 15 ответов](../../practice-14/README.md).
- [Сценарий защиты с коротким вступлением](../../practice-14/docs/DEMO.md).
- [Релиз v1.0.0](https://github.com/shadowboyyy/tip-js-practices/tree/v1.0.0).
- [Успешный CI реализации](https://github.com/shadowboyyy/tip-js-practices/actions/runs/46467962476).

## Фактические проверки

| Проверка | Результат |
| --- | --- |
| ПР13 quality | 43 pass; 0 fail, todo, skip |
| Покрытие ПР13 | строки 97,46%; функции 95,65%; ветви 92,57% |
| ПР13 PostgreSQL | 1 pass; seed восстановлен |
| Контрольная мутация completed:false | HTTP-тест падает, после восстановления проходит |
| ПР14 release:check | 58 pass; 0 fail, todo, skip; отдельный DB-тест 1 pass |
| Покрытие ПР14 | строки 97,69%; функции 93,33%; ветви 93,58% |
| Docker | образ собран; пользователь node; API и db healthy |
| Постоянство данных | POST → PATCH → restart api → GET: запись сохранена |
| Отказ БД | live 200, ready 503, tasks 503; после старта db ready 200 |
| Production | debug reset 404; dev-зависимости и .env отсутствуют в образе |
| Браузер | React подключён к PostgreSQL API, версия 1.0.0, ошибок страницы нет |
| CI | release:check и Docker build success |

Сырые результаты находятся в evidence/, HTTP-протокол — verification.json, ответ GitHub API — ci.json. Изображения 01, 02, 05, 06 — читаемые сводки фактического вывода команд и JSON-протокола. 03 и 04 — скриншоты работающего приложения и health endpoint. Сводки не изображают терминал или интерфейс GitHub.

## Повторение

Из корня репозитория, Docker Desktop должен быть запущен:

```bash
cd practice-14
npm ci
cp .env.example .env
```

В .env задать собственный POSTGRES_PASSWORD и API_PORT=5514. Далее:

```bash
docker compose up --build -d
docker compose ps
SMOKE_BASE_URL=http://127.0.0.1:5514 npm run smoke
```

В новом терминале из корня репозитория:

```bash
cd practice-08
npm ci
VITE_API_URL=http://127.0.0.1:5514/api VITE_RELEASE_VERSION=1.0.0 VITE_ENABLE_DEBUG_RESET=false npm run dev -- --port 5175
```

Открыть http://127.0.0.1:5175/. Readiness: http://127.0.0.1:5514/health/ready. Остановка с сохранением данных: docker compose down из practice-14.

Quality ПР13 запускается без базы: cd practice-13, npm ci, npm run quality. Для release:check ПР14 и test:db нужна отдельная учебная PostgreSQL в DATABASE_URL; тест сбрасывает данные выбранной базы. Контейнерная и локальная учебные базы независимы. Подробности — в README практик.

## Коротко для защиты

В ПР13 я добавил автоматические тесты и общий контроль качества. Вариант проверяет, что false не теряется при изменении статуса задачи. В ПР14 подготовил выпуск: Docker запускает API и базу, health показывает готовность, логи связываются с запросом по request id, CI повторяет проверки. Данные PostgreSQL сохраняются после перезапуска сервера. Вариант ПР14 проверяет, что готовность отключается сразу после начала остановки.
