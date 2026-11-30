"use client";

import { ArrowDown, ArrowUp, Clock, Moon } from "lucide-react";
import { useEffect, useState } from "react";
import { DELAYED_AFTER_MIN, freshness } from "@/lib/markets/analytics";
import { isCryptoSymbol } from "@/lib/markets/catalog";
import type { AssetQuote, PricePoint } from "@/lib/markets/types";
import { useFormat } from "@/lib/hooks/useFinance";
import { cn } from "@/lib/utils/cn";

const LOCALE = "es-ES";
const LARGE_PRICE = 1000;
const SMALL_PRICE = 1;
const DIGITS_LARGE = 2;
const DIGITS_NORMAL = 2;
const DIGITS_SMALL = 4;
const MINUTES_PER_HOUR = 60;
const CLOCK_TICK_MS = 30_000;

const priceDigits = (value: number): number => {
  if (Math.abs(value) >= LARGE_PRICE) return DIGITS_LARGE;
  return Math.abs(value) < SMALL_PRICE ? DIGITS_SMALL : DIGITS_NORMAL;
};

/** Price in the asset's own currency; unknown currency codes fall back to "123,45 XYZ". */
export function formatPrice(value: number, currency: string): string {
  const digits = priceDigits(value);
  try {
    return new Intl.NumberFormat(LOCALE, { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: "always" })
      .format(value)
      .replace("-", "−");
  } catch {
    return `${new Intl.NumberFormat(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)} ${currency}`;
  }
}

const PCT_DIGITS = 2;
const pctFormatter = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: PCT_DIGITS, maximumFractionDigits: PCT_DIGITS });
/** Absolute value with "%"; the sign is carried by the arrow and colour. */
export const formatPctAbs = (pct: number): string => `${pctFormatter.format(Math.abs(pct))} %`;

const timeFormatter = new Intl.DateTimeFormat(LOCALE, { hour: "2-digit", minute: "2-digit" });
const dateTimeFormatter = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const formatTime = (t: number): string => timeFormatter.format(t);
export const formatDateTime = (t: number): string => dateTimeFormatter.format(t).replace(".", "");

/** Re-renders every 30 s so "hace N min" stays true without per-frame work. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function ageLabel(minutes: number): string {
  if (minutes < 1) return "ahora";
  if (minutes < MINUTES_PER_HOUR) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  return `hace ${hours} h`;
}

/** ↑ 1,23 % / ↓ 0,40 % with colour; "—" when unknown. */
export function Change({ pct, className, strong = false }: { readonly pct: number | null; readonly className?: string; readonly strong?: boolean }) {
  const { settings } = useFormat();
  if (pct === null || !Number.isFinite(pct)) return <span className={cn("num text-ink-3", className)}>—</span>;
  if (settings.hideAmounts) return <span className={cn("num text-ink-3", className)}>•• %</span>;
  const up = pct >= 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span className={cn("num inline-flex items-center gap-0.5", strong ? "font-semibold" : "font-medium", up ? "text-positive" : "text-negative", className)}>
      <Icon size={12} strokeWidth={2.4} aria-hidden />
      <span className="sr-only">{up ? "sube" : "baja"}</span>
      {formatPctAbs(pct)}
    </span>
  );
}

/** Price respecting privacy mode. */
export function Price({ value, currency, className }: { readonly value: number | null; readonly currency: string; readonly className?: string }) {
  const { settings } = useFormat();
  if (value === null) return <span className={cn("num text-ink-3", className)}>—</span>;
  return <span className={cn("num", className)}>{settings.hideAmounts ? `•••• ${currency}` : formatPrice(value, currency)}</span>;
}

/**
 * Where the number comes from, always next to it: session open (with the provider's quote
 * time), delayed (older than DELAYED_AFTER_MIN while the market is open) or last close.
 */
export function FreshnessTag({ quote, now, compact = false }: { readonly quote: AssetQuote; readonly now: number; readonly compact?: boolean }) {
  const f = freshness(quote, now);
  const crypto = isCryptoSymbol(quote.symbol);
  const time = f.ageMinutes > MINUTES_PER_HOUR * DAY_HOURS ? formatDateTime(quote.quotedAt) : formatTime(quote.quotedAt);
  const labels = {
    open: { dot: "bg-positive", text: crypto ? `Mercado 24 h · ${time}` : `Mercado abierto · ${time}`, title: `Cotización de las ${time} (${ageLabel(f.ageMinutes)})` },
    delayed: { dot: "bg-warning", text: `Con retraso · ${time}`, title: `La última cotización recibida es de hace más de ${DELAYED_AFTER_MIN} min (${ageLabel(f.ageMinutes)})` },
    closed: { dot: "bg-ink-3", text: `Último cierre · ${formatDateTime(quote.quotedAt)}`, title: "Mercado cerrado: el precio corresponde a la última sesión" },
  } as const;
  const label = labels[f.kind];
  const Icon = f.kind === "closed" ? Moon : Clock;
  return (
    <span className="inline-flex items-center gap-1.5 text-[0.6875rem] text-ink-3" title={label.title}>
      {compact ? <span className={cn("h-1.5 w-1.5 rounded-full", label.dot)} aria-hidden /> : <Icon size={11} strokeWidth={2} aria-hidden />}
      <span>{label.text}</span>
    </span>
  );
}
const DAY_HOURS = 24;

const SPARK_WIDTH = 100;
const SPARK_HEIGHT = 32;
const SPARK_PADDING = 2;
const BOTH_SIDES = 2;
const MIN_SPARK_POINTS = 2;

/** Tiny static trend line for cards (plain SVG: cheap enough for a grid of them). */
export function Sparkline({ points, className }: { readonly points: readonly PricePoint[]; readonly className?: string }) {
  if (points.length < MIN_SPARK_POINTS) return <div className={cn("h-8", className)} aria-hidden />;
  const values = points.map((p) => p.c);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const first = points[0]?.t ?? 0;
  const width = (points.at(-1)?.t ?? 1) - first || 1;
  const d = points
    .map((p, i) => {
      const x = ((p.t - first) / width) * SPARK_WIDTH;
      const y = SPARK_PADDING + (1 - (p.c - min) / span) * (SPARK_HEIGHT - SPARK_PADDING * BOTH_SIDES);
      return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join("");
  const up = (values.at(-1) ?? 0) >= (values[0] ?? 0);
  return (
    <svg viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`} preserveAspectRatio="none" className={cn("h-8 w-full overflow-visible", className)} aria-hidden>
      <path d={d} fill="none" stroke={up ? "var(--trend-up)" : "var(--trend-down)"} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
