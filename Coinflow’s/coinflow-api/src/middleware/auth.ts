import { createHmac, timingSafeEqual } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../types';
import type { ApiKeyTier, MerchantContext } from '../types';

/**
 * Demo API key directory. In production this maps to a database lookup
 * (hashed keys only -- never store raw keys). Keys are prefixed
 * `sk_live_...` or `sk_test_...` to distinguish production from sandbox.
 */
const API_KEY_DIRECTORY: Record<string, MerchantContext> = {
  sk_test_demo123456789: {
    merchantId: 'merch_demo',
    apiKeyId: 'key_test_demo',
    tier: 'sandbox',
    isSandbox: true,
  },
  sk_live_standardmerchant: {
    merchantId: 'merch_standard',
    apiKeyId: 'key_live_standard',
    tier: 'standard',
    isSandbox: false,
  },
  sk_live_premiummerchant: {
    merchantId: 'merch_premium',
    apiKeyId: 'key_live_premium',
    tier: 'premium',
    isSandbox: false,
  },
};

/**
 * Authenticates a request via the `X-API-Key` header. On success, attaches
 * a {@link MerchantContext} to `req.merchant`. Throws `authentication_required`
 * when the header is missing and `invalid_api_key` when the key is unrecognized
 * or malformed.
 */
export function apiKeyAuth(req: Request, _res: Response, next: NextFunction): void {
  const apiKey = req.header('X-API-Key');
  if (!apiKey) {
    throw new ApiError(401, 'authentication_required', 'Missing X-API-Key header');
  }

  if (!apiKey.startsWith('sk_test_') && !apiKey.startsWith('sk_live_')) {
    throw new ApiError(401, 'invalid_api_key', 'API key must start with sk_test_ or sk_live_');
  }

  const merchant = API_KEY_DIRECTORY[apiKey];
  if (!merchant) {
    throw new ApiError(401, 'invalid_api_key', 'The provided API key is not recognized');
  }

  req.merchant = merchant;
  next();
}

/** Returns the rate-limit tier for the authenticated merchant, or 'sandbox' if unauthenticated. */
export function tierForRequest(req: Request): ApiKeyTier {
  return req.merchant?.tier ?? 'sandbox';
}

/**
 * Verifies an inbound request body against an HMAC-SHA256 signature using a
 * constant-time comparison. Used to validate webhook delivery callbacks and
 * other signed-payload endpoints. Expects `Coinflow-Signature: t=<ts>,v1=<hex>`.
 */
export function verifyHmacSignature(rawBody: Buffer, signatureHeader: string, secret: string): boolean {
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((part) => part.split('=') as [string, string]),
  );
  const timestamp = parts.t;
  const providedSignature = parts.v1;
  if (!timestamp || !providedSignature) return false;

  const signedPayload = Buffer.concat([Buffer.from(`${timestamp}.`), rawBody]);
  const expected = createHmac('sha256', secret).update(signedPayload).digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const providedBuf = Buffer.from(providedSignature, 'hex');
  if (expectedBuf.length !== providedBuf.length) return false;

  return timingSafeEqual(expectedBuf, providedBuf);
}
