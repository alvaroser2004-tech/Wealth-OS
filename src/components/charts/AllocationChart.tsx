"use client";

import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
} from "recharts";
import type { AllocationSlice } from "@/lib/finance/summary";
import type { Cents } from "@/lib/finance/money";
import { useFormat } from "@/lib/hooks/useFinance";
import { CountUp } from "./CountUp";
import { useDeferredMount } from "./useDeferredMount";

export const SERIES_COLORS: Record<AllocationSlice["key"], string> = {
  bank: "var(--series-bank)",
  cash: "var(--series-cash)",
  investments: "var(--series-investments)",
};

const INNER_RADIUS = "70%";
const OUTER_RADIUS = "100%";
/** Angular gap between segments, in degrees. */
const SEGMENT_GAP_DEG = 3;
const CORNER_RADIUS = 7;
const START_ANGLE = 90;
const FULL_TURN = 360;
/** Built after the net worth chart, so the section's first frames are not spent on every chart at once. */
const DONUT_MOUNT_FRAMES = 4;

function SliceTooltip({ active, payload }: TooltipContentProps) {
  const { money, percent } = useFormat();
  const slice = payload?.[0]?.payload as AllocationSlice | undefined; // Recharts types payload rows as `any`; rows are AllocationSlice objects.
  if (!active || !slice) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-[0.75rem] shadow-[var(--shadow-raised)]">
      <p className="text-ink-2">{slice.label}</p>
      <p className="num font-semibold text-ink">
        {money(slice.value)} · {percent(slice.share)}
      </p>
    </div>
  );
}

interface AllocationChartProps {
  readonly slices: readonly AllocationSlice[];
  readonly centerLabel: string;
  readonly centerCents: Cents;
}

/** Donut whose ring sweeps clockwise from twelve o'clock on entry (`.donut-sweep`: a CSS mask, no per-frame JS). */
export function AllocationChart({
  slices,
  centerLabel,
  centerCents,
}: AllocationChartProps) {
  const mounted = useDeferredMount(DONUT_MOUNT_FRAMES);
  const visible = slices.filter((s) => s.share > 0);
  return (
    <div
      className="relative mx-auto aspect-square w-full max-w-[13.5rem]"
      role="img"
      aria-label="Distribución del patrimonio por tipo de activo"
    >
      {mounted && (
        <div className="donut-sweep h-full w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={visible as AllocationSlice[]}
              dataKey="value"
              nameKey="label"
              innerRadius={INNER_RADIUS}
              outerRadius={OUTER_RADIUS}
              startAngle={START_ANGLE}
              endAngle={START_ANGLE - FULL_TURN}
              paddingAngle={visible.length > 1 ? SEGMENT_GAP_DEG : 0}
              cornerRadius={CORNER_RADIUS}
              stroke="none"
              isAnimationActive={false}
            >
              {visible.map((s) => (
                <Cell key={s.key} fill={SERIES_COLORS[s.key]} />
              ))}
            </Pie>
            <Tooltip content={SliceTooltip} isAnimationActive={false} />
          </PieChart>
        </ResponsiveContainer>
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[0.75rem] font-medium text-ink-2">
          {centerLabel}
        </span>
        <span className="num text-[1.375rem] font-semibold tracking-[-0.03em]">
          <CountUp cents={centerCents} compact />
        </span>
        <span className="num text-[0.6875rem] text-ink-3">100 %</span>
      </div>
    </div>
  );
}

/** Legend doubles as the table view: label, amount and share for every slice. */
export function AllocationLegend({
  slices,
}: {
  readonly slices: readonly AllocationSlice[];
}) {
  const { money, percent } = useFormat();
  return (
    <ul className="space-y-3">
      {slices.map((s) => (
        <li key={s.key} className="flex items-center gap-3 text-[0.8125rem]">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ background: SERIES_COLORS[s.key] }}
            aria-hidden
          />
          <span className="flex-1 text-ink-2">{s.label}</span>
          <span className="num font-medium text-ink">{money(s.value)}</span>
          <span className="num w-12 text-right text-ink-3">
            {percent(s.share, { digits: 0 })}
          </span>
        </li>
      ))}
    </ul>
  );
}
