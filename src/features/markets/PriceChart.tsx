"use client";

import { memo, useCallback, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import { ChartTooltipCard, TooltipRow, TrendDelta } from "@/components/charts/ChartTooltip";
import { CROSSHAIR, TREND_COLOR } from "@/components/charts/NetWorthChart";
import { useLineTrace } from "@/components/charts/useLineTrace";
import { useDeferredMount } from "@/components/charts/useDeferredMount";
import type { Period } from "@/lib/markets/analytics";
import type { PricePoint } from "@/lib/markets/types";
import { useFormat } from "@/lib/hooks/useFinance";
import { cn } from "@/lib/utils/cn";
import { formatPrice } from "./format";

const LOCALE = "es-ES";
const AXIS_FORMATS: Record<Period, Intl.DateTimeFormatOptions> = {
  "1D": { hour: "2-digit", minute: "2-digit" },
  "1W": { weekday: "short", day: "numeric" },
  "1M": { day: "numeric", month: "short" },
  "3M": { day: "numeric", month: "short" },
  "6M": { month: "short" },
  "1Y": { month: "short", year: "2-digit" },
  ALL: { year: "numeric" },
};
const TOOLTIP_FORMATS: Record<Period, Intl.DateTimeFormatOptions> = {
  "1D": { weekday: "short", hour: "2-digit", minute: "2-digit" },
  "1W": { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" },
  "1M": { day: "numeric", month: "short", year: "numeric" },
  "3M": { day: "numeric", month: "short", year: "numeric" },
  "6M": { day: "numeric", month: "short", year: "numeric" },
  "1Y": { day: "numeric", month: "short", year: "numeric" },
  ALL: { day: "numeric", month: "short", year: "numeric" },
};
const formatWith = (options: Intl.DateTimeFormatOptions) => (t: number): string => new Intl.DateTimeFormat(LOCALE, options).format(t).replace(".", "");

const DEFAULT_HEIGHT = 260;
const DOMAIN_PADDING = 0.08;
const MARGIN_TOP = 12;
const MARGIN_RIGHT = 8;
const AXIS_FONT_SIZE = 11;
const Y_AXIS_WIDTH = 68;
const DOT_RADIUS = 5;
const DOT_RING = 2.5;
const LINE_WIDTH = 2.25;
const GRADIENT_TOP_OPACITY = 0.2;
const TICK_GAP = 36;
const DASH = "3 5";
/** Period changes trace almost at once; the first open waits for the sheet to settle. */
const TRACE_DELAY_MS = 120;

const CHART_MARGIN = { top: MARGIN_TOP, right: MARGIN_RIGHT, bottom: 0, left: 0 } as const;
const AXIS_TICK = { fill: "var(--ink-tertiary)", fontSize: AXIS_FONT_SIZE } as const;

interface PriceChartProps {
  readonly points: readonly PricePoint[];
  readonly currency: string;
  readonly period: Period;
  readonly height?: number;
}

function PriceTooltip({ active, payload, period, currency, start }: TooltipContentProps & { readonly period: Period; readonly currency: string; readonly start: number }) {
  const { settings } = useFormat();
  const point = payload?.[0]?.payload as PricePoint | undefined; // Recharts types payload rows as `any`; rows are PricePoint objects.
  if (!active || !point) return null;
  return (
    <ChartTooltipCard title={formatWith(TOOLTIP_FORMATS[period])(point.t)}>
      <TooltipRow color="var(--ink)" label="Precio" value={settings.hideAmounts ? "••••" : formatPrice(point.c, currency)} strong>
        <TrendDelta current={point.c} previous={start} />
      </TooltipRow>
    </ChartTooltipCard>
  );
}

/**
 * Price over a period, Stocks-style: green when the period is up, red when down.
 * Each mount (asset or period change) is traced by a dot from the first point to the last.
 */
export const PriceChart = memo(function PriceChart({ points, currency, period, height = DEFAULT_HEIGHT }: PriceChartProps) {
  const gradientId = useId();
  const container = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLSpanElement>(null);
  const mounted = useDeferredMount();
  const [arrived, setArrived] = useState(false);
  const handleArrival = useCallback(() => setArrived(true), []);
  useLineTrace(container, dot, mounted, handleArrival, undefined, TRACE_DELAY_MS);
  const { settings } = useFormat();

  const first = points[0]?.c ?? 0;
  const last = points.at(-1);
  const color = TREND_COLOR[(last?.c ?? 0) >= first ? "up" : "down"];
  const domain = useMemo(() => {
    const values = points.map((p) => p.c);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max((max - min) * DOMAIN_PADDING, Math.abs(max) * DOMAIN_PADDING * DOMAIN_PADDING);
    return [min - pad, max + pad] as const;
  }, [points]);
  const tickFormat = formatWith(AXIS_FORMATS[period]);

  return (
    <div
      ref={container}
      style={{ height, "--trace-color": color } as CSSProperties /* Custom property, not in CSSProperties' keys. */}
      className={cn("relative w-full", "trace-pending")}
      role="img"
      aria-label={`Gráfico de precio, periodo ${period}`}
    >
      <span ref={dot} className="trace-dot" aria-hidden />
      {mounted && (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points as PricePoint[]} margin={CHART_MARGIN}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={GRADIENT_TOP_OPACITY} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--grid-dash)" strokeDasharray={DASH} />
            <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickLine={false} axisLine={false} minTickGap={TICK_GAP} tickMargin={10} tick={AXIS_TICK} tickFormatter={tickFormat} />
            <YAxis
              width={Y_AXIS_WIDTH}
              orientation="right"
              tickLine={false}
              axisLine={false}
              tickCount={4}
              domain={[domain[0], domain[1]]}
              tick={AXIS_TICK}
              tickFormatter={(v: number) => (settings.hideAmounts ? "" : formatPrice(v, currency))}
            />
            <Tooltip content={(props) => <PriceTooltip {...props} period={period} currency={currency} start={first} />} cursor={CROSSHAIR} isAnimationActive={false} />
            <Area
              type="monotone"
              dataKey="c"
              stroke={color}
              strokeWidth={LINE_WIDTH}
              strokeLinecap="round"
              fill={`url(#${gradientId})`}
              isAnimationActive={false}
              activeDot={{ r: DOT_RADIUS, strokeWidth: DOT_RING, stroke: "var(--surface)", fill: color }}
            />
            {arrived && last && (
              <ReferenceDot
                x={last.t}
                y={last.c}
                ifOverflow="visible"
                shape={(props: { cx?: number; cy?: number }) =>
                  props.cx === undefined || props.cy === undefined ? <g /> : <circle cx={props.cx} cy={props.cy} r={DOT_RADIUS} fill={color} stroke="var(--surface)" strokeWidth={DOT_RING} />
                }
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
});
