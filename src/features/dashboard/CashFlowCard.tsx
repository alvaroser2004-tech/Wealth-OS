"use client";

import { useState } from "react";
import { CashFlowChart, SERIES } from "@/components/charts/CashFlowChart";
import { TrendDelta, TrendPill } from "@/components/charts/ChartTooltip";
import { CountUp } from "@/components/charts/CountUp";
import { Card } from "@/components/ui/Card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { relativeChange, totalsOf } from "@/lib/finance/cashflow";
import { useFormat, useMonthlyCashFlow } from "@/lib/hooks/useFinance";

const PERIODS = [
  { value: "6", label: "6 meses" },
  { value: "12", label: "12 meses" },
] as const;
type Period = (typeof PERIODS)[number]["value"];

/** Income vs expenses per month, with the period's savings and how it compares to the period before. */
export function CashFlowCard() {
  const [period, setPeriod] = useState<Period>("6");
  const { current, previous } = useMonthlyCashFlow(Number(period));
  const now = totalsOf(current);
  const before = totalsOf(previous);
  const { percent } = useFormat();

  const legend = [
    { key: "income", value: now.income, previous: before.income, upIsGood: true },
    { key: "expenses", value: now.expenses, previous: before.expenses, upIsGood: false },
  ] as const;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-4 px-5 pt-5 sm:px-6 sm:pt-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Ingresos y gastos</h2>
            <p className="mt-0.5 text-[0.8125rem] text-ink-2">Ahorro del periodo y comparación con el anterior</p>
          </div>
          <SegmentedControl label="Periodo" options={PERIODS} value={period} onChange={setPeriod} size="sm" className="w-44 shrink-0" />
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          <div className="flex items-center gap-3">
            <p className="display-md num">
              <CountUp cents={now.savings} signed />
            </p>
            <TrendPill change={relativeChange(now.savings, before.savings)} />
          </div>
          <span className="hidden h-10 w-px bg-line sm:block" aria-hidden />
          <dl className="flex gap-6">
            {legend.map((item) => (
              <div key={item.key}>
                <dt className="flex items-center gap-1.5 text-[0.75rem] text-ink-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: SERIES[item.key].color }} aria-hidden />
                  {SERIES[item.key].label}
                </dt>
                <dd className="mt-0.5 flex items-center gap-2 text-[0.9375rem]">
                  <span className="num font-semibold">
                    <CountUp cents={item.value} />
                  </span>
                  <TrendDelta current={item.value} previous={item.previous} upIsGood={item.upIsGood} className="text-[0.8125rem]" />
                </dd>
              </div>
            ))}
          </dl>
        </div>
        {now.savingsRate !== null && (
          <p className="-mt-1 text-[0.75rem] text-ink-3">
            Has ahorrado el {percent(now.savingsRate, { digits: 0 })} de tus ingresos. Las transferencias entre tus cuentas no cuentan.
          </p>
        )}
      </div>
      <div className="mt-4 pr-3 pb-4 pl-1 sm:pr-4">
        <CashFlowChart series={current} />
      </div>
    </Card>
  );
}
