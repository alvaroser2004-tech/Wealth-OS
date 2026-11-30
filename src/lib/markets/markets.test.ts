/* eslint-disable ts-patterns/no-magic-numbers -- test fixtures are literal by design */
import { describe, expect, it } from "vitest";
import {
  changeSince,
  classifyProviderError,
  downsample,
  freshness,
  normalize,
  parseUtc,
  pointsForPeriod,
  seriesToPoints,
  summarize,
  toAssetQuote,
  withLivePoint,
} from "./analytics";
import { DEFAULT_ASSETS, SYMBOL_PATTERN, trackedSymbols } from "./catalog";
import { TdErrorSchema, TdQuoteSchema, TdSearchSchema, TdSeriesSchema } from "./types";

/** Example responses copied from https://twelvedata.com/docs (quote, time_series, symbol_search, errors). */
const DOC_QUOTE = {
  symbol: "AAPL",
  name: "Apple Inc",
  exchange: "NASDAQ",
  mic_code: "XNAS",
  currency: "USD",
  datetime: "2021-09-16",
  timestamp: 1631772000,
  last_quote_at: 1631772000,
  open: "148.44000",
  high: "148.96840",
  low: "147.22099",
  close: "148.85001",
  volume: "67903927",
  previous_close: "149.09000",
  change: "-0.23999",
  percent_change: "-0.16097",
  average_volume: "83571571",
  is_market_open: false,
  fifty_two_week: { low: "103.10000", high: "157.25999", range: "103.099998 - 157.259995" },
};
const DOC_SERIES = {
  meta: { symbol: "AAPL", interval: "1min", currency: "USD", exchange_timezone: "America/New_York", exchange: "NASDAQ", mic_code: "XNAS", type: "Common Stock" },
  values: [{ datetime: "2021-09-16 15:59:00", open: "148.73500", high: "148.86000", low: "148.73000", close: "148.85001", volume: "624277" }],
  status: "ok",
};
const DOC_SEARCH = {
  data: [
    {
      symbol: "AA",
      instrument_name: "Alcoa Corp",
      exchange: "NYSE",
      mic_code: "XNYS",
      exchange_timezone: "America/New_York",
      instrument_type: "Common Stock",
      country: "United States",
      currency: "USD",
      access: { global: "Basic", plan: "Basic", plan_business: "Basic" },
    },
  ],
  status: "ok",
};
const DOC_ERROR = { code: 400, message: "Invalid **interval** provided: 0.99min.", status: "error" };

/** Real quote for BTC/USD seen through the Twelve Data connector on 2026-11-30 (no `currency` field for crypto). */
const BTC_QUOTE = {
  symbol: "BTC/USD",
  name: "Bitcoin US Dollar",
  exchange: "Binance",
  datetime: "2026-11-30",
  timestamp: 1795996800,
  last_quote_at: 1796066940,
  open: "60013.02",
  high: "60652.01",
  low: "58110",
  close: "58179.32",
  previous_close: "60013.02",
  change: "-1833.70000",
  percent_change: "-3.055504",
  is_market_open: true,
};

describe("provider schemas", () => {
  it("parses the documented quote, coercing string numbers", () => {
    const q = toAssetQuote(TdQuoteSchema.parse(DOC_QUOTE), 1);
    expect(q).toMatchObject({ symbol: "AAPL", currency: "USD", price: 148.85001, changePct: -0.16097, previousClose: 149.09, isMarketOpen: false, week52High: 157.25999 });
    expect(q.quotedAt).toBe(1631772000 * 1000);
    expect(q.sessionDate).toBe("2021-09-16");
  });

  it("derives the currency of crypto pairs from the symbol", () => {
    const q = toAssetQuote(TdQuoteSchema.parse(BTC_QUOTE), 1);
    expect(q.currency).toBe("USD");
    expect(q.price).toBe(58179.32);
    expect(q.week52Low).toBeNull();
  });

  it("parses series, search and error bodies; rejects malformed data", () => {
    expect(seriesToPoints(TdSeriesSchema.parse(DOC_SERIES))).toEqual([{ t: Date.UTC(2021, 8, 16, 15, 59), c: 148.85001 }]);
    expect(TdSearchSchema.parse(DOC_SEARCH).data[0]?.access?.plan).toBe("Basic");
    expect(TdErrorSchema.parse(DOC_ERROR).code).toBe(400);
    expect(TdQuoteSchema.safeParse({ ...DOC_QUOTE, close: "n/a" }).success).toBe(false);
    expect(TdQuoteSchema.safeParse(DOC_ERROR).success).toBe(false);
  });

  it("orders series ascending (the provider sends newest first)", () => {
    const series = TdSeriesSchema.parse({
      ...DOC_SERIES,
      values: [
        { datetime: "2026-11-30", close: "58095.59" },
        { datetime: "2026-11-29", close: "60013.02" },
        { datetime: "2026-11-28", close: "59373.34" },
      ],
    });
    expect(seriesToPoints(series).map((p) => p.c)).toEqual([59373.34, 60013.02, 58095.59]);
    expect(parseUtc("2026-11-30")).toBe(Date.UTC(2026, 10, 30));
  });
});

describe("derived figures", () => {
  const day = (d: number, c: number) => ({ t: Date.UTC(2026, 10, d), c });
  const daily = [day(1, 100), day(10, 110), day(20, 120), day(23, 125), day(30, 132)];
  const now = Date.UTC(2026, 10, 30, 18);

  it("computes weekly and monthly change against the close on or before the reference date", () => {
    expect(changeSince(daily, Date.UTC(2026, 10, 23), 132)).toBeCloseTo((132 / 125 - 1) * 100);
    expect(changeSince(daily, Date.UTC(2026, 9, 1), 132)).toBeNull();
    const s = summarize(daily, 135, now, 1);
    expect(s.weekChangePct).toBeCloseTo((135 / 125 - 1) * 100);
    expect(s.monthChangePct).toBeNull(); // no close on or before 30 Oct in this fixture
    expect(s.spark.length).toBe(5);
  });

  it("slices periods and appends the live quote", () => {
    const pts = [day(1, 1), day(15, 2), day(30, 3)];
    expect(pointsForPeriod(pts, "1W", "AAPL").map((p) => p.c)).toEqual([3]);
    expect(pointsForPeriod(pts, "1M", "AAPL").length).toBe(3);
    const intraday = [Date.UTC(2026, 10, 27, 20), Date.UTC(2026, 10, 30, 14, 30), Date.UTC(2026, 10, 30, 20)].map((t, i) => ({ t, c: i }));
    expect(pointsForPeriod(intraday, "1D", "AAPL").map((p) => p.c)).toEqual([1, 2]);
    expect(pointsForPeriod(intraday, "1D", "BTC/USD").map((p) => p.c)).toEqual([1, 2]);
    expect(withLivePoint(pts, { price: 9, quotedAt: day(30, 0).t + 1 }).at(-1)?.c).toBe(9);
    expect(withLivePoint(pts, { price: 9, quotedAt: day(29, 0).t }).length).toBe(3);
  });

  it("normalizes to percent from the first point and downsamples keeping the last", () => {
    expect(normalize([{ t: 1, c: 200 }, { t: 2, c: 250 }]).map((p) => p.c)).toEqual([0, 25]);
    const many = Array.from({ length: 1000 }, (_, i) => ({ t: i, c: i }));
    const small = downsample(many, 100);
    expect(small.length).toBe(100);
    expect(small.at(-1)?.t).toBe(999);
  });
});

describe("freshness and errors", () => {
  const now = Date.UTC(2026, 10, 30, 19, 30);
  it("labels open, delayed and closed quotes from the provider timestamps", () => {
    expect(freshness({ isMarketOpen: true, quotedAt: now - 2 * 60_000 }, now)).toEqual({ kind: "open", ageMinutes: 2 });
    expect(freshness({ isMarketOpen: true, quotedAt: now - 45 * 60_000 }, now).kind).toBe("delayed");
    expect(freshness({ isMarketOpen: false, quotedAt: now - 3 * 3_600_000 }, now).kind).toBe("closed");
  });

  it("tells per-minute from per-day limits (messages seen on this account)", () => {
    const minute = classifyProviderError(429, "You have run out of API credits for the current minute. 9 API credits were used, with the current limit being 8.", Date.UTC(2026, 10, 30, 19, 30, 45));
    expect(minute).toMatchObject({ kind: "rate_limited_minute", retryAfter: 16 });
    expect(classifyProviderError(429, "You have run out of API credits for the day.", now).kind).toBe("rate_limited_day");
    expect(classifyProviderError(403, "This symbol is available starting with the Grow or Venture plan.", now).kind).toBe("plan_required");
    expect(classifyProviderError(401, "Invalid API key", now).kind).toBe("invalid_key");
  });
});

describe("catalog", () => {
  it("has valid, deduplicated symbols", () => {
    expect(DEFAULT_ASSETS.every((a) => SYMBOL_PATTERN.test(a.symbol))).toBe(true);
    expect(trackedSymbols([]).filter((s) => s === "URTH").length).toBe(1);
    expect(SYMBOL_PATTERN.test("AAPL;DROP")).toBe(false);
  });
});
