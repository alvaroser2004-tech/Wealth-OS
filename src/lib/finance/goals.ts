import type { Goal } from "@/lib/data/types";
import { daysBetween, type ISODate } from "@/lib/utils/dates";
import type { Cents } from "./money";

const AVG_DAYS_PER_MONTH = 30.4375;

export type GoalStatus = "completed" | "on_track" | "overdue" | "open";

export interface GoalProgress {
  /** 0..1, clamped. */
  readonly progress: number;
  readonly remaining: Cents;
  readonly status: GoalStatus;
  /** Whole days until the deadline (negative when past), null without deadline. */
  readonly daysLeft: number | null;
  /** Amount to save per month to hit the deadline, null without deadline or when done. */
  readonly monthlyNeeded: Cents | null;
}

export function computeGoalProgress(goal: Pick<Goal, "target" | "saved" | "deadline">, today: ISODate): GoalProgress {
  const remaining = Math.max(0, goal.target - goal.saved);
  const progress = goal.target ? Math.min(1, goal.saved / goal.target) : 0;
  const daysLeft = goal.deadline ? daysBetween(today, goal.deadline) : null;

  const completed = !remaining;
  const overdue = !completed && daysLeft !== null && daysLeft < 0;
  const months = daysLeft !== null ? Math.max(1, daysLeft / AVG_DAYS_PER_MONTH) : null;
  const monthlyNeeded = !completed && !overdue && months !== null ? Math.ceil(remaining / months) : null;

  const statuses: [GoalStatus, boolean][] = [
    ["completed", completed],
    ["overdue", overdue],
    ["on_track", daysLeft !== null],
  ];
  const status = statuses.find(([, matches]) => matches)?.[0] ?? "open";

  return { progress, remaining, status, daysLeft, monthlyNeeded };
}

export const isGoalActive = (goal: Pick<Goal, "target" | "saved">): boolean => goal.saved < goal.target;
