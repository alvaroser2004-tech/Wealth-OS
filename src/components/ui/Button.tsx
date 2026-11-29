import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-ink-inverse hover:bg-accent-hover",
  secondary: "bg-surface text-ink border border-line-strong hover:bg-surface-muted",
  ghost: "text-ink-2 hover:text-ink hover:bg-surface-sunken",
  danger: "bg-negative-soft text-negative hover:bg-negative hover:text-white",
};

const SIZES: Record<Size, string> = {
  sm: "h-8 px-3 text-[0.8125rem] gap-1.5 rounded-[0.625rem]",
  md: "h-10 px-4 text-[0.875rem] gap-2 rounded-[var(--radius-control)]",
};

const ICON_SIZES: Record<Size, string> = {
  sm: "h-8 w-8 rounded-[0.625rem]",
  md: "h-10 w-10 rounded-[var(--radius-control)]",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: Variant;
  readonly size?: Size;
  readonly icon?: ReactNode;
  /** Icon-only button. `aria-label` is required in that case. */
  readonly iconOnly?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", icon, iconOnly = false, className, children, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "pressable inline-flex shrink-0 select-none items-center justify-center font-medium whitespace-nowrap",
        "disabled:cursor-not-allowed disabled:opacity-40",
        VARIANTS[variant],
        iconOnly ? ICON_SIZES[size] : SIZES[size],
        className,
      )}
      {...props}
    >
      {icon}
      {!iconOnly && children}
    </button>
  );
});
