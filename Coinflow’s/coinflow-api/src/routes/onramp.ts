import { Router } from 'express';
import { onrampExecuteSchema, onrampQuoteRequestSchema } from '../schemas/ramp.schema';
import { createOnrampQuote, executeOnramp } from '../services/ramp.service';
import { executeRateLimiter, tieredRateLimiter } from '../middleware/rateLimiter';

export const onrampRouter = Router();

/**
 * POST /v1/onramp/quotes
 * Returns a time-limited quote for converting fiat into a stablecoin.
 */
onrampRouter.post('/quotes', tieredRateLimiter, (req, res) => {
  const input = onrampQuoteRequestSchema.parse(req.body);
  const quote = createOnrampQuote(input);
  res.status(201).json(quote);
});

/**
 * POST /v1/onramp/execute
 * Executes a previously issued onramp quote, charging the customer's
 * payment method and crediting the destination wallet. Subject to a
 * tighter rate limit because it moves real money.
 */
onrampRouter.post('/execute', executeRateLimiter, (req, res) => {
  const input = onrampExecuteSchema.parse(req.body);
  const order = executeOnramp(input);
  res.status(201).json(order);
});
