# Coinflow API

A simplified, production-style implementation of Coinflow's core fiat ↔
crypto payment infrastructure: **Checkout** (accept card/bank payments that
settle in USDC), **Payouts** (convert crypto balances to fiat, delivered to
a bank or debit card), and **Onramp/Offramp** (quote and execute fiat ↔
stablecoin conversions). It exposes a versioned REST API (`/v1`) with
API-key authentication, idempotent writes, cursor-based pagination,
tiered rate limiting, structured Stripe-style errors, and signed webhook
event delivery.

> This repo is a portfolio-quality scaffold: business logic is mocked with
> in-memory stores so it runs with zero external dependencies, while the
> API surface, validation, error handling, and rate limiting are wired up
> as they would be in production.

## Project layout

```
coinflow-api/
├── openapi.yaml          # OpenAPI 3.1 spec (full request/response examples)
├── docs/
│   ├── endpoints.md       # Human-readable endpoint reference
│   ├── error-codes.md     # All error codes, HTTP statuses, and fixes
│   └── rate-limiting.md   # Tiered rate limiting strategy
├── src/
│   ├── app.ts             # Express app factory + entrypoint
│   ├── routes/             # One file per resource (checkout, payouts, ...)
│   ├── middleware/          # auth, rate limiting, idempotency, error formatting
│   ├── services/            # Business logic + in-memory data stores
│   ├── schemas/             # Zod schemas (runtime validation + types)
│   └── types/               # Shared TS types (ApiError, MerchantContext, ...)
└── tests/
    └── endpoints.test.ts   # Integration tests (supertest)
```

## Quickstart

```bash
npm install
cp .env.example .env
npm run dev      # starts the API on http://localhost:3000
npm test         # runs the integration test suite
npm run build    # type-checks and compiles to dist/
```

## Authentication

Every endpoint except `GET /v1/health` requires an API key in the
`X-API-Key` header. Keys are prefixed `sk_test_` (sandbox) or `sk_live_`
(production) — the prefix is what determines whether requests touch
sandbox or live data.

```bash
curl https://api-sandbox.coinflow.cash/v1/health

curl https://api-sandbox.coinflow.cash/v1/payouts \
  -H "X-API-Key: sk_test_demo123456789"
```

That's it — no OAuth dance, no token refresh. For local development, the
demo key `sk_test_demo123456789` is pre-registered (see
[`src/middleware/auth.ts`](src/middleware/auth.ts)).

All `POST` requests accept an optional `Idempotency-Key` header. Reusing a
key with the same request body replays the original response; reusing it
with a different body returns `409 idempotency_key_conflict`. Always send
one for payout and execute calls so retries on network failure can't
double-charge or double-pay.

## Core flows

### 1. Checkout — accept a card payment, settle in USDC

```bash
curl -X POST http://localhost:3000/v1/checkout/sessions \
  -H "X-API-Key: sk_test_demo123456789" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: ck_$(uuidgen)" \
  -d '{
    "amount": 5000,
    "currency": "USD",
    "settlement": {
      "chain": "solana",
      "currency": "USDC",
      "wallet_address": "5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1"
    },
    "success_url": "https://merchant.example/success",
    "cancel_url": "https://merchant.example/cancel"
  }'
```

Redirect the customer to the returned `hosted_checkout_url`. Poll
`GET /v1/checkout/sessions/:id` or listen for `checkout.session.completed`.

### 2. Payouts — convert a crypto balance to fiat

```bash
curl -X POST http://localhost:3000/v1/payouts \
  -H "X-API-Key: sk_test_demo123456789" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: po_$(uuidgen)" \
  -d '{
    "amount": 100000,
    "source_currency": "USDC",
    "source_chain": "solana",
    "destination_currency": "USD",
    "destination": {
      "type": "bank_account",
      "account_holder_name": "Jane Doe",
      "account_number": "000123456789",
      "routing_number": "021000021",
      "country": "US"
    }
  }'
```

### 3. Onramp — quote and execute fiat → USDC

```bash
# Get a quote (valid for ~30 seconds)
QUOTE=$(curl -s -X POST http://localhost:3000/v1/onramp/quotes \
  -H "X-API-Key: sk_test_demo123456789" \
  -H "Content-Type: application/json" \
  -d '{"source_amount": 10000, "source_currency": "USD", "destination_currency": "USDC", "destination_chain": "solana"}')

QUOTE_ID=$(echo "$QUOTE" | jq -r .id)

# Execute it
curl -X POST http://localhost:3000/v1/onramp/execute \
  -H "X-API-Key: sk_test_demo123456789" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: on_$(uuidgen)" \
  -d "{
    \"quote_id\": \"$QUOTE_ID\",
    \"destination_wallet\": {\"chain\": \"solana\", \"address\": \"5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1\"},
    \"payment_method\": {\"type\": \"card\", \"token\": \"tok_visa\"}
  }"
```

### 4. Offramp — quote and execute USDC → fiat

```bash
QUOTE=$(curl -s -X POST http://localhost:3000/v1/offramp/quotes \
  -H "X-API-Key: sk_test_demo123456789" \
  -H "Content-Type: application/json" \
  -d '{"source_amount": 10000, "source_currency": "USDC", "source_chain": "solana", "destination_currency": "USD"}')

QUOTE_ID=$(echo "$QUOTE" | jq -r .id)

curl -X POST http://localhost:3000/v1/offramp/execute \
  -H "X-API-Key: sk_test_demo123456789" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: off_$(uuidgen)" \
  -d "{
    \"quote_id\": \"$QUOTE_ID\",
    \"source_wallet\": {\"chain\": \"solana\", \"address\": \"5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1\"},
    \"destination\": {\"type\": \"bank_account\", \"token\": \"btok_abc123\"}
  }"
```

### 5. Webhooks — register an endpoint to receive events

```bash
curl -X POST http://localhost:3000/v1/webhooks \
  -H "X-API-Key: sk_test_demo123456789" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://merchant.example/webhooks/coinflow",
    "enabled_events": ["checkout.session.completed", "payout.completed", "payout.failed"]
  }'
```

The response includes a one-time `signing_secret` (`whsec_...`) — store it
securely; it's required to verify deliveries.

## Webhook setup

1. Register an HTTPS endpoint via `POST /v1/webhooks` (above) and persist the
   returned `signing_secret`.
2. Every event is delivered as a `POST` with a JSON body shaped like:
   ```json
   {
     "id": "evt_1a2b3c4d5e6f",
     "object": "event",
     "type": "payout.completed",
     "created_at": "2026-06-10T12:00:00Z",
     "data": { "...": "the affected object" }
   }
   ```
3. Verify the `Coinflow-Signature` header (`t=<timestamp>,v1=<hex hmac>`)
   before trusting the payload:

   ```ts
   import { verifyWebhookSignature } from './src/services/webhooks.service';

   const isValid = verifyWebhookSignature(
     rawRequestBody,        // exact raw bytes of the request body, as a string
     req.headers['coinflow-signature'],
     endpointSigningSecret, // the whsec_... returned at registration
   );
   ```

   The signature embeds a timestamp and is rejected if older than 5 minutes,
   protecting against replay attacks. **Always compute the HMAC over the raw
   request body** — re-serializing parsed JSON can change the signature.
4. Respond `2xx` within a few seconds. Non-2xx responses are retried with
   backoff; persistent failures eventually disable the endpoint.

See [docs/endpoints.md](docs/endpoints.md#webhook-event-types) for the full
list of event types.

## Error handling best practices

- **Branch on `error.code`**, never on `error.message` (message text may
  change between releases).
- **Use `error.param`** to highlight the offending field to end users for
  `validation_error`, `insufficient_funds`, etc.
- **Respect `429` + `Retry-After`** — see
  [docs/rate-limiting.md](docs/rate-limiting.md).
- **Always send `Idempotency-Key`** on `POST /v1/payouts`,
  `POST /v1/onramp/execute`, and `POST /v1/offramp/execute` so retries are
  safe.
- **Log `request_id`** from every error response — it's the fastest way for
  support to locate a request server-side.

Full reference: [docs/error-codes.md](docs/error-codes.md).

## Documentation

- [openapi.yaml](openapi.yaml) — complete OpenAPI 3.1 spec with schemas, security, and per-endpoint examples
- [docs/endpoints.md](docs/endpoints.md) — human-readable endpoint reference
- [docs/error-codes.md](docs/error-codes.md) — every error code, HTTP status, and how to resolve it
- [docs/rate-limiting.md](docs/rate-limiting.md) — tiered rate limiting strategy and response headers
