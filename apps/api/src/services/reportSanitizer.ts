import { createHash, randomBytes } from 'node:crypto';
import {
  type CostCalculationResult,
  SanitizedPublicReportPayloadSchema,
  type SanitizedPublicReportPayload,
  ShareIdSchema,
} from '@meterline/shared';

/**
 * Generates a cryptographically random, URL-safe, non-guessable 32-character share ID
 * (24 random bytes = 192 bits of entropy).
 */
export function generateShareId(): string {
  const token = randomBytes(24).toString('base64url');
  return ShareIdSchema.parse(token);
}

/**
 * Deterministically builds an allowlisted public report payload containing zero lead PII,
 * company details, user-entered private workload names/IDs, raw intake text, internal DB IDs,
 * or API secrets.
 */
export function buildSanitizedPublicReportPayload(
  result: CostCalculationResult,
): SanitizedPublicReportPayload {
  const sanitizedWorkloads = result.workloads.map((workload, idx) => ({
    ...workload,
    workloadId: `workload-${idx + 1}`,
    workloadName: `Workload ${idx + 1}`,
  }));

  return SanitizedPublicReportPayloadSchema.parse({
    assumptions: result.assumptions,
    workloads: sanitizedWorkloads,
    summary: result.summary,
  });
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(record[k])}`).join(',')}}`;
}

/**
 * Computes a deterministic SHA-256 fingerprint of a sanitized report payload so repeated
 * identical submissions from the same normalized email reuse the existing share link.
 */
export function computeCanonicalReportHash(
  payload: SanitizedPublicReportPayload,
): string {
  return createHash('sha256').update(stableStringify(payload)).digest('hex');
}
