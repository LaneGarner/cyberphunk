import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { shouldCullInterior, INTERIOR_CULL_DIST } from "./world/frameBudget.js";

test("netlify.toml sets immutable long-term caching for hashed /assets/*", () => {
  const toml = fs.readFileSync(new URL("../netlify.toml", import.meta.url), "utf8");
  assert.ok(toml.includes('for = "/assets/*"'), "netlify.toml must configure /assets/* headers");
  assert.ok(toml.includes("max-age=31536000, immutable"), "hashed assets must be immutable");
});

test("distant enclosed interiors cull beyond INTERIOR_CULL_DIST while active or nearby spaces stay visible", () => {
  assert.equal(shouldCullInterior((INTERIOR_CULL_DIST + 10) ** 2, null, "coffee-shop"), true);
  assert.equal(shouldCullInterior((INTERIOR_CULL_DIST + 10) ** 2, "coffee-shop", "coffee-shop"), false);
  assert.equal(shouldCullInterior((INTERIOR_CULL_DIST - 10) ** 2, null, "coffee-shop"), false);
});

test("repeatable intro video capture script exists", () => {
  assert.ok(fs.existsSync(new URL("../scripts/capture-intro-video.mjs", import.meta.url)));
});
