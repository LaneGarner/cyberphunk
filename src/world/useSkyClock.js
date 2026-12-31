import { useLayoutEffect, useRef } from "react";
import { parseTimeParam, skyForDate } from "../skyClock.js";
import { effectiveTimeOverride, subscribeEnvSettings } from "./weather.js";

export const SKY_TICK_MS = 60_000;

/** ?time=HH:MM pins the sky for testing; otherwise manual time setting or visitor's clock. */
export function skyTimeOverride() {
  if (typeof window === "undefined") return null;
  const fromUrl = parseTimeParam(window.location.search);
  if (fromUrl !== null) return fromUrl;
  return effectiveTimeOverride(window.location.search);
}

export function currentSky() {
  return skyForDate(new Date(), skyTimeOverride());
}

/** Calls `onSky(state)` now, whenever the Time setting changes, and about once a minute. */
export function useSkyClock(onSky) {
  const cb = useRef(onSky);
  cb.current = onSky;
  useLayoutEffect(() => {
    const tick = () => cb.current(skyForDate(new Date(), skyTimeOverride()));
    tick();
    const off = subscribeEnvSettings(tick);
    const id = window.setInterval(tick, SKY_TICK_MS);
    return () => { off(); window.clearInterval(id); };
  }, []);
}
