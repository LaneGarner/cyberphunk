import test from "node:test";
import assert from "node:assert/strict";
import { computeMix } from "./mix.js";
import { stems, drone, filter } from "./config.js";

test("wide view plays ambient drone and keeps district grooves very low", () => {
  const m = computeMix({ targetX: 0, targetZ: 0, cameraDist: 86, stems, drone, filter });
  assert.ok(m.droneLevel > 0.65, `expected high drone, got ${m.droneLevel}`);
  for (const s of stems) {
    assert.ok(m.levels[s.id] < 0.05, `expected quiet ${s.id} in wide view, got ${m.levels[s.id]}`);
  }
  assert.equal(m.activeDistrict, null);
  assert.ok(m.filterHz < 1100);
});

test("mid zoom over guitar district brings in guitar groove and lowers drone", () => {
  const m = computeMix({ targetX: 26, targetZ: 20, cameraDist: 38, stems, drone, filter });
  assert.ok(m.droneLevel < 0.5, `expected lower drone, got ${m.droneLevel}`);
  assert.ok(m.levels.guitar > 0.5, `expected strong guitar, got ${m.levels.guitar}`);
  assert.ok(m.levels.guitar > m.levels.keys, "guitar should lead over opposite district keys");
  assert.equal(m.activeDistrict, "guitar");
});

test("close zoom over bass district pulls bass forward solo-ish and opens filter", () => {
  const m = computeMix({ targetX: 26, targetZ: -22, cameraDist: 12, stems, drone, filter });
  assert.ok(m.droneLevel < 0.12, `expected minimal drone up close, got ${m.droneLevel}`);
  assert.ok(m.levels.bass > 0.8, `expected solo-ish bass, got ${m.levels.bass}`);
  assert.ok(m.levels.drums < 0.05, `expected distant drums ducked, got ${m.levels.drums}`);
  assert.ok(m.levels.guitar < 0.1, `expected guitar ducked up close to bass, got ${m.levels.guitar}`);
  assert.equal(m.activeDistrict, "bass");
  assert.ok(m.filterHz > 14000);
});
