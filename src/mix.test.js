import test from "node:test";
import assert from "node:assert/strict";
import {
  computeCityMix,
  computeHiddenMix,
  computeOriginMix,
  computeStageLevels,
  equalPower,
  loopStepSeconds,
  summedLevel,
  spacePresence,
  DRONE_OUTDOOR_PLACES,
  SILENT_SPACE_SLUGS,
} from "./mix.js";
import { builtSpaces, drone, shimmer, vinylPortal, masterBus, hiddenZones, stages, stageBand } from "./config.js";

const base = { spaces: builtSpaces, drone, shimmer, portal: vinylPortal, master: masterBus.gain, stages, band: stageBand };
const city = (x, z, extra = {}) => computeCityMix({ ...base, x, z, ...extra });
// Stacked places (a rooftop over a room) are heard on their own level.
const on = (s) => ({ y: s.bounds.minY != null ? s.bounds.minY + 0.5 : 0 });

test("open street between spaces plays the drone alone", () => {
  const m = city(0, 28);
  assert.ok(Math.abs(m.droneLevel - drone.volume) < 1e-9, `expected full drone, got ${m.droneLevel}`);
  for (const s of builtSpaces) assert.equal(m.levels[s.slug], 0, `${s.slug} should be silent`);
  assert.equal(m.activeSpace, null);
  assert.equal(m.master, masterBus.gain);
});

for (const s of builtSpaces) {
  test(`standing in ${s.slug} follows Round 4 place music rules`, () => {
    const m = city(s.center[0], s.center[1], on(s));
    assert.equal(m.activeSpace, s.slug);
    if (SILENT_SPACE_SLUGS.has(s.slug)) {
      assert.equal(m.levels[s.slug], 0, `${s.slug} is silent until a record plays`);
      assert.equal(m.droneLevel, 0, `drone silent in ${s.slug}`);
    } else if (DRONE_OUTDOOR_PLACES.has(s.slug)) {
      assert.equal(m.levels[s.slug], 0, `${s.slug} uses live drone instead of its own song`);
      assert.ok(Math.abs(m.droneLevel - drone.volume) < 1e-9, `expected full drone in ${s.slug}`);
      assert.equal(m.droneVibe, s.slug);
    } else {
      assert.ok(Math.abs(m.levels[s.slug] - s.volume) < 1e-9, `expected full ${s.slug}`);
      assert.ok(m.droneLevel < 1e-9, `expected drone out, got ${m.droneLevel}`);
    }
    for (const other of builtSpaces) {
      if (other !== s) assert.equal(m.levels[other.slug], 0, `${other.slug} should be silent in ${s.slug}`);
    }
  });
}

test("each space loop steps on its own sixteenth-note clock", () => {
  assert.equal(loopStepSeconds(120), 0.125);
  assert.ok(Math.abs(loopStepSeconds(98) - 60 / 98 / 4) < 1e-12);
  assert.deepEqual(builtSpaces.map((s) => s.bpm), [98, 108, 120, 120, 120, 98, 108, 98, 120, 98, 120, 108, 108, 98, 108, 98, 108, 98]);
});

test("equal-power crossfade keeps constant energy for every t", () => {
  for (let i = 0; i <= 20; i++) {
    const { fadeIn, fadeOut } = equalPower(i / 20);
    assert.ok(Math.abs(fadeIn ** 2 + fadeOut ** 2 - 1) < 1e-12);
  }
});

test("walking out of each song space through its doorway keeps normalized energy constant", () => {
  for (const s of builtSpaces) {
    if (SILENT_SPACE_SLUGS.has(s.slug) || DRONE_OUTDOOR_PLACES.has(s.slug)) continue;
    const len = Math.hypot(s.entrance[0] - s.center[0], s.entrance[1] - s.center[1]);
    const ux = (s.entrance[0] - s.center[0]) / len;
    const uz = (s.entrance[1] - s.center[1]) / len;
    for (let d = 0; d <= s.outerRadius; d += 0.5) {
      const m = city(s.center[0] + ux * d, s.center[1] + uz * d, on(s));
      const energy = (m.droneLevel / drone.volume) ** 2 + (m.levels[s.slug] / s.volume) ** 2;
      assert.ok(Math.abs(energy - 1) < 1e-9, `${s.slug} at +${d}: energy ${energy}`);
    }
  }
});

// masterBus.gain is calibrated so the open-street drone peaks well below -6 dBFS; the
// mix keeps headroom as long as no spot sums more than 6 dB above the open street.
const streetSum = summedLevel(city(0, 28));
const HEADROOM_RATIO = 2;

test("summed layers (drone + stage band + space loop + shimmer) stay within 6 dB of the open street everywhere", () => {
  for (let x = -100; x <= 100; x += 1) {
    for (let z = -100; z <= 40; z += 1) {
      const sum = summedLevel(city(x, z));
      assert.ok(sum < streetSum * HEADROOM_RATIO, `sum ${sum} at ${x},${z} is more than 6 dB above the street (${streetSum})`);
    }
  }
});

test("every space centre gives full presence to itself and keeps headroom", () => {
  for (const s of builtSpaces) {
    const m = city(s.center[0], s.center[1], on(s));
    assert.ok(m.presence > 0.999, `${s.slug} presence ${m.presence}`);
    assert.ok(summedLevel(m) < streetSum * HEADROOM_RATIO, `${s.slug} sum ${summedLevel(m)}`);
  }
});

test("master gain stays in a sane range for the calibrated levels", () => {
  assert.ok(masterBus.gain > 1 && masterBus.gain < 4, `master gain ${masterBus.gain}`);
  assert.ok(streetSum * masterBus.gain < 2, "street layers alone would drive the limiter");
});

test("no two spaces are ever both at high presence", () => {
  const levels = [...new Set(builtSpaces.map((s) => on(s).y))];
  for (let x = -100; x <= 100; x += 1) {
    for (let z = -100; z <= 40; z += 1) {
      for (const y of levels) {
        const strong = builtSpaces.filter((s) => spacePresence(x, z, s, y) > 0.5);
        assert.ok(strong.length <= 1, `${strong.map((s) => s.slug)} overlap at ${x},${z}`);
      }
    }
  }
  for (const a of builtSpaces) {
    for (const b of builtSpaces) {
      if (a === b) continue;
      assert.equal(spacePresence(b.center[0], b.center[1], a, on(b).y), 0, `${a.slug} leaks into ${b.slug}'s centre`);
    }
  }
});

test("approaching the vinyl centre raises the shimmer cue", () => {
  assert.equal(city(0, 20).shimmerLevel, 0);
  assert.ok(city(0, 8).shimmerLevel > 0);
  assert.ok(city(0, 3).shimmerLevel > city(0, 8).shimmerLevel);
});

test("pause mutes the master but holds the layer balance for resume", () => {
  const playing = city(26, 20);
  const paused = city(26, 20, { paused: true });
  assert.equal(paused.master, 0);
  assert.deepEqual(paused.levels, playing.levels);
  assert.deepEqual(paused.stageLevels, playing.stageLevels);
  assert.equal(computeOriginMix({ ...base, paused: true }).master, 0);
  assert.equal(computeHiddenMix({ ...base, x: 0, z: 0, speed: 0, zones: hiddenZones, paused: true }).master, 0);
});

test("hidden world zones drive layers and speed opens the filter", () => {
  const still = computeHiddenMix({ ...base, x: 0, z: 1, speed: 0, zones: hiddenZones });
  const fast = computeHiddenMix({ ...base, x: 0, z: 1, speed: 7, zones: hiddenZones });
  assert.ok(still.levels["record-shop"] > 0.5);
  assert.ok(still.filterHz < 400 && fast.filterHz > 13000);
});

test("origin room is a quiet drone bed (its own ambient bed, not the street drone)", () => {
  const m = computeOriginMix(base);
  assert.equal(m.droneLevel, 0);
  assert.equal(m.realmDroneLevel, drone.originLevel);
  assert.ok(m.realmDroneLevel > 0 && m.realmDroneLevel < drone.volume);
  assert.ok(Object.values(m.levels).every((v) => v === 0));
  assert.ok(Object.values(m.stageLevels).every((v) => v === 0));
});

test("hidden world keeps its quiet ambient bed and silences the stage band", () => {
  const m = computeHiddenMix({ ...base, x: 0, z: 1, speed: 0, zones: hiddenZones });
  assert.equal(m.droneLevel, 0);
  assert.equal(m.realmDroneLevel, drone.hiddenLevel);
  assert.ok(Object.values(m.stageLevels).every((v) => v === 0));
});

test("Phase 13 strict space audio: zero bleed outside doorways, beside walls, on rooftops, or far away", () => {
  for (const s of builtSpaces) {
    const outDoor = city(s.entrance[0], s.entrance[1], on(s));
    for (const other of builtSpaces) {
      assert.equal(outDoor.levels[other.slug], 0, other.slug + " leaked at " + s.slug + " entrance");
    }
    assert.ok(outDoor.droneLevel > 0, "street drone silent at " + s.slug + " entrance");
    const wall = city(s.bounds.minX - 0.5, s.center[1], on(s));
    assert.equal(wall.levels[s.slug], 0, s.slug + " leaked through exterior wall");
    const roof = city(s.center[0], s.center[1], { y: 12, ceilings: { [s.slug]: 6 } });
    assert.equal(roof.levels[s.slug], 0, s.slug + " leaked onto rooftop");
    // A roof that is its own place (the rooftop over the pizzeria) takes over up there.
    const above = builtSpaces.find((o) => o !== s && o.bounds.minY != null && o.bounds.minY <= 12 && s.center[0] >= o.bounds.minX && s.center[0] <= o.bounds.maxX && s.center[1] >= o.bounds.minZ && s.center[1] <= o.bounds.maxZ);
    assert.equal(roof.activeSpace, above?.slug ?? null, s.slug + " activeSpace on rooftop");
    const inside = city(s.spawn[0], s.spawn[1], on(s));
    if (SILENT_SPACE_SLUGS.has(s.slug)) {
      assert.equal(inside.levels[s.slug], 0, s.slug + " stays silent at spawn");
      assert.equal(inside.droneLevel, 0, "street drone silent inside " + s.slug);
    } else if (DRONE_OUTDOOR_PLACES.has(s.slug)) {
      assert.equal(inside.levels[s.slug], 0, s.slug + " uses drone at spawn");
      assert.equal(inside.droneLevel, drone.volume, "live drone plays inside " + s.slug);
    } else {
      assert.equal(inside.levels[s.slug], s.volume, s.slug + " silent at spawn");
      assert.equal(inside.droneLevel, 0, "street drone not faded down inside " + s.slug);
    }
    for (const other of builtSpaces) {
      if (other !== s) assert.equal(inside.levels[other.slug], 0, other.slug + " bled inside " + s.slug);
    }
  }
});

test("the main area plays the 5174 drone at its 5174 level", () => {
  assert.equal(drone.volume, 0.72);
  const m = city(0, 11.5);
  assert.ok(Math.abs(m.droneLevel - 0.72) < 1e-9);
  assert.equal(m.realmDroneLevel, 0);
});

// ---------- stage mix ----------
for (const st of stages) {
  test(`standing on the ${st.id} stage turns ${st.id} up and the other instruments stay at the bed`, () => {
    const [sx, sz] = st.position;
    const [w, d] = st.size;
    for (const [x, z] of [[sx, sz], [sx - w / 2 + 0.5, sz - d / 2 + 0.5], [sx + w / 2 - 0.5, sz + d / 2 - 0.5]]) {
      const m = city(x, z);
      assert.equal(m.activeStage, st.id, `active stage at ${x},${z}`);
      assert.ok(m.stageLevels[st.id] > st.volume * 0.97, `${st.id} at ${x},${z}: ${m.stageLevels[st.id]}`);
      for (const other of stages) {
        if (other !== st) assert.ok(m.stageLevels[other.id] <= other.volume * stageBand.bed + 1e-9, `${other.id} leaks onto ${st.id}`);
      }
      assert.ok(m.droneLevel < drone.volume * (stageBand.droneFloor + 0.1), `drone should dip on ${st.id}`);
    }
  });

  test(`walking off the ${st.id} stage fades it smoothly with equal power`, () => {
    const away = [st.position[0] / Math.hypot(...st.position), st.position[1] / Math.hypot(...st.position)];
    let prev = Infinity;
    for (let d = 0; d <= 26; d += 0.5) {
      const x = st.position[0] + away[0] * d;
      const z = st.position[1] + away[1] * d;
      const m = city(x, z);
      const lv = m.stageLevels[st.id];
      assert.ok(lv <= prev + 1e-12, `${st.id} rises again at +${d}`);
      prev = lv;
      const area = computeStageLevels(x, z, stages, stageBand).area;
      const fadeIn = (lv / (st.volume * area) - stageBand.bed) / (1 - stageBand.bed);
      const fadeOut = (m.droneLevel / drone.volume - stageBand.droneFloor) / (1 - stageBand.droneFloor);
      if (m.presence === 0 && area > 1e-6) assert.ok(Math.abs(fadeIn ** 2 + fadeOut ** 2 - 1) < 1e-9, `${st.id} at +${d}: ${fadeIn}, ${fadeOut}`);
    }
  });
}

test("out on the record the drone plays alone, and the band bed comes in near the stages", () => {
  const m = city(0, 0);
  assert.ok(Math.abs(m.droneLevel - drone.volume) < 1e-9);
  assert.equal(m.activeStage, null);
  for (const st of stages) assert.equal(m.stageLevels[st.id], 0, `${st.id} on the record`);
  const near = city(26, 2);
  for (const st of stages) assert.ok(near.stageLevels[st.id] > 0, `${st.id} bed between the east stages`);
});

test("inside every space the stage band is silent and song spaces mute the drone", () => {
  for (const s of builtSpaces) {
    for (const [x, z] of [s.center, s.spawn]) {
      const m = city(x, z, on(s));
      if (m.presence < 0.999) continue;
      for (const st of stages) assert.ok(m.stageLevels[st.id] < 1e-9, `${st.id} heard in ${s.slug}`);
      if (!DRONE_OUTDOOR_PLACES.has(s.slug)) assert.ok(m.droneLevel < 1e-9);
    }
    const m = city(...s.center, on(s));
    assert.ok(m.presence > 0.999, `${s.slug} centre presence`);
  }
});

test("far from the plaza the band bed fades out", () => {
  const m = city(0, -90);
  for (const st of stages) assert.equal(m.stageLevels[st.id], 0);
});
