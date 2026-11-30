import { Router } from 'express';

export function createHealthRouter({
  store,
  releaseVersion = '0.0.0-local',
  state = { shuttingDown: false },
}) {
  const router = Router();
  router.get('/live', (_req, res) => res.json({ status: 'ok' }));
  router.get('/ready', async (_req, res) => {
    if (state.shuttingDown) {
      return res.status(503).json({ status: 'not_ready', version: releaseVersion });
    }
    try {
      if (!(await store.ping()) || state.shuttingDown) {
        return res.status(503).json({ status: 'not_ready', version: releaseVersion });
      }
      return res.json({ status: 'ready', version: releaseVersion });
    } catch {
      return res.status(503).json({ status: 'not_ready', version: releaseVersion });
    }
  });
  return router;
}
