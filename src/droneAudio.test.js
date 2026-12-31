import test from "node:test";
import assert from "node:assert/strict";
import { synthesizeSeamlessDroneSamples } from "./audio/droneBuffer.js";

test("Pre-rendered street drone buffer loops seamlessly with bounded amplitude and no clicks", () => {
  const { left, right, length } = synthesizeSeamlessDroneSamples({ sampleRate: 12000, durationSec: 8, crossfadeSec: 0.8 });
  assert.equal(left.length, length);
  assert.equal(right.length, length);
  let peak = 0, maxStep = 0;
  for (let i = 1; i < length; i++) {
    const a = Math.abs(left[i]);
    if (a > peak) peak = a;
    const d = Math.abs(left[i] - left[i - 1]);
    if (d > maxStep) maxStep = d;
  }
  const wrapJumpL = Math.abs(left[0] - left[length - 1]);
  const wrapJumpR = Math.abs(right[0] - right[length - 1]);
  assert.ok(peak > 0.05 && peak < 0.95, `unexpected peak ${peak}`);
  assert.ok(maxStep < 0.06, `internal click detected: maxStep=${maxStep}`);
  assert.ok(wrapJumpL < 0.02 && wrapJumpR < 0.02, `loop seam click: L=${wrapJumpL}, R=${wrapJumpR}`);
});
