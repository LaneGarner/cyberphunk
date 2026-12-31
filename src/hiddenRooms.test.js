import test from "node:test";
import assert from "node:assert/strict";
import { HIDDEN_ROOMS, detectHiddenRoom, buildHiddenRooms } from "./world/hiddenRooms.js";
import { mapTargets } from "./mapData.js";

test("Round 4 Phase 12: hidden rooms are unmarked on the map and trigger cleanly by proximity", () => {
  assert.ok(HIDDEN_ROOMS.length >= 2 && HIDDEN_ROOMS.length <= 3);
  const mapSlugs = new Set(mapTargets.map((p) => p.id));
  for (const r of HIDDEN_ROOMS) {
    assert.equal(mapSlugs.has(r.id), false, "hidden room must not appear on the map");
    assert.equal(detectHiddenRoom(r.x, r.y, r.z)?.id, r.id);
  }
  assert.equal(detectHiddenRoom(0, 0, 0), null);
  const built = buildHiddenRooms();
  assert.equal(built.group.children.length, HIDDEN_ROOMS.length);
  built.update(1.2, false);
  built.update(1.2, true);
});
