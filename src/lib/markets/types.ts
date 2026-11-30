import { z } from "zod";

/**
 * Twelve Data REST shapes (https://twelvedata.com/docs). Numbers arrive as strings
 * ("close": "148.85001"), so every numeric field is coerced and validated here, at the
 * boundary. A response that does not match is treated as an error, never as data.
 */

const numeric = z.coerce.number().refine(Number.isFinite, "Número no válido");
const optionalNumeric = z.preprocess((v) => (v === null || v === undefined || v === "" ? undefined : v), numeric.optional());

export const TdErrorSchema = z.object({
  code: z.coerce.number(),
  message: z.string(),
  status: z.literal("error"),
});
export type TdError = z.infer<typeof TdErrorSchema>;

export const TdQuoteSchema = z.object({
  symbol: z.string(),
  name: z.string().optional().default(""),
  exchange: z.string().optional().default(""),
  mic_code: z.string().optional(),
  /** Absent for crypto pairs: the currency is the quote side of the symbol (BTC/USD → USD). */
  currency: z.string().optional(),
  datetime: z.string(),
  /** Unix seconds of the bar the quote belongs to. */
  timestamp: z.coerce.number(),
  /** Unix seconds of the last quote received by the provider. */
  last_quote_at: z.coerce.number().optional(),
  open: optionalNumeric,
  high: optionalNumeric,
  low: optionalNumeric,
  close: numeric,
  previous_close: optionalNumeric,
  change: optionalNumeric,
  percent_change: optionalNumeric,
  is_market_open: z.boolean(),
  fifty_two_week: z
    .object({ low: optionalNumeric, high: optionalNumeric })
    .optional(),
});
export type TdQuote = z.infer<typeof TdQuoteSchema>;

export const TdSeriesSchema = z.object({
  meta: z.object({
    symbol: z.string(),
    interval: z.string(),
    currency: z.string().optional(),
    exchange_timezone: z.string().optional(),
    exchange: z.string().optional(),
    type: z.string().optional(),
  }),
  values: z.array(z.object({ datetime: z.string(), close: numeric })),
  status: z.literal("ok"),
});
export type TdSeries = z.infer<typeof TdSeriesSchema>;

export const TdSearchSchema = z.object({
  data: z.array(
    z.object({
      symbol: z.string(),
      instrument_name: z.string(),
      exchange: z.string(),
      mic_code: z.string().optional(),
      instrument_type: z.string(),
      country: z.string().optional().default(""),
      currency: z.string().optional().default(""),
      access: z.object({ plan: z.string().optional() }).optional(),
    }),
  ),
  status: z.literal("ok"),
});

/* ---------------------------------------------------------------------------
   App-level shapes sent from our API routes to the browser.
   --------------------------------------------------------------------------- */

export type MarketErrorKind =
  | "not_configured"
  | "invalid_key"
  | "plan_required"
  | "not_found"
  | "rate_limited_minute"
  | "rate_limited_day"
  | "bad_request"
  | "upstream";

export interface MarketErrorInfo {
  readonly kind: MarketErrorKind;
  readonly message: string;
  /** Seconds after which retrying makes sense (rate limits). */
  readonly retryAfter?: number;
}

export interface AssetQuote {
  readonly symbol: string;
  readonly name: string;
  readonly exchange: string;
  readonly currency: string;
  readonly price: number;
  readonly change: number | null;
  /** Percent, e.g. -0.95 for −0,95 %. */
  readonly changePct: number | null;
  readonly previousClose: number | null;
  readonly open: number | null;
  readonly high: number | null;
  readonly low: number | null;
  readonly isMarketOpen: boolean;
  /** Epoch ms of the provider's last quote (falls back to the bar time). */
  readonly quotedAt: number;
  /** Date of the session the quote belongs to ("YYYY-MM-DD"). */
  readonly sessionDate: string;
  readonly week52Low: number | null;
  readonly week52High: number | null;
  /** When our server fetched it from the provider (epoch ms). */
  readonly fetchedAt: number;
}

export interface PricePoint {
  /** Epoch ms (UTC). */
  readonly t: number;
  readonly c: number;
}

export interface AssetSummary {
  /** Percent change of the latest close vs ~1 week / ~1 month earlier. */
  readonly weekChangePct: number | null;
  readonly monthChangePct: number | null;
  /** Last ~month of daily closes, for card sparklines. */
  readonly spark: readonly PricePoint[];
  readonly fetchedAt: number;
}

export interface AssetFeedEntry {
  readonly quote: AssetQuote | null;
  readonly summary: AssetSummary | null;
  readonly error: MarketErrorInfo | null;
}

export interface MarketsOverview {
  readonly assets: Readonly<Record<string, AssetFeedEntry>>;
  /** Set when the provider refused calls in this round (limits); the client backs off. */
  readonly limit: MarketErrorInfo | null;
  readonly generatedAt: number;
}

export interface SeriesResponse {
  readonly symbol: string;
  readonly range: string;
  readonly points: readonly PricePoint[];
  readonly currency: string;
  readonly fetchedAt: number;
}

export interface SearchResult {
  readonly symbol: string;
  readonly name: string;
  readonly exchange: string;
  readonly type: string;
  readonly country: string;
  readonly currency: string;
  /** Lowest plan that includes the symbol, when the provider reports it. */
  readonly plan: string | null;
}
