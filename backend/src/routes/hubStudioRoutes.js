import { Router } from 'express';
import { requireHubRole, sendHubError } from '../hub/hubAuthorization.js';

export function createHubStudioRouter(service) {
  const router = Router();
  const action = handler => async (req, res) => {
    try {
      res.json(await handler(req));
    } catch (error) {
      sendHubError(res, error);
    }
  };
  const staff = requireHubRole('ADMIN', 'TRAINER');
  const learner = requireHubRole('POSTULANTE');
  router.get('/courses', staff, action(req => service.staff(req.hubIdentity)));
  router.get('/courses/:id', staff, action(req => service.staff(req.hubIdentity, req.params.id)));
  router.post('/courses/:id', staff, action(req => service.command(req.hubIdentity, req.params.id, req.body || {})));
  router.get('/audience', staff, action(req => service.audience(req.hubIdentity, req.query.search, req.query.selected)));
  router.post('/audience/preview', staff, action(req => service.audiencePreview(req.hubIdentity, req.body || {})));
  router.get('/assignments', staff, action(req => service.report(req.hubIdentity, req.query.cursor)));
  router.get('/learning', learner, action(req => service.learner(req.hubIdentity, req.query.locale)));
  router.get('/learning/:id', learner, action(req => service.learner(req.hubIdentity, req.query.locale, req.params.id)));
  router.post('/learning/:id', learner, action(req => service.learn(req.hubIdentity, req.params.id, req.body || {})));
  return router;
}
