import * as THREE from "three";
import { palette } from "../config.js";
import { PIZZERIA_ROOF_Y } from "./cityLayout.js";
import { woodTexture, brickTexture, cobbleTexture, sleeveAtlasTexture, glowTexture } from "./textures.js";
import { getInstrumentMaterials, buildStratStyleGuitar, buildPBassStyleBass, buildComboAmp } from "./instruments.js";
import { buildPhase2Spaces, phase2Colliders, phase2Ground } from "./spaces-phase2.js";
import { buildNewSpaces, newColliders, newGround } from "./spaces-new.js";

export { CLUB, STATION, PLAZA, PIER, PAWN, trainZAt } from "./spaces-phase2.js";
export { COFFEE, GYM } from "./spaces-new.js";

// The three Phase-1 walkable spaces, built in their design coordinates (Phase-2 spaces
// live in spaces-phase2.js, Phase-7+ ones in spaces-new.js, and are combined here).
// city.js moves each one into its building with the `site` from config.js.

export const ROOFTOP = {
  deck: { minX: 20, maxX: 36, minZ: 15, maxZ: 29, y: 4 },
};
/** Origin monument on the rooftop deck (design coordinates; config.js has its world spot). */
const ORIGIN_MONUMENT_DESIGN = [34.4, 27.6];

// Pizzeria in the old noodle-alley building: the dining room fills the front, a closed
// back-of-house (kitchen, storage) sits behind the oven wall. Shell walls, doorway and
// the back-of-house block come from shells.js.
export const PIZZERIA = {
  shell: { minX: -41, maxX: -15, minZ: 4.6, maxZ: 32.4 },
  room: { minX: -40.6, maxX: -15.4, minZ: 5, maxZ: 22 },
  wall: 0.4,
  height: PIZZERIA_ROOF_Y,
  doorMinX: -30,
  doorMaxX: -26,
  doorHeight: 3.6,
  loft: {
    y: 4.1,
    width: 2.8,
    westStair: { minX: -40.4, maxX: -38.4, minZ: 15.8, maxZ: 21.4 },
    eastStair: { minX: -17.6, maxX: -15.6, minZ: 15.8, maxZ: 21.4 },
  },
};

const PR = PIZZERIA.room;
// Furniture footprints: each booth row, table + chairs group and counter is one solid box.
// The side booth rows stop short of the stairs so both stair feet and landings stay clear;
// booths along the south wall either side of the door; four tables in two pairs with a
// wide aisle from the door to the counter. The counter sits forward of the oven for a
// roomy working aisle, and the tap wall lines the back wall east of the oven.
const PIZZERIA_FURNITURE = {
  boothsWest: { minX: PR.minX, maxX: -38.0, minZ: PR.minZ, maxZ: 12.3, height: 1.3 },
  boothsEast: { minX: -18.0, maxX: PR.maxX, minZ: PR.minZ, maxZ: 12.3, height: 1.3 },
  boothsSouthW: { minX: -37.6, maxX: -30.7, minZ: PR.minZ, maxZ: 7.6, height: 1.3 },
  boothsSouthE: { minX: -25.3, maxX: -18.4, minZ: PR.minZ, maxZ: 7.6, height: 1.3 },
  tableW1: { minX: -36.15, maxX: -33.95, minZ: 9.6, maxZ: 11.8, height: 1.0 },
  tableW2: { minX: -32.1, maxX: -29.9, minZ: 9.6, maxZ: 11.8, height: 1.0 },
  tableE1: { minX: -26.1, maxX: -23.9, minZ: 9.6, maxZ: 11.8, height: 1.0 },
  tableE2: { minX: -22.05, maxX: -19.85, minZ: 9.6, maxZ: 11.8, height: 1.0 },
  counter: { minX: -33, maxX: -23, minZ: 14.6, maxZ: 15.8, height: 1.2 },
  oven: { minX: -31, maxX: -25, minZ: 18.9, maxZ: PR.maxZ, height: 3.2 },
  prepTable: { minX: -37, maxX: -33.5, minZ: 20.6, maxZ: PR.maxZ, height: 1.0 },
  woodStack: { minX: -33.3, maxX: -31.4, minZ: 20.8, maxZ: PR.maxZ, height: 1.4 },
  palm: { minX: PR.minX, maxX: -39.8, minZ: 21.2, maxZ: PR.maxZ, height: 1.6 },
  fridge: { minX: -16.2, maxX: PR.maxX, minZ: 19, maxZ: PR.maxZ, height: 2.1 },
  tapCounter: { minX: -24.6, maxX: -18.2, minZ: 20.9, maxZ: 21.7, height: 1.1 },
  tapSplash: { minX: -24.6, maxX: -18.2, minZ: 21.7, maxZ: PR.maxZ, height: 2.6 },
};
/** Brewery-style tap wall: two clean rows of plain steel handles over a drip tray. */
export const PIZZERIA_TAPS = { rows: 2, perRow: 16 };
export { PIZZERIA_FURNITURE };
/** Oven mouth: floor height, brick face z and depth, arched opening size, bake and fire spots. */
export const PIZZA_OVEN = { floorY: 1.05, faceZ: 19.2, faceD: 0.4, mouthW: 1.4, mouthH: 0.9, bakeZ: 20.5, backZ: 21.5, pieR: 0.44 };

export const SHOP = { minX: 18.5, maxX: 33.5, minZ: -33, maxZ: -17, wall: 0.4, height: 6.2, doorMinX: 23, doorMaxX: 29 };

// Glass listening booth in the back-east corner: wide doorway off the east aisle, a hi-fi
// console along the back wall (turntable with the tube amp on the shelf beside it, speakers
// at its ends), a listening chair in the west corner and open floor to turn round in.
export const BOOTH = { minX: 26.6, maxX: 33.1, minZ: -32.6, maxZ: -27.4, doorMinX: 29.7, doorMaxX: 32.3 };
export const HIFI = { minX: 28.0, maxX: 32.0, minZ: -32.4, maxZ: -31.0, height: 0.9 };
export const BOOTH_CHAIR = { minX: 26.9, maxX: 27.8, minZ: -29.6, maxZ: -28.7, height: 0.95 };
/** Combo amp on the floor by the guitars, inside the shop's west wall. */
export const SHOP_AMP = { x: 20.5, z: -27.4 };

/** True when design point (x, z) of the record shop is inside the listening booth. */
export function inListeningBooth(x, z) {
  return x > BOOTH.minX && x < BOOTH.maxX && z > BOOTH.minZ && z < BOOTH.maxZ;
}

function aabb(minX, maxX, minZ, maxZ, height) {
  return { minX, maxX, minZ, maxZ, height };
}

const T = SHOP.wall;
// Solid boxes per space, in design coordinates.
export const spaceColliders = {
  rooftop: [
    // Waist-high solid glass railing edges (keep Dude from walking off; still jumpable/flyable)
    { minX: ROOFTOP.deck.minX, maxX: ROOFTOP.deck.maxX, minZ: ROOFTOP.deck.minZ - 0.12, maxZ: ROOFTOP.deck.minZ + 0.16, minY: ROOFTOP.deck.y, height: ROOFTOP.deck.y + 1.05, cameraPass: true },
    { minX: ROOFTOP.deck.minX, maxX: ROOFTOP.deck.maxX, minZ: ROOFTOP.deck.maxZ - 0.16, maxZ: ROOFTOP.deck.maxZ + 0.12, minY: ROOFTOP.deck.y, height: ROOFTOP.deck.y + 1.05, cameraPass: true },
    { minX: ROOFTOP.deck.maxX - 0.16, maxX: ROOFTOP.deck.maxX + 0.12, minZ: ROOFTOP.deck.minZ, maxZ: ROOFTOP.deck.maxZ, minY: ROOFTOP.deck.y, height: ROOFTOP.deck.y + 1.05, cameraPass: true },
    // Lounge benches on the rooftop deck (b1, b2, b3) + potted agave & palms
    { minX: 22.9, maxX: 26.1, minZ: 27.0, maxZ: 27.8, minY: ROOFTOP.deck.y, height: ROOFTOP.deck.y + 0.85 },
    { minX: 34.2, maxX: 35.0, minZ: 18.9, maxZ: 22.1, minY: ROOFTOP.deck.y, height: ROOFTOP.deck.y + 0.85 },
    { minX: 27.7, maxX: 30.3, minZ: 15.8, maxZ: 16.6, minY: ROOFTOP.deck.y, height: ROOFTOP.deck.y + 0.85 },
    ...[
      [21.2, 16.2], [21.2, 27.8], [32, 16.2], [35, 16.2], [30.8, 27.9],
    ].map(([px, pz]) => ({ minX: px - 0.55, maxX: px + 0.55, minZ: pz - 0.55, maxZ: pz + 0.55, minY: ROOFTOP.deck.y, height: ROOFTOP.deck.y + 1.3 })),
  ],
  // Pizzeria booths, tables, counter, brick oven, prep table, firewood, palm, drinks fridge + loft inner atrium railings
  pizzeria: [
    ...Object.values(PIZZERIA_FURNITURE),
    // Loft inner atrium guard railings (y: 4.1..5.2 so ground floor stays open underneath)
    { minX: PR.minX + 2.65, maxX: PR.minX + 2.85, minZ: PR.minZ + 2.7, maxZ: PR.maxZ - 2.7, minY: 4.1, height: 5.2 },
    { minX: PR.maxX - 2.85, maxX: PR.maxX - 2.65, minZ: PR.minZ + 2.7, maxZ: PR.maxZ - 2.7, minY: 4.1, height: 5.2 },
    { minX: PR.minX + 2.7, maxX: PR.maxX - 2.7, minZ: PR.minZ + 2.65, maxZ: PR.minZ + 2.85, minY: 4.1, height: 5.2 },
    { minX: PR.minX + 2.7, maxX: PR.maxX - 2.7, minZ: PR.maxZ - 2.85, maxZ: PR.maxZ - 2.65, minY: 4.1, height: 5.2 },
  ],
  // Record shop shell (wide entrance gap), bins, booth glass, counter
  "record-shop": [
    aabb(SHOP.minX, SHOP.doorMinX, SHOP.maxZ - T, SHOP.maxZ, SHOP.height),
    aabb(SHOP.doorMaxX, SHOP.maxX, SHOP.maxZ - T, SHOP.maxZ, SHOP.height),
    aabb(SHOP.minX, SHOP.minX + T, SHOP.minZ, SHOP.maxZ, SHOP.height),
    aabb(SHOP.maxX - T, SHOP.maxX, SHOP.minZ, SHOP.maxZ, SHOP.height),
    aabb(SHOP.minX, SHOP.maxX, SHOP.minZ, SHOP.minZ + T, SHOP.height),
    aabb(21.6, 29.4, -23.1, -21.9, 1.0),
    aabb(21.6, 29.4, -27.1, -25.9, 1.0),
    // Booth glass (thin: the camera looks in through it rather than springing in)
    { ...aabb(BOOTH.minX, BOOTH.minX + 0.1, BOOTH.minZ, BOOTH.maxZ, 3), thin: true },
    { ...aabb(BOOTH.minX, BOOTH.doorMinX, BOOTH.maxZ - 0.1, BOOTH.maxZ, 3), thin: true },
    { ...aabb(BOOTH.doorMaxX, BOOTH.maxX, BOOTH.maxZ - 0.1, BOOTH.maxZ, 3), thin: true },
    aabb(30.2, 33, -21.2, -19.9, 1.1),
    // Hi-fi console, its two speakers and the listening chair
    aabb(HIFI.minX, HIFI.maxX, HIFI.minZ, HIFI.maxZ, HIFI.height + 0.05),
    aabb(HIFI.minX - 0.6, HIFI.minX, HIFI.minZ + 0.2, HIFI.maxZ - 0.2, 1.5),
    aabb(HIFI.maxX, HIFI.maxX + 0.6, HIFI.minZ + 0.2, HIFI.maxZ - 0.2, 1.5),
    aabb(BOOTH_CHAIR.minX, BOOTH_CHAIR.maxX, BOOTH_CHAIR.minZ, BOOTH_CHAIR.maxZ, BOOTH_CHAIR.height),
    // Combo amp by the guitars
    aabb(SHOP_AMP.x - 0.3, SHOP_AMP.x + 0.3, SHOP_AMP.z - 0.55, SHOP_AMP.z + 0.55, 0.8),
  ],
  ...phase2Colliders,
  ...newColliders,
};

// Walkable heights per space in design coordinates, or null for the plain floor.
// `fromY` is the player's current ground height (lets the elevated station deck sit
// over a floor you can still walk along underneath).
export const spaceGround = {
  ...newGround,
  rooftop(x, z) {
    const d = ROOFTOP.deck;
    if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) return d.y;
    return null;
  },
  pizzeria(x, z, fromY = 0) {
    const R = PIZZERIA.room;
    const L = PIZZERIA.loft;
    if (x < R.minX || x > R.maxX || z < R.minZ || z > R.maxZ) return null;
    // Two staircases up to the 4-sided wraparound loft
    for (const st of [L.westStair, L.eastStair]) {
      if (x >= st.minX && x <= st.maxX && z >= st.minZ && z <= st.maxZ) {
        const t = Math.max(0, Math.min(1, (z - st.minZ) / (st.maxZ - st.minZ)));
        return t * L.y;
      }
    }
    // 4-sided loft balcony ring (walkable only when above stair approach height)
    const onRing =
      x <= R.minX + L.width ||
      x >= R.maxX - L.width ||
      z <= R.minZ + L.width ||
      z >= R.maxZ - L.width;
    if (onRing && fromY >= 2.4 && fromY !== Infinity) return L.y;
    return null;
  },
  ...phase2Ground,
};

// ---------- helpers ----------
function addMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function boxBetween(parent, mat, minX, maxX, minY, maxY, minZ, maxZ, cast = true) {
  return addMesh(
    parent,
    new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ),
    mat,
    [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2],
    [0, 0, 0],
    cast
  );
}

const roofTop = new THREE.MeshStandardMaterial({ color: "#2a2024", roughness: 0.85, metalness: 0.1 });

// Box material array with a dark tar roof on top (+y) and the facade everywhere else.
function capped(facade) {
  return [facade, facade, roofTop, facade, facade, facade];
}

function glowMat(color, intensity = 1) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false });
}

function glassMat(tint = "#d9c2a8", opacity = 0.22) {
  return new THREE.MeshPhysicalMaterial({
    color: tint,
    roughness: 0.05,
    metalness: 0.1,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// Instanced glowing bulbs along sagging strands (string lights, lanterns).
function addStrands(parent, strands, { geo, colors, perStrand, sag }) {
  const count = strands.length * perStrand;
  const mat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const wireMat = new THREE.MeshBasicMaterial({ color: "#1a1412" });
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let n = 0;
  strands.forEach(([a, b], si) => {
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    addMesh(parent, new THREE.TubeGeometry(curve, 16, 0.012, 4, false), wireMat, [0, 0, 0], [0, 0, 0], false);
    for (let i = 0; i < perStrand; i++) {
      const p = curve.getPoint((i + 0.5) / perStrand);
      dummy.position.set(p.x, p.y - 0.12, p.z);
      dummy.updateMatrix();
      inst.setMatrixAt(n, dummy.matrix);
      color.set(colors[(i + si) % colors.length]);
      inst.setColorAt(n, color);
      n++;
    }
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);
  return inst;
}

function pottedAgave(M, potMat, leafMat) {
  const grp = new THREE.Group();
  addMesh(grp, new THREE.CylinderGeometry(0.42, 0.3, 0.6, 18), potMat, [0, 0.3, 0]);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const tilt = 0.5 + (i % 3) * 0.18;
    const leaf = addMesh(grp, new THREE.ConeGeometry(0.07, 0.85, 5), leafMat, [Math.cos(a) * 0.12, 0.95, Math.sin(a) * 0.12]);
    leaf.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
  }
  return grp;
}

function pottedPalm(potMat, trunkMat, leafMat) {
  const grp = new THREE.Group();
  addMesh(grp, new THREE.CylinderGeometry(0.5, 0.36, 0.7, 18), potMat, [0, 0.35, 0]);
  addMesh(grp, new THREE.CylinderGeometry(0.07, 0.11, 2.2, 8), trunkMat, [0, 1.8, 0], [0.04, 0, 0.05]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const frond = new THREE.Group();
    frond.position.set(0.05, 2.9, 0.05);
    frond.rotation.y = a;
    const leaf = addMesh(frond, new THREE.PlaneGeometry(1.4, 0.28), leafMat, [0.7, -0.15, 0], [Math.PI / 2, 0.32, 0]);
    leaf.material.side = THREE.DoubleSide;
    grp.add(frond);
  }
  return grp;
}

function bench(woodMat, metalMat, length) {
  const grp = new THREE.Group();
  addMesh(grp, new THREE.BoxGeometry(length, 0.12, 0.7), woodMat, [0, 0.42, 0]);
  addMesh(grp, new THREE.BoxGeometry(length, 0.5, 0.1), woodMat, [0, 0.72, -0.32], [-0.18, 0, 0]);
  for (const sx of [-1, 1]) addMesh(grp, new THREE.BoxGeometry(0.08, 0.4, 0.6), metalMat, [sx * (length / 2 - 0.15), 0.2, 0]);
  return grp;
}

// ---------- 1. Rooftop at Golden Hour ----------
function buildRooftop(M) {
  const grp = new THREE.Group();
  grp.name = "space-rooftop";
  const d = ROOFTOP.deck;

  // The deck sits on the pizzeria roof; you step up onto it from the back ramp side.
  const planks = new THREE.MeshStandardMaterial({
    map: woodTexture({ light: "#b98154", dark: "#6b4127", lines: 60, seed: 61, vertical: true, repeat: [6, 1] }),
    roughness: 0.55,
  });
  boxBetween(grp, planks, d.minX, d.maxX, d.y - 0.2, d.y, d.minZ, d.maxZ, false);

  const steel = new THREE.MeshStandardMaterial({ color: "#3a3134", metalness: 0.8, roughness: 0.35 });

  // Glass-and-steel railings (deck edges + ramp sides)
  const glass = glassMat("#f0d2b4", 0.18);
  const rail = new THREE.MeshStandardMaterial({ color: "#b8aca0", metalness: 0.9, roughness: 0.25 });
  const railRun = (x1, z1, x2, z2, y1, y2) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const L = Math.hypot(dx, dz);
    const g = new THREE.Group();
    g.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    g.rotation.y = -Math.atan2(dz, dx);
    const slope = Math.atan2(y2 - y1, L);
    g.rotation.z = slope;
    const Ls = Math.hypot(L, y2 - y1);
    addMesh(g, new THREE.PlaneGeometry(Ls, 0.9), glass, [0, 0.5, 0], [0, 0, 0], false);
    addMesh(g, new THREE.BoxGeometry(Ls, 0.06, 0.08), rail, [0, 1.0, 0], [0, 0, 0], false);
    grp.add(g);
  };
  const y = d.y;
  railRun(d.minX, d.minZ, d.maxX, d.minZ, y, y);
  railRun(d.minX, d.maxZ, d.maxX, d.maxZ, y, y);
  railRun(d.maxX, d.minZ, d.maxX, d.maxZ, y, y);

  // Edison string lights between four steel posts
  const posts = [
    [d.minX + 0.4, d.minZ + 0.4],
    [d.maxX - 0.4, d.minZ + 0.4],
    [d.maxX - 0.4, d.maxZ - 0.4],
    [d.minX + 0.4, d.maxZ - 0.4],
  ];
  const top = y + 3.4;
  for (const [px, pz] of posts) addMesh(grp, new THREE.CylinderGeometry(0.07, 0.09, 3.4, 10), steel, [px, y + 1.7, pz]);
  const v = (p) => new THREE.Vector3(p[0], top, p[1]);
  const strands = [
    [v(posts[0]), v(posts[2])],
    [v(posts[1]), v(posts[3])],
    [v(posts[0]), v(posts[1])],
    [v(posts[1]), v(posts[2])],
    [v(posts[2]), v(posts[3])],
    [v(posts[3]), v(posts[0])],
  ];
  addStrands(grp, strands, {
    geo: new THREE.SphereGeometry(0.09, 10, 8),
    colors: ["#ffcf8a", "#ffbe72", "#ffd9a2"],
    perStrand: 14,
    sag: 0.7,
  });

  // Low lounge benches, potted agave + palms
  const benchWood = new THREE.MeshStandardMaterial({ map: woodTexture({ light: "#a46a40", dark: "#5c351d", seed: 71 }), roughness: 0.6 });
  const b1 = bench(benchWood, steel, 3.2);
  b1.position.set(24.5, y, 27.4);
  b1.rotation.y = Math.PI;
  grp.add(b1);
  const b2 = bench(benchWood, steel, 3.2);
  b2.position.set(34.6, y, 20.5);
  b2.rotation.y = -Math.PI / 2;
  grp.add(b2);
  const b3 = bench(benchWood, steel, 2.6);
  b3.position.set(29, y, 16.2);
  grp.add(b3);

  const pot = new THREE.MeshStandardMaterial({ color: palette.terracotta, roughness: 0.75 });
  const agaveLeaf = new THREE.MeshStandardMaterial({ color: "#6f9a86", roughness: 0.6 });
  const palmLeaf = new THREE.MeshStandardMaterial({ color: "#5f7f52", roughness: 0.7 });
  const trunk = new THREE.MeshStandardMaterial({ color: "#6b4a34", roughness: 0.9 });
  for (const [px, pz] of [[21.2, 16.2], [21.2, 27.8], [32, 16.2]]) {
    const a = pottedAgave(M, pot, agaveLeaf);
    a.position.set(px, y, pz);
    grp.add(a);
  }
  for (const [px, pz] of [[35, 16.2], [30.8, 27.9]]) {
    const p = pottedPalm(pot, trunk, palmLeaf);
    p.position.set(px, y, pz);
    grp.add(p);
  }

  const guitar = buildStratStyleGuitar(1.5, { mount: "upright" });
  guitar.position.set(26.4, y, 19.2);
  guitar.rotation.y = 0.35;
  grp.add(guitar);
  const amp = buildComboAmp(1.5);
  amp.position.set(28.2, y, 18.6);
  amp.rotation.y = -0.2;
  grp.add(amp);

  // Origin monument: a small hovering coral cube over a soft glowing tile, no text.
  const [mx, mz] = ORIGIN_MONUMENT_DESIGN;
  const monument = new THREE.Group();
  monument.name = "origin-monument";
  monument.position.set(mx, y, mz);
  const tile = addMesh(monument, new THREE.BoxGeometry(1.5, 0.05, 1.5), new THREE.MeshStandardMaterial({
    color: "#f2b49a",
    emissive: new THREE.Color(palette.coral),
    emissiveIntensity: 0.7,
    roughness: 0.4,
  }), [0, 0.03, 0], [0, 0, 0], false);
  tile.name = "origin-tile";
  const cube = addMesh(monument, new THREE.BoxGeometry(0.62, 0.62, 0.62), new THREE.MeshStandardMaterial({
    color: palette.coral,
    emissive: new THREE.Color("#f29a7c"),
    emissiveIntensity: 0.55,
    roughness: 0.35,
  }), [0, 1.3, 0]);
  cube.name = "origin-cube";
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(palette.coral), transparent: true, opacity: 0.5, depthWrite: false }));
  halo.scale.set(2.6, 2.6, 1);
  halo.position.y = 1.3;
  monument.add(halo);
  grp.add(monument);

  const light = new THREE.PointLight("#ffb978", 40, 22, 1.6);
  light.position.set(28, y + 3.2, 22);
  grp.add(light);

  return { group: grp, monument, cube };
}

// ---------- 2. Cozy Pizzeria (replaces Noodle Bar Alley) ----------
function buildPizzeria() {
  const grp = new THREE.Group();
  grp.name = "space-pizzeria";
  const R = PIZZERIA.room;
  const cx = (R.minX + R.maxX) / 2;
  const cz = (R.minZ + R.maxZ) / 2;

  // Warm terracotta-wood floor
  const floorMat = new THREE.MeshStandardMaterial({
    map: woodTexture({ light: "#6c432b", dark: "#2c1810", lines: 65, seed: 84, repeat: [5, 4] }),
    roughness: 0.62,
  });
  addMesh(grp, new THREE.PlaneGeometry(R.maxX - R.minX, R.maxZ - R.minZ), floorMat, [cx, 0.025, cz], [-Math.PI / 2, 0, 0], false);

  const brick = new THREE.MeshStandardMaterial({ map: brickTexture({ base: "#7c3f2e", mortar: "#33211b", repeat: [4, 2], seed: 88 }), roughness: 0.86 });
  const darkWood = new THREE.MeshStandardMaterial({ map: woodTexture({ light: "#6a3d24", dark: "#2b160c", seed: 82 }), roughness: 0.6 });
  const warmWood = new THREE.MeshStandardMaterial({ map: woodTexture({ light: "#a06a42", dark: "#51311c", seed: 85 }), roughness: 0.52 });
  const leather = new THREE.MeshStandardMaterial({ color: "#6e2924", roughness: 0.68 });
  const stone = new THREE.MeshStandardMaterial({ color: "#c9b8a4", roughness: 0.42 });
  const steel = new THREE.MeshStandardMaterial({ color: "#b6afa7", metalness: 0.84, roughness: 0.3 });
  const cloth = new THREE.MeshStandardMaterial({ color: "#dfd0be", roughness: 0.88 });
  const crust = new THREE.MeshStandardMaterial({ color: "#d49752", roughness: 0.72 });
  const sauce = new THREE.MeshStandardMaterial({ color: "#a83824", roughness: 0.55 });
  const cheese = new THREE.MeshStandardMaterial({ color: "#ebd08b", roughness: 0.6 });
  const glass = glassMat("#f4dec4", 0.22);

  // Back wall wainscot behind the oven & prep area
  boxBetween(grp, darkWood, R.minX, R.maxX, 0, 1.3, R.maxZ - 0.12, R.maxZ, false);

  // Brick pizza oven: plinth, a brick front with a real arched mouth facing the counter, a
  // flat oven floor running out to a ledge at the mouth, a dark cavity with the fire burning
  // at the back, the dome behind and the chimney on top. Warm glow spills out of the mouth.
  const ov = PIZZERIA_FURNITURE.oven;
  const ox = (ov.minX + ov.maxX) / 2;
  const OVEN = PIZZA_OVEN;
  const faceZ1 = OVEN.faceZ + OVEN.faceD;
  boxBetween(grp, brick, ov.minX, ov.maxX, 0, OVEN.floorY - 0.05, OVEN.faceZ, ov.maxZ);
  const hearth = new THREE.MeshStandardMaterial({ color: "#5a4a40", roughness: 0.9 });
  boxBetween(grp, hearth, ox - 1.2, ox + 1.2, OVEN.floorY - 0.08, OVEN.floorY, ov.minZ, faceZ1 + 0.02);
  const mouth = new THREE.Shape();
  mouth.moveTo(-3, 0);
  mouth.lineTo(3, 0);
  mouth.lineTo(3, 1.55);
  mouth.lineTo(-3, 1.55);
  mouth.closePath();
  const arch = new THREE.Path();
  const mr = OVEN.mouthW / 2;
  arch.moveTo(-mr, 0);
  arch.lineTo(mr, 0);
  arch.lineTo(mr, OVEN.mouthH - mr);
  arch.absarc(0, OVEN.mouthH - mr, mr, 0, Math.PI, false);
  arch.lineTo(-mr, 0);
  mouth.holes.push(arch);
  const faceGeo = new THREE.ExtrudeGeometry(mouth, { depth: OVEN.faceD, bevelEnabled: false, curveSegments: 16 });
  addMesh(grp, faceGeo, brick, [ox, OVEN.floorY, OVEN.faceZ]);
  // Soot-dark cavity seen through the mouth (inside faces only), its flat floor and the fire.
  const sootMat = new THREE.MeshStandardMaterial({ color: "#140c0a", roughness: 1, side: THREE.BackSide });
  addMesh(grp, new THREE.BoxGeometry(2.6, 1.1, OVEN.backZ - faceZ1 + 0.4), sootMat, [ox, OVEN.floorY + 0.55, (faceZ1 + OVEN.backZ) / 2], [0, 0, 0], false);
  addMesh(grp, new THREE.PlaneGeometry(2.5, OVEN.backZ - faceZ1 + 0.3), new THREE.MeshStandardMaterial({ color: "#3a2a22", roughness: 0.95 }), [ox, OVEN.floorY + 0.005, (faceZ1 + OVEN.backZ) / 2], [-Math.PI / 2, 0, 0], false);
  const emberMat = glowMat("#ff7a2a", 1.1);
  const flameMat = glowMat("#ffb347", 1.4);
  for (const [fx, fz, lr] of [[-0.45, 0.1, 0.5], [0.4, 0.05, -0.4], [0, -0.1, 0.1]]) {
    addMesh(grp, new THREE.CylinderGeometry(0.08, 0.09, 0.7, 8), darkWood, [ox + fx, OVEN.floorY + 0.1, OVEN.backZ - 0.2 + fz], [Math.PI / 2, lr, 0], false);
  }
  addMesh(grp, new THREE.PlaneGeometry(1.4, 0.18), emberMat, [ox, OVEN.floorY + 0.12, OVEN.backZ - 0.05], [0, Math.PI, 0], false);
  const flames = [];
  for (const [fx, fh] of [[-0.35, 0.42], [0, 0.6], [0.32, 0.46]]) {
    const f = addMesh(grp, new THREE.ConeGeometry(0.16, fh, 8).translate(0, fh / 2, 0), flameMat, [ox + fx, OVEN.floorY + 0.12, OVEN.backZ - 0.15], [0, 0, 0], false);
    f.userData.baseH = fh;
    flames.push(f);
  }
  // Dome and chimney.
  const dome = addMesh(grp, new THREE.SphereGeometry(2.6, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), brick, [ox, OVEN.floorY - 0.05, 20.6]);
  dome.scale.set(1, 0.62, 0.54);
  addMesh(grp, new THREE.CylinderGeometry(0.42, 0.55, 2.4, 12), brick, [ox, 3.4, 21.0]);
  // Warm glow out of the mouth, and the light it throws on the working aisle.
  const ovenGlow = addMesh(grp, new THREE.PlaneGeometry(OVEN.mouthW + 0.6, OVEN.mouthH + 0.4), new THREE.MeshBasicMaterial({ map: glowTexture("#ff8b3d"), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), [ox, OVEN.floorY + OVEN.mouthH / 2, OVEN.faceZ - 0.04], [0, Math.PI, 0], false);
  ovenGlow.userData.noFade = true;
  const ovenLight = new THREE.PointLight("#ff8f42", 34, 16, 1.7);
  ovenLight.position.set(ox, OVEN.floorY + 0.5, OVEN.faceZ - 0.9);
  grp.add(ovenLight);
  ovenGlow.userData = { ...ovenGlow.userData, light: ovenLight, baseIntensity: 34, flames };

  // Front service counter with pie display case & pizza peels
  const ct = PIZZERIA_FURNITURE.counter;
  boxBetween(grp, darkWood, ct.minX, ct.maxX, 0, 1.05, ct.minZ, ct.maxZ);
  boxBetween(grp, stone, ct.minX - 0.12, ct.maxX + 0.12, 1.05, 1.16, ct.minZ - 0.12, ct.maxZ + 0.12, false);
  boxBetween(grp, steel, -27.2, -23.4, 1.16, 1.22, ct.minZ + 0.08, ct.maxZ - 0.08, false);
  boxBetween(grp, glass, -27.2, -23.4, 1.22, 1.85, ct.minZ + 0.08, ct.maxZ - 0.08, false);
  boxBetween(grp, steel, -27.2, -23.4, 1.85, 1.9, ct.minZ + 0.08, ct.maxZ - 0.08, false);
  for (const px of [-26.4, -25.3, -24.2]) {
    addMesh(grp, new THREE.CylinderGeometry(0.42, 0.44, 0.05, 16), crust, [px, 1.26, (ct.minZ + ct.maxZ) / 2], [0, 0, 0], false);
    addMesh(grp, new THREE.CylinderGeometry(0.36, 0.36, 0.02, 16), sauce, [px, 1.29, (ct.minZ + ct.maxZ) / 2], [0, 0, 0], false);
    addMesh(grp, new THREE.CylinderGeometry(0.33, 0.33, 0.015, 16), cheese, [px, 1.305, (ct.minZ + ct.maxZ) / 2], [0, 0, 0], false);
  }
  for (const [px, pz, rot] of [[-25.35, 19.0, 0.18], [-30.65, 19.0, -0.2]]) {
    const peel = new THREE.Group();
    peel.position.set(px, 0, pz);
    peel.rotation.set(-0.18, rot, 0);
    addMesh(peel, new THREE.CylinderGeometry(0.025, 0.028, 1.75, 8), warmWood, [0, 0.9, 0], [0, 0, 0], false);
    addMesh(peel, new THREE.BoxGeometry(0.46, 0.52, 0.03), warmWood, [0, 1.82, 0], [0, 0, 0], false);
    grp.add(peel);
  }

  // Prep table, firewood stack, potted palm, drinks fridge
  const pt = PIZZERIA_FURNITURE.prepTable;
  boxBetween(grp, steel, pt.minX, pt.maxX, 0, 0.96, pt.minZ, pt.maxZ);
  for (const dx of [-36.2, -35.0, -34.1]) addMesh(grp, new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12), cloth, [dx, 1.0, (pt.minZ + pt.maxZ) / 2], [0, 0, 0], false);
  const ws = PIZZERIA_FURNITURE.woodStack;
  boxBetween(grp, darkWood, ws.minX, ws.maxX, 0, 1.35, ws.minZ, ws.maxZ);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      addMesh(grp, new THREE.CylinderGeometry(0.11, 0.12, 0.75, 8), warmWood, [ws.minX + 0.3 + col * 0.43, 0.2 + row * 0.28, ws.minZ + 0.3], [Math.PI / 2, 0, 0], false);
    }
  }
  const fr = PIZZERIA_FURNITURE.fridge;
  boxBetween(grp, steel, fr.minX, fr.maxX, 0, fr.height, fr.minZ, fr.maxZ);
  addMesh(grp, new THREE.PlaneGeometry(fr.maxZ - fr.minZ - 0.3, 1.6), glowMat("#f0d8b8", 0.55), [fr.minX - 0.02, 1.2, (fr.minZ + fr.maxZ) / 2], [0, -Math.PI / 2, 0], false);
  const palm = pottedPalm(brick, darkWood, new THREE.MeshStandardMaterial({ color: '#3c6e42', roughness: 0.8 }));
  palm.position.set(-40.2, 0, 21.6);
  palm.scale.setScalar(0.95);
  grp.add(palm);

  // Cozy booths: two along each side wall (stopping short of the stairs) and two either
  // side of the door along the south wall. Each booth is bench / table / bench.
  const buildBoothRow = (boxB, axis, inward) => {
    const along = axis === "z" ? [boxB.minZ, boxB.maxZ] : [boxB.minX, boxB.maxX];
    const across = axis === "z" ? [boxB.minX, boxB.maxX] : [boxB.minZ, boxB.maxZ];
    const n = Math.floor((along[1] - along[0] + 0.05) / 3.45);
    const put = (mat, a0, a1, y0, y1, c0, c1, cast = true) => (axis === "z" ? boxBetween(grp, mat, c0, c1, y0, y1, a0, a1, cast) : boxBetween(grp, mat, a0, a1, y0, y1, c0, c1, cast));
    for (let i = 0; i < n; i++) {
      const b0 = along[0] + 0.4 + i * 3.45;
      const b1 = b0 + 3.1;
      const bm = (b0 + b1) / 2;
      put(darkWood, b0, b0 + 0.14, 0, 1.28, across[0], across[1]);
      put(darkWood, b1 - 0.14, b1, 0, 1.28, across[0], across[1]);
      put(leather, b0 + 0.16, b0 + 0.85, 0.05, 0.52, across[0] + 0.1, across[1] - 0.1);
      put(leather, b0 + 0.16, b0 + 0.36, 0.52, 1.16, across[0] + 0.1, across[1] - 0.1);
      put(leather, b1 - 0.85, b1 - 0.16, 0.05, 0.52, across[0] + 0.1, across[1] - 0.1);
      put(leather, b1 - 0.36, b1 - 0.16, 0.52, 1.16, across[0] + 0.1, across[1] - 0.1);
      put(warmWood, bm - 0.48, bm + 0.48, 0.74, 0.8, across[0] + 0.3, across[1] - 0.3, false);
      const cMid = (across[0] + across[1]) / 2;
      const lampC = inward > 0 ? across[0] + 0.45 : across[1] - 0.45;
      const at = (a, c) => (axis === "z" ? [c, 0, a] : [a, 0, c]);
      const [tx, , tz] = at(bm, cMid);
      addMesh(grp, new THREE.CylinderGeometry(0.06, 0.12, 0.74, 8), darkWood, [tx, 0.37, tz], [0, 0, 0], false);
      const [lx, , lz] = at(bm, lampC);
      addMesh(grp, new THREE.CylinderGeometry(0.12, 0.16, 0.2, 10), glowMat("#ffbd7a", 0.85), [lx, 0.94, lz], [0, 0, 0], false);
    }
  };
  buildBoothRow(PIZZERIA_FURNITURE.boothsWest, "z", 1);
  buildBoothRow(PIZZERIA_FURNITURE.boothsEast, "z", -1);
  buildBoothRow(PIZZERIA_FURNITURE.boothsSouthW, "x", 1);
  buildBoothRow(PIZZERIA_FURNITURE.boothsSouthE, "x", 1);

  // Brewery-style tap wall on the back wall east of the oven: a clean steel backsplash, two
  // rows of plain steel tap handles over a long drip tray, and a counter in front.
  const tc = PIZZERIA_FURNITURE.tapCounter;
  const ts = PIZZERIA_FURNITURE.tapSplash;
  boxBetween(grp, darkWood, tc.minX, tc.maxX, 0, tc.height - 0.06, tc.minZ, tc.maxZ);
  boxBetween(grp, stone, tc.minX - 0.05, tc.maxX + 0.05, tc.height - 0.06, tc.height, tc.minZ - 0.08, tc.maxZ);
  boxBetween(grp, steel, ts.minX, ts.maxX, 0, ts.height, ts.minZ, ts.maxZ);
  boxBetween(grp, darkWood, ts.minX - 0.05, ts.maxX + 0.05, ts.height - 0.08, ts.height, ts.minZ - 0.06, ts.maxZ);
  const tray = new THREE.MeshStandardMaterial({ color: "#8a847e", metalness: 0.9, roughness: 0.25 });
  boxBetween(grp, tray, tc.minX + 0.15, tc.maxX - 0.15, tc.height, tc.height + 0.03, tc.maxZ - 0.3, tc.maxZ - 0.02, false);
  const spacing = (tc.maxX - tc.minX - 0.4) / PIZZERIA_TAPS.perRow;
  const tapRows = [1.55, 2.05].slice(0, PIZZERIA_TAPS.rows);
  const shankGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.2, 8);
  shankGeo.rotateX(Math.PI / 2);
  const spoutGeo = new THREE.CylinderGeometry(0.02, 0.018, 0.1, 8);
  const handleGeo = new THREE.CylinderGeometry(0.022, 0.03, 0.24, 10);
  const handleMat = new THREE.MeshStandardMaterial({ color: "#c8c4c0", metalness: 0.95, roughness: 0.2 });
  const tapCount = PIZZERIA_TAPS.rows * PIZZERIA_TAPS.perRow;
  const shanks = new THREE.InstancedMesh(shankGeo, steel, tapCount);
  const spouts = new THREE.InstancedMesh(spoutGeo, steel, tapCount);
  const handles = new THREE.InstancedMesh(handleGeo, handleMat, tapCount);
  handles.name = "pizzeria-tap-handles";
  const tapM = new THREE.Matrix4();
  let ti = 0;
  for (const ty of tapRows) {
    for (let k = 0; k < PIZZERIA_TAPS.perRow; k++) {
      const tx = tc.minX + 0.2 + spacing * (k + 0.5);
      const tz = ts.minZ - 0.1;
      shanks.setMatrixAt(ti, tapM.makeTranslation(tx, ty, tz));
      spouts.setMatrixAt(ti, tapM.makeTranslation(tx, ty - 0.06, tz - 0.08));
      handles.setMatrixAt(ti, tapM.makeTranslation(tx, ty + 0.13, tz - 0.08));
      ti++;
    }
  }
  for (const inst of [shanks, spouts, handles]) {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = false;
    inst.receiveShadow = true;
    grp.add(inst);
  }

  // Four tables with chairs, two either side of the aisle from the door to the counter
  for (const tb of [PIZZERIA_FURNITURE.tableW1, PIZZERIA_FURNITURE.tableW2, PIZZERIA_FURNITURE.tableE1, PIZZERIA_FURNITURE.tableE2]) {
    const tx = (tb.minX + tb.maxX) / 2;
    const tz = (tb.minZ + tb.maxZ) / 2;
    addMesh(grp, new THREE.CylinderGeometry(0.68, 0.68, 0.06, 18), warmWood, [tx, 0.76, tz]);
    addMesh(grp, new THREE.CylinderGeometry(0.55, 0.55, 0.015, 16), cloth, [tx, 0.8, tz], [0, 0, 0], false);
    addMesh(grp, new THREE.CylinderGeometry(0.06, 0.16, 0.74, 10), darkWood, [tx, 0.37, tz]);
    addMesh(grp, new THREE.CylinderGeometry(0.08, 0.1, 0.15, 8), glowMat("#ffbe78", 0.9), [tx, 0.88, tz], [0, 0, 0], false);
    for (const [ox2, oz2] of [[-0.85, 0], [0.85, 0], [0, -0.85], [0, 0.85]]) {
      addMesh(grp, new THREE.BoxGeometry(0.42, 0.06, 0.42), darkWood, [tx + ox2, 0.46, tz + oz2], [0, 0, 0], false);
      addMesh(grp, new THREE.CylinderGeometry(0.03, 0.04, 0.46, 6), darkWood, [tx + ox2, 0.23, tz + oz2], [0, 0, 0], false);
    }
  }

  // Double-height warm overhead pendant lights hanging down into the atrium
  for (const [lx, lz] of [[-33.5, 10.5], [-22.5, 10.5], [-28, 13.5]]) {
    const l = new THREE.PointLight("#ffb36b", 22, 18, 1.6);
    l.position.set(lx, 6.2, lz);
    grp.add(l);
    addMesh(grp, new THREE.CylinderGeometry(0.02, 0.02, 3.6, 6), steel, [lx, 8.2, lz], [0, 0, 0], false);
    addMesh(grp, new THREE.ConeGeometry(0.36, 0.3, 12, 1, true), darkWood, [lx, 6.45, lz], [0, 0, 0], false);
    addMesh(grp, new THREE.SphereGeometry(0.12, 10, 8), glowMat("#ffcb88", 1.0), [lx, 6.28, lz], [0, 0, 0], false);
  }

  // Round 4 Phase 9: 4-sided walkable wraparound loft mezzanine (y = 4.1) + 2 staircases + railings + upstairs seating
  const L = PIZZERIA.loft;
  const ly = L.y;
  const lw = L.width;
  const railMat = new THREE.MeshStandardMaterial({ color: "#262328", metalness: 0.72, roughness: 0.36 });
  // 4 deck walkways forming a continuous loop around the open double-height atrium
  boxBetween(grp, darkWood, R.minX, R.minX + lw, ly - 0.22, ly, R.minZ, R.maxZ); // west loft
  boxBetween(grp, darkWood, R.maxX - lw, R.maxX, ly - 0.22, ly, R.minZ, R.maxZ); // east loft
  boxBetween(grp, darkWood, R.minX + lw, R.maxX - lw, ly - 0.22, ly, R.minZ, R.minZ + lw); // south loft
  boxBetween(grp, darkWood, R.minX + lw, R.maxX - lw, ly - 0.22, ly, R.maxZ - lw, R.maxZ); // north loft
  // Cantilevered steel corbel brackets supporting the loft above head height (y: 2.6..3.9)
  for (const [sx, sz] of [[R.minX + lw - 0.18, R.minZ + lw - 0.18], [R.maxX - lw + 0.18, R.minZ + lw - 0.18], [R.minX + lw - 0.18, R.maxZ - lw + 0.18], [R.maxX - lw + 0.18, R.maxZ - lw + 0.18]]) {
    addMesh(grp, new THREE.BoxGeometry(0.24, 1.2, 0.24), railMat, [sx, 3.3, sz], [0, 0, 0], false);
  }
  // Inner atrium guard railings along all 4 sides
  boxBetween(grp, railMat, R.minX + lw - 0.08, R.minX + lw, ly + 0.96, ly + 1.04, R.minZ + lw, R.maxZ - lw, false);
  boxBetween(grp, railMat, R.maxX - lw, R.maxX - lw + 0.08, ly + 0.96, ly + 1.04, R.minZ + lw, R.maxZ - lw, false);
  boxBetween(grp, railMat, R.minX + lw, R.maxX - lw, ly + 0.96, ly + 1.04, R.minZ + lw - 0.08, R.minZ + lw, false);
  boxBetween(grp, railMat, R.minX + lw, R.maxX - lw, ly + 0.96, ly + 1.04, R.maxZ - lw, R.maxZ - lw + 0.08, false);
  // Mid-rails + vertical posts
  boxBetween(grp, railMat, R.minX + lw - 0.06, R.minX + lw, ly + 0.48, ly + 0.54, R.minZ + lw, R.maxZ - lw, false);
  boxBetween(grp, railMat, R.maxX - lw, R.maxX - lw + 0.06, ly + 0.48, ly + 0.54, R.minZ + lw, R.maxZ - lw, false);
  boxBetween(grp, railMat, R.minX + lw, R.maxX - lw, ly + 0.48, ly + 0.54, R.minZ + lw - 0.06, R.minZ + lw, false);
  boxBetween(grp, railMat, R.minX + lw, R.maxX - lw, ly + 0.48, ly + 0.54, R.maxZ - lw, R.maxZ - lw + 0.06, false);
  for (let px = R.minX + lw; px <= R.maxX - lw + 0.01; px += 2.8) {
    addMesh(grp, new THREE.BoxGeometry(0.06, 1.0, 0.06), railMat, [px, ly + 0.5, R.minZ + lw - 0.04], [0, 0, 0], false);
    addMesh(grp, new THREE.BoxGeometry(0.06, 1.0, 0.06), railMat, [px, ly + 0.5, R.maxZ - lw + 0.04], [0, 0, 0], false);
  }
  for (let pz = R.minZ + lw; pz <= R.maxZ - lw + 0.01; pz += 2.4) {
    addMesh(grp, new THREE.BoxGeometry(0.06, 1.0, 0.06), railMat, [R.minX + lw - 0.04, ly + 0.5, pz], [0, 0, 0], false);
    addMesh(grp, new THREE.BoxGeometry(0.06, 1.0, 0.06), railMat, [R.maxX - lw + 0.04, ly + 0.5, pz], [0, 0, 0], false);
  }

  // Two walkable staircases (west & east walls) climbing to the loft
  const stairGroup = new THREE.Group();
  stairGroup.userData.nonSolid = true;
  for (const st of [L.westStair, L.eastStair]) {
    const steps = 14;
    const dz = (st.maxZ - st.minZ) / steps;
    const dy = ly / steps;
    for (let s = 0; s < steps; s++) {
      boxBetween(stairGroup, warmWood, st.minX, st.maxX, s * dy, (s + 1) * dy, st.minZ + s * dz, st.minZ + (s + 1) * dz + 0.04, false);
    }
    const stairLen = Math.hypot(st.maxZ - st.minZ, ly);
    const stairAng = Math.atan2(ly, st.maxZ - st.minZ);
    const railX = st === L.westStair ? st.maxX - 0.04 : st.minX + 0.04;
    addMesh(stairGroup, new THREE.BoxGeometry(0.06, 0.06, stairLen), railMat, [railX, ly / 2 + 0.85, (st.minZ + st.maxZ) / 2], [-stairAng, 0, 0], false);
  }
  grp.add(stairGroup);

  // Upstairs loft seating: compact cafe tables with warm lamps along south, west, and east balconies
  for (const [utx, utz] of [
    [-34, R.minZ + 1.3], [-28, R.minZ + 1.3], [-22, R.minZ + 1.3],
    [R.minX + 1.35, 10.5], [R.minX + 1.35, 13.8],
    [R.maxX - 1.35, 10.5], [R.maxX - 1.35, 13.8],
  ]) {
    addMesh(grp, new THREE.CylinderGeometry(0.46, 0.46, 0.05, 14), warmWood, [utx, ly + 0.74, utz], [0, 0, 0], false);
    addMesh(grp, new THREE.CylinderGeometry(0.05, 0.12, 0.72, 8), darkWood, [utx, ly + 0.36, utz], [0, 0, 0], false);
    addMesh(grp, new THREE.CylinderGeometry(0.06, 0.08, 0.14, 8), glowMat("#ffbe78", 0.9), [utx, ly + 0.84, utz], [0, 0, 0], false);
    addMesh(grp, new THREE.BoxGeometry(0.36, 0.05, 0.36), darkWood, [utx, ly + 0.45, utz + 0.62], [0, 0, 0], false);
  }

  // Instanced display-case stack of finished freshly-baked pizzas (grows each time a pie finishes)
  const MAX_STACK_PIES = 24;
  const pieGeo = new THREE.CylinderGeometry(0.4, 0.42, 0.055, 16);
  const bakedCrustMat = new THREE.MeshStandardMaterial({ color: "#d89242", roughness: 0.62 });
  const pieStackInst = new THREE.InstancedMesh(pieGeo, bakedCrustMat, MAX_STACK_PIES);
  pieStackInst.count = 0;
  pieStackInst.userData.noFade = true;
  pieStackInst.frustumCulled = false;
  grp.add(pieStackInst);
  const _pieMat = new THREE.Matrix4();
  let bakedCount = 0;
  const pushBakedPie = () => {
    const idx = Math.min(bakedCount, MAX_STACK_PIES - 1);
    const col = idx % 3;
    const tier = Math.floor(idx / 3);
    _pieMat.makeTranslation(-26.4 + col * 1.1, 1.38 + tier * 0.065, (ct.minZ + ct.maxZ) / 2);
    pieStackInst.setMatrixAt(idx, _pieMat);
    bakedCount = Math.min(bakedCount + 1, MAX_STACK_PIES);
    pieStackInst.count = bakedCount;
    pieStackInst.instanceMatrix.needsUpdate = true;
  };

  // Live animated pizza-on-peel (prep table -> oven -> bake -> stack in display case)
  const activePie = new THREE.Group();
  activePie.visible = false;
  addMesh(activePie, new THREE.CylinderGeometry(0.42, 0.44, 0.05, 16), crust, [0, 0.03, 0], [0, 0, 0], false);
  addMesh(activePie, new THREE.CylinderGeometry(0.36, 0.36, 0.02, 16), sauce, [0, 0.06, 0], [0, 0, 0], false);
  addMesh(activePie, new THREE.CylinderGeometry(0.33, 0.33, 0.015, 16), cheese, [0, 0.075, 0], [0, 0, 0], false);
  // Peel blade & handle
  addMesh(activePie, new THREE.BoxGeometry(0.55, 0.025, 0.58), warmWood, [0, 0, 0], [0, 0, 0], false);
  addMesh(activePie, new THREE.CylinderGeometry(0.025, 0.025, 1.3, 8), warmWood, [0, 0, -0.9], [Math.PI / 2, 0, 0], false);
  grp.add(activePie);

  const pizzeriaAnim = {
    active: false,
    t: 0,
    duration: 6.0,
    get count() { return bakedCount; },
    start(reducedMotion = false) {
      if (reducedMotion) {
        pushBakedPie();
        this.active = false;
        activePie.visible = false;
        return;
      }
      this.active = true;
      this.t = 0;
      activePie.visible = true;
    },
    skip() {
      if (!this.active) return;
      this.active = false;
      activePie.visible = false;
      pushBakedPie();
    },
    update(dt) {
      if (!this.active) return;
      this.t += dt;
      const p = Math.min(1, this.t / this.duration);
      const prepX = (pt.minX + pt.maxX) / 2, prepZ = (pt.minZ + pt.maxZ) / 2;
      const caseX = -25.3, caseZ = (ct.minZ + ct.maxZ) / 2;
      // The peel slides in and out level on the oven floor, through the middle of the mouth.
      const mouthY = OVEN.floorY + 0.06;
      const frontZ = OVEN.faceZ - 0.5;
      const lerp = (a, b, u) => a + (b - a) * u;
      const smooth = (u) => u * u * (3 - 2 * u);
      ovenLight.intensity = 34;
      if (p < 0.22) {
        // Prep table dough stretch & sauce
        const u = p / 0.22;
        activePie.position.set(prepX, 1.05 + Math.sin(u * Math.PI * 3) * 0.08, prepZ);
        activePie.rotation.set(0, u * Math.PI * 2, 0);
      } else if (p < 0.34) {
        // Carry out from the prep table, then across to just in front of the oven mouth
        const u = (p - 0.22) / 0.12;
        const a = smooth(Math.min(1, u * 2));
        const b = smooth(Math.max(0, u * 2 - 1));
        activePie.position.set(lerp(prepX, ox, b), lerp(1.05, mouthY, u) + Math.sin(u * Math.PI) * 0.3, lerp(prepZ, frontZ, a));
        activePie.rotation.set(0, 0, 0);
      } else if (p < 0.42) {
        // Slide in through the arched mouth onto the oven floor
        const u = smooth((p - 0.34) / 0.08);
        activePie.position.set(ox, mouthY, lerp(frontZ, OVEN.bakeZ, u));
      } else if (p < 0.72) {
        // Bake on the oven floor by the fire, turned once with the peel
        const u = (p - 0.42) / 0.3;
        activePie.position.set(ox, mouthY, OVEN.bakeZ);
        activePie.rotation.set(0, Math.sin(u * Math.PI) * 0.6, 0);
        ovenLight.intensity = 44 + Math.sin(u * Math.PI * 6) * 8;
      } else if (p < 0.8) {
        // Slide back out through the mouth
        const u = smooth((p - 0.72) / 0.08);
        activePie.position.set(ox, mouthY, lerp(OVEN.bakeZ, frontZ, u));
        activePie.rotation.set(0, 0, 0);
      } else if (p < 1) {
        // Carry to the display case on the counter
        const u = smooth((p - 0.8) / 0.2);
        activePie.position.set(lerp(ox, caseX, u), lerp(mouthY, 1.35, u) + Math.sin(u * Math.PI) * 0.3, lerp(frontZ, caseZ, u));
      } else {
        this.active = false;
        activePie.visible = false;
        pushBakedPie();
      }
    },
  };

  return { group: grp, ovenGlow, pizzeriaAnim };
}

// ---------- 3. Record Shop with Listening Booth ----------
// One geometry holding many album-sleeve quads, each showing a different atlas cell.
function sleeveQuads(items, atlasCols = 8, atlasRows = 4) {
  const pos = [];
  const uv = [];
  const idx = [];
  const tmp = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  items.forEach((it, i) => {
    e.set(it.rot[0], it.rot[1], it.rot[2]);
    q.setFromEuler(e);
    m.compose(new THREE.Vector3(...it.pos), q, new THREE.Vector3(1, 1, 1));
    const h = it.size / 2;
    const corners = [[-h, -h], [h, -h], [h, h], [-h, h]];
    const cell = it.cell % (atlasCols * atlasRows);
    const u0 = (cell % atlasCols) / atlasCols;
    const v0 = 1 - (Math.floor(cell / atlasCols) + 1) / atlasRows;
    const base = i * 4;
    corners.forEach(([cx, cy], k) => {
      tmp.set(cx, cy, 0).applyMatrix4(m);
      pos.push(tmp.x, tmp.y, tmp.z);
      uv.push(u0 + (k === 1 || k === 2 ? 1 / atlasCols : 0), v0 + (k >= 2 ? 1 / atlasRows : 0));
    });
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildRecordShop(M) {
  const grp = new THREE.Group();
  grp.name = "space-record-shop";
  const S = SHOP;

  const exterior = new THREE.MeshStandardMaterial({ map: brickTexture({ base: "#5c3a40", seed: 13, repeat: [6, 2] }), roughness: 0.85 });
  const plaster = new THREE.MeshStandardMaterial({ color: "#c9a88a", roughness: 0.9 });
  const floorMat = new THREE.MeshStandardMaterial({
    map: woodTexture({ light: "#a8703e", dark: "#5a361c", lines: 70, seed: 101, repeat: [3, 3] }),
    roughness: 0.42,
  });
  addMesh(grp, new THREE.PlaneGeometry(S.maxX - S.minX - 0.8, S.maxZ - S.minZ - 0.8), floorMat, [(S.minX + S.maxX) / 2, 0.02, (S.minZ + S.maxZ) / 2], [-Math.PI / 2, 0, 0], false);

  const H = S.height;
  boxBetween(grp, exterior, S.minX, S.maxX, 0, H, S.minZ, S.minZ + T);
  boxBetween(grp, exterior, S.minX, S.minX + T, 0, H, S.minZ, S.maxZ);
  boxBetween(grp, exterior, S.maxX - T, S.maxX, 0, H, S.minZ, S.maxZ);
  // Interior plaster skins
  addMesh(grp, new THREE.PlaneGeometry(S.maxX - S.minX - 2 * T, H), plaster, [(S.minX + S.maxX) / 2, H / 2, S.minZ + T + 0.01], [0, 0, 0], false);
  addMesh(grp, new THREE.PlaneGeometry(S.maxZ - S.minZ - 2 * T, H), plaster, [S.minX + T + 0.01, H / 2, (S.minZ + S.maxZ) / 2], [0, Math.PI / 2, 0], false);
  addMesh(grp, new THREE.PlaneGeometry(S.maxZ - S.minZ - 2 * T, H), plaster, [S.maxX - T - 0.01, H / 2, (S.minZ + S.maxZ) / 2], [0, -Math.PI / 2, 0], false);

  // Front: glass storefront windows either side of a wide open glowing entrance
  const frame = new THREE.MeshStandardMaterial({ color: "#2c2224", metalness: 0.6, roughness: 0.4 });
  const fz = S.maxZ - T / 2;
  for (const [x0, x1] of [[S.minX, S.doorMinX], [S.doorMaxX, S.maxX]]) {
    boxBetween(grp, exterior, x0, x1, 0, 0.7, S.maxZ - T, S.maxZ);
    addMesh(grp, new THREE.PlaneGeometry(x1 - x0 - 0.2, 3.2), glassMat("#f6dcbc", 0.2), [(x0 + x1) / 2, 2.3, fz], [0, 0, 0], false);
    boxBetween(grp, frame, x0, x1, 3.9, 4.05, S.maxZ - T, S.maxZ, false);
    for (const x of [x0 + 0.05, (x0 + x1) / 2, x1 - 0.05]) boxBetween(grp, frame, x - 0.06, x + 0.06, 0.7, 3.9, S.maxZ - T, S.maxZ, false);
  }
  boxBetween(grp, exterior, S.minX, S.maxX, 4.05, H, S.maxZ - T, S.maxZ);
  const threshold = glowMat(palette.apricot, 0.9);
  boxBetween(grp, threshold, S.doorMinX, S.doorMaxX, 3.9, 4.05, S.maxZ - T - 0.02, S.maxZ + 0.02, false);
  const awning = addMesh(grp, new THREE.PlaneGeometry(S.doorMaxX - S.doorMinX + 1.4, 1.4), new THREE.MeshStandardMaterial({ color: palette.seafoam, roughness: 0.85, side: THREE.DoubleSide }), [(S.doorMinX + S.doorMaxX) / 2, 4.3, S.maxZ + 0.6], [-1.05, 0, 0]);
  awning.castShadow = false;
  const doorGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(palette.apricot), transparent: true, opacity: 0.35, depthWrite: false }));
  doorGlow.scale.set(8, 5, 1);
  doorGlow.position.set((S.doorMinX + S.doorMaxX) / 2, 2, S.maxZ + 0.3);
  grp.add(doorGlow);

  // Roof (hidden while you're inside so the camera can look down into the shop)
  const roof = boxBetween(grp, new THREE.MeshStandardMaterial({ color: "#2e2426", roughness: 0.8 }), S.minX - 0.2, S.maxX + 0.2, H, H + 0.3, S.minZ - 0.2, S.maxZ + 0.2);
  roof.name = "record-shop-roof";

  // Wooden flip bins full of warm-toned sleeves
  const atlas = sleeveAtlasTexture();
  const sleeveMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.55, side: THREE.DoubleSide });
  const binWood = new THREE.MeshStandardMaterial({ map: woodTexture({ light: "#8e5a32", dark: "#4a2c16", seed: 111 }), roughness: 0.6 });
  const sleeves = [];
  let cell = 0;
  for (const bz of [-22.5, -26.5]) {
    boxBetween(grp, binWood, 21.6, 29.4, 0, 0.62, bz - 0.6, bz + 0.6);
    for (const side of [-1, 1]) boxBetween(grp, binWood, 21.6, 29.4, 0.62, 1.0, bz + side * 0.6 - 0.04, bz + side * 0.6 + 0.04, false);
    for (let x = 21.9; x < 29.2; x += 0.13) {
      sleeves.push({ pos: [x, 0.95, bz], rot: [0, Math.PI / 2, 0.25 + Math.sin(x * 7) * 0.05], size: 0.62, cell: cell++ * 7 });
    }
  }

  // Illuminated wall shelves with face-out sleeves
  const ledMat = glowMat(palette.apricot, 1.1);
  for (const [wx, facing] of [[S.minX + T + 0.25, Math.PI / 2], [S.maxX - T - 0.25, -Math.PI / 2]]) {
    for (let level = 0; level < 3; level++) {
      const sy = 1.6 + level * 1.05;
      const z0 = wx > 26 ? -27.6 : -24.4;
      const z1 = -18.6;
      boxBetween(grp, binWood, wx - 0.25, wx + 0.25, sy - 0.04, sy + 0.04, z0, z1, false);
      boxBetween(grp, ledMat, wx - 0.26, wx + 0.26, sy - 0.07, sy - 0.04, z0, z1, false);
      for (let z = z0 + 0.5; z < z1 - 0.3; z += 0.85) {
        sleeves.push({ pos: [wx + Math.sin(facing) * 0.1, sy + 0.42, z], rot: [-0.1, facing, 0], size: 0.72, cell: cell++ * 5 });
      }
    }
  }
  addMesh(grp, sleeveQuads(sleeves), sleeveMat, [0, 0, 0], [0, 0, 0], false);

  // Cash counter
  boxBetween(grp, binWood, 30.2, 33, 0, 1.05, -21.2, -19.9);

  // Glass-walled listening booth: turntable, warm lamp, headphones, stool
  const B = BOOTH;
  const bglass = glassMat("#e8d4c0", 0.16);
  addMesh(grp, new THREE.PlaneGeometry(B.maxZ - B.minZ, 3), bglass, [B.minX + 0.05, 1.5, (B.minZ + B.maxZ) / 2], [0, Math.PI / 2, 0], false);
  addMesh(grp, new THREE.PlaneGeometry(B.doorMinX - B.minX, 3), bglass, [(B.minX + B.doorMinX) / 2, 1.5, B.maxZ - 0.05], [0, 0, 0], false);
  addMesh(grp, new THREE.PlaneGeometry(B.maxX - B.doorMaxX, 3), bglass, [(B.doorMaxX + B.maxX) / 2, 1.5, B.maxZ - 0.05], [0, 0, 0], false);
  for (const [x, z] of [[B.minX, B.maxZ], [B.minX, B.minZ], [B.doorMinX, B.maxZ], [B.doorMaxX, B.maxZ], [B.maxX, B.maxZ]]) {
    boxBetween(grp, frame, x - 0.05, x + 0.05, 0, 3, z - 0.05, z + 0.05, false);
  }
  boxBetween(grp, frame, B.minX, B.maxX, 3, 3.1, B.minZ, B.maxZ, false);
  // Hi-fi console along the back wall with an open record shelf underneath
  boxBetween(grp, binWood, HIFI.minX, HIFI.maxX, 0, HIFI.height, HIFI.minZ, HIFI.maxZ);
  const cx = (HIFI.minX + HIFI.maxX) / 2;
  const cz = (HIFI.minZ + HIFI.maxZ) / 2;
  // Audiophile hi-fi turntable with spinning platter & articulated tonearm
  const tt = new THREE.Group();
  tt.name = "record-shop-turntable";
  tt.position.set(cx + 0.7, HIFI.height, cz);
  addMesh(tt, new THREE.BoxGeometry(0.96, 0.12, 0.74), binWood, [0, 0.06, 0]);
  const platter = new THREE.Group();
  platter.name = "record-shop-platter";
  platter.position.set(-0.08, 0.138, 0);
  addMesh(platter, new THREE.CylinderGeometry(0.3, 0.3, 0.028, 32), new THREE.MeshStandardMaterial({ color: "#121014", roughness: 0.26, metalness: 0.2 }), [0, 0, 0]);
  addMesh(platter, new THREE.CylinderGeometry(0.095, 0.095, 0.032, 24), new THREE.MeshStandardMaterial({ color: palette.terracotta, roughness: 0.4 }), [0, 0.002, 0]);
  tt.add(platter);
  const armPivot = new THREE.Group();
  armPivot.name = "record-shop-tonearm";
  armPivot.position.set(0.32, 0.17, -0.18);
  addMesh(armPivot, new THREE.CylinderGeometry(0.035, 0.04, 0.05, 12), M.chrome, [0, -0.01, 0]);
  addMesh(armPivot, new THREE.BoxGeometry(0.018, 0.018, 0.42), M.chrome, [0, 0.01, 0.18], [0, 0, 0]);
  tt.add(armPivot);
  grp.add(tt);

  // Tube integrated amplifier on the shelf beside the turntable (4 warm glowing vacuum tubes)
  const tubeAmp = new THREE.Group();
  tubeAmp.name = "record-shop-tube-amp";
  tubeAmp.position.set(cx - 0.6, HIFI.height, cz);
  addMesh(tubeAmp, new THREE.BoxGeometry(0.48, 0.14, 0.42), new THREE.MeshStandardMaterial({ color: "#1c1c22", roughness: 0.32, metalness: 0.72 }), [0, 0.07, 0]);
  const tubeGlow = new THREE.MeshStandardMaterial({ color: "#ffbf73", emissive: "#ff8c2e", emissiveIntensity: 1.9, roughness: 0.15, toneMapped: false });
  for (const tx of [-0.15, -0.05, 0.05, 0.15]) {
    addMesh(tubeAmp, new THREE.CylinderGeometry(0.022, 0.022, 0.11, 10), tubeGlow, [tx, 0.19, -0.06]);
  }
  grp.add(tubeAmp);

  // Two floor-standing audiophile speakers at the ends of the console
  const spkWood = new THREE.MeshStandardMaterial({ color: "#4e301b", roughness: 0.45 });
  const coneMat = new THREE.MeshStandardMaterial({ color: "#18181d", roughness: 0.55 });
  for (const [sx, yaw] of [[HIFI.minX - 0.3, 0.28], [HIFI.maxX + 0.3, -0.28]]) {
    const spk = new THREE.Group();
    spk.position.set(sx, 0, cz);
    spk.rotation.y = yaw;
    addMesh(spk, new THREE.BoxGeometry(0.46, 0.18, 0.44), M.blackMetal, [0, 0.09, 0]);
    addMesh(spk, new THREE.BoxGeometry(0.42, 1.32, 0.38), spkWood, [0, 0.84, 0]);
    addMesh(spk, new THREE.CylinderGeometry(0.13, 0.11, 0.04, 20), coneMat, [0, 0.72, 0.19], [Math.PI / 2, 0, 0]);
    addMesh(spk, new THREE.CylinderGeometry(0.08, 0.07, 0.04, 16), coneMat, [0, 1.05, 0.19], [Math.PI / 2, 0, 0]);
    addMesh(spk, new THREE.CylinderGeometry(0.04, 0.04, 0.03, 14), M.chrome, [0, 1.28, 0.19], [Math.PI / 2, 0, 0]);
    grp.add(spk);
  }

  // Acoustic-treated wood-slat panels along the back listening-room wall
  const slatMat = new THREE.MeshStandardMaterial({ color: "#704929", roughness: 0.6 });
  for (let x = B.minX + 0.35; x <= B.maxX - 0.35; x += 0.26) {
    boxBetween(grp, slatMat, x - 0.05, x + 0.05, 0.2, 2.85, B.minZ + 0.04, B.minZ + 0.11, false);
  }

  // Comfy mid-century listening chair in the west corner, angled at the speakers
  const chair = new THREE.Group();
  chair.position.set((BOOTH_CHAIR.minX + BOOTH_CHAIR.maxX) / 2, 0, (BOOTH_CHAIR.minZ + BOOTH_CHAIR.maxZ) / 2);
  chair.rotation.y = -0.5;
  addMesh(chair, new THREE.BoxGeometry(0.82, 0.16, 0.76), M.leather, [0, 0.44, 0]);
  addMesh(chair, new THREE.BoxGeometry(0.82, 0.7, 0.16), M.leather, [0, 0.82, 0.32], [-0.22, 0, 0]);
  for (const lx of [-0.32, 0.32]) for (const lz of [-0.28, 0.28]) {
    addMesh(chair, new THREE.CylinderGeometry(0.025, 0.02, 0.4, 8), binWood, [lx, 0.2, lz]);
  }
  grp.add(chair);
  const lampShade = new THREE.MeshStandardMaterial({ color: palette.apricot, emissive: new THREE.Color(palette.sunsetAmber), emissiveIntensity: 0.9, side: THREE.DoubleSide });
  addMesh(grp, new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8), M.blackMetal, [HIFI.minX + 0.25, HIFI.height + 0.35, HIFI.minZ + 0.25]);
  addMesh(grp, new THREE.ConeGeometry(0.24, 0.26, 18, 1, true), lampShade, [HIFI.minX + 0.25, HIFI.height + 0.75, HIFI.minZ + 0.25]);
  const boothLight = new THREE.PointLight("#ffb46e", 12, 8, 1.8);
  boothLight.position.set(cx, 1.9, cz + 1.2);
  grp.add(boothLight);
  const phones = new THREE.Group();
  phones.position.set(cx - 1.4, HIFI.height + 0.05, cz + 0.3);
  phones.rotation.set(-Math.PI / 2, 0, 0.6);
  addMesh(phones, new THREE.TorusGeometry(0.13, 0.015, 8, 20, Math.PI), M.blackMetal);
  for (const sx of [-1, 1]) addMesh(phones, new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), M.leather, [sx * 0.13, 0, 0], [0, 0, Math.PI / 2]);
  grp.add(phones);

  // Instruments on display inside
  const guitar = buildStratStyleGuitar(1.5, { mount: "upright" });
  guitar.position.set(20.3, 0, -29.6);
  guitar.rotation.y = Math.PI / 2;
  grp.add(guitar);
  const bass = buildPBassStyleBass(1.5, { mount: "upright" });
  bass.position.set(20.3, 0, -31.6);
  bass.rotation.y = Math.PI / 2;
  grp.add(bass);
  const amp = buildComboAmp(1.4);
  amp.name = "record-shop-combo-amp";
  amp.position.set(SHOP_AMP.x, 0, SHOP_AMP.z);
  amp.rotation.y = Math.PI / 2;
  grp.add(amp);

  for (const [lx, lz] of [[23, -21], [28, -28]]) {
    const l = new THREE.PointLight("#ffbe84", 22, 13, 1.7);
    l.position.set(lx, 4.2, lz);
    grp.add(l);
  }

  return { group: grp, roof };
}

// Every space's group (design coordinates) by slug, plus the animated / toggled parts.
export function buildSpaces() {
  const M = getInstrumentMaterials();
  const rooftop = buildRooftop(M);
  const pizzeria = buildPizzeria();
  const shop = buildRecordShop(M);
  const phase2 = buildPhase2Spaces();
  const added = buildNewSpaces(M);
  return {
    ...phase2,
    groups: { rooftop: rooftop.group, pizzeria: pizzeria.group, "record-shop": shop.group, ...phase2.groups, ...added.groups },
    roofs: { "record-shop": [shop.roof], ...phase2.roofs, ...added.roofs },
    originMonument: rooftop.monument,
    originCube: rooftop.cube,
    ovenGlow: pizzeria.ovenGlow,
    // Activity animations by space (no groups here, so interior LOD leaves the buildings alone).
    anims: { pizzeria: { pizzeriaAnim: pizzeria.pizzeriaAnim }, ...added.anims },
  };
}
