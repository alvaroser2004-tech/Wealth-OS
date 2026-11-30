"use client";

import { AlertTriangle, KeyRound, PlugZap, Timer } from "lucide-react";
import type { ReactNode } from "react";
import type { FeedStatus } from "@/lib/markets/feed";
import type { MarketErrorInfo, MarketErrorKind } from "@/lib/markets/types";
import { cn } from "@/lib/utils/cn";
import { ageLabel } from "./format";

const SECONDS_PER_MINUTE = 60;
const MS_PER_MINUTE = 60_000;

/** Short, per-asset explanation of why there is no price. */
export const ERROR_TEXT: Record<MarketErrorKind, string> = {
  not_configured: "Fuente de datos sin configurar",
  invalid_key: "Clave de API no válida",
  plan_required: "Requiere un plan superior de Twelve Data",
  not_found: "Símbolo no encontrado",
  rate_limited_minute: "Límite por minuto: se reintenta en breve",
  rate_limited_day: "Límite diario alcanzado",
  bad_request: "Petición no válida",
  upstream: "Proveedor no disponible",
};

const waitLabel = (seconds: number | undefined): string =>
  seconds && seconds < SECONDS_PER_MINUTE ? `en ${seconds} s` : `en unos ${Math.ceil((seconds ?? SECONDS_PER_MINUTE) / SECONDS_PER_MINUTE)} min`;

interface BannerContent {
  readonly icon: ReactNode;
  readonly title: string;
  readonly body: ReactNode;
  readonly tone: "warning" | "neutral";
}

const ICON_SIZE = 16;
const ICON_STROKE = 1.9;
const ICON = { size: ICON_SIZE, strokeWidth: ICON_STROKE } as const;

function bannerFor(status: FeedStatus, limit: MarketErrorInfo | null, networkError: string | null): BannerContent | null {
  if (status === "unavailable")
    return {
      icon: <PlugZap {...ICON} />,
      tone: "neutral",
      title: "Cotizaciones no disponibles en la vista de prueba",
      body: "Los precios se piden a Twelve Data desde el servidor de la app, donde se guarda la clave. Esta vista de prueba no tiene servidor; en la versión desplegada en Vercel se cargan solos.",
    };
  if (status === "offline")
    return { icon: <AlertTriangle {...ICON} />, tone: "warning", title: "Sin conexión con el servidor", body: networkError ?? "Se volverá a intentar automáticamente." };
  if (!limit) return null;
  const byKind: Partial<Record<MarketErrorKind, BannerContent>> = {
    not_configured: {
      icon: <KeyRound {...ICON} />,
      tone: "neutral",
      title: "Conecta Twelve Data para ver cotizaciones reales",
      body: (
        <>
          Añade la variable <code className="rounded bg-surface-sunken px-1 py-0.5 text-[0.75rem]">TWELVE_DATA_API_KEY</code> en Vercel (Settings → Environment Variables) y vuelve a desplegar. La clave
          solo vive en el servidor: nunca llega al navegador.
        </>
      ),
    },
    invalid_key: { icon: <KeyRound {...ICON} />, tone: "warning", title: "La clave de Twelve Data no es válida", body: "Revisa TWELVE_DATA_API_KEY en Vercel y vuelve a desplegar." },
    rate_limited_minute: {
      icon: <Timer {...ICON} />,
      tone: "neutral",
      title: "Límite por minuto del plan gratuito",
      body: `Twelve Data permite 8 peticiones por minuto. Faltan algunos activos por cargar; se completarán ${waitLabel(limit.retryAfter)}. Lo ya cargado sigue siendo válido.`,
    },
    rate_limited_day: {
      icon: <Timer {...ICON} />,
      tone: "warning",
      title: "Límite diario alcanzado",
      body: "Se han usado los 800 créditos diarios del plan gratuito. Se muestran los últimos datos recibidos, con su hora; la carga se reanuda automáticamente.",
    },
  };
  return byKind[limit.kind] ?? { icon: <AlertTriangle {...ICON} />, tone: "warning", title: "El proveedor de datos no responde", body: limit.message };
}

/** One calm line explaining what is missing and what happens next. Nothing when all is well. */
export function FeedBanner({ status, limit, networkError, className }: { readonly status: FeedStatus; readonly limit: MarketErrorInfo | null; readonly networkError: string | null; readonly className?: string }) {
  const content = bannerFor(status, limit, networkError);
  if (!content) return null;
  return (
    <div
      role="status"
      className={cn(
        "flex gap-3 rounded-[var(--radius-card)] border px-4 py-3.5 text-[0.8125rem]",
        content.tone === "warning" ? "border-warning/25 bg-warning-soft" : "border-line bg-surface-muted",
        className,
      )}
    >
      <span className={cn("mt-0.5 shrink-0", content.tone === "warning" ? "text-warning" : "text-ink-2")} aria-hidden>
        {content.icon}
      </span>
      <div className="min-w-0">
        <p className="font-medium text-ink">{content.title}</p>
        <p className="mt-0.5 text-ink-2">{content.body}</p>
      </div>
    </div>
  );
}

/** "Actualizado hace 2 min · Datos de Twelve Data". */
export function UpdatedLine({ updatedAt, now, className }: { readonly updatedAt: number | null; readonly now: number; readonly className?: string }) {
  return (
    <p className={cn("text-[0.75rem] text-ink-3", className)}>
      {updatedAt ? `Actualizado ${ageLabel(Math.max(0, Math.floor((now - updatedAt) / MS_PER_MINUTE)))}` : "Cargando cotizaciones…"} · Datos de{" "}
      <a href="https://twelvedata.com" target="_blank" rel="noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-ink-2">
        Twelve Data
      </a>
    </p>
  );
}
