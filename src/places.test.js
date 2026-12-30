import test from "node:test";
import assert from "node:assert/strict";
import { parsePlace, placeAt, placeUrl } from "./places.js";
import { spaces, builtSpaces } from "./config.js";

test("declares 3 built and 6 planned spaces", () => {
  assert.equal(builtSpaces.length, 3);
  assert.equal(spaces.filter((s) => s.status === "planned").length, 6);
});

test("parses every supported ?place= link", () => {
  assert.deepEqual(parsePlace("?place=rooftop", spaces), { realm: "city", place: "rooftop", built: true });
  assert.equal(parsePlace("?place=noodle-alley", spaces).place, "noodle-alley");
  assert.equal(parsePlace("?place=record-shop", spaces).place, "record-shop");
  assert.deepEqual(parsePlace("?place=origin", spaces), { realm: "origin", place: "origin" });
  assert.deepEqual(parsePlace("?place=hidden", spaces), { realm: "hidden", place: "hidden" });
  assert.deepEqual(parsePlace("?realm=hidden", spaces), { realm: "hidden", place: "hidden" });
  assert.equal(parsePlace("?place=pawn-shop", spaces).built, false);
  assert.deepEqual(parsePlace("?place=nowhere", spaces), { realm: "city", place: null });
  assert.deepEqual(parsePlace("", spaces), { realm: "city", place: null });
});

test("finds the built space at a position", () => {
  for (const s of builtSpaces) assert.equal(placeAt(s.center[0], s.center[1], spaces), s.slug);
  assert.equal(placeAt(0, 0, spaces), null);
});

test("builds clean replaceState URLs", () => {
  assert.equal(placeUrl("https://x.test/?realm=hidden&debug=1", "rooftop"), "/?debug=1&place=rooftop");
  assert.equal(placeUrl("https://x.test/?place=rooftop", null), "/");
});
