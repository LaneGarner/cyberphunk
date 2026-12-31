// Pure layout numbers for the continuous city: a real grid of city blocks separated by
// streets (asphalt, sidewalks, curbs, crosswalks, street trees, benches, lamps), the
// central square with the four stages and the record that the avenues lead into, the
// parks, the waterways and the sites reserved for later spaces, and the city edge: the
// ground fades smoothly to black past the ring road, the walk limit sits exactly where
// it reaches full black, and beyond is the black void with the 2022 stars.
//
// Everything is scaled from the pill figure's visible width (FIGURE_WIDTH, ~1.2): roads
// are ~6.7 figures wide, sidewalks 2.5, alleys inside blocks 4, and every gap between two
// buildings is either an alley or a shared wall.
import { rng } from "./textures.js";
import { FIGURE_WIDTH } from "./aisles.js";

export const ROAD_HALF = 4;
export const WALK = 3;
/** Road + one sidewalk: the distance from a street's centre line to the block face. */
export const STREET_HALF = ROAD_HALF + WALK;
/** Alleys between buildings inside a block. */
export const ALLEY = 4 * FIGURE_WIDTH;
/** Narrowest open gap allowed between two buildings (narrower must be a shared wall). */
export const MIN_ALLEY = 3 * FIGURE_WIDTH;
/** Gaps up to this between buildings read as one shared wall. */
export const SHARED_WALL = 0.5;

export const RING_ROAD = 152;
/** Outer face of the ring road's outer sidewalk: the last fully lit ground. */
export const CITY_EDGE = RING_ROAD + STREET_HALF;
export const SKY_RADIUS = 1350;
export const STAR_RADIUS = 1300;
export const FOG_DENSITY = 0.0042;

/** Street centre lines of the grid (both axes); 0 is the avenue pair, ±RING_ROAD the ring. */
export const GRID_LINES = [-RING_ROAD, -98, -48, 0, 48, 98, RING_ROAD];
const BANDS = GRID_LINES.slice(0, -1).map((a, i) => [a + STREET_HALF, GRID_LINES[i + 1] - STREET_HALF]);
const cells = (i0, i1, j0, j1) => ({ minX: BANDS[i0][0], maxX: BANDS[i1][1], minZ: BANDS[j0][0], maxZ: BANDS[j1][1] });

/** The central square: the record, its ring road and the four stages; the avenues run into it. */
export const CENTRAL_SQUARE = cells(2, 3, 2, 3);
/** Record ring road around the vinyl (inner/outer radius). */
export const RECORD_RING = [16.5, 21];

// Streets run along `axis` at the fixed other coordinate `at`, from `from` to `to`
// (centre line to centre line, so T-junction ends meet the cross street's middle).
const R = RING_ROAD;
const RING_SPAN = R + ROAD_HALF;
export const STREETS = [
  { id: "south-avenue", axis: "z", at: 0, from: RECORD_RING[1], to: R },
  { id: "north-avenue", axis: "z", at: 0, from: -48, to: -RECORD_RING[1] },
  { id: "east-avenue", axis: "x", at: 0, from: RECORD_RING[1], to: R },
  { id: "west-avenue", axis: "x", at: 0, from: -R, to: -RECORD_RING[1] },
  { id: "north-street", axis: "x", at: -48, from: -R, to: R },
  { id: "south-street", axis: "x", at: 48, from: -R, to: R },
  { id: "west-street", axis: "z", at: -48, from: -R, to: 98 },
  { id: "east-street", axis: "z", at: 48, from: -R, to: R },
  { id: "far-north-street", axis: "x", at: -98, from: -R, to: R },
  { id: "far-south-street", axis: "x", at: 98, from: -R, to: R },
  { id: "far-west-street", axis: "z", at: -98, from: -R, to: 98 },
  { id: "far-east-street", axis: "z", at: 98, from: -R, to: -48 },
  { id: "far-east-street-south", axis: "z", at: 98, from: 0, to: R },
  { id: "ring-north", axis: "x", at: -R, from: -RING_SPAN, to: RING_SPAN },
  { id: "ring-south", axis: "x", at: R, from: -RING_SPAN, to: RING_SPAN },
  { id: "ring-west", axis: "z", at: -R, from: -RING_SPAN, to: RING_SPAN },
  { id: "ring-east", axis: "z", at: R, from: -RING_SPAN, to: RING_SPAN },
];

/** World rectangle of a street's road (pad widens it sideways). */
export function streetRect(s, pad = 0) {
  const lo = s.at - ROAD_HALF - pad;
  const hi = s.at + ROAD_HALF + pad;
  return s.axis === "x" ? { minX: s.from, maxX: s.to, minZ: lo, maxZ: hi } : { minX: lo, maxX: hi, minZ: s.from, maxZ: s.to };
}

/** Road + sidewalks of every street, for keeping buildings off them. */
export const streetBands = STREETS.map((s) => streetRect(s, WALK));

const inBox = (b, x, z, m = 0) => x >= b.minX - m && x <= b.maxX + m && z >= b.minZ - m && z <= b.maxZ + m;
const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const grow = (b, m) => ({ minX: b.minX - m, maxX: b.maxX + m, minZ: b.minZ - m, maxZ: b.maxZ + m });
const rect = ({ minX, maxX, minZ, maxZ }) => ({ minX, maxX, minZ, maxZ });

// ---------- Blocks ----------
// Merged blocks span a street that stops short (T-junctions): the backstage lot behind the
// stages and the commons beyond it (the north avenue ends at the square), the long block
// under the elevated line, and the River Walk strip along the south-west.
const MERGED = [
  { id: "backstage", span: [2, 3, 1, 1] },
  { id: "north-commons", span: [2, 3, 0, 0] },
  { id: "station-block", span: [4, 5, 2, 2] },
  { id: "river-walk", span: [0, 2, 5, 5] },
];

/** Every city block { id, minX, maxX, minZ, maxZ }: each is bounded by streets on all sides. */
export const BLOCKS = (() => {
  const taken = new Set(["2,2", "3,2", "2,3", "3,3"]);
  const out = MERGED.map(({ id, span: [i0, i1, j0, j1] }) => {
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) taken.add(`${i},${j}`);
    return { id, ...cells(i0, i1, j0, j1) };
  });
  for (let j = 0; j < BANDS.length; j++) {
    for (let i = 0; i < BANDS.length; i++) if (!taken.has(`${i},${j}`)) out.push({ id: `block-${i}-${j}`, ...cells(i, i, j, j) });
  }
  return out;
})();

export const blockById = (id) => BLOCKS.find((b) => b.id === id) ?? null;

// ---------- Parks and reserved sites ----------
/** Two block-sized parks just south of the square, behind the start, either side of the South avenue. */
export const PARK_WEST = { id: "park-west", ...rect(blockById("block-2-4")) };
export const PARK_EAST = { id: "park-east", ...rect(blockById("block-3-4")) };
export const PARKS = [PARK_WEST, PARK_EAST];
export const BASKETBALL_COURT = { minX: 10, maxX: 38, minZ: 58, maxZ: 72 };
export const VEGETABLE_GARDEN = { minX: -39, maxX: -28, minZ: 57, maxZ: 70.5 };
export const MARKET = rect(blockById("block-3-5"));

// ---------- Waterways: Greenbelt (upstream, top edge) -> creek (west edge) -> River Walk ----------
const RW = blockById("river-walk");
const WEST_FACE = BANDS[0][0];
const NORTH_FACE = BANDS[0][0];
const EAST_FACE = BANDS[BANDS.length - 1][1];
/** Greenbelt: a wooded strip with its own creek along the whole top (-z) edge, behind the backstage. */
export const GREENBELT = { minX: WEST_FACE, maxX: EAST_FACE, minZ: NORTH_FACE, maxZ: NORTH_FACE + 20 };
/** River Walk: the river and its promenade on the west side toward +z, right beside the west park. */
export const RIVER_WALK = rect(RW);
/** Narrow creek up the west edge linking the River Walk water to the Greenbelt creek (paddleboard route). */
// Its ends run into the Greenbelt water and the River Walk water so the route is continuous.
export const CREEK = { minX: WEST_FACE, maxX: WEST_FACE + 6, minZ: NORTH_FACE + 6, maxZ: RW.minZ + 10 };
// Streets a waterway corridor passes under (road bridges): grid streets it crosses.
const bridgesOver = (r) =>
  STREETS.filter((s) => !s.id.startsWith("ring") && overlaps(r, streetRect(s, WALK))).map((s) => s.id);
/** Waterway corridors in upstream-to-downstream order. */
export const WATERWAYS = [GREENBELT, CREEK, RIVER_WALK];

/**
 * Sites kept free of decorative towers and props so later phases drop straight in.
 * `rect` is world space; `within` names the park a sub-site sits in. Waterway corridors
 * may pass under street bridges (`bridges` lists the streets they cross).
 */
export const RESERVED_SITES = [
  { id: "park-west", kind: "park", rect: rect(PARK_WEST), holds: ["vegetable-garden"] },
  { id: "park-east", kind: "park", rect: rect(PARK_EAST), holds: ["basketball-court"] },
  { id: "basketball-court", kind: "court", rect: BASKETBALL_COURT, within: "park-east" },
  { id: "vegetable-garden", kind: "garden", rect: VEGETABLE_GARDEN, within: "park-west" },
  { id: "backstage", kind: "backstage", rect: rect(blockById("backstage")), note: "behind the stages, where the train station stood" },
  { id: "coffee-shop", kind: "tower", rect: { minX: 55, maxX: 67, minZ: 7, maxZ: 22 }, note: "ground floor of a skyscraper, corner of the East avenue" },
  { id: "farmers-market", kind: "plaza", rect: MARKET, note: "outdoor market square beside the east park" },
  { id: "gym", kind: "block", rect: rect(blockById("block-4-4")), note: "clean street block beside the east park" },
  { id: "rooftop-pool", kind: "tower", rect: { minX: 105, maxX: 125, minZ: 55, maxZ: 75 }, note: "tall building, ground-floor elevator lobby" },
  {
    id: "greenbelt",
    kind: "waterway",
    rect: GREENBELT,
    bridges: bridgesOver(GREENBELT),
    parts: {
      woods: { ...GREENBELT, maxZ: GREENBELT.minZ + 6 },
      water: { ...GREENBELT, minZ: GREENBELT.minZ + 6, maxZ: GREENBELT.minZ + 13 },
      trail: { ...GREENBELT, minZ: GREENBELT.minZ + 13 },
    },
    note: "upstream: wooded creek along the whole top edge, behind the backstage",
  },
  {
    id: "creek",
    kind: "waterway",
    rect: CREEK,
    bridges: bridgesOver(CREEK),
    parts: { water: CREEK },
    links: ["greenbelt", "river-walk"],
    note: "narrow paddleboard creek up the west edge from the River Walk to the Greenbelt",
  },
  {
    id: "river-walk",
    kind: "waterway",
    rect: RIVER_WALK,
    bridges: [],
    parts: {
      walk: { ...RIVER_WALK, maxZ: RW.minZ + 8 },
      water: { ...RIVER_WALK, minZ: RW.minZ + 8, maxZ: RW.minZ + 28 },
      bank: { ...RIVER_WALK, minZ: RW.minZ + 28 },
    },
    note: "downstream: river and promenade on the west side toward +z, beside the west park",
  },
  { id: "library", kind: "block", rect: { ...rect(blockById("north-commons")), minZ: GREENBELT.maxZ } },
  { id: "juice-bar", kind: "storefront", rect: { minX: -67, maxX: -55, minZ: 55, maxZ: 67 }, note: "corner facing the west park" },
];

export const reservedSite = (id) => RESERVED_SITES.find((s) => s.id === id) ?? null;

/** Paddleboard route through the water parts, upstream to downstream. */
export const PADDLE_ROUTE = ["greenbelt", "creek", "river-walk"].map((id) => reservedSite(id).parts.water);

/** Blocks that get no generated buildings at all (whole-block reserved sites and parks). */
const OPEN_BLOCKS = new Set(["backstage", "north-commons", "river-walk", "block-2-4", "block-3-4", "block-3-5", "block-4-4"]);

// ---------- Sidewalks, lane markings, crosswalks ----------
// Intervals along `s` where a perpendicular street cuts through the sidewalk on `side`.
function cuts(s, side) {
  const line = s.at + side * (ROAD_HALF + WALK / 2);
  const out = [];
  for (const o of STREETS) {
    if (o.axis === s.axis || line < o.from || line > o.to) continue;
    if (o.at < s.from - STREET_HALF || o.at > s.to + STREET_HALF) continue;
    out.push([o.at - STREET_HALF, o.at + STREET_HALF]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** Sidewalk runs { axis, along: [a, b], lateral, at, side } with gaps at junctions. */
export function sidewalkRuns() {
  const runs = [];
  for (const s of STREETS) {
    for (const side of [-1, 1]) {
      const lateral = s.at + side * (ROAD_HALF + WALK / 2);
      let a = s.from;
      for (const [c0, c1] of cuts(s, side)) {
        if (c0 > a + 0.5) runs.push({ axis: s.axis, along: [a, Math.min(c0, s.to)], lateral, at: s.at, side });
        a = Math.max(a, c1);
      }
      if (s.to > a + 0.5) runs.push({ axis: s.axis, along: [a, s.to], lateral, at: s.at, side });
    }
  }
  return runs;
}

function crossesRoad(s, x, z) {
  return STREETS.some((o) => o !== s && o.axis !== s.axis && inBox(streetRect(o), x, z, 0.5));
}

/** Centre-line dashes [x, z, axis] that stop at junctions. */
export function laneDashes() {
  const out = [];
  for (const s of STREETS) {
    for (let d = s.from + 6; d < s.to - 1; d += 4.5) {
      const [x, z] = s.axis === "x" ? [d, s.at] : [s.at, d];
      if (Math.hypot(x, z) < 27 || crossesRoad(s, x, z)) continue;
      if (FOUNTAINS.some((f) => Math.hypot(x - f.x, z - f.z) < f.radius + 2)) continue;
      out.push([x, z, s.axis]);
    }
  }
  return out;
}

/** Zebra stripes [x, z, axis] across every road arm that leaves a junction. */
export function crosswalks() {
  const out = [];
  const reach = STREET_HALF + 1.6;
  for (const s of STREETS) {
    for (const o of STREETS) {
      if (o.axis === s.axis || o.at < s.from - 0.01 || o.at > s.to + 0.01 || s.at < o.from - 0.01 || s.at > o.to + 0.01) continue;
      for (const dir of [-1, 1]) {
        const along = o.at + dir * reach;
        if (along < s.from || along > s.to) continue;
        for (let i = -3; i <= 3; i++) out.push(s.axis === "x" ? [along, s.at + i * 1.1, "x"] : [s.at + i * 1.1, along, "z"]);
      }
    }
  }
  return out;
}

// ---------- Fountains: one in the west park, two stone fountains out in the streets ----------
/** Basin wall height: just over the step height, so basins are solid but low. */
export const FOUNTAIN_WALL = 0.95;
/**
 * Octagonal basins { id, kind, x, z, radius (apothem), tiers, height (top of the spray
 * column) }. The park fountain sits in a round paved plaza (`plaza` radius); the street
 * fountains stand on islands: one in the South street / South avenue junction between
 * the parks, one in the Far North street in front of the north commons.
 */
export const FOUNTAINS = [
  { id: "park-fountain", kind: "park", x: -19.5, z: 74, radius: 2.9, tiers: 2, height: 3.4, plaza: 5.6 },
  { id: "south-junction-fountain", kind: "street", x: 0, z: 48, radius: 2.7, tiers: 2, height: 3.6 },
  { id: "north-commons-fountain", kind: "street", x: 0, z: -98, radius: 2.3, tiers: 1, height: 2.5 },
];

/** Solid boxes of a fountain: three overlapping boxes hugging the octagon, plus the column. */
export function fountainBoxes(f) {
  const r = f.radius;
  const boxes = [[r, r * 0.42], [r * 0.42, r], [r * 0.78, r * 0.78]].map(([hx, hz]) => ({
    minX: f.x - hx,
    maxX: f.x + hx,
    minZ: f.z - hz,
    maxZ: f.z + hz,
    height: FOUNTAIN_WALL,
  }));
  boxes.push({ minX: f.x - 0.45, maxX: f.x + 0.45, minZ: f.z - 0.45, maxZ: f.z + 0.45, height: f.height });
  return boxes;
}

/** Quiet water ambience near the fountains: full level inside `near`, silent past `far`. */
export const FOUNTAIN_SOUND = { near: 3.5, far: 24, level: 0.05 };

// ---------- Parks: varied lawn, winding paths, trees, benches, a railed pool, lamps ----------
/** Width of the winding park paths. */
export const PATH_WIDTH = 2.6;

/**
 * Winding park paths as Catmull-Rom control points [x, z]. Each one starts or ends on a
 * park edge (meeting the sidewalk) or at the fountain plaza, so every path is connected.
 */
export const PARK_PATH_LINES = [
  { park: "park-west", pts: [[-7, 58], [-11, 60.5], [-14.5, 64.5], [-17, 69]] },
  { park: "park-west", pts: [[-24.5, 75.5], [-28.5, 76.5], [-33, 76], [-37, 77.2], [-41, 76.5]] },
  { park: "park-west", pts: [[-21, 79.3], [-23.5, 82.5], [-24.5, 86.5], [-22.5, 91]] },
  { park: "park-west", pts: [[-14.5, 76.5], [-11.5, 80], [-10, 84.5], [-7, 88]] },
  { park: "park-west", pts: [[-21, 68.6], [-23.8, 63.5], [-25.3, 58.5], [-25.6, 55]] },
  { park: "park-east", pts: [[7, 80], [12, 78.5], [18, 75.5], [24, 74.6], [30, 75.5], [35.5, 78.5], [41, 81]] },
  { park: "park-east", pts: [[24.2, 75], [22.6, 80], [24.6, 85.5], [22.6, 91]] },
];

// Centripetal-free uniform Catmull-Rom through the control points (ends clamped).
function catmullRom(pts, perSeg = 10) {
  const out = [];
  const P = [pts[0], ...pts, pts[pts.length - 1]];
  for (let i = 1; i < P.length - 2; i++) {
    const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Dense centre-line samples of every park path (for the ribbon meshes and keep-outs). */
export const PARK_PATH_SAMPLES = PARK_PATH_LINES.map((p) => catmullRom(p.pts));

function segDist(x, z, [ax, az], [bx, bz]) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len2));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}

/** Distance from (x, z) to the centre line of the nearest park path (optionally skipping one). */
export function parkPathDistance(x, z, skip = -1) {
  let d = Infinity;
  PARK_PATH_SAMPLES.forEach((s, k) => {
    if (k === skip) return;
    for (let i = 0; i < s.length - 1; i++) d = Math.min(d, segDist(x, z, s[i], s[i + 1]));
  });
  return d;
}

/** Railed reflecting pool in the west park: the collider is the railing, 1.05 high. */
export const POOL = { minX: -37, maxX: -29, minZ: 79.5, maxZ: 87.5, rail: 1.05, coping: 0.6 };

// ---------- Basketball half court in the east park (for the Phase 12 shooting game) ----------
// Regulation proportions scaled by CK across the ground (a 14 wide court fits the reserved
// lot); heights are real (the pill figure stands 1.74 tall). The hoop is on the east
// baseline and faces west (-x), across the court.
const CK = 0.93;
export const COURT = (() => {
  const baselineX = 37.5;
  const cz = 65;
  const lines = { minX: baselineX - 14 * CK, maxX: baselineX, minZ: cz - 6.5, maxZ: cz + 6.5 };
  const backboardX = baselineX - 1.22 * CK;
  const rimRadius = 0.2286;
  const rim = { x: backboardX - (0.151 + rimRadius) * CK, y: 3.05, z: cz, radius: rimRadius };
  const keyDepth = 5.8 * CK;
  const threeR = 6.75 * CK;
  const cornerOffset = 0.9 * CK;
  const cornerDz = lines.maxZ - cornerOffset - cz;
  const fenceZ = 57.4;
  const fenceX = 38.6;
  const fenceH = 3.0;
  const gap = { minX: 24.5, maxX: 28.5, z: fenceZ };
  const T = 0.05;
  return {
    /** Painted asphalt pad (world rect). */
    surface: { minX: 21, maxX: 38, minZ: 58, maxZ: 72 },
    /** Outer court lines: baseline at maxX, half-court line at minX, sidelines at minZ / maxZ. */
    lines,
    lineWidth: 0.1,
    center: [(lines.minX + lines.maxX) / 2, cz],
    baselineX,
    halfCourtX: lines.minX,
    centerCircle: { x: lines.minX, z: cz, radius: 1.8 * CK },
    /** Direction the hoop faces (toward the shooters). */
    facing: [-1, 0],
    key: { minX: baselineX - keyDepth, maxX: baselineX, minZ: cz - 2.45 * CK, maxZ: cz + 2.45 * CK },
    freeThrow: { x: baselineX - keyDepth, z: cz, radius: 1.8 * CK },
    threePoint: {
      x: rim.x,
      z: cz,
      radius: threeR,
      cornerDz,
      /** Where the straight corner lines meet the arc. */
      cornerX: rim.x - Math.sqrt(threeR * threeR - cornerDz * cornerDz),
    },
    rim,
    /** Backboard: front face on the plane x = backboard.x, facing -x. */
    backboard: { x: backboardX, thickness: 0.05, minZ: cz - 0.915 * CK, maxZ: cz + 0.915 * CK, minY: rim.y - 0.15, maxY: rim.y - 0.15 + 1.05, normal: [-1, 0, 0] },
    pole: { x: 38.15, z: cz, half: 0.15, height: rim.y + 1.0 },
    /** Chain-link fence behind the hoop (east) and along the street side (north), with a walk-in gap. */
    fence: {
      height: fenceH,
      segments: [
        { minX: 21, maxX: gap.minX, minZ: fenceZ - T, maxZ: fenceZ + T, height: fenceH },
        { minX: gap.maxX, maxX: fenceX + T, minZ: fenceZ - T, maxZ: fenceZ + T, height: fenceH },
        { minX: fenceX - T, maxX: fenceX + T, minZ: fenceZ - T, maxZ: 72, height: fenceH },
      ],
    },
    gap,
  };
})();

/** Solid court boxes: the hoop pole and every fence segment. */
export const courtColliders = [
  { minX: COURT.pole.x - COURT.pole.half, maxX: COURT.pole.x + COURT.pole.half, minZ: COURT.pole.z - COURT.pole.half, maxZ: COURT.pole.z + COURT.pole.half, height: COURT.pole.height },
  ...COURT.fence.segments.map((s) => ({ ...s })),
];

// ---------- Festival backstage behind the stages (scenery only) ----------
/** The backstage block, across the North street behind the stage risers. */
export const BACKSTAGE = rect(blockById("backstage"));
const BZ = BACKSTAGE.maxZ;
/** Crowd barricades along the front (stage side) with a walk-in gap on the North avenue line. */
export const BACKSTAGE_GAP = { minX: -3.2, maxX: 3.2, z: BZ - 2.6 };
/**
 * Solid backstage pieces { kind, minX, maxX, minZ, maxZ, height } (world space). The
 * cable runs between them lie flat on the ground and are not solid.
 */
export const BACKSTAGE_PIECES = [
  { kind: "barricade", minX: -38, maxX: BACKSTAGE_GAP.minX, minZ: BZ - 2.9, maxZ: BZ - 2.3, height: 1.15 },
  { kind: "barricade", minX: BACKSTAGE_GAP.maxX, maxX: 38, minZ: BZ - 2.9, maxZ: BZ - 2.3, height: 1.15 },
  { kind: "trailer", minX: -37, maxX: -25, minZ: -89, maxZ: -85.2, height: 3.6 },
  { kind: "generator", minX: -21, maxX: -17, minZ: -89.2, maxZ: -87.2, height: 1.7 },
  { kind: "tent-back", minX: 20, maxX: 32, minZ: -89, maxZ: -88.8, height: 3.4 },
  { kind: "tent-side", minX: 20, maxX: 20.2, minZ: -88.8, maxZ: -80, height: 3.4 },
  { kind: "tent-side", minX: 31.8, maxX: 32, minZ: -88.8, maxZ: -80, height: 3.4 },
  { kind: "lounge", minX: 23.5, maxX: 28.5, minZ: -86.5, maxZ: -84, height: 1.0 },
  { kind: "lounge", minX: -30.5, maxX: -26.5, minZ: -82, maxZ: -79.5, height: 1.0 },
  { kind: "truss-tower", minX: -12.35, maxX: -11.65, minZ: -64.35, maxZ: -63.65, height: 6.6 },
  { kind: "truss-tower", minX: 11.65, maxX: 12.35, minZ: -64.35, maxZ: -63.65, height: 6.6 },
  { kind: "cases", minX: -15, maxX: -9, minZ: -80, maxZ: -77.6, height: 1.5, seed: 1 },
  { kind: "cases", minX: -34, maxX: -28, minZ: -74, maxZ: -71.6, height: 1.25, seed: 2 },
  { kind: "cases", minX: 6, maxX: 11, minZ: -82, maxZ: -79.6, height: 1.6, seed: 3 },
  { kind: "cases", minX: 14.6, maxX: 18.6, minZ: -67, maxZ: -65, height: 1.1, seed: 4 },
  { kind: "cases", minX: 28, maxX: 34, minZ: -70, maxZ: -67.6, height: 1.3, seed: 5 },
  ...[[-37, -61], [37, -61], [-6, -88], [37.5, -84]].map(([x, z]) => ({ kind: "work-light", minX: x - 0.45, maxX: x + 0.45, minZ: z - 0.45, maxZ: z + 0.45, height: 4.6 })),
];
/** Ground cable runs (polylines [x, z]) linking the generator to the truss, tent, trailer and lights. */
export const BACKSTAGE_CABLES = [
  [[-17, -88.2], [-10, -86], [-4, -80], [-2, -72], [-6, -66.5], [-12, -64]],
  [[-4, -80], [6, -77.5], [14, -76], [19, -79], [21, -82]],
  [[-2, -72], [5, -69], [12, -64]],
  [[-21, -88.2], [-24.5, -87.5]],
  [[-17.5, -87.2], [-12, -84], [-6, -88]],
  [[-12, -64], [-22, -62], [-32, -61.5], [-37, -61]],
  [[12, -64], [24, -63], [32, -61.5], [37, -61]],
  [[21, -82], [30, -78.5], [36, -80], [37.5, -84]],
];
export const backstageColliders = BACKSTAGE_PIECES.map(({ minX, maxX, minZ, maxZ, height }) => ({ minX, maxX, minZ, maxZ, height }));

const MC = [(MARKET.minX + MARKET.maxX) / 2, (MARKET.minZ + MARKET.maxZ) / 2];
export const MARKET_SPIRE = { x: MC[0], z: MC[1], tiers: [{ half: 3.5, y: 0.3 }, { half: 2.5, y: 0.6 }], base: 0.8, height: 15 };
export const MARKET_PLANTERS = [[-9, -12], [9, -12], [-9, 12], [9, 12]].map(([dx, dz]) => {
  const [x, z] = [MC[0] + dx, MC[1] + dz];
  return { minX: x - 3, maxX: x + 3, minZ: z - 3, maxZ: z + 3, height: 1.0, x, z };
});
export const MARKET_STALLS = [[-12.5, -4, 1], [-12.5, 4, 1], [12.5, -4, -1], [12.5, 4, -1]].map(([dx, dz, face]) => {
  const [x, z] = [MC[0] + dx, MC[1] + dz];
  return { x, z, face, minX: x - 1.4, maxX: x + 1.4, minZ: z - 1.8, maxZ: z + 1.8, height: 2.7 };
});
export const MARKET_POLES = [[-14, -17], [14, -17], [-14, 17], [14, 17]].map(([dx, dz]) => [MC[0] + dx, MC[1] + dz]);
export const POLE_HEIGHT = 5.2;

const PARK_FOUNTAIN = FOUNTAINS.find((f) => f.kind === "park");
// Benches round the fountain plaza face the water; the angles sit between the path mouths.
const plazaBench = (deg) => {
  const a = (deg * Math.PI) / 180;
  const [x, z] = [PARK_FOUNTAIN.x + Math.cos(a) * (PARK_FOUNTAIN.plaza + 0.9), PARK_FOUNTAIN.z + Math.sin(a) * (PARK_FOUNTAIN.plaza + 0.9)];
  return [x, z, Math.atan2(PARK_FOUNTAIN.x - x, PARK_FOUNTAIN.z - z)];
};
/** Park benches [x, z, rotY] along the winding paths, round the fountain and facing the court. */
export const PARK_BENCHES = [
  plazaBench(-150), plazaBench(-18), plazaBench(66), plazaBench(135),
  [-33, 73.6, 0], [-12.8, 84.5, Math.PI / 2], [-21.8, 61, -Math.PI / 2],
  [27, 73.0, Math.PI], [33, 73.0, Math.PI], [20.3, 84, Math.PI / 2], [27.1, 87, -Math.PI / 2], [12, 82.2, Math.PI],
];
export const MARKET_BENCHES = [[MC[0], MC[1] - 7, 0], [MC[0], MC[1] + 7, Math.PI], [MC[0] - 7, MC[1], Math.PI / 2], [MC[0] + 7, MC[1], -Math.PI / 2]];
/** Park and market benches [x, z, rotY]: 1.8 long, 0.95 high, solid. */
export const BENCHES = [...PARK_BENCHES, ...MARKET_BENCHES];
/** Axis-aligned bounds of a (possibly turned) bench. */
export const benchBox = ([x, z, rot]) => {
  const [c, s] = [Math.abs(Math.cos(rot)), Math.abs(Math.sin(rot))];
  const hx = c * 0.95 + s * 0.35;
  const hz = s * 0.95 + c * 0.35;
  return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, height: 0.95 };
};

export const TREE_TRUNK = 0.35;
export const TREE_HEIGHT = 3.2;
const treeBox = ([x, z]) => ({ minX: x - TREE_TRUNK, maxX: x + TREE_TRUNK, minZ: z - TREE_TRUNK, maxZ: z + TREE_TRUNK, height: TREE_HEIGHT });

/**
 * Park tree species: trunk height (x scale), canopy spread and how much room each needs.
 * Oaks are broad and low, pines tall and narrow, birches slender, maples round.
 */
export const TREE_SPECIES = {
  oak: { trunk: 2.6, spread: 3.0, room: 4.8, scale: [0.9, 1.35] },
  pine: { trunk: 1.6, spread: 1.6, room: 3.4, scale: [0.95, 1.5] },
  birch: { trunk: 4.2, spread: 1.4, room: 3.0, scale: [0.8, 1.2] },
  maple: { trunk: 2.8, spread: 2.3, room: 4.0, scale: [0.85, 1.3] },
};
const SPECIES = Object.keys(TREE_SPECIES);
export const parkTreeTrunk = (s) => 0.22 + 0.12 * s;
export const parkTreeBox = ([x, z, s, species]) => {
  const h = parkTreeTrunk(s);
  return { minX: x - h, maxX: x + h, minZ: z - h, maxZ: z + h, height: TREE_SPECIES[species].trunk * s + 2 };
};

/**
 * Park trees [x, z, scale, species], clear of the paths, benches, pool, fountain plaza,
 * the reserved court and vegetable garden and the park edge.
 */
export const PARK_TREES = (() => {
  const out = [];
  PARKS.forEach((park, k) => {
    const r = rng(616 + k);
    let placed = 0;
    for (let i = 0; i < 4000 && placed < 30; i++) {
      const x = park.minX + 2.2 + r() * (park.maxX - park.minX - 4.4);
      const z = park.minZ + 2.2 + r() * (park.maxZ - park.minZ - 4.4);
      const first = Math.floor(r() * SPECIES.length);
      const sr = r();
      if (parkPathDistance(x, z) < PATH_WIDTH / 2 + 1.1) continue;
      if (inBox(POOL, x, z, 3) || inBox(BASKETBALL_COURT, x, z, 2.5) || inBox(VEGETABLE_GARDEN, x, z, 2.5)) continue;
      if (Math.hypot(x - PARK_FOUNTAIN.x, z - PARK_FOUNTAIN.z) < PARK_FOUNTAIN.plaza + 1.8) continue;
      if (BENCHES.some((b) => inBox(benchBox(b), x, z, 2.6))) continue;
      // The drawn species if it fits, otherwise the next one that does.
      const species = [0, 1, 2, 3].map((k) => SPECIES[(first + k) % SPECIES.length]).find((sp) => {
        const room = TREE_SPECIES[sp].room;
        return !out.some(([ox, oz, , o]) => Math.hypot(ox - x, oz - z) < (room + TREE_SPECIES[o].room) / 2);
      });
      if (!species) continue;
      const [s0, s1] = TREE_SPECIES[species].scale;
      out.push([x, z, s0 + sr * (s1 - s0), species]);
      placed++;
    }
  });
  return out;
})();

/** Extra walkable ground in the district (the spire's stepped plinth). */
export function districtGround(x, z) {
  let y = null;
  for (const t of MARKET_SPIRE.tiers) {
    if (Math.abs(x - MARKET_SPIRE.x) <= t.half && Math.abs(z - MARKET_SPIRE.z) <= t.half) y = t.y;
  }
  return y;
}

/** Solid basin boxes of every fountain. */
export const fountainColliders = FOUNTAINS.flatMap(fountainBoxes);
/** Park tree trunks and benches. */
export const parkColliders = [...PARK_TREES.map(parkTreeBox), ...PARK_BENCHES.map(benchBox)];
/** Scenery props that are not buildings (kept off the map's building footprints). */
export const SCENERY_COLLIDERS = new Set([...fountainColliders, ...courtColliders, ...backstageColliders]);

/** Solid park, fountain, court, backstage and market boxes (player + camera colliders). */
export const districtColliders = [
  { minX: POOL.minX, maxX: POOL.maxX, minZ: POOL.minZ, maxZ: POOL.maxZ, height: POOL.rail },
  ...parkColliders,
  ...fountainColliders,
  ...courtColliders,
  ...backstageColliders,
  {
    minX: MARKET_SPIRE.x - MARKET_SPIRE.base,
    maxX: MARKET_SPIRE.x + MARKET_SPIRE.base,
    minZ: MARKET_SPIRE.z - MARKET_SPIRE.base,
    maxZ: MARKET_SPIRE.z + MARKET_SPIRE.base,
    height: MARKET_SPIRE.height,
  },
  ...MARKET_PLANTERS.map(({ minX, maxX, minZ, maxZ, height }) => ({ minX, maxX, minZ, maxZ, height })),
  ...MARKET_STALLS.map(({ minX, maxX, minZ, maxZ, height }) => ({ minX, maxX, minZ, maxZ, height })),
  ...MARKET_POLES.map(([x, z]) => ({ minX: x - 0.15, maxX: x + 0.15, minZ: z - 0.15, maxZ: z + 0.15, height: POLE_HEIGHT })),
  ...MARKET_BENCHES.map(benchBox),
];

// ---------- Street furniture: trees and benches at the curb, lamps along every sidewalk ----------
/** Curbside offset of street trees and benches from the street's centre line. */
export const CURB_PROPS = ROAD_HALF + 0.7;
const LAMP_LAT = ROAD_HALF + 1.6;

/**
 * Street trees [x, z, scale], benches [x, z, rotY] and lamps [x, z, armX, armZ] along the
 * sidewalks, skipping junctions, the record plaza and any `avoid` box (doorways, buildings).
 * Trees and benches also keep out of the `open` areas (the central square).
 */
export function streetFurniture(avoid = [], open = []) {
  const trees = [];
  const benches = [];
  const lamps = [];
  const r = rng(717);
  const lampClear = (x, z, m) => Math.hypot(x, z) > 27 && !avoid.some((b) => inBox(b, x, z, m));
  const clear = (x, z, m) => lampClear(x, z, m) && !open.some((b) => inBox(b, x, z, m));
  for (const run of sidewalkRuns()) {
    const [a, b] = run.along;
    const at = (d, lat) => (run.axis === "x" ? [d, run.at + run.side * lat] : [run.at + run.side * lat, d]);
    for (let k = 0, d = a + 3.5; d <= b - 3.5; k++, d += 7) {
      if (k % 2 === 0) {
        const [x, z] = at(d, CURB_PROPS);
        if (clear(x, z, 1.5)) trees.push([x, z, 0.75 + r() * 0.35]);
      } else if (k % 4 === 1) {
        const [x, z] = at(d, LAMP_LAT);
        if (lampClear(x, z, 1)) lamps.push(run.axis === "x" ? [x, z, 0, -run.side] : [x, z, -run.side, 0]);
      } else if (k % 8 === 3) {
        const [x, z] = at(d, CURB_PROPS);
        // Benches face the road, backs to the buildings.
        const rot = run.axis === "x" ? (run.side > 0 ? Math.PI : 0) : run.side > 0 ? -Math.PI / 2 : Math.PI / 2;
        if (clear(x, z, 2)) benches.push([x, z, rot]);
      }
    }
  }
  return { trees, benches, lamps };
}

/** Solid boxes of the street trees and benches. */
export function furnitureColliders({ trees, benches }) {
  return [...trees.map(treeBox), ...benches.map(benchBox)];
}

/** Lamp posts [x, z, armX, armZ] along every sidewalk and the park paths. */
export function lampSpots(avoid = []) {
  const out = streetFurniture(avoid).lamps;
  const props = [...BENCHES.map(benchBox), POOL, BASKETBALL_COURT, VEGETABLE_GARDEN, ...courtColliders];
  const ok = (x, z) =>
    !props.some((b) => inBox(b, x, z, 1.2)) &&
    !PARK_TREES.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 1.8) &&
    !FOUNTAINS.some((f) => Math.hypot(f.x - x, f.z - z) < (f.plaza ?? f.radius) + 1) &&
    PARKS.some((p) => inBox(p, x, z, -0.8));
  // Warm lamps every ~11 along each winding path, on alternating sides, arms over the path.
  PARK_PATH_SAMPLES.forEach((s, k) => {
    let run = 0;
    let next = 4;
    let side = 1;
    for (let i = 0; i < s.length - 1; i++) {
      const [ax, az] = s[i];
      const [bx, bz] = s[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (run + len >= next) {
        const [tx, tz] = [(bx - ax) / len, (bz - az) / len];
        const [nx, nz] = [-tz * side, tx * side];
        const off = PATH_WIDTH / 2 + 0.9;
        const [x, z] = [ax + nx * off, az + nz * off];
        if (ok(x, z) && parkPathDistance(x, z, k) > PATH_WIDTH / 2 + 0.6) {
          out.push([x, z, -nx, -nz]);
          side = -side;
          next += 11;
        } else next += 2;
      }
      run += len;
    }
  });
  return out;
}

// ---------- Buildings on the blocks: lots split by alleys, low buildings and skyscrapers ----------
/** `rect` minus every keep-out box: the free rectangles left over, at least `minSize` across. */
export function freeRects(area, keepouts, minSize = 7) {
  let rects = [rect(area)];
  for (const k of keepouts) {
    const next = [];
    for (const r of rects) {
      if (!overlaps(r, k)) {
        next.push(r);
        continue;
      }
      if (k.minZ > r.minZ) next.push({ ...r, maxZ: k.minZ });
      if (k.maxZ < r.maxZ) next.push({ ...r, minZ: k.maxZ });
      const z0 = Math.max(r.minZ, k.minZ);
      const z1 = Math.min(r.maxZ, k.maxZ);
      if (k.minX > r.minX) next.push({ minX: r.minX, maxX: k.minX, minZ: z0, maxZ: z1 });
      if (k.maxX < r.maxX) next.push({ minX: k.maxX, maxX: r.maxX, minZ: z0, maxZ: z1 });
    }
    rects = next;
  }
  return rects.filter((r) => r.maxX - r.minX >= minSize && r.maxZ - r.minZ >= minSize);
}

// Lots inside a free rectangle: one alley along its length when it is deep enough, then
// lots of 9-16 side by side (shared walls) along each row.
function lotsIn(area, r) {
  const W = area.maxX - area.minX;
  const D = area.maxZ - area.minZ;
  const longX = W >= D;
  const short = longX ? D : W;
  const len = longX ? W : D;
  const rows = short >= 24 + ALLEY && r() < 0.8 ? [[0, (short - ALLEY) / 2], [(short + ALLEY) / 2, short]] : [[0, short]];
  const out = [];
  for (const [s0, s1] of rows) {
    let a = 0;
    while (a < len - 0.01) {
      let l = 9 + r() * 7;
      if (len - (a + l) < 8) l = len - a;
      out.push(
        longX
          ? { minX: area.minX + a, maxX: area.minX + a + l, minZ: area.minZ + s0, maxZ: area.minZ + s1 }
          : { minX: area.minX + s0, maxX: area.minX + s1, minZ: area.minZ + a, maxZ: area.minZ + a + l },
      );
      a += l;
    }
  }
  return out;
}

/**
 * Decorative buildings filling the city blocks, mixed low buildings and skyscrapers, each
 * filling its lot. `spaceBoxes` (enterable space footprints) and the reserved sites keep an
 * alley-wide margin. Each building { x, z, w, d, h, rotY, style, low, setback, topY, extras, box }.
 */
export function blockBuildings(spaceBoxes = []) {
  // Towers keep an alley clear of space buildings and reserved lots; the waterway banks
  // only need the narrowest walkable gap.
  const keep = [
    ...[...spaceBoxes, ...RESERVED_SITES.filter((s) => s.kind === "tower" || s.kind === "storefront").map((s) => s.rect)].map((b) => grow(b, ALLEY)),
    ...WATERWAYS.map((w) => grow(w, MIN_ALLEY)),
  ];
  const out = [];
  BLOCKS.forEach((block, bi) => {
    if (OPEN_BLOCKS.has(block.id)) return;
    const r = rng(4200 + bi * 31);
    const mine = keep.filter((k) => overlaps(k, block));
    for (const area of freeRects(block, mine)) {
      for (const lot of lotsIn(area, r)) {
        const w = lot.maxX - lot.minX;
        const d = lot.maxZ - lot.minZ;
        const tall = w * d >= 110 && Math.min(w, d) >= 8 && r() < 0.5;
        const h = tall ? 28 + r() * 42 : 6 + r() * 9;
        const setback = tall && h > 34 && r() < 0.5 ? { w: 0.7 + r() * 0.14, d: 0.7 + r() * 0.14, h: 5 + r() * 9 } : null;
        const topY = setback ? h + setback.h : h;
        const extras = { penthouse: tall && r() < 0.65, antenna: tall && r() < 0.35 ? 6 + r() * 9 : 0, crown: tall && r() < 0.15, crownColor: r(), gap: false };
        // Sides on the block edge face a street; the rest face an alley or a neighbour.
        const streetSides = ["minX", "maxX", "minZ", "maxZ"].filter((k) => Math.abs(lot[k] - block[k]) < 0.5);
        out.push({
          x: (lot.minX + lot.maxX) / 2,
          z: (lot.minZ + lot.maxZ) / 2,
          w,
          d,
          h,
          rotY: 0,
          style: tall ? Math.floor(r() * 3) : 3,
          low: !tall,
          setback,
          topY,
          extras,
          seed: 4200 + bi * 31 + out.length * 7,
          block: block.id,
          streetSides,
          box: { ...lot, height: topY },
        });
      }
    }
  });
  return out;
}

// ---------- City edge: a smooth fade to black, the walk limit on the black line, then the void ----------
// Measured with a rounded-square distance so neither the ground nor anything on it ever
// shows a square corner. The fade starts at the ring road's outer sidewalk and reaches
// full black exactly on the walk limit; past it there is only black and the 2022 stars.

/** Signed distance where the fade starts (the ring road's outer sidewalk face). */
export const EDGE_FADE_START = CITY_EDGE;
/** Half-size of the line where the fade reaches full black; the walk limit sits exactly on it. */
export const WALK_LIMIT = CITY_EDGE + 27;
export const EDGE_FADE_WIDTH = WALK_LIMIT - EDGE_FADE_START;
/** Corner radius of the black line (the fade-start line keeps the city's square corners lit). */
export const EDGE_CORNER = 26;
/** The ground plane: a square a little past the black line (all black out there). */
export const GROUND_HALF = WALK_LIMIT + 6;
/** Sky rays that have risen less than VOID_LOW by the black line see the void; above VOID_HIGH the sky. */
export const VOID_LOW = 10;
export const VOID_HIGH = 140;

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Signed distance to the black line: negative inside the city, 0 on the walk limit. */
export function edgeDistance(x, z) {
  const c = WALK_LIMIT - EDGE_CORNER;
  const qx = Math.abs(x) - c;
  const qz = Math.abs(z) - c;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - EDGE_CORNER;
}

/** 0 = fully lit city, 1 = full black (smoothstep, matches the ground shader). */
export function edgeFade(x, z) {
  const t = clamp01((edgeDistance(x, z) + EDGE_FADE_WIDTH) / EDGE_FADE_WIDTH);
  return t * t * (3 - 2 * t);
}

/** Pushes p ({x, z}) back inside so its edge distance is at most -margin. Returns true if moved. */
export function clampToWalkLimit(p, margin = 0) {
  const d = edgeDistance(p.x, p.z);
  if (d <= -margin) return false;
  const c = WALK_LIMIT - EDGE_CORNER;
  const qx = Math.abs(p.x) - c;
  const qz = Math.abs(p.z) - c;
  let nx = 0;
  let nz = 0;
  if (qx > 0 && qz > 0) {
    const len = Math.hypot(qx, qz);
    nx = (Math.sign(p.x) * qx) / len;
    nz = (Math.sign(p.z) * qz) / len;
  } else if (qx > qz) nx = Math.sign(p.x) || 1;
  else nz = Math.sign(p.z) || 1;
  p.x -= nx * (d + margin);
  p.z -= nz * (d + margin);
  return true;
}

/** Distance along a unit 2D direction from an inside point to the black line. */
export function edgeExitDistance(ox, oz, dx, dz) {
  const B = WALK_LIMIT;
  const c = B - EDGE_CORNER;
  let t = Infinity;
  if (Math.abs(dx) > 1e-9) t = Math.min(t, ((dx > 0 ? B : -B) - ox) / dx);
  if (Math.abs(dz) > 1e-9) t = Math.min(t, ((dz > 0 ? B : -B) - oz) / dz);
  const hx = ox + dx * t;
  const hz = oz + dz * t;
  if (Math.abs(hx) > c && Math.abs(hz) > c) {
    const px = ox - Math.sign(hx) * c;
    const pz = oz - Math.sign(hz) * c;
    const b = px * dx + pz * dz;
    t = -b + Math.sqrt(Math.max(b * b - (px * px + pz * pz - EDGE_CORNER * EDGE_CORNER), 0));
  }
  return t;
}

/**
 * How much of the black void a sky ray from (ox, oz) along (dx, dy, dz) sees (0..1): the
 * ray's rise by the time it crosses the black line decides it, so rays toward the horizon
 * past the edge see the void (from any camera height) and steep ones the time-of-day sky.
 * Mirrors the sky dome and star shaders.
 */
export function skyVoidAmount(ox, oz, dx, dy, dz) {
  const o = { x: ox, z: oz };
  clampToWalkLimit(o, 1);
  const len = Math.hypot(dx, dz);
  const h = len < 1e-4 ? Infinity : (edgeExitDistance(o.x, o.z, dx / len, dz / len) * dy) / len;
  const t = clamp01((h - VOID_LOW) / (VOID_HIGH - VOID_LOW));
  return 1 - t * t * (3 - 2 * t);
}

/** GLSL twins of edgeDistance / edgeFade / skyVoidAmount for the ground, sky and void stars. */
export const EDGE_GLSL = `
  const float EDGE_LIMIT = ${WALK_LIMIT.toFixed(3)};
  const float EDGE_CORNER_R = ${EDGE_CORNER.toFixed(3)};
  const float EDGE_FADE_W = ${EDGE_FADE_WIDTH.toFixed(3)};
  float edgeDistance(vec2 p) {
    vec2 q = abs(p) - vec2(EDGE_LIMIT - EDGE_CORNER_R);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - EDGE_CORNER_R;
  }
  float edgeFade(vec2 p) { return smoothstep(-EDGE_FADE_W, 0.0, edgeDistance(p)); }
  vec2 edgeClampInside(vec2 p) {
    float d = edgeDistance(p) + 1.0;
    if (d <= 0.0) return p;
    vec2 q = abs(p) - vec2(EDGE_LIMIT - EDGE_CORNER_R);
    vec2 n = (q.x > 0.0 && q.y > 0.0) ? normalize(q) * sign(p) : (q.x > q.y ? vec2(sign(p.x), 0.0) : vec2(0.0, sign(p.y)));
    return p - n * d;
  }
  float edgeExit(vec2 o, vec2 d) {
    float c = EDGE_LIMIT - EDGE_CORNER_R;
    vec2 s = vec2(d.x >= 0.0 ? EDGE_LIMIT : -EDGE_LIMIT, d.y >= 0.0 ? EDGE_LIMIT : -EDGE_LIMIT);
    vec2 tt = vec2(abs(d.x) > 1e-6 ? (s.x - o.x) / d.x : 1e9, abs(d.y) > 1e-6 ? (s.y - o.y) / d.y : 1e9);
    float t = min(tt.x, tt.y);
    vec2 h = o + d * t;
    if (abs(h.x) > c && abs(h.y) > c) {
      vec2 pc = o - sign(h) * c;
      float b = dot(pc, d);
      t = -b + sqrt(max(b * b - (dot(pc, pc) - EDGE_CORNER_R * EDGE_CORNER_R), 0.0));
    }
    return t;
  }
  float skyVoid(vec3 o, vec3 dir) {
    vec2 oc = edgeClampInside(o.xz);
    float len = length(dir.xz);
    float h = len < 1e-4 ? 1e6 : edgeExit(oc, dir.xz / len) * dir.y / len;
    return 1.0 - smoothstep(${VOID_LOW.toFixed(1)}, ${VOID_HIGH.toFixed(1)}, h);
  }
`;
