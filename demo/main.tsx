import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./app.css";
import { AppShell } from "@/components/layout/AppShell";
import { DashboardView } from "@/features/dashboard/DashboardView";
import { GoalsView } from "@/features/goals/GoalsView";
import { ImportView } from "@/features/import/ImportView";
import { InvestmentsView } from "@/features/investments/InvestmentsView";
import { SettingsView } from "@/features/settings/SettingsView";
import { TransactionsView } from "@/features/transactions/TransactionsView";
import { WealthView } from "@/features/wealth/WealthView";
import { usePathname } from "./shims/next-navigation";

const VIEWS: Record<string, () => ReactNode> = {
  "/": () => <DashboardView />,
  "/patrimonio": () => <WealthView />,
  "/movimientos": () => <TransactionsView />,
  "/movimientos/importar": () => <ImportView />,
  "/objetivos": () => <GoalsView />,
  "/inversiones": () => <InvestmentsView />,
  "/configuracion": () => <SettingsView />,
};

function Router() {
  const path = usePathname();
  return <>{(VIEWS[path] ?? VIEWS["/"])()}</>;
}

const root = document.getElementById("wealth-os-root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <AppShell>
        <Router />
      </AppShell>
    </StrictMode>,
  );
}
