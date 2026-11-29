"use client";

import { NavLink as Link } from "@/components/layout/NavLink";
import { usePathname } from "next/navigation";
import { Plus, Settings } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useUIStore } from "@/lib/data/ui-store";
import { useDataStore } from "@/lib/data/store";
import { cn } from "@/lib/utils/cn";
import { NAV_ITEMS, isActive } from "./nav";

/** Icon stroke weights: selected items read heavier, like SF Symbols' filled state. */
const STROKE_ACTIVE = 2;
const STROKE_SIDEBAR = 1.75;
const STROKE_TAB_BAR = 1.6;
const STROKE = { active: STROKE_ACTIVE, sidebar: STROKE_SIDEBAR, tabBar: STROKE_TAB_BAR } as const;

export function BrandMark({ className }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden className={cn("h-7 w-7", className)}>
      <rect width="28" height="28" rx="8" className="fill-ink" />
      <path d="M7 17.5 11.5 13l3.5 3.5L21 10.5" fill="none" className="stroke-ink-inverse" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-lg" aria-label="Wealth OS, ir al resumen">
      <span data-brand-target className="inline-flex">
        <BrandMark />
      </span>
      <span className="text-[1.0625rem] font-semibold tracking-[-0.02em]">Wealth OS</span>
    </Link>
  );
}

/** Desktop sidebar. Navigation is used dozens of times a day, so state changes are instant (no motion). */
export function Sidebar({ className }: { readonly className?: string }) {
  const pathname = usePathname();
  const openNewTransaction = useUIStore((s) => s.openNewTransaction);
  const adapter = useDataStore((s) => s.adapter);

  return (
    <aside className={cn("sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-r border-line px-4 py-6 lg:flex", className)}>
      <div className="px-2">
        <Brand />
      </div>
      <Button variant="primary" className="mt-7 w-full" icon={<Plus size={17} strokeWidth={2} />} onClick={() => openNewTransaction()}>
        Nuevo movimiento
      </Button>
      <nav aria-label="Principal" className="mt-6 flex flex-col gap-0.5">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-9 items-center gap-3 rounded-[0.625rem] px-3 text-[0.875rem] font-medium",
                active ? "bg-surface text-ink shadow-[var(--shadow-card)]" : "text-ink-2 hover:bg-surface-sunken hover:text-ink",
              )}
            >
              <Icon size={18} strokeWidth={active ? STROKE.active : STROKE.sidebar} />
              {label}
            </Link>
          );
        })}
      </nav>
      <p className="mt-auto px-3 text-[0.75rem] leading-relaxed text-ink-3">
        {adapter.isCloudSynced ? "Datos sincronizados" : "Datos guardados solo en este navegador"}
      </p>
    </aside>
  );
}

/** Phone header: translucent material, content scrolls beneath. */
export function MobileHeader({ className }: { readonly className?: string }) {
  const pathname = usePathname();
  const openNewTransaction = useUIStore((s) => s.openNewTransaction);
  const settingsActive = isActive(pathname, "/configuracion");
  return (
    <header
      className={cn(
        "chrome sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between border-b border-line px-4 pt-[env(safe-area-inset-top)] lg:hidden",
        className,
      )}
    >
      <Brand />
      <div className="flex items-center gap-1">
        <Link
          href="/configuracion"
          aria-label="Configuración"
          aria-current={settingsActive ? "page" : undefined}
          className={cn("pressable flex h-9 w-9 items-center justify-center rounded-[0.625rem]", settingsActive ? "text-ink" : "text-ink-2")}
        >
          <Settings size={19} strokeWidth={1.75} />
        </Link>
        <Button variant="primary" size="sm" iconOnly aria-label="Nuevo movimiento" icon={<Plus size={18} strokeWidth={2} />} onClick={() => openNewTransaction()} />
      </div>
    </header>
  );
}

export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Principal"
      className="chrome fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {NAV_ITEMS.filter((item) => item.inTabBar).map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn("flex h-[3.75rem] flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium", active ? "text-ink" : "text-ink-3")}
          >
            <Icon size={21} strokeWidth={active ? STROKE.active : STROKE.tabBar} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
