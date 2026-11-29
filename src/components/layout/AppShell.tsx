"use client";

import { AlertTriangle, FlaskConical } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Skeleton } from "@/components/ui/misc";
import { Toaster, toast } from "@/components/ui/Toast";
import { TransactionDialog } from "@/features/transactions/TransactionDialog";
import { startPersistence, useDataStore } from "@/lib/data/store";
import type { Theme } from "@/lib/data/types";
import { MobileHeader, Sidebar, TabBar } from "./Navigation";
import { PageTransition } from "./PageTransition";
import { Splash } from "./Splash";
import { cn } from "@/lib/utils/cn";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function resolveTheme(theme: Theme): "light" | "dark" {
  if (theme !== "system") return theme;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

/** Keeps <html data-theme> in sync with the setting and, for "system", with the OS. */
function useThemeSync(theme: Theme, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const apply = () =>
      document.documentElement.setAttribute("data-theme", resolveTheme(theme));
    apply();
    const media = window.matchMedia(DARK_QUERY);
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme, enabled]);
}

function Banner({
  tone,
  icon,
  children,
  action,
}: {
  readonly tone: "neutral" | "warning";
  readonly icon: ReactNode;
  readonly children: ReactNode;
  readonly action?: ReactNode;
}) {
  const tones = {
    neutral: "bg-surface border-line",
    warning: "bg-warning-soft border-transparent text-warning",
  };
  return (
    <div
      role="status"
      className={`mb-6 flex flex-col gap-3 rounded-2xl border px-4 py-3 text-[0.8125rem] sm:flex-row sm:items-center ${tones[tone]}`}
    >
      <div className="flex flex-1 items-start gap-2.5">
        <span className="mt-0.5 shrink-0">{icon}</span>
        <div>{children}</div>
      </div>
      {action}
    </div>
  );
}

export function LoadingState() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Cargando datos">
      <Skeleton className="h-9 w-48" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Skeleton className="h-72 lg:col-span-2" />
        <Skeleton className="h-72" />
      </div>
      <Skeleton className="h-48" />
    </div>
  );
}

export function AppShell({ children }: { readonly children: ReactNode }) {
  const status = useDataStore((s) => s.status);
  const loadError = useDataStore((s) => s.loadError);
  const saveError = useDataStore((s) => s.saveError);
  const isDemo = useDataStore((s) => s.isDemo);
  const theme = useDataStore((s) => s.settings.theme);
  const hydrate = useDataStore((s) => s.hydrate);
  const startEmpty = useDataStore((s) => s.startEmpty);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [rising, setRising] = useState(false);
  const startRise = useCallback(() => setRising(true), []);

  useEffect(() => {
    void hydrate();
    return startPersistence();
  }, [hydrate]);

  useThemeSync(theme, status === "ready");

  const placeholder = {
    loading: <LoadingState />,
    error: (
      <Banner tone="warning" icon={<AlertTriangle size={16} />}>
        <strong className="font-semibold">
          No se pueden cargar tus datos.
        </strong>{" "}
        {loadError} Comprueba que el navegador permite el almacenamiento local
        (por ejemplo, fuera del modo privado) y recarga la página.
      </Banner>
    ),
    ready: null,
  }[status];

  return (
    <div className="app-root min-h-dvh">
      {/* On launch the chrome only fades (it must hold still: the splash mark lands on its logo); the content rises. */}
      <div className="flex min-h-dvh">
        <Sidebar className={cn(rising && "app-fade")} />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileHeader className={cn(rising && "app-fade")} />
          <main className={cn("min-w-0 flex-1 overflow-x-clip", rising && "app-rise")}>
            <div className="mx-auto w-full max-w-[1180px] flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">
              {status === "ready" && isDemo && (
                <Banner
                  tone="neutral"
                  icon={<FlaskConical size={16} className="text-ink-2" />}
                  action={
                    <Button size="sm" onClick={() => setConfirmEmpty(true)}>
                      Empezar con mis datos
                    </Button>
                  }
                >
                  <strong className="font-semibold">
                    Datos de demostración.
                  </strong>{" "}
                  <span className="text-ink-2">
                    Cuentas, importes y movimientos son ficticios para que
                    puedas explorar la aplicación.
                  </span>
                </Banner>
              )}
              {status === "ready" && loadError && (
                <Banner tone="warning" icon={<AlertTriangle size={16} />}>
                  {loadError}
                </Banner>
              )}
              {saveError && (
                <Banner tone="warning" icon={<AlertTriangle size={16} />}>
                  <strong className="font-semibold">
                    Los últimos cambios no se han guardado.
                  </strong>{" "}
                  {saveError}
                </Banner>
              )}
              {placeholder}
              {/* The page segment always renders (instant navigation); it stays hidden until the local data has loaded. */}
              <div hidden={status !== "ready"}>
                <PageTransition>{children}</PageTransition>
              </div>
            </div>
          </main>
        </div>
      </div>
      {/* Opacity only: a transform here would re-anchor the fixed tab bar mid-animation. */}
      <div className={cn(rising && "app-fade")}>
        <TabBar />
      </div>
      <Splash ready={status !== "loading"} onExitStart={startRise} />
      <TransactionDialog />
      <Toaster />
      <ConfirmDialog
        open={confirmEmpty}
        onClose={() => setConfirmEmpty(false)}
        title="¿Borrar los datos de demostración?"
        description="Se eliminarán las cuentas, movimientos, inversiones y objetivos ficticios para que empieces desde cero. Podrás volver a cargarlos desde Configuración."
        confirmLabel="Borrar y empezar"
        onConfirm={() => {
          startEmpty();
          toast.success("Listo. Empieza añadiendo tu primera cuenta.");
        }}
      />
    </div>
  );
}
