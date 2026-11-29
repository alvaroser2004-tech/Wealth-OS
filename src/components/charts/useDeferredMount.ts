"use client";

import { startTransition, useEffect, useState } from "react";

/** Two frames: the section's first paint is on screen before charts are built. */
const DEFAULT_FRAMES = 2;

/**
 * False on the first paint, true `frames` frames later (as a low-priority update).
 * Different charts use different counts so they are built in separate, smaller tasks.
 * Lets a section paint and start its slide-in before heavy charts are built;
 * the slide runs on the compositor, so building the charts cannot stall it.
 */
export function useDeferredMount(frames: number = DEFAULT_FRAMES): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let frame = 0;
    let remaining = frames;
    const wait = () => {
      remaining -= 1;
      if (remaining > 0) frame = requestAnimationFrame(wait);
      else startTransition(() => setReady(true));
    };
    frame = requestAnimationFrame(wait);
    return () => cancelAnimationFrame(frame);
  }, [frames]);
  return ready;
}
