import test from "node:test";
import assert from "node:assert/strict";
import { isLightNetworkMode, sortPlacesNearestFirst, createSmartPreloader } from "./world/preload.js";
import { updateInteriorProximityLOD, detectDeviceBudget, probeWebGPUSupport } from "./world/scaleFoundation.js";

test("Round 4 Phase 14: nearest-first preload ordering and light network detection", async () => {
  assert.equal(isLightNetworkMode({ connection: { saveData: true } }), true);
  assert.equal(isLightNetworkMode({ connection: { effectiveType: "2g" } }), true);
  assert.equal(isLightNetworkMode({ connection: { effectiveType: "4g", saveData: false } }), false);

  const sorted = sortPlacesNearestFirst(
    [{ slug: "far", center: [100, 100] }, { slug: "near", center: [5, 5] }, { slug: "mid", center: [40, 0] }],
    [0, 0]
  );
  assert.deepEqual(sorted.map((s) => s.slug), ["near", "mid", "far"]);

  const seen = [];
  const pre = createSmartPreloader({
    places: sorted,
    prefetchPlace: async (p) => { seen.push(p.slug); },
    lightMode: false,
  });
  assert.equal(pre.progress.total, 3);
  pre.stop();
});

test("Round 4 Phase 14: proximity interior LOD culls distant enclosed rooms and restores full detail up close", async () => {
  const spacesObj = {
    nearRoom: { group: { visible: true } },
    farRoom: { group: { visible: true } },
    farPark: { group: { visible: true } },
  };
  const cfgs = [
    { slug: "nearRoom", center: [10, 10], outdoor: false },
    { slug: "farRoom", center: [220, 220], outdoor: false },
    { slug: "farPark", center: [220, 220], outdoor: true },
  ];
  const res1 = updateInteriorProximityLOD(spacesObj, cfgs, [0, 0], 30);
  assert.equal(spacesObj.nearRoom.group.visible, true);
  assert.equal(spacesObj.farRoom.group.visible, false);
  assert.equal(spacesObj.farPark.group.visible, true);
  assert.equal(res1.culled, 1);

  // Moving close to farRoom restores 100% visibility immediately
  updateInteriorProximityLOD(spacesObj, cfgs, [210, 210], 30);
  assert.equal(spacesObj.farRoom.group.visible, true);

  assert.equal(detectDeviceBudget({ hardwareConcurrency: 2, deviceMemory: 2 }).tier, "light");
  assert.equal(detectDeviceBudget({ hardwareConcurrency: 10, deviceMemory: 16 }).tier, "high");
  const gpu = await probeWebGPUSupport({});
  assert.equal(gpu.backend, "webgl2");
});
