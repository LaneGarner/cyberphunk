
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

test("rain and snow recycle particles around the figure before later position declarations", () => {
  const src = fs.readFileSync(new URL("./world/CityScene.jsx", import.meta.url), "utf8");
  const start = src.indexOf("    const indoors = Boolean(");
  const end = src.indexOf("    if (wv.thunder && !reducedMotion", start);
  assert.ok(start >= 0 && end > start);
  for (const kind of ["rain", "snow"]) {
    const precip = {
      pts: {}, mat: { color: { set() {} }, },
      pos: new Float32Array([0, 0, 0]), N: 1,
      geo: { setDrawRange() {}, attributes: { position: {} } },
    };
    const ctx = {
      a: { place: null, time: 0 }, spaces: [], spaceInteriors: {},
      wv: { rainRate: kind === "rain" ? 1 : 0, snowRate: kind === "snow" ? 1 : 0, wind: 0, fogMul: 1 },
      precip, qualityScaler: { spec: { waterQuality: 1 } },
      reducedMotion: false, dt: 0.016, Math,
      rig: { state: { pos: { x: 12, y: 0, z: -8 } } },
    };
    vm.runInNewContext(src.slice(start, end) + "\nconst p = rig.state.pos;", ctx);
    assert.equal(precip.pts.visible, true);
    assert.ok(Math.abs(precip.pos[0] - 12) <= 38);
    assert.ok(Math.abs(precip.pos[2] + 8) <= 38);
    assert.ok(precip.pos[1] >= 18);
  }
});
