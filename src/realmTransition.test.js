import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { createRealmTransition, REALM_FADE_OUT_MS, REALM_FADE_IN_MS } from "./world/realmTransition.js";
import { withRealmEnvironment, warmRealm } from "./world/realmWarmup.js";

function setup() {
  const queue = [];
  const events = [];
  let id = 0;
  const transition = createRealmTransition({
    setOverlay: (on) => events.push(on ? "cover" : "reveal"),
    swapAudio: (d) => events.push("audio-" + d),
    lock: () => events.push("lock"),
    unlock: () => events.push("unlock"),
    setTimer(fn, ms) { queue.push({ id: ++id, fn, ms, timer: true }); return id; },
    clearTimer(id) { const i = queue.findIndex((q) => q.timer && q.id === id); if (i >= 0) queue.splice(i, 1); },
    nextFrame(fn) { queue.push({ id: ++id, fn, timer: false }); },
  });
  const runTimers = () => {
    const batch = queue.splice(0);
    for (const q of batch) q.fn();
  };
  return { transition, queue, events, runTimers };
}

test("realm swaps only after the screen is covered and rejects duplicate transitions", () => {
  const h = setup();
  let swaps = 0;
  assert.equal(h.transition.start(() => { swaps++; h.events.push("swap"); }), true);
  assert.equal(h.transition.start(() => swaps++), false);
  assert.equal(swaps, 0);
  assert.equal(h.queue[0].ms, REALM_FADE_OUT_MS);
  h.runTimers();
  assert.equal(swaps, 1);
  while (h.queue.length) h.runTimers();
  assert.deepEqual(h.events, ["lock", "cover", "audio-out", "swap", "reveal", "audio-in", "reveal", "unlock"]);
  assert.equal(h.transition.busy, false);
  const total = REALM_FADE_OUT_MS + REALM_FADE_IN_MS;
  assert.ok(total >= 600 && total <= 1200);
});

test("cancelling a realm transition restores input and does not swap later", () => {
  const h = setup();
  let swapped = false;
  h.transition.start(() => { swapped = true; });
  h.transition.cancel();
  assert.equal(swapped, false);
  assert.equal(h.queue.length, 0);
  assert.equal(h.transition.busy, false);
  assert.ok(h.events.includes("unlock"));
});

test("realm warm-up temporarily prepares the target and restores the visible scene", () => {
  const scene = new THREE.Scene();
  const city = new THREE.Group();
  const hidden = new THREE.Group();
  hidden.visible = false;
  scene.add(city, hidden);
  const cityFog = new THREE.FogExp2("#ffffff", 0.01);
  scene.fog = cityFog;
  const background = new THREE.Color("#272727");
  withRealmEnvironment(scene, hidden, { background, fog: null }, () => {
    assert.equal(city.visible, false);
    assert.equal(hidden.visible, true);
    assert.equal(scene.background, background);
    assert.equal(scene.fog, null);
  });
  assert.equal(city.visible, true);
  assert.equal(hidden.visible, false);
  assert.equal(scene.fog, cityFog);
  assert.equal(scene.background, null);
  assert.throws(() => withRealmEnvironment(scene, hidden, { background, fog: null }, () => { throw new Error("fail"); }));
  assert.equal(city.visible, true);
  assert.equal(hidden.visible, false);
});

test("hidden world and origin room are kept mounted and inactive rigs stop", () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
  const app = read("./App.jsx");
  assert.match(app, /keptRealms\.hidden\) && <HiddenWorld active=/);
  assert.match(app, /keptRealms\.origin\) && <OriginWorld active=/);
  assert.match(read("./world/rig.js"), /useFrame\(\(_, rawDelta\) => \{\s*if \(!activeRef\.current\) return;/);
  for (const file of ["./world/HiddenWorld.jsx", "./world/OriginWorld.jsx"]) {
    assert.match(read(file), /<group ref=\{group\} visible=\{active\}>/);
    assert.match(read(file), /if \(!activeRef\.current\) return;/);
  }
});


function runWarmup(fn) {
  const old = { window: globalThis.window, document: globalThis.document, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };
  const queue = [];
  globalThis.document = { hidden: false };
  globalThis.setTimeout = (cb) => { queue.push(cb); return queue.length; };
  globalThis.clearTimeout = () => {};
  globalThis.window = {
    requestIdleCallback(cb) { cb({ didTimeout: false, timeRemaining: () => 8 }); return 1; },
    cancelIdleCallback() {},
  };
  try {
    const scene = new THREE.Scene();
    const city = new THREE.Group();
    const group = new THREE.Group();
    group.visible = false;
    scene.add(city, group);
    scene.fog = new THREE.FogExp2("#123456", 0.01);
    for (let i = 0; i < 12; i++) {
      const texture = new THREE.Texture();
      group.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ map: texture })));
    }
    const compiled = [];
    const textures = [];
    const gl = {
      domElement: new EventTarget(),
      compileAsync(object, camera, target) {
        compiled.push({ object, fog: target.fog, cityVisible: city.visible, visible: group.visible });
        return new Promise(() => {}); // Shader completion must not hold up later objects.
      },
      initTexture(texture) { textures.push(texture); },
    };
    const camera = new THREE.PerspectiveCamera();
    const cancel = warmRealm({ group, gl, scene, camera, env: { background: new THREE.Color(), fog: undefined } });
    fn({ scene, city, group, gl, compiled, textures, queue, cancel });
  } finally {
    Object.assign(globalThis, old);
  }
}

test("idle warm-up prepares every hidden object and texture with the inherited city fog", () => {
  runWarmup(({ scene, city, group, gl, compiled, textures, queue, cancel }) => {
    assert.equal(compiled.length, 0);
    let steps = 0;
    while (queue.length && steps++ < 100) {
      queue.shift()();
      assert.equal(group.visible, false);
      assert.equal(city.visible, true);
    }
    assert.equal(compiled.length, 12);
    assert.equal(textures.length, 12);
    for (const entry of compiled) {
      assert.equal(entry.fog, scene.fog);
      assert.equal(entry.cityVisible, false);
      assert.equal(entry.visible, true);
    }
    compiled.length = 0;
    gl.domElement.dispatchEvent(new Event("webglcontextrestored"));
    while (queue.length && steps++ < 200) queue.shift()();
    assert.equal(compiled.length, 12);
    gl.domElement.dispatchEvent(new Event("webglcontextrestored"));
    cancel();
    compiled.length = 0;
    while (queue.length) queue.shift()();
    assert.equal(compiled.length, 0);
  });
});

test("transition waits until the cover is opaque before changing realms", () => {
  let covered = false;
  let swaps = 0;
  const queue = [];
  const t = createRealmTransition({
    setOverlay() {},
    isCovered: () => covered,
    setTimer(fn) { queue.push(fn); return fn; },
    clearTimer() {},
    nextFrame() {},
  });
  t.start(() => swaps++);
  queue.shift()();
  assert.equal(swaps, 0);
  covered = true;
  queue.shift()();
  assert.equal(swaps, 1);
  t.cancel();
});

test("hidden realm inherits city fog and other realms are rendered through the fade", () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
  assert.doesNotMatch(read("./world/realmWarmup.js"), /background,\s*fog\s*=\s*null/);
  assert.match(read("./world/HiddenWorld.jsx"), /\}, active, background\);/);
  assert.match(read("./world/OriginWorld.jsx"), /\}, active, background, fog\);/);
  assert.match(read("./world/CityScene.jsx"), /if \(activeRef && !activeRef\.current\) \{\s*\/\/[^\n]*\n\s*gl\.render\(scene, camera\);/);
  const css = read("./styles.css").split("/* Cover both directions of a realm change. */")[1];
  assert.ok(css);
  assert.match(css, /opacity 350ms/);
  assert.doesNotMatch(css, /transform|animation/);
});
