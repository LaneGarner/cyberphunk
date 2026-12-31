// Pure data for the 2D city map: what to draw and where each map jump lands.
// Map frame: world x to the right, world z downward (north, -z, is up), matching the
// default camera, which looks from +z toward -z.

import { cameraConfig, playerConfig, spaces, stages } from "./config.js";
import { BACKSTAGE, BACKSTAGE_GAP, BASKETBALL_COURT, BLOCKS, COURT, FOUNTAINS, PADDLE_ROUTE, PARKS, PARK_WEST, RECORD_RING, RESERVED_SITES, STREETS, streetRect } from "./world/cityLayout.js";

// The round map covers every place in the walkable city, out to the pier and the corner
// gardens by the river (past the edge the ground fades to black).
export const MAP_RADIUS = 200;
export const RECORD_RADIUS = 15;
export const ROAD_RING = (RECORD_RING[0] + RECORD_RING[1]) / 2;
export const ROAD_RING_WIDTH = RECORD_RING[1] - RECORD_RING[0];

/** Street, block and park rectangles drawn on the map, straight from cityLayout.js. */
export const MAP_STREETS = STREETS.map((s) => streetRect(s));
export const MAP_BLOCKS = BLOCKS.map(({ id, minX, maxX, minZ, maxZ }) => ({ id, minX, maxX, minZ, maxZ }));
export const MAP_PARKS = PARKS.map(({ id, minX, maxX, minZ, maxZ }) => ({ id, minX, maxX, minZ, maxZ }));
/** Open reserved lots (plazas, waterway, backstage) shown as quiet ground on the detailed map. */
export const MAP_RESERVED = RESERVED_SITES.filter((s) => s.kind !== "park" && !s.within).map((s) => ({ id: s.id, kind: s.kind, ...s.rect }));
/** The water of the paddleboard route (Greenbelt creek -> west-edge creek -> River Walk), drawn as water. */
export const MAP_WATER = PADDLE_ROUTE.map(({ minX, maxX, minZ, maxZ }) => ({ minX, maxX, minZ, maxZ }));
/** Fountains as small water circles (the park one also shows its paved plaza). */
export const MAP_FOUNTAINS = FOUNTAINS.map(({ id, x, z, radius, plaza = null }) => ({ id, x, z, radius, plaza }));
/** The basketball half court's painted pad in my space. */
export const MAP_COURT = { ...COURT.surface };

// Plain names for the detailed map, with the side each label sits on so neighbours don't collide.
const SPACE_LABELS = {
  rooftop: { name: "rooftop", side: "below" },
  pizzeria: { name: "pizzeria", side: "above" },
  "record-shop": { name: "record shop", side: "right" },
  "underground-club": { name: "club", side: "above" },
  "elevated-train-platform": { name: "train", side: "above" },
  "pier-lighthouse": { name: "pier", side: "below" },
  "music-store": { name: "music store", side: "left" },
  "recording-studio": { name: "recording studio", side: "right" },
  hall: { name: "hall", side: "left" },
  "coffee-shop": { name: "coffee shop", side: "right" },
  gym: { name: "gym", side: "below" },
  library: { name: "library", side: "below" },
  "juice-bar": { name: "juice bar", side: "left" },
  "farmers-market": { name: "market", side: "below" },
  "vegetable-garden": { name: "garden", side: "left" },
  "rooftop-pool": { name: "roof pool", side: "right" },
  "the-boardwalk": { name: "the boardwalk", side: "below" },
  greenbelt: { name: "greenbelt", side: "above" },
};

// Map jumps keep their own raised view of the record, apart from the low follow angle.
const RECORD_VIEW = { dist: 46, yaw: cameraConfig.initialYaw, pitch: 0.4 };

// Per-stage clear landing offsets (local to stage center) on the record-facing side,
// facing the instruments with matching camera yaw.
const STAGE_LANDING = {
  guitar: { dx: -5.2, dz: -4.2, lookX: 2.6,  lookZ: 2.0 },
  bass:   { dx: -4.4, dz: 4.0,  lookX: 3.0,  lookZ: -2.6 },
  drums:  { dx: 5.2,  dz: -4.2, lookX: -1.2, lookZ: 1.4 },
  keys:   { dx: 4.4,  dz: 4.4,  lookX: -2.0, lookZ: -3.2 },
};

function stageTarget(st) {
  const [x, z] = st.position;
  const [w, d] = st.size;
  const spot = STAGE_LANDING[st.id] ?? { dx: 0, dz: d / 2 - 2.2, lookX: 0, lookZ: 0 };
  const facing = Math.atan2(spot.lookX - spot.dx, spot.lookZ - spot.dz);
  const yaw = Math.atan2(spot.dx - spot.lookX, spot.dz - spot.lookZ);
  return {
    id: `stage-${st.id}`,
    kind: "stage",
    name: `${st.name} stage`,
    label: st.name,
    color: st.color,
    at: [x, z],
    box: { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 },
    side: "center",
    land: [x + spot.dx, z + spot.dz],
    facing,
    place: null,
    memoryKey: "city",
    view: { dist: 22, yaw, pitch: 0.36 },
  };
}

/** Camera yaw that puts the camera straight behind a figure facing `facing`. */
export const behind = (facing) => facing + Math.PI;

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
    // Same spot as a ?place= deep link: just inside the entrance, facing in (or toward the
    // main feature outdoors), with the camera behind the figure.
    land: s.spawn,
    // Stacked places (a rooftop over a room) land on their own level.
    landLevel: s.bounds.minY ?? 0,
    entrance: s.entrance,
    facing: s.facing,
    cameraYaw: behind(s.facing),
    place: s.slug,
    memoryKey: s.slug,
    view: null,
  };
}

const record = {
  id: "record",
  kind: "record",
  name: "record",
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

const towards = ([fx, fz], [x, z]) => Math.atan2(fx - x, fz - z);

/**
 * Outdoor landmarks that are not spaces of their own but are clickable map places with
 * ?place= deep links: spawn just inside the entrance, facing the main feature.
 */
function landmark({ id, name, color, box, side, entrance, land, feature, view }) {
  const facing = towards(feature, land);
  return {
    id,
    slug: id,
    kind: "landmark",
    name,
    color,
    at: [(box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2],
    box,
    side,
    land,
    entrance,
    facing,
    cameraYaw: behind(facing),
    place: null,
    memoryKey: "city",
    view: { ...view, yaw: behind(facing) },
  };
}

const backstage = landmark({
  id: "backstage",
  name: "backstage",
  color: "#ffd166",
  box: BACKSTAGE,
  side: "above",
  entrance: [0, BACKSTAGE.maxZ + 2],
  land: [0, BACKSTAGE_GAP.z],
  feature: [0, BACKSTAGE.minZ],
  view: { dist: 24, pitch: 0.36 },
});

const court = landmark({
  id: "basketball-court",
  name: "basketball court",
  color: "#e8a85a",
  box: BASKETBALL_COURT,
  side: "below",
  entrance: [(COURT.surface.minX + COURT.surface.maxX) / 2, BASKETBALL_COURT.maxZ + 2],
  land: [(COURT.surface.minX + COURT.surface.maxX) / 2, COURT.surface.maxZ - 2],
  feature: [COURT.rim.x, COURT.rim.z],
  view: { dist: 16, pitch: 0.32 },
});

const PARK_FOUNTAIN = FOUNTAINS.find((f) => f.kind === "park");
const park = landmark({
  id: "park",
  name: "park",
  color: "#7fb069",
  box: PARK_WEST,
  side: "below",
  entrance: [-24.5, PARK_WEST.minZ - 2],
  land: [-24.5, PARK_WEST.minZ + 2.5],
  feature: [PARK_FOUNTAIN.x, PARK_FOUNTAIN.z],
  view: { dist: 18, pitch: 0.34 },
});

/** Landmarks reachable by ?place= links (slug -> map target). */
export const MAP_LANDMARKS = [backstage, court, park];
export const landmarkBySlug = (slug) => MAP_LANDMARKS.find((t) => t.slug === slug) ?? null;

// Reading order top to bottom, then left to right, so Tab follows the map.
function byReadingOrder(a, b) {
  return a.at[1] - b.at[1] || a.at[0] - b.at[0];
}

export const mapTargets = [
  record,
  ...MAP_LANDMARKS,
  ...stages.map(stageTarget).sort(byReadingOrder),
  ...spaces.filter((s) => s.status === "built").map(spaceTarget).sort(byReadingOrder),
];

function inBox(b, x, z) {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

/** Which map place the figure is at right now (or null on the open street). */
export function currentTargetId(x, z, place) {
  if (place) return mapTargets.find((t) => t.place === place)?.id ?? null;
  for (const t of mapTargets) if ((t.kind === "stage" || t.kind === "landmark") && t.box && inBox(t.box, x, z)) return t.id;
  if (Math.hypot(x, z) < RECORD_RADIUS) return record.id;
  return null;
}

/** Building footprints for the map: solid boxes outside every space building, not long walls or tiny props. */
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
/**
 * Greedy priority-ordered 2D map label placement (Phase 15b):
 * avoids overlapping labels by trying alternate sides and hiding lower-priority visual
 * labels when zoomed out, revealing more as zoom increases. Every target remains in the
 * DOM and keyboard/screen-reader jump list regardless of visual label visibility.
 */
export function resolveMapLabels(targets, { zoom = 1, currentId = null, mapPx = 560 } = {}) {
  const z = Math.max(0.75, zoom);
  const px = Math.max(240, mapPx);
  const normSide = (s) => (s === "above" ? "top" : s === "below" ? "bottom" : s || "right");
  const priority = (t) => (t.id === currentId ? 0 : t.kind === "record" ? 1 : t.kind === "stage" ? 2 : 3);
  const ordered = [...targets].sort((a, b) => priority(a) - priority(b));
  const placed = [];
  const result = {};
  const pad = (3.5 / px) * 100 / z;
  const dotR = Math.max(1.2, (7.0 / px) * 100 / z);
  const gap = Math.max(dotR + 0.6, (10.5 / px) * 100 / z);

  const dotBoxes = targets.map((t) => {
    const [lx, ly] = mapPercent(t.at[0], t.at[1]);
    return { id: t.id, x0: lx - dotR, x1: lx + dotR, y0: ly - dotR, y1: ly + dotR };
  });

  const boxFor = (left, top, w, h, side, dx = 0, dy = 0) => {
    const l = left + dx;
    const tp = top + dy;
    if (side === "left") return { x0: l - gap - w, x1: l - gap, y0: tp - h / 2, y1: tp + h / 2 };
    if (side === "right") return { x0: l + gap, x1: l + gap + w, y0: tp - h / 2, y1: tp + h / 2 };
    if (side === "top") return { x0: l - w / 2, x1: l + w / 2, y0: tp - gap - h, y1: tp - gap };
    return { x0: l - w / 2, x1: l + w / 2, y0: tp + gap, y1: tp + gap + h };
  };
  const hits = (a, b, extra = pad) => a.x0 - extra < b.x1 && a.x1 + extra > b.x0 && a.y0 - extra < b.y1 && a.y1 + extra > b.y0;
  const opp = { left: "right", right: "left", top: "bottom", bottom: "top" };

  for (const t of ordered) {
    const [left, top] = mapPercent(t.at[0], t.at[1]);
    const text = (t.label ?? t.name).toLowerCase();
    const w = Math.min(34, ((text.length * 7.6 + 18) / px) * 100 / z);
    const h = (20 / px) * 100 / z;
    const pref = normSide(t.side);
    const sides = [...new Set([pref, opp[pref], "top", "bottom", "right", "left"])];
    const nudges = [
      [0, 0],
      [0, -h * 0.9],
      [0, h * 0.9],
      [-w * 0.35, -h * 0.9],
      [w * 0.35, -h * 0.9],
      [-w * 0.35, h * 0.9],
      [w * 0.35, h * 0.9],
    ];
    let chosen = null;
    outer: for (const [dx, dy] of nudges) {
      for (const s of sides) {
        const box = boxFor(left, top, w, h, s, dx, dy);
        if (box.x0 < 1 || box.x1 > 99 || box.y0 < 1 || box.y1 > 99) continue;
        if (placed.some((p) => hits(box, p, pad))) continue;
        if (dotBoxes.some((d) => hits(box, d, 0.25))) continue;
        chosen = { side: s, box, dx, dy, hidden: false };
        break outer;
      }
    }
    if (chosen) {
      placed.push(chosen.box);
      result[t.id] = { side: chosen.side, dx: chosen.dx, dy: chosen.dy, hidden: false, box: chosen.box };
    } else {
      result[t.id] = { side: pref, dx: 0, dy: 0, hidden: true, box: null };
    }
  }
  return result;
}

export function facingDegrees(facing) {
  return (-facing * 180) / Math.PI;
}
