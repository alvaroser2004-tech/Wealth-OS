"use client";

import { Card, CardHeader } from "@/components/ui/Card";
import { List, Skeleton } from "@/components/ui/misc";
import { useDataStore } from "@/lib/data/store";
import { DEFAULT_ASSETS, type CatalogAsset } from "@/lib/markets/catalog";
import { useMarketsFeed, useTrackedAssets } from "@/lib/markets/feed";
import type { AssetFeedEntry, AssetQuote } from "@/lib/markets/types";
import { cn } from "@/lib/utils/cn";
import { Change, FreshnessTag, Price, Sparkline, useNow } from "@/features/markets/format";
import { FeedBanner, UpdatedLine } from "@/features/markets/status";
import { SeeAll } from "./DashboardCards";

const INDICES = DEFAULT_ASSETS.filter((a) => a.category === "index");
const TOP_MOVERS = 3;
const MAX_FAVORITES = 5;
const US_PROXY = "SPY";

function IndexTile({ asset, entry, now }: { readonly asset: CatalogAsset; readonly entry: AssetFeedEntry | undefined; readonly now: number }) {
  const quote = entry?.quote;
  return (
    <div className="min-w-0 rounded-2xl bg-surface-muted px-3.5 py-3">
      <p className="truncate text-[0.8125rem] font-medium text-ink">{asset.name}</p>
      {quote ? (
        <>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <Price value={quote.price} currency={quote.currency} className="truncate text-[0.9375rem] font-semibold tracking-[-0.01em]" />
            <Change pct={quote.changePct} className="shrink-0 text-[0.75rem]" />
          </div>
          <Sparkline points={entry?.summary?.spark ?? []} className="mt-2 h-7" />
          <p className="mt-1.5 truncate text-[0.6875rem] text-ink-3">
            ETF {asset.symbol} · <FreshnessTag quote={quote} now={now} compact />
          </p>
        </>
      ) : (
        <div className="mt-2 space-y-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-7 w-full" />
        </div>
      )}
    </div>
  );
}

function Row({ asset, quote }: { readonly asset: CatalogAsset; readonly quote: AssetQuote }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.8125rem] font-medium">{asset.name}</p>
        <p className="truncate text-[0.6875rem] text-ink-3">{asset.symbol}</p>
      </div>
      <div className="shrink-0 text-right">
        <Price value={quote.price} currency={quote.currency} className="block text-[0.8125rem] font-medium" />
        <Change pct={quote.changePct} className="text-[0.75rem]" />
      </div>
    </li>
  );
}

function RowList({ title, rows, empty }: { readonly title: string; readonly rows: readonly { readonly asset: CatalogAsset; readonly quote: AssetQuote }[]; readonly empty: string }) {
  return (
    <div className="min-w-0">
      <p className="eyebrow mb-1">{title}</p>
      {rows.length ? (
        <List>
          {rows.map((r) => (
            <Row key={r.asset.symbol} asset={r.asset} quote={r.quote} />
          ))}
        </List>
      ) : (
        <p className="py-2.5 text-[0.8125rem] text-ink-3">{empty}</p>
      )}
    </div>
  );
}

/** Resumen: market status, the four index proxies, today's biggest moves and the user's favourites. */
export function MarketsCard() {
  const feed = useMarketsFeed();
  const { assets } = useTrackedAssets();
  const favorites = useDataStore((s) => s.markets.favorites);
  const now = useNow();

  const quoted = assets.flatMap((asset) => {
    const quote = feed.entries[asset.symbol]?.quote;
    return quote ? [{ asset, quote }] : [];
  });
  const movers = [...new Map(quoted.map((r) => [r.asset.symbol, r])).values()].filter((r) => r.quote.changePct !== null).sort((a, b) => Math.abs(b.quote.changePct ?? 0) - Math.abs(a.quote.changePct ?? 0)).slice(0, TOP_MOVERS);
  const favoriteRows = favorites.flatMap((symbol) => quoted.filter((r) => r.asset.symbol === symbol).slice(0, 1)).slice(0, MAX_FAVORITES);
  const us = feed.entries[US_PROXY]?.quote;
  const blocked = feed.status === "unavailable" || (feed.limit && !quoted.length);

  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Mercados"
        description={
          us ? (
            <span className="inline-flex items-center gap-1.5">
              <span className={cn("h-1.5 w-1.5 rounded-full", us.isMarketOpen ? "bg-positive" : "bg-ink-3")} aria-hidden />
              Bolsa de EE. UU. {us.isMarketOpen ? "abierta" : "cerrada"}
            </span>
          ) : (
            "Índices, mayores movimientos y favoritos"
          )
        }
        action={<SeeAll href="/inversiones" label="Ver mercados" />}
      />
      <div className="flex flex-1 flex-col gap-5 px-5 pt-4 pb-5 sm:px-6 sm:pb-6">
        {blocked ? (
          <FeedBanner status={feed.status} limit={feed.limit} networkError={feed.networkError} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {INDICES.map((asset) => (
                <IndexTile key={asset.symbol} asset={asset} entry={feed.entries[asset.symbol]} now={now} />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-8">
              <RowList title="Mayores movimientos hoy" rows={movers} empty="Esperando cotizaciones…" />
              <RowList title="Favoritos" rows={favoriteRows} empty="Marca activos con la estrella en Inversiones." />
            </div>
          </>
        )}
        <UpdatedLine updatedAt={feed.updatedAt} now={now} className="mt-auto" />
      </div>
    </Card>
  );
}
