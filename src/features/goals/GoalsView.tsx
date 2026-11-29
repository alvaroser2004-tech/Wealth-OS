"use client";

import { Pencil, Plus, PlusCircle, Target, Trash2 } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState, ProgressBar } from "@/components/ui/misc";
import { toast } from "@/components/ui/Toast";
import { useDataStore } from "@/lib/data/store";
import type { Goal } from "@/lib/data/types";
import { isGoalActive } from "@/lib/finance/goals";
import { sumCents } from "@/lib/finance/money";
import { useFormat } from "@/lib/hooks/useFinance";
import { ContributionForm, GoalForm } from "./GoalForms";
import { GoalSummary } from "./GoalSummary";
import { CountUp } from "@/components/charts/CountUp";

type DialogState =
  | { readonly mode: "closed" }
  | { readonly mode: "form"; readonly editing: Goal | null }
  | { readonly mode: "contribute"; readonly goal: Goal };

const DIALOG_TITLE: Record<DialogState["mode"], (state: DialogState) => string> = {
  closed: () => "",
  form: (s) => (s.mode === "form" && s.editing ? "Editar objetivo" : "Nuevo objetivo"),
  contribute: (s) => (s.mode === "contribute" ? s.goal.name : ""),
};

function GoalCard({ goal, onEdit, onContribute, onDelete }: { readonly goal: Goal; readonly onEdit: () => void; readonly onContribute: () => void; readonly onDelete: () => void }) {
  const active = isGoalActive(goal);
  return (
    <Card className="flex flex-col px-5 pt-5 pb-3 sm:px-6 sm:pt-6">
      <div className="flex-1">
        <GoalSummary goal={goal} />
      </div>
      <div className="mt-4 -ml-2 flex items-center gap-1 border-t border-line pt-3">
        {active && (
          <Button variant="ghost" size="sm" icon={<PlusCircle size={15} strokeWidth={1.75} />} onClick={onContribute}>
            Aportar
          </Button>
        )}
        <Button variant="ghost" size="sm" icon={<Pencil size={14} strokeWidth={1.75} />} onClick={onEdit}>
          Editar
        </Button>
        <Button variant="ghost" size="sm" iconOnly aria-label={`Eliminar ${goal.name}`} className="ml-auto" icon={<Trash2 size={15} strokeWidth={1.75} />} onClick={onDelete} />
      </div>
    </Card>
  );
}

export function GoalsView() {
  const goals = useDataStore((s) => s.goals);
  const deleteGoal = useDataStore((s) => s.deleteGoal);
  const restoreGoal = useDataStore((s) => s.restoreGoal);
  const { money, percent } = useFormat();
  const [dialog, setDialog] = useState<DialogState>({ mode: "closed" });
  const close = () => setDialog({ mode: "closed" });

  const active = goals.filter(isGoalActive);
  const completed = goals.filter((g) => !isGoalActive(g));
  const totalSaved = sumCents(active.map((g) => g.saved));
  const totalTarget = sumCents(active.map((g) => g.target));

  const remove = (goal: Goal) => {
    const result = deleteGoal(goal.id);
    if (!result.ok) return toast.error(result.error);
    toast.success(`"${goal.name}" eliminado`, { label: "Deshacer", onClick: () => restoreGoal(result.value) });
  };

  const renderGrid = (list: readonly Goal[]) => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
      {list.map((g) => (
        <GoalCard
          key={g.id}
          goal={g}
          onEdit={() => setDialog({ mode: "form", editing: g })}
          onContribute={() => setDialog({ mode: "contribute", goal: g })}
          onDelete={() => remove(g)}
        />
      ))}
    </div>
  );

  return (
    <>
      <PageHeader
        title="Objetivos de ahorro"
        description="Define metas y sigue cuánto te falta para alcanzarlas."
        actions={
          <Button variant="primary" icon={<Plus size={17} strokeWidth={2} />} onClick={() => setDialog({ mode: "form", editing: null })}>
            Nuevo objetivo
          </Button>
        }
      />

      {goals.length ? (
        <div className="flex flex-col gap-8">
          {!!active.length && (
            <>
              <Card className="px-5 py-5 sm:px-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="eyebrow">Ahorrado en objetivos activos</p>
                    <p className="display-md num mt-1.5">
                      <CountUp cents={totalSaved} /> <span className="text-[1rem] font-medium text-ink-3">de {money(totalTarget)}</span>
                    </p>
                  </div>
                  <span className="num text-[0.9375rem] font-semibold">{percent(totalTarget ? totalSaved / totalTarget : 0, { digits: 0 })}</span>
                </div>
                <ProgressBar className="mt-4" value={totalTarget ? totalSaved / totalTarget : 0} label="Progreso total de los objetivos activos" />
              </Card>
              <section aria-labelledby="active-goals">
                <h2 id="active-goals" className="mb-3 text-[0.9375rem] font-semibold">
                  Activos
                </h2>
                {renderGrid(active)}
              </section>
            </>
          )}
          {!!completed.length && (
            <section aria-labelledby="completed-goals">
              <h2 id="completed-goals" className="mb-3 text-[0.9375rem] font-semibold">
                Completados
              </h2>
              {renderGrid(completed)}
            </section>
          )}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={<Target size={20} strokeWidth={1.75} />}
            title="Crea tu primer objetivo"
            description="Por ejemplo, un fondo de emergencia de seis meses de gastos o la entrada de una vivienda."
            action={
              <Button variant="primary" size="sm" onClick={() => setDialog({ mode: "form", editing: null })}>
                Nuevo objetivo
              </Button>
            }
          />
        </Card>
      )}

      <Dialog open={dialog.mode !== "closed"} onClose={close} title={DIALOG_TITLE[dialog.mode](dialog)}>
        {dialog.mode === "form" && <GoalForm editing={dialog.editing} onDone={close} />}
        {dialog.mode === "contribute" && <ContributionForm goal={dialog.goal} onDone={close} />}
      </Dialog>
    </>
  );
}
