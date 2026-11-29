"use client";

import {
  memo,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { NetWorthPoint } from "@/lib/finance/history";
import { useFormat } from "@/lib/hooks/useFinance";
import { formatDayMonth, formatMonthYear } from "@/lib/utils/dates";
import { cn } from "@/lib/utils/cn";
import { ChartTooltipCard, TooltipRow, TrendDelta } from "./ChartTooltip";
import { useDeferredMount } from "./useDeferredMount";
import { useLineTrace } from "./useLineTrace";

export type Trend = "up" | "down";
export const TREND_COLOR: Record<Trend, string> = {
  up: "var(--trend-up)",
  down: "var(--trend-down)",
};

interface NetWorthChartProps {
  readonly points: readonly NetWorthPoint[];
  readonly trend: Trend;
  /** Draw the line with a travelling dot on mount (section entry). Off for range changes. */
  readonly trace: boolean;
  /** The dot's animation, so a headline figure can follow the same clock. */
  readonly onTraceStart?: (dotAnimation: Animation) => void;
  readonly onTraceEnd?: () => void;
  /** Wait before the dot sets off: longer on section entry (let the slide finish), short on range changes. */
  readonly traceDelay?: number;
  readonly height?: number;
}

const DEFAULT_HEIGHT = 260;
const MONTH_LABEL_THRESHOLD_DAYS = 120;
const Y_AXIS_WIDTH = 60;
const DOMAIN_PADDING = 0.12;
const MARGIN_TOP = 12;
const MARGIN_RIGHT = 8;
const AXIS_FONT_SIZE = 11;
const DOT_RADIUS = 5;
const DOT_RING = 2.5;
const LINE_WIDTH = 2.25;
const GRADIENT_TOP_OPACITY = 0.22;
const MS_PER_DAY = 86_400_000;
const MONTH_KEY_LENGTH = "YYYY-MM".length;
const DASH = "3 5";
const CURSOR_OPACITY = 0.7;
export const CROSSHAIR = {
  stroke: "var(--ink)",
  strokeWidth: 1,
  strokeOpacity: CURSOR_OPACITY,
} as const;

const CHART_MARGIN = {
  top: MARGIN_TOP,
  right: MARGIN_RIGHT,
  bottom: 0,
  left: 0,
} as const;
const AXIS_TICK = {
  fill: "var(--ink-tertiary)",
  fontSize: AXIS_FONT_SIZE,
} as const;

const daysSpan = (points: readonly NetWorthPoint[]): number =>
  (Date.parse(points.at(-1)?.date ?? "") - Date.parse(points[0]?.date ?? "")) /
  MS_PER_DAY;

function NetWorthTooltip({
  active,
  payload,
  start,
}: TooltipContentProps & { readonly start: number }) {
  const { money, date } = useFormat();
  const point = payload?.[0]?.payload as NetWorthPoint | undefined; // Recharts types payload rows as `any`; rows are NetWorthPoint objects.
  if (!active || !point) return null;
  return (
    <ChartTooltipCard title={date(point.date)}>
      <TooltipRow
        color="var(--ink)"
        label="Patrimonio"
        value={money(point.total)}
        strong
      >
        <TrendDelta current={point.total} previous={start} />
      </TooltipRow>
      <div className="my-1.5 h-px bg-line" />
      <TooltipRow
        color="var(--series-bank)"
        label="Cuentas"
        value={money(point.bank)}
      />
      <TooltipRow
        color="var(--series-cash)"
        label="Efectivo"
        value={money(point.cash)}
      />
      <TooltipRow
        color="var(--series-investments)"
        label="Inversiones"
        value={money(point.investments)}
      />
    </ChartTooltipCard>
  );
}

/** Today's value: a ringed dot, with one soft pulse when the tracing dot has just arrived. */
function EndpointDot({
  cx,
  cy,
  color,
  pulse,
}: {
  readonly cx?: number;
  readonly cy?: number;
  readonly color: string;
  readonly pulse: boolean;
}) {
  if (cx === undefined || cy === undefined) return null;
  return (
    <g>
      {pulse && (
        <circle
          className="endpoint-pulse"
          cx={cx}
          cy={cy}
          r={DOT_RADIUS}
          fill={color}
        />
      )}
      <circle
        cx={cx}
        cy={cy}
        r={DOT_RADIUS}
        fill={color}
        stroke="var(--surface)"
        strokeWidth={DOT_RING}
      />
    </g>
  );
}

/**
 * Net worth over time, coloured by the period's direction (green up, red down) like Stocks.
 * On section entry a dot travels from the first day to today, drawing the line behind it.
 */
export const NetWorthChart = memo(function NetWorthChart({
  points,
  trend,
  trace,
  onTraceStart,
  onTraceEnd,
  traceDelay,
  height = DEFAULT_HEIGHT,
}: NetWorthChartProps) {
  const mounted = useDeferredMount();
  const gradientId = useId();
  const container = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLSpanElement>(null);
  const [arrived, setArrived] = useState(!trace);
  const handleArrival = useCallback(() => {
    setArrived(true);
    onTraceEnd?.();
  }, [onTraceEnd]);
  useLineTrace(container, dot, trace, handleArrival, onTraceStart, traceDelay);
  const { money, settings } = useFormat();
  const color = TREND_COLOR[trend];

  const { domain, monthTicks, useMonths } = useMemo(() => {
    const totals = points.map((p) => p.total);
    const min = Math.min(...totals);
    const max = Math.max(...totals);
    const pad = Math.max(
      (max - min) * DOMAIN_PADDING,
      Math.abs(max) * DOMAIN_PADDING * DOMAIN_PADDING,
      1,
    );
    const months =
      points.length > 1 && daysSpan(points) > MONTH_LABEL_THRESHOLD_DAYS;
    const ticks = months
      ? points
          .filter(
            (p, i) =>
              !i ||
              p.date.slice(0, MONTH_KEY_LENGTH) !==
                points[i - 1]?.date.slice(0, MONTH_KEY_LENGTH),
          )
          .map((p) => p.date)
      : undefined;
    return {
      domain: [min - pad, max + pad] as const,
      monthTicks: ticks,
      useMonths: months,
    };
  }, [points]);

  const start = points[0]?.total ?? 0;
  const last = points.at(-1);

  return (
    <div
      ref={container}
      style={
        {
          height,
          "--trace-color": color,
        } as CSSProperties /* Custom property, not in CSSProperties' keys. */
      }
      className={cn("relative w-full", trace && "trace-pending")}
      role="img"
      aria-label="Gráfico de evolución del patrimonio neto"
    >
      <span ref={dot} className="trace-dot" aria-hidden />
      {mounted && (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points as NetWorthPoint[]} margin={CHART_MARGIN}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={color}
                  stopOpacity={GRADIENT_TOP_OPACITY}
                />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--grid-dash)"
              strokeDasharray={DASH}
            />
            {monthTicks?.map((tick) => (
              <ReferenceLine key={tick} x={tick} stroke="var(--grid-dash)" />
            ))}
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              ticks={monthTicks}
              interval={useMonths ? "preserveStartEnd" : undefined}
              minTickGap={40}
              tickMargin={12}
              tick={AXIS_TICK}
              tickFormatter={(d: string) =>
                useMonths ? formatMonthYear(d) : formatDayMonth(d)
              }
            />
            <YAxis
              width={Y_AXIS_WIDTH}
              tickLine={false}
              axisLine={false}
              tickCount={4}
              domain={[domain[0], domain[1]]}
              tick={AXIS_TICK}
              tickFormatter={(v: number) =>
                settings.hideAmounts ? "" : money(v, { compact: true })
              }
            />
            <Tooltip
              content={(props) => <NetWorthTooltip {...props} start={start} />}
              cursor={CROSSHAIR}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="total"
              stroke={color}
              strokeWidth={LINE_WIDTH}
              strokeLinecap="round"
              fill={`url(#${gradientId})`}
              isAnimationActive={false}
              activeDot={{
                r: DOT_RADIUS,
                strokeWidth: DOT_RING,
                stroke: "var(--surface)",
                fill: color,
              }}
            />
            {arrived && last && (
              <ReferenceDot
                x={last.date}
                y={last.total}
                ifOverflow="visible"
                shape={(props: { cx?: number; cy?: number }) => (
                  <EndpointDot
                    cx={props.cx}
                    cy={props.cy}
                    color={color}
                    pulse={trace}
                  />
                )}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
});
