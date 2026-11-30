"use client";

import { PageHeader } from "@/components/layout/PageHeader";
import { formatDate, todayISO } from "@/lib/utils/dates";
import { AllocationCard, GoalsCard, MonthCard, RecentTransactionsCard } from "./DashboardCards";
import { CashFlowCard } from "./CashFlowCard";
import { MarketsCard } from "./MarketsCard";
import { NetWorthCard } from "./NetWorthCard";

export function DashboardView() {
  return (
    <>
      <PageHeader title="Resumen" description={`Tu situación financiera a ${formatDate(todayISO(), "long")}`} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <div className="lg:col-span-8 *:h-full">
          <NetWorthCard />
        </div>
        <div className="lg:col-span-4 *:h-full">
          <AllocationCard />
        </div>
        <div className="lg:col-span-12">
          <MarketsCard />
        </div>
        <div className="lg:col-span-8 *:h-full">
          <CashFlowCard />
        </div>
        <div className="lg:col-span-4 *:h-full">
          <MonthCard />
        </div>
        <div className="lg:col-span-7 *:h-full">
          <RecentTransactionsCard />
        </div>
        <div className="lg:col-span-5 *:h-full">
          <GoalsCard />
        </div>
      </div>
    </>
  );
}
