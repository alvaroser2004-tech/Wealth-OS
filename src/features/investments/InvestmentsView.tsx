"use client";

import { LineChart, Plus, RefreshCw, Trash2, TrendingUp } from "lucide-react";
import { useState } from "react";
import { toneClass } from "@/components/ui/Amount";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Badge, EmptyState, List, ProgressBar } from "@/components/ui/misc";
import { toast } from "@/components/ui/Toast";
import { useDataStore } from "@/lib/data/store";
import { INVESTMENT_TYPES, type Investment, type InvestmentType } from "@/lib/data/types";
import { computePerformance } from "@/lib/finance/summary";
import { sumCents } from "@/lib/finance/money";
import { useFormat, usePerformance } from "@/lib/hooks/useFinance";
import { cn } from "@/lib/utils/cn";
import { InvestmentForm } from "./InvestmentForm";
import { CountUp } from "@/components/charts/CountUp";

function PerformanceSummary() {
  const perf = usePerformance();
  const { money, percent } = useFormat();
  const stats = [
    { label: "Cantidad invertida", value: money(perf.invested), tone: undefined },
    {
      label: "Rentabilidad",
      value: `${money(perf.gain, { signed: true })}${perf.returnRate === null ? "" : ` · ${percent(perf.returnRate, { signed: true })}`}`,
      tone: toneClass(perf.gain),
    },
  ];
  return (
    <Card className="grid grid-cols-1 gap-6 px-5 py-5 sm:grid-cols-[1.4fr_1fr_1fr] sm:items-end sm:px-6 sm:py-6">
      <div>
        <p className="eyebrow">Valor actual de la cartera</p>
        <p className="display-md num mt-1.5"><CountUp cents={perf.value} /></p>
      </div>
      {stats.map((s) => (
        <div key={s.label}>
          <p className="eyebrow">{s.label}</p>
          <p className={cn("num mt-1 text-[1.0625rem] font-semibold tracking-[-0.015em]", s.tone)}>{s.value}</p>
        </div>
      ))}
    </Card>
  );
}

function ByTypeCard({ investments }: { readonly investments: readonly Investment[] }) {
  const { money, percent } = useFormat();
  const total = sumCents(investments.map((i) => i.currentValue));
  const groups = (Object.keys(INVESTMENT_TYPES) as InvestmentType[])
    .map((type) => {
      const items = investments.filter((i) => i.type === type);
      return { type, value: sumCents(items.map((i) => i.currentValue)), perf: computePerformance(items), count: items.length };
    })
    .filter((g) => g.count)
    .sort((a, b) => b.value - a.value);

  return (
    <Card>
      <CardHeader title="Por tipo de inversión" />
      <ul className="space-y-4 px-5 pt-5 pb-6 sm:px-6">
        {groups.map((g) => (
          <li key={g.type}>
            <div className="flex items-baseline justify-between gap-3 text-[0.8125rem]">
              <span className="text-ink">{INVESTMENT_TYPES[g.type]}</span>
              <span className="num text-ink-2">
                {money(g.value)} · {percent(total ? g.value / total : 0, { digits: 0 })}
              </span>
            </div>
            <ProgressBar thin className="mt-1.5" value={total ? g.value / total : 0} label={`Peso de ${INVESTMENT_TYPES[g.type]}`} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

const ROADMAP = [
  { icon: RefreshCw, title: "Cartera valorada con cotizaciones", text: "Vincular tus posiciones a los precios de Mercados para que su valor se actualice solo." },
  { icon: LineChart, title: "Aportaciones y rentabilidad anualizada", text: "Registrar compras periódicas y calcular TWR/TIR." },
];

function RoadmapCard() {
  return (
    <Card>
      <CardHeader title="Próximamente" description="Previsto para futuras versiones. Aún no disponible." />
      <ul className="space-y-4 px-5 pt-5 pb-6 sm:px-6">
        {ROADMAP.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3">
            <Icon size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-ink-3" aria-hidden />
            <div>
              <p className="text-[0.8125rem] font-medium text-ink-2">{title}</p>
              <p className="text-[0.75rem] text-ink-3">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

type DialogState = { readonly open: false } | { readonly open: true; readonly editing: Investment | null };

export function InvestmentsView() {
  const investments = useDataStore((s) => s.investments);
  const deleteInvestment = useDataStore((s) => s.deleteInvestment);
  const restoreInvestment = useDataStore((s) => s.restoreInvestment);
  const { money, percent, date } = useFormat();
  const [dialog, setDialog] = useState<DialogState>({ open: false });
  const close = () => setDialog({ open: false });
  const sorted = [...investments].sort((a, b) => b.currentValue - a.currentValue);

  const remove = (investment: Investment) => {
    const result = deleteInvestment(investment.id);
    if (!result.ok) return toast.error(result.error);
    toast.success(`${investment.name} eliminada`, { label: "Deshacer", onClick: () => restoreInvestment(result.value) });
  };

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[0.8125rem] text-ink-2">Tus inversiones, con lo invertido y su valor actual. Los valores se actualizan manualmente.</p>
        <Button variant="primary" size="sm" className="self-start sm:self-auto" icon={<Plus size={15} strokeWidth={2} />} onClick={() => setDialog({ open: true, editing: null })}>
          Añadir inversión
        </Button>
      </div>

      {investments.length ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
          <div className="lg:col-span-12">
            <PerformanceSummary />
          </div>
          <Card className="self-start lg:col-span-8">
            <CardHeader title="Activos" description={`${investments.length} ${investments.length === 1 ? "inversión" : "inversiones"}`} />
            <List className="px-3 pt-3 pb-3 sm:px-4">
              {sorted.map((inv) => {
                const perf = computePerformance([inv]);
                return (
                  <li key={inv.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDialog({ open: true, editing: inv })}
                      aria-label={`Editar ${inv.name}`}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-3 text-left transition-colors duration-150 hover:bg-surface-muted"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[0.875rem] font-medium">{inv.name}</span>
                          <Badge className="hidden sm:inline-flex">{INVESTMENT_TYPES[inv.type]}</Badge>
                        </span>
                        <span className="num mt-0.5 block truncate text-[0.75rem] text-ink-2">
                          Invertido {money(inv.invested)} · {date(inv.updatedAt)}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="num block text-[0.9375rem] font-medium">{money(inv.currentValue)}</span>
                        <span className={cn("num mt-0.5 block text-[0.75rem] font-medium", toneClass(perf.gain))}>
                          {money(perf.gain, { signed: true })}
                          {perf.returnRate !== null && ` · ${percent(perf.returnRate, { signed: true })}`}
                        </span>
                      </span>
                    </button>
                    <Button variant="ghost" size="sm" iconOnly aria-label={`Eliminar ${inv.name}`} icon={<Trash2 size={15} strokeWidth={1.75} />} onClick={() => remove(inv)} />
                  </li>
                );
              })}
            </List>
          </Card>
          <div className="flex flex-col gap-4 lg:col-span-4 lg:gap-5">
            <ByTypeCard investments={investments} />
            <RoadmapCard />
          </div>
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={<TrendingUp size={20} strokeWidth={1.75} />}
            title="Aún no hay inversiones"
            description="Registra fondos, ETF, acciones, planes de pensiones o cualquier otro activo con lo invertido y su valor actual."
            action={
              <Button variant="primary" size="sm" onClick={() => setDialog({ open: true, editing: null })}>
                Añadir inversión
              </Button>
            }
          />
        </Card>
      )}

      <Dialog open={dialog.open} onClose={close} title={dialog.open && dialog.editing ? "Editar inversión" : "Nueva inversión"}>
        {dialog.open && <InvestmentForm editing={dialog.editing} onDone={close} />}
      </Dialog>
    </>
  );
}
