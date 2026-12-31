import test from "node:test";
import assert from "node:assert/strict";
import { trainStateAt, stepTrainBoarding, canBoardTrain, FULL_LOOP_S, STATION_DWELL_S, TRAIN_STATIONS } from "./world/loopTrain.js";

test("Phase 15e: loop train is deterministic, stops at all 4 stations, and moves between stops", () => {
  const at0 = trainStateAt(0);
  assert.equal(at0.stoppedAt?.id, "union");
  assert.equal(at0.speed, 0);
  const midLeg = trainStateAt(STATION_DWELL_S + 4);
  assert.equal(midLeg.stoppedAt, null);
  assert.ok(midLeg.speed > 5);
  const wrap = trainStateAt(FULL_LOOP_S);
  assert.equal(wrap.stoppedAt?.id, "union");
  assert.equal(TRAIN_STATIONS.length, 4);
});

test("Phase 15e: boarding at stop, no alighting mid-trip, alight at stop, dismount on map jump", () => {
  const stopped = trainStateAt(0);
  const moving = trainStateAt(STATION_DWELL_S + 4);
  const [px, pz] = stopped.stoppedAt.platform;
  assert.ok(canBoardTrain({ x: px, z: pz }, stopped));
  assert.equal(canBoardTrain({ x: 0, z: 0 }, stopped), null);
  // Board at stop
  const b = stepTrainBoarding({ riding: false, wantToggle: true, pos: { x: px, z: pz }, train: stopped });
  assert.equal(b.riding, true);
  // Cannot get off between stops
  const mid = stepTrainBoarding({ riding: true, wantToggle: true, pos: { x: moving.x, z: moving.z }, train: moving });
  assert.equal(mid.riding, true);
  assert.equal(mid.alightPos, null);
  // Alight cleanly at station stop
  const off = stepTrainBoarding({ riding: true, wantToggle: true, pos: { x: stopped.x, z: stopped.z }, train: stopped });
  assert.equal(off.riding, false);
  assert.deepEqual(off.alightPos, [px, pz]);
  // Map jump dismounts cleanly even mid-trip
  const jmp = stepTrainBoarding({ riding: true, wantToggle: false, pos: { x: moving.x, z: moving.z }, train: moving, mapJump: true });
  assert.equal(jmp.riding, false);
});

import { createSmartTrainScheduler } from "./world/loopTrain.js";
import { SPACE_SIGN_SPECS } from "./world/signsAndWindows.js";

test("Round 4 Phase 7: smart train smoothly accelerates to arrive without teleporting and holds at platform", () => {
  const sched = createSmartTrainScheduler();
  sched.setTime(22);
  const union = TRAIN_STATIONS[0];
  let prevPos = trainStateAt(sched.getTime());
  let arrived = false;
  let held = false;
  for (let i = 0; i < 220; i++) {
    const r = sched.step(0.1, { pos: { x: union.platform[0], z: union.platform[1] }, riding: false });
    const jumpDist = Math.hypot(r.state.x - prevPos.x, r.state.z - prevPos.z);
    assert.ok(jumpDist < 12, `train moved too far in one 0.1s step (${jumpDist.toFixed(1)}m — no teleporting)`);
    prevPos = r.state;
    if (r.state.stoppedAt?.id === "union") arrived = true;
    if (r.mode === "holding") held = true;
  }
  assert.equal(arrived, true, "train arrives promptly when Dude approaches station");
  assert.equal(held, true, "train holds while Dude waits on platform");
});

test("Round 4 Phase 7: every space has its own unique lowercase business sign design", () => {
  const designs = new Set();
  for (const [slug, spec] of Object.entries(SPACE_SIGN_SPECS)) {
    assert.ok(spec.design, `${slug} must have a design name`);
    assert.equal(spec.label, spec.label.toLowerCase());
    designs.add(spec.design);
  }
  assert.equal(designs.size, Object.keys(SPACE_SIGN_SPECS).length, "every space sign design is unique");
});
