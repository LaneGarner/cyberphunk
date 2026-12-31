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
