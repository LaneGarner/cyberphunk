// Axis-aligned building boxes { minX, maxX, minZ, maxZ, height } (base at y = 0).

// Pushes a circle (the player) out of every box it overlaps, which slides it smoothly
// along walls. Boxes you can step onto or stand on top of are ignored.
export const OBSTACLE_STEP = 0.35;

export function resolveCircle(p, radius, boxes, stepHeight) {
  // Only low curbs (<= OBSTACLE_STEP) can be stepped straight over; benches, tables,
  // planters, crates and fountain rims (0.45..1.0 high) must always block walking.
  const obsStep = Math.min(stepHeight, OBSTACLE_STEP);
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.height <= p.y + obsStep) continue;
    if (b.minY != null && p.y + obsStep < b.minY) continue;
    if (b.shape === "cylinder") {
      const dx = p.x - b.x;
      const dz = p.z - b.z;
      const minDist = radius + b.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 >= minDist * minDist) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x = b.x + (dx / d) * minDist;
        p.z = b.z + (dz / d) * minDist;
      } else {
        p.x = b.x + minDist;
      }
      continue;
    }
    const cx = Math.max(b.minX, Math.min(p.x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(p.z, b.maxZ));
    const dx = p.x - cx;
    const dz = p.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      p.x = cx + (dx / d) * radius;
      p.z = cz + (dz / d) * radius;
    } else {
      // Centre is inside the box: leave by the nearest face.
      const exits = [p.x - b.minX, b.maxX - p.x, p.z - b.minZ, b.maxZ - p.z];
      const m = Math.min(...exits);
      if (m === exits[0]) p.x = b.minX - radius;
      else if (m === exits[1]) p.x = b.maxX + radius;
      else if (m === exits[2]) p.z = b.minZ - radius;
      else p.z = b.maxZ + radius;
    }
  }
}

// Distance along the ray (origin + dir * t, dir normalized) to the first box hit, or maxLen.
const span = { tmin: 0, tmax: 0 };

function slab(o, d, lo, hi) {
  if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
  let t1 = (lo - o) / d;
  let t2 = (hi - o) / d;
  if (t1 > t2) {
    const t = t1;
    t1 = t2;
    t2 = t;
  }
  if (t1 > span.tmin) span.tmin = t1;
  if (t2 < span.tmax) span.tmax = t2;
  return span.tmin <= span.tmax;
}

export function rayClamp(ox, oy, oz, dx, dy, dz, maxLen, boxes) {
  let best = maxLen;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    span.tmin = 0;
    span.tmax = best;
    if (!slab(ox, dx, b.minX, b.maxX)) continue;
    if (!slab(oy, dy, b.minY ?? 0, b.height)) continue;
    if (!slab(oz, dz, b.minZ, b.maxZ)) continue;
    if (span.tmin > 0 && span.tmin < best) best = span.tmin;
  }
  return best;
}
