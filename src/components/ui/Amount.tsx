"use client";

import type { Account } from "@/lib/data/types";
import type { Cents } from "@/lib/finance/money";
import { useFormat } from "@/lib/hooks/useFinance";
import { cn } from "@/lib/utils/cn";

interface AmountProps {
  readonly cents: Cents;
  /** Colour by sign: green for positive, soft red for negative. */
  readonly colored?: boolean;
  readonly signed?: boolean;
  readonly currency?: Account["currency"];
  readonly className?: string;
}

const SIGN_TONES: Record<string, string | undefined> = { "1": "text-positive", "-1": "text-negative", "0": undefined };

/** Text colour for a signed amount: green above zero, soft red below, neutral at zero. */
export const toneClass = (cents: Cents): string | undefined => SIGN_TONES[String(Math.sign(cents))];

/** Every amount on screen goes through here: currency, decimals and privacy mode are applied consistently. */
export function Amount({ cents, colored = false, signed = false, currency, className }: AmountProps) {
  const { money } = useFormat();
  const tone = colored ? toneClass(cents) : undefined;
  return <span className={cn("num", tone, className)}>{money(cents, { signed, currency })}</span>;
}
