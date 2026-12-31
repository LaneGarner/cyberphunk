import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("city world is cached and not disposed when leaving for another realm", () => {
  const scene = readFileSync(new URL("./world/CityScene.jsx", import.meta.url), "utf8");
  const city = readFileSync(new URL("./world/city.js", import.meta.url), "utf8");
  assert.match(city, /export function getCityWorld/);
  assert.match(scene, /useMemo\(\(\) => getCityWorld\(\)/);
  assert.equal(scene.includes("disposeObject(world.root)"), false);
});

test("webgl context loss is handled", () => {
  const src = readFileSync(new URL("./world/FrameBudget.jsx", import.meta.url), "utf8");
  assert.match(src, /webglcontextlost/);
  assert.match(src, /webglcontextrestored/);
  assert.match(src, /preventDefault/);
});

test("city stays mounted while visiting the hidden world or origin room", () => {
  const app = readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  assert.match(app, /realm === "city" \|\| cityKept/);
  assert.match(app, /active=\{realm === "city"\}/);
});
