import { Router } from 'express';
import { createPayoutSchema } from '../schemas/payout.schema';
import { paginationQuerySchema } from '../schemas/shared.schema';
import { createPayout, getPayout, listPayouts } from '../services/payouts.service';
import { readRateLimiter, tieredRateLimiter } from '../middleware/rateLimiter';

export const payoutsRouter = Router();

/**
 * POST /v1/payouts
 * Initiates a crypto -> fiat payout to a bank account or debit card.
 */
payoutsRouter.post('/', tieredRateLimiter, (req, res) => {
  const input = createPayoutSchema.parse(req.body);
  const payout = createPayout(req.merchant!.merchantId, input);
  res.status(201).json(payout);
});

/**
 * GET /v1/payouts
 * Lists payouts for the authenticated merchant, paginated by cursor.
 */
payoutsRouter.get('/', readRateLimiter, (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const result = listPayouts(req.merchant!.merchantId, pagination);
  res.status(200).json(result);
});

/**
 * GET /v1/payouts/:id
 * Returns the current status of a payout.
 */
payoutsRouter.get('/:id', readRateLimiter, (req, res) => {
  const payout = getPayout(req.params.id);
  res.status(200).json(payout);
});
