import test from "node:test";
import assert from "node:assert/strict";
import { createQualityScaler, QUALITY_TIERS } from "./world/qualityScaler.js";

test("quality scaler steps down under sustained low FPS and back up when smooth", () => {
  const q = createQualityScaler({ initialTier: 2 });
  assert.equal(q.tier, 2);
  assert.equal(q.spec.bloom, true);
  // Warm past initial cooldown + sustained 20 FPS -> drops to tier 1 (medium), then tier 0 (low)
  for (let i = 0; i < 120; i++) q.step(1 / 20);
  assert.equal(q.tier, 1, "should step down to medium under 20 FPS");
  assert.equal(q.spec.bloom, false);
  for (let i = 0; i < 160; i++) q.step(1 / 20);
  assert.equal(q.tier, 0, "should step down to low under continued 20 FPS");
  assert.equal(q.spec.shadows, false);
  assert.ok(q.spec.waterQuality < QUALITY_TIERS[2].waterQuality);
  // Sustained 60 FPS recovers back up to tier 1 and then tier 2
  for (let i = 0; i < 650; i++) q.step(1 / 60);
  assert.equal(q.tier, 1, "should recover to medium at 60 FPS");
  for (let i = 0; i < 650; i++) q.step(1 / 60);
  assert.equal(q.tier, 2, "should recover to high at 60 FPS");
});
