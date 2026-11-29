"use client";

import { useEffect, useState } from "react";

/** Charts read better once fully drawn: long enough to feel like a reveal, short enough not to wait on. */
export const GROW_MS = 1160;
const LAUNCH_ATTR = "data-launching";
const EASE_POWER = 3;

const HALF = 0.5;
const DOUBLE = 2;

/** Curves shared with CSS so counters and charts land together. */
export const EASINGS = {
  /** easeOutCubic — `--ease-reveal`. */
  out: (t: number): number => 1 - (1 - t) ** EASE_POWER,
  /** easeInOutCubic — cubic-bezier(0.65, 0, 0.35, 1), the net worth trace. */
  inOut: (t: number): number => (t < HALF ? (DOUBLE * t) ** EASE_POWER / DOUBLE : 1 - (DOUBLE - DOUBLE * t) ** EASE_POWER / DOUBLE),
} as const;
export type EasingName = keyof typeof EASINGS;

const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Resolves once the launch screen has handed over, so the reveal is not spent behind it. */
export function whenLaunchDone(run: () => void): () => void {
  const root = document.documentElement;
  if (!root.hasAttribute(LAUNCH_ATTR)) {
    run();
    return () => undefined;
  }
  const observer = new MutationObserver(() => {
    if (root.hasAttribute(LAUNCH_ATTR)) return;
    observer.disconnect();
    run();
  });
  observer.observe(root, { attributes: true, attributeFilter: [LAUNCH_ATTR] });
  return () => observer.disconnect();
}

interface GrowOptions {
  readonly duration?: number;
  readonly delay?: number;
  readonly easing?: EasingName;
}

/**
 * Eased progress 0 → 1 that plays once when the component mounts (i.e. when its
 * section is entered). Returns 1 immediately with reduced motion.
 */
export function useGrowIn({ duration = GROW_MS, delay = 0, easing = "out" }: GrowOptions = {}): number {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      const frame = requestAnimationFrame(() => setProgress(1));
      return () => cancelAnimationFrame(frame);
    }
    let frame = 0;
    const stopWaiting = whenLaunchDone(() => {
      const start = performance.now() + delay;
      const ease = EASINGS[easing];
      const tick = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / duration));
        setProgress(ease(t));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    return () => {
      stopWaiting();
      cancelAnimationFrame(frame);
    };
  }, [duration, delay, easing]);

  return progress;
}
