import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../types';
import type { ApiErrorBody } from '../schemas/shared.schema';

/**
 * Generates a `req_<id>` request identifier and attaches it to the response
 * as `X-Request-Id`, for inclusion in structured error bodies and log
 * correlation.
 */
export function attachRequestId(_req: Request, res: Response, next: NextFunction): void {
  const requestId = `req_${randomUUID().replace(/-/g, '')}`;
  res.setHeader('X-Request-Id', requestId);
  res.locals.requestId = requestId;
  next();
}

const DOC_BASE_URL = 'https://docs.coinflow.cash/errors';

/**
 * Centralized Express error handler. Normalizes {@link ApiError}, Zod
 * validation errors, and unexpected exceptions into the Stripe-style
 * structured error body documented in `docs/error-codes.md`.
 */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = (res.locals.requestId as string | undefined) ?? `req_${randomUUID().replace(/-/g, '')}`;

  if (err instanceof ApiError) {
    const body: ApiErrorBody = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.param ? { param: err.param } : {}),
        doc_url: `${DOC_BASE_URL}/${err.code}`,
        request_id: requestId,
      },
    };
    res.status(err.statusCode).json(body);
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    const body: ApiErrorBody = {
      error: {
        code: 'validation_error',
        message: firstIssue ? `${firstIssue.path.join('.')}: ${firstIssue.message}` : 'Request validation failed',
        ...(firstIssue ? { param: firstIssue.path.join('.') } : {}),
        doc_url: `${DOC_BASE_URL}/validation_error`,
        request_id: requestId,
      },
    };
    res.status(422).json(body);
    return;
  }

  // Unexpected error -- log full detail server-side, return a generic body.
  console.error(`[${requestId}] Unhandled error on ${req.method} ${req.path}:`, err);
  const body: ApiErrorBody = {
    error: {
      code: 'internal_error',
      message: 'An unexpected error occurred. Please contact support if the issue persists.',
      doc_url: `${DOC_BASE_URL}/internal_error`,
      request_id: requestId,
    },
  };
  res.status(500).json(body);
}

/** Catches unmatched routes and converts them into a `resource_not_found` error. */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new ApiError(404, 'resource_not_found', `No route matches ${req.method} ${req.path}`));
}
