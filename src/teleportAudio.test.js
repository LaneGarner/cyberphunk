import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { builtSpaces, getSpace, masterBus, hiddenZones } from "./config.js";
import { spacesToPreload, computeCityMix, SPACE_FADE_TIME_CONSTANT } from "./mix.js";
import { placeAt } from "./places.js";
import { mapTargets } from "./mapData.js";
import { gainToDb, looksLikeAudio, makeSeamless, normalizationGain, peakTargetGain } from "./audio/loopFile.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
function between(src, start, end) {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, "missing source section: " + start);
  return src.slice(a, b);
}
const tick = async () => {
  for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r));
};

function setup({ started = true, phase = "done" } = {}) {
  const src = read("./audio/engine.js");
  const requests = [];
  const events = [];
  const layers = [];
  const raw = {
    currentTime: 0,
    createGain() {
      const gain = {
        value: 0,
        cancelScheduledValues() {},
        setTargetAtTime(value, _time, tau) {
          events.push(["ramp", value, tau]);
          this.target = value;
        },
        set value(v) { this._v = v; },
        get value() { return this._v; },
      };
      const g = { gain, connect() { return g; }, disconnect() {} };
      layers.push(g);
      return g;
    },
    createBuffer(n, len, sampleRate) {
      return { duration: len / sampleRate, copyToChannel() {} };
    },
    decodeAudioData() {
      events.push(["decode"]);
      return new Promise((resolve) => {
        decoding.push(() => {
          const data = Float32Array.from({ length: 8000 }, (_, i) => 0.3 * Math.sin(i * 0.1));
          resolve({ numberOfChannels: 1, sampleRate: 8000, getChannelData: () => data });
        });
      });
    },
  };
  const decoding = [];
  const dummy = (key) => ({ key, source: "groove", connected: false, level: 0, idleSince: null, channel: raw.createGain(), gate: {} });
  const engine = started ? {
    drone: { file: null, synth: dummy("drone") },
    stageSlots: [],
    songFilter: {},
    master: {},
    fileLayers: new Map(),
    grooveBySpace: Object.fromEntries(builtSpaces.map((s) => [s.slug, dummy(s.slug)])),
    realmDrone: dummy("realm"),
    shimmer: dummy("shimmer"),
    grooves: [],
    spaceFilter: { frequency: {} },
    songFilterFrequency: null,
    filterHz: 18000,
  } : null;
  if (engine) engine.songFilter = { frequency: {} };
  const listener = { mode: "city", x: 0, y: 0, z: 0, place: null, speed: 0 };
  const intro = { phase };
  const connection = {};
  const ctx = {
    console, AbortController, Uint8Array, Map, Set, Math, performance,
    setTimeout: () => 0, clearTimeout() {}, setInterval() {},
    builtSpaces, getSpace, masterBus, hiddenZones,
    droneCfg: { file: null, volume: 0.7 }, stages: [], stageBand: null,
    shimmerCfg: null, vinylPortal: null, SPACE_CEILINGS: {}, paused: false,
    spacesToPreload, computeCityMix, SPACE_FADE_TIME_CONSTANT, placeAt,
    gainToDb, looksLikeAudio, makeSeamless, normalizationGain, peakTargetGain,
    integratedLoudness: () => -20,
    listener, intro, engine, lastMix: null,
    navigator: { connection },
    onIntroDone() {},
    applyWater() {},
    fetch(url, options) {
      requests.push({ url, priority: options.priority ?? "auto" });
      events.push(["fetch", url]);
      return new Promise((resolve) => {
        downloads.push(() => {
          const data = new Uint8Array(64);
          data.set([73, 68, 51]);
          resolve({ ok: true, headers: { get: () => "audio/mpeg" }, arrayBuffer: async () => data.buffer });
        });
      });
    },
    Tone: {
      getContext: () => ({ rawContext: raw }),
      getTransport: () => ({ state: "started", seconds: 1 }),
      now: () => 0,
      ToneAudioBuffer: class { constructor(b) { this.b = b; } },
      Gain: class { connect() { return this; } },
      Player: class {
        constructor() { this.volume = { value: 0 }; }
        connect() { return this; }
        sync() { return this; }
        start() { return this; }
      },
    },
  };
  const downloads = [];
  vm.createContext(ctx);
  const code = [
    between(src, "function setParam(", "function pattern("),
    between(src, "// ---------- Audio-file slots", "function placeholderKey("),
    between(src, "function slotRoute(", "function setOutputs("),
    between(src, "function computeMix()", "function tick()"),
  ].join("\n").replace(/^export /gm, "");
  vm.runInContext(code + "\nthis.api={loadDestinationAudio,prefetchDestinationAudio,watchFiles,applyMix};", ctx);
  return {
    ...ctx.api, ctx, requests, events, layers, listener, intro, connection, engine,
    download: async () => { downloads.splice(0).forEach((f) => f()); await tick(); },
    decode: async () => { decoding.splice(0).forEach((f) => f()); await tick(); },
  };
}

test("map teleport requests destination audio at high priority before moving", () => {
  const h = setup();
  h.watchFiles();
  const before = h.requests.length;
  const target = mapTargets.find((t) => t.place === "gym");
  let pick;
  const timers = [];
  const map = between(read("./CityMap.jsx"), "  const pick = useCallback(", "  const onKeyDown =");
  vm.runInNewContext(map, {
    useCallback(fn) { pick = fn; return fn; },
    closeMap() {}, input: { enabled: true }, reducedMotion: false,
    loadDestinationAudio: h.loadDestinationAudio,
    FADE_IN_MS: 160,
    setFading() {}, timers: { current: timers },
    setTimeout(fn) { return fn; },
    onJump() { h.events.push(["camera"]); },
  });
  pick(target);
  const added = h.requests.slice(before);
  assert.deepEqual(added, [{ url: getSpace("gym").file, priority: "high" }]);
  assert.equal(h.events.some((e) => e[0] === "camera"), false);
  assert.equal(timers.length, 1);

  // Invoking the App jump directly also requests audio before changing the camera.
  const app = setup();
  let jump;
  const jumpSrc = between(read("./App.jsx"), "  const jumpTo = useCallback(", "  useEffect(() => {\n    window.__cyberphunkControl");
  vm.runInNewContext(jumpSrc, {
    useCallback(fn) { jump = fn; return fn; },
    rigRef: { current: {
      state: {},
      setMemoryKey() { app.events.push(["camera"]); },
      setView() {}, teleport() {}, saveView() {},
    } },
    input: { enabled: true }, worldState: { realm: "city" },
    cityRides: { forceDismount() {} }, resetInput() {},
    cameraMemory: new Map(), placeStartView: () => ({}),
    loadDestinationAudio: app.loadDestinationAudio,
  });
  jump(target);
  assert.deepEqual(app.requests, [{ url: getSpace("gym").file, priority: "high" }]);
  assert.deepEqual(app.events.map((e) => e[0]), ["fetch", "camera"]);
});

test("a late destination song attaches as soon as it decodes and fades from silence", async () => {
  const h = setup();
  const gym = getSpace("gym");
  h.loadDestinationAudio({ place: gym.slug, x: gym.spawn[0], z: gym.spawn[1] });
  Object.assign(h.listener, { x: gym.spawn[0], z: gym.spawn[1], place: gym.slug });
  await h.download();
  assert.equal(h.engine.fileLayers.size, 0);
  await h.decode();
  const layer = h.engine.fileLayers.get("space:" + gym.file);
  assert.ok(layer);
  assert.equal(layer.channel.gain.value, 0);
  assert.ok(layer.channel.gain.target > 0);
  const ramp = h.events.find((e) => e[0] === "ramp" && e[1] > 0);
  assert.ok(ramp && ramp[2] >= masterBus.fileSwapSeconds / 4);
});

test("deep-link destination downloads during intro and decodes first when the intro ends", () => {
  const h = setup({ phase: "pre" });
  const music = getSpace("music-store");
  h.loadDestinationAudio({ place: music.slug, x: music.spawn[0], z: music.spawn[1] });
  assert.deepEqual(h.requests, [{ url: music.file, priority: "high" }]);
  h.watchFiles();
  assert.equal(h.requests.length, 1);
  h.intro.phase = "done";
  h.watchFiles();
  assert.equal(h.requests.length, 1);
});

test("normal walking still loads only nearby music", () => {
  const h = setup();
  h.watchFiles();
  assert.equal(h.requests.length, 0);
  const library = getSpace("music-hall");
  Object.assign(h.listener, { x: library.spawn[0], z: library.spawn[1] });
  h.watchFiles();
  const expected = [...new Set([...spacesToPreload(h.listener, {
    spaces: builtSpaces, zones: hiddenZones,
    cityMargin: masterBus.spacePreloadMargin, hiddenMargin: masterBus.hiddenPreloadMargin,
  })].map((s) => getSpace(s).file))];
  assert.ok(expected.length > 0);
  assert.deepEqual(h.requests.map((r) => r.url), expected);
  assert.ok(h.requests.every((r) => r.priority === "auto"));
});

test("map prefetch fetches compressed audio only and respects data saving", async () => {
  const saved = setup();
  saved.connection.saveData = true;
  saved.prefetchDestinationAudio({ place: "gym" });
  assert.equal(saved.requests.length, 0);

  const h = setup();
  h.prefetchDestinationAudio({ place: "gym" });
  h.prefetchDestinationAudio({ place: "pizzeria" });
  assert.deepEqual(h.requests, [{ url: getSpace("gym").file, priority: "low" }]);
  await h.download();
  assert.equal(h.events.some((e) => e[0] === "decode"), false);
  h.loadDestinationAudio({ place: "gym" });
  assert.equal(h.requests.length, 1);
  await tick();
  assert.equal(h.events.filter((e) => e[0] === "decode").length, 1);
});

test("deep links, train stations, teleports and returns request destination audio", () => {
  const app = read("./App.jsx");
  const city = read("./world/CityScene.jsx");
  const rig = read("./world/rig.js");
  assert.match(app, /loadDestinationAudio\(\{ place: space\.slug/);
  assert.match(app, /loadDestinationAudio\(\{ place: back\.place/);
  assert.match(city, /onTeleport: loadTeleportAudio/);
  assert.match(city, /station && trainAudioStationRef\.current !== station\.id/);
  assert.match(rig, /onTeleportRef\.current\?\.\(x, z\);\s*const gy/);

  const h = setup();
  assert.equal(h.loadDestinationAudio({ mode: "hidden", x: 0, z: 8.5 }), getSpace("record-shop").file);
  assert.equal(h.loadDestinationAudio({ mode: "origin" }), null);
});
