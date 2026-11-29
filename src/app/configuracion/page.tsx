import type { Metadata } from "next";
import { ClientView } from "@/components/layout/ClientView";
import { SettingsView } from "@/features/settings/SettingsView";

export const metadata: Metadata = { title: "Configuración" };

export default function Page() {
  return (
    <ClientView>
      <SettingsView />
    </ClientView>
  );
}
