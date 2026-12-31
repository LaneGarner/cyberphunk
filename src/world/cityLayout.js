// Pure layout numbers for the continuous city: a real grid of city blocks separated by
// streets (asphalt, sidewalks, curbs, crosswalks, street trees, benches, lamps), the
// central square with the four stages and the record that the avenues lead into, the
// parks and the sites reserved for later spaces, the closed ring of perimeter blocks that
// ends the walkable city, and the low-detail skyline beyond it.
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
/** Inner face of the perimeter blocks: the walkable city ends at real walls here. */
export const CITY_EDGE = RING_ROAD + STREET_HALF;
export const PERIMETER_DEPTH = 15;
export const PERIMETER_OUTER = CITY_EDGE + PERIMETER_DEPTH;
/** Base ground disc radius; its rim sits deep in full fog from every camera position. */
export const GROUND_RADIUS = 1400;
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

/**
 * Sites kept free of decorative towers and props so later phases drop straight in.
 * `rect` is world space; `within` names the park a sub-site sits in.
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
    id: "river-walk",
    kind: "waterway",
    rect: rect(blockById("river-walk")),
    parts: {
      greenbelt: { minX: -145, maxX: -7, minZ: 105, maxZ: 119 },
      walk: { minX: -145, maxX: -7, minZ: 119, maxZ: 125 },
      water: { minX: -145, maxX: -7, minZ: 125, maxZ: 139 },
    },
    note: "River Walk + Greenbelt, one connected strip south of the west park",
  },
  { id: "library", kind: "block", rect: rect(blockById("north-commons")) },
  { id: "juice-bar", kind: "storefront", rect: { minX: -67, maxX: -55, minZ: 55, maxZ: 67 }, note: "corner facing the west park" },
];

export const reservedSite = (id) => RESERVED_SITES.find((s) => s.id === id) ?? null;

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

// ---------- Parks (lawn, paths, trees, benches, a railed pool) and the market square ----------
export const PARK_PATHS = [
  { minX: PARK_WEST.minX, maxX: PARK_WEST.maxX, minZ: 72.5, maxZ: 75.5 },
  { minX: -25.5, maxX: -22.5, minZ: PARK_WEST.minZ, maxZ: PARK_WEST.maxZ },
  { minX: PARK_EAST.minX, maxX: PARK_EAST.maxX, minZ: 75, maxZ: 78 },
  { minX: 22.5, maxX: 25.5, minZ: 78, maxZ: PARK_EAST.maxZ },
];
/** Railed reflecting pool in the west park: the collider is the railing, 1.05 high. */
export const POOL = { minX: -37, maxX: -29, minZ: 79.5, maxZ: 87.5, rail: 1.05, coping: 0.6 };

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

/** Park and market benches [x, z, rotY]: 1.8 long, 0.95 high, solid. */
export const BENCHES = [
  [-21.9, 62, -Math.PI / 2], [-21.9, 84, -Math.PI / 2], [-14, 71.9, 0], [-14, 76.1, Math.PI],
  [14, 74.4, 0], [34, 74.4, 0], [21.9, 85, Math.PI / 2], [26.1, 85, -Math.PI / 2],
  [MC[0], MC[1] - 7, 0], [MC[0], MC[1] + 7, Math.PI], [MC[0] - 7, MC[1], Math.PI / 2], [MC[0] + 7, MC[1], -Math.PI / 2],
];
export const benchBox = ([x, z, rot]) => {
  const along = Math.abs(Math.sin(rot)) > 0.5 ? "z" : "x";
  const [hx, hz] = along === "x" ? [0.95, 0.35] : [0.35, 0.95];
  return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, height: 0.95 };
};

export const TREE_TRUNK = 0.35;
export const TREE_HEIGHT = 3.2;
const treeBox = ([x, z]) => ({ minX: x - TREE_TRUNK, maxX: x + TREE_TRUNK, minZ: z - TREE_TRUNK, maxZ: z + TREE_TRUNK, height: TREE_HEIGHT });

/** Park trees [x, z, scale], clear of paths, benches, the pool, the reserved court/garden and the park edge. */
export const PARK_TREES = (() => {
  const out = [];
  PARKS.forEach((park, k) => {
    const r = rng(616 + k);
    let placed = 0;
    for (let i = 0; i < 500 && placed < 14; i++) {
      const x = park.minX + 3 + r() * (park.maxX - park.minX - 6);
      const z = park.minZ + 3 + r() * (park.maxZ - park.minZ - 6);
      const s = 0.8 + r() * 0.5;
      if (PARK_PATHS.some((p) => inBox(p, x, z, 2.2))) continue;
      if (inBox(POOL, x, z, 3) || inBox(BASKETBALL_COURT, x, z, 2.5) || inBox(VEGETABLE_GARDEN, x, z, 2.5)) continue;
      if (BENCHES.some((b) => inBox(benchBox(b), x, z, 2.6))) continue;
      if (out.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < 5.5)) continue;
      out.push([x, z, s]);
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

/** Solid park and market boxes (player + camera colliders). */
export const districtColliders = [
  { minX: POOL.minX, maxX: POOL.maxX, minZ: POOL.minZ, maxZ: POOL.maxZ, height: POOL.rail },
  ...PARK_TREES.map(treeBox),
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
  ...BENCHES.map(benchBox),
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
  const props = [...BENCHES.map(benchBox), POOL, BASKETBALL_COURT, VEGETABLE_GARDEN];
  const ok = (x, z) => !props.some((b) => inBox(b, x, z, 1.2)) && !PARK_TREES.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 1.5);
  for (const p of PARK_PATHS) {
    const alongX = p.maxX - p.minX > p.maxZ - p.minZ;
    const len = alongX ? p.maxX - p.minX : p.maxZ - p.minZ;
    for (let d = 5; d < len - 3; d += 11) {
      const [x, z] = alongX ? [p.minX + d, p.maxZ + 0.9] : [p.maxX + 0.9, p.minZ + d];
      if (PARK_PATHS.some((q) => q !== p && inBox(q, x, z, 1)) || !ok(x, z)) continue;
      out.push(alongX ? [x, z, 0, -1] : [x, z, -1, 0]);
    }
  }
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
  const keep = [...spaceBoxes, ...RESERVED_SITES.filter((s) => s.kind === "tower" || s.kind === "storefront").map((s) => s.rect)].map((b) => grow(b, ALLEY));
  const out = [];
  BLOCKS.forEach((block, bi) => {
    if (OPEN_BLOCKS.has(block.id)) return;
    const r = rng(4200 + bi * 31);
    const mine = keep.filter((k) => overlaps(k, block));
    for (const area of freeRects(block, mine)) {
      for (const lot of lotsIn(area, r)) {
        const w = lot.maxX - lot.minX;
        const d = lot.maxZ - lot.minZ;
        const tall = w * d >= 110 && Math.min(w, d) >= 8 && r() < 0.4;
        const h = tall ? 28 + r() * 42 : 6 + r() * 9;
        const setback = tall && h > 34 && r() < 0.5 ? { w: 0.7 + r() * 0.14, d: 0.7 + r() * 0.14, h: 5 + r() * 9 } : null;
        const topY = setback ? h + setback.h : h;
        const extras = { penthouse: tall && r() < 0.65, antenna: tall && r() < 0.35 ? 6 + r() * 9 : 0, crown: tall && r() < 0.15, crownColor: r(), gap: false };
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
          box: { ...lot, height: topY },
        });
      }
    }
  });
  return out;
}

// ---------- Perimeter: a closed ring of blocks just outside the ring road ----------
function sideSegments(r, from, to) {
  const segs = [];
  let a = from;
  while (a < to - 0.01) {
    let w = 7 + r() * 6;
    if (to - (a + w) < 5) w = to - a;
    segs.push([a, a + w]);
    a += w;
  }
  return segs;
}

/** Perimeter blocks { x, z, w, d, h, style, landmark, face } (axis aligned). */
export const PERIMETER_BLOCKS = (() => {
  const r = rng(505);
  const out = [];
  const mid = CITY_EDGE + PERIMETER_DEPTH / 2;
  // Avenues that run into the ring road end on a taller landmark block.
  const vistas = { south: [0], east: [0], west: [0], north: [] };
  const sides = [
    { name: "north", along: "x", sign: -1, from: -PERIMETER_OUTER, to: PERIMETER_OUTER },
    { name: "south", along: "x", sign: 1, from: -PERIMETER_OUTER, to: PERIMETER_OUTER },
    { name: "west", along: "z", sign: -1, from: -CITY_EDGE, to: CITY_EDGE },
    { name: "east", along: "z", sign: 1, from: -CITY_EDGE, to: CITY_EDGE },
  ];
  for (const side of sides) {
    for (const [a, b] of sideSegments(r, side.from, side.to)) {
      const c = (a + b) / 2;
      const len = b - a;
      const landmark = vistas[side.name].some((v) => v > a && v < b);
      const h = landmark ? 44 + r() * 8 : 12 + r() * 22 + (r() > 0.85 ? 12 : 0);
      const style = Math.floor(r() * 3);
      const block = side.along === "x" ? { x: c, z: side.sign * mid, w: len, d: PERIMETER_DEPTH } : { x: side.sign * mid, z: c, w: PERIMETER_DEPTH, d: len };
      out.push({ ...block, h, style, landmark, face: side.name, crown: landmark || r() < 0.18, crownColor: r(), penthouse: r() < 0.4 });
    }
  }
  return out;
})();

// ---------- Distant skyline: low-detail boxes fading into the fog ----------
export const DISTANT_MAX = 470;

/** Distant buildings { x, z, w, d, h } beyond the perimeter, never walkable. */
export const DISTANT_BLOCKS = (() => {
  const r = rng(909);
  const out = [];
  const step = 15;
  const n = Math.ceil(DISTANT_MAX / step);
  for (let gx = -n; gx <= n; gx++) {
    for (let gz = -n; gz <= n; gz++) {
      const x = gx * step + (r() - 0.5) * 5;
      const z = gz * step + (r() - 0.5) * 5;
      const w = 7 + r() * 7;
      const d = 7 + r() * 7;
      const rad = Math.hypot(x, z);
      const spike = r() > 0.86;
      const h = 10 + r() * 18 + Math.max(0, rad - 180) * 0.11 + (spike ? 25 + r() * 55 : 0);
      const skip = r() < 0.28;
      // Leave the avenue lines open so streets read as running on past the perimeter.
      if (skip || rad > DISTANT_MAX || Math.abs(x) < 9 + w / 2 || Math.abs(z) < 9 + d / 2) continue;
      if (Math.max(Math.abs(x) - w / 2, Math.abs(z) - d / 2) < PERIMETER_OUTER + 4) continue;
      out.push({ x, z, w, d, h });
    }
  }
  return out;
})();

/** Distant boxes the orbit camera could reach; it is clamped in front of them. */
export const distantCameraBoxes = DISTANT_BLOCKS.filter((b) => Math.hypot(b.x, b.z) < 400).map((b) => ({
  minX: b.x - b.w / 2,
  maxX: b.x + b.w / 2,
  minZ: b.z - b.d / 2,
  maxZ: b.z + b.d / 2,
  height: b.h,
}));
