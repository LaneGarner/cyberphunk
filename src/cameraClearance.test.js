import test from "node:test";
import assert from "node:assert/strict";
import { boxAt, clearOrbit, CAMERA_MIN_GAP, SPRING_MIN_GAP, isSolidCameraBlocker, springArmTarget, stepSpringArm, segmentHitsBox, shouldCutawayWall } from "./world/cameraClearance.js";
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

test("spring arm pulls camera in front of a wall between figure and camera, and ignores thin props", () => {
  const wall = { minX: -5, maxX: 5, minZ: 4, maxZ: 6, height: 10 };
  const pole = { shape: "cylinder", minX: -0.2, maxX: 0.2, minZ: 3, maxZ: 3.4, height: 5.5 };
  const bench = { minX: -0.6, maxX: 0.6, minZ: 3, maxZ: 3.5, height: 0.9 };
  assert.equal(isSolidCameraBlocker(wall), true);
  assert.equal(isSolidCameraBlocker(pole), false);
  assert.equal(isSolidCameraBlocker(bench), false);

  const head = [0, 1.7, 0];
  const dir = [0, 0, 1];
  const hit = springArmTarget({ head, dir, want: 12, boxes: [wall, pole, bench] });
  assert.equal(hit.blocked, true);
  assert.ok(hit.dist >= SPRING_MIN_GAP && hit.dist < 4, `pulled in front of wall: ${hit.dist}`);
  assert.equal(boxAt(0, 1.7, hit.dist, [wall]), null, "camera is not inside wall");

  // With only thin props, spring arm leaves distance untouched.
  const clear = springArmTarget({ head, dir, want: 12, boxes: [pole, bench] });
  assert.equal(clear.blocked, false);
  assert.equal(clear.dist, 12);
});

test("spring arm smooths fast in, slow out, and applies edge hysteresis", () => {
  const pullIn = stepSpringArm(12, 3, 1 / 60);
  const easeOut = stepSpringArm(3, 12, 1 / 60);
  assert.ok(12 - pullIn > easeOut - 3, `fast in (${(12 - pullIn).toFixed(3)}) > slow out (${(easeOut - 3).toFixed(3)})`);
  assert.equal(stepSpringArm(12, 3, 1 / 60, { reducedMotion: true }), 3);

  // Hysteresis holds prevTarget when barely clearing by less than hysteresis.
  const wall = { minX: -5, maxX: 5, minZ: 6, maxZ: 8, height: 10 };
  const held = springArmTarget({ head: [0, 1.7, 0], dir: [0, 0, 1], want: 12, boxes: [wall], prevTarget: 5.3, hysteresis: 0.4 });
  assert.equal(held.dist, 5.3);
});

test("thin occluder segment hit and indoor cutaway detection", () => {
  const pole = { minX: -0.2, maxX: 0.2, minY: 0, height: 5, minZ: 3, maxZ: 3.4 };
  assert.equal(segmentHitsBox([0, 1.7, 0], [0, 2, 10], pole, 0.5), true);
  assert.equal(segmentHitsBox([5, 1.7, 0], [5, 2, 10], pole, 0.5), false);

  const wall = { minX: -4, maxX: 4, minY: 0, height: 6, minZ: 2.2, maxZ: 2.6 };
  assert.equal(shouldCutawayWall({ head: [0, 1.7, 0], dir: [0, 0, 1], want: 8, wallBox: wall }), true);
  assert.equal(shouldCutawayWall({ head: [0, 1.7, 0], dir: [0, 0, -1], want: 8, wallBox: wall }), false);
});

test("walking into a space glides to a comfortable distance that fits the room", () => {
  assert.equal(builtSpaces.length, 18);
  for (const space of builtSpaces) {
    const d = placeEntryDistance(space.slug);
    assert.ok(d >= minDistance && d <= placeDistance, `${space.slug} ${d}`);
    if (space.outdoor) { assert.equal(d, placeDistance, `${space.slug} outdoor distance`); continue; }
    const box = spaceInteriors[space.slug];
    assert.ok(d < Math.max(box.maxX - box.minX, box.maxZ - box.minZ), `${space.slug} ${d} is wider than the room`);
  }
});

test("Round 5 Phase 4: the low follow camera and the look-up never sink into the ground or buildings", async () => {
  const { cameraAboveGround, GROUND_CLEARANCE } = await import("./world/cameraClearance.js");
  const { splitFollowPitch } = await import("./world/view.js");
  assert.equal(cameraAboveGround(0.1, 0.5, 0), 0.5 + GROUND_CLEARANCE, "lifted over a rise behind");
  assert.equal(cameraAboveGround(4, 0, 0), 4, "untouched when clear");
  assert.equal(cameraAboveGround(1.6, 20, 0), 3 + GROUND_CLEARANCE, "a wall top is not ground");
  const { followPitch, orbitFloorPitch, minHeightAbovePlayer } = cameraConfig;
  let checked = 0;
  for (let x = -150; x <= 150; x += 10) {
    for (let z = -150; z <= 150; z += 10) {
      if (Math.hypot(x, z) > cameraConfig.bounds) continue;
      const g = groundHeightAt(x, z);
      if (boxAt(x, g + 0.5, z, buildingAABBs, 0.6)) continue;
      const head = [x, g + 1.2 * playerConfig.scale, z];
      for (const pitch of [followPitch, orbitFloorPitch, minPitch]) {
        const { orbit } = splitFollowPitch(pitch, orbitFloorPitch);
        const yaw = x * 0.021 + z * 0.013;
        const view = clearOrbit({ head, yaw, pitch: orbit, dist: minDistance, boxes: buildingAABBs, maxPitch });
        const [cx, cy0, cz] = camPoint(head, yaw, view);
        const cy = cameraAboveGround(Math.max(cy0, g + minHeightAbovePlayer), groundHeightAt(cx, cz, g + 1), g);
        checked++;
        assert.ok(cy >= Math.min(groundHeightAt(cx, cz, g + 1), g + 3) + GROUND_CLEARANCE - 1e-9, `(${x}, ${z}) under ground`);
        assert.equal(boxAt(cx, cy0, cz, buildingAABBs), null, `(${x}, ${z}) inside a building`);
      }
    }
  }
  assert.ok(checked > 400, `checked ${checked}`);
});

test("Round 5 Phase 4: a prop or tree between camera and Dude fades out and back; ground and floors never fade", async () => {
  const { createOccluderFader, isFadeableOccluder, OCCLUDER_FADE_TO } = await import("./world/cameraClearance.js");
  const tree = { name: "park-tree", box: { minX: -0.6, maxX: 0.6, minY: 0, height: 6, minZ: 3.4, maxZ: 4.6 } };
  const lamp = { name: "street-lamp", box: { minX: 5.8, maxX: 6.2, minY: 0, height: 5, minZ: 3.8, maxZ: 4.2 } };
  const awning = { name: "", box: { minX: -2, maxX: 2, minY: 2.6, height: 3.3, minZ: 1.5, maxZ: 2.5 } };
  const ground = { name: "ground", box: { minX: -50, maxX: 50, minY: -0.2, height: 0, minZ: -50, maxZ: 50 } };
  const floor = { name: "", box: { minX: -8, maxX: 8, minY: 0, height: 0.15, minZ: -8, maxZ: 8 } };
  const roomWall = { name: "", excluded: true, box: { minX: -4, maxX: 4, minY: 0, height: 4, minZ: 2, maxZ: 2.3 } };
  assert.equal(isFadeableOccluder(tree), true);
  assert.equal(isFadeableOccluder(awning), true);
  for (const never of [ground, floor, roomWall]) assert.equal(isFadeableOccluder(never), false);

  const fader = createOccluderFader([tree, lamp, awning, ground, floor, roomWall]);
  assert.ok(!fader.items.includes(ground) && !fader.items.includes(floor) && !fader.items.includes(roomWall));
  const head = [0, 1.74, 0];
  const chest = [0, 1, 0];
  const camBehindTree = [0, 2.4, 9];
  let prev = 1;
  for (let i = 0; i < 90; i++) {
    fader.update({ head, chest, cam: camBehindTree, dt: 1 / 60 });
    assert.ok(tree.opacity <= prev && prev - tree.opacity < 0.15, "smooth fade, no pop");
    prev = tree.opacity;
  }
  assert.ok(tree.opacity < OCCLUDER_FADE_TO + 0.02, `tree faded to ${tree.opacity}`);
  assert.equal(lamp.opacity, 1, "props off the sightline stay solid");

  // Camera swings clear: the tree eases back to fully solid.
  const camClear = [-9, 2.4, 0];
  prev = tree.opacity;
  for (let i = 0; i < 120; i++) {
    const changed = fader.update({ head, chest, cam: camClear, dt: 1 / 60 });
    assert.ok(tree.opacity >= prev && tree.opacity - prev < 0.15, "smooth return");
    assert.ok(!changed.includes(ground) && !changed.includes(floor));
    prev = tree.opacity;
  }
  assert.equal(tree.opacity, 1, "fully restored");

  // Shots / far zoom skip the check and restore anything faded.
  for (let i = 0; i < 60; i++) fader.update({ head, chest, cam: camBehindTree, dt: 1 / 60 });
  for (let i = 0; i < 120; i++) fader.update({ head, chest, cam: camBehindTree, dt: 1 / 60, skip: true });
  assert.equal(tree.opacity, 1);
  fader.update({ head, chest, cam: camBehindTree, dt: 1 / 60, reducedMotion: true });
  assert.equal(tree.opacity, OCCLUDER_FADE_TO, "instant under reduced motion");
});
