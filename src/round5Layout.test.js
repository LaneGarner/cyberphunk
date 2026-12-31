import test from "node:test";
import assert from "node:assert/strict";
import { FOUNTAINS, STREETS, districtColliders, fountainBoxes, lampSpots, streetRect } from "./world/cityLayout.js";
import { playerColliders, roofSlabs, streetPropColliders } from "./world/city.js";
import { LOOP_SUPPORTS, LOOP_TRAIN_COLLIDERS, STATION_PLATFORMS, TRACK_Y } from "./world/loopTrain.js";
import { SPACE_SIGN_SPECS, signSpot } from "./world/signsAndWindows.js";
import { builtSpaces, spaces } from "./config.js";
import { parsePlace, placeAt } from "./places.js";
import { MAP_LANDMARKS, landmarkBySlug, mapTargets } from "./mapData.js";
import { ROOF_ELEVATOR_ZONE } from "./world/rooftopPool.js";
import { CHARGER_POST_COLLIDERS } from "./world/vehicles.js";

const overlaps = (a, b) => a.minX < b.maxX - 1e-9 && a.maxX > b.minX + 1e-9 && a.minZ < b.maxZ - 1e-9 && a.maxZ > b.minZ + 1e-9;
const inBox = (b, x, z) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
const roads = STREETS.map((s) => ({ id: s.id, ...streetRect(s) }));
const at = (b) => `${b.minX.toFixed(1)},${b.minZ.toFixed(1)}`;
const level = (s) => (s.bounds.minY != null ? s.bounds.minY + 1 : 0);

test("no fountain, train support, prop or sign sits in a road's driving area", () => {
  const check = (label, b) => {
    for (const r of roads) assert.ok(!overlaps(b, r), `${label} at ${at(b)} is in the ${r.id} driving lanes`);
  };
  for (const f of FOUNTAINS) for (const b of fountainBoxes(f)) check(f.id, b);
  for (const b of LOOP_TRAIN_COLLIDERS) check("train support", b);
  for (const [x, z] of LOOP_SUPPORTS) check("train support", { minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.4, maxZ: z + 0.4 });
  for (const p of STATION_PLATFORMS) check(`${p.id} lift kiosk`, { minX: p.kiosk[0] - 1, maxX: p.kiosk[0] + 1, minZ: p.kiosk[1] - 1, maxZ: p.kiosk[1] + 1 });
  for (const b of [...districtColliders, ...streetPropColliders]) check("prop", b);
  for (const b of CHARGER_POST_COLLIDERS) check("charger", b);
  for (const [x, z] of lampSpots()) check("lamp", { minX: x - 0.2, maxX: x + 0.2, minZ: z - 0.2, maxZ: z + 0.2 });
  for (const s of builtSpaces) {
    if (!SPACE_SIGN_SPECS[s.slug]) continue;
    const [x, z] = signSpot(s);
    check(`${s.slug} sign`, { minX: x - 1.9, maxX: x + 1.9, minZ: z - 1.9, maxZ: z + 1.9 });
  }
});

test("every station canopy stands on real posts and its landable surface is exactly the visible slab", () => {
  assert.ok(STATION_PLATFORMS.length >= 3);
  for (const p of STATION_PLATFORMS) {
    const { canopy: c, deck: d } = p;
    for (const [label, s] of [["canopy", c], ["platform", d]]) {
      const slab = roofSlabs.find((r) => r.minX === s.minX && r.maxX === s.maxX && r.minZ === s.minZ && r.maxZ === s.maxZ);
      assert.ok(slab, `${p.id} ${label} has no landable surface`);
      assert.equal(slab.height, s.maxY, `${p.id} ${label} lands at the wrong height`);
      assert.ok(Math.abs(slab.minY - s.minY) < 1e-9, `${p.id} ${label} landable slab is thicker than drawn`);
      assert.ok(playerColliders.includes(slab));
    }
    assert.equal(d.maxY, TRACK_Y);
    assert.ok(p.posts.length >= 4, `${p.id} canopy has ${p.posts.length} posts`);
    for (const q of p.posts) {
      assert.ok(inBox(c, q.x, q.z) && inBox(d, q.x, q.z), `${p.id} post at ${q.x},${q.z} is not under its canopy on the platform`);
      assert.equal(q.minY, d.maxY, `${p.id} post does not stand on the platform`);
      assert.equal(q.maxY, c.minY, `${p.id} post does not reach the canopy`);
      assert.ok(LOOP_TRAIN_COLLIDERS.some((b) => inBox(b, q.x, q.z) && b.minY === q.minY && b.height === q.maxY), `${p.id} post is not solid`);
    }
  }
});

test("every place's map spawn lands just inside its entrance, facing in, with the camera behind", () => {
  for (const t of mapTargets.filter((x) => x.kind === "space")) {
    const s = spaces.find((x) => x.slug === t.id);
    const [x, z] = t.land;
    assert.deepEqual(t.land, s.spawn);
    assert.equal(placeAt(x, z, spaces, level(s)), s.slug, `${s.slug} spawn is not inside it`);
    assert.equal(placeAt(...s.entrance, spaces, level(s)), null, `${s.slug} entrance is not outside it`);
    const [dx, dz] = [x - s.entrance[0], z - s.entrance[1]];
    const len = Math.hypot(dx, dz);
    // The pool is reached by the gym elevator: its spawn is the roof landing.
    if (s.slug === "rooftop-pool") assert.ok(Math.hypot(x - (ROOF_ELEVATOR_ZONE.minX + ROOF_ELEVATOR_ZONE.maxX) / 2, z - (ROOF_ELEVATOR_ZONE.minZ + ROOF_ELEVATOR_ZONE.maxZ) / 2) < 5, "pool spawn is not at the elevator landing");
    // Outdoor places land facing their main feature instead.
    else if (!s.outdoor) assert.ok(len > 0.5 && len < 12, `${s.slug} spawn is ${len.toFixed(1)} from its entrance`);
    const inward = (Math.sin(t.facing) * dx + Math.cos(t.facing) * dz) / len;
    assert.ok(inward > (s.outdoor ? 0 : 0.7), `${s.slug} spawn does not face in (${inward.toFixed(2)})`);
    assert.ok(Math.abs(Math.cos(t.cameraYaw - t.facing) + 1) < 1e-9, `${s.slug} camera is not behind the figure`);
  }
  for (const m of MAP_LANDMARKS) {
    assert.ok(inBox(m.box, ...m.land), `${m.id} lands outside its area`);
    assert.ok(Math.abs(Math.cos(m.cameraYaw - m.facing) + 1) < 1e-9, `${m.id} camera is not behind the figure`);
  }
});

test("deep links: ?place=music-hall opens the hall, ?place=basketball-court and ?place=park land on the map spots", () => {
  assert.deepEqual(parsePlace("?place=music-hall", spaces), { realm: "city", place: "hall", built: true });
  assert.deepEqual(parsePlace("?place=hall", spaces), { realm: "city", place: "hall", built: true });
  for (const slug of ["basketball-court", "park"]) {
    assert.deepEqual(parsePlace(`?place=${slug}`, spaces, MAP_LANDMARKS), { realm: "city", place: null, landmark: slug });
    const mark = landmarkBySlug(slug);
    assert.ok(mark && mapTargets.includes(mark), `${slug} is not a map place`);
    assert.equal(mark.name, mark.name.toLowerCase());
    assert.equal(placeAt(...mark.land, spaces), null);
  }
  const court = landmarkBySlug("basketball-court");
  assert.ok(inBox(court.box, ...court.land));
});
