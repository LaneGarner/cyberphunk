// Aisle audit: every visually open gap between two solid colliders must either be a
// closed seam or wide enough for the pill figure to walk through comfortably.
import { playerConfig } from "../config.js";

/** Widest part of the figure (headphone cups, 0.415 each side at scale 1) at city scale. */
export const FIGURE_WIDTH = 2 * 0.415 * playerConfig.scale;
/** Collider radius the rig uses. */
export const PLAYER_RADIUS = playerConfig.radius * playerConfig.scale * 0.7;
/** Narrowest open path allowed: 1.5x the figure's width (collider diameter plus margin). */
export const MIN_AISLE = 1.5 * FIGURE_WIDTH;
/** Gaps up to this read as a closed seam, not a path. */
export const CLOSED_GAP = 0.5;
/** Boxes whose base sits this far above the floor are overhead (the figure walks under). */
export const HEADROOM = 1.8;

export const boxGap = (a, b) => Math.hypot(Math.max(0, a.minX - b.maxX, b.minX - a.maxX), Math.max(0, a.minZ - b.maxZ, b.minZ - a.maxZ));

export const solidAt = (b, y) => b.height > y + playerConfig.stepHeight && (b.base ?? 0) < y + HEADROOM;

const inside = (b, x, z) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ;

/**
 * Floor a point-sized walker reaches from `start` (the visually open floor), on a grid of
 * `step` over `bounds`, with the rig's step limit. Returns has(x, z, y).
 */
export function openFloor({ boxes, ground = () => null, start, bounds, step = 0.1 }) {
  const nx = Math.ceil((bounds.maxX - bounds.minX) / step) + 1;
  const nz = Math.ceil((bounds.maxZ - bounds.minZ) / step) + 1;
  const toI = (x) => Math.round((x - bounds.minX) / step);
  const toJ = (z) => Math.round((z - bounds.minZ) / step);
  const levels = new Map();
  const seen = new Set();
  const groundAt = (x, z, fromY) => ground(x, z, fromY) ?? 0;
  const blocked = (x, z, y) => boxes.some((b) => solidAt(b, y) && inside(b, x, z));
  const [sx, sz] = start;
  const sy = groundAt(sx, sz, Infinity);
  const queue = [[toI(sx), toJ(sz), sy]];
  const key = (i, j, y) => `${i},${j},${Math.round(y * 10)}`;
  seen.add(key(...queue[0]));
  for (let head = 0; head < queue.length; head++) {
    const [i, j, y] = queue[head];
    const ck = i * nz + j;
    if (!levels.has(ck)) levels.set(ck, []);
    levels.get(ck).push(y);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
      const x = bounds.minX + ni * step;
      const z = bounds.minZ + nj * step;
      const g = groundAt(x, z, y);
      if (Math.abs(g - y) > playerConfig.stepHeight || blocked(x, z, g)) continue;
      const k = key(ni, nj, g);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push([ni, nj, g]);
    }
  }
  return (x, z, y) => {
    const i = toI(x);
    const j = toJ(z);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return false;
    return (levels.get(i * nz + j) ?? []).some((ly) => Math.abs(ly - y) <= playerConfig.stepHeight);
  };
}

// Points inside the gap between two boxes: the middle of the gap across each separated
// axis, spread along any overlapping axis.
function gapSamples(a, b) {
  const axis = (a0, a1, b0, b1) => {
    if (a1 <= b0) return [(a1 + b0) / 2];
    if (b1 <= a0) return [(b1 + a0) / 2];
    const lo = Math.max(a0, b0);
    const hi = Math.min(a1, b1);
    return [0.1, 0.3, 0.5, 0.7, 0.9].map((t) => lo + (hi - lo) * t);
  };
  const xs = axis(a.minX, a.maxX, b.minX, b.maxX);
  const zs = axis(a.minZ, a.maxZ, b.minZ, b.maxZ);
  return xs.flatMap((x) => zs.map((z) => [x, z]));
}

/**
 * Tight squeezes: pairs of solid boxes at floor height `y` whose gap is wider than a seam
 * but narrower than MIN_AISLE, where the gap is open floor (`isOpen(x, z, y)`). Boxes
 * sharing a `group` are one prop (a drum kit) and are not checked against each other.
 * Also returns the narrowest open aisle that passed.
 */
export function tightSqueezes(boxes, y, isOpen) {
  const solid = boxes.filter((b) => solidAt(b, y));
  const squeezes = [];
  let narrowest = Infinity;
  for (let i = 0; i < solid.length; i++) {
    for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i];
      const b = solid[j];
      if (a.group && a.group === b.group) continue;
      const gap = boxGap(a, b);
      if (gap <= CLOSED_GAP) continue;
      if (!gapSamples(a, b).some(([x, z]) => isOpen(x, z, y))) continue;
      if (gap < MIN_AISLE) squeezes.push({ a, b, gap });
      else narrowest = Math.min(narrowest, gap);
    }
  }
  return { squeezes, narrowest };
}
