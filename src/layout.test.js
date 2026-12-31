import test from "node:test";
import assert from "node:assert/strict";
import { buildingAABBs, cameraAABBs, groundHeightAt, spaceExtents, spaceInteriors, STAGES, VINYL_RADIUS } from "./world/city.js";
import {
  CITY_EDGE,
  PERIMETER_OUTER,
  GROUND_RADIUS,
  SKY_RADIUS,
  STAR_RADIUS,
  FOG_DENSITY,
  DISTANT_BLOCKS,
  DISTANT_MAX,
  PERIMETER_BLOCKS,
  streetBands,
  lampSpots,
  PARK,
  MARKET,
  POOL,
  PARK_TREES,
  districtColliders,
} from "./world/cityLayout.js";
import { builtSpaces, cameraConfig, playerConfig, originMonument, realms } from "./config.js";
import { placeAt } from "./places.js";

const ROAD = 6.5; // avenue + sidewalk half width
const RING_OUTER = 22.6;
const AVENUES = [
  { minX: 21, maxX: 104, minZ: -ROAD, maxZ: ROAD },
  { minX: -70, maxX: -21, minZ: -ROAD, maxZ: ROAD },
  { minX: -ROAD, maxX: ROAD, minZ: 21, maxZ: 104 },
  { minX: -ROAD, maxX: ROAD, minZ: -38, maxZ: -21 },
];

const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const boxCircleDist = (b, x, z) => Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));
const solidAt = (x, z, minHeight) => buildingAABBs.some((b) => b.height > minHeight && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);

test("every building sits clear of the stages, record, avenues, streets and each other", () => {
  const entries = Object.entries(spaceExtents).flatMap(([slug, boxes]) => boxes.map((b) => [slug, b]));
  for (const [slug, b] of entries) {
    for (const st of STAGES) assert.ok(!overlaps(b, st.box), `${slug} overlaps the ${st.id} stage`);
    for (const av of AVENUES) assert.ok(!overlaps(b, av), `${slug} overlaps an avenue`);
    for (const band of streetBands) assert.ok(!overlaps(b, band), `${slug} overlaps a street`);
    assert.ok(boxCircleDist(b, 0, 0) > RING_OUTER + 20, `${slug} is too close to the record`);
    assert.ok(!overlaps(b, PARK) && !overlaps(b, MARKET), `${slug} overlaps the south district`);
    for (const [other, ob] of entries) if (other !== slug) assert.ok(!overlaps(b, ob), `${slug} overlaps ${other}`);
  }
});

test("towers and district props keep the streets, park and market square open", () => {
  const props = districtColliders;
  for (const b of buildingAABBs) {
    if (props.includes(b) || b.height < 2) continue;
    for (const band of streetBands) assert.ok(!overlaps(b, band), `building at ${b.minX.toFixed(1)},${b.minZ.toFixed(1)} sits on a street`);
  }
  for (const [x, z] of lampSpots(Object.values(spaceExtents).flat())) {
    assert.ok(!solidAt(x, z, 0), `lamp at ${x},${z} inside a building`);
  }
  for (const [x, z] of PARK_TREES) assert.ok(x > PARK.minX && x < PARK.maxX && z > PARK.minZ && z < PARK.maxZ);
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
    const out = [s.entrance[0] - s.center[0], s.entrance[1] - s.center[1]];
    const toPlaza = [-s.center[0], -s.center[1]];
    const cos = (out[0] * toPlaza[0] + out[1] * toPlaza[1]) / (Math.hypot(...out) * Math.hypot(...toPlaza));
    assert.ok(cos < 0.2, `${s.slug} doorway faces the plaza (cos ${cos.toFixed(2)})`);
  }
});

test("roof zones cover each space's spawn and exclude its entrance", () => {
  for (const s of builtSpaces) {
    const z = spaceInteriors[s.slug];
    const inside = (x, y) => x > z.minX && x < z.maxX && y > z.minZ && y < z.maxZ;
    assert.ok(inside(...s.spawn), `${s.slug} spawn outside its roof zone`);
    assert.ok(!inside(...s.entrance), `${s.slug} entrance inside its roof zone`);
  }
});

// Walks the city the way the rig does: step limits from groundHeightAt, slide collision
// against buildingAABBs, radial player bound. Breadth-first over a 0.5 grid, run once.
let walked = null;
function reachable() {
  walked ??= walk();
  return walked;
}

function walk() {
  const STEP = 0.5;
  const N = Math.ceil((cameraConfig.bounds * 2) / STEP) + 1;
  const off = cameraConfig.bounds;
  const radius = playerConfig.radius * playerConfig.scale * 0.7;
  const buckets = new Map();
  for (const b of buildingAABBs) {
    for (let i = Math.floor((b.minX - radius) / 4); i <= Math.floor((b.maxX + radius) / 4); i++) {
      for (let j = Math.floor((b.minZ - radius) / 4); j <= Math.floor((b.maxZ + radius) / 4); j++) {
        const k = `${i},${j}`;
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(b);
      }
    }
  }
  const blocked = (x, z, y) => {
    const list = buckets.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? [];
    return list.some((b) => b.height > y + playerConfig.stepHeight && boxCircleDist(b, x, z) < radius - 0.05);
  };
  const seen = new Map();
  const levels = new Map();
  const key = (i, j, y) => `${i},${j},${Math.round(y * 2)}`;
  const toIdx = (v) => Math.round((v + off) / STEP);
  const [sx, sz] = playerConfig.start;
  const start = [toIdx(sx), toIdx(sz), groundHeightAt(sx, sz)];
  const queue = [start];
  let head = 0;
  let farthestEdge = 0;
  let farthestRadius = 0;
  seen.set(key(...start), start[2]);
  while (head < queue.length) {
    const [i, j, y] = queue[head++];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const x = ni * STEP - off;
      const z = nj * STEP - off;
      if (Math.hypot(x, z) > cameraConfig.bounds) continue;
      const g = groundHeightAt(x, z, y);
      if (Math.abs(g - y) > playerConfig.stepHeight) continue;
      if (blocked(x, z, g)) continue;
      const k = key(ni, nj, g);
      if (seen.has(k)) continue;
      seen.set(k, g);
      const ck = `${ni},${nj}`;
      if (!levels.has(ck)) levels.set(ck, []);
      levels.get(ck).push(g);
      queue.push([ni, nj, g]);
      farthestEdge = Math.max(farthestEdge, Math.abs(x), Math.abs(z));
      farthestRadius = Math.max(farthestRadius, Math.hypot(x, z));
    }
  }
  const can = (x, z, minY = -Infinity) => {
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        if ((levels.get(`${toIdx(x) + di},${toIdx(z) + dj}`) ?? []).some((y) => y >= minY)) return true;
      }
    }
    return false;
  };
  can.farthestEdge = farthestEdge;
  can.farthestRadius = farthestRadius;
  return can;
}

test("every space is reachable on foot from the start, through its doorway", () => {
  const can = reachable();
  for (const s of builtSpaces) {
    assert.ok(can(...s.entrance), `${s.slug} entrance unreachable`);
    assert.ok(can(...s.spawn), `${s.slug} spawn unreachable`);
    assert.equal(placeAt(...s.entrance, builtSpaces), null, `${s.slug} entrance should be outside the space`);
  }
  for (const st of STAGES) assert.ok(can(...st.position, 0.5), `${st.id} stage unreachable`);
  assert.ok(can(...originMonument.position, 3.5), "origin cube on the rooftop deck unreachable");
  assert.ok(can(...realms.origin.returnTo.spawn, 3.5), "origin return spot unreachable");
  assert.ok(Math.hypot(...realms.hidden.returnTo.spawn) < VINYL_RADIUS);
});

test("the south of the city is walkable streets, park and market square, not harbor", () => {
  const can = reachable();
  const spots = {
    "south avenue past the old seawall": [0, 40],
    "south avenue": [0, 80],
    "park street": [-80, 44],
    "park path": [-24, 80],
    "park lawn": [-39, 68.5],
    "market square": [30, 66],
    "spire plinth": [30, 73.6],
    "south ring road": [0, 108],
    "east ring road": [108, 0],
    "north ring road": [0, -108],
    "west ring road": [-108, 30],
    "ring road corner": [-108, -108],
  };
  for (const [name, [x, z]] of Object.entries(spots)) assert.ok(can(x, z), `${name} (${x}, ${z}) unreachable`);
  // The pool is water behind a railing: solid, not walkable.
  const pool = [(POOL.minX + POOL.maxX) / 2, (POOL.minZ + POOL.maxZ) / 2];
  assert.ok(!can(...pool), "walked into the pool");
  assert.ok(solidAt(...pool, playerConfig.stepHeight), "pool railing is not solid");
  assert.equal(groundHeightAt(30, 76), 0.6);
  // No long thin seawall collider remains.
  assert.ok(!buildingAABBs.some((b) => b.maxX - b.minX > 150 && b.maxZ - b.minZ < 2), "seawall still present");
});

test("walking always ends at real buildings, never an invisible line", () => {
  const can = reachable();
  // The radial bound is a safety net the player can never reach.
  assert.ok(can.farthestRadius < cameraConfig.bounds - 2, `reached the radial bound (${can.farthestRadius.toFixed(1)})`);
  assert.ok(can.farthestEdge <= CITY_EDGE + 0.5, `walked past the perimeter (${can.farthestEdge.toFixed(1)})`);
  assert.ok(Math.hypot(CITY_EDGE, CITY_EDGE) < cameraConfig.bounds - 2);
  // The perimeter blocks form a closed, gapless, tall ring all the way round.
  const ring = CITY_EDGE + 2;
  for (let t = -ring; t <= ring; t += 0.5) {
    for (const [x, z] of [[t, ring], [t, -ring], [ring, t], [-ring, t]]) {
      assert.ok(solidAt(x, z, 10), `gap in the perimeter at ${x}, ${z}`);
    }
  }
  for (const p of PERIMETER_BLOCKS) assert.ok(Math.max(Math.abs(p.x) - p.w / 2, Math.abs(p.z) - p.d / 2) >= CITY_EDGE - 1e-9);
});

test("distant skyline and ground fade into fog with no visible edge", () => {
  for (const b of DISTANT_BLOCKS) {
    assert.ok(Math.max(Math.abs(b.x) - b.w / 2, Math.abs(b.z) - b.d / 2) > PERIMETER_OUTER, "distant block inside the city");
    assert.ok(Math.hypot(b.x, b.z) <= DISTANT_MAX);
  }
  assert.ok(DISTANT_BLOCKS.length > 500 && DISTANT_BLOCKS.length < 4000, `${DISTANT_BLOCKS.length} distant blocks`);
  // Farthest the orbit camera gets from the origin: a corner of the walkable city plus
  // the wide-view distance (portrait stretches it by 1.18).
  const camReach = Math.hypot(CITY_EDGE, CITY_EDGE) + cameraConfig.maxDistance * 1.18;
  const fogAt = (d) => 1 - Math.exp(-((FOG_DENSITY * d) ** 2));
  assert.ok(fogAt(GROUND_RADIUS - camReach) > 0.9999, "ground rim not fully fogged");
  assert.ok(fogAt(DISTANT_MAX + 50) > 0.97, "distant skyline does not fade out");
  assert.ok(SKY_RADIUS < cameraConfig.far && STAR_RADIUS < SKY_RADIUS);
  assert.ok(STAR_RADIUS > DISTANT_MAX + camReach, "stars could sit in front of distant buildings");
  // Camera clamps against the distant blocks it can reach.
  assert.ok(cameraAABBs.length > buildingAABBs.length);
});

test("building walls are solid apart from the doorway", () => {
  // Straight lines from each spawn outward in the four axis directions: only the one
  // through the doorway (toward the entrance) may leave the building without a wall hit.
  for (const s of builtSpaces) {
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
