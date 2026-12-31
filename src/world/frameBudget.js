// Frame budget helpers: desktop DPR cap, launch/idle/hidden render modes.
// Visual quality is not permanently lowered: adaptive tiers still recover to full,
// and the desktop cap only limits retina oversampling.

export const DESKTOP_DPR_CAP = 1.5;
export const MOBILE_DPR_CAP = 2;
export const IDLE_FPS = 30;
export const IDLE_AFTER_MS = 1400;
export const LAUNCH_FPS = 8;

export function isCoarsePointer(matchMedia = globalThis.matchMedia) {
  try {
    return Boolean(matchMedia?.("(pointer: coarse)")?.matches);
  } catch {
    return false;
  }
}

export function cappedPixelRatio(devicePixelRatio, { coarse = false, tierMax = 2 } = {}) {
  const cap = coarse ? MOBILE_DPR_CAP : DESKTOP_DPR_CAP;
  const dpr = Number(devicePixelRatio);
  const safe = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const tier = Number.isFinite(tierMax) && tierMax > 0 ? tierMax : cap;
  return Math.min(safe, cap, tier);
}

/** Shadow frustum half-size in world units. Zoomed out keeps the old 80 m coverage. */
export function shadowExtentForDistance(cameraDistance) {
  const d = Number(cameraDistance);
  if (!Number.isFinite(d) || d <= 0) return 80;
  return Math.min(80, Math.max(36, d * 1.05));
}

export function renderMode({ hidden, launchStatic, idle }) {
  if (hidden) return "hidden";
  if (launchStatic) return "launch";
  if (idle) return "idle";
  return "full";
}

/**
 * Enclosed interior furniture is invisible behind exterior walls beyond 95m;
 * culling only distant interior props cuts draw calls without changing a single visible pixel.
 */
export const INTERIOR_CULL_DIST = 95;
export function shouldCullInterior(distSq, activePlace, slug) {
  if (activePlace === slug) return false;
  return distSq > INTERIOR_CULL_DIST * INTERIOR_CULL_DIST;
}
