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

import { computeDroneParams } from "./audio/liveDrone.js";

test("Round 4 Phase 4: live drone responds to weather, time of day, star drag and outdoor place vibe", () => {
  const goldenClear = computeDroneParams({ weather: "clear", hour: 18 });
  const nightClear = computeDroneParams({ weather: "clear", hour: 23 });
  const rain = computeDroneParams({ weather: "rain", hour: 18 });
  const fog = computeDroneParams({ weather: "fog", hour: 18 });
  const dragged = computeDroneParams({ weather: "clear", hour: 18, starDrag: { vx: 0.8, vy: -0.4, energy: 0.9 } });
  const poolVibe = computeDroneParams({ weather: "clear", hour: 18, place: "rooftop-pool" });
  const greenbeltVibe = computeDroneParams({ weather: "clear", hour: 18, place: "greenbelt" });

  assert.ok(nightClear.filterHz < goldenClear.filterHz, "night is darker than golden hour");
  assert.ok(nightClear.lfoRateHz < goldenClear.lfoRateHz, "night is slower than golden hour");
  assert.ok(rain.reverbSend > goldenClear.reverbSend, "rain is wetter than clear");
  assert.ok(fog.filterHz < goldenClear.filterHz, "fog is hazier than clear");
  assert.ok(dragged.filterHz > goldenClear.filterHz, "dragging stars opens the drone filter");
  assert.ok(dragged.lfoRateHz > goldenClear.lfoRateHz, "dragging stars modulates LFO rate");
  assert.notEqual(poolVibe.filterHz, greenbeltVibe.filterHz, "different outdoor places shift drone vibe");
});
