import type { ErrorCode } from '../schemas/shared.schema';

/** Rate limit tiers assigned to a merchant's API key. */
export type ApiKeyTier = 'sandbox' | 'standard' | 'premium';

/**
 * Authenticated merchant context attached to `req.merchant` by the
 * auth middleware after a valid `X-API-Key` is presented.
 */
export interface MerchantContext {
  merchantId: string;
  apiKeyId: string;
  tier: ApiKeyTier;
  /** True when the request was authenticated with an `sk_test_` key. */
  isSandbox: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      merchant?: MerchantContext;
      /** Populated by the body-rawCapture step for HMAC verification on webhook routes. */
      rawBody?: Buffer;
    }
  }
}

/** Thrown by services/middleware to produce a structured `ApiErrorBody`. */
export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly param?: string;

  constructor(statusCode: number, code: ErrorCode, message: string, param?: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.param = param;
  }
}

export {};
