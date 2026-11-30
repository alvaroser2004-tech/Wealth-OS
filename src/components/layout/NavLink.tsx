"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { useUIStore } from "@/lib/data/ui-store";
import { navDirection } from "./nav";

/** Matches `.page-exit` in globals.css. */
export const PAGE_EXIT_MS = 200;

let pendingNavigation: ReturnType<typeof setTimeout> | undefined;

const prefersReducedMotion = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Navigation with an exit, paged like iOS: going to a tab on the right, the current view
 * fades out to the left and the new one comes in from the right (mirrored going left).
 * A second tap during the exit retargets.
 */
export function useTransitionNavigate(): (href: string) => void {
  const router = useRouter();
  const pathname = usePathname();
  const setExitingPath = useUIStore((s) => s.setExitingPath);

  return (href: string) => {
    clearTimeout(pendingNavigation);
    if (href === pathname) {
      setExitingPath(null);
      return;
    }
    setExitingPath(pathname, navDirection(pathname, href));
    const delay = prefersReducedMotion() ? 0 : PAGE_EXIT_MS;
    pendingNavigation = setTimeout(() => router.push(href), delay);
  };
}

type NavLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { readonly href: string };

const isModifiedClick = (event: MouseEvent<HTMLAnchorElement>): boolean =>
  event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;

/** Drop-in for next/link for in-app sections. Modified clicks (new tab, etc.) keep native behaviour. */
export function NavLink({ href, onClick, ...props }: NavLinkProps) {
  const navigate = useTransitionNavigate();
  return (
    <Link
      href={href}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || isModifiedClick(event)) return;
        event.preventDefault();
        navigate(href);
      }}
      {...props}
    />
  );
}
