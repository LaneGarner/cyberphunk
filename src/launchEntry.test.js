import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { intro, resetIntro, beginFlight, advanceIntro, finishIntro } from "./world/intro.js";
import { playerConfig } from "./config.js";
import { VINYL_RADIUS } from "./world/city.js";

test("city frame loop skips rain animation when rainLines is null", () => {
  const src = readFileSync(new URL("./world/CityScene.jsx", import.meta.url), "utf8");
  const idx = src.indexOf("const rain = world.rainLines");
  assert.ok(idx > 0, "rain animation still reads world.rainLines");
  const before = src.slice(Math.max(0, idx - 180), idx);
  assert.match(before, /world\.rainLines/, "rain animation must check world.rainLines before reading userData");
});

test("Round 4 Phase 5: launch screen defaults dark/starless until non-button interaction wakes stars", () => {
  const src = readFileSync(new URL("./world/IntroSky.jsx", import.meta.url), "utf8");
  assert.match(src, /starsAwakeRef = useRef\(false\)/, "stars start asleep by default");
  const pre = src.indexOf('if (intro.phase === "pre")');
  assert.ok(pre > 0);
  const block = src.slice(pre, src.indexOf("const overlay = flightOverlay", pre));
  assert.match(block, /if \(starsAwakeRef\.current && fadeRef\.current > 0\)/, "stars only render once woken");
  assert.match(block, /gl\.clear\(\)/);
});

test("Round 4 Phase 5: loading... has three tightly kerned static periods and single SR label, zero-shift center grow", () => {
  const app = readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  assert.ok(app.includes('<span className="sr-only">loading...</span>'));
  assert.ok(app.includes('--glow-x'));
  const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
  assert.ok(css.includes(".city-wordmark--grow"));
  assert.ok(css.includes("translate(-50%, -50%) scale(1.65)"));
});

test("Round 4 Phase 5: Dude starts just in front of the record, outside VINYL_RADIUS", () => {
  const [sx, sz] = playerConfig.start;
  const dist = Math.hypot(sx, sz);
  assert.ok(dist > VINYL_RADIUS, `start dist ${dist} must be outside VINYL_RADIUS (${VINYL_RADIUS})`);
});

test("intro flight reaches done so launch can unlock the city", () => {
  resetIntro("pre");
  assert.equal(beginFlight({ reduced: false }), true);
  for (let i = 0; i < 400; i++) advanceIntro(1 / 60);
  assert.equal(finishIntro(), true);
  assert.equal(intro.phase, "done");
});
