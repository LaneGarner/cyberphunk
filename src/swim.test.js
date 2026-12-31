import test from "node:test";
import assert from "node:assert/strict";
import { WATER_VOLUMES, waterAt, swimPose, SWIM_SPEED_FACTOR, WADE_SPEED_FACTOR } from "./world/swim.js";
import { RIVER_WALK_COLLIDERS, GREENBELT_COLLIDERS } from "./world/waterway.js";
import { ROOFTOP_POOL_COLLIDERS, POOL_WATER, POOL_ROOF_Y } from "./world/rooftopPool.js";
import { resolveCircle } from "./world/collision.js";
import { createJump, triggerJump, stepJump } from "./world/motion.js";
import { playerConfig } from "./config.js";

test("Phase 4: all 6 water types are registered and detected cleanly", () => {
  const kinds = new Set(WATER_VOLUMES.map((v) => v.kind));
  for (const k of ["river", "creek", "greenbelt", "pool", "ocean", "fountain"]) {
    assert.ok(kinds.has(k), `expected water kind ${k}`);
  }
  for (const v of WATER_VOLUMES) {
    const cx = (v.minX + v.maxX) / 2;
    const cz = (v.minZ + v.maxZ) / 2;
    const hit = waterAt(cx, v.surfaceY, cz);
    assert.ok(hit && hit.id === v.id, `detected ${v.id} at center`);
    // Flying high above water does not trigger swimming
    assert.equal(waterAt(cx, v.surfaceY + 4, cz), null);
  }
});

test("Phase 4: River Walk, Greenbelt, creek and rooftop pool water have no blocking colliders", () => {
  assert.equal(RIVER_WALK_COLLIDERS.some((c) => c.water), false, "River Walk water is enterable");
  assert.equal(GREENBELT_COLLIDERS.some((c) => c.water), false, "Greenbelt water is enterable");
  const poolCenter = { x: (POOL_WATER.minX + POOL_WATER.maxX) / 2, y: POOL_ROOF_Y, z: (POOL_WATER.minZ + POOL_WATER.maxZ) / 2 };
  const x0 = poolCenter.x;
  resolveCircle(poolCenter, playerConfig.radius, ROOFTOP_POOL_COLLIDERS, playerConfig.stepHeight);
  assert.equal(poolCenter.x, x0, "rooftop pool center is enterable for swimming");
});

test("Phase 4: swimming is slower than walking, respects reduced motion, and Space jumps cleanly out", () => {
  const river = WATER_VOLUMES.find((v) => v.id === "river-walk");
  const pose = swimPose(river, 1.2, { running: false, reducedMotion: false });
  assert.ok(pose.speedScale < 1 && pose.speedScale === SWIM_SPEED_FACTOR);
  assert.ok(pose.y < river.surfaceY, "figure floats partly submerged at the surface");
  const calm1 = swimPose(river, 0.5, { reducedMotion: true });
  const calm2 = swimPose(river, 2.5, { reducedMotion: true });
  assert.equal(calm1.y, calm2.y, "no bobbing under reduced motion");

  const fountain = WATER_VOLUMES.find((v) => v.kind === "fountain");
  const wade = swimPose(fountain, 0.5);
  assert.equal(wade.mode, "wade");
  assert.equal(wade.speedScale, WADE_SPEED_FACTOR);

  // Space hops out of the water onto a dock/bank with zero damage
  const jump = createJump();
  triggerJump(jump, 0, 0);
  const step = stepJump(jump, river.surfaceY, 0.08, 0.1);
  assert.ok(step.y > river.surfaceY + 0.3, "jumps cleanly out of water");
});
