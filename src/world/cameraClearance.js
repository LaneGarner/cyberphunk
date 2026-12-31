// Keeps the orbit camera out of building boxes { minX, maxX, minZ, maxZ, height } (base at y = 0)
// and provides spring-arm collision, thin-occluder hit tests, and indoor near-wall cutaway math.

export const CAMERA_MARGIN = 0.45;
// Closest the camera may sit to the figure's head in open orbit, well clear of the pill.
export const CAMERA_MIN_GAP = 4.5;
// Closest a spring-arm camera may pull in front of a tight wall (still > near-plane reach).
export const SPRING_MIN_GAP = 1.15;
// Distance below which an indoor perimeter wall cuts away instead of cramping the camera.
export const INDOOR_COMFORT_DIST = 3.2;
const PITCH_STEP = 0.05;
const MAX_PUSH = 8;
const STICKY = 1.5;

function inside(b, x, y, z, m) {
  const minY = (b.minY ?? 0) - m;
  return y > minY && y < b.height + m && x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m;
}

export function boxAt(x, y, z, boxes, margin = CAMERA_MARGIN) {
  for (let i = 0; i < boxes.length; i++) {
    if (inside(boxes[i], x, y, z, margin)) return boxes[i];
  }
  return null;
}

/**
 * True for solid walls and buildings that should push the spring-arm camera.
 * Thin/small props (poles, signs, trees, railings, benches, string lights) return false
 * so they fade instead of pushing the camera in.
 */
export function isSolidCameraBlocker(b) {
  if (!b || b.thin || b.shape === "cylinder") return false;
  const h = (b.height ?? 0) - (b.minY ?? 0);
  if (h < 1.8) return false;
  const dx = b.maxX - b.minX;
  const dz = b.maxZ - b.minZ;
  return Math.max(dx, dz) >= 1.4;
}

// Where the ray (origin + dir * t) enters and leaves the margin-grown box.
function span(o, d, b, m, useMinY = false) {
  let lo = -Infinity;
  let hi = Infinity;
  const minY = useMinY ? (b.minY ?? 0) - m : -Infinity;
  const axes = [
    [o[0], d[0], b.minX - m, b.maxX + m],
    [o[1], d[1], minY, b.height + m],
    [o[2], d[2], b.minZ - m, b.maxZ + m],
  ];
  for (const [oa, da, min, max] of axes) {
    if (Math.abs(da) < 1e-9) {
      if (oa <= min || oa >= max) return null;
      continue;
    }
    let t1 = (min - oa) / da;
    let t2 = (max - oa) / da;
    if (t1 > t2) [t1, t2] = [t2, t1];
    lo = Math.max(lo, t1);
    hi = Math.min(hi, t2);
  }
  return lo <= hi ? { enter: lo, exit: hi } : null;
}

/**
 * Walks the camera along its ray until it is outside every box: toward the head (pull)
 * or away from it (push). Returns the free distance, or null if none fits.
 */
export function slideAlongRay(origin, dir, want, boxes, way, { margin = CAMERA_MARGIN, minGap = CAMERA_MIN_GAP, maxPush = MAX_PUSH } = {}) {
  let t = want;
  for (let i = 0; i < 12; i++) {
    const b = boxAt(origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t, boxes, margin);
    if (!b) return t;
    const s = span(origin, dir, b, margin, false);
    if (!s) return t;
    t = way === "pull" ? s.enter - 1e-3 : s.exit + 1e-3;
    if (t < minGap || t > want + maxPush) return null;
  }
  return null;
}

/**
 * Nearest clear orbit to the wanted one. Untouched whenever the camera point itself is
 * outside every building; otherwise it slides in or out along the ray, or tilts up over
 * the box, whichever moves the camera least. prev (the last result) is favoured so the
 * choice doesn't flicker frame to frame.
 */
export function clearOrbit({ head, yaw, pitch, dist, boxes, maxPitch, prev = null, margin = CAMERA_MARGIN, minGap = CAMERA_MIN_GAP }) {
  if (!Number.isFinite(pitch) || !Number.isFinite(dist) || !Number.isFinite(yaw)) {
    return { dist: Number.isFinite(dist) ? dist : 8, pitch: Number.isFinite(pitch) ? pitch : 0.3, way: null };
  }
  const dirAt = (p) => [Math.sin(yaw) * Math.cos(p), Math.sin(p), Math.cos(yaw) * Math.cos(p)];
  const d0 = dirAt(pitch);
  if (!boxAt(head[0] + d0[0] * dist, head[1] + d0[1] * dist, head[2] + d0[2] * dist, boxes, margin)) {
    return { dist, pitch, way: null };
  }

  const wx = dist * Math.cos(pitch);
  const wy = dist * Math.sin(pitch);
  let best = null;
  let bestCost = Infinity;
  const top = Math.max(pitch, maxPitch);
  for (let p = pitch, guard = 0; guard < 80; guard++, p = Math.min(top, p + PITCH_STEP)) {
    const dir = dirAt(p);
    for (const way of ["pull", "push"]) {
      const t = slideAlongRay(head, dir, dist, boxes, way, { margin, minGap });
      if (t === null) continue;
      let cost = Math.hypot(t * Math.cos(p) - wx, t * Math.sin(p) - wy);
      if (prev && prev.way === way) cost -= STICKY;
      if (cost < bestCost) {
        bestCost = cost;
        best = { dist: t, pitch: p, way };
      }
    }
    if (p >= top) break;
  }
  if (best) return best;

  const t = slideAlongRay(head, dirAt(top), dist, boxes, "push", { margin, minGap, maxPush: Infinity });
  return { dist: t ?? dist, pitch: top, way: "push" };
}

/**
 * Spring-arm camera collision: casts a margin-padded ray from head along unit dir up to want.
 * Any solid wall or building between figure and camera pulls the camera smoothly in front of it.
 * Thin/small props are skipped so they fade instead of pushing the camera.
 * hysteresis prevents edge jitter when the ray grazes a building corner.
 */
export function springArmTarget({
  head,
  dir,
  want,
  boxes,
  margin = CAMERA_MARGIN,
  minGap = SPRING_MIN_GAP,
  prevTarget = null,
  hysteresis = 0.35,
  ignoreBox = null,
}) {
  let tHit = want;
  let hitBox = null;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (!isSolidCameraBlocker(b)) continue;
    if (ignoreBox && ignoreBox(b)) continue;
    const s = span(head, dir, b, margin, true);
    if (!s || s.exit <= 0.05) continue;
    if (s.enter > 0.05 && s.enter < tHit) {
      tHit = s.enter - 0.02;
      hitBox = b;
    } else if (s.enter <= 0.05 && s.exit >= want) {
      tHit = Math.min(tHit, minGap);
      hitBox = b;
    }
  }

  let dist = Math.max(minGap, Math.min(want, tHit));
  if (prevTarget !== null && dist > prevTarget && dist - prevTarget < hysteresis && prevTarget < want) {
    dist = Math.min(want, prevTarget);
  }
  return { dist, blocked: dist < want - 0.05, hitBox };
}

/**
 * Asymmetric spring-arm smoothing: fast pull-in when a wall intervenes, slow ease back out
 * once sightline clears. Instant under reduced motion.
 */
export function stepSpringArm(current, target, dt, { reducedMotion = false, inRate = 18, outRate = 3.5 } = {}) {
  if (reducedMotion || current == null) return target;
  const rate = target < current ? inRate : outRate;
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

/**
 * True if segment a -> b passes through box (padded by pad).
 * Used for fading thin occluders (poles, signs, trees, railings, string lights)
 * and detecting indoor near walls between camera and figure.
 */
export function segmentHitsBox(a, b, box, pad = 0.55) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return false;
  const dir = [dx / len, dy / len, dz / len];
  const s = span(a, dir, box, pad, true);
  if (!s) return false;
  return s.exit > 0.08 * len && s.enter < 0.96 * len;
}

/**
 * Indoor cutaway check: when the player is inside an indoor room and one of that room's
 * perimeter walls lies between head and desired camera (or would push the camera closer than
 * nearComfort), hide/fade that near wall instead of popping the camera into the figure.
 */
export function shouldCutawayWall({ head, dir, want, wallBox, margin = CAMERA_MARGIN, nearComfort = INDOOR_COMFORT_DIST }) {
  const s = span(head, dir, wallBox, margin, true);
  if (!s || s.exit <= 0.05) return false;
  return s.enter > 0.05 && s.enter < Math.max(want, nearComfort);
}

/** Lowest the orbit camera may sit: a little above the ground under it (hills, steps, decks). */
export const GROUND_CLEARANCE = 0.45;
export function cameraAboveGround(cy, groundY, feetY, clearance = GROUND_CLEARANCE) {
  if (!Number.isFinite(groundY)) return cy;
  // Ground far above the feet is a wall top or roof edge, which the spring arm handles.
  const g = Number.isFinite(feetY) ? Math.min(groundY, feetY + 3) : groundY;
  return Math.max(cy, g + clearance);
}

// ---------- Fading whatever blocks the view of the figure ----------

export const OCCLUDER_FADE_TO = 0.16;
export const OCCLUDER_FADE_RATE = 7;
const OCCLUDER_CELL = 8;
const OCCLUDER_PAD = 0.35;
const NEVER_FADE_NAME = /(ground|floor|road|paving|sidewalk|curb|terrain|lawn|grass|water|river|shell-walls|sky)/i;

/**
 * Whether a mesh may fade out when it blocks the view. Ground, floors, roads, water, roofs
 * and the walls of a room (those use camera clearance and cutaways) never fade, so you can
 * never see through the floor. `name` is the mesh's own name; `excluded` marks room shells.
 */
export function isFadeableOccluder({ name = "", box, excluded = false }) {
  if (excluded || !box) return false;
  if (NEVER_FADE_NAME.test(name)) return false;
  const sx = box.maxX - box.minX;
  const sy = box.height - (box.minY ?? 0);
  const sz = box.maxZ - box.minZ;
  if (!(sx > 0 || sz > 0) || !(sy > 0)) return false;
  // Flat slabs (floors, paths, pads, decks) stay put.
  if (sy < 0.4 && Math.max(sx, sz) > 2) return false;
  if (sx > 14 || sz > 14 || sy > 16) return false;
  return true;
}

/** Eases an opacity toward its target and settles exactly on it (no pop at either end). */
export function stepFade(opacity, target, dt, { reducedMotion = false, rate = OCCLUDER_FADE_RATE } = {}) {
  if (reducedMotion) return target;
  const next = opacity + (target - opacity) * (1 - Math.exp(-rate * dt));
  return Math.abs(next - target) < 0.004 ? target : next;
}

/**
 * Keeps a spatial grid of fadeable occluders (each { box, ... }) and, each frame, fades the
 * ones crossing the rays from the camera to the figure's head and chest, easing them back
 * once clear. Only grid cells around those rays (plus anything still faded) are checked.
 * update() returns the items whose opacity changed this frame.
 */
export function createOccluderFader(entries, { fadeTo = OCCLUDER_FADE_TO, cell = OCCLUDER_CELL, pad = OCCLUDER_PAD } = {}) {
  const items = entries.filter((e) => isFadeableOccluder(e));
  for (const it of items) it.opacity = 1;
  const grid = new Map();
  const key = (ix, iz) => ix * 73856093 + iz * 19349663;
  items.forEach((it, idx) => {
    const b = it.box;
    for (let ix = Math.floor(b.minX / cell); ix <= Math.floor(b.maxX / cell); ix++) {
      for (let iz = Math.floor(b.minZ / cell); iz <= Math.floor(b.maxZ / cell); iz++) {
        const k = key(ix, iz);
        let list = grid.get(k);
        if (!list) grid.set(k, (list = []));
        list.push(idx);
      }
    }
  });
  const faded = new Set();
  const stamp = new Int32Array(items.length);
  const hitMark = new Uint8Array(items.length);
  let frame = 0;
  const changed = [];
  return {
    items,
    /** head and chest are figure points, cam the camera; skip (e.g. far zoom, shots) clears all. */
    update({ head, chest = head, cam, dt, reducedMotion = false, skip = false }) {
      frame++;
      changed.length = 0;
      const touched = [];
      if (!skip) {
        const minX = Math.min(head[0], chest[0], cam[0]) - pad;
        const maxX = Math.max(head[0], chest[0], cam[0]) + pad;
        const minZ = Math.min(head[2], chest[2], cam[2]) - pad;
        const maxZ = Math.max(head[2], chest[2], cam[2]) + pad;
        for (let ix = Math.floor(minX / cell); ix <= Math.floor(maxX / cell); ix++) {
          for (let iz = Math.floor(minZ / cell); iz <= Math.floor(maxZ / cell); iz++) {
            const list = grid.get(key(ix, iz));
            if (!list) continue;
            for (const idx of list) {
              if (stamp[idx] === frame) continue;
              stamp[idx] = frame;
              const b = items[idx].box;
              hitMark[idx] = segmentHitsBox(head, cam, b, pad) || segmentHitsBox(chest, cam, b, pad) ? 1 : 0;
              touched.push(idx);
            }
          }
        }
      }
      for (const idx of faded) {
        if (stamp[idx] !== frame) {
          stamp[idx] = frame;
          hitMark[idx] = 0;
          touched.push(idx);
        }
      }
      for (const idx of touched) {
        const it = items[idx];
        const target = hitMark[idx] ? fadeTo : 1;
        if (it.opacity === target) continue;
        it.opacity = stepFade(it.opacity, target, dt, { reducedMotion });
        if (it.opacity < 1) faded.add(idx);
        else faded.delete(idx);
        changed.push(it);
      }
      return changed;
    },
  };
}
