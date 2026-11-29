import type { Metadata } from "next";
import { ClientView } from "@/components/layout/ClientView";
import { WealthView } from "@/features/wealth/WealthView";

export const metadata: Metadata = { title: "Patrimonio" };

export default function Page() {
  return (
    <ClientView>
      <WealthView />
    </ClientView>
  );
}
