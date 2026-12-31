import { test } from "node:test";
import assert from "node:assert/strict";
import { spaces, stages, playerConfig, vinylPortal, turntable } from "./config.js";
import { placeAt } from "./places.js";
import { buildingAABBs, groundHeightAt } from "./world/city.js";
import { BLOCKS, COURT, FOUNTAINS, PADDLE_ROUTE, PARKS, RESERVED_SITES, SCENERY_COLLIDERS, STREETS, CITY_EDGE, streetRect } from "./world/cityLayout.js";
import * as mapData from "./mapData.js";
import { mapTargets, currentTargetId, mapPercent, facingDegrees, towerFootprints, MAP_RADIUS, MAP_STREETS, MAP_BLOCKS, MAP_PARKS, MAP_RESERVED, MAP_WATER, MAP_FOUNTAINS, MAP_COURT } from "./mapData.js";

const rectOnly = ({ minX, maxX, minZ, maxZ }) => ({ minX, maxX, minZ, maxZ });

test("the map draws streets, blocks and parks straight from the city layout", () => {
  assert.deepEqual(MAP_STREETS, STREETS.map((s) => streetRect(s)));
  assert.deepEqual(MAP_BLOCKS.map(rectOnly), BLOCKS.map(rectOnly));
  assert.deepEqual(MAP_BLOCKS.map((b) => b.id), BLOCKS.map((b) => b.id));
  assert.deepEqual(MAP_PARKS.map(rectOnly), PARKS.map(rectOnly));
  for (const r of MAP_RESERVED) assert.deepEqual(rectOnly(r), rectOnly(RESERVED_SITES.find((s) => s.id === r.id).rect));
  // The waterways show on the map: their corridors as reserved ground, their water as water.
  for (const id of ["greenbelt", "creek", "river-walk"]) assert.ok(MAP_RESERVED.some((r) => r.id === id), `${id} missing from the map`);
  assert.deepEqual(MAP_WATER, PADDLE_ROUTE.map(rectOnly));
  for (const w of MAP_WATER) assert.ok(Math.hypot(Math.max(w.minX, 0, -w.maxX), Math.max(w.minZ, 0, -w.maxZ)) < MAP_RADIUS, "water off the map");
  // The old harbor water rectangle and hand-drawn road arms are gone.
  assert.equal(mapData.WATER_START_Z, undefined);
  assert.equal(mapData.ROAD_ARMS, undefined);
  // Every block shows on the round map (corner blocks at least in part) and every space sits inside it.
  const nearest = (b) => Math.hypot(Math.max(b.minX, 0, -b.maxX), Math.max(b.minZ, 0, -b.maxZ));
  for (const b of MAP_BLOCKS) assert.ok(nearest(b) < MAP_RADIUS - 10, `${b.id} off the map`);
  for (const s of spaces) assert.ok(Math.hypot(...s.center) < MAP_RADIUS - 10, `${s.slug} off the map`);
  assert.ok(MAP_RADIUS > CITY_EDGE - 7 - 1e-9);
});

test("the map shows every fountain, the court, and keeps scenery off the building footprints", () => {
  assert.deepEqual(MAP_FOUNTAINS.map((f) => [f.id, f.x, f.z, f.radius]), FOUNTAINS.map((f) => [f.id, f.x, f.z, f.radius]));
  assert.ok(MAP_FOUNTAINS.length >= 2);
  for (const f of MAP_FOUNTAINS) assert.ok(Math.hypot(f.x, f.z) < MAP_RADIUS - 10, `${f.id} off the map`);
  assert.ok(MAP_FOUNTAINS.some((f) => f.plaza), "the park fountain's plaza is not on the map");
  assert.deepEqual(rectOnly(MAP_COURT), rectOnly(COURT.surface));
  // One public park in the town square's front row (the old east park is the music store's lot now).
  assert.ok(MAP_PARKS.length === 1 && MAP_PARKS.some((p) => p.id === "park-west"));
  const towers = towerFootprints(buildingAABBs.filter((b) => !SCENERY_COLLIDERS.has(b)), []);
  for (const b of SCENERY_COLLIDERS) assert.ok(!towers.includes(b));
});

test("the map lists the record, the backstage, court and park, the four stages and the 17 built spaces once", () => {
  assert.equal(spaces.length, 18);
  assert.equal(stages.length, 4);
  assert.equal(mapTargets.length, 4 + stages.length + spaces.length);
  assert.deepEqual(mapTargets.filter((t) => t.kind === "landmark").map((t) => t.id).sort(), ["backstage", "basketball-court", "park"]);
  assert.equal(mapTargets.filter((t) => t.kind === "stage").length, 4);
  assert.equal(mapTargets.filter((t) => t.kind === "record").length, 1);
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
    const [x, z] = t.land;
    const y = groundHeightAt(x, z, t.landLevel + 1);
    assert.equal(placeAt(x, z, spaces, y), space.slug);
    const floor = y + playerConfig.stepHeight;
    assert.ok(!buildingAABBs.some((b) => b.height > floor && x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3), `${t.id} lands in something solid`);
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
    // A clear spot: not inside any building, tree, bench or prop.
    assert.ok(!buildingAABBs.some((b) => b.height > 1 && x > b.minX - 0.5 && x < b.maxX + 0.5 && z > b.minZ - 0.5 && z < b.maxZ + 0.5), `${t.id} lands in something solid`);
  }
  assert.deepEqual(mapTargets[0].land, playerConfig.start);
});

test("currentTargetId finds spaces, stages and the record", () => {
  assert.equal(currentTargetId(0, 0, "music-store"), "music-store");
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

import { resolveMapLabels } from "./mapData.js";
test("Phase 15b: resolveMapLabels prevents visible overlaps and reveals more labels when zoomed in", () => {
  const z1 = resolveMapLabels(mapTargets, { zoom: 1 });
  const z2 = resolveMapLabels(mapTargets, { zoom: 2.4 });
  assert.equal(Object.keys(z1).length, mapTargets.length, "every target stays in map layout");
  const boxes = Object.values(z1).filter((l) => !l.hidden && l.box).map((l) => l.box);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const overlap = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
      assert.equal(overlap, false, "visible map labels must not overlap");
    }
  }
  const vis1 = Object.values(z1).filter((l) => !l.hidden).length;
  const vis2 = Object.values(z2).filter((l) => !l.hidden).length;
  assert.ok(vis2 >= vis1, "zooming in should reveal at least as many labels");
});


test("Round 4 Phase 13: full map has zero label-label and zero label-dot overlaps at phone, tablet and desktop widths", () => {
  const hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  for (const [label, mapPx] of [["phone-390x844", 326], ["tablet-768x1024", 520], ["desktop-1440x900", 620]]) {
    const layout = resolveMapLabels(mapTargets, { zoom: 1, mapPx });
    const visible = Object.entries(layout).filter(([, v]) => !v.hidden && v.box);
    assert.ok(visible.length >= 6, `${label}: expected visible labels`);
    // Check label-vs-label overlaps
    for (let i = 0; i < visible.length; i++) {
      for (let j = i + 1; j < visible.length; j++) {
        assert.equal(hits(visible[i][1].box, visible[j][1].box), false, `${label}: label overlap between ${visible[i][0]} and ${visible[j][0]}`);
      }
    }
    // Check label-vs-dot overlaps
    const dotR = Math.max(1.15, (6.5 / mapPx) * 100);
    for (const [id, v] of visible) {
      for (const t of mapTargets) {
        const [lx, ly] = mapPercent(t.at[0], t.at[1]);
        const dotBox = { x0: lx - dotR, x1: lx + dotR, y0: ly - dotR, y1: ly + dotR };
        assert.equal(hits(v.box, dotBox), false, `${label}: label ${id} overlaps dot ${t.id}`);
      }
    }
  }
});
