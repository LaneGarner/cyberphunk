import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cappedPixelRatio, renderMode, shadowExtentForDistance, DESKTOP_DPR_CAP } from "./world/frameBudget.js";

test("desktop pixel ratio is capped at 1.5 and mobile can use 2", () => {
  assert.equal(DESKTOP_DPR_CAP, 1.5);
  assert.equal(cappedPixelRatio(2, { coarse: false, tierMax: 2 }), 1.5);
  assert.equal(cappedPixelRatio(3, { coarse: true, tierMax: 2 }), 2);
  assert.equal(cappedPixelRatio(1, { coarse: false, tierMax: 2 }), 1);
  assert.equal(cappedPixelRatio(2, { coarse: false, tierMax: 1 }), 1);
});

test("render mode prefers hidden, then launch, then idle", () => {
  assert.equal(renderMode({ hidden: true, launchStatic: true, idle: true }), "hidden");
  assert.equal(renderMode({ hidden: false, launchStatic: true, idle: false }), "launch");
  assert.equal(renderMode({ hidden: false, launchStatic: false, idle: true }), "idle");
  assert.equal(renderMode({ hidden: false, launchStatic: false, idle: false }), "full");
});

test("shadow extent tightens when close and keeps full coverage when zoomed out", () => {
  assert.equal(shadowExtentForDistance(20), 36);
  assert.ok(shadowExtentForDistance(50) < 80);
  assert.equal(shadowExtentForDistance(200), 80);
});

test("audio unlock runs synchronously in the launch click handler before await", () => {
  const app = readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  const start = app.indexOf("const handleStart = async () => {");
  assert.ok(start > 0);
  const body = app.slice(start, app.indexOf("await startAudio()", start));
  assert.match(body, /unlockAudioGesture\(\)/);
  assert.equal(body.includes("await "), false);
  const engine = readFileSync(new URL("./audio/engine.js", import.meta.url), "utf8");
  const fn = engine.slice(engine.indexOf("export function unlockAudioGesture"), engine.indexOf("export function startAudio"));
  assert.match(fn, /raw\.resume\(\)/);
  assert.match(fn, /createBuffer\(1, 1/);
  assert.match(fn, /audioSession/);
  assert.match(app, /onPointerUp=\{\(\) => unlockAudioGesture\(\)\}/);
  assert.match(app, /touchend/);
});

test("desktop joystick is on the bottom right beside the zoom buttons", () => {
  const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
  const rule = css.slice(css.indexOf(".joystick {"), css.indexOf(".knob {"));
  assert.match(rule, /right:\s*calc/);
  assert.equal(/left:\s*max\(1\.25rem/.test(rule), false);
});
