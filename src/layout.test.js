import test from "node:test";
import assert from "node:assert/strict";
import {
  buildingAABBs,
  cityBuildings,
  cityWalkBounds,
  groundHeightAt,
  spaceExtents,
  spaceInteriors,
  streetPropColliders,
  STAGES,
  TONEARM_BOX,
  stageGearColliders,
  VINYL_RADIUS,
} from "./world/city.js";
import {
  ALLEY,
  BACKSTAGE,
  BACKSTAGE_CURTAIN,
  BACKSTAGE_GAP,
  BACKSTAGE_PIECES,
  BACKSTAGE_TRAILERS,
  BACKSTAGE_FIXTURES,
  SOUND_BOARD,
  BOARDWALK,
  BASKETBALL_COURT,
  COURT,
  FOUNTAINS,
  FOUNTAIN_WALL,
  PARK_BENCHES,
  PARK_PATH_SAMPLES,
  PATH_WIDTH,
  RECORD_RING,
  SCENERY_COLLIDERS,
  TREE_SPECIES,
  VEGETABLE_GARDEN,
  backstageColliders,
  benchBox,
  courtColliders,
  fountainBoxes,
  fountainFootprint,
  guitarParts,
  fountainColliders,
  parkTreeBox,
  BLOCKS,
  CENTRAL_SQUARE,
  CITY_EDGE,
  CREEK,
  EDGE_CORNER,
  EDGE_FADE_START,
  EDGE_FADE_WIDTH,
  GREENBELT,
  GREENBELT_POOL,
  RIVER_SOUTH,
  RIVER_WEST,
  GROUND_HALF,
  MARKET,
  MARKET_SPIRE,
  MIN_ALLEY,
  PADDLE_ROUTE,
  PARKS,
  PARK_TREES,
  PIER_LOT,
  POOL,
  RESERVED_SITES,
  RING_ROAD,
  RIVER_WALK,
  ROAD_HALF,
  SHARED_WALL,
  SKY_RADIUS,
  STAR_RADIUS,
  STREETS,
  VOID_HIGH,
  VOID_LOW,
  WALK,
  WALK_LIMIT,
  WATERWAYS,
  clampToWalkLimit,
  districtColliders,
  edgeDistance,
  edgeExitDistance,
  edgeFade,
  lampSpots,
  reservedSite,
  skyVoidAmount,
  streetBands,
  streetRect,
} from "./world/cityLayout.js";
import { BAND, BUILDING_KINDS, OVERHANG_MAX, OVERHEAD_CLEAR, planOverhangs, planSolids } from "./world/buildings.js";
import { moveWithSubsteps } from "./world/motion.js";
import { FIGURE_WIDTH, MIN_AISLE, CLOSED_GAP, boxGap } from "./world/aisles.js";
import { OBSTACLE_STEP } from "./world/collision.js";
import { builtSpaces, cameraConfig, playerConfig, originMonument, realms } from "./config.js";
import { placeAt } from "./places.js";
import { FULL_LOOP_S, LOOP_SEGMENTS, trainStateAt } from "./world/loopTrain.js";
import { GROUND_ELEVATOR_ZONE } from "./world/rooftopPool.js";

const overlaps = (a, b) => a.minX < b.maxX - 1e-9 && a.maxX > b.minX + 1e-9 && a.minZ < b.maxZ - 1e-9 && a.maxZ > b.minZ + 1e-9;
const inside = (outer, b) => b.minX >= outer.minX - 1e-9 && b.maxX <= outer.maxX + 1e-9 && b.minZ >= outer.minZ - 1e-9 && b.maxZ <= outer.maxZ + 1e-9;
const boxCircleDist = (b, x, z) => Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));
const solidAt = (x, z, minHeight) => buildingAABBs.some((b) => b.height > minHeight && (b.minY == null || b.minY <= minHeight) && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
const stacked = (a, b) => {
  const [p, q] = [a, b].map((slug) => builtSpaces.find((x) => x.slug === slug)?.bounds);
  return Boolean(p && q && ((p.minY != null && q.maxY != null && p.minY >= q.maxY) || (q.minY != null && p.maxY != null && q.minY >= p.maxY)));
};
const at = (b) => `${b.minX.toFixed(1)},${b.minZ.toFixed(1)}`;

const playerRadius = playerConfig.radius * playerConfig.scale * 0.7;
const towerBoxes = cityBuildings.map((t) => t.box);
const spaceEntries = Object.entries(spaceExtents).flatMap(([slug, boxes]) => boxes.map((b) => [slug, b]));
const props = [...districtColliders, ...streetPropColliders];

test("streets are scaled from the pill: wide roads with sidewalks, alleys 3-4 figures wide", () => {
  assert.ok(FIGURE_WIDTH > 1.1 && FIGURE_WIDTH < 1.3, `figure ${FIGURE_WIDTH}`);
  assert.ok(2 * ROAD_HALF >= 5 * FIGURE_WIDTH, "roads are several figures wide");
  assert.ok(WALK >= 2 * FIGURE_WIDTH, "sidewalks fit two figures side by side");
  assert.ok(MIN_ALLEY >= 3 * FIGURE_WIDTH - 1e-9 && ALLEY >= MIN_ALLEY);
  assert.ok(MIN_ALLEY > MIN_AISLE && SHARED_WALL <= CLOSED_GAP);
});

test("every block is bounded by streets on all four sides, and blocks never touch streets or each other", () => {
  // Edge blocks may instead meet the river or the boardwalk on the city edge, and the
  // backstage opens south onto the stage square.
  const edges = [...streetBands, ...WATERWAYS, BOARDWALK, CENTRAL_SQUARE];
  const touches = (side) => {
    const spans = edges.flatMap((s) => {
      const [lo, hi, a0, a1] = side.axis === "x" ? [s.minZ, s.maxZ, s.minX, s.maxX] : [s.minX, s.maxX, s.minZ, s.maxZ];
      if (Math.abs(lo - side.at) > 1e-6 && Math.abs(hi - side.at) > 1e-6) return [];
      return [[Math.max(a0, side.from), Math.min(a1, side.to)]];
    }).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
    let reach = side.from;
    for (const [a, b] of spans) if (a <= reach + 1e-6) reach = Math.max(reach, b);
    return reach >= side.to - 1e-6;
  };
  for (const b of BLOCKS) {
    for (const s of streetBands) assert.ok(!overlaps(b, s), `${b.id} overlaps a street`);
    for (const o of BLOCKS) if (o !== b) assert.ok(!overlaps(b, o), `${b.id} overlaps ${o.id}`);
    assert.ok(!overlaps(b, CENTRAL_SQUARE), `${b.id} overlaps the central square`);
    const sides = [
      { axis: "x", at: b.minZ, from: b.minX, to: b.maxX },
      { axis: "x", at: b.maxZ, from: b.minX, to: b.maxX },
      { axis: "z", at: b.minX, from: b.minZ, to: b.maxZ },
      { axis: "z", at: b.maxX, from: b.minZ, to: b.maxZ },
    ];
    for (const side of sides) assert.ok(touches(side), `${b.id} has no street along its ${side.axis}=${side.at} side`);
  }
});

test("no building footprint or collider touches the central stage and record square", () => {
  for (const b of [...towerBoxes, ...spaceEntries.map(([, e]) => e)]) assert.ok(!overlaps(b, CENTRAL_SQUARE), `building at ${at(b)} in the square`);
  for (const b of buildingAABBs) {
    if (b === TONEARM_BOX || stageGearColliders.includes(b) || b.kind === "lamp") continue;
    // The backstage side walls run up to the back of the square, behind the stages.
    if (inside(BACKSTAGE, b)) continue;
    assert.ok(!overlaps(b, CENTRAL_SQUARE), `collider at ${at(b)} (h ${b.height.toFixed(1)}) in the square`);
  }
  // The square holds the four stages and the record; every avenue runs into it.
  for (const st of STAGES) assert.ok(inside(CENTRAL_SQUARE, st.box), `${st.id} stage outside the square`);
  assert.ok(VINYL_RADIUS < CENTRAL_SQUARE.maxX);
  for (const id of ["south-avenue", "east-avenue", "west-avenue"]) {
    const r = streetRect(STREETS.find((s) => s.id === id));
    assert.ok(overlaps(r, CENTRAL_SQUARE), `${id} does not lead into the square`);
  }
});

test("buildings stand on the blocks, off the streets, mixing skyscrapers with low buildings", () => {
  for (const b of towerBoxes) assert.ok(BLOCKS.some((k) => inside(k, b)), `building at ${at(b)} is not on a block`);
  // The pier is the one space built out over the river, on its own lot.
  for (const [slug, b] of spaceEntries) assert.ok(BLOCKS.some((k) => inside(k, b)) || (slug === "pier-lighthouse" && inside({ ...PIER_LOT, minZ: BOARDWALK.minZ }, b)), `${slug} is not on a block`);
  for (const b of [...towerBoxes, ...spaceEntries.map(([, e]) => e)]) {
    for (const band of streetBands) assert.ok(!overlaps(b, band), `building at ${at(b)} sits on a street`);
  }
  const tall = cityBuildings.filter((t) => t.topY >= 28);
  const low = cityBuildings.filter((t) => t.topY < 16);
  assert.ok(tall.length >= 20 && low.length >= 40, `${tall.length} skyscrapers, ${low.length} low buildings`);
  const blocksWithBoth = BLOCKS.filter((k) => tall.some((t) => inside(k, t.box)) && low.some((t) => inside(k, t.box)));
  assert.ok(blocksWithBoth.length >= 8, `${blocksWithBoth.length} blocks mix skyscrapers and low buildings`);
  // Every enterable building has skyscrapers close by, not off in a separate ring.
  for (const s of builtSpaces) {
    if (s.outdoor) continue;
    // The front and audience rows (record shop, library, juice bar) face the low-rise park and river front.
    const radius = ["library", "juice-bar", "record-shop"].includes(s.slug) ? 110 : 75;
    const near = tall.filter((t) => Math.hypot(t.x - s.center[0], t.z - s.center[1]) < radius);
    const selfTall = s.slug === "coffee-shop" ? 1 : 0;
    assert.ok(near.length + selfTall >= 2, `${s.slug} has ${near.length} skyscrapers nearby`);
  }
  for (const [x, z] of lampSpots()) assert.ok(!buildingAABBs.some((b) => b.kind !== "lamp" && b.height > 0 && (b.minY == null || b.minY <= 0) && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ), `lamp at ${x.toFixed(1)},${z.toFixed(1)} inside something solid`);
  for (const [x, z] of PARK_TREES) assert.ok(PARKS.some((p) => x > p.minX && x < p.maxX && z > p.minZ && z < p.maxZ));
});

// Points inside the gap between two boxes: the middle across each separated axis, spread
// along any overlapping axis.
function gapPoints(a, b) {
  const axis = (a0, a1, b0, b1) => {
    if (a1 <= b0) return [(a1 + b0) / 2];
    if (b1 <= a0) return [(b1 + a0) / 2];
    const lo = Math.max(a0, b0);
    const hi = Math.min(a1, b1);
    return [0.1, 0.3, 0.5, 0.7, 0.9].map((t) => lo + (hi - lo) * t);
  };
  const xs = axis(a.minX, a.maxX, b.minX, b.maxX);
  const zs = axis(a.minZ, a.maxZ, b.minZ, b.maxZ);
  return xs.flatMap((x) => zs.map((z) => [x, z]));
}

// A gap is open (visible, walkable-looking) unless a third box fills it.
function openGap(a, b, boxes) {
  const covered = (x, z) => boxes.some((c) => c !== a && c !== b && x >= c.minX - 1e-6 && x <= c.maxX + 1e-6 && z >= c.minZ - 1e-6 && z <= c.maxZ + 1e-6);
  return gapPoints(a, b).some(([x, z]) => !covered(x, z));
}

test("every gap between two buildings is an alley or a shared wall, and props never leave slivers", () => {
  const buildings = [...towerBoxes.map((b, i) => [`tower-${i}`, b]), ...spaceEntries];
  const buildingBoxes = buildings.map(([, b]) => b);
  for (let i = 0; i < buildings.length; i++) {
    for (let j = i + 1; j < buildings.length; j++) {
      const [ga, a] = buildings[i];
      const [gb, b] = buildings[j];
      if (ga === gb) continue;
      const gap = boxGap(a, b);
      if (gap <= SHARED_WALL || gap >= MIN_ALLEY) continue;
      assert.ok(!openGap(a, b, buildingBoxes), `near-miss ${gap.toFixed(2)} between ${ga} at ${at(a)} and ${gb} at ${at(b)}`);
    }
  }
  const solid = [...buildingBoxes, ...props];
  for (const p of props) {
    for (const b of solid) {
      if (b === p) continue;
      const gap = boxGap(p, b);
      if (gap <= CLOSED_GAP || gap >= MIN_AISLE) continue;
      assert.ok(!openGap(p, b, solid), `prop at ${at(p)} leaves a ${gap.toFixed(2)} squeeze next to ${at(b)}`);
    }
  }
});

test("reserved sites stay free of decorative towers and space buildings", () => {
  for (const id of ["park-west", "basketball-court", "vegetable-garden", "backstage", "coffee-shop", "farmers-market", "gym", "rooftop-pool", "greenbelt", "creek", "river-west", "river-walk", "pier", "library", "juice-bar", "empty-lot", "rooftop-ramp", "guitar-plaza"]) {
    assert.ok(reservedSite(id), `${id} is not reserved`);
  }
  for (const site of RESERVED_SITES) {
    const r = site.rect;
    for (const b of towerBoxes) assert.ok(!overlaps(b, r), `tower at ${at(b)} on the ${site.id} site`);
    for (const [slug, b] of spaceEntries) { if (slug !== site.id && !site.holds?.includes(slug)) assert.ok(!overlaps(b, r), `${slug} on the ${site.id} site`); }
    // Only waterway corridors cross streets, and only under the bridges they list.
    STREETS.forEach((s, i) => {
      if (!overlaps(r, streetBands[i])) return;
      assert.ok(site.bridges?.includes(s.id), `${site.id} overlaps ${s.id} without a bridge`);
      assert.ok(!s.id.startsWith("ring"), `${site.id} crosses the ring road`);
    });
    // Only the backstage (open toward the stages) reaches into the square.
    if (site.id !== "backstage") assert.ok(!overlaps(r, CENTRAL_SQUARE), `${site.id} is in the square`);
  }
  // Sites that later phases build on from scratch are clear of every collider (the court
  // and backstage are built now; see the Phase 5 tests below).
  // All reserved sites are now built; waterway colliders are water-only (tested in waterway.test.js).
  // Two block-sized parks behind the start (+z), the court and garden inside them, the market beside one.
  const [, sz] = playerConfig.start;
  for (const p of PARKS) {
    assert.ok(p.minZ > sz && BLOCKS.some((b) => b.minX === p.minX && b.maxX === p.maxX && b.minZ === p.minZ && b.maxZ === p.maxZ), `${p.id} is not a block behind the start`);
  }
  // My Space row along the top: garden, court and the gym with its rooftop pool.
  const mySpaceRow = { minX: -139, maxX: 145, minZ: -145, maxZ: -105 };
  for (const id of ["basketball-court", "vegetable-garden", "gym", "rooftop-pool"]) assert.ok(inside(mySpaceRow, reservedSite(id).rect), `${id} is not in the my space row`);
  assert.ok(inside(reservedSite("gym").rect, reservedSite("rooftop-pool").rect), "the pool is not on the gym roof");
  // The audience row along the bottom: juice bar, library and market face the boardwalk.
  for (const id of ["juice-bar", "library", "farmers-market"]) {
    const r = reservedSite(id).rect;
    assert.ok(r.minZ >= 98 + ROAD_HALF + WALK - 1e-9 && r.maxZ <= RIVER_WALK.minZ + 11 + 1e-9, `${id} is not in the audience row`);
  }
  // The market sits across the crossing from the park, the library between them.
  const across = (a, b) => Math.max(a.minX - b.maxX, b.minX - a.maxX) <= 2 * (ROAD_HALF + WALK) + 1e-9 && Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ) <= 2 * (ROAD_HALF + WALK) + 1e-9;
  assert.ok(across(PARKS[0], MARKET), "farmers market is not across the crossing from the park");
  assert.ok(boxGap(reservedSite("greenbelt").rect, BOARDWALK) < 1e-9 && boxGap(reservedSite("creek").rect, reservedSite("river-walk").rect) < 1e-9, "the greenbelt does not reach the river");
  assert.ok(!spaceEntries.some(([, b]) => overlaps(b, reservedSite("empty-lot").rect)), "the old rooftop lot is not empty");
  // Backstage sits right behind the stages, open to them on its south side.
  const back = reservedSite("backstage").rect;
  assert.ok(back.maxZ > CENTRAL_SQUARE.minZ && back.maxZ < CENTRAL_SQUARE.minZ + 10 && back.minX < 0 && back.maxX > 0 && back.minZ < -62 && back.maxZ > -62);
  for (const st of STAGES) assert.ok(!overlaps(back, st.box), `backstage overlaps the ${st.id} stage`);
});

test("every space sits clear of the stages, square, streets, parks and each other", () => {
  for (const [slug, b] of spaceEntries) {
    for (const st of STAGES) assert.ok(!overlaps(b, st.box), `${slug} overlaps the ${st.id} stage`);
    assert.ok(boxCircleDist(b, 0, 0) > 40, `${slug} is too close to the record`);
    for (const p of PARKS) { if (!(slug === "vegetable-garden" && p.id === "park-west")) assert.ok(!overlaps(b, p), `${slug} overlaps ${p.id}`); }
    if (slug !== "farmers-market") assert.ok(!overlaps(b, MARKET), `${slug} overlaps the market square`);
    // A roof place stacked on the room below it (rooftop on the pizzeria, pool on the gym) shares its footprint.
    for (const [other, ob] of spaceEntries) if (other !== slug && !stacked(slug, other)) assert.ok(!overlaps(b, ob), `${slug} overlaps ${other}`);
  }
});

test("buildings are spread out behind the stages, well beyond the stage ring", () => {
  const stageRing = Math.max(...STAGES.map((st) => Math.hypot(...st.position)));
  for (const s of builtSpaces) {
    assert.ok(Math.hypot(...s.center) > stageRing + 20, `${s.slug} centre is not behind the stages`);
    for (const st of STAGES) {
      assert.ok(Math.hypot(s.center[0] - st.position[0], s.center[1] - st.position[1]) > 25, `${s.slug} is too close to the ${st.id} stage`);
    }
  }
});

test("every doorway faces away from the record plaza", () => {
  for (const s of builtSpaces) {
    // Corner storefronts facing a park across the street naturally open toward the park.
    // The pizzeria fronts the town square, its rooftop ramp round the back; the pier and the
    // boardwalk and greenbelt on the river edge are entered from the city side; the my space row (garden, court, gym) opens onto the street in front of it.
    if (["juice-bar", "rooftop-pool", "pizzeria", "pier-lighthouse", "the-boardwalk", "greenbelt"].includes(s.slug) || s.center[1] < -105) continue;
    const out = [s.entrance[0] - s.center[0], s.entrance[1] - s.center[1]];
    const toPlaza = [-s.center[0], -s.center[1]];
    const cos = (out[0] * toPlaza[0] + out[1] * toPlaza[1]) / (Math.hypot(...out) * Math.hypot(...toPlaza));
    assert.ok(cos < 0.2, `${s.slug} doorway faces the plaza (cos ${cos.toFixed(2)})`);
  }
});

test("the train station stands on a street edge away from the stages, its track along the block", () => {
  const s = builtSpaces.find((x) => x.slug === "elevated-train-platform");
  const back = reservedSite("backstage").rect;
  for (const b of spaceExtents[s.slug]) assert.ok(!overlaps(b, back) && b.minZ > CENTRAL_SQUARE.minZ - 7, "station still behind the stages");
  assert.ok(Math.hypot(s.center[0], s.center[1] + 62) > 60, "station still near its old spot");
  // The hall fills the east block of the town square, its long side on the east-west avenue.
  const [hall] = spaceExtents[s.slug];
  const block = BLOCKS.find((k) => inside(k, hall));
  assert.ok(block && block.minX > CENTRAL_SQUARE.maxX && block.maxZ <= 0, `station hall at ${at(hall)} is not east of the square`);
  for (const band of streetBands) assert.ok(!overlaps(hall, band), `station hall at ${at(hall)} sits on a street`);
  // The one loop runs straight through the hall at track height, with no dead ends.
  const through = LOOP_SEGMENTS.filter((g) => [0.25, 0.5, 0.75].some((t) => {
    const x = g.a[0] + (g.b[0] - g.a[0]) * t;
    const z = g.a[1] + (g.b[1] - g.a[1]) * t;
    return x > hall.minX && x < hall.maxX && z > hall.minZ && z < hall.maxZ;
  }));
  assert.ok(through.length >= 1, "the loop does not run through the station hall");
  let prev = trainStateAt(0);
  for (let i = 1; i <= 4000; i++) {
    const cur = trainStateAt((i / 4000) * FULL_LOOP_S);
    assert.ok(Math.hypot(cur.x - prev.x, cur.z - prev.z) < 2, `train jumps at t=${cur.progress}`);
    prev = cur;
  }
});

test("roof zones cover each space's spawn and exclude its entrance", () => {
  for (const s of builtSpaces) {
    if (s.outdoor) { assert.equal(spaceInteriors[s.slug], null); continue; }
    const z = spaceInteriors[s.slug];
    const isIn = (x, y) => x > z.minX && x < z.maxX && y > z.minZ && y < z.maxZ;
    assert.ok(isIn(...s.spawn), `${s.slug} spawn outside its roof zone`);
    assert.ok(!isIn(...s.entrance), `${s.slug} entrance inside its roof zone`);
  }
});

// Walks the city the way the rig does: step limits from groundHeightAt, slide collision
// against buildingAABBs, the walk limit (cityWalkBounds) for the body. Breadth-first over
// a 0.5 grid, run once.
let walked = null;
function reachable() {
  walked ??= walk();
  return walked;
}

function walk() {
  const STEP = 0.5;
  const N = Math.ceil((cameraConfig.bounds * 2) / STEP) + 1;
  const off = cameraConfig.bounds;
  const radius = playerRadius;
  const buckets = new Map();
  for (const b of buildingAABBs) {
    for (let i = Math.floor((b.minX - radius) / 4); i <= Math.floor((b.maxX + radius) / 4); i++) {
      for (let j = Math.floor((b.minZ - radius) / 4); j <= Math.floor((b.maxZ + radius) / 4); j++) {
        const k = i * 4096 + j;
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(b);
      }
    }
  }
  const blocked = (x, z, y) => {
    const list = buckets.get(Math.floor(x / 4) * 4096 + Math.floor(z / 4)) ?? [];
    return list.some((b) => b.height > y + playerConfig.stepHeight && (b.minY == null || y + playerConfig.stepHeight >= b.minY) && boxCircleDist(b, x, z) < radius - 0.05);
  };
  const seen = new Set();
  const levels = new Map();
  const key = (i, j, y) => `${i},${j},${Math.round(y * 2)}`;
  const toIdx = (v) => Math.round((v + off) / STEP);
  const [sx, sz] = playerConfig.start;
  const start = [toIdx(sx), toIdx(sz), groundHeightAt(sx, sz)];
  const queue = [start];
  let head = 0;
  let farthestEdge = -Infinity;
  seen.add(key(...start));
  while (head < queue.length) {
    const [i, j, y] = queue[head++];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const x = ni * STEP - off;
      const z = nj * STEP - off;
      if (edgeDistance(x, z) > -radius) continue;
      const g = groundHeightAt(x, z, y);
      if (Math.abs(g - y) > playerConfig.stepHeight) continue;
      if (blocked(x, z, g)) continue;
      const k = key(ni, nj, g);
      if (seen.has(k)) continue;
      seen.add(k);
      const ck = ni * N + nj;
      if (!levels.has(ck)) levels.set(ck, []);
      levels.get(ck).push(g);
      queue.push([ni, nj, g]);
      farthestEdge = Math.max(farthestEdge, edgeDistance(x, z));
    }
  }
  const can = (x, z, minY = -Infinity) => {
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        if ((levels.get((toIdx(x) + di) * N + toIdx(z) + dj) ?? []).some((y) => y >= minY)) return true;
      }
    }
    return false;
  };
  can.farthestEdge = farthestEdge;
  return can;
}

test("every space is reachable on foot from the start, through a doorway that opens onto a street", () => {
  const can = reachable();
  for (const s of builtSpaces) {
    assert.ok(can(...s.entrance), `${s.slug} entrance unreachable`);
    // Rooftop pool is reached via its ground-floor elevator lobby (tested in rooftopPool.test.js).
    if (s.slug === "rooftop-pool") assert.ok(can((GROUND_ELEVATOR_ZONE.minX + GROUND_ELEVATOR_ZONE.maxX) / 2, (GROUND_ELEVATOR_ZONE.minZ + GROUND_ELEVATOR_ZONE.maxZ) / 2), "rooftop-pool ground elevator lobby unreachable");
    else assert.ok(can(...s.spawn), `${s.slug} spawn unreachable`);
    assert.equal(placeAt(...s.entrance, builtSpaces), null, `${s.slug} entrance should be outside the space`);
    // Straight out of the doorway, across open ground, onto a sidewalk within a few steps
    // (the pool's doorway is the roof landing of the gym elevator).
    if (s.slug === "rooftop-pool") continue;
    const [dx, dz] = [s.entrance[0] - s.spawn[0], s.entrance[1] - s.spawn[1]];
    const dir = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
    let onStreet = null;
    for (let t = 0; t <= 8 && onStreet === null; t += 0.25) {
      const [x, z] = [s.entrance[0] + dir[0] * t, s.entrance[1] + dir[1] * t];
      assert.ok(!solidAt(x, z, playerConfig.stepHeight), `${s.slug}: something solid ${t} in front of the doorway`);
      const openTargets = [...streetBands, BOARDWALK, ...(s.outdoor && reservedSite(s.slug)?.within ? PARKS : [])];
      if (openTargets.some((b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ)) onStreet = t;
    }
    assert.ok(onStreet !== null, `${s.slug} doorway does not open onto a street`);
  }
  for (const st of STAGES) assert.ok(can(...st.position, 0.5), `${st.id} stage unreachable`);
  assert.ok(can(...originMonument.position, 3.5), "origin cube on the rooftop deck unreachable");
  assert.ok(can(...realms.origin.returnTo.spawn, 3.5), "origin return spot unreachable");
  assert.ok(Math.hypot(...realms.hidden.returnTo.spawn) < VINYL_RADIUS);
});

test("streets, alleys, parks, the market and the reserved lots are all walkable", () => {
  const can = reachable();
  const spots = {
    "south avenue": [0, 80],
    "east avenue under the elevated line": [100, 0],
    "west avenue": [-120, 0],
    "south street crossing": [48, 48],
    "far north street": [60, -98],
    "west park path": [-24, 80],
    "west park lawn": [-16, 66],
    "basketball court": [-16, -125],
    "vegetable garden": [-114, -124],
    "market square": [24, 112],
    "spire plinth": [MARKET_SPIRE.x, MARKET_SPIRE.z - 1.4],
    "backstage lot": [0, -72],
    "my space commons": [10, -110],
    "greenbelt trail": [-110, 70],
    "greenbelt woods by the creek": [-125, 62],
    "west avenue at the river": [-136, 0],
    "boardwalk": [-80, 133],
    "boardwalk by the creek mouth": [-130, 132],
    "boardwalk east end": [-12, 133],
    "audience row sidewalk": [-24, 103],
    "east ring road": [152, 0],
    "north ring road": [0, -152],
    "far west street": [-120, -98],
    "ring road corner": [152, -152],
  };
  for (const [name, [x, z]] of Object.entries(spots)) assert.ok(can(x, z), `${name} (${x}, ${z}) unreachable`);
  // Alleys through the blocks (either direction) are walkable too.
  const alleyMids = [];
  for (const b of BLOCKS) {
    const mine = cityBuildings.filter((t) => t.box.minX >= b.minX && t.box.maxX <= b.maxX && t.box.minZ >= b.minZ && t.box.maxZ <= b.maxZ);
    for (const { box: t } of mine) {
      for (const { box: u } of mine) {
        const gap = boxGap(t, u);
        if (gap < MIN_ALLEY || gap > ALLEY + 0.01) continue;
        const sharedX = Math.min(t.maxX, u.maxX) - Math.max(t.minX, u.minX);
        const sharedZ = Math.min(t.maxZ, u.maxZ) - Math.max(t.minZ, u.minZ);
        if (t.maxZ <= u.minZ + 1e-6 && sharedX >= 2) alleyMids.push([(Math.max(t.minX, u.minX) + Math.min(t.maxX, u.maxX)) / 2, (t.maxZ + u.minZ) / 2]);
        if (t.maxX <= u.minX + 1e-6 && sharedZ >= 2) alleyMids.push([(t.maxX + u.minX) / 2, (Math.max(t.minZ, u.minZ) + Math.min(t.maxZ, u.maxZ)) / 2]);
      }
    }
  }
  assert.ok(alleyMids.length > 10, `${alleyMids.length} alleys found`);
  for (const [x, z] of alleyMids) assert.ok(can(x, z), `alley at ${x.toFixed(1)},${z.toFixed(1)} unreachable`);
  // The pool is water behind a railing: solid, not walkable.
  const pool = [(POOL.minX + POOL.maxX) / 2, (POOL.minZ + POOL.maxZ) / 2];
  assert.ok(!can(...pool), "walked into the pool");
  assert.ok(solidAt(...pool, playerConfig.stepHeight), "pool railing is not solid");
  assert.equal(groundHeightAt(MARKET_SPIRE.x, MARKET_SPIRE.z - 1.4), 0.6);
});

test("the city edge fades smoothly to full black exactly on the walk limit, with no wall of perimeter blocks", () => {
  // The fade starts at the ring road's outer sidewalk and reaches full black on the walk limit.
  assert.equal(EDGE_FADE_START, CITY_EDGE);
  assert.ok(EDGE_FADE_WIDTH >= 20, `fade only ${EDGE_FADE_WIDTH} wide`);
  for (const [x, z] of [[0, CITY_EDGE], [CITY_EDGE, 0], [-CITY_EDGE, 40], [CITY_EDGE, CITY_EDGE], [-RING_ROAD, -RING_ROAD]]) {
    assert.ok(edgeFade(x, z) < 1e-9, `the lit city starts fading at ${x}, ${z}`);
  }
  for (const [x, z] of [[0, WALK_LIMIT], [WALK_LIMIT, 50], [-WALK_LIMIT, -WALK_LIMIT + EDGE_CORNER]]) {
    assert.ok(Math.abs(edgeDistance(x, z)) < 1e-9, `${x}, ${z} is not on the black line`);
    assert.equal(edgeFade(x, z), 1, `not full black on the walk limit at ${x}, ${z}`);
  }
  // Along every ray out of the city the fade only ever darkens (no band, no hard step),
  // and the largest step between samples 0.25 apart is tiny.
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    let prev = 0;
    for (let d = 100; d <= WALK_LIMIT * 1.5; d += 0.25) {
      const f = edgeFade(Math.cos(a) * d, Math.sin(a) * d);
      assert.ok(f >= prev - 1e-12, `fade brightens again along ${a.toFixed(2)} at ${d}`);
      assert.ok(f - prev < 0.025, `hard edge along ${a.toFixed(2)} at ${d}`);
      prev = f;
    }
    assert.equal(prev, 1);
  }
  // The ground plane ends past the black line, so its edge is only ever drawn in black.
  for (const [x, z] of [[GROUND_HALF, 0], [0, -GROUND_HALF], [GROUND_HALF, GROUND_HALF], [GROUND_HALF, 37]]) assert.equal(edgeFade(x, z), 1);
  // No building or collider stands in the fade: the outermost walls are inside the lit city.
  for (const b of [...towerBoxes, ...spaceEntries.map(([, e]) => e)]) {
    for (const [x, z] of [[b.minX, b.minZ], [b.maxX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.maxZ]]) {
      assert.ok(edgeFade(x, z) === 0, `building corner ${x.toFixed(1)}, ${z.toFixed(1)} sits in the fade`);
    }
  }
  for (const b of buildingAABBs) assert.ok(edgeDistance((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2) < -EDGE_FADE_WIDTH + 2, `collider at ${at(b)} out in the fade`);
});

test("the player cannot walk past the fade-to-black boundary", () => {
  const can = reachable();
  // Walking ends on the black line, not at walls: the body reaches it but never crosses.
  assert.ok(can.farthestEdge <= -playerRadius + 1e-9, `walked past the walk limit (${can.farthestEdge.toFixed(2)})`);
  assert.ok(can.farthestEdge > -playerRadius - 0.75, `the walk limit is out of reach (${can.farthestEdge.toFixed(2)})`);
  for (const [x, z] of [[0, 175], [175, 0], [-170, -60], [168, 168]]) assert.ok(can(x, z), `fading ground at ${x}, ${z} unreachable`);
  // The rig's clamp: sprinting straight out (or diagonally into a rounded corner) stops
  // with the body exactly inside the black line, and never leaves it.
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0], [Math.SQRT1_2, Math.SQRT1_2], [-0.6, 0.8], [0.95, -0.3]]) {
    const p = { x: 0, y: 0, z: 0 };
    const ground = { groundY: 0 };
    let worst = -Infinity;
    for (let i = 0; i < 400; i++) {
      moveWithSubsteps(p, ground, dx * 2, dz * 2, { groundAt: () => 0, colliders: [], radius: playerRadius, stepHeight: 0.9, bounds: cityWalkBounds });
      worst = Math.max(worst, edgeDistance(p.x, p.z));
    }
    assert.ok(worst <= -playerRadius + 1e-6, `ran past the limit toward ${dx}, ${dz} (${worst.toFixed(3)})`);
    assert.ok(Math.abs(edgeDistance(p.x, p.z) + playerRadius) < 1e-6, `stopped short of the limit toward ${dx}, ${dz}`);
  }
  // Points already outside are pulled straight back in.
  for (const [x, z] of [[300, 10], [-200, -200], [190, -175]]) {
    const p = { x, z };
    assert.equal(clampToWalkLimit(p, playerRadius), true);
    assert.ok(Math.abs(edgeDistance(p.x, p.z) + playerRadius) < 1e-6);
  }
});

test("past the boundary the sky is black void with the 2022 stars; overhead stays the time-of-day sky", () => {
  assert.ok(SKY_RADIUS < cameraConfig.far && STAR_RADIUS < SKY_RADIUS);
  // Exit distance matches the black line in every direction (rounded corners included).
  for (let k = 0; k < 90; k++) {
    const a = (k / 90) * Math.PI * 2;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    for (const [ox, oz] of [[0, 0], [100, -40], [-150, 150]]) {
      const t = edgeExitDistance(ox, oz, dx, dz);
      assert.ok(Math.abs(edgeDistance(ox + dx * t, oz + dz * t)) < 1e-6, `exit off the line from ${ox}, ${oz} toward ${a.toFixed(2)}`);
    }
  }
  // From the record: the horizon is void, straight up is sky.
  assert.ok(skyVoidAmount(0, 0, 1, 0, 0) > 0.999);
  assert.ok(skyVoidAmount(0, 0, 0, -0.2, 1) > 0.999, "below the horizon must be void past the ground");
  assert.equal(skyVoidAmount(0, 0, 0, 1, 0), 0);
  assert.equal(skyVoidAmount(0, 0, 0.5, 1, 0.2), 0);
  // At the walk limit, looking out is all void; looking back over the city is sky above the low band.
  assert.ok(skyVoidAmount(0, WALK_LIMIT - 1, 0, 0.5, 1) > 0.99);
  assert.equal(skyVoidAmount(0, WALK_LIMIT - 1, 0, 0.5, -1), 0);
  assert.ok(VOID_LOW > 0 && VOID_HIGH > VOID_LOW);
  // A camera that swung out past the line (at any height) still sees the void outward.
  assert.ok(skyVoidAmount(0, 260, 0, 0.1, 1) > 0.99);
  // Smooth: neighbouring directions never jump.
  for (let e = -0.2; e < 1.5; e += 0.01) {
    const a = skyVoidAmount(40, -30, 1, e, 0.3);
    const b = skyVoidAmount(40, -30, 1, e + 0.01, 0.3);
    assert.ok(Math.abs(a - b) < 0.05, `sky void jumps at elevation ${e.toFixed(2)}`);
  }
});

test("decorative buildings: visual footprints match their colliders, overhangs stay overhead", () => {
  const kinds = new Set(cityBuildings.map((t) => t.plan.kind));
  for (const k of BUILDING_KINDS) assert.ok(kinds.has(k), `no ${k} buildings in the city`);
  const within = (b, outer, tol = 1e-6) => b.minX >= outer.minX - tol && b.maxX <= outer.maxX + tol && b.minZ >= outer.minZ - tol && b.maxZ <= outer.maxZ + tol;
  for (const t of cityBuildings) {
    const { plan, box } = t;
    const name = `${plan.kind} at ${at(box)}`;
    // The ground storey is exactly the collider; the collider height is the planned roof.
    assert.deepEqual([plan.ground.minX, plan.ground.maxX, plan.ground.minZ, plan.ground.maxZ], [box.minX, box.maxX, box.minZ, box.maxZ], `${name}: ground storey differs from its collider`);
    assert.equal(plan.ground.minY, 0);
    assert.equal(box.height, plan.top, `${name}: collider height ${box.height} vs roof ${plan.top}`);
    assert.equal(t.topY, plan.top);
    const mainTop = Math.max(...plan.masses.map((m) => m.maxY));
    assert.ok(Math.abs(mainTop - plan.top) < 1e-6, `${name}: masses top out at ${mainTop}, collider at ${plan.top}`);
    // Every wall, trim and roof piece stands inside the footprint.
    for (const s of planSolids(plan)) assert.ok(within(s, box), `${name}: a solid piece pokes past the collider`);
    for (const w of plan.waterTowers) assert.ok(within({ minX: w.x - w.r - 0.2, maxX: w.x + w.r + 0.2, minZ: w.z - w.r - 0.2, maxZ: w.z + w.r + 0.2 }, box), `${name}: water tank off the roof`);
    // Awnings, marquees and fire escapes hang over the sidewalk or alley above head height only.
    for (const o of planOverhangs(plan)) {
      assert.ok(o.minY >= OVERHEAD_CLEAR - 1e-6, `${name}: overhang at ${o.minY.toFixed(2)} is below head height`);
      assert.ok(within(o, { minX: box.minX - OVERHANG_MAX, maxX: box.maxX + OVERHANG_MAX, minZ: box.minZ - OVERHANG_MAX, maxZ: box.maxZ + OVERHANG_MAX }), `${name}: overhang reaches too far`);
      assert.notEqual(plan.sides[o.side].kind, "shared", `${name}: overhang on a party wall`);
      for (const s of STREETS) assert.ok(!overlaps(o, streetRect(s)), `${name}: overhang over the ${s.id} roadway`);
    }
    // Storefront cornice band sits over the ground storey; upper floors start above it.
    assert.deepEqual([plan.band.minY, plan.band.maxY], BAND);
    for (const m of plan.masses) assert.ok(m.minY >= BAND[1] - 1e-6);
  }
  // Skyscrapers mix podiums, setbacks and crowns; low blocks carry street life.
  assert.ok(cityBuildings.some((t) => t.plan.masses.length >= 3), "no setback towers");
  assert.ok(cityBuildings.some((t) => t.plan.waterTowers.length), "no rooftop water tanks");
  assert.ok(cityBuildings.some((t) => t.plan.fireEscapes.length), "no fire escapes");
  assert.ok(cityBuildings.some((t) => t.plan.awnings.length), "no awnings");
  assert.ok(cityBuildings.some((t) => t.plan.ghostSigns.length), "no painted wall signs");
  assert.ok(cityBuildings.some((t) => t.plan.marquees.length), "no live-music marquee");
});

test("waterways: the river runs along the west and south city edges, the greenbelt sits lower-left, and its creek flows into the river", () => {
  const top = Math.min(...BLOCKS.map((b) => b.minZ));
  const bottom = Math.max(...BLOCKS.map((b) => b.maxZ));
  const west = Math.min(...BLOCKS.map((b) => b.minX));
  const east = Math.max(...BLOCKS.map((b) => b.maxX));
  // River: one continuous L along the outer boundary, outside every block.
  assert.equal(RIVER_WEST.maxX, west, "the river is not on the west edge");
  assert.ok(RIVER_WEST.minZ <= top && RIVER_WEST.maxZ >= RIVER_SOUTH.maxZ, "the west river does not run the full edge");
  assert.equal(RIVER_SOUTH.minZ, bottom, "the river is not on the south edge");
  assert.ok(RIVER_SOUTH.minX <= RIVER_WEST.minX && RIVER_SOUTH.maxX >= east, "the south river does not run the full edge");
  assert.ok(overlaps(RIVER_WEST, RIVER_SOUTH), "the two river arms do not join");
  for (const b of BLOCKS) for (const r of [RIVER_WEST, RIVER_SOUTH]) assert.ok(!overlaps(b, r), `${b.id} sits in the river`);
  // Boardwalk on the city side of the south river.
  assert.ok(BOARDWALK.maxZ === RIVER_SOUTH.minZ && BOARDWALK.minX === RIVER_WEST.maxX, "the boardwalk is not on the river bank");
  // Greenbelt: lower-left, from the west river down to the south river.
  assert.ok(GREENBELT.minX === west && GREENBELT.maxX < 0 && GREENBELT.minZ > 0 && GREENBELT.maxZ === BOARDWALK.minZ, "greenbelt is not in the lower-left, down to the boardwalk");
  // Creek: narrow, inside the greenbelt along the river bank, flowing continuously into it.
  assert.equal(CREEK.minX, RIVER_WEST.maxX, "the creek does not run along the river");
  assert.ok(CREEK.maxX - CREEK.minX <= 8, "creek is not narrow");
  assert.ok(CREEK.maxZ >= RIVER_SOUTH.minZ, "the creek stops short of the river");
  assert.deepEqual(PADDLE_ROUTE[0], reservedSite("creek").parts.water);
  for (let z = CREEK.minZ + 0.5; z <= RIVER_SOUTH.minZ + 2; z += 0.5) {
    assert.ok(PADDLE_ROUTE.some((w) => -136 >= w.minX && -136 <= w.maxX && z >= w.minZ && z <= w.maxZ), `creek water breaks at z=${z}`);
  }
  assert.ok(boxGap(CREEK, GREENBELT_POOL) < 1e-9, "the creek does not feed the swimming hole");
  // Zero overlapping generated towers (or space buildings), and none crowding the banks.
  for (const w of WATERWAYS) {
    for (const t of cityBuildings) {
      assert.ok(!overlaps(t.box, w), `tower at ${at(t.box)} on a waterway`);
      assert.ok(boxGap(t.box, w) >= MIN_ALLEY - 1e-9, `tower at ${at(t.box)} crowds a waterway`);
      for (const o of planOverhangs(t.plan)) assert.ok(!overlaps(o, w), `overhang of ${at(t.box)} over a waterway`);
    }
    for (const [slug, b] of spaceEntries) if (slug !== "pier-lighthouse") assert.ok(!overlaps(b, w), `${slug} on a waterway`);
    // The pier's own rails and lighthouse stand out over the river.
    for (const b of buildingAABBs) { if (!b.water && !b.waterway && b.kind !== "lamp" && !inside({ ...PIER_LOT, minZ: BOARDWALK.minZ }, b)) assert.ok(!overlaps(b, w), `collider at ${at(b)} in a waterway corridor`); }
  }
  // Where the creek passes streets it goes under bridges, never across the ring road.
  assert.ok(reservedSite("creek").bridges.length >= 2);
});

test("building walls are solid apart from the doorway", () => {
  // Straight lines from each spawn outward in the four axis directions: only the one
  // through the doorway (toward the entrance) may leave the building without a wall hit.
  for (const s of builtSpaces) {
    if (s.outdoor) continue;
    const z = spaceInteriors[s.slug];
    const span = Math.max(z.maxX - z.minX, z.maxZ - z.minZ);
    const [ex, ez] = [s.entrance[0] - s.spawn[0], s.entrance[1] - s.spawn[1]];
    const doorAxis = Math.abs(ex) > Math.abs(ez) ? [Math.sign(ex), 0] : [0, Math.sign(ez)];
    for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (dir[0] === doorAxis[0] && dir[1] === doorAxis[1]) continue;
      let hit = false;
      for (let t = 0; t < span + 4 && !hit; t += 0.25) {
        const x = s.spawn[0] + dir[0] * t;
        const y = s.spawn[1] + dir[1] * t;
        hit = buildingAABBs.some((b) => b.height > 2 && x >= b.minX && x <= b.maxX && y >= b.minZ && y <= b.maxZ);
      }
      assert.ok(hit, `${s.slug} has no wall toward ${dir}`);
    }
  }
});

// ---------- Phase 5: parks, fountains, basketball court, festival backstage ----------
const sameBox = (a, b) => ["minX", "maxX", "minZ", "maxZ", "height"].every((k) => Math.abs(a[k] - b[k]) < 1e-9);
const inAABBs = (b) => buildingAABBs.includes(b) || buildingAABBs.some((o) => sameBox(o, b));
const step = playerConfig.stepHeight;
const inPark = (id, x, z) => {
  const p = PARKS.find((q) => q.id === id);
  return x > p.minX && x < p.maxX && z > p.minZ && z < p.maxZ;
};

test("park, fountain, court and backstage colliders are in buildingAABBs and match what is drawn", () => {
  // Parks: every tree trunk and bench is solid, inside its park, and off the winding paths.
  for (const t of PARK_TREES) {
    const b = parkTreeBox(t);
    assert.ok(inAABBs(b), `tree at ${at(b)} has no collider`);
    assert.ok(solidAt(t[0], t[1], step), `tree at ${at(b)} is not solid`);
    assert.ok(TREE_SPECIES[t[3]], `tree at ${at(b)} has no species`);
  }
  for (const bench of PARK_BENCHES) {
    const b = benchBox(bench);
    assert.ok(inAABBs(b), `bench at ${at(b)} has no collider`);
    assert.ok(PARKS.some((p) => inside(p, b)), `bench at ${at(b)} is outside the parks`);
  }
  // Varied species and sizes in both parks.
  for (const p of PARKS) {
    const mine = PARK_TREES.filter(([x, z]) => inPark(p.id, x, z));
    assert.ok(mine.length >= 15, `${p.id} has only ${mine.length} trees`);
    assert.ok(new Set(mine.map((t) => t[3])).size >= 3, `${p.id} trees are not varied`);
    const scales = mine.map((t) => t[2]);
    assert.ok(Math.max(...scales) - Math.min(...scales) > 0.3, `${p.id} trees are all one size`);
  }
  // Winding paths: walkable, inside the parks, never under a trunk or a bench, the garden kept open.
  for (const s of PARK_PATH_SAMPLES) {
    // Total heading change along the path (each step's turn wrapped to [-pi, pi]).
    const turning = s.slice(1, -1).reduce((sum, pt, i) => {
      const d = Math.atan2(s[i + 2][1] - pt[1], s[i + 2][0] - pt[0]) - Math.atan2(pt[1] - s[i][1], pt[0] - s[i][0]);
      return sum + Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    }, 0);
    assert.ok(turning > 0.4, `a park path barely winds (${turning.toFixed(2)} rad)`);
    for (const [x, z] of s) {
      assert.ok(!solidAt(x, z, step), `something solid on the path at ${x.toFixed(1)},${z.toFixed(1)}`);
      assert.ok(PARKS.some((p) => x >= p.minX - 1e-6 && x <= p.maxX + 1e-6 && z >= p.minZ - 1e-6 && z <= p.maxZ + 1e-6));
      assert.ok(!(x > VEGETABLE_GARDEN.minX && x < VEGETABLE_GARDEN.maxX && z > VEGETABLE_GARDEN.minZ && z < VEGETABLE_GARDEN.maxZ), "path through the vegetable garden");
    }
  }
  assert.ok(PATH_WIDTH >= 2 * FIGURE_WIDTH);

  // Fountains: 2-3 of them, one in a park and the rest out in the city; solid octagonal basins.
  assert.ok(FOUNTAINS.length >= 2 && FOUNTAINS.length <= 3);
  assert.equal(FOUNTAINS.filter((f) => PARKS.some((p) => inPark(p.id, f.x, f.z))).length, 1, "exactly one fountain in a park");
  assert.ok(FOUNTAINS.some((f) => !PARKS.some((p) => inPark(p.id, f.x, f.z))), "no city fountain");
  assert.ok(FOUNTAIN_WALL > step, "basin wall can be stepped over");
  for (const b of fountainColliders) assert.ok(buildingAABBs.includes(b));
  for (const f of FOUNTAINS.filter((x) => x.shape === "guitar")) {
    // The guitar-shaped fountain: solid body, waist and neck, every box inside the outline.
    const g = guitarParts(f);
    const foot = fountainFootprint(f);
    for (const b of fountainBoxes(f)) assert.ok(inside(foot, b), `${f.id} collider pokes past the basin`);
    for (const [label, [x, z]] of [["lower body", g.lower.c], ["upper body", g.upper.c], ["neck", g.neck.from], ["neck end", g.neck.to], ["head", g.head.to]]) {
      assert.ok(solidAt(x, z, step), `${f.id} ${label} is not solid`);
    }
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const r = g.lower.r * 1.15 + 0.2;
      const [x, z] = [g.lower.c[0] + Math.cos(a) * r, g.lower.c[1] + Math.sin(a) * r];
      if (!(x > foot.minX && x < foot.maxX && z > foot.minZ && z < foot.maxZ)) assert.ok(!solidAt(x, z, step), `${f.id} has an invisible wall past its rim`);
    }
    for (const st of STAGES) assert.ok(!overlaps(st.box, foot));
  }
  for (const f of FOUNTAINS.filter((x) => x.shape !== "guitar")) {
    for (const b of fountainBoxes(f)) {
      assert.ok(b.minX >= f.x - f.radius - 1e-9 && b.maxX <= f.x + f.radius + 1e-9 && b.minZ >= f.z - f.radius - 1e-9 && b.maxZ <= f.z + f.radius + 1e-9, `${f.id} collider pokes past the basin`);
    }
    // Solid on every flat side, the diagonals and the centre; open just outside the rim.
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const r = k % 2 ? f.radius * 0.95 : f.radius - 0.05;
      assert.ok(solidAt(f.x + Math.cos(a) * r, f.z + Math.sin(a) * r, step), `${f.id} basin edge ${k} is not solid`);
      assert.ok(!solidAt(f.x + Math.cos(a) * (f.radius * 1.15 + 0.2), f.z + Math.sin(a) * (f.radius * 1.15 + 0.2), step), `${f.id} has an invisible wall past its rim`);
    }
    assert.ok(solidAt(f.x, f.z, f.height - 0.1), `${f.id} column is not solid`);
    for (const st of STAGES) assert.ok(!overlaps(st.box, fountainBoxes(f)[0]));
  }

  // Court: hoop pole and fence segments are solid colliders; the hoop is laid out for a shooting game.
  for (const b of courtColliders) {
    assert.ok(buildingAABBs.includes(b));
    assert.ok(b.height > step);
  }
  const { pole, rim, backboard, lines, key, threePoint, surface, fence, gap } = COURT;
  assert.ok(solidAt(pole.x, pole.z, step), "hoop pole is not solid");
  assert.ok(inside(BASKETBALL_COURT, surface) && inside(reservedSite("basketball-court").rect, surface), "court pad is off its site");
  assert.ok(inside(surface, lines) && inside(lines, key));
  assert.ok(pole.x > backboard.x && pole.x > lines.maxX, "pole is not behind the backboard and baseline");
  assert.ok(rim.x < backboard.x && rim.x - rim.radius > key.minX && rim.z > key.minZ && rim.z < key.maxZ, "rim is not over the key");
  assert.ok(Math.abs(rim.y - 3.05) < 1e-9 && rim.y > backboard.minY && rim.y < backboard.maxY);
  assert.ok(backboard.maxZ - backboard.minZ > 1.4 && backboard.normal[0] === -1 && COURT.facing[0] === -1);
  assert.ok(threePoint.cornerX > lines.minX && threePoint.cornerX < rim.x && rim.x - threePoint.radius > lines.minX, "three-point arc runs off the half court");
  assert.ok(Math.abs(Math.hypot(threePoint.cornerX - rim.x, threePoint.cornerDz) - threePoint.radius) < 1e-9, "corner lines do not meet the arc");
  assert.ok(COURT.center[0] > lines.minX && COURT.center[0] < lines.maxX && COURT.center[1] === rim.z);
  // Fence on two sides (street side and behind the hoop) with the walk-in gap on the street side.
  assert.equal(fence.segments.length, 3);
  assert.ok(gap.maxX - gap.minX >= 2 * FIGURE_WIDTH, "fence gap too narrow");
  for (let x = surface.minX + 0.25; x < pole.x; x += 0.25) {
    const inGap = x > gap.minX + 0.05 && x < gap.maxX - 0.05;
    assert.equal(solidAt(x, gap.z, step), !inGap, `fence at x=${x.toFixed(2)} ${inGap ? "blocks the gap" : "has a hole"}`);
  }
  for (let z = surface.minZ; z < surface.maxZ; z += 0.5) assert.ok(solidAt(fence.segments[2].minX + 0.05, z, step), `east fence has a hole at z=${z}`);
  assert.ok(!solidAt(rim.x, rim.z, step), "something solid under the rim");

  // Backstage: every piece solid, inside its block, matching its collider.
  for (const b of backstageColliders) assert.ok(buildingAABBs.includes(b));
  for (const p of BACKSTAGE_PIECES) {
    assert.ok(inside(BACKSTAGE, p), `${p.kind} at ${at(p)} is outside the backstage block`);
    assert.ok(p.height > step, `${p.kind} at ${at(p)} is not solid`);
    assert.ok(solidAt((p.minX + p.maxX) / 2, (p.minZ + p.maxZ) / 2, step), `${p.kind} at ${at(p)} has no collider`);
  }
  for (const kind of ["wall", "trailer", "generator", "sound-board", "lounge", "truss-tower", "cases", "work-light"]) {
    assert.ok(BACKSTAGE_PIECES.some((p) => p.kind === kind), `backstage has no ${kind}`);
  }
  // Scenery is never drawn as a building on the map.
  for (const b of SCENERY_COLLIDERS) assert.ok(buildingAABBs.includes(b));
});

test("both parks, the court (through its fence gap) and the backstage are reachable from the start", () => {
  const can = reachable();
  for (const p of PARKS) {
    const mine = PARK_PATH_SAMPLES.filter((s) => s.some(([x, z]) => inPark(p.id, x, z)));
    assert.ok(mine.length >= 2, `${p.id} has ${mine.length} paths`);
    for (const s of mine) for (const [x, z] of s.filter((_, i) => i % 4 === 0)) assert.ok(can(x, z), `${p.id} path at ${x.toFixed(1)},${z.toFixed(1)} unreachable`);
  }
  for (const f of FOUNTAINS) {
    const ring = (f.plaza ?? f.radius + 1.6) - 0.8;
    assert.ok([0, 1, 2, 3].some((k) => can(f.x + Math.cos(k * 1.57) * ring, f.z + Math.sin(k * 1.57) * ring)), `${f.id} cannot be walked up to`);
  }
  // Court: in through the fence gap, straight across open ground onto the court.
  const { gap, rim, freeThrow, surface } = COURT;
  const gx = (gap.minX + gap.maxX) / 2;
  for (let z = BLOCKS.find((k) => inside(k, surface)).minZ + 1; z <= surface.minZ + 2; z += 0.25) assert.ok(!solidAt(gx, z, step), `walk-in gap blocked at z=${z}`);
  assert.ok(can(gx, gap.z), "court fence gap unreachable");
  assert.ok(can(gx, gap.z + 1.5), "court unreachable through the gap");
  assert.ok(can(freeThrow.x, freeThrow.z), "free-throw line unreachable");
  assert.ok(can(rim.x - 1, rim.z), "under the hoop unreachable");
  // Backstage: in from the stages through the pass-through curtains and round the gear;
  // walled on the west, east and north.
  const bg = BACKSTAGE_GAP;
  for (let x = BACKSTAGE_CURTAIN.minX + 1; x < BACKSTAGE_CURTAIN.maxX - 1; x += 2) assert.ok(!solidAt(x, BACKSTAGE_CURTAIN.z, step), `backstage curtain at ${x.toFixed(1)} is solid`);
  assert.ok(can((bg.minX + bg.maxX) / 2, bg.z), "just inside the curtains unreachable");
  assert.ok(solidAt(BACKSTAGE.minX + 0.15, bg.z - 10, step) && solidAt(BACKSTAGE.maxX - 0.15, bg.z - 10, step) && solidAt(0, BACKSTAGE.minZ + 0.15, step), "backstage walls are not solid");
  for (const [x, z] of [[0, -72], [0, -84], [26, -80.5], [-31, -77], [-20, -82], [24, -74], [0, -64]]) assert.ok(can(x, z), `backstage spot ${x}, ${z} unreachable`);
});

test("backstage green rooms are walk-in trailers (no tent) and the sound board is walkable round", () => {
  const can = reachable();
  assert.ok(!BACKSTAGE_PIECES.some((p) => p.kind.startsWith("tent")), "the tent is still there");
  assert.ok(BACKSTAGE_TRAILERS.length >= 1);
  for (const t of BACKSTAGE_TRAILERS) {
    // A wide doorway in the front wall, a floor one low step up and a roof Dude stands under.
    assert.ok(t.door[1] - t.door[0] >= MIN_AISLE - 1e-9, "trailer door too narrow");
    assert.ok(t.floor <= OBSTACLE_STEP, "trailer floor is not one low step");
    const dx = (t.door[0] + t.door[1]) / 2;
    for (let x = t.door[0] + 0.1; x < t.door[1] - 0.1; x += 0.2) assert.ok(!solidAt(x, t.maxZ - t.wall / 2, step), `trailer doorway blocked at ${x.toFixed(1)}`);
    assert.ok(solidAt(t.door[0] - 0.5, t.maxZ - t.wall / 2, step) && solidAt(t.door[1] + 0.5, t.maxZ - t.wall / 2, step), "trailer front wall missing");
    assert.ok(can(dx, t.maxZ + 1.2), "trailer door unreachable");
    // Room inside to walk in and turn round, beside the couch, table and vanity.
    const free = { minX: Math.max(t.couch.maxX, t.table.maxX), maxX: Math.min(t.vanity.minX, t.maxX - t.wall) };
    if (t.vanity.minX < t.couch.minX) Object.assign(free, { minX: t.vanity.maxX, maxX: Math.min(t.couch.minX, t.table.minX) });
    assert.ok(free.maxX - free.minX >= 2 * FIGURE_WIDTH, `trailer interior only ${(free.maxX - free.minX).toFixed(2)} wide`);
    const ix = (free.minX + free.maxX) / 2;
    assert.ok(can(ix, (t.minZ + t.maxZ) / 2), "inside the trailer unreachable");
    assert.ok(can(dx, t.maxZ - 1), "just inside the trailer door unreachable");
    for (const f of [t.couch, t.table, t.vanity]) assert.ok(BACKSTAGE_FIXTURES.includes(f) && inAABBs(f));
    const roof = BACKSTAGE_FIXTURES.find((f) => f.minY != null && f.minX === t.minX && f.minZ === t.minZ);
    assert.ok(roof && roof.minY - t.floor > 1.74 + 0.3, "trailer roof too low to stand under");
  }
  // The engineer stands behind the console, facing the stage.
  assert.ok(BACKSTAGE_PIECES.some((p) => p.kind === "sound-board" && p.minX === SOUND_BOARD.minX));
  assert.ok(SOUND_BOARD.channels >= 8);
  assert.ok(can(0, SOUND_BOARD.minZ - 1), "behind the sound board unreachable");
  assert.ok(can(SOUND_BOARD.maxX + 1, (SOUND_BOARD.minZ + SOUND_BOARD.maxZ) / 2), "beside the sound board unreachable");
});

test("the backstage stays clear of the four stages and the central record plaza", () => {
  // It reaches into the back of the square right behind the stages (open south through
  // its curtains); only the side walls enter the square, the gear stays behind it.
  for (const b of [BACKSTAGE, ...BACKSTAGE_PIECES]) {
    if (b !== BACKSTAGE && b.kind !== "wall") assert.ok(!overlaps(b, CENTRAL_SQUARE), `backstage box at ${at(b)} is in the central square`);
    assert.ok(boxCircleDist(b, 0, 0) > RECORD_RING[1] + 10, `backstage box at ${at(b)} crowds the record plaza`);
    for (const st of STAGES) {
      assert.ok(!overlaps(b, st.box), `backstage box at ${at(b)} overlaps the ${st.id} stage`);
      assert.ok(boxGap(b, st.box) >= 2, `backstage box at ${at(b)} is not clearly separated from the ${st.id} stage`);
    }
  }
  for (const st of STAGES) assert.ok(BACKSTAGE.maxZ < st.box.minZ);
  // Closed on the west, east and north; the far-north street runs behind it.
  const walls = BACKSTAGE_PIECES.filter((p) => p.kind === "wall");
  assert.equal(walls.length, 3);
  assert.ok(walls.some((w) => w.minX === BACKSTAGE.minX && w.maxZ - w.minZ > 40));
  assert.ok(walls.some((w) => w.maxX === BACKSTAGE.maxX && w.maxZ - w.minZ > 40));
  assert.ok(walls.some((w) => w.minZ === BACKSTAGE.minZ && w.maxX - w.minX === BACKSTAGE.maxX - BACKSTAGE.minX));
  assert.ok(!walls.some((w) => w.maxZ === BACKSTAGE.maxZ && w.maxX - w.minX > 10), "the backstage south side is walled off");
  const far = streetRect(STREETS.find((s) => s.id === "far-north-street"));
  assert.ok(Math.abs(far.maxZ + WALK - BACKSTAGE.minZ) < 1e-6 && far.minX < BACKSTAGE.minX && far.maxX > BACKSTAGE.maxX);
});
