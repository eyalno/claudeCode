import { z } from 'zod';
import { chainSchema, fiatCurrencySchema, isValidWalletAddress, moneySchema } from './shared.schema';

/** Settlement preferences for funds collected during checkout. */
export const settlementSchema = z
  .object({
    chain: chainSchema,
    /** Stablecoin the merchant is settled in. Currently USDC only. */
    currency: z.literal('USDC'),
    wallet_address: z.string().min(1),
  })
  .refine((val) => isValidWalletAddress(val.wallet_address, val.chain), {
    message: 'Wallet address is not valid for the specified chain',
    path: ['wallet_address'],
  });

/** Body for `POST /v1/checkout/sessions`. */
export const createCheckoutSessionSchema = z.object({
  amount: moneySchema.shape.amount,
  currency: fiatCurrencySchema,
  settlement: settlementSchema,
  customer_email: z.string().email().optional(),
  success_url: z.string().url(),
  cancel_url: z.string().url(),
  metadata: z.record(z.string(), z.string()).optional(),
});
export type CreateCheckoutSessionInput = z.infer<typeof createCheckoutSessionSchema>;

export const checkoutSessionStatusSchema = z.enum([
  'requires_payment',
  'processing',
  'completed',
  'expired',
  'canceled',
]);
export type CheckoutSessionStatus = z.infer<typeof checkoutSessionStatusSchema>;

/** Representation of a checkout session returned to the merchant. */
export interface CheckoutSession {
  id: string;
  object: 'checkout.session';
  status: CheckoutSessionStatus;
  amount: number;
  currency: z.infer<typeof fiatCurrencySchema>;
  settlement: z.infer<typeof settlementSchema>;
  customer_email?: string;
  hosted_checkout_url: string;
  success_url: string;
  cancel_url: string;
  metadata: Record<string, string>;
  created_at: string;
  expires_at: string;
}
