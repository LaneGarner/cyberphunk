import test from "node:test";
import assert from "node:assert/strict";
import { playerColliders, roofSlabs, spaceCeilings, spaceExtents, cityBuildings } from "./world/city.js";
import { supportHeightAt, sweepVertical, canPassRoofs, aboveCeiling, ROOF_PASS_TAPS } from "./world/collision.js";
import { stepJump as stepJumpMotion, createJump as createJumpMotion, triggerJump as triggerJumpMotion, HOLD_TO_FLY_TAPS } from "./world/motion.js";

function dropOnto(x, z, top) {
  const jump = createJumpMotion();
  jump.air = true;
  jump.vy = -2;
  let y = top + 12;
  for (let i = 0; i < 400; i++) {
    const prev = y;
    const floor = supportHeightAt(x, z, y, 0, playerColliders, 0.4);
    const res = stepJumpMotion(jump, y, floor, 1 / 30);
    const swept = sweepVertical(x, z, prev, res.y, playerColliders, 0.4);
    y = swept.landed ? swept.y : res.y;
    if (swept.landed || res.landed) return y;
    if (!jump.air && res.landed) return y;
  }
  return y;
}

test("dropping from above lands on every building roof", () => {
  const misses = [];
  for (const t of cityBuildings) {
    const b = t.box;
    const x = (b.minX + b.maxX) / 2;
    const z = (b.minZ + b.maxZ) / 2;
    const y = dropOnto(x, z, b.height);
    if (Math.abs(y - b.height) > 0.45) misses.push({ kind: "block", height: b.height, y });
  }
  for (const roof of roofSlabs) {
    const x = (roof.minX + roof.maxX) / 2;
    const z = (roof.minZ + roof.maxZ) / 2;
    const y = dropOnto(x, z, roof.height);
    if (y < roof.height - 0.45) misses.push({ kind: roof.slug, height: roof.height, y: +y.toFixed(2) });
  }
  assert.deepEqual(misses, []);
});

test("jumping up inside a space hits the ceiling", () => {
  const slug = "coffee-shop";
  const ceil = spaceCeilings[slug];
  const box = spaceExtents[slug][0];
  const x = (box.minX + box.maxX) / 2;
  const z = (box.minZ + box.maxZ) / 2;
  const roof = roofSlabs.find((r) => r.slug === slug);
  const prev = roof.minY - 1.74 - 0.3;
  const next = roof.minY - 1.74 + 0.6;
  const swept = sweepVertical(x, z, prev, next, playerColliders, 0.4);
  assert.equal(swept.hitCeiling, true);
  assert.ok(swept.y <= roof.minY - 1.74 + 0.02);
});

function flyUpInside(slug, taps) {
  const box = spaceExtents[slug][0];
  const x = (box.minX + box.maxX) / 2;
  const z = (box.minZ + box.maxZ) / 2;
  const roof = roofSlabs.find((r) => r.slug === slug);
  const jump = createJumpMotion();
  for (let i = 0; i < taps; i++) triggerJumpMotion(jump, 0, 0, { now: i * 0.2 });
  let y = 0;
  let bonked = false;
  let wentThrough = false;
  let released = false;
  const top = supportHeightAt(x, z, 1e4, 0, playerColliders, 0.4);
  for (let i = 0; i < 60 * 12; i++) {
    const prev = y;
    // Hold to cruise up (giving up after a bonk), then let go once over the roof.
    if (y >= top + 1.5 || bonked) released = true;
    const hold = !released;
    const floor = supportHeightAt(x, z, y, 0, playerColliders, 0.4);
    const res = stepJumpMotion(jump, y, floor, 1 / 60, { holdJump: hold });
    const swept = sweepVertical(x, z, prev, res.y, playerColliders, 0.4, undefined, { passRoofs: canPassRoofs(jump) });
    if (swept.landed && res.y <= swept.y + 0.02) {
      y = swept.y;
      jump.air = false;
      jump.vy = 0;
      break;
    }
    if (swept.hitCeiling) {
      bonked = true;
      y = swept.y;
      jump.vy = Math.min(jump.vy, 0);
    } else y = res.y;
    if (res.landed) break;
    if (y >= roof.height + 0.5) wentThrough = true;
  }
  return { y, bonked, wentThrough, roof, x, z };
}

test("6 taps: flying up inside a space bonks the ceiling; 7 taps: passes out through the roof and lands on top", () => {
  for (const slug of ["coffee-shop", "pizzeria", "gym"]) {
    if (!roofSlabs.some((r) => r.slug === slug)) continue;
    const six = flyUpInside(slug, HOLD_TO_FLY_TAPS - 1);
    assert.equal(six.bonked, true, `${slug}: 6 taps bonk the ceiling`);
    assert.equal(six.wentThrough, false, `${slug}: 6 taps stay inside`);
    assert.ok(six.y < six.roof.minY, `${slug}: back down inside`);

    const seven = flyUpInside(slug, HOLD_TO_FLY_TAPS);
    assert.equal(seven.bonked, false, `${slug}: 7 taps pass the ceiling`);
    assert.equal(seven.wentThrough, true, `${slug}: out into open sky`);
    const top = supportHeightAt(seven.x, seven.z, 1e4, 0, playerColliders, 0.4);
    assert.ok(top >= seven.roof.height);
    assert.ok(Math.abs(seven.y - top) < 0.05, `${slug}: lands on the roof top from above (${seven.y} vs ${top})`);
  }
  assert.equal(ROOF_PASS_TAPS, HOLD_TO_FLY_TAPS);
  const j = createJumpMotion();
  j.air = true;
  j.boosts = 7;
  assert.equal(canPassRoofs(j), true);
  j.rideHop = true;
  assert.equal(canPassRoofs(j), false, "never from a bike hop");
});

test("passing out through the roof leaves the place (music, map and hints follow the place)", async () => {
  const { spaces } = await import("./config.js");
  const { createPlaceTracker, capPlacesAtCeilings } = await import("./places.js");
  const slug = "coffee-shop";
  const sp = spaces.find((s) => s.slug === slug);
  const tracker = createPlaceTracker(capPlacesAtCeilings(spaces, spaceCeilings));
  const [x, z] = sp.center;
  tracker.update(x, z, 0, 0);
  assert.equal(tracker.place, slug);
  assert.equal(aboveCeiling(slug, spaceCeilings[slug] - 1, spaceCeilings), false);
  assert.equal(tracker.update(x, z, 1, spaceCeilings[slug] - 1), false, "still inside below the ceiling");
  assert.equal(aboveCeiling(slug, spaceCeilings[slug] + 0.1, spaceCeilings), true);
  assert.equal(tracker.update(x, z, 2, spaceCeilings[slug] + 0.1), true, "out through the roof");
  assert.equal(tracker.place, null);
  assert.equal(tracker.update(x, z, 3, spaceCeilings[slug]), false, "standing on the roof is outside");
  // Stacked places still work: the rooftop above the pizzeria.
  const pizza = spaces.find((s) => s.slug === "pizzeria");
  const t2 = createPlaceTracker(capPlacesAtCeilings(spaces, spaceCeilings));
  t2.update(pizza.center[0], pizza.center[1], 0, 0);
  assert.equal(t2.place, "pizzeria");

  const fs = await import("node:fs");
  const scene = fs.readFileSync(new URL("./world/CityScene.jsx", import.meta.url), "utf8");
  assert.match(scene, /createPlaceTracker\(TRACKED_PLACES\)/);
  assert.match(scene, /aboveCeiling\(r\.slug, p\.y, spaceCeilings\) && camPos\[1\] >= roofY \+ 0\.2/, "roof cut away for the camera until it is above it");
});
