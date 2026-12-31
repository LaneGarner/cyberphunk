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
