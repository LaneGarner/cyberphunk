import test from "node:test";
import assert from "node:assert/strict";
import { stickSpeedForMagnitude } from "./world/motion.js";

test("Touch joystick overdrive: smooth walk -> run inside ring, smooth boost to ultra (36) past ring", () => {
  const walkFrac = 0.5, runSpeed = 12, ultraSpeed = 36;
  assert.equal(stickSpeedForMagnitude(0.05, walkFrac, { runSpeed, ultraSpeed }), 0);
  const walk = stickSpeedForMagnitude(0.3, walkFrac, { runSpeed, ultraSpeed });
  const run = stickSpeedForMagnitude(1.0, walkFrac, { runSpeed, ultraSpeed });
  const mid = stickSpeedForMagnitude(2.0, walkFrac, { runSpeed, ultraSpeed });
  const max = stickSpeedForMagnitude(3.6, walkFrac, { runSpeed, ultraSpeed });
  assert.ok(walk > 5.5 && walk <= 6.5, `walk=${walk}`);
  assert.ok(Math.abs(run - 12) < 1e-6, `run=${run}`);
  assert.ok(mid > run && mid < ultraSpeed, `mid=${mid}`);
  assert.ok(Math.abs(max - 36) < 1e-6, `max=${max}`);
  const a = stickSpeedForMagnitude(0.98, walkFrac, { runSpeed, ultraSpeed });
  const b = stickSpeedForMagnitude(1.02, walkFrac, { runSpeed, ultraSpeed });
  assert.ok(b - a < 1.0 && b >= a, `smooth across ring edge: ${a} -> ${b}`);
});

test("Touch joystick overdrive on rides: reaches scooter 22 and e-bike 42 smoothly", () => {
  assert.equal(stickSpeedForMagnitude(3.6, 0.5, { rideSpeeds: [10, 16, 22] }), 22);
  assert.equal(stickSpeedForMagnitude(3.6, 0.5, { rideSpeeds: [14, 26, 42] }), 42);
});
