"use client";

import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useDataStore } from "@/lib/data/store";
import type { Account } from "@/lib/data/types";
import { monthlyCashFlow } from "@/lib/finance/cashflow";
import { buildNetWorthHistory, type HistoryRange } from "@/lib/finance/history";
import { formatMoney, formatPercent, type Cents } from "@/lib/finance/money";
import { accountsInCurrency, computeAllocation, computeMonthCashFlow, computePerformance, computeTotals, topExpenseCategories } from "@/lib/finance/summary";
import { formatDate, formatRelativeDate, startOfMonth, todayISO, type ISODate } from "@/lib/utils/dates";

const MASK = "••••";
const CURRENCY_SYMBOLS: Record<Account["currency"], string> = { EUR: "€", USD: "$", GBP: "£", CHF: "CHF" };
export const currencySymbol = (currency: Account["currency"]): string => CURRENCY_SYMBOLS[currency];

/** Formatting bound to the user's settings (currency, decimals, date format, privacy mode). */
export function useFormat() {
  const settings = useDataStore((s) => s.settings);
  return useMemo(() => {
    const money = (cents: Cents, options: { signed?: boolean; compact?: boolean; currency?: Account["currency"] } = {}): string => {
      const currency = options.currency ?? settings.currency;
      if (settings.hideAmounts) return `${MASK} ${CURRENCY_SYMBOLS[currency]}`;
      return formatMoney(cents, { showDecimals: settings.showDecimals, ...options, currency });
    };
    return {
      settings,
      money,
      percent: (ratio: number, options?: { signed?: boolean; digits?: number }) => (settings.hideAmounts ? `${MASK} %` : formatPercent(ratio, options)),
      date: (iso: ISODate) => formatDate(iso, settings.dateFormat),
      relativeDate: (iso: ISODate) => formatRelativeDate(iso, settings.dateFormat),
    };
  }, [settings]);
}

export function useAccounts() {
  return useDataStore(useShallow((s) => ({ accounts: s.accounts, currency: s.settings.currency })));
}

export function useTotals() {
  const { accounts, investments, currency } = useDataStore(
    useShallow((s) => ({ accounts: s.accounts, investments: s.investments, currency: s.settings.currency })),
  );
  return useMemo(() => computeTotals(accounts, investments, currency), [accounts, investments, currency]);
}

export function useAllocation() {
  const totals = useTotals();
  return useMemo(() => computeAllocation(totals), [totals]);
}

export function useMonthCashFlow() {
  const { accounts, transactions, currency } = useDataStore(
    useShallow((s) => ({ accounts: s.accounts, transactions: s.transactions, currency: s.settings.currency })),
  );
  return useMemo(() => {
    const counted = new Set(accountsInCurrency(accounts, currency).map((a) => a.id));
    return computeMonthCashFlow(transactions, todayISO(), counted);
  }, [accounts, transactions, currency]);
}

export function useMonthTopCategories(limit: number) {
  const { accounts, transactions, currency } = useDataStore(
    useShallow((s) => ({ accounts: s.accounts, transactions: s.transactions, currency: s.settings.currency })),
  );
  return useMemo(() => {
    const today = todayISO();
    const counted = new Set(accountsInCurrency(accounts, currency).map((a) => a.id));
    return topExpenseCategories(transactions, startOfMonth(today), today, limit, counted);
  }, [accounts, transactions, currency, limit]);
}

/** Current period + the equally long one before it. */
const PERIODS_COMPARED = 2;

/** Last `months` calendar months plus the equally long period before them (for comparisons). */
export function useMonthlyCashFlow(months: number) {
  const { accounts, transactions, currency } = useDataStore(
    useShallow((s) => ({ accounts: s.accounts, transactions: s.transactions, currency: s.settings.currency })),
  );
  return useMemo(() => {
    const counted = new Set(accountsInCurrency(accounts, currency).map((a) => a.id));
    const both = monthlyCashFlow(transactions, months * PERIODS_COMPARED, todayISO(), counted);
    return { previous: both.slice(0, months), current: both.slice(months) };
  }, [accounts, transactions, currency, months]);
}

export function usePerformance() {
  const investments = useDataStore((s) => s.investments);
  return useMemo(() => computePerformance(investments), [investments]);
}

export function useNetWorthHistory(range: HistoryRange) {
  const { accounts, investments, transactions, currency } = useDataStore(
    useShallow((s) => ({ accounts: s.accounts, investments: s.investments, transactions: s.transactions, currency: s.settings.currency })),
  );
  return useMemo(
    () => buildNetWorthHistory({ accounts, investments, transactions, currency, range, today: todayISO() }),
    [accounts, investments, transactions, currency, range],
  );
}

/** Lookup map for showing account names next to movements. */
export function useAccountMap(): ReadonlyMap<string, Account> {
  const accounts = useDataStore((s) => s.accounts);
  return useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
}
