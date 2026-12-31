import * as THREE from "three";
import { palette } from "../config.js";
import { woodTexture, concreteTexture, glowTexture, rng } from "./textures.js";
import { getInstrumentMaterials } from "./instruments.js";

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

// ---------- Gym: brick warehouse on the clean block beside the east park ----------
export const GYM = {
  minX: 62,
  maxX: 84,
  minZ: 75,
  maxZ: 91,
  wall: 0.4,
  height: 7,
  doorMinX: 71,
  doorMaxX: 75,
  doorHeight: 3.8,
};
const GI = inset(GYM, GYM.wall);

const GYM_EQUIPMENT = {
  squatRack: aabb(64.3, 66.7, GI.minZ, 77.0, 2.5),
  plateTree: aabb(68.6, 69.4, GI.minZ, 76.2, 1.3),
  kettlebells: aabb(76.0, 80.0, GI.minZ, 76.2, 1.0),
  dumbbells: aabb(GI.minX, 63.4, 80.0, 86.0, 1.0),
  bench: aabb(65.4, 66.4, 82.0, 83.6, 1.1),
  rowerA: aabb(81.2, GI.maxX, 80.0, 80.7, 1.0),
  rowerB: aabb(81.2, GI.maxX, 82.7, 83.4, 1.0),
  bikeA: aabb(77.5, 78.2, 89.2, GI.maxZ, 1.4),
  bikeB: aabb(80.2, 80.9, 89.2, GI.maxZ, 1.4),
  cooler: aabb(GI.minX, 63.2, 89.8, GI.maxZ, 1.3),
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

  B.flush(grp);
  return { group: grp };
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

  B.flush(grp);
  return { group: grp, roofs: [lamps] };
}

// ---------- registry ----------
export const NEW_SPACES = {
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
};

/** Solid boxes per new space (design coordinates), merged into spaceColliders. */
export const newColliders = Object.fromEntries(Object.entries(NEW_SPACES).map(([slug, s]) => [slug, s.colliders]));

/** Groups and hiding roofs of every new space, merged into buildSpaces(). */
export function buildNewSpaces(M = getInstrumentMaterials()) {
  const groups = {};
  const roofs = {};
  for (const [slug, s] of Object.entries(NEW_SPACES)) {
    const built = s.build(M);
    groups[slug] = built.group;
    if (built.roofs?.length) roofs[slug] = built.roofs;
  }
  return { groups, roofs };
}
