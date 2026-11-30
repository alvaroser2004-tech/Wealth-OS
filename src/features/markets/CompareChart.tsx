"use client";

import { useMemo } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import { ChartTooltipCard, TooltipRow } from "@/components/charts/ChartTooltip";
import { CROSSHAIR } from "@/components/charts/NetWorthChart";
import { Skeleton } from "@/components/ui/misc";
import { downsample, normalize, type Period } from "@/lib/markets/analytics";
import { useSeries, type SeriesState } from "@/lib/markets/feed";
import type { PricePoint } from "@/lib/markets/types";
import { Change } from "./format";
import { ERROR_TEXT } from "./status";

/** Same categorical hues as the rest of the app's charts (checked for contrast in both themes). */
export const COMPARE_COLORS = ["var(--series-bank)", "var(--series-cash)", "var(--series-investments)"] as const;
export const MAX_COMPARE = COMPARE_COLORS.length;

const LOCALE = "es-ES";
const HEIGHT = 260;
const MAX_ROWS = 320;
const LINE_WIDTH = 2;
const AXIS_FONT_SIZE = 11;
const Y_AXIS_WIDTH = 52;
const TICK_GAP = 36;
const MARGIN_TOP = 12;
const MARGIN_RIGHT = 8;
const PCT_DIGITS = 1;
const TOOLTIP_DIGITS = 2;
const DASH = "3 5";
const SECOND_SLOT = 1;
const THIRD_SLOT = 2;

const AXIS_TICK = { fill: "var(--ink-tertiary)", fontSize: AXIS_FONT_SIZE } as const;
const CHART_MARGIN = { top: MARGIN_TOP, right: MARGIN_RIGHT, bottom: 0, left: 0 } as const;
const INTRADAY: readonly Period[] = ["1D", "1W"];
const pctAxis = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: PCT_DIGITS, signDisplay: "exceptZero" });
const pctTooltip = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: TOOLTIP_DIGITS, maximumFractionDigits: TOOLTIP_DIGITS, signDisplay: "exceptZero" });

type Row = { readonly t: number } & Readonly<Record<string, number | null>>;

/**
 * One row per timestamp present in any series. Each series holds its last value until its next
 * point (markets close at different times; crypto trades at weekends) and is empty before it starts.
 */
function mergeSeries(series: readonly { readonly symbol: string; readonly points: readonly PricePoint[] }[]): Row[] {
  const times = [...new Set(series.flatMap((s) => s.points.map((p) => p.t)))].sort((a, b) => a - b);
  const sampled = downsample(
    times.map((t) => ({ t, c: 0 })),
    MAX_ROWS,
  ).map((p) => p.t);
  return sampled.map((t) => ({ t, ...Object.fromEntries(series.map((s) => [s.symbol, s.points.findLast((p) => p.t <= t)?.c ?? null])) }));
}

interface CompareChartProps {
  readonly symbols: readonly string[];
  readonly names: Readonly<Record<string, string>>;
  readonly period: Period;
}

function CompareTooltip({ active, payload, label, names, period }: TooltipContentProps & { readonly names: Readonly<Record<string, string>>; readonly period: Period }) {
  if (!active || !payload?.length || typeof label !== "number") return null;
  const format = new Intl.DateTimeFormat(LOCALE, INTRADAY.includes(period) ? { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", year: "numeric" });
  return (
    <ChartTooltipCard title={format.format(label).replace(".", "")}>
      {payload.map((row) => (
        <TooltipRow key={String(row.dataKey)} color={String(row.color)} label={names[String(row.dataKey)] ?? String(row.dataKey)} value={typeof row.value === "number" ? `${pctTooltip.format(row.value)} %` : "—"} />
      ))}
    </ChartTooltipCard>
  );
}

/**
 * Percent change of up to three assets from the start of the period, on one axis:
 * the fair way to compare a 60 000 USD coin with a 60 USD ETF.
 */
export function CompareChart({ symbols, names, period }: CompareChartProps) {
  // Fixed number of hook calls: one slot per possible line.
  const a = useSeries(symbols[0] ?? null, period);
  const b = useSeries(symbols[SECOND_SLOT] ?? null, period);
  const c = useSeries(symbols[THIRD_SLOT] ?? null, period);
  const states: readonly SeriesState[] = [a, b, c];
  const ready = symbols.map((symbol, i) => ({ symbol, state: states[i] }));
  const loaded = ready.flatMap(({ symbol, state }) => (state?.points?.length ? [{ symbol, points: normalize(state.points) }] : []));
  const key = loaded.map((s) => `${s.symbol}:${s.points.length}:${s.points.at(-1)?.t}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` identifies the loaded data; `loaded` is rebuilt every render.
  const rows = useMemo(() => mergeSeries(loaded), [key]);
  const pending = ready.some(({ state }) => state?.loading);
  const failed = ready.filter(({ state }) => state?.error);
  const format = new Intl.DateTimeFormat(LOCALE, INTRADAY.includes(period) ? { hour: "2-digit", minute: "2-digit" } : { month: "short", year: "2-digit" });

  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1.5">
        {symbols.map((symbol, i) => {
          const points = loaded.find((s) => s.symbol === symbol)?.points;
          return (
            <li key={symbol} className="flex items-center gap-2 text-[0.8125rem]">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: COMPARE_COLORS[i] }} aria-hidden />
              <span className="font-medium text-ink">{names[symbol] ?? symbol}</span>
              <Change pct={points?.at(-1)?.c ?? null} />
            </li>
          );
        })}
      </ul>
      {rows.length > 1 ? (
        <div key={`${period}|${symbols.join(",")}`} className="chart-in" style={{ height: HEIGHT }} role="img" aria-label={`Comparación de ${symbols.map((s) => names[s] ?? s).join(", ")} en ${period}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={CHART_MARGIN}>
              <CartesianGrid vertical={false} stroke="var(--grid-dash)" strokeDasharray={DASH} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickLine={false}
                axisLine={false}
                minTickGap={TICK_GAP}
                tickMargin={10}
                tick={AXIS_TICK}
                tickFormatter={(t: number) => format.format(t).replace(".", "")}
              />
              <YAxis width={Y_AXIS_WIDTH} orientation="right" tickLine={false} axisLine={false} tickCount={5} tick={AXIS_TICK} tickFormatter={(v: number) => `${pctAxis.format(v)} %`} />
              <ReferenceLine y={0} stroke="var(--border-strong)" />
              <Tooltip content={(props) => <CompareTooltip {...props} names={names} period={period} />} cursor={CROSSHAIR} isAnimationActive={false} />
              {symbols.map((symbol, i) => (
                <Line key={symbol} type="monotone" dataKey={symbol} stroke={COMPARE_COLORS[i]} strokeWidth={LINE_WIDTH} dot={false} connectNulls isAnimationActive={false} strokeLinecap="round" />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="flex items-center justify-center text-[0.8125rem] text-ink-3" style={{ height: HEIGHT }}>
          {pending ? <Skeleton className="h-full w-full" /> : "Sin histórico suficiente para comparar."}
        </div>
      )}
      {failed.length > 0 && (
        <p className="mt-2 text-[0.75rem] text-ink-3">
          {failed.map(({ symbol, state }) => `${names[symbol] ?? symbol}: ${state?.error ? ERROR_TEXT[state.error.kind] : ""}`).join(" · ")}
        </p>
      )}
    </div>
  );
}
