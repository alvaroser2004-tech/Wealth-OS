import { isCryptoSymbol } from "./catalog";
import type { AssetQuote, AssetSummary, MarketErrorInfo, MarketErrorKind, PricePoint, TdQuote, TdSeries } from "./types";

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const PERCENT = 100;
const DAYS_IN_WEEK = 7;
const SECONDS_PER_MINUTE = 60;
const ONE_HOUR_SECONDS = 3600;

export const PERIODS = ["1D", "1W", "1M", "3M", "6M", "1Y", "ALL"] as const;
export type Period = (typeof PERIODS)[number];

/** Which provider series answers each period. Daily/weekly series are shared by several periods. */
export type SeriesSource = "intraday-day" | "intraday-week" | "daily" | "weekly";
export const PERIOD_SOURCE: Record<Period, SeriesSource> = {
  "1D": "intraday-day",
  "1W": "intraday-week",
  "1M": "daily",
  "3M": "daily",
  "6M": "daily",
  "1Y": "daily",
  ALL: "weekly",
};

/** Calendar months covered by the daily-series periods. */
const QUARTER_MONTHS = 3;
const HALF_YEAR_MONTHS = 6;
const YEAR_MONTHS = 12;
const PERIOD_MONTHS: Partial<Record<Period, number>> = { "1M": 1, "3M": QUARTER_MONTHS, "6M": HALF_YEAR_MONTHS, "1Y": YEAR_MONTHS };

interface SourceRequest {
  readonly interval: string;
  readonly outputsize: number;
}

/**
 * Provider request per source. Each costs 1 credit whatever `outputsize` is, so sizes are
 * chosen to cover the period in one call: a US session is ~78 five-minute bars, crypto
 * trades 24/7 (96 quarter-hours a day, 168 hours a week), a year is ≤ 366 daily closes.
 */
const SESSION_BARS = 100; // ≥ 78 five-minute bars (US session) or 96 quarter-hours (crypto day)
const STOCK_WEEK_HOURS = 50; // ≥ 5 sessions × 7 hourly bars
const CRYPTO_WEEK_HOURS = 170; // ≥ 7 × 24 hourly bars
const DAILY_BARS = 400; // ≥ one year of daily closes, crypto included
const MAX_BARS = 5000; // provider maximum; weekly bars since inception
const STOCK_SOURCES: Record<SeriesSource, SourceRequest> = {
  "intraday-day": { interval: "5min", outputsize: SESSION_BARS },
  "intraday-week": { interval: "1h", outputsize: STOCK_WEEK_HOURS },
  daily: { interval: "1day", outputsize: DAILY_BARS },
  weekly: { interval: "1week", outputsize: MAX_BARS },
};
const CRYPTO_SOURCES: Record<SeriesSource, SourceRequest> = {
  "intraday-day": { interval: "15min", outputsize: SESSION_BARS },
  "intraday-week": { interval: "1h", outputsize: CRYPTO_WEEK_HOURS },
  daily: { interval: "1day", outputsize: DAILY_BARS },
  weekly: { interval: "1week", outputsize: MAX_BARS },
};

export const sourceRequest = (symbol: string, source: SeriesSource): SourceRequest =>
  (isCryptoSymbol(symbol) ? CRYPTO_SOURCES : STOCK_SOURCES)[source];

/* ---------------------------------------------------------------------------
   Provider → app conversion
   --------------------------------------------------------------------------- */

const nullable = (n: number | undefined): number | null => (n === undefined ? null : n);

/** Crypto quotes carry no `currency`: it is the quote side of the pair (BTC/USD → USD). */
export const currencyOf = (symbol: string, currency: string | undefined): string =>
  currency || symbol.split("/")[1] || "USD";

export function toAssetQuote(q: TdQuote, fetchedAt: number): AssetQuote {
  return {
    symbol: q.symbol,
    name: q.name,
    exchange: q.exchange,
    currency: currencyOf(q.symbol, q.currency),
    price: q.close,
    change: nullable(q.change),
    changePct: nullable(q.percent_change),
    previousClose: nullable(q.previous_close),
    open: nullable(q.open),
    high: nullable(q.high),
    low: nullable(q.low),
    isMarketOpen: q.is_market_open,
    quotedAt: (q.last_quote_at ?? q.timestamp) * MS_PER_SECOND,
    sessionDate: q.datetime.slice(0, "YYYY-MM-DD".length),
    week52Low: nullable(q.fifty_two_week?.low),
    week52High: nullable(q.fifty_two_week?.high),
    fetchedAt,
  };
}

/** Series are requested with `timezone=UTC`: "2026-11-30 14:30:00" and "2026-11-30" are UTC. */
export const parseUtc = (datetime: string): number => Date.parse(`${datetime.replace(" ", "T")}${datetime.length > "YYYY-MM-DD".length ? "Z" : "T00:00:00Z"}`);

/** Points in ascending time order (the provider returns newest first). */
export const seriesToPoints = (series: TdSeries): PricePoint[] =>
  series.values
    .map((v) => ({ t: parseUtc(v.datetime), c: v.close }))
    .filter((p) => Number.isFinite(p.t))
    .sort((a, b) => a.t - b.t);

/* ---------------------------------------------------------------------------
   Derived figures
   --------------------------------------------------------------------------- */

/** Percent change of `price` vs the last close on or before `at`, or null without history. */
export function changeSince(points: readonly PricePoint[], at: number, price: number): number | null {
  const reference = points.filter((p) => p.t <= at).at(-1);
  return reference && reference.c ? (price / reference.c - 1) * PERCENT : null;
}

const minusMonths = (t: number, months: number): number => {
  const d = new Date(t);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.getTime();
};

const SPARK_DAYS = 31;

/** Weekly / monthly change and a month-long sparkline from daily closes (+ the live price when known). */
export function summarize(daily: readonly PricePoint[], livePrice: number | null, now: number, fetchedAt: number): AssetSummary {
  const last = daily.at(-1);
  const price = livePrice ?? last?.c ?? null;
  const anchor = last ? Math.max(last.t, now - MS_PER_DAY) : now;
  return {
    weekChangePct: price === null ? null : changeSince(daily, anchor - DAYS_IN_WEEK * MS_PER_DAY, price),
    monthChangePct: price === null ? null : changeSince(daily, minusMonths(anchor, 1), price),
    spark: daily.filter((p) => p.t >= now - SPARK_DAYS * MS_PER_DAY),
    fetchedAt,
  };
}

/** Slice a source series to what a period shows. */
export function pointsForPeriod(points: readonly PricePoint[], period: Period, symbol: string): PricePoint[] {
  const last = points.at(-1);
  if (!last) return [];
  const months = PERIOD_MONTHS[period];
  if (months) return points.filter((p) => p.t >= minusMonths(last.t, months));
  if (period === "1W") return points.filter((p) => p.t >= last.t - DAYS_IN_WEEK * MS_PER_DAY);
  if (period === "1D") {
    // Crypto: the last 24 h. Exchanges: the last session (one UTC day for US markets).
    if (isCryptoSymbol(symbol)) return points.filter((p) => p.t > last.t - MS_PER_DAY);
    const day = new Date(last.t).toISOString().slice(0, "YYYY-MM-DD".length);
    return points.filter((p) => new Date(p.t).toISOString().startsWith(day));
  }
  return [...points];
}

/** Extends a series with the live quote when it is newer than the last bar, so charts end at today's price. */
export function withLivePoint(points: readonly PricePoint[], quote: Pick<AssetQuote, "price" | "quotedAt"> | null): PricePoint[] {
  const last = points.at(-1);
  if (!quote || !last || quote.quotedAt <= last.t) return [...points];
  return [...points, { t: quote.quotedAt, c: quote.price }];
}

/** Rebases a series to percent change from its first point (for comparing assets). */
export function normalize(points: readonly PricePoint[]): PricePoint[] {
  const base = points[0]?.c;
  return base ? points.map((p) => ({ t: p.t, c: (p.c / base - 1) * PERCENT })) : [];
}

/** Keeps at most `max` points (evenly spaced), always including the last one. */
export function downsample(points: readonly PricePoint[], max: number): PricePoint[] {
  if (points.length <= max) return [...points];
  const step = points.length / max;
  const picked = Array.from({ length: max }, (_, i) => points[Math.floor(i * step)]).filter((p): p is PricePoint => !!p);
  const last = points.at(-1);
  return last && picked.at(-1) !== last ? [...picked.slice(0, -1), last] : picked;
}

/* ---------------------------------------------------------------------------
   Freshness: shown with every price, from the provider's own timestamps.
   --------------------------------------------------------------------------- */

export type FreshnessKind = "open" | "delayed" | "closed";

/** Above this age a quote taken while the market is open is labelled as delayed. */
export const DELAYED_AFTER_MIN = 20;

export interface Freshness {
  readonly kind: FreshnessKind;
  /** Minutes since the provider's quote time. */
  readonly ageMinutes: number;
}

export function freshness(quote: Pick<AssetQuote, "isMarketOpen" | "quotedAt">, now: number): Freshness {
  const ageMinutes = Math.max(0, Math.round((now - quote.quotedAt) / MS_PER_MINUTE));
  if (!quote.isMarketOpen) return { kind: "closed", ageMinutes };
  return { kind: ageMinutes > DELAYED_AFTER_MIN ? "delayed" : "open", ageMinutes };
}

/* ---------------------------------------------------------------------------
   Provider errors → app errors (docs: 400, 401, 403, 404, 414, 429, 500)
   --------------------------------------------------------------------------- */

/** Documented provider error codes. */
const BAD_REQUEST = 400;
const INVALID_KEY = 401;
const PLAN_REQUIRED = 403;
const NOT_FOUND = 404;
const TOO_LONG = 414;
const RATE_LIMIT = 429;
export const TD_CODES = { badRequest: BAD_REQUEST, invalidKey: INVALID_KEY, planRequired: PLAN_REQUIRED, notFound: NOT_FOUND, tooLong: TOO_LONG, rateLimit: RATE_LIMIT } as const;
const ERROR_KINDS: Record<number, MarketErrorKind> = {
  [TD_CODES.badRequest]: "bad_request",
  [TD_CODES.invalidKey]: "invalid_key",
  [TD_CODES.planRequired]: "plan_required",
  [TD_CODES.notFound]: "not_found",
  [TD_CODES.tooLong]: "bad_request",
};

// The per-minute and per-day 429 messages differ: "…API credits for the current minute…" vs the daily limit.
// https://regex101.com/?flavor=javascript&regex=minute&flags=i&testString=You%20have%20run%20out%20of%20API%20credits%20for%20the%20current%20minute.%0AYou%20have%20run%20out%20of%20API%20credits%20for%20the%20day.
const MINUTE_WORD = /minute/i;

export function classifyProviderError(code: number, message: string, now: number): MarketErrorInfo {
  if (code === TD_CODES.rateLimit) {
    if (MINUTE_WORD.test(message)) {
      const secondsToNextMinute = SECONDS_PER_MINUTE - new Date(now).getUTCSeconds();
      return { kind: "rate_limited_minute", message, retryAfter: secondsToNextMinute + 1 };
    }
    return { kind: "rate_limited_day", message, retryAfter: ONE_HOUR_SECONDS };
  }
  return { kind: ERROR_KINDS[code] ?? "upstream", message };
}

export const isRateLimit = (error: MarketErrorInfo | null): boolean =>
  error?.kind === "rate_limited_minute" || error?.kind === "rate_limited_day";
