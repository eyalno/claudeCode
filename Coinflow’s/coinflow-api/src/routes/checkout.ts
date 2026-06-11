import { Router } from 'express';
import { createCheckoutSessionSchema } from '../schemas/checkout.schema';
import { cancelCheckoutSession, createCheckoutSession, getCheckoutSession } from '../services/checkout.service';
import { readRateLimiter, tieredRateLimiter } from '../middleware/rateLimiter';

export const checkoutRouter = Router();

/**
 * POST /v1/checkout/sessions
 * Creates a hosted checkout session that accepts a card or bank payment and
 * settles to the merchant's stablecoin wallet on completion.
 */
checkoutRouter.post('/sessions', tieredRateLimiter, (req, res) => {
  const input = createCheckoutSessionSchema.parse(req.body);
  const session = createCheckoutSession(req.merchant!.merchantId, input);
  res.status(201).json(session);
});

/**
 * GET /v1/checkout/sessions/:id
 * Returns the current status of a checkout session.
 */
checkoutRouter.get('/sessions/:id', readRateLimiter, (req, res) => {
  const session = getCheckoutSession(req.params.id);
  res.status(200).json(session);
});

/**
 * DELETE /v1/checkout/sessions/:id
 * Cancels a checkout session that has not yet completed.
 */
checkoutRouter.delete('/sessions/:id', tieredRateLimiter, (req, res) => {
  const session = cancelCheckoutSession(req.params.id);
  res.status(200).json(session);
});
