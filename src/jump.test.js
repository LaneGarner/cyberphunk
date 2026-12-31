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
