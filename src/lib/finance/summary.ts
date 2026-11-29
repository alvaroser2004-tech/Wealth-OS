import type { Account, AccountKind, Currency, Investment, Transaction } from "@/lib/data/types";
import { startOfMonth, type ISODate } from "@/lib/utils/dates";
import { sumCents, type Cents } from "./money";

export interface WealthTotals {
  readonly bank: Cents;
  readonly cash: Cents;
  readonly investments: Cents;
  readonly netWorth: Cents;
  /** Accounts in another currency, left out of totals until FX conversion exists. */
  readonly excludedAccounts: readonly Account[];
}

export const accountsInCurrency = (accounts: readonly Account[], currency: Currency): Account[] =>
  accounts.filter((a) => a.currency === currency);

const totalOfKind = (accounts: readonly Account[], kind: AccountKind): Cents =>
  sumCents(accounts.filter((a) => a.kind === kind).map((a) => a.balance));

export function computeTotals(accounts: readonly Account[], investments: readonly Investment[], currency: Currency): WealthTotals {
  const counted = accountsInCurrency(accounts, currency);
  const bank = totalOfKind(counted, "bank");
  const cash = totalOfKind(counted, "cash");
  const invested = sumCents(investments.map((i) => i.currentValue));
  return {
    bank,
    cash,
    investments: invested,
    netWorth: bank + cash + invested,
    excludedAccounts: accounts.filter((a) => a.currency !== currency),
  };
}

export interface CashFlow {
  readonly income: Cents;
  readonly expenses: Cents;
  /** income − expenses */
  readonly savings: Cents;
  /** savings / income, or null when there is no income to compare against. */
  readonly savingsRate: number | null;
}

/** Income and expenses in [from, to]. Internal transfers are excluded by definition. */
export function computeCashFlow(
  transactions: readonly Transaction[],
  from: ISODate,
  to: ISODate,
  countedAccountIds?: ReadonlySet<string>,
): CashFlow {
  const inRange = transactions.filter(
    (t) => t.date >= from && t.date <= to && (!countedAccountIds || countedAccountIds.has(t.accountId)),
  );
  const income = sumCents(inRange.filter((t) => t.type === "income").map((t) => t.amount));
  const expenses = sumCents(inRange.filter((t) => t.type === "expense").map((t) => t.amount));
  const savings = income - expenses;
  return { income, expenses, savings, savingsRate: income ? savings / income : null };
}

export const computeMonthCashFlow = (
  transactions: readonly Transaction[],
  today: ISODate,
  countedAccountIds?: ReadonlySet<string>,
): CashFlow => computeCashFlow(transactions, startOfMonth(today), today, countedAccountIds);

export interface InvestmentPerformance {
  readonly invested: Cents;
  readonly value: Cents;
  readonly gain: Cents;
  /** gain / invested, or null when nothing was invested. */
  readonly returnRate: number | null;
}

export function computePerformance(investments: readonly Pick<Investment, "invested" | "currentValue">[]): InvestmentPerformance {
  const invested = sumCents(investments.map((i) => i.invested));
  const value = sumCents(investments.map((i) => i.currentValue));
  const gain = value - invested;
  return { invested, value, gain, returnRate: invested ? gain / invested : null };
}

export interface AllocationSlice {
  readonly key: "bank" | "cash" | "investments";
  readonly label: string;
  readonly value: Cents;
  /** Share of the positive total, 0..1. */
  readonly share: number;
}

export function computeAllocation(totals: WealthTotals): AllocationSlice[] {
  const slices = [
    { key: "bank", label: "Cuentas bancarias", value: totals.bank },
    { key: "cash", label: "Efectivo", value: totals.cash },
    { key: "investments", label: "Inversiones", value: totals.investments },
  ] as const;
  const positiveTotal = sumCents(slices.map((s) => Math.max(0, s.value)));
  return slices.map((s) => ({ ...s, share: positiveTotal ? Math.max(0, s.value) / positiveTotal : 0 }));
}

export interface CategoryTotal {
  readonly category: string;
  readonly total: Cents;
  /** Share of all expenses in the period, 0..1. */
  readonly share: number;
}

/** Expense totals per category in [from, to], largest first. */
export function topExpenseCategories(
  transactions: readonly Transaction[],
  from: ISODate,
  to: ISODate,
  limit: number,
  countedAccountIds?: ReadonlySet<string>,
): CategoryTotal[] {
  const expenses = transactions.filter(
    (t) => t.type === "expense" && t.date >= from && t.date <= to && (!countedAccountIds || countedAccountIds.has(t.accountId)),
  );
  const byCategory = expenses.reduce((map, t) => map.set(t.category, (map.get(t.category) ?? 0) + t.amount), new Map<string, Cents>());
  const total = sumCents([...byCategory.values()]);
  return [...byCategory.entries()]
    .map(([category, amount]) => ({ category, total: amount, share: total ? amount / total : 0 }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}
