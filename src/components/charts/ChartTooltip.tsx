"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import type { ReactNode } from "react";
import type { Cents } from "@/lib/finance/money";
import { relativeChange } from "@/lib/finance/cashflow";
import { useFormat } from "@/lib/hooks/useFinance";
import { cn } from "@/lib/utils/cn";

/** Floating card used by every chart tooltip: title, then rows of dot · label · value · delta. */
export function ChartTooltipCard({
  title,
  children,
}: {
  readonly title: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className="min-w-52 rounded-2xl border border-line bg-surface/95 px-3.5 py-3 text-[0.75rem] shadow-[var(--shadow-raised)] backdrop-blur-md">
      <p className="mb-2 font-medium text-ink-2 first-letter:uppercase">
        {title}
      </p>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

interface TooltipRowProps {
  readonly color: string;
  readonly label: string;
  readonly value: string;
  readonly strong?: boolean;
  readonly children?: ReactNode;
}

export function TooltipRow({
  color,
  label,
  value,
  strong = false,
  children,
}: TooltipRowProps) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ background: color }}
        aria-hidden
      />
      <span className="flex-1 text-ink-2">{label}</span>
      <span
        className={cn(
          "num text-ink",
          strong ? "text-[0.875rem] font-semibold" : "font-medium",
        )}
      >
        {value}
      </span>
      {children}
    </div>
  );
}

/**
 * ↑/↓ with the relative change. `upIsGood=false` (expenses) paints increases red.
 * Direction is carried by the arrow too, never by colour alone.
 */
export function TrendDelta({
  current,
  previous,
  upIsGood = true,
  className,
}: {
  readonly current: Cents;
  readonly previous: Cents;
  readonly upIsGood?: boolean;
  readonly className?: string;
}) {
  const { percent } = useFormat();
  const change = relativeChange(current, previous);
  if (change === null || !Number.isFinite(change)) return null;
  const up = change >= 0;
  const good = up === upIsGood;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span
      className={cn(
        "num inline-flex items-center gap-0.5 font-medium",
        good ? "text-positive" : "text-negative",
        className,
      )}
    >
      <Icon size={12} strokeWidth={2.25} aria-hidden />
      <span className="sr-only">{up ? "sube" : "baja"}</span>
      {percent(Math.abs(change))}
    </span>
  );
}

/** Soft pill for a headline change, e.g. "↑ 16,4 %". */
export function TrendPill({
  change,
  upIsGood = true,
}: {
  readonly change: number | null;
  readonly upIsGood?: boolean;
}) {
  const { percent } = useFormat();
  if (change === null || !Number.isFinite(change)) return null;
  const up = change >= 0;
  const good = up === upIsGood;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span
      className={cn(
        "num inline-flex h-8 items-center gap-1 rounded-full px-3 text-[0.875rem] font-semibold",
        good
          ? "bg-positive-soft text-positive"
          : "bg-negative-soft text-negative",
      )}
    >
      <Icon size={15} strokeWidth={2.25} aria-hidden />
      <span className="sr-only">{up ? "sube" : "baja"}</span>
      {percent(Math.abs(change))}
    </span>
  );
}
