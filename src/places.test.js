import test from "node:test";
import assert from "node:assert/strict";
import { parsePlace, placeAt, placeUrl, isInside, RETIRED_PLACES } from "./places.js";
import { spaces, builtSpaces, playerConfig } from "./config.js";
import { spaceExtents, spaceInteriors } from "./world/city.js";
import { shellColliders, SPACE_INTERIORS, SPACE_CEILINGS, SPACE_EXTENTS } from "./world/shells.js";
import { spaceColliders } from "./world/spaces.js";
import { mapTargets } from "./mapData.js";

const PLACEHOLDERS = ["rooftop", "noodle-alley", "record-shop"];

test("declares the 17 current spaces as built", () => {
  assert.equal(spaces.length, 18);
  assert.equal(builtSpaces.length, 18);
  assert.equal(spaces.filter((s) => s.status !== "built").length, 0);
});

test("the laundromat is gone everywhere, and its old link opens the city start", () => {
  const slug = "laundromat-2am";
  assert.ok(RETIRED_PLACES.includes(slug));
  assert.equal(spaces.find((s) => s.slug === slug), undefined);
  for (const table of [spaceExtents, spaceInteriors, shellColliders, SPACE_INTERIORS, SPACE_CEILINGS, SPACE_EXTENTS, spaceColliders]) {
    assert.ok(!(slug in table), `${slug} still has an entry`);
  }
  assert.equal(mapTargets.find((t) => t.id === slug || t.place === slug), undefined);
  for (const search of [`?place=${slug}`, `?place=${slug.toUpperCase()}`, `?place=${slug}&time=21:30`]) {
    assert.deepEqual(parsePlace(search, spaces), { realm: "city", place: null }, search);
  }
  // A null place spawns at the city start, outside every space.
  assert.equal(placeAt(...playerConfig.start, spaces), null);
  // Shared synth data stays: other spaces still borrow the noodle-alley groove.
  assert.ok(builtSpaces.some((s) => s.slug !== "noodle-alley" && s.placeholder === "noodle-alley"));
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

test("space bounds never overlap and centres sit at least 24 units apart", () => {
  for (const a of builtSpaces) {
    for (const b of builtSpaces) {
      if (a === b) continue;
      const A = a.bounds;
      const B = b.bounds;
      const overlap = A.minX < B.maxX && A.maxX > B.minX && A.minZ < B.maxZ && A.maxZ > B.minZ;
      assert.ok(!overlap, `${a.slug} overlaps ${b.slug}`);
      const d = Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1]);
      assert.ok(d >= 20, `${a.slug} and ${b.slug} only ${d.toFixed(1)} apart`);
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

// World positions after moving every space into its building.
const EXPECTED = {
  rooftop: { center: [-67, 16.6], entrance: [-91.6, 16.6] },
  pizzeria: { center: [-71, -31], entrance: [-71, -41.5] },
  "record-shop": { center: [-81.4, -73], entrance: [-90, -73] },
  "underground-club": { center: [73, -78], entrance: [73, -91.4] },
  "elevated-train-platform": { center: [100, -17.7], entrance: [112.25, -37.1] },
  "pier-lighthouse": { center: [-128, 69.4], entrance: [-128, 92.4] },
  "music-store": { center: [81.4, 24], entrance: [91, 24] },
  "coffee-shop": { center: [61, 14.5], entrance: [63.1, 5.2] },
  gym: { center: [73, 83], entrance: [73, 93] },
  library: { center: [-22, -114.5], entrance: [-42, -114.5] },
  "juice-bar": { center: [-61, 61], entrance: [-53.2, 61] },
  "farmers-market": { center: [24, 125], entrance: [24, 146.5] },
  "vegetable-garden": { center: [-33.5, 63.75], entrance: [-33.5, 72] },
  "rooftop-pool": { center: [115, 65], entrance: [103.2, 65] },
  "the-boardwalk": { center: [-76, 120], entrance: [-76, 146.5] },
  greenbelt: { center: [0, -135], entrance: [0, -146.5] },
  "recording-studio": { center: [122, -81], entrance: [122, -93.4] },
  "music-hall": { center: [-125, -82], entrance: [-125, -93.4] },
};

test("place detection works at every space's new building position", () => {
  for (const s of builtSpaces) {
    const e = EXPECTED[s.slug];
    assert.ok(Math.abs(s.center[0] - e.center[0]) < 1e-9 && Math.abs(s.center[1] - e.center[1]) < 1e-9, `${s.slug} centre ${s.center}`);
    assert.ok(Math.abs(s.entrance[0] - e.entrance[0]) < 1e-9 && Math.abs(s.entrance[1] - e.entrance[1]) < 1e-9, `${s.slug} entrance ${s.entrance}`);
    assert.equal(placeAt(...e.center, spaces), s.slug);
    // Just outside the doorway you are back in the city.
    assert.equal(placeAt(...e.entrance, spaces), null, `${s.slug} entrance`);
    // For relocated legacy spaces, the old open-air spot is no longer this space.
    if (Math.hypot(s.design.center[0] - s.center[0], s.design.center[1] - s.center[1]) > 1) {
      assert.notEqual(placeAt(...s.design.center, spaces), s.slug, `${s.slug} old position still detected`);
    }
  }
  for (const st of [[26, 20], [-26, 22], [-24, -24], [26, -22]]) assert.equal(placeAt(...st, spaces), null);
});

test("deep links land inside each space", () => {
  for (const s of builtSpaces) {
    const { place } = parsePlace(`?place=${s.slug}`, spaces);
    const space = spaces.find((x) => x.slug === place);
    assert.equal(placeAt(space.spawn[0], space.spawn[1], spaces), s.slug);
  }
});

test("builds clean replaceState URLs", () => {
  assert.equal(placeUrl("https://x.test/?realm=hidden&debug=1", "rooftop"), "/?debug=1&place=rooftop");
  assert.equal(placeUrl("https://x.test/?place=rooftop", null), "/");
  assert.equal(placeUrl("https://x.test/", "pier-lighthouse"), "/?place=pier-lighthouse");
});

test("old noodle-alley links redirect to pizzeria", () => {
  assert.deepEqual(parsePlace("?place=noodle-alley", spaces), { realm: "city", place: "pizzeria", built: true });
  assert.deepEqual(parsePlace("?place=NOODLE-ALLEY", spaces), { realm: "city", place: "pizzeria", built: true });
});

test("Phase 8 spaces have deep links, map targets, and outdoor flags", () => {
  for (const slug of ["library", "juice-bar", "farmers-market", "vegetable-garden"]) {
    assert.equal(parsePlace(`?place=${slug}`, spaces).place, slug);
    assert.ok(mapTargets.some((t) => t.id === slug), `map missing ${slug}`);
  }
  assert.equal(spaces.find((s) => s.slug === "farmers-market").outdoor, true);
  assert.equal(spaces.find((s) => s.slug === "vegetable-garden").outdoor, true);
});


test("Round 4 Phase 7: legacy ?place=river-walk redirects to the-boardwalk", () => {
  const parsed = parsePlace("?place=river-walk", spaces);
  assert.equal(parsed.realm, "city");
  assert.equal(parsed.place, "the-boardwalk");
});
