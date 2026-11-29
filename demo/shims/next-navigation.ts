import { useSyncExternalStore } from "react";
import { PATH_TO_HASH, currentPath } from "./routes";

const subscribe = (onChange: () => void): (() => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

/** Stand-in for next/navigation's usePathname, driven by the hash. */
export const usePathname = (): string => useSyncExternalStore(subscribe, currentPath, () => "/");

/** Stand-in for next/navigation's useRouter: section changes become `#name` changes, starting at the top. */
export const useRouter = () => ({
  push: (href: string): void => {
    window.location.hash = PATH_TO_HASH[href] ?? "resumen";
    window.scrollTo({ top: 0 });
  },
});
