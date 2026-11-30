import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const priorities = { debug: 0, info: 1, warn: 2, error: 3 };
const secretKeys = new Set(['password', 'authorization', 'cookie', 'connectionstring']);
function redact(value) {
  if (Array.isArray(value)) {
    return value.map(redact);
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        secretKeys.has(key.toLowerCase()) ? '[REDACTED]' : redact(item),
      ]),
    );
  }
  return value;
}

export function createLogger({
  level = 'info',
  output = (line) => process.stdout.write(line),
  clock = () => new Date(),
} = {}) {
  if (!Object.hasOwn(priorities, level)) {
    throw new TypeError('Некорректный уровень логов.');
  }
  return Object.fromEntries(
    Object.keys(priorities).map((name) => [
      name,
      (event, fields = {}) => {
        if (priorities[name] < priorities[level]) {
          return;
        }
        const entry = {
          ...redact(fields),
          timestamp: new Date(clock()).toISOString(),
          level: name,
          event,
        };
        output(JSON.stringify(entry) + '\n');
      },
    ]),
  );
}

export function requestLogger({
  logger,
  createRequestId = randomUUID,
  clock = () => performance.now(),
}) {
  return (req, res, next) => {
    const started = clock();
    const requestId = createRequestId();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    res.once('finish', () =>
      logger.info('http_request', {
        requestId,
        method: req.method,
        path: req.originalUrl.split('?')[0],
        status: res.statusCode,
        durationMs: Math.max(0, clock() - started),
      }),
    );
    next();
  };
}
