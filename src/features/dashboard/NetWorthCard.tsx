"use client";

import { NavLink as Link } from "@/components/layout/NavLink";
import { useCallback, useEffect, useRef, useState, type AnimationEvent } from "react";
import { NetWorthChart } from "@/components/charts/NetWorthChart";
import { TrendPill } from "@/components/charts/ChartTooltip";
import { CountUp } from "@/components/charts/CountUp";
import { EASINGS } from "@/components/charts/useGrowIn";
import { TRACE_DELAY_MS, TRACE_MS } from "@/components/charts/useLineTrace";
import type { Cents } from "@/lib/finance/money";
import { setText } from "@/lib/utils/dom";
import { SERIES_COLORS } from "@/components/charts/AllocationChart";
import { Card } from "@/components/ui/Card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { HISTORY_RANGES, historyChange, type HistoryRange } from "@/lib/finance/history";
import { useFormat, useNetWorthHistory, useTotals } from "@/lib/hooks/useFinance";
import { cn } from "@/lib/utils/cn";

const RANGE_OPTIONS = (Object.keys(HISTORY_RANGES) as HistoryRange[]).map((value) => ({ value, label: HISTORY_RANGES[value].label }));

const RANGE_PHRASE: Record<HistoryRange, string> = {
  "1M": "en el último mes",
  "3M": "en 3 meses",
  "6M": "en 6 meses",
  "1Y": "en el último año",
  ALL: "desde el inicio",
};

/** On a range change the new chart is already in place: the dot sets off almost at once. */
const RANGE_TRACE_DELAY_MS = 60;

/**
 * The headline figure counts up on the dot's own clock (its Animation's currentTime),
 * so both reach today's value on the same frame. Only this text re-renders per frame.
 */
function TracedFigure({ cents, animation, done }: { readonly cents: Cents; readonly animation: Animation | null; readonly done: boolean }) {
  const { money } = useFormat();
  const ref = useRef<HTMLSpanElement>(null);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!animation || done || !el) return;
    let frame = 0;
    const tick = () => {
      // Once the trace is over its animation is cancelled (no clock left): that means "arrived".
      const over = animation.playState === "idle" || animation.playState === "finished" || animation.currentTime === null;
      const time = Number(animation.currentTime ?? 0);
      const t = over ? 1 : Math.min(1, Math.max(0, (time - TRACE_DELAY_MS) / TRACE_MS));
      // Per frame: text only, written to the DOM (no React render).
      setText(el, money(Math.round(cents * EASINGS.inOut(t))));
      if (t < 1) frame = requestAnimationFrame(tick);
      else setFinished(true);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animation, done, cents, money]);

  return <span ref={ref}>{money(done || finished ? cents : 0)}</span>;
}

export function NetWorthCard() {
  /** What the control shows: answers the tap immediately. */
  const [range, setRange] = useState<HistoryRange>("6M");
  /** What the chart shows: swaps only after the old chart has faded out. */
  const [shown, setShown] = useState<HistoryRange>("6M");
  const [leaving, setLeaving] = useState(false);
  /** After a range change the headline no longer recounts (the value has not changed); the line is re-traced. */
  const [rangeChanged, setRangeChanged] = useState(false);
  const [traceAnimation, setTraceAnimation] = useState<Animation | null>(null);
  const [traceDone, setTraceDone] = useState(false);
  const handleTraceEnd = useCallback(() => setTraceDone(true), []);
  const totals = useTotals();
  const points = useNetWorthHistory(shown);
  const change = historyChange(points);
  const { money } = useFormat();
  const trend = change.absolute >= 0 ? "up" : "down";

  const breakdown = [
    { key: "bank", label: "Cuentas bancarias", value: totals.bank, href: "/patrimonio" },
    { key: "cash", label: "Efectivo", value: totals.cash, href: "/patrimonio" },
    { key: "investments", label: "Inversiones", value: totals.investments, href: "/inversiones" },
  ] as const;

  const trendTone = change.absolute >= 0 ? "text-positive" : "text-negative";

  const selectRange = (next: HistoryRange) => {
    setRange(next);
    setRangeChanged(true);
    if (next !== shown || leaving) setLeaving(true);
  };
  // Fires when the fade-out ends (own element only; chart internals animate too).
  const handleFadeEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || !leaving) return;
    setShown(range);
    setLeaving(false);
  };
  const fade = leaving ? "chart-out" : "chart-in";

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-5 px-5 pt-5 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:pt-6">
        <div>
          <p className="eyebrow">Patrimonio neto</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            {/* Counts up with the chart's reveal; tabular figures keep the width steady. */}
            <p className="display-xl num">
              <TracedFigure cents={totals.netWorth} animation={traceAnimation} done={traceDone || rangeChanged} />
            </p>
            <span key={`pill-${shown}`} className={fade}>
              <TrendPill change={change.relative} />
            </span>
          </div>
          <p key={`phrase-${shown}`} className={cn("mt-2 text-[0.8125rem] text-ink-2", fade)}>
            <span className={cn("num font-medium", change.absolute ? trendTone : "text-ink-2")}>{money(change.absolute, { signed: true })}</span>{" "}
            {RANGE_PHRASE[shown]}
          </p>
        </div>
        <SegmentedControl label="Periodo del gráfico" options={RANGE_OPTIONS} value={range} onChange={selectRange} size="sm" className="w-full sm:w-auto" />
      </div>

      <div className="mt-4 pr-2 pl-3 sm:pl-4">
        <div key={shown} className={fade} onAnimationEnd={handleFadeEnd}>
          <NetWorthChart
            points={points}
            trend={trend}
            trace
            traceDelay={rangeChanged ? RANGE_TRACE_DELAY_MS : TRACE_DELAY_MS}
            onTraceStart={rangeChanged ? undefined : setTraceAnimation}
            onTraceEnd={handleTraceEnd}
          />
        </div>
      </div>

      <ul className="mt-2 grid grid-cols-1 divide-y divide-line border-t border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {breakdown.map((item) => (
          <li key={item.key}>
          <Link href={item.href} className="block px-5 py-4 transition-colors duration-150 hover:bg-surface-muted sm:px-6">
            <span className="flex items-center gap-2 text-[0.75rem] text-ink-2">
              <span className="h-2 w-2 rounded-full" style={{ background: SERIES_COLORS[item.key] }} aria-hidden />
              {item.label}
            </span>
            <span className="num mt-1 block text-[1.0625rem] font-semibold tracking-[-0.015em]"><CountUp cents={item.value} /></span>
          </Link>
          </li>
        ))}
      </ul>

      {!!totals.excludedAccounts.length && (
        <p className="border-t border-line px-5 py-3 text-[0.75rem] text-ink-3 sm:px-6">
          {totals.excludedAccounts.length === 1 ? "1 cuenta" : `${totals.excludedAccounts.length} cuentas`} en otra moneda no se incluyen en el total. La conversión de divisas llegará en una próxima versión.
        </p>
      )}
    </Card>
  );
}
