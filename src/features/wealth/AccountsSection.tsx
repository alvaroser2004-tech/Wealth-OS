"use client";

import { Banknote, Building2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Dialog } from "@/components/ui/Dialog";
import { Badge, EmptyState, List } from "@/components/ui/misc";
import { toast } from "@/components/ui/Toast";
import { useDataStore } from "@/lib/data/store";
import type { Account, AccountKind } from "@/lib/data/types";
import { sumCents } from "@/lib/finance/money";
import { useFormat } from "@/lib/hooks/useFinance";
import { cn } from "@/lib/utils/cn";
import { AccountForm } from "./AccountForm";

const COPY: Record<AccountKind, { title: string; empty: string; emptyText: string; add: string; icon: typeof Building2 }> = {
  bank: {
    title: "Cuentas bancarias",
    empty: "Sin cuentas bancarias",
    emptyText: "Añade tus cuentas con su saldo actual. Los movimientos que registres lo irán actualizando.",
    add: "Añadir cuenta",
    icon: Building2,
  },
  cash: {
    title: "Efectivo",
    empty: "Sin efectivo registrado",
    emptyText: "Registra el dinero en metálico que tienes, por ejemplo en la cartera o en casa.",
    add: "Añadir efectivo",
    icon: Banknote,
  },
};

type DialogState = { readonly mode: "closed" } | { readonly mode: "form"; readonly editing: Account | null } | { readonly mode: "delete"; readonly account: Account };

export function AccountsSection({ kind, className }: { readonly kind: AccountKind; readonly className?: string }) {
  const accounts = useDataStore((s) => s.accounts).filter((a) => a.kind === kind);
  const transactions = useDataStore((s) => s.transactions);
  const mainCurrency = useDataStore((s) => s.settings.currency);
  const deleteAccount = useDataStore((s) => s.deleteAccount);
  const { money, date } = useFormat();
  const [dialog, setDialog] = useState<DialogState>({ mode: "closed" });
  const close = () => setDialog({ mode: "closed" });

  const copy = COPY[kind];
  const Icon = copy.icon;
  const total = sumCents(accounts.filter((a) => a.currency === mainCurrency).map((a) => a.balance));
  const deleting = dialog.mode === "delete" ? dialog.account : null;
  const linkedMovements = deleting ? transactions.filter((t) => t.accountId === deleting.id || t.toAccountId === deleting.id).length : 0;

  return (
    <Card className={className}>
      <CardHeader
        title={copy.title}
        description={accounts.length ? <span className="num">{money(total)}</span> : undefined}
        action={
          <Button size="sm" icon={<Plus size={15} strokeWidth={2} />} onClick={() => setDialog({ mode: "form", editing: null })}>
            Añadir
          </Button>
        }
      />
      {accounts.length ? (
        <List className="px-3 pt-3 pb-3 sm:px-4">
          {accounts.map((account) => (
            <li key={account.id} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDialog({ mode: "form", editing: account })}
                aria-label={`Editar ${account.name}`}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-3 text-left transition-colors duration-150 hover:bg-surface-muted"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-ink-2" aria-hidden>
                  <Icon size={16} strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[0.875rem] font-medium">{account.name}</span>
                    {account.currency !== mainCurrency && <Badge tone="warning">{account.currency}</Badge>}
                  </span>
                  <span className="mt-0.5 block truncate text-[0.75rem] text-ink-2">
                    {[account.institution, `Actualizado ${date(account.balanceUpdatedAt)}`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className={cn("num shrink-0 text-[0.9375rem] font-medium", account.balance < 0 && "text-negative")}>
                  {money(account.balance, { currency: account.currency })}
                </span>
              </button>
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                aria-label={`Eliminar ${account.name}`}
                icon={<Trash2 size={15} strokeWidth={1.75} />}
                onClick={() => setDialog({ mode: "delete", account })}
              />
            </li>
          ))}
        </List>
      ) : (
        <EmptyState
          icon={<Icon size={20} strokeWidth={1.75} />}
          title={copy.empty}
          description={copy.emptyText}
          action={
            <Button variant="primary" size="sm" onClick={() => setDialog({ mode: "form", editing: null })}>
              {copy.add}
            </Button>
          }
        />
      )}

      <Dialog
        open={dialog.mode === "form"}
        onClose={close}
        title={dialog.mode === "form" && dialog.editing ? `Editar ${dialog.editing.name}` : copy.add}
      >
        {dialog.mode === "form" && <AccountForm editing={dialog.editing} defaultKind={kind} onDone={close} />}
      </Dialog>

      <ConfirmDialog
        open={dialog.mode === "delete"}
        onClose={close}
        title={`¿Eliminar ${deleting?.name ?? "la cuenta"}?`}
        description={
          linkedMovements
            ? `También se eliminarán sus ${linkedMovements} movimientos asociados. Esta acción no se puede deshacer.`
            : "Esta acción no se puede deshacer."
        }
        confirmLabel="Eliminar"
        onConfirm={() => {
          if (!deleting) return;
          const result = deleteAccount(deleting.id);
          if (result.ok) toast.success(`${deleting.name} eliminada`);
          else toast.error(result.error);
        }}
      />
    </Card>
  );
}
