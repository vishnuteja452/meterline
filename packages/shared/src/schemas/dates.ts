import { z } from 'zod';
import { DEFAULT_PRICING_AS_OF, isValidCalendarDate } from '../constants.js';

export { DEFAULT_PRICING_AS_OF, isValidCalendarDate };

export const PricingAsOfDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.')
  .refine(isValidCalendarDate, {
    message: 'Invalid calendar date.',
  });
