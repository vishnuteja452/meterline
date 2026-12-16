import { z } from 'zod';

export const DEFAULT_PRICING_AS_OF = '2026-12-16' as const;

const ISO_DATE_CAPTURE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Validates that a string is strictly `YYYY-MM-DD` and represents a real Gregorian calendar date
 * (rejecting invalid months/days such as `2027-99-99` or non-leap-year `2026-02-29`).
 */
export function isValidCalendarDate(value: string): boolean {
  const match = ISO_DATE_CAPTURE_REGEX.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export const PricingAsOfDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.')
  .refine(isValidCalendarDate, {
    message: 'Invalid calendar date.',
  });
