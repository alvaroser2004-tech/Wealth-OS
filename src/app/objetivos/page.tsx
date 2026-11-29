import type { Metadata } from "next";
import { ClientView } from "@/components/layout/ClientView";
import { GoalsView } from "@/features/goals/GoalsView";

export const metadata: Metadata = { title: "Objetivos" };

export default function Page() {
  return (
    <ClientView>
      <GoalsView />
    </ClientView>
  );
}
