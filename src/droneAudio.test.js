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

import { createLiveDrone, DRONE_LIMITS, PLACE_DRONE_VIBES } from "./audio/liveDrone.js";
import { readFileSync } from "node:fs";

function mockAudioContext() {
  const param = (value = 0) => ({ value, setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
  const node = (extra = {}) => ({ connect() {}, disconnect() {}, ...extra });
  const made = { sources: [], oscillators: [] };
  const ctx = {
    currentTime: 0,
    sampleRate: 24000,
    state: "running",
    createGain: () => node({ gain: param(1) }),
    createBiquadFilter: () => node({ type: "lowpass", frequency: param(350), Q: param(1) }),
    createDelay: () => node({ delayTime: param(0) }),
    createOscillator: () => {
      const o = node({ type: "sine", frequency: param(440), detune: param(0), started: false, start() { this.started = true; } });
      made.oscillators.push(o);
      return o;
    },
    createBufferSource: () => {
      const s = node({ buffer: null, loop: false, playbackRate: param(1), detune: param(0), started: null, stopped: false,
        start(when, offset) { this.started = { when, offset }; }, stop() { this.stopped = true; } });
      made.sources.push(s);
      return s;
    },
  };
  return { ctx, made };
}

test("Round 5: drone plays the original recorded loop through a live chain — no synthesized voices", () => {
  const { ctx, made } = mockAudioContext();
  const buffer = { duration: 16, length: 16 * 24000, sampleRate: 24000 };
  const live = createLiveDrone(ctx, buffer);
  assert.ok(made.sources.length >= 2, "layered crossfaded loop sources");
  for (const s of made.sources) {
    assert.equal(s.buffer, buffer, "every layer plays the recorded loop");
    assert.equal(s.loop, true);
    assert.ok(s.started, "loop started");
  }
  assert.equal(made.oscillators.length, 2, "only the two slow LFOs are oscillators");
  for (const o of made.oscillators) assert.ok(o.frequency.value < 1, `LFO ${o.frequency.value} Hz is sub-audio`);

  // Needle drop restarts the loop from its top.
  const before = made.sources.length;
  live.restart();
  assert.ok(made.sources.slice(0, before).every((s) => s.stopped));
  assert.equal(made.sources[before].started.offset, 0);

  const engine = readFileSync(new URL("./audio/engine.js", import.meta.url), "utf8");
  const makeDrone = engine.slice(engine.indexOf("function makeDrone"), engine.indexOf("function makeDrums"));
  assert.ok(makeDrone.includes("createSeamlessDroneBuffer(rawCtx)"), "drone is built on the recorded loop buffer");
  const liveSrc = readFileSync(new URL("./audio/liveDrone.js", import.meta.url), "utf8");
  assert.ok(!/CHORD_FREQS|sawtooth/.test(liveSrc), "the synthesized oscillator drone is gone");
});

test("Round 5: drone modulation stays gentle everywhere — no siren pitch sweeps or harsh resonance", () => {
  const drags = [null, { vx: 1, vy: -1, energy: 1 }, { vx: -1, vy: 1, energy: 1 }, { vx: 0.4, vy: 0.2, energy: 0.5 }];
  for (const weather of ["clear", "rain", "fog", "snow"]) {
    for (const hour of [0, 6, 12, 18, 23]) {
      for (const place of [null, ...Object.keys(PLACE_DRONE_VIBES)]) {
        for (const starDrag of drags) {
          const p = computeDroneParams({ weather, hour, place, starDrag });
          assert.ok(p.detuneCents <= DRONE_LIMITS.maxDetuneCents, `detune ${p.detuneCents}`);
          assert.ok(p.playbackRate >= 0.996 && p.playbackRate <= 1.004, `rate ${p.playbackRate} keeps the groove`);
          assert.ok(p.lfoRateHz <= 0.6, `lfo ${p.lfoRateHz}`);
          assert.ok(p.filterQ <= 0.9, `Q ${p.filterQ}`);
          assert.ok(p.sweepHz <= 0.08, `sweep ${p.sweepHz}`);
          assert.ok(p.layerMix >= 0 && p.layerMix <= 0.6);
        }
      }
    }
  }
  const calm = computeDroneParams({ hour: 18 });
  const pool = computeDroneParams({ hour: 18, place: "rooftop-pool" });
  assert.ok(pool.layerMix > calm.layerMix, "place vibe shifts the layer crossfade");
  const rain = computeDroneParams({ weather: "rain", hour: 18 });
  assert.ok(rain.layerMix > calm.layerMix, "weather shifts the layer crossfade");
});
