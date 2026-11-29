"use client";

import { CheckCircle2 } from "lucide-react";
import { Badge, ProgressBar } from "@/components/ui/misc";
import type { Goal } from "@/lib/data/types";
import { computeGoalProgress, type GoalProgress } from "@/lib/finance/goals";
import { useFormat } from "@/lib/hooks/useFinance";
import { todayISO } from "@/lib/utils/dates";

const STATUS_BADGE: Record<GoalProgress["status"], { label: string; tone: "positive" | "negative" | "neutral" } | null> = {
  completed: { label: "Completado", tone: "positive" },
  overdue: { label: "Fecha superada", tone: "negative" },
  on_track: null,
  open: null,
};

/** Name, progress bar, % complete and what is left. */
export function GoalSummary({ goal }: { readonly goal: Goal }) {
  const { money, percent, date } = useFormat();
  const p = computeGoalProgress(goal, todayISO());
  const badge = STATUS_BADGE[p.status];

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate text-[0.875rem] font-medium text-ink">
            {p.status === "completed" && <CheckCircle2 size={15} className="shrink-0 text-positive" aria-hidden />}
            {goal.name}
          </p>
          <p className="num mt-0.5 text-[0.75rem] text-ink-2">
            {money(goal.saved)} de {money(goal.target)}
          </p>
        </div>
        {badge ? <Badge tone={badge.tone}>{badge.label}</Badge> : <span className="num text-[0.8125rem] font-medium text-ink">{percent(p.progress, { digits: 0 })}</span>}
      </div>
      <ProgressBar className="mt-3" value={p.progress} tone={p.status === "completed" ? "positive" : "neutral"} label={`Progreso de ${goal.name}`} />
      <p className="mt-2 text-[0.75rem] text-ink-3">
        {p.status === "completed" ? "Objetivo alcanzado" : `Faltan ${money(p.remaining)}`}
        {goal.deadline && p.status !== "completed" && ` · hasta el ${date(goal.deadline)}`}
        {p.monthlyNeeded !== null && ` · ${money(p.monthlyNeeded)}/mes`}
      </p>
    </div>
  );
}
