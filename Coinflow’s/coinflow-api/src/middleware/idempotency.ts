import { createHash } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../types';
import { idempotencyStore } from '../services/store';

/**
 * Implements `Idempotency-Key` support for POST requests. If a key is
 * reused with an identical request body, the original cached response is
 * replayed. If reused with a *different* body, an `idempotency_key_conflict`
 * error is raised. Requests without the header proceed normally.
 *
 * Must be registered before route handlers; relies on a downstream handler
 * calling `res.locals.idempotencySave(statusCode, body)` -- wired up via
 * the `res.json` override below, so route handlers need no changes.
 */
export function idempotencyKey(req: Request, res: Response, next: NextFunction): void {
  const key = req.header('Idempotency-Key');
  if (!key || req.method !== 'POST') {
    next();
    return;
  }

  const merchantId = req.merchant?.merchantId ?? 'anonymous';
  const cacheKey = `${merchantId}:${key}`;
  const requestHash = createHash('sha256').update(JSON.stringify(req.body ?? {})).digest('hex');

  const cached = idempotencyStore.get(cacheKey);
  if (cached) {
    if (cached.requestHash !== requestHash) {
      throw new ApiError(
        409,
        'idempotency_key_conflict',
        'This Idempotency-Key was previously used with a different request body',
        'Idempotency-Key',
      );
    }
    res.status(cached.statusCode).json(cached.body);
    return;
  }

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    idempotencyStore.set(cacheKey, { requestHash, statusCode: res.statusCode, body });
    return originalJson(body);
  }) as typeof res.json;

  next();
}
