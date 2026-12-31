import test from "node:test";
import assert from "node:assert/strict";
import { moveWithSubsteps, triggerJump, stepJump, createJump, stickSpeedForMagnitude } from "./world/motion.js";
import { clearOrbit } from "./world/cameraClearance.js";

const buildings = [
  { minX: -4, maxX: 4, minZ: -4, maxZ: 4, height: 12 },
  { minX: 8, maxX: 14, minZ: -3, maxZ: 6, height: 8 },
  { minX: -16, maxX: -9, minZ: 2, maxZ: 10, height: 10 },
  { shape: "cylinder", x: 2, z: 9, radius: 1.2, height: 3 },
];

test("airborne overdrive into buildings stays finite and does not hang", () => {
  const p = { x: 0, y: 3, z: 6 };
  const ground = { groundY: 0 };
  const jump = createJump();
  triggerJump(jump, 0, 0);
  const started = Date.now();
  for (let i = 0; i < 4000; i++) {
    const mag = 1.2 + (i % 7) * 0.4;
    const speed = stickSpeedForMagnitude(mag, 0.45, { runSpeed: 12, ultraSpeed: 36 });
    const ang = i * 0.17;
    const dt = i % 211 === 0 ? 0 : 1 / 60;
    const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 1 / 240), 0.05) : 1 / 60;
    const sx = Math.cos(ang) * speed * safeDt;
    const sz = Math.sin(ang) * speed * safeDt;
    moveWithSubsteps(p, ground, sx, sz, {
      groundAt: () => 0,
      colliders: buildings,
      radius: 0.4,
      stepHeight: 0.4,
      bounds: 180,
      airborne: true,
    });
    const res = stepJump(jump, p.y, 0, safeDt);
    p.y = res.y;
    if (!jump.air) triggerJump(jump, sx / safeDt, sz / safeDt);
    assert.equal(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), true);
  }
  // A zero dt frame must not poison the next displacement.
  const vx = 1 / 0;
  moveWithSubsteps(p, ground, vx, 0, {
    groundAt: () => 0,
    colliders: buildings,
    radius: 0.4,
    stepHeight: 0.4,
    bounds: 180,
    airborne: true,
  });
  assert.equal(Number.isFinite(p.x) && Number.isFinite(p.z), true);
  assert.ok(Date.now() - started < 2000, "stress run should finish quickly");
});

test("camera clearance returns when pitch is NaN", () => {
  const started = Date.now();
  const out = clearOrbit({
    head: [0, 2, 0],
    yaw: 0,
    pitch: NaN,
    dist: 12,
    boxes: buildings,
    maxPitch: 1.2,
  });
  assert.ok(Number.isFinite(out.dist));
  assert.ok(Number.isFinite(out.pitch));
  assert.ok(Date.now() - started < 500);
});
