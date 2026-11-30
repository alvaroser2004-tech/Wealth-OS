"use client";

import { memo, useCallback, useId, useMemo, useRef, useState, type CSSProperties } from "react";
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
import type { MonthlyFlow } from "@/lib/finance/cashflow";
import { useFormat } from "@/lib/hooks/useFinance";
import { formatMonthLong } from "@/lib/utils/dates";
import { ChartTooltipCard, TooltipRow, TrendDelta } from "./ChartTooltip";
import { CROSSHAIR, EndpointDot } from "./NetWorthChart";
import { useDeferredMount } from "./useDeferredMount";
import { TRACE_DELAY_MS, useLineTrace } from "./useLineTrace";

const DEFAULT_HEIGHT = 240;
const Y_AXIS_WIDTH = 56;
const HEADROOM = 1.18;
const MARGIN_TOP = 12;
const MARGIN_RIGHT = 8;
const AXIS_FONT_SIZE = 11;
const DOT_RADIUS = 4.5;
const DOT_RING = 2.5;
const LINE_WIDTH = 2.25;
const GRADIENT_TOP_OPACITY = 0.2;
const DASH = "3 5";
/** Built after the net worth chart and the donut: one chart per task. */
const CASHFLOW_MOUNT_FRAMES = 7;
/** On a range change nothing else is being built: one frame is enough. */
const QUICK_MOUNT_FRAMES = 1;
const SERIES_KEYS = ["income", "expenses"] as const;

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
const monthShort = new Intl.DateTimeFormat("es-ES", { month: "short" });

export const SERIES = {
  income: { label: "Ingresos", color: "var(--series-income)" },
  expenses: { label: "Gastos", color: "var(--series-expense)" },
} as const;
type SeriesKey = keyof typeof SERIES;

type IndexedFlow = MonthlyFlow & { readonly index: number };

function FlowTooltip({
  active,
  payload,
  series,
}: TooltipContentProps & { readonly series: readonly MonthlyFlow[] }) {
  const { money } = useFormat();
  const row = payload?.[0]?.payload as IndexedFlow | undefined; // Recharts types payload rows as `any`; rows are IndexedFlow objects.
  if (!active || !row) return null;
  const previous = series[row.index - 1];
  return (
    <ChartTooltipCard title={formatMonthLong(row.month)}>
      <TooltipRow
        color={SERIES.income.color}
        label="Ingresos"
        value={money(row.income)}
      >
        {previous && (
          <TrendDelta current={row.income} previous={previous.income} />
        )}
      </TooltipRow>
      <TooltipRow
        color={SERIES.expenses.color}
        label="Gastos"
        value={money(row.expenses)}
      >
        {previous && (
          <TrendDelta
            current={row.expenses}
            previous={previous.expenses}
            upIsGood={false}
          />
        )}
      </TooltipRow>
    </ChartTooltipCard>
  );
}

interface CashFlowChartProps {
  readonly series: readonly MonthlyFlow[];
  readonly height?: number;
  /** Delay before the dots set off (shorter after a range change). */
  readonly traceDelay?: number;
  /** A range change: the chart is built at once instead of queuing behind the section's other charts. */
  readonly quick?: boolean;
}

/**
 * Monthly income vs expenses. On entry two dots travel from the first month to the last,
 * drawing each line (and its soft fill) behind them; they arrive together. Transfers are never counted.
 */
export const CashFlowChart = memo(function CashFlowChart({
  series,
  height = DEFAULT_HEIGHT,
  traceDelay = TRACE_DELAY_MS,
  quick = false,
}: CashFlowChartProps) {
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const mounted = useDeferredMount(quick ? QUICK_MOUNT_FRAMES : CASHFLOW_MOUNT_FRAMES);
  const [arrived, setArrived] = useState(false);
  const handleArrival = useCallback(() => setArrived(true), []);
  useLineTrace(container, mounted, handleArrival, undefined, traceDelay);
  const { money, settings } = useFormat();
  const max =
    Math.max(1, ...series.flatMap((m) => [m.income, m.expenses])) * HEADROOM;
  const data: IndexedFlow[] = useMemo(
    () => series.map((m, index) => ({ ...m, index })),
    [series],
  );
  const gradient = (key: SeriesKey): string => `${id}-${key}`;
  const last = series.at(-1);

  return (
    <div
      ref={container}
      style={{ height }}
      className="trace-pending relative w-full"
      role="img"
      aria-label="Gráfico de ingresos y gastos por mes"
    >
      {/* One dot per line, in the same order as the areas below. */}
      {SERIES_KEYS.map((key) => (
        <span
          key={key}
          className="trace-dot"
          style={{ "--trace-color": SERIES[key].color } as CSSProperties /* Custom property, not in CSSProperties' keys. */}
          aria-hidden
        />
      ))}
      {mounted && (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={CHART_MARGIN}>
            <defs>
              {(Object.keys(SERIES) as SeriesKey[]).map((key) => (
                <linearGradient
                  key={key}
                  id={gradient(key)}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={SERIES[key].color}
                    stopOpacity={GRADIENT_TOP_OPACITY}
                  />
                  <stop
                    offset="100%"
                    stopColor={SERIES[key].color}
                    stopOpacity={0}
                  />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--grid-dash)"
              strokeDasharray={DASH}
            />
            {series.map((m) => (
              <ReferenceLine
                key={m.month}
                x={m.month}
                stroke="var(--grid-dash)"
              />
            ))}
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tickMargin={12}
              tick={AXIS_TICK}
              tickFormatter={(d: string) =>
                monthShort.format(new Date(`${d}T12:00:00`)).replace(".", "")
              }
            />
            <YAxis
              width={Y_AXIS_WIDTH}
              tickLine={false}
              axisLine={false}
              tickCount={4}
              domain={[0, max]}
              tick={AXIS_TICK}
              tickFormatter={(v: number) =>
                settings.hideAmounts ? "" : money(v, { compact: true })
              }
            />
            <Tooltip
              content={(props) => <FlowTooltip {...props} series={series} />}
              cursor={CROSSHAIR}
              isAnimationActive={false}
            />
            {SERIES_KEYS.map((key) => (
              <Area
                key={key}
                type="monotone"
                dataKey={key}
                name={SERIES[key].label}
                stroke={SERIES[key].color}
                strokeWidth={LINE_WIDTH}
                strokeLinecap="round"
                fill={`url(#${gradient(key)})`}
                isAnimationActive={false}
                activeDot={{
                  r: DOT_RADIUS,
                  strokeWidth: DOT_RING,
                  stroke: "var(--surface)",
                  fill: SERIES[key].color,
                }}
              />
            ))}
            {arrived &&
              last &&
              SERIES_KEYS.map((key) => (
                <ReferenceDot
                  key={key}
                  x={last.month}
                  y={last[key]}
                  ifOverflow="visible"
                  shape={(props: { cx?: number; cy?: number }) => (
                    <EndpointDot cx={props.cx} cy={props.cy} color={SERIES[key].color} pulse />
                  )}
                />
              ))}
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
});
