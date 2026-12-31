import test from "node:test";
import assert from "node:assert/strict";
import { boxAt, clearOrbit, CAMERA_MIN_GAP } from "./world/cameraClearance.js";
import { buildingAABBs, groundHeightAt, spaceInteriors } from "./world/city.js";
import { placeEntryDistance } from "./world/placeView.js";
import { builtSpaces, cameraConfig, playerConfig } from "./config.js";

const { maxPitch, minPitch, minDistance, maxDistance, placeDistance } = cameraConfig;

function camPoint(head, yaw, { dist, pitch }) {
  const cp = Math.cos(pitch);
  return [head[0] + Math.sin(yaw) * cp * dist, head[1] + Math.sin(pitch) * dist, head[2] + Math.cos(yaw) * cp * dist];
}

test("a building between camera and figure leaves the chosen view alone", () => {
  // Tall block right behind the figure; the camera floats beyond it, outside the block.
  const wall = { minX: -5, maxX: 5, minZ: 3, maxZ: 6, height: 40 };
  const view = clearOrbit({ head: [0, 1.7, 0], yaw: 0, pitch: 0.3, dist: 30, boxes: [wall], maxPitch });
  assert.deepEqual(view, { dist: 30, pitch: 0.3, way: null });
});

test("a camera inside a building moves out of it, never into the pill", () => {
  const block = { minX: -10, maxX: 10, minZ: 8, maxZ: 30, height: 12 };
  const head = [0, 1.7, 0];
  for (const dist of [10, 15, 22]) {
    const view = clearOrbit({ head, yaw: 0, pitch: 0.3, dist, boxes: [block], maxPitch });
    assert.notEqual(view.way, null);
    assert.ok(view.dist >= CAMERA_MIN_GAP, `dist ${view.dist}`);
    assert.equal(boxAt(...camPoint(head, 0, view), [block]), null, `camera still inside at ${dist}`);
  }
});

test("pressed against a tall tower, the camera rises over it rather than zooming to the figure", () => {
  const tower = { minX: -10, maxX: 10, minZ: 0.7, maxZ: 20, height: 60 };
  const head = [0, 1.7, 0];
  const view = clearOrbit({ head, yaw: 0, pitch: 0.35, dist: 12, boxes: [tower], maxPitch });
  assert.ok(view.dist >= CAMERA_MIN_GAP);
  assert.equal(boxAt(...camPoint(head, 0, view), [tower]), null);
});

test("anywhere in the city the camera ends up outside every building and clear of the pill", () => {
  let checked = 0;
  let moved = 0;
  for (let x = -156; x <= 156; x += 8) {
    for (let z = -156; z <= 156; z += 8) {
      if (Math.hypot(x, z) > cameraConfig.bounds) continue;
      const g = groundHeightAt(x, z);
      const head = [x, g + 1.2 * playerConfig.scale, z];
      if (boxAt(x, g + 0.5, z, buildingAABBs, 0.6)) continue;
      for (let i = 0; i < 4; i++) {
        const yaw = (i * Math.PI) / 2 + x * 0.013;
        const pitch = minPitch + ((i + 1) / 5) * (maxPitch - minPitch);
        const dist = [minDistance, 14, 30, maxDistance][i];
        const view = clearOrbit({ head, yaw, pitch, dist, boxes: buildingAABBs, maxPitch });
        checked++;
        if (view.way) moved++;
        assert.ok(view.dist >= CAMERA_MIN_GAP, `(${x}, ${z}) dist ${view.dist}`);
        assert.equal(boxAt(...camPoint(head, yaw, view), buildingAABBs), null, `(${x}, ${z}) yaw ${yaw.toFixed(2)} camera inside a building`);
      }
    }
  }
  assert.ok(checked > 1000 && moved > 0, `checked ${checked}, moved ${moved}`);
});

test("walking into a space glides to a comfortable distance that fits the room", () => {
  assert.equal(builtSpaces.length, 17);
  for (const space of builtSpaces) {
    const d = placeEntryDistance(space.slug);
    assert.ok(d >= minDistance && d <= placeDistance, `${space.slug} ${d}`);
    if (space.outdoor) { assert.equal(d, placeDistance, `${space.slug} outdoor distance`); continue; }
    const box = spaceInteriors[space.slug];
    assert.ok(d < Math.max(box.maxX - box.minX, box.maxZ - box.minZ), `${space.slug} ${d} is wider than the room`);
  }
});
