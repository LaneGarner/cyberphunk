// Pure layout numbers for the continuous city: the street network, the south district
// (park + market square where the old harbor was), the closed ring of perimeter blocks
// that ends the walkable city, and the low-detail skyline beyond it.
import { rng } from "./textures.js";

export const ROAD_HALF = 4;
export const WALK = 2.5;
export const RING_ROAD = 108;
/** Inner face of the perimeter blocks: the walkable city ends at real walls here. */
export const CITY_EDGE = RING_ROAD + ROAD_HALF + WALK;
export const PERIMETER_DEPTH = 15;
export const PERIMETER_OUTER = CITY_EDGE + PERIMETER_DEPTH;
/** Base ground disc radius; its rim sits deep in full fog from every camera position. */
export const GROUND_RADIUS = 1400;
export const SKY_RADIUS = 1350;
export const STAR_RADIUS = 1300;
export const FOG_DENSITY = 0.0042;

// Streets run along `axis` at the fixed other coordinate `at`, from `from` to `to`.
const R = RING_ROAD;
const RING_SPAN = R + ROAD_HALF;
export const STREETS = [
  { id: "east-avenue", axis: "x", at: 0, from: 21, to: R },
  { id: "west-avenue", axis: "x", at: 0, from: -70, to: -21 },
  { id: "south-avenue", axis: "z", at: 0, from: 21, to: R },
  { id: "north-avenue", axis: "z", at: 0, from: -38, to: -21 },
  { id: "park-street", axis: "x", at: 44, from: -R, to: R },
  { id: "park-west", axis: "z", at: -60, from: 44, to: R },
  { id: "market-east", axis: "z", at: 60, from: 44, to: R },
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

// Intervals along `s` where a perpendicular street cuts through the sidewalk on `side`.
function cuts(s, side) {
  const line = s.at + side * (ROAD_HALF + WALK / 2);
  const out = [];
  for (const o of STREETS) {
    if (o.axis === s.axis || line < o.from || line > o.to) continue;
    if (o.at < s.from - ROAD_HALF - WALK || o.at > s.to + ROAD_HALF + WALK) continue;
    out.push([o.at - ROAD_HALF - WALK, o.at + ROAD_HALF + WALK]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** Sidewalk runs { axis, along: [a, b], lateral } with gaps at junctions. */
export function sidewalkRuns() {
  const runs = [];
  for (const s of STREETS) {
    for (const side of [-1, 1]) {
      let a = s.from;
      for (const [c0, c1] of cuts(s, side)) {
        if (c0 > a + 0.5) runs.push({ axis: s.axis, along: [a, Math.min(c0, s.to)], lateral: s.at + side * (ROAD_HALF + WALK / 2) });
        a = Math.max(a, c1);
      }
      if (s.to > a + 0.5) runs.push({ axis: s.axis, along: [a, s.to], lateral: s.at + side * (ROAD_HALF + WALK / 2) });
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

// ---------- South district (where the harbor used to be) ----------
export const PARK = { minX: -52, maxX: -8, minZ: 52, maxZ: 100 };
export const PARK_PATHS = [
  { minX: PARK.minX, maxX: PARK.maxX, minZ: 64.5, maxZ: 67.5 },
  { minX: -25.5, maxX: -22.5, minZ: PARK.minZ, maxZ: PARK.maxZ },
];
/** Railed reflecting pool: the collider is the railing, 1.05 high. */
export const POOL = { minX: -46, maxX: -32, minZ: 76, maxZ: 92, rail: 1.05, coping: 0.6 };

export const MARKET = { minX: 8, maxX: 52, minZ: 52, maxZ: 100 };
export const MARKET_SPIRE = { x: 30, z: 76, tiers: [{ half: 3.5, y: 0.3 }, { half: 2.5, y: 0.6 }], base: 0.8, height: 15 };
export const MARKET_PLANTERS = [[16, 60], [44, 60], [16, 92], [44, 92]].map(([x, z]) => ({ minX: x - 3, maxX: x + 3, minZ: z - 3, maxZ: z + 3, height: 1.0, x, z }));
export const MARKET_STALLS = [[12.5, 70, 1], [12.5, 82, 1], [47.5, 70, -1], [47.5, 82, -1]].map(([x, z, face]) => ({ x, z, face, minX: x - 1.4, maxX: x + 1.4, minZ: z - 1.8, maxZ: z + 1.8, height: 2.7 }));
export const MARKET_POLES = [[11, 55], [49, 55], [11, 97], [49, 97]];
export const POLE_HEIGHT = 5.2;

/** Benches [x, z, rotY]: 1.8 long, 0.95 high, solid. */
export const BENCHES = [
  [-42, 62.4, 0], [-37, 62.4, 0], [-15, 62.4, 0],
  [-27.7, 56, Math.PI / 2], [-27.7, 84, Math.PI / 2], [-27.7, 96, Math.PI / 2],
  [30, 69, 0], [30, 83, Math.PI], [23, 76, Math.PI / 2], [37, 76, -Math.PI / 2],
];
export const benchBox = ([x, z, rot]) => {
  const along = Math.abs(Math.sin(rot)) > 0.5 ? "z" : "x";
  const [hx, hz] = along === "x" ? [0.95, 0.35] : [0.35, 0.95];
  return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, height: 0.95 };
};

/** Park trees [x, z, scale], clear of paths, benches, the pool and the park edge. */
export const PARK_TREES = (() => {
  const r = rng(616);
  const out = [];
  for (let i = 0; i < 400 && out.length < 30; i++) {
    const x = PARK.minX + 3 + r() * (PARK.maxX - PARK.minX - 6);
    const z = PARK.minZ + 3 + r() * (PARK.maxZ - PARK.minZ - 6);
    const s = 0.8 + r() * 0.5;
    if (PARK_PATHS.some((p) => inBox(p, x, z, 2.2))) continue;
    if (inBox(POOL, x, z, 3)) continue;
    if (BENCHES.some((b) => inBox(benchBox(b), x, z, 1.5))) continue;
    if (out.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < 5.5)) continue;
    out.push([x, z, s]);
  }
  return out;
})();

export const TREE_TRUNK = 0.35;
export const TREE_HEIGHT = 3.2;

/** Extra walkable ground in the district (the spire's stepped plinth). */
export function districtGround(x, z) {
  let y = null;
  for (const t of MARKET_SPIRE.tiers) {
    if (Math.abs(x - MARKET_SPIRE.x) <= t.half && Math.abs(z - MARKET_SPIRE.z) <= t.half) y = t.y;
  }
  return y;
}

/** Solid district boxes (player + camera colliders). */
export const districtColliders = [
  { minX: POOL.minX, maxX: POOL.maxX, minZ: POOL.minZ, maxZ: POOL.maxZ, height: POOL.rail },
  ...PARK_TREES.map(([x, z]) => ({ minX: x - TREE_TRUNK, maxX: x + TREE_TRUNK, minZ: z - TREE_TRUNK, maxZ: z + TREE_TRUNK, height: TREE_HEIGHT })),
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

/** Blocks kept free of generated towers. */
export const districtClear = [PARK, MARKET];

// ---------- Street lamps ----------
/** Lamp posts [x, z, armX, armZ] along every sidewalk and the park paths. */
export function lampSpots(blockers = []) {
  const out = [];
  const ok = (x, z) => Math.hypot(x, z) > 23 && !blockers.some((b) => inBox(b, x, z, 1));
  for (const s of STREETS) {
    for (const side of [-1, 1]) {
      const lat = s.at + side * (ROAD_HALF + 1.6);
      for (let d = s.from + 5; d <= s.to - 3; d += 16) {
        const [x, z] = s.axis === "x" ? [d, lat] : [lat, d];
        if (!ok(x, z) || STREETS.some((o) => o !== s && inBox(streetRect(o, WALK), x, z, 0.5))) continue;
        out.push(s.axis === "x" ? [x, z, 0, -side] : [x, z, -side, 0]);
      }
    }
  }
  for (let x = PARK.minX + 6; x < PARK.maxX - 3; x += 13) if (ok(x, 63.4) && !inBox(PARK_PATHS[1], x, 63.4, 1)) out.push([x, 63.4, 0, 1]);
  for (let z = PARK.minZ + 6; z < PARK.maxZ - 3; z += 13) if (ok(-21.4, z) && !inBox(PARK_PATHS[0], -21.4, z, 1)) out.push([-21.4, z, -1, 0]);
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
  const vistas = { south: [0], east: [0], north: [], west: [] };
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
      const block = side.along === "x"
        ? { x: c, z: side.sign * mid, w: len, d: PERIMETER_DEPTH }
        : { x: side.sign * mid, z: c, w: PERIMETER_DEPTH, d: len };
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
      const h = 10 + r() * 18 + Math.max(0, rad - 140) * 0.11 + (spike ? 25 + r() * 55 : 0);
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
export const distantCameraBoxes = DISTANT_BLOCKS.filter((b) => Math.hypot(b.x, b.z) < 340).map((b) => ({
  minX: b.x - b.w / 2,
  maxX: b.x + b.w / 2,
  minZ: b.z - b.d / 2,
  maxZ: b.z + b.d / 2,
  height: b.h,
}));
