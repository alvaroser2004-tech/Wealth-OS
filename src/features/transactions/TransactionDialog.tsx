"use client";

import { Dialog } from "@/components/ui/Dialog";
import { useUIStore } from "@/lib/data/ui-store";
import { TransactionForm } from "./TransactionForm";

/** Single app-wide instance, opened from the sidebar, the phone header, or any list. */
export function TransactionDialog() {
  const { open, editing, defaultType } = useUIStore((s) => s.transactionDialog);
  const close = useUIStore((s) => s.closeTransactionDialog);
  return (
    <Dialog open={open} onClose={close} title={editing ? "Editar movimiento" : "Nuevo movimiento"}>
      <TransactionForm editing={editing} defaultType={defaultType} onDone={close} />
    </Dialog>
  );
}
