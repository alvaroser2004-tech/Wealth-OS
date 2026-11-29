import type { Transaction } from "@/lib/data/types";
import { addMonths, startOfMonth, type ISODate } from "@/lib/utils/dates";
import { sumCents, type Cents } from "./money";
import { computeCashFlow } from "./summary";

const MONTH_KEY_LENGTH = "YYYY-MM".length;
const LAST_DAY_OF_ANY_MONTH = "31";

export interface MonthlyFlow {
  /** "YYYY-MM-01" of the month. */
  readonly month: ISODate;
  readonly income: Cents;
  readonly expenses: Cents;
  readonly savings: Cents;
}

/** Income and expenses for each of the last `months` calendar months, oldest first (current month included). */
export function monthlyCashFlow(
  transactions: readonly Transaction[],
  months: number,
  today: ISODate,
  countedAccountIds?: ReadonlySet<string>,
): MonthlyFlow[] {
  const current = startOfMonth(today);
  return Array.from({ length: months }, (_, i) => addMonths(current, i - months + 1)).map((month) => {
    const end = `${month.slice(0, MONTH_KEY_LENGTH)}-${LAST_DAY_OF_ANY_MONTH}`;
    const flow = computeCashFlow(transactions, month, end, countedAccountIds);
    return { month, income: flow.income, expenses: flow.expenses, savings: flow.savings };
  });
}

export interface PeriodTotals {
  readonly income: Cents;
  readonly expenses: Cents;
  readonly savings: Cents;
  /** savings / income, null without income. */
  readonly savingsRate: number | null;
}

export const totalsOf = (series: readonly MonthlyFlow[]): PeriodTotals => {
  const income = sumCents(series.map((m) => m.income));
  const expenses = sumCents(series.map((m) => m.expenses));
  const savings = income - expenses;
  return { income, expenses, savings, savingsRate: income ? savings / income : null };
};

/** Relative change from `previous` to `current`, or null when there is nothing to compare against. */
export const relativeChange = (current: Cents, previous: Cents): number | null =>
  previous ? (current - previous) / Math.abs(previous) : null;
