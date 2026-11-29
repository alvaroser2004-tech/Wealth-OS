"use client";

import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useUIStore } from "@/lib/data/ui-store";
import { cn } from "@/lib/utils/cn";

/**
 * Keyed by route: the outgoing view plays `.page-exit` (out to the left) while
 * NavLink waits, then the incoming view mounts with `.page-enter` (in from the right).
 */
export function PageTransition({ children }: { readonly children: ReactNode }) {
  const pathname = usePathname();
  const exitingPath = useUIStore((s) => s.exitingPath);
  const setExitingPath = useUIStore((s) => s.setExitingPath);

  // Once the route has changed, the exit flag is spent (back/forward must never land on a hidden view).
  useEffect(() => {
    if (exitingPath && exitingPath !== pathname) setExitingPath(null);
  }, [pathname, exitingPath, setExitingPath]);

  return (
    <div key={pathname} className={cn(exitingPath === pathname ? "page-exit" : "page-enter")}>
      {children}
    </div>
  );
}
