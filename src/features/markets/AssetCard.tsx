"use client";

import { Star } from "lucide-react";
import { memo } from "react";
import { Skeleton } from "@/components/ui/misc";
import type { CatalogAsset } from "@/lib/markets/catalog";
import type { AssetFeedEntry } from "@/lib/markets/types";
import { cn } from "@/lib/utils/cn";
import { Change, FreshnessTag, Price, Sparkline } from "./format";
import { ERROR_TEXT } from "./status";

interface AssetCardProps {
  readonly asset: CatalogAsset;
  readonly entry: AssetFeedEntry | undefined;
  readonly favorite: boolean;
  readonly now: number;
  readonly onOpen: (symbol: string) => void;
  readonly onToggleFavorite: (symbol: string) => void;
}

function Period({ label, pct }: { readonly label: string; readonly pct: number | null | undefined }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="text-ink-3">{label}</span>
      <Change pct={pct ?? null} />
    </span>
  );
}

function CardBody({ entry, now }: { readonly entry: AssetFeedEntry | undefined; readonly now: number }) {
  if (!entry)
    return (
      <span className="flex flex-col gap-2" aria-label="Cargando">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-8 w-full" />
      </span>
    );
  const { quote, summary } = entry;
  if (!quote) return <span className="flex min-h-[5.5rem] items-center text-[0.8125rem] text-ink-3">{entry.error ? ERROR_TEXT[entry.error.kind] : "Sin datos"}</span>;
  return (
    <>
      <span className="flex items-end justify-between gap-3">
        <Price value={quote.price} currency={quote.currency} className="text-[1.375rem] leading-none font-semibold tracking-[-0.02em]" />
        <Change pct={quote.changePct} strong className="text-[0.875rem]" />
      </span>
      <Sparkline points={summary?.spark ?? []} />
      <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[0.75rem]">
        <span className="flex gap-3">
          <Period label="1S" pct={summary?.weekChangePct} />
          <Period label="1M" pct={summary?.monthChangePct} />
        </span>
        <FreshnessTag quote={quote} now={now} compact />
      </span>
    </>
  );
}

/**
 * One asset, Stocks-style: name and ticker, price in its own currency, the day's move
 * and a month of closes. The whole card opens the detail; the star is a separate target.
 */
export const AssetCard = memo(function AssetCard({ asset, entry, favorite, now, onOpen, onToggleFavorite }: AssetCardProps) {
  const quote = entry?.quote ?? null;

  return (
    <article className="group relative rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)] transition-[transform,box-shadow] duration-200 ease-[var(--ease-out)] hover:border-line-strong active:scale-[0.985] motion-reduce:active:scale-100">
      <button
        type="button"
        onClick={() => onOpen(asset.symbol)}
        className="flex w-full flex-col gap-3 rounded-[var(--radius-card)] p-4 text-left sm:p-5"
        aria-label={`${asset.name} (${asset.symbol}): ver detalle`}
      >
        <span className="flex w-full items-start justify-between gap-3 pr-8">
          <span className="min-w-0">
            <span className="block truncate text-[0.9375rem] font-semibold tracking-[-0.01em] text-ink">{asset.name}</span>
            <span className="mt-0.5 block truncate text-[0.75rem] text-ink-3">
              {asset.symbol}
              {quote ? ` · ${quote.currency}` : ""}
              {asset.tracks ? " · ETF de referencia" : ""}
            </span>
          </span>
        </span>

        <CardBody entry={entry} now={now} />
      </button>

      <button
        type="button"
        onClick={() => onToggleFavorite(asset.symbol)}
        aria-pressed={favorite}
        aria-label={favorite ? `Quitar ${asset.name} de favoritos` : `Añadir ${asset.name} a favoritos`}
        className={cn(
          "absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-150 hover:bg-surface-sunken sm:top-4 sm:right-4",
          favorite ? "text-warning" : "text-ink-3 hover:text-ink-2",
        )}
      >
        <Star size={16} strokeWidth={1.9} fill={favorite ? "currentColor" : "none"} className="star-toggle" data-on={favorite} />
      </button>
    </article>
  );
});
