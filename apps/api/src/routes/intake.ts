import { Router, type RequestHandler } from 'express';
import { IntakeRequestSchema } from '@meterline/shared';
import type { WorkloadIntakeService } from '../services/llmIntakeService.js';

export function createIntakeRouter(
  intakeService: WorkloadIntakeService,
  intakeRateLimiter: RequestHandler,
): Router {
  const router = Router();

  router.post('/intake', intakeRateLimiter, async (req, res, next) => {
    try {
      const parsed = IntakeRequestSchema.parse(req.body);
      const extracted = await intakeService.extractWorkloads(parsed.description);
      res.status(200).json(extracted);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
