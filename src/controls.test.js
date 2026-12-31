import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createKeyTracker,
  createPriorityChain,
  commandFor,
  focusTrapTarget,
  isContextPress,
  shortcutSections,
  blocksBrowserDefault,
  commandKeyCode,
  keyLabel,
  COMMAND_KEYS,
  CONTEXT_KEY,
  CONTEXT_PRIORITY,
  ESCAPE_PRIORITY,
  HELD_KEYS,
  KEY_ACTIONS,
} from "./world/keys.js";
import {
  ULTRA_MULTIPLIER,
  TAP_SPEED,
  createTapCadence,
  recordTap,
  tapTargetFraction,
  stepTapSpeed,
  clickWalkFraction,
  createTurnState,
  stepTurn,
  TURN_TUNING,
  keySpeedFraction,
  moveWithSubsteps,
  hopPhysics,
  createHop,
  startHop,
  stepHop,
  wheelZoomLog,
  ZOOM,
} from "./world/motion.js";
import { playerConfig, cameraConfig } from "./config.js";

const ev = (code, flags = {}) => ({ code, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, repeat: false, ...flags });

test("speed tiers: walk, Shift run, Cmd+Shift ultra (Mac)", () => {
  const k = createKeyTracker({ isMac: true });
  const walkFrac = playerConfig.walkSpeed / playerConfig.runSpeed;
  k.down(ev("KeyW"), 0);
  assert.equal(keySpeedFraction(k.actions, walkFrac), walkFrac);
  k.down(ev("ShiftLeft", { shiftKey: true }), 10);
  assert.equal(keySpeedFraction(k.actions, walkFrac), 1);
  k.down(ev("MetaLeft", { shiftKey: true, metaKey: true }), 20);
  assert.equal(keySpeedFraction(k.actions, walkFrac), ULTRA_MULTIPLIER);
  assert.ok(ULTRA_MULTIPLIER >= 2 && ULTRA_MULTIPLIER <= 2.5);
});

test("Ctrl+Shift is ultra off Mac; Meta is not", () => {
  const k = createKeyTracker({ isMac: false });
  k.down(ev("ArrowUp"), 0);
  k.down(ev("ShiftRight", { shiftKey: true }), 0);
  k.down(ev("MetaLeft", { shiftKey: true, metaKey: true }), 0);
  assert.ok(!k.actions.has("ultra"));
  k.down(ev("ControlLeft", { shiftKey: true, metaKey: true, ctrlKey: true }), 0);
  assert.ok(k.actions.has("ultra"));
});

test("left/right Shift: releasing one side keeps running", () => {
  const k = createKeyTracker({ isMac: true });
  k.down(ev("ShiftLeft", { shiftKey: true }), 0);
  k.down(ev("ShiftRight", { shiftKey: true }), 0);
  k.up(ev("ShiftLeft", { shiftKey: true }), 0);
  assert.ok(k.actions.has("run"));
  k.up(ev("ShiftRight"), 0);
  assert.ok(!k.actions.has("run"));
});

test("stale Shift is dropped when a later event says Shift is up", () => {
  const k = createKeyTracker({ isMac: true });
  k.down(ev("ShiftLeft", { shiftKey: true }), 0);
  k.down(ev("KeyW"), 10);
  assert.ok(!k.actions.has("run"));
  assert.ok(k.actions.has("forward"));
});

test("Mac: a key released while Meta is held (keyup swallowed) stops after its lease", () => {
  const k = createKeyTracker({ isMac: true });
  k.down(ev("MetaLeft", { metaKey: true }), 0);
  k.down(ev("ShiftLeft", { metaKey: true, shiftKey: true }), 0);
  k.down(ev("ArrowUp", { metaKey: true, shiftKey: true }), 0);
  assert.ok(k.actions.has("forward") && k.actions.has("ultra"));
  // Key repeats keep it alive while held...
  for (let t = 400; t <= 1400; t += 50) {
    k.down(ev("ArrowUp", { metaKey: true, shiftKey: true, repeat: true }), t);
    k.prune(t + 1);
    assert.ok(k.actions.has("forward"));
  }
  // ...then the arrow is released with no keyup delivered: it must expire on its own.
  k.prune(1400 + 300);
  assert.ok(!k.actions.has("forward"));
});

test("Mac: releasing Meta never leaves a swallowed key moving", () => {
  const k = createKeyTracker({ isMac: true });
  k.down(ev("KeyW"), 0);
  k.down(ev("MetaLeft", { metaKey: true }), 100);
  k.up(ev("MetaLeft"), 200); // W keyup was swallowed earlier
  k.prune(200 + 250);
  assert.ok(!k.actions.has("forward"));
});

test("blur-style clear drops everything", () => {
  const k = createKeyTracker({ isMac: true });
  k.down(ev("KeyW"), 0);
  k.down(ev("ShiftLeft", { shiftKey: true }), 0);
  k.clear();
  assert.equal(k.actions.size, 0);
});

test("hop: lone Command tap hops; with any other key it does not", () => {
  const k = createKeyTracker({ isMac: true });
  k.down(ev("MetaLeft", { metaKey: true }), 0);
  k.up(ev("MetaLeft"), 120);
  assert.equal(k.consumeHop(), true);
  assert.equal(k.consumeHop(), false);

  k.down(ev("MetaLeft", { metaKey: true }), 1000);
  k.down(ev("ShiftLeft", { metaKey: true, shiftKey: true }), 1050);
  k.up(ev("ShiftLeft", { metaKey: true }), 1080);
  k.up(ev("MetaLeft"), 1100);
  assert.equal(k.consumeHop(), false, "Shift in between");

  const k2 = createKeyTracker({ isMac: true });
  k2.down(ev("MetaLeft", { metaKey: true }), 0);
  k2.up(ev("MetaLeft"), 900);
  assert.equal(k2.consumeHop(), false, "a long hold is not a tap");

  k2.down(ev("MetaLeft", { metaKey: true }), 2000);
  k2.disarmHop(); // a click or wheel in between
  k2.up(ev("MetaLeft"), 2100);
  assert.equal(k2.consumeHop(), false);
});

test("hop while walking: a lone Command tap with movement held hops; Cmd+Shift or a key in between does not", () => {
  const k = createKeyTracker({ isMac: true });
  k.down(ev("ArrowUp"), 0);
  k.down(ev("KeyD"), 10);
  k.down(ev("MetaLeft", { metaKey: true }), 50);
  k.up(ev("MetaLeft"), 120);
  assert.equal(k.consumeHop(), true, "hop carries the walk's momentum");
  assert.ok(k.actions.has("forward") && k.actions.has("right"), "still walking after the hop");
  // Walking keys auto-repeating during the tap are not new presses.
  k.down(ev("MetaLeft", { metaKey: true }), 600);
  k.down(ev("ArrowUp", { metaKey: true, repeat: true }), 650);
  k.up(ev("MetaLeft"), 700);
  assert.equal(k.consumeHop(), true, "key repeats do not cancel the hop");

  const shift = createKeyTracker({ isMac: true });
  shift.down(ev("KeyW"), 0);
  shift.down(ev("ShiftLeft", { shiftKey: true }), 10);
  shift.down(ev("MetaLeft", { shiftKey: true, metaKey: true }), 50);
  shift.up(ev("MetaLeft", { shiftKey: true }), 120);
  assert.equal(shift.consumeHop(), false, "Cmd+Shift is ultra, not a hop");

  const between = createKeyTracker({ isMac: true });
  between.down(ev("KeyW"), 0);
  between.down(ev("MetaLeft", { metaKey: true }), 50);
  between.down(ev("KeyA", { metaKey: true }), 80);
  between.up(ev("MetaLeft"), 120);
  assert.equal(between.consumeHop(), false, "another key pressed between Command down and up");

  const pc = createKeyTracker({ isMac: false });
  pc.down(ev("KeyW"), 0);
  pc.down(ev("ControlLeft", { ctrlKey: true }), 50);
  pc.up(ev("ControlLeft"), 120);
  assert.equal(pc.consumeHop(), true, "Ctrl tap while walking hops off Mac");
});

test("hop: Ctrl tap off Mac, and Ctrl on Mac does not hop", () => {
  const pc = createKeyTracker({ isMac: false });
  pc.down(ev("ControlLeft", { ctrlKey: true }), 0);
  pc.up(ev("ControlLeft"), 100);
  assert.equal(pc.consumeHop(), true);
  const mac = createKeyTracker({ isMac: true });
  mac.down(ev("ControlLeft", { ctrlKey: true }), 0);
  mac.up(ev("ControlLeft"), 100);
  assert.equal(mac.consumeHop(), false);
});

test("substeps: ultra speed never tunnels through a 0.4-thick wall", () => {
  const wall = [{ minX: 0, maxX: 0.4, minZ: -50, maxZ: 50, height: 10 }];
  const radius = playerConfig.radius * playerConfig.scale * 0.7;
  const ultra = playerConfig.runSpeed * ULTRA_MULTIPLIER;
  for (const startX of [-radius - 0.001, -1, -1.4, -2.2]) {
    const p = { x: startX, y: 0, z: 0 };
    const ground = { groundY: 0 };
    for (let i = 0; i < 20; i++) {
      moveWithSubsteps(p, ground, ultra * 0.05, 0.3, { groundAt: () => 0, colliders: wall, radius, stepHeight: 0.9, bounds: 100 });
    }
    assert.ok(p.x <= -radius + 1e-6, `from ${startX} ended at ${p.x}`);
  }
});

test("substeps: a ledge taller than a step blocks, even at ultra speed", () => {
  const groundAt = (x) => (x > 1 ? 3 : 0);
  const p = { x: 0, y: 0, z: 0 };
  const ground = { groundY: 0 };
  moveWithSubsteps(p, ground, 1.8, 0, { groundAt, colliders: [], radius: 0.6, stepHeight: 0.9, bounds: 100 });
  assert.ok(p.x <= 1);
  assert.equal(ground.groundY, 0);
});

test("hop: short arc, lands, no double hop", () => {
  const { speed, gravity } = hopPhysics(playerConfig.scale);
  const hop = createHop();
  assert.ok(startHop(hop, speed, 3, 0));
  assert.equal(startHop(hop, speed, 0, 0), false, "no double jump while airborne");
  let peak = 0;
  let t = 0;
  while (!stepHop(hop, 1 / 60, gravity)) {
    peak = Math.max(peak, hop.y);
    t += 1 / 60;
    assert.ok(t < 2);
  }
  assert.ok(peak > 0.5 && peak < 1.2, `peak ${peak}`);
  assert.ok(t > 0.3 && t < 0.55, `airtime ${t}`);
  assert.equal(hop.y, 0);
  assert.ok(startHop(hop, speed, 0, 0), "can hop again after landing");
});

test("wheel zoom: trackpad swipes cover city and full zoom-out range smoothly", () => {
  const { maxDistance, minDistance } = cameraConfig;
  assert.ok(maxDistance >= 3000, `maxDistance ${maxDistance} allows zooming all the way out`);
  assert.equal(minDistance, 7.5);
  // A typical two-finger swipe: ~60 small pixel events of ~8px, clamped like the rig does.
  const swipe = (dist, sign) => {
    for (let i = 0; i < 60; i++) dist = Math.min(maxDistance, Math.max(minDistance, dist * Math.exp(wheelZoomLog({ deltaY: sign * 8.4, deltaMode: 0 }))));
    return dist;
  };
  const citySpan = Math.log(125 / minDistance);
  const perSwipe = -Math.log(swipe(125, -1) / 125);
  assert.ok(perSwipe >= citySpan / 2, `one swipe covers ${((perSwipe / citySpan) * 100).toFixed(0)}% of city range`);

  let dist = maxDistance;
  let swipes = 0;
  while (dist > minDistance && swipes < 6) {
    dist = swipe(dist, -1);
    swipes++;
  }
  assert.equal(dist, minDistance, "reaches the closest view");
  assert.ok(swipes >= 2 && swipes <= 4, `full zoom in took ${swipes} swipes`);

  swipes = 0;
  while (dist < maxDistance && swipes < 6) {
    dist = swipe(dist, 1);
    swipes++;
  }
  assert.ok(swipes >= 2 && swipes <= 4, `full zoom out took ${swipes} swipes`);

  // Mouse notches stay moderate across the full zoom range.
  const notches = Math.log(maxDistance / minDistance) / wheelZoomLog({ deltaY: 100, deltaMode: 0 });
  assert.ok(notches >= 12 && notches <= 50, `notches ${notches}`);
});

test("wheel zoom: discrete mouse notches stay moderate; modes are normalized", () => {
  const notch = wheelZoomLog({ deltaY: 100, deltaMode: 0 });
  assert.ok(Math.abs(notch - ZOOM.mouseStep) < 1e-9);
  assert.ok(Math.abs(wheelZoomLog({ deltaY: 3, deltaMode: 1 }) - ZOOM.mouseStep) < 1e-9);
  assert.ok(Math.abs(wheelZoomLog({ deltaY: 1, deltaMode: 2 }) - ZOOM.mouseStep) < 1e-9);
  assert.ok(wheelZoomLog({ deltaY: 2000, deltaMode: 0 }) <= ZOOM.maxLogPerEvent);
  assert.ok(wheelZoomLog({ deltaY: -3, deltaMode: 0, ctrlKey: true }) < 0, "pinch out zooms in");
  assert.equal(wheelZoomLog({ deltaY: 0 }), 0);
});

// ---------- Click / tap-to-walk speed ----------

const walkFrac = playerConfig.walkSpeed / playerConfig.runSpeed;

function tapAt(times) {
  const c = createTapCadence();
  for (const t of times) recordTap(c, t);
  return c;
}

// Eases the cadence speed for `seconds` at 60 fps (no new taps) and returns it.
function settle(c, from, seconds) {
  let f = 0;
  for (let t = 0; t <= seconds; t += 1 / 60) f = stepTapSpeed(c, from + t, 1 / 60, walkFrac);
  return f;
}

test("tap speed: a single or slow clicks walk", () => {
  assert.equal(tapTargetFraction(tapAt([0]), 0, walkFrac), walkFrac);
  assert.equal(tapTargetFraction(tapAt([0, 0.9, 1.8]), 1.8, walkFrac), walkFrac, "slow clicks");
  assert.equal(tapTargetFraction(tapAt([0, 2]), 2, walkFrac), walkFrac, "outside the rolling window");
  const fresh = createTapCadence();
  recordTap(fresh, 0);
  assert.equal(stepTapSpeed(fresh, 0, 1 / 60, walkFrac), walkFrac, "a walk starts at walking pace");
});

test("tap speed: rapid clicks ramp up to jog, very rapid to ultra", () => {
  const medium = tapTargetFraction(tapAt([0, 0.45, 0.9]), 0.9, walkFrac);
  assert.ok(medium > walkFrac && medium < 1, `medium ${medium}`);
  assert.ok(Math.abs(tapTargetFraction(tapAt([0, 0.34, 0.68, 1.02]), 1.02, walkFrac) - 1) < 1e-9, "rapid = Shift jog");
  assert.equal(tapTargetFraction(tapAt([0, 0.15, 0.3, 0.45]), 0.45, walkFrac), ULTRA_MULTIPLIER, "very rapid = ultra");
  // The ramp is monotonic in click rate.
  let prev = 0;
  for (let gap = 0.7; gap >= 0.1; gap -= 0.02) {
    const f = tapTargetFraction(tapAt([0, gap, 2 * gap, 3 * gap]), 3 * gap, walkFrac);
    assert.ok(f >= prev - 1e-9, `gap ${gap.toFixed(2)}`);
    prev = f;
  }
  // The eased speed rises smoothly (no jump to ultra on the first frame).
  const c = tapAt([0, 0.15, 0.3, 0.45]);
  stepTapSpeed(c, 0.45, 1 / 60, walkFrac);
  const firstFrame = stepTapSpeed(c, 0.45 + 1 / 60, 1 / 60, walkFrac);
  assert.ok(firstFrame < 1, `first frame ${firstFrame}`);
});

test("tap speed: only the last few taps in a short window count", () => {
  const c = tapAt([0, 0.1, 0.2, 0.3, 1.0, 1.5]);
  assert.ok(c.taps.length <= TAP_SPEED.maxTaps);
  assert.ok(c.taps.every((t) => 1.5 - t <= TAP_SPEED.windowSeconds));
});

test("tap speed: eases back down to walk as clicking slows", () => {
  const c = tapAt([0, 0.15, 0.3, 0.45]);
  const peak = settle(c, 0.45, 0.25);
  assert.ok(peak > 1.5, `peak ${peak}`);
  const soon = stepTapSpeed(c, 0.45 + 0.4, 1 / 60, walkFrac);
  assert.ok(soon > walkFrac && soon < peak, "falls gradually, not a snap");
  const later = settle(c, 0.85, 3);
  assert.ok(Math.abs(later - walkFrac) < 0.02, `later ${later}`);
});

test("tap speed: Shift forces jog and Cmd/Ctrl+Shift forces ultra during click-to-walk", () => {
  const mac = createKeyTracker({ isMac: true });
  assert.equal(clickWalkFraction(walkFrac, mac.actions, walkFrac), walkFrac);
  mac.down(ev("ShiftLeft", { shiftKey: true }), 0);
  assert.equal(clickWalkFraction(walkFrac, mac.actions, walkFrac), 1);
  mac.down(ev("MetaLeft", { shiftKey: true, metaKey: true }), 10);
  assert.equal(clickWalkFraction(walkFrac, mac.actions, walkFrac), ULTRA_MULTIPLIER);
  const pc = createKeyTracker({ isMac: false });
  pc.down(ev("ShiftLeft", { shiftKey: true }), 0);
  pc.down(ev("ControlLeft", { shiftKey: true, ctrlKey: true }), 0);
  assert.equal(clickWalkFraction(walkFrac, pc.actions, walkFrac), ULTRA_MULTIPLIER);
  // Shift never slows a faster tap rhythm.
  const shiftOnly = createKeyTracker({ isMac: true });
  shiftOnly.down(ev("ShiftLeft", { shiftKey: true }), 0);
  assert.equal(clickWalkFraction(ULTRA_MULTIPLIER, shiftOnly.actions, walkFrac), ULTRA_MULTIPLIER);
});

// ---------- Keymap: E action key, Esc order, shortcut list ----------

test("keymap: E is the one action key, F and P are free, Esc is the back command", () => {
  assert.equal(COMMAND_KEYS.ride, undefined, "no separate ride command");
  assert.equal(COMMAND_KEYS.play, undefined, "no separate play command");
  assert.equal(commandFor(ev("KeyF")), null, "F is unmapped");
  assert.equal(commandFor(ev("KeyP")), null, "P is unmapped");
  assert.equal(KEY_ACTIONS.KeyF, undefined);
  assert.equal(KEY_ACTIONS.KeyP, undefined);
  assert.equal(commandFor({ ...ev("Escape"), key: "Escape" }), "back");
  assert.equal(commandFor(ev("KeyM")), "map");
  assert.equal(commandFor(ev("KeyM", { metaKey: true })), null, "modifier shortcuts stay with the browser");
  assert.equal(CONTEXT_KEY, "KeyE");
  assert.equal(KEY_ACTIONS.KeyE, "zoomIn", "E falls back to zoom in");
  const all = Object.values(COMMAND_KEYS).flatMap((d) => d.codes ?? []);
  const held = Object.values(HELD_KEYS).flat();
  assert.equal(new Set([...all, ...held]).size, all.length + held.length, "no key is bound twice");
});

test("keymap: E context action takes the press, otherwise E zooms in", () => {
  const chain = createPriorityChain();
  const k = createKeyTracker({ isMac: true });
  const press = () => {
    k.down(ev("KeyE"), 0);
    if (isContextPress(ev("KeyE")) && chain.run()) k.claim(CONTEXT_KEY);
  };
  press();
  assert.ok(k.actions.has("zoomIn"), "no context action: zoom in");
  k.up(ev("KeyE"), 50);

  const ran = [];
  let holdingBall = false;
  chain.register({ id: "play", priority: CONTEXT_PRIORITY.play, available: () => true, run: () => ran.push("play") });
  chain.register({ id: "shoot", priority: CONTEXT_PRIORITY.shoot, available: () => holdingBall, run: () => ran.push("shoot") });
  press();
  assert.deepEqual(ran, ["play"]);
  assert.ok(!k.actions.has("zoomIn"), "a claimed E does not zoom");
  k.up(ev("KeyE"), 100);
  holdingBall = true;
  press();
  assert.deepEqual(ran, ["play", "shoot"], "shooting outranks play");
  k.up(ev("KeyE"), 150);
  assert.ok(!k.actions.has("zoomIn"));
  assert.equal(isContextPress(ev("KeyE", { metaKey: true })), false);
  assert.equal(isContextPress(ev("KeyE", { repeat: true })), false);
});

test("keymap: Esc strictly leaves play mode, then closes a menu, dialog or map, then returns to the street", () => {
  const chain = createPriorityChain();
  const closed = [];
  const open = { play: true, menu: true, map: true, dialog: true, space: true };
  for (const id of ["space", "dialog", "map", "menu", "play"]) {
    chain.register({
      id,
      priority: ESCAPE_PRIORITY[id],
      available: () => open[id],
      run: () => {
        open[id] = false;
        closed.push(id);
      },
    });
  }
  assert.equal(chain.active(), "play", "play mode goes first even with a menu open");
  for (let i = 0; i < 5; i++) assert.ok(chain.run());
  assert.equal(chain.run(), false, "nothing left to close");
  assert.equal(closed[0], "play");
  assert.deepEqual(new Set(closed.slice(1, 4)), new Set(["menu", "map", "dialog"]));
  assert.equal(closed[4], "space", "returning to the street comes last");
  assert.ok(ESCAPE_PRIORITY.play > ESCAPE_PRIORITY.menu);
  assert.ok(ESCAPE_PRIORITY.play > ESCAPE_PRIORITY.map);
  assert.ok(ESCAPE_PRIORITY.play > ESCAPE_PRIORITY.dialog);
  for (const k of ["menu", "map", "dialog"]) assert.ok(ESCAPE_PRIORITY[k] > ESCAPE_PRIORITY.space);

  // Only the street return left: Esc inside a space steps outside.
  const inside = createPriorityChain();
  let place = "pizzeria";
  inside.register({ id: "space", priority: ESCAPE_PRIORITY.space, available: () => Boolean(place), run: () => { place = null; } });
  inside.register({ id: "menu", priority: ESCAPE_PRIORITY.menu, available: () => false, run: () => assert.fail("closed menu") });
  assert.ok(inside.run());
  assert.equal(place, null);
  assert.equal(inside.run(), false, "on the street Esc has nothing to do");
});

test("Esc street return: every space's exit is its entrance, facing out, and the shortcut is listed", async () => {
  const { spaces } = await import("./config.js");
  const { streetExitFor } = await import("./places.js");
  let checked = 0;
  for (const sp of spaces.filter((s) => s.status === "built" && s.entrance)) {
    const exit = streetExitFor(sp);
    assert.deepEqual([exit.x, exit.z], sp.entrance, sp.slug);
    const inner = sp.spawn ?? sp.center;
    const outX = exit.x - inner[0];
    const outZ = exit.z - inner[1];
    if (Math.hypot(outX, outZ) > 1e-6) {
      const dot = Math.sin(exit.facing) * outX + Math.cos(exit.facing) * outZ;
      assert.ok(dot > 0, `${sp.slug} faces out of the space`);
    }
    checked++;
  }
  assert.ok(checked >= 10);
  const kb = shortcutSections({ isMac: true }).find((s) => s.title === "Keyboard");
  const esc = kb.rows.find((r) => r.ways.some((w) => w.keys.some((k) => k.text === "Esc")));
  assert.ok(esc && /play mode/i.test(esc.label) && /menu/i.test(esc.label) && /street/i.test(esc.label), esc?.label);
  const scene = readFileSync(new URL("./world/CityScene.jsx", import.meta.url), "utf8");
  assert.match(scene, /id: "space",\s*priority: ESCAPE_PRIORITY\.space/);
  const app = readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  assert.match(app, /registerEscape\(\{ id: "dialog", priority: ESCAPE_PRIORITY\.dialog/);
});

test("goofy steering: off by default and saved; on, it swaps left/right for keys and stick only", async () => {
  const store = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
  });
  const view = await import("./world/view.js");
  const { steerX } = await import("./world/input.js");
  view.reloadGoofy();
  assert.equal(view.prefersGoofy(), false, "off by default");
  assert.equal(steerX(1), 1, "off: right stays right");
  assert.equal(steerX(-0.6), -0.6, "off: stick left stays left");
  assert.equal(steerX(0), 0);

  view.setGoofy(true);
  assert.equal(store.get(view.GOOFY_STORAGE_KEY), "on", "saved across visits");
  view.reloadGoofy();
  assert.equal(view.prefersGoofy(), true, "a new visit keeps it on");
  assert.equal(steerX(1), -1, "on: right key steers left");
  assert.equal(steerX(-1), 1, "on: left key steers right");
  assert.equal(steerX(0.6), -0.6, "on: stick mirrors");
  assert.equal(steerX(0), 0);
  view.setGoofy(false);
  view.reloadGoofy();
  assert.equal(view.prefersGoofy(), false);
  assert.equal(steerX(1), 1);

  // The rig passes keyboard turns/strafes and the stick through steerX; drag look does not.
  const rig = readFileSync(new URL("./world/rig.js", import.meta.url), "utf8");
  assert.match(rig, /const keyTurn = steerX\(/);
  assert.match(rig, /inX = steerX\(input\.stick\.x\)/);
  assert.match(rig, /state\.tYaw -= \(e\.clientX - drag\.lx\) \* 0\.0055;/, "first-person look untouched");
  assert.match(rig, /state\.tYaw -= \(e\.clientX - drag\.lx\) \* 0\.0065;/, "orbit drag untouched");
  const look = rig.slice(rig.indexOf("const onMove"), rig.indexOf("const stopListening"));
  assert.ok(!look.includes("steerX"), "camera look is never reversed");

  // A plain native on/off toggle in the controls menu.
  const menu = readFileSync(new URL("./ControlsMenu.jsx", import.meta.url), "utf8");
  assert.match(menu, /<span className="controls-item-label">goofy<\/span>\s*<input type="checkbox" checked=\{view\.goofy\} onChange=\{\(e\) => setGoofy\(e\.target\.checked\)\} \/>/);
});

test("keymap: modal Tab focus trap wraps at the ends", () => {
  const [a, b, c] = [{}, {}, {}];
  const tab = (shiftKey) => ({ key: "Tab", shiftKey });
  assert.equal(focusTrapTarget(tab(false), [a, b, c], c), a);
  assert.equal(focusTrapTarget(tab(true), [a, b, c], a), c);
  assert.equal(focusTrapTarget(tab(false), [a, b, c], a), null);
  assert.equal(focusTrapTarget({ key: "x" }, [a], a), undefined);
});

test("shortcut list: E action key (ride, play, interact, shoot) and click/tap speed are listed", () => {
  const sections = shortcutSections({ isMac: true, touch: true });
  const rows = (title) => sections.find((s) => s.title === title).rows.map((r) => r.label);
  const keyboard = sections.find((s) => s.title === "Keyboard").rows;
  const action = keyboard.find((r) => /shoot/i.test(r.label));
  assert.ok(action && action.ways[0].keys[0].text === "E");
  assert.ok(/ride/i.test(action.label) && /instrument/i.test(action.label) && /interact/i.test(action.label));
  const keyboardKeys = keyboard.flatMap((r) => r.ways.flatMap((w) => w.keys.map((k) => k.text)));
  assert.ok(!keyboardKeys.includes("F") && !keyboardKeys.includes("P"), "F and P are free outside play mode");
  const enterPlay = sections.find((s) => s.title === "Play mode").rows.find((r) => /enter play mode/i.test(r.label));
  assert.equal(enterPlay.ways[0].keys[0].text, "E");
  assert.ok(rows("Mouse and trackpad").some((l) => /click faster/i.test(l)));
  assert.ok(rows("Mouse and trackpad").some((l) => /jog or ultra/i.test(l)));
  assert.ok(rows("Touch").some((l) => /tap faster/i.test(l)));
});

test("keymap: +/- and Cmd/Ctrl with + = - zoom the scene and never reach the browser", () => {
  for (const flags of [{}, { metaKey: true }, { ctrlKey: true }]) {
    assert.ok(blocksBrowserDefault({ ...ev("Equal", flags), key: "=" }), `= ${JSON.stringify(flags)}`);
    assert.ok(blocksBrowserDefault({ ...ev("Equal", { ...flags, shiftKey: true }), key: "+" }), `+ ${JSON.stringify(flags)}`);
    assert.ok(blocksBrowserDefault({ ...ev("Minus", flags), key: "-" }), `- ${JSON.stringify(flags)}`);
    assert.ok(blocksBrowserDefault({ ...ev("NumpadAdd", flags), key: "+" }));
    assert.ok(blocksBrowserDefault({ ...ev("NumpadSubtract", flags), key: "-" }));
  }
  // Other layouts put + elsewhere: Cmd/Ctrl with the character still never zooms the page.
  assert.ok(blocksBrowserDefault({ ...ev("BracketRight", { ctrlKey: true }), key: "+" }));
  assert.equal(blocksBrowserDefault({ ...ev("KeyR", { metaKey: true }), key: "r" }), false, "reload stays with the browser");
  assert.equal(blocksBrowserDefault({ ...ev("Digit0", { metaKey: true }), key: "0" }), false);

  // The held keys really zoom: Cmd+= on Mac, Ctrl+- elsewhere.
  const mac = createKeyTracker({ isMac: true });
  mac.down(ev("MetaLeft", { metaKey: true }), 0);
  mac.down(ev("Equal", { metaKey: true }), 10);
  assert.ok(mac.actions.has("zoomIn"));
  const pc = createKeyTracker({ isMac: false });
  pc.down(ev("ControlLeft", { ctrlKey: true }), 0);
  pc.down(ev("Minus", { ctrlKey: true }), 10);
  assert.ok(pc.actions.has("zoomOut"));
});

test("keymap: V toggles the view, ` opens the menu, ? opens the shortcuts", () => {
  assert.equal(commandFor(ev("KeyV")), "toggleView");
  assert.equal(commandFor(ev("Backquote")), "menu");
  assert.equal(commandFor({ ...ev("Slash", { shiftKey: true }), key: "?" }), "shortcuts");
  assert.equal(commandFor(ev("KeyV", { metaKey: true })), null, "Cmd+V stays paste");
});

test("shortcut list: every keymap entry appears, with Mac or PC names", () => {
  for (const isMac of [true, false]) {
    const sections = shortcutSections({ isMac, touch: false });
    const shown = new Set(sections.flatMap((s) => s.rows.flatMap((r) => r.ways.flatMap((w) => w.keys.map((k) => k.text)))));
    const entries = [...Object.values(HELD_KEYS).flat(), ...Object.values(COMMAND_KEYS).flatMap((d) => [...(d.codes ?? []), ...(d.keys ?? [])])];
    for (const code of entries) assert.ok(shown.has(keyLabel(code, isMac).text), `${code} missing (${isMac ? "Mac" : "PC"})`);
    assert.ok(shown.has(keyLabel(commandKeyCode(isMac), isMac).text), "hop / ultra modifier");
    assert.ok(!sections.some((s) => s.title === "Touch"), "no touch section without touch");
  }
  assert.ok(shortcutSections({ isMac: true }).some((s) => s.rows.some((r) => r.ways.some((w) => w.keys.some((k) => k.text === "⌘ Cmd")))));
  assert.ok(shortcutSections({ isMac: false }).some((s) => s.rows.some((r) => r.ways.some((w) => w.keys.some((k) => k.text === "Ctrl")))));
  const onlyRegistered = shortcutSections({ commands: ["map", "back"] }).find((s) => s.title === "Keyboard").rows;
  assert.ok(!onlyRegistered.some((r) => /first-person/i.test(r.label)), "unhandled commands are left out of the menu");
});

// ---------- Lint: every key binding goes through src/world/keys.js ----------

const KEY_LITERAL =
  /["'`](Key[A-Z]|Digit\d|Arrow(Up|Down|Left|Right)|Escape|Esc|Enter|Space|Backspace|Backquote|Shift(Left|Right)?|Meta(Left|Right)?|Control(Left|Right)?|Alt(Left|Right)?|Equal|Minus|Numpad\w+)["'`]/;
const KEY_COMPARE = /\.(code|key|keyCode|which)\s*(===|!==|==|!=)\s*["'`\d]|["'`]\s*(===|!==|==|!=)\s*\w+\.(code|key)\b/;
// Lookups keyed by a keyboard event (e, ev, evt, event, keyEvent, ...).
const EVENT = String.raw`\b(e|ev|evt|event|\w*Event)\.(code|key|keyCode|which)\b`;
const KEY_LOOKUP = new RegExp(String.raw`(includes|has|get)\(\s*${EVENT}\s*\)|switch\s*\(\s*${EVENT}\s*\)|\[\s*${EVENT}\s*\]`);
const KEY_LISTENER = /addEventListener\(\s*["']key(down|up|press)["']|onKey(Down|Up|Press)\s*=/;
// The one allowed exception: the standard modal Tab focus trap.
const TAB_TRAP = /\.key\s*(===|!==)\s*["']Tab["']/;
const ROUTED = /from\s+["'][./\w]*(keys|input)\.js["']/;

function keyBindingViolations(source) {
  const out = [];
  const routed = ROUTED.test(source);
  source.split("\n").forEach((raw, i) => {
    const line = raw.replace(/\/\/.*$/, "");
    if (TAB_TRAP.test(line)) return;
    if (KEY_COMPARE.test(line) || KEY_LOOKUP.test(line)) out.push(`${i + 1}: key check: ${raw.trim()}`);
    else if (KEY_LITERAL.test(line)) out.push(`${i + 1}: key literal: ${raw.trim()}`);
    if (KEY_LISTENER.test(line) && !routed) out.push(`${i + 1}: key listener not routed through keys.js: ${raw.trim()}`);
  });
  return out;
}

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return sourceFiles(p);
    return /\.(js|jsx|mjs|ts|tsx)$/.test(d.name) && !/\.test\.js$/.test(d.name) ? [p] : [];
  });
}

test("smooth arrow turning: quick tap gives small precise turn, hold ramps smoothly, release eases out, frame-rate independent", () => {
  // 1. Quick 60ms tap turns a small, precise angle (well under 10 degrees)
  const tapTurn = createTurnState();
  let tapAngle = 0;
  for (let i = 0; i < 4; i++) tapAngle += stepTurn(tapTurn, 1, 1 / 60);
  assert.ok(tapAngle > 0.01 && tapAngle < 0.14, `quick tap angle ${tapAngle.toFixed(3)} rad should be small and precise`);

  // 2. Holding ramps angular velocity up smoothly over ~0.28s
  const holdTurn = createTurnState();
  const earlyStep = stepTurn(holdTurn, 1, 1 / 60);
  for (let i = 0; i < 20; i++) stepTurn(holdTurn, 1, 1 / 60);
  const fullStep = stepTurn(holdTurn, 1, 1 / 60);
  assert.ok(fullStep > earlyStep * 2.5, `hold ramps up: early=${earlyStep.toFixed(4)} full=${fullStep.toFixed(4)}`);
  assert.ok(Math.abs(holdTurn.vel) <= TURN_TUNING.maxRate + 1e-6);

  // 3. Release eases smoothly back to 0 instead of snapping
  const afterRelease = stepTurn(holdTurn, 0, 1 / 60);
  assert.ok(afterRelease > 0 && Math.abs(holdTurn.vel) < TURN_TUNING.maxRate);
  for (let i = 0; i < 60; i++) stepTurn(holdTurn, 0, 1 / 60);
  assert.equal(holdTurn.vel, 0);

  // 4. Frame-rate independence (60fps vs 120fps over 0.3s within ~6%)
  const t60 = createTurnState();
  const t120 = createTurnState();
  let a60 = 0, a120 = 0;
  for (let i = 0; i < 18; i++) a60 += stepTurn(t60, 1, 1 / 60);
  for (let i = 0; i < 36; i++) a120 += stepTurn(t120, 1, 1 / 120);
  assert.ok(Math.abs(a60 - a120) / a60 < 0.08, `60fps (${a60.toFixed(3)}) vs 120fps (${a120.toFixed(3)})`);
});

test("lint: no hardcoded key checks or unrouted key listeners outside src/world/keys.js", () => {
  const src = fileURLToPath(new URL(".", import.meta.url));
  const keymap = join(src, "world", "keys.js");
  const problems = [];
  for (const file of sourceFiles(src)) {
    if (file === keymap) continue;
    for (const v of keyBindingViolations(readFileSync(file, "utf8"))) problems.push(`${relative(src, file)}:${v}`);
  }
  assert.deepEqual(problems, [], `register keys in src/world/keys.js:\n${problems.join("\n")}`);
});

test("lint: the scanner catches stray key handlers and allows the modal Tab trap", () => {
  assert.ok(keyBindingViolations(`if (e.code === "KeyG") jump();`).length);
  assert.ok(keyBindingViolations(`if (event.key == 'Escape') close();`).length);
  assert.ok(keyBindingViolations(`switch (e.code) {}`).length);
  assert.ok(keyBindingViolations(`if (BINDINGS.includes(e.key)) go();`).length);
  assert.ok(keyBindingViolations(`const action = MAP[event.code];`).length);
  assert.deepEqual(keyBindingViolations(`levels[st.key] = 1; const roots = ["A1", "F1"];`), [], "data keys and note names are fine");
  assert.ok(keyBindingViolations(`const BIND = { jump: "KeyJ" };`).length);
  assert.ok(keyBindingViolations(`window.addEventListener("keydown", onKey);`).length);
  assert.ok(keyBindingViolations(`<div onKeyDown={go} />`).length);
  assert.deepEqual(keyBindingViolations(`if (e.key !== "Tab") return;`), []);
  assert.deepEqual(keyBindingViolations(`import { x } from "./world/input.js";\nwindow.addEventListener("keydown", x);`), []);
});

test("Round 5: E runs every action by priority — shoot, then ride (bike, scooter, paddleboard, train), then play or interact", () => {
  assert.ok(CONTEXT_PRIORITY.shoot > CONTEXT_PRIORITY.ride && CONTEXT_PRIORITY.ride > CONTEXT_PRIORITY.play);
  const chain = createPriorityChain();
  const ran = [];
  const avail = { shoot: false, ride: false, play: false };
  for (const id of ["shoot", "ride", "play"]) {
    chain.register({ id, priority: CONTEXT_PRIORITY[id], available: () => avail[id], run: () => ran.push(id) });
  }
  const pressE = () => isContextPress(ev("KeyE")) && chain.run();
  assert.equal(pressE(), false, "nothing nearby: E falls back to zoom in");
  avail.play = true;
  pressE();
  avail.ride = true;
  pressE();
  avail.shoot = true;
  pressE();
  assert.deepEqual(ran, ["play", "ride", "shoot"]);
  assert.equal(CONTEXT_KEY, "KeyE");
});

test("Round 5: CityScene routes rides, instruments and space interactions through E context actions", () => {
  const scene = readFileSync(new URL("./world/CityScene.jsx", import.meta.url), "utf8");
  assert.ok(/registerContextAction\(\{\s*id: "ride"/.test(scene), "rides are an E context action");
  assert.ok(/registerContextAction\(\{\s*id: "play"/.test(scene), "instruments and interactions are an E context action");
  assert.ok(!/registerCommand\("play"/.test(scene), "no P play command");
  assert.ok(!/commandFor\(e\) === "ride"/.test(scene), "no F ride command");
  assert.ok(!/key: "p"/.test(scene) && !/key: "f"/.test(scene), "hints always name E");
  const app = readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  assert.ok(!app.includes("(f)") && app.includes("{ridePrompt} (e)"), "ride hint shows E");
});
