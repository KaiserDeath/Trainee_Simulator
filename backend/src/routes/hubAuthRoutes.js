import { Router } from 'express';

import { sendHubError } from '../hub/hubAuthorization.js';

function asyncRoute(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      sendHubError(res, error);
    }
  };
}

export function createHubAuthRouter({ accountService, recoveryService, csrfProtection }) {
  const router = Router();

  router.get('/csrf', asyncRoute(async (req, res) => {
    const csrfToken = csrfProtection.issue(req, res);
    res.json({ csrfToken });
  }));

  router.post('/login', csrfProtection.middleware, asyncRoute(async (req, res) => {
    const result = await accountService.login({
      username: req.body?.username,
      password: req.body?.password,
      response: res,
    });
    res.json(result);
  }));

  if (recoveryService) {
    router.get('/recovery-status', asyncRoute(async (_req, res) => res.json({ available: await recoveryService.isAvailable() })));
    router.post('/recover', csrfProtection.middleware, asyncRoute(async (req, res) => {
      if (!await recoveryService.isAvailable()) {
        return res.status(503).json({ error: { code: 'HUB_RECOVERY_UNAVAILABLE', message: 'Password recovery is temporarily unavailable.' } });
      }
      res.json(await recoveryService.redeem({
        username: req.body?.username,
        code: req.body?.code,
        newPassword: req.body?.newPassword,
        address: req.ip,
      }));
    }));
  }

  router.use((error, _req, res, _next) => sendHubError(res, error));

  return router;
}
