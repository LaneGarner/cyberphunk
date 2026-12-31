import test from "node:test";
import assert from "node:assert/strict";
import { createJump, triggerJump, stepJump, applyLandingGrip, HOLD_TO_FLY_TAPS, JUMP_VY, JUMP_GRAVITY } from "./world/motion.js";
import { supportHeightAt } from "./world/collision.js";
import { createKeyTracker, shortcutSections, JUMP_KEY, FAST_DROP_KEY, blocksBrowserDefault } from "./world/keys.js";

test("Phase 3: Spacebar triggers jump in shared keymap and appears in Keyboard Shortcuts", () => {
  const tracker = createKeyTracker({ isMac: true });
  tracker.down({ code: JUMP_KEY, repeat: false }, 100);
  tracker.down({ code: JUMP_KEY, repeat: true }, 200);
  assert.equal(tracker.consumeJump(), 1, "fresh press queues jump, auto-repeat does not");
  tracker.down({ code: JUMP_KEY, repeat: false }, 300);
  tracker.down({ code: JUMP_KEY, repeat: false }, 400);
  assert.equal(tracker.consumeJump(), 2, "multiple mid-air taps queue multiple boosts");
  assert.equal(blocksBrowserDefault({ code: JUMP_KEY }), true);

  const kb = shortcutSections({ isMac: true, touch: true }).find((s) => s.title === "Keyboard");
  assert.ok(kb.rows.some((r) => /Jump/i.test(r.label)), "Jump listed in Keyboard shortcuts");
  const touch = shortcutSections({ isMac: true, touch: true }).find((s) => s.title === "Touch");
  assert.ok(touch.rows.some((r) => /Jump/i.test(r.label)), "Jump listed in Touch shortcuts");
});

test("Phase 3: unlimited mid-air boosts climb high enough for tall rooftops, land softly with no damage", () => {
  const jump = createJump();
  let y = 0;
  // Single jump arc
  triggerJump(jump, 0, 0);
  assert.equal(jump.air, true);
  assert.equal(jump.vy, JUMP_VY);

  // Repeated mid-air boosts climb over a 24-unit tall rooftop
  for (let tap = 0; tap < 16; tap++) {
    triggerJump(jump, 0, 0);
    for (let f = 0; f < 10; f++) {
      const r = stepJump(jump, y, 0, 1 / 60, { gravity: JUMP_GRAVITY });
      y = r.y;
    }
  }
  assert.ok(y > 24, `climbed to ${y.toFixed(1)}, tall enough for skyscrapers`);

  // Land on a 20-unit roof smoothly with zero damage
  const roof = [{ minX: -5, maxX: 5, minZ: -5, maxZ: 5, height: 20 }];
  let landed = false;
  for (let f = 0; f < 300 && !landed; f++) {
    const floor = supportHeightAt(0, 0, y, 0, roof, 0.45);
    const r = stepJump(jump, y, floor, 1 / 60, { gravity: JUMP_GRAVITY });
    y = r.y;
    landed = r.landed;
  }
  assert.equal(landed, true);
  assert.equal(y, 20, "landed cleanly on the 20-unit roof");
  assert.equal(jump.air, false);

  // Walk off the roof edge -> automatically enters falling state and lands softly at y = 0
  const floorOffEdge = supportHeightAt(10, 0, y, 0, roof, 0.45);
  assert.equal(floorOffEdge, 0);
  let rOff = stepJump(jump, y, floorOffEdge, 1 / 60, { gravity: JUMP_GRAVITY });
  assert.equal(jump.air, true, "walking off edge starts falling");
  y = rOff.y;
  let softLanded = false;
  for (let f = 0; f < 400 && !softLanded; f++) {
    const r = stepJump(jump, y, 0, 1 / 60, { gravity: JUMP_GRAVITY });
    y = r.y;
    softLanded = r.landed;
  }
  assert.equal(softLanded, true);
  assert.equal(y, 0, "soft landing at street level from 20-unit drop with no damage");
});


test("Round 4 Phase 2: tap rate drives lift and air speed, 7-tap hold-to-fly cruises, C drops faster", () => {
  const jSlow = createJump();
  triggerJump(jSlow, 0, 0, { now: 0 });
  triggerJump(jSlow, 0, 0, { now: 0.9 });
  const jFast = createJump();
  for (let i = 0; i < 6; i++) triggerJump(jFast, 0, 0, { now: i * 0.12 });
  assert.ok(jFast.airSpeedMult > jSlow.airSpeedMult, "faster tapping ramps air speed higher");
  assert.ok(jFast.vy > jSlow.vy, "faster tapping gives stronger lift");

  const jFly = createJump();
  for (let i = 0; i < HOLD_TO_FLY_TAPS; i++) triggerJump(jFly, 0, 0, { now: i * 0.14 });
  assert.equal(jFly.boosts, 7);
  let y = 10;
  for (let f = 0; f < 60; f++) {
    const r = stepJump(jFly, y, 0, 1 / 60, { holdJump: true });
    y = r.y;
  }
  assert.equal(jFly.holdFlying, true);
  assert.ok(y > 11.5, `hold-to-fly should gain steady height (y=${y.toFixed(2)})`);

  const jDrift = createJump();
  jDrift.air = true; jDrift.vy = 0;
  const jDrop = createJump();
  jDrop.air = true; jDrop.vy = 0;
  let yDrift = 20, yDrop = 20;
  for (let f = 0; f < 30; f++) {
    yDrift = stepJump(jDrift, yDrift, 0, 1 / 60, { fastDrop: false }).y;
    yDrop = stepJump(jDrop, yDrop, 0, 1 / 60, { fastDrop: true }).y;
  }
  assert.ok(yDrop < yDrift - 2.0, `C fast-drop (${yDrop.toFixed(2)}) must fall faster than drift (${yDrift.toFixed(2)})`);

  const tracker = createKeyTracker({ isMac: true });
  tracker.down({ code: FAST_DROP_KEY, repeat: false }, 10);
  assert.ok(tracker.actions.has("fastDrop"));
  const kb = shortcutSections({ isMac: true, touch: true }).find((s) => s.title === "Keyboard");
  assert.ok(kb.rows.some((r) => /Drop faster/i.test(r.label)), "fast-drop listed in Keyboard shortcuts");
});

test("Round 4 Phase 2: landing grip stops horizontal slide within a short distance on a small platform", () => {
  const j = createJump();
  j.air = true;
  j.vy = -4;
  j.carryX = 16;
  j.carryZ = 0;
  let x = 0;
  let y = 5.05;
  const dt = 1 / 60;
  let landed = false;
  for (let f = 0; f < 60; f++) {
    const r = stepJump(j, y, 5, dt);
    y = r.y;
    if (r.landed) {
      landed = true;
      const g = applyLandingGrip(j.carryX, j.carryZ, dt, { hasMoveInput: false, groundSpeed: 5.5 });
      j.carryX = g.vx * 0.25;
      j.carryZ = g.vz * 0.25;
    } else if (!j.air && j.landingGripTimer > 0) {
      const g = applyLandingGrip(j.carryX, j.carryZ, dt, { hasMoveInput: false, groundSpeed: 5.5 });
      j.carryX = g.vx;
      j.carryZ = g.vz;
      x += j.carryX * dt;
    }
  }
  assert.equal(landed, true);
  assert.ok(x < 0.35, `figure should stick landing within 0.35 units, slid ${x.toFixed(3)}`);
  assert.equal(j.carryX, 0, "horizontal carry bleeds cleanly to zero");
});

test("flight model: smooth acceleration to a steady cruise, boost on run, gliding momentum", async () => {
  const { createFlight, stepFlight, FLIGHT } = await import("./world/motion.js");
  const { playerConfig } = await import("./config.js");
  const dt = 1 / 60;
  const f = createFlight(0, 0);
  stepFlight(f, { dirX: 0, dirZ: -1, throttle: 1, dt });
  assert.ok(f.speed > 0 && f.speed < FLIGHT.cruiseSpeed * 0.1, "no instant jump to cruise speed");
  let prev = f.speed;
  for (let i = 0; i < 60 * 6; i++) {
    stepFlight(f, { dirX: 0, dirZ: -1, throttle: 1, dt });
    assert.ok(f.speed >= prev - 1e-9, "speed rises smoothly");
    prev = f.speed;
  }
  assert.ok(Math.abs(f.speed - FLIGHT.cruiseSpeed) < 0.3, `steady cruise ${f.speed}`);
  assert.ok(Math.abs(f.vz + f.speed) < 1e-6 && Math.abs(f.vx) < 1e-6, "flies where forward points");
  for (let i = 0; i < 60 * 6; i++) stepFlight(f, { dirX: 0, dirZ: -1, throttle: 1, boost: true, dt });
  assert.ok(Math.abs(f.speed - FLIGHT.boostSpeed) < 0.5, `boost ${f.speed}`);
  assert.ok(FLIGHT.boostSpeed > FLIGHT.cruiseSpeed && FLIGHT.cruiseSpeed >= playerConfig.walkSpeed);

  // Let go: momentum glides on, slowing gently, still heading the same way.
  const top = f.speed;
  for (let i = 0; i < 60; i++) stepFlight(f, { dt });
  assert.ok(f.speed < top && f.speed > top * 0.6, `glides after one second: ${f.speed}`);
  assert.ok(f.vz < 0 && Math.abs(f.vx) < 1e-6);

  // A take-off keeps the ground velocity it launched with.
  const launch = createFlight(3, 4);
  assert.ok(Math.abs(launch.speed - 5) < 1e-9);
  const v = stepFlight(launch, { dt });
  assert.ok(v.vx > 2.9 && v.vz > 3.9);
});

test("flight model: wide banked turns at an air-tuned turn rate, flat under reduced motion", async () => {
  const { createFlight, stepFlight, FLIGHT, TURN_TUNING } = await import("./world/motion.js");
  const dt = 1 / 60;
  const f = createFlight(0, -FLIGHT.cruiseSpeed);
  const startHeading = f.heading;
  let maxRate = 0;
  let maxBank = 0;
  let last = f.heading;
  for (let i = 0; i < 30; i++) {
    stepFlight(f, { dirX: 1, dirZ: 0, throttle: 1, dt });
    const turned = Math.abs(Math.atan2(Math.sin(f.heading - last), Math.cos(f.heading - last))) / dt;
    maxRate = Math.max(maxRate, turned);
    maxBank = Math.max(maxBank, Math.abs(f.bank));
    last = f.heading;
  }
  assert.ok(maxRate <= FLIGHT.turnRate + 1e-6, "never turns faster than the air turn rate");
  assert.ok(FLIGHT.turnRate < TURN_TUNING.maxRate, "air turns are wider than ground turns");
  const halfSecond = Math.abs(Math.atan2(Math.sin(f.heading - startHeading), Math.cos(f.heading - startHeading)));
  assert.ok(halfSecond > 0.05 && halfSecond < Math.PI / 2, `no instant snap to the new heading (${halfSecond})`);
  assert.ok(maxBank > 0.1 && maxBank <= FLIGHT.bankMax + 1e-9, `banks into the turn (${maxBank})`);
  for (let i = 0; i < 60 * 4; i++) stepFlight(f, { dirX: 1, dirZ: 0, throttle: 1, dt });
  assert.ok(Math.abs(Math.sin(f.heading) - 1) < 0.01, "settles on the new heading");
  assert.ok(Math.abs(f.bank) < 0.05, "levels out after the turn");

  const rm = createFlight(0, -FLIGHT.cruiseSpeed);
  for (let i = 0; i < 20; i++) stepFlight(rm, { dirX: 1, dirZ: 0, throttle: 1, dt, reducedMotion: true });
  assert.equal(rm.bank, 0, "reduced motion: no banking roll");
});

test("flight camera trails further back while flying; tap-to-climb, cruise and fast drop still apply", async () => {
  const { stepFlightCamera, FLIGHT } = await import("./world/motion.js");
  let pull = 1;
  for (let i = 0; i < 240; i++) pull = stepFlightCamera(pull, true, 1 / 60);
  assert.ok(Math.abs(pull - FLIGHT.cameraPull) < 0.01 && FLIGHT.cameraPull > 1);
  assert.ok(stepFlightCamera(1, true, 1 / 60) < FLIGHT.cameraPull, "eases out");
  assert.equal(stepFlightCamera(1, true, 1 / 60, true), FLIGHT.cameraPull, "reduced motion: no camera glide");
  for (let i = 0; i < 240; i++) pull = stepFlightCamera(pull, false, 1 / 60);
  assert.ok(Math.abs(pull - 1) < 0.01, "back to the walking distance after landing");

  const jump = createJump();
  for (let i = 0; i < HOLD_TO_FLY_TAPS; i++) triggerJump(jump, 0, 0, { now: i * 0.2 });
  let y = 0;
  for (let i = 0; i < 60; i++) y = stepJump(jump, y, 0, 1 / 60, { holdJump: true }).y;
  assert.equal(jump.holdFlying, true, "hold-to-cruise after 7 taps");
  stepJump(jump, y, 0, 1 / 60, { fastDrop: true });
  assert.equal(jump.fastDropping, true, "C / hold still drops fast");

  const fs = await import("node:fs");
  const rig = fs.readFileSync(new URL("./world/rig.js", import.meta.url), "utf8");
  assert.match(rig, /stepFlight\(state\.flight/, "the rig flies with the flight model");
  assert.match(rig, /state\.camPull = stepFlightCamera\(/);
});
