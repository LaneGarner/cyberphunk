import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { builtSpaces } from "./config.js";
import { FIGURE_WIDTH, MIN_AISLE, PLAYER_RADIUS, openFloor } from "./world/aisles.js";
import { OBSTACLE_STEP } from "./world/collision.js";
import { spaceColliders, spaceGround, PIZZERIA, PIZZERIA_FURNITURE, PIZZERIA_TAPS, PIZZA_OVEN, SHOP, BOOTH, HIFI, SHOP_AMP, inListeningBooth } from "./world/spaces.js";
import { CLUB, DJ, SPEAKERS, BAR } from "./world/spaces-phase2.js";
import { COFFEE_FURNITURE, POUR_OVER } from "./world/spaces-new.js";

function withDomStub(fn) {
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  globalThis.window = { devicePixelRatio: 1 };
  globalThis.document = {
    createElement() {
      const ctx = new Proxy({}, { get: (_, k) => (k === "canvas" ? { width: 64, height: 64 } : () => ({ addColorStop() {} })) });
      return { width: 64, height: 64, getContext: () => ctx };
    },
  };
  try {
    return fn();
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
}

let built = null;
async function spaces() {
  if (built) return built;
  const { buildSpaces } = await import("./world/spaces.js");
  built = withDomStub(() => buildSpaces());
  return built;
}

const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const grow = (b, r) => ({ ...b, minX: b.minX - r, maxX: b.maxX + r, minZ: b.minZ - r, maxZ: b.maxZ + r });
const blocking = (slug) => spaceColliders[slug].filter((b) => b.height > OBSTACLE_STEP && (b.minY ?? 0) < 2);

/** Where a figure-sized walker reaches inside a space, from its spawn, in design coordinates. */
function walker(slug, bounds) {
  const s = builtSpaces.find((x) => x.slug === slug);
  return openFloor({
    boxes: spaceColliders[slug].filter((b) => (b.minY ?? 0) < 2).map((b) => grow(b, PLAYER_RADIUS)),
    ground: spaceGround[slug] ?? (() => null),
    start: s.design.spawn,
    bounds,
    step: 0.1,
  });
}

// ---------- Underground club ----------
test("the club is bigger, the DJ table is the same size and there is room to walk behind it", () => {
  assert.ok((CLUB.maxX - CLUB.minX) * (CLUB.maxZ - CLUB.minZ) > 18 * 17, "club room did not grow");
  assert.ok(Math.abs(DJ.maxX - DJ.minX - 5) < 1e-9 && Math.abs(DJ.maxZ - DJ.minZ - 1.8) < 1e-9, "DJ table changed size");
  const back = CLUB.minZ + CLUB.wall;
  assert.ok(DJ.minZ - back >= 2 * FIGURE_WIDTH, `only ${(DJ.minZ - back).toFixed(2)} behind the DJ table`);
  for (const sp of SPEAKERS) assert.ok(Math.min(Math.abs(sp.minX - DJ.maxX), Math.abs(DJ.minX - sp.maxX)) >= MIN_AISLE, "speaker crowds the DJ table");
  const can = walker("underground-club", { minX: CLUB.minX, maxX: CLUB.maxX, minZ: CLUB.minZ, maxZ: CLUB.maxZ });
  for (let x = DJ.minX + 0.5; x < DJ.maxX; x += 1) assert.ok(can(x, DJ.minZ - 1, 0), `behind the DJ table at x=${x} unreachable`);
  // Map footprint and place bounds follow the room.
  const s = builtSpaces.find((x) => x.slug === "underground-club");
  assert.deepEqual(["minX", "maxX", "minZ", "maxZ"].map((k) => s.design.bounds[k]), [CLUB.minX, CLUB.maxX, CLUB.minZ, CLUB.maxZ]);
});

test("the club bar has landable stools and a walkable aisle behind the counter", () => {
  const cols = spaceColliders["underground-club"];
  for (const b of [BAR.shelf, BAR.counter]) assert.ok(cols.some((c) => c.minX === b.minX && c.maxZ === b.maxZ && c.height === b.height));
  assert.ok(BAR.shelf.minX - BAR.counter.maxX >= MIN_AISLE - 1e-9, "aisle behind the bar too narrow");
  assert.ok(BAR.stoolZ.length >= 6);
  for (const z of BAR.stoolZ) {
    const stool = cols.find((c) => Math.abs((c.minX + c.maxX) / 2 - BAR.stoolX) < 1e-6 && Math.abs((c.minZ + c.maxZ) / 2 - z) < 1e-6);
    assert.ok(stool, `no stool collider at z=${z}`);
    assert.ok(stool.height > OBSTACLE_STEP && stool.height < 0.9, "stool is not a seat you hop up on");
  }
  const can = walker("underground-club", { minX: CLUB.minX, maxX: CLUB.maxX, minZ: CLUB.minZ, maxZ: CLUB.maxZ });
  const ax = (BAR.counter.maxX + BAR.shelf.minX) / 2;
  for (let z = BAR.counter.minZ; z <= BAR.counter.maxZ; z += 1) assert.ok(can(ax, z, 0), `behind the bar at z=${z.toFixed(1)} unreachable`);
});

// ---------- Pizzeria ----------
test("pizzeria stairs and their landings stay clear, with more seating than before", () => {
  const cols = blocking("pizzeria");
  for (const st of [PIZZERIA.loft.westStair, PIZZERIA.loft.eastStair]) {
    const landing = { minX: st.minX, maxX: st.maxX, minZ: st.minZ - 2.4, maxZ: st.maxZ };
    for (const c of cols.filter((b) => b !== PIZZERIA_FURNITURE.palm && b !== PIZZERIA_FURNITURE.fridge)) assert.ok(!overlaps(c, landing), `collider at ${c.minX},${c.minZ} blocks a stair or its landing`);
  }
  const booths = ["boothsWest", "boothsEast", "boothsSouthW", "boothsSouthE"].map((k) => PIZZERIA_FURNITURE[k]);
  const boothCount = booths.reduce((n, b) => n + Math.floor((Math.max(b.maxX - b.minX, b.maxZ - b.minZ) + 0.05) / 3.45), 0);
  const tables = Object.keys(PIZZERIA_FURNITURE).filter((k) => k.startsWith("table")).length;
  assert.ok(boothCount + tables > 10, `only ${boothCount} booths + ${tables} tables`);
  // Paths: door to the counter, round to both stairs and the kitchen.
  const R = PIZZERIA.room;
  const can = walker("pizzeria", R);
  const ct = PIZZERIA_FURNITURE.counter;
  assert.ok(can((PIZZERIA.doorMinX + PIZZERIA.doorMaxX) / 2, ct.minZ - 1, 0), "counter front unreachable from the door");
  for (const st of [PIZZERIA.loft.westStair, PIZZERIA.loft.eastStair]) assert.ok(can((st.minX + st.maxX) / 2, st.minZ - 1, 0), "stair foot unreachable");
  assert.ok(can((ct.minX + ct.maxX) / 2, (ct.maxZ + PIZZERIA_FURNITURE.oven.minZ) / 2, 0), "working aisle behind the counter unreachable");
});

test("the pizza oven leaves a roomy working aisle and the pie goes in and out through its arched mouth", async () => {
  const ov = PIZZERIA_FURNITURE.oven;
  const ct = PIZZERIA_FURNITURE.counter;
  assert.ok(ov.minZ - ct.maxZ >= 2 * FIGURE_WIDTH, `working aisle only ${(ov.minZ - ct.maxZ).toFixed(2)}`);
  const O = PIZZA_OVEN;
  assert.ok(O.faceZ >= ov.minZ && O.faceZ + O.faceD < O.bakeZ && O.bakeZ < O.backZ && O.backZ < ov.maxZ, "oven mouth, bake spot and fire out of order");
  assert.ok(O.mouthW > 2 * O.pieR + 0.3, "mouth too narrow for the pie");
  const { anims } = await spaces();
  const anim = anims.pizzeria.pizzeriaAnim;
  const grp = (await spaces()).groups.pizzeria;
  const pie = grp.children.find((c) => c.isGroup && c.visible === false && c.children.length === 5);
  assert.ok(pie, "active pie not found");
  anim.start(false);
  const ox = (ov.minX + ov.maxX) / 2;
  let deepest = -Infinity;
  for (let t = 0; t <= anim.duration + 0.1; t += 1 / 60) {
    anim.update(1 / 60);
    if (!anim.active) break;
    const { x, y, z } = pie.position;
    deepest = Math.max(deepest, z);
    const nearOven = x > ov.minX - O.pieR && x < ov.maxX + O.pieR;
    if (nearOven && z + O.pieR > O.faceZ) {
      assert.ok(Math.abs(x - ox) + O.pieR <= O.mouthW / 2 + 1e-6, `pie through the brick at x=${x.toFixed(2)}, z=${z.toFixed(2)}`);
      assert.ok(y >= O.floorY - 1e-6 && y + 0.15 <= O.floorY + O.mouthH - O.mouthW / 2 + 0.25, `pie at y=${y.toFixed(2)} misses the mouth`);
    }
  }
  assert.ok(deepest >= O.bakeZ - 1e-6, "the pie never went into the oven");
  assert.ok(!anim.active);
});

test("the pizzeria tap wall has at least 30 plain steel taps in clean rows over a drip tray", async () => {
  assert.ok(PIZZERIA_TAPS.rows >= 1 && PIZZERIA_TAPS.rows <= 2);
  assert.ok(PIZZERIA_TAPS.rows * PIZZERIA_TAPS.perRow >= 30);
  const { groups } = await spaces();
  const handles = groups.pizzeria.children.find((c) => c.name === "pizzeria-tap-handles");
  assert.ok(handles?.isInstancedMesh && handles.count >= 30, `${handles?.count} tap handles`);
  const tc = PIZZERIA_FURNITURE.tapCounter;
  const ts = PIZZERIA_FURNITURE.tapSplash;
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const rows = new Set();
  for (let i = 0; i < handles.count; i++) {
    handles.getMatrixAt(i, m);
    p.setFromMatrixPosition(m);
    rows.add(p.y.toFixed(3));
    assert.ok(p.x > ts.minX && p.x < ts.maxX && p.y > tc.height && p.y < ts.height, `tap ${i} off the backsplash`);
    assert.ok(p.z > tc.minZ && p.z < ts.minZ, `tap ${i} not over the counter`);
  }
  assert.equal(rows.size, PIZZERIA_TAPS.rows);
  // Solid and landable, clear of both stairs.
  const cols = spaceColliders.pizzeria;
  assert.ok(cols.includes(tc) && cols.includes(ts));
  for (const st of [PIZZERIA.loft.westStair, PIZZERIA.loft.eastStair]) assert.ok(!overlaps(tc, st) && !overlaps(ts, st));
});

// ---------- Coffee shop ----------
test("the pour-over set sits on the counter top before and all through the pour", async () => {
  const { groups, anims } = await spaces();
  const set = groups["coffee-shop"].getObjectByName("pour-over");
  assert.ok(set, "pour-over set not found");
  const ct = COFFEE_FURNITURE.counter;
  const box = new THREE.Box3();
  const check = (label) => {
    set.updateMatrixWorld(true);
    set.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      box.setFromObject(o);
      const cx = (box.min.x + box.max.x) / 2;
      const cz = (box.min.z + box.max.z) / 2;
      assert.ok(cx > ct.minX && cx < ct.maxX && cz > ct.minZ && cz < ct.maxZ, `${label}: part at ${cx.toFixed(2)}, ${cz.toFixed(2)} is off the counter`);
      assert.ok(box.min.y >= POUR_OVER.y - 0.01, `${label}: part below the counter top (${box.min.y.toFixed(2)})`);
    });
  };
  assert.ok(Math.abs(set.position.y - POUR_OVER.y) < 1e-9);
  check("at rest");
  const anim = anims["coffee-shop"].coffeeAnim;
  anim.start(false);
  for (let t = 0; t < anim.duration + 0.2 && anim.active; t += 1 / 30) {
    anim.update(1 / 30);
    check(`at t=${t.toFixed(2)}`);
  }
  assert.ok(!anim.active);
  check("after");
});

// ---------- Record shop ----------
test("the record shop booth is bigger with a wide door and room to turn round inside", () => {
  assert.ok((BOOTH.maxX - BOOTH.minX) * (BOOTH.maxZ - BOOTH.minZ) > 4.6 * 4.1 * 1.4, "booth not bigger");
  assert.ok(BOOTH.doorMaxX - BOOTH.doorMinX >= 2 * FIGURE_WIDTH, "booth door not wide");
  assert.ok(BOOTH.minX > SHOP.minX && BOOTH.maxX <= SHOP.maxX - SHOP.wall + 1e-9 && BOOTH.minZ >= SHOP.minZ + SHOP.wall - 1e-9);
  const cols = spaceColliders["record-shop"];
  const glass = cols.filter((c) => c.height === 3 && c.thin);
  assert.equal(glass.length, 3, "booth glass is not thin for the camera");
  const can = walker("record-shop", { minX: SHOP.minX, maxX: SHOP.maxX, minZ: SHOP.minZ, maxZ: SHOP.maxZ });
  const dx = (BOOTH.doorMinX + BOOTH.doorMaxX) / 2;
  assert.ok(can(dx, BOOTH.maxZ + 0.8, 0), "booth doorway unreachable");
  assert.ok(can(dx, BOOTH.maxZ - 1, 0), "inside the booth unreachable");
  // A clear patch of floor two figures across to turn round in.
  const turn = 2 * FIGURE_WIDTH;
  let found = false;
  for (let x = BOOTH.minX + 0.1; x + turn < BOOTH.maxX && !found; x += 0.1) {
    for (let z = BOOTH.minZ + 0.1; z + turn < BOOTH.maxZ && !found; z += 0.1) {
      const sq = { minX: x, maxX: x + turn, minZ: z, maxZ: z + turn };
      if (!blocking("record-shop").some((c) => overlaps(c, sq))) found = true;
    }
  }
  assert.ok(found, "no room to turn round inside the booth");
  assert.ok(inListeningBooth(dx, BOOTH.maxZ - 1) && !inListeningBooth(dx, BOOTH.maxZ + 1) && !inListeningBooth(26, -24));
});

test("the combo amp stays inside the record shop and the tube amp sits beside the booth turntable", async () => {
  const { groups } = await spaces();
  const grp = groups["record-shop"];
  const amp = grp.getObjectByName("record-shop-combo-amp");
  assert.ok(amp, "combo amp missing");
  const inside = (x, z) => x > SHOP.minX + SHOP.wall && x < SHOP.maxX - SHOP.wall && z > SHOP.minZ + SHOP.wall && z < SHOP.maxZ - SHOP.wall;
  assert.ok(amp.position.length() > 1, "combo amp left at the origin");
  assert.ok(inside(amp.position.x, amp.position.z) && amp.position.y === 0, "combo amp not seated in the shop");
  assert.ok(Math.abs(amp.position.x - SHOP_AMP.x) < 1e-9 && Math.abs(amp.position.z - SHOP_AMP.z) < 1e-9);
  assert.ok(spaceColliders["record-shop"].some((c) => amp.position.x > c.minX && amp.position.x < c.maxX && amp.position.z > c.minZ && amp.position.z < c.maxZ), "combo amp has no collider");
  const tube = grp.getObjectByName("record-shop-tube-amp");
  const tt = grp.getObjectByName("record-shop-turntable");
  assert.ok(tube && tt);
  assert.ok(inListeningBooth(tube.position.x, tube.position.z), "tube amp not in the booth");
  assert.ok(Math.abs(tube.position.y - HIFI.height) < 1e-9 && Math.abs(tt.position.y - HIFI.height) < 1e-9, "tube amp / turntable not on the console shelf");
  assert.ok(Math.hypot(tube.position.x - tt.position.x, tube.position.z - tt.position.z) < 1.6, "tube amp not beside the turntable");
});
