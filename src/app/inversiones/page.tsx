import type { Metadata } from "next";
import { ClientView } from "@/components/layout/ClientView";
import { InvestmentsView } from "@/features/investments/InvestmentsView";

export const metadata: Metadata = { title: "Inversiones" };

export default function Page() {
  return (
    <ClientView>
      <InvestmentsView />
    </ClientView>
  );
}
