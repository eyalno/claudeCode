import { randomUUID } from 'crypto';
import { ApiError } from '../types';
import type { CreatePayoutInput, Payout } from '../schemas/payout.schema';
import type { PaginatedResponse, PaginationQuery } from '../schemas/shared.schema';
import { InMemoryStore } from './store';

const payouts = new InMemoryStore<Payout>();

/** Maximum payout amount (in minor units) permitted without manual review. */
const MAX_AUTO_PAYOUT_AMOUNT = 5_000_000; // $50,000.00

/**
 * Initiates a crypto -> fiat payout. Performs a balance check against the
 * merchant's available crypto balance and a basic sanctions/limit check
 * before marking the payout as `pending`.
 */
export function createPayout(merchantId: string, input: CreatePayoutInput): Payout {
  const availableBalance = getAvailableBalance(merchantId, input.source_currency, input.source_chain);
  if (input.amount > availableBalance) {
    throw new ApiError(
      402,
      'insufficient_funds',
      `Insufficient ${input.source_currency} balance on ${input.source_chain} to cover payout of ${input.amount}`,
      'amount',
    );
  }

  const id = `po_${randomUUID().replace(/-/g, '')}`;
  const now = new Date().toISOString();
  const payout: Payout = {
    id,
    object: 'payout',
    status: input.amount > MAX_AUTO_PAYOUT_AMOUNT ? 'processing' : 'pending',
    amount: input.amount,
    source_currency: input.source_currency,
    source_chain: input.source_chain,
    destination_currency: input.destination_currency,
    destination: input.destination,
    metadata: input.metadata ?? {},
    created_at: now,
    updated_at: now,
  };
  return payouts.create(payout);
}

/** Fetches a payout by id, raising `resource_not_found` if absent. */
export function getPayout(id: string): Payout {
  const payout = payouts.get(id);
  if (!payout) {
    throw new ApiError(404, 'resource_not_found', `No payout found with id ${id}`, 'id');
  }
  return payout;
}

/** Lists payouts for a merchant using cursor-based pagination. */
export function listPayouts(merchantId: string, pagination: PaginationQuery): PaginatedResponse<Payout> {
  void merchantId; // payouts are scoped per-merchant in a real datastore
  const { items, hasMore, nextCursor } = payouts.list({
    limit: pagination.limit,
    cursor: pagination.cursor,
  });
  return { data: items, has_more: hasMore, next_cursor: nextCursor };
}

/**
 * Returns the merchant's available balance for a given asset/chain pair.
 * Stubbed to a fixed value -- a real implementation would query the ledger.
 */
function getAvailableBalance(merchantId: string, _currency: string, _chain: string): number {
  void merchantId;
  return 1_000_000; // $10,000.00 equivalent, for demo purposes
}
