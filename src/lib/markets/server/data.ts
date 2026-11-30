import "server-only";
import { cacheLife } from "next/cache";
import { isCryptoSymbol } from "../catalog";
import { downsample, seriesToPoints, sourceRequest, toAssetQuote, type SeriesSource } from "../analytics";
import { TdQuoteSchema, TdSearchSchema, TdSeriesSchema, type AssetQuote, type MarketErrorInfo, type PricePoint, type SearchResult } from "../types";
import { MarketDataError, tdGet, toErrorInfo } from "./twelvedata";

/**
 * Cached reads, shared by every device through the platform's remote cache, so each
 * quote or series costs one API credit per lifetime no matter how many screens show it.
 *
 * Credit budget on the free Basic plan (8 credits/min, 800/day; 1 credit per symbol):
 * ~14 exchange-listed symbols refreshed every 15 min while their market is open and every
 * 90 min while closed, 2 crypto pairs every 20 min, daily history every 6 h ≈ 740 credits
 * if the app stayed open all day. Charts for 1D/1W/ALL are fetched only when opened.
 */

/** Lifetimes in seconds. */
const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;
const QUOTE_OPEN = 900; // 15 min while the exchange is open
const QUOTE_CLOSED = 5400; // 90 min while it is closed
const QUOTE_CRYPTO = 1200; // 20 min, markets that never close
const DAILY_HISTORY = 21_600; // 6 h
const SESSION_LIVE = 600; // 10 min, intraday of an open session
const SESSION_CLOSED = 21_600; // 6 h, intraday of a finished session
const WEEK_INTRADAY = HOUR;
const SEARCH = 604_800; // 7 days

const LIFETIMES = {
  quoteOpen: QUOTE_OPEN,
  quoteClosed: QUOTE_CLOSED,
  quoteCrypto: QUOTE_CRYPTO,
  daily: DAILY_HISTORY,
  intradayDayOpen: SESSION_LIVE,
  intradayDayClosed: SESSION_CLOSED,
  intradayWeek: WEEK_INTRADAY,
  weekly: DAY,
  search: SEARCH,
  /** Errors are remembered briefly so a limit is not hammered by every request. */
  error: MINUTE,
} as const;
const MS_PER_SECOND = 1000;
/** Errors expire twice as late as they revalidate. */
const ERROR_EXPIRY_FACTOR = 2;

/** How long an entry may be served stale while it refreshes in the background. */
const STALE_GRACE = DAY;
/** Upper bound of points sent to the browser for long ranges. */
const MAX_POINTS = 420;
const SEARCH_RESULTS = 12;

export type Fetched<TData> = { readonly ok: true; readonly data: TData } | { readonly ok: false; readonly error: MarketErrorInfo };

/** After a rate limit, this instance stops calling the provider until the window resets. */
let pausedUntil = 0;

const pauseIfLimited = (info: MarketErrorInfo): void => {
  if (info.retryAfter) pausedUntil = Date.now() + info.retryAfter * MS_PER_SECOND;
};

async function guarded<TData>(load: () => Promise<TData>): Promise<Fetched<TData>> {
  if (Date.now() < pausedUntil) {
    return { ok: false, error: { kind: "rate_limited_minute", message: "Límite de consultas por minuto alcanzado; se reintentará en breve.", retryAfter: Math.ceil((pausedUntil - Date.now()) / MS_PER_SECOND) } };
  }
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    const info = toErrorInfo(error);
    pauseIfLimited(info);
    return { ok: false, error: info };
  }
}

const errorLifetime = (info: MarketErrorInfo): number => Math.max(LIFETIMES.error, info.retryAfter ?? 0);

export async function getQuote(symbol: string): Promise<Fetched<AssetQuote>> {
  "use cache: remote";
  const result = await guarded(async () => toAssetQuote(await tdGet("quote", { symbol }, TdQuoteSchema), Date.now()));
  if (!result.ok) {
    cacheLife({ revalidate: errorLifetime(result.error), expire: errorLifetime(result.error) * ERROR_EXPIRY_FACTOR });
    return result;
  }
  const exchangeLifetime = result.data.isMarketOpen ? LIFETIMES.quoteOpen : LIFETIMES.quoteClosed;
  const lifetime = isCryptoSymbol(symbol) ? LIFETIMES.quoteCrypto : exchangeLifetime;
  cacheLife({ revalidate: lifetime, expire: lifetime + STALE_GRACE });
  return result;
}

export interface SeriesData {
  readonly points: readonly PricePoint[];
  readonly currency: string;
  readonly fetchedAt: number;
}

export async function getSeries(symbol: string, source: SeriesSource): Promise<Fetched<SeriesData>> {
  "use cache: remote";
  const request = sourceRequest(symbol, source);
  const result = await guarded(async () => {
    const series = await tdGet(
      "time_series",
      { symbol, interval: request.interval, outputsize: String(request.outputsize), timezone: "UTC" },
      TdSeriesSchema,
    );
    const points = seriesToPoints(series);
    if (!points.length) throw new MarketDataError({ kind: "not_found", message: "Twelve Data no devolvió datos para este periodo." });
    return { points: source === "weekly" ? downsample(points, MAX_POINTS) : points, currency: series.meta.currency ?? "", fetchedAt: Date.now() };
  });
  if (!result.ok) {
    cacheLife({ revalidate: errorLifetime(result.error), expire: errorLifetime(result.error) * ERROR_EXPIRY_FACTOR });
    return result;
  }
  const lifetimes: Record<SeriesSource, number> = {
    "intraday-day": isCryptoSymbol(symbol) ? LIFETIMES.intradayDayOpen : LIFETIMES.intradayDayClosed,
    "intraday-week": LIFETIMES.intradayWeek,
    daily: LIFETIMES.daily,
    weekly: LIFETIMES.weekly,
  };
  const lifetime = lifetimes[source];
  cacheLife({ revalidate: lifetime, expire: lifetime + STALE_GRACE });
  return result;
}

/** Intraday for an exchange that is open needs the short lifetime; the caller knows the market state. */
export async function getLiveSessionSeries(symbol: string): Promise<Fetched<SeriesData>> {
  "use cache: remote";
  const request = sourceRequest(symbol, "intraday-day");
  const result = await guarded(async () => {
    const series = await tdGet(
      "time_series",
      { symbol, interval: request.interval, outputsize: String(request.outputsize), timezone: "UTC" },
      TdSeriesSchema,
    );
    return { points: seriesToPoints(series), currency: series.meta.currency ?? "", fetchedAt: Date.now() };
  });
  const lifetime = result.ok ? LIFETIMES.intradayDayOpen : errorLifetime(result.error);
  cacheLife({ revalidate: lifetime, expire: lifetime + STALE_GRACE });
  return result;
}

export async function searchSymbols(query: string): Promise<Fetched<readonly SearchResult[]>> {
  "use cache: remote";
  const result = await guarded(async () => {
    const found = await tdGet("symbol_search", { symbol: query, outputsize: String(SEARCH_RESULTS), show_plan: "true" }, TdSearchSchema);
    return found.data.map((d) => ({
      symbol: d.symbol,
      name: d.instrument_name,
      exchange: d.exchange,
      type: d.instrument_type,
      country: d.country,
      currency: d.currency,
      plan: d.access?.plan ?? null,
    }));
  });
  const lifetime = result.ok ? LIFETIMES.search : errorLifetime(result.error);
  cacheLife({ revalidate: lifetime, expire: lifetime + STALE_GRACE });
  return result;
}
