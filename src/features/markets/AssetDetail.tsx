"use client";

import { GitCompareArrows, Info, Star, Trash2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { DialogActions } from "@/components/ui/Dialog";
import { Skeleton } from "@/components/ui/misc";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { PERIODS, withLivePoint, type Period } from "@/lib/markets/analytics";
import type { CatalogAsset } from "@/lib/markets/catalog";
import { useSeries } from "@/lib/markets/feed";
import type { AssetFeedEntry, AssetQuote, PricePoint } from "@/lib/markets/types";
import { Change, FreshnessTag, Price, formatDateTime } from "./format";
import { PriceChart } from "./PriceChart";
import { ERROR_TEXT } from "./status";

const PERIOD_OPTIONS = PERIODS.map((p) => ({ value: p, label: p }));
const PERIOD_NAMES: Record<Period, string> = { "1D": "hoy", "1W": "1 semana", "1M": "1 mes", "3M": "3 meses", "6M": "6 meses", "1Y": "1 año", ALL: "todo el histórico" };
const PERCENT = 100;
const CHART_HEIGHT = 240;
const MIN_POINTS = 2;

interface AssetDetailProps {
  readonly asset: CatalogAsset;
  readonly entry: AssetFeedEntry | undefined;
  readonly favorite: boolean;
  readonly custom: boolean;
  readonly comparing: boolean;
  readonly now: number;
  readonly onToggleFavorite: (symbol: string) => void;
  readonly onCompare: (symbol: string) => void;
  readonly onRemove: (symbol: string) => void;
}

function Stat({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <dt className="text-[0.8125rem] text-ink-2">{label}</dt>
      <dd className="num text-right text-[0.8125rem] font-medium text-ink">{children}</dd>
    </div>
  );
}

function Stats({ quote, entry }: { readonly quote: AssetQuote; readonly entry: AssetFeedEntry | undefined }) {
  const price = (v: number | null) => <Price value={v} currency={quote.currency} />;
  return (
    <dl className="grid grid-cols-1 gap-x-8 divide-y divide-line sm:grid-cols-2 sm:divide-y-0">
      <div className="divide-y divide-line">
        <Stat label="Apertura">{price(quote.open)}</Stat>
        <Stat label="Máximo del día">{price(quote.high)}</Stat>
        <Stat label="Mínimo del día">{price(quote.low)}</Stat>
        <Stat label="Cierre anterior">{price(quote.previousClose)}</Stat>
      </div>
      <div className="divide-y divide-line">
        <Stat label="Rango 52 semanas">
          {price(quote.week52Low)} – {price(quote.week52High)}
        </Stat>
        <Stat label="Variación 1 semana">
          <Change pct={entry?.summary?.weekChangePct ?? null} />
        </Stat>
        <Stat label="Variación 1 mes">
          <Change pct={entry?.summary?.monthChangePct ?? null} />
        </Stat>
        <Stat label="Mercado · divisa">
          {quote.exchange} · {quote.currency}
        </Stat>
      </div>
    </dl>
  );
}

function ChartArea({ symbol, period, quote }: { readonly symbol: string; readonly period: Period; readonly quote: AssetQuote }) {
  const series = useSeries(symbol, period);
  const points = useMemo<PricePoint[] | null>(() => (series.points ? withLivePoint(series.points, quote) : null), [series.points, quote]);

  if (points && points.length >= MIN_POINTS) {
    const first = points[0]?.c ?? 0;
    const last = points.at(-1)?.c ?? 0;
    return (
      <>
        <p className="mb-2 flex items-center gap-2 text-[0.8125rem] text-ink-2">
          <Change pct={first ? (last / first - 1) * PERCENT : null} strong />
          <span>{PERIOD_NAMES[period]}</span>
        </p>
        <PriceChart key={`${symbol}|${period}`} points={points} currency={quote.currency} period={period} height={CHART_HEIGHT} />
      </>
    );
  }
  if (series.loading) return <Skeleton className="h-60 w-full" />;
  return (
    <div className="flex items-center justify-center text-center text-[0.8125rem] text-ink-3" style={{ height: CHART_HEIGHT }}>
      {series.error ? `${ERROR_TEXT[series.error.kind]}. ${series.error.retryAfter ? "Se reintentará automáticamente." : ""}` : "Sin histórico para este periodo."}
    </div>
  );
}

/** Detail sheet: live quote, the chart with its period selector, key figures and actions. */
export function AssetDetail({ asset, entry, favorite, custom, comparing, now, onToggleFavorite, onCompare, onRemove }: AssetDetailProps) {
  const [period, setPeriod] = useState<Period>("1M");
  const quote = entry?.quote ?? null;

  return (
    <div className="pt-2">
      {quote ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <div>
              <Price value={quote.price} currency={quote.currency} className="display-md block" />
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                <Change pct={quote.changePct} strong className="text-[0.9375rem]" />
                <span className="num text-[0.8125rem] text-ink-2">hoy</span>
              </div>
            </div>
            <div className="text-right">
              <FreshnessTag quote={quote} now={now} />
              <p className="mt-0.5 text-[0.6875rem] text-ink-3">Recibido {formatDateTime(quote.fetchedAt)}</p>
            </div>
          </div>

          <SegmentedControl className="mt-5" size="sm" label="Periodo del gráfico" options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />
          <div className="mt-4" style={{ minHeight: CHART_HEIGHT }}>
            <ChartArea symbol={asset.symbol} period={period} quote={quote} />
          </div>

          <div className="mt-5">
            <Stats quote={quote} entry={entry} />
          </div>
        </>
      ) : (
        <p className="py-10 text-center text-[0.875rem] text-ink-3">{entry?.error ? ERROR_TEXT[entry.error.kind] : "Cargando cotización…"}</p>
      )}

      {asset.note && (
        <p className="mt-4 flex gap-2 rounded-xl bg-surface-muted px-3.5 py-3 text-[0.75rem] text-ink-2">
          <Info size={14} strokeWidth={1.9} className="mt-px shrink-0 text-ink-3" aria-hidden />
          {asset.note}
        </p>
      )}

      <DialogActions className="mt-5">
        {custom && (
          <Button variant="ghost" icon={<Trash2 size={15} strokeWidth={1.75} />} onClick={() => onRemove(asset.symbol)} className="mr-auto">
            Quitar de la lista
          </Button>
        )}
        <Button icon={<GitCompareArrows size={15} strokeWidth={1.9} />} onClick={() => onCompare(asset.symbol)} disabled={comparing}>
          {comparing ? "En comparación" : "Comparar"}
        </Button>
        <Button variant="primary" icon={<Star size={15} strokeWidth={1.9} fill={favorite ? "currentColor" : "none"} />} onClick={() => onToggleFavorite(asset.symbol)} aria-pressed={favorite}>
          {favorite ? "En favoritos" : "Añadir a favoritos"}
        </Button>
      </DialogActions>
    </div>
  );
}
