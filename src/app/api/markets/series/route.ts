import { downsample, PERIOD_SOURCE, PERIODS, pointsForPeriod, type Period } from "@/lib/markets/analytics";
import { isCryptoSymbol } from "@/lib/markets/catalog";
import { getLiveSessionSeries, getQuote, getSeries } from "@/lib/markets/server/data";
import { badRequest, isValidSymbol, json } from "@/lib/markets/server/http";
import type { SeriesResponse } from "@/lib/markets/types";

const MAX_POINTS = 420;
const isPeriod = (value: string): value is Period => (PERIODS as readonly string[]).includes(value);

/** GET /api/markets/series?symbol=AAPL&period=1M — historical points for one chart. */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const symbol = params.get("symbol") ?? "";
  const period = params.get("period") ?? "";
  if (!isValidSymbol(symbol) || !isPeriod(period)) return badRequest("Símbolo o periodo no válido.");

  const source = PERIOD_SOURCE[period];
  const loadSession = async () => {
    // A session in progress needs the short-lived cache; a finished one can be kept for hours.
    const quote = await getQuote(symbol);
    const liveSession = !isCryptoSymbol(symbol) && quote.ok && quote.data.isMarketOpen;
    return liveSession ? getLiveSessionSeries(symbol) : getSeries(symbol, source);
  };
  const result = source === "intraday-day" ? await loadSession() : await getSeries(symbol, source);
  if (!result.ok) return json({ error: result.error });

  const body: SeriesResponse = {
    symbol,
    range: period,
    points: downsample(pointsForPeriod(result.data.points, period, symbol), MAX_POINTS),
    currency: result.data.currency,
    fetchedAt: result.data.fetchedAt,
  };
  return json(body);
}
