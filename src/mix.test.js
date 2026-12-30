import test from "node:test";
import assert from "node:assert/strict";
import {
  computeCityMix,
  computeHiddenMix,
  computeOriginMix,
  equalPower,
  loopStepSeconds,
  summedLevel,
  spacePresence,
} from "./mix.js";
import { builtSpaces, drone, shimmer, vinylPortal, masterBus, hiddenZones } from "./config.js";

const base = { spaces: builtSpaces, drone, shimmer, portal: vinylPortal, master: masterBus.gain };
const city = (x, z, extra = {}) => computeCityMix({ ...base, x, z, ...extra });

test("open street between spaces plays the drone alone", () => {
  const m = city(0, 28);
  assert.ok(Math.abs(m.droneLevel - drone.volume) < 1e-9, `expected full drone, got ${m.droneLevel}`);
  for (const s of builtSpaces) assert.equal(m.levels[s.slug], 0, `${s.slug} should be silent`);
  assert.equal(m.activeSpace, null);
  assert.equal(m.master, masterBus.gain);
});

for (const s of builtSpaces) {
  test(`standing in ${s.slug} plays its ${s.bpm} BPM loop and fades the drone out`, () => {
    const m = city(s.center[0], s.center[1]);
    assert.equal(m.activeSpace, s.slug);
    assert.ok(Math.abs(m.levels[s.slug] - s.volume) < 1e-9, `expected full ${s.slug}`);
    assert.ok(m.droneLevel < 1e-9, `expected drone out, got ${m.droneLevel}`);
    for (const other of builtSpaces) {
      if (other !== s) assert.equal(m.levels[other.slug], 0, `${other.slug} should be silent in ${s.slug}`);
    }
  });
}

test("each space loop steps on its own sixteenth-note clock", () => {
  assert.equal(loopStepSeconds(120), 0.125);
  assert.ok(Math.abs(loopStepSeconds(98) - 60 / 98 / 4) < 1e-12);
  assert.deepEqual(builtSpaces.map((s) => s.bpm), [98, 108, 120, 108, 120, 120, 98, 98, 108]);
});

test("equal-power crossfade keeps constant energy for every t", () => {
  for (let i = 0; i <= 20; i++) {
    const { fadeIn, fadeOut } = equalPower(i / 20);
    assert.ok(Math.abs(fadeIn ** 2 + fadeOut ** 2 - 1) < 1e-12);
  }
});

test("walking from the street into each space keeps normalized energy constant", () => {
  for (const s of builtSpaces) {
    for (let d = 0; d <= 26; d += 0.5) {
      const m = city(s.center[0] + d, s.center[1]);
      const energy = (m.droneLevel / drone.volume) ** 2 + (m.levels[s.slug] / s.volume) ** 2;
      assert.ok(Math.abs(energy - 1) < 1e-9, `${s.slug} at +${d}: energy ${energy}`);
    }
  }
});

test("summed layers keep headroom everywhere in the city", () => {
  for (let x = -76; x <= 76; x += 2) {
    for (let z = -76; z <= 76; z += 2) {
      const peak = summedLevel(city(x, z)) * masterBus.gain;
      assert.ok(peak < 0.5, `sum ${peak} at ${x},${z} exceeds -6 dBFS budget`);
    }
  }
});

test("every space centre gives full presence to itself and keeps headroom", () => {
  for (const s of builtSpaces) {
    const m = city(s.center[0], s.center[1]);
    assert.ok(m.presence > 0.999, `${s.slug} presence ${m.presence}`);
    assert.ok(summedLevel(m) * masterBus.gain < 0.5, `${s.slug} sum ${summedLevel(m)}`);
  }
});

test("no two spaces are ever both at high presence", () => {
  for (let x = -76; x <= 76; x += 1) {
    for (let z = -76; z <= 76; z += 1) {
      const strong = builtSpaces.filter((s) => spacePresence(x, z, s) > 0.5);
      assert.ok(strong.length <= 1, `${strong.map((s) => s.slug)} overlap at ${x},${z}`);
    }
  }
  for (const a of builtSpaces) {
    for (const b of builtSpaces) {
      if (a === b) continue;
      assert.equal(spacePresence(b.center[0], b.center[1], a), 0, `${a.slug} leaks into ${b.slug}'s centre`);
    }
  }
});

test("approaching the vinyl centre raises the shimmer cue", () => {
  assert.equal(city(0, 20).shimmerLevel, 0);
  assert.ok(city(0, 8).shimmerLevel > 0);
  assert.ok(city(0, 3).shimmerLevel > city(0, 8).shimmerLevel);
});

test("pause mutes the master but holds the layer balance for resume", () => {
  const playing = city(28, 22);
  const paused = city(28, 22, { paused: true });
  assert.equal(paused.master, 0);
  assert.deepEqual(paused.levels, playing.levels);
  assert.equal(computeOriginMix({ ...base, paused: true }).master, 0);
  assert.equal(computeHiddenMix({ ...base, x: 0, z: 0, speed: 0, zones: hiddenZones, paused: true }).master, 0);
});

test("hidden world zones drive layers and speed opens the filter", () => {
  const still = computeHiddenMix({ ...base, x: 0, z: 1, speed: 0, zones: hiddenZones });
  const fast = computeHiddenMix({ ...base, x: 0, z: 1, speed: 7, zones: hiddenZones });
  assert.ok(still.levels["record-shop"] > 0.5);
  assert.ok(still.filterHz < 400 && fast.filterHz > 13000);
});

test("origin room is a quiet drone bed", () => {
  const m = computeOriginMix(base);
  assert.ok(m.droneLevel > 0 && m.droneLevel < drone.volume);
  assert.ok(Object.values(m.levels).every((v) => v === 0));
});
