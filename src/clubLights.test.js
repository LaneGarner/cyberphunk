import test from "node:test";
import assert from "node:assert/strict";
import { createClubLights, CLUB_FLASH_HZ, CLUB_REDUCED_FLASH_HZ } from "./world/clubLights.js";

const DT = 1 / 60;

function run(lights, seconds, bandsAt, opts) {
  const beatTimes = [];
  const frames = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const t = i * DT;
    const s = lights.step(bandsAt(t), DT, opts);
    if (s.beat) beatTimes.push(t);
    frames.push({ pulse: s.pulse, hue: s.hue, accent: s.accent, flash: s.flash, sweep: s.sweep });
  }
  return { beatTimes, frames };
}

const silent = () => ({ low: 0, mid: 0, high: 0, active: true });
const kick = (hz, extra = {}) => (t) => ({ low: (t * hz) % 1 < 0.2 ? 0.9 : 0.05, mid: 0.2, high: 0.1, active: true, ...extra });

function maxPerWindow(times, windowS = 1) {
  let best = 0;
  for (let i = 0; i < times.length; i++) {
    let n = 0;
    for (let j = i; j < times.length && times[j] < times[i] + windowS - 1e-9; j++) n++;
    best = Math.max(best, n);
  }
  return best;
}

test("with nothing playing the club lights sit in a calm idle", () => {
  for (const bands of [silent, () => null, () => ({ low: 0.8, mid: 0.8, high: 0.8, active: false })]) {
    const lights = createClubLights();
    const { beatTimes, frames } = run(lights, 4, bands, {});
    assert.equal(beatTimes.length, 0);
    assert.ok(lights.state.idle);
    for (const f of frames.slice(60)) {
      assert.ok(f.flash < 1e-6, "no flash in idle");
      assert.ok(f.pulse > 0.45 && f.pulse < 0.7, `idle pulse ${f.pulse}`);
    }
    const sweepRate = (frames.at(-1).sweep - frames[60].sweep) / 3;
    assert.ok(sweepRate > 0 && sweepRate < 0.2, `idle drift ${sweepRate}`);
  }
});

test("the low end pulses the main lights and mids / highs shift colour and accents", () => {
  const steady = (low, mid, high) => () => ({ low, mid, high, active: true });
  const settle = (b) => {
    const l = createClubLights();
    run(l, 3, b, {});
    return l.state;
  };
  const quiet = settle(steady(0.05, 0.05, 0.05));
  const bassy = settle(steady(0.9, 0.05, 0.05));
  const bright = settle(steady(0.05, 0.6, 0.8));
  assert.ok(bassy.pulse > quiet.pulse + 0.4, `low end does not pulse: ${bassy.pulse} vs ${quiet.pulse}`);
  assert.ok(bright.hue > quiet.hue + 0.4, `mids/highs do not shift colour: ${bright.hue} vs ${quiet.hue}`);
  assert.ok(bright.accent > quiet.accent + 0.4, `highs do not drive accents: ${bright.accent} vs ${quiet.accent}`);
  assert.ok(!bassy.idle && !bright.idle);

  // A beat kicks the moving lights faster than the idle drift.
  const beating = createClubLights();
  const { beatTimes, frames } = run(beating, 4, kick(2), {});
  assert.ok(beatTimes.length >= 6, `beats detected ${beatTimes.length}`);
  const rate = (frames.at(-1).sweep - frames[60].sweep) / 3;
  assert.ok(rate > 0.5, `moving lights barely move on the beat: ${rate}`);
});

test("flashes never come faster than 3 per second, however fast the kick", () => {
  for (const hz of [2, 3, 5, 8, 12, 20]) {
    const { beatTimes } = run(createClubLights(), 6, kick(hz), {});
    assert.ok(maxPerWindow(beatTimes) <= CLUB_FLASH_HZ, `${hz} Hz kick gives ${maxPerWindow(beatTimes)} flashes in a second`);
    for (let i = 1; i < beatTimes.length; i++) assert.ok(beatTimes[i] - beatTimes[i - 1] >= 1 / CLUB_FLASH_HZ - 1e-9);
  }
  // The pulse itself cannot swing up and down (by more than 0.1) over 3 times a second.
  for (const hz of [5, 8, 12, 20]) {
    const { frames } = run(createClubLights(), 6, kick(hz), {});
    let swings = 0;
    let lo = Infinity;
    let hi = -Infinity;
    let rising = true;
    for (const f of frames.slice(60)) {
      if (rising) {
        lo = Math.min(lo, f.pulse);
        if (f.pulse - lo > 0.1) {
          rising = false;
          hi = f.pulse;
        }
      } else {
        hi = Math.max(hi, f.pulse);
        if (hi - f.pulse > 0.1) {
          swings++;
          rising = true;
          lo = f.pulse;
        }
      }
    }
    assert.ok(swings / 5 <= CLUB_FLASH_HZ, `${hz} Hz kick swings the pulse ${swings / 5} times a second`);
  }
});

test("reduced motion is calmer: slower flashes, dimmer pulse and a slower sweep", () => {
  const normal = run(createClubLights(), 6, kick(4), {});
  const calm = run(createClubLights(), 6, kick(4), { reducedMotion: true });
  assert.ok(maxPerWindow(calm.beatTimes) <= CLUB_REDUCED_FLASH_HZ);
  assert.ok(calm.beatTimes.length < normal.beatTimes.length);
  const peak = (r) => Math.max(...r.frames.slice(60).map((f) => f.flash));
  assert.ok(peak(calm) <= 0.5 * peak(normal), "reduced-motion flashes are not dimmer");
  const swing = (r) => {
    const p = r.frames.slice(120).map((f) => f.pulse);
    return Math.max(...p) - Math.min(...p);
  };
  assert.ok(swing(calm) < swing(normal), "reduced-motion pulse swings as much");
  const sweep = (r) => r.frames.at(-1).sweep - r.frames[60].sweep;
  assert.ok(sweep(calm) < sweep(normal) * 0.5, "reduced-motion sweep is not slower");
});
