/* eslint-disable ts-patterns/no-magic-numbers -- test fixtures are literal by design */
import { describe, expect, it } from "vitest";
import type { Account, Investment, Transaction } from "@/lib/data/types";
import { createDemoSnapshot } from "@/lib/data/demo";
import { computeGoalProgress } from "./goals";
import { buildNetWorthHistory, historyChange, sampleDates } from "./history";
import { applyTransaction } from "./ledger";
import { monthlyCashFlow, relativeChange, totalsOf } from "./cashflow";
import { formatMoney, parseAmount } from "./money";
import { computeAllocation, computeCashFlow, computePerformance, computeTotals, topExpenseCategories } from "./summary";

const account = (id: string, kind: Account["kind"], balance: number, currency: Account["currency"] = "EUR"): Account => ({
  id,
  kind,
  name: id,
  institution: "",
  balance,
  currency,
  balanceUpdatedAt: "2026-01-01",
  createdAt: "2026-01-01T00:00:00Z",
});

const tx = (partial: Partial<Transaction> & Pick<Transaction, "type" | "amount" | "date" | "accountId">): Transaction => ({
  id: crypto.randomUUID(),
  description: "x",
  category: "Otros",
  toAccountId: null,
  source: "manual",
  createdAt: "",
  ...partial,
});

const investment = (invested: number, currentValue: number, valuations: Investment["valuations"] = []): Investment => ({
  id: crypto.randomUUID(),
  name: "Fondo",
  type: "funds",
  invested,
  currentValue,
  valuations,
  updatedAt: "2026-01-01",
  createdAt: "",
});

describe("parseAmount", () => {
  it.each([
    ["1.234,56", 123456],
    ["1234.56", 123456],
    ["-45,9", -4590],
    ["€ 12", 1200],
    ["12.500", 1250000],
    ["1.234.567", 123456700],
    ["1,234,567.89", 123456789],
    ["0,01", 1],
    ["-1.234,56 €", -123456],
    [19.99, 1999],
  ])("%s → %i cents", (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(["", "abc", "-", "1.2.3,4,5"])("rejects %s", (input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

// Matches any whitespace, including the non-breaking space Intl puts before "€": "1.234,56 €" → "1.234,56 €"; "1.234" has none.
// https://regex101.com/?flavor=javascript&regex=%5Cs&flags=g&testString=1.234%2C56%C2%A0%E2%82%AC%0A1.234
const WHITESPACE = /\s/g;
const plain = (s: string): string => s.replace(WHITESPACE, " ");

describe("formatMoney", () => {
  it("uses European format with grouping", () => {
    expect(plain(formatMoney(123456, { currency: "EUR" }))).toBe("1.234,56 €");
    expect(plain(formatMoney(150000, { currency: "EUR", showDecimals: false }))).toBe("1.500 €");
    expect(plain(formatMoney(2500, { currency: "EUR", signed: true }))).toBe("+25,00 €");
    expect(plain(formatMoney(-2500, { currency: "EUR" }))).toBe("\u221225,00 €");
  });
});

describe("ledger", () => {
  const accounts = [account("a", "bank", 10000), account("b", "bank", 0), account("c", "cash", 500)];

  it("applies and reverts income, expense and transfer", () => {
    const income = applyTransaction(accounts, { type: "income", accountId: "a", toAccountId: null, amount: 2500 }, 1, "2026-02-01");
    expect(income[0].balance).toBe(12500);
    const expense = applyTransaction(income, { type: "expense", accountId: "c", toAccountId: null, amount: 200 }, 1, "2026-02-01");
    expect(expense[2].balance).toBe(300);
    const transfer = applyTransaction(expense, { type: "transfer", accountId: "a", toAccountId: "b", amount: 1000 }, 1, "2026-02-01");
    expect(transfer.map((a) => a.balance)).toEqual([11500, 1000, 300]);
    const reverted = applyTransaction(transfer, { type: "transfer", accountId: "a", toAccountId: "b", amount: 1000 }, -1, "2026-02-01");
    expect(reverted.map((a) => a.balance)).toEqual([12500, 0, 300]);
  });
});

describe("summary", () => {
  const accounts = [account("a", "bank", 100000), account("c", "cash", 5000), account("usd", "bank", 99999, "USD")];
  const investments = [investment(20000, 25000), investment(10000, 8000)];

  it("computes totals in the main currency and reports excluded accounts", () => {
    const totals = computeTotals(accounts, investments, "EUR");
    expect(totals).toMatchObject({ bank: 100000, cash: 5000, investments: 33000, netWorth: 138000 });
    expect(totals.excludedAccounts.map((a) => a.id)).toEqual(["usd"]);
  });

  it("excludes internal transfers from income and expenses", () => {
    const transactions = [
      tx({ type: "income", amount: 300000, date: "2026-03-02", accountId: "a" }),
      tx({ type: "expense", amount: 120000, date: "2026-03-05", accountId: "a" }),
      tx({ type: "transfer", amount: 50000, date: "2026-03-06", accountId: "a", toAccountId: "c" }),
      tx({ type: "expense", amount: 999, date: "2026-02-28", accountId: "a" }),
    ];
    const flow = computeCashFlow(transactions, "2026-03-01", "2026-03-31");
    expect(flow).toEqual({ income: 300000, expenses: 120000, savings: 180000, savingsRate: 0.6 });
  });

  it("returns a null savings rate without income", () => {
    expect(computeCashFlow([], "2026-03-01", "2026-03-31").savingsRate).toBeNull();
  });

  it("computes investment performance", () => {
    expect(computePerformance(investments)).toEqual({ invested: 30000, value: 33000, gain: 3000, returnRate: 0.1 });
    expect(computePerformance([]).returnRate).toBeNull();
  });

  it("computes allocation shares that add up to 1", () => {
    const slices = computeAllocation(computeTotals(accounts, investments, "EUR"));
    expect(slices.reduce((acc, s) => acc + s.share, 0)).toBeCloseTo(1);
    expect(slices.find((s) => s.key === "investments")?.share).toBeCloseTo(33000 / 138000);
  });
});

describe("net worth history", () => {
  it("reconstructs past balances by reverting later movements", () => {
    const accounts = [account("a", "bank", 150000), account("c", "cash", 10000)];
    const transactions = [
      tx({ type: "income", amount: 50000, date: "2026-03-10", accountId: "a" }),
      tx({ type: "transfer", amount: 10000, date: "2026-03-20", accountId: "a", toAccountId: "c" }),
    ];
    const inv = investment(0, 30000, [
      { date: "2026-02-15", value: 20000 },
      { date: "2026-03-15", value: 30000 },
    ]);
    const points = buildNetWorthHistory({ accounts, investments: [inv], transactions, currency: "EUR", range: "1M", today: "2026-03-31" });
    const at = (date: string) => points.find((p) => p.date === date);

    expect(points.at(0)?.date).toBe("2026-02-28");
    expect(points.at(-1)).toMatchObject({ date: "2026-03-31", bank: 150000, cash: 10000, investments: 30000, total: 190000 });
    expect(at("2026-03-09")).toMatchObject({ bank: 110000, cash: 0, investments: 20000, total: 130000 });
    // The transfer only moves money between own accounts: total unchanged across it.
    expect(at("2026-03-19")?.bank).toBe(160000);
    expect(at("2026-03-19")?.cash).toBe(0);
    expect(historyChange(points).absolute).toBe(190000 - 130000);
  });

  it("samples dates inclusively and within the point budget", () => {
    const dates = sampleDates("2025-01-01", "2026-01-01", 50);
    expect(dates[0]).toBe("2025-01-01");
    expect(dates.at(-1)).toBe("2026-01-01");
    expect(dates.length).toBeLessThanOrEqual(51);
  });

  it("demo dataset: history ends at current net worth and balances never go negative", () => {
    const today = "2026-11-29";
    const demo = createDemoSnapshot(today);
    const totals = computeTotals(demo.accounts, demo.investments, "EUR");
    const points = buildNetWorthHistory({ ...demo, currency: "EUR", range: "ALL", today });
    expect(points.at(-1)?.total).toBe(totals.netWorth);
    expect(points.every((p) => p.bank >= 0 && p.cash >= 0)).toBe(true);
  });
});

describe("goals", () => {
  it("computes progress, remaining and monthly amount", () => {
    const p = computeGoalProgress({ target: 120000, saved: 30000, deadline: "2027-05-29" }, "2026-11-29");
    expect(p.progress).toBe(0.25);
    expect(p.remaining).toBe(90000);
    expect(p.status).toBe("on_track");
    expect(p.monthlyNeeded).toBeGreaterThan(14000);
    expect(p.monthlyNeeded).toBeLessThan(15500);
  });

  it("detects completed and overdue goals", () => {
    expect(computeGoalProgress({ target: 100, saved: 150, deadline: null }, "2026-11-29")).toMatchObject({ progress: 1, remaining: 0, status: "completed" });
    expect(computeGoalProgress({ target: 100, saved: 10, deadline: "2026-01-01" }, "2026-11-29").status).toBe("overdue");
  });
});

describe("topExpenseCategories", () => {
  it("groups expenses by category, ignoring income and transfers", () => {
    const transactions = [
      tx({ type: "expense", amount: 3000, date: "2026-03-02", accountId: "a", category: "Ocio" }),
      tx({ type: "expense", amount: 1000, date: "2026-03-03", accountId: "a", category: "Ocio" }),
      tx({ type: "expense", amount: 6000, date: "2026-03-04", accountId: "a", category: "Vivienda" }),
      tx({ type: "income", amount: 9999, date: "2026-03-04", accountId: "a", category: "Nómina" }),
      tx({ type: "transfer", amount: 9999, date: "2026-03-04", accountId: "a", toAccountId: "b" }),
    ];
    expect(topExpenseCategories(transactions, "2026-03-01", "2026-03-31", 5)).toEqual([
      { category: "Vivienda", total: 6000, share: 0.6 },
      { category: "Ocio", total: 4000, share: 0.4 },
    ]);
  });
});

describe("monthlyCashFlow", () => {
  it("buckets income and expenses per calendar month, oldest first, transfers excluded", () => {
    const transactions = [
      tx({ type: "income", amount: 300000, date: "2026-01-27", accountId: "a" }),
      tx({ type: "expense", amount: 100000, date: "2026-01-31", accountId: "a" }),
      tx({ type: "expense", amount: 5000, date: "2026-03-02", accountId: "a" }),
      tx({ type: "transfer", amount: 99999, date: "2026-03-03", accountId: "a", toAccountId: "b" }),
    ];
    const series = monthlyCashFlow(transactions, 3, "2026-03-15");
    expect(series.map((m) => m.month)).toEqual(["2026-01-01", "2026-02-01", "2026-03-01"]);
    expect(series.map((m) => [m.income, m.expenses, m.savings])).toEqual([[300000, 100000, 200000], [0, 0, 0], [0, 5000, -5000]]);
    expect(totalsOf(series)).toEqual({ income: 300000, expenses: 105000, savings: 195000, savingsRate: 0.65 });
    expect(relativeChange(110, 100)).toBeCloseTo(0.1);
    expect(relativeChange(5, 0)).toBeNull();
  });
});
