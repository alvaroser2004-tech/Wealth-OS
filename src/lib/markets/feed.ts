"use client";

import { useEffect, useMemo, useState } from "react";
import { create } from "zustand";
import { useDataStore } from "@/lib/data/store";
import type { Period } from "./analytics";
import { DEFAULT_ASSETS, type AssetCategory, type CatalogAsset } from "./catalog";
import type { AssetFeedEntry, MarketErrorInfo, MarketsOverview, PricePoint, SearchResult, SeriesResponse } from "./types";

/** The preview build has no server: market data is unavailable there by design. */
export const MARKETS_AVAILABLE = process.env.NEXT_PUBLIC_SANDBOXED !== "1";

/** How often the browser asks our server. The server's cache decides when the provider is called. */
const POLL_MS = 60_000;
const MS_PER_SECOND = 1000;

export type FeedStatus = "idle" | "loading" | "ready" | "offline" | "unavailable";

interface FeedState {
  readonly entries: Readonly<Record<string, AssetFeedEntry>>;
  readonly limit: MarketErrorInfo | null;
  readonly status: FeedStatus;
  /** Last time our server answered (epoch ms). */
  readonly updatedAt: number | null;
  readonly networkError: string | null;
}

const useFeedStore = create<FeedState>()(() => ({ entries: {}, limit: null, status: "idle", updatedAt: null, networkError: null }));

/** Keeps the last good quote/summary when a refresh fails, so the screen shows dated data instead of nothing. */
const merge = (previous: Readonly<Record<string, AssetFeedEntry>>, next: Readonly<Record<string, AssetFeedEntry>>): Record<string, AssetFeedEntry> =>
  Object.fromEntries(
    Object.entries(next).map(([symbol, entry]) => {
      const before = previous[symbol];
      return [symbol, { quote: entry.quote ?? before?.quote ?? null, summary: entry.summary ?? before?.summary ?? null, error: entry.error }];
    }),
  );

const CATEGORY_ORDER: readonly AssetCategory[] = ["index", "stock", "fund", "crypto"];

/** Priority order: what the screens show first is fetched first under a per-minute limit. */
export function useTrackedAssets(): { assets: CatalogAsset[]; symbols: string[] } {
  const favorites = useDataStore((s) => s.markets.favorites);
  const custom = useDataStore((s) => s.markets.custom);
  return useMemo(() => {
    const assets = [...DEFAULT_ASSETS, ...custom.filter((c) => !DEFAULT_ASSETS.some((d) => d.symbol === c.symbol))];
    const rank = (a: CatalogAsset): number => (favorites.includes(a.symbol) ? 0 : CATEGORY_ORDER.indexOf(a.category) + 1);
    const symbols = [...new Set([...assets].sort((a, b) => rank(a) - rank(b)).map((a) => a.symbol))];
    return { assets, symbols };
  }, [favorites, custom]);
}

let consumers = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let currentSymbols = "";

async function poll(): Promise<void> {
  clearTimeout(timer);
  if (!currentSymbols || document.visibilityState === "hidden") return;
  const first = useFeedStore.getState().status === "idle";
  if (first) useFeedStore.setState({ status: "loading" });
  const delay = await (async () => {
    try {
      const response = await fetch(`/api/markets/overview?symbols=${encodeURIComponent(currentSymbols)}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`El servidor respondió ${response.status}`);
      const body = (await response.json()) as MarketsOverview; // Our own route's response type; fields are validated server-side.
      useFeedStore.setState((s) => ({ entries: merge(s.entries, body.assets), limit: body.limit, status: "ready", updatedAt: Date.now(), networkError: null }));
      return Math.max(POLL_MS, (body.limit?.retryAfter ?? 0) * MS_PER_SECOND);
    } catch (error) {
      useFeedStore.setState((s) => ({ status: s.updatedAt ? "ready" : "offline", networkError: error instanceof Error ? error.message : "Sin conexión" }));
      return POLL_MS;
    }
  })();
  if (consumers > 0) timer = setTimeout(() => void poll(), delay);
}

const onVisibility = () => {
  if (document.visibilityState === "visible") void poll();
};

/**
 * Subscribes a screen to the market feed. The first subscriber starts polling, the last one stops it;
 * Inversiones and Resumen share one feed and one set of requests.
 */
export function useMarketsFeed(): FeedState & { readonly symbols: string[] } {
  const { symbols } = useTrackedAssets();
  const key = symbols.join(",");
  const state = useFeedStore();

  useEffect(() => {
    if (!MARKETS_AVAILABLE) {
      useFeedStore.setState({ status: "unavailable" });
      return;
    }
    consumers += 1;
    const changed = currentSymbols !== key;
    currentSymbols = key;
    if (consumers === 1) document.addEventListener("visibilitychange", onVisibility);
    if (consumers === 1 || changed) void poll();
    return () => {
      consumers -= 1;
      if (consumers === 0) {
        clearTimeout(timer);
        document.removeEventListener("visibilitychange", onVisibility);
      }
    };
  }, [key]);

  return { ...state, symbols };
}

/* ---------------------------------------------------------------------------
   One-off reads: chart series and search. Small in-memory caches avoid
   re-asking our server when switching back and forth between periods.
   --------------------------------------------------------------------------- */

const CLIENT_TTL_MS = 60_000;
const seriesCache = new Map<string, { readonly at: number; readonly data: SeriesResponse }>();

export interface SeriesState {
  readonly points: readonly PricePoint[] | null;
  readonly error: MarketErrorInfo | null;
  readonly loading: boolean;
}

type SeriesBody = SeriesResponse | { readonly error: MarketErrorInfo };

export function useSeries(symbol: string | null, period: Period): SeriesState {
  const key = symbol ? `${symbol}|${period}` : "";
  // Shown immediately if known; the effect decides (by age) whether to refresh it.
  const cached = key ? (seriesCache.get(key)?.data ?? null) : null;
  const [state, setState] = useState<{ key: string; data: SeriesResponse | null; error: MarketErrorInfo | null }>({ key: "", data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const entry = seriesCache.get(key);
    if (!symbol || !MARKETS_AVAILABLE || (entry && Date.now() - entry.at < CLIENT_TTL_MS)) return;
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const response = await fetch(`/api/markets/series?symbol=${encodeURIComponent(symbol)}&period=${period}`, { signal: controller.signal, cache: "no-store" });
        const body = (await response.json()) as SeriesBody; // Our own route's response type.
        if ("error" in body) {
          setState({ key, data: null, error: body.error });
          if (body.error.retryAfter) retry = setTimeout(() => setAttempt((n) => n + 1), body.error.retryAfter * MS_PER_SECOND);
          return;
        }
        seriesCache.set(key, { at: Date.now(), data: body });
        setState({ key, data: body, error: null });
      } catch (error) {
        if (!controller.signal.aborted) setState({ key, data: null, error: { kind: "upstream", message: error instanceof Error ? error.message : "Sin conexión" } });
      }
    };
    void load();
    return () => {
      controller.abort();
      clearTimeout(retry);
    };
  }, [key, symbol, period, attempt]);

  if (!symbol) return { points: null, error: null, loading: false };
  if (!MARKETS_AVAILABLE) return { points: null, error: { kind: "not_configured", message: "No disponible en la vista de prueba." }, loading: false };
  const current = state.key === key ? state : null;
  const points = current?.data?.points ?? cached?.points ?? null;
  return { points, error: points ? null : (current?.error ?? null), loading: !points && !current?.error };
}

const SEARCH_DEBOUNCE_MS = 500;
const MIN_QUERY = 2;
const searchCache = new Map<string, readonly SearchResult[]>();

export interface SearchState {
  readonly results: readonly SearchResult[];
  readonly loading: boolean;
  readonly error: MarketErrorInfo | null;
}

/** Each distinct query costs one provider credit once (then cached a week server-side), so typing is debounced. */
export function useSymbolSearch(query: string): SearchState {
  const q = query.trim().toLowerCase();
  const [state, setState] = useState<{ q: string; results: readonly SearchResult[]; error: MarketErrorInfo | null }>({ q: "", results: [], error: null });
  const cached = searchCache.get(q);

  useEffect(() => {
    if (q.length < MIN_QUERY || cached || !MARKETS_AVAILABLE) return;
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const response = await fetch(`/api/markets/search?q=${encodeURIComponent(q)}`, { signal: controller.signal, cache: "no-store" });
        const body = (await response.json()) as { results?: readonly SearchResult[]; error?: MarketErrorInfo }; // Our own route's response type.
        if (body.results) searchCache.set(q, body.results);
        setState({ q, results: body.results ?? [], error: body.error ?? null });
      } catch (error) {
        if (!controller.signal.aborted) setState({ q, results: [], error: { kind: "upstream", message: error instanceof Error ? error.message : "Sin conexión" } });
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [q, cached]);

  if (q.length < MIN_QUERY) return { results: [], loading: false, error: null };
  if (cached) return { results: cached, loading: false, error: null };
  const current = state.q === q ? state : null;
  return { results: current?.results ?? [], loading: !current, error: current?.error ?? null };
}
