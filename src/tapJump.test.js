import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { hitsFigureTap } from "./world/tapJump.js";
import { createJump, triggerJump, JUMP_VY } from "./world/motion.js";

test("Tap-to-jump: hits figure on mouse and generous >=44px touch area, misses elsewhere", () => {
  const cam = new THREE.PerspectiveCamera(50, 1280 / 800, 0.1, 500);
  cam.position.set(0, 6, 14);
  cam.lookAt(0, 0.9, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const rect = { left: 0, top: 0, width: 1280, height: 800 };
  const pos = new THREE.Vector3(0, 0, 0);
  assert.equal(hitsFigureTap({ clientX: 640, clientY: 400, rect, camera: cam, pos, pointerType: "mouse" }), true);
  assert.equal(hitsFigureTap({ clientX: 660, clientY: 400, rect, camera: cam, pos, pointerType: "touch" }), true);
  assert.equal(hitsFigureTap({ clientX: 200, clientY: 400, rect, camera: cam, pos, pointerType: "mouse" }), false);
});

test("Tap-to-jump: repeated mid-air taps boost higher using same physics as Space", () => {
  const j = createJump();
  triggerJump(j, 0, 0, { vy: JUMP_VY });
  assert.equal(j.air, true);
  const v1 = j.vy;
  triggerJump(j, 0, 0, { vy: JUMP_VY });
  assert.ok(j.vy > v1, `expected mid-air tap boost > ${v1}, got ${j.vy}`);
});
