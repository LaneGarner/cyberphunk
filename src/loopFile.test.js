import test from "node:test";
import assert from "node:assert/strict";
import { crossfadeLoop, dbToGain, integratedLoudness, looksLikeAudio, normalizationGain, prepareLoop, samplePeak, trimSilence } from "./audio/loopFile.js";
import { masterBus } from "./config.js";

const SR = 48000;
const sine = (seconds, amp, hz = 997) => Float32Array.from({ length: Math.round(seconds * SR) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / SR));

test("BS.1770 reference: full-scale 997 Hz sine is 0 LUFS in stereo, -3.01 LUFS in one channel", () => {
  const s = sine(5, 1);
  assert.ok(Math.abs(integratedLoudness([s, s], SR)) < 0.1);
  assert.ok(Math.abs(integratedLoudness([s, new Float32Array(s.length)], SR) + 3.01) < 0.1);
  assert.ok(Math.abs(integratedLoudness([s], SR)) < 0.1, "mono is measured as dual mono");
  assert.ok(Math.abs(integratedLoudness([sine(5, 0.1)], SR) + 20) < 0.1);
  assert.ok(Math.abs(integratedLoudness([sine(5, 0.1)], 44100) + 20) < 0.3);
  assert.equal(integratedLoudness([new Float32Array(SR * 2)], SR), -Infinity);
});

test("normalization reaches the target loudness but never pushes the peak past the cap", () => {
  const opts = { targetLufs: -23, maxPeakDb: -10 };
  assert.ok(Math.abs(normalizationGain({ lufs: -14, peak: dbToGain(-14) }, opts) - dbToGain(-9)) < 1e-9);
  assert.ok(Math.abs(normalizationGain({ lufs: -30, peak: dbToGain(-6) }, opts) - dbToGain(-4)) < 1e-9, "peak-limited");
  assert.equal(normalizationGain({ lufs: -Infinity, peak: 0 }, opts), null);
});

test("silence trimming and the crossfaded wrap make a continuous loop", () => {
  const body = sine(1, 0.5, 220);
  const x = new Float32Array(body.length + 2000);
  x.set(body, 1000);
  const { start, end } = trimSilence([x]);
  assert.ok(start >= 1000 && start < 1010 && end <= 1000 + body.length && end > body.length + 990);
  const fade = 1440;
  const [out] = crossfadeLoop([x], start, end, fade);
  assert.equal(out.length, end - start - fade);
  assert.ok(Math.abs(out[0] - x[end - fade]) < 1e-6, "loop start continues from the tail");
  assert.ok(Math.abs(out[out.length - 1] - x[end - fade - 1]) < 1e-6, "loop end leads into the start");
  let maxJump = 0;
  for (let i = 1; i < out.length; i++) maxJump = Math.max(maxJump, Math.abs(out[i] - out[i - 1]));
  maxJump = Math.max(maxJump, Math.abs(out[0] - out[out.length - 1]));
  assert.ok(maxJump < 0.05, `largest step ${maxJump}`);
});

test("prepareLoop normalizes files of different loudness to the same level under the peak cap", () => {
  const loud = prepareLoop([sine(3, 0.9), sine(3, 0.9)], SR, masterBus.fileLoudness);
  const quiet = prepareLoop([sine(3, 0.05), sine(3, 0.05)], SR, masterBus.fileLoudness);
  for (const loop of [loud, quiet]) {
    const after = loop.lufs + 20 * Math.log10(loop.gain);
    assert.ok(Math.abs(after - masterBus.fileLoudness.targetLufs) < 0.2, `normalized to ${after}`);
    assert.ok(samplePeak(loop.channels) * loop.gain <= dbToGain(masterBus.fileLoudness.maxPeakDb) + 1e-6);
  }
  assert.equal(prepareLoop([new Float32Array(SR * 3)], SR, masterBus.fileLoudness), null, "silent file falls back");
});

test("an index.html served with 200 is not treated as audio", () => {
  const html = new TextEncoder().encode("<!doctype html><html><head></head></html>");
  assert.equal(looksLikeAudio("text/html; charset=utf-8", html), false);
  assert.equal(looksLikeAudio("application/octet-stream", html), false);
  assert.equal(looksLikeAudio("audio/mpeg", new TextEncoder().encode("\n  <html>xxxxxxxxxxxxxxxx")), false);
  const id3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 0xff, 0xfb, 0x90, 0, 0, 0]);
  assert.equal(looksLikeAudio("audio/mpeg", id3), true);
  const m4a = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, 0, 0, 0, 0]);
  assert.equal(looksLikeAudio("audio/mp4", m4a), true);
  assert.equal(looksLikeAudio("audio/mp4", new Uint8Array(4)), false, "truncated");
});
