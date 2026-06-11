# Endpoint Reference

Base URL: `https://api.coinflow.cash` (sandbox: `https://api-sandbox.coinflow.cash`)

All endpoints except `GET /v1/health` require an `X-API-Key` header. All
`POST` endpoints accept an optional `Idempotency-Key` header. See the
[README](../README.md#authentication) for authentication setup and
[error-codes.md](error-codes.md) for the error format.

---

## Checkout

### `POST /v1/checkout/sessions`
Creates a hosted checkout session. The customer pays by card or bank
transfer; on completion, funds settle to the merchant's stablecoin wallet.

**Request body**

| Field | Type | Required | Notes |
|---|---|---|---|
| `amount` | integer | yes | Minor units (cents) of `currency`. |
| `currency` | string | yes | ISO 4217 fiat code, e.g. `USD`. |
| `settlement.chain` | string | yes | `solana` \| `ethereum` \| `polygon`. |
| `settlement.currency` | string | yes | Must be `USDC`. |
| `settlement.wallet_address` | string | yes | Validated against `settlement.chain`. |
| `customer_email` | string | no | |
| `success_url` | string (URL) | yes | Redirect on completion. |
| `cancel_url` | string (URL) | yes | Redirect on cancellation. |
| `metadata` | object<string,string> | no | |

**Response `201`** — a `checkout.session` object with `status: "requires_payment"` and `hosted_checkout_url`.

### `GET /v1/checkout/sessions/:id`
Returns the current `checkout.session` object, including its `status`
(`requires_payment`, `processing`, `completed`, `expired`, `canceled`).

### `DELETE /v1/checkout/sessions/:id`
Cancels a session that hasn't completed yet. Returns the updated session
with `status: "canceled"`. Returns `422 validation_error` if the session is
already `completed`.

---

## Payouts

### `POST /v1/payouts`
Initiates a crypto → fiat payout to a bank account or debit card.

**Request body**

| Field | Type | Required | Notes |
|---|---|---|---|
| `amount` | integer | yes | Minor units of `source_currency`, must be > 0. |
| `source_currency` | string | yes | `USDC` \| `EUROE`. |
| `source_chain` | string | yes | `solana` \| `ethereum` \| `polygon`. |
| `destination_currency` | string | yes | ISO 4217 fiat code. |
| `destination` | object | yes | `{ type: "bank_account", ... }` or `{ type: "debit_card", card_token }`. |
| `metadata` | object<string,string> | no | |

**Response `201`** — a `payout` object with `status: "pending"` (or `"processing"` for amounts above the auto-approval threshold). Returns `402 insufficient_funds` if the merchant's balance can't cover `amount`.

### `GET /v1/payouts/:id`
Returns a single `payout` object.

### `GET /v1/payouts`
Lists payouts, newest first.

**Query params:** `limit` (1–100, default 20), `cursor` (opaque, from `next_cursor`).

**Response `200`**
```json
{ "data": [ /* payout objects */ ], "has_more": true, "next_cursor": "po_..." }
```

---

## Onramp (fiat → crypto)

### `POST /v1/onramp/quotes`
Returns a 30-second quote for converting fiat to a stablecoin.

**Request body:** `source_amount` (integer, minor units), `source_currency` (fiat), `destination_currency` (`USDC`/`EUROE`), `destination_chain`.

**Response `201`** — a `quote` object: `source_amount`, `destination_amount`, `exchange_rate`, `fee_amount`, `fee_currency`, `expires_at`.

### `POST /v1/onramp/execute`
Executes a quote, charging the customer's payment method and crediting
`destination_wallet`. **Rate limited to 10 req/min regardless of tier.**

**Request body:** `quote_id`, `destination_wallet: { chain, address }`, `payment_method: { type: "card" | "bank_account", token }`.

**Response `201`** — an `onramp_order` object with `status: "pending"`. Returns `409 quote_expired` if the quote has expired, `404 resource_not_found` if `quote_id` is unknown.

---

## Offramp (crypto → fiat)

### `POST /v1/offramp/quotes`
Returns a 30-second quote for converting a stablecoin to fiat.

**Request body:** `source_amount` (integer, minor units of stablecoin), `source_currency` (`USDC`/`EUROE`), `source_chain`, `destination_currency` (fiat).

**Response `201`** — a `quote` object, same shape as onramp.

### `POST /v1/offramp/execute`
Executes a quote, debiting `source_wallet` and initiating fiat delivery to
`destination`. **Rate limited to 10 req/min regardless of tier.**

**Request body:** `quote_id`, `source_wallet: { chain, address }`, `destination: { type: "bank_account" | "debit_card", token }`.

**Response `201`** — an `offramp_order` object with `status: "pending"`.

---

## Webhooks

### `POST /v1/webhooks`
Registers a webhook endpoint. Returns the endpoint object **including
`signing_secret`** — store this immediately, it is not retrievable later.

**Request body:** `url` (HTTPS), `enabled_events` (array, see [event types](#webhook-event-types)), `description` (optional).

### `GET /v1/webhooks`
Lists all registered webhook endpoints (without signing secrets).

### `DELETE /v1/webhooks/:id`
Removes a webhook endpoint. Returns `204 No Content`.

### Webhook event types

| Event | Fired when |
|---|---|
| `checkout.session.completed` | A checkout session's payment settles. |
| `checkout.session.expired` | A checkout session passes `expires_at` unpaid. |
| `payout.initiated` | A payout moves from `pending` to `processing`. |
| `payout.completed` | A payout is delivered to its destination. |
| `payout.failed` | A payout is rejected by the banking partner. |
| `onramp.quote.expired` | An onramp quote expires unused. |
| `onramp.completed` | An onramp order finishes crediting the destination wallet. |
| `offramp.completed` | An offramp order finishes delivering fiat. |

Every event is delivered as:

```json
{
  "id": "evt_1a2b3c4d5e6f",
  "object": "event",
  "type": "payout.completed",
  "created_at": "2026-06-10T12:00:00Z",
  "data": { /* the affected object, e.g. a Payout */ }
}
```

Verify the `Coinflow-Signature` header as described in the
[README's webhook setup guide](../README.md#webhook-setup).

---

## Health

### `GET /v1/health`
Unauthenticated. Returns service status and event-loop latency:

```json
{ "status": "ok", "version": "1.0.0", "latency_ms": 0.42, "timestamp": "2026-06-10T12:00:00Z" }
```
