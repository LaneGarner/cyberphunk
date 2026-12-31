import * as THREE from "three";
import { GREENBELT, CREEK, RIVER_WALK, STREETS, streetRect, WALK, reservedSite } from "./cityLayout.js";

// Connected waterway: Greenbelt (top -z edge, upstream) -> west-edge Creek -> River Walk (west +z, downstream).
// Both "river-walk" and "greenbelt" are full outdoor spaces with their own deep links, map entries, and songs.

const GB = reservedSite("greenbelt").parts;
const RW = reservedSite("river-walk").parts;

export const GREENBELT_BRIDGE = { minX: -3.5, maxX: 3.5, minZ: -140.2, maxZ: -130.8, deckY: 0.45 };

const cyl = (x, z, radius, height) => ({ shape: "cylinder", waterway: true, x, z, radius, height, minX: x - radius, maxX: x + radius, minZ: z - radius, maxZ: z + radius });
const aabb = (minX, maxX, minZ, maxZ, height, water = false) =>
  water ? { minX, maxX, minZ, maxZ, height, water: true } : { minX, maxX, minZ, maxZ, height };

/**
 * Water colliders keep the player out of deep water on foot (skipped while riding the paddleboard).
 * The Greenbelt water splits around the walkable footbridge at x = -3.5..3.5.
 */
function splitIntervals(lo, hi, cuts) {
  const sorted = cuts.filter(([a, b]) => b > lo && a < hi).sort((a, b) => a[0] - b[0]);
  const out = [];
  let cur = lo;
  for (const [a, b] of sorted) {
    if (a > cur + 0.1) out.push([cur, a]);
    cur = Math.max(cur, b);
  }
  if (hi > cur + 0.1) out.push([cur, hi]);
  return out;
}
const gbBridgeCuts = [
  [GREENBELT_BRIDGE.minX, GREENBELT_BRIDGE.maxX],
  ...(reservedSite("greenbelt").bridges ?? []).map((id) => {
    const r = streetRect(STREETS.find((s) => s.id === id), WALK);
    return [r.minX, r.maxX];
  }),
];
const creekBridgeCuts = (reservedSite("creek").bridges ?? []).map((id) => {
  const r = streetRect(STREETS.find((s) => s.id === id), WALK);
  return [r.minZ, r.maxZ];
});

const rwPoleCols = [];
for (let x = RW.walk.minX + 10; x <= RW.walk.maxX - 8; x += 18) rwPoleCols.push(cyl(x, RW.walk.minZ + 0.58, 0.16, 4.0));
const gbTreeCols = [];
for (let x = GB.woods.minX + 14; x <= GB.woods.maxX - 14; x += 20) { if (Math.abs(x) >= 9) gbTreeCols.push(cyl(x, GB.woods.minZ + 2.4, 0.42, 4.5)); }
const gbLedgeCols = [];
for (let x = GB.woods.minX + 12; x <= GB.woods.maxX - 12; x += 22) { if (Math.abs(x) >= 10) gbLedgeCols.push({ ...aabb(x - 4.5, x + 4.5, GB.woods.maxZ - 1.6, GB.woods.maxZ + 0.2, 0.7), waterway: true }); }
export const RIVER_WALK_COLLIDERS = [
  ...rwPoleCols,
  aabb(RW.water.minX, RW.water.maxX, RW.water.minZ, RW.water.maxZ, 1.4, true),
  ...splitIntervals(CREEK.minZ, CREEK.maxZ, creekBridgeCuts).map(([z0, z1]) => aabb(CREEK.minX, CREEK.maxX, z0, z1, 1.4, true)),
];

export const GREENBELT_COLLIDERS = [
  ...gbTreeCols,
  ...gbLedgeCols,
  ...splitIntervals(GB.water.minX, GB.water.maxX, gbBridgeCuts).map(([x0, x1]) => aabb(x0, x1, GB.water.minZ, GB.water.maxZ, 1.4, true)),
];

/** Footbridge deck height over the Greenbelt creek. */
export function greenbeltGround(x, z) {
  const b = GREENBELT_BRIDGE;
  if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return b.deckY;
  return null;
}

/** Builds the River Walk boardwalk, skyline reflection water, string lights, docks, reeds, and west-edge creek. */
export function buildRiverWalk() {
  const grp = new THREE.Group();
  grp.name = "space-river-walk";

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const wood = std({ color: "#785338", roughness: 0.78 });
  const darkWood = std({ color: "#4e3524", roughness: 0.82 });
  const bankGrass = std({ color: "#3d5e3b", roughness: 0.92 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: "#1a566e",
    emissive: "#1a4a64",
    emissiveIntensity: 0.32,
    roughness: 0.14,
    metalness: 0.58,
  });
  const bulbGlow = new THREE.MeshStandardMaterial({
    color: "#ffe4ad",
    emissive: "#ffd07a",
    emissiveIntensity: 1.7,
    roughness: 0.3,
  });
  const reedMat = std({ color: "#4a7342", roughness: 0.86 });
  const postMat = std({ color: "#2d2a30", roughness: 0.6, metalness: 0.4 });

  const addBox = (mat, x0, x1, y0, y1, z0, z1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    grp.add(m);
    return m;
  };

  // Downtown wooden boardwalk (north side of river)
  addBox(wood, RW.walk.minX, RW.walk.maxX, 0, 0.08, RW.walk.minZ, RW.walk.maxZ);
  // Grassy south bank
  addBox(bankGrass, RW.bank.minX, RW.bank.maxX, 0, 0.06, RW.bank.minZ, RW.bank.maxZ);
  // Reflective river surface + connecting west-edge creek
  const riverMesh = addBox(waterMat, RW.water.minX, RW.water.maxX, -0.06, 0.03, RW.water.minZ, RW.water.maxZ);
  riverMesh.name = "river-walk-water";
  const creekMesh = addBox(waterMat, CREEK.minX, CREEK.maxX, -0.06, 0.03, CREEK.minZ, CREEK.maxZ);
  creekMesh.name = "creek-water";

  // Two wooden paddleboard docks jutting slightly into the river
  for (const dx of [-129, -43]) {
    addBox(darkWood, dx - 3.0, dx + 3.0, 0.04, 0.18, RW.water.minZ - 0.5, RW.water.minZ + 2.2);
  }

  // Boardwalk string light poles & warm bulbs along the promenade
  const bulbGeo = new THREE.SphereGeometry(0.14, 8, 6);
  for (let x = RW.walk.minX + 10; x <= RW.walk.maxX - 8; x += 18) {
    addBox(postMat, x - 0.08, x + 0.08, 0.08, 4.0, RW.walk.minZ + 0.5, RW.walk.minZ + 0.66);
    const bulb = new THREE.Mesh(bulbGeo, bulbGlow);
    bulb.position.set(x, 3.85, RW.walk.minZ + 0.6);
    grp.add(bulb);
  }

  // Reeds along the south bank and west-edge creek
  const reedGeo = new THREE.CylinderGeometry(0.05, 0.08, 1.35, 5);
  for (let x = RW.bank.minX + 8; x <= RW.bank.maxX - 8; x += 11) {
    const r = new THREE.Mesh(reedGeo, reedMat);
    r.userData.nonSolid = true;
    r.position.set(x, 0.65, RW.bank.minZ + 0.45);
    grp.add(r);
  }
  for (let z = CREEK.minZ + 12; z <= CREEK.maxZ - 12; z += 18) {
    const r = new THREE.Mesh(reedGeo, reedMat);
    r.userData.nonSolid = true;
    r.position.set(CREEK.maxX + 0.35, 0.65, z);
    grp.add(r);
  }

  return { group: grp };
}

/** Builds the upstream Greenbelt: limestone ledges, cypress trees, swimming hole, footbridge, trail, dock, and reeds. */
export function buildGreenbelt() {
  const grp = new THREE.Group();
  grp.name = "space-greenbelt";

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const woodsGround = std({ color: "#2f4d30", roughness: 0.94 });
  const trailMat = std({ color: "#b5a68e", roughness: 0.92 });
  const limestone = std({ color: "#c9c1b2", roughness: 0.85 });
  const bark = std({ color: "#4d3a2c", roughness: 0.9 });
  const cypress = std({ color: "#2a5c38", roughness: 0.84 });
  const bridgeWood = std({ color: "#7d5839", roughness: 0.8 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: "#22787d",
    emissive: "#16595e",
    emissiveIntensity: 0.28,
    roughness: 0.16,
    metalness: 0.42,
  });

  const addBox = (mat, x0, x1, y0, y1, z0, z1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    grp.add(m);
    return m;
  };

  // Woods strip (north), turquoise creek & swimming hole (middle), gravel trail (south)
  addBox(woodsGround, GB.woods.minX, GB.woods.maxX, 0, 0.05, GB.woods.minZ, GB.woods.maxZ);
  addBox(trailMat, GB.trail.minX, GB.trail.maxX, 0, 0.05, GB.trail.minZ, GB.trail.maxZ);
  const gbWater = addBox(waterMat, GB.water.minX, GB.water.maxX, -0.06, 0.03, GB.water.minZ, GB.water.maxZ);
  gbWater.name = "greenbelt-water";

  // Limestone ledges along the north wooded bank & swimming hole shelf
  for (let x = GB.woods.minX + 12; x <= GB.woods.maxX - 12; x += 22) {
    if (Math.abs(x) < 10) continue; // keep north approach to footbridge clear
    addBox(limestone, x - 4.5, x + 4.5, 0.04, 0.65, GB.woods.maxZ - 1.6, GB.woods.maxZ + 0.2);
  }

  // Cypress trees along the wooded bank (visual canopy/trunks clear of the footbridge approach)
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 4.2, 7);
  const crownGeo = new THREE.ConeGeometry(2.1, 5.2, 7);
  for (let x = GB.woods.minX + 14; x <= GB.woods.maxX - 14; x += 20) {
    if (Math.abs(x) < 9) continue;
    const t = new THREE.Mesh(trunkGeo, bark);
    t.position.set(x, 2.1, GB.woods.minZ + 2.4);
    grp.add(t);
    const c = new THREE.Mesh(crownGeo, cypress);
    c.position.set(x, 5.6, GB.woods.minZ + 2.4);
    grp.add(c);
  }

  // Walkable wooden footbridge spanning the Greenbelt creek at x = -3.5..3.5
  const br = GREENBELT_BRIDGE;
  addBox(bridgeWood, br.minX, br.maxX, br.deckY - 0.14, br.deckY, br.minZ, br.maxZ).userData.nonSolid = true;
  addBox(bridgeWood, br.minX, br.minX + 0.16, br.deckY, br.deckY + 0.95, br.minZ, br.maxZ).userData.nonSolid = true;
  addBox(bridgeWood, br.maxX - 0.16, br.maxX, br.deckY, br.deckY + 0.95, br.minZ, br.maxZ).userData.nonSolid = true;

  // Upstream paddleboard dock
  addBox(bridgeWood, -24, -18, 0.04, 0.18, GB.water.maxZ - 1.6, GB.water.maxZ + 0.6);

  return { group: grp };
}

/** Builds a visual paddleboard mesh (used both for parked boards and mounted under the player). */
export function buildPaddleboardMesh() {
  const grp = new THREE.Group();
  const boardMat = new THREE.MeshStandardMaterial({ color: "#e8a85a", roughness: 0.42 });
  const padMat = new THREE.MeshStandardMaterial({ color: "#2d353b", roughness: 0.85 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 3.0), boardMat);
  board.position.y = 0.06;
  grp.add(board);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.03, 1.5), padMat);
  pad.position.y = 0.13;
  grp.add(pad);
  return grp;
}

