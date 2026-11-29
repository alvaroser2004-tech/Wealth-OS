"use client";

import { create } from "zustand";
import type { Transaction, TransactionType } from "./types";

interface TransactionDialogState {
  readonly open: boolean;
  readonly editing: Transaction | null;
  readonly defaultType: TransactionType;
}

interface UIStore {
  readonly transactionDialog: TransactionDialogState;
  /** Path whose view is playing its exit animation, or null. */
  readonly exitingPath: string | null;
  setExitingPath(path: string | null): void;
  openNewTransaction(type?: TransactionType): void;
  openEditTransaction(transaction: Transaction): void;
  closeTransactionDialog(): void;
}

/** Ephemeral UI state shared across pages (not persisted). */
export const useUIStore = create<UIStore>()((set) => ({
  transactionDialog: { open: false, editing: null, defaultType: "expense" },
  exitingPath: null,
  setExitingPath: (path) => set({ exitingPath: path }),
  openNewTransaction: (type = "expense") => set({ transactionDialog: { open: true, editing: null, defaultType: type } }),
  openEditTransaction: (transaction) => set({ transactionDialog: { open: true, editing: transaction, defaultType: transaction.type } }),
  closeTransactionDialog: () => set((s) => ({ transactionDialog: { ...s.transactionDialog, open: false } })),
}));
