"use client";

import { useEffect, type RefObject } from "react";
import { whenLaunchDone } from "./useGrowIn";

/** Long enough to read the history as it is drawn. The short delay follows the wait for a quiet main thread. */
export const TRACE_MS = 1500;
export const TRACE_DELAY_MS = 120;
/** On a range change the new chart is already in place: the dots set off almost at once. */
export const RANGE_TRACE_DELAY_MS = 60;
/** easeInOutCubic: the pen accelerates out of the first day and settles on today. */
export const TRACE_EASING = "cubic-bezier(0.65, 0, 0.35, 1)";

/** Upper bound on keyframes; the curve's own on-curve points are thinned to this. */
const SAMPLES = 64;
/** Numbers per cubic segment in a path: "C x1,y1 x2,y2 x,y". The segment ends on the curve at the last pair. */
const CUBIC_NUMBERS = 6;
const POINT_NUMBERS = 2;

// Any number in an SVG path: matches "12", "-3.5", ".75", "1e-3" in "M12,-3.5C.75,1e-3"; rejects the letters M, C.
// https://regex101.com/?flavor=javascript&regex=-%3F(%3F%3A%5Cd%2B%5C.%3F%5Cd*%7C%5C.%5Cd%2B)(%3F%3Ae%5B-%2B%5D%3F%5Cd%2B)%3F&flags=gi&testString=M12%2C-3.5C.75%2C1e-3%2C4%2C5%2C6%2C7
const PATH_NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
// Commands other than M (move) and C (cubic): matches "L" in "M0,0L5,5"; "M0,0C1,1,2,2,3,3" has none.
// https://regex101.com/?flavor=javascript&regex=%5Ba-df-z%5D&flags=gi&testString=M0%2C0L5%2C5%0AM0%2C0C1%2C1%2C2%2C2%2C3%2C3
const OTHER_COMMANDS = /[a-bd-df-ln-z]/i;

interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * On-curve points of a monotone line ("M x,y" + "C …" segments), read from its `d`
 * attribute: no layout reads, no path measuring. Null if the path has another shape.
 */
function curvePoints(path: SVGPathElement): Point[] | null {
  const d = path.getAttribute("d") ?? "";
  if (OTHER_COMMANDS.test(d)) return null;
  const n = (d.match(PATH_NUMBER) ?? []).map(Number);
  const segments = Math.floor((n.length - POINT_NUMBERS) / CUBIC_NUMBERS);
  if (segments < 1) return null;
  const ends = Array.from({ length: segments }, (_, k) => {
    const at = POINT_NUMBERS + CUBIC_NUMBERS * k + CUBIC_NUMBERS - POINT_NUMBERS;
    return { x: n[at] ?? 0, y: n[at + 1] ?? 0 };
  });
  const all = [{ x: n[0] ?? 0, y: n[1] ?? 0 }, ...ends];
  const step = Math.max(1, Math.ceil(all.length / SAMPLES));
  const thinned = all.filter((_, i) => i % step === 0);
  const last = all.at(-1);
  return last && thinned.at(-1) !== last ? [...thinned, last] : thinned;
}

/** Fallback for unexpected path shapes: evenly spaced along the length. */
function sampledPoints(path: SVGPathElement): Point[] {
  const total = path.getTotalLength();
  return Array.from({ length: SAMPLES }, (_, i) => path.getPointAtLength((total * i) / (SAMPLES - 1)));
}
/** Extra room around the clip so the 2px stroke and round caps are never shaved. */
const CLIP_BLEED = 12;
const DOT_SIZE = 12;
const HALF = 0.5;
const FADE_IN_OFFSET = 0.04;

const prefersReducedMotion = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A frame this short means the main thread had nothing heavy to do. */
const QUIET_FRAME_MS = 24;
const QUIET_FRAMES_NEEDED = 3;
/** Never hold the trace back longer than this, even on a busy device. */
const MAX_QUIET_WAIT_MS = 600;

/**
 * Runs `run` once the main thread has settled (a few consecutive short frames), so the
 * trace does not share its first frames with other charts still being built.
 */
function whenQuiet(run: () => void): () => void {
  let frame = 0;
  let quiet = 0;
  const started = performance.now();
  let last = started;
  const tick = (now: number) => {
    quiet = now - last < QUIET_FRAME_MS ? quiet + 1 : 0;
    last = now;
    if (quiet >= QUIET_FRAMES_NEEDED || now - started > MAX_QUIET_WAIT_MS) run();
    else frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

interface TraceParts {
  readonly container: HTMLElement;
  readonly path: SVGPathElement;
  readonly series: SVGGElement;
  readonly dot: HTMLElement;
}

/**
 * Hands two compositor-friendly animations to the browser with identical timing:
 * the dot's `transform` along pre-sampled points, and a `clip-path` that uncovers
 * the line and its fill up to the dot. No JavaScript runs per frame.
 */
function startTrace({ container, path, series, dot }: TraceParts, delay: number): Animation[] {
  // The chart's SVG sits at the container's top-left corner, as does the dot: no rects to measure.
  const dx = -DOT_SIZE * HALF;
  const dy = -DOT_SIZE * HALF;
  const points = curvePoints(path) ?? sampledPoints(path);
  const right = points.at(-1)?.x ?? 0;
  const count = points.length;
  const timing: KeyframeAnimationOptions = { duration: TRACE_MS, delay, easing: TRACE_EASING, fill: "both" };

  const dotMove = dot.animate(
    points.map((p, i) => ({
      transform: `translate(${p.x + dx}px, ${p.y + dy}px)`,
      opacity: Math.min(1, i / (count - 1) / FADE_IN_OFFSET),
    })),
    timing,
  );
  // Same samples, same offsets: the uncovered edge sits exactly under the dot on every frame.
  const reveal = series.animate(
    points.map((p, i) => ({
      clipPath: `inset(${-CLIP_BLEED}px ${i === count - 1 ? -CLIP_BLEED : Math.max(0, right - p.x)}px ${-CLIP_BLEED}px ${-CLIP_BLEED}px) fill-box`,
    })),
    timing,
  );
  container.setAttribute("data-tracing", "");
  return [dotMove, reveal];
}

/**
 * Draws the chart's lines with travelling dots, once, when the chart first appears
 * (after the launch screen). Each `.trace-dot` in the container draws the matching
 * `.recharts-area` (same order); all share one timing so they arrive together.
 * Calls `onDone` when the dots reach the last value.
 */
export function useLineTrace(
  containerRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  onDone: () => void,
  onStart?: (dotAnimation: Animation) => void,
  delay: number = TRACE_DELAY_MS,
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!enabled || !container) return;
    if (prefersReducedMotion()) {
      container.setAttribute("data-tracing", "");
      onDone();
      return;
    }

    let frame = 0;
    let animations: Animation[] = [];
    let stopWaiting = (): void => undefined;
    let cancelled = false;

    // Recharts draws after measuring its container, so wait for the curves to exist.
    const locate = () => {
      const dots = [...container.querySelectorAll<HTMLElement>(".trace-dot")];
      const parts = [...container.querySelectorAll<SVGGElement>(".recharts-area")].flatMap((series, i) => {
        const path = series.querySelector<SVGPathElement>(".recharts-area-curve");
        const dot = dots[i];
        return path?.getAttribute("d") && dot ? [{ container, path, series, dot }] : [];
      });
      if (!parts.length || parts.length < dots.length) {
        frame = requestAnimationFrame(locate);
        return;
      }
      let stopQuiet = (): void => undefined;
      const stopLaunch = whenLaunchDone(() => {
        stopQuiet = whenQuiet(() => void trace());
      });
      stopWaiting = () => {
        stopLaunch();
        stopQuiet();
      };
      const trace = async () => {
        animations = parts.flatMap((part) => startTrace(part, delay));
        if (animations[0]) onStart?.(animations[0]);
        try {
          await Promise.all(animations.map((a) => a.finished));
        } catch {
          return; // Cancelled by unmount or a range change: nothing to finish.
        }
        if (cancelled) return;
        animations.forEach((a) => a.cancel());
        onDone();
      };
    };
    frame = requestAnimationFrame(locate);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      stopWaiting();
      animations.forEach((a) => a.cancel());
    };
  }, [containerRef, enabled, onDone, onStart, delay]);
}
