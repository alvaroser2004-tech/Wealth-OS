"use client";

import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Account, Transaction, TransactionType } from "@/lib/data/types";
import { useFormat } from "@/lib/hooks/useFinance";
import { cn } from "@/lib/utils/cn";

const TYPE_STYLE: Record<TransactionType, { icon: LucideIcon; badge: string; amount: string; sign: 1 | -1 | 0 }> = {
  income: { icon: ArrowDownLeft, badge: "bg-positive-soft text-positive", amount: "text-positive", sign: 1 },
  expense: { icon: ArrowUpRight, badge: "bg-surface-sunken text-ink-2", amount: "text-ink", sign: -1 },
  transfer: { icon: ArrowLeftRight, badge: "bg-surface-sunken text-ink-2", amount: "text-ink-2", sign: 0 },
};

interface TransactionRowProps {
  readonly transaction: Transaction;
  readonly accounts: ReadonlyMap<string, Account>;
  readonly onSelect?: (t: Transaction) => void;
  readonly trailing?: ReactNode;
}

export function TransactionRow({ transaction: t, accounts, onSelect, trailing }: TransactionRowProps) {
  const { money, relativeDate } = useFormat();
  const style = TYPE_STYLE[t.type];
  const Icon = style.icon;
  const account = accounts.get(t.accountId);
  const destination = t.toAccountId ? accounts.get(t.toAccountId) : undefined;
  const accountLabel = t.type === "transfer" ? `${account?.name ?? "—"} → ${destination?.name ?? "—"}` : (account?.name ?? "Cuenta eliminada");
  const signed = style.sign ? style.sign * t.amount : t.amount;

  const body = (
    <>
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", style.badge)} aria-hidden>
        <Icon size={16} strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.875rem] font-medium text-ink">{t.description}</span>
        <span className="mt-0.5 block truncate text-[0.75rem] text-ink-2">
          {t.category} · {accountLabel}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className={cn("num block text-[0.875rem] font-medium", style.amount)}>
          {money(signed, { signed: style.sign !== 0, currency: account?.currency })}
        </span>
        <span className="mt-0.5 block text-[0.75rem] text-ink-3">{relativeDate(t.date)}</span>
      </span>
    </>
  );

  return (
    <li className="group flex items-center gap-1">
      {onSelect ? (
        <button
          type="button"
          onClick={() => onSelect(t)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors duration-150 hover:bg-surface-muted"
          aria-label={`Editar ${t.description}`}
        >
          {body}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3 px-2 py-2.5">{body}</div>
      )}
      {trailing}
    </li>
  );
}
