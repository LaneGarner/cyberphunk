import test from "node:test";
import assert from "node:assert/strict";
import {
  POOL_ROOF_Y,
  POOL_SPAWN,
  POOL_ENTRANCE,
  POOL_WATER,
  GROUND_ELEVATOR_ZONE,
  ROOF_ELEVATOR_ZONE,
  ELEVATOR_FADE_HALF,
  ELEVATOR_COOLDOWN,
  ROOFTOP_POOL_COLLIDERS,
  rooftopPoolGround,
  createElevatorController,
} from "./world/rooftopPool.js";
import { resolveCircle } from "./world/collision.js";
import { parsePlace, placeAt } from "./places.js";
import { spaces, playerConfig } from "./config.js";
import { placeStartView } from "./world/placeView.js";
import { mapTargets } from "./mapData.js";

test("rooftop-pool deep link and map target land on the roof", () => {
  assert.deepEqual(parsePlace("?place=rooftop-pool", spaces), { realm: "city", place: "rooftop-pool", built: true });
  assert.ok(mapTargets.some((t) => t.id === "rooftop-pool"));
  const s = spaces.find((x) => x.slug === "rooftop-pool");
  assert.equal(placeAt(...s.spawn, spaces), "rooftop-pool");
  assert.equal(rooftopPoolGround(...s.spawn, Infinity), POOL_ROOF_Y);
  const view = placeStartView("rooftop-pool");
  assert.ok(view.dist > 0 && view.pitch > 0);
});

test("elevator rides up from ground lobby to roof and down from roof to street with cooldown", () => {
  const elev = createElevatorController();
  const gx = (GROUND_ELEVATOR_ZONE.minX + GROUND_ELEVATOR_ZONE.maxX) / 2;
  const gz = (GROUND_ELEVATOR_ZONE.minZ + GROUND_ELEVATOR_ZONE.maxZ) / 2;
  assert.equal(elev.step(gx, 0, gz, 0.016), null);
  assert.equal(elev.state, "fadeOut");
  const up = elev.step(gx, 0, gz, ELEVATOR_FADE_HALF + 0.01);
  assert.deepEqual(up, { teleport: [POOL_SPAWN[0], POOL_SPAWN[1], POOL_ROOF_Y], direction: "up" });
  assert.ok(elev.cooldown >= ELEVATOR_COOLDOWN - 0.01);

  elev.step(POOL_SPAWN[0], POOL_ROOF_Y, POOL_SPAWN[1], ELEVATOR_FADE_HALF + 0.01);
  assert.equal(elev.state, "idle");
  const rx = (ROOF_ELEVATOR_ZONE.minX + ROOF_ELEVATOR_ZONE.maxX) / 2;
  const rz = (ROOF_ELEVATOR_ZONE.minZ + ROOF_ELEVATOR_ZONE.maxZ) / 2;
  assert.equal(elev.step(rx, POOL_ROOF_Y, rz, 0.1), null);
  assert.equal(elev.state, "idle");

  elev.step(POOL_SPAWN[0], POOL_ROOF_Y, POOL_SPAWN[1], ELEVATOR_COOLDOWN);
  assert.equal(elev.step(rx, POOL_ROOF_Y, rz, 0.016), null);
  assert.equal(elev.state, "fadeOut");
  const down = elev.step(rx, POOL_ROOF_Y, rz, ELEVATOR_FADE_HALF + 0.01);
  assert.deepEqual(down, { teleport: [POOL_ENTRANCE[0], POOL_ENTRANCE[1], 0], direction: "down" });
  assert.equal(placeAt(...POOL_ENTRANCE, spaces), null);
});

test("deep water boundary keeps the figure out of the pool on the roof, while ground lobby stays clear", () => {
  const p = { x: (POOL_WATER.minX + POOL_WATER.maxX) / 2, y: POOL_ROOF_Y, z: POOL_WATER.maxZ - 0.1 };
  resolveCircle(p, playerConfig.radius, ROOFTOP_POOL_COLLIDERS, playerConfig.stepHeight);
  assert.ok(p.z >= POOL_WATER.maxZ + playerConfig.radius - 1e-6, "figure pushed out of deep pool water");

  const lobby = { x: 105.2, y: 0, z: 65 };
  resolveCircle(lobby, playerConfig.radius, ROOFTOP_POOL_COLLIDERS, playerConfig.stepHeight);
  assert.ok(Math.abs(lobby.x - 105.2) < 1e-6, "roof railing must not block ground lobby doorway");
});

