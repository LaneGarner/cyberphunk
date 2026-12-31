import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spaces } from "./config.js";
import { SPACE_SIGN_SPECS, signMountSpec } from "./world/signsAndWindows.js";
import { playerColliders, roofSlabs } from "./world/city.js";
import { VIADUCT_DECKS, TRACK_Y } from "./world/loopTrain.js";
import { resolveCircle, supportHeightAt } from "./world/collision.js";
import { isNearInteractionSpot } from "./world/spaceInteractions.js";

test("no painted skyline window textures or cards exist in signsAndWindows.js", () => {
  const src = fs.readFileSync(new URL("./world/signsAndWindows.js", import.meta.url), "utf8");
  assert.ok(!src.includes("makeWindowTexture"), "painted window generator should be removed");
  assert.ok(!src.includes("intWinMat"), "interior painted window material should be removed");
  assert.ok(!src.includes("extWinMat"), "exterior painted window overlay should be removed");
});

test("every space sign has a real physical mount touching the ground or a solid facade wall", () => {
  let checked = 0;
  for (const s of spaces) {
    if (!SPACE_SIGN_SPECS[s.slug]) continue;
    const m = signMountSpec(s);
    checked++;
    if (s.outdoor) {
      assert.equal(m.kind, "posts", s.slug + " outdoor sign should mount on grounded posts");
      assert.equal(m.baseY, s.bounds?.minY ?? 0);
      assert.ok(m.touchesGround);
    } else {
      assert.equal(m.kind, "wall-brackets", s.slug + " indoor sign should mount on wall brackets");
      assert.ok(m.touchesWall);
    }
  }
  assert.ok(checked >= 15);
});

test("trees have solid, landable canopies in playerColliders", () => {
  const canopies = playerColliders.filter((c) => c.kind === "tree-canopy");
  assert.ok(canopies.length >= 10, "expected >= 10 tree canopies, got " + canopies.length);
  const c = canopies[0];
  const p = { x: c.x + c.radius * 0.5, y: (c.minY + c.height) / 2, z: c.z };
  resolveCircle(p, 0.35, [c], 0.5);
  assert.ok(Math.hypot(p.x - c.x, p.z - c.z) >= c.radius + 0.3, "flying into tree canopy should be blocked");
  const topY = supportHeightAt(c.x, c.z, c.height + 0.1, 0, [c], 0.35);
  assert.equal(topY, c.height, "dropping onto tree canopy should land on its top");
});

test("elevated train tracks (VIADUCT_DECKS) are solid and walkable in playerColliders", () => {
  assert.ok(VIADUCT_DECKS.length >= 4);
  for (const d of VIADUCT_DECKS) {
    const match = roofSlabs.find((r) => r.minX === d.minX && r.maxX === d.maxX && r.minZ === d.minZ && r.maxZ === d.maxZ && r.height === TRACK_Y);
    assert.ok(match, "viaduct track deck must have a matching walkable slab");
    assert.ok(playerColliders.includes(match));
  }
});

test("interaction hints require proximity, facing, and grounded state (never while flying over)", () => {
  const spot = { x: 10, z: 20, y: 0 };
  assert.equal(isNearInteractionSpot({ pos: { x: 10, y: 0, z: 28 }, facing: Math.PI, spot, airborne: false }), false);
  assert.equal(isNearInteractionSpot({ pos: { x: 10, y: 0.5, z: 21 }, facing: Math.PI, spot, airborne: true }), false);
  assert.equal(isNearInteractionSpot({ pos: { x: 10, y: 7.0, z: 21 }, facing: Math.PI, spot, airborne: false }), false);
  assert.equal(isNearInteractionSpot({ pos: { x: 10, y: 0, z: 22 }, facing: Math.PI, spot, airborne: false }), true);
  assert.equal(isNearInteractionSpot({ pos: { x: 10, y: 0, z: 23.5 }, facing: Math.PI, spot, airborne: false, wasActive: false }), false);
  assert.equal(isNearInteractionSpot({ pos: { x: 10, y: 0, z: 23.5 }, facing: Math.PI, spot, airborne: false, wasActive: true }), true);
});
