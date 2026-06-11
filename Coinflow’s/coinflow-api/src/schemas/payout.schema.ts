import { z } from 'zod';
import { chainSchema, cryptoCurrencySchema, fiatCurrencySchema } from './shared.schema';

/** Bank-account destination for a payout. */
export const bankDestinationSchema = z.object({
  type: z.literal('bank_account'),
  account_holder_name: z.string().min(1),
  iban: z.string().min(1).optional(),
  account_number: z.string().min(1).optional(),
  routing_number: z.string().min(1).optional(),
  country: z.string().length(2),
});

/** Debit-card destination for a payout (push-to-card). */
export const cardDestinationSchema = z.object({
  type: z.literal('debit_card'),
  card_token: z.string().min(1),
});

export const payoutDestinationSchema = z.discriminatedUnion('type', [
  bankDestinationSchema,
  cardDestinationSchema,
]);
export type PayoutDestination = z.infer<typeof payoutDestinationSchema>;

/** Body for `POST /v1/payouts`. */
export const createPayoutSchema = z.object({
  amount: z.number().int().positive(),
  source_currency: cryptoCurrencySchema,
  source_chain: chainSchema,
  destination_currency: fiatCurrencySchema,
  destination: payoutDestinationSchema,
  metadata: z.record(z.string(), z.string()).optional(),
});
export type CreatePayoutInput = z.infer<typeof createPayoutSchema>;

export const payoutStatusSchema = z.enum([
  'pending',
  'processing',
  'completed',
  'failed',
  'returned',
]);
export type PayoutStatus = z.infer<typeof payoutStatusSchema>;

/** Representation of a payout returned to the merchant. */
export interface Payout {
  id: string;
  object: 'payout';
  status: PayoutStatus;
  amount: number;
  source_currency: z.infer<typeof cryptoCurrencySchema>;
  source_chain: z.infer<typeof chainSchema>;
  destination_currency: z.infer<typeof fiatCurrencySchema>;
  destination: PayoutDestination;
  failure_code?: string;
  failure_message?: string;
  metadata: Record<string, string>;
  created_at: string;
  updated_at: string;
}
