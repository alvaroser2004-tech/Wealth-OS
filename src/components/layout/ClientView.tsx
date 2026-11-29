import { Suspense, type ReactNode } from "react";
import { LoadingState } from "./AppShell";

/**
 * Every view depends on browser-only state (local data, today's date). The boundary
 * lets the page segment prerender a skeleton while the view renders per visit.
 */
export function ClientView({ children }: { readonly children: ReactNode }) {
  return <Suspense fallback={<LoadingState />}>{children}</Suspense>;
}
