"use client";

import { CheckCircle2, AlertCircle } from "lucide-react";
import { create } from "zustand";
import { cn } from "@/lib/utils/cn";

type ToastTone = "success" | "error";

interface ToastItem {
  readonly id: string;
  readonly message: string;
  readonly tone: ToastTone;
  readonly action?: { readonly label: string; readonly onClick: () => void };
  readonly leaving: boolean;
}

interface ToastStore {
  readonly toasts: readonly ToastItem[];
  show(toast: Omit<ToastItem, "id" | "leaving">): void;
  dismiss(id: string): void;
}

const VISIBLE_MS = 4000;
const WITH_ACTION_MS = 6500;
/** Matches the `.toast[data-leaving]` exit transition. */
const EXIT_MS = 200;
const MAX_TOASTS = 3;

export const useToastStore = create<ToastStore>()((set, get) => ({
  toasts: [],
  show(toast) {
    const id = crypto.randomUUID();
    set((s) => ({ toasts: [...s.toasts, { ...toast, id, leaving: false }].slice(-MAX_TOASTS) }));
    setTimeout(() => get().dismiss(id), toast.action ? WITH_ACTION_MS : VISIBLE_MS);
  },
  dismiss(id) {
    if (!get().toasts.some((t) => t.id === id && !t.leaving)) return;
    set((s) => ({ toasts: s.toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t)) }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), EXIT_MS);
  },
}));

export const toast = {
  success: (message: string, action?: ToastItem["action"]) => useToastStore.getState().show({ message, tone: "success", action }),
  error: (message: string) => useToastStore.getState().show({ message, tone: "error" }),
};

const ICONS: Record<ToastTone, typeof CheckCircle2> = { success: CheckCircle2, error: AlertCircle };

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6"
    >
      {toasts.map((t) => {
        const Icon = ICONS[t.tone];
        return (
          <div
            key={t.id}
            data-leaving={t.leaving}
            role={t.tone === "error" ? "alert" : "status"}
            className="toast pointer-events-auto flex min-h-11 w-full max-w-sm items-center gap-3 rounded-2xl bg-[#1d1d1f] py-2 pr-2 pl-4 text-[0.8125rem] text-white shadow-[var(--shadow-raised)] dark:bg-[#2c2c2e]"
          >
            <Icon size={16} strokeWidth={2} className={cn("shrink-0", t.tone === "error" ? "text-[#ff8a80]" : "text-[#6ee7a8]")} />
            <span className="flex-1">{t.message}</span>
            {t.action && (
              <button
                type="button"
                className="pressable h-8 rounded-xl px-3 font-semibold text-white hover:bg-white/10"
                onClick={() => {
                  t.action?.onClick();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
