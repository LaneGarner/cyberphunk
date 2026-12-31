import test from "node:test";
import assert from "node:assert/strict";
import { createSpaceInteractions, RECORD_SHOP_VINYLS } from "./world/spaceInteractions.js";

test("Phase 15 space interactions: record shop turntable, music store/hall/studio instruments, coffee pour", () => {
  const inter = createSpaceInteractions();
  assert.equal(inter.instrumentFor("music-store").id, "guitar");
  assert.equal(inter.instrumentFor("music-hall").id, "keys");
  assert.equal(inter.instrumentFor("recording-studio").id, "keys");
  assert.equal(inter.promptFor("record-shop"), "Spin a record");
  const r0 = inter.interact("record-shop");
  assert.equal(r0.kind, "vinyl");
  assert.equal(r0.record.title, RECORD_SHOP_VINYLS[0].title);
  const r1 = inter.interact("record-shop");
  assert.equal(r1.index, 1);
  assert.equal(inter.promptFor("coffee-shop"), "Pour coffee");
  const c = inter.interact("coffee-shop");
  assert.equal(c.kind, "coffee");
  assert.equal(c.count, 1);
  assert.equal(inter.promptFor("coffee-shop"), "Pour another coffee");
});
