import { Router, type RequestHandler } from 'express';
import { executeIntake } from '../handlers/endpointCore.js';
import type { WorkloadIntakeService } from '../services/llmIntakeService.js';

export function createIntakeRouter(
  intakeService: WorkloadIntakeService,
  intakeRateLimiter: RequestHandler,
): Router {
  const router = Router();

  router.post('/intake', intakeRateLimiter, async (req, res, next) => {
    try {
      const extracted = await executeIntake(req.body, intakeService);
      res.status(200).json(extracted);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
