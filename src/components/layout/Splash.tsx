"use client";

import { useEffect, useRef, useState } from "react";
import { BrandMark } from "./Navigation";

/** Long enough for the mark to settle and be read; short enough not to feel like a wait. */
const MIN_VISIBLE_MS = 1100;
/** Matches the iOS sheet/drawer curve; the mark decelerates into its slot. */
const FLIGHT_EASING = "cubic-bezier(0.32, 0.72, 0, 1)";
const FLIGHT_MS = 720;
const GROUND_FADE_MS = 420;
const GROUND_FADE_DELAY_MS = 160;
const TEXT_FADE_MS = 160;
const REDUCED_FADE_MS = 240;
const LAUNCH_ATTR = "data-launching";
const HALF = 0.5;

const centerOf = (r: DOMRect): { x: number; y: number } => ({ x: r.left + r.width * HALF, y: r.top + r.height * HALF });

type Phase = "intro" | "exit" | "done";
const PHASES: readonly [Phase, (s: { done: boolean; exiting: boolean }) => boolean][] = [
  ["done", (s) => s.done],
  ["exit", (s) => s.exiting],
];

const prefersReducedMotion = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The logo the mark should land on: whichever copy is visible (sidebar on desktop, header on phones). */
function findLandingTarget(): HTMLElement | null {
  const candidates = [...document.querySelectorAll<HTMLElement>("[data-brand-target]")];
  return candidates.find((el) => el.getBoundingClientRect().width > 0) ?? null;
}

async function playExit(ground: HTMLElement, mark: HTMLElement, text: HTMLElement): Promise<void> {
  if (prefersReducedMotion()) {
    await ground.animate([{ opacity: 1 }, { opacity: 0 }], { duration: REDUCED_FADE_MS, easing: "ease-out", fill: "forwards" }).finished;
    return;
  }

  const target = findLandingTarget();
  const from = mark.getBoundingClientRect();
  const to = target?.getBoundingClientRect();

  text.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TEXT_FADE_MS, easing: "ease-out", fill: "forwards" });
  const groundFade = ground.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: GROUND_FADE_MS,
    delay: GROUND_FADE_DELAY_MS,
    easing: "ease-out",
    fill: "forwards",
  });

  if (!to) {
    await Promise.all([mark.animate([{ opacity: 1 }, { opacity: 0 }], { duration: GROUND_FADE_MS, fill: "forwards" }).finished, groundFade.finished]);
    return;
  }

  // FLIP: start from where the mark is, end exactly on top of the real logo.
  const dx = centerOf(to).x - centerOf(from).x;
  const dy = centerOf(to).y - centerOf(from).y;
  const scale = to.width / from.width;
  const flight = mark.animate([{ transform: "translate(0, 0) scale(1)" }, { transform: `translate(${dx}px, ${dy}px) scale(${scale})` }], {
    duration: FLIGHT_MS,
    easing: FLIGHT_EASING,
    fill: "forwards",
  });
  await Promise.all([flight.finished, groundFade.finished]);
}

/**
 * Launch screen shown once per app open, while local data loads. It never blocks input
 * once the app is ready: the exit is pointer-transparent and the app is already live underneath.
 */
export function Splash({ ready, onExitStart }: { readonly ready: boolean; readonly onExitStart: () => void }) {
  const ground = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [minElapsed, setMinElapsed] = useState(false);
  const [done, setDone] = useState(false);
  const exiting = ready && minElapsed;
  const phase: Phase = PHASES.find(([, active]) => active({ done, exiting }))?.[0] ?? "intro";

  useEffect(() => {
    document.documentElement.setAttribute(LAUNCH_ATTR, "");
    const timer = setTimeout(() => setMinElapsed(true), MIN_VISIBLE_MS);
    return () => {
      clearTimeout(timer);
      document.documentElement.removeAttribute(LAUNCH_ATTR);
    };
  }, []);

  useEffect(() => {
    if (!exiting || !ground.current || !mark.current || !text.current) return;
    onExitStart();
    let cancelled = false;
    const run = async () => {
      try {
        await playExit(ground.current as HTMLDivElement, mark.current as HTMLDivElement, text.current as HTMLDivElement); // Checked non-null above; refs are stable for the component's lifetime.
      } finally {
        document.documentElement.removeAttribute(LAUNCH_ATTR);
        if (!cancelled) setDone(true);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [exiting, onExitStart]);

  if (phase === "done") return null;

  return (
    <div
      aria-hidden={phase === "exit"}
      role="status"
      aria-label="Cargando Wealth OS"
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center"
      style={{ pointerEvents: phase === "exit" ? "none" : "auto" }}
    >
      <div ref={ground} className="absolute inset-0 bg-bg" />
      <div ref={mark} className="splash-mark relative will-change-transform">
        <BrandMark className="h-[5.5rem] w-[5.5rem] drop-shadow-[0_12px_32px_rgb(0_0_0/0.18)]" />
      </div>
      <div ref={text} className="splash-text relative mt-6 text-center">
        <p className="font-[family-name:var(--font-display)] text-[1.625rem] font-semibold tracking-[-0.03em] text-ink">Wealth OS</p>
        <p className="mt-1 text-[0.8125rem] text-ink-2">Tu patrimonio, en orden.</p>
      </div>
    </div>
  );
}
