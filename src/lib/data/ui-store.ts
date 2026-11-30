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
  /** Where the outgoing view leaves to: +1 = towards a tab on the right (slides out left). */
  readonly exitDirection: 1 | -1;
  setExitingPath(path: string | null, direction?: 1 | -1): void;
  openNewTransaction(type?: TransactionType): void;
  openEditTransaction(transaction: Transaction): void;
  closeTransactionDialog(): void;
}

/** Ephemeral UI state shared across pages (not persisted). */
export const useUIStore = create<UIStore>()((set) => ({
  transactionDialog: { open: false, editing: null, defaultType: "expense" },
  exitingPath: null,
  exitDirection: 1,
  setExitingPath: (path, direction) => set((s) => ({ exitingPath: path, exitDirection: direction ?? s.exitDirection })),
  openNewTransaction: (type = "expense") => set({ transactionDialog: { open: true, editing: null, defaultType: type } }),
  openEditTransaction: (transaction) => set({ transactionDialog: { open: true, editing: transaction, defaultType: transaction.type } }),
  closeTransactionDialog: () => set((s) => ({ transactionDialog: { ...s.transactionDialog, open: false } })),
}));
