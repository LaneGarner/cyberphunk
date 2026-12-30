// Pure math for the zoom-driven and proximity-driven music mix.
// No audio or 3D dependencies so it can be unit tested directly.

export function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function distance2d(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}

/**
 * Computes mix levels for the ambient drone, each district stem, and master filter.
 *
 * Behavior:
 * - Wide view (high cameraDist): ambient drone dominates; district grooves sit far back/silent.
 * - Mid view (zooming toward a district): drone recedes; nearby district groove rises, with
 *   subtle bleed from neighboring districts so the pocket locks in.
 * - Close view (low cameraDist over a district): drone drops to minLevel; the focused district's
 *   part pulls forward nearly solo while distant districts duck way down.
 */
export function computeMix({ targetX, targetZ, cameraDist, stems, drone, filter }) {
  // zoomT: 0 when wide (drone), 1 when zoomed all the way in (solo focus).
  const zoomT = 1 - smoothstep(drone.closeDistance, drone.wideDistance, cameraDist);

  // Ambient drone fades out as you zoom in.
  const droneFactor = drone.minLevel + (1 - drone.minLevel) * (1 - zoomT);
  const droneLevel = droneFactor * drone.volume;

  // Presence of grooves overall ramps up as you zoom in from wide view.
  const groovePresence = smoothstep(0.05, 0.7, zoomT);

  // Proximity radius narrows as you zoom closer so the focused part pulls forward solo-ish.
  // At mid zoom (~0.45): generous radius so nearby districts blend.
  // At close zoom (1.0): tight focus radius around the active stage.
  const innerRadius = 11 - 3 * zoomT;   // 11 -> 8
  const outerRadius = 56 - 30 * zoomT;  // 56 -> 26

  let closestId = null;
  let closestDist = Infinity;
  const rawScores = {};

  for (const stem of stems) {
    const d = distance2d(targetX, targetZ, stem.position[0], stem.position[1]);
    if (d < closestDist) {
      closestDist = d;
      closestId = stem.id;
    }
    const prox = 1 - smoothstep(innerRadius, outerRadius, d);
    rawScores[stem.id] = prox;
  }

  // Solo boost at close zoom: duck non-focused stems further when zoomed tight onto one district.
  const soloFocus = smoothstep(0.55, 0.98, zoomT);
  const levels = {};
  for (const stem of stems) {
    let score = rawScores[stem.id] * groovePresence;
    if (stem.id !== closestId) {
      score *= 1 - 0.72 * soloFocus;
    } else {
      // Gently lift the focused stem so it leads cleanly up close.
      score = Math.min(1, score * (1 + 0.15 * soloFocus));
    }
    levels[stem.id] = clamp01(score) * stem.volume;
  }

  // Filter opens logarithmically as you zoom in.
  const filterHz = filter.wideHz * Math.pow(filter.closeHz / filter.wideHz, zoomT);

  const activeDistrict = closestDist < 28 && zoomT > 0.2 ? closestId : null;

  return {
    zoomT,
    droneLevel,
    levels,
    filterHz,
    activeDistrict,
  };
}
