import { createHmac, randomUUID } from 'crypto';
import { ApiError } from '../types';
import type { RegisterWebhookInput, WebhookEndpoint, WebhookEvent } from '../schemas/webhook.schema';
import { InMemoryStore } from './store';

const endpoints = new InMemoryStore<WebhookEndpoint & { signingSecret: string }>();

/** Registers a new webhook endpoint and generates its HMAC signing secret. */
export function registerWebhook(merchantId: string, input: RegisterWebhookInput): WebhookEndpoint & { signing_secret: string } {
  void merchantId;
  const id = `we_${randomUUID().replace(/-/g, '')}`;
  const signingSecret = `whsec_${randomUUID().replace(/-/g, '')}`;
  const endpoint = endpoints.create({
    id,
    object: 'webhook_endpoint',
    url: input.url,
    enabled_events: input.enabled_events,
    description: input.description,
    status: 'enabled',
    created_at: new Date().toISOString(),
    signingSecret,
  });
  const { signingSecret: _omit, ...rest } = endpoint;
  return { ...rest, signing_secret: signingSecret };
}

/** Lists all webhook endpoints registered by a merchant. */
export function listWebhooks(merchantId: string): WebhookEndpoint[] {
  void merchantId;
  return endpoints.list({ limit: 100 }).items.map(({ signingSecret: _omit, ...rest }) => rest);
}

/** Removes a webhook endpoint. */
export function deleteWebhook(id: string): void {
  const existing = endpoints.get(id);
  if (!existing) {
    throw new ApiError(404, 'resource_not_found', `No webhook endpoint found with id ${id}`, 'id');
  }
  endpoints.delete(id);
}

/**
 * Computes the `Coinflow-Signature` header value for a webhook payload, in
 * the form `t=<timestamp>,v1=<hex hmac>`. Merchants verify this using their
 * endpoint's `signing_secret`.
 */
export function signWebhookPayload(payload: WebhookEvent, secret: string, timestamp: number = Date.now()): string {
  const signedPayload = `${timestamp}.${JSON.stringify(payload)}`;
  const signature = createHmac('sha256', secret).update(signedPayload).digest('hex');
  return `t=${timestamp},v1=${signature}`;
}

/**
 * Verifies an inbound webhook signature against the expected secret.
 * Used by merchants (and by tests) to confirm a payload genuinely
 * originated from Coinflow and was not tampered with in transit.
 */
export function verifyWebhookSignature(rawBody: string, signatureHeader: string, secret: string, toleranceMs = 5 * 60 * 1000): boolean {
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((part) => part.split('=') as [string, string]),
  );
  const timestamp = Number(parts.t);
  const expectedSignature = parts.v1;
  if (!timestamp || !expectedSignature) return false;

  if (Math.abs(Date.now() - timestamp) > toleranceMs) return false;

  const signedPayload = `${timestamp}.${rawBody}`;
  const computed = createHmac('sha256', secret).update(signedPayload).digest('hex');
  return computed === expectedSignature;
}
