import test from "node:test";
import assert from "node:assert/strict";
import {
  intro,
  resetIntro,
  beginFlight,
  advanceIntro,
  introProgress,
  finishIntro,
  flightCamera,
  flightOverlay,
  originalStarData,
  FLIGHT_SECONDS,
  REDUCED_FADE_SECONDS,
} from "./world/intro.js";
import { buildingAABBs, groundHeightAt } from "./world/city.js";
import { placeStartView } from "./world/placeView.js";
import { rayClamp } from "./world/collision.js";
import { builtSpaces, cameraConfig, playerConfig } from "./config.js";

test("original star field: 5000 grey points from r = 150 inward, sizes 2..4", () => {
  const { positions, colors, sizes } = originalStarData();
  assert.equal(sizes.length, 5000);
  let prev = Infinity;
  for (let i = 0; i < 5000; i++) {
    const r = Math.hypot(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    assert.ok(r <= 150 + 1e-3 && r <= prev + 1e-3 && r >= 100);
    prev = r;
    assert.ok(Math.abs(colors[i * 3] - 0.9) < 1e-6 && colors[i * 3] === colors[i * 3 + 2]);
    assert.ok(sizes[i] >= 2 && sizes[i] <= 4);
  }
});

test("flight lands exactly on the final view and runs on real time", () => {
  resetIntro("pre");
  let done = 0;
  assert.ok(beginFlight({ onDone: () => done++ }));
  assert.equal(intro.duration, FLIGHT_SECONDS);
  // 10 fps still takes FLIGHT_SECONDS of real time.
  let frames = 0;
  while (!finishIntro()) {
    advanceIntro(0.1);
    frames++;
  }
  assert.ok(Math.abs(frames * 0.1 - FLIGHT_SECONDS) <= 0.1 + 1e-9, `frames ${frames}`);
  assert.equal(done, 1);
  assert.equal(introProgress(), 1);
  const final = { dist: 7.5, pitch: 0.4, yaw: 0.1 };
  assert.deepEqual(
    (({ dist, pitch, yaw, look }) => ({ dist, pitch, yaw, look }))(flightCamera(1, final)),
    { ...final, look: 1 }
  );
  assert.deepEqual(flightOverlay(1), { veil: 0, stars: 0, dolly: 0 });
  assert.equal(beginFlight(), false, "never replays once done");
});

test("flight starts fully veiled under the stars and the gaze is on the horizon", () => {
  const o = flightOverlay(0);
  assert.equal(o.veil, 1);
  assert.equal(o.stars, 1);
  assert.equal(flightCamera(0, { dist: 7.5, pitch: 0.4, yaw: 0.1 }).look, 0);
});

test("reduced motion: a short fade, camera already on the final view", () => {
  resetIntro("pre");
  beginFlight({ reduced: true });
  assert.equal(intro.duration, REDUCED_FADE_SECONDS);
  const f = flightCamera(0.3, { dist: 22, pitch: 0.5, yaw: 1 }, true);
  assert.deepEqual([f.dist, f.pitch, f.yaw, f.look], [22, 0.5, 1, 1]);
  assert.equal(flightOverlay(0.5, true).dolly, 0);
  resetIntro("done");
});

// Samples the flown camera like the rig does and checks it never clips into a building.
function checkPath(start, final, level = null) {
  const headY = groundHeightAt(start[0], start[1], level == null ? Infinity : level + 1) + 1.2 * playerConfig.scale;
  let prevCam = null;
  for (let i = 0; i <= 400; i++) {
    const f = flightCamera(i / 400, final);
    const cp = Math.cos(f.pitch);
    const d = [Math.sin(f.yaw) * cp, Math.sin(f.pitch), Math.cos(f.yaw) * cp];
    const free = rayClamp(start[0], headY, start[1], d[0], d[1], d[2], f.dist, buildingAABBs);
    const camDist = free < f.dist ? Math.max(1.2, free - 0.35) : f.dist;
    const cam = [start[0] + d[0] * camDist, headY + d[1] * camDist, start[1] + d[2] * camDist];
    for (const b of buildingAABBs) {
      const inside = cam[0] > b.minX && cam[0] < b.maxX && cam[2] > b.minZ && cam[2] < b.maxZ && cam[1] < b.height;
      assert.ok(!inside, `camera inside a building at t=${i / 400}`);
    }
    if (prevCam) {
      const jump = Math.hypot(cam[0] - prevCam[0], cam[1] - prevCam[1], cam[2] - prevCam[2]);
      // ~9 ms per sample; anything larger than a few units would read as a cut.
      assert.ok(jump < 6, `jump of ${jump.toFixed(2)} at t=${i / 400} from ${start}`);
    }
    prevCam = cam;
  }
}

test("fresh Launch path from the stars to the closest zoom stays clear of buildings", () => {
  checkPath(playerConfig.start, { dist: cameraConfig.minDistance, pitch: cameraConfig.initialPitch, yaw: cameraConfig.initialYaw });
});

test("?place= fly-in paths into each built space stay clear of buildings", () => {
  for (const space of builtSpaces) {
    checkPath(space.spawn, placeStartView(space.slug), space.bounds.minY ?? 0);
  }
});
