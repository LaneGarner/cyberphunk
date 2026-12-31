import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TONEARM, stepTonearm, needleOnRecord } from "./world/city.js";

const restingArm = () => ({ yaw: TONEARM.restingYaw, lift: TONEARM.restingLift });

function run(arm, opts, frames) {
  const contacts = [];
  for (let i = 0; i < frames; i++) {
    if (stepTonearm(arm, { dt: 1 / 60, ...opts }).contact) contacts.push(i);
  }
  return contacts;
}

test("Round 5: stepping onto the record / pressing play swings the arm over and signals contact only when the needle lands", () => {
  const arm = restingArm();
  // Swinging in: the needle is not on the vinyl yet, so no contact for the first frames.
  const early = run(arm, { paused: false }, 30);
  assert.deepEqual(early, [], "no contact while the arm is still swinging");
  assert.equal(needleOnRecord(arm), false);
  const later = run(arm, { paused: false }, 600);
  assert.equal(later.length, 1, "exactly one contact event");
  assert.ok(needleOnRecord(arm), "needle is down on the vinyl");
  assert.ok(Math.abs(arm.yaw - TONEARM.playingYaw) < 0.02 && Math.abs(arm.lift - TONEARM.playingLift) < 0.004);
  // Staying down never re-fires.
  assert.deepEqual(run(arm, { paused: false }, 120), []);
});

test("Round 5: paused arm never signals contact; a fresh play after lifting fires again", () => {
  const arm = restingArm();
  assert.deepEqual(run(arm, { paused: true }, 300), []);
  run(arm, { paused: false }, 600);
  run(arm, { paused: true }, 600);
  assert.equal(needleOnRecord(arm), false, "arm lifted and swung out");
  assert.equal(run(arm, { paused: false }, 600).length, 1);
});

test("Round 5: reduced motion drops the needle at once without the long swing", () => {
  const arm = restingArm();
  const res = stepTonearm(arm, { paused: false, reducedMotion: true, dt: 1 / 60 });
  assert.equal(res.contact, true);
  assert.equal(arm.yaw, TONEARM.playingYaw);
  assert.equal(arm.lift, TONEARM.playingLift);
});

test("Round 5: audio waits for needle contact — App never unpauses the engine in the city before the needle lands", () => {
  const app = readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  const engageBody = app.slice(app.indexOf("const engageRecord"), app.indexOf("const transitionOverlay"));
  assert.ok(!engageBody.includes("setEnginePaused(false)"), "stepping on the record does not start audio by itself");
  const toggleBody = app.slice(app.indexOf("const togglePlayback"), app.indexOf("useEffect", app.indexOf("const togglePlayback")));
  assert.ok(!toggleBody.includes("setEnginePaused(false)"), "the play button does not start audio by itself");
  assert.ok(/else if \(realm !== "city" \|\| shot\) setEnginePaused\(false\)/.test(app), "only non-city realms start without a needle");
  assert.ok(/onNeedleContact = useCallback\(\(\) => \{\s*if \(!pausedRef\.current\) dropNeedle\(\);/.test(app), "needle contact starts the music");
  assert.ok(app.includes("onNeedleContact={onNeedleContact}"));
  assert.ok(app.includes("preloadAudio()"), "idle preloading is kept");

  const scene = readFileSync(new URL("./world/CityScene.jsx", import.meta.url), "utf8");
  assert.ok(/const \{ contact \} = stepTonearm\(a, \{ paused, reducedMotion, dt \}\);\s*if \(contact\) handlers\.current\.onNeedleContact\?\.\(\);/.test(scene));

  const engine = readFileSync(new URL("./audio/engine.js", import.meta.url), "utf8");
  const drop = engine.slice(engine.indexOf("export function dropNeedle"), engine.indexOf("export function isAudioStarted"));
  assert.ok(drop.indexOf("needleDrop") >= 0 && drop.indexOf("needleDrop") < drop.indexOf("setPaused(false)"), "the drone loop restarts at the needle drop");
});
