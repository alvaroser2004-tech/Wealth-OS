"use client";

import { create } from "zustand";
import type { z } from "zod";
import { applyTransaction } from "@/lib/finance/ledger";
import { todayISO } from "@/lib/utils/dates";
import { CatalogAssetSchema, MAX_CUSTOM_ASSETS, type CatalogAsset } from "@/lib/markets/catalog";
import { createDemoSnapshot, createEmptySnapshot } from "./demo";
import { localStorageAdapter, type StorageAdapter } from "./storage";
import {
  AccountSchema,
  GoalSchema,
  InvestmentSchema,
  SettingsSchema,
  TransactionSchema,
  type Account,
  type DataSnapshot,
  type Goal,
  type Investment,
  type Result,
  type Settings,
  type Transaction,
} from "./types";

export type AccountInput = Pick<Account, "kind" | "name" | "institution" | "balance" | "currency">;
export type InvestmentInput = Pick<Investment, "name" | "type" | "invested" | "currentValue"> & {
  /** First valuation date; only used on creation. */
  readonly since?: string;
};
export type TransactionInput = Pick<Transaction, "type" | "description" | "amount" | "date" | "category" | "accountId" | "toAccountId">;
export type GoalInput = Pick<Goal, "name" | "target" | "saved" | "deadline">;

export type LoadStatus = "loading" | "ready" | "error";

interface DataState extends DataSnapshot {
  readonly status: LoadStatus;
  readonly loadError: string | null;
  readonly saveError: string | null;
  readonly adapter: StorageAdapter;
}

interface DataActions {
  hydrate(): Promise<void>;

  addAccount(input: AccountInput): Result<Account>;
  updateAccount(id: string, input: AccountInput): Result<Account>;
  /** Also removes the account's movements. */
  deleteAccount(id: string): Result;

  addInvestment(input: InvestmentInput): Result<Investment>;
  updateInvestment(id: string, input: InvestmentInput): Result<Investment>;
  deleteInvestment(id: string): Result<Investment>;
  restoreInvestment(investment: Investment): void;

  addTransaction(input: TransactionInput): Result<Transaction>;
  updateTransaction(id: string, input: TransactionInput): Result<Transaction>;
  deleteTransaction(id: string): Result<Transaction>;
  /** Re-inserts a deleted movement (undo), re-applying it to balances. */
  restoreTransaction(transaction: Transaction): void;
  importTransactions(inputs: readonly TransactionInput[], options: { readonly applyToBalances: boolean }): Result<number>;

  addGoal(input: GoalInput): Result<Goal>;
  updateGoal(id: string, input: GoalInput): Result<Goal>;
  deleteGoal(id: string): Result<Goal>;
  restoreGoal(goal: Goal): void;

  updateSettings(patch: Partial<Settings>): Result<Settings>;

  toggleFavorite(symbol: string): void;
  /** Adds an asset found in search to the tracked list (and to favorites). */
  addCustomAsset(asset: CatalogAsset): Result;
  removeCustomAsset(symbol: string): void;

  loadDemoData(): void;
  startEmpty(): void;
  replaceAll(snapshot: DataSnapshot): void;
  exportSnapshot(): DataSnapshot;
}

export type DataStore = DataState & DataActions;

const SAVE_DEBOUNCE_MS = 250;

function validate<TSchema extends z.ZodType>(schema: TSchema, value: unknown): Result<z.infer<TSchema>> {
  const parsed = schema.safeParse(value);
  if (parsed.success) return { ok: true, value: parsed.data };
  const fieldErrors = Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message]));
  return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos no válidos", fieldErrors };
}

const fail = (error: string): Result<never> => ({ ok: false, error });
const now = (): string => new Date().toISOString();

/** Ensures the date is not in the future: balances reflect what has already happened. */
const checkNotFuture = (date: string): string | null => (date > todayISO() ? "La fecha no puede ser futura" : null);

export const useDataStore = create<DataStore>()((set, get) => {
  const snapshotOf = (state: DataState): DataSnapshot => ({
    accounts: state.accounts,
    investments: state.investments,
    transactions: state.transactions,
    goals: state.goals,
    settings: state.settings,
    markets: state.markets,
    isDemo: state.isDemo,
  });

  const accountsExist = (ids: readonly (string | null)[]): boolean =>
    ids.filter((id): id is string => id !== null).every((id) => get().accounts.some((a) => a.id === id));

  /** Upserts today's valuation so the history keeps one point per day. */
  const withValuation = (valuations: Investment["valuations"], value: number): Investment["valuations"] => {
    const today = todayISO();
    return [...valuations.filter((v) => v.date !== today), { date: today, value }].sort((a, b) => a.date.localeCompare(b.date));
  };

  const parseTransaction = (input: TransactionInput, base: Pick<Transaction, "id" | "createdAt" | "source">): Result<Transaction> => {
    const candidate = { ...input, toAccountId: input.type === "transfer" ? input.toAccountId : null, ...base };
    const result = validate(TransactionSchema, candidate);
    if (!result.ok) return result;
    const futureError = checkNotFuture(result.value.date);
    if (futureError) return { ok: false, error: futureError, fieldErrors: { date: futureError } };
    if (!accountsExist([result.value.accountId, result.value.toAccountId])) return fail("La cuenta seleccionada no existe");
    return result;
  };

  return {
    ...createEmptySnapshot(),
    status: "loading",
    loadError: null,
    saveError: null,
    adapter: localStorageAdapter,

    async hydrate() {
      try {
        const result = await get().adapter.load();
        const handlers: Record<typeof result.status, () => void> = {
          empty: () => set({ ...createDemoSnapshot(), status: "ready" }),
          ok: () => result.status === "ok" && set({ ...result.snapshot, status: "ready" }),
          corrupted: () =>
            result.status === "corrupted" &&
            set({
              ...createEmptySnapshot(),
              status: "ready",
              loadError: `No se pudieron leer los datos guardados (${result.error}). Se ha guardado una copia aparte y se ha iniciado una sesión vacía.`,
            }),
        };
        handlers[result.status]();
      } catch (error) {
        set({ status: "error", loadError: error instanceof Error ? error.message : "Error desconocido al cargar los datos" });
      }
    },

    addAccount(input) {
      const result = validate(AccountSchema, { ...input, id: crypto.randomUUID(), balanceUpdatedAt: todayISO(), createdAt: now() });
      if (result.ok) set((s) => ({ accounts: [...s.accounts, result.value] }));
      return result;
    },

    updateAccount(id, input) {
      const current = get().accounts.find((a) => a.id === id);
      if (!current) return fail("La cuenta no existe");
      const balanceChanged = current.balance !== input.balance;
      const result = validate(AccountSchema, {
        ...current,
        ...input,
        balanceUpdatedAt: balanceChanged ? todayISO() : current.balanceUpdatedAt,
      });
      if (result.ok) set((s) => ({ accounts: s.accounts.map((a) => (a.id === id ? result.value : a)) }));
      return result;
    },

    deleteAccount(id) {
      if (!get().accounts.some((a) => a.id === id)) return fail("La cuenta no existe");
      set((s) => ({
        accounts: s.accounts.filter((a) => a.id !== id),
        transactions: s.transactions.filter((t) => t.accountId !== id && t.toAccountId !== id),
      }));
      return { ok: true, value: undefined };
    },

    addInvestment({ since, ...input }) {
      const today = todayISO();
      const start = since && since < today ? since : today;
      const valuations = start < today ? [{ date: start, value: input.invested }, { date: today, value: input.currentValue }] : [{ date: today, value: input.currentValue }];
      const result = validate(InvestmentSchema, { ...input, id: crypto.randomUUID(), valuations, updatedAt: today, createdAt: now() });
      if (result.ok) set((s) => ({ investments: [...s.investments, result.value] }));
      return result;
    },

    updateInvestment(id, { name, type, invested, currentValue }) {
      const input = { name, type, invested, currentValue };
      const current = get().investments.find((i) => i.id === id);
      if (!current) return fail("La inversión no existe");
      const valueChanged = current.currentValue !== input.currentValue;
      const result = validate(InvestmentSchema, {
        ...current,
        ...input,
        valuations: valueChanged ? withValuation(current.valuations, input.currentValue) : current.valuations,
        updatedAt: valueChanged ? todayISO() : current.updatedAt,
      });
      if (result.ok) set((s) => ({ investments: s.investments.map((i) => (i.id === id ? result.value : i)) }));
      return result;
    },

    deleteInvestment(id) {
      const current = get().investments.find((i) => i.id === id);
      if (!current) return fail("La inversión no existe");
      set((s) => ({ investments: s.investments.filter((i) => i.id !== id) }));
      return { ok: true, value: current };
    },

    restoreInvestment(investment) {
      set((s) => ({ investments: [...s.investments, investment] }));
    },

    addTransaction(input) {
      const result = parseTransaction(input, { id: crypto.randomUUID(), createdAt: now(), source: "manual" });
      if (!result.ok) return result;
      set((s) => ({
        transactions: [result.value, ...s.transactions],
        accounts: applyTransaction(s.accounts, result.value, 1, todayISO()),
      }));
      return result;
    },

    updateTransaction(id, input) {
      const current = get().transactions.find((t) => t.id === id);
      if (!current) return fail("El movimiento no existe");
      const result = parseTransaction(input, { id, createdAt: current.createdAt, source: current.source });
      if (!result.ok) return result;
      const today = todayISO();
      set((s) => ({
        transactions: s.transactions.map((t) => (t.id === id ? result.value : t)),
        accounts: applyTransaction(applyTransaction(s.accounts, current, -1, today), result.value, 1, today),
      }));
      return result;
    },

    deleteTransaction(id) {
      const current = get().transactions.find((t) => t.id === id);
      if (!current) return fail("El movimiento no existe");
      set((s) => ({
        transactions: s.transactions.filter((t) => t.id !== id),
        accounts: applyTransaction(s.accounts, current, -1, todayISO()),
      }));
      return { ok: true, value: current };
    },

    restoreTransaction(transaction) {
      if (!accountsExist([transaction.accountId, transaction.toAccountId])) return;
      set((s) => ({
        transactions: [transaction, ...s.transactions],
        accounts: applyTransaction(s.accounts, transaction, 1, todayISO()),
      }));
    },

    importTransactions(inputs, { applyToBalances }) {
      const createdAt = now();
      const parsed = inputs.map((input) => parseTransaction(input, { id: crypto.randomUUID(), createdAt, source: "import" }));
      const firstError = parsed.findIndex((r) => !r.ok);
      const failure = parsed[firstError];
      if (failure && !failure.ok) return fail(`Fila ${firstError + 1}: ${failure.error}`);
      const valid = parsed.flatMap((r) => (r.ok ? [r.value] : []));
      const today = todayISO();
      set((s) => ({
        transactions: [...valid, ...s.transactions],
        accounts: applyToBalances ? valid.reduce((acc, t) => applyTransaction(acc, t, 1, today), s.accounts) : s.accounts,
      }));
      return { ok: true, value: valid.length };
    },

    addGoal(input) {
      const result = validate(GoalSchema, { ...input, id: crypto.randomUUID(), createdAt: now() });
      if (result.ok) set((s) => ({ goals: [...s.goals, result.value] }));
      return result;
    },

    updateGoal(id, input) {
      const current = get().goals.find((g) => g.id === id);
      if (!current) return fail("El objetivo no existe");
      const result = validate(GoalSchema, { ...current, ...input });
      if (result.ok) set((s) => ({ goals: s.goals.map((g) => (g.id === id ? result.value : g)) }));
      return result;
    },

    deleteGoal(id) {
      const current = get().goals.find((g) => g.id === id);
      if (!current) return fail("El objetivo no existe");
      set((s) => ({ goals: s.goals.filter((g) => g.id !== id) }));
      return { ok: true, value: current };
    },

    toggleFavorite(symbol) {
      set((s) => {
        const has = s.markets.favorites.includes(symbol);
        return { markets: { ...s.markets, favorites: has ? s.markets.favorites.filter((f) => f !== symbol) : [...s.markets.favorites, symbol] } };
      });
    },

    addCustomAsset(asset) {
      const { markets } = get();
      if (markets.custom.some((a) => a.symbol === asset.symbol)) return { ok: true, value: undefined };
      if (markets.custom.length >= MAX_CUSTOM_ASSETS) {
        return fail(`Puedes seguir hasta ${MAX_CUSTOM_ASSETS} activos propios: cada uno consume consultas del plan de datos.`);
      }
      const parsed = validate(CatalogAssetSchema, asset);
      if (!parsed.ok) return parsed;
      set((s) => ({
        markets: {
          custom: [...s.markets.custom, parsed.value],
          favorites: s.markets.favorites.includes(asset.symbol) ? s.markets.favorites : [...s.markets.favorites, asset.symbol],
        },
      }));
      return { ok: true, value: undefined };
    },

    removeCustomAsset(symbol) {
      set((s) => ({
        markets: { custom: s.markets.custom.filter((a) => a.symbol !== symbol), favorites: s.markets.favorites.filter((f) => f !== symbol) },
      }));
    },

    restoreGoal(goal) {
      set((s) => ({ goals: [...s.goals, goal] }));
    },

    updateSettings(patch) {
      const result = validate(SettingsSchema, { ...get().settings, ...patch });
      if (result.ok) set({ settings: result.value });
      return result;
    },

    loadDemoData() {
      set({ ...createDemoSnapshot(), settings: get().settings, markets: get().markets, isDemo: true, loadError: null });
    },

    startEmpty() {
      set({ ...createEmptySnapshot(get().settings), markets: get().markets, loadError: null });
    },

    replaceAll(snapshot) {
      set({ ...snapshot, loadError: null });
    },

    exportSnapshot() {
      return snapshotOf(get());
    },
  };
});

/**
 * Persists every change after hydration, debounced. Pending changes are flushed
 * when the page is hidden or unloaded, so closing the tab never drops an edit.
 * Returns the cleanup function.
 */
export function startPersistence(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;

  const flush = async () => {
    clearTimeout(timer);
    if (!dirty) return;
    dirty = false;
    const state = useDataStore.getState();
    try {
      await state.adapter.save(state.exportSnapshot());
      if (state.saveError) useDataStore.setState({ saveError: null });
    } catch (error) {
      useDataStore.setState({ saveError: error instanceof Error ? error.message : "No se pudieron guardar los cambios" });
    }
  };

  const unsubscribe = useDataStore.subscribe((state, previous) => {
    if (state.status !== "ready") return;
    const dataChanged = (["accounts", "investments", "transactions", "goals", "settings", "markets", "isDemo"] as const).some(
      (key) => state[key] !== previous[key],
    );
    if (!dataChanged && previous.status === "ready") return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), SAVE_DEBOUNCE_MS);
  });

  const onHide = () => void flush();
  window.addEventListener("pagehide", onHide);
  const onVisibility = () => document.visibilityState === "hidden" && void flush();
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    void flush();
    unsubscribe();
    window.removeEventListener("pagehide", onHide);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
