import { z } from 'zod';

/** Event types Coinflow delivers to registered webhook endpoints. */
export const webhookEventTypeSchema = z.enum([
  'checkout.session.completed',
  'checkout.session.expired',
  'payout.initiated',
  'payout.completed',
  'payout.failed',
  'onramp.quote.expired',
  'onramp.completed',
  'offramp.completed',
]);
export type WebhookEventType = z.infer<typeof webhookEventTypeSchema>;

/** Body for `POST /v1/webhooks`. */
export const registerWebhookSchema = z.object({
  url: z.string().url(),
  enabled_events: z.array(webhookEventTypeSchema).min(1),
  description: z.string().max(200).optional(),
});
export type RegisterWebhookInput = z.infer<typeof registerWebhookSchema>;

/** A registered webhook endpoint. The signing secret is only returned once, on creation. */
export interface WebhookEndpoint {
  id: string;
  object: 'webhook_endpoint';
  url: string;
  enabled_events: WebhookEventType[];
  description?: string;
  status: 'enabled' | 'disabled';
  created_at: string;
}

/** Envelope delivered to merchant webhook URLs for every event. */
export interface WebhookEvent<T = Record<string, unknown>> {
  id: string;
  object: 'event';
  type: WebhookEventType;
  created_at: string;
  data: T;
}
