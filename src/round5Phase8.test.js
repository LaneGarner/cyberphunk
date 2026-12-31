import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mapTargets, resolveMapLabels } from "./mapData.js";
import { CREDITS } from "./data/credits.js";

test("full map labels resolve with zero overlaps across desktop, tablet and phone widths", () => {
  for (const mapPx of [560, 420, 320]) {
    const layouts = resolveMapLabels(mapTargets, { zoom: 1, mapPx });
    const visible = Object.entries(layouts).filter(([, v]) => !v.hidden && v.box);
    assert.ok(visible.length >= (mapPx >= 500 ? 14 : 8), `expected >= 12 visible labels at ${mapPx}px, got ${visible.length}`);
    for (let i = 0; i < visible.length; i++) {
      for (let j = i + 1; j < visible.length; j++) {
        const [idA, a] = visible[i];
        const [idB, b] = visible[j];
        const overlap = a.box.x0 < b.box.x1 && a.box.x1 > b.box.x0 && a.box.y0 < b.box.y1 && a.box.y1 > b.box.y0;
        assert.ok(!overlap, `map labels ${idA} and ${idB} overlap at ${mapPx}px`);
      }
    }
  }
});

test("full map uses title 'map', drops circular clip on detail view, has top-left close and live vehicle markers", () => {
  const src = fs.readFileSync(new URL("./CityMap.jsx", import.meta.url), "utf8");
  assert.ok(!src.includes("City map"), "full map title should be 'map', not 'City map'");
  assert.ok(src.includes("clipPath={detail ? undefined"), "full map should drop circular clip");
  assert.ok(src.includes("map-vehicle-item"), "full map should render live vehicle markers");
  const closeIdx = src.indexOf('aria-label="close map"');
  const titleIdx = src.indexOf('className="map-title"');
  assert.ok(closeIdx > 0 && titleIdx > closeIdx, "close button must come before title (top-left)");
});

test("library credits modal has content, top-left close button, styled backdrop and frosted glass fallback", () => {
  assert.ok(CREDITS.sections.length >= 2);
  const appSrc = fs.readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  assert.ok(appSrc.includes('className="credits-backdrop"'), "credits must use styled .credits-backdrop");
  assert.ok(appSrc.includes('aria-label="close credits"'), "credits must have close button");
  assert.ok(appSrc.includes('id: "credits-close"'), "pressing E should close credits via registerContext");
  const cssSrc = fs.readFileSync(new URL("./styles.css", import.meta.url), "utf8");
  assert.ok(cssSrc.includes(".credits-backdrop"), "styles.css must style .credits-backdrop");
  assert.ok(cssSrc.includes("prefers-reduced-transparency: reduce"), "frosted glass must respect reduced transparency");
});
