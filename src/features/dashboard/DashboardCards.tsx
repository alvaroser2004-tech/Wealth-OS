"use client";

import { NavLink as Link } from "@/components/layout/NavLink";
import { ArrowRight, ListPlus, PieChart, Target } from "lucide-react";
import { AllocationChart, AllocationLegend } from "@/components/charts/AllocationChart";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState, List, ProgressBar } from "@/components/ui/misc";
import { toneClass } from "@/components/ui/Amount";
import { GoalSummary } from "@/features/goals/GoalSummary";
import { TransactionRow } from "@/features/transactions/TransactionRow";
import { useDataStore } from "@/lib/data/store";
import { useUIStore } from "@/lib/data/ui-store";
import { isGoalActive } from "@/lib/finance/goals";
import { useAccountMap, useAllocation, useFormat, useMonthCashFlow, useMonthTopCategories, usePerformance, useTotals } from "@/lib/hooks/useFinance";
import { formatMonthLong, todayISO } from "@/lib/utils/dates";
import { cn } from "@/lib/utils/cn";

export function SeeAll({ href, label }: { readonly href: string; readonly label: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 rounded-lg text-[0.8125rem] font-medium text-ink-2 hover:text-ink">
      {label}
      <ArrowRight size={14} strokeWidth={1.75} />
    </Link>
  );
}

export function AllocationCard() {
  const slices = useAllocation();
  const totals = useTotals();
  const performance = usePerformance();
  const { money, percent } = useFormat();
  const hasAssets = slices.some((s) => s.share > 0);

  return (
    <Card className="flex flex-col">
      <CardHeader title="Distribución" description="Peso de cada tipo de activo" />
      {hasAssets ? (
        <div className="flex flex-1 flex-col justify-between gap-6 px-5 pt-5 pb-5 sm:px-6 sm:pb-6">
          <AllocationChart slices={slices} centerLabel="Total" centerCents={totals.netWorth} />
          <AllocationLegend slices={slices} />
          {performance.returnRate !== null && (
            <p className="rounded-xl bg-surface-muted px-3 py-2.5 text-[0.75rem] text-ink-2">
              Rentabilidad de tus inversiones:{" "}
              <span className={cn("num font-medium", toneClass(performance.gain))}>
                {money(performance.gain, { signed: true })} ({percent(performance.returnRate, { signed: true })})
              </span>
            </p>
          )}
        </div>
      ) : (
        <EmptyState icon={<PieChart size={20} strokeWidth={1.75} />} title="Sin activos todavía" description="Añade cuentas, efectivo o inversiones para ver cómo se reparte tu patrimonio." action={<SeeAll href="/patrimonio" label="Ir a Patrimonio" />} />
      )}
    </Card>
  );
}

const TOP_CATEGORIES = 3;

export function MonthCard() {
  const flow = useMonthCashFlow();
  const topCategories = useMonthTopCategories(TOP_CATEGORIES);
  const { money, percent } = useFormat();
  const monthName = formatMonthLong(todayISO());
  const rate = flow.savingsRate;

  const rows = [
    { label: "Ingresos", value: flow.income, className: "text-positive", signed: true },
    { label: "Gastos", value: -flow.expenses, className: "text-ink", signed: true },
  ];

  return (
    <Card className="flex flex-col">
      <CardHeader title="Este mes" description={<span className="first-letter:uppercase">{monthName}</span>} />
      <div className="flex flex-1 flex-col px-5 pt-5 pb-5 sm:px-6 sm:pb-6">
        <dl className="space-y-3">
          {rows.map((r) => (
            <div key={r.label} className="flex items-baseline justify-between">
              <dt className="text-[0.8125rem] text-ink-2">{r.label}</dt>
              <dd className={cn("num text-[0.9375rem] font-medium", r.className)}>{money(r.value, { signed: r.signed })}</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between border-t border-line pt-3">
            <dt className="text-[0.8125rem] font-medium text-ink">Ahorro</dt>
            <dd className={cn("num text-[1.25rem] font-semibold tracking-[-0.02em]", toneClass(flow.savings))}>{money(flow.savings, { signed: true })}</dd>
          </div>
        </dl>

        {!!topCategories.length && (
          <div className="mt-6">
            <p className="eyebrow">Mayores gastos</p>
            <ul className="mt-3 space-y-3">
              {topCategories.map((c) => (
                <li key={c.category}>
                  <div className="flex items-baseline justify-between text-[0.8125rem]">
                    <span className="text-ink">{c.category}</span>
                    <span className="num text-ink-2">{money(c.total)}</span>
                  </div>
                  <ProgressBar thin className="mt-1.5" value={c.share} label={`Peso de ${c.category} en los gastos del mes`} />
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-auto pt-6">
          <div className="flex items-baseline justify-between">
            <span className="text-[0.8125rem] text-ink-2">Tasa de ahorro</span>
            <span className="num text-[0.9375rem] font-semibold">{rate === null ? "—" : percent(rate)}</span>
          </div>
          <ProgressBar className="mt-2" value={rate ?? 0} tone={rate !== null && rate < 0 ? "negative" : "positive"} label="Tasa de ahorro sobre ingresos" />
          <p className="mt-2 text-[0.75rem] text-ink-3">
            {rate === null ? "Sin ingresos registrados este mes." : "Porcentaje de tus ingresos que no has gastado. Las transferencias internas no cuentan."}
          </p>
        </div>
      </div>
    </Card>
  );
}

const RECENT_COUNT = 6;

export function RecentTransactionsCard() {
  const transactions = useDataStore((s) => s.transactions);
  const accounts = useAccountMap();
  const openEdit = useUIStore((s) => s.openEditTransaction);
  const openNew = useUIStore((s) => s.openNewTransaction);
  const recent = [...transactions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, RECENT_COUNT);

  return (
    <Card>
      <CardHeader title="Últimos movimientos" action={!!recent.length && <SeeAll href="/movimientos" label="Ver todos" />} />
      {recent.length ? (
        <List className="px-3 pt-3 pb-3 sm:px-4">
          {recent.map((t) => (
            <TransactionRow key={t.id} transaction={t} accounts={accounts} onSelect={openEdit} />
          ))}
        </List>
      ) : (
        <EmptyState
          icon={<ListPlus size={20} strokeWidth={1.75} />}
          title="Aún no hay movimientos"
          description="Registra ingresos, gastos o transferencias entre tus cuentas."
          action={
            <Button variant="primary" size="sm" onClick={() => openNew()}>
              Añadir movimiento
            </Button>
          }
        />
      )}
    </Card>
  );
}

const GOALS_ON_DASHBOARD = 3;

export function GoalsCard() {
  const goals = useDataStore((s) => s.goals);
  const active = goals.filter(isGoalActive).slice(0, GOALS_ON_DASHBOARD);

  return (
    <Card className="flex flex-col">
      <CardHeader title="Objetivos de ahorro" action={!!goals.length && <SeeAll href="/objetivos" label="Ver todos" />} />
      {active.length ? (
        <ul className="grid grid-cols-1 flex-1 content-start gap-6 px-5 pt-5 pb-6 sm:grid-cols-2 sm:px-6 lg:grid-cols-1">
          {active.map((g) => (
            <li key={g.id}>
              <GoalSummary goal={g} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={<Target size={20} strokeWidth={1.75} />}
          title={goals.length ? "Todos tus objetivos están completados" : "Sin objetivos activos"}
          description="Define una meta, como un fondo de emergencia o un viaje, y sigue su progreso."
          action={<SeeAll href="/objetivos" label="Crear objetivo" />}
        />
      )}
    </Card>
  );
}
