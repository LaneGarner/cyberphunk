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

