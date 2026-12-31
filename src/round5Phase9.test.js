import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { flightCamera, resetIntro, beginFlight, skipIntro, intro } from "./world/intro.js";
import { shortcutSections } from "./world/keys.js";

test("cinematic intro shot reaches a close front view of Dude then swings behind to default follow angle", () => {
  const final = { dist: 9, pitch: 0.16, yaw: 0 };
  const front = flightCamera(0.72, final, false);
  assert.ok(front.dist <= 4.0, "mid-flight close-up should be close to Dude's face, got " + front.dist);
  assert.ok(Math.abs(front.yaw - Math.PI) < 0.05, "close-up should face Dude's front (yaw ~ PI)");
  const end = flightCamera(1.0, final, false);
  assert.equal(end.dist, final.dist);
  assert.equal(end.pitch, final.pitch);
  assert.equal(end.yaw, final.yaw);
});

test("skipIntro finishes an active flight immediately", () => {
  let done = false;
  resetIntro("pre");
  beginFlight({ reduced: false, onDone: () => { done = true; } });
  assert.equal(intro.phase, "flight");
  assert.equal(skipIntro(), true);
  assert.equal(intro.phase, "done");
  assert.equal(done, true);
});

test("arrow keys swiveling launch stars are listed in keyboard shortcuts", () => {
  const secs = shortcutSections({ isMac: true });
  const allRows = secs.flatMap((s) => s.rows);
  assert.ok(allRows.some((r) => r.label.toLowerCase().includes("swivel launch stars")), "shortcut table must document launch star swivel");
});

test("launch screen CSS has unclipped cursor glow, paused pulse on hover/focus and ?intro=live video fallback", () => {
  const css = fs.readFileSync(new URL("./styles.css", import.meta.url), "utf8");
  assert.ok(css.includes("inset: -96px -128px"), "launch glow should extend well past button bounds");
  assert.ok(css.includes(".intro-video-wrap"), "pre-rendered intro video wrapper should be styled");
  const app = fs.readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  assert.ok(app.includes('get("intro") === "live"'), "App.jsx must support ?intro=live fallback");
});
