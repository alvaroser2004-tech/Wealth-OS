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

/** Section order as laid out in the tab bar / sidebar; sub-pages sit right after their parent. */
export const SECTION_ORDER: readonly string[] = NAV_ITEMS.flatMap((item) =>
  item.href === "/movimientos" ? [item.href, "/movimientos/importar"] : [item.href],
);

/** +1 when `to` sits to the right of `from` in the section order, -1 when to the left. */
export type NavDirection = 1 | -1;
export function navDirection(from: string, to: string): NavDirection {
  return SECTION_ORDER.indexOf(to) < SECTION_ORDER.indexOf(from) ? -1 : 1;
}
