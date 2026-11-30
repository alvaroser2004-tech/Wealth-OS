"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { MarketsView } from "@/features/markets/MarketsView";
import { InvestmentsView } from "./InvestmentsView";

type Tab = "markets" | "portfolio";
const TABS: readonly { readonly value: Tab; readonly label: string }[] = [
  { value: "markets", label: "Mercados" },
  { value: "portfolio", label: "Mi cartera" },
];
const DESCRIPTIONS: Record<Tab, string> = {
  markets: "Cotizaciones reales de índices, acciones, ETF y criptomonedas, actualizadas automáticamente.",
  portfolio: "Valor y rentabilidad de tus activos.",
};

/** Inversiones: live markets and the user's own portfolio, one segmented control apart. */
export function InversionesView() {
  const [tab, setTab] = useState<Tab>("markets");
  return (
    <>
      <PageHeader title="Inversiones" description={DESCRIPTIONS[tab]} actions={<SegmentedControl label="Sección" options={TABS} value={tab} onChange={setTab} className="w-full min-w-64 sm:w-auto" />} />
      <div key={tab} className="chart-in">
        {tab === "markets" ? <MarketsView /> : <InvestmentsView />}
      </div>
    </>
  );
}
