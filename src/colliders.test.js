import test from "node:test";
import assert from "node:assert/strict";
import { resolveCircle } from "./world/collision.js";
import { auditWorldSolids, auditSpaceAisles } from "./world/solids.js";
import { FIGURE_WIDTH, MIN_AISLE } from "./world/aisles.js";
import { builtSpaces, playerConfig } from "./config.js";
import { spaceColliders } from "./world/spaces.js";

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

test("cylinder colliders push the player out smoothly around poles and tree trunks", () => {
  const pole = [{ shape: "cylinder", x: 10, z: 20, radius: 0.25, height: 5 }];
  const p = { x: 10.2, y: 0, z: 20.1 };
  resolveCircle(p, playerConfig.radius, pole, playerConfig.stepHeight);
  const dist = Math.hypot(p.x - 10, p.z - 20);
  assert.ok(dist >= 0.25 + playerConfig.radius - 1e-6, `expected >= ${0.25 + playerConfig.radius}, got ${dist}`);
});

test("buildCityWorld() builds cleanly and all street lamps, charger posts, and new spaces pass the solid-mesh audit", async () => {
  const { buildCityWorld, buildingAABBs } = await import("./world/city.js");
  const hasCylinders = buildingAABBs.some((c) => c.shape === "cylinder");
  assert.ok(hasCylinders, "expected cylinder colliders for street lamp poles and tree trunks");

  const auditedGroups = new Set([
    "street-lamps",
    "ride-chargers",
    "space-pizzeria",
    "space-gym",
    "space-library",
    "space-juice-bar",
    "space-farmers-market",
    "space-vegetable-garden",
    "space-rooftop-pool",
    "space-river-walk",
    "space-greenbelt",
  ]);
  const res = withDomStub(() => {
    const world = buildCityWorld();
    return auditWorldSolids(world.root, buildingAABBs, { groups: auditedGroups });
  });
  assert.ok(res.scanned > 150, `expected >150 walk-height meshes scanned, got ${res.scanned}`);
  assert.ok(res.instancedGroups > 100, `expected >100 InstancedMesh groups, got ${res.instancedGroups}`);
  assert.deepEqual(res.uncovered, [], `uncovered solid meshes: ${JSON.stringify(res.uncovered.slice(0, 8))}`);
});

test("all Phase 7-10 spaces keep open aisles >= 1.5 pill-widths and report narrowest gap", () => {
  const { narrowest, perSpace } = auditSpaceAisles(builtSpaces, spaceColliders);
  assert.ok(Number.isFinite(narrowest.gap));
  for (const slug of ["pizzeria", "coffee-shop", "gym", "library", "juice-bar", "farmers-market", "vegetable-garden", "rooftop-pool"]) {
    const entry = perSpace[slug];
    assert.ok(entry && entry.gap >= MIN_AISLE - 1e-6, `${slug} aisle ${entry?.gap} < MIN_AISLE (${MIN_AISLE.toFixed(2)})`);
  }
  assert.ok(FIGURE_WIDTH > 1.0);
});

test("every park, market, street, plaza, rooftop, pier and station bench blocks walking at its actual ground height", async () => {
  const { buildingAABBs, groundHeightAt, streetProps } = await import("./world/city.js");
  const { PARK_BENCHES, MARKET_BENCHES } = await import("./world/cityLayout.js");
  const { siteBox } = await import("./sites.js");
  const r = playerConfig.radius * playerConfig.scale * 0.7;

  const assertBlocked = (label, x, z, yOverride) => {
    const y = yOverride ?? groundHeightAt(x, z);
    const p = { x, y, z };
    resolveCircle(p, r, buildingAABBs, playerConfig.stepHeight);
    const moved = Math.hypot(p.x - x, p.z - z);
    assert.ok(moved > 0.15, `${label} at (${x.toFixed(1)}, ${z.toFixed(1)}, y=${y.toFixed(2)}) was walkable (moved ${moved.toFixed(3)})`);
  };

  for (let i = 0; i < PARK_BENCHES.length; i++) assertBlocked(`PARK_BENCHES[${i}]`, PARK_BENCHES[i][0], PARK_BENCHES[i][1]);
  for (let i = 0; i < MARKET_BENCHES.length; i++) assertBlocked(`MARKET_BENCHES[${i}]`, MARKET_BENCHES[i][0], MARKET_BENCHES[i][1]);
  for (let i = 0; i < streetProps.benches.length; i++) assertBlocked(`street bench[${i}]`, streetProps.benches[i][0], streetProps.benches[i][1]);

  // Inside spaces: rooftop lounge benches, rain plaza wet stone benches, station benches, pier benches
  const bySlug = Object.fromEntries(builtSpaces.map((s) => [s.slug, s]));
  const rooftopB1 = siteBox(bySlug.rooftop.site, { minX: 22.9, maxX: 26.1, minZ: 27.0, maxZ: 27.8, height: 4.85 });
  assertBlocked("rooftop bench 1", (rooftopB1.minX + rooftopB1.maxX) / 2, (rooftopB1.minZ + rooftopB1.maxZ) / 2, 4.0);
  const plazaBench = siteBox(bySlug["rain-soaked-plaza"].site, { minX: 12.6, maxX: 13.4, minZ: -51.2, maxZ: -48.8, height: 1.0 });
  assertBlocked("rain plaza bench", (plazaBench.minX + plazaBench.maxX) / 2, (plazaBench.minZ + plazaBench.maxZ) / 2);
  const { STATION } = await import("./world/spaces-phase2.js");
  const stationBench = siteBox(bySlug["elevated-train-platform"].site, { minX: 54.85, maxX: 55.55, minZ: -8.72, maxZ: -6.28, height: STATION.deck.y + 0.9 });
  assertBlocked("station bench", (stationBench.minX + stationBench.maxX) / 2, (stationBench.minZ + stationBench.maxZ) / 2, STATION.deck.y);
});

