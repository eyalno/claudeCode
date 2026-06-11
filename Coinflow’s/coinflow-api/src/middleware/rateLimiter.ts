import rateLimit, { type Options } from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import Redis from 'ioredis';
import type { Request, Response } from 'express';
import { ApiError } from '../types';
import type { ApiKeyTier } from '../types';
import { tierForRequest } from './auth';

/**
 * Sustained requests-per-minute by tier. Sandbox keys are intentionally
 * tight to discourage running production load against the test environment.
 */
const TIER_LIMITS: Record<ApiKeyTier, number> = {
  sandbox: Number(process.env.RATE_LIMIT_SANDBOX ?? 10),
  standard: Number(process.env.RATE_LIMIT_STANDARD ?? 60),
  premium: Number(process.env.RATE_LIMIT_PREMIUM ?? 300),
};

/** Burst allowance is implemented as 2x the sustained rate (token bucket "capacity"). */
const BURST_MULTIPLIER = 2;

const WINDOW_MS = 60 * 1000;

/**
 * Lazily-created Redis client backing the rate limit store. If `REDIS_URL`
 * is unreachable, `express-rate-limit` falls back to its built-in in-memory
 * store automatically (per-process only -- not suitable for multi-instance
 * deployments, but fine for local/dev).
 */
function buildStore(prefix: string): RedisStore | undefined {
  if (!process.env.REDIS_URL) return undefined;
  try {
    const client = new Redis(process.env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 });
    client.on('error', () => {
      /* swallow connection errors; express-rate-limit falls back to memory store */
    });
    return new RedisStore({
      // @ts-expect-error -- ioredis call signature is compatible with the store's expected sendCommand
      sendCommand: (...args: string[]) => client.call(...args),
      prefix: `coinflow-rl:${prefix}:`,
    });
  } catch {
    return undefined;
  }
}

const onErrorRespond429 = (_req: Request, res: Response): void => {
  const retryAfterSeconds = Math.ceil(WINDOW_MS / 1000);
  res.setHeader('Retry-After', String(retryAfterSeconds));
  const error = new ApiError(429, 'rate_limit_exceeded', 'Too many requests. Please retry after the window resets.');
  res.status(429).json({
    error: {
      code: error.code,
      message: error.message,
      doc_url: 'https://docs.coinflow.cash/errors/rate_limit_exceeded',
      request_id: res.getHeader('X-Request-Id') ?? 'unknown',
    },
  });
};

const sharedOptions: Partial<Options> = {
  windowMs: WINDOW_MS,
  standardHeaders: false, // we emit the legacy X-RateLimit-* headers per spec
  legacyHeaders: true,
  handler: onErrorRespond429,
  keyGenerator: (req: Request) => req.merchant?.apiKeyId ?? req.ip ?? 'anonymous',
};

/**
 * General-purpose limiter applied to every request, scaled by the
 * authenticated merchant's tier with a 2x burst allowance. Must run
 * *after* {@link import('./auth').apiKeyAuth} so `req.merchant` is populated.
 */
export const tieredRateLimiter = rateLimit({
  ...sharedOptions,
  store: buildStore('tiered'),
  max: (req: Request) => TIER_LIMITS[tierForRequest(req)] * BURST_MULTIPLIER,
});

/**
 * Tighter limiter for `POST /v1/onramp/execute` and `POST /v1/offramp/execute`,
 * which trigger real money movement and are capped at 10 requests/minute
 * regardless of tier.
 */
export const executeRateLimiter = rateLimit({
  ...sharedOptions,
  store: buildStore('execute'),
  max: Number(process.env.RATE_LIMIT_ONRAMP_EXECUTE ?? 10),
});

/**
 * Looser limiter for read-only `GET` endpoints (status checks, lists),
 * capped at 200 requests/minute.
 */
export const readRateLimiter = rateLimit({
  ...sharedOptions,
  store: buildStore('read'),
  max: Number(process.env.RATE_LIMIT_GET_DEFAULT ?? 200),
});
