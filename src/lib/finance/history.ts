import type { Account, Currency, Investment, Transaction } from "@/lib/data/types";
import { addDays, addMonths, daysBetween, type ISODate } from "@/lib/utils/dates";
import { netDeltaFor } from "./ledger";
import { sumCents, type Cents } from "./money";
import { accountsInCurrency } from "./summary";

const MONTHS_IN_QUARTER = 3;
const MONTHS_IN_HALF_YEAR = 6;
const MONTHS_IN_YEAR = 12;

export const HISTORY_RANGES = {
  "1M": { label: "1 M", months: 1 },
  "3M": { label: "3 M", months: MONTHS_IN_QUARTER },
  "6M": { label: "6 M", months: MONTHS_IN_HALF_YEAR },
  "1Y": { label: "1 A", months: MONTHS_IN_YEAR },
  ALL: { label: "Todo", months: null },
} as const satisfies Record<string, { label: string; months: number | null }>;
export type HistoryRange = keyof typeof HISTORY_RANGES;

export interface NetWorthPoint {
  readonly date: ISODate;
  readonly bank: Cents;
  readonly cash: Cents;
  readonly investments: Cents;
  readonly total: Cents;
}

/** Upper bound on chart points; keeps the line smooth without thousands of SVG nodes. */
const MAX_POINTS = 92;

/** Oldest date that has data: first movement or first valuation. */
export function earliestDataDate(transactions: readonly Transaction[], investments: readonly Investment[], today: ISODate): ISODate {
  const dates = [...transactions.map((t) => t.date), ...investments.flatMap((i) => i.valuations.map((v) => v.date))];
  return dates.reduce((min, d) => (d < min ? d : min), today);
}

export function rangeStart(range: HistoryRange, today: ISODate, earliest: ISODate): ISODate {
  const { months } = HISTORY_RANGES[range];
  if (months !== null) return addMonths(today, -months);
  const MIN_SPAN_MONTHS = -1;
  const minimumStart = addMonths(today, MIN_SPAN_MONTHS);
  return earliest < minimumStart ? earliest : minimumStart;
}

/** Evenly spaced sample dates in [from, to], always including both ends. */
export function sampleDates(from: ISODate, to: ISODate, maxPoints: number = MAX_POINTS): ISODate[] {
  const span = Math.max(0, daysBetween(from, to));
  const step = Math.max(1, Math.ceil(span / (maxPoints - 1)));
  const count = Math.floor(span / step) + 1;
  const dates = Array.from({ length: count }, (_, i) => addDays(from, i * step));
  return dates.at(-1) === to ? dates : [...dates, to];
}

/** Value of an investment at the end of `date`: the latest valuation on or before it, else 0 (it did not exist yet). */
export function investmentValueAt(investment: Investment, date: ISODate): Cents {
  const known = investment.valuations.filter((v) => v.date <= date);
  return known.at(-1)?.value ?? 0;
}

/**
 * Reconstructs net worth over time from real data.
 *
 * Current account balances are the source of truth. The balance at the end of day `d`
 * is the current balance minus every movement dated after `d`. Investments use their
 * valuation history. Only accounts in the main currency are counted.
 */
export function buildNetWorthHistory(params: {
  readonly accounts: readonly Account[];
  readonly investments: readonly Investment[];
  readonly transactions: readonly Transaction[];
  readonly currency: Currency;
  readonly range: HistoryRange;
  readonly today: ISODate;
}): NetWorthPoint[] {
  const { investments, transactions, currency, range, today } = params;
  const accounts = accountsInCurrency(params.accounts, currency);
  const bankIds = new Set(accounts.filter((a) => a.kind === "bank").map((a) => a.id));
  const cashIds = new Set(accounts.filter((a) => a.kind === "cash").map((a) => a.id));
  const currentBank = sumCents(accounts.filter((a) => a.kind === "bank").map((a) => a.balance));
  const currentCash = sumCents(accounts.filter((a) => a.kind === "cash").map((a) => a.balance));

  const from = rangeStart(range, today, earliestDataDate(transactions, investments, today));
  const dates = sampleDates(from, today);
  const relevant = transactions.filter((t) => t.date > from);

  return dates.map((date) => {
    const later = relevant.filter((t) => t.date > date);
    const bank = currentBank - sumCents(later.map((t) => netDeltaFor(t, bankIds)));
    const cash = currentCash - sumCents(later.map((t) => netDeltaFor(t, cashIds)));
    const invested = sumCents(investments.map((i) => investmentValueAt(i, date)));
    return { date, bank, cash, investments: invested, total: bank + cash + invested };
  });
}

export interface HistoryChange {
  readonly absolute: Cents;
  /** Relative change vs. the first point, or null when the start was 0. */
  readonly relative: number | null;
}

export function historyChange(points: readonly NetWorthPoint[]): HistoryChange {
  const first = points.at(0)?.total ?? 0;
  const last = points.at(-1)?.total ?? 0;
  const absolute = last - first;
  return { absolute, relative: first ? absolute / Math.abs(first) : null };
}
