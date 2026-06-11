import { z } from 'zod';
import {
  chainSchema,
  cryptoCurrencySchema,
  fiatCurrencySchema,
  walletAddressSchema,
} from './shared.schema';

/** Body for `POST /v1/onramp/quotes` (fiat -> stablecoin). */
export const onrampQuoteRequestSchema = z.object({
  source_amount: z.number().int().positive(),
  source_currency: fiatCurrencySchema,
  destination_currency: cryptoCurrencySchema,
  destination_chain: chainSchema,
});
export type OnrampQuoteRequest = z.infer<typeof onrampQuoteRequestSchema>;

/** Body for `POST /v1/offramp/quotes` (stablecoin -> fiat). */
export const offrampQuoteRequestSchema = z.object({
  source_amount: z.number().int().positive(),
  source_currency: cryptoCurrencySchema,
  source_chain: chainSchema,
  destination_currency: fiatCurrencySchema,
});
export type OfframpQuoteRequest = z.infer<typeof offrampQuoteRequestSchema>;

/** A locked-in conversion quote, valid for a short window. */
export interface Quote {
  id: string;
  object: 'quote';
  type: 'onramp' | 'offramp';
  source_amount: number;
  source_currency: string;
  destination_amount: number;
  destination_currency: string;
  exchange_rate: number;
  fee_amount: number;
  fee_currency: string;
  expires_at: string;
  created_at: string;
}

/** Body for `POST /v1/onramp/execute`. */
export const onrampExecuteSchema = z.object({
  quote_id: z.string().min(1),
  destination_wallet: walletAddressSchema,
  payment_method: z.object({
    type: z.enum(['card', 'bank_account']),
    token: z.string().min(1),
  }),
});
export type OnrampExecuteInput = z.infer<typeof onrampExecuteSchema>;

/** Body for `POST /v1/offramp/execute`. */
export const offrampExecuteSchema = z.object({
  quote_id: z.string().min(1),
  source_wallet: walletAddressSchema,
  destination: z.object({
    type: z.enum(['bank_account', 'debit_card']),
    token: z.string().min(1),
  }),
});
export type OfframpExecuteInput = z.infer<typeof offrampExecuteSchema>;

export const rampOrderStatusSchema = z.enum([
  'pending',
  'processing',
  'completed',
  'failed',
  'expired',
]);
export type RampOrderStatus = z.infer<typeof rampOrderStatusSchema>;

/** Result of executing an onramp or offramp quote. */
export interface RampOrder {
  id: string;
  object: 'onramp_order' | 'offramp_order';
  status: RampOrderStatus;
  quote_id: string;
  source_amount: number;
  source_currency: string;
  destination_amount: number;
  destination_currency: string;
  created_at: string;
  updated_at: string;
}
