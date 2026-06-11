import { Router } from 'express';
import { registerWebhookSchema } from '../schemas/webhook.schema';
import { deleteWebhook, listWebhooks, registerWebhook } from '../services/webhooks.service';
import { readRateLimiter, tieredRateLimiter } from '../middleware/rateLimiter';

export const webhooksRouter = Router();

/**
 * POST /v1/webhooks
 * Registers a new webhook endpoint and returns its one-time signing secret.
 */
webhooksRouter.post('/', tieredRateLimiter, (req, res) => {
  const input = registerWebhookSchema.parse(req.body);
  const endpoint = registerWebhook(req.merchant!.merchantId, input);
  res.status(201).json(endpoint);
});

/**
 * GET /v1/webhooks
 * Lists all webhook endpoints registered by the authenticated merchant.
 */
webhooksRouter.get('/', readRateLimiter, (req, res) => {
  const endpoints = listWebhooks(req.merchant!.merchantId);
  res.status(200).json({ data: endpoints, has_more: false, next_cursor: null });
});

/**
 * DELETE /v1/webhooks/:id
 * Removes a webhook endpoint. Coinflow stops delivering events to it
 * immediately.
 */
webhooksRouter.delete('/:id', tieredRateLimiter, (req, res) => {
  deleteWebhook(req.params.id);
  res.status(204).send();
});
