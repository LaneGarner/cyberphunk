import { test } from "node:test";
import assert from "node:assert/strict";
import { spaces, stages, playerConfig, vinylPortal, turntable } from "./config.js";
import { placeAt } from "./places.js";
import { mapTargets, currentTargetId, mapPercent, facingDegrees, towerFootprints, MAP_RADIUS } from "./mapData.js";

test("the map lists the record, all four stages and all nine spaces once", () => {
  assert.equal(mapTargets.length, 1 + stages.length + spaces.length);
  assert.equal(new Set(mapTargets.map((t) => t.id)).size, mapTargets.length);
  assert.equal(mapTargets[0].id, "record");
  assert.deepEqual(
    mapTargets.filter((t) => t.kind === "space").map((t) => t.id).sort(),
    spaces.map((s) => s.slug).sort(),
  );
});

test("space jumps land on the deep-link spawn and inside the space", () => {
  for (const t of mapTargets.filter((x) => x.kind === "space")) {
    const space = spaces.find((s) => s.slug === t.id);
    assert.deepEqual(t.land, space.spawn);
    assert.equal(t.place, space.slug);
    assert.equal(t.memoryKey, space.slug);
    assert.equal(placeAt(t.land[0], t.land[1], spaces), space.slug);
  }
});

test("stage and record jumps land on the street, clear of the portal and power switch", () => {
  for (const t of mapTargets.filter((x) => x.kind !== "space")) {
    const [x, z] = t.land;
    assert.equal(t.place, null);
    assert.equal(t.memoryKey, "city");
    assert.equal(placeAt(x, z, spaces), null);
    assert.ok(Math.hypot(x, z) > vinylPortal.triggerRadius + 1, `${t.id} too close to the portal`);
    const [sx, sz] = turntable.switchPosition;
    assert.ok(Math.hypot(x - sx, z - sz) > turntable.rearmDistance, `${t.id} on the power switch`);
    if (t.kind === "stage") {
      const b = t.box;
      assert.ok(x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ, `${t.id} lands off its stage`);
    }
  }
  assert.deepEqual(mapTargets[0].land, playerConfig.start);
});

test("currentTargetId finds spaces, stages and the record", () => {
  assert.equal(currentTargetId(0, 0, "pawn-shop"), "pawn-shop");
  assert.equal(currentTargetId(stages[0].position[0], stages[0].position[1], null), `stage-${stages[0].id}`);
  assert.equal(currentTargetId(0, 5, null), "record");
  assert.equal(currentTargetId(0, 95, null), null);
});

test("map helpers", () => {
  assert.deepEqual(mapPercent(-MAP_RADIUS, -MAP_RADIUS), [0, 0]);
  assert.deepEqual(mapPercent(0, 0), [50, 50]);
  assert.equal(facingDegrees(0), -0);
  assert.equal(Math.round(facingDegrees(Math.PI / 2)), -90);
  const inSpace = { minX: 0, maxX: 10, minZ: 0, maxZ: 10 };
  const kept = towerFootprints(
    [
      { minX: 40, maxX: 46, minZ: 40, maxZ: 46 },
      { minX: 2, maxX: 8, minZ: 2, maxZ: 8 },
      { minX: -100, maxX: 100, minZ: 35, maxZ: 37 },
      { minX: 20, maxX: 21, minZ: 20, maxZ: 21 },
    ],
    [inSpace],
  );
  assert.equal(kept.length, 1);
});
