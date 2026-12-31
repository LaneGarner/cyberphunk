import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { VINYL_RADIUS, VINYL_TOP } from "./world/city.js";
import { turntable } from "./config.js";
import { carryOnPlatform, carryTarget, platformDt } from "./world/movingPlatform.js";

const record = { x: 0, y: VINYL_TOP, z: 0, radius: VINYL_RADIUS };
const make = (x = 0, z = 10) => ({
  pos: new THREE.Vector3(x, VINYL_TOP, z),
  facing: 0.4, yaw: 0.2, tYaw: 0.25,
  jump: { air: false }, inWater: null, shot: null,
});

function stand(fps, seconds = 5) {
  const s = make();
  for (let i = 0; i < fps * seconds; i++) {
    carryOnPlatform(s, record, -turntable.playingSpin * platformDt(1 / fps), { rotateCamera: true });
  }
  return s;
}
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + " != " + b);

test("standing still on the record rotates the figure with the record at any frame rate", () => {
  const angle = -turntable.playingSpin * 5;
  const expected = new THREE.Vector3(0, VINYL_TOP, 10).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
  for (const fps of [30, 60, 120]) {
    const s = stand(fps);
    close(s.pos.x, expected.x);
    close(s.pos.y, expected.y);
    close(s.pos.z, expected.z);
    close(s.facing, 0.4 + angle);
    close(s.yaw, 0.2 + angle);
    close(s.tYaw, 0.25 + angle);
  }
});

test("platform carry combines with walking and leaves a free camera alone", () => {
  const s = make();
  const delta = -0.016;
  s.pos.z -= 0.2; // the figure walks toward the center
  carryOnPlatform(s, record, delta);
  const expected = new THREE.Vector3(0, VINYL_TOP, 9.8).applyAxisAngle(new THREE.Vector3(0, 1, 0), delta);
  close(s.pos.x, expected.x);
  close(s.pos.z, expected.z);
  close(s.yaw, 0.2);
  close(s.tYaw, 0.25);

  const m = make(0, 10);
  assert.equal(carryOnPlatform(m, record, 0, { dx: 1, dz: 2 }), true);
  close(m.pos.x, 1);
  close(m.pos.z, 12);

  const target = { x: 0, z: 8 };
  carryTarget(target, record, Math.PI / 2);
  close(target.x, 8);
  close(target.z, 0);
});

test("airborne figures and figures off the record are not carried", () => {
  const air = make();
  air.jump.air = true;
  const above = make();
  above.pos.y += 2;
  const off = make(0, VINYL_RADIUS + 1);
  for (const s of [air, above, off]) {
    const before = s.pos.clone();
    assert.equal(carryOnPlatform(s, record, -0.1, { rotateCamera: true }), false);
    assert.deepEqual(s.pos.toArray(), before.toArray());
    close(s.facing, 0.4);
  }
});

test("platform time is clamped", () => {
  assert.equal(platformDt(2), 0.05);
  assert.equal(platformDt(-1), 0);
  assert.equal(platformDt(NaN), 0);
  assert.equal(platformDt(Infinity), 0);
});

test("the tonearm is solid on the spinning record: it blocks and pushes Dude instead of letting him through", async () => {
  const { TONEARM, tonearmCapsule } = await import("./world/city.js");
  const { pushOutOfCapsule } = await import("./world/movingPlatform.js");
  const arm = tonearmCapsule(TONEARM.playingYaw, TONEARM.playingLift);
  const radius = 0.62 * 1.45 * 0.7;
  const distToArm = (p) => {
    const ex = arm.bx - arm.ax;
    const ez = arm.bz - arm.az;
    const t = Math.max(0, Math.min(1, ((p.x - arm.ax) * ex + (p.z - arm.az) * ez) / (ex * ex + ez * ez)));
    return { d: Math.hypot(p.x - (arm.ax + ex * t), p.z - (arm.az + ez * t)), t };
  };
  // A point on the arm out over the vinyl.
  const t0 = 0.8;
  const onArm = { x: arm.ax + (arm.bx - arm.ax) * t0, z: arm.az + (arm.bz - arm.az) * t0 };
  assert.ok(Math.hypot(onArm.x, onArm.z) < VINYL_RADIUS, "the arm crosses the record while playing");
  assert.ok(arm.topAt(t0) > VINYL_TOP + 0.3 && arm.bottomAt(t0) < VINYL_TOP + 1.45, "at Dude's body height");

  const s = make(onArm.x + 0.1, onArm.z);
  assert.equal(pushOutOfCapsule(s.pos, arm, radius), true, "standing in the arm gets pushed out");
  assert.ok(distToArm(s.pos).d >= radius + arm.radius - 1e-9);

  // Ride the record round for a full turn: the arm sweeps Dude along, never through.
  const rider = make(0, 0);
  const startAngle = Math.atan2(onArm.x, onArm.z) + 0.6;
  const r = Math.hypot(onArm.x, onArm.z);
  rider.pos.set(Math.sin(startAngle) * r, VINYL_TOP, Math.cos(startAngle) * r);
  let pushes = 0;
  const dt = 1 / 60;
  for (let i = 0; i < 60 * 25; i++) {
    carryOnPlatform(rider, record, -turntable.playingSpin * dt);
    if (pushOutOfCapsule(rider.pos, arm, radius)) pushes++;
    const { d } = distToArm(rider.pos);
    assert.ok(d >= radius + arm.radius - 1e-6, "never inside the tonearm");
  }
  assert.ok(pushes > 0, "the arm pushed Dude as the record carried him into it");

  // Feet above the arm pass over it.
  const over = make(onArm.x, onArm.z);
  over.pos.y = arm.topAt(t0) + 0.05;
  assert.equal(pushOutOfCapsule(over.pos, arm, radius), false);
});

test("jumping off the spinning record keeps its spin momentum and clears the tonearm; landing picks the spin up again", async () => {
  const { TONEARM, tonearmCapsule } = await import("./world/city.js");
  const { platformVelocity, pushOutOfCapsule } = await import("./world/movingPlatform.js");
  const { createJump, triggerJump, stepJump, JUMP_VY } = await import("./world/motion.js");
  const omega = -turntable.playingSpin;
  const pos = new THREE.Vector3(0, VINYL_TOP, 10);
  const v = platformVelocity(pos, record, omega);
  close(Math.hypot(v.vx, v.vz), Math.abs(omega) * 10);
  close(v.vx * pos.x + v.vz * pos.z, 0); // tangential, no radial part

  // Matches how the record actually carries a standing figure.
  const s = make(0, 10);
  const dt = 1e-4;
  carryOnPlatform(s, record, omega * dt);
  assert.ok(Math.abs((s.pos.x - 0) / dt - v.vx) < 1e-3 && Math.abs((s.pos.z - 10) / dt - v.vz) < 1e-3);
  assert.deepEqual(platformVelocity({ x: 0, z: VINYL_RADIUS + 2 }, record, omega), { vx: 0, vz: 0 }, "off the record: none");

  // The jump carries the tangential velocity.
  const jump = createJump();
  triggerJump(jump, v.vx, v.vz, { vy: JUMP_VY, now: 0 });
  assert.equal(jump.carryX, v.vx);
  assert.equal(jump.carryZ, v.vz);

  // A well-timed jump clears the arm: feet rise above its top where it crosses the vinyl.
  const arm = tonearmCapsule(TONEARM.playingYaw, TONEARM.playingLift);
  let y = VINYL_TOP;
  let peak = y;
  for (let i = 0; i < 120; i++) {
    y = stepJump(jump, y, VINYL_TOP, 1 / 60).y;
    peak = Math.max(peak, y);
  }
  assert.ok(peak > arm.topAt(0.8) + 0.2, `jump peak ${peak} clears the arm`);
  const airborne = make(arm.ax + (arm.bx - arm.ax) * 0.8, arm.az + (arm.bz - arm.az) * 0.8);
  airborne.pos.y = peak;
  assert.equal(pushOutOfCapsule(airborne.pos, arm, 0.6), false, "passes over the arm mid-jump");

  // Landing back on the record picks the spin up again.
  const back = make(0, 9);
  back.jump.air = true;
  assert.equal(carryOnPlatform(back, record, omega / 60), false, "airborne: no carry");
  back.jump.air = false;
  assert.equal(carryOnPlatform(back, record, omega / 60), true, "landed: spinning with the record again");

  const fs = await import("node:fs");
  const rig = fs.readFileSync(new URL("./world/rig.js", import.meta.url), "utf8");
  assert.match(rig, /launchVX \+= state\.platformVX/);
  const scene = fs.readFileSync(new URL("./world/CityScene.jsx", import.meta.url), "utf8");
  assert.match(scene, /platformVelocity\(rig\.state\.pos, VINYL_PLATFORM, delta \/ dt\)/);
  assert.match(scene, /pushOutOfCapsule\(rig\.state\.pos, tonearmCapsule\(a\.yaw, a\.lift\)/);
});
