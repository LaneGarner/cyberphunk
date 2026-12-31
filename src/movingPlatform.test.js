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
