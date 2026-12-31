// Pure data for the 2D city map: what to draw and where each map jump lands.
// Map frame: world x to the right, world z downward (north, -z, is up), matching the
// default camera, which looks from +z toward -z.

import { cameraConfig, playerConfig, spaces, stages } from "./config.js";

export const MAP_RADIUS = 100;
export const RECORD_RADIUS = 15;
export const ROAD_RING = 18.75;
export const ROAD_WIDTH = 8;
export const ROAD_ARMS = [
  [21, 0, 70, 0],
  [-21, 0, -70, 0],
  [0, 21, 0, 35.5],
  [0, -21, 0, -38],
];
export const WATER_START_Z = 36;

// Plain names for the detailed map, with the side each label sits on so neighbours don't collide.
const SPACE_LABELS = {
  rooftop: { name: "Rooftop", side: "below" },
  "noodle-alley": { name: "Noodle Bar", side: "below" },
  "record-shop": { name: "Record Shop", side: "right" },
  "laundromat-2am": { name: "Laundromat", side: "above" },
  "underground-club": { name: "Club", side: "above" },
  "elevated-train-platform": { name: "Train", side: "above" },
  "rain-soaked-plaza": { name: "Rain Plaza", side: "below" },
  "pier-lighthouse": { name: "Pier", side: "below" },
  "pawn-shop": { name: "Pawn Shop", side: "left" },
};

const STAGE_VIEW = { dist: 24, yaw: 0, pitch: 0.42 };
const RECORD_VIEW = { dist: 46, yaw: cameraConfig.initialYaw, pitch: cameraConfig.initialPitch };
// The front of each stage faces the record (+z); stand at the front lip facing the instrument.
const STAGE_FRONT_INSET = 2.2;

function stageTarget(st) {
  const [x, z] = st.position;
  const [w, d] = st.size;
  return {
    id: `stage-${st.id}`,
    kind: "stage",
    name: `${st.name} stage`,
    label: st.name,
    color: st.color,
    at: [x, z],
    box: { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 },
    side: "center",
    land: [x, z + d / 2 - STAGE_FRONT_INSET],
    facing: Math.PI,
    place: null,
    memoryKey: "city",
    view: STAGE_VIEW,
  };
}

function spaceTarget(s) {
  const label = SPACE_LABELS[s.slug] ?? { name: s.name, side: "below" };
  return {
    id: s.slug,
    kind: "space",
    name: label.name,
    color: s.accent,
    at: s.center,
    box: s.bounds,
    side: label.side,
    land: s.spawn,
    // Same as a ?place= deep link: the space's spawn, default facing, and its remembered
    // view or the place start view.
    facing: Math.PI,
    place: s.slug,
    memoryKey: s.slug,
    view: null,
  };
}

const record = {
  id: "record",
  kind: "record",
  name: "Record",
  color: null,
  at: [0, 0],
  box: null,
  side: "center",
  land: playerConfig.start,
  facing: Math.PI,
  place: null,
  memoryKey: "city",
  view: RECORD_VIEW,
};

// Reading order top to bottom, then left to right, so Tab follows the map.
function byReadingOrder(a, b) {
  return a.at[1] - b.at[1] || a.at[0] - b.at[0];
}

export const mapTargets = [
  record,
  ...stages.map(stageTarget).sort(byReadingOrder),
  ...spaces.filter((s) => s.status === "built").map(spaceTarget).sort(byReadingOrder),
];

function inBox(b, x, z) {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

/** Which map place the figure is at right now (or null on the open street). */
export function currentTargetId(x, z, place) {
  if (place) return mapTargets.find((t) => t.place === place)?.id ?? null;
  for (const t of mapTargets) if (t.kind === "stage" && inBox(t.box, x, z)) return t.id;
  if (Math.hypot(x, z) < RECORD_RADIUS) return record.id;
  return null;
}

/** Tower footprints for the map: solid boxes outside every space building and not walls or sea walls. */
export function towerFootprints(boxes, extents) {
  const grow = (b) => ({ minX: b.minX - 1, maxX: b.maxX + 1, minZ: b.minZ - 1, maxZ: b.maxZ + 1 });
  const zones = extents.map(grow);
  const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
  return boxes.filter((b) => {
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    if (w < 3 || d < 3 || w > 40 || d > 40) return false;
    if (Math.hypot((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2) > MAP_RADIUS) return false;
    return !zones.some((z) => overlaps(b, z));
  });
}

/** Percent position of a world point inside the square map (for HTML buttons over the SVG). */
export function mapPercent(x, z) {
  return [((x + MAP_RADIUS) / (2 * MAP_RADIUS)) * 100, ((z + MAP_RADIUS) / (2 * MAP_RADIUS)) * 100];
}

/** SVG rotation (degrees) for an arrow drawn pointing toward +z, given the rig's facing. */
export function facingDegrees(facing) {
  return (-facing * 180) / Math.PI;
}
