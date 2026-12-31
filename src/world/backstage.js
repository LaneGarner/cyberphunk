import * as THREE from "three";
import { palette } from "../config.js";
import { glowTexture, rng } from "./textures.js";
import { BACKSTAGE_PIECES, BACKSTAGE_CABLES, BACKSTAGE_CURTAIN, BACKSTAGE_TRAILERS, SOUND_BOARD } from "./cityLayout.js";

// The private backstage behind keys and bass, at real-world pill scale (the figure is 1.74
// tall), so it reads clearly apart from the giant stage instruments: walls closing it off
// east, west and north, heavy pass-through stage drapes on the south, a tight crew area
// right behind the stage (monitor sound board, goal-post truss with hanging cans, road and
// flight cases, tripod work lights), crew tables, a generator, two walk-in green-room
// trailers along the back wall, and cable runs over the ground. Every solid piece matches
// a BACKSTAGE_PIECES / BACKSTAGE_FIXTURES collider; the cables (and their ramps) are flat
// and walkable. Scenery only: no text, no signs.

const dummy = new THREE.Object3D();

function instanced(parent, geo, mat, items, place, { cast = true, colors = null } = {}) {
  if (!items.length) return null;
  const inst = new THREE.InstancedMesh(geo, mat, items.length);
  inst.castShadow = cast;
  inst.receiveShadow = true;
  const c = new THREE.Color();
  items.forEach((it, i) => {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    place(it, dummy, i);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    if (colors) inst.setColorAt(i, c.set(colors(it, i)));
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  parent.add(inst);
  return inst;
}

function glowBasic(color, glow, { day = 0.5, night = 1.8 } = {}) {
  const base = new THREE.Color(color);
  const mat = new THREE.MeshBasicMaterial({ color: base.clone(), toneMapped: false });
  glow.push((g) => mat.color.copy(base).multiplyScalar(day + (night - day) * g));
  return mat;
}

const mid = (p) => [(p.minX + p.maxX) / 2, (p.minZ + p.maxZ) / 2];
const pieces = (kind) => BACKSTAGE_PIECES.filter((p) => p.kind === kind);

// Unit boxes: [x, y, z, w, h, d] placed by scaling one shared geometry.
function boxes(parent, mat, list, opts) {
  return instanced(parent, new THREE.BoxGeometry(1, 1, 1), mat, list, ([x, y, z, w, h, d, ry = 0], o) => {
    o.position.set(x, y, z);
    o.rotation.y = ry;
    o.scale.set(w, h, d);
  }, opts);
}

// ---------- Walls (east, west, north) and pass-through curtains toward the stage ----------
function walls(grp) {
  const panel = new THREE.MeshStandardMaterial({ color: "#2a2428", roughness: 0.85 });
  boxes(grp, panel, pieces("wall").map((p) => {
    const [x, z] = mid(p);
    return [x, p.height / 2, z, p.maxX - p.minX, p.height, p.maxZ - p.minZ];
  }));
}

function curtains(grp) {
  const c = BACKSTAGE_CURTAIN;
  const cloth = new THREE.MeshStandardMaterial({ color: "#2a1620", roughness: 0.95, side: THREE.DoubleSide });
  const rail = new THREE.MeshStandardMaterial({ color: "#1c181a", metalness: 0.6, roughness: 0.4 });
  // Pleated drape panels: narrow folds alternating in depth and angle so the drapes read as
  // hanging cloth Dude pushes straight through.
  const pleat = 0.32;
  const folds = [];
  for (let x = c.minX + pleat / 2; x < c.maxX; x += pleat) {
    const k = Math.round((x - c.minX) / pleat);
    folds.push([x, c.height / 2 + 0.05, c.z + (k % 2 ? 0.06 : -0.06), pleat * 0.98, c.height - 0.1, 0.05, (k % 2 ? 1 : -1) * 0.35]);
  }
  const inst = boxes(grp, cloth, folds, { cast: false });
  if (inst) {
    inst.name = "backstage-curtains";
    inst.userData.nonSolid = true;
  }
  boxes(grp, cloth, [[(c.minX + c.maxX) / 2, c.height - 0.25, c.z - 0.14, c.maxX - c.minX, 0.5, 0.06]], { cast: false }).userData.nonSolid = true;
  boxes(grp, rail, [[(c.minX + c.maxX) / 2, c.height, c.z, c.maxX - c.minX, 0.08, 0.08]], { cast: false }).userData.nonSolid = true;
}

// ---------- Green-room trailers: walk-in body on wheels, couch, table and mirrored vanity ----------
function trailers(grp, glow) {
  const body = new THREE.MeshStandardMaterial({ color: "#e6d6bc", roughness: 0.55, metalness: 0.15 });
  const inside = new THREE.MeshStandardMaterial({ color: "#d8c8b0", roughness: 0.8 });
  const stripe = new THREE.MeshStandardMaterial({ color: palette.terracotta, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: "#221a1e", roughness: 0.7 });
  const floor = new THREE.MeshStandardMaterial({ color: "#7a5a44", roughness: 0.75 });
  const roof = new THREE.MeshStandardMaterial({ color: "#cfc2ae", roughness: 0.6, metalness: 0.2 });
  const couch = new THREE.MeshStandardMaterial({ color: "#5a3a4a", roughness: 0.85 });
  const wood = new THREE.MeshStandardMaterial({ color: "#8a6242", roughness: 0.6 });
  const mirror = new THREE.MeshStandardMaterial({ color: "#c8d4d8", metalness: 0.9, roughness: 0.08 });
  const win = glowBasic("#ffcf94", glow, { day: 0.35, night: 1.6 });
  const bulb = glowBasic("#ffe2b0", glow, { day: 0.8, night: 2.2 });
  const L = { shells: [], linings: [], stripes: [], darks: [], floors: [], roofs: [], woods: [], couches: [], mirrors: [], windows: [], bulbs: [], wheels: [] };
  for (const t of BACKSTAGE_TRAILERS) {
    const x = (t.minX + t.maxX) / 2;
    const z = (t.minZ + t.maxZ) / 2;
    const W = t.maxX - t.minX;
    const D = t.maxZ - t.minZ;
    const w = t.wall;
    const H = t.height;
    for (const p of pieces("trailer").filter((q) => q.minX >= t.minX && q.maxX <= t.maxX && q.minZ >= t.minZ && q.maxZ <= t.maxZ)) {
      const [px, pz] = mid(p);
      L.shells.push([px, H / 2, pz, p.maxX - p.minX, H, p.maxZ - p.minZ]);
      L.stripes.push([px, 1.25, pz, p.maxX - p.minX + 0.02, 0.24, p.maxZ - p.minZ + 0.02]);
    }
    // Warm lining just inside the walls, floor one low step up, roof slab with a lip.
    L.linings.push([x, H / 2, t.minZ + w + 0.01, W - 2 * w, H - 0.1, 0.02], [t.minX + w + 0.01, H / 2, z, 0.02, H - 0.1, D - 2 * w], [t.maxX - w - 0.01, H / 2, z, 0.02, H - 0.1, D - 2 * w]);
    L.floors.push([x, t.floor / 2, z, W, t.floor, D]);
    L.roofs.push([x, H, z, W + 0.1, 0.2, D + 0.1]);
    // Door header, a low step and windows either side of the door.
    const dx = (t.door[0] + t.door[1]) / 2;
    L.darks.push([dx, H - 0.45, t.maxZ - w / 2, t.door[1] - t.door[0], 0.9, w + 0.02]);
    L.woods.push([dx, 0.08, t.maxZ + 0.3, t.door[1] - t.door[0] + 0.2, 0.16, 0.6]);
    for (const wx of [t.minX + 1.6, t.maxX - 1.6]) L.windows.push([wx, 2.2, t.maxZ + 0.005, 1.4, 0.7, 0.02], [wx, 2.2, t.maxZ - w - 0.005, 1.4, 0.7, 0.02]);
    // Couch against the back wall: seat, back and arms.
    const c = t.couch;
    const cx = (c.minX + c.maxX) / 2;
    const cz = (c.minZ + c.maxZ) / 2;
    L.couches.push([cx, t.floor + 0.22, cz + 0.1, c.maxX - c.minX - 0.3, 0.44, c.maxZ - c.minZ - 0.2]);
    L.couches.push([cx, t.floor + 0.62, c.minZ + 0.14, c.maxX - c.minX, 0.5, 0.28]);
    for (const ax of [c.minX + 0.15, c.maxX - 0.15]) L.couches.push([ax, t.floor + 0.32, cz, 0.3, 0.64, c.maxZ - c.minZ]);
    // Low coffee table.
    const tb = t.table;
    L.woods.push([(tb.minX + tb.maxX) / 2, tb.height - 0.03, (tb.minZ + tb.maxZ) / 2, tb.maxX - tb.minX, 0.06, tb.maxZ - tb.minZ]);
    for (const [lx, lz] of [[tb.minX + 0.08, tb.minZ + 0.08], [tb.maxX - 0.08, tb.minZ + 0.08], [tb.minX + 0.08, tb.maxZ - 0.08], [tb.maxX - 0.08, tb.maxZ - 0.08]]) L.darks.push([lx, t.floor + 0.2, lz, 0.05, 0.4, 0.05]);
    // Vanity counter with a mirror and a row of bulbs on the end wall.
    const v = t.vanity;
    const vz = (v.minZ + v.maxZ) / 2;
    L.woods.push([(v.minX + v.maxX) / 2, (v.height + t.floor) / 2, vz, v.maxX - v.minX, v.height - t.floor, v.maxZ - v.minZ]);
    const wallX = t.vanity === "maxX" ? t.maxX - w - 0.03 : t.minX + w + 0.03;
    L.mirrors.push([wallX, 1.95, vz, 0.02, 0.9, 1.6]);
    for (let k = 0; k < 5; k++) L.bulbs.push([wallX, 2.48, vz - 0.8 + k * 0.4]);
    // Wheels showing under the body.
    for (const [wx, sz] of [[-1.4, -1], [-1.4, 1], [-0.4, -1], [-0.4, 1]]) L.wheels.push([x + wx, 0.3, z + sz * (D / 2 + 0.02)]);
  }
  boxes(grp, body, L.shells);
  boxes(grp, inside, L.linings, { cast: false });
  boxes(grp, stripe, L.stripes, { cast: false });
  boxes(grp, floor, L.floors, { cast: false });
  boxes(grp, roof, L.roofs);
  boxes(grp, dark, L.darks, { cast: false });
  boxes(grp, wood, L.woods);
  boxes(grp, couch, L.couches);
  boxes(grp, mirror, L.mirrors, { cast: false });
  boxes(grp, win, L.windows, { cast: false });
  instanced(grp, new THREE.SphereGeometry(0.06, 8, 6), bulb, L.bulbs, ([bx, by, bz], o) => o.position.set(bx, by, bz), { cast: false });
  instanced(grp, new THREE.CylinderGeometry(0.3, 0.3, 0.22, 16), dark, L.wheels, ([wx, wy, wz], o) => {
    o.position.set(wx, wy, wz);
    o.rotation.x = Math.PI / 2;
  });
}

// ---------- Sound board: static mixing console with channel strips (ready for live controls) ----------
/**
 * Builds the console from SOUND_BOARD and returns { group, strips, setFader, setMeter }.
 * Each strip's fader cap and meter live in instanced meshes indexed by strip, so live
 * wiring later only calls setFader(i, 0..1) / setMeter(i, 0..1).
 */
export function buildSoundBoard(glow, spec = SOUND_BOARD) {
  const grp = new THREE.Group();
  grp.name = "backstage-sound-board";
  const W = spec.maxX - spec.minX;
  const D = spec.maxZ - spec.minZ;
  const x0 = (spec.minX + spec.maxX) / 2;
  const z0 = (spec.minZ + spec.maxZ) / 2;
  const frame = new THREE.MeshStandardMaterial({ color: "#1c1a1e", metalness: 0.5, roughness: 0.45 });
  const panel = new THREE.MeshStandardMaterial({ color: "#3a3640", metalness: 0.6, roughness: 0.35 });
  const capMat = new THREE.MeshStandardMaterial({ color: "#e8e0d4", roughness: 0.4 });
  const knobMat = new THREE.MeshStandardMaterial({ color: "#2a2428", roughness: 0.5 });
  const slotMat = new THREE.MeshBasicMaterial({ color: "#0c0a0c" });
  const meterMat = glowBasic("#7ad08a", glow, { day: 0.9, night: 1.8 });
  // Desk body, then the work surface tilting up toward the stage (engineer on the minZ side).
  boxes(grp, frame, [[x0, (spec.height - 0.16) / 2, z0, W - 0.2, spec.height - 0.16, D - 0.2]]);
  const top = new THREE.Group();
  top.position.set(x0, spec.height - 0.08, z0);
  top.rotation.x = -0.18;
  grp.add(top);
  boxes(top, panel, [[0, 0, 0, W, 0.08, D]]);
  boxes(top, frame, [[0, 0.03, -D / 2 + 0.05, W, 0.1, 0.1]], { cast: false });
  const n = spec.channels + spec.masters;
  const pitch = (W - 0.3) / n;
  const strips = [];
  for (let i = 0; i < n; i++) strips.push({ index: i, master: i >= spec.channels, x: -W / 2 + 0.15 + pitch * (i + 0.5), fader: 0, meter: 0 });
  const travel = 0.34;
  const faderZ0 = -D / 2 + 0.2;
  boxes(top, slotMat, strips.map((st) => [st.x, 0.045, faderZ0 + travel / 2, 0.012, 0.005, travel]), { cast: false });
  const knobs = [];
  for (const st of strips) for (let k = 0; k < 4; k++) knobs.push([st.x, 0.06, faderZ0 + travel + 0.12 + k * 0.12]);
  instanced(top, new THREE.CylinderGeometry(0.018, 0.018, 0.03, 10), knobMat, knobs, ([kx, ky, kz], o) => o.position.set(kx, ky, kz), { cast: false });
  boxes(top, frame, [[0, 0.09, D / 2 - 0.08, W - 0.1, 0.14, 0.1]], { cast: false });
  const caps = instanced(top, new THREE.BoxGeometry(0.04, 0.03, 0.025), capMat, strips, () => {}, { cast: false });
  const meters = instanced(top, new THREE.BoxGeometry(1, 1, 1), meterMat, strips, () => {}, { cast: false });
  const m = new THREE.Matrix4();
  const setFader = (i, v) => {
    const st = strips[i];
    if (!st) return;
    st.fader = Math.max(0, Math.min(1, v));
    m.makeTranslation(st.x, 0.06, faderZ0 + travel * (1 - st.fader));
    caps.setMatrixAt(i, m);
    caps.instanceMatrix.needsUpdate = true;
  };
  const setMeter = (i, v) => {
    const st = strips[i];
    if (!st) return;
    st.meter = Math.max(0, Math.min(1, v));
    const h = 0.01 + 0.07 * st.meter;
    m.makeScale(pitch * 0.5, h, 0.03).setPosition(st.x, 0.16 + h / 2, D / 2 - 0.08);
    meters.setMatrixAt(i, m);
    meters.instanceMatrix.needsUpdate = true;
  };
  strips.forEach((st, i) => {
    setFader(i, st.master ? 0.8 : 0.45 + (0.35 * ((i * 7) % 5)) / 4);
    setMeter(i, 0.2 + (0.6 * ((i * 3) % 4)) / 3);
  });
  caps.computeBoundingSphere();
  meters.computeBoundingSphere();
  return { group: grp, strips, setFader, setMeter };
}

// ---------- Generator: enclosed set with louvres, exhaust stack and a status lamp ----------
function generator(grp, glow) {
  for (const p of pieces("generator")) {
    const [x, z] = mid(p);
    const W = p.maxX - p.minX;
    const D = p.maxZ - p.minZ;
    const shell = new THREE.MeshStandardMaterial({ color: "#7a5a3a", roughness: 0.6, metalness: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: "#2a2224", roughness: 0.7 });
    boxes(grp, dark, [[x, 0.08, z, W, 0.16, D]]);
    boxes(grp, shell, [[x, 0.16 + (p.height - 0.5) / 2, z, W - 0.08, p.height - 0.5, D - 0.08]]);
    const louvres = [];
    for (let i = 0; i < 7; i++) louvres.push([x - W / 2 + 0.5 + i * 0.22, 0.75, p.maxZ - 0.02, 0.12, 0.7, 0.03]);
    boxes(grp, dark, louvres, { cast: false });
    instanced(grp, new THREE.CylinderGeometry(0.08, 0.08, 0.6, 10), dark, [[x + W / 2 - 0.5, z]], ([ex, ez], o) => o.position.set(ex, p.height - 0.05, ez));
    boxes(grp, glowBasic("#ffb070", glow, { day: 0.9, night: 2.2 }), [[x + 1.0, 1.0, p.maxZ - 0.02, 0.1, 0.1, 0.03]], { cast: false });
  }
}

// ---------- Folding tables and chairs (each "lounge" piece is one table with chairs) ----------
function lounges(grp) {
  const top = new THREE.MeshStandardMaterial({ color: "#d8ccb8", roughness: 0.6 });
  const frame = new THREE.MeshStandardMaterial({ color: "#2a2326", metalness: 0.6, roughness: 0.45 });
  const seat = new THREE.MeshStandardMaterial({ color: "#5a4a52", roughness: 0.7 });
  const tables = [];
  const chairs = [];
  for (const p of pieces("lounge")) {
    const [x, z] = mid(p);
    const W = p.maxX - p.minX;
    tables.push([x, z, Math.min(1.8, W - 1.4)]);
    const n = W > 4.5 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const dx = (i - (n - 1) / 2) * 0.75;
      chairs.push([x + dx, z - 0.75, 0], [x + dx, z + 0.75, Math.PI]);
    }
  }
  boxes(grp, top, tables.map(([x, z, w]) => [x, 0.74, z, w, 0.04, 0.75]));
  boxes(grp, frame, tables.flatMap(([x, z, w]) => [-1, 1].map((s) => [x + s * (w / 2 - 0.15), 0.36, z, 0.04, 0.72, 0.6])), { cast: false });
  const at = ([x, z, ry], dx, y, dz, w, h, d) => [x + Math.cos(ry) * dx + Math.sin(ry) * dz, y, z - Math.sin(ry) * dx + Math.cos(ry) * dz, w, h, d, ry];
  boxes(grp, seat, chairs.map((c) => at(c, 0, 0.46, 0, 0.44, 0.04, 0.42)));
  boxes(grp, seat, chairs.map((c) => at(c, 0, 0.78, -0.21, 0.44, 0.3, 0.03)));
  const legs = chairs.flatMap((c) => [-0.2, 0.2].flatMap((dx) => [at(c, dx, 0.46, -0.2, 0.025, 0.95, 0.025), at(c, dx, 0.23, 0.18, 0.025, 0.46, 0.025)]));
  boxes(grp, frame, legs, { cast: false });
}

// ---------- Goal-post truss with hanging cans ----------
function truss(grp, glow) {
  const towers = pieces("truss-tower");
  if (towers.length < 2) return;
  const metal = new THREE.MeshStandardMaterial({ color: "#b8ada2", metalness: 0.75, roughness: 0.35 });
  const can = new THREE.MeshStandardMaterial({ color: "#1e1a1c", metalness: 0.4, roughness: 0.5 });
  const chords = [];
  const lacing = [];
  const H = towers[0].height;
  const half = 0.25;
  const [ax, az] = mid(towers[0]);
  const [bx] = mid(towers[1]);
  for (const t of towers) {
    const [x, z] = mid(t);
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) chords.push([x + sx * half, H / 2, z + sz * half, 0.04, H, 0.04]);
    for (let y = 0.5; y < H - 0.4; y += 0.5) {
      lacing.push([x, y, z - half, 0.5, 0.025, 0.025], [x, y, z + half, 0.5, 0.025, 0.025], [x - half, y, z, 0.025, 0.025, 0.5], [x + half, y, z, 0.025, 0.025, 0.5]);
    }
    chords.push([x, 0.04, z, 0.7, 0.08, 0.7]);
  }
  const span = bx - ax;
  for (const [dy, dz] of [[-half, -half], [-half, half], [half, -half], [half, half]]) chords.push([(ax + bx) / 2, H - half + dy, az + dz, span + 2 * half, 0.04, 0.04]);
  for (let x = ax + 0.5; x < bx; x += 0.5) {
    lacing.push([x, H - half, az - half, 0.025, 0.5, 0.025], [x, H - half, az + half, 0.025, 0.5, 0.025], [x, H - 2 * half, az, 0.025, 0.025, 0.5]);
  }
  boxes(grp, metal, chords);
  boxes(grp, metal, lacing, { cast: false });
  const cans = [];
  for (let x = ax + 2; x <= bx - 2 + 1e-6; x += 2.5) cans.push([x, H - 2 * half - 0.35, az + 0.05]);
  instanced(grp, new THREE.CylinderGeometry(0.16, 0.2, 0.45, 12), can, cans, ([x, y, z], o, i) => {
    o.position.set(x, y, z);
    o.rotation.x = 0.5 + (i % 2) * 0.2;
  });
  const lens = glowBasic("#ffc890", glow, { day: 0.7, night: 2.4 });
  instanced(grp, new THREE.CircleGeometry(0.15, 12), lens, cans, ([x, y, z], o, i) => {
    const tilt = 0.5 + (i % 2) * 0.2;
    o.position.set(x, y - Math.cos(tilt) * 0.23, z - Math.sin(tilt) * 0.23);
    o.rotation.x = Math.PI / 2 + tilt;
  }, { cast: false });
}

// ---------- Tripod work lights with warm double heads and ground pools ----------
function workLights(grp, glow) {
  const lights = pieces("work-light");
  const metal = new THREE.MeshStandardMaterial({ color: "#3a3034", metalness: 0.6, roughness: 0.45 });
  const head = new THREE.MeshStandardMaterial({ color: "#c8a060", metalness: 0.3, roughness: 0.5 });
  const legs = [];
  const masts = [];
  const heads = [];
  const faces = [];
  const pools = [];
  for (const p of lights) {
    const [x, z] = mid(p);
    const H = p.height;
    // Face the backstage centre.
    const yaw = Math.atan2(0 - x, -62 - z);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      legs.push([x + Math.cos(a) * 0.22, z + Math.sin(a) * 0.22, a]);
    }
    masts.push([x, H / 2 + 0.2, z, 0.06, H - 0.4, 0.06]);
    for (const s of [-0.32, 0.32]) {
      const hx = x + Math.cos(yaw) * s;
      const hz = z - Math.sin(yaw) * s;
      heads.push([hx, H - 0.1, hz, 0.42, 0.34, 0.2, yaw]);
      faces.push([hx + Math.sin(yaw) * 0.11, H - 0.1, hz + Math.cos(yaw) * 0.11, 0.34, 0.26, 0.01, yaw]);
    }
    boxes(grp, metal, [[x, H - 0.1, z, 0.8, 0.05, 0.05, yaw]], { cast: false });
    pools.push([x + Math.sin(yaw) * 3.2, z + Math.cos(yaw) * 3.2]);
  }
  instanced(grp, new THREE.CylinderGeometry(0.025, 0.025, 1.3, 6), metal, legs, ([x, z, a], o) => {
    // Feet splay outward, tops meet at the mast (stays inside the light's collider).
    o.position.set(x, 0.6, z);
    o.rotation.set(-Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3);
  });
  boxes(grp, metal, masts);
  boxes(grp, head, heads);
  boxes(grp, glowBasic("#ffd8a0", glow, { day: 0.8, night: 2.6 }), faces, { cast: false });
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTexture(palette.sunsetAmber), transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending });
  glow.push((g) => {
    poolMat.opacity = 0.04 + 0.4 * g;
  });
  const pool = instanced(grp, new THREE.PlaneGeometry(8, 8), poolMat, pools, ([x, z], o) => {
    o.position.set(x, 0.08, z);
    o.rotation.x = -Math.PI / 2;
  }, { cast: false });
  if (pool) pool.renderOrder = 1;
}

// ---------- Road and flight cases stacked to fill each "cases" footprint ----------
function cases(grp) {
  const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, metalness: 0.1 });
  const trim = new THREE.MeshStandardMaterial({ color: "#c8bcb0", metalness: 0.8, roughness: 0.3 });
  const tones = ["#1e1a1c", "#2a2226", "#3a2a32", "#7a3e2e", "#24201e", "#5a3a2e"];
  const list = [];
  const bands = [];
  const casters = [];
  for (const p of pieces("cases")) {
    const r = rng(9100 + p.seed * 37);
    const W = p.maxX - p.minX;
    const D = p.maxZ - p.minZ;
    const rows = D > 2.2 ? 2 : 1;
    const rowD = D / rows;
    for (let row = 0; row < rows; row++) {
      let x = p.minX;
      while (x < p.maxX - 0.4) {
        const w = Math.min(p.maxX - x, 0.9 + r() * 0.7);
        const zc = p.minZ + rowD * (row + 0.5);
        let y = 0;
        const layers = 1 + Math.floor(r() * 2.2);
        for (let k = 0; k < layers && y < p.height - 0.3; k++) {
          const h = Math.min(p.height - y, 0.5 + r() * 0.45);
          const inset = k === 0 ? 0.04 : 0.08 + r() * 0.1;
          const d = rowD - inset * 2;
          const cw = w - inset * 2;
          const color = tones[Math.floor(r() * tones.length)];
          const lift = k === 0 && r() < 0.4 ? 0.1 : 0;
          list.push([x + w / 2, y + lift + (h - lift) / 2, zc, cw, h - lift, d, color]);
          bands.push([x + w / 2, y + lift + (h - lift) * 0.7, zc, cw + 0.02, 0.05, d + 0.02]);
          if (lift) for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) casters.push([x + w / 2 + sx * (cw / 2 - 0.08), zc + sz * (d / 2 - 0.08)]);
          y += h;
        }
        x += w;
      }
    }
  }
  instanced(grp, new THREE.BoxGeometry(1, 1, 1), mat, list, ([x, y, z, w, h, d], o) => {
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
  }, { colors: (it) => it[6] });
  boxes(grp, trim, bands, { cast: false });
  instanced(grp, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), trim, casters, ([x, z], o) => {
    o.position.set(x, 0.05, z);
    o.rotation.x = Math.PI / 2;
  }, { cast: false });
}

// ---------- Cable runs on the ground (not solid) with low amber cable ramps ----------
function cables(grp) {
  const rubber = new THREE.MeshStandardMaterial({ color: "#141012", roughness: 0.6 });
  for (const line of BACKSTAGE_CABLES) {
    const curve = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0.05, z)), false, "centripetal");
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, line.length * 12), 0.045, 6, false), rubber);
    m.receiveShadow = true;
    grp.add(m);
  }
  // Cable ramps where the main run crosses the walk from the barricade gap.
  const ramp = new THREE.MeshStandardMaterial({ color: "#c88a3a", roughness: 0.7 });
  const geo = new THREE.CylinderGeometry(0.4, 0.4, 1.4, 3, 1);
  geo.rotateZ(Math.PI / 2);
  instanced(grp, geo, ramp, [[-1.5, -52], [-3, -64]], ([x, z], o) => {
    o.position.set(x, 0.0, z);
    o.rotation.set(0, 0.35, 0);
    o.scale.set(1, 0.22, 1);
  }, { cast: false });
}

export function buildBackstage(glow) {
  const grp = new THREE.Group();
  grp.name = "festival-backstage";
  walls(grp);
  curtains(grp);
  trailers(grp, glow);
  generator(grp, glow);
  const board = buildSoundBoard(glow);
  grp.add(board.group);
  grp.userData.soundBoard = board;
  lounges(grp);
  truss(grp, glow);
  workLights(grp, glow);
  cases(grp);
  cables(grp);
  return grp;
}
