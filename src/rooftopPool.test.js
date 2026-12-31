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
  assert.equal(placeAt(...s.spawn, spaces, POOL_ROOF_Y), "rooftop-pool");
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

test("rooftop pool water is enterable for swimming, while ground lobby stays clear", () => {
  const p = { x: (POOL_WATER.minX + POOL_WATER.maxX) / 2, y: POOL_ROOF_Y, z: POOL_WATER.maxZ - 0.1 };
  resolveCircle(p, playerConfig.radius, ROOFTOP_POOL_COLLIDERS, playerConfig.stepHeight);
  assert.ok(p.z < POOL_WATER.maxZ, "figure can enter pool water to swim");

  const lobby = { x: 105.2, y: 0, z: 65 };
  resolveCircle(lobby, playerConfig.radius, ROOFTOP_POOL_COLLIDERS, playerConfig.stepHeight);
  assert.ok(Math.abs(lobby.x - 105.2) < 1e-6, "roof railing must not block ground lobby doorway");
});


test("Dude can walk from POOL_SPAWN into the center of the rooftop pool and swim", async () => {
  const { playerColliders } = await import("./world/city.js");
  const { resolveCircle } = await import("./world/collision.js");
  const { waterAt, swimPose } = await import("./world/swim.js");
  const cx = (POOL_WATER.minX + POOL_WATER.maxX) / 2;
  const cz = (POOL_WATER.minZ + POOL_WATER.maxZ) / 2;
  let x = POOL_SPAWN[0], z = POOL_SPAWN[1], y = POOL_ROOF_Y;
  for (let i = 0; i < 60; i++) {
    const dx = cx - x, dz = cz - z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.15) break;
    const step = Math.min(0.25, dist);
    const nx = x + (dx / dist) * step;
    const nz = z + (dz / dist) * step;
    const wv = waterAt(nx, y, nz);
    if (wv) y = swimPose(wv, 0, { reducedMotion: true }).y;
    const pos = { x: nx, y, z: nz };
    resolveCircle(pos, 0.35, playerColliders, 0.5);
    x = pos.x; z = pos.z;
  }
  assert.ok(Math.hypot(x - cx, z - cz) < 0.5, "expected Dude to reach pool center, stopped at " + x.toFixed(2) + "," + z.toFixed(2));
  const vol = waterAt(x, y, z);
  assert.ok(vol && vol.id === "rooftop-pool", "expected Dude to be swimming in rooftop-pool");
});
