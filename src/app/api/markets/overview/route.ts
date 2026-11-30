import { isRateLimit, summarize } from "@/lib/markets/analytics";
import { badRequest, isValidSymbol, json, sequential } from "@/lib/markets/server/http";
import { getQuote, getSeries } from "@/lib/markets/server/data";
import type { AssetFeedEntry, MarketErrorInfo, MarketsOverview } from "@/lib/markets/types";

/** Tracked universe is ~20 symbols; the cap protects the API budget from crafted requests. */
const MAX_SYMBOLS = 30;

/**
 * GET /api/markets/overview?symbols=SPY,QQQ,…  (in priority order)
 * Quote + weekly/monthly change + sparkline per symbol, from the shared cache.
 * Symbols are processed in order, quotes first, so with a per-minute limit the
 * most important data arrives first and the rest on the next poll.
 */
export async function GET(request: Request): Promise<Response> {
  const raw = new URL(request.url).searchParams.get("symbols") ?? "";
  const symbols = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))];
  if (!symbols.length || symbols.length > MAX_SYMBOLS || !symbols.every(isValidSymbol)) {
    return badRequest(`Indica entre 1 y ${MAX_SYMBOLS} símbolos válidos.`);
  }

  const quotes = await sequential(symbols, getQuote);
  const histories = await sequential(symbols, (symbol) => getSeries(symbol, "daily"));
  const now = Date.now();

  const assets: Record<string, AssetFeedEntry> = Object.fromEntries(
    symbols.map((symbol, i) => {
      const quote = quotes[i];
      const history = histories[i];
      const live = quote?.ok ? quote.data : null;
      const entry: AssetFeedEntry = {
        quote: live,
        summary: history?.ok ? summarize(history.data.points, live?.price ?? null, now, history.data.fetchedAt) : null,
        error: (quote && !quote.ok && quote.error) || (history && !history.ok && history.error) || null,
      };
      return [symbol, entry];
    }),
  );

  const errors = Object.values(assets).flatMap((a) => (a.error ? [a.error] : []));
  const limit: MarketErrorInfo | null = errors.find((e) => e.kind === "rate_limited_day") ?? errors.find(isRateLimit) ?? errors.find((e) => e.kind === "not_configured" || e.kind === "invalid_key") ?? null;
  const body: MarketsOverview = { assets, limit, generatedAt: now };
  return json(body);
}
