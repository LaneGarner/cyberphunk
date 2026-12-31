import test from "node:test";
import assert from "node:assert/strict";
import { createSpaceInteractions, RECORD_SHOP_VINYLS } from "./world/spaceInteractions.js";

test("Phase 15 space interactions: record shop turntable, music store/hall/studio instruments, coffee pour", () => {
  const inter = createSpaceInteractions();
  assert.equal(inter.instrumentFor("music-store").id, "guitar");
  assert.equal(inter.instrumentFor("music-hall").id, "keys");
  assert.equal(inter.instrumentFor("recording-studio").id, "keys");
  assert.equal(inter.promptFor("record-shop"), "pick up a record");
  const r0 = inter.interact("record-shop");
  assert.equal(r0.kind, "vinyl");
  assert.equal(r0.record.title, RECORD_SHOP_VINYLS[0].title);
  const r1 = inter.interact("record-shop");
  assert.equal(r1.index, 1);
  assert.equal(inter.promptFor("coffee-shop"), "make pour-over");
  const c = inter.interact("coffee-shop");
  assert.equal(c.kind, "coffee");
  assert.equal(c.count, 1);
  assert.equal(inter.promptFor("coffee-shop"), "skip pour-over");
  inter.finishCoffee();
  assert.equal(inter.promptFor("coffee-shop"), "make another pour-over");
});


test("Round 4 Phase 8: crate-dig picks up record, listening room plays it on turntable, leaving stops it", () => {
  const si = createSpaceInteractions();
  assert.equal(si.carriedRecord, null);
  const pick = si.interact("record-shop", { inListeningRoom: false });
  assert.equal(pick.kind, "vinyl");
  assert.ok(si.carriedRecord && si.carriedRecord.file.endsWith(".mp3"));
  assert.ok(si.promptFor("record-shop", { inListeningRoom: true }).includes("turntable"));
  const play = si.interact("record-shop", { inListeningRoom: true });
  assert.equal(play.kind, "turntable-play");
  assert.equal(si.carriedRecord, null);
  assert.equal(si.playingRecord.id, pick.record.id);
  const left = si.onLeavePlace("record-shop");
  assert.equal(left.kind, "turntable-stop");
  assert.equal(si.playingRecord, null);
});


test("Round 4 Phase 9: pizzeria one-press automatic pizza making + skippable bake", () => {
  const si = createSpaceInteractions();
  assert.equal(si.promptFor("pizzeria"), "make pizza");
  const start = si.interact("pizzeria");
  assert.equal(start.kind, "pizza-start");
  assert.equal(si.pizzaBaking, true);
  assert.equal(si.promptFor("pizzeria"), "skip pizza bake");
  const skip = si.interact("pizzeria");
  assert.equal(skip.kind, "pizza-skip");
  assert.equal(si.pizzaBaking, false);
  assert.equal(si.pizzaCount, 1);
  assert.equal(si.promptFor("pizzeria"), "make another pizza");
});


test("Round 4 Phase 10: coffee pour-over, taco truck, gym weights and library credits", async () => {
  const { CREDITS } = await import("./data/credits.js");
  assert.ok(CREDITS.sections.length >= 2);
  assert.ok(CREDITS.sections[0].items.some((i) => i.name.includes("lane")));
  const si = createSpaceInteractions();
  assert.equal(si.promptFor("taco-truck"), "get tacos");
  assert.equal(si.interact("taco-truck").kind, "taco-start");
  assert.equal(si.promptFor("taco-truck"), "skip taco prep");
  assert.equal(si.interact("taco-truck").kind, "taco-skip");
  assert.equal(si.promptFor("gym"), "lift weights");
  assert.equal(si.interact("gym").kind, "gym-start");
  assert.equal(si.promptFor("library"), "read credits");
  assert.equal(si.interact("library").kind, "credits-open");
});
