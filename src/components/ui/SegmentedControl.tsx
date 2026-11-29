"use client";

import { useRef, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils/cn";

interface Option<TValue extends string> {
  readonly value: TValue;
  readonly label: string;
}

interface SegmentedControlProps<TValue extends string> {
  readonly options: readonly Option<TValue>[];
  readonly value: TValue;
  readonly onChange: (value: TValue) => void;
  readonly label: string;
  readonly size?: "sm" | "md";
  readonly className?: string;
}

/** translateX percentages are relative to the thumb itself, i.e. one segment. */
const ONE_SEGMENT_PERCENT = 100;

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * Equal-width segments with a sliding thumb. The thumb moves with `transform` only,
 * so it stays on the compositor; a radio group underneath keeps it accessible.
 */
export function SegmentedControl<TValue extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
  className,
}: SegmentedControlProps<TValue>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(0, options.findIndex((o) => o.value === value));

  const handleKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEP[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next].value);
    buttons.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={handleKey}
      className={cn("relative grid rounded-[0.75rem] bg-surface-sunken p-0.5", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute top-0.5 bottom-0.5 left-0.5 rounded-[0.625rem] bg-surface shadow-[0_1px_3px_rgb(0_0_0/0.1),0_0_0_0.5px_rgb(0_0_0/0.04)] transition-transform duration-200 ease-[var(--ease-in-out)] motion-reduce:transition-none dark:bg-[#3a3a3c]"
        style={{ width: `calc((100% - 0.25rem) / ${options.length})`, transform: `translateX(${index * ONE_SEGMENT_PERCENT}%)` }}
      />
      {options.map((option, i) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative z-10 truncate rounded-[0.625rem] font-medium transition-colors duration-150",
              size === "sm" ? "h-7 px-2.5 text-[0.75rem]" : "h-9 px-3 text-[0.8125rem]",
              selected ? "text-ink" : "text-ink-2 hover:text-ink",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
