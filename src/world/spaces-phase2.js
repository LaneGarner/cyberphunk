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

// The six Phase-2 walkable spaces, built in their design coordinates (city.js moves
// each into its building). Repeated props are
// instanced (one draw call per geometry + material pair) and every geometry, material
// and canvas texture lives on a mesh under the returned group, so disposeObject()
// frees all of it on realm switches.

export const LAUNDRY = { minX: -64, maxX: -50, minZ: -21, maxZ: -7, wall: 0.35, height: 4.6, doorMinX: -59.5, doorMaxX: -54.5 };

export const CLUB = {
  minX: -61,
  maxX: -43,
  minZ: -58,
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
  trackMinZ: -43,
  trackMaxZ: 43,
  canopyY: 8.1,
};

export const PLAZA = { minX: -14, maxX: 14, minZ: -62, maxZ: -38, fountain: [0, -50], basinR: 4.25 };

// The pier now sits over an indoor basin inside its boathouse (`hall`); the quay runs
// from the doorway to the basin edge at seawallZ.
export const PIER = {
  minX: -29.2,
  maxX: -18.8,
  cx: -24,
  minZ: 36,
  maxZ: 66,
  y: 0.65,
  rampMinZ: 34.5,
  rampMaxZ: 36.5,
  seawallZ: 36,
  lighthouse: [-24, 62.5],
  hall: { minX: -33, maxX: -15, minZ: 32.6, maxZ: 68.4, wall: 0.4 },
};

export const PAWN = { minX: 44, maxX: 60, minZ: -58, maxZ: -42, wall: 0.4, height: 5, doorMinX: 49, doorMaxX: 55 };

function aabb(minX, maxX, minZ, maxZ, height) {
  return { minX, maxX, minZ, maxZ, height };
}

// ---------- collision ----------
const LT = LAUNDRY.wall;
const CT = CLUB.wall;
const PT = PAWN.wall;
const D = STATION.deck;

function column(x, z, half, height) {
  return aabb(x - half, x + half, z - half, z + half, height);
}

const DECK_BENTS = [-10, 10, 15.4];
const TRACK_BENTS = [-38, -24, 24, 38];
const ARCADE_Z = [-60, -56, -52, -48, -44, -40];
const ARCADE_BENCH_Z = [-58, -50, -42];
const PLAZA_LAMPS = [[-9.5, -60.5], [9.5, -60.5], [-9.5, -39.5], [9.5, -39.5]];

export const phase2Colliders = {
  // Laundromat shell (wide entrance left open), washer banks, folding tables, chairs, dispenser
  "laundromat-2am": [
    aabb(LAUNDRY.minX, LAUNDRY.doorMinX, LAUNDRY.maxZ - LT, LAUNDRY.maxZ, LAUNDRY.height),
    aabb(LAUNDRY.doorMaxX, LAUNDRY.maxX, LAUNDRY.maxZ - LT, LAUNDRY.maxZ, LAUNDRY.height),
    aabb(LAUNDRY.minX, LAUNDRY.minX + LT, LAUNDRY.minZ, LAUNDRY.maxZ, LAUNDRY.height),
    aabb(LAUNDRY.maxX - LT, LAUNDRY.maxX, LAUNDRY.minZ, LAUNDRY.maxZ, LAUNDRY.height),
    aabb(LAUNDRY.minX, LAUNDRY.maxX, LAUNDRY.minZ, LAUNDRY.minZ + LT, LAUNDRY.height),
    aabb(-63.65, -62.6, -19.2, -8.8, 2.2),
    aabb(-62.5, -50.95, -20.65, -19.6, 2.5),
    aabb(-60.2, -54.8, -15.8, -14.6, 1.0),
    aabb(-51.1, -50.35, -16.9, -9.6, 1.0),
    aabb(-51.25, -50.35, -19.3, -17.8, 2.0),
  ],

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
    aabb(-54.5, -49.5, -56.4, -54.6, 1.2),
    aabb(-57.6, -55.4, -57.55, -55.4, 3.8),
    aabb(-48.6, -46.4, -57.55, -55.4, 3.8),
    aabb(CLUB.minX + CT, -58.3, -55.2, -43.8, 1.2),
    aabb(-45.7, CLUB.maxX - CT, -55.2, -43.8, 1.2),
  ],

  // Elevated platform: ticket hall under the north deck, deck + track piers (the East
  // avenue stays open underneath), canopy columns standing on the deck piers
  "elevated-train-platform": [
    aabb(D.minX, D.maxX, STATION.hall.minZ, STATION.hall.maxZ, D.y),
    ...DECK_BENTS.flatMap((z) => [column(53, z, 0.4, STATION.canopyY), column(59, z, 0.4, D.y), column(STATION.trackX, z, 0.5, 4.2)]),
    ...TRACK_BENTS.map((z) => column(STATION.trackX, z, 0.5, 4.2)),
    column(53, -15.4, 0.4, STATION.canopyY),
  ],

  // Rain plaza: fountain basin, arcade pillars + back walls, wet stone benches, lamps
  "rain-soaked-plaza": [
    aabb(-PLAZA.basinR, PLAZA.basinR, PLAZA.fountain[1] - PLAZA.basinR, PLAZA.fountain[1] + PLAZA.basinR, 1.4),
    ...[-1, 1].flatMap((sg) => [
    ...ARCADE_Z.flatMap((z) => [column(sg * 11.2, z, 0.18, 3.8), column(sg * 13.8, z, 0.18, 3.8)]),
    ...ARCADE_BENCH_Z.map((z) => aabb(Math.min(sg * 12.6, sg * 13.4), Math.max(sg * 12.6, sg * 13.4), z - 1.2, z + 1.2, 1.0)),
    aabb(Math.min(sg * 14, sg * 14.4), Math.max(sg * 14, sg * 14.4), PLAZA.minZ, PLAZA.maxZ, 4.2),
    ]),
    ...PLAZA_LAMPS.map(([x, z]) => column(x, z, 0.22, 4.5)),
  ],

  // Pier: basin wall either side of the pier entrance, pier side rails, end rail, lighthouse, benches
  "pier-lighthouse": [
    aabb(PIER.hall.minX, PIER.minX, 35.5, 36.5, 1.4),
    aabb(PIER.maxX, PIER.hall.maxX, 35.5, 36.5, 1.4),
    aabb(PIER.minX - 0.6, PIER.minX, PIER.minZ, PIER.maxZ + 0.6, 1.8),
    aabb(PIER.maxX, PIER.maxX + 0.6, PIER.minZ, PIER.maxZ + 0.6, 1.8),
    aabb(PIER.minX - 0.6, PIER.maxX + 0.6, PIER.maxZ, PIER.maxZ + 0.6, 1.8),
    aabb(PIER.lighthouse[0] - 2.6, PIER.lighthouse[0] + 2.6, PIER.lighthouse[1] - 2.6, PIER.lighthouse[1] + 2.6, 18),
    aabb(PIER.cx - 4.95, PIER.cx - 4.05, 54.8, 57.2, 1.6),
    aabb(PIER.cx + 4.05, PIER.cx + 4.95, 54.8, 57.2, 1.6),
  ],

  // Pawn shop shell (wide entrance), window displays, counter, amp stack, drum/piano corner, wall racks
  "pawn-shop": [
    aabb(PAWN.minX, PAWN.doorMinX, PAWN.maxZ - PT, PAWN.maxZ, PAWN.height),
    aabb(PAWN.doorMaxX, PAWN.maxX, PAWN.maxZ - PT, PAWN.maxZ, PAWN.height),
    aabb(PAWN.minX, PAWN.minX + PT, PAWN.minZ, PAWN.maxZ, PAWN.height),
    aabb(PAWN.maxX - PT, PAWN.maxX, PAWN.minZ, PAWN.maxZ, PAWN.height),
    aabb(PAWN.minX, PAWN.maxX, PAWN.minZ, PAWN.minZ + PT, PAWN.height),
    aabb(44.4, 48.6, -43.6, -42.4, 1.0),
    aabb(55.4, 59.6, -43.6, -42.4, 1.0),
    aabb(53.2, 58.6, -51.6, -50.4, 1.1),
    aabb(58.4, 59.6, -49.6, -44.2, 2.2),
    aabb(54.8, 59.6, -57.6, -53, 1.8),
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

// ---------- 1. Laundromat at 2AM ----------
function terrazzoTiles() {
  return canvasTexture(256, 256, (g, w) => {
    const r = rng(303);
    const n = 4;
    const s = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        g.fillStyle = (i + j) % 2 ? "#d9cbb2" : "#7fa49c";
        g.fillRect(i * s, j * s, s, s);
        for (let k = 0; k < 40; k++) {
          g.fillStyle = `rgba(${(i + j) % 2 ? "70,60,52" : "235,225,205"},${0.12 + r() * 0.18})`;
          g.fillRect(i * s + r() * s, j * s + r() * s, 2 + r() * 3, 2 + r() * 3);
        }
      }
    }
    g.strokeStyle = "#4a4240";
    g.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      g.beginPath();
      g.moveTo(i * s, 0);
      g.lineTo(i * s, w);
      g.moveTo(0, i * s);
      g.lineTo(w, i * s);
      g.stroke();
    }
  }, [5, 5]);
}

function buildLaundromat(K) {
  const grp = new THREE.Group();
  grp.name = "space-laundromat-2am";
  const L = LAUNDRY;
  const T = L.wall;
  const H = L.height;
  const B = makeBatcher();
  const cx = (L.minX + L.maxX) / 2;
  const cz = (L.minZ + L.maxZ) / 2;

  const floor = std({ map: terrazzoTiles(), roughness: 0.32, metalness: 0.05 });
  addMesh(grp, new THREE.PlaneGeometry(L.maxX - L.minX - 2 * T, L.maxZ - L.minZ - 2 * T), floor, [cx, 0.02, cz], [-Math.PI / 2, 0, 0]);

  const stucco = std({ color: "#a98d7f", roughness: 0.92 });
  const interior = std({ color: "#dccfb9", roughness: 0.88 });
  boxBetween(grp, stucco, L.minX, L.minX + T, 0, H, L.minZ, L.maxZ, true);
  boxBetween(grp, stucco, L.maxX - T, L.maxX, 0, H, L.minZ, L.maxZ, true);
  boxBetween(grp, stucco, L.minX, L.maxX, 0, H, L.minZ, L.minZ + T, true);
  const skinGeoZ = new THREE.PlaneGeometry(L.maxZ - L.minZ - 2 * T, H);
  addMesh(grp, skinGeoZ, interior, [L.minX + T + 0.01, H / 2, cz], [0, Math.PI / 2, 0]);
  addMesh(grp, skinGeoZ, interior, [L.maxX - T - 0.01, H / 2, cz], [0, -Math.PI / 2, 0]);
  addMesh(grp, new THREE.PlaneGeometry(L.maxX - L.minX - 2 * T, H), interior, [cx, H / 2, L.minZ + T + 0.01]);
  // Seafoam tiled wainscot band on the east wall
  const wainscot = std({ color: "#6f9c93", roughness: 0.4 });
  boxBetween(grp, wainscot, L.maxX - T - 0.04, L.maxX - T, 0, 1.15, L.minZ + T, L.maxZ - T);

  // Glass storefront with dark mullions either side of a wide open entrance
  const fz0 = L.maxZ - T;
  for (const [x0, x1] of [[L.minX, L.doorMinX], [L.doorMaxX, L.maxX]]) {
    boxBetween(grp, stucco, x0, x1, 0, 0.6, fz0, L.maxZ);
    addMesh(grp, new THREE.PlaneGeometry(x1 - x0 - 0.1, 2.9), K.storeGlass, [(x0 + x1) / 2, 2.05, L.maxZ - T / 2]);
    const xs = [x0 + 0.06, (x0 + x1) / 2, x1 - 0.06];
    for (const x of xs) B.add(K.mullionGeo, K.darkSteel, null, [x, 2.05, L.maxZ - T / 2], [0, 0, 0], [1, 2.95, 1]);
    boxBetween(grp, K.darkSteel, x0, x1, 3.5, 3.6, fz0, L.maxZ);
  }
  boxBetween(grp, stucco, L.minX, L.maxX, 3.6, H, fz0, L.maxZ, true);
  const fascia = std({ color: palette.seafoam, roughness: 0.6 });
  boxBetween(grp, fascia, L.minX + 0.2, L.maxX - 0.2, 3.72, 4.3, L.maxZ, L.maxZ + 0.1);
  // Abstract porthole emblem (no text)
  addMesh(grp, new THREE.TorusGeometry(0.22, 0.035, 8, 32), glowMat(palette.cream, 1.0), [cx, 4.01, L.maxZ + 0.12]);
  addMesh(grp, new THREE.CircleGeometry(0.16, 24), glowMat("#9fd0c6", 0.7), [cx, 4.01, L.maxZ + 0.11]);
  for (const x of [L.doorMinX, L.doorMaxX]) boxBetween(grp, K.darkSteel, x - 0.07, x + 0.07, 0, 3.55, fz0 - 0.02, L.maxZ + 0.02);
  halo(grp, haloMat("#cfe6dc", 0.22), [(L.doorMinX + L.doorMaxX) / 2, 2, L.maxZ + 0.4], 7, 4.5);

  // Roof + ceiling (quiet cream / seafoam / cream light strips) hide together while inside
  const roof = new THREE.Group();
  roof.name = "laundromat-roof";
  boxBetween(roof, K.roof, L.minX - 0.15, L.maxX + 0.15, H, H + 0.3, L.minZ - 0.15, L.maxZ + 0.15, true);
  const ceiling = makeBatcher();
  const housing = std({ color: "#3a3234", roughness: 0.6 });
  const strip = new THREE.BoxGeometry(10.5, 0.05, 0.22);
  const stripHouse = new THREE.BoxGeometry(10.7, 0.1, 0.34);
  [[-18, K.creamGlow], [-14, glowMat("#a9d6cb", 0.75)], [-10, K.creamGlow]].forEach(([z, mat]) => {
    ceiling.add(stripHouse, housing, null, [cx + 0.4, H - 0.08, z]);
    ceiling.add(strip, mat, null, [cx + 0.4, H - 0.15, z]);
  });
  ceiling.flush(roof);
  grp.add(roof);

  // Front-loading washers (west row + north row) with stacked dryers on the north wall
  const W = {
    body: new THREE.BoxGeometry(1.06, 1.15, 0.95),
    panel: new THREE.BoxGeometry(1.0, 0.18, 0.04),
    drawer: new THREE.BoxGeometry(0.3, 0.1, 0.04),
    knob: new THREE.CylinderGeometry(0.04, 0.04, 0.04, 14),
    led: new THREE.PlaneGeometry(0.12, 0.035),
    bezel: new THREE.TorusGeometry(0.33, 0.045, 10, 36),
    glass: new THREE.CircleGeometry(0.31, 32),
    drum: new THREE.CircleGeometry(0.3, 28),
    baffle: new THREE.BoxGeometry(0.05, 0.16, 0.02),
  };
  const WM = {
    body: std({ color: "#c9c1b7", metalness: 0.72, roughness: 0.34 }),
    panel: std({ color: "#2b2528", roughness: 0.45, metalness: 0.3 }),
    drawer: std({ color: "#d9d2c8", metalness: 0.8, roughness: 0.22 }),
    bezel: std({ color: "#e2ddd6", metalness: 0.92, roughness: 0.18 }),
    glass: new THREE.MeshPhysicalMaterial({ color: "#1d1a1f", roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.5, depthWrite: false }),
    drum: glowMat("#f1c48e", 0.5),
    baffle: std({ color: "#6a625c", metalness: 0.6, roughness: 0.4 }),
    led: glowMat(palette.seafoam, 1.1),
  };
  const drums = [];
  const r = rng(17);
  const washer = (x, y, z, rotY, dryer) => {
    const base = frame(x, y, z, rotY);
    B.add(W.body, WM.body, base, [0, 0.575, 0]);
    B.add(W.panel, WM.panel, base, [0, 1.03, 0.49]);
    if (!dryer) B.add(W.drawer, WM.drawer, base, [-0.3, 1.03, 0.515]);
    B.add(W.knob, WM.bezel, base, [0.3, 1.03, 0.52], [Math.PI / 2, 0, 0]);
    B.add(W.led, WM.led, base, [0.06, 1.03, 0.512]);
    B.add(W.bezel, WM.bezel, base, [0, 0.52, 0.49]);
    B.add(W.glass, WM.glass, base, [0, 0.52, 0.505]);
    const holder = new THREE.Group();
    holder.position.set(0, 0.52, 0.47).applyMatrix4(base);
    holder.rotation.y = rotY;
    const spin = new THREE.Group();
    addMesh(spin, W.drum, WM.drum);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      addMesh(spin, W.baffle, WM.baffle, [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.01], [0, 0, a + Math.PI / 2]);
    }
    spin.rotation.z = r() * Math.PI * 2;
    spin.userData.speed = (dryer ? 1.1 : 0.7) + r() * 0.6;
    holder.add(spin);
    grp.add(holder);
    drums.push(spin);
  };
  for (let i = 0; i < 9; i++) washer(L.minX + T + 0.5, 0, -18.6 + i * 1.15, Math.PI / 2, false);
  for (let i = 0; i < 10; i++) {
    washer(-61.9 + i * 1.15, 0, L.minZ + T + 0.5, 0, false);
    washer(-61.9 + i * 1.15, 1.17, L.minZ + T + 0.5, 0, true);
  }

  // Detergent shelf above the west row
  const shelfWood = std({ map: woodTexture({ light: "#a6744a", dark: "#5b3a22", seed: 141 }), roughness: 0.55 });
  boxBetween(grp, shelfWood, L.minX + T, L.minX + T + 0.45, 2.05, 2.11, -19.2, -8.8);
  const bottle = new THREE.CylinderGeometry(0.09, 0.1, 0.32, 12);
  const cap = new THREE.CylinderGeometry(0.05, 0.05, 0.06, 10);
  const bottleMats = [std({ color: palette.terracotta, roughness: 0.4 }), std({ color: palette.cream, roughness: 0.4 }), std({ color: palette.seafoam, roughness: 0.4 })];
  for (let z = -18.8; z < -9; z += 0.42) {
    if (r() < 0.25) continue;
    const m = bottleMats[Math.floor(r() * 3)];
    const x = L.minX + T + 0.2 + (r() - 0.5) * 0.08;
    B.add(bottle, m, null, [x, 2.27, z]);
    B.add(cap, WM.panel, null, [x, 2.46, z]);
  }

  // Wooden folding tables with neat stacks of folded laundry
  const tableTop = std({ map: woodTexture({ light: "#c08a5a", dark: "#6e4528", seed: 151, repeat: [2, 1] }), roughness: 0.5 });
  const topGeo = new THREE.BoxGeometry(2.6, 0.06, 1.2);
  const legGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8);
  const towel = new THREE.BoxGeometry(0.42, 0.07, 0.32);
  const fabrics = [std({ color: palette.cream, roughness: 0.95 }), std({ color: palette.terracotta, roughness: 0.95 }), std({ color: palette.seafoam, roughness: 0.95 }), std({ color: palette.dustyRose, roughness: 0.95 })];
  for (const tx of [-58.9, -56.1]) {
    B.add(topGeo, tableTop, null, [tx, 0.94, -15.2]);
    for (const sx of [-1.2, 1.2]) for (const sz of [-0.52, 0.52]) B.add(legGeo, K.darkSteel, null, [tx + sx, 0.45, -15.2 + sz]);
    for (let s = 0; s < 3; s++) {
      const n = 2 + Math.floor(r() * 4);
      const px = tx - 0.8 + s * 0.8 + (r() - 0.5) * 0.1;
      const pz = -15.2 + (r() - 0.5) * 0.4;
      for (let k = 0; k < n; k++) B.add(towel, fabrics[(s + k + (tx > -57 ? 1 : 0)) % 4], null, [px, 1.005 + k * 0.072, pz], [0, (r() - 0.5) * 0.12, 0]);
    }
  }
  // Wire laundry basket
  addMesh(grp, new THREE.CylinderGeometry(0.32, 0.26, 0.42, 16, 1, true), std({ color: "#c9c1b7", metalness: 0.8, roughness: 0.4, wireframe: true }), [-54.3, 0.21, -13.6]);

  // Molded waiting chairs along the east wall
  const seat = new THREE.BoxGeometry(0.5, 0.06, 0.46);
  const back = new THREE.BoxGeometry(0.5, 0.42, 0.05);
  const chairLeg = new THREE.BoxGeometry(0.04, 0.44, 0.04);
  const plastic = std({ color: "#d39b74", roughness: 0.45 });
  const rail = new THREE.BoxGeometry(0.05, 0.05, 7.1);
  B.add(rail, K.darkSteel, null, [-50.8, 0.38, -13.25]);
  for (let i = 0; i < 7; i++) {
    const base = frame(-50.78, 0, -16.3 + i * 1.0, -Math.PI / 2);
    B.add(seat, plastic, base, [0, 0.46, 0]);
    B.add(back, plastic, base, [0, 0.72, -0.24], [-0.12, 0, 0]);
    for (const sx of [-0.2, 0.2]) B.add(chairLeg, K.darkSteel, base, [sx, 0.22, 0]);
  }

  // Soap / change dispenser cabinet
  const cabinet = std({ color: "#3f625d", roughness: 0.5, metalness: 0.35 });
  boxBetween(grp, cabinet, -51.25, L.maxX - T, 0, 1.95, -19.3, -17.8);
  addMesh(grp, new THREE.PlaneGeometry(1.1, 0.8), glowMat("#f2dcb8", 0.75), [-51.26, 1.35, -18.55], [0, -Math.PI / 2, 0]);
  const btn = new THREE.BoxGeometry(0.04, 0.08, 0.14);
  for (let i = 0; i < 4; i++) B.add(btn, WM.drawer, null, [-51.27, 0.78, -19.0 + i * 0.3]);
  addMesh(grp, new THREE.BoxGeometry(0.06, 0.25, 0.9), WM.panel, [-51.27, 0.35, -18.55]);

  // Wall clock (no numerals) above the chairs
  const clock = new THREE.Group();
  clock.position.set(L.maxX - T - 0.03, 3.0, -13);
  clock.rotation.y = -Math.PI / 2;
  addMesh(clock, new THREE.CircleGeometry(0.34, 32), std({ color: palette.cream, roughness: 0.5 }));
  addMesh(clock, new THREE.TorusGeometry(0.35, 0.03, 8, 32), WM.bezel);
  addMesh(clock, new THREE.BoxGeometry(0.025, 0.22, 0.01), WM.panel, [0.04, 0.09, 0.01], [0, 0, -0.42]);
  addMesh(clock, new THREE.BoxGeometry(0.02, 0.3, 0.01), WM.panel, [0, -0.13, 0.015], [0, 0, 0.1]);
  grp.add(clock);

  const light = new THREE.PointLight("#ffe2c6", 22, 15, 1.6);
  light.position.set(cx, 3.9, -14);
  grp.add(light);

  B.flush(grp);
  return { group: grp, roof, drums };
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
  const lights = [
    { material: floorAmber, base: floorAmber.color.clone(), phase: 0 },
    { material: floorPlum, base: floorPlum.color.clone(), phase: Math.PI },
    { material: covePlum, base: covePlum.color.clone(), phase: Math.PI / 2 },
  ];

  // DJ booth: walnut front, dual turntables, mixer, gooseneck lamp
  const walnut = std({ map: woodTexture({ light: "#6b3c1f", dark: "#2b1408", lines: 70, seed: 161 }), roughness: 0.45 });
  const matte = std({ color: "#161215", roughness: 0.85 });
  boxBetween(grp, walnut, -54.5, -49.5, 0, 1.1, -56.4, -54.6, true);
  boxBetween(grp, matte, -54.6, -49.4, 1.1, 1.16, -56.5, -54.5);
  boxBetween(grp, coveAmber, -54.4, -49.6, 0.08, 0.12, -54.59, -54.56);
  const plinth = new THREE.BoxGeometry(0.9, 0.1, 0.7);
  const platter = new THREE.CylinderGeometry(0.3, 0.3, 0.03, 32);
  const record = new THREE.CylinderGeometry(0.29, 0.29, 0.012, 32);
  const label = new THREE.CylinderGeometry(0.09, 0.09, 0.014, 20);
  const arm = new THREE.BoxGeometry(0.02, 0.02, 0.36);
  const recordMat = std({ color: "#0f0c10", roughness: 0.25 });
  const labelMat = std({ color: palette.terracotta, roughness: 0.5 });
  for (const x of [-53.5, -50.5]) {
    B.add(plinth, K.brushed, null, [x, 1.21, -55.5]);
    B.add(platter, K.darkSteel, null, [x - 0.08, 1.275, -55.5]);
    B.add(record, recordMat, null, [x - 0.08, 1.295, -55.5]);
    B.add(label, labelMat, null, [x - 0.08, 1.3, -55.5]);
    B.add(arm, K.brushed, null, [x + 0.3, 1.31, -55.46], [0, 0.35, 0]);
  }
  boxBetween(grp, K.darkSteel, -52.35, -51.65, 1.16, 1.24, -55.8, -55.2);
  const knob = new THREE.CylinderGeometry(0.025, 0.025, 0.03, 10);
  const knobMat = std({ color: palette.cream, roughness: 0.4 });
  const fader = new THREE.BoxGeometry(0.04, 0.03, 0.08);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) B.add(knob, knobMat, null, [-52.24 + i * 0.16, 1.255, -55.7 + j * 0.1]);
    B.add(fader, coveAmber, null, [-52.24 + i * 0.16, 1.255, -55.3]);
  }
  addMesh(grp, new THREE.CylinderGeometry(0.012, 0.012, 0.45, 6), brass, [-49.75, 1.38, -56.2], [0.4, 0, 0]);
  addMesh(grp, new THREE.SphereGeometry(0.05, 10, 8), glowMat("#ffd09a", 1.3), [-49.75, 1.58, -56.05]);

  // Speaker stacks: matte black with walnut cheeks, warm-ringed drivers
  const cone = new THREE.CircleGeometry(1, 32);
  const coneMat = std({ color: "#141012", roughness: 0.7 });
  const ring = new THREE.TorusGeometry(1, 0.06, 8, 40);
  const ringMat = glowMat(palette.sunsetAmber, 0.6);
  const cap = new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const cheek = new THREE.BoxGeometry(0.08, 1, 2.15);
  for (const x0 of [-57.6, -48.6]) {
    const mx = x0 + 1.1;
    const zf = -55.4;
    boxBetween(grp, matte, x0 + 0.08, x0 + 2.12, 0, 1.45, -57.55, zf, true);
    boxBetween(grp, matte, x0 + 0.08, x0 + 2.12, 1.48, 3.75, -57.45, zf, true);
    for (const sx of [x0 + 0.04, x0 + 2.16]) {
      B.add(cheek, walnut, null, [sx, 0.725, (-57.55 + zf) / 2], [0, 0, 0], [1, 1.45, 1]);
      B.add(cheek, walnut, null, [sx, 2.615, (-57.45 + zf) / 2], [0, 0, 0], [1, 2.27, 0.95]);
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
  for (const sg of [-1, 1]) {
    const wall = sg < 0 ? C.minX + T : C.maxX - T;
    const seatX = wall - sg * 0.575;
    B.add(seatGeo, velvet, null, [seatX, 0.225, -49.5]);
    B.add(backGeo, velvet, null, [wall - sg * 0.175, 0.875, -49.5]);
    for (const z of [-55.1, -51.37, -47.63, -43.9]) B.add(divider, walnut, null, [wall - sg * 0.7, 0.75, z]);
    for (const z of [-53.23, -49.5, -45.77]) {
      const tx = wall - sg * 1.75;
      B.add(tableTop, brass, null, [tx, 0.68, z]);
      B.add(stem, matte, null, [tx, 0.33, z]);
      B.add(candle, candleMat, null, [tx, 0.75, z]);
    }
  }

  halo(grp, haloMat(palette.duskPlum, 0.2), [-52, 2.6, -50], 14, 6);
  const light = new THREE.PointLight("#ff9e74", 30, 18, 1.6);
  light.position.set(-52, 4.2, -51);
  grp.add(light);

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

  // Track viaduct: steel girder bed, ties, dual rails, buffer stops
  boxBetween(grp, girder, 60.4, 64.2, 3.5, 4.15, S.trackMinZ, S.trackMaxZ, true);
  boxBetween(grp, glowMat(palette.apricot, 0.35), 64.2, 64.23, 3.62, 3.68, S.trackMinZ, S.trackMaxZ);
  const tie = new THREE.BoxGeometry(3.4, 0.12, 0.32);
  const tieMat = std({ color: "#6e625c", roughness: 0.9 });
  for (let z = S.trackMinZ + 0.4; z < S.trackMaxZ; z += 0.9) B.add(tie, tieMat, null, [S.trackX, 4.21, z]);
  const railGeo = new THREE.BoxGeometry(0.12, 0.16, S.trackMaxZ - S.trackMinZ);
  for (const x of S.rails) B.add(railGeo, K.brushed, null, [x, 4.35, 0]);
  for (const z of [S.trackMinZ + 0.3, S.trackMaxZ - 0.3]) boxBetween(grp, std({ color: palette.terracotta, roughness: 0.6 }), 60.8, 63.7, 4.15, 5.0, z - 0.25, z + 0.25);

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

  // Ramp up from the street (north side of the East avenue)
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

  const light = new THREE.PointLight("#ffc48c", 28, 20, 1.6);
  light.position.set(56, 7.4, -2);
  grp.add(light);

  const train = buildTrain(K);
  grp.add(train);

  B.flush(grp);
  return { group: grp, canopy, train };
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

/** The city harbor (world coordinates): dark water, the quay and one continuous seawall. */
export const HARBOR = { seawallZ: 36, halfWidth: 100, quayZ: 34 };

export const harborColliders = [aabb(-HARBOR.halfWidth, HARBOR.halfWidth, HARBOR.seawallZ - 0.5, HARBOR.seawallZ + 0.5, 1.4)];

export function buildHarbor() {
  const grp = new THREE.Group();
  grp.name = "harbor";
  const B = makeBatcher();
  const K = { darkSteel: std({ color: "#2a2326", metalness: 0.7, roughness: 0.4 }), postGeo: new THREE.CylinderGeometry(0.04, 0.05, 1.0, 6) };
  const W = HARBOR.halfWidth * 2;
  addMesh(grp, new THREE.PlaneGeometry(W + 60, 104), harborWater(), [0, 0.04, 88], [-Math.PI / 2, 0, 0]);
  const quay = std({ map: concreteTexture({ repeat: [40, 1], seed: 71 }), color: "#a8928a", roughness: 0.5 });
  addMesh(grp, new THREE.PlaneGeometry(W, 3), quay, [0, 0.022, HARBOR.quayZ], [-Math.PI / 2, 0, 0]);
  const wallStone = std({ map: concreteTexture({ repeat: [28, 1], seed: 72 }), color: "#8a7c76", roughness: 0.7 });
  railedWall(grp, B, K, wallStone, -HARBOR.halfWidth, HARBOR.halfWidth, HARBOR.seawallZ);
  B.flush(grp);
  return grp;
}

function buildPier(K) {
  const grp = new THREE.Group();
  grp.name = "space-pier-lighthouse";
  const P = PIER;
  const B = makeBatcher();
  const y = P.y;

  // Indoor basin: dark water around the pier, a stone quay inside the doorway, and a low
  // railed basin wall either side of the pier entrance
  const H = P.hall;
  const water = harborWater();
  addMesh(grp, new THREE.PlaneGeometry(H.maxX - H.minX - 2 * H.wall, H.maxZ - H.wall - P.seawallZ), water, [P.cx, 0.04, (P.seawallZ + H.maxZ - H.wall) / 2], [-Math.PI / 2, 0, 0]);
  const quay = std({ map: concreteTexture({ repeat: [6, 1], seed: 71 }), color: "#a8928a", roughness: 0.5 });
  addMesh(grp, new THREE.PlaneGeometry(H.maxX - H.minX - 2 * H.wall, P.seawallZ - H.minZ - H.wall), quay, [P.cx, 0.022, (H.minZ + H.wall + P.seawallZ) / 2], [-Math.PI / 2, 0, 0]);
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
    for (let z = 37; z <= 64.1; z += span) {
      B.add(piling, pilingMat, null, [x, 0.8, z], [0, 0, 0], [1, 1.6, 1]);
      B.add(pilingCap, beam, null, [x, 1.63, z]);
      if (z + span <= 64.1) {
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
  for (const [dx, z] of [[-4.4, 39.5], [4.4, 45.5], [-4.4, 51.5], [4.4, 58.5]]) {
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
    for (const z of [40, 46, 52, 58]) {
      const x = P.cx + sg * 4.75;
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
    const base = frame(P.cx + sg * 4.5, y, 56, sg < 0 ? -Math.PI / 2 : Math.PI / 2);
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
  // Indoors the sweep is scaled down so the beam stays inside the boathouse.
  beacon.scale.setScalar(0.4);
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

function buildPawnShop(K, M) {
  const grp = new THREE.Group();
  grp.name = "space-pawn-shop";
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
  roof.name = "pawn-shop-roof";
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
      placeBaked(B, isBass ? bass : guitar, frame(S.minX + T + 0.25, yy, z, Math.PI / 2), swap);
      B.add(hook, M.chrome, null, [S.minX + T + 0.11, yy + (isBass ? 1.54 : 1.4), z]);
      n++;
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = 45.6 + i * 1.3;
    const isBass = i % 3 === 1;
    placeBaked(B, isBass ? bass : guitar, frame(x, 1.6, S.minZ + T + 0.25, 0), isBass ? bassFinishes[i % 2] : finishes[(i + 1) % 4]);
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
  const laundry = buildLaundromat(K);
  const club = buildClub(K);
  const station = buildStation(K);
  const plaza = buildPlaza(K);
  const pier = buildPier(K);
  const pawn = buildPawnShop(K, M);
  return {
    groups: {
      "laundromat-2am": laundry.group,
      "underground-club": club.group,
      "elevated-train-platform": station.group,
      "rain-soaked-plaza": plaza.group,
      "pier-lighthouse": pier.group,
      "pawn-shop": pawn.group,
    },
    roofs: { "laundromat-2am": [laundry.roof], "underground-club": [club.roof], "pawn-shop": [pawn.roof] },
    washerDrums: laundry.drums,
    clubLights: club.lights,
    stationCanopy: station.canopy,
    trainGroup: station.train,
    rainLines: plaza.rain,
    lighthouseBeam: pier.beam,
  };
}
