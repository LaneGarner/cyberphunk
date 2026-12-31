// Stage gear landing trigger: landing on a drum or cymbal triggers its audio sample once,
// scaled by landing speed, with a short cooldown to prevent double hits. Never repeats while standing.

export const GEAR_LAND_COOLDOWN_MS = 160;

/** Map downward landing speed (m/s) to a normalized hit velocity in [0.25, 1.0]. */
export function landingVelocity(downSpeed) {
  const s = Math.max(0, Number(downSpeed) || 0);
  return Math.max(0.25, Math.min(1, 0.25 + (s / 14) * 0.75));
}

/** Find a solid collider with a gearSound whose top supports (x, y, z). */
export function findGearUnder(x, z, y, colliders, radius = 0.35) {
  let best = null;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c.gearSound) continue;
    if (x + radius < c.minX || x - radius > c.maxX || z + radius < c.minZ || z - radius > c.maxZ) continue;
    const top = c.height ?? 0;
    if (Math.abs(y - top) <= 0.35) {
      if (!best || top > best.height) best = c;
    }
  }
  return best;
}

export function createGearLandingTracker({ cooldownMs = GEAR_LAND_COOLDOWN_MS } = {}) {
  let lastHitMs = -Infinity;
  let lastKey = null;
  return {
    reset() {
      lastHitMs = -Infinity;
      lastKey = null;
    },
    check({ landed, prevVy = 0, x, z, y, colliders, radius = 0.35, nowMs = performance.now() }) {
      if (!landed) return null;
      const hit = findGearUnder(x, z, y, colliders, radius);
      if (!hit) return null;
      const key = hit.gearSound;
      if (key === lastKey && nowMs - lastHitMs < cooldownMs) return null;
      lastKey = key;
      lastHitMs = nowMs;
      return {
        sound: key,
        velocity: landingVelocity(Math.abs(prevVy)),
      };
    },
  };
}
