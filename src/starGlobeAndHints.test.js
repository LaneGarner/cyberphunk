import test from "node:test";
import assert from "node:assert/strict";
import { starGlobeBlend } from "./world/starGlobe.js";
import { projectHintPosition } from "./world/actionHint.js";

test("Round 4 Phase 6: star globe fades in smoothly on full zoom-out and reverses to 0 on zoom-in", () => {
  assert.equal(starGlobeBlend(82), 0);
  assert.equal(starGlobeBlend(320), 0);
  const mid = starGlobeBlend(860);
  assert.ok(mid > 0.4 && mid < 0.6, `expected smooth midpoint blend, got ${mid}`);
  assert.equal(starGlobeBlend(1400), 1);
  assert.equal(starGlobeBlend(4000), 1);
});

test("Round 4 Phase 6: world-anchored action hints sit beside Dude, flip near right edge, and clamp inside viewport", () => {
  const center = projectHintPosition({ ndcX: 0, ndcY: 0, ndcZ: 0.2, width: 1440, height: 900 });
  assert.equal(center.visible, true);
  assert.ok(center.x > 720, "hint sits to the right of centered figure without covering him");

  const rightEdge = projectHintPosition({ ndcX: 0.95, ndcY: 0, ndcZ: 0.2, width: 390, height: 844 });
  assert.ok(rightEdge.x + 185 <= 390 - 14, "hint stays inside right edge on phone");
  assert.ok(rightEdge.x >= 14, "hint stays inside left edge on phone");
});
