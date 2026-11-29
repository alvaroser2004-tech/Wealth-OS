import type { Metadata } from "next";
import { ClientView } from "@/components/layout/ClientView";
import { TransactionsView } from "@/features/transactions/TransactionsView";

export const metadata: Metadata = { title: "Movimientos" };

export default function Page() {
  return (
    <ClientView>
      <TransactionsView />
    </ClientView>
  );
}
