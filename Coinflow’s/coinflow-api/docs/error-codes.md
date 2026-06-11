# Error Codes

All Coinflow API errors follow a single structured shape, modeled on
Stripe's error object:

```json
{
  "error": {
    "code": "insufficient_funds",
    "message": "Insufficient USDC balance on solana to cover payout of 500000",
    "param": "amount",
    "doc_url": "https://docs.coinflow.cash/errors/insufficient_funds",
    "request_id": "req_8f3c2a1b9d4e4f5a"
  }
}
```

- `code` — a stable machine-readable string. Build retry/branch logic against this.
- `message` — human-readable detail. May change wording between releases — do not parse it.
- `param` — present when the error is attributable to a specific request field (dot-path for nested fields, e.g. `settlement.wallet_address`).
- `doc_url` — deep link to this page's anchor for the error code.
- `request_id` — unique per request. Include this when contacting support.

## Reference

| Code | HTTP Status | Meaning | Typical Fix |
|---|---|---|---|
| [`authentication_required`](#authentication_required) | 401 | No `X-API-Key` header was provided. | Add the `X-API-Key` header to the request. |
| [`invalid_api_key`](#invalid_api_key) | 401 | The API key is malformed, revoked, or unrecognized. | Check the key in your dashboard and confirm sandbox/live match the endpoint. |
| [`rate_limit_exceeded`](#rate_limit_exceeded) | 429 | Too many requests for the caller's tier/endpoint. | Back off using the `Retry-After` header; see [rate-limiting.md](rate-limiting.md). |
| [`insufficient_funds`](#insufficient_funds) | 402 | The merchant's source balance can't cover the requested amount. | Reduce the amount or fund the source wallet. |
| [`invalid_wallet_address`](#invalid_wallet_address) | 422 | The wallet address fails validation for the given `chain`. | Verify base58 (Solana) or `0x`-prefixed 40-hex (EVM) formatting. |
| [`quote_expired`](#quote_expired) | 409 | The referenced quote's `expires_at` has passed. | Request a new quote and execute promptly (quotes are valid ~30s). |
| [`unsupported_currency_pair`](#unsupported_currency_pair) | 422 | No conversion rate exists for the requested currency pair. | Check supported pairs in the onramp/offramp docs. |
| [`kyc_required`](#kyc_required) | 403 | The end customer must complete identity verification before this action. | Direct the customer through the KYC flow, then retry. |
| [`payout_failed`](#payout_failed) | 402 | The payout could not be completed by the banking partner. | Inspect `failure_code`/`failure_message` on the payout object and retry with corrected details. |
| [`idempotency_key_conflict`](#idempotency_key_conflict) | 409 | The `Idempotency-Key` was reused with a different request body. | Use a new key for a new request, or resend the exact original body. |
| [`validation_error`](#validation_error) | 422 | The request body/query failed schema validation. | Inspect `param` and correct the field. |
| `resource_not_found` | 404 | The requested object id does not exist (or doesn't belong to this merchant). | Verify the id and that you're using the correct sandbox/live key. |
| `internal_error` | 500 | An unexpected error occurred on Coinflow's side. | Retry with backoff; contact support with `request_id` if it persists. |

---

### `authentication_required`
**HTTP 401.** Returned when the `X-API-Key` header is missing entirely. Every endpoint except `GET /v1/health` requires authentication.

### `invalid_api_key`
**HTTP 401.** Returned when a key is present but doesn't match a known key, doesn't start with `sk_test_`/`sk_live_`, or has been revoked. Sandbox keys (`sk_test_`) only work against sandbox-scoped resources.

### `rate_limit_exceeded`
**HTTP 429.** Returned when the caller has exceeded their tier or per-endpoint limit. The response includes a `Retry-After` header (seconds) and the standard `X-RateLimit-*` headers. See [rate-limiting.md](rate-limiting.md) for tier definitions.

### `insufficient_funds`
**HTTP 402.** Returned from `POST /v1/payouts` when `amount` exceeds the merchant's available balance for `source_currency`/`source_chain`. `param` is set to `"amount"`.

### `invalid_wallet_address`
**HTTP 422.** Returned when a `wallet_address`/`destination_wallet`/`source_wallet` value does not match the expected format for its `chain`:
- `solana`: base58, 32–44 characters
- `ethereum` / `polygon`: `0x` followed by 40 hex characters

This is surfaced as a `validation_error` with `param` pointing at the offending field; `invalid_wallet_address` is reserved for chain-validation failures encountered downstream of initial schema validation (e.g. during settlement processing).

### `quote_expired`
**HTTP 409.** Returned from `POST /v1/onramp/execute` or `POST /v1/offramp/execute` when `quote_id` refers to a quote whose `expires_at` is in the past. Quotes are valid for 30 seconds from creation — request a fresh quote immediately before executing.

### `unsupported_currency_pair`
**HTTP 422.** Returned from `POST /v1/onramp/quotes` or `POST /v1/offramp/quotes` when there is no exchange rate configured for the requested `source_currency`/`destination_currency` combination.

### `kyc_required`
**HTTP 403.** Returned when the end customer attempting an onramp/offramp/payout exceeds a threshold that requires identity verification. The response includes a `kyc_url` the customer can be redirected to (returned alongside the error in a `details` object in production; omitted from this scaffold).

### `payout_failed`
**HTTP 402.** Returned (or reflected via webhook as `payout.failed`) when a payout could not be delivered — e.g. invalid bank details rejected by the receiving bank. The `Payout` object's `failure_code` and `failure_message` fields contain partner-specific detail.

### `idempotency_key_conflict`
**HTTP 409.** Returned when a POST request reuses an `Idempotency-Key` from a prior request with a *different* request body. `param` is `"Idempotency-Key"`. Reusing the same key with the *same* body instead replays the original response with its original status code.

### `validation_error`
**HTTP 422.** Returned when request body or query parameters fail schema validation (missing required fields, wrong types, invalid enum values, failed `refine` checks such as wallet address format). `param` contains the dot-path of the offending field, e.g. `settlement.wallet_address`.
