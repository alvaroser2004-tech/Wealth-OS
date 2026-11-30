"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useUIStore } from "@/lib/data/ui-store";
import { cn } from "@/lib/utils/cn";
import { navDirection, type NavDirection } from "./nav";

/**
 * Keyed by route. Paged like iOS: the outgoing view plays `.page-exit` towards the side
 * opposite the tab you went to, while NavLink waits; the incoming view then mounts with
 * `.page-enter` from that tab's side. Direction comes from the section order, so the
 * browser's back/forward buttons slide the right way too.
 */
export function PageTransition({ children }: { readonly children: ReactNode }) {
  const pathname = usePathname();
  const exitingPath = useUIStore((s) => s.exitingPath);
  const exitDirection = useUIStore((s) => s.exitDirection);
  const setExitingPath = useUIStore((s) => s.setExitingPath);
  const [current, setCurrent] = useState(pathname);
  const [enterDirection, setEnterDirection] = useState<NavDirection>(1);

  if (pathname !== current) {
    setEnterDirection(navDirection(current, pathname));
    setCurrent(pathname);
  }

  // Once the route has changed, the exit flag is spent (back/forward must never land on a hidden view).
  useEffect(() => {
    if (exitingPath && exitingPath !== pathname) setExitingPath(null);
  }, [pathname, exitingPath, setExitingPath]);

  const exiting = exitingPath === pathname;
  // Static per view (not animated), set on the animated element itself.
  const style = { "--page-dir": exiting ? exitDirection : enterDirection } as CSSProperties; // Custom property, not in CSSProperties' keys.

  return (
    <div key={pathname} className={cn(exiting ? "page-exit" : "page-enter")} style={style}>
      {children}
    </div>
  );
}
