import 'dotenv/config';
import express, { type Express } from 'express';
import { apiKeyAuth } from './middleware/auth';
import { attachRequestId, errorHandler, notFoundHandler } from './middleware/errorHandler';
import { idempotencyKey } from './middleware/idempotency';
import { readRateLimiter } from './middleware/rateLimiter';
import { checkoutRouter } from './routes/checkout';
import { offrampRouter } from './routes/offramp';
import { onrampRouter } from './routes/onramp';
import { payoutsRouter } from './routes/payouts';
import { webhooksRouter } from './routes/webhooks';

/**
 * Builds and configures the Coinflow API Express application. Exported as a
 * factory (rather than a started server) so tests can mount it with
 * supertest without binding a port.
 */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(attachRequestId);
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    }),
  );

  /**
   * GET /v1/health
   * Unauthenticated liveness/readiness probe. Reports service status and
   * measured event-loop latency.
   */
  app.get('/v1/health', readRateLimiter, (_req, res) => {
    const start = process.hrtime.bigint();
    setImmediate(() => {
      const latencyMs = Number(process.hrtime.bigint() - start) / 1e6;
      res.status(200).json({
        status: 'ok',
        version: '1.0.0',
        latency_ms: Math.round(latencyMs * 100) / 100,
        timestamp: new Date().toISOString(),
      });
    });
  });

  // All routes below require API key authentication and support
  // Idempotency-Key replay protection on POST requests.
  app.use(apiKeyAuth, idempotencyKey);

  app.use('/v1/checkout', checkoutRouter);
  app.use('/v1/payouts', payoutsRouter);
  app.use('/v1/onramp', onrampRouter);
  app.use('/v1/offramp', offrampRouter);
  app.use('/v1/webhooks', webhooksRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3000);
  const app = createApp();
  app.listen(port, () => {
    console.log(`Coinflow API listening on port ${port}`);
  });
}
