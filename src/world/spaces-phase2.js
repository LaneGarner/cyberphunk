import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { palette } from "../config.js";
import { woodTexture, brickTexture, concreteTexture, glowTexture, rng } from "./textures.js";
import {
  getInstrumentMaterials,
  buildStratStyleGuitar,
  buildPBassStyleBass,
  buildComboAmp,
  buildHeadAndCab,
  buildElectricPiano,
  buildDrumKit,
} from "./instruments.js";

// The five Phase-2 walkable spaces, built in their design coordinates (city.js moves
// each into its building). Repeated props are
// instanced (one draw call per geometry + material pair) and every geometry, material
// and canvas texture lives on a mesh under the returned group, so disposeObject()
// frees all of it on realm switches.

export const CLUB = {
  minX: -63,
  maxX: -41,
  minZ: -59.6,
  maxZ: -41,
  wall: 0.45,
  height: 5,
  doorMinX: -55,
  doorMaxX: -49,
  stoopY: 1.1,
  entryMaxZ: -38,
  stoopMaxZ: -39.5,
  descentMinZ: -44.5,
};

export const STATION = {
  deck: { minX: 52, maxX: 60, minZ: -16, maxZ: 16, y: 4.5 },
  ramp: { minX: 40, maxX: 52, minZ: -14, maxZ: -10.5 },
  hall: { minZ: -16, maxZ: -11 },
  edgeX: 59.6,
  rails: [61.4, 63.1],
  trackX: 62.25,
  trackMinZ: -16.4,
  trackMaxZ: 16.4,
  canopyY: 8.1,
};

export const PLAZA = { minX: -14, maxX: 14, minZ: -62, maxZ: -38, fountain: [0, -50], basinR: 4.25 };

// The pier reaches out over the open river from the boardwalk; `hall` is the strip of
// river round it (seawall stubs either side of the entrance at seawallZ).
export const PIER = {
  minX: -28.4,
  maxX: -19.6,
  cx: -24,
  minZ: 36,
  maxZ: 49.4,
  y: 0.65,
  rampMinZ: 34.5,
  rampMaxZ: 36.5,
  seawallZ: 35.5,
  lighthouse: [-24, 46.5],
  hall: { minX: -33, maxX: -15, minZ: 32.6, maxZ: 52.4, wall: 0.4 },
};

const PIER_BENCH_Z = 41;

export const PAWN = { minX: 44, maxX: 60, minZ: -58, maxZ: -42, wall: 0.4, height: 6.4, doorMinX: 49, doorMaxX: 55 };

function aabb(minX, maxX, minZ, maxZ, height) {
  return { minX, maxX, minZ, maxZ, height };
}

// ---------- collision ----------
const CT = CLUB.wall;
const PT = PAWN.wall;
const D = STATION.deck;

function column(x, z, half, height) {
  return aabb(x - half, x + half, z - half, z + half, height);
}

// DJ table (same size as before), the speaker stacks either side with walk-round gaps, and
// the bar along the east wall: back shelf, a walkable aisle behind the counter, the counter
// and a row of landable stools in front of it.
export const DJ = { minX: -54.5, maxX: -49.5, minZ: -55.4, maxZ: -53.6 };
export const SPEAKERS = [-58.6, -47.6].map((x0) => ({ minX: x0, maxX: x0 + 2.2, minZ: -56.55, maxZ: -54.4 }));
export const BAR = {
  shelf: { minX: CLUB.maxX - CLUB.wall - 0.4, maxX: CLUB.maxX - CLUB.wall, minZ: -55, maxZ: -44.5, height: 2.4 },
  counter: { minX: -44.5, maxX: -43.85, minZ: -54.4, maxZ: -45.2, height: 1.1 },
  stoolX: -45.15,
  stoolZ: [-53.8, -52.6, -51.4, -50.2, -49, -47.8, -46.6, -45.4],
  stoolHalf: 0.25,
  stoolY: 0.78,
};

const DECK_BENTS = [-10, 10, 15.4];
// The loop viaduct carries the track outside the hall, so the hall has no track-only bents.
const TRACK_BENTS = [];
const ARCADE_Z = [-60, -56, -52, -48, -44, -40];
const ARCADE_BENCH_Z = [-58, -50, -42];
const PLAZA_LAMPS = [[-9.5, -60.5], [9.5, -60.5], [-9.5, -39.5], [9.5, -39.5]];

export const phase2Colliders = {
  // Underground club shell, columns, ramp rails, DJ booth, speaker stacks, banquettes
  "underground-club": [
    aabb(CLUB.minX, CLUB.doorMinX, CLUB.maxZ - CT, CLUB.maxZ, CLUB.height),
    aabb(CLUB.doorMaxX, CLUB.maxX, CLUB.maxZ - CT, CLUB.maxZ, CLUB.height),
    aabb(CLUB.minX, CLUB.minX + CT, CLUB.minZ, CLUB.maxZ, CLUB.height),
    aabb(CLUB.maxX - CT, CLUB.maxX, CLUB.minZ, CLUB.maxZ, CLUB.height),
    aabb(CLUB.minX, CLUB.maxX, CLUB.minZ, CLUB.minZ + CT, CLUB.height),
    column(-56.8, -47, 0.45, CLUB.height),
    column(-47.2, -47, 0.45, CLUB.height),
    column(-56.8, -52.5, 0.45, CLUB.height),
    column(-47.2, -52.5, 0.45, CLUB.height),
    aabb(CLUB.doorMinX - 0.25, CLUB.doorMinX, CLUB.descentMinZ, CLUB.maxZ, 1.0),
    aabb(CLUB.doorMaxX, CLUB.doorMaxX + 0.25, CLUB.descentMinZ, CLUB.maxZ, 1.0),
    aabb(DJ.minX, DJ.maxX, DJ.minZ, DJ.maxZ, 1.2),
    ...SPEAKERS.map((sp) => aabb(sp.minX, sp.maxX, sp.minZ, sp.maxZ, 3.8)),
    aabb(CLUB.minX + CT, CLUB.minX + CT + 2.25, -55.2, -43.8, 1.2),
    // Three brass cocktail tables along the west banquette
    ...[-53.23, -49.5, -45.77].map((z) => {
      const tx = CLUB.minX + CT + 1.75;
      return aabb(tx - 0.42, tx + 0.42, z - 0.42, z + 0.42, 0.72);
    }),
    // Bar: back shelf, counter, stools (landable seats)
    { ...BAR.shelf },
    { ...BAR.counter },
    ...BAR.stoolZ.map((z) => aabb(BAR.stoolX - BAR.stoolHalf, BAR.stoolX + BAR.stoolHalf, z - BAR.stoolHalf, z + BAR.stoolHalf, BAR.stoolY)),
  ],

  // Elevated platform: ticket hall under the north deck, deck + track piers (the hall
  // floor stays open underneath), canopy columns standing on the deck piers
  "elevated-train-platform": [
    aabb(D.minX, D.maxX, STATION.hall.minZ, STATION.hall.maxZ, D.y),
    ...DECK_BENTS.flatMap((z) => [column(53, z, 0.4, STATION.canopyY), column(59, z, 0.4, D.y), column(STATION.trackX, z, 0.5, 4.2)]),
    ...TRACK_BENTS.map((z) => column(STATION.trackX, z, 0.5, 4.2)),
    column(53, -15.4, 0.4, STATION.canopyY),
    // Wooden station benches on the elevated deck
    ...[-7.5, -3.5, 3.5, 7.5, 12.6].map((z) => ({
      minX: 54.85, maxX: 55.55, minZ: z - 1.22, maxZ: z + 1.22, minY: D.y, height: D.y + 0.9,
    })),
  ],



  // Pier: basin wall either side of the pier entrance, pier side rails, end rail, lighthouse, benches
  "pier-lighthouse": [
    aabb(PIER.hall.minX, PIER.minX, PIER.seawallZ - 0.5, PIER.seawallZ + 0.5, 1.4),
    aabb(PIER.maxX, PIER.hall.maxX, PIER.seawallZ - 0.5, PIER.seawallZ + 0.5, 1.4),
    aabb(PIER.minX - 0.6, PIER.minX, PIER.minZ, PIER.maxZ + 0.6, 1.8),
    aabb(PIER.maxX, PIER.maxX + 0.6, PIER.minZ, PIER.maxZ + 0.6, 1.8),
    aabb(PIER.minX - 0.6, PIER.maxX + 0.6, PIER.maxZ, PIER.maxZ + 0.6, 1.8),
    aabb(PIER.lighthouse[0] - 2.6, PIER.lighthouse[0] + 2.6, PIER.lighthouse[1] - 2.6, PIER.lighthouse[1] + 2.6, 18),
    { minX: PIER.cx - 4.15, maxX: PIER.cx - 3.25, minZ: PIER_BENCH_Z - 1.2, maxZ: PIER_BENCH_Z + 1.2, minY: PIER.y, height: PIER.y + 0.95 },
    { minX: PIER.cx + 3.25, maxX: PIER.cx + 4.15, minZ: PIER_BENCH_Z - 1.2, maxZ: PIER_BENCH_Z + 1.2, minY: PIER.y, height: PIER.y + 0.95 },
  ],

  // Pawn shop shell (wide entrance), window displays, counter, amp stack, drum/piano corner, wall racks
  "music-store": [
    aabb(PAWN.minX, PAWN.doorMinX, PAWN.maxZ - PT, PAWN.maxZ, PAWN.height),
    aabb(PAWN.doorMaxX, PAWN.maxX, PAWN.maxZ - PT, PAWN.maxZ, PAWN.height),
    aabb(PAWN.minX, PAWN.minX + PT, PAWN.minZ, PAWN.maxZ, PAWN.height),
    aabb(PAWN.maxX - PT, PAWN.maxX, PAWN.minZ, PAWN.maxZ, PAWN.height),
    aabb(PAWN.minX, PAWN.maxX, PAWN.minZ, PAWN.minZ + PT, PAWN.height),
    aabb(44.4, 48.6, -43.6, -42.4, 1.0),
    aabb(55.4, 59.6, -43.6, -42.4, 1.0),
    aabb(53.2, 58.6, -51.6, -50.4, 1.1),
    aabb(58.4, 59.6, -49.6, -44.2, 2.2),
    { ...aabb(54.8, 59.6, -57.6, -53, 1.8), gearSound: "snare" },
    aabb(46.2, 50.4, -48.0, -47.0, 1.08),
    aabb(46.2, 48.0, -57.1, -56.1, 1.28),
    aabb(50.4, 52.0, -56.8, -56.3, 1.26),
    aabb(44.4, 44.85, -56.2, -44.2, 2.6),
    aabb(44.4, 54.6, -57.6, -57.15, 2.6),
    aabb(45.9, 49.0, -49.0, -47.9, 1.3),
    aabb(45.6, 48.0, -52.2, -50.0, 1.9),
    aabb(48.35, 49.05, -54.25, -52.75, 1.2),
    aabb(45.75, 46.95, -54.35, -53.15, 0.6),
  ],
};

/**
 * Walkable heights per Phase-2 space (design coordinates), or null for the plain floor.
 * `fromY` is the player's current ground height: the elevated deck only counts as
 * ground when you are already up on it (via the ramp), so the hall floor under the
 * deck stays walkable.
 */
export const phase2Ground = {
  "underground-club"(x, z) {
    if (x < CLUB.doorMinX || x > CLUB.doorMaxX) return null;
    if (z > CLUB.stoopMaxZ && z <= CLUB.entryMaxZ) return (CLUB.stoopY * (CLUB.entryMaxZ - z)) / (CLUB.entryMaxZ - CLUB.stoopMaxZ);
    if (z >= CLUB.maxZ && z <= CLUB.stoopMaxZ) return CLUB.stoopY;
    if (z >= CLUB.descentMinZ && z < CLUB.maxZ) return (CLUB.stoopY * (z - CLUB.descentMinZ)) / (CLUB.maxZ - CLUB.descentMinZ);
    return null;
  },
  "elevated-train-platform"(x, z, fromY = Infinity) {
    if (x >= D.minX && x <= D.maxX && z >= D.minZ && z <= D.maxZ) return fromY > D.y / 2 ? D.y : null;
    const r = STATION.ramp;
    if (x >= r.minX && x < r.maxX && z >= r.minZ && z <= r.maxZ) return ((x - r.minX) / (r.maxX - r.minX)) * D.y;
    return null;
  },
  "pier-lighthouse"(x, z) {
    if (x < PIER.minX || x > PIER.maxX) return null;
    if (z >= PIER.rampMinZ && z < PIER.rampMaxZ) return ((z - PIER.rampMinZ) / (PIER.rampMaxZ - PIER.rampMinZ)) * PIER.y;
    if (z >= PIER.rampMaxZ && z <= PIER.maxZ) return PIER.y;
    return null;
  },
};

// Train timetable: dwell at the platform, run out to a terminus, lay over, return.
const TRAIN_LEG = 9;
const TRAIN_DWELL = 7;
const TRAIN_LAYOVER = 5;
const TRAIN_REACH = 31;
const TRAIN_CYCLE = 2 * (TRAIN_DWELL + 2 * TRAIN_LEG + TRAIN_LAYOVER);

function ease(t) {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

export function trainZAt(seconds) {
  let t = ((seconds % TRAIN_CYCLE) + TRAIN_CYCLE) % TRAIN_CYCLE;
  for (const dir of [1, -1]) {
    if (t < TRAIN_DWELL) return 0;
    t -= TRAIN_DWELL;
    if (t < TRAIN_LEG) return dir * TRAIN_REACH * ease(t / TRAIN_LEG);
    t -= TRAIN_LEG;
    if (t < TRAIN_LAYOVER) return dir * TRAIN_REACH;
    t -= TRAIN_LAYOVER;
    if (t < TRAIN_LEG) return dir * TRAIN_REACH * (1 - ease(t / TRAIN_LEG));
    t -= TRAIN_LEG;
  }
  return 0;
}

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
  return addMesh(
    parent,
    new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ),
    mat,
    [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2],
    [0, 0, 0],
    cast
  );
}

function std(params) {
  return new THREE.MeshStandardMaterial(params);
}

function glowMat(color, intensity = 1) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false });
}

function glassMat(tint = "#e6cfb6", opacity = 0.2) {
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

function haloMat(color, opacity) {
  return new THREE.SpriteMaterial({ map: glowTexture(color), transparent: true, opacity, depthWrite: false });
}

function halo(parent, mat, pos, sx, sy = sx) {
  const s = new THREE.Sprite(mat);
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

// Groups identical geometry + material placements into one InstancedMesh each.
function makeBatcher() {
  const groups = new Map();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  return {
    add(geo, mat, base, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
      const key = `${geo.uuid}|${mat.uuid}`;
      let g = groups.get(key);
      if (!g) {
        g = { geo, mat, list: [] };
        groups.set(key, g);
      }
      e.set(rot[0], rot[1], rot[2]);
      q.setFromEuler(e);
      v.set(pos[0], pos[1], pos[2]);
      s.set(scl[0], scl[1], scl[2]);
      const local = new THREE.Matrix4().compose(v, q, s);
      g.list.push(base ? new THREE.Matrix4().multiplyMatrices(base, local) : local);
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

function frame(x, y, z, rotY = 0, scale = 1) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
    new THREE.Vector3(scale, scale, scale)
  );
}

// Collapses a procedural instrument into one merged geometry per material, so many
// copies can be instanced cheaply. Multi-material meshes are skipped.
function bakeByMaterial(root) {
  root.updateMatrixWorld(true);
  const byMat = new Map();
  root.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.morphAttributes = {};
    g.clearGroups();
    g.applyMatrix4(o.matrixWorld);
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g);
  });
  const parts = [];
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (merged) parts.push({ geo: merged, mat });
  }
  return parts;
}

function placeBaked(B, parts, base, swap) {
  for (const { geo, mat } of parts) B.add(geo, swap?.get(mat) ?? mat, base);
}

function wallMounted(build) {
  const root = build();
  if (root.children[1]) root.remove(root.children[1]);
  return bakeByMaterial(root);
}

function sloped(parent, mat, width, x0, y0, x1, y1, z0, z1, thickness = 0.2) {
  // Ramp slab along X from (x0, y0) to (x1, y1), spanning z0..z1.
  const run = x1 - x0;
  const len = Math.hypot(run, y1 - y0);
  const m = addMesh(parent, new THREE.BoxGeometry(len, thickness, z1 - z0), mat, [(x0 + x1) / 2, (y0 + y1) / 2 - thickness / 2, (z0 + z1) / 2], [0, 0, Math.atan2(y1 - y0, run)]);
  return m;
}

function slopedZ(parent, mat, x0, x1, z0, y0, z1, y1, thickness = 0.2) {
  // Ramp slab along Z from (z0, y0) to (z1, y1), spanning x0..x1.
  const run = z1 - z0;
  const len = Math.hypot(run, y1 - y0);
  return addMesh(parent, new THREE.BoxGeometry(x1 - x0, thickness, len), mat, [(x0 + x1) / 2, (y0 + y1) / 2 - thickness / 2, (z0 + z1) / 2], [-Math.atan2(y1 - y0, run), 0, 0]);
}

// Glass panel + steel top rail between two points (optionally sloped).
function railRun(parent, K, x1, z1, x2, z2, y1, y2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const L = Math.hypot(dx, dz);
  const g = new THREE.Group();
  g.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
  g.rotation.order = "YXZ";
  g.rotation.y = -Math.atan2(dz, dx);
  g.rotation.z = Math.atan2(y2 - y1, L);
  const Ls = Math.hypot(L, y2 - y1);
  addMesh(g, new THREE.PlaneGeometry(Ls, 0.9), K.railGlass, [0, 0.52, 0]);
  addMesh(g, new THREE.BoxGeometry(Ls, 0.06, 0.08), K.railSteel, [0, 1.02, 0]);
  addMesh(g, new THREE.BoxGeometry(Ls, 0.04, 0.05), K.railSteel, [0, 0.06, 0]);
  parent.add(g);
}

function fabricStripes(colors, stripes = 8) {
  return canvasTexture(256, 64, (g, w, h) => {
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = colors[i % colors.length];
      g.fillRect(i * sw, 0, sw, h);
    }
    g.fillStyle = "rgba(0,0,0,0.12)";
    for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
  });
}

// ---------- 2. Underground Club ----------
function buildClub(K) {
  const grp = new THREE.Group();
  grp.name = "space-underground-club";
  const C = CLUB;
  const T = C.wall;
  const H = C.height;
  const B = makeBatcher();
  const cx = (C.minX + C.maxX) / 2;
  const cz = (C.minZ + C.maxZ) / 2;

  const brick = std({ map: brickTexture({ base: "#4e2f33", mortar: "#22161a", repeat: [7, 2.2], seed: 33 }), roughness: 0.88 });
  const brickCol = std({ map: brickTexture({ base: "#5a3436", mortar: "#22161a", repeat: [0.8, 2.6], seed: 34 }), roughness: 0.88 });
  const innerWall = std({ color: "#3b2733", roughness: 0.9 });
  const floor = std({ map: concreteTexture({ repeat: [5, 5], seed: 44 }), color: "#5e464c", roughness: 0.38, metalness: 0.22 });
  addMesh(grp, new THREE.PlaneGeometry(C.maxX - C.minX - 2 * T, C.maxZ - C.minZ - 2 * T), floor, [cx, 0.02, cz], [-Math.PI / 2, 0, 0]);

  boxBetween(grp, brick, C.minX, C.minX + T, 0, H, C.minZ, C.maxZ, true);
  boxBetween(grp, brick, C.maxX - T, C.maxX, 0, H, C.minZ, C.maxZ, true);
  boxBetween(grp, brick, C.minX, C.maxX, 0, H, C.minZ, C.minZ + T, true);
  boxBetween(grp, brick, C.minX, C.doorMinX, 0, H, C.maxZ - T, C.maxZ, true);
  boxBetween(grp, brick, C.doorMaxX, C.maxX, 0, H, C.maxZ - T, C.maxZ, true);
  boxBetween(grp, brick, C.doorMinX, C.doorMaxX, 3.5, H, C.maxZ - T, C.maxZ, true);
  const skinZ = new THREE.PlaneGeometry(C.maxZ - C.minZ - 2 * T, H);
  addMesh(grp, skinZ, innerWall, [C.minX + T + 0.01, H / 2, cz], [0, Math.PI / 2, 0]);
  addMesh(grp, skinZ, innerWall, [C.maxX - T - 0.01, H / 2, cz], [0, -Math.PI / 2, 0]);
  addMesh(grp, new THREE.PlaneGeometry(C.maxX - C.minX - 2 * T, H), innerWall, [cx, H / 2, C.minZ + T + 0.01]);

  // Raised brick stoop, short entry ramp up from the street, then a wide ramp descending inside
  const stone = std({ color: "#4a3a3c", roughness: 0.55, metalness: 0.15 });
  const stoopBrick = std({ map: brickTexture({ base: "#5c3532", mortar: "#22161a", repeat: [3, 0.6], seed: 35 }), roughness: 0.85 });
  boxBetween(grp, stoopBrick, C.doorMinX, C.doorMaxX, 0, C.stoopY, C.maxZ, C.stoopMaxZ, true);
  slopedZ(grp, stone, C.doorMinX, C.doorMaxX, C.entryMaxZ, 0, C.stoopMaxZ, C.stoopY);
  slopedZ(grp, stone, C.doorMinX, C.doorMaxX, C.descentMinZ, 0, C.maxZ, C.stoopY);
  for (const [x0, x1] of [[C.doorMinX - 0.3, C.doorMinX], [C.doorMaxX, C.doorMaxX + 0.3]]) {
    boxBetween(grp, stoopBrick, x0, x1, 0, C.stoopY + 0.55, C.maxZ, C.stoopMaxZ);
    boxBetween(grp, brick, x0 + 0.05, x1 - 0.05, 0, 1.0, C.descentMinZ, C.maxZ - T);
  }
  // Brass handrails following the descent
  const brass = std({ color: "#b98a4e", metalness: 0.85, roughness: 0.3 });
  for (const x of [C.doorMinX + 0.12, C.doorMaxX - 0.12]) {
    const len = Math.hypot(C.maxZ - C.descentMinZ, C.stoopY);
    addMesh(grp, new THREE.CylinderGeometry(0.035, 0.035, len, 8), brass, [x, C.stoopY / 2 + 0.95, (C.maxZ + C.descentMinZ) / 2], [Math.PI / 2 - Math.atan2(C.stoopY, C.maxZ - C.descentMinZ), 0, 0]);
  }

  // Marquee canopy over the entrance: plum fascia, coral stripe, warm bulbs
  const plum = std({ color: palette.duskPlum, roughness: 0.6 });
  const mz0 = C.maxZ;
  const mz1 = C.maxZ + 2.6;
  boxBetween(grp, [plum, plum, K.roof, plum, plum, plum], -56.5, -47.5, 3.75, 4.35, mz0, mz1, true);
  boxBetween(grp, std({ color: palette.coral, roughness: 0.55 }), -56.52, -47.48, 3.92, 4.02, mz1, mz1 + 0.02);
  addMesh(grp, new THREE.PlaneGeometry(8.8, 2.5), glowMat("#e9a07c", 0.45), [-52, 3.74, (mz0 + mz1) / 2], [Math.PI / 2, 0, 0]);
  const bulb = new THREE.SphereGeometry(0.065, 10, 8);
  const bulbMat = glowMat("#ffd6a0", 1.5);
  for (let x = -56.3; x <= -47.6; x += 0.45) {
    B.add(bulb, bulbMat, null, [x, 4.2, mz1 + 0.05]);
    B.add(bulb, bulbMat, null, [x, 3.82, mz1 + 0.05]);
  }
  for (let z = mz0 + 0.3; z < mz1; z += 0.45) for (const x of [-56.55, -47.45]) B.add(bulb, bulbMat, null, [x, 4.05, z]);
  halo(grp, haloMat(palette.coral, 0.3), [-52, 2.2, C.maxZ + 0.4], 8, 4.5);
  // Warm wall sconces beside the door
  const sconce = new THREE.BoxGeometry(0.2, 0.5, 0.14);
  const sconceMat = glowMat("#f6c08a", 1.0);
  for (const x of [-55.9, -48.1]) B.add(sconce, sconceMat, null, [x, 2.4, C.maxZ + 0.08]);

  const roof = boxBetween(grp, K.roof, C.minX - 0.15, C.maxX + 0.15, H, H + 0.3, C.minZ - 0.15, C.maxZ + 0.15, true);
  roof.name = "club-roof";

  // Thick brick columns
  const colGeo = new THREE.BoxGeometry(0.9, H, 0.9);
  for (const [x, z] of [[-56.8, -47], [-47.2, -47], [-56.8, -52.5], [-47.2, -52.5]]) addMesh(grp, colGeo, brickCol, [x, H / 2, z], [0, 0, 0], true);

  // Cove lighting: plum along the side walls, amber along the back wall
  const covePlum = glowMat("#a86f8c", 0.75);
  const coveAmber = glowMat(palette.sunsetAmber, 0.8);
  boxBetween(grp, covePlum, C.minX + T, C.minX + T + 0.06, H - 0.5, H - 0.42, C.minZ + T, C.maxZ - T);
  boxBetween(grp, covePlum, C.maxX - T - 0.06, C.maxX - T, H - 0.5, H - 0.42, C.minZ + T, C.maxZ - T);
  boxBetween(grp, coveAmber, C.minX + T, C.maxX - T, H - 0.5, H - 0.42, C.minZ + T, C.minZ + T + 0.06);
  boxBetween(grp, coveAmber, C.minX + T, C.maxX - T, H - 0.5, H - 0.42, C.maxZ - T - 0.06, C.maxZ - T);

  // Floor light strips (pulse gently in CityScene)
  const floorAmber = glowMat(palette.sunsetAmber, 0.75);
  const floorPlum = glowMat("#b47a98", 0.75);
  const stripGeo = new THREE.BoxGeometry(5.6, 0.012, 0.07);
  [-46, -48.4, -50.8, -53.2].forEach((z, i) => B.add(stripGeo, i % 2 ? floorPlum : floorAmber, null, [-52, 0.03, z]));
  // DJ booth: walnut front, dual turntables, mixer, gooseneck lamp
  const walnut = std({ map: woodTexture({ light: "#6b3c1f", dark: "#2b1408", lines: 70, seed: 161 }), roughness: 0.45 });
  const matte = std({ color: "#161215", roughness: 0.85 });
  boxBetween(grp, walnut, DJ.minX, DJ.maxX, 0, 1.1, DJ.minZ, DJ.maxZ, true);
  boxBetween(grp, matte, DJ.minX - 0.1, DJ.maxX + 0.1, 1.1, 1.16, DJ.minZ - 0.1, DJ.maxZ + 0.1);
  const djStrip = glowMat("#c77aa8", 0.8);
  boxBetween(grp, djStrip, DJ.minX + 0.1, DJ.maxX - 0.1, 0.08, 0.12, DJ.maxZ + 0.01, DJ.maxZ + 0.04);
  const plinth = new THREE.BoxGeometry(0.9, 0.1, 0.7);
  const platter = new THREE.CylinderGeometry(0.3, 0.3, 0.03, 32);
  const record = new THREE.CylinderGeometry(0.29, 0.29, 0.012, 32);
  const label = new THREE.CylinderGeometry(0.09, 0.09, 0.014, 20);
  const arm = new THREE.BoxGeometry(0.02, 0.02, 0.36);
  const recordMat = std({ color: "#0f0c10", roughness: 0.25 });
  const labelMat = std({ color: palette.terracotta, roughness: 0.5 });
  for (const x of [-53.5, -50.5]) {
    B.add(plinth, K.brushed, null, [x, 1.21, -54.5]);
    B.add(platter, K.darkSteel, null, [x - 0.08, 1.275, -54.5]);
    B.add(record, recordMat, null, [x - 0.08, 1.295, -54.5]);
    B.add(label, labelMat, null, [x - 0.08, 1.3, -54.5]);
    B.add(arm, K.brushed, null, [x + 0.3, 1.31, -54.46], [0, 0.35, 0]);
  }
  boxBetween(grp, K.darkSteel, -52.35, -51.65, 1.16, 1.24, -54.8, -54.2);
  const knob = new THREE.CylinderGeometry(0.025, 0.025, 0.03, 10);
  const knobMat = std({ color: palette.cream, roughness: 0.4 });
  const fader = new THREE.BoxGeometry(0.04, 0.03, 0.08);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) B.add(knob, knobMat, null, [-52.24 + i * 0.16, 1.255, -54.7 + j * 0.1]);
    B.add(fader, coveAmber, null, [-52.24 + i * 0.16, 1.255, -54.3]);
  }
  addMesh(grp, new THREE.CylinderGeometry(0.012, 0.012, 0.45, 6), brass, [-49.75, 1.38, -55.2], [0.4, 0, 0]);
  addMesh(grp, new THREE.SphereGeometry(0.05, 10, 8), glowMat("#ffd09a", 1.3), [-49.75, 1.58, -55.05]);

  // Speaker stacks: matte black with walnut cheeks, warm-ringed drivers
  const cone = new THREE.CircleGeometry(1, 32);
  const coneMat = std({ color: "#141012", roughness: 0.7 });
  const ring = new THREE.TorusGeometry(1, 0.06, 8, 40);
  const ringMat = glowMat(palette.sunsetAmber, 0.6);
  const cap = new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const cheek = new THREE.BoxGeometry(0.08, 1, 2.15);
  for (const { minX: x0 } of SPEAKERS) {
    const mx = x0 + 1.1;
    const zf = -54.4;
    boxBetween(grp, matte, x0 + 0.08, x0 + 2.12, 0, 1.45, -56.55, zf, true);
    boxBetween(grp, matte, x0 + 0.08, x0 + 2.12, 1.48, 3.75, -56.45, zf, true);
    for (const sx of [x0 + 0.04, x0 + 2.16]) {
      B.add(cheek, walnut, null, [sx, 0.725, (-56.55 + zf) / 2], [0, 0, 0], [1, 1.45, 1]);
      B.add(cheek, walnut, null, [sx, 2.615, (-56.45 + zf) / 2], [0, 0, 0], [1, 2.27, 0.95]);
    }
    for (const dx of [-0.48, 0.48]) {
      B.add(cone, coneMat, null, [mx + dx, 0.72, zf + 0.01], [0, 0, 0], [0.4, 0.4, 1]);
      B.add(ring, ringMat, null, [mx + dx, 0.72, zf + 0.02], [0, 0, 0], [0.42, 0.42, 1]);
      B.add(cap, coneMat, null, [mx + dx, 0.72, zf + 0.01], [Math.PI / 2, 0, 0], [0.5, 0.5, 0.5]);
    }
    B.add(cone, coneMat, null, [mx, 2.25, zf + 0.01], [0, 0, 0], [0.62, 0.62, 1]);
    B.add(ring, ringMat, null, [mx, 2.25, zf + 0.02], [0, 0, 0], [0.65, 0.65, 1]);
    B.add(cap, coneMat, null, [mx, 2.25, zf + 0.01], [Math.PI / 2, 0, 0], [0.8, 0.8, 0.8]);
    boxBetween(grp, coneMat, mx - 0.55, mx + 0.55, 3.12, 3.55, zf, zf + 0.03);
    B.add(ring, ringMat, null, [mx, 3.33, zf + 0.04], [0, 0, 0], [0.12, 0.12, 1]);
  }

  // Velvet banquette booths along the east and west walls
  const velvet = new THREE.MeshPhysicalMaterial({ color: "#5c3850", roughness: 0.8, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(palette.dustyRose) });
  const seatGeo = new THREE.BoxGeometry(1.15, 0.45, 11.2);
  const backGeo = new THREE.BoxGeometry(0.35, 0.85, 11.2);
  const divider = new THREE.BoxGeometry(1.4, 1.5, 0.1);
  const tableTop = new THREE.CylinderGeometry(0.4, 0.4, 0.04, 24);
  const stem = new THREE.CylinderGeometry(0.04, 0.12, 0.66, 10);
  const candle = new THREE.SphereGeometry(0.05, 10, 8);
  const candleMat = glowMat("#ffc27e", 1.6);
  {
    const wall = C.minX + T;
    B.add(seatGeo, velvet, null, [wall + 0.575, 0.225, -49.5]);
    B.add(backGeo, velvet, null, [wall + 0.175, 0.875, -49.5]);
    for (const z of [-55.1, -51.37, -47.63, -43.9]) B.add(divider, walnut, null, [wall + 0.7, 0.75, z]);
    for (const z of [-53.23, -49.5, -45.77]) {
      const tx = wall + 1.75;
      B.add(tableTop, brass, null, [tx, 0.68, z]);
      B.add(stem, matte, null, [tx, 0.33, z]);
      B.add(candle, candleMat, null, [tx, 0.75, z]);
    }
  }

  // Bar along the east wall: back shelf of plain bottle shapes, a walkable aisle behind the
  // counter, one tap handle, plain glassware and a row of stools to sit up on.
  const sh = BAR.shelf;
  const ctr = BAR.counter;
  boxBetween(grp, walnut, sh.minX, sh.maxX, 0, 0.9, sh.minZ, sh.maxZ, true);
  boxBetween(grp, matte, sh.maxX - 0.04, sh.maxX, 0.9, sh.height, sh.minZ, sh.maxZ);
  for (const y of [1.35, 1.85, 2.35]) boxBetween(grp, walnut, sh.minX, sh.maxX, y - 0.04, y, sh.minZ, sh.maxZ);
  const bottleGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.3, 10);
  const neckGeo = new THREE.CylinderGeometry(0.02, 0.03, 0.1, 8);
  const bottleTints = ["#3e5a3a", "#6a4a2a", "#b8c8c0", "#4a2e2a", "#8a7a5a"].map((c) => glassMat(c, 0.6));
  let bi = 0;
  for (const y of [0.9, 1.35, 1.85]) {
    for (let z = sh.minZ + 0.3; z < sh.maxZ - 0.2; z += 0.32) {
      const tint = bottleTints[bi++ % bottleTints.length];
      B.add(bottleGeo, tint, null, [(sh.minX + sh.maxX) / 2, y + 0.15, z]);
      B.add(neckGeo, tint, null, [(sh.minX + sh.maxX) / 2, y + 0.35, z]);
    }
  }
  boxBetween(grp, walnut, ctr.minX, ctr.maxX, 0, ctr.height - 0.06, ctr.minZ, ctr.maxZ, true);
  boxBetween(grp, std({ color: "#2a2228", roughness: 0.3, metalness: 0.2 }), ctr.minX - 0.12, ctr.maxX + 0.05, ctr.height - 0.06, ctr.height, ctr.minZ - 0.05, ctr.maxZ + 0.05);
  boxBetween(grp, brass, ctr.minX - 0.16, ctr.minX - 0.12, 0.2, 0.24, ctr.minZ, ctr.maxZ);
  const barStrip = glowMat("#c77aa8", 0.8);
  boxBetween(grp, barStrip, ctr.minX - 0.01, ctr.minX, 0.9, 0.95, ctr.minZ + 0.1, ctr.maxZ - 0.1);
  const tapZ = (ctr.minZ + ctr.maxZ) / 2;
  addMesh(grp, new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8), K.brushed, [ctr.maxX - 0.15, ctr.height + 0.17, tapZ]);
  addMesh(grp, new THREE.BoxGeometry(0.06, 0.06, 0.18), K.brushed, [ctr.maxX - 0.15, ctr.height + 0.32, tapZ - 0.08]);
  addMesh(grp, new THREE.CylinderGeometry(0.025, 0.03, 0.22, 8), matte, [ctr.maxX - 0.15, ctr.height + 0.45, tapZ]);
  const glassGeo = new THREE.CylinderGeometry(0.045, 0.035, 0.13, 12);
  const clearGlass = glassMat("#e8eef0", 0.35);
  for (const z of [-53.6, -53.3, -51.9, -50.4, -48.2, -47.9, -46.3]) B.add(glassGeo, clearGlass, null, [ctr.minX + 0.2, ctr.height + 0.065, z]);
  const stoolSeat = new THREE.CylinderGeometry(0.22, 0.22, 0.08, 18);
  const stoolPost = new THREE.CylinderGeometry(0.035, 0.035, BAR.stoolY - 0.08, 8);
  const stoolFoot = new THREE.CylinderGeometry(0.2, 0.22, 0.03, 16);
  const stoolRing = new THREE.TorusGeometry(0.15, 0.015, 6, 20);
  for (const z of BAR.stoolZ) {
    B.add(stoolSeat, velvet, null, [BAR.stoolX, BAR.stoolY - 0.04, z]);
    B.add(stoolPost, K.brushed, null, [BAR.stoolX, (BAR.stoolY - 0.08) / 2, z]);
    B.add(stoolFoot, K.brushed, null, [BAR.stoolX, 0.015, z]);
    B.add(stoolRing, brass, null, [BAR.stoolX, 0.32, z], [Math.PI / 2, 0, 0]);
  }

  // Moving lights: four heads on a ceiling bar over the dance floor, each with a soft beam.
  const rigMat = std({ color: "#1c181c", metalness: 0.6, roughness: 0.4 });
  boxBetween(grp, rigMat, -57, -47, H - 0.32, H - 0.24, -51.1, -50.9);
  const beamGeo = new THREE.ConeGeometry(0.9, 4.2, 20, 1, true);
  beamGeo.translate(0, -2.1, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: "#d98ab8", transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const beamBase = beamMat.color.clone();
  const headGeo = new THREE.BoxGeometry(0.28, 0.32, 0.28);
  const beams = [-55.5, -53.5, -50.5, -48.5].map((x, i) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, H - 0.45, -51);
    pivot.userData.phase = (i * Math.PI) / 2;
    pivot.userData.nonSolid = true;
    addMesh(pivot, headGeo, rigMat, [0, 0, 0]);
    const beam = addMesh(pivot, beamGeo, beamMat, [0, -0.1, 0]);
    beam.userData.noFade = true;
    grp.add(pivot);
    return pivot;
  })
  halo(grp, haloMat(palette.duskPlum, 0.2), [-52, 2.6, -50], 14, 6);
  const light = new THREE.PointLight("#ff9e74", 30, 20, 1.6);
  light.position.set(-52, 4.2, -51);
  grp.add(light);

  // Music-reactive lighting: applies a clubLights.js state each frame by recolouring the
  // existing materials and turning the moving heads (no lights or materials created per frame).
  const main = [floorAmber, floorPlum, coveAmber].map((m) => ({ m, base: m.color.clone() }));
  const accents = [covePlum, djStrip, barStrip].map((m) => ({ m, base: m.color.clone() }));
  const hot = new THREE.Color("#ff5fa8");
  const cool = new THREE.Color("#7a9cff");
  const tint = new THREE.Color();
  const lights = {
    apply(st) {
      const k = 0.4 + st.pulse;
      for (const { m, base } of main) m.color.copy(base).lerp(hot, st.hue * 0.35).multiplyScalar(k);
      tint.copy(hot).lerp(cool, st.hue);
      for (const { m, base } of accents) m.color.copy(base).lerp(tint, 0.6).multiplyScalar(0.5 + st.accent);
      beamMat.color.copy(beamBase).lerp(tint, 0.5);
      beamMat.opacity = 0.06 + 0.12 * st.pulse;
      for (const b of beams) {
        const a = st.sweep + b.userData.phase;
        b.rotation.set(0.35 * Math.sin(a), 0, 0.45 * Math.cos(a * 0.8));
      }
      light.intensity = 30 * (0.55 + 0.45 * st.pulse);
    },
  };

  B.flush(grp);
  return { group: grp, roof, lights };
}

// ---------- 3. Elevated Train Platform ----------
function buildTrain(K) {
  const train = new THREE.Group();
  train.name = "elevated-train";
  const carLen = 7.6;
  const gap = 0.35;
  const W = 2.9;
  const Hc = 2.7;
  const lift = 0.55;
  const B = makeBatcher();
  const bodyGeo = new RoundedBoxGeometry(W, Hc, carLen, 3, 0.38);
  const bodyMat = std({ color: "#cdb8a0", metalness: 0.72, roughness: 0.32 });
  const stripe = new THREE.BoxGeometry(W + 0.03, 0.22, carLen - 0.7);
  const stripeMat = std({ color: palette.terracotta, roughness: 0.5 });
  const band = new THREE.BoxGeometry(W + 0.02, 0.95, carLen - 0.9);
  const bandMat = std({ color: "#2a2024", roughness: 0.2, metalness: 0.4 });
  const win = new THREE.PlaneGeometry(1.05, 0.72);
  const winMat = glowMat(palette.apricot, 0.85);
  const door = new THREE.PlaneGeometry(1.1, 1.9);
  const doorMat = std({ color: "#a89480", metalness: 0.7, roughness: 0.35 });
  const roofGeo = new THREE.BoxGeometry(W - 0.7, 0.2, carLen - 1.2);
  const ac = new THREE.BoxGeometry(1.2, 0.3, 1.6);
  const bogie = new THREE.BoxGeometry(2.2, 0.42, 1.7);
  const wheel = new THREE.CylinderGeometry(0.28, 0.28, 0.12, 16);
  const gangway = new THREE.BoxGeometry(W - 0.8, Hc - 0.7, gap + 0.2);
  const head = new THREE.CircleGeometry(0.13, 16);
  const headMat = glowMat("#fff0d6", 2.0);
  const windshield = new THREE.PlaneGeometry(W - 0.6, 0.85);
  const tail = glowMat("#d9614a", 1.2);
  const cars = [-1, 0, 1];
  for (const c of cars) {
    const z = c * (carLen + gap);
    const base = frame(0, 0, z);
    B.add(bodyGeo, bodyMat, base, [0, lift + Hc / 2, 0]);
    B.add(stripe, stripeMat, base, [0, lift + 0.7, 0]);
    B.add(band, bandMat, base, [0, lift + 1.7, 0]);
    B.add(roofGeo, K.darkSteel, base, [0, lift + Hc + 0.05, 0]);
    B.add(ac, K.brushed, base, [0, lift + Hc + 0.2, carLen * 0.18]);
    for (const sg of [-1, 1]) {
      for (const wz of [-2.9, -1.75, 1.75, 2.9]) B.add(win, winMat, base, [sg * (W / 2 + 0.02), lift + 1.7, wz], [0, sg * Math.PI / 2, 0]);
      for (const dz of [-0.6, 0.6]) B.add(door, doorMat, base, [sg * (W / 2 + 0.025), lift + 1.2, dz], [0, sg * Math.PI / 2, 0]);
      B.add(win, winMat, base, [sg * (W / 2 + 0.03), lift + 1.75, 0], [0, sg * Math.PI / 2, 0], [0.9, 0.6, 1]);
    }
    for (const bz of [-carLen / 2 + 1.5, carLen / 2 - 1.5]) {
      B.add(bogie, K.darkSteel, base, [0, 0.3, bz]);
      for (const wx of [-0.85, 0.85]) for (const wz of [-0.5, 0.5]) B.add(wheel, K.brushed, base, [wx, 0.25, bz + wz], [0, 0, Math.PI / 2]);
    }
    if (c < 1) B.add(gangway, bandMat, base, [0, lift + Hc / 2, (carLen + gap) / 2]);
  }
  for (const sg of [-1, 1]) {
    const zEnd = sg * (1.5 * carLen + gap + 0.01);
    const rot = sg > 0 ? 0 : Math.PI;
    B.add(windshield, bandMat, null, [0, lift + 1.85, zEnd], [0, rot, 0]);
    for (const hx of [-0.85, 0.85]) B.add(head, sg > 0 ? headMat : tail, null, [hx, lift + 0.75, zEnd + sg * 0.005], [0, rot, 0]);
  }
  const front = haloMat("#ffe6c0", 0.45);
  for (const hx of [-0.85, 0.85]) halo(train, front, [hx, lift + 0.75, 1.5 * carLen + gap + 0.3], 1.8);
  B.flush(train);
  train.position.set(STATION.trackX, 4.43, 0);
  return train;
}

function buildStation(K) {
  const grp = new THREE.Group();
  grp.name = "space-elevated-train-platform";
  const S = STATION;
  const R = S.ramp;
  const B = makeBatcher();
  const concrete = std({ map: concreteTexture({ repeat: [2, 6], seed: 52 }), color: "#b9a69b", roughness: 0.8 });
  const paving = std({ map: concreteTexture({ repeat: [3, 10], seed: 53 }), color: "#c9b4a4", roughness: 0.55 });
  const girder = std({ color: "#4a3a36", metalness: 0.6, roughness: 0.45 });

  // Deck slab + paving + tactile edge strip
  boxBetween(grp, concrete, D.minX, D.maxX, D.y - 0.6, D.y - 0.02, D.minZ, D.maxZ, true);
  boxBetween(grp, paving, D.minX, D.maxX, D.y - 0.02, D.y, D.minZ, D.maxZ);
  boxBetween(grp, std({ color: "#dcae4c", roughness: 0.75 }), S.edgeX - 0.6, S.edgeX, D.y, D.y + 0.015, D.minZ, D.maxZ);
  boxBetween(grp, std({ color: palette.cream, roughness: 0.6 }), S.edgeX, D.maxX, D.y, D.y + 0.012, D.minZ, D.maxZ);
  boxBetween(grp, glowMat(palette.apricot, 0.6), D.maxX - 0.02, D.maxX + 0.01, D.y - 0.25, D.y - 0.18, D.minZ, D.maxZ);

  // Track bed through the hall: steel girder, ties, dual rails (the loop runs straight through)
  boxBetween(grp, girder, 60.4, 64.2, 3.5, 4.15, S.trackMinZ, S.trackMaxZ, true);
  boxBetween(grp, glowMat(palette.apricot, 0.35), 64.2, 64.23, 3.62, 3.68, S.trackMinZ, S.trackMaxZ);
  const tie = new THREE.BoxGeometry(3.4, 0.12, 0.32);
  const tieMat = std({ color: "#6e625c", roughness: 0.9 });
  for (let z = S.trackMinZ + 0.4; z < S.trackMaxZ; z += 0.9) B.add(tie, tieMat, null, [S.trackX, 4.21, z]);
  const railGeo = new THREE.BoxGeometry(0.12, 0.16, S.trackMaxZ - S.trackMinZ);
  for (const x of S.rails) B.add(railGeo, K.brushed, null, [x, 4.35, 0]);

  // Piers: deck bents (two deck columns + track column) and track-only bents
  const colGeo = new THREE.BoxGeometry(0.8, 1, 0.8);
  const capGeo = new THREE.BoxGeometry(1, 0.55, 1.1);
  for (const z of DECK_BENTS) {
    for (const x of [53, 59]) B.add(colGeo, concrete, null, [x, (D.y - 0.6) / 2, z], [0, 0, 0], [1, D.y - 0.6, 1]);
    B.add(colGeo, concrete, null, [S.trackX, 1.5, z], [0, 0, 0], [1.2, 3.0, 1.2]);
    B.add(capGeo, concrete, null, [(52.6 + 64.2) / 2, 3.25, z], [0, 0, 0], [11.6, 1, 1]);
  }
  for (const z of TRACK_BENTS) {
    B.add(colGeo, concrete, null, [S.trackX, 1.5, z], [0, 0, 0], [1.2, 3.0, 1.2]);
    B.add(capGeo, concrete, null, [S.trackX, 3.25, z], [0, 0, 0], [4, 1, 1]);
  }
  const bracing = new THREE.BoxGeometry(0.12, 0.12, 1);
  for (let z = S.trackMinZ + 1; z < S.trackMaxZ; z += 2) B.add(bracing, girder, null, [62.3, 3.45, z], [0, Math.PI / 4, 0], [1, 1, 3.8]);

  // Ticket hall under the north end of the deck (warm lit windows, no text)
  const hallBrick = std({ map: brickTexture({ base: "#7a4434", repeat: [4, 2], seed: 54 }), roughness: 0.85 });
  boxBetween(grp, hallBrick, D.minX, D.maxX, 0, D.y - 0.6, S.hall.minZ, S.hall.maxZ, true);
  const hallWin = new THREE.PlaneGeometry(1.4, 1.6);
  const hallGlow = glowMat(palette.apricot, 0.7);
  for (const z of [-14.8, -12.4]) B.add(hallWin, hallGlow, null, [D.minX - 0.01, 1.7, z], [0, -Math.PI / 2, 0]);
  for (const x of [53.6, 56, 58.4]) B.add(hallWin, hallGlow, null, [x, 1.7, S.hall.maxZ + 0.01]);
  for (const x of [53.6, 56, 58.4]) B.add(hallWin, hallGlow, null, [x, 1.7, S.hall.minZ - 0.01], [0, Math.PI, 0]);

  // Ramp up from the hall floor to the deck
  sloped(grp, concrete, R.maxZ - R.minZ, R.minX, 0, R.maxX, D.y, R.minZ, R.maxZ, 0.3);
  const rampDeck = sloped(grp, paving, R.maxZ - R.minZ, R.minX, 0.01, R.maxX, D.y + 0.01, R.minZ + 0.1, R.maxZ - 0.1, 0.05);
  rampDeck.position.y += 0.03;
  for (let x = R.minX + 3; x < R.maxX - 0.5; x += 3) {
    const h = ((x - R.minX) / (R.maxX - R.minX)) * D.y - 0.3;
    for (const z of [R.minZ + 0.4, R.maxZ - 0.4]) B.add(colGeo, concrete, null, [x, h / 2, z], [0, 0, 0], [0.45, h, 0.45]);
  }
  railRun(grp, K, R.minX, R.minZ, R.maxX, R.minZ, 0, D.y);
  railRun(grp, K, R.minX, R.maxZ, R.maxX, R.maxZ, 0, D.y);

  // Deck railings (ramp landing left open, track edge left open)
  const y = D.y;
  railRun(grp, K, D.minX, D.minZ, D.minX, R.minZ, y, y);
  railRun(grp, K, D.minX, R.maxZ, D.minX, D.maxZ, y, y);
  railRun(grp, K, D.minX, D.minZ, S.edgeX - 0.7, D.minZ, y, y);
  railRun(grp, K, D.minX, D.maxZ, S.edgeX - 0.7, D.maxZ, y, y);

  // Canopy columns (stand on the deck piers) + ribbed glass/steel canopy (hidden on the platform)
  const post = new THREE.CylinderGeometry(0.14, 0.16, S.canopyY - y, 12);
  for (const z of [-15.4, -10, 10, 15.4]) B.add(post, K.darkSteel, null, [53, (y + S.canopyY) / 2, z]);
  const canopy = new THREE.Group();
  canopy.name = "station-canopy";
  const warmSteel = std({ color: "#8a6a52", metalness: 0.7, roughness: 0.35 });
  const pitch = 0.07;
  const cw = 8.4;
  const ribGeo = new THREE.BoxGeometry(cw, 0.14, 0.12);
  const ribs = makeBatcher();
  for (let z = D.minZ + 0.2; z <= D.maxZ - 0.1; z += 1.6) ribs.add(ribGeo, warmSteel, null, [56.4, S.canopyY + 0.2, z], [0, 0, pitch]);
  ribs.add(new THREE.BoxGeometry(0.3, 0.3, D.maxZ - D.minZ), warmSteel, null, [53, S.canopyY, 0]);
  ribs.add(new THREE.BoxGeometry(0.18, 0.22, D.maxZ - D.minZ), warmSteel, null, [60.4, S.canopyY + 0.48, 0]);
  ribs.flush(canopy, true);
  addMesh(canopy, new THREE.PlaneGeometry(cw, D.maxZ - D.minZ), glassMat("#f3d6b0", 0.32), [56.4, S.canopyY + 0.3, 0], [-Math.PI / 2, pitch, 0]);
  const lightBar = new THREE.BoxGeometry(0.14, 0.06, 2.6);
  const barMat = glowMat("#ffd4a0", 1.1);
  for (const x of [55, 58]) for (let z = -13; z <= 13; z += 3.25) B.add(lightBar, barMat, null, [x, S.canopyY - 0.05, z]);
  grp.add(canopy);

  // Departure board hung from the canopy beam: abstract warm LED bars only
  const board = new THREE.Group();
  board.position.set(55.6, 6.95, -3);
  addMesh(board, new THREE.BoxGeometry(0.16, 0.85, 2.7), std({ color: "#1a1418", roughness: 0.5 }));
  const ledGeo = new THREE.PlaneGeometry(1, 0.08);
  const ledA = glowMat(palette.sunsetAmber, 1.2);
  const ledB = glowMat(palette.apricot, 0.9);
  const lr = rng(61);
  for (const sg of [-1, 1]) {
    for (let row = 0; row < 4; row++) {
      let z = -1.18;
      while (z < 1.1) {
        const w = 0.12 + lr() * 0.5;
        if (z + w > 1.18) break;
        if (lr() > 0.18) B.add(ledGeo, row === 0 ? ledA : ledB, frame(55.6, 6.95, -3), [sg * 0.085, 0.27 - row * 0.17, z + w / 2], [0, sg * Math.PI / 2, 0], [w, 1, 1]);
        z += w + 0.08;
      }
    }
  }
  for (const dz of [-1.1, 1.1]) addMesh(board, new THREE.CylinderGeometry(0.02, 0.02, 0.8, 6), K.darkSteel, [0, 0.82, dz]);
  grp.add(board);

  // Wooden station benches facing the track
  const slat = new THREE.BoxGeometry(2.4, 0.05, 0.12);
  const benchLeg = new THREE.BoxGeometry(0.06, 0.44, 0.5);
  const benchWood = std({ map: woodTexture({ light: "#b07a4a", dark: "#5e3a20", seed: 171 }), roughness: 0.55 });
  for (const z of [-7.5, -3.5, 3.5, 7.5, 12.6]) {
    const base = frame(55.2, y, z, Math.PI / 2);
    for (let i = 0; i < 4; i++) B.add(slat, benchWood, base, [0, 0.46, -0.2 + i * 0.13]);
    for (let i = 0; i < 3; i++) B.add(slat, benchWood, base, [0, 0.62 + i * 0.13, -0.32], [-0.2, 0, 0]);
    for (const sx of [-1.05, 1.05]) B.add(benchLeg, K.darkSteel, base, [sx, 0.22, 0]);
  }

  // Phase 7: Kansas City Union Station nod — Beaux-Arts limestone arches & iconic hanging grand clock
  const limestone = std({ map: concreteTexture({ repeat: [3, 2], seed: 189 }), color: "#e0d2bc", roughness: 0.58 });
  const brass = std({ color: "#c99b49", metalness: 0.82, roughness: 0.28 });
  const clockFaceMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff3d6").multiplyScalar(1.35), toneMapped: false });
  const clockHandMat = std({ color: "#1c1714", roughness: 0.4 });
  const archSpan = 7.6;
  const archGeo = new THREE.TorusGeometry(archSpan / 2, 0.28, 10, 28, Math.PI);
  for (const az of [-15.4, -10, 0, 10, 15.4]) {
    const arch = addMesh(canopy, archGeo, limestone, [56.8, S.canopyY - 0.15, az], [0, 0, 0]);
    arch.castShadow = true;
    // Brass keystone at the crown of each grand arch
    addMesh(canopy, new THREE.BoxGeometry(0.42, 0.62, 0.68), brass, [56.8, S.canopyY + archSpan / 2 - 0.18, az]);
  }
  // Beaux-Arts cornice & arched header fascia along the west platform side
  addMesh(canopy, new THREE.BoxGeometry(0.55, 0.48, D.maxZ - D.minZ + 0.4), limestone, [53.0, S.canopyY + 0.18, 0]);
  addMesh(canopy, new THREE.BoxGeometry(0.62, 0.12, D.maxZ - D.minZ + 0.5), brass, [53.0, S.canopyY + 0.46, 0]);
  // Iconic hanging Union Station grand clock centered under the main arch (z = 0, high overhead)
  const clock = new THREE.Group();
  clock.name = "union-station-clock";
  clock.position.set(56.8, 7.55, 0);
  addMesh(clock, new THREE.CylinderGeometry(0.95, 0.95, 0.26, 28), brass, [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (const sg of [-1, 1]) {
    addMesh(clock, new THREE.CircleGeometry(0.84, 28), clockFaceMat, [0, 0, sg * 0.138], [0, sg > 0 ? 0 : Math.PI, 0]);
    // 12 brass hour ticks + hour/minute hands
    for (let h = 0; h < 12; h++) {
      const a = (h * Math.PI) / 6;
      addMesh(clock, new THREE.BoxGeometry(0.04, h % 3 === 0 ? 0.14 : 0.08, 0.02), clockHandMat, [Math.sin(a) * 0.7, Math.cos(a) * 0.7, sg * 0.145], [0, 0, -a]);
    }
    addMesh(clock, new THREE.BoxGeometry(0.055, 0.44, 0.02), clockHandMat, [0.14, 0.14, sg * 0.152], [0, 0, -0.78]);
    addMesh(clock, new THREE.BoxGeometry(0.038, 0.62, 0.02), clockHandMat, [-0.14, 0.24, sg * 0.156], [0, 0, 0.52]);
  }
  // Twin brass suspension rods from the central arch
  for (const dx of [-0.42, 0.42]) {
    addMesh(clock, new THREE.CylinderGeometry(0.03, 0.03, 2.4, 8), brass, [dx, 1.95, 0]);
  }
  grp.add(clock);

  const light = new THREE.PointLight("#ffc48c", 32, 24, 1.5);
  light.position.set(56.4, 7.6, 0);
  grp.add(light);

  // The city loop train runs straight through the hall; the platform has no train of its own.
  B.flush(grp);
  return { group: grp, canopy, train: null };
}

// ---------- 4. Rain-Soaked Plaza ----------
function slateTexture() {
  return canvasTexture(512, 512, (g, w, h) => {
    const r = rng(404);
    g.fillStyle = "#1a1619";
    g.fillRect(0, 0, w, h);
    const rows = 6;
    const rh = h / rows;
    for (let row = 0; row < rows; row++) {
      let x = row % 2 ? -rh * 0.6 : 0;
      while (x < w) {
        const fw = rh * (0.9 + r() * 0.9);
        const v = 40 + Math.floor(r() * 18);
        g.fillStyle = `rgb(${v + 6},${v},${v + 8})`;
        g.fillRect(x + 3, row * rh + 3, fw - 6, rh - 6);
        g.fillStyle = `rgba(240,180,120,${0.03 + r() * 0.04})`;
        g.fillRect(x + 3, row * rh + 3, fw - 6, (rh - 6) * 0.4);
        x += fw;
      }
    }
  }, [3, 3]);
}

function buildPlaza(K) {
  const grp = new THREE.Group();
  grp.name = "space-rain-soaked-plaza";
  const P = PLAZA;
  const B = makeBatcher();
  const [fx, fz] = P.fountain;

  const paving = std({ map: slateTexture(), color: "#a69aa8", roughness: 0.22, metalness: 0.35 });
  addMesh(grp, new THREE.PlaneGeometry(P.maxX - P.minX, P.maxZ - P.minZ), paving, [0, 0.03, (P.minZ + P.maxZ) / 2], [-Math.PI / 2, 0, 0]);
  const curb = std({ color: "#4a4246", roughness: 0.35, metalness: 0.2 });
  boxBetween(grp, curb, P.minX, P.maxX, 0, 0.32, P.minZ, P.minZ + 0.5, true);

  // Mirror-like rain puddles
  const puddle = new THREE.CircleGeometry(1, 24);
  const puddleMat = std({ color: "#15121a", roughness: 0.03, metalness: 0.9 });
  const pr = rng(505);
  for (let i = 0; i < 14; i++) {
    const x = (pr() - 0.5) * 20;
    const z = P.minZ + 2 + pr() * 20;
    if (Math.hypot(x - fx, z - fz) < 5.6 || Math.hypot(x, z + 43) < 1.5) continue;
    const s = 0.7 + pr() * 1.6;
    B.add(puddle, puddleMat, null, [x, 0.036, z], [-Math.PI / 2, 0, pr() * 3], [s, s * (0.45 + pr() * 0.4), 1]);
  }

  // Tiered stone reflecting fountain
  const stone = std({ color: "#7c7072", roughness: 0.42, metalness: 0.12 });
  const lathe = (pts, mat, y) => addMesh(grp, new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 64), mat, [fx, y, fz], [0, 0, 0], true);
  lathe([[3.75, 0.08], [3.75, 0.7], [3.86, 0.78], [4.18, 0.78], [P.basinR, 0.7], [P.basinR, 0]], stone, 0);
  addMesh(grp, new THREE.CircleGeometry(3.76, 48), std({ color: "#2c2224", roughness: 0.8 }), [fx, 0.09, fz], [-Math.PI / 2, 0, 0]);
  addMesh(grp, new THREE.CircleGeometry(3.3, 48), glowMat(palette.sunsetAmber, 0.18), [fx, 0.11, fz], [-Math.PI / 2, 0, 0]);
  const water = new THREE.MeshPhysicalMaterial({ color: "#1f3f3d", roughness: 0.04, metalness: 0.45, clearcoat: 1, transparent: true, opacity: 0.8, depthWrite: false });
  addMesh(grp, new THREE.CircleGeometry(3.76, 48), water, [fx, 0.56, fz], [-Math.PI / 2, 0, 0]);
  addMesh(grp, new THREE.TorusGeometry(3.62, 0.045, 8, 96), glowMat(palette.sunsetAmber, 1.2), [fx, 0.5, fz], [Math.PI / 2, 0, 0]);
  addMesh(grp, new THREE.CylinderGeometry(0.45, 0.6, 1.3, 24), stone, [fx, 0.65, fz], [0, 0, 0], true);
  lathe([[0.3, 0], [1.2, 0.18], [1.62, 0.42], [1.68, 0.5], [1.5, 0.5], [0.3, 0.3]], stone, 1.3);
  addMesh(grp, new THREE.CircleGeometry(1.5, 40), water, [fx, 1.76, fz], [-Math.PI / 2, 0, 0]);
  addMesh(grp, new THREE.TorusGeometry(1.42, 0.03, 8, 64), glowMat(palette.sunsetAmber, 1.0), [fx, 1.72, fz], [Math.PI / 2, 0, 0]);
  addMesh(grp, new THREE.CylinderGeometry(0.16, 0.22, 0.9, 16), stone, [fx, 2.1, fz]);
  lathe([[0.1, 0], [0.5, 0.12], [0.62, 0.28], [0.5, 0.28], [0.1, 0.18]], stone, 2.5);
  const jet = new THREE.MeshBasicMaterial({ color: "#f3ead8", transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false });
  addMesh(grp, new THREE.CylinderGeometry(0.02, 0.07, 1.3, 12, 1, true), jet, [fx, 3.4, fz]);
  const curtain = new THREE.MeshBasicMaterial({ color: "#d9efe9", transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
  addMesh(grp, new THREE.CylinderGeometry(1.66, 1.75, 1.18, 48, 1, true), curtain, [fx, 1.18, fz]);
  addMesh(grp, new THREE.CylinderGeometry(0.6, 0.64, 0.5, 32, 1, true), curtain, [fx, 2.53, fz]);
  const fl = new THREE.PointLight("#ffb46e", 18, 14, 1.7);
  fl.position.set(fx, 2.2, fz);
  grp.add(fl);

  // Rain arcades on the east and west edges: glass canopy, dark steel, warm strip lights
  const pillar = new THREE.BoxGeometry(0.32, 3.7, 0.32);
  const rib = new THREE.BoxGeometry(2.9, 0.12, 0.14);
  const edge = new THREE.BoxGeometry(0.14, 0.18, P.maxZ - P.minZ - 1.4);
  const stripGeo = new THREE.BoxGeometry(0.12, 0.05, P.maxZ - P.minZ - 2);
  const stripMat = glowMat("#ffd2a0", 1.0);
  const benchGeo = new THREE.BoxGeometry(0.8, 0.45, 2.4);
  const wetStone = std({ color: "#5a5258", roughness: 0.16, metalness: 0.35 });
  const shopWall = std({ color: "#2e262a", roughness: 0.6 });
  const shopWin = new THREE.PlaneGeometry(3.2, 2.5);
  const shopGlow = [glowMat(palette.apricot, 0.6), glowMat("#e8b98a", 0.5), glowMat(palette.sunsetAmber, 0.5)];
  const zc = (P.minZ + P.maxZ) / 2;
  for (const sg of [-1, 1]) {
    const tilt = sg * 0.08;
    for (const z of ARCADE_Z) {
      B.add(pillar, K.darkSteel, null, [sg * 11.2, 1.85, z]);
      B.add(pillar, K.darkSteel, null, [sg * 13.8, 1.85, z]);
      B.add(rib, K.darkSteel, null, [sg * 12.5, 3.75, z], [0, 0, tilt]);
    }
    for (const x of [11.2, 13.8]) B.add(edge, K.darkSteel, null, [sg * x, x > 12 ? 3.86 : 3.65, zc]);
    addMesh(grp, new THREE.PlaneGeometry(3.1, P.maxZ - P.minZ - 1.2), glassMat("#e8d4c0", 0.26), [sg * 12.5, 3.84, zc], [-Math.PI / 2, -tilt, 0]);
    B.add(stripGeo, stripMat, null, [sg * 12.5, 3.62, zc]);
    for (const z of ARCADE_BENCH_Z) B.add(benchGeo, wetStone, null, [sg * 13.0, 0.225, z]);
    boxBetween(grp, shopWall, Math.min(sg * 14, sg * 14.4), Math.max(sg * 14, sg * 14.4), 0, 4.2, P.minZ, P.maxZ, true);
    ARCADE_Z.slice(0, -1).forEach((z, i) => {
      B.add(shopWin, shopGlow[i % 3], null, [sg * 13.98, 1.75, z + 2], [0, -sg * Math.PI / 2, 0]);
    });
  }

  // Warm amber globe streetlamps at the plaza corners
  const pole = new THREE.CylinderGeometry(0.07, 0.11, 4.2, 10);
  const globe = new THREE.SphereGeometry(0.34, 18, 12);
  const globeMat = glowMat("#ffc27e", 1.4);
  const globeHalo = haloMat(palette.sunsetAmber, 0.45);
  const pool = new THREE.MeshBasicMaterial({ map: glowTexture(palette.sunsetAmber), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
  const poolGeo = new THREE.PlaneGeometry(6, 6);
  for (const [x, z] of PLAZA_LAMPS) {
    B.add(pole, K.darkSteel, null, [x, 2.1, z]);
    B.add(globe, globeMat, null, [x, 4.45, z]);
    halo(grp, globeHalo, [x, 4.45, z], 2.6);
    addMesh(grp, poolGeo, pool, [x, 0.04, z], [-Math.PI / 2, 0, 0]);
  }

  // Lightweight falling rain: one LineSegments over the whole plaza
  const N = 1400;
  const height = 16;
  const pos = new Float32Array(N * 6);
  const base = new Float32Array(N);
  const rr = rng(606);
  for (let i = 0; i < N; i++) {
    const x = P.minX + rr() * (P.maxX - P.minX);
    const z = P.minZ + rr() * (P.maxZ - P.minZ);
    base[i] = rr() * height;
    pos.set([x, base[i] + 0.55, z, x + 0.03, base[i], z + 0.02], i * 6);
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  rainGeo.computeBoundingSphere();
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: "#e6d8cc", transparent: true, opacity: 0.2, depthWrite: false }));
  rain.name = "plaza-rain";
  rain.userData = { base, height, speed: 13 };
  grp.add(rain);

  B.flush(grp);
  return { group: grp, rain };
}

// ---------- 5. Pier & Lighthouse ----------
function lighthouseBands() {
  return canvasTexture(16, 256, (g, w, h) => {
    g.fillStyle = "#efe0c6";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#c9714f";
    for (const f of [0.16, 0.48, 0.8]) g.fillRect(0, h * f, w, h * 0.07);
    g.fillStyle = "rgba(90,60,40,0.08)";
    for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 1);
  });
}

function harborWater() {
  return new THREE.MeshPhysicalMaterial({ color: "#121a1e", roughness: 0.1, metalness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.12, envMapIntensity: 0.45 });
}

// Low stone wall with steel posts and two rails along z = zc, from x0 to x1.
function railedWall(grp, B, K, stone, x0, x1, zc) {
  boxBetween(grp, stone, x0, x1, 0, 0.55, zc - 0.4, zc + 0.4, true);
  const n = Math.max(1, Math.floor((x1 - x0) / 2.5));
  for (let i = 0; i <= n; i++) {
    const x = x0 + 0.4 + i * ((x1 - x0 - 0.8) / n);
    B.add(K.postGeo, K.darkSteel, null, [x, 1.05, zc], [0, 0, 0], [1, 1, 1]);
  }
  boxBetween(grp, K.darkSteel, x0 + 0.4, x1 - 0.4, 1.52, 1.58, zc - 0.03, zc + 0.03);
  boxBetween(grp, K.darkSteel, x0 + 0.4, x1 - 0.4, 1.0, 1.04, zc - 0.02, zc + 0.02);
}

// The old open-air city harbor (and its seawall) is gone: the pier lives in its
// boathouse with its own indoor basin, and the south of the city is streets, a park and
// a market square (cityLayout.js / districts.js).

function buildPier(K) {
  const grp = new THREE.Group();
  grp.name = "space-pier-lighthouse";
  const P = PIER;
  const B = makeBatcher();
  const y = P.y;

  // Low railed seawall stubs either side of the pier entrance (the river is open water)
  const H = P.hall;
  const wallStone = std({ map: concreteTexture({ repeat: [4, 1], seed: 72 }), color: "#8a7c76", roughness: 0.7 });
  for (const [x0, x1] of [[H.minX + H.wall, P.minX], [P.maxX, H.maxX - H.wall]]) railedWall(grp, B, K, wallStone, x0, x1, P.seawallZ);

  // Weathered timber boardwalk + entry ramp
  const planks = std({ map: woodTexture({ light: "#8f7a66", dark: "#4a3a2e", lines: 64, seed: 181, vertical: true, repeat: [1, 8] }), roughness: 0.75 });
  boxBetween(grp, planks, P.minX, P.maxX, y - 0.2, y, P.minZ, P.maxZ, true);
  slopedZ(grp, planks, P.minX, P.maxX, P.rampMinZ, 0, P.rampMaxZ, y, 0.18);
  const beam = std({ color: "#3a2c24", roughness: 0.85 });
  for (const x of [P.minX + 0.1, P.maxX - 0.1]) boxBetween(grp, beam, x - 0.12, x + 0.12, y - 0.42, y - 0.2, P.minZ, P.maxZ);

  // Timber pilings with rope runs between them
  const piling = new THREE.CylinderGeometry(0.22, 0.25, 1, 12);
  const pilingCap = new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12);
  const pilingMat = std({ map: woodTexture({ light: "#6e5a48", dark: "#33261c", seed: 191 }), roughness: 0.9 });
  const ropeMat = std({ color: "#c9ae86", roughness: 0.95 });
  const span = 3;
  const ropeCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.28, span / 2), new THREE.Vector3(0, 0, span));
  const rope = new THREE.TubeGeometry(ropeCurve, 12, 0.03, 5, false);
  for (const x of [P.minX + 0.05, P.maxX - 0.05]) {
    for (let z = 37; z <= P.maxZ - 1.9; z += span) {
      B.add(piling, pilingMat, null, [x, 0.8, z], [0, 0, 0], [1, 1.6, 1]);
      B.add(pilingCap, beam, null, [x, 1.63, z]);
      if (z + span <= P.maxZ - 1.9) {
        B.add(rope, ropeMat, null, [x, 1.4, z]);
        B.add(rope, ropeMat, null, [x, 1.0, z]);
      }
    }
  }
  boxBetween(grp, pilingMat, P.minX, P.maxX, y, y + 1.05, P.maxZ - 0.15, P.maxZ + 0.1);

  // Iron mooring bollards with rope coils
  const bollard = new THREE.CylinderGeometry(0.16, 0.2, 0.5, 14);
  const bollardTop = new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const coil = new THREE.TorusGeometry(0.28, 0.05, 6, 20);
  for (const [dx, z] of [[-3.7, 38.2], [3.7, 44.5], [-3.7, 48.2]]) {
    const x = P.cx + dx;
    B.add(bollard, K.darkSteel, null, [x, y + 0.25, z]);
    B.add(bollardTop, K.darkSteel, null, [x, y + 0.5, z]);
    B.add(coil, ropeMat, null, [x + (dx < 0 ? 0.55 : -0.55), y + 0.05, z], [Math.PI / 2, 0, 0]);
    B.add(coil, ropeMat, null, [x + (dx < 0 ? 0.55 : -0.55), y + 0.12, z], [Math.PI / 2, 0, 0], [0.85, 0.85, 1]);
  }

  // Warm harbor dock lanterns along both edges, with reflections on the water
  const lanternPost = new THREE.CylinderGeometry(0.06, 0.07, 2.3, 8);
  const housing = new THREE.BoxGeometry(0.34, 0.46, 0.34);
  const lampGlass = new THREE.BoxGeometry(0.26, 0.36, 0.26);
  const lampCap = new THREE.ConeGeometry(0.28, 0.2, 4);
  const lampGlow = glowMat("#ffc786", 1.3);
  const lanternHalo = haloMat(palette.sunsetAmber, 0.42);
  const reflect = new THREE.MeshBasicMaterial({ map: glowTexture(palette.sunsetAmber), transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending });
  const reflectGeo = new THREE.PlaneGeometry(2.4, 6);
  for (const sg of [-1, 1]) {
    for (const z of [37.2, 43.4, 47.4]) {
      const x = P.cx + sg * 4.05;
      B.add(lanternPost, K.darkSteel, null, [x, y + 1.15, z]);
      B.add(housing, K.darkSteel, null, [x, y + 2.5, z], [0, 0, 0], [1, 1, 1]);
      B.add(lampGlass, lampGlow, null, [x, y + 2.5, z]);
      B.add(lampCap, K.darkSteel, null, [x, y + 2.83, z], [0, Math.PI / 4, 0]);
      halo(grp, lanternHalo, [x, y + 2.5, z], 2.4);
      addMesh(grp, reflectGeo, reflect, [P.cx + sg * 7.2, 0.05, z], [-Math.PI / 2, 0, 0]);
    }
  }

  // Benches overlooking the water
  const slat = new THREE.BoxGeometry(2.3, 0.05, 0.12);
  const benchLeg = new THREE.BoxGeometry(0.06, 0.44, 0.5);
  for (const sg of [-1, 1]) {
    const base = frame(P.cx + sg * 3.7, y, PIER_BENCH_Z, sg < 0 ? -Math.PI / 2 : Math.PI / 2);
    for (let i = 0; i < 4; i++) B.add(slat, planks, base, [0, 0.46, -0.2 + i * 0.13]);
    for (let i = 0; i < 3; i++) B.add(slat, planks, base, [0, 0.62 + i * 0.13, -0.32], [-0.2, 0, 0]);
    for (const sx of [-1, 1]) B.add(benchLeg, K.darkSteel, base, [sx, 0.22, 0]);
  }

  // Lighthouse: stone plinth, tapering banded tower, iron gallery, glowing lantern room
  const [lx, lz] = P.lighthouse;
  const plinthTop = y + 0.5;
  addMesh(grp, new THREE.CylinderGeometry(2.7, 2.9, 0.5, 40), wallStone, [lx, y + 0.25, lz], [0, 0, 0], true);
  const towerH = 13;
  const plaster = std({ map: lighthouseBands(), roughness: 0.8 });
  addMesh(grp, new THREE.CylinderGeometry(1.45, 2.2, towerH, 40), plaster, [lx, plinthTop + towerH / 2, lz], [0, 0, 0], true);
  addMesh(grp, new THREE.BoxGeometry(1.0, 1.9, 0.3), std({ color: "#4a2e22", roughness: 0.7 }), [lx, plinthTop + 0.95, lz - 2.18], [-0.05, 0, 0]);
  addMesh(grp, new THREE.PlaneGeometry(0.5, 0.18), glowMat(palette.apricot, 0.9), [lx, plinthTop + 2.05, lz - 2.3], [-0.05, Math.PI, 0]);
  const slit = new THREE.PlaneGeometry(0.28, 0.6);
  const slitMat = glowMat("#f5c48c", 0.8);
  for (const [h, a] of [[4.5, 0], [7.5, Math.PI * 0.6], [10.2, -Math.PI * 0.4]]) {
    const r = 2.2 - (0.75 * h) / towerH + 0.02;
    B.add(slit, slitMat, null, [lx + Math.sin(a + Math.PI) * r, plinthTop + h, lz + Math.cos(a + Math.PI) * r], [0, a + Math.PI, 0]);
  }
  const top = plinthTop + towerH;
  const iron = std({ color: "#241c1e", metalness: 0.6, roughness: 0.45 });
  addMesh(grp, new THREE.CylinderGeometry(2.2, 1.7, 0.4, 40), iron, [lx, top + 0.2, lz], [0, 0, 0], true);
  addMesh(grp, new THREE.TorusGeometry(2.1, 0.035, 6, 64), iron, [lx, top + 1.3, lz], [Math.PI / 2, 0, 0]);
  addMesh(grp, new THREE.TorusGeometry(2.1, 0.025, 6, 64), iron, [lx, top + 0.85, lz], [Math.PI / 2, 0, 0]);
  const baluster = new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    B.add(baluster, iron, null, [lx + Math.cos(a) * 2.1, top + 0.85, lz + Math.sin(a) * 2.1]);
  }
  const roomY = top + 0.4;
  addMesh(grp, new THREE.CylinderGeometry(1.15, 1.15, 0.5, 32), iron, [lx, roomY + 0.25, lz]);
  addMesh(grp, new THREE.CylinderGeometry(1.1, 1.1, 1.9, 32, 1, true), glassMat("#ffe2b8", 0.28), [lx, roomY + 1.45, lz]);
  const mullion = new THREE.BoxGeometry(0.06, 1.9, 0.06);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    B.add(mullion, iron, null, [lx + Math.cos(a) * 1.1, roomY + 1.45, lz + Math.sin(a) * 1.1], [0, -a, 0]);
  }
  const lampY = roomY + 1.4;
  addMesh(grp, new THREE.SphereGeometry(0.5, 20, 14), glowMat("#ffe2b0", 1.7), [lx, lampY, lz]);
  halo(grp, haloMat("#ffd49a", 0.55), [lx, lampY, lz], 7);
  addMesh(grp, new THREE.SphereGeometry(1.25, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), iron, [lx, roomY + 2.4, lz], [0, 0, 0], true);
  addMesh(grp, new THREE.SphereGeometry(0.18, 12, 8), iron, [lx, roomY + 3.7, lz]);
  addMesh(grp, new THREE.CylinderGeometry(0.03, 0.05, 0.7, 6), iron, [lx, roomY + 4.1, lz]);

  // Rotating translucent beacon beam
  const beam1 = new THREE.MeshBasicMaterial({ color: "#ffd9a0", transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const beam2 = new THREE.MeshBasicMaterial({ color: "#fff0d4", transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const wide = new THREE.ConeGeometry(3, 14, 32, 1, true);
  const core = new THREE.ConeGeometry(1.1, 12, 24, 1, true);
  const beacon = new THREE.Group();
  beacon.name = "lighthouse-beam";
  beacon.position.set(lx, lampY, lz);
  // Open-air river pier: full outdoor lighthouse sweep over the water.
  beacon.scale.setScalar(0.85);
  for (const sg of [-1, 1]) {
    addMesh(beacon, wide, beam1, [sg * 7, -0.6, 0], [0, 0, sg * Math.PI / 2 + sg * 0.035]);
    addMesh(beacon, core, beam2, [sg * 6, -0.4, 0], [0, 0, sg * Math.PI / 2 + sg * 0.03]);
  }
  grp.add(beacon);

  const light = new THREE.PointLight("#ffbe80", 22, 20, 1.6);
  light.position.set(P.cx, 3.2, 50);
  grp.add(light);

  B.flush(grp);
  return { group: grp, beam: beacon };
}

// ---------- 6. Pawn Shop ----------
function slatwallTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = "#6a4630";
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      g.fillStyle = "#2a1a12";
      g.fillRect(0, y + 12, w, 4);
      g.fillStyle = "rgba(255,210,160,0.08)";
      g.fillRect(0, y, w, 2);
    }
  }, [6, 5]);
}

function buildMusicStore(K, M) {
  const grp = new THREE.Group();
  grp.name = "space-music-store";
  const S = PAWN;
  const T = S.wall;
  const H = S.height;
  const B = makeBatcher();
  const cx = (S.minX + S.maxX) / 2;
  const cz = (S.minZ + S.maxZ) / 2;

  const brick = std({ map: brickTexture({ base: "#9a4e36", mortar: "#3b2620", repeat: [8, 2.4], seed: 57 }), roughness: 0.85 });
  const plaster = std({ color: "#b8957a", roughness: 0.9 });
  const floor = std({ map: woodTexture({ light: "#9c6436", dark: "#4f2e18", lines: 80, seed: 131, repeat: [4, 4] }), roughness: 0.45 });
  addMesh(grp, new THREE.PlaneGeometry(S.maxX - S.minX - 2 * T, S.maxZ - S.minZ - 2 * T), floor, [cx, 0.02, cz], [-Math.PI / 2, 0, 0]);
  boxBetween(grp, brick, S.minX, S.minX + T, 0, H, S.minZ, S.maxZ, true);
  boxBetween(grp, brick, S.maxX - T, S.maxX, 0, H, S.minZ, S.maxZ, true);
  boxBetween(grp, brick, S.minX, S.maxX, 0, H, S.minZ, S.minZ + T, true);
  addMesh(grp, new THREE.PlaneGeometry(S.maxZ - S.minZ - 2 * T, H), plaster, [S.maxX - T - 0.01, H / 2, cz], [0, -Math.PI / 2, 0]);

  // Slatwall on the west and back walls
  const slatMat = std({ map: slatwallTexture(), roughness: 0.6 });
  addMesh(grp, new THREE.PlaneGeometry(S.maxZ - S.minZ - 2 * T, H), slatMat, [S.minX + T + 0.01, H / 2, cz], [0, Math.PI / 2, 0]);
  addMesh(grp, new THREE.PlaneGeometry(S.maxX - S.minX - 2 * T, H), slatMat, [cx, H / 2, S.minZ + T + 0.01]);

  // Storefront: brick piers, amber-lit display windows with iron mullions, wide entrance
  const iron = std({ color: "#1f1a1c", metalness: 0.6, roughness: 0.42 });
  const fz0 = S.maxZ - T;
  for (const [x0, x1] of [[S.minX, S.doorMinX], [S.doorMaxX, S.maxX]]) {
    boxBetween(grp, brick, x0, x1, 0, 0.8, fz0, S.maxZ, true);
    boxBetween(grp, brick, x0, x0 + 0.6, 0.8, 3.6, fz0, S.maxZ, true);
    boxBetween(grp, brick, x1 - 0.6, x1, 0.8, 3.6, fz0, S.maxZ, true);
    addMesh(grp, new THREE.PlaneGeometry(x1 - x0 - 1.2, 2.8), K.storeGlass, [(x0 + x1) / 2, 2.2, S.maxZ - T / 2]);
    for (const f of [0.25, 0.5, 0.75]) B.add(K.mullionGeo, iron, null, [x0 + 0.6 + (x1 - x0 - 1.2) * f, 2.2, S.maxZ - T / 2], [0, 0, 0], [1, 2.8, 1]);
    boxBetween(grp, iron, x0 + 0.6, x1 - 0.6, 2.95, 3.02, fz0, S.maxZ);
    boxBetween(grp, iron, x0 + 0.6, x1 - 0.6, 3.55, 3.62, fz0, S.maxZ);
    // Amber backdrop + low display plinth behind the glass
    addMesh(grp, new THREE.PlaneGeometry(x1 - x0 - 1.0, 2.6), glowMat("#e79a56", 0.5), [(x0 + x1) / 2, 2.0, -43.7]);
    boxBetween(grp, std({ map: woodTexture({ light: "#7a4a2c", dark: "#3a2012", seed: 201 }), roughness: 0.6 }), x0 + 0.4, x1 - 0.4, 0, 0.75, -43.6, fz0);
  }
  boxBetween(grp, brick, S.minX, S.maxX, 3.6, H, fz0, S.maxZ, true);
  boxBetween(grp, iron, S.doorMinX - 0.08, S.doorMinX + 0.08, 0, 3.62, fz0 - 0.02, S.maxZ + 0.02);
  boxBetween(grp, iron, S.doorMaxX - 0.08, S.doorMaxX + 0.08, 0, 3.62, fz0 - 0.02, S.maxZ + 0.02);
  const awning = addMesh(grp, new THREE.PlaneGeometry(S.maxX - S.minX - 0.4, 1.4), std({ map: fabricStripes([palette.cream, palette.terracotta], 14), roughness: 0.9, side: THREE.DoubleSide }), [cx, 3.95, S.maxZ + 0.6], [-1.05, 0, 0]);
  awning.castShadow = true;
  halo(grp, haloMat(palette.sunsetAmber, 0.32), [cx, 2, S.maxZ + 0.35], 9, 4.5);

  // Roof + hanging pendants hide together while inside
  const roof = new THREE.Group();
  roof.name = "music-store-roof";
  boxBetween(roof, K.roof, S.minX - 0.15, S.maxX + 0.15, H, H + 0.3, S.minZ - 0.15, S.maxZ + 0.15, true);
  grp.add(roof);

  // Music gear (baked to one merged geometry per material, then instanced)
  const finishes = [
    null,
    new Map([[M.sunburst, new THREE.MeshPhysicalMaterial({ color: "#7fb3a6", roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 })]]),
    new Map([[M.sunburst, M.olympicWhite]]),
    new Map([[M.sunburst, new THREE.MeshPhysicalMaterial({ color: "#b8452f", roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 })]]),
  ];
  const bassFinishes = [null, new Map([[M.olympicWhite, new THREE.MeshPhysicalMaterial({ color: "#1c1719", roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 })]])];
  const guitar = wallMounted(() => buildStratStyleGuitar(1.45, { mount: "upright" }));
  const bass = wallMounted(() => buildPBassStyleBass(1.45, { mount: "upright" }));
  const hook = new THREE.BoxGeometry(0.04, 0.04, 0.22);
  let n = 0;
  for (let i = 0; i < 8; i++) {
    for (const row of [0, 1]) {
      const z = -55.6 + i * 1.5 + row * 0.5;
      const yy = row ? 2.65 : 0.85;
      const isBass = (i + row) % 3 === 2;
      const swap = isBass ? bassFinishes[n % 2] : finishes[n % 4];
      placeBaked(B, isBass ? bass : guitar, frame(S.minX + T + 0.28, yy, z, Math.PI / 2), swap);
      B.add(hook, M.chrome, null, [S.minX + T + 0.11, yy + (isBass ? 1.54 : 1.4), z]);
      n++;
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = 45.6 + i * 1.3;
    const isBass = i % 3 === 1;
    placeBaked(B, isBass ? bass : guitar, frame(x, 1.6, S.minZ + T + 0.28, 0), isBass ? bassFinishes[i % 2] : finishes[(i + 1) % 4]);
    B.add(hook, M.chrome, null, [x, 1.6 + (isBass ? 1.54 : 1.4), S.minZ + T + 0.11]);
  }

  // Display windows: upright guitars on stands with small combos
  const standGuitar = bakeByMaterial(buildStratStyleGuitar(1.3, { mount: "upright" }));
  const standBass = bakeByMaterial(buildPBassStyleBass(1.3, { mount: "upright" }));
  const combo = bakeByMaterial(buildComboAmp(1.6));
  placeBaked(B, standGuitar, frame(45.8, 0.75, -43.1, 0.25), finishes[1]);
  placeBaked(B, combo, frame(47.5, 0.75, -43.1, -0.15), null);
  placeBaked(B, standBass, frame(58.2, 0.75, -43.1, -0.25), null);
  placeBaked(B, combo, frame(56.6, 0.75, -43.1, 0.15), null);

  // Stacked combo amps + a head-and-cab stack along the east wall
  for (let k = 0; k < 3; k++) {
    for (const lvl of [0, 1]) placeBaked(B, combo, frame(S.maxX - T - 0.3, lvl * 0.84, -49 + k * 1.1, -Math.PI / 2), null);
  }
  const headCab = bakeByMaterial(buildHeadAndCab(1.7));
  placeBaked(B, headCab, frame(S.maxX - T - 0.4, 0, -45.1, -Math.PI / 2), null);

  // Middle-left floor: woven rug with floor-stand guitars, an amp cluster, a vintage rack + crate
  addMesh(grp, new THREE.PlaneGeometry(4.4, 6.8), std({ map: fabricStripes(["#a4553a", "#d9a86a", "#7a3a2c", "#e8cfa2"], 18), roughness: 0.95 }), [47.8, 0.026, -51], [-Math.PI / 2, 0, 0]);
  placeBaked(B, standGuitar, frame(46.3, 0, -48.5, Math.PI / 2 - 0.2), finishes[3]);
  placeBaked(B, standBass, frame(47.4, 0, -48.4, Math.PI / 2), bassFinishes[1]);
  placeBaked(B, standGuitar, frame(48.5, 0, -48.6, Math.PI / 2 + 0.25), finishes[2]);
  placeBaked(B, headCab, frame(46.1, 0, -51.2, Math.PI / 2), null);
  placeBaked(B, combo, frame(47.5, 0, -51.7, Math.PI / 2 - 0.2), null);
  placeBaked(B, combo, frame(47.4, 0, -50.5, Math.PI / 2 + 0.15), null);
  placeBaked(B, combo, frame(47.5, 0.84, -51.7, Math.PI / 2 - 0.1), null);
  const crateMats = [palette.seafoam, palette.terracotta, palette.cream, palette.duskPlum].map((c) => std({ color: c, roughness: 0.4, metalness: 0.3 }));
  const rackWood = std({ map: woodTexture({ light: "#7a4a2c", dark: "#3a2012", seed: 221 }), roughness: 0.6 });
  boxBetween(grp, rackWood, 48.4, 49.0, 0, 0.06, -54.2, -52.8, true);
  boxBetween(grp, rackWood, 48.4, 49.0, 1.12, 1.18, -54.2, -52.8, true);
  for (const z of [-54.2, -52.86]) boxBetween(grp, rackWood, 48.4, 49.0, 0, 1.18, z, z + 0.06, true);
  const rackUnit = new THREE.BoxGeometry(0.04, 0.22, 1.26);
  const rackKnob = new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10);
  const vu = new THREE.PlaneGeometry(0.14, 0.08);
  const vuMat = glowMat("#f2c27a", 0.8);
  for (const [k, yy] of [0.22, 0.48, 0.74, 1.0].entries()) {
    B.add(rackUnit, k % 2 ? M.blackMetal : M.brushedAlum, null, [48.98, yy, -53.5]);
    for (let j = 0; j < 5; j++) B.add(rackKnob, k % 2 ? M.chrome : M.blackPlastic, null, [49.01, yy, -53.95 + j * 0.16], [0, 0, Math.PI / 2]);
    if (k !== 1) B.add(vu, vuMat, null, [49.005, yy, -53.0], [0, Math.PI / 2, 0]);
  }
  boxBetween(grp, rackWood, 45.8, 46.9, 0, 0.5, -54.3, -53.2, true);
  const crateItem = new THREE.BoxGeometry(0.34, 0.12, 0.26);
  for (let i = 0; i < 4; i++) B.add(crateItem, crateMats[i], null, [46.05 + (i % 2) * 0.5, 0.56, -54.0 + Math.floor(i / 2) * 0.5], [0, (i % 2 ? 0.2 : -0.15), 0]);

  // Back-east corner: vintage electric piano + compact drum kit on a rug
  addMesh(grp, new THREE.PlaneGeometry(4.6, 4.2), std({ color: "#8a4e4a", roughness: 0.95 }), [57.2, 0.025, -55.3], [-Math.PI / 2, 0, 0]);
  const piano = buildElectricPiano(0.24);
  piano.position.set(56.1, 0, -53.75);
  grp.add(piano);
  const drums = buildDrumKit();
  drums.scale.setScalar(0.16);
  drums.position.set(58.3, 0, -56.1);
  drums.rotation.y = -0.6;
  grp.add(drums);

  // Glass-topped display counter: walnut base, warm under-lighting, gear inside
  const walnut = std({ map: woodTexture({ light: "#6b3c1f", dark: "#2b1408", lines: 70, seed: 211 }), roughness: 0.45 });
  const C = { minX: 53.2, maxX: 58.6, minZ: -51.6, maxZ: -50.4 };
  boxBetween(grp, walnut, C.minX, C.maxX, 0, 0.62, C.minZ, C.maxZ, true);
  boxBetween(grp, std({ color: "#3a2232", roughness: 0.95 }), C.minX + 0.05, C.maxX - 0.05, 0.62, 0.64, C.minZ + 0.05, C.maxZ - 0.05);
  boxBetween(grp, glowMat(palette.apricot, 1.0), C.minX + 0.08, C.maxX - 0.08, 0.64, 0.66, C.maxZ - 0.12, C.maxZ - 0.08);
  const vit = glassMat("#f2dcc0", 0.18);
  addMesh(grp, new THREE.PlaneGeometry(C.maxX - C.minX, 0.42), vit, [(C.minX + C.maxX) / 2, 0.84, C.maxZ]);
  addMesh(grp, new THREE.PlaneGeometry(C.maxX - C.minX, 0.42), vit, [(C.minX + C.maxX) / 2, 0.84, C.minZ]);
  addMesh(grp, new THREE.PlaneGeometry(C.maxX - C.minX, C.maxZ - C.minZ), vit, [(C.minX + C.maxX) / 2, 1.05, (C.minZ + C.maxZ) / 2], [-Math.PI / 2, 0, 0]);
  for (const x of [C.minX, C.maxX]) addMesh(grp, new THREE.PlaneGeometry(C.maxZ - C.minZ, 0.42), vit, [x, 0.84, (C.minZ + C.maxZ) / 2], [0, Math.PI / 2, 0]);
  const edgeX = new THREE.BoxGeometry(C.maxX - C.minX, 0.03, 0.03);
  const edgeZ = new THREE.BoxGeometry(0.03, 0.03, C.maxZ - C.minZ);
  const edgeY = new THREE.BoxGeometry(0.03, 0.42, 0.03);
  for (const z of [C.minZ, C.maxZ]) B.add(edgeX, M.brushedAlum, null, [(C.minX + C.maxX) / 2, 1.05, z]);
  for (const x of [C.minX, C.maxX]) {
    B.add(edgeZ, M.brushedAlum, null, [x, 1.05, (C.minZ + C.maxZ) / 2]);
    for (const z of [C.minZ, C.maxZ]) B.add(edgeY, M.brushedAlum, null, [x, 0.84, z]);
  }
  const pedal = new THREE.BoxGeometry(0.22, 0.07, 0.3);
  const pedalMats = [palette.terracotta, palette.seafoam, palette.apricot, palette.duskPlum, palette.cream, "#3b5f8a"].map((c) => std({ color: c, roughness: 0.35, metalness: 0.3 }));
  const pedalKnob = new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10);
  const footswitch = new THREE.CylinderGeometry(0.03, 0.03, 0.04, 10);
  for (let i = 0; i < 6; i++) {
    const x = 53.55 + i * 0.36;
    const base = frame(x, 0.64, -50.85, (i % 2 ? 1 : -1) * 0.12);
    B.add(pedal, pedalMats[i], base, [0, 0.035, 0]);
    for (const kx of [-0.06, 0.06]) B.add(pedalKnob, M.blackPlastic, base, [kx, 0.085, -0.08]);
    B.add(footswitch, M.chrome, base, [0, 0.09, 0.07]);
  }
  const deck = new THREE.BoxGeometry(0.62, 0.12, 0.32);
  const deckWin = new THREE.PlaneGeometry(0.22, 0.08);
  const deckWinMat = std({ color: "#1a1418", roughness: 0.2 });
  const reel = new THREE.CylinderGeometry(0.025, 0.025, 0.01, 12);
  for (const x of [56.0, 56.75]) {
    B.add(deck, M.brushedAlum, null, [x, 0.7, -51.15]);
    B.add(deckWin, deckWinMat, null, [x - 0.12, 0.71, -50.989]);
    for (const rx of [-0.17, -0.07]) B.add(reel, M.blackPlastic, null, [x + rx, 0.715, -50.986], [Math.PI / 2, 0, 0]);
  }
  // Round 5 Phase 6: Pedals live ONLY in glass display cases (no wall-mounted pedals).
  const ledDot = new THREE.SphereGeometry(0.016, 8, 8);
  const redLed = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff3b3b").multiplyScalar(2.0), toneMapped: false });
  const amberLed = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffae33").multiplyScalar(2.0), toneMapped: false });
  const cyanLed = new THREE.MeshBasicMaterial({ color: new THREE.Color("#48e8ff").multiplyScalar(1.9), toneMapped: false });
  // Second glass display case (west-center aisle) holding boutique effects pedals
  boxBetween(grp, walnut, 46.2, 50.4, 0, 0.62, -48.0, -47.0, true);
  boxBetween(grp, glassMat("#e8f0f6", 0.22), 46.25, 50.35, 0.62, 1.06, -47.96, -47.04, false);
  boxBetween(grp, K.darkSteel, 46.2, 50.4, 1.04, 1.08, -48.0, -47.0, false);
  const boutiqueColors = ["#38a89d", "#2d7d46", "#e06d53", "#6a4c93", "#e2b23b", "#3a6ea5", "#c0392b", "#ede6d6", "#66cdaa", "#d4b06a"];
  for (let i = 0; i < 10; i++) {
    const col = i % 5, row = i < 5 ? 0 : 1;
    const base = frame(46.65 + col * 0.78, 0.65, -47.72 + row * 0.44, 0);
    B.add(pedal, std({ color: boutiqueColors[i], roughness: 0.34, metalness: 0.35 }), base, [0, 0.035, 0]);
    for (const kx of [-0.06, 0.06]) B.add(pedalKnob, M.blackPlastic, base, [kx, 0.085, -0.08]);
    B.add(footswitch, M.chrome, base, [0, 0.09, 0.07]);
    B.add(ledDot, i % 3 === 0 ? cyanLed : i % 3 === 1 ? redLed : amberLed, base, [0, 0.085, 0.01]);
  }
  // Acoustic guitars (spruce tops + mahogany backs) on wall hangers & floor stands
  const spruceMat = std({ color: "#e5c390", roughness: 0.45 });
  const mahogMat = std({ color: "#6e3820", roughness: 0.55 });
  const soundHoleMat = std({ color: "#1a110c", roughness: 0.9 });
  const acBody = new THREE.CylinderGeometry(0.24, 0.28, 0.12, 16);
  const acUpper = new THREE.CylinderGeometry(0.18, 0.2, 0.12, 16);
  const acNeck = new THREE.BoxGeometry(0.06, 0.62, 0.04);
  const acHole = new THREE.CircleGeometry(0.075, 14);
  for (const az of [-55.2, -53.6, -52.0]) {
    const ab = frame(S.minX + T + 0.16, 2.05, az, Math.PI / 2);
    B.add(acBody, spruceMat, ab, [0, -0.14, 0], [Math.PI / 2, 0, 0]);
    B.add(acUpper, mahogMat, ab, [0, 0.12, -0.01], [Math.PI / 2, 0, 0]);
    B.add(acHole, soundHoleMat, ab, [0, 0.02, 0.065]);
    B.add(acNeck, mahogMat, ab, [0, 0.54, 0]);
  }
  // Second drum kit (compact jazz kit) & upright piano + two-tier keyboard stand
  const jazzShell = std({ color: "#3b5f8a", roughness: 0.35, metalness: 0.2 });
  B.add(new THREE.CylinderGeometry(0.36, 0.36, 0.42, 16), jazzShell, null, [56.2, 0.42, -56.4], [Math.PI / 2, 0, 0]);
  B.add(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 14), M.chrome, null, [55.55, 0.72, -56.1]);
  B.add(new THREE.CylinderGeometry(0.26, 0.26, 0.36, 14), jazzShell, null, [56.85, 0.56, -56.1]);
  B.add(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 16), M.cymbal, null, [55.4, 1.28, -56.45]);
  // Upright piano against north-west wall
  const pianoMat = std({ color: "#1c181a", roughness: 0.25, metalness: 0.1 });
  boxBetween(grp, pianoMat, 46.2, 48.0, 0, 1.28, -57.1, -56.4, true);
  boxBetween(grp, std({ color: "#f6f0e6", roughness: 0.3 }), 46.32, 47.88, 0.74, 0.8, -56.4, -56.12, false);
  boxBetween(grp, pianoMat, 46.7, 47.5, 0, 0.52, -55.85, -55.45, true);
  // Two-tier keyboard stand with extra synths
  for (const ky of [0.82, 1.18]) {
    boxBetween(grp, K.darkSteel, 50.4, 52.0, ky - 0.04, ky, -56.8, -56.3, false);
    boxBetween(grp, std({ color: "#232028", roughness: 0.4 }), 50.45, 51.95, ky, ky + 0.09, -56.78, -56.34, false);
    boxBetween(grp, std({ color: "#f4ede0", roughness: 0.3 }), 50.55, 51.85, ky + 0.08, ky + 0.11, -56.5, -56.35, false);
  }
  // Abstract music-themed wall posters (geometric shapes only, no band names or logos)
  const posterSpecs = [
    [S.maxX - T - 0.06, 2.6, -49.2, -Math.PI / 2, "#d86b52", "#f4e6d2"],
    [S.maxX - T - 0.06, 2.6, -46.8, -Math.PI / 2, "#3c8d8a", "#f2c572"],
    [S.maxX - T - 0.06, 2.6, -44.6, -Math.PI / 2, "#6b4c8a", "#f4e6d2"],
    [49.5, 2.7, S.minZ + T + 0.06, 0, "#d49b4b", "#1e1a22"],
  ];
  for (const [px, py, pz, ry, bg, fg] of posterSpecs) {
    const pf = frame(px, py, pz, ry);
    B.add(new THREE.BoxGeometry(0.95, 1.3, 0.03), K.darkSteel, pf, [0, 0, 0]);
    B.add(new THREE.PlaneGeometry(0.84, 1.18), std({ color: bg, roughness: 0.7 }), pf, [0, 0, 0.02]);
    B.add(new THREE.CircleGeometry(0.24, 18), std({ color: fg, roughness: 0.6 }), pf, [0, 0.14, 0.026]);
    B.add(new THREE.BoxGeometry(0.56, 0.08, 0.01), std({ color: fg, roughness: 0.6 }), pf, [0, -0.26, 0.026]);
  }

  // Phase 8: Brass instruments (saxophone + trumpet) & analog modular synth on the back rack
  const brassMat = std({ color: "#d8ad4c", metalness: 0.85, roughness: 0.22 });
  // Brass saxophone on the east end of the walnut showcase counter
  const saxBase = frame(58.05, 1.06, -51.0, -0.35);
  B.add(new THREE.CylinderGeometry(0.032, 0.048, 0.56, 12), brassMat, saxBase, [0, 0.34, 0], [0, 0, 0.12]);
  B.add(new THREE.TorusGeometry(0.09, 0.04, 8, 16, Math.PI), brassMat, saxBase, [0.06, 0.08, 0], [0, 0, Math.PI]);
  B.add(new THREE.CylinderGeometry(0.11, 0.045, 0.24, 14), brassMat, saxBase, [0.15, 0.22, 0], [0, 0, -0.22]);
  B.add(new THREE.CylinderGeometry(0.02, 0.028, 0.16, 10), brassMat, saxBase, [-0.06, 0.64, 0], [0, 0, 0.72]);
  // Brass trumpet beside the sax
  const trpBase = frame(57.45, 1.12, -51.0, 0.25);
  B.add(new THREE.CylinderGeometry(0.016, 0.016, 0.48, 10), brassMat, trpBase, [0, 0.04, 0], [0, 0, Math.PI / 2]);
  B.add(new THREE.CylinderGeometry(0.075, 0.018, 0.16, 12), brassMat, trpBase, [0.28, 0.04, 0], [0, 0, -Math.PI / 2]);
  for (const vx of [-0.04, 0, 0.04]) B.add(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 8), brassMat, trpBase, [vx, 0.08, 0]);
  // Glowing amber tube window on the main head-and-cab stack
  B.add(new THREE.PlaneGeometry(0.18, 0.75), amberLed, null, [S.maxX - T - 0.78, 1.48, -45.1], [0, -Math.PI / 2, 0]);
  // Analog modular synth perched on top of the vintage rack
  const synBase = frame(48.7, 1.24, -53.5, Math.PI / 2);
  B.add(new THREE.BoxGeometry(1.18, 0.12, 0.44), std({ color: "#1c1a20", roughness: 0.45 }), synBase, [0, 0, 0]);
  B.add(new THREE.BoxGeometry(1.12, 0.34, 0.08), std({ color: "#25222a", roughness: 0.4 }), synBase, [0, 0.22, -0.16], [-0.28, 0, 0]);
  for (let s = 0; s < 6; s++) B.add(ledDot, s % 2 ? cyanLed : amberLed, synBase, [-0.42 + s * 0.17, 0.28, -0.11]);
  // Mini synth keys
  B.add(new THREE.BoxGeometry(0.96, 0.03, 0.16), std({ color: "#f4ede0", roughness: 0.3 }), synBase, [0, 0.07, 0.1]);

  const micBody = new THREE.CylinderGeometry(0.045, 0.035, 0.22, 14);
  const micHead = new THREE.SphereGeometry(0.065, 16, 12);
  for (const [x, rot] of [[57.6, 0.4], [58.05, -0.3]]) {
    B.add(micBody, M.chrome, null, [x, 0.69, -50.85], [Math.PI / 2, rot, 0]);
    B.add(micHead, M.brushedAlum, null, [x + Math.sin(rot) * 0.15, 0.69, -50.85 + Math.cos(rot) * 0.15]);
  }
  boxBetween(grp, M.blackMetal, 57.8, 58.4, 1.05, 1.32, -51.4, -51.0);
  boxBetween(grp, M.brushedAlum, 57.85, 58.35, 1.32, 1.36, -51.35, -51.15);

  // Warm hanging brass pendant lamps
  const cord = new THREE.CylinderGeometry(0.012, 0.012, 1.25, 6);
  const shade = new THREE.ConeGeometry(0.32, 0.36, 24, 1, true);
  const brass = std({ color: "#b8894a", metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide });
  const pendantBulb = new THREE.SphereGeometry(0.1, 12, 8);
  const pendantGlow = glowMat("#ffd09a", 1.6);
  const pendantHalo = haloMat(palette.sunsetAmber, 0.4);
  const pendants = makeBatcher();
  for (const [x, z] of [[47.5, -46.5], [52, -46.5], [47.5, -52.5], [52, -52.5], [55.9, -51]]) {
    pendants.add(cord, M.blackMetal, null, [x, H - 0.62, z]);
    pendants.add(shade, brass, null, [x, 3.6, z]);
    pendants.add(pendantBulb, pendantGlow, null, [x, 3.47, z]);
    halo(roof, pendantHalo, [x, 3.35, z], 1.8);
  }
  pendants.flush(roof);

  const light = new THREE.PointLight("#ffb878", 30, 17, 1.6);
  light.position.set(51.5, 3.6, -49.5);
  grp.add(light);

  B.flush(grp);
  return { group: grp, roof };
}

export function buildPhase2Spaces() {
  const M = getInstrumentMaterials();
  const K = {
    darkSteel: std({ color: "#2a2326", metalness: 0.7, roughness: 0.4 }),
    brushed: std({ color: "#bdb4aa", metalness: 0.85, roughness: 0.3 }),
    roof: std({ color: "#2e2426", roughness: 0.82, metalness: 0.1 }),
    storeGlass: glassMat("#f2d9bd", 0.2),
    railGlass: glassMat("#f0d2b4", 0.18),
    railSteel: std({ color: "#b8aca0", metalness: 0.9, roughness: 0.25 }),
    creamGlow: glowMat(palette.cream, 0.95),
    mullionGeo: new THREE.BoxGeometry(0.1, 1, 0.12),
    postGeo: new THREE.CylinderGeometry(0.04, 0.05, 1.0, 6),
  };
  const club = buildClub(K);
  const station = buildStation(K);
  const pier = buildPier(K);
  const pawn = buildMusicStore(K, M);
  return {
    groups: {
      "underground-club": club.group,
      "elevated-train-platform": station.group,
      "pier-lighthouse": pier.group,
      "music-store": pawn.group,
    },
    roofs: { "underground-club": [club.roof], "music-store": [pawn.roof] },
    clubLights: club.lights,
    stationCanopy: station.canopy,
    trainGroup: station.train,
    rainLines: null,
    lighthouseBeam: pier.beam,
  };
}
