import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { intro, resetIntro, beginFlight, advanceIntro, finishIntro } from "./world/intro.js";

// Round 3 removed the rain-soaked plaza, so world.rainLines is null.
// CityScene used to read rain.userData every frame. That threw inside the
// frame loop, so the launch flight never finished and the city never drew.
test("city frame loop skips rain animation when rainLines is null", () => {
  const src = readFileSync(new URL("./world/CityScene.jsx", import.meta.url), "utf8");
  const idx = src.indexOf("const rain = world.rainLines");
  assert.ok(idx > 0, "rain animation still reads world.rainLines");
  const before = src.slice(Math.max(0, idx - 180), idx);
  assert.match(before, /world\.rainLines/, "rain animation must check world.rainLines before reading userData");
});

test("launch screen stays the dark starless default", () => {
  const src = readFileSync(new URL("./world/IntroSky.jsx", import.meta.url), "utf8");
  const pre = src.indexOf('if (intro.phase === "pre")');
  assert.ok(pre > 0);
  const block = src.slice(pre, src.indexOf("const overlay = flightOverlay", pre));
  assert.equal(block.includes("gl.render(starScene, starCam)"), false, "pre-launch must not draw the star field");
  assert.match(block, /gl\.clear\(\)/);
});

test("intro flight reaches done so launch can unlock the city", () => {
  resetIntro("pre");
  assert.equal(beginFlight({ reduced: false }), true);
  for (let i = 0; i < 400; i++) advanceIntro(1 / 60);
  assert.equal(finishIntro(), true);
  assert.equal(intro.phase, "done");
});
