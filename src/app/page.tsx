import { ClientView } from "@/components/layout/ClientView";
import { DashboardView } from "@/features/dashboard/DashboardView";

export default function DashboardPage() {
  return (
    <ClientView>
      <DashboardView />
    </ClientView>
  );
}
