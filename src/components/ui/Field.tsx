"use client";

import { ChevronDown } from "lucide-react";
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

const CONTROL =
  "h-11 w-full rounded-[var(--radius-control)] border border-line-strong bg-surface px-3.5 text-[0.9375rem] text-ink " +
  "placeholder:text-ink-3 transition-[border-color,box-shadow] duration-150 " +
  "hover:border-[color-mix(in_srgb,var(--ink)_22%,transparent)] " +
  "focus:border-focus focus:outline-none focus:ring-4 focus:ring-[color-mix(in_srgb,var(--focus)_16%,transparent)] " +
  "aria-[invalid=true]:border-negative aria-[invalid=true]:focus:ring-[color-mix(in_srgb,var(--negative)_14%,transparent)] " +
  "disabled:cursor-not-allowed disabled:opacity-50";

interface FieldProps {
  readonly label: string;
  readonly error?: string;
  readonly hint?: ReactNode;
  readonly optional?: boolean;
  readonly className?: string;
  readonly children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}

/** Label + control + inline validation message, wired for screen readers. */
export function Field({ label, error, hint, optional, className, children }: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? hint;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-[0.8125rem] font-medium text-ink-2">
        {label}
        {optional && <span className="font-normal text-ink-3"> · opcional</span>}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": message ? messageId : undefined })}
      {message && (
        <p id={messageId} className={cn("text-[0.75rem]", error ? "text-negative" : "text-ink-3")} role={error ? "alert" : undefined}>
          {message}
        </p>
      )}
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function TextInput(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn(CONTROL, className)} {...props} />;
});

interface MoneyInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  readonly currencySymbol?: string;
  readonly large?: boolean;
}

/** Free-text amount input: accepts "1.234,56" or "1234.56"; parsing happens on submit. */
export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(function MoneyInput(
  { className, currencySymbol = "€", large = false, ...props },
  ref,
) {
  return (
    <div className="relative">
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        className={cn(CONTROL, "num pr-9", large && "h-14 text-[1.5rem] font-semibold tracking-[-0.02em]", className)}
        {...props}
      />
      <span className={cn("pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-ink-3", large && "text-[1.125rem]")}>
        {currencySymbol}
      </span>
    </div>
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...props },
  ref,
) {
  return (
    <div className="relative">
      <select ref={ref} className={cn(CONTROL, "appearance-none pr-9", className)} {...props}>
        {children}
      </select>
      <ChevronDown size={16} strokeWidth={1.75} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-3" />
    </div>
  );
});

export function Checkbox({ label, description, ...props }: InputHTMLAttributes<HTMLInputElement> & { readonly label: ReactNode; readonly description?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" className="mt-0.5 h-4.5 w-4.5 shrink-0 cursor-pointer accent-[var(--accent)]" {...props} />
      <span className="text-[0.875rem]">
        <span className="font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-[0.8125rem] text-ink-2">{description}</span>}
      </span>
    </label>
  );
}

interface SwitchProps {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly label: string;
  readonly description?: ReactNode;
}

/** Settings toggle. The thumb slides with `transform` to make the state change legible. */
export function Switch({ checked, onChange, label, description }: SwitchProps) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-6">
      <div>
        <label htmlFor={id} className="cursor-pointer text-[0.875rem] font-medium text-ink">
          {label}
        </label>
        {description && <p className="mt-0.5 text-[0.8125rem] text-ink-2">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-[1.625rem] w-[2.75rem] shrink-0 rounded-full transition-colors duration-200",
          checked ? "bg-positive" : "bg-line-strong",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute top-0.5 left-0.5 h-[1.375rem] w-[1.375rem] rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.2)] transition-transform duration-200 ease-[var(--ease-out)] motion-reduce:transition-none",
            checked ? "translate-x-[1.125rem]" : "translate-x-0",
          )}
        />
      </button>
    </div>
  );
}
