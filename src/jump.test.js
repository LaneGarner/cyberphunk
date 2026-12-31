import test from "node:test";
import assert from "node:assert/strict";
import { createJump, triggerJump, stepJump, JUMP_VY, JUMP_GRAVITY } from "./world/motion.js";
import { supportHeightAt } from "./world/collision.js";
import { createKeyTracker, shortcutSections, JUMP_KEY, blocksBrowserDefault } from "./world/keys.js";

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
