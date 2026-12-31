import test from "node:test";
import assert from "node:assert/strict";
import { createSpaceInteractions, RECORD_SHOP_VINYLS } from "./world/spaceInteractions.js";

test("Phase 15 space interactions: record shop turntable, music store/hall/studio instruments, coffee pour", () => {
  const inter = createSpaceInteractions();
  assert.equal(inter.instrumentFor("music-store").id, "guitar");
  assert.equal(inter.instrumentFor("hall").id, "keys");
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

test("leaving an area cancels its activity: records, pour-over, pizza, tacos, weights and basketball", async () => {
  const { leaveAreaActivities } = await import("./world/spaceInteractions.js");
  const { createBasketballGame, awayFromCourt } = await import("./world/basketball.js");
  const { COURT } = await import("./world/cityLayout.js");
  const si = createSpaceInteractions();

  si.interact("record-shop", { inListeningRoom: false });
  assert.ok(si.carriedRecord);
  assert.deepEqual(leaveAreaActivities({ place: "record-shop", interactions: si }), ["record"]);
  assert.equal(si.carriedRecord, null, "a picked record goes back when you leave");
  assert.equal(si.promptFor("record-shop"), "pick up a record");

  si.interact("record-shop");
  si.interact("record-shop", { inListeningRoom: true });
  assert.ok(si.playingRecord);
  assert.deepEqual(leaveAreaActivities({ place: "record-shop", interactions: si }), ["turntable"]);
  assert.equal(si.playingRecord, null);

  si.interact("coffee-shop");
  assert.equal(si.promptFor("coffee-shop"), "skip pour-over");
  assert.deepEqual(leaveAreaActivities({ place: "coffee-shop", interactions: si }), ["coffee"]);
  assert.notEqual(si.promptFor("coffee-shop"), "skip pour-over");

  si.interact("pizzeria");
  assert.equal(si.pizzaBaking, true);
  assert.deepEqual(leaveAreaActivities({ place: "pizzeria", interactions: si }), ["pizza"]);
  assert.equal(si.pizzaBaking, false);
  assert.equal(si.pizzaCount, 0, "a cancelled pizza is not counted as made");

  si.interact("taco-truck");
  assert.deepEqual(leaveAreaActivities({ place: "taco-truck", interactions: si }), ["taco"]);
  assert.equal(si.promptFor("taco-truck"), "get more tacos");

  si.interact("gym");
  assert.equal(si.promptFor("gym"), "finish set");
  assert.deepEqual(leaveAreaActivities({ place: "gym", interactions: si }), ["gym"]);
  assert.equal(si.promptFor("gym"), "lift weights");

  assert.deepEqual(leaveAreaActivities({ place: "gym", interactions: si }), [], "nothing going on: nothing to cancel");

  // Basketball: walk off the court holding the ball and it goes back to the court.
  const ball = createBasketballGame();
  const [cx, cz] = COURT.center;
  for (let i = 0; i < 10 && !ball.held; i++) ball.step(1 / 60, { x: ball.ball.x, y: 0, z: ball.ball.z, facing: 0 });
  assert.equal(ball.held, true);
  assert.equal(ball.leaveCourtIfAway(cx, cz), false, "still on the court");
  ball.startCharge();
  const off = [COURT.surface.maxX + 10, cz];
  assert.equal(awayFromCourt(...off), true);
  assert.deepEqual(leaveAreaActivities({ place: null, interactions: si, basketball: ball, x: off[0], z: off[1] }), ["basketball"]);
  assert.equal(ball.held, false);
  assert.equal(ball.charging, false);
  assert.ok(Math.hypot(ball.ball.x - cx, ball.ball.z - cz) < 1e-9, "ball back at the court");
});

test("held instruments carry over anywhere; only area activities cancel on exit", async () => {
  const { leaveAreaActivities, SPACE_PLAY_INSTRUMENTS } = await import("./world/spaceInteractions.js");
  const { createPlayModeController } = await import("./audio/playMode.js");
  const si = createSpaceInteractions();
  const pm = createPlayModeController();
  const guitar = SPACE_PLAY_INSTRUMENTS["music-store"];
  pm.enter({ id: guitar.id, name: guitar.name, songKey: null });
  assert.equal(pm.isActive(), true);
  si.interact("coffee-shop");
  for (const place of ["music-store", "coffee-shop", "hall", "recording-studio"]) {
    leaveAreaActivities({ place, interactions: si });
    assert.equal(pm.isActive(), true, `still playing after leaving ${place}`);
    assert.equal(pm.activeStage().id, guitar.id);
  }
  assert.notEqual(si.promptFor("coffee-shop"), "skip pour-over", "but the pour-over was cancelled");

  const fs = await import("node:fs");
  const scene = fs.readFileSync(new URL("./world/CityScene.jsx", import.meta.url), "utf8");
  assert.match(scene, /if \(a\.place && a\.place !== place\) leaveArea\(a\.place\)/);
  assert.match(scene, /bball\.leaveCourtIfAway\(p\.x, p\.z\)/);
  assert.match(scene, /if \(a\.nearTaco && !nearTaco\) leaveArea\("taco-truck"\)/);
  const leave = scene.slice(scene.indexOf("const leaveArea = useCallback"), scene.indexOf("// Publishes a stable place change."));
  assert.ok(!/playMode\.(exit|releaseAll)/.test(leave), "leaving never exits play mode");
});
