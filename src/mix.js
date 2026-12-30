// Pure mix math for the city, the hidden vinyl world and the 2022 origin room.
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

// Equal-power crossfade: fadeIn² + fadeOut² === 1 for every t.
export function equalPower(t) {
  const c = clamp01(t);
  return { fadeIn: Math.sin(c * Math.PI * 0.5), fadeOut: Math.cos(c * Math.PI * 0.5) };
}

export function spacePresence(x, z, space) {
  const d = distance2d(x, z, space.center[0], space.center[1]);
  return 1 - smoothstep(space.innerRadius, space.outerRadius, d);
}

export function loopStepSeconds(bpm) {
  return 60 / bpm / 4;
}

function emptyLevels(spaces) {
  const levels = {};
  for (const s of spaces) levels[s.slug] = 0;
  return levels;
}

/**
 * City mix: the open-street drone crossfades (equal power) into whichever space you
 * walk into. Spaces are far enough apart that at most one is ever dominant.
 */
export function computeCityMix({ x, z, spaces, drone, shimmer, portal, master, paused = false }) {
  const levels = emptyLevels(spaces);
  let presence = 0;
  let activeSpace = null;
  for (const s of spaces) {
    const p = spacePresence(x, z, s);
    levels[s.slug] = equalPower(p).fadeIn * s.volume;
    if (p > presence) {
      presence = p;
      activeSpace = s.slug;
    }
  }
  const droneLevel = equalPower(presence).fadeOut * drone.volume;
  const rad = Math.hypot(x, z);
  const cue = portal ? 1 - smoothstep(portal.triggerRadius, portal.cueRadius, rad) : 0;
  return {
    mode: "city",
    master: paused ? 0 : master,
    droneLevel,
    levels,
    shimmerLevel: shimmer ? cue * shimmer.volume : 0,
    filterHz: 18000,
    activeSpace: presence > 0.5 ? activeSpace : null,
    presence,
  };
}

/** Hidden vinyl world: the original PR 1 proximity zones + speed-opened filter. */
export function computeHiddenMix({ x, z, speed, zones, spaces, drone, master, paused = false }) {
  const levels = emptyLevels(spaces);
  for (const zone of zones) {
    const d = distance2d(x, z, zone.position[0], zone.position[1]);
    const lv = (1 - smoothstep(zone.innerRadius, zone.outerRadius, d)) * zone.volume;
    levels[zone.layer] = Math.max(levels[zone.layer] ?? 0, lv);
  }
  const t = clamp01(speed / 7);
  return {
    mode: "hidden",
    master: paused ? 0 : master,
    droneLevel: drone.hiddenLevel,
    levels,
    shimmerLevel: 0,
    filterHz: 350 * Math.pow(14000 / 350, t),
    activeSpace: null,
    presence: 0,
  };
}

/** 2022 origin room: just a quiet ambient drone bed. */
export function computeOriginMix({ spaces, drone, master, paused = false }) {
  return {
    mode: "origin",
    master: paused ? 0 : master,
    droneLevel: drone.originLevel,
    levels: emptyLevels(spaces),
    shimmerLevel: 0,
    filterHz: 18000,
    activeSpace: null,
    presence: 0,
  };
}

// Worst-case summed amplitude of every layer playing at once (used to keep headroom).
export function summedLevel(mix) {
  return mix.droneLevel + mix.shimmerLevel + Object.values(mix.levels).reduce((a, b) => a + b, 0);
}
