import { randomUUID } from 'crypto';
import { ApiError } from '../types';
import type {
  OfframpExecuteInput,
  OfframpQuoteRequest,
  OnrampExecuteInput,
  OnrampQuoteRequest,
  Quote,
  RampOrder,
} from '../schemas/ramp.schema';
import { InMemoryStore } from './store';

const quotes = new InMemoryStore<Quote>();
const orders = new InMemoryStore<RampOrder>();

const QUOTE_TTL_MS = 30 * 1000; // 30 seconds, typical for FX quotes
const FEE_BPS = 50; // 0.50% platform fee

/** Currency pairs the platform currently supports for onramp/offramp. */
const SUPPORTED_FIAT = new Set(['USD', 'EUR']);

/** Mocked FX rates, fiat -> stablecoin (1 unit of fiat -> N units of stablecoin). */
const FX_RATES: Record<string, number> = {
  USD_USDC: 1.0,
  EUR_EUROE: 1.0,
};

function getRate(fiat: string, crypto: string): number {
  const key = `${fiat}_${crypto}`;
  const rate = FX_RATES[key];
  if (!rate) {
    throw new ApiError(
      422,
      'unsupported_currency_pair',
      `No conversion rate available for ${fiat} <-> ${crypto}`,
    );
  }
  return rate;
}

function assertSupportedFiat(currency: string): void {
  if (!SUPPORTED_FIAT.has(currency)) {
    throw new ApiError(422, 'unsupported_currency_pair', `${currency} is not a supported fiat currency`);
  }
}

/** Creates a fiat -> stablecoin quote, valid for `QUOTE_TTL_MS`. */
export function createOnrampQuote(input: OnrampQuoteRequest): Quote {
  assertSupportedFiat(input.source_currency);
  const rate = getRate(input.source_currency, input.destination_currency);
  const feeAmount = Math.round((input.source_amount * FEE_BPS) / 10_000);
  const destinationAmount = Math.round((input.source_amount - feeAmount) * rate);

  return buildQuote('onramp', input.source_amount, input.source_currency, destinationAmount, input.destination_currency, rate, feeAmount, input.source_currency);
}

/** Creates a stablecoin -> fiat quote, valid for `QUOTE_TTL_MS`. */
export function createOfframpQuote(input: OfframpQuoteRequest): Quote {
  assertSupportedFiat(input.destination_currency);
  const inverseRate = getRate(input.destination_currency, input.source_currency);
  const rate = 1 / inverseRate;
  const feeAmount = Math.round((input.source_amount * FEE_BPS) / 10_000);
  const destinationAmount = Math.round((input.source_amount - feeAmount) * rate);

  return buildQuote('offramp', input.source_amount, input.source_currency, destinationAmount, input.destination_currency, rate, feeAmount, input.source_currency);
}

function buildQuote(
  type: 'onramp' | 'offramp',
  sourceAmount: number,
  sourceCurrency: string,
  destinationAmount: number,
  destinationCurrency: string,
  rate: number,
  feeAmount: number,
  feeCurrency: string,
): Quote {
  const now = new Date();
  const quote: Quote = {
    id: `qte_${randomUUID().replace(/-/g, '')}`,
    object: 'quote',
    type,
    source_amount: sourceAmount,
    source_currency: sourceCurrency,
    destination_amount: destinationAmount,
    destination_currency: destinationCurrency,
    exchange_rate: rate,
    fee_amount: feeAmount,
    fee_currency: feeCurrency,
    expires_at: new Date(now.getTime() + QUOTE_TTL_MS).toISOString(),
    created_at: now.toISOString(),
  };
  return quotes.create(quote);
}

/** Looks up a quote by id and verifies it has not expired. */
function getValidQuote(quoteId: string, expectedType: 'onramp' | 'offramp'): Quote {
  const quote = quotes.get(quoteId);
  if (!quote || quote.type !== expectedType) {
    throw new ApiError(404, 'resource_not_found', `No ${expectedType} quote found with id ${quoteId}`, 'quote_id');
  }
  if (new Date(quote.expires_at).getTime() < Date.now()) {
    throw new ApiError(409, 'quote_expired', `Quote ${quoteId} has expired and must be re-requested`, 'quote_id');
  }
  return quote;
}

/** Executes a previously issued onramp quote, debiting the customer's payment method. */
export function executeOnramp(input: OnrampExecuteInput): RampOrder {
  const quote = getValidQuote(input.quote_id, 'onramp');
  return createOrder('onramp_order', quote);
}

/** Executes a previously issued offramp quote, debiting the customer's wallet. */
export function executeOfframp(input: OfframpExecuteInput): RampOrder {
  const quote = getValidQuote(input.quote_id, 'offramp');
  return createOrder('offramp_order', quote);
}

function createOrder(object: 'onramp_order' | 'offramp_order', quote: Quote): RampOrder {
  const now = new Date().toISOString();
  const order: RampOrder = {
    id: `ord_${randomUUID().replace(/-/g, '')}`,
    object,
    status: 'pending',
    quote_id: quote.id,
    source_amount: quote.source_amount,
    source_currency: quote.source_currency,
    destination_amount: quote.destination_amount,
    destination_currency: quote.destination_currency,
    created_at: now,
    updated_at: now,
  };
  return orders.create(order);
}
