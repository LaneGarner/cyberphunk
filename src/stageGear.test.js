import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { stages, stageBand } from "./config.js";
import { equalPower, stageProximity } from "./mix.js";
import { mapTargets } from "./mapData.js";
import { STAGES, STAGE_GEAR, stageGearColliders, buildingAABBs, computeStageGlow } from "./world/city.js";

// Minimal 2D canvas stub so Three.js procedural instrument builders run directly in Node tests.
function ensureCanvasStub() {
  if (globalThis.document) return;
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = new Proxy(
    {
      createLinearGradient: () => grad,
      createRadialGradient: () => grad,
      getImageData: (_, __, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    },
    {
      get(t, k) { return k in t ? t[k] : noop; },
      set(t, k, v) { t[k] = v; return true; },
    },
  );
  globalThis.document = { createElement: () => ({ width: 128, height: 128, getContext: () => ctx }) };
}

function meshBoxes(obj) {
  obj.updateMatrixWorld(true);
  const boxes = [];
  obj.traverse((c) => {
    if (c.isMesh) boxes.push(new THREE.Box3().setFromObject(c));
  });
  return boxes;
}

function countOverlaps(objA, objB) {
  const ba = meshBoxes(objA);
  const bb = meshBoxes(objB);
  let hits = 0;
  for (const a of ba) for (const b of bb) if (a.intersectsBox(b)) hits++;
  return hits;
}

test("every stage's gear and stands have solid colliders in buildingAABBs", () => {
  for (const st of STAGES) {
    const items = STAGE_GEAR[st.id] ?? [];
    assert.ok(items.length > 0, `${st.id} stage has no declared gear`);
    const boxes = stageGearColliders.filter((b) => b.stageId === st.id);
    assert.ok(boxes.length >= items.length, `${st.id} missing gear colliders`);
    for (const item of items) assert.ok(boxes.some((b) => b.kind === item.kind), `${st.id} missing collider for ${item.kind}`);
    for (const b of boxes) {
      assert.ok(buildingAABBs.includes(b), `${st.id} ${b.kind} collider missing from buildingAABBs`);
      assert.ok(b.height > stageBand.height + 1, `${st.id} ${b.kind} collider too short`);
      assert.ok(b.minX >= st.box.minX - 0.5 && b.maxX <= st.box.maxX + 0.5, `${st.id} ${b.kind} outside stage X`);
      assert.ok(b.minZ >= st.box.minZ - 0.5 && b.maxZ <= st.box.maxZ + 0.5, `${st.id} ${b.kind} outside stage Z`);
    }
  }
  assert.ok(stageGearColliders.some((b) => b.stageId === "guitar" && b.kind === "guitar-rack"));
  assert.ok(stageGearColliders.some((b) => b.stageId === "bass" && b.kind === "bass-stand"));
});

test("each stage keeps comfortable walking room and map jumps land on clear spots facing instruments", () => {
  for (const st of STAGES) {
    const target = mapTargets.find((t) => t.id === `stage-${st.id}`);
    assert.ok(target, `missing map target for ${st.id}`);
    const [lx, lz] = target.land;
    // Landing spot sits on the stage with >= 1.2 units of clearance from every gear collider
    assert.ok(lx > st.box.minX + 1 && lx < st.box.maxX - 1 && lz > st.box.minZ + 1 && lz < st.box.maxZ - 1, `${st.id} jump too close to stage edge`);
    for (const b of stageGearColliders) {
      assert.ok(!(lx > b.minX - 1.2 && lx < b.maxX + 1.2 && lz > b.minZ - 1.2 && lz < b.maxZ + 1.2), `${st.id} jump too close to ${b.kind}`);
    }
    // Facing vector points toward the primary instrument on that stage
    const primary = STAGE_GEAR[st.id][0];
    const gx = st.position[0] + primary.x;
    const gz = st.position[1] + primary.z;
    const dx = gx - lx;
    const dz = gz - lz;
    const len = Math.hypot(dx, dz);
    const fx = Math.sin(target.facing);
    const fz = Math.cos(target.facing);
    const dot = (dx * fx + dz * fz) / len;
    assert.ok(dot > 0.95, `${st.id} map jump does not face primary instrument (dot=${dot.toFixed(2)})`);
  }
});

test("all four stage instruments and player positions face the center of the square (band in a circle)", () => {
  for (const id of ["guitar", "drums", "keys", "bass"]) {
    const st = STAGES.find((s) => s.id === id);
    const primary = STAGE_GEAR[id][0];
    const wx = st.position[0] + primary.x;
    const wz = st.position[1] + primary.z;
    const toCenterLen = Math.hypot(-wx, -wz);
    const nx = Math.sin(primary.rot);
    const nz = Math.cos(primary.rot);
    const dot = ((-wx) * nx + (-wz) * nz) / toCenterLen;
    assert.ok(dot > 0.95, `${id} does not face the center of the square (dot=${dot.toFixed(2)})`);
  }
});

test("Lane's three guitars and rack stand bounds do not overlap", async () => {
  ensureCanvasStub();
  const { buildLaneGuitarRack } = await import("./world/instruments.js");
  const rack = buildLaneGuitarRack(7.2);
  rack.updateMatrixWorld(true);
  const stand = rack.getObjectByName("guitar-rack-stand");
  const names = ["guitar-white-s", "guitar-black-offset", "guitar-butterscotch-t"];
  const guitars = names.map((n) => rack.getObjectByName(n));
  assert.ok(stand, "rack stand group missing");
  for (const g of guitars) {
    assert.ok(g, "guitar missing from rack");
    assert.equal(countOverlaps(g, stand), 0, `${g.name} overlaps rack stand`);
  }
  for (let i = 0; i < guitars.length; i++) {
    for (let j = i + 1; j < guitars.length; j++) {
      const bi = new THREE.Box3().setFromObject(guitars[i]);
      const bj = new THREE.Box3().setFromObject(guitars[j]);
      assert.equal(bi.intersectsBox(bj), false, `${guitars[i].name} overlaps ${guitars[j].name}`);
    }
  }
  const total = new THREE.Box3().setFromObject(rack);
  assert.ok(total.min.y >= -0.02, `rack sinks below floor: minY=${total.min.y}`);
});

test("bass hanging stand and upright space stands do not overlap their instruments", async () => {
  ensureCanvasStub();
  const { buildPBassStyleBass, buildStratStyleGuitar } = await import("./world/instruments.js");

  const stageBass = buildPBassStyleBass(7.4, { mount: "hercules" });
  stageBass.updateMatrixWorld(true);
  assert.equal(countOverlaps(stageBass.children[0], stageBass.children[1]), 0, "stage bass overlaps Hercules stand");
  const bassBox = new THREE.Box3().setFromObject(stageBass);
  assert.ok(bassBox.min.y >= -0.02, `Hercules bass stand sinks below floor: minY=${bassBox.min.y}`);

  const spaceGuitar = buildStratStyleGuitar(1.5, { mount: "upright" });
  assert.equal(countOverlaps(spaceGuitar.children[0], spaceGuitar.children[1]), 0, "upright guitar overlaps stand");

  const spaceBass = buildPBassStyleBass(1.5, { mount: "upright" });
  assert.equal(countOverlaps(spaceBass.children[0], spaceBass.children[1]), 0, "upright bass overlaps stand");
});

test("active-stage glow is zero on inactive stages, tracks boost, and has no pulse under reduced motion", () => {
  // Out on the record: no stage is active -> all zeros
  const atRecord = computeStageGlow({ x: 0, z: 0, stages, band: stageBand, place: null, time: 1.0, reducedMotion: true });
  for (const st of stages) assert.equal(atRecord[st.id], 0, `${st.id} should not glow at record`);

  // Standing on the guitar stage: only guitar glows, and it equals the audio boost curve under reduced motion
  const gStage = stages.find((s) => s.id === "guitar");
  const [gx, gz] = gStage.position;
  const onGuitar = computeStageGlow({ x: gx, z: gz, stages, band: stageBand, place: null, time: 0.5, reducedMotion: true });
  const expectedBoost = equalPower(stageProximity(gx, gz, gStage, stageBand)).fadeIn;
  assert.ok(Math.abs(onGuitar.guitar - expectedBoost) < 1e-6, `expected guitar glow ${expectedBoost}, got ${onGuitar.guitar}`);
  for (const st of stages) {
    if (st.id !== "guitar") assert.equal(onGuitar[st.id], 0, `inactive stage ${st.id} should have 0 glow`);
  }

  // Moving toward the edge of the active zone lowers glow along the boost curve
  const edgeGlow = computeStageGlow({ x: gx + 15, z: gz, stages, band: stageBand, place: null, time: 0.5, reducedMotion: true });
  assert.ok(edgeGlow.guitar > 0 && edgeGlow.guitar < onGuitar.guitar, "glow should decrease with distance along boost curve");

  // Inside a space: all stage glows are zero
  const inSpace = computeStageGlow({ x: gx, z: gz, stages, band: stageBand, place: "record-shop", time: 0.5, reducedMotion: false });
  for (const st of stages) assert.equal(inSpace[st.id], 0, `${st.id} should not glow inside a space`);

  // Reduced motion: constant across time (zero pulse). Normal motion: gentle pulse varies with time.
  const rmA = computeStageGlow({ x: gx, z: gz, stages, band: stageBand, place: null, time: 0, reducedMotion: true }).guitar;
  const rmB = computeStageGlow({ x: gx, z: gz, stages, band: stageBand, place: null, time: 0.65, reducedMotion: true }).guitar;
  assert.equal(rmA, rmB, "reduced motion should have zero pulse");

  const nmA = computeStageGlow({ x: gx, z: gz, stages, band: stageBand, place: null, time: 0, reducedMotion: false }).guitar;
  const nmB = computeStageGlow({ x: gx, z: gz, stages, band: stageBand, place: null, time: 0.65, reducedMotion: false }).guitar;
  assert.notEqual(nmA, nmB, "normal motion should have gentle pulse");
});

test("landing on a drum or cymbal triggers its sample once with velocity scaling and cooldown", async () => {
  const { createGearLandingTracker } = await import("./world/stageGearHit.js");
  const cols = [
    { minX: 0, maxX: 2, minZ: 0, maxZ: 2, height: 3.4, gearSound: "snare" },
    { minX: 4, maxX: 6, minZ: 0, maxZ: 2, height: 5.8, gearSound: "crash" },
  ];
  const tr = createGearLandingTracker({ cooldownMs: 160 });
  // Landing on drum
  const hit1 = tr.check({ landed: true, prevVy: -10, x: 1, z: 1, y: 3.4, colliders: cols, nowMs: 1000 });
  assert.ok(hit1 && hit1.sound === "snare");
  const softHit = tr.check({ landed: true, prevVy: -2, x: 1, z: 1, y: 3.4, colliders: cols, nowMs: 1300 });
  assert.ok(softHit && softHit.velocity < hit1.velocity, "harder landing should produce higher velocity");
  // Standing (landed=false) never repeats
  assert.equal(tr.check({ landed: false, prevVy: 0, x: 1, z: 1, y: 3.4, colliders: cols, nowMs: 1500 }), null);
  // Cooldown blocks rapid double hit
  assert.equal(tr.check({ landed: true, prevVy: -8, x: 1, z: 1, y: 3.4, colliders: cols, nowMs: 1350 }), null);
  // Landing on cymbal
  const cym = tr.check({ landed: true, prevVy: -9, x: 5, z: 1, y: 5.8, colliders: cols, nowMs: 1400 });
  assert.ok(cym && cym.sound === "crash");
});
