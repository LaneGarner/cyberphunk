import { useLayoutEffect, useRef } from "react";
import { parseTimeParam, skyForDate } from "../skyClock.js";

export const SKY_TICK_MS = 60_000;

/** ?time=HH:MM pins the sky for testing; anything else follows the visitor's clock. */
export function skyTimeOverride() {
  return typeof window === "undefined" ? null : parseTimeParam(window.location.search);
}

export function currentSky() {
  return skyForDate(new Date(), skyTimeOverride());
}

/** Calls `onSky(state)` now (before the first frame) and then about once a minute. */
export function useSkyClock(onSky) {
  const cb = useRef(onSky);
  cb.current = onSky;
  useLayoutEffect(() => {
    const override = skyTimeOverride();
    const tick = () => cb.current(skyForDate(new Date(), override));
    tick();
    const id = window.setInterval(tick, SKY_TICK_MS);
    return () => window.clearInterval(id);
  }, []);
}
