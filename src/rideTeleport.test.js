import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("ride and elevator teleports use the player rig API", () => {
  const city = fs.readFileSync(new URL("./world/CityScene.jsx", import.meta.url), "utf8");
  const rig = fs.readFileSync(new URL("./world/rig.js", import.meta.url), "utf8");
  assert.match(rig, /return \{ figure, marker, api, state \};/);
  assert.doesNotMatch(city, /\brig\.teleport\(/);
  assert.equal([...city.matchAll(/\brig\.api\.teleport\(/g)].length, 5);
});
