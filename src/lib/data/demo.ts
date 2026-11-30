/**
 * Builds the FICTITIOUS demo dataset from `demo-fixtures.json`.
 * The snapshot is flagged `isDemo: true` and the UI says so until the user replaces it.
 */
import { z } from "zod";
import { applyTransaction } from "@/lib/finance/ledger";
import { toCents } from "@/lib/finance/money";
import { addMonths, todayISO, type ISODate } from "@/lib/utils/dates";
import fixturesJson from "./demo-fixtures.json";
import {
  AccountKindSchema,
  DEFAULT_MARKETS_PREFS,
  DEFAULT_SETTINGS,
  INVESTMENT_TYPES,
  TransactionTypeSchema,
  type Account,
  type DataSnapshot,
  type Goal,
  type Investment,
  type InvestmentType,
  type Transaction,
} from "./types";

const range = z.tuple([z.number(), z.number()]);
const investmentType = z.enum(Object.keys(INVESTMENT_TYPES) as [InvestmentType, ...InvestmentType[]]);

const FixturesSchema = z.object({
  months: z.number().int().positive(),
  seed: z.number().int(),
  accounts: z.record(
    z.string(),
    z.object({ kind: AccountKindSchema, name: z.string(), institution: z.string(), opening: z.number() }),
  ),
  monthlyPlan: z.array(
    z.object({
      day: z.number().int().min(1),
      type: TransactionTypeSchema,
      description: z.string(),
      category: z.string(),
      account: z.string(),
      to: z.string().optional(),
      amount: range,
      every: z.number().int().positive().optional(),
      offset: z.number().int().optional(),
    }),
  ),
  investments: z.array(
    z.object({ name: z.string(), type: investmentType, invested: z.number(), start: z.number(), end: z.number() }),
  ),
  valuationNoise: z.number(),
  goals: z.array(z.object({ name: z.string(), target: z.number(), saved: z.number(), deadlineMonths: z.number().nullable() })),
});

const fixtures = FixturesSchema.parse(fixturesJson);

/** Shortest month length, so a fixture day always exists. */
const LAST_SAFE_DAY = 28;
const DAY_DIGITS = 2;
const CENTERED = 0.5;
const SYMMETRIC = 2;

/** Deterministic linear congruential generator, so the demo looks the same on every load. */
function createRandom(seed: number): () => number {
  const MULTIPLIER = 1_664_525;
  const INCREMENT = 1_013_904_223;
  const MODULUS = 4_294_967_296;
  let state = seed;
  return () => {
    state = (state * MULTIPLIER + INCREMENT) % MODULUS;
    return state / MODULUS;
  };
}

const between = (random: () => number, [min, max]: readonly [number, number]): number => min + (max - min) * random();

export function createDemoSnapshot(today: ISODate = todayISO()): DataSnapshot {
  const random = createRandom(fixtures.seed);
  const createdAt = new Date().toISOString();
  const start = addMonths(today, -fixtures.months);

  const ids = new Map(Object.keys(fixtures.accounts).map((key) => [key, crypto.randomUUID()]));
  const idOf = (key: string): string => ids.get(key) ?? key;

  const openingAccounts: Account[] = Object.entries(fixtures.accounts).map(([key, { opening, ...account }]) => ({
    ...account,
    id: idOf(key),
    balance: toCents(opening),
    currency: "EUR",
    balanceUpdatedAt: start,
    createdAt,
  }));

  const months = Array.from({ length: fixtures.months + 1 }, (_, i) => i);
  const transactions: Transaction[] = months.flatMap((monthIndex) => {
    const month = addMonths(start, monthIndex).slice(0, "YYYY-MM".length);
    return fixtures.monthlyPlan
      .filter((m) => !m.every || monthIndex % m.every === (m.offset ?? 0))
      .map((m) => ({
        id: crypto.randomUUID(),
        type: m.type,
        description: m.description,
        category: m.category,
        amount: toCents(between(random, m.amount)),
        date: `${month}-${String(Math.min(m.day, LAST_SAFE_DAY)).padStart(DAY_DIGITS, "0")}`,
        accountId: idOf(m.account),
        toAccountId: m.to ? idOf(m.to) : null,
        source: "demo" as const,
        createdAt,
      }));
  });
  const past = transactions.filter((t) => t.date > start && t.date <= today).sort((a, b) => b.date.localeCompare(a.date));
  const accounts = past.reduce<Account[]>((acc, t) => applyTransaction(acc, t, 1, today), openingAccounts);

  const investments: Investment[] = fixtures.investments.map((inv) => {
    const valuations = months.map((i) => {
      const drift = inv.start + ((inv.end - inv.start) * i) / fixtures.months;
      const isEndpoint = !i || i === fixtures.months;
      const noise = isEndpoint ? 0 : (random() - CENTERED) * SYMMETRIC * fixtures.valuationNoise * drift;
      return { date: addMonths(start, i), value: toCents(drift + noise) };
    });
    return {
      id: crypto.randomUUID(),
      name: inv.name,
      type: inv.type,
      invested: toCents(inv.invested),
      currentValue: toCents(inv.end),
      valuations,
      updatedAt: today,
      createdAt,
    };
  });

  const goals: Goal[] = fixtures.goals.map((g) => ({
    id: crypto.randomUUID(),
    name: g.name,
    target: toCents(g.target),
    saved: toCents(g.saved),
    deadline: g.deadlineMonths ? addMonths(today, g.deadlineMonths) : null,
    createdAt,
  }));

  return { accounts, investments, transactions: past, goals, settings: DEFAULT_SETTINGS, markets: DEFAULT_MARKETS_PREFS, isDemo: true };
}

export const createEmptySnapshot = (settings = DEFAULT_SETTINGS): DataSnapshot => ({
  accounts: [],
  investments: [],
  transactions: [],
  goals: [],
  settings,
  markets: DEFAULT_MARKETS_PREFS,
  isDemo: false,
});
