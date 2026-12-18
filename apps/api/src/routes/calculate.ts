import { Router } from 'express';
import { executeCalculate } from '../handlers/endpointCore.js';

export function createCalculateRouter(): Router {
  const router = Router();

  router.post('/calculate', (req, res, next) => {
    try {
      const result = executeCalculate(req.body);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
