import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { builtSpaces, hiddenZones, masterBus, playerConfig, realms, songs, drone, stages } from "./config.js";
import { computeHiddenMix, spacesToPreload } from "./mix.js";
import { dbToGain, gainToDb, looksLikeAudio, makeSeamless, peakTargetGain, trimSilence } from "./audio/loopFile.js";

const publicDir = fileURLToPath(new URL("../public", import.meta.url));
const preloadOpts = { spaces: builtSpaces, zones: hiddenZones, cityMargin: masterBus.spacePreloadMargin, hiddenMargin: masterBus.hiddenPreloadMargin };

test("all eight spaces reuse the three demo songs, chosen by bpm", () => {
  assert.equal(builtSpaces.length, 8);
  for (const s of builtSpaces) assert.equal(s.file, songs[s.bpm], `${s.slug} at ${s.bpm} BPM`);
  assert.deepEqual([...new Set(builtSpaces.map((s) => s.file))].sort(), Object.values(songs).sort());
  for (const bpm of [98, 108, 120]) assert.ok(builtSpaces.filter((s) => s.bpm === bpm).length >= 1);
});

test("the song files exist and look like audio", () => {
  for (const url of Object.values(songs)) {
    const path = `${publicDir}${url}`;
    assert.ok(statSync(path).size > 100_000, `${url} is missing or tiny`);
    assert.ok(looksLikeAudio("audio/mpeg", new Uint8Array(readFileSync(path).subarray(0, 64))), `${url} is not audio`);
  }
});

test("no song loads at the city start point; every space's song loads by its doorway", () => {
  const [x, z] = playerConfig.start;
  assert.equal(spacesToPreload({ mode: "city", x, z }, preloadOpts).size, 0);
  for (const s of builtSpaces) {
    for (const [px, pz] of [s.entrance, s.spawn, s.center]) {
      assert.ok(spacesToPreload({ mode: "city", x: px, z: pz }, preloadOpts).has(s.slug), `${s.slug} at ${px},${pz}`);
    }
  }
});

test("hidden world loads the songs of nearby zones; the origin room loads none", () => {
  const [x, z] = realms.hidden.returnTo.spawn;
  const near = spacesToPreload({ mode: "hidden", x: 0, z: 1 }, preloadOpts);
  assert.ok(near.has("record-shop"));
  assert.equal(spacesToPreload({ mode: "origin", x, z }, preloadOpts).size, 0);
});

test("a 0 dBFS song peaks at -6 dBFS at a space's full level and overlaps stay under the limiter", () => {
  const { targetPeakDb } = masterBus.songLevel;
  assert.equal(targetPeakDb, -6);
  const ref = Math.max(...builtSpaces.map((s) => s.volume), ...hiddenZones.map((z) => z.volume));
  const gain = peakTargetGain(1, { targetPeakDb, referenceLevel: ref });
  assert.ok(Math.abs(gainToDb(gain * ref) - targetPeakDb) < 1e-9);
  assert.ok(Math.abs(gainToDb(peakTargetGain(dbToGain(0.4), { targetPeakDb, referenceLevel: ref }) * dbToGain(0.4) * ref) - targetPeakDb) < 1e-9, "inter-sample overs");
  assert.equal(peakTargetGain(0, { targetPeakDb }), null);

  // Hidden world: zones of different songs can overlap; their summed peak stays clear of the -1 dBFS limiter.
  const fileOf = Object.fromEntries(builtSpaces.map((s) => [s.slug, s.file]));
  let worst = 0;
  for (let x = -30; x <= 30; x += 0.5) {
    for (let z = -35; z <= 20; z += 0.5) {
      const mix = computeHiddenMix({ x, z, speed: 7, zones: hiddenZones, spaces: builtSpaces, drone, master: 1, stages });
      const perFile = {};
      for (const [slug, level] of Object.entries(mix.levels)) perFile[fileOf[slug]] = Math.max(perFile[fileOf[slug]] ?? 0, level);
      const sum = Object.values(perFile).reduce((a, l) => a + l * gain, 0);
      worst = Math.max(worst, sum);
    }
  }
  assert.ok(worst < dbToGain(masterBus.limiterDb), `worst overlap ${gainToDb(worst).toFixed(2)} dBFS`);
});

test("makeSeamless trims, crossfades the wrap and reports the peak", () => {
  const SR = 44100;
  const x = Float32Array.from({ length: SR * 2 }, (_, i) => 0.8 * Math.sin((2 * Math.PI * 110 * i) / SR));
  const loop = makeSeamless([x, x], SR, { crossfadeSeconds: masterBus.songLevel.crossfadeSeconds });
  const { start, end } = trimSilence([x, x]);
  assert.equal(loop.channels[0].length, end - start - Math.round(SR * masterBus.songLevel.crossfadeSeconds));
  assert.ok(loop.peak <= 0.8 * Math.SQRT2 + 1e-6 && loop.peak >= 0.79);
  const out = loop.channels[0];
  assert.ok(Math.abs(out[0] - out[out.length - 1]) < 0.05, "no jump at the loop point");
  assert.equal(makeSeamless([new Float32Array(SR)], SR), null);
});
