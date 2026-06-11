import { randomUUID } from 'crypto';
import { ApiError } from '../types';
import type { CheckoutSession, CreateCheckoutSessionInput } from '../schemas/checkout.schema';
import { InMemoryStore } from './store';

const sessions = new InMemoryStore<CheckoutSession>();

const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Creates a new checkout session, defaulting it to `requires_payment` and
 * generating a hosted checkout URL the merchant can redirect customers to.
 */
export function createCheckoutSession(
  merchantId: string,
  input: CreateCheckoutSessionInput,
): CheckoutSession {
  const id = `cs_${randomUUID().replace(/-/g, '')}`;
  const now = new Date();
  const session: CheckoutSession = {
    id,
    object: 'checkout.session',
    status: 'requires_payment',
    amount: input.amount,
    currency: input.currency,
    settlement: input.settlement,
    customer_email: input.customer_email,
    hosted_checkout_url: `https://checkout.coinflow.cash/c/${id}`,
    success_url: input.success_url,
    cancel_url: input.cancel_url,
    metadata: input.metadata ?? {},
    created_at: now.toISOString(),
    expires_at: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
  };
  void merchantId; // sessions are scoped per-merchant in a real datastore
  return sessions.create(session);
}

/** Fetches a checkout session by id, raising `resource_not_found` if absent. */
export function getCheckoutSession(id: string): CheckoutSession {
  const session = sessions.get(id);
  if (!session) {
    throw new ApiError(404, 'resource_not_found', `No checkout session found with id ${id}`, 'id');
  }
  return session;
}

/**
 * Cancels a checkout session. Sessions that have already completed cannot
 * be canceled.
 */
export function cancelCheckoutSession(id: string): CheckoutSession {
  const session = getCheckoutSession(id);
  if (session.status === 'completed') {
    throw new ApiError(
      422,
      'validation_error',
      'A completed checkout session cannot be canceled',
      'id',
    );
  }
  return sessions.update(id, { status: 'canceled' }) as CheckoutSession;
}
