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

export function spacePresence(x, z, space, y = null) {
  const b = space.bounds;
  if (y != null && b && ((b.minY != null && y < b.minY) || (b.maxY != null && y > b.maxY))) return 0;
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

function emptyStageLevels(stages = []) {
  const out = {};
  for (const st of stages) out[st.id] = 0;
  return out;
}

/** 0..1 closeness to a stage centre: 1 anywhere on the stage, 0 beyond band.outerRadius. */
export function stageProximity(x, z, stage, band) {
  const d = distance2d(x, z, stage.position[0], stage.position[1]);
  return 1 - smoothstep(band.innerRadius, band.outerRadius, d);
}

/**
 * Main-area band: every instrument keeps a quiet bed near the stages, and the
 * stage you stand on fades its own instrument up with an equal-power curve driven by
 * distance to that stage. `focus` (0..1) is how strongly any stage is in front.
 */
export function computeStageLevels(x, z, stages, band) {
  const levels = emptyStageLevels(stages);
  let focus = 0;
  let activeStage = null;
  const nearest = Math.min(...stages.map((st) => distance2d(x, z, st.position[0], st.position[1])));
  const area = 1 - smoothstep(band.areaInner, band.areaOuter, nearest);
  for (const st of stages) {
    const p = stageProximity(x, z, st, band);
    levels[st.id] = st.volume * area * (band.bed + (1 - band.bed) * equalPower(p).fadeIn);
    if (p > focus) {
      focus = p;
      activeStage = st.id;
    }
  }
  return { levels, focus, activeStage: focus > 0.5 ? activeStage : null, area };
}

/**
 * City mix: the open-street drone and the stage band crossfade (equal power) into
 * whichever space you walk into. Spaces are far enough apart that at most one is ever
 * dominant. On a stage the drone dips toward band.droneFloor as that instrument rises.
 * Levels stay continuous in position (smooth crossfades); `place`, the stable doorway
 * place state (null = street), decides the active space and stage when given.
 */
/** Smooth ~1.3-1.7s crossfade time constant (setTargetAtTime tau) when entering/exiting a space. */
export const SPACE_FADE_TIME_CONSTANT = 0.42;

// Round 4 place music split:
// - Outdoor spaces below play the live drone (with per-place vibe modulation) instead of their own songs.
// - Record shop goes silent and only plays whichever record Dude carries into the listening room.
// - All other spaces (farmers market, rooftop, pier, indoor places) and the 4 stages keep their own songs.
export const DRONE_OUTDOOR_PLACES = new Set(["vegetable-garden", "rooftop-pool", "river-walk", "the-boardwalk", "greenbelt"]);
export const SILENT_SPACE_SLUGS = new Set(["record-shop"]);

/**
 * Phase 13 strict zero-bleed city mix:
 * - Space songs are completely silent (0) outside every space (streets, walls, rooftops, zoomed out).
 * - Only the street drone (and outdoor stages) play outside.
 * - Stepping strictly inside a space sets that space's target to s.volume and the street drone to 0;
 *   engine.js ramps them smoothly over ~1.3-1.7s via SPACE_FADE_TIME_CONSTANT.
 */
export function computeCityMix({ x, y = 0, z, spaces, drone, shimmer, portal, master, stages = [], band = null, paused = false, place, ceilings = null }) {
  const levels = emptyLevels(spaces);
  const stable = place !== undefined;
  let inSpace = null;
  if (stable) {
    inSpace = place && place in levels ? place : null;
  } else {
    for (const s of spaces) {
      const b = s.bounds;
      if (b && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && (b.minY == null || y >= b.minY) && (b.maxY == null || y <= b.maxY)) {
        inSpace = s.slug;
        break;
      }
    }
  }
  if (inSpace && ceilings && ceilings[inSpace] != null && y >= ceilings[inSpace] - 0.25) {
    inSpace = null;
  }
  const presence = inSpace ? 1 : 0;
  const isSilentSpace = Boolean(inSpace && SILENT_SPACE_SLUGS.has(inSpace));
  const isOutdoorDroneSpace = Boolean(inSpace && DRONE_OUTDOOR_PLACES.has(inSpace));
  if (inSpace && !isSilentSpace && !isOutdoorDroneSpace) {
    const sp = spaces.find((s) => s.slug === inSpace);
    if (sp) levels[inSpace] = sp.volume;
  }
  const street = inSpace ? 0 : 1;
  const stage = band ? computeStageLevels(x, z, stages, band) : { levels: emptyStageLevels(stages), focus: 0, activeStage: null };
  const stageLevels = {};
  for (const id of Object.keys(stage.levels)) stageLevels[id] = stage.levels[id] * street;
  const dip = band ? band.droneFloor + (1 - band.droneFloor) * equalPower(stage.focus).fadeOut : 1;
  const droneLevel = isOutdoorDroneSpace ? drone.volume : street * dip * drone.volume;
  const rad = Math.hypot(x, z);
  const cue = portal ? 1 - smoothstep(portal.triggerRadius, portal.cueRadius, rad) : 0;
  return {
    mode: "city",
    master: paused ? 0 : master,
    droneLevel,
    droneVibe: isOutdoorDroneSpace ? inSpace : null,
    realmDroneLevel: 0,
    stageLevels,
    stageFocus: stage.focus,
    activeStage: inSpace ? null : stage.activeStage,
    levels,
    shimmerLevel: shimmer ? cue * shimmer.volume : 0,
    filterHz: 18000,
    activeSpace: inSpace,
    presence,
  };
}

/** Hidden vinyl world: the original PR 1 proximity zones + speed-opened filter. */
export function computeHiddenMix({ x, z, speed, zones, spaces, drone, master, stages = [], paused = false }) {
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
    droneLevel: 0,
    realmDroneLevel: drone.hiddenLevel,
    stageLevels: emptyStageLevels(stages),
    stageFocus: 0,
    activeStage: null,
    levels,
    shimmerLevel: 0,
    filterHz: 350 * Math.pow(14000 / 350, t),
    activeSpace: null,
    presence: 0,
  };
}

/** 2022 origin room: just a quiet ambient drone bed. */
export function computeOriginMix({ spaces, drone, master, stages = [], paused = false }) {
  return {
    mode: "origin",
    master: paused ? 0 : master,
    droneLevel: 0,
    realmDroneLevel: drone.originLevel,
    stageLevels: emptyStageLevels(stages),
    stageFocus: 0,
    activeStage: null,
    levels: emptyLevels(spaces),
    shimmerLevel: 0,
    filterHz: 18000,
    activeSpace: null,
    presence: 0,
  };
}

/**
 * Slugs of the spaces whose music should be loaded for this listener: city spaces
 * within outerRadius + cityMargin of their centre, hidden-world zone layers within
 * zone outerRadius + hiddenMargin. The origin room plays no space music.
 */
export function spacesToPreload({ mode, x, z }, { spaces, zones = [], cityMargin, hiddenMargin }) {
  const out = new Set();
  if (mode === "hidden") {
    for (const zone of zones) {
      if (distance2d(x, z, zone.position[0], zone.position[1]) < zone.outerRadius + hiddenMargin) out.add(zone.layer);
    }
  } else if (mode === "city") {
    for (const s of spaces) {
      if (distance2d(x, z, s.center[0], s.center[1]) < s.outerRadius + cityMargin) out.add(s.slug);
    }
  }
  return out;
}

// Worst-case summed amplitude of every layer playing at once (used to keep headroom).
export function summedLevel(mix) {
  const sum = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
  return mix.droneLevel + (mix.realmDroneLevel ?? 0) + mix.shimmerLevel + sum(mix.levels) + sum(mix.stageLevels);
}
