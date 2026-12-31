import test from "node:test";
import assert from "node:assert/strict";
import { siteToWorld, siteToLocal, siteBox, siteYaw } from "./sites.js";

test("site transforms round-trip for every quarter turn and match three.js rotation.y", () => {
  for (let turn = 0; turn < 4; turn++) {
    const site = { anchor: [10, -4], at: [-30, 50], turn };
    const [wx, wz] = siteToWorld(site, 13, -2);
    const [lx, lz] = siteToLocal(site, wx, wz);
    assert.ok(Math.abs(lx - 13) < 1e-9 && Math.abs(lz + 2) < 1e-9);
    const th = (turn * Math.PI) / 2;
    const ex = -30 + 3 * Math.cos(th) + 2 * Math.sin(th);
    const ez = 50 - 3 * Math.sin(th) + 2 * Math.cos(th);
    assert.ok(Math.abs(wx - ex) < 1e-9 && Math.abs(wz - ez) < 1e-9, `turn ${turn}`);
    const b = siteBox(site, { minX: 8, maxX: 14, minZ: -6, maxZ: -3, height: 2 });
    assert.ok(b.minX < b.maxX && b.minZ < b.maxZ && b.height === 2);
    assert.ok(Math.abs(b.maxX - b.minX - (turn % 2 ? 3 : 6)) < 1e-9);
    assert.equal(siteYaw(site, 0), th);
  }
});
