import { z } from 'zod';

/**
 * ISO 4217-style currency codes supported across the platform, plus the
 * crypto/stablecoin denominations Coinflow settles in.
 */
export const fiatCurrencySchema = z.enum(['USD', 'EUR', 'GBP', 'MXN', 'BRL']);
export const cryptoCurrencySchema = z.enum(['USDC', 'EUROE']);
export const currencySchema = z.union([fiatCurrencySchema, cryptoCurrencySchema]);

export type FiatCurrency = z.infer<typeof fiatCurrencySchema>;
export type CryptoCurrency = z.infer<typeof cryptoCurrencySchema>;
export type Currency = z.infer<typeof currencySchema>;

/** Supported settlement chains. */
export const chainSchema = z.enum(['solana', 'ethereum', 'polygon']);
export type Chain = z.infer<typeof chainSchema>;

/**
 * Money is always represented as an integer in the currency's minor unit
 * (e.g. cents for USD, base units for USDC at 6 decimals is handled at the
 * ledger layer -- this API surface uses 2-decimal "cents" for fiat and
 * 6-decimal "micros" for stablecoins, distinguished by `currency`).
 */
export const moneySchema = z.object({
  amount: z
    .number()
    .int()
    .nonnegative()
    .describe('Integer amount in the minor unit of `currency` (e.g. cents).'),
  currency: currencySchema,
});
export type Money = z.infer<typeof moneySchema>;

/**
 * Validates a wallet address against the conventions of the given chain.
 * - Solana: base58, 32-44 characters
 * - Ethereum / Polygon (EVM): 0x-prefixed 40 hex characters
 */
export function isValidWalletAddress(address: string, chain: Chain): boolean {
  if (chain === 'solana') {
    return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);
  }
  // ethereum + polygon are both EVM-compatible
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}

export const walletAddressSchema = z
  .object({
    chain: chainSchema,
    address: z.string().min(1),
  })
  .refine((val) => isValidWalletAddress(val.address, val.chain), {
    message: 'Wallet address is not valid for the specified chain',
    path: ['address'],
  });
export type WalletAddress = z.infer<typeof walletAddressSchema>;

/** Cursor-based pagination query parameters. */
export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** Standard pagination envelope applied to all list responses. */
export interface PaginatedResponse<T> {
  data: T[];
  has_more: boolean;
  next_cursor: string | null;
}

/** Coinflow structured error codes. */
export const errorCodeSchema = z.enum([
  'authentication_required',
  'invalid_api_key',
  'rate_limit_exceeded',
  'insufficient_funds',
  'invalid_wallet_address',
  'quote_expired',
  'unsupported_currency_pair',
  'kyc_required',
  'payout_failed',
  'idempotency_key_conflict',
  'validation_error',
  'resource_not_found',
  'internal_error',
]);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

/** Shape of every error response body, modeled after Stripe's error object. */
export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    param?: string;
    doc_url: string;
    request_id: string;
  };
}

/** ISO 8601 UTC timestamp string, e.g. "2026-06-10T12:34:56Z". */
export const isoTimestampSchema = z.string().datetime({ offset: false });
