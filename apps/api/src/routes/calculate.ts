import { Router } from 'express';
import {
  CalculateApiRequestSchema,
  analyzeWorkloads,
} from '@meterline/shared';

export function createCalculateRouter(): Router {
  const router = Router();

  router.post('/calculate', (req, res, next) => {
    try {
      const parsed = CalculateApiRequestSchema.parse(req.body);
      const workloads =
        'workloads' in parsed ? parsed.workloads : [parsed.workload];
      const assumptions = {
        ...(parsed.assumptions ?? {}),
        ...(parsed.pricingAsOf ? { pricingAsOf: parsed.pricingAsOf } : {}),
      };

      const result = analyzeWorkloads(workloads, {
        assumptions,
        ...(assumptions.pricingAsOf
          ? { pricingAsOf: assumptions.pricingAsOf }
          : {}),
      });

      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
