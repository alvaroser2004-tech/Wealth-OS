import type { Metadata } from "next";
import { ClientView } from "@/components/layout/ClientView";
import { InversionesView } from "@/features/investments/InversionesView";

export const metadata: Metadata = { title: "Inversiones" };

export default function Page() {
  return (
    <ClientView>
      <InversionesView />
    </ClientView>
  );
}
