import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { SPACE_SIGN_SPECS } from "./world/signsAndWindows.js";
import { TRAIN_STATIONS } from "./world/loopTrain.js";

test("All lowercase: in-world signs, station labels, page title, launch control, and global CSS rule", () => {
  for (const [slug, spec] of Object.entries(SPACE_SIGN_SPECS)) {
    assert.equal(spec.label, spec.label.toLowerCase(), `sign ${slug} has uppercase: ${spec.label}`);
  }
  for (const st of TRAIN_STATIONS) {
    assert.equal(st.name, st.name.toLowerCase(), `station ${st.id} has uppercase: ${st.name}`);
  }
  const html = fs.readFileSync("index.html", "utf8");
  assert.ok(html.includes("<title>cyberphunk</title>"));
  assert.ok(html.includes("SpaceMono-Regular.woff2"));
  const css = fs.readFileSync("src/styles.css", "utf8");
  assert.ok(css.includes("text-transform: lowercase"));
  assert.ok(css.includes("--launch-tracking"));
  assert.ok(fs.existsSync("public/fonts/SpaceMono-Regular.woff2"));
});
