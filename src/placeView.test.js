import test from "node:test";
import assert from "node:assert/strict";
import { buildingAABBs, groundHeightAt, spaceCeilings, spaceInteriors } from "./world/city.js";
import { clearOrbit, CAMERA_MIN_GAP } from "./world/cameraClearance.js";
import { placeEntryDistance, placeStartView } from "./world/placeView.js";
import { builtSpaces, cameraConfig, playerConfig } from "./config.js";

// Same camera placement as the rig's follow camera.
function cameraAt(space, view, portrait) {
  const [x, z] = space.spawn;
  const g = groundHeightAt(x, z, (space.bounds.minY ?? 0) + 1);
  const headY = g + 1.2 * playerConfig.scale;
  const want = Math.max(CAMERA_MIN_GAP, view.dist * (portrait ? 1.18 : 1));
  const clear = clearOrbit({ head: [x, headY, z], yaw: view.yaw, pitch: view.pitch, dist: want, boxes: buildingAABBs, maxPitch: cameraConfig.maxPitch });
  const cp = Math.cos(clear.pitch);
  const dir = [Math.sin(view.yaw) * cp, Math.sin(clear.pitch), Math.cos(view.yaw) * cp];
  const d = clear.dist;
  return [x + dir[0] * d, Math.max(headY + dir[1] * d, g + cameraConfig.minHeightAbovePlayer), z + dir[2] * d];
}

test("outdoor spaces (no walls, no ceiling) get a valid start view and entry distance", () => {
  const { minDistance, placeDistance, minPitch, placePitch } = cameraConfig;
  // An open-air space on the empty backstage lot, its gate on the North street side.
  const park = { slug: "test-park", outdoor: true, spawn: [0, -72], entrance: [0, -56] };
  const valid = (view, where) => {
    assert.ok([view.yaw, view.pitch, view.dist].every(Number.isFinite), `${where} ${JSON.stringify(view)}`);
    assert.ok(view.dist >= minDistance && view.dist <= placeDistance, `${where} distance ${view.dist}`);
    assert.ok(view.pitch >= minPitch && view.pitch <= placePitch, `${where} pitch ${view.pitch}`);
  };
  const open = placeStartView(park.slug, { space: park });
  valid(open, "open lot");
  // Nothing overhead and no walls: the full place view, looking back at the gate.
  assert.equal(open.pitch, placePitch);
  assert.equal(open.dist, placeDistance);
  assert.ok(Math.abs(open.yaw - Math.atan2(0, -16)) < 1e-9);
  assert.equal(placeEntryDistance(park.slug, { space: park }), placeDistance);

  // A tree behind the spawn still shortens the view; a missing ceiling never clamps it.
  const tree = { minX: -1, maxX: 1, minZ: -84, maxZ: -82, height: 9 };
  const blocked = placeStartView(park.slug, { space: park, colliders: [tree] });
  valid(blocked, "behind a tree");
  assert.ok(blocked.dist < placeDistance);

  // Built spaces viewed as roofless (no interior box, no ceiling) never crash either.
  for (const s of builtSpaces) valid(placeStartView(s.slug, { interior: null, ceiling: null }), `${s.slug} roofless`);
});

test("deep-link camera starts inside every space, below its roof, across from the doorway", () => {
  assert.equal(builtSpaces.length, 18);
  for (const space of builtSpaces) {
    const view = placeStartView(space.slug);
    const box = spaceInteriors[space.slug];
    assert.ok(view.dist >= cameraConfig.minDistance && view.dist <= cameraConfig.placeDistance, `${space.slug} distance ${view.dist}`);
    assert.ok(view.pitch >= cameraConfig.minPitch && view.pitch <= cameraConfig.placePitch, `${space.slug} pitch ${view.pitch}`);

    for (const portrait of [false, true]) {
      const [cx, cy, cz] = cameraAt(space, view, portrait);
      const where = `${space.slug} (${portrait ? "portrait" : "landscape"}) camera at ${[cx, cy, cz].map((v) => v.toFixed(2))}`;
      if (!space.outdoor) {
        assert.ok(cx > box.minX && cx < box.maxX && cz > box.minZ && cz < box.maxZ, `${where} is outside the walls`);
        assert.ok(cy < spaceCeilings[space.slug], `${where} is above the roof`);
      }

      // On the far side of the spawn from the doorway, looking back toward it.
      const [sx, sz] = space.spawn;
      const [ex, ez] = space.entrance;
      assert.ok((cx - sx) * (ex - sx) + (cz - sz) * (ez - sz) < 0, `${where} is on the doorway side`);
    }
  }
});
