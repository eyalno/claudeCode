import { Router } from 'express';
import { offrampExecuteSchema, offrampQuoteRequestSchema } from '../schemas/ramp.schema';
import { createOfframpQuote, executeOfframp } from '../services/ramp.service';
import { executeRateLimiter, tieredRateLimiter } from '../middleware/rateLimiter';

export const offrampRouter = Router();

/**
 * POST /v1/offramp/quotes
 * Returns a time-limited quote for converting a stablecoin into fiat.
 */
offrampRouter.post('/quotes', tieredRateLimiter, (req, res) => {
  const input = offrampQuoteRequestSchema.parse(req.body);
  const quote = createOfframpQuote(input);
  res.status(201).json(quote);
});

/**
 * POST /v1/offramp/execute
 * Executes a previously issued offramp quote, debiting the source wallet
 * and initiating fiat delivery. Subject to a tighter rate limit because it
 * moves real money.
 */
offrampRouter.post('/execute', executeRateLimiter, (req, res) => {
  const input = offrampExecuteSchema.parse(req.body);
  const order = executeOfframp(input);
  res.status(201).json(order);
});
