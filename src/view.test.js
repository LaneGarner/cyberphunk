import test from "node:test";
import assert from "node:assert/strict";
import { cameraConfig, playerConfig } from "./config.js";
import { ZOOM } from "./world/motion.js";

// view.js reads the saved preference at import time, so storage goes in first.
const store = new Map([["cyberphunk:view", "first"]]);
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
});

const view = await import("./world/view.js");
const {
  DEFAULT_LOOK,
  FIGURE_EYE_HEIGHT,
  FIRST_PERSON_FOV,
  LOOK_LIMIT,
  canZoomIn,
  canZoomOut,
  easeView,
  eyePose,
  facingForYaw,
  getViewSnapshot,
  lookDirection,
  moveVector,
  nearPlaneReach,
  prefersFirstPerson,
  setFirstPerson,
  stepViewBlend,
  subscribeView,
  toggleFirstPerson,
  zoomHold,
  zoomStep,
  prefersFollowCamera,
  setFollowCamera,
  yawForFacing,
  stepFollowYaw,
  effectiveMaxPitch,
  cameraClipPlanes,
} = view;

const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ""} ${a} vs ${b}`);

test("first person: the saved preference loads, toggles and persists", () => {
  assert.equal(prefersFirstPerson(), true, "loaded 'first' from storage");
  let calls = 0;
  const off = subscribeView(() => calls++);
  toggleFirstPerson();
  assert.equal(prefersFirstPerson(), false);
  assert.equal(store.get("cyberphunk:view"), "third");
  setFirstPerson(true);
  assert.equal(getViewSnapshot().firstPerson, true);
  assert.equal(store.get("cyberphunk:view"), "first");
  setFirstPerson(true);
  assert.equal(calls, 2, "listeners only hear real changes");
  off();
});

test("first person: movement follows the look direction at any heading", () => {
  for (const yaw of [0, 0.7, Math.PI / 2, 2.4, -1.9, Math.PI]) {
    const look = lookDirection(yaw);
    const fwd = moveVector(0, -1, yaw);
    close(fwd.dx, look.x, `forward x at ${yaw}`);
    close(fwd.dz, look.z, `forward z at ${yaw}`);
    // Right is 90° clockwise from forward seen from above (+x when looking down -z).
    const right = moveVector(1, 0, yaw);
    close(right.dx, -look.z, `right x at ${yaw}`);
    close(right.dz, look.x, `right z at ${yaw}`);
    // The figure turns to face the same way.
    const f = facingForYaw(yaw);
    close(Math.sin(f), look.x);
    close(Math.cos(f), look.z);
  }
});

test("first person: the eye sits at the figure's eye height, follows hops gently, clamps pitch", () => {
  const pos = { x: 3, y: 2, z: -4 };
  const scale = playerConfig.scale;
  const still = eyePose({ pos, scale, yaw: 1, look: DEFAULT_LOOK });
  close(still.y, 2 + FIGURE_EYE_HEIGHT * scale);
  assert.equal(still.x, 3);
  assert.equal(still.z, -4);
  const hop = eyePose({ pos, hopY: 0.8, scale, yaw: 1 });
  assert.ok(hop.y > still.y && hop.y < still.y + 0.8, "a gentle share of the hop");
  const reduced = eyePose({ pos, hopY: 0.8, scale, yaw: 1, reducedMotion: true });
  close(reduced.y, still.y, "no bob under reduced motion");
  assert.equal(eyePose({ pos, yaw: 0, look: 9 }).pitch, LOOK_LIMIT);
  assert.equal(eyePose({ pos, yaw: 0, look: -9 }).pitch, -LOOK_LIMIT);
});

test("first person: eased transition, instant under reduced motion", () => {
  assert.equal(stepViewBlend(0, true, 1 / 60, true), 1);
  assert.equal(stepViewBlend(1, false, 1 / 60, true), 0);
  let b = 0;
  let frames = 0;
  while (b < 1 && frames < 200) {
    const next = stepViewBlend(b, true, 1 / 60, false);
    assert.ok(next > b && next - b < 0.05, "small steps");
    b = next;
    frames++;
  }
  assert.ok(frames > 20 && frames < 60, `took ${frames} frames`);
  assert.equal(easeView(0), 0);
  assert.equal(easeView(1), 1);
  assert.ok(easeView(0.1) < 0.1 && easeView(0.9) > 0.9, "eases in and out");
});

test("first person: the near plane stays inside the collision radius, so walls never clip", () => {
  const near = 0.1; // the Canvas camera's near plane
  for (const scale of [1, playerConfig.scale]) {
    const radius = playerConfig.radius * scale * 0.7; // the rig's collision radius
    for (const aspect of [0.45, 1, 2.4]) {
      for (const fov of [FIRST_PERSON_FOV.landscape, FIRST_PERSON_FOV.portrait]) {
        assert.ok(nearPlaneReach(fov, aspect, near) < radius * 0.6, `scale ${scale} aspect ${aspect} fov ${fov}`);
      }
    }
  }
});

test("zoom buttons: one exponential step per tap, limits switch the buttons off", () => {
  const { minDistance: min, maxDistance: max } = cameraConfig;
  close(zoomStep(20, -1, min, max), 20 * Math.exp(-ZOOM.mouseStep));
  close(zoomStep(20, 1, min, max), 20 * Math.exp(ZOOM.mouseStep));
  let d = 20;
  for (let i = 0; i < 100; i++) d = zoomStep(d, -1, min, max);
  assert.equal(d, min);
  assert.equal(canZoomIn(d, min), false);
  assert.equal(canZoomOut(d, max), true);
  for (let i = 0; i < 100; i++) d = zoomStep(d, 1, min, max);
  assert.equal(d, max);
  assert.equal(canZoomOut(d, max), false);
  assert.equal(canZoomIn(d, min), true);
  assert.ok(canZoomIn(min * 1.01, min) && canZoomOut(max * 0.99, max));
  // Holding covers the whole range in a few seconds, smoothly.
  let held = max;
  let t = 0;
  while (canZoomIn(held, min) && t < 10) {
    held = zoomHold(held, -1, 1 / 60, min, max);
    t += 1 / 60;
  }
  assert.ok(t > 1 && t < 3, `hold took ${t.toFixed(2)} s`);
});

test("follow camera: defaults to on, persists off/on, and smoothly follows figure facing", () => {
  assert.equal(prefersFollowCamera(), true);
  setFollowCamera(false);
  assert.equal(prefersFollowCamera(), false);
  setFollowCamera(true);
  assert.equal(prefersFollowCamera(), true);

  // Facing -Z (Math.PI) -> camera behind at +Z (yaw 0)
  close(yawForFacing(Math.PI), 0);
  // Step follow yaw moves smoothly toward target when active, pauses when dragging or movingBack
  const stepped = stepFollowYaw(0.6, Math.PI, 1 / 60, { active: true });
  assert.ok(stepped < 0.6 && stepped > 0);
  assert.equal(stepFollowYaw(0.6, Math.PI, 1 / 60, { active: true, dragging: true }), 0.6);
  assert.equal(stepFollowYaw(0.6, Math.PI, 1 / 60, { active: true, movingBack: true }), 0.6);
  close(stepFollowYaw(0.6, Math.PI, 1 / 60, { active: true, reducedMotion: true }), 0);
});

test("Phase 1b: zoom-all-the-way-out limits, pitch loosening, and dynamic near/far clip planes", () => {
  assert.ok(cameraConfig.maxDistance >= 3000, `maxDistance ${cameraConfig.maxDistance} should allow full island view`);
  assert.equal(effectiveMaxPitch(80, cameraConfig.maxPitch), cameraConfig.maxPitch);
  assert.ok(effectiveMaxPitch(1000, cameraConfig.maxPitch) > 1.45, "loosens pitch far out");
  const nearClips = cameraClipPlanes(40, cameraConfig.far);
  assert.equal(nearClips.near, 0.1);
  const farClips = cameraClipPlanes(3000, cameraConfig.far);
  assert.ok(farClips.near >= 1 && farClips.far >= 20000, `far clips: ${JSON.stringify(farClips)}`);
});

test("Round 5 Phase 4: default follow angle is the old look-up limit, and looking up goes further", async () => {
  const { splitFollowPitch, effectiveMinPitch, LOOK_UP_NEAR, LOOK_UP_FAR } = view;
  const { flightCamera } = await import("./world/intro.js");
  const OLD_LOOK_UP_LIMIT = 0.16;
  const { initialPitch, followPitch, minPitch, orbitFloorPitch, maxPitch } = cameraConfig;
  assert.equal(initialPitch, OLD_LOOK_UP_LIMIT, "new default follow pitch");
  assert.equal(followPitch, OLD_LOOK_UP_LIMIT);
  assert.ok(minPitch < OLD_LOOK_UP_LIMIT - 0.8, `looks up much further (${minPitch})`);
  assert.ok(orbitFloorPitch < followPitch && orbitFloorPitch > 0, "camera floor stays just above eye level");

  // Above the floor it is a plain orbit; below it the camera holds low and tilts up.
  assert.deepEqual(splitFollowPitch(followPitch, orbitFloorPitch), { orbit: followPitch, tilt: 0 });
  assert.deepEqual(splitFollowPitch(maxPitch, orbitFloorPitch), { orbit: maxPitch, tilt: 0 });
  const up = splitFollowPitch(minPitch, orbitFloorPitch);
  assert.equal(up.orbit, orbitFloorPitch);
  close(up.tilt, orbitFloorPitch - minPitch);
  assert.ok(up.tilt > 0.8, "enough tilt to see the sky and rooftops");
  // Continuous through the floor (no jump while dragging).
  const a = splitFollowPitch(orbitFloorPitch + 1e-6, orbitFloorPitch);
  const b = splitFollowPitch(orbitFloorPitch - 1e-6, orbitFloorPitch);
  assert.ok(Math.abs(a.orbit - b.orbit) < 1e-5 && Math.abs(a.tilt - b.tilt) < 1e-5);

  // Zoomed out (star globe, map, far orbit) the old floor holds.
  assert.equal(effectiveMinPitch(cameraConfig.minDistance, minPitch, followPitch), minPitch);
  assert.equal(effectiveMinPitch(LOOK_UP_NEAR, minPitch, followPitch), minPitch);
  assert.equal(effectiveMinPitch(LOOK_UP_FAR, minPitch, followPitch), followPitch);
  assert.equal(effectiveMinPitch(1000, minPitch, followPitch), followPitch);
  let prev = minPitch;
  for (let d = LOOK_UP_NEAR; d <= LOOK_UP_FAR; d += 2) {
    const v = effectiveMinPitch(d, minPitch, followPitch);
    assert.ok(v >= prev - 1e-12, "eases monotonically");
    prev = v;
  }
  assert.equal(effectiveMaxPitch(1000, maxPitch) > 1.45, true, "zoom-out pitch loosening unchanged");

  // The intro flight settles exactly on the new default follow angle.
  const final = { dist: cameraConfig.minDistance, pitch: initialPitch, yaw: cameraConfig.initialYaw };
  const end = flightCamera(1, final);
  close(end.pitch, OLD_LOOK_UP_LIMIT, "intro end pitch");
  assert.ok(Math.abs(flightCamera(0.999, final).pitch - OLD_LOOK_UP_LIMIT) < 0.01, "lands smoothly");
});
