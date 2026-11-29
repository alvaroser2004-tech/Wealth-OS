import { ArrowLeftRight, Landmark, LayoutGrid, Settings, Target, TrendingUp, type LucideIcon } from "lucide-react";

export interface NavItem {
  readonly href: "/" | "/patrimonio" | "/movimientos" | "/objetivos" | "/inversiones" | "/configuracion";
  readonly label: string;
  readonly icon: LucideIcon;
  /** Shown in the phone tab bar (settings lives in the phone header instead). */
  readonly inTabBar: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Resumen", icon: LayoutGrid, inTabBar: true },
  { href: "/patrimonio", label: "Patrimonio", icon: Landmark, inTabBar: true },
  { href: "/movimientos", label: "Movimientos", icon: ArrowLeftRight, inTabBar: true },
  { href: "/objetivos", label: "Objetivos", icon: Target, inTabBar: true },
  { href: "/inversiones", label: "Inversiones", icon: TrendingUp, inTabBar: true },
  { href: "/configuracion", label: "Configuración", icon: Settings, inTabBar: false },
];

export const isActive = (pathname: string, href: NavItem["href"]): boolean =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
