// Pure math for the mix. No audio or 3D code here, so it is easy to test.

// 1 inside innerRadius, 0 outside outerRadius, smooth in between.
export function zoneLevel(distance, innerRadius, outerRadius) {
  if (distance <= innerRadius) return 1;
  if (distance >= outerRadius) return 0;
  const t = (distance - innerRadius) / (outerRadius - innerRadius);
  const s = t * t * (3 - 2 * t); // smoothstep
  return 1 - s;
}

// Filter cutoff for a speed, on a musical (logarithmic) scale.
export function filterCutoff(speed, maxSpeed, stillHz, movingHz) {
  const t = Math.max(0, Math.min(1, speed / maxSpeed));
  return stillHz * Math.pow(movingHz / stillHz, t);
}

export function distance2d(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}
