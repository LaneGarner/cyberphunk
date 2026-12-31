import { CREEK, RIVER_WEST, RIVER_SOUTH, PIER_LOT, FOUNTAINS, FOUNTAIN_WALL, reservedSite, runsBetweenStreets } from "./cityLayout.js";
import { POOL_WATER, POOL_ROOF_Y } from "./rooftopPool.js";
import { driftWithCurrent } from "./waterway.js";

// Phase 4: Unified water volume registry and swimming/wading physics.
// Every body of water in the city is enterable: the edge river (south and west), the
// Greenbelt creek and swimming hole, the rooftop pool, the open harbor water round the pier
// & lighthouse, and fountain basins (wade in shallow ones, swim in deep). Street bridges
// over the creek stay dry.

const GB = reservedSite("greenbelt").parts;
/** Open harbor water round the pier and lighthouse, out on the south river. */
export const HARBOR = { minX: PIER_LOT.minX - 8, maxX: PIER_LOT.maxX + 8, minZ: PIER_LOT.minZ, maxZ: RIVER_SOUTH.maxZ };

export const SWIM_SPEED_FACTOR = 0.58;
export const SWIM_RUN_FACTOR = 0.84;
export const WADE_SPEED_FACTOR = 0.78;
export const SWIM_SUBMERGE = 0.55;
export const WADE_SUBMERGE = 0.16;

export const WATER_VOLUMES = [
  // Ocean-deep harbor round the pier & lighthouse (checked before the river around it)
  { id: "ocean", kind: "ocean", ...HARBOR, surfaceY: -0.05, depth: 3.0, mode: "swim" },
  { id: "river-walk", kind: "river", minX: RIVER_SOUTH.minX, maxX: RIVER_SOUTH.maxX, minZ: RIVER_SOUTH.minZ, maxZ: RIVER_SOUTH.maxZ, surfaceY: 0.03, depth: 1.8, mode: "swim" },
  { id: "river-west", kind: "river", minX: RIVER_WEST.minX, maxX: RIVER_WEST.maxX, minZ: RIVER_WEST.minZ, maxZ: RIVER_SOUTH.minZ, surfaceY: 0.03, depth: 1.8, mode: "swim" },
  ...runsBetweenStreets(CREEK).map((r, i) => ({ id: i ? `creek-${i}` : "creek", kind: "creek", minX: r.minX, maxX: r.maxX, minZ: r.minZ, maxZ: r.maxZ, surfaceY: 0.03, depth: 1.2, mode: "swim" })),
  { id: "greenbelt", kind: "greenbelt", minX: GB.water.minX, maxX: GB.water.maxX, minZ: GB.water.minZ, maxZ: GB.water.maxZ, surfaceY: 0.03, depth: 1.1, mode: "swim" },
  { id: "rooftop-pool", kind: "pool", minX: POOL_WATER.minX, maxX: POOL_WATER.maxX, minZ: POOL_WATER.minZ, maxZ: POOL_WATER.maxZ, surfaceY: POOL_ROOF_Y - 0.06, depth: 1.6, mode: "swim" },
  // Shallow fountain basins: wadeable!
  ...FOUNTAINS.map((f) => ({
    id: f.id,
    kind: "fountain",
    minX: f.x - f.radius,
    maxX: f.x + f.radius,
    minZ: f.z - f.radius,
    maxZ: f.z + f.radius,
    surfaceY: FOUNTAIN_WALL - 0.14,
    depth: 0.55,
    mode: "wade",
  })),
];

/**
 * Returns the water volume containing (x, y, z), or null if on dry land / high above water.
 * Keeps bridges (e.g. Greenbelt footbridge deck) dry when standing above surfaceY + 0.35.
 */
export function waterAt(x, y, z, volumes = WATER_VOLUMES) {
  for (let i = 0; i < volumes.length; i++) {
    const v = volumes[i];
    if (x < v.minX || x > v.maxX || z < v.minZ || z > v.maxZ) continue;
    if (y >= v.surfaceY - 1.6 && y <= v.surfaceY + 0.38) return v;
  }
  return null;
}

/**
 * Target float height and speed multiplier when in a water volume.
 * Respects reduced motion (no bobbing). Never hurts or drowns the player.
 */
export function swimPose(vol, time, { running = false, reducedMotion = false } = {}) {
  if (!vol) return null;
  const isSwim = vol.mode === "swim";
  const bob = reducedMotion ? 0 : Math.sin(time * (isSwim ? 2.4 : 1.8)) * (isSwim ? 0.055 : 0.015);
  const y = vol.surfaceY - (isSwim ? SWIM_SUBMERGE : WADE_SUBMERGE) + bob;
  const speedScale = isSwim ? (running ? SWIM_RUN_FACTOR : SWIM_SPEED_FACTOR) : WADE_SPEED_FACTOR;
  return { y, speedScale, mode: vol.mode, volume: vol };
}

const CURRENT_KINDS = new Set(["river", "creek", "greenbelt"]);

/**
 * Swimming in the river, creek or swimming hole gently carries Dude downstream (easy to swim
 * against); still water (pool, fountains, open harbor) does not move him.
 */
export function swimDrift(vol, x, z, dt) {
  if (!vol || vol.mode !== "swim" || !CURRENT_KINDS.has(vol.kind)) return [x, z];
  return driftWithCurrent(x, z, dt);
}
