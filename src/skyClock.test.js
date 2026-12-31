import test from "node:test";
import assert from "node:assert/strict";
import { parseTimeParam, sunTimes, skyAt, skyForDate, skyTimeline, envSignature, minutesOfDay, SKY_KEYS, noonElevation } from "./skyClock.js";
import { placeUrl } from "./places.js";

const at = (h, m = 0) => h * 60 + m;
const JUNE = new Date(2026, 5, 15, 12, 0);
const DEC = new Date(2026, 11, 15, 12, 0);

test("parses ?time=HH:MM and ignores invalid values", () => {
  assert.equal(parseTimeParam("?time=21:30"), at(21, 30));
  assert.equal(parseTimeParam("?time=7:05"), at(7, 5));
  assert.equal(parseTimeParam("?time=00:00"), 0);
  assert.equal(parseTimeParam("?time=23:59"), at(23, 59));
  assert.equal(parseTimeParam("?place=rooftop&time=06:00"), at(6, 0));
  assert.equal(parseTimeParam("?time=21%3A30"), at(21, 30));
  for (const bad of ["", "?time=", "?time=24:00", "?time=12:60", "?time=abc", "?time=12:5", "?time=-1:00", "?time=1230", "?time=12:30:00", "?other=12:30"]) {
    assert.equal(parseTimeParam(bad), null, bad);
  }
});

test("sunrise and sunset follow the month", () => {
  const june = sunTimes(JUNE);
  const dec = sunTimes(DEC);
  assert.ok(june.sunrise < dec.sunrise);
  assert.ok(june.sunset > dec.sunset);
  assert.ok(june.sunset - june.sunrise > 14 * 60);
  assert.ok(dec.sunset - dec.sunrise < 10 * 60);
  // Smooth across the new year and month boundaries.
  const a = sunTimes(new Date(2026, 11, 31));
  const b = sunTimes(new Date(2027, 0, 1));
  assert.ok(Math.abs(a.sunrise - b.sunrise) < 3 && Math.abs(a.sunset - b.sunset) < 3);
  const c = sunTimes(new Date(2026, 2, 31));
  const d = sunTimes(new Date(2026, 3, 1));
  assert.ok(Math.abs(c.sunset - d.sunset) < 3);
  assert.ok(noonElevation(JUNE) > noonElevation(DEC));
});

test("timeline keyframes stay in order all year", () => {
  for (let month = 0; month < 12; month++) {
    for (const day of [1, 15, 28]) {
      const tl = skyTimeline(sunTimes(new Date(2026, month, day)));
      for (let i = 1; i < tl.length; i++) assert.ok(tl[i][0] > tl[i - 1][0], `month ${month} day ${day} key ${i}`);
      assert.ok(tl[0][0] >= 0 && tl[tl.length - 1][0] < 1440);
    }
  }
});

test("night, dawn, day, golden hour and sunset land at the right clock times", () => {
  const sun = sunTimes(JUNE);
  const sky = (m) => skyAt(m, sun, noonElevation(JUNE));
  assert.equal(sky(at(2)).phase, "night");
  assert.equal(sky(at(23, 30)).phase, "night");
  assert.equal(sky(sun.sunrise - 25).phase, "dawn");
  assert.equal(sky(at(13)).phase, "day");
  assert.equal(sky(sun.sunset - 55).phase, "golden");
  assert.equal(sky(sun.sunset - 5).phase, "sunset");
  assert.equal(sky(sun.sunset + 30).phase, "dusk");

  const night = sky(at(2));
  const noon = sky(at(13));
  assert.equal(night.stars, 1);
  assert.equal(noon.stars, 0);
  assert.ok(night.glow > 0.95 && noon.glow < 0.15, "lights glow brighter at night");
  assert.ok(noon.sunIntensity > night.sunIntensity * 4);
  assert.ok(noon.sunDir[1] > 0.5, "sun high at noon");
  assert.ok(night.sunDir[1] < 0, "sun below the horizon at night");
  // Day stays warm (red channel above blue), not a generic blue sky.
  assert.ok(noon.horizon[0] > noon.horizon[2] && noon.fog[0] > noon.fog[2]);
});

test("blends smoothly minute by minute with no jumps", () => {
  for (const date of [JUNE, DEC]) {
    const sun = sunTimes(date);
    const el = noonElevation(date);
    let prev = skyAt(0, sun, el);
    for (let m = 1; m <= 1440; m++) {
      const s = skyAt(m, sun, el);
      for (const f of ["fog", "horizon", "zenith"]) {
        for (let i = 0; i < 3; i++) assert.ok(Math.abs(s[f][i] - prev[f][i]) < 0.04, `${f} jumps at ${m}`);
      }
      assert.ok(Math.abs(s.stars - prev.stars) < 0.05, `stars jump at ${m}`);
      assert.ok(Math.abs(s.sunIntensity - prev.sunIntensity) < 0.12, `sun jumps at ${m}`);
      assert.ok(s.lightDir[1] >= 0.2 - 1e-9, "light never grazes the ground");
      assert.ok(Math.abs(Math.hypot(...s.lightDir) - 1) < 1e-9);
      prev = s;
    }
  }
});

test("skyForDate uses the visitor clock unless overridden", () => {
  const evening = new Date(2026, 5, 15, 21, 45, 30);
  assert.equal(minutesOfDay(evening), at(21, 45) + 0.5);
  assert.equal(skyForDate(evening).minutes, at(21, 45) + 0.5);
  assert.equal(skyForDate(evening, at(12)).minutes, at(12));
  assert.equal(skyForDate(evening, at(12)).phase, "day");
  assert.equal(skyForDate(new Date(2026, 5, 15, 3, 0)).phase, "night");
});

test("env map signature only changes when the sky changes meaningfully", () => {
  const sun = sunTimes(JUNE);
  const el = noonElevation(JUNE);
  assert.equal(envSignature(skyAt(at(1), sun, el)), envSignature(skyAt(at(2), sun, el)));
  assert.notEqual(envSignature(skyAt(at(1), sun, el)), envSignature(skyAt(at(13), sun, el)));
  let changes = 0;
  let last = envSignature(skyAt(0, sun, el));
  for (let m = 1; m < 1440; m++) {
    const sig = envSignature(skyAt(m, sun, el));
    if (sig !== last) changes++;
    last = sig;
  }
  assert.ok(changes < 160, `env map would rebuild ${changes} times a day`);
});

test("every keyframe defines every field", () => {
  const fields = Object.keys(SKY_KEYS.day);
  for (const [k, v] of Object.entries(SKY_KEYS)) assert.deepEqual(Object.keys(v), fields, k);
});

test("place URLs keep the ?time override", () => {
  assert.equal(placeUrl("https://x.test/?time=21:30", "rooftop"), "/?time=21:30&place=rooftop");
  assert.equal(placeUrl("https://x.test/?time=21:30&place=rooftop", null), "/?time=21:30");
  assert.equal(placeUrl("https://x.test/?realm=hidden&time=06:15", "hidden"), "/?time=06:15&place=hidden");
});
