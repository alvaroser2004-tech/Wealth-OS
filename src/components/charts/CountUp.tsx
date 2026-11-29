"use client";

import { useEffect, useRef, useState } from "react";
import type { Account } from "@/lib/data/types";
import type { Cents } from "@/lib/finance/money";
import { useFormat } from "@/lib/hooks/useFinance";
import { setText } from "@/lib/utils/dom";
import { EASINGS, GROW_MS, whenLaunchDone, type EasingName } from "./useGrowIn";

interface CountUpProps {
  readonly cents: Cents;
  readonly signed?: boolean;
  readonly compact?: boolean;
  readonly currency?: Account["currency"];
  readonly timing?: { readonly duration: number; readonly delay: number; readonly easing: EasingName };
}

const prefersReducedMotion = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * An amount that counts from 0 to its value when its section appears.
 * Frames write straight to the DOM text (no React render per frame); React only
 * renders the start and the final value. Tabular figures keep the width steady.
 */
export function CountUp({ cents, signed, compact, currency, timing }: CountUpProps) {
  const { money } = useFormat();
  const ref = useRef<HTMLSpanElement>(null);
  const [done, setDone] = useState(false);
  const format = (value: number): string => money(Math.round(value), { signed, compact, currency });

  const duration = timing?.duration ?? GROW_MS;
  const delay = timing?.delay ?? 0;
  const easing = timing?.easing ?? "out";

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) {
      const frame = requestAnimationFrame(() => setDone(true));
      return () => cancelAnimationFrame(frame);
    }
    let frame = 0;
    const stopWaiting = whenLaunchDone(() => {
      const start = performance.now() + delay;
      const ease = EASINGS[easing];
      const tick = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / duration));
        if (t >= 1) {
          setDone(true);
          return;
        }
        setText(el, format(cents * ease(t)));
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    return () => {
      stopWaiting();
      cancelAnimationFrame(frame);
    };
    // Counts once per mount: later value changes render directly.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <span ref={ref}>{format(done ? cents : 0)}</span>;
}
