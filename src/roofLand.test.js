import test from "node:test";
import assert from "node:assert/strict";
import { playerColliders, roofSlabs, spaceCeilings, spaceExtents, cityBuildings } from "./world/city.js";
import { supportHeightAt, sweepVertical } from "./world/collision.js";
import { stepJump as stepJumpMotion, createJump as createJumpMotion } from "./world/motion.js";

function dropOnto(x, z, top) {
  const jump = createJumpMotion();
  jump.air = true;
  jump.vy = -2;
  let y = top + 12;
  for (let i = 0; i < 400; i++) {
    const prev = y;
    const floor = supportHeightAt(x, z, y, 0, playerColliders, 0.4);
    const res = stepJumpMotion(jump, y, floor, 1 / 30);
    const swept = sweepVertical(x, z, prev, res.y, playerColliders, 0.4);
    y = swept.landed ? swept.y : res.y;
    if (swept.landed || res.landed) return y;
    if (!jump.air && res.landed) return y;
  }
  return y;
}

test("dropping from above lands on every building roof", () => {
  const misses = [];
  for (const t of cityBuildings) {
    const b = t.box;
    const x = (b.minX + b.maxX) / 2;
    const z = (b.minZ + b.maxZ) / 2;
    const y = dropOnto(x, z, b.height);
    if (Math.abs(y - b.height) > 0.45) misses.push({ kind: "block", height: b.height, y });
  }
  for (const roof of roofSlabs) {
    const x = (roof.minX + roof.maxX) / 2;
    const z = (roof.minZ + roof.maxZ) / 2;
    const y = dropOnto(x, z, roof.height);
    if (y < roof.height - 0.45) misses.push({ kind: roof.slug, height: roof.height, y: +y.toFixed(2) });
  }
  assert.deepEqual(misses, []);
});

test("jumping up inside a space hits the ceiling", () => {
  const slug = "coffee-shop";
  const ceil = spaceCeilings[slug];
  const box = spaceExtents[slug][0];
  const x = (box.minX + box.maxX) / 2;
  const z = (box.minZ + box.maxZ) / 2;
  const roof = roofSlabs.find((r) => r.slug === slug);
  const prev = roof.minY - 1.74 - 0.3;
  const next = roof.minY - 1.74 + 0.6;
  const swept = sweepVertical(x, z, prev, next, playerColliders, 0.4);
  assert.equal(swept.hitCeiling, true);
  assert.ok(swept.y <= roof.minY - 1.74 + 0.02);
});
