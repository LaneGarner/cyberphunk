import test from "node:test";
import assert from "node:assert/strict";
import { spaces, builtSpaces, playerConfig } from "./config.js";
import { DOORWAY, createPlaceTracker, isInside, placeAt } from "./places.js";

const FPS = 60;
const DT = 1 / FPS;

/**
 * Mirrors CityScene: one stable place drives the URL, roofs, audio and the camera memory
 * key. Counts every change of place and of camera mode (memory key).
 */
// Feet height for walking a space's doorway: stacked places (the rooftop on the pizzeria,
// the pool on the gym) are told apart by height, so their doorways are walked up at their level.
const level = (s) => (s.bounds.minY == null ? 0 : s.bounds.minY + 1);

function harness(start, y = 0) {
  const tracker = createPlaceTracker(spaces);
  tracker.sync(start[0], start[1], -Infinity, y);
  const h = {
    tracker,
    y,
    time: 0,
    place: tracker.place,
    memoryKey: tracker.place || "city",
    placeChanges: 0,
    cameraChanges: 0,
    step(x, z) {
      h.time += DT;
      if (tracker.update(x, z, h.time, h.y)) h.publish(tracker.place);
    },
    publish(place) {
      h.changedAt = h.time;
      if (place !== h.place) h.placeChanges++;
      h.place = place;
      const key = place || "city";
      if (key !== h.memoryKey) h.cameraChanges++;
      h.memoryKey = key;
    },
    jump(x, z, y = 0) {
      h.y = y;
      const place = tracker.sync(x, z, h.time, y);
      h.place = place;
      h.memoryKey = place || "city";
    },
  };
  return h;
}

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// The doorway line runs from the space's entrance (outside) to its spawn (inside); `edge`
// is where that line crosses the walls and `dir` is the inward unit direction.
function doorway(space) {
  const { entrance, spawn, bounds } = space;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const [x, z] = lerp(entrance, spawn, mid);
    if (isInside(bounds, x, z)) hi = mid;
    else lo = mid;
  }
  const len = Math.hypot(spawn[0] - entrance[0], spawn[1] - entrance[1]);
  const dir = [(spawn[0] - entrance[0]) / len, (spawn[1] - entrance[1]) / len];
  return { edge: lerp(entrance, spawn, hi), dir, outside: entrance, inside: spawn };
}

const along = (d, s) => [d.edge[0] + d.dir[0] * s, d.edge[1] + d.dir[1] * s];

// Walks from a to b at `speed`, calling step each frame; returns the frames taken.
function walk(h, a, b, speed) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (speed * DT)));
  for (let i = 1; i <= n; i++) h.step(...lerp(a, b, i / n));
  return n;
}

function idle(h, at, seconds) {
  for (let t = 0; t < seconds; t += DT) h.step(at[0], at[1]);
}

test("doorway geometry: every built space has an entrance outside and a spawn inside", () => {
  assert.ok(builtSpaces.length >= 8);
  for (const s of builtSpaces) {
    assert.equal(placeAt(s.entrance[0], s.entrance[1], spaces), null, `${s.slug} entrance`);
    assert.equal(placeAt(s.spawn[0], s.spawn[1], spaces, level(s)), s.slug, `${s.slug} spawn`);
  }
});

test("doorway: walking slowly back and forth over every threshold changes place at most once per crossing", () => {
  const slow = playerConfig.walkSpeed * 0.15;
  for (const s of builtSpaces) {
    const d = doorway(s);
    const h = harness(d.outside, level(s));
    walk(h, d.outside, along(d, -0.05), playerConfig.walkSpeed);
    assert.equal(h.place, null, s.slug);
    // Dither on the threshold, never fully committing either way.
    for (let i = 0; i < 12; i++) {
      walk(h, along(d, -0.05), along(d, 0.35), slow);
      walk(h, along(d, 0.35), along(d, -0.05), slow);
    }
    assert.equal(h.placeChanges, 0, `${s.slug}: hovering on the line never enters`);
    // Now step in a little farther and keep dithering just past the line.
    walk(h, along(d, -0.05), along(d, 0.6), slow);
    for (let i = 0; i < 12; i++) {
      walk(h, along(d, 0.6), along(d, -0.6), slow);
      walk(h, along(d, -0.6), along(d, 0.6), slow);
    }
    assert.equal(h.placeChanges, 1, `${s.slug}: one crossing in, one change`);
    assert.equal(h.cameraChanges, 1, `${s.slug}: one camera mode change`);
    assert.equal(h.place, s.slug);
  }
});

test("doorway: full crossings in and out change place and camera exactly once each", () => {
  for (const s of builtSpaces) {
    const d = doorway(s);
    const h = harness(d.outside, level(s));
    for (let i = 0; i < 4; i++) {
      const before = h.placeChanges;
      walk(h, d.outside, d.inside, playerConfig.walkSpeed);
      idle(h, d.inside, DOORWAY.cooldown);
      assert.equal(h.place, s.slug, `${s.slug} in #${i}`);
      assert.equal(h.placeChanges - before, 1, `${s.slug} in #${i}`);
      walk(h, d.inside, d.outside, playerConfig.walkSpeed);
      idle(h, d.outside, DOORWAY.cooldown);
      assert.equal(h.place, null, `${s.slug} out #${i}`);
      assert.equal(h.placeChanges - before, 2, `${s.slug} out #${i}`);
    }
    assert.equal(h.cameraChanges, 8, s.slug);
  }
});

test("doorway: a jittery slow walk across the threshold is one change", () => {
  for (const s of builtSpaces) {
    const d = doorway(s);
    const h = harness(d.outside, level(s));
    // Creep from 2 units outside to 2 units inside with a ±0.6 sway along the doorway.
    const frames = 4 * FPS * 8;
    for (let i = 0; i <= frames; i++) {
      const t = i / frames;
      h.step(...along(d, -2 + 4 * t + 0.6 * Math.sin(i * 0.21)));
    }
    assert.equal(h.placeChanges, 1, s.slug);
    assert.equal(h.place, s.slug);
  }
});

test("doorway: the cooldown holds the place briefly after a change", () => {
  const s = builtSpaces[0];
  const d = doorway(s);
  const h = harness(d.outside, level(s));
  walk(h, d.outside, along(d, DOORWAY.enterMargin + 0.2), playerConfig.runSpeed * 3);
  assert.equal(h.place, s.slug);
  const enteredAt = h.changedAt;
  // Snap far outside straight away: nothing changes until the cooldown has passed.
  const out = along(d, -(DOORWAY.exitMargin + 2));
  while (h.time - enteredAt < DOORWAY.cooldown - 2 * DT) {
    h.step(...out);
    assert.equal(h.place, s.slug, `held at ${(h.time - enteredAt).toFixed(3)}s`);
  }
  idle(h, out, 3 * DT);
  assert.equal(h.place, null, "released after the cooldown");
  assert.equal(h.placeChanges, 2);
  assert.ok(DOORWAY.cooldown >= 0.25 && DOORWAY.cooldown <= 0.5);
  assert.ok(DOORWAY.exitMargin > DOORWAY.enterMargin);
});

test("doorway: map jumps sync the place at once and never bounce", () => {
  const street = [0, 11.5];
  const h = harness(street);
  assert.equal(h.place, null);
  for (const s of builtSpaces) {
    // Jump into the space: the place is set immediately, with no change event to follow.
    h.jump(...s.spawn, level(s));
    assert.equal(h.place, s.slug);
    assert.equal(h.memoryKey, s.slug);
    const changes = h.placeChanges;
    idle(h, s.spawn, 1);
    assert.equal(h.placeChanges, changes, `${s.slug}: no bounce after landing`);
    // Jump back out to the street.
    h.jump(...street);
    assert.equal(h.place, null);
    idle(h, street, 1);
    assert.equal(h.placeChanges, changes, `${s.slug}: no bounce on the street`);
  }
  // A jump right next to a doorway (inside the hysteresis band) holds its synced place.
  const d = doorway(builtSpaces[0]);
  h.jump(...along(d, 0.1), level(builtSpaces[0]));
  assert.equal(h.place, builtSpaces[0].slug);
  idle(h, along(d, -0.3), 1);
  assert.equal(h.place, builtSpaces[0].slug, "within the exit margin the place holds");
  // Walking out after a jump still works normally.
  walk(h, along(d, -0.3), d.outside, playerConfig.walkSpeed);
  idle(h, d.outside, DOORWAY.cooldown);
  assert.equal(h.place, null);
});
