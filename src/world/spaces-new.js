import * as THREE from "three";
import { palette } from "../config.js";
import { woodTexture, concreteTexture, glowTexture, rng } from "./textures.js";
import { getInstrumentMaterials, buildDrumKit, buildElectricPiano } from "./instruments.js";
import { POOL_SITE, ROOFTOP_POOL_COLLIDERS, rooftopPoolGround, buildRooftopPool, GYM_ROOF_Y } from "./rooftopPool.js";
import { GREENBELT, RIVER_WALK } from "./cityLayout.js";
import { RIVER_WALK_COLLIDERS, GREENBELT_COLLIDERS, greenbeltGround, buildRiverWalk, buildGreenbelt } from "./waterway.js";

// Indoor spaces added from Phase 7 on, each designed straight in world coordinates (their
// config.js site is the identity). Every space is one entry in NEW_SPACES:
//
//   interior   roof-hide zone and place-view walls (design box)
//   ceiling    roof / ceiling height (y)
//   extents    footprint boxes kept clear of the generated skyline
//   colliders  solid boxes { minX, maxX, minZ, maxZ, height }: walls the builder draws itself
//              plus every piece of furniture or equipment
//   shell      optional shells.js spec: plain walls + doorway + a roof that hides inside
//   tower      optional shells.js tower spec: the floors above a ground-floor space
//   build(M)   meshes in design coordinates -> { group, roofs?: [objects that hide inside] }
//
// spaces.js and shells.js spread these tables into theirs, so a later space (library, juice
// bar, farmers market, vegetable garden) only needs a new entry here plus its config.js slot.

const aabb = (minX, maxX, minZ, maxZ, height) => ({ minX, maxX, minZ, maxZ, height });
const box = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });
const inset = (b, t) => box(b.minX + t, b.maxX - t, b.minZ + t, b.maxZ - t);

// ---------- Coffee shop: double-height ground floor of the corner tower ----------
/** Tower footprint = the reserved "coffee-shop" site; the café fills its ground floor. */
export const COFFEE = {
  minX: 55,
  maxX: 67,
  minZ: 7,
  maxZ: 22,
  wall: 0.5,
  height: 7.8,
  doorMinX: 61.6,
  doorMaxX: 64.6,
  doorHeight: 3.6,
  glassTop: 5.6,
  towerTop: 56.2,
};
const CI = inset(COFFEE, COFFEE.wall);

// Furniture footprints (each group of table + chairs or ledge + stools is one solid box).
const COFFEE_FURNITURE = {
  frontLedge: aabb(CI.minX, 60.5, CI.minZ, 9.0, 1.1),
  banquette: aabb(CI.minX, 58.0, 11.0, 15.4, 1.1),
  roundTable: aabb(60.0, 62.0, 12.0, 14.0, 1.0),
  fig: aabb(65.7, CI.maxX, CI.minZ, 8.3, 1.6),
  beanShelf: aabb(65.9, CI.maxX, 11.0, 15.5, 2.2),
  counter: aabb(58.5, 64.0, 17.6, 18.8, 1.2),
  backBar: aabb(CI.minX, CI.maxX, 20.8, CI.maxZ, 1.0),
};

/** Counter top height (stone slab) and where the pour-over set sits on it. */
const COUNTER_TOP_Y = 1.08;
export const POUR_OVER = { x: 61.3, z: 18.05, kettleRest: 0.42, y: COUNTER_TOP_Y };
export { COFFEE_FURNITURE };

function coffeeWalls() {
  const { minX, maxX, minZ, maxZ, wall: t, towerTop: h } = COFFEE;
  return [
    aabb(minX, COFFEE.doorMinX, minZ, minZ + t, h),
    aabb(COFFEE.doorMaxX, maxX, minZ, minZ + t, h),
    aabb(minX, minX + t, minZ, maxZ, h),
    aabb(maxX - t, maxX, minZ, maxZ, h),
    aabb(minX, maxX, maxZ - t, maxZ, h),
  ];
}

// ---------- Gym: brick warehouse in my space (top row, east); the rooftop pool sits on its roof ----------
export const GYM = {
  minX: 62,
  maxX: 84,
  minZ: 75,
  maxZ: 97,
  wall: 0.4,
  height: GYM_ROOF_Y,
  doorMinX: 71,
  doorMaxX: 75,
  doorHeight: 3.8,
};
const GI = inset(GYM, GYM.wall);

const GYM_EQUIPMENT = {
  squatRack: aabb(64.3, 66.7, GI.minZ, 77.0, 2.5),
  plateTree: aabb(68.6, 69.4, GI.minZ, 76.6, 1.3),
  secondRack: aabb(71.5, 73.9, GI.minZ, 77.0, 2.5),
  kettlebells: aabb(76.0, 79.4, GI.minZ, 76.2, 1.0),
  cableMachine: aabb(81.5, GI.maxX, 75.8, 78.0, 2.4),
  dumbbells: aabb(GI.minX, 63.4, 80.0, 86.0, 1.0),
  bench: aabb(65.4, 66.4, 82.0, 83.6, 1.1),
  rowerA: aabb(81.2, GI.maxX, 80.2, 80.9, 1.0),
  rowerB: aabb(81.2, GI.maxX, 82.9, 83.6, 1.0),
  heavyBag: aabb(82.0, GI.maxX, 85.6, 86.6, 2.2),
  plyoBox: aabb(77.6, 79.4, 85.4, 86.6, 0.9),
  sled: aabb(70.6, 72.0, 84.4, 85.6, 1.05),
  bikeA: aabb(77.5, 78.2, 89.2, 90.6, 1.4),
  bikeB: aabb(80.2, 80.9, 89.2, 90.6, 1.4),
  treadmills: aabb(65.2, 69.0, 94.0, GI.maxZ, 1.35),
  cooler: aabb(GI.minX, 63.2, 89.8, 90.6, 1.3),
};

// ---------- helpers ----------
function addMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], cast = false) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function boxBetween(parent, mat, minX, maxX, minY, maxY, minZ, maxZ, cast = false) {
  return addMesh(parent, new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), mat, [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2], [0, 0, 0], cast);
}

const std = (params) => new THREE.MeshStandardMaterial(params);
const glowMat = (color, intensity = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false });
const glassMat = (tint, opacity) =>
  new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.05, metalness: 0.1, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

function halo(parent, color, opacity, pos, sx, sy = sx) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(color), transparent: true, opacity, depthWrite: false }));
  s.position.set(pos[0], pos[1], pos[2]);
  s.scale.set(sx, sy, 1);
  parent.add(s);
  return s;
}

function canvasTexture(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  return t;
}

// Repeated props: one InstancedMesh per geometry + material pair.
function makeBatcher() {
  const groups = new Map();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  return {
    add(geo, mat, pos, rot = [0, 0, 0], scl = [1, 1, 1]) {
      const key = `${geo.uuid}|${mat.uuid}`;
      if (!groups.has(key)) groups.set(key, { geo, mat, list: [] });
      e.set(rot[0], rot[1], rot[2]);
      groups.get(key).list.push(new THREE.Matrix4().compose(v.set(...pos), q.setFromEuler(e), s.set(...scl)));
    },
    flush(parent, cast = false) {
      for (const { geo, mat, list } of groups.values()) {
        const inst = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((m, i) => inst.setMatrixAt(i, m));
        inst.instanceMatrix.needsUpdate = true;
        inst.castShadow = cast;
        inst.receiveShadow = true;
        inst.computeBoundingSphere();
        parent.add(inst);
      }
      groups.clear();
    },
  };
}

// Rotates a local offset [dx, dz] by yaw (three.js rotation.y) around [x, z].
const around = (x, z, yaw, dx, dz) => [x + dx * Math.cos(yaw) + dz * Math.sin(yaw), z - dx * Math.sin(yaw) + dz * Math.cos(yaw)];

// A café chair (seat, four legs, curved-ish back) facing yaw.
function chair(B, K, x, z, yaw, seatY = 0.46) {
  B.add(K.seatGeo, K.seatMat, [x, seatY, z], [0, yaw, 0]);
  for (const [dx, dz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) {
    const [lx, lz] = around(x, z, yaw, dx, dz);
    B.add(K.legGeo, K.legMat, [lx, seatY / 2, lz], [0, 0, 0], [1, seatY / 0.46, 1]);
  }
  const [bx, bz] = around(x, z, yaw, 0, -0.2);
  B.add(K.backGeo, K.seatMat, [bx, seatY + 0.36, bz], [0, yaw, 0]);
}

function stool(B, K, x, z, seatY) {
  B.add(K.stoolSeatGeo, K.seatMat, [x, seatY, z]);
  B.add(K.stoolPostGeo, K.legMat, [x, seatY / 2, z], [0, 0, 0], [1, seatY, 1]);
  B.add(K.stoolRingGeo, K.legMat, [x, seatY * 0.4, z], [Math.PI / 2, 0, 0]);
}

function roundTable(B, K, x, z, topY = 0.76, r = 0.42) {
  B.add(K.tableTopGeo, K.tableTopMat, [x, topY, z], [0, 0, 0], [r / 0.42, 1, r / 0.42]);
  B.add(K.stoolPostGeo, K.legMat, [x, topY / 2, z], [0, 0, 0], [1, topY, 1]);
  B.add(K.tableFootGeo, K.legMat, [x, 0.02, z]);
}

function cup(B, K, x, y, z) {
  B.add(K.cupGeo, K.cupMat, [x, y + 0.05, z]);
  B.add(K.saucerGeo, K.cupMat, [x, y + 0.006, z]);
}

// ---------- 1. Coffee shop ----------
function chalkTexture() {
  return canvasTexture(256, 160, (g, w, h) => {
    g.fillStyle = "#26302b";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(244,227,200,0.75)";
    g.lineWidth = 3;
    g.lineCap = "round";
    // Abstract chalk doodles only (a cup, a leaf, wavy rules), never lettering.
    g.beginPath();
    g.moveTo(40, 60);
    g.lineTo(46, 112);
    g.lineTo(84, 112);
    g.lineTo(90, 60);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.arc(94, 84, 10, -Math.PI / 2, Math.PI / 2);
    g.stroke();
    for (const x0 of [52, 64, 76]) {
      g.beginPath();
      g.moveTo(x0, 52);
      g.bezierCurveTo(x0 - 6, 42, x0 + 6, 34, x0, 24);
      g.stroke();
    }
    g.strokeStyle = "rgba(240,179,118,0.8)";
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      const y = 40 + i * 24;
      g.moveTo(124, y);
      for (let x = 124; x < 228; x += 8) g.lineTo(x, y + Math.sin(x * 0.2 + i) * 3);
      g.stroke();
    }
    g.beginPath();
    g.ellipse(180, 138, 24, 10, -0.3, 0, Math.PI * 2);
    g.stroke();
  });
}

function buildCoffeeShop(M) {
  const grp = new THREE.Group();
  grp.name = "space-coffee-shop";
  const C = COFFEE;
  const T = C.wall;
  const H = C.height;
  const B = makeBatcher();
  const r = rng(707);

  const limestone = std({ map: concreteTexture({ repeat: [2, 3], seed: 511 }), color: "#efe2cc", roughness: 0.85 });
  const bronze = std({ color: "#2b2422", metalness: 0.65, roughness: 0.38 });
  const plaster = std({ color: "#d8b892", roughness: 0.92 });
  const oak = std({ map: woodTexture({ light: "#b07a48", dark: "#5e3a1e", lines: 90, seed: 711, repeat: [5, 6] }), roughness: 0.5 });
  const walnut = std({ map: woodTexture({ light: "#6e4122", dark: "#2c160a", lines: 70, seed: 713 }), roughness: 0.45 });
  const stone = std({ color: "#e6dccb", roughness: 0.28, metalness: 0.05 });
  const glass = glassMat("#f4dcc0", 0.16);

  // Warm oak floor, plaster interior skins on the blind walls
  addMesh(grp, new THREE.PlaneGeometry(CI.maxX - CI.minX, CI.maxZ - CI.minZ), oak, [(CI.minX + CI.maxX) / 2, 0.02, (CI.minZ + CI.maxZ) / 2], [-Math.PI / 2, 0, 0]);
  boxBetween(grp, limestone, C.maxX - T, C.maxX, 0, H, C.minZ, C.maxZ, true);
  boxBetween(grp, limestone, C.minX, C.maxX, 0, H, C.maxZ - T, C.maxZ, true);
  addMesh(grp, new THREE.PlaneGeometry(CI.maxZ - CI.minZ, H), plaster, [CI.maxX - 0.01, H / 2, (CI.minZ + CI.maxZ) / 2], [0, -Math.PI / 2, 0]);
  addMesh(grp, new THREE.PlaneGeometry(CI.maxX - CI.minX, H), plaster, [(CI.minX + CI.maxX) / 2, H / 2, CI.maxZ - 0.01], [0, Math.PI, 0]);

  // Storefront on both street faces: limestone piers, sill and spandrel, tall bronze-framed
  // glass (you can see straight in), and a glazed doorway near the East avenue corner.
  const front = C.minZ;
  const west = C.minX;
  const pane = (x0, x1, z0, z1, alongX) => {
    const len = alongX ? x1 - x0 : z1 - z0;
    addMesh(grp, new THREE.PlaneGeometry(len, C.glassTop - 0.6), glass, [(x0 + x1) / 2, (C.glassTop + 0.6) / 2, (z0 + z1) / 2], [0, alongX ? 0 : Math.PI / 2, 0]);
    const n = Math.max(1, Math.round(len / 1.6));
    for (let i = 1; i < n; i++) {
      const a = (alongX ? x0 : z0) + (len * i) / n;
      if (alongX) boxBetween(grp, bronze, a - 0.04, a + 0.04, 0.6, C.glassTop, z0, z1);
      else boxBetween(grp, bronze, x0, x1, 0.6, C.glassTop, a - 0.04, a + 0.04);
    }
    for (const [y0, y1] of [[C.glassTop - 0.06, C.glassTop], [3.3, 3.36]]) boxBetween(grp, bronze, x0, x1, y0, y1, z0, z1);
  };
  // Front (East avenue) face
  for (const [x0, x1] of [[C.minX, C.minX + 0.6], [61.0, C.doorMinX], [C.doorMaxX, 65.2], [C.maxX - 0.6, C.maxX]]) boxBetween(grp, limestone, x0, x1, 0, H, front, front + T, true);
  for (const [x0, x1] of [[C.minX + 0.6, 61.0], [65.2, C.maxX - 0.6]]) {
    boxBetween(grp, limestone, x0, x1, 0, 0.6, front, front + T, true);
    pane(x0, x1, front, front + T, true);
  }
  boxBetween(grp, limestone, C.minX, C.maxX, C.glassTop, H, front, front + T, true);
  // Doorway: bronze frame, glass transom, warm threshold light
  boxBetween(grp, bronze, C.doorMinX, C.doorMinX + 0.1, 0, C.doorHeight, front - 0.02, front + T + 0.02);
  boxBetween(grp, bronze, C.doorMaxX - 0.1, C.doorMaxX, 0, C.doorHeight, front - 0.02, front + T + 0.02);
  boxBetween(grp, bronze, C.doorMinX, C.doorMaxX, C.doorHeight, C.doorHeight + 0.1, front - 0.02, front + T + 0.02);
  addMesh(grp, new THREE.PlaneGeometry(C.doorMaxX - C.doorMinX, C.glassTop - C.doorHeight - 0.1), glass, [(C.doorMinX + C.doorMaxX) / 2, (C.glassTop + C.doorHeight + 0.1) / 2, front + T / 2]);
  // Open glass door leaf swung back against the inside of the frame
  addMesh(grp, new THREE.PlaneGeometry(1.3, C.doorHeight - 0.1), glass, [C.doorMaxX - 0.12, C.doorHeight / 2, front + T + 0.66], [0, Math.PI / 2, 0]);
  boxBetween(grp, bronze, C.doorMaxX - 0.16, C.doorMaxX - 0.08, 0.05, C.doorHeight - 0.05, front + T + 1.28, front + T + 1.34);
  // West (East street) face
  for (const [z0, z1] of [[C.minZ, C.minZ + 0.6], [14.2, 14.8], [C.maxZ - 0.6, C.maxZ]]) boxBetween(grp, limestone, west, west + T, 0, H, z0, z1, true);
  for (const [z0, z1] of [[C.minZ + 0.6, 14.2], [14.8, C.maxZ - 0.6]]) {
    boxBetween(grp, limestone, west, west + T, 0, 0.6, z0, z1, true);
    pane(west, west + T, z0, z1, false);
  }
  boxBetween(grp, limestone, west, west + T, C.glassTop, H, C.minZ, C.maxZ, true);
  // Bronze canopy over the doorway (above head height) and a warm glow from the windows
  boxBetween(grp, bronze, C.doorMinX - 0.6, C.doorMaxX + 0.6, 3.9, 4.02, front - 1.1, front);
  boxBetween(grp, glowMat("#ffd2a0", 1.1), C.doorMinX - 0.4, C.doorMaxX + 0.4, 3.88, 3.9, front - 1.0, front - 0.1);
  halo(grp, palette.apricot, 0.3, [(C.doorMinX + C.doorMaxX) / 2, 2, front - 0.3], 7, 4);
  for (const x of [58.3, 65.8]) halo(grp, "#ffc890", 0.16, [x, 2.8, front - 0.2], 6, 4.4);
  for (const z of [10.9, 18.1]) halo(grp, "#ffc890", 0.16, [west - 0.2, 2.8, z], 6, 4.4);

  // Warm window light: soft lit valance inside each window head
  const valance = glowMat("#ffcf96", 0.9);
  boxBetween(grp, valance, C.minX + 0.6, C.maxX - 0.6, C.glassTop - 0.2, C.glassTop - 0.12, front + T, front + T + 0.06);
  boxBetween(grp, valance, west + T, west + T + 0.06, C.glassTop - 0.2, C.glassTop - 0.12, C.minZ + 0.6, C.maxZ - 0.6);

  const K = {
    seatGeo: new THREE.BoxGeometry(0.42, 0.05, 0.42),
    backGeo: new THREE.BoxGeometry(0.4, 0.34, 0.04),
    legGeo: new THREE.CylinderGeometry(0.018, 0.018, 0.46, 6),
    stoolSeatGeo: new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16),
    stoolPostGeo: new THREE.CylinderGeometry(0.025, 0.025, 1, 8),
    stoolRingGeo: new THREE.TorusGeometry(0.15, 0.012, 6, 16),
    tableTopGeo: new THREE.CylinderGeometry(0.42, 0.42, 0.04, 24),
    tableFootGeo: new THREE.CylinderGeometry(0.22, 0.24, 0.04, 16),
    cupGeo: new THREE.CylinderGeometry(0.045, 0.035, 0.09, 12),
    saucerGeo: new THREE.CylinderGeometry(0.07, 0.07, 0.012, 14),
    seatMat: walnut,
    legMat: bronze,
    tableTopMat: stone,
    cupMat: std({ color: palette.cream, roughness: 0.35 }),
  };

  // Front window ledge with stools
  const L = COFFEE_FURNITURE.frontLedge;
  boxBetween(grp, walnut, L.minX, L.maxX, 1.0, 1.06, L.minZ, L.minZ + 0.45, true);
  for (const x of [56.4, 59.6]) boxBetween(grp, bronze, x - 0.03, x + 0.03, 0, 1.0, L.minZ + 0.2, L.minZ + 0.26);
  for (const x of [56.4, 57.6, 58.8, 60.0]) {
    stool(B, K, x, L.minZ + 0.95, 0.76);
    if (r() < 0.6) cup(B, K, x + 0.12, 1.06, L.minZ + 0.25);
  }

  // Leather banquette along the west window with two small tables and chairs
  const Q = COFFEE_FURNITURE.banquette;
  const leather = std({ color: "#7a3a2a", roughness: 0.55 });
  boxBetween(grp, walnut, Q.minX, Q.minX + 0.75, 0, 0.42, Q.minZ, Q.maxZ, true);
  boxBetween(grp, leather, Q.minX, Q.minX + 0.75, 0.42, 0.52, Q.minZ + 0.05, Q.maxZ - 0.05);
  boxBetween(grp, leather, Q.minX, Q.minX + 0.18, 0.52, 1.1, Q.minZ + 0.05, Q.maxZ - 0.05);
  for (const z of [12.1, 14.3]) {
    roundTable(B, K, 57.0, z, 0.74, 0.34);
    chair(B, K, 57.65, z, -Math.PI / 2);
    cup(B, K, 56.9, 0.76, z + 0.1);
  }

  // Round table with three chairs
  const RT = COFFEE_FURNITURE.roundTable;
  const [tx, tz] = [(RT.minX + RT.maxX) / 2, (RT.minZ + RT.maxZ) / 2];
  roundTable(B, K, tx, tz, 0.76, 0.45);
  for (const a of [0.4, 2.5, 4.4]) chair(B, K, tx + Math.sin(a) * 0.72, tz + Math.cos(a) * 0.72, a + Math.PI);
  cup(B, K, tx - 0.15, 0.78, tz + 0.1);
  cup(B, K, tx + 0.18, 0.78, tz - 0.12);

  // Fiddle-leaf fig in the front corner
  const F = COFFEE_FURNITURE.fig;
  const [fx, fz] = [(F.minX + F.maxX) / 2, (F.minZ + F.maxZ) / 2];
  addMesh(grp, new THREE.CylinderGeometry(0.36, 0.28, 0.55, 16), std({ color: palette.terracotta, roughness: 0.75 }), [fx, 0.28, fz]);
  addMesh(grp, new THREE.CylinderGeometry(0.03, 0.05, 1.3, 6), std({ color: "#5a3e2a", roughness: 0.9 }), [fx, 1.1, fz]);
  const leafGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const leafMat = std({ color: "#4f7a4a", roughness: 0.6 });
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const y = 0.95 + (i / 14) * 0.85;
    B.add(leafGeo, leafMat, [fx + Math.cos(a) * 0.25, y, fz + Math.sin(a) * 0.22], [0.3, a, 0], [1, 0.35, 1.5]);
  }

  // Bean-bag shelf on the east wall
  const S = COFFEE_FURNITURE.beanShelf;
  boxBetween(grp, walnut, S.minX, S.maxX, 0, S.height, S.minZ, S.minZ + 0.06, true);
  boxBetween(grp, walnut, S.minX, S.maxX, 0, S.height, S.maxZ - 0.06, S.maxZ, true);
  const bagGeo = new THREE.BoxGeometry(0.22, 0.32, 0.16);
  const bagMats = ["#b98a5a", "#8a5a3a", "#d4b48a", palette.seafoam].map((c) => std({ color: c, roughness: 0.85 }));
  for (const y of [0.25, 0.85, 1.45, 2.05]) {
    boxBetween(grp, walnut, S.minX, S.maxX, y - 0.04, y, S.minZ, S.maxZ);
    if (y > 2) continue;
    for (let z = S.minZ + 0.35; z < S.maxZ - 0.2; z += 0.3) B.add(bagGeo, bagMats[Math.floor(r() * bagMats.length)], [S.minX + 0.3, y + 0.16, z], [0, (r() - 0.5) * 0.3, 0]);
  }

  // Counter: walnut slat front, pale stone top, espresso machine, grinder, pastry case
  const CT = COFFEE_FURNITURE.counter;
  boxBetween(grp, walnut, CT.minX, CT.maxX, 0, 1.02, CT.minZ, CT.maxZ, true);
  boxBetween(grp, stone, CT.minX - 0.05, CT.maxX + 0.05, 1.02, 1.08, CT.minZ - 0.06, CT.maxZ + 0.02);
  const slat = new THREE.BoxGeometry(0.05, 0.9, 0.03);
  for (let x = CT.minX + 0.15; x < CT.maxX - 0.1; x += 0.18) B.add(slat, bronze, [x, 0.5, CT.minZ - 0.015]);
  boxBetween(grp, glowMat("#ffc890", 0.7), CT.minX, CT.maxX, 0.06, 0.09, CT.minZ - 0.04, CT.minZ - 0.01);
  // Espresso machine (two group heads, steam wands, cups warming on top)
  const em = new THREE.Group();
  em.position.set(62.4, 1.08, 18.35);
  addMesh(em, new THREE.BoxGeometry(1.1, 0.5, 0.5), M.chrome, [0, 0.25, 0], [0, 0, 0], true);
  addMesh(em, new THREE.BoxGeometry(1.12, 0.06, 0.52), std({ color: palette.terracotta, roughness: 0.35, metalness: 0.4 }), [0, 0.47, 0]);
  addMesh(em, new THREE.BoxGeometry(1.0, 0.04, 0.3), M.blackMetal, [0, 0.03, -0.18]);
  for (const sx of [-0.28, 0.28]) {
    addMesh(em, new THREE.CylinderGeometry(0.06, 0.06, 0.1, 12), M.chrome, [sx, 0.2, -0.29]);
    addMesh(em, new THREE.BoxGeometry(0.05, 0.03, 0.18), M.blackPlastic, [sx, 0.15, -0.38]);
    addMesh(em, new THREE.CylinderGeometry(0.008, 0.008, 0.28, 6), M.chrome, [sx * 1.8, 0.2, -0.27], [0.25, 0, sx > 0 ? -0.2 : 0.2]);
  }
  for (const k of [-1, 0, 1]) addMesh(em, new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12), M.brushedAlum, [k * 0.15, 0.4, -0.255], [Math.PI / 2, 0, 0]);
  grp.add(em);
  for (let i = 0; i < 6; i++) cup(B, K, 62.0 + (i % 3) * 0.16, 1.58 + Math.floor(i / 3) * 0.1, 18.3 + Math.floor(i / 3) * 0.12);
  // Grinder
  addMesh(grp, new THREE.CylinderGeometry(0.12, 0.14, 0.42, 14), M.blackMetal, [63.5, 1.29, 18.4]);
  addMesh(grp, new THREE.ConeGeometry(0.14, 0.26, 14, 1, true), glassMat("#7a4a2a", 0.55), [63.5, 1.63, 18.4], [Math.PI, 0, 0]);
  // Glass pastry case with a warm strip light and pastries
  const P = { minX: 59.0, maxX: 60.8, minZ: 17.7, maxZ: 18.3 };
  const caseGlass = glassMat("#f6e4cc", 0.2);
  addMesh(grp, new THREE.PlaneGeometry(P.maxX - P.minX, 0.45), caseGlass, [(P.minX + P.maxX) / 2, 1.31, P.minZ]);
  addMesh(grp, new THREE.PlaneGeometry(P.maxX - P.minX, P.maxZ - P.minZ), caseGlass, [(P.minX + P.maxX) / 2, 1.53, (P.minZ + P.maxZ) / 2], [-Math.PI / 2, 0, 0]);
  for (const x of [P.minX, P.maxX]) addMesh(grp, new THREE.PlaneGeometry(P.maxZ - P.minZ, 0.45), caseGlass, [x, 1.31, (P.minZ + P.maxZ) / 2], [0, Math.PI / 2, 0]);
  boxBetween(grp, glowMat("#ffd6a0", 1.1), P.minX + 0.05, P.maxX - 0.05, 1.5, 1.52, P.maxZ - 0.08, P.maxZ - 0.04);
  boxBetween(grp, stone, P.minX, P.maxX, 1.27, 1.29, P.minZ, P.maxZ);
  const pastryGeo = new THREE.SphereGeometry(0.07, 10, 8);
  const pastryMats = ["#c98a4a", "#e0b070", "#8a4e2a", "#f0d090"].map((c) => std({ color: c, roughness: 0.6 }));
  for (let i = 0; i < 10; i++) {
    const y = i < 5 ? 1.12 : 1.34;
    B.add(pastryGeo, pastryMats[i % 4], [P.minX + 0.2 + (i % 5) * 0.35, y, 18.0], [0, i, 0], [1.3, 0.6, 1]);
  }

  // Back bar: cabinet, open shelves with jars and cups, a chalkboard of abstract doodles
  const BB = COFFEE_FURNITURE.backBar;
  boxBetween(grp, walnut, BB.minX, BB.maxX, 0, 0.92, BB.minZ, BB.maxZ, true);
  boxBetween(grp, stone, BB.minX, BB.maxX, 0.92, 0.98, BB.minZ - 0.04, BB.maxZ);
  const tile = std({
    map: canvasTexture(128, 64, (g, w, h) => {
      g.fillStyle = "#cdbca2";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#efe6d6";
      for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -16 : 0; x < w; x += 32) g.fillRect(x + 1, y + 1, 30, 14);
    }, [10, 5]),
    roughness: 0.4,
  });
  addMesh(grp, new THREE.PlaneGeometry(CI.maxX - CI.minX, 1.6), tile, [(CI.minX + CI.maxX) / 2, 1.78, CI.maxZ - 0.02], [0, Math.PI, 0]);
  const jarGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.22, 12);
  const jarMat = glassMat("#c9905a", 0.6);
  for (const y of [2.8, 3.5]) {
    boxBetween(grp, walnut, CI.minX + 0.6, 61.0, y - 0.05, y, CI.maxZ - 0.35, CI.maxZ);
    for (let x = CI.minX + 0.8; x < 60.8; x += 0.3) {
      if (r() < 0.45) B.add(jarGeo, jarMat, [x, y + 0.11, CI.maxZ - 0.18]);
      else cup(B, K, x, y, CI.maxZ - 0.18);
    }
  }
  addMesh(grp, new THREE.PlaneGeometry(2.6, 1.6), std({ map: chalkTexture(), roughness: 0.95 }), [63.6, 3.4, CI.maxZ - 0.03], [0, Math.PI, 0]);
  boxBetween(grp, walnut, 62.25, 64.95, 2.56, 2.62, CI.maxZ - 0.08, CI.maxZ - 0.02);
  boxBetween(grp, walnut, 62.25, 64.95, 4.18, 4.24, CI.maxZ - 0.08, CI.maxZ - 0.02);

  // Pendant lamps over the counter on a steel rail (part of the space, so they stay while
  // the tower above hides)
  boxBetween(grp, bronze, CI.minX, CI.maxX, 6.9, 6.98, 18.17, 18.23);
  const cord = new THREE.CylinderGeometry(0.01, 0.01, 1, 6);
  const shade = new THREE.SphereGeometry(0.28, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const shadeMat = std({ color: "#c8883a", metalness: 0.7, roughness: 0.32, side: THREE.DoubleSide });
  const bulb = new THREE.SphereGeometry(0.09, 10, 8);
  const bulbMat = glowMat("#ffd49a", 1.6);
  for (const x of [59.6, 61.4, 63.2]) {
    B.add(cord, M.blackMetal, [x, 5.15, 18.2], [0, 0, 0], [1, 3.5, 1]);
    B.add(shade, shadeMat, [x, 3.42, 18.2]);
    B.add(bulb, bulbMat, [x, 3.42, 18.2]);
    halo(grp, palette.sunsetAmber, 0.32, [x, 3.2, 18.2], 1.7);
  }

  const light = new THREE.PointLight("#ffbd7e", 30, 18, 1.6);
  light.position.set(61, 5.2, 14.5);
  grp.add(light);

  // Round 4 Phase 10: Chemex-style glass pour-over station on the counter (spiral pour, bloom, drip, fill, steam)
  // Seated on the counter top beside the espresso machine (between it and the pastry case);
  // turned so the kettle rests behind the carafe and pours toward the front.
  const chemex = new THREE.Group();
  chemex.name = "pour-over";
  chemex.userData.nonSolid = true;
  chemex.position.set(POUR_OVER.x, POUR_OVER.y, POUR_OVER.z);
  chemex.rotation.y = -Math.PI / 2;
  const carafeGlass = glassMat("#eef5f8", 0.28);
  const coffeeLiquidMat = std({ color: "#3b1e0e", roughness: 0.2 });
  const kettleMat = std({ color: "#232024", metalness: 0.78, roughness: 0.3 });
  const steamMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.0, depthWrite: false });
  addMesh(chemex, new THREE.CylinderGeometry(0.11, 0.2, 0.24, 16), carafeGlass, [0, 0.12, 0]);
  addMesh(chemex, new THREE.CylinderGeometry(0.22, 0.1, 0.2, 16), carafeGlass, [0, 0.32, 0]);
  addMesh(chemex, new THREE.CylinderGeometry(0.12, 0.12, 0.08, 14), walnut, [0, 0.23, 0]);
  const coffeeFill = addMesh(chemex, new THREE.CylinderGeometry(0.14, 0.17, 0.14, 14), coffeeLiquidMat, [0, 0.08, 0]);
  coffeeFill.scale.y = 0.2;
  const kettle = new THREE.Group();
  kettle.position.set(POUR_OVER.kettleRest, 0, 0);
  addMesh(kettle, new THREE.CylinderGeometry(0.12, 0.15, 0.2, 14), kettleMat, [0, 0.1, 0]);
  addMesh(kettle, new THREE.CylinderGeometry(0.018, 0.022, 0.22, 8), kettleMat, [-0.14, 0.15, 0], [0, 0, 0.75]);
  chemex.add(kettle);
  const stream = addMesh(chemex, new THREE.CylinderGeometry(0.01, 0.012, 0.22, 8), coffeeLiquidMat, [0, 0.48, 0]);
  stream.visible = false;
  const steam = addMesh(chemex, new THREE.SphereGeometry(0.11, 10, 8), steamMat, [0, 0.48, 0]);
  grp.add(chemex);

  const coffeeAnim = {
    active: false,
    t: 0,
    duration: 7.5,
    start(reducedMotion = false) {
      if (reducedMotion) {
        this.active = false;
        coffeeFill.scale.y = 1.0;
        stream.visible = false;
        steamMat.opacity = 0.28;
        kettle.position.set(POUR_OVER.kettleRest, 0, 0);
        kettle.rotation.set(0, 0, 0);
        return;
      }
      this.active = true;
      this.t = 0;
      coffeeFill.scale.y = 0.15;
    },
    skip() { if (this.active) this.start(true); },
    update(dt) {
      if (!this.active) return;
      this.t += dt;
      const p = Math.min(1, this.t / this.duration);
      if (p < 0.08) {
        // Lift the kettle off the counter up over the dripper
        const u = p / 0.08;
        kettle.position.set(POUR_OVER.kettleRest + (0.22 - POUR_OVER.kettleRest) * u, 0.46 * u, 0);
        kettle.rotation.set(0, 0, 0.45 * u);
        stream.visible = false;
      } else if (p < 0.72) {
        const ang = p * Math.PI * 10;
        const rad = 0.055 * (1 - Math.abs(p - 0.36));
        kettle.position.set(0.22 + Math.cos(ang) * rad, 0.46, Math.sin(ang) * rad);
        kettle.rotation.set(0, 0, 0.45);
        stream.visible = true;
        stream.position.set(Math.cos(ang) * rad * 0.5, 0.46, Math.sin(ang) * rad * 0.5);
        coffeeFill.scale.y = 0.15 + (p / 0.72) * 0.75;
        steamMat.opacity = 0.16 + p * 0.2;
        steam.position.y = 0.46 + ((this.t * 0.35) % 0.35);
      } else if (p < 1) {
        const u = (p - 0.72) / 0.28;
        kettle.position.set(0.22 + u * (POUR_OVER.kettleRest - 0.22), 0.46 * (1 - u), 0);
        kettle.rotation.set(0, 0, 0.45 * (1 - u));
        stream.visible = false;
        coffeeFill.scale.y = 0.9 + u * 0.1;
        steamMat.opacity = 0.35 * (1 - u * 0.4);
        steam.position.y = 0.48 + ((this.t * 0.35) % 0.35);
      } else {
        this.active = false;
        stream.visible = false;
        kettle.position.set(POUR_OVER.kettleRest, 0, 0);
        kettle.rotation.set(0, 0, 0);
        coffeeFill.scale.y = 1.0;
        steamMat.opacity = 0.22;
      }
    },
  };

  B.flush(grp);
  return { group: grp, coffeeAnim };
}

// ---------- 2. Gym ----------
function rubberTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = "#26211f";
    g.fillRect(0, 0, w, h);
    const r = rng(919);
    const flecks = ["#4a4240", "#5a3a32", "#3a4a46", "#6a5a50"];
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = flecks[i % flecks.length];
      g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(0, 0, w, 2);
    g.fillRect(0, 0, 2, h);
  }, [11, 8]);
}

function buildGym(M) {
  const grp = new THREE.Group();
  grp.name = "space-gym";
  const G = GYM;
  const B = makeBatcher();
  const r = rng(808);
  const E = GYM_EQUIPMENT;

  const steel = std({ color: "#2a2628", metalness: 0.75, roughness: 0.38 });
  const red = std({ color: "#a4442e", metalness: 0.4, roughness: 0.45 });
  const pad = std({ color: "#1e1a1c", roughness: 0.62 });
  const plateMat = std({ color: "#1a1718", roughness: 0.55, metalness: 0.2 });
  const plateRims = [palette.terracotta, palette.seafoam, palette.apricot, palette.cream].map((c) => std({ color: c, roughness: 0.5 }));

  // Rubber flooring, a timber lifting platform under the rack, painted wall band
  addMesh(grp, new THREE.PlaneGeometry(GI.maxX - GI.minX, GI.maxZ - GI.minZ), std({ map: rubberTexture(), roughness: 0.92 }), [(GI.minX + GI.maxX) / 2, 0.015, (GI.minZ + GI.maxZ) / 2], [-Math.PI / 2, 0, 0]);
  const platform = std({ map: woodTexture({ light: "#b08458", dark: "#6a4a2c", lines: 50, seed: 811, vertical: true }), roughness: 0.6 });
  boxBetween(grp, pad, 63.9, 67.1, 0, 0.04, GI.minZ, 78.6);
  boxBetween(grp, platform, 64.7, 66.3, 0.04, 0.045, GI.minZ, 78.5);
  const band = std({ color: "#3e4a46", roughness: 0.85 });
  addMesh(grp, new THREE.PlaneGeometry(GI.maxX - GI.minX, 1.2), band, [(GI.minX + GI.maxX) / 2, 0.6, GI.minZ + 0.01]);
  addMesh(grp, new THREE.PlaneGeometry(GI.maxZ - GI.minZ, 1.2), band, [GI.minX + 0.01, 0.6, (GI.minZ + GI.maxZ) / 2], [0, Math.PI / 2, 0]);
  addMesh(grp, new THREE.PlaneGeometry(GI.maxZ - GI.minZ, 1.2), band, [GI.maxX - 0.01, 0.6, (GI.minZ + GI.maxZ) / 2], [0, -Math.PI / 2, 0]);
  boxBetween(grp, glowMat(palette.coral, 0.55), GI.minX, GI.maxX, 1.2, 1.26, GI.minZ, GI.minZ + 0.03);
  // Long mirror on the back wall
  addMesh(grp, new THREE.PlaneGeometry(14.6, 2.2), std({ color: "#b8c0c0", metalness: 0.95, roughness: 0.06 }), [75.6, 1.5, GI.minZ + 0.02]);
  boxBetween(grp, steel, 68.2, 83.0, 2.6, 2.66, GI.minZ, GI.minZ + 0.05);

  // Squat rack with a loaded barbell on the J-hooks
  const SR = E.squatRack;
  const upright = new THREE.BoxGeometry(0.08, 2.45, 0.08);
  const [rx0, rx1, rz0, rz1] = [64.95, 66.05, 75.65, 76.75];
  for (const x of [rx0, rx1]) for (const z of [rz0, rz1]) B.add(upright, red, [x, 1.225, z]);
  const crossX = new THREE.BoxGeometry(rx1 - rx0 + 0.08, 0.08, 0.08);
  const crossZ = new THREE.BoxGeometry(0.08, 0.08, rz1 - rz0 + 0.08);
  for (const z of [rz0, rz1]) B.add(crossX, red, [(rx0 + rx1) / 2, 2.41, z]);
  for (const x of [rx0, rx1]) {
    B.add(crossZ, red, [x, 2.41, (rz0 + rz1) / 2]);
    B.add(crossZ, steel, [x, 0.6, (rz0 + rz1) / 2]);
    B.add(new THREE.BoxGeometry(0.1, 0.06, 0.16), steel, [x, 1.36, rz1 + 0.1]);
  }
  const bar = new THREE.CylinderGeometry(0.014, 0.014, SR.maxX - SR.minX - 0.1, 10);
  B.add(bar, M.chrome, [(SR.minX + SR.maxX) / 2, 1.42, rz1 + 0.12], [0, 0, Math.PI / 2]);
  const plate = new THREE.CylinderGeometry(0.225, 0.225, 0.05, 28);
  const rim = new THREE.TorusGeometry(0.21, 0.012, 6, 28);
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const x = (SR.minX + SR.maxX) / 2 + sx * (0.62 + k * 0.06);
      B.add(plate, plateMat, [x, 1.42, rz1 + 0.12], [0, 0, Math.PI / 2]);
      B.add(rim, plateRims[k], [x + sx * 0.026, 1.42, rz1 + 0.12], [0, Math.PI / 2, 0]);
    }
    B.add(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 10), M.chrome, [(SR.minX + SR.maxX) / 2 + sx * 0.76, 1.42, rz1 + 0.12], [0, 0, Math.PI / 2]);
  }
  // Plate tree
  const PT = E.plateTree;
  const [ptx, ptz] = [(PT.minX + PT.maxX) / 2, (PT.minZ + PT.maxZ) / 2];
  addMesh(grp, new THREE.CylinderGeometry(0.04, 0.04, 1.25, 8), steel, [ptx, 0.62, ptz]);
  addMesh(grp, new THREE.BoxGeometry(0.7, 0.05, 0.7), steel, [ptx, 0.025, ptz]);
  const smallPlate = new THREE.CylinderGeometry(0.17, 0.17, 0.04, 22);
  for (const [k, [dx, dz, y]] of [[0.2, 0, 0.45], [-0.2, 0, 0.75], [0, 0.2, 1.05], [0, -0.2, 0.55]].entries()) {
    B.add(smallPlate, plateMat, [ptx + dx, y, ptz + dz], dx ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]);
    B.add(new THREE.TorusGeometry(0.155, 0.01, 6, 22), plateRims[k % 4], [ptx + dx * 1.12, y, ptz + dz * 1.12], dx ? [0, Math.PI / 2, 0] : [0, 0, 0]);
  }

  // Kettlebells on a two-tier shelf
  const KB = E.kettlebells;
  for (const y of [0.32, 0.92]) boxBetween(grp, steel, KB.minX, KB.maxX, y - 0.04, y, KB.minZ, KB.maxZ);
  for (const x of [KB.minX + 0.03, KB.maxX - 0.03]) boxBetween(grp, steel, x - 0.03, x + 0.03, 0, KB.height, KB.minZ, KB.maxZ);
  const bell = new THREE.SphereGeometry(0.13, 14, 10);
  const handle = new THREE.TorusGeometry(0.08, 0.018, 6, 14, Math.PI);
  for (const y of [0.32, 0.92]) {
    for (let i = 0; i < 6; i++) {
      const x = KB.minX + 0.35 + i * 0.62;
      const s = 0.8 + i * 0.06;
      B.add(bell, i % 2 ? plateMat : red, [x, y + 0.12 * s, (KB.minZ + KB.maxZ) / 2], [0, 0, 0], [s, s, s]);
      B.add(handle, plateMat, [x, y + 0.24 * s, (KB.minZ + KB.maxZ) / 2], [0, 0, 0], [s, s, s]);
    }
  }

  // Dumbbell rack along the west wall, light to heavy
  const DB = E.dumbbells;
  boxBetween(grp, steel, DB.minX + 0.05, DB.maxX, 0.38, 0.44, DB.minZ, DB.maxZ);
  boxBetween(grp, steel, DB.minX + 0.05, DB.maxX - 0.2, 0.86, 0.92, DB.minZ, DB.maxZ);
  for (const z of [DB.minZ + 0.05, (DB.minZ + DB.maxZ) / 2, DB.maxZ - 0.05]) boxBetween(grp, steel, DB.maxX - 0.08, DB.maxX, 0, 0.44, z - 0.04, z + 0.04);
  const dbHandle = new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8);
  const dbHead = new THREE.CylinderGeometry(0.07, 0.07, 0.09, 6);
  for (const [tier, y, x] of [[0, 0.5, DB.maxX - 0.35], [1, 0.98, DB.maxX - 0.48]]) {
    for (let i = 0; i < 9; i++) {
      const z = DB.minZ + 0.35 + i * 0.66;
      const s = 0.75 + (i + tier * 9) * 0.035;
      B.add(dbHandle, M.chrome, [x, y + 0.07 * s, z], [Math.PI / 2, 0, 0]);
      for (const sz of [-1, 1]) B.add(dbHead, plateMat, [x, y + 0.07 * s, z + sz * 0.2 * Math.max(1, s * 0.9)], [Math.PI / 2, 0, 0], [s, 1, s]);
    }
  }

  // Adjustable bench, back raised to an incline, facing the dumbbells
  const BN = E.bench;
  const [bx, bz] = [(BN.minX + BN.maxX) / 2, (BN.minZ + BN.maxZ) / 2];
  boxBetween(grp, steel, bx - 0.06, bx + 0.06, 0.04, 0.38, BN.minZ + 0.1, BN.maxZ - 0.1);
  for (const z of [BN.minZ + 0.12, BN.maxZ - 0.12]) boxBetween(grp, steel, BN.minX + 0.08, BN.maxX - 0.08, 0, 0.06, z - 0.04, z + 0.04);
  boxBetween(grp, pad, bx - 0.15, bx + 0.15, 0.38, 0.48, BN.minZ + 0.1, bz);
  addMesh(grp, new THREE.BoxGeometry(0.3, 0.1, 0.95), pad, [bx, 0.75, bz + 0.38], [-0.75, 0, 0]);

  // Two rowers along the east wall (flywheel at the wall end)
  const rowerParts = (R) => {
    const z = (R.minZ + R.maxZ) / 2;
    boxBetween(grp, M.brushedAlum, R.minX + 0.1, R.maxX - 0.5, 0.14, 0.22, z - 0.06, z + 0.06);
    boxBetween(grp, steel, R.minX + 0.05, R.minX + 0.15, 0, 0.16, z - 0.25, z + 0.25);
    addMesh(grp, new THREE.CylinderGeometry(0.3, 0.3, 0.22, 24), plateMat, [R.maxX - 0.4, 0.38, z], [Math.PI / 2, 0, 0]);
    boxBetween(grp, pad, R.minX + 0.6 + r() * 0.5, R.minX + 0.95 + r() * 0.5, 0.24, 0.32, z - 0.15, z + 0.15);
    for (const sz of [-1, 1]) boxBetween(grp, steel, R.maxX - 0.95, R.maxX - 0.75, 0.18, 0.22, z + sz * 0.12, z + sz * 0.22);
    addMesh(grp, new THREE.CylinderGeometry(0.015, 0.015, 0.8, 6), steel, [R.maxX - 0.75, 0.6, z], [0, 0, 0.6]);
    boxBetween(grp, M.blackPlastic, R.maxX - 1.05, R.maxX - 0.95, 0.86, 1.0, z - 0.12, z + 0.12);
    boxBetween(grp, glowMat("#9fe0c8", 0.6), R.maxX - 1.06, R.maxX - 1.05, 0.88, 0.98, z - 0.09, z + 0.09);
  };
  rowerParts(E.rowerA);
  rowerParts(E.rowerB);

  // Two stationary bikes by the front windows, facing into the room
  const bikeParts = (K) => {
    const x = (K.minX + K.maxX) / 2;
    boxBetween(grp, steel, x - 0.25, x + 0.25, 0, 0.06, K.minZ + 0.1, K.minZ + 0.2);
    boxBetween(grp, steel, x - 0.25, x + 0.25, 0, 0.06, K.maxZ - 0.2, K.maxZ - 0.1);
    addMesh(grp, new THREE.BoxGeometry(0.08, 0.08, 1.2), steel, [x, 0.4, (K.minZ + K.maxZ) / 2], [0.35, 0, 0]);
    addMesh(grp, new THREE.CylinderGeometry(0.24, 0.24, 0.06, 24), red, [x, 0.38, K.minZ + 0.32], [0, 0, Math.PI / 2]);
    addMesh(grp, new THREE.CylinderGeometry(0.025, 0.025, 0.75, 8), steel, [x, 0.6, K.maxZ - 0.45]);
    boxBetween(grp, pad, x - 0.12, x + 0.12, 0.96, 1.04, K.maxZ - 0.6, K.maxZ - 0.3);
    addMesh(grp, new THREE.CylinderGeometry(0.025, 0.025, 0.85, 8), steel, [x, 0.75, K.minZ + 0.2], [-0.2, 0, 0]);
    boxBetween(grp, M.blackPlastic, x - 0.3, x + 0.3, 1.18, 1.22, K.minZ + 0.05, K.minZ + 0.15);
    boxBetween(grp, M.blackPlastic, x - 0.12, x + 0.12, 1.22, 1.38, K.minZ + 0.08, K.minZ + 0.12);
  };
  bikeParts(E.bikeA);
  bikeParts(E.bikeB);

  // Water cooler by the door
  const WC = E.cooler;
  const [wx, wz] = [(WC.minX + WC.maxX) / 2, (WC.minZ + WC.maxZ) / 2];
  boxBetween(grp, std({ color: "#d8d0c4", roughness: 0.5 }), wx - 0.3, wx + 0.3, 0, 0.95, wz - 0.3, wz + 0.3);
  addMesh(grp, new THREE.CylinderGeometry(0.16, 0.16, 0.36, 14), glassMat("#7ab8d0", 0.55), [wx, 1.13, wz]);

  // Doorway trim and a plain canvas awning over it (no lettering)
  const fz = G.maxZ;
  for (const x of [G.doorMinX, G.doorMaxX]) boxBetween(grp, steel, x - 0.08, x + 0.08, 0, G.doorHeight, fz - G.wall - 0.02, fz + 0.04);
  boxBetween(grp, steel, G.doorMinX - 0.08, G.doorMaxX + 0.08, G.doorHeight, G.doorHeight + 0.12, fz - G.wall - 0.02, fz + 0.04);
  const awning = addMesh(grp, new THREE.PlaneGeometry(G.doorMaxX - G.doorMinX + 1.6, 1.3), std({ color: "#3e4a46", roughness: 0.9, side: THREE.DoubleSide }), [(G.doorMinX + G.doorMaxX) / 2, 4.25, fz + 0.55], [-1.05, 0, 0]);
  awning.castShadow = true;
  halo(grp, palette.coral, 0.26, [(G.doorMinX + G.doorMaxX) / 2, 2, fz + 0.3], 7, 4);

  // High-bay lamps hang from the roof and hide with it
  const lamps = new THREE.Group();
  lamps.name = "gym-lamps";
  const lampShade = new THREE.ConeGeometry(0.5, 0.42, 20, 1, true);
  const lampMat = std({ color: "#3a3436", metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide });
  const lampGlow = glowMat("#ffe0b8", 1.5);
  const lampDisc = new THREE.CircleGeometry(0.42, 20);
  const LB = makeBatcher();
  for (const x of [67, 73, 79]) {
    for (const z of [79, 86]) {
      LB.add(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), steel, [x, G.height - 0.8, z], [0, 0, 0], [1, 1.6, 1]);
      LB.add(lampShade, lampMat, [x, G.height - 1.6, z]);
      LB.add(lampDisc, lampGlow, [x, G.height - 1.8, z], [Math.PI / 2, 0, 0]);
    }
  }
  LB.flush(lamps);
  const light = new THREE.PointLight("#ffd4a8", 34, 22, 1.5);
  light.position.set(73, 5.4, 83);
  grp.add(light);
  // Phase 6: energetic cyberpunk neon cove strips (cyan + coral) + mirror accent
  const gymCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color("#4ae8ff").multiplyScalar(1.8), toneMapped: false });
  const gymCoral = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff6e88").multiplyScalar(1.6), toneMapped: false });
  B.add(new THREE.BoxGeometry(18.5, 0.08, 0.08), gymCyan, [73, 5.8, GI.minZ + 0.14]);
  B.add(new THREE.BoxGeometry(18.5, 0.08, 0.08), gymCoral, [73, 5.8, GI.maxZ - 0.14]);
  B.add(new THREE.BoxGeometry(0.08, 0.08, 12.5), gymCyan, [GI.maxX - 0.14, 3.6, 83]);
  const gymNeonLight = new THREE.PointLight("#46e0ff", 16, 18, 1.6);
  gymNeonLight.position.set(73, 5.2, GI.minZ + 1.5);
  grp.add(gymNeonLight);

  // Round 4 Phase 10: Interactive animated barbell on the timber lifting platform
  const liftBar = new THREE.Group();
  liftBar.userData.nonSolid = true;
  liftBar.position.set(65.5, 0.28, 76.2);
  addMesh(liftBar, new THREE.CylinderGeometry(0.025, 0.025, 2.2, 10), steel, [0, 0, 0], [0, 0, Math.PI / 2]);
  for (const sx of [-0.88, -0.78, 0.78, 0.88]) {
    addMesh(liftBar, new THREE.CylinderGeometry(0.24, 0.24, 0.06, 16), plateMat, [sx, 0, 0], [0, 0, Math.PI / 2]);
  }
  grp.add(liftBar);

  // Round 5 Phase 6: Fill out gym (cable machine, 2nd pull-up rack, turf + sled, plyo + wall-ball, heavy bag, treadmills, stretching mats, chalk/towel/fountain, stereo shelf)
  const turfMat = std({ color: "#2c6b3f", roughness: 0.9 });
  const redAccent = std({ color: "#b83b3b", roughness: 0.45 });
  const matBlue = std({ color: "#365470", roughness: 0.85 });
  const woodPlyo = std({ color: "#b7885a", roughness: 0.7 });
  // Second rack with pull-up bar
  for (const rx of [71.1, 73.3]) for (const rz of [GI.minZ + 0.2, 76.9]) B.add(new THREE.BoxGeometry(0.1, 2.45, 0.1), steel, [rx, 1.225, rz]);
  B.add(new THREE.CylinderGeometry(0.03, 0.03, 2.25, 10), steel, [72.2, 2.4, 76.9], [0, 0, Math.PI / 2]);
  // Cable machine / functional trainer
  B.add(new THREE.BoxGeometry(1.4, 2.35, 2.2), steel, [82.3, 1.175, 77.1]);
  B.add(new THREE.BoxGeometry(0.5, 1.4, 0.4), plateMat, [82.4, 0.95, 76.5]);
  B.add(new THREE.BoxGeometry(0.5, 1.4, 0.4), plateMat, [82.4, 0.95, 77.7]);
  // Turf strip + push sled
  B.add(new THREE.BoxGeometry(2.6, 0.03, 11.0), turfMat, [71.3, 0.02, 85.0]);
  B.add(new THREE.BoxGeometry(1.1, 0.14, 1.0), redAccent, [71.3, 0.12, 85.0]);
  for (const sx of [-0.4, 0.4]) B.add(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 8), steel, [71.3 + sx, 0.56, 85.4]);
  // Plyo boxes + wall-ball target + medicine balls
  B.add(new THREE.BoxGeometry(0.75, 0.6, 0.75), woodPlyo, [78.2, 0.3, 85.9]);
  B.add(new THREE.BoxGeometry(0.6, 0.85, 0.6), woodPlyo, [79.0, 0.425, 85.9]);
  B.add(new THREE.CircleGeometry(0.45, 18), redAccent, [GI.maxX - 0.05, 3.1, 88.2], [0, -Math.PI / 2, 0]);
  for (let i = 0; i < 3; i++) B.add(new THREE.SphereGeometry(0.18, 12, 10), i === 1 ? redAccent : plateMat, [78.2 + i * 0.42, 0.18, 87.2]);
  // Heavy bag in east corner
  B.add(new THREE.CylinderGeometry(0.24, 0.24, 1.35, 14), plateMat, [82.5, 1.45, 85.9]);
  B.add(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 8), steel, [82.5, 2.65, 85.9]);
  // Two treadmills along front windows
  for (const tx of [65.7, 68.3]) {
    B.add(new THREE.BoxGeometry(1.1, 0.18, 1.75), plateMat, [tx, 0.09, 94.7]);
    B.add(new THREE.BoxGeometry(1.05, 1.25, 0.14), steel, [tx, 0.72, 95.45]);
    B.add(new THREE.BoxGeometry(0.9, 0.28, 0.18), plateMat, [tx, 1.32, 95.35], [-0.35, 0, 0]);
  }
  // Stretching corner with mats and foam rollers (south-east corner)
  for (const mx of [77.8, 79.6]) {
    B.add(new THREE.BoxGeometry(0.85, 0.04, 1.9), matBlue, [mx, 0.02, 94.2]);
    B.add(new THREE.CylinderGeometry(0.08, 0.08, 0.6, 12), redAccent, [mx, 0.1, 95.35], [0, 0, Math.PI / 2]);
  }
  // Small touches: chalk bowl, towel rack, water fountain, big stereo on shelf
  B.add(new THREE.CylinderGeometry(0.18, 0.12, 0.9, 12), steel, [69.8, 0.45, 76.3]);
  B.add(new THREE.CylinderGeometry(0.22, 0.18, 0.1, 14), std({ color: "#f4f2ee", roughness: 0.95 }), [69.8, 0.92, 76.3]);
  B.add(new THREE.BoxGeometry(0.12, 0.8, 1.1), steel, [GI.minX + 0.1, 1.45, 88.2]);
  B.add(new THREE.BoxGeometry(0.45, 0.9, 0.45), steel, [GI.minX + 0.35, 0.45, 92.2]);
  B.add(new THREE.BoxGeometry(1.4, 0.08, 0.45), woodPlyo, [GI.minX + 0.26, 2.35, 83.0]);
  B.add(new THREE.BoxGeometry(0.38, 0.56, 1.1), plateMat, [GI.minX + 0.26, 2.68, 83.0]);

  // Roll-up warehouse garage door at the gym doorway (lifts smoothly on approach)
  const garageDoor = new THREE.Group();
  garageDoor.name = "gym-garage-door";
  garageDoor.userData.nonSolid = true;
  const doorW = G.doorMaxX - G.doorMinX;
  const doorH = G.doorHeight;
  const slatMat = std({ color: "#525860", metalness: 0.65, roughness: 0.42 });
  const slatCount = 8;
  const slatH = doorH / slatCount;
  for (let i = 0; i < slatCount; i++) {
    addMesh(garageDoor, new THREE.BoxGeometry(doorW - 0.08, slatH - 0.03, 0.08), slatMat, [(G.doorMinX + G.doorMaxX) / 2, slatH * (i + 0.5), fz - 0.05]);
  }
  grp.add(garageDoor);

  const gymAnim = {
    active: false,
    t: 0,
    duration: 4.8,
    doorOpen: 0,
    garageDoor,
    start(reducedMotion = false) {
      if (reducedMotion) {
        this.active = false;
        liftBar.position.y = 0.28;
        return;
      }
      this.active = true;
      this.t = 0;
    },
    skip() {
      this.active = false;
      liftBar.position.y = 0.28;
    },
    update(dt, playerPos = null, reducedMotion = false) {
      // Auto roll-up warehouse garage door: opens when Dude approaches or is inside the gym
      if (playerPos) {
        // Convert world playerPos to gym design space (offset stored on grp or use world door check via parent offset)
        const gx = playerPos.x - (grp.position?.x || 0);
        const gz = playerPos.z - (grp.position?.z || 0);
        const inside = gx >= G.minX - 0.5 && gx <= G.maxX + 0.5 && gz >= G.minZ - 0.5 && gz <= G.maxZ + 0.5;
        const distDoor = Math.hypot(gx - (G.doorMinX + G.doorMaxX) / 2, gz - fz);
        const want = inside || distDoor < 6.5 ? 1 : 0;
        if (reducedMotion) this.doorOpen = want;
        else this.doorOpen += (want - this.doorOpen) * Math.min(1, dt * 6);
        garageDoor.scale.y = Math.max(0.06, 1 - this.doorOpen * 0.94);
        garageDoor.position.y = doorH * (1 - garageDoor.scale.y);
      }
      if (!this.active) return;
      this.t += dt;
      const p = Math.min(1, this.t / this.duration);
      const rep = Math.sin(p * Math.PI * 3);
      liftBar.position.y = 0.28 + Math.max(0, rep) * 1.65;
      liftBar.rotation.z = Math.sin(p * Math.PI * 18) * 0.025;
      if (p >= 1) {
        this.active = false;
        liftBar.position.y = 0.28;
        liftBar.rotation.z = 0;
      }
    },
  };

  B.flush(grp);
  return { group: grp, roofs: [lamps], gymAnim };
}


// ============================================================================
function addBox(B, mat, x0, x1, y0, y1, z0, z1) {
  B.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]);
}
// PHASE 8: LIBRARY, JUICE BAR, FARMER'S MARKET, VEGETABLE GARDEN
// ============================================================================

// ---------- 3. Library (civic stone building on north-commons, z = -123..-106) ----------
export const LIBRARY = {
  minX: -40, maxX: -10, minZ: -123, maxZ: -106,
  height: 7.4, wall: 0.4,
  doorMinZ: -117.7, doorMaxZ: -111.3, doorHeight: 3.8,
};
const LI = {
  minX: LIBRARY.minX + LIBRARY.wall, maxX: LIBRARY.maxX - LIBRARY.wall,
  minZ: LIBRARY.minZ + LIBRARY.wall, maxZ: LIBRARY.maxZ - LIBRARY.wall,
};
export const LIBRARY_FURNITURE = {
  northWallShelf: aabb(-36.5, -13.5, LI.minZ, LI.minZ + 1.0, 4.2),
  southWallShelf: aabb(-36.5, -13.5, LI.maxZ - 1.0, LI.maxZ, 4.2),
  eastWallShelf: aabb(LI.maxX - 1.0, LI.maxX, -121.0, -108.0, 4.2),
  tableN: aabb(-28.0, -20.0, -118.2, -116.2, 1.44),
  tableS: aabb(-28.0, -20.0, -112.8, -110.8, 1.44),
  armchairN: aabb(-16.4, -14.8, -118.2, -116.6, 1.2),
  armchairS: aabb(-16.4, -14.8, -112.4, -110.8, 1.2),
};

function buildLibrary() {
  const grp = new THREE.Group();
  grp.name = "space-library";
  const B = makeBatcher();
  const L = LIBRARY;

  const woodDark = std({ color: "#4e3322", roughness: 0.72 });
  const woodWarm = std({ color: "#6e4a30", roughness: 0.65 });
  const floorMat = std({ color: "#5c402c", roughness: 0.74 });
  const rugMat = std({ color: "#6e2c2a", roughness: 0.94 });
  const brass = std({ color: "#c8a45c", roughness: 0.32, metalness: 0.78 });
  const greenGlass = glowMat("#38c868", 1.35);
  const leather = std({ color: "#5b3228", roughness: 0.78 });
  const winGlow = glowMat("#ffd9a8", 0.55);
  const bookColors = ["#8f332c", "#2d4f6e", "#3d6b47", "#b58b3c", "#5e3e6b", "#995332"].map((c) => std({ color: c, roughness: 0.85 }));

  // Warm wood floor + central runner rug
  addBox(B, floorMat, LI.minX, LI.maxX, 0, 0.04, LI.minZ, LI.maxZ);
  addBox(B, rugMat, -38.5, -12.5, 0.04, 0.06, -116.2, -112.8);

  // Tall wall bookshelves (west & east) with colorful book spines
  const addShelfUnit = (b, rows = 5) => {
    addBox(B, woodDark, b.minX, b.maxX, 0, 4.2, b.minZ, b.maxZ);
    const alongZ = (b.maxZ - b.minZ) > (b.maxX - b.minX);
    for (let r = 0; r < rows; r++) {
      const y = 0.5 + r * 0.74;
      if (alongZ) {
        const faceX = b.minX < 0 ? b.maxX + 0.02 : b.minX - 0.02;
        for (let i = 0; i < 12; i++) {
          const z0 = b.minZ + 0.3 + i * 1.05;
          const mat = bookColors[(i + r * 3) % bookColors.length];
          addBox(B, mat, faceX - 0.06, faceX + 0.06, y, y + 0.48, z0, z0 + 0.85);
        }
      } else {
        for (let i = 0; i < 7; i++) {
          const x0 = b.minX + 0.25 + i * 0.94;
          const mat = bookColors[(i + r * 2) % bookColors.length];
          addBox(B, mat, x0, x0 + 0.76, y, y + 0.46, b.minZ - 0.04, b.maxZ + 0.04);
        }
      }
    }
  };
  addShelfUnit(LIBRARY_FURNITURE.northWallShelf, 5);
  addShelfUnit(LIBRARY_FURNITURE.southWallShelf, 5);
  addShelfUnit(LIBRARY_FURNITURE.eastWallShelf, 5);

  // Reading tables with green banker's lamps
  for (const t of [LIBRARY_FURNITURE.tableN, LIBRARY_FURNITURE.tableS]) {
    addBox(B, woodWarm, t.minX, t.maxX, 0.76, 0.86, t.minZ, t.maxZ);
    for (const lx of [t.minX + 0.22, t.maxX - 0.22]) {
      for (const lz of [t.minZ + 0.2, t.maxZ - 0.2]) {
        addBox(B, woodDark, lx - 0.07, lx + 0.07, 0, 0.76, lz - 0.07, lz + 0.07);
      }
    }
    const midZ = (t.minZ + t.maxZ) / 2;
    for (const gx of [t.minX + 1.8, t.maxX - 1.8]) {
      addBox(B, brass, gx - 0.1, gx + 0.1, 0.86, 0.92, midZ - 0.1, midZ + 0.1);
      addBox(B, brass, gx - 0.03, gx + 0.03, 0.92, 1.32, midZ - 0.03, midZ + 0.03);
      addBox(B, greenGlass, gx - 0.24, gx + 0.24, 1.28, 1.44, midZ - 0.12, midZ + 0.12);
    }
  }

  // Leather reading armchairs
  for (const c of [LIBRARY_FURNITURE.armchairN, LIBRARY_FURNITURE.armchairS]) {
    addBox(B, leather, c.minX, c.maxX, 0.12, 0.52, c.minZ, c.maxZ);
    addBox(B, leather, c.minX, c.maxX, 0.52, 1.18, c.minZ, c.minZ + 0.32);
    addBox(B, leather, c.minX, c.minX + 0.24, 0.52, 0.84, c.minZ, c.maxZ);
    addBox(B, leather, c.maxX - 0.24, c.maxX, 0.52, 0.84, c.minZ, c.maxZ);
  }

  // Upper mezzanine balcony & brass rail along north wall (y = 4.3, above walk height)
  addBox(B, woodDark, LI.minX, LI.maxX, 4.2, 4.42, LI.minZ, LI.minZ + 2.2);
  addBox(B, brass, LI.minX, LI.maxX, 5.25, 5.33, LI.minZ + 2.1, LI.minZ + 2.2);
  for (let x = LI.minX + 1.5; x < LI.maxX - 1; x += 2.2) {
    addBox(B, brass, x - 0.03, x + 0.03, 4.42, 5.25, LI.minZ + 2.12, LI.minZ + 2.18);
  }

  // Warm arched-look window glow strips on north wall
  for (const wx of [-33, -25, -17]) {
    addBox(B, winGlow, wx - 1.6, wx + 1.6, 1.6, 5.6, LI.minZ + 0.02, LI.minZ + 0.08);
  }

  // Hanging library globes (hide with roof)
  const lamps = new THREE.Group();
  lamps.name = "library-lamps";
  const LB = makeBatcher();
  const globeGlow = glowMat("#ffdfad", 1.5);
  const globeGeo = new THREE.SphereGeometry(0.28, 12, 10);
  for (const lx of [-32, -22, -12]) {
    for (const lz of [-117.5, -111.5]) {
      LB.add(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 6), brass, [lx, L.height - 0.75, lz]);
      LB.add(globeGeo, globeGlow, [lx, L.height - 1.6, lz]);
    }
  }
  LB.flush(lamps);
  const light = new THREE.PointLight("#ffd6a0", 30, 28, 1.5);
  light.position.set(-22, 5.8, -114.5);
  grp.add(light);
  // Phase 6: cozy golden-hour warm wash, no neon
  const warmWash = new THREE.PointLight("#ffb66c", 20, 26, 1.5);
  warmWash.position.set(-22, 5.4, -114.5);
  grp.add(warmWash);

  // Round 4 Phase 10: Reading lectern with open credits book on the central runner rug
  const lectern = new THREE.Group();
  lectern.name = "library-credits-lectern";
  lectern.userData.nonSolid = true;
  lectern.position.set(-22.5, 0, -114.5);
  addMesh(lectern, new THREE.CylinderGeometry(0.1, 0.24, 1.05, 10), woodDark, [0, 0.52, 0]);
  addMesh(lectern, new THREE.BoxGeometry(0.72, 0.06, 0.48), woodWarm, [0, 1.06, 0], [0.28, 0, 0]);
  addMesh(lectern, new THREE.BoxGeometry(0.58, 0.04, 0.36), glowMat("#fff0d4", 0.55), [0, 1.11, 0], [0.28, 0, 0]);
  grp.add(lectern);

  B.flush(grp);
  return { group: grp, roofs: [lamps] };
}

// ---------- 4. Juice Bar (corner storefront facing west park, x=-67..-55, z=55..67) ----------
export const JUICE = {
  minX: -67, maxX: -55, minZ: 55, maxZ: 67,
  height: 5.6, wall: 0.4,
  doorMinZ: 59.2, doorMaxZ: 62.8, doorHeight: 3.1,
};
const JI = {
  minX: JUICE.minX + JUICE.wall, maxX: JUICE.maxX - JUICE.wall,
  minZ: JUICE.minZ + JUICE.wall, maxZ: JUICE.maxZ - JUICE.wall,
};
export const JUICE_FURNITURE = {
  // Flush with north & west walls; includes tucked front stools so no sliver gap.
  counter: aabb(JI.minX, -61.6, JI.minZ, 62.6, 1.8),
  // Flush with south & west walls; gap to counter is 2.4 units (> MIN_AISLE).
  plantCorner: aabb(JI.minX, -65.0, 65.0, JI.maxZ, 2.0),
};

function buildJuiceBar() {
  const grp = new THREE.Group();
  grp.name = "space-juice-bar";
  const B = makeBatcher();
  const J = JUICE;

  const tileFloor = std({ color: "#e8dfd2", roughness: 0.52 });
  const woodLight = std({ color: "#d6a972", roughness: 0.6 });
  const counterTop = std({ color: "#f5efe6", roughness: 0.35 });
  const chalkboard = std({ color: "#1e2622", roughness: 0.92 });
  const chalkCoral = glowMat("#ff8a6b", 0.55);
  const chalkLime = glowMat("#9de874", 0.55);
  const chalkGold = glowMat("#ffd56b", 0.55);
  const steel = std({ color: "#c2c7cc", roughness: 0.28, metalness: 0.8 });
  const glass = std({ color: "#c8ece4", roughness: 0.14, transparent: true, opacity: 0.55 });
  const orange = std({ color: "#f07b28", roughness: 0.65 });
  const lime = std({ color: "#68b83c", roughness: 0.65 });
  const berry = std({ color: "#c7385c", roughness: 0.68 });
  const potMat = std({ color: "#b86442", roughness: 0.8 });
  const leafMat = std({ color: "#3b8a4e", roughness: 0.78 });

  // Bright terrazzo-like floor
  addBox(B, tileFloor, JI.minX, JI.maxX, 0, 0.04, JI.minZ, JI.maxZ);

  // Bright counter + overhang + tucked stools
  addBox(B, woodLight, JI.minX, -62.5, 0, 1.06, JI.minZ, 62.6);
  addBox(B, counterTop, JI.minX, -62.2, 1.06, 1.14, JI.minZ, 62.6);
  const stoolSeat = new THREE.CylinderGeometry(0.24, 0.22, 0.08, 12);
  const stoolLeg = new THREE.CylinderGeometry(0.04, 0.05, 0.74, 8);
  for (const sz of [57.4, 59.4, 61.4]) {
    B.add(stoolLeg, steel, [-61.9, 0.37, sz]);
    B.add(stoolSeat, woodLight, [-61.9, 0.78, sz]);
  }

  // Juicers & blenders on counter
  for (const bz of [56.8, 58.6, 60.4]) {
    addBox(B, steel, -63.4, -63.0, 1.14, 1.38, bz - 0.16, bz + 0.16);
    addBox(B, glass, -63.36, -63.04, 1.38, 1.76, bz - 0.12, bz + 0.12);
  }
  // Colorful fruit crates along back of counter
  const fruitMats = [orange, lime, berry, orange];
  fruitMats.forEach((fm, i) => {
    const cz = 56.2 + i * 1.55;
    addBox(B, woodLight, -66.1, -64.7, 1.14, 1.46, cz, cz + 1.15);
    addBox(B, fm, -65.95, -64.85, 1.46, 1.66, cz + 0.1, cz + 1.05);
  });

  // Chalkboard menu (abstract bars only, no brand text)
  addBox(B, chalkboard, JI.minX + 0.02, JI.minX + 0.1, 1.9, 3.6, 56.4, 62.2);
  addBox(B, chalkCoral, JI.minX + 0.1, JI.minX + 0.13, 3.15, 3.28, 57.0, 61.4);
  addBox(B, chalkLime, JI.minX + 0.1, JI.minX + 0.13, 2.7, 2.82, 57.0, 60.6);
  addBox(B, chalkGold, JI.minX + 0.1, JI.minX + 0.13, 2.25, 2.37, 57.0, 61.0);

  // Potted corner plant
  const pc = JUICE_FURNITURE.plantCorner;
  const px = (pc.minX + pc.maxX) / 2;
  const pz = (pc.minZ + pc.maxZ) / 2;
  B.add(new THREE.CylinderGeometry(0.42, 0.3, 0.72, 12), potMat, [px, 0.36, pz]);
  B.add(new THREE.DodecahedronGeometry(0.62, 0), leafMat, [px, 1.25, pz]);
  B.add(new THREE.DodecahedronGeometry(0.44, 0), leafMat, [px + 0.25, 1.65, pz - 0.15]);

  // Bright warm pendants (hide with roof)
  const lamps = new THREE.Group();
  lamps.name = "juice-bar-lamps";
  const LB = makeBatcher();
  const bulbGlow = glowMat("#fff2d4", 1.7);
  const bulbGeo = new THREE.SphereGeometry(0.18, 10, 8);
  for (const lz of [57.4, 60.0, 62.6]) {
    LB.add(new THREE.CylinderGeometry(0.012, 0.012, 1.1, 6), steel, [-62.3, J.height - 0.55, lz]);
    LB.add(bulbGeo, bulbGlow, [-62.3, J.height - 1.15, lz]);
  }
  LB.flush(lamps);
  const light = new THREE.PointLight("#fff0d4", 24, 16, 1.5);
  light.position.set(-60.5, 4.0, 61);
  grp.add(light);
  // Phase 6: energetic sunset-coral & seafoam neon menu strip + under-counter glow
  const juiceNeonA = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff7e5f").multiplyScalar(1.9), toneMapped: false });
  const juiceNeonB = new THREE.MeshBasicMaterial({ color: new THREE.Color("#4df0c8").multiplyScalar(1.7), toneMapped: false });
  B.add(new THREE.BoxGeometry(0.08, 0.1, 6.2), juiceNeonA, [JI.minX + 0.12, 3.45, 59.5]);
  B.add(new THREE.BoxGeometry(0.08, 0.06, 5.6), juiceNeonB, [-61.55, 0.2, 59.2]);
  const juiceGlow = new THREE.PointLight("#ff8c6a", 18, 14, 1.6);
  juiceGlow.position.set(-61.0, 3.6, 60.0);
  grp.add(juiceGlow);

  B.flush(grp);
  return { group: grp, roofs: [lamps] };
}

// ---------- 5. Farmer's Market (outdoor plaza beside east park, x=7..41, z=105..145) ----------
export const MARKET_BOUNDS = { minX: 8, maxX: 40, minZ: 106, maxZ: 138 };
export const MARKET_STALLS = {
  stallNW: aabb(10, 16, 112, 120, 3.8),
  stallSW: aabb(10, 16, 128, 136, 3.8),
  stallNE: aabb(32, 38, 112, 120, 3.8),
  stallSE: aabb(32, 38, 128, 136, 3.8),
  benchW: aabb(19, 22, 135, 136.4, 1.0),
  benchE: aabb(26, 29, 135, 136.4, 1.0),
};

function buildFarmersMarket() {
  const grp = new THREE.Group();
  grp.name = "space-farmers-market";
  const B = makeBatcher();

  const plazaMat = std({ color: "#524c48", roughness: 0.88 });
  const wood = std({ color: "#8c613a", roughness: 0.78 });
  const poleMat = std({ color: "#d8d4ce", roughness: 0.45, metalness: 0.4 });
  const canopyMats = [
    std({ color: "#d95b43", roughness: 0.82 }),
    std({ color: "#4e9a62", roughness: 0.82 }),
    std({ color: "#e6a838", roughness: 0.82 }),
    std({ color: "#4a7eb8", roughness: 0.82 }),
  ];
  const produceMats = [
    std({ color: "#d94338", roughness: 0.7 }),
    std({ color: "#56a846", roughness: 0.7 }),
    std({ color: "#f09b28", roughness: 0.7 }),
    std({ color: "#d968a8", roughness: 0.7 }),
  ];
  const bulbGlow = glowMat("#ffe2a8", 1.8);
  const wireMat = std({ color: "#2b2826", roughness: 0.8 });

  // Warm paved market square
  addBox(B, plazaMat, 7.5, 40.5, 0, 0.04, 105.5, 138.5);

  // 4 canopy stalls with wooden counters & produce crates
  const stallList = [MARKET_STALLS.stallNW, MARKET_STALLS.stallSW, MARKET_STALLS.stallNE, MARKET_STALLS.stallSE];
  stallList.forEach((s, idx) => {
    // 4 corner poles
    for (const px of [s.minX + 0.14, s.maxX - 0.14]) {
      for (const pz of [s.minZ + 0.14, s.maxZ - 0.14]) {
        addBox(B, poleMat, px - 0.06, px + 0.06, 0, 3.2, pz - 0.06, pz + 0.06);
      }
    }
    // Canopy roof (pitched peak look via two layered slabs)
    addBox(B, canopyMats[idx], s.minX - 0.2, s.maxX + 0.2, 3.15, 3.38, s.minZ - 0.2, s.maxZ + 0.2);
    addBox(B, canopyMats[idx], s.minX + 0.8, s.maxX - 0.8, 3.38, 3.72, s.minZ + 0.8, s.maxZ - 0.8);
    // Produce counter + crates
    addBox(B, wood, s.minX + 0.3, s.maxX - 0.3, 0, 0.92, s.minZ + 0.4, s.maxZ - 0.4);
    for (let c = 0; c < 4; c++) {
      const cz = s.minZ + 0.8 + c * 1.65;
      addBox(B, produceMats[(idx + c) % produceMats.length], s.minX + 0.6, s.maxX - 0.6, 0.92, 1.24, cz, cz + 1.3);
    }
  });

  // Market benches in south promenade
  for (const bn of [MARKET_STALLS.benchW, MARKET_STALLS.benchE]) {
    addBox(B, wood, bn.minX, bn.maxX, 0.42, 0.52, bn.minZ, bn.maxZ);
    addBox(B, wood, bn.minX, bn.maxX, 0.52, 0.95, bn.maxZ - 0.14, bn.maxZ);
    addBox(B, poleMat, bn.minX + 0.2, bn.minX + 0.36, 0, 0.42, bn.minZ + 0.1, bn.maxZ - 0.1);
    addBox(B, poleMat, bn.maxX - 0.36, bn.maxX - 0.2, 0, 0.42, bn.minZ + 0.1, bn.maxZ - 0.1);
  }

  // Overhead string lights across the central aisle
  const bulbGeo = new THREE.SphereGeometry(0.11, 8, 6);
  for (const sz of [114, 120, 126, 132, 138]) {
    addBox(B, wireMat, 16, 32, 4.3, 4.34, sz - 0.02, sz + 0.02);
    for (let bx = 17.5; bx <= 30.5; bx += 2.6) {
      B.add(bulbGeo, bulbGlow, [bx, 4.2, sz]);
    }
  }
  const light = new THREE.PointLight("#ffdca0", 28, 32, 1.5);
  light.position.set(24, 5.2, 124);
  grp.add(light);
  // Phase 6: warm golden-hour market lantern glow, no neon
  const marketGold = new THREE.PointLight("#ffbe76", 24, 36, 1.4);
  marketGold.position.set(24, 5.6, 124);
  grp.add(marketGold);

  B.flush(grp);
  return { group: grp };
}

// ---------- 6. Organic Vegetable Garden (outdoor inside park-west, x=-39..-28, z=57..70.5) ----------
export const GARDEN_BOUNDS = { minX: -39, maxX: -28, minZ: 57, maxZ: 70.5 };
export const GARDEN_ITEMS = {
  bedNW: aabb(-38.4, -35.4, 58.0, 62.0, 2.4),
  bedSW: aabb(-38.4, -35.4, 65.5, 69.5, 1.2),
  bedSE: aabb(-32.2, -29.0, 65.5, 69.5, 1.2),
  shedAndCompost: aabb(-32.2, -29.0, 58.0, 61.2, 2.5),
};

function buildVegetableGarden() {
  const grp = new THREE.Group();
  grp.name = "space-vegetable-garden";
  const B = makeBatcher();

  const gravel = std({ color: "#b5a892", roughness: 0.94 });
  const cedar = std({ color: "#8c5c36", roughness: 0.82 });
  const soil = std({ color: "#3d2b1e", roughness: 0.96 });
  const leafDark = std({ color: "#2f6e38", roughness: 0.8 });
  const leafBright = std({ color: "#549e44", roughness: 0.78 });
  const tomato = std({ color: "#d43d32", roughness: 0.6 });
  const squash = std({ color: "#e8a832", roughness: 0.68 });
  const shedWall = std({ color: "#5a6b54", roughness: 0.84 });
  const shedRoof = std({ color: "#3b3634", roughness: 0.82 });

  // Walkable gravel ground pad
  addBox(B, gravel, GARDEN_BOUNDS.minX, GARDEN_BOUNDS.maxX, 0, 0.04, GARDEN_BOUNDS.minZ, GARDEN_BOUNDS.maxZ);

  // Raised wooden beds with dark soil and leafy crops
  const beds = [GARDEN_ITEMS.bedNW, GARDEN_ITEMS.bedSW, GARDEN_ITEMS.bedSE];
  beds.forEach((bd, idx) => {
    addBox(B, cedar, bd.minX, bd.maxX, 0, 0.56, bd.minZ, bd.maxZ);
    addBox(B, soil, bd.minX + 0.14, bd.maxX - 0.14, 0.52, 0.6, bd.minZ + 0.14, bd.maxZ - 0.14);
    for (let r = 0; r < 3; r++) {
      const rz = bd.minZ + 0.75 + r * 1.2;
      for (let c = 0; c < 2; c++) {
        const cx = bd.minX + 0.85 + c * 1.3;
        B.add(new THREE.DodecahedronGeometry(0.32, 0), (r + c) % 2 === 0 ? leafDark : leafBright, [cx, 0.82, rz]);
        if (idx === 0) B.add(new THREE.SphereGeometry(0.1, 6, 5), tomato, [cx + 0.12, 0.96, rz]);
        if (idx === 1 && c === 0) B.add(new THREE.SphereGeometry(0.13, 6, 5), squash, [cx, 0.72, rz + 0.15]);
      }
    }
  });

  // Wooden vine trellis over NW bed
  const nw = GARDEN_ITEMS.bedNW;
  for (const tz of [nw.minZ + 0.2, nw.maxZ - 0.2]) {
    addBox(B, cedar, nw.minX + 0.1, nw.minX + 0.24, 0.56, 2.3, tz - 0.07, tz + 0.07);
    addBox(B, cedar, nw.maxX - 0.24, nw.maxX - 0.1, 0.56, 2.3, tz - 0.07, tz + 0.07);
    addBox(B, cedar, nw.minX + 0.1, nw.maxX - 0.1, 2.22, 2.34, tz - 0.06, tz + 0.06);
  }
  addBox(B, cedar, nw.minX + 0.15, nw.minX + 0.25, 2.28, 2.36, nw.minZ + 0.15, nw.maxZ - 0.15);
  addBox(B, cedar, nw.maxX - 0.25, nw.maxX - 0.15, 2.28, 2.36, nw.minZ + 0.15, nw.maxZ - 0.15);
  B.add(new THREE.DodecahedronGeometry(0.42, 0), leafBright, [(nw.minX + nw.maxX) / 2, 2.35, (nw.minZ + nw.maxZ) / 2]);

  // Garden shed + paired compost bins (flush inside shedAndCompost collider)
  const sc = GARDEN_ITEMS.shedAndCompost;
  addBox(B, shedWall, sc.minX + 1.1, sc.maxX, 0, 2.2, sc.minZ, sc.maxZ);
  addBox(B, shedRoof, sc.minX + 0.95, sc.maxX + 0.12, 2.2, 2.45, sc.minZ - 0.1, sc.maxZ + 0.1);
  // Two wooden compost bins flush against west side of shed
  addBox(B, cedar, sc.minX, sc.minX + 1.1, 0, 0.92, sc.minZ + 0.1, sc.minZ + 1.45);
  addBox(B, soil, sc.minX + 0.1, sc.minX + 1.0, 0.88, 0.95, sc.minZ + 0.2, sc.minZ + 1.35);
  addBox(B, cedar, sc.minX, sc.minX + 1.1, 0, 0.92, sc.minZ + 1.65, sc.maxZ - 0.1);
  addBox(B, soil, sc.minX + 0.1, sc.minX + 1.0, 0.88, 0.95, sc.minZ + 1.75, sc.maxZ - 0.2);
  // Phase 6: warm golden-hour lantern light over the organic garden, no neon
  const gardenGold = new THREE.PointLight("#ffc77d", 14, 16, 1.5);
  gardenGold.position.set(-33.5, 3.6, 63.5);
  grp.add(gardenGold);

  B.flush(grp);
  return { group: grp };
}


// ---------- 7. Recording Studio (block-5-1, x=112..132, z=-91..-71, door faces north) ----------
export const STUDIO = {
  minX: 112, maxX: 132, minZ: -91, maxZ: -71,
  height: 6.2, wall: 0.4,
  doorMinX: 120, doorMaxX: 124, doorHeight: 3.4,
};
const SI = {
  minX: STUDIO.minX + STUDIO.wall, maxX: STUDIO.maxX - STUDIO.wall,
  minZ: STUDIO.minZ + STUDIO.wall, maxZ: STUDIO.maxZ - STUDIO.wall,
};
export const STUDIO_FURNITURE = {
  consoleDesk: aabb(118.2, 123.6, -85.8, -83.4, 1.5),
  outboardRack: aabb(SI.minX, SI.minX + 1.2, -88.2, -83.2, 2.1),
  clientCouch: aabb(SI.maxX - 1.4, SI.maxX, -88.2, -83.2, 1.15),
  partitionW: aabb(SI.minX, 120.0, -81.0, -80.5, STUDIO.height),
  partitionE: aabb(124.0, SI.maxX, -81.0, -80.5, STUDIO.height),
  liveDrums: aabb(SI.minX, 117.2, -76.0, SI.maxZ, 2.2),
  liveKeysAmp: aabb(126.8, SI.maxX, -76.0, SI.maxZ, 1.8),
  vocalBooth: aabb(120.0, 124.0, -74.0, SI.maxZ, 2.5),
};

function buildRecordingStudio(M) {
  const grp = new THREE.Group();
  grp.name = "space-recording-studio";
  const B = makeBatcher();
  const darkFloor = std({ map: woodTexture({ light: "#5c4230", dark: "#2b1c12", seed: 301, repeat: [6, 5] }), roughness: 0.55 });
  const liveWood = std({ map: woodTexture({ light: "#b58453", dark: "#6c4624", seed: 302, repeat: [5, 5] }), roughness: 0.48 });
  const acoustic = std({ color: "#2d2630", roughness: 0.92 });
  const walnut = std({ map: woodTexture({ light: "#7a4a2a", dark: "#3b2010", seed: 303 }), roughness: 0.45 });
  const leather = std({ color: "#4e2a24", roughness: 0.65 });
  const metal = std({ color: "#222028", metalness: 0.55, roughness: 0.35 });
  const glass = new THREE.MeshPhysicalMaterial({ color: "#cbe4f0", transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0.1 });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color("#48e6ff").multiplyScalar(1.7), toneMapped: false });
  const amberGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffbe64").multiplyScalar(1.6), toneMapped: false });
  const onAirRed = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff3a3a").multiplyScalar(2.2), toneMapped: false });
  const greenVu = new THREE.MeshBasicMaterial({ color: new THREE.Color("#4dff88").multiplyScalar(1.6), toneMapped: false });

  // Control room (north half) & live room (south half) floors
  addBox(B, darkFloor, SI.minX, SI.maxX, 0, 0.04, SI.minZ, -81.0);
  addBox(B, liveWood, SI.minX, SI.maxX, 0, 0.04, -80.5, SI.maxZ);
  addBox(B, darkFloor, 120.0, 124.0, 0, 0.04, -81.0, -80.5);

  // Acoustic partition wall with angled studio observation glass windows + glowing red ON AIR bar
  for (const [x0, x1] of [[SI.minX, 120.0], [124.0, SI.maxX]]) {
    addBox(B, acoustic, x0, x1, 0, 1.15, -81.0, -80.5);
    addBox(B, acoustic, x0, x1, 3.6, STUDIO.height, -81.0, -80.5);
    addBox(B, walnut, x0, x0 + 0.55, 1.15, 3.6, -81.0, -80.5);
    addBox(B, walnut, x1 - 0.55, x1, 1.15, 3.6, -81.0, -80.5);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - 1.1, 2.35, 0.08), glass);
    pane.position.set((x0 + x1) / 2, 2.38, -80.75);
    grp.add(pane);
  }
  addBox(B, acoustic, 120.0, 124.0, 3.2, STUDIO.height, -81.0, -80.5);
  addBox(B, onAirRed, 121.3, 122.7, 3.55, 3.82, -81.08, -80.98);
  addBox(B, onAirRed, 121.3, 122.7, 3.55, 3.82, -80.52, -80.42);

  // Control room: large analog mixing console, VU meter bridge, twin studio monitors, cyan underglow
  const cd = STUDIO_FURNITURE.consoleDesk;
  addBox(B, walnut, cd.minX, cd.maxX, 0, 0.84, cd.minZ, cd.maxZ);
  addBox(B, metal, cd.minX + 0.16, cd.maxX - 0.16, 0.84, 1.02, cd.minZ + 0.18, cd.maxZ - 0.25);
  addBox(B, metal, cd.minX + 0.2, cd.maxX - 0.2, 1.02, 1.38, cd.maxZ - 0.45, cd.maxZ - 0.08);
  for (let i = 0; i < 8; i++) {
    const vx = cd.minX + 0.55 + i * 0.62;
    addBox(B, i % 3 === 0 ? amberGlow : greenVu, vx - 0.18, vx + 0.18, 1.12, 1.28, cd.maxZ - 0.48, cd.maxZ - 0.44);
  }
  addBox(B, cyanGlow, cd.minX + 0.3, cd.maxX - 0.3, 0.14, 0.2, cd.minZ + 0.1, cd.minZ + 0.16);
  for (const mx of [119.3, 122.5]) {
    addBox(B, metal, mx - 0.22, mx + 0.22, 1.02, 1.48, cd.maxZ - 0.42, cd.maxZ - 0.04);
    B.add(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 14), amberGlow, [mx, 1.26, cd.maxZ - 0.43], [Math.PI / 2, 0, 0]);
  }

  // Outboard gear rack against west wall
  const or = STUDIO_FURNITURE.outboardRack;
  addBox(B, walnut, or.minX, or.maxX, 0, 1.95, or.minZ, or.maxZ);
  for (let r = 0; r < 4; r++) {
    addBox(B, metal, or.maxX - 0.06, or.maxX + 0.01, 0.3 + r * 0.4, 0.62 + r * 0.4, or.minZ + 0.25, or.maxZ - 0.25);
    addBox(B, r % 2 === 0 ? cyanGlow : amberGlow, or.maxX, or.maxX + 0.03, 0.43 + r * 0.4, 0.48 + r * 0.4, or.minZ + 0.5, or.maxZ - 0.5);
  }

  // Plush client leather couch along east wall
  const cc = STUDIO_FURNITURE.clientCouch;
  addBox(B, leather, cc.minX, cc.maxX, 0.1, 0.52, cc.minZ, cc.maxZ);
  addBox(B, leather, cc.maxX - 0.38, cc.maxX, 0.52, 1.08, cc.minZ, cc.maxZ);
  addBox(B, leather, cc.minX, cc.maxX, 0.52, 0.82, cc.minZ, cc.minZ + 0.32);
  addBox(B, leather, cc.minX, cc.maxX, 0.52, 0.82, cc.maxZ - 0.32, cc.maxZ);

  // Round 4 Phase 11: Control room soffit-mounted main monitors above observation window + corner bass traps
  for (const smx of [116.8, 127.2]) {
    addBox(B, acoustic, smx - 0.9, smx + 0.9, 3.65, 5.1, -81.25, -80.45);
    addBox(B, metal, smx - 0.55, smx + 0.55, 3.85, 4.9, -81.3, -81.15);
    B.add(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 16), amberGlow, [smx, 4.22, -81.31], [Math.PI / 2, 0, 0]);
    B.add(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 14), cyanGlow, [smx, 4.65, -81.31], [Math.PI / 2, 0, 0]);
  }
  // Corner bass traps in control room & live room
  for (const [bx, bz] of [[SI.minX + 0.35, SI.minZ + 0.35], [SI.maxX - 0.35, SI.minZ + 0.35], [SI.minX + 0.35, SI.maxZ - 0.35], [SI.maxX - 0.35, SI.maxZ - 0.35]]) {
    B.add(new THREE.CylinderGeometry(0.42, 0.42, 5.4, 6), acoustic, [bx, 2.7, bz]);
  }

  // Live room: wood-slat acoustic panels & quadratic diffusers on south, west & east walls
  for (let dx = SI.minX + 0.8; dx < SI.maxX - 0.6; dx += 0.55) {
    const depth = 0.12 + ((Math.round(dx * 3) % 4) * 0.045);
    addBox(B, walnut, dx, dx + 0.22, 0.5, 5.2, SI.maxZ - depth, SI.maxZ);
  }
  for (let dz = -79.8; dz < SI.maxZ - 0.8; dz += 0.7) {
    addBox(B, walnut, SI.minX, SI.minX + 0.12, 0.8, 4.8, dz, dz + 0.24);
    addBox(B, walnut, SI.maxX - 0.12, SI.maxX, 0.8, 4.8, dz, dz + 0.24);
  }

  // Live room instruments & warm woven rugs: drum kit, electric piano, guitars/bass + amps, vibraphone
  const ld = STUDIO_FURNITURE.liveDrums;
  addBox(B, std({ color: "#7a3832", roughness: 0.95 }), ld.minX + 0.2, ld.maxX - 0.1, 0.04, 0.07, ld.minZ + 0.2, ld.maxZ - 0.2);
  addBox(B, std({ color: "#2d4c5c", roughness: 0.95 }), 125.6, SI.maxX - 0.3, 0.04, 0.07, -76.2, SI.maxZ - 0.3);
  const drums = buildDrumKit();
  drums.scale.setScalar(0.18);
  drums.position.set(114.8, 0.06, -73.8);
  drums.rotation.y = Math.PI * 0.2;
  grp.add(drums);
  const ep = buildElectricPiano(0.25);
  ep.position.set(129.0, 0.04, -73.6);
  ep.rotation.y = Math.PI;
  grp.add(ep);
  // Vibraphone / vibes (gold resonator bars + tubular frame) beside live-room east rug
  const vibesGold = std({ color: "#d4a94e", metalness: 0.78, roughness: 0.26 });
  addBox(B, metal, 126.9, 128.4, 0.78, 0.86, -75.7, -75.15);
  for (let vi = 0; vi < 8; vi++) {
    const vx = 127.0 + vi * 0.17;
    addBox(B, vibesGold, vx, vx + 0.12, 0.86, 0.9, -75.65, -75.2 + vi * 0.02);
    B.add(new THREE.CylinderGeometry(0.032, 0.032, 0.42 - vi * 0.025, 8), M.brushedAlum, [vx + 0.06, 0.56, -75.42]);
  }
  // Studio guitar & bass stand + combo amp
  const gtrBody = std({ color: "#b64c34", roughness: 0.35 });
  const bassBody = std({ color: "#2d5c6c", roughness: 0.35 });
  addBox(B, metal, 129.5, 130.3, 0.04, 0.76, -75.6, -75.0);
  addBox(B, gtrBody, 128.6, 128.95, 0.25, 0.9, -75.45, -75.32);
  addBox(B, walnut, 128.73, 128.82, 0.9, 1.55, -75.42, -75.35);
  addBox(B, bassBody, 129.1, 129.42, 0.25, 0.96, -75.45, -75.32);
  addBox(B, walnut, 129.22, 129.3, 0.96, 1.7, -75.42, -75.35);

  // 3 Glass-walled iso booths: central vocal booth + west & east glass iso alcoves
  const vb = STUDIO_FURNITURE.vocalBooth;
  addBox(B, acoustic, vb.minX, vb.minX + 0.24, 0, 2.6, vb.minZ + 0.2, vb.maxZ);
  addBox(B, acoustic, vb.maxX - 0.24, vb.maxX, 0, 2.6, vb.minZ + 0.2, vb.maxZ);
  addBox(B, walnut, vb.minX, vb.maxX, 2.45, 2.65, vb.minZ + 0.2, vb.minZ + 0.36);
  const vocalGlass = new THREE.Mesh(new THREE.BoxGeometry(vb.maxX - vb.minX - 0.5, 2.1, 0.06), glass);
  vocalGlass.position.set((vb.minX + vb.maxX) / 2, 1.25, vb.minZ + 0.28);
  vocalGlass.userData.nonSolid = true;
  grp.add(vocalGlass);
  // West & east glass iso booth dividers flanking the drum and keys rooms
  for (const [ix, iz] of [[117.3, -74.6], [126.7, -74.6]]) {
    const isoPane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 2.6), glass);
    isoPane.position.set(ix, 1.35, iz);
    isoPane.userData.nonSolid = true;
    grp.add(isoPane);
    addBox(B, walnut, ix - 0.08, ix + 0.08, 0, 2.6, iz - 1.35, iz - 1.22);
    addBox(B, walnut, ix - 0.08, ix + 0.08, 0, 2.6, iz + 1.22, iz + 1.35);
    addBox(B, walnut, ix - 0.08, ix + 0.08, 2.48, 2.62, iz - 1.35, iz + 1.35);
  }
  B.add(new THREE.CylinderGeometry(0.025, 0.03, 1.65, 8), M.chrome, [122.0, 0.85, -72.8]);
  B.add(new THREE.CylinderGeometry(0.05, 0.045, 0.22, 12), M.brushedAlum, [122.0, 1.72, -72.8]);

  const ctrlLight = new THREE.PointLight("#ffcb8c", 28, 22, 1.5);
  ctrlLight.position.set(122, 5.2, -85.8);
  grp.add(ctrlLight);
  const liveLight = new THREE.PointLight("#ffd6a2", 34, 26, 1.4);
  liveLight.position.set(122, 5.4, -75.5);
  grp.add(liveLight);

  B.flush(grp);
  return { group: grp };
}

// ---------- 8. Music Hall (block-0-1, x=-135..-115, z=-91..-73, door faces north) ----------
export const MUSIC_HALL = {
  minX: -135, maxX: -115, minZ: -91, maxZ: -73,
  height: 9.2, wall: 0.4,
  doorMinX: -127, doorMaxX: -123, doorHeight: 3.6,
};
const MI = {
  minX: MUSIC_HALL.minX + MUSIC_HALL.wall, maxX: MUSIC_HALL.maxX - MUSIC_HALL.wall,
  minZ: MUSIC_HALL.minZ + MUSIC_HALL.wall, maxZ: MUSIC_HALL.maxZ - MUSIC_HALL.wall,
};
export const MUSIC_HALL_FURNITURE = {
  stage: aabb(-132.2, -117.8, -78.2, MI.maxZ, 2.2),
  pewsW: aabb(-132.4, -127.4, -85.8, -80.8, 1.05),
  pewsE: aabb(-122.6, -117.6, -85.8, -80.8, 1.05),
};

function buildMusicHall() {
  const grp = new THREE.Group();
  grp.name = "space-music-hall";
  const B = makeBatcher();
  const oakFloor = std({ map: woodTexture({ light: "#c79763", dark: "#7d5129", seed: 401, repeat: [6, 6] }), roughness: 0.48 });
  const warmTimber = std({ map: woodTexture({ light: "#9f6c3d", dark: "#563218", seed: 402, repeat: [4, 3] }), roughness: 0.52 });
  const darkWalnut = std({ map: woodTexture({ light: "#6c4223", dark: "#32190a", seed: 403 }), roughness: 0.45 });
  const ebony = std({ color: "#151316", roughness: 0.16, metalness: 0.18 });
  const brass = std({ color: "#cfa352", metalness: 0.82, roughness: 0.25 });
  const creamPlaster = std({ color: "#e8dac6", roughness: 0.86 });
  const goldenWindow = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd89b").multiplyScalar(1.35), toneMapped: false });

  // Warm oak nave floor + subtle central runner
  addBox(B, oakFloor, MI.minX, MI.maxX, 0, 0.04, MI.minZ, MI.maxZ);
  addBox(B, std({ color: "#7f3f34", roughness: 0.92 }), -126.2, -123.8, 0.04, 0.06, MI.minZ, -78.2);

  // Round 4 Phase 11: Warm wood-slat acoustic chamber panels + 4 subtle narrow stained-glass windows along side walls
  const stainedPalette = ["#d48a46", "#3e6c8e", "#4b7c62", "#b35848"].map((c) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.15), toneMapped: false })
  );
  const windowZs = [-87.4, -84.2, -81.0, -77.8];
  windowZs.forEach((wz, idx) => {
    // Narrow subtle leaded stained-glass windows (4 per side)
    for (const [x0, x1, gx0, gx1] of [[MI.minX, MI.minX + 0.14, MI.minX + 0.1, MI.minX + 0.17], [MI.maxX - 0.14, MI.maxX, MI.maxX - 0.17, MI.maxX - 0.1]]) {
      addBox(B, darkWalnut, x0, x1, 3.0, 6.9, wz - 0.36, wz + 0.36);
      for (let seg = 0; seg < 4; seg++) {
        const y0 = 3.15 + seg * 0.9;
        addBox(B, stainedPalette[(idx + seg) % stainedPalette.length], gx0, gx1, y0, y0 + 0.82, wz - 0.22, wz + 0.22);
      }
    }
  });
  // Wood-slat acoustic wall panels & cantilevered side concert balcony boxes
  for (let pz = MI.minZ + 1.2; pz < MI.maxZ - 1.2; pz += 0.9) {
    addBox(B, warmTimber, MI.minX, MI.minX + 0.1, 0.4, 2.7, pz, pz + 0.35);
    addBox(B, warmTimber, MI.maxX - 0.1, MI.maxX, 0.4, 2.7, pz, pz + 0.35);
  }
  // Side balcony boxes along east & west walls (above head height, y: 3.9..5.1)
  addBox(B, darkWalnut, MI.minX, MI.minX + 1.25, 3.9, 4.15, -88.0, -79.2);
  addBox(B, warmTimber, MI.minX + 1.15, MI.minX + 1.3, 4.15, 5.05, -88.0, -79.2);
  addBox(B, darkWalnut, MI.maxX - 1.25, MI.maxX, 3.9, 4.15, -88.0, -79.2);
  addBox(B, warmTimber, MI.maxX - 1.3, MI.maxX - 1.15, 4.15, 5.05, -88.0, -79.2);

  // Elevated concert chamber stage + faceted timber concert acoustic shell (organ pipes removed)
  const st = MUSIC_HALL_FURNITURE.stage;
  addBox(B, warmTimber, st.minX, st.maxX, 0, 0.58, st.minZ, st.maxZ);
  addBox(B, darkWalnut, st.minX + 0.2, st.maxX - 0.2, 0.58, 0.64, st.minZ, st.minZ + 0.18);
  // Concert acoustic shell: 5 angled timber reflector walls curving around the rear of the stage + overhead acoustic canopy baffles
  const shellAngles = [
    [-130.8, -74.3, 0.48], [-128.1, -73.8, 0.22], [-125.0, -73.6, 0],
    [-121.9, -73.8, -0.22], [-119.2, -74.3, -0.48],
  ];
  for (const [sx, sz, rotY] of shellAngles) {
    B.add(new THREE.BoxGeometry(3.0, 4.8, 0.18), warmTimber, [sx, 3.0, sz], [0, rotY, 0]);
    B.add(new THREE.BoxGeometry(2.7, 0.14, 0.22), brass, [sx, 5.3, sz], [0, rotY, 0]);
  }
  for (let cy = 0; cy < 3; cy++) {
    B.add(new THREE.BoxGeometry(11.6 - cy * 1.1, 0.14, 1.3), warmTimber, [-125.0, 6.2 + cy * 0.45, -75.4 - cy * 1.0], [0.22, 0, 0]);
  }
  // Concert grand piano (ebony body, open lid, ivory keys, brass pedals, bench)
  addBox(B, ebony, -126.8, -123.2, 1.18, 1.48, -76.9, -74.6);
  addBox(B, ebony, -126.8, -123.2, 1.48, 1.54, -76.2, -74.6);
  B.add(new THREE.BoxGeometry(3.4, 0.06, 2.0), ebony, [-125.0, 1.95, -75.5], [-0.36, 0, 0]);
  B.add(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 8), brass, [-123.6, 1.82, -76.2], [0, 0, -0.15]);
  for (const [lx, lz] of [[-126.5, -74.9], [-123.5, -74.9], [-125.0, -76.6]]) {
    addBox(B, ebony, lx - 0.09, lx + 0.09, 0.58, 1.18, lz - 0.09, lz + 0.09);
  }
  addBox(B, creamPlaster, -126.5, -123.5, 1.24, 1.32, -77.12, -76.85);
  addBox(B, darkWalnut, -125.8, -124.2, 0.58, 1.02, -77.85, -77.35);
  B.add(new THREE.CylinderGeometry(0.24, 0.3, 0.82, 12), warmTimber, [-121.4, 1.22, -76.2]);
  B.add(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 8), darkWalnut, [-121.4, 1.82, -76.2]);
  for (const mx of [-129.4, -120.2]) {
    B.add(new THREE.CylinderGeometry(0.025, 0.03, 1.1, 8), brass, [mx, 1.12, -76.6]);
    B.add(new THREE.BoxGeometry(0.55, 0.36, 0.04), darkWalnut, [mx, 1.68, -76.6], [0.4, 0, 0]);
  }

  // Two symmetrical banks of raked concert theater seating (stepped oak risers + velvet seats + walnut armrests)
  const velvet = std({ color: "#68262e", roughness: 0.88 });
  for (const bank of [MUSIC_HALL_FURNITURE.pewsW, MUSIC_HALL_FURNITURE.pewsE]) {
    for (let row = 0; row < 3; row++) {
      const rz = bank.minZ + 0.75 + row * 1.7;
      const tierY = (2 - row) * 0.16; // raked upward toward the back of the hall
      addBox(B, oakFloor, bank.minX, bank.maxX, 0, tierY + 0.04, rz - 0.75, rz + 0.75);
      const seatCount = 6;
      const seatW = (bank.maxX - bank.minX - 0.4) / seatCount;
      for (let s = 0; s < seatCount; s++) {
        const sx0 = bank.minX + 0.2 + s * seatW;
        const sx1 = sx0 + seatW - 0.08;
        addBox(B, velvet, sx0, sx1, tierY + 0.38, tierY + 0.52, rz - 0.24, rz + 0.24);
        addBox(B, velvet, sx0, sx1, tierY + 0.52, tierY + 1.02, rz - 0.28, rz - 0.14);
        addBox(B, darkWalnut, sx0 - 0.03, sx0 + 0.03, tierY + 0.04, tierY + 0.66, rz - 0.26, rz + 0.22);
      }
      addBox(B, darkWalnut, bank.maxX - 0.22, bank.maxX - 0.16, tierY + 0.04, tierY + 0.66, rz - 0.26, rz + 0.22);
    }
  }

  // Ribbed vaulted wooden arches overhead (attached to roofs so they hide cleanly when inside)
  const arches = new THREE.Group();
  arches.name = "music-hall-arches";
  const archGeo = new THREE.TorusGeometry(9.3, 0.24, 8, 28, Math.PI);
  for (const az of [-87.5, -83.5, -79.5, -75.5]) {
    const a = new THREE.Mesh(archGeo, darkWalnut);
    a.position.set(-125.0, 5.2, az);
    arches.add(a);
  }
  grp.add(arches);

  // Warm golden-hour natural interior lighting (no neon)
  const stageLight = new THREE.PointLight("#ffd08e", 38, 28, 1.4);
  stageLight.position.set(-125.0, 7.2, -76.0);
  grp.add(stageLight);
  const naveLight = new THREE.PointLight("#ffc478", 32, 30, 1.4);
  naveLight.position.set(-125.0, 6.8, -84.0);
  grp.add(naveLight);

  B.flush(grp);
  return { group: grp, roofs: [arches] };
}

// ---------- registry ----------
export const NEW_SPACES = {
  hall: {
    interior: MI,
    ceiling: MUSIC_HALL.height,
    extents: [box(MUSIC_HALL.minX, MUSIC_HALL.maxX, MUSIC_HALL.minZ, MUSIC_HALL.maxZ)],
    colliders: Object.values(MUSIC_HALL_FURNITURE),
    shell: {
      box: box(MUSIC_HALL.minX, MUSIC_HALL.maxX, MUSIC_HALL.minZ, MUSIC_HALL.maxZ),
      height: MUSIC_HALL.height,
      wall: MUSIC_HALL.wall,
      door: { side: "minZ", from: MUSIC_HALL.doorMinX, to: MUSIC_HALL.doorMaxX, height: MUSIC_HALL.doorHeight },
      style: "stone",
    },
    build: buildMusicHall,
  },
  "recording-studio": {
    interior: SI,
    ceiling: STUDIO.height,
    extents: [box(STUDIO.minX, STUDIO.maxX, STUDIO.minZ, STUDIO.maxZ)],
    colliders: Object.values(STUDIO_FURNITURE),
    shell: {
      box: box(STUDIO.minX, STUDIO.maxX, STUDIO.minZ, STUDIO.maxZ),
      height: STUDIO.height,
      wall: STUDIO.wall,
      door: { side: "minZ", from: STUDIO.doorMinX, to: STUDIO.doorMaxX, height: STUDIO.doorHeight },
      style: "concrete",
    },
    build: buildRecordingStudio,
  },
  "coffee-shop": {
    interior: CI,
    ceiling: COFFEE.height,
    extents: [box(COFFEE.minX, COFFEE.maxX, COFFEE.minZ, COFFEE.maxZ)],
    colliders: [...coffeeWalls(), ...Object.values(COFFEE_FURNITURE)],
    tower: { box: box(COFFEE.minX, COFFEE.maxX, COFFEE.minZ, COFFEE.maxZ), base: COFFEE.height, top: COFFEE.towerTop },
    build: buildCoffeeShop,
  },
  gym: {
    interior: GI,
    ceiling: GYM.height,
    extents: [box(GYM.minX, GYM.maxX, GYM.minZ, GYM.maxZ)],
    colliders: Object.values(GYM_EQUIPMENT),
    shell: {
      box: box(GYM.minX, GYM.maxX, GYM.minZ, GYM.maxZ),
      height: GYM.height,
      wall: GYM.wall,
      door: { side: "maxZ", from: GYM.doorMinX, to: GYM.doorMaxX, height: GYM.doorHeight },
      style: "brick",
    },
    build: buildGym,
  },
  library: {
    interior: LI,
    ceiling: LIBRARY.height,
    extents: [box(LIBRARY.minX, LIBRARY.maxX, LIBRARY.minZ, LIBRARY.maxZ)],
    colliders: Object.values(LIBRARY_FURNITURE),
    shell: {
      box: box(LIBRARY.minX, LIBRARY.maxX, LIBRARY.minZ, LIBRARY.maxZ),
      height: LIBRARY.height,
      wall: LIBRARY.wall,
      door: { side: "minX", from: LIBRARY.doorMinZ, to: LIBRARY.doorMaxZ, height: LIBRARY.doorHeight },
      style: "stone",
    },
    build: buildLibrary,
  },
  "juice-bar": {
    interior: JI,
    ceiling: JUICE.height,
    extents: [box(JUICE.minX, JUICE.maxX, JUICE.minZ, JUICE.maxZ)],
    colliders: Object.values(JUICE_FURNITURE),
    shell: {
      box: box(JUICE.minX, JUICE.maxX, JUICE.minZ, JUICE.maxZ),
      height: JUICE.height,
      wall: JUICE.wall,
      door: { side: "maxX", from: JUICE.doorMinZ, to: JUICE.doorMaxZ, height: JUICE.doorHeight },
      style: "concrete",
    },
    build: buildJuiceBar,
  },
  "farmers-market": {
    interior: MARKET_BOUNDS,
    extents: [box(MARKET_BOUNDS.minX, MARKET_BOUNDS.maxX, MARKET_BOUNDS.minZ, MARKET_BOUNDS.maxZ)],
    colliders: Object.values(MARKET_STALLS),
    build: buildFarmersMarket,
  },
  "vegetable-garden": {
    interior: GARDEN_BOUNDS,
    extents: [box(GARDEN_BOUNDS.minX, GARDEN_BOUNDS.maxX, GARDEN_BOUNDS.minZ, GARDEN_BOUNDS.maxZ)],
    colliders: Object.values(GARDEN_ITEMS),
    build: buildVegetableGarden,
  },
  "rooftop-pool": {
    interior: POOL_SITE,
    extents: [POOL_SITE],
    colliders: ROOFTOP_POOL_COLLIDERS,
    ground: rooftopPoolGround,
    build: buildRooftopPool,
  },
  "the-boardwalk": {
    interior: RIVER_WALK,
    extents: [],
    colliders: RIVER_WALK_COLLIDERS,
    build: buildRiverWalk,
  },
  greenbelt: {
    interior: GREENBELT,
    extents: [],
    colliders: GREENBELT_COLLIDERS,
    ground: greenbeltGround,
    build: buildGreenbelt,
  },
};

/** Solid boxes per new space (design coordinates), merged into spaceColliders. */
export const newColliders = Object.fromEntries(Object.entries(NEW_SPACES).map(([slug, s]) => [slug, s.colliders]));
export const newGround = Object.fromEntries(Object.entries(NEW_SPACES).filter(([, s]) => s.ground).map(([slug, s]) => [slug, s.ground]));

/** Groups and hiding roofs of every new space, merged into buildSpaces(). */
export function buildNewSpaces(M = getInstrumentMaterials()) {
  const groups = {};
  const roofs = {};
  const anims = {};
  for (const [slug, s] of Object.entries(NEW_SPACES)) {
    const built = s.build(M);
    groups[slug] = built.group;
    if (built.roofs?.length) roofs[slug] = built.roofs;
    if (built.coffeeAnim) anims[slug] = { coffeeAnim: built.coffeeAnim };
    if (built.gymAnim) anims[slug] = { gymAnim: built.gymAnim };
  }
  return { groups, roofs, anims };
}
