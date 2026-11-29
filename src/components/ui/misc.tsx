import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

type Tone = "neutral" | "positive" | "negative" | "warning";

const TONES: Record<Tone, string> = {
  neutral: "bg-surface-sunken text-ink-2",
  positive: "bg-positive-soft text-positive",
  negative: "bg-negative-soft text-negative",
  warning: "bg-warning-soft text-warning",
};

export function Badge({ tone = "neutral", children, className }: { readonly tone?: Tone; readonly children: ReactNode; readonly className?: string }) {
  return (
    <span className={cn("inline-flex h-5.5 items-center gap-1 rounded-full px-2 text-[0.75rem] font-medium whitespace-nowrap", TONES[tone], className)}>
      {children}
    </span>
  );
}

const PERCENT = 100;

/**
 * Progress bar driven by `transform: scaleX` (compositor-only). It grows from zero
 * when it first appears and glides on later changes (see `.bar-fill`).
 */
export function ProgressBar({ value, tone = "neutral", label, thin = false, className }: { readonly value: number; readonly tone?: Tone; readonly label: string; readonly thin?: boolean; readonly className?: string }) {
  const clamped = Math.min(1, Math.max(0, value));
  const fill: Record<Tone, string> = {
    neutral: "bg-ink",
    positive: "bg-positive",
    negative: "bg-negative",
    warning: "bg-warning",
  };
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={PERCENT}
      aria-valuenow={Math.round(clamped * PERCENT)}
      className={cn("w-full overflow-hidden rounded-full bg-surface-sunken", thin ? "h-1" : "h-1.5", className)}
    >
      <div className={cn("bar-fill h-full w-full origin-left rounded-full", fill[tone])} style={{ "--bar-value": clamped } as CSSProperties /* Custom property, not in CSSProperties' keys. */} />
    </div>
  );
}

interface EmptyStateProps {
  readonly icon: ReactNode;
  readonly title: string;
  readonly description: ReactNode;
  readonly action?: ReactNode;
  readonly className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-surface-sunken text-ink-2">{icon}</div>
      <h3 className="text-[0.9375rem] font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-[0.8125rem] text-ink-2">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { readonly className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-surface-sunken motion-reduce:animate-none", className)} />;
}

/** Hairline-separated list rows inside a card. */
export function List({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return <ul className={cn("divide-y divide-line", className)}>{children}</ul>;
}
