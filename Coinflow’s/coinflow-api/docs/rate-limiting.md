# Rate Limiting

The Coinflow API enforces per-API-key rate limits using a **token bucket**
algorithm. Limits are applied per minute and vary by account tier and by
endpoint sensitivity.

## Tiers

| Tier | Sustained rate | Burst capacity (2x) | How to get it |
|---|---|---|---|
| Sandbox (`sk_test_*`) | 10 req/min | 20 req/min | Default for all sandbox keys. |
| Standard (`sk_live_*`) | 60 req/min | 120 req/min | Default for live merchant accounts. |
| Premium (`sk_live_*`) | 300 req/min | 600 req/min | Available on enterprise plans — contact sales. |

**Burst capacity** is implemented as the token bucket's maximum size: a
client that has been idle can issue a short burst up to 2x its sustained
rate before being throttled, after which requests are limited to the
sustained rate as the bucket refills.

## Per-endpoint overrides

Some endpoints have limits that apply *regardless of tier*, because they
either move money directly or are cheap reads:

| Endpoint pattern | Limit | Rationale |
|---|---|---|
| `POST /v1/onramp/execute` | 10 req/min | Executes real fiat charges; tight limit reduces abuse/fraud surface. |
| `POST /v1/offramp/execute` | 10 req/min | Executes real wallet debits; same rationale. |
| `GET /v1/**` (all read endpoints) | 200 req/min | Reads are cheap and dashboards/polling need headroom. |

A request is rejected if it exceeds **either** the tier limit **or** the
endpoint-specific limit, whichever is hit first.

## Response headers

Every response includes:

| Header | Meaning |
|---|---|
| `X-RateLimit-Limit` | The maximum number of requests allowed in the current window. |
| `X-RateLimit-Remaining` | Requests remaining in the current window. |
| `X-RateLimit-Reset` | Unix timestamp (seconds) when the window resets. |

When a request is throttled, the response is `429 rate_limit_exceeded` and
additionally includes:

| Header | Meaning |
|---|---|
| `Retry-After` | Seconds to wait before retrying. |

## Implementation notes

- Built with [`express-rate-limit`](https://github.com/express-rate-limit/express-rate-limit), keyed by the merchant's `apiKeyId` (falling back to IP for unauthenticated requests).
- The store is [`rate-limit-redis`](https://github.com/express-rate-limit/rate-limit-redis) backed by `REDIS_URL`, so limits are enforced consistently across horizontally-scaled instances. If Redis is unreachable, the limiter falls back to an in-memory store automatically (acceptable for local development; **not** safe for multi-instance production deployments).
- See [`src/middleware/rateLimiter.ts`](../src/middleware/rateLimiter.ts) for the three configured limiters: `tieredRateLimiter`, `executeRateLimiter`, and `readRateLimiter`.

## Client best practices

1. Read `X-RateLimit-Remaining` and proactively slow down before hitting 429.
2. On `429`, respect `Retry-After` rather than retrying immediately.
3. Use exponential backoff with jitter for retries on `429` and `5xx`.
4. Batch reads where possible (e.g. use `GET /v1/payouts` list pagination instead of polling individual payout ids in a tight loop).
