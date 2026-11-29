import type { Account, Transaction, TransactionType } from "@/lib/data/types";
import type { Cents } from "./money";

export interface BalanceDelta {
  readonly accountId: string;
  readonly delta: Cents;
}

/** Signed balance changes a movement causes. Transfers move money between own accounts and net to zero. */
const DELTAS: Record<TransactionType, (t: Pick<Transaction, "accountId" | "toAccountId" | "amount">) => BalanceDelta[]> = {
  income: (t) => [{ accountId: t.accountId, delta: t.amount }],
  expense: (t) => [{ accountId: t.accountId, delta: -t.amount }],
  transfer: (t) =>
    t.toAccountId
      ? [
          { accountId: t.accountId, delta: -t.amount },
          { accountId: t.toAccountId, delta: t.amount },
        ]
      : [],
};

export const transactionDeltas = (t: Pick<Transaction, "type" | "accountId" | "toAccountId" | "amount">): BalanceDelta[] =>
  DELTAS[t.type](t);

/** Applies (direction 1) or reverts (direction -1) a movement on a set of accounts. Pure: returns new accounts. */
export function applyTransaction(
  accounts: readonly Account[],
  t: Pick<Transaction, "type" | "accountId" | "toAccountId" | "amount">,
  direction: 1 | -1,
  updatedAt: string,
): Account[] {
  const deltas = transactionDeltas(t);
  return accounts.map((account) => {
    const change = deltas.filter((d) => d.accountId === account.id).reduce((acc, d) => acc + d.delta, 0);
    return change ? { ...account, balance: account.balance + change * direction, balanceUpdatedAt: updatedAt } : account;
  });
}

/** Net change a movement causes on a set of accounts (e.g. all EUR accounts). Transfers inside the set net to 0. */
export const netDeltaFor = (t: Transaction, accountIds: ReadonlySet<string>): Cents =>
  transactionDeltas(t)
    .filter((d) => accountIds.has(d.accountId))
    .reduce((acc, d) => acc + d.delta, 0);
