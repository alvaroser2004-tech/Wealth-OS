"use client";

import { NavLink as Link } from "@/components/layout/NavLink";
import { ArrowRight } from "lucide-react";
import { SERIES_COLORS } from "@/components/charts/AllocationChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { toneClass } from "@/components/ui/Amount";
import { Card } from "@/components/ui/Card";
import { useAllocation, useFormat, usePerformance, useTotals } from "@/lib/hooks/useFinance";
import { cn } from "@/lib/utils/cn";
import { CountUp } from "@/components/charts/CountUp";
import { AccountsSection } from "./AccountsSection";

const PERCENT = 100;

function NetWorthBreakdown() {
  const totals = useTotals();
  const slices = useAllocation();
  const { money, percent } = useFormat();

  return (
    <Card className="px-5 py-5 sm:px-6 sm:py-6">
      <p className="eyebrow">Patrimonio neto</p>
      <p className="display-md num mt-1.5"><CountUp cents={totals.netWorth} /></p>
      <p className="mt-1 text-[0.75rem] text-ink-3">Calculado automáticamente: cuentas + efectivo + valor actual de las inversiones.</p>

      {/* Single stacked bar: share of each asset class, 2px surface gaps between segments. */}
      <div className="bar-reveal mt-5 flex h-2 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {slices
          .filter((s) => s.share > 0)
          .map((s) => (
            <div key={s.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${s.share * PERCENT}%`, background: SERIES_COLORS[s.key] }} />
          ))}
      </div>
      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {slices.map((s) => (
          <li key={s.key} className="flex items-center gap-2 text-[0.8125rem]">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: SERIES_COLORS[s.key] }} aria-hidden />
            <span className="text-ink-2">{s.label}</span>
            <span className="num ml-auto font-medium sm:ml-2">{money(s.value)}</span>
            <span className="num text-ink-3">{percent(s.share, { digits: 0 })}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function InvestmentsSummary() {
  const perf = usePerformance();
  const { money, percent } = useFormat();
  return (
    <Card>
      <Link href="/inversiones" className="flex items-center gap-4 rounded-[var(--radius-card)] px-5 py-5 transition-colors duration-150 hover:bg-surface-muted sm:px-6">
        <div className="min-w-0 flex-1">
          <p className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Inversiones</p>
          <p className="mt-0.5 text-[0.8125rem] text-ink-2">Gestiona tus activos, su valor y rentabilidad</p>
        </div>
        <div className="text-right">
          <p className="num text-[0.9375rem] font-medium">{money(perf.value)}</p>
          {perf.returnRate !== null && (
            <p className={cn("num text-[0.75rem] font-medium", toneClass(perf.gain))}>{percent(perf.returnRate, { signed: true })}</p>
          )}
        </div>
        <ArrowRight size={16} strokeWidth={1.75} className="shrink-0 text-ink-3" />
      </Link>
    </Card>
  );
}

export function WealthView() {
  return (
    <>
      <PageHeader title="Patrimonio" description="Todo lo que tienes, en un solo lugar." />
      <div className="flex flex-col gap-4 lg:gap-5">
        <NetWorthBreakdown />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
          <AccountsSection kind="bank" />
          <div className="flex flex-col gap-4 lg:gap-5">
            <AccountsSection kind="cash" />
            <InvestmentsSummary />
          </div>
        </div>
      </div>
    </>
  );
}
