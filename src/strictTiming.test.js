import test from "node:test";
import assert from "node:assert/strict";
import * as Tone from "tone";
import { installStrictToneTiming } from "./audio/strictTiming.js";

function findPrototype(C) {
  for (let p = C.prototype; p; p = Object.getPrototypeOf(p)) {
    if (Object.prototype.hasOwnProperty.call(p, "triggerAttack")) return p;
  }
}

function voice(proto, clock) {
  const v = Object.create(proto);
  v.context = clock;
  v.attacks = [];
  v.releases = [];
  v.toSeconds = (t) => (t === undefined ? clock.currentTime : Number(t));
  return v;
}

test("Tone voices retrigger late and simultaneous notes at strictly increasing times", () => {
  const mono = findPrototype(Tone.Synth);
  const noise = findPrototype(Tone.NoiseSynth);
  const saved = [mono.triggerAttack, mono.triggerRelease, noise.triggerAttack, noise.triggerRelease];
  // A minimal stand-in for Tone's Source restart assertion.
  const start = (v, time) => {
    const t = Math.max(v.toSeconds(time), v.context.currentTime);
    const last = v.attacks.at(-1);
    if (last !== undefined && !(t > last + 1e-6)) {
      throw new Error("Start time must be strictly greater than previous start time");
    }
    v.attacks.push(t);
    return v;
  };
  try {
    mono.triggerAttack = function (_note, time) { return start(this, time); };
    noise.triggerAttack = function (time) { return start(this, time); };
    mono.triggerRelease = noise.triggerRelease = function (time) {
      this.releases.push(this.toSeconds(time));
      return this;
    };
    const clock = { currentTime: 5 };
    const before = voice(mono, clock);
    before.triggerAttackRelease("E1", 0.4, 4.8, 0.5);
    assert.throws(() => before.triggerAttackRelease("G1", 0.2, 4.9, 0.5), /strictly greater/);

    installStrictToneTiming(Tone);
    installStrictToneTiming(Tone);

    const bass = voice(mono, clock);
    const other = voice(mono, clock);
    const hat = voice(noise, clock);
    bass.triggerAttackRelease("E1", 0.4, 4.8, 0.5);
    bass.triggerAttackRelease("G1", 0.2, 4.9, 0.5);
    bass.triggerAttackRelease("A1", 0.2, 5, 0.5);
    other.triggerAttackRelease("E1", 0.2, 5, 0.5);
    hat.triggerAttackRelease(0.1, 4.9, 0.5);
    hat.triggerAttackRelease(0.1, 4.9, 0.5);
    clock.currentTime = 5.1;
    bass.triggerAttackRelease("E1", 0.2, 5.5, 0.5);

    for (const v of [bass, hat]) {
      for (let i = 0; i < v.attacks.length; i++) {
        assert.ok(v.releases[i] > v.attacks[i]);
        if (i > 0) assert.ok(v.attacks[i] > v.attacks[i - 1]);
      }
    }
    assert.equal(bass.attacks.length, 4);
    assert.equal(other.attacks[0], 5);
    assert.equal(bass.attacks[3], 5.5);
    assert.ok(Math.abs(bass.releases[1] - bass.attacks[1] - 0.2) < 1e-9);
  } finally {
    [mono.triggerAttack, mono.triggerRelease, noise.triggerAttack, noise.triggerRelease] = saved;
  }
});
