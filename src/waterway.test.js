import test from "node:test";
import assert from "node:assert/strict";
import {
  createRideController,
  isInPaddleWater,
  clampToPaddleWater,
  paddleDismountPoint,
  WATER_DOCKS,
} from "./world/rides.js";
import { spaces, builtSpaces } from "./config.js";
import { parsePlace, placeAt } from "./places.js";
import { mapTargets } from "./mapData.js";

const EXPECTED_17_SPACES = [
  "rooftop",
  "pizzeria",
  "record-shop",
  "underground-club",
  "elevated-train-platform",
  "pier-lighthouse",
  "music-store",
  "coffee-shop",
  "gym",
  "library",
  "juice-bar",
  "farmers-market",
  "vegetable-garden",
  "rooftop-pool",
  "the-boardwalk",
  "greenbelt",
  "recording-studio",
  "hall",
];

test("exactly 17 spaces exist, each with deep link and map target", () => {
  assert.deepEqual(builtSpaces.map((s) => s.slug), EXPECTED_17_SPACES);
  assert.equal(spaces.length, 18);
  for (const slug of ["the-boardwalk", "greenbelt"]) {
    assert.deepEqual(parsePlace(`?place=${slug}`, spaces), { realm: "city", place: slug, built: true });
    assert.ok(mapTargets.some((t) => t.id === slug), `map missing ${slug}`);
  }
});

test("paddleboard mounts at River Walk dock, travels up the west creek to Greenbelt, and respects dismount limits", () => {
  const rides = createRideController();
  const rwDock = WATER_DOCKS[0];

  assert.equal(rides.promptAt(rwDock.bank[0], rwDock.bank[1]), "ride paddleboard");
  const mounted = rides.toggle(rwDock.bank[0], rwDock.bank[1], 0);
  assert.equal(mounted.action, "mount");
  assert.equal(mounted.kind, "paddleboard");
  assert.ok(isInPaddleWater(...mounted.pos));

  for (const [x, z] of [[-100, 145], [-149, 145], [-149, 100], [-149, 0], [-149, -80], [-136, 120], [-136, 60], [-128, 91]]) {
    assert.ok(isInPaddleWater(x, z, 0.5), `water gap at ${x},${z}`);
  }
  assert.equal(placeAt(-60, 133, spaces), "the-boardwalk");
  assert.equal(placeAt(-110, 70, spaces), "greenbelt");

  const [cx, cz] = clampToPaddleWater(-100, 90, 0.7);
  assert.ok(isInPaddleWater(cx, cz, 0.69));

  assert.equal(paddleDismountPoint(-76, 123), null);
  assert.equal(rides.toggle(-76, 123, 0), null);
  assert.equal(rides.activeKind, "paddleboard");
  assert.equal(paddleDismountPoint(-150, -60), null);

  const gbDock = WATER_DOCKS.find((d) => d.id === "gb-dock");
  assert.equal(rides.promptAt(...gbDock.water), "dismount paddleboard");
  const dismounted = rides.toggle(gbDock.water[0], gbDock.water[1], 0);
  assert.equal(dismounted.action, "dismount");
  assert.deepEqual(dismounted.pos, gbDock.bank);
  assert.equal(rides.activeKind, null);
});


test("river and creek currents: creek runs into the river a little faster; the wide river flows slower", async () => {
  const { currentAt, WATER_CURRENTS } = await import("./world/waterway.js");
  const { CREEK, RIVER_WEST, RIVER_SOUTH, GREENBELT_POOL } = await import("./world/cityLayout.js");
  const mid = (r) => [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2];
  const creek = currentAt(...mid(CREEK));
  assert.ok(creek.vz > 0 && Math.abs(creek.vx) < 1e-9, "creek flows south toward the river");
  const westRiver = currentAt((RIVER_WEST.minX + RIVER_WEST.maxX) / 2, 0);
  assert.ok(westRiver.vz > 0 && Math.abs(westRiver.vx) < 1e-9, "west river flows south");
  const southRiver = currentAt(0, (RIVER_SOUTH.minZ + RIVER_SOUTH.maxZ) / 2);
  assert.ok(southRiver.vx > 0 && Math.abs(southRiver.vz) < 1e-9, "south river flows east");
  const corner = currentAt(RIVER_WEST.minX + 3, RIVER_SOUTH.maxZ - 3);
  assert.ok(corner.vx > 0 && corner.vz > 0, "turns the south-west corner");
  const pool = currentAt(...mid(GREENBELT_POOL));
  assert.ok(pool.vx < 0, "the swimming hole drains into the creek");
  assert.ok(WATER_CURRENTS.creek > WATER_CURRENTS.river, "creek slightly faster");
  assert.ok(Math.hypot(creek.vx, creek.vz) > Math.hypot(southRiver.vx, southRiver.vz));
  assert.ok(RIVER_SOUTH.maxZ - RIVER_SOUTH.minZ > CREEK.maxX - CREEK.minX, "river wider than the creek");
  assert.deepEqual({ ...currentAt(0, 0) }, { vx: 0, vz: 0 }, "no current on land");
});

test("swimming drifts downstream in the river and creek, easy to swim against; still water stays still", async () => {
  const { swimDrift, waterAt, WATER_VOLUMES, SWIM_SPEED_FACTOR } = await import("./world/swim.js");
  const { WATER_CURRENTS, RIVER_END_MARGIN } = await import("./world/waterway.js");
  const { CREEK, RIVER_SOUTH, RIVER_WEST } = await import("./world/cityLayout.js");
  const { playerConfig } = await import("./config.js");
  const swimIn = (x, z, seconds) => {
    let p = [x, z];
    for (let i = 0; i < seconds * 60; i++) p = swimDrift(waterAt(p[0], 0.03 - 0.5, p[1]), p[0], p[1], 1 / 60);
    return p;
  };
  const rz = (RIVER_SOUTH.minZ + RIVER_SOUTH.maxZ) / 2;
  const [rx1, rz1] = swimIn(-60, rz, 4);
  assert.ok(rx1 > -60 + 1 && Math.abs(rz1 - rz) < 1e-9, "south river carries a swimmer east");
  const wx = (RIVER_WEST.minX + RIVER_WEST.maxX) / 2;
  const [wx1, wz1] = swimIn(wx, -60, 4);
  assert.ok(wz1 > -60 + 1 && Math.abs(wx1 - wx) < 1e-9, "west river carries a swimmer south");
  const cx = (CREEK.minX + CREEK.maxX) / 2;
  const [, cz1] = swimIn(cx, 70, 2);
  assert.ok(cz1 > 70 + 1.5, "creek carries a swimmer downstream");

  // Gentle: swimming speed is several times the strongest current.
  assert.ok(playerConfig.walkSpeed * SWIM_SPEED_FACTOR > WATER_CURRENTS.creek * 3);

  // Never carried out of the city: drift fades and stops short of the river's end.
  const [ex] = swimIn(RIVER_SOUTH.maxX - 20, rz, 600);
  assert.ok(ex <= RIVER_SOUTH.maxX - RIVER_END_MARGIN + 1e-9, `held inside at ${ex}`);

  for (const id of ["rooftop-pool", "ocean"]) {
    const vol = WATER_VOLUMES.find((v) => v.id === id);
    const x = (vol.minX + vol.maxX) / 2;
    const z = (vol.minZ + vol.maxZ) / 2;
    assert.deepEqual(swimDrift(vol, x, z, 1), [x, z], `${id} has no current`);
  }
  assert.deepEqual(swimDrift(null, 1, 2, 1), [1, 2]);
});

test("paddleboards drift downstream with the current and stay on the water", async () => {
  const { paddleDrift, RIDE_SPECS: SPECS } = await import("./world/rides.js");
  const { CREEK, RIVER_SOUTH } = await import("./world/cityLayout.js");
  const { RIVER_END_MARGIN } = await import("./world/waterway.js");
  let p = [-100, (RIVER_SOUTH.minZ + RIVER_SOUTH.maxZ) / 2];
  for (let i = 0; i < 300; i++) p = paddleDrift(p[0], p[1], 1 / 60);
  assert.ok(p[0] > -100 + 2, "river carries the board east");
  assert.ok(isInPaddleWater(p[0], p[1]));
  let c = [(CREEK.minX + CREEK.maxX) / 2, 60];
  for (let i = 0; i < 120; i++) c = paddleDrift(c[0], c[1], 1 / 60);
  assert.ok(c[1] > 61, "creek carries the board downstream");
  assert.ok(isInPaddleWater(c[0], c[1]));
  assert.ok(SPECS.paddleboard.speeds[0] > 5, "easy to paddle against");
  let e = [RIVER_SOUTH.maxX - 10, (RIVER_SOUTH.minZ + RIVER_SOUTH.maxZ) / 2];
  for (let i = 0; i < 60 * 600; i++) e = paddleDrift(e[0], e[1], 1 / 60);
  assert.ok(e[0] <= RIVER_SOUTH.maxX - RIVER_END_MARGIN + 1e-9, "never carried out of the city");

  const fs = await import("node:fs");
  const rig = fs.readFileSync(new URL("./world/rig.js", import.meta.url), "utf8");
  assert.match(rig, /paddleDrift\(p\.x, p\.z, dt\)/);
  assert.match(rig, /swimDrift\(wVol, p\.x, p\.z, dt\)/);
  const shader = fs.readFileSync(new URL("./world/waterShader.js", import.meta.url), "utf8");
  assert.match(shader, /float flowT = uTime \* \(1\.0 - uReducedMotion\) \* uFlowSpeed;/, "flow holds still under reduced motion");
  assert.match(shader, /Foam streaks drifting downstream/);
  const ww = fs.readFileSync(new URL("./world/waterway.js", import.meta.url), "utf8");
  assert.match(ww, /createWaterMaterial\("river", sharedWaterUniforms, \{ flow: WATER_FLOW\.river \}\)/);
  assert.match(ww, /createWaterMaterial\("creek", sharedWaterUniforms, \{ flow: WATER_FLOW\.creek \}\)/);
});
