// Keeps the orbit camera out of building boxes { minX, maxX, minZ, maxZ, height } (base at y = 0)
// without reacting to buildings that merely stand between the camera and the figure.

export const CAMERA_MARGIN = 0.45;
// Closest the camera may sit to the figure's head, well clear of the pill.
export const CAMERA_MIN_GAP = 4.5;
const PITCH_STEP = 0.05;
const MAX_PUSH = 8;
const STICKY = 1.5;

function inside(b, x, y, z, m) {
  return y < b.height + m && x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m;
}

export function boxAt(x, y, z, boxes, margin = CAMERA_MARGIN) {
  for (let i = 0; i < boxes.length; i++) {
    if (inside(boxes[i], x, y, z, margin)) return boxes[i];
  }
  return null;
}

// Where the ray (origin + dir * t) enters and leaves the margin-grown box.
function span(o, d, b, m) {
  let lo = -Infinity;
  let hi = Infinity;
  const axes = [
    [o[0], d[0], b.minX - m, b.maxX + m],
    [o[1], d[1], -Infinity, b.height + m],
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
 * Walks the camera along its ray until it is outside every box: toward the head (`pull`)
 * or away from it (`push`). Returns the free distance, or null if none fits.
 */
export function slideAlongRay(origin, dir, want, boxes, way, { margin = CAMERA_MARGIN, minGap = CAMERA_MIN_GAP, maxPush = MAX_PUSH } = {}) {
  let t = want;
  for (let i = 0; i < 12; i++) {
    const b = boxAt(origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t, boxes, margin);
    if (!b) return t;
    const s = span(origin, dir, b, margin);
    if (!s) return t;
    t = way === "pull" ? s.enter - 1e-3 : s.exit + 1e-3;
    if (t < minGap || t > want + maxPush) return null;
  }
  return null;
}

/**
 * Nearest clear orbit to the wanted one. Untouched whenever the camera point itself is
 * outside every building; otherwise it slides in or out along the ray, or tilts up over
 * the box, whichever moves the camera least. `prev` (the last result) is favoured so the
 * choice doesn't flicker frame to frame.
 */
export function clearOrbit({ head, yaw, pitch, dist, boxes, maxPitch, prev = null, margin = CAMERA_MARGIN, minGap = CAMERA_MIN_GAP }) {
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
  for (let p = pitch; ; p = Math.min(top, p + PITCH_STEP)) {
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

  // Pressed against something tall: tilt fully up and back out over it.
  const t = slideAlongRay(head, dirAt(top), dist, boxes, "push", { margin, minGap, maxPush: Infinity });
  return { dist: t ?? dist, pitch: top, way: "push" };
}
