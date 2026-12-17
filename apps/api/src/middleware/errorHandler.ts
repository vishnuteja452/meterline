import type { ErrorRequestHandler, RequestHandler } from 'express';
import { PricingValidationError } from '@meterline/shared';
import { ZodError, type ZodIssue } from 'zod';
import { IntakeServiceError } from '../services/llmIntakeService.js';
import { PersistenceError } from '../services/persistenceService.js';

export interface FormattedValidationIssue {
  path: string;
  message: string;
}

function scoreUnionBranch(issues: readonly ZodIssue[]): number {
  let score = 0;
  for (const issue of issues) {
    if (issue.code === 'unrecognized_keys') {
      score -= 10;
    } else if (issue.path.length > 0 && issue.code !== 'invalid_type') {
      score += issue.path.length * 5;
    } else {
      score += issue.path.length * 2;
    }
  }
  return score;
}

function collectZodIssues(
  issues: readonly ZodIssue[],
  out: FormattedValidationIssue[] = [],
): FormattedValidationIssue[] {
  for (const issue of issues) {
    if (issue.code === 'invalid_union' && issue.unionErrors.length > 0) {
      let bestBranch = issue.unionErrors[0]!;
      let bestScore = scoreUnionBranch(bestBranch.issues);
      for (let i = 1; i < issue.unionErrors.length; i += 1) {
        const branch = issue.unionErrors[i]!;
        const s = scoreUnionBranch(branch.issues);
        if (s > bestScore) {
          bestScore = s;
          bestBranch = branch;
        }
      }
      collectZodIssues(bestBranch.issues, out);
      continue;
    }
    out.push({
      path: issue.path.length > 0 ? issue.path.join('.') : 'body',
      message: issue.message,
    });
  }
  return out;
}

export function formatZodError(err: ZodError): FormattedValidationIssue[] {
  const seen = new Set<string>();
  const collected = collectZodIssues(err.issues);
  const unique: FormattedValidationIssue[] = [];
  for (const item of collected) {
    const key = `${item.path}::${item.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }
  return unique;
}

export const jsonSyntaxErrorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains malformed JSON.',
      },
    });
    return;
  }
  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: unknown }).type === 'entity.too.large'
  ) {
    res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the maximum allowed size.',
      },
    });
    return;
  }
  next(err);
};

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Endpoint not found.',
    },
  });
};

export const apiErrorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed.',
        issues: formatZodError(err),
      },
    });
    return;
  }

  if (err instanceof PricingValidationError) {
    res.status(400).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  if (err instanceof IntakeServiceError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof PersistenceError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  // Never expose internal stack traces or environment secrets to clients
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred.',
    },
  });
};
