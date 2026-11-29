import type { Metadata } from "next";
import { ClientView } from "@/components/layout/ClientView";
import { ImportView } from "@/features/import/ImportView";

export const metadata: Metadata = { title: "Importar movimientos" };

export default function Page() {
  return (
    <ClientView>
      <ImportView />
    </ClientView>
  );
}
