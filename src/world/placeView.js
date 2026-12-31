import { cameraConfig, playerConfig, getSpace } from "../config.js";
import { buildingAABBs, groundHeightAt, spaceCeilings, spaceInteriors } from "./city.js";
import { rayClamp } from "./collision.js";

const WALL_MARGIN = 0.8;
const COLLIDER_GAP = 0.35;
// The rig stretches the camera distance this much on portrait screens.
const PORTRAIT_REACH = 1.18;

function distanceToBoxEdge(box, x, z, dx, dz) {
  const tx = dx > 0 ? (box.maxX - x) / dx : dx < 0 ? (box.minX - x) / dx : Infinity;
  const tz = dz > 0 ? (box.maxZ - z) / dz : dz < 0 ? (box.minZ - z) / dz : Infinity;
  return Math.min(tx, tz);
}

// Walls and roof of a space, or nulls for an outdoor space (no walls to stay inside, open sky).
function enclosure(slug, space, { interior, ceiling } = {}) {
  const outdoor = Boolean(space?.outdoor);
  const box = interior !== undefined ? interior : outdoor ? null : spaceInteriors[slug] ?? null;
  const roof = ceiling !== undefined ? ceiling : outdoor ? null : spaceCeilings[slug] ?? null;
  return { box, roof: Number.isFinite(roof) ? roof : null };
}

/** Comfortable camera distance for walking into a space from a wider city view. */
export function placeEntryDistance(slug, options = {}) {
  const { minDistance, placeDistance } = cameraConfig;
  const { box } = enclosure(slug, options.space ?? getSpace(slug), options);
  if (!box) return placeDistance;
  const roomy = (box.maxX - box.minX + box.maxZ - box.minZ) / 4 - WALL_MARGIN;
  return Math.min(placeDistance, Math.max(minDistance, roomy));
}

/**
 * Starting camera for a ?place= deep link: behind the spawn on the far side from the
 * doorway, looking back toward it, with distance and pitch kept inside the walls and
 * below the roof (on any screen shape) and short of any collider. Outdoor spaces have no
 * walls or roof, so only colliders shorten the view.
 */
export function placeStartView(slug, { colliders = buildingAABBs, groundAt = groundHeightAt, space = getSpace(slug), interior, ceiling } = {}) {
  const [sx, sz] = space.spawn;
  const [ex, ez] = space.entrance;
  const yaw = Math.atan2(sx - ex, sz - ez);
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const { box, roof } = enclosure(slug, space, { interior, ceiling });

  const headY = groundAt(sx, sz) + 1.2 * playerConfig.scale;
  const { placeDistance, placePitch, minDistance, followPitch } = cameraConfig;
  const reach = box ? (distanceToBoxEdge(box, sx, sz, dx, dz) - WALL_MARGIN) / PORTRAIT_REACH : Infinity;
  const rise = roof !== null ? (roof - WALL_MARGIN - headY) / PORTRAIT_REACH : Infinity;

  const pitch = Number.isFinite(reach) || Number.isFinite(rise) ? Math.min(placePitch, Math.max(followPitch, Math.atan2(rise, reach))) : placePitch;
  let dist = Math.min(placeDistance, reach / Math.cos(pitch), rise / Math.sin(pitch));

  const cp = Math.cos(pitch);
  const want = dist * PORTRAIT_REACH;
  const free = rayClamp(sx, headY, sz, dx * cp, Math.sin(pitch), dz * cp, want, colliders);
  if (free < want) dist = (free - COLLIDER_GAP) / PORTRAIT_REACH;

  return { yaw, pitch, dist: Math.max(minDistance, dist) };
}
