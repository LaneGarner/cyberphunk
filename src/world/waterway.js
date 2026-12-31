import * as THREE from "three";
import { GREENBELT, GREENBELT_POOL, CREEK, RIVER_WEST, RIVER_SOUTH, BOARDWALK, reservedSite, runsBetweenStreets } from "./cityLayout.js";
import { createSharedWaterUniforms, createWaterMaterial } from "./waterShader.js";
import { RIDE_FIT } from "./vehicles.js";
export const sharedWaterUniforms = createSharedWaterUniforms();

// Connected waterway on the outer edge of the city: the river runs down the whole west
// edge and along the whole south edge; the Greenbelt creek (lower-left) flows straight
// into it, and the boardwalk runs along the south river on the city side. Both
// "the-boardwalk" and "greenbelt" are outdoor spaces with their own deep links and songs.

// Steady downstream currents (world units / s). The swimming hole drains west into the creek,
// the creek runs south (+z) into the river a little faster, and the wide river flows slowly
// south down the west edge, round the south-west corner and east along the south edge.
export const WATER_CURRENTS = { creek: 1.15, greenbelt: 0.35, river: 0.7 };
/** The river's current fades out over this distance before its downstream (east) end. */
export const RIVER_END_FADE = 26;
/** Drift never carries anyone closer than this to the river's ends. */
export const RIVER_END_MARGIN = 3;

const inBox = (r, x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
const NO_CURRENT = Object.freeze({ vx: 0, vz: 0 });

/** Surface current { vx, vz } at (x, z); zero away from the river, creek and swimming hole. */
export function currentAt(x, z) {
  if (inBox(CREEK, x, z)) return { vx: 0, vz: WATER_CURRENTS.creek };
  if (inBox(GREENBELT_POOL, x, z)) return { vx: -WATER_CURRENTS.greenbelt, vz: 0 };
  const west = inBox(RIVER_WEST, x, z);
  const south = inBox(RIVER_SOUTH, x, z);
  if (!west && !south) return NO_CURRENT;
  const fade = Math.max(0, Math.min(1, (RIVER_SOUTH.maxX - RIVER_END_MARGIN - x) / RIVER_END_FADE));
  const sp = WATER_CURRENTS.river * fade;
  if (west && south) return { vx: sp * Math.SQRT1_2, vz: sp * Math.SQRT1_2 };
  return south ? { vx: sp, vz: 0 } : { vx: 0, vz: sp };
}

/** Applies the current for dt to (x, z), softly kept off the river's ends. */
export function driftWithCurrent(x, z, dt) {
  const c = currentAt(x, z);
  if (!c.vx && !c.vz) return [x, z];
  const nx = Math.min(x + c.vx * dt, Math.max(x, RIVER_SOUTH.maxX - RIVER_END_MARGIN));
  const nz = Math.max(z + c.vz * dt, Math.min(z, RIVER_WEST.minZ + RIVER_END_MARGIN));
  return [nx, Math.min(nz, Math.max(z, RIVER_SOUTH.maxZ - RIVER_END_MARGIN))];
}

/** Shader flow settings for each water material (direction is worked out per pixel). */
export const WATER_FLOW = {
  river: { speed: WATER_CURRENTS.river, mode: 1, bendX: RIVER_WEST.maxX, bendZ: RIVER_SOUTH.minZ },
  creek: { speed: WATER_CURRENTS.creek, mode: 2 },
  greenbelt: { speed: WATER_CURRENTS.greenbelt, mode: 3 },
};

const GB = reservedSite("greenbelt").parts;
const RW = reservedSite("river-walk").parts;

/** No footbridge any more: the swimming hole is reached from the woods. Kept for callers. */
export const GREENBELT_BRIDGE = null;

const cyl = (x, z, radius, height) => ({ shape: "cylinder", waterway: true, x, z, radius, height, minX: x - radius, maxX: x + radius, minZ: z - radius, maxZ: z + radius });

// Boardwalk string-light poles along the river edge, and Greenbelt cypress trunks and
// limestone ledges round the swimming hole (the woods stop at the street crossings).
const rwPoles = [];
for (let x = RW.walk.minX + 10; x <= RW.walk.maxX - 8; x += 18) {
  if (x > -125 && x < -113) continue;
  rwPoles.push([x, RW.walk.maxZ - 0.6]);
}
const woodsRuns = runsBetweenStreets({ ...GB.woods, maxZ: BOARDWALK.minZ });
export const GREENBELT_TREES = [];
for (const run of woodsRuns) {
  for (let z = run.minZ + 5; z <= run.maxZ - 4; z += 11) {
    for (const x of [run.minX + 3.2, run.maxX - 3.6]) {
      if (x < GB.water.maxX + 2.5 && z > GB.water.minZ - 3 && z < GB.water.maxZ + 3) continue;
      GREENBELT_TREES.push([x, z]);
    }
  }
}
export const GREENBELT_LEDGES = [
  { minX: GB.water.maxX, maxX: GB.water.maxX + 1.6, minZ: GB.water.minZ + 1, maxZ: GB.water.minZ + 6, height: 0.7 },
  { minX: GB.water.maxX, maxX: GB.water.maxX + 1.6, minZ: GB.water.maxZ - 6, maxZ: GB.water.maxZ - 1, height: 0.7 },
];

// Phase 4: water surfaces are enterable for swimming, so only solid poles, trees and stone ledges collide.
export const RIVER_WALK_COLLIDERS = rwPoles.map(([x, z]) => cyl(x, z, 0.16, 4.0));

export const GREENBELT_COLLIDERS = [
  ...GREENBELT_TREES.map(([x, z]) => cyl(x, z, 0.42, 4.5)),
  ...GREENBELT_LEDGES.map((l) => ({ ...l, waterway: true })),
];

/** The Greenbelt has no raised walkways. */
export function greenbeltGround() {
  return null;
}

function boxer(grp) {
  return (mat, x0, x1, y0, y1, z0, z1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    grp.add(m);
    return m;
  };
}

/** Builds the boardwalk, the edge river (west and south), the creek, string lights, docks and reeds. */
export function buildRiverWalk() {
  const grp = new THREE.Group();
  grp.name = "space-river-walk";

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const wood = std({ color: "#785338", roughness: 0.78 });
  const darkWood = std({ color: "#4e3524", roughness: 0.82 });
  const waterMat = createWaterMaterial("river", sharedWaterUniforms, { flow: WATER_FLOW.river });
  const creekMat = createWaterMaterial("creek", sharedWaterUniforms, { flow: WATER_FLOW.creek });
  const bulbGlow = new THREE.MeshStandardMaterial({
    color: "#ffe4ad",
    emissive: "#ffd07a",
    emissiveIntensity: 1.7,
    roughness: 0.3,
  });
  const reedMat = std({ color: "#4a7342", roughness: 0.86 });
  const postMat = std({ color: "#2d2a30", roughness: 0.6, metalness: 0.4 });
  const addBox = boxer(grp);

  // Wooden boardwalk on the city side of the south river
  addBox(wood, RW.walk.minX, RW.walk.maxX, 0, 0.08, RW.walk.minZ, RW.walk.maxZ);
  // The river: south edge, west edge (no overlap at the corner), and the creek joining it
  const south = addBox(waterMat, RIVER_SOUTH.minX, RIVER_SOUTH.maxX, -0.06, 0.03, RIVER_SOUTH.minZ, RIVER_SOUTH.maxZ);
  south.name = "river-walk-water";
  addBox(waterMat, RIVER_WEST.minX, RIVER_WEST.maxX, -0.06, 0.029, RIVER_WEST.minZ, RIVER_SOUTH.minZ).name = "river-west-water";
  for (const run of runsBetweenStreets(CREEK)) addBox(creekMat, run.minX, run.maxX, -0.06, 0.028, run.minZ, run.maxZ).name = "creek-water";

  // Wooden paddleboard dock jutting into the river off the boardwalk
  for (const dx of [-100]) addBox(darkWood, dx - 3.0, dx + 3.0, 0.04, 0.18, RW.water.minZ - 0.5, RW.water.minZ + 2.2);

  // Boardwalk string light poles & warm bulbs along the river edge
  const bulbGeo = new THREE.SphereGeometry(0.14, 8, 6);
  for (const [x, z] of rwPoles) {
    addBox(postMat, x - 0.08, x + 0.08, 0.08, 4.0, z - 0.08, z + 0.08);
    const bulb = new THREE.Mesh(bulbGeo, bulbGlow);
    bulb.position.set(x, 3.85, z);
    grp.add(bulb);
  }

  // Reeds along the west river bank, north of the Greenbelt
  const reedGeo = new THREE.CylinderGeometry(0.05, 0.08, 1.35, 5);
  for (let z = RIVER_WEST.minZ + 12; z <= CREEK.minZ - 4; z += 14) {
    const r = new THREE.Mesh(reedGeo, reedMat);
    r.userData.nonSolid = true;
    r.position.set(RIVER_WEST.maxX - 0.35, 0.65, z);
    grp.add(r);
  }

  return { group: grp };
}

/** Builds the Greenbelt: woods, cypress trees, the swimming hole with its limestone ledges, trail and dock. */
export function buildGreenbelt() {
  const grp = new THREE.Group();
  grp.name = "space-greenbelt";

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const woodsGround = std({ color: "#2f4d30", roughness: 0.94 });
  const trailMat = std({ color: "#b5a68e", roughness: 0.92 });
  const limestone = std({ color: "#c9c1b2", roughness: 0.85 });
  const bark = std({ color: "#4d3a2c", roughness: 0.9 });
  const cypress = std({ color: "#2a5c38", roughness: 0.84 });
  const dockWood = std({ color: "#7d5839", roughness: 0.8 });
  const waterMat = createWaterMaterial("greenbelt", sharedWaterUniforms, { flow: WATER_FLOW.greenbelt });
  const addBox = boxer(grp);

  // Woods and gravel trail between the street crossings, turquoise swimming hole off the creek
  for (const run of woodsRuns) addBox(woodsGround, run.minX, run.maxX, 0, 0.05, run.minZ, run.maxZ);
  for (const run of runsBetweenStreets({ ...GB.trail, maxZ: BOARDWALK.minZ })) addBox(trailMat, run.minX, run.maxX, 0, 0.05, run.minZ, run.maxZ);
  const gbWater = addBox(waterMat, GB.water.minX, GB.water.maxX, -0.06, 0.06, GB.water.minZ, GB.water.maxZ);
  gbWater.name = "greenbelt-water";

  for (const l of GREENBELT_LEDGES) addBox(limestone, l.minX, l.maxX, 0.04, l.height - 0.05, l.minZ, l.maxZ);

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 4.2, 7);
  const crownGeo = new THREE.ConeGeometry(2.1, 5.2, 7);
  for (const [x, z] of GREENBELT_TREES) {
    const t = new THREE.Mesh(trunkGeo, bark);
    t.position.set(x, 2.1, z);
    grp.add(t);
    const c = new THREE.Mesh(crownGeo, cypress);
    c.position.set(x, 5.6, z);
    grp.add(c);
  }

  // Paddleboard dock on the swimming hole's woods side
  addBox(dockWood, GB.water.maxX - 1.2, GB.water.maxX + 0.6, 0.04, 0.18, 90.2, 91.8);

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
  grp.scale.setScalar(RIDE_FIT.paddleboard.scale);
  return grp;
}

