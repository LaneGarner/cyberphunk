import test from "node:test";
import assert from "node:assert/strict";
import { parsePlace, placeAt, placeUrl, isInside } from "./places.js";
import { spaces, builtSpaces } from "./config.js";

const PLACEHOLDERS = ["rooftop", "noodle-alley", "record-shop"];

test("declares all 9 spaces as built", () => {
  assert.equal(spaces.length, 9);
  assert.equal(builtSpaces.length, 9);
  assert.equal(spaces.filter((s) => s.status !== "built").length, 0);
});

test("every built space has a valid centre, bounds, spawn, slotDir and placeholder", () => {
  for (const s of builtSpaces) {
    const { bounds: b } = s;
    assert.ok(Array.isArray(s.center) && s.center.length === 2 && s.center.every(Number.isFinite), `${s.slug} center`);
    assert.ok(b && b.minX < b.maxX && b.minZ < b.maxZ, `${s.slug} bounds`);
    assert.ok(isInside(b, s.center[0], s.center[1]), `${s.slug} center inside bounds`);
    assert.ok(Array.isArray(s.spawn) && isInside(b, s.spawn[0], s.spawn[1]), `${s.slug} spawn inside bounds`);
    assert.equal(s.slotDir, `public/stems/${s.slug}/`);
    assert.ok(PLACEHOLDERS.includes(s.placeholder), `${s.slug} placeholder ${s.placeholder}`);
    assert.ok(s.innerRadius < s.outerRadius && s.volume > 0 && s.bpm > 0 && s.bars > 0);
  }
});

test("space bounds never overlap and centres sit at least 35 units apart", () => {
  for (const a of builtSpaces) {
    for (const b of builtSpaces) {
      if (a === b) continue;
      const A = a.bounds;
      const B = b.bounds;
      const overlap = A.minX < B.maxX && A.maxX > B.minX && A.minZ < B.maxZ && A.maxZ > B.minZ;
      assert.ok(!overlap, `${a.slug} overlaps ${b.slug}`);
      const d = Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1]);
      assert.ok(d >= 35, `${a.slug} and ${b.slug} only ${d.toFixed(1)} apart`);
    }
  }
});

test("parses every supported ?place= link", () => {
  for (const s of spaces) {
    assert.deepEqual(parsePlace(`?place=${s.slug}`, spaces), { realm: "city", place: s.slug, built: true });
    assert.equal(parsePlace(`?place=${s.slug.toUpperCase()}`, spaces).place, s.slug);
  }
  assert.deepEqual(parsePlace("?place=origin", spaces), { realm: "origin", place: "origin" });
  assert.deepEqual(parsePlace("?place=hidden", spaces), { realm: "hidden", place: "hidden" });
  assert.deepEqual(parsePlace("?realm=hidden", spaces), { realm: "hidden", place: "hidden" });
  assert.deepEqual(parsePlace("?place=nowhere", spaces), { realm: "city", place: null });
  assert.deepEqual(parsePlace("", spaces), { realm: "city", place: null });
});

test("finds the built space at its centre and spawn", () => {
  for (const s of builtSpaces) {
    assert.equal(placeAt(s.center[0], s.center[1], spaces), s.slug);
    assert.equal(placeAt(s.spawn[0], s.spawn[1], spaces), s.slug);
  }
  assert.equal(placeAt(0, 0, spaces), null);
  assert.equal(placeAt(0, 28, spaces), null);
});

test("builds clean replaceState URLs", () => {
  assert.equal(placeUrl("https://x.test/?realm=hidden&debug=1", "rooftop"), "/?debug=1&place=rooftop");
  assert.equal(placeUrl("https://x.test/?place=rooftop", null), "/");
  assert.equal(placeUrl("https://x.test/", "pier-lighthouse"), "/?place=pier-lighthouse");
});
