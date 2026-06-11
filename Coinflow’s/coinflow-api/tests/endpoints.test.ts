import request from 'supertest';
import { createApp } from '../src/app';

const app = createApp();

const SANDBOX_KEY = 'sk_test_demo123456789';

describe('GET /v1/health', () => {
  it('returns service status without authentication', async () => {
    const res = await request(app).get('/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body).toHaveProperty('latency_ms');
  });
});

describe('authentication', () => {
  it('rejects requests with no API key', async () => {
    const res = await request(app).get('/v1/payouts');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('authentication_required');
  });

  it('rejects requests with an invalid API key', async () => {
    const res = await request(app).get('/v1/payouts').set('X-API-Key', 'sk_live_doesnotexist');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('invalid_api_key');
  });
});

describe('checkout sessions', () => {
  it('creates, fetches, and cancels a checkout session', async () => {
    const createRes = await request(app)
      .post('/v1/checkout/sessions')
      .set('X-API-Key', SANDBOX_KEY)
      .send({
        amount: 5000,
        currency: 'USD',
        settlement: {
          chain: 'solana',
          currency: 'USDC',
          wallet_address: '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1',
        },
        success_url: 'https://merchant.example/success',
        cancel_url: 'https://merchant.example/cancel',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.status).toBe('requires_payment');

    const sessionId = createRes.body.id;

    const getRes = await request(app)
      .get(`/v1/checkout/sessions/${sessionId}`)
      .set('X-API-Key', SANDBOX_KEY);
    expect(getRes.status).toBe(200);
    expect(getRes.body.id).toBe(sessionId);

    const cancelRes = await request(app)
      .delete(`/v1/checkout/sessions/${sessionId}`)
      .set('X-API-Key', SANDBOX_KEY);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.status).toBe('canceled');
  });

  it('returns validation_error for an invalid wallet address', async () => {
    const res = await request(app)
      .post('/v1/checkout/sessions')
      .set('X-API-Key', SANDBOX_KEY)
      .send({
        amount: 5000,
        currency: 'USD',
        settlement: { chain: 'solana', currency: 'USDC', wallet_address: 'not-a-valid-address' },
        success_url: 'https://merchant.example/success',
        cancel_url: 'https://merchant.example/cancel',
      });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('validation_error');
  });
});

describe('payouts', () => {
  it('rejects a payout exceeding available balance with insufficient_funds', async () => {
    const res = await request(app)
      .post('/v1/payouts')
      .set('X-API-Key', SANDBOX_KEY)
      .send({
        amount: 999_999_999,
        source_currency: 'USDC',
        source_chain: 'solana',
        destination_currency: 'USD',
        destination: {
          type: 'bank_account',
          account_holder_name: 'Jane Doe',
          account_number: '000123456789',
          routing_number: '021000021',
          country: 'US',
        },
      });
    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe('insufficient_funds');
  });

  it('lists payouts with pagination envelope', async () => {
    const res = await request(app).get('/v1/payouts').set('X-API-Key', SANDBOX_KEY);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('has_more');
    expect(res.body).toHaveProperty('next_cursor');
  });
});

describe('idempotency', () => {
  it('replays the cached response for a repeated Idempotency-Key', async () => {
    const payload = {
      source_amount: 10000,
      source_currency: 'USD',
      destination_currency: 'USDC',
      destination_chain: 'solana',
    };
    const idempotencyKey = 'test-idem-key-1';

    const first = await request(app)
      .post('/v1/onramp/quotes')
      .set('X-API-Key', SANDBOX_KEY)
      .set('Idempotency-Key', idempotencyKey)
      .send(payload);
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/v1/onramp/quotes')
      .set('X-API-Key', SANDBOX_KEY)
      .set('Idempotency-Key', idempotencyKey)
      .send(payload);
    expect(second.status).toBe(201);
    expect(second.body.id).toBe(first.body.id);
  });

  it('returns idempotency_key_conflict when the same key is reused with a different body', async () => {
    const idempotencyKey = 'test-idem-key-2';
    const basePayload = {
      source_amount: 10000,
      source_currency: 'USD',
      destination_currency: 'USDC',
      destination_chain: 'solana',
    };

    await request(app)
      .post('/v1/onramp/quotes')
      .set('X-API-Key', SANDBOX_KEY)
      .set('Idempotency-Key', idempotencyKey)
      .send(basePayload);

    const conflict = await request(app)
      .post('/v1/onramp/quotes')
      .set('X-API-Key', SANDBOX_KEY)
      .set('Idempotency-Key', idempotencyKey)
      .send({ ...basePayload, source_amount: 20000 });

    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('idempotency_key_conflict');
  });
});

describe('onramp / offramp quote lifecycle', () => {
  it('creates an onramp quote and executes it', async () => {
    const quoteRes = await request(app)
      .post('/v1/onramp/quotes')
      .set('X-API-Key', SANDBOX_KEY)
      .send({
        source_amount: 10000,
        source_currency: 'USD',
        destination_currency: 'USDC',
        destination_chain: 'solana',
      });
    expect(quoteRes.status).toBe(201);

    const executeRes = await request(app)
      .post('/v1/onramp/execute')
      .set('X-API-Key', SANDBOX_KEY)
      .send({
        quote_id: quoteRes.body.id,
        destination_wallet: { chain: 'solana', address: '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1' },
        payment_method: { type: 'card', token: 'tok_visa' },
      });
    expect(executeRes.status).toBe(201);
    expect(executeRes.body.status).toBe('pending');
  });

  it('returns quote_expired for an unknown/expired quote id on offramp execute', async () => {
    const res = await request(app)
      .post('/v1/offramp/execute')
      .set('X-API-Key', SANDBOX_KEY)
      .send({
        quote_id: 'qte_doesnotexist',
        source_wallet: { chain: 'ethereum', address: '0x00000000000000000000000000000000000000aD' },
        destination: { type: 'bank_account', token: 'btok_123' },
      });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('resource_not_found');
  });
});

describe('webhooks', () => {
  it('registers, lists, and deletes a webhook endpoint', async () => {
    const createRes = await request(app)
      .post('/v1/webhooks')
      .set('X-API-Key', SANDBOX_KEY)
      .send({
        url: 'https://merchant.example/webhooks/coinflow',
        enabled_events: ['checkout.session.completed', 'payout.completed'],
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body).toHaveProperty('signing_secret');

    const listRes = await request(app).get('/v1/webhooks').set('X-API-Key', SANDBOX_KEY);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThan(0);

    const deleteRes = await request(app)
      .delete(`/v1/webhooks/${createRes.body.id}`)
      .set('X-API-Key', SANDBOX_KEY);
    expect(deleteRes.status).toBe(204);
  });
});

describe('404 handling', () => {
  it('returns a structured resource_not_found error for unknown routes', async () => {
    const res = await request(app).get('/v1/does-not-exist').set('X-API-Key', SANDBOX_KEY);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('resource_not_found');
    expect(res.body.error).toHaveProperty('request_id');
  });
});
