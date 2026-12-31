import * as THREE from "three";
import { palette } from "../config.js";
import { glowTexture, rng } from "./textures.js";
import { BACKSTAGE_PIECES, BACKSTAGE_CABLES, BACKSTAGE_CURTAIN } from "./cityLayout.js";

// The private backstage behind keys and bass, at pill scale (the figure is 1.74 tall), so it
// reads clearly apart from the giant stage instruments: walls closing it off east, west and
// north, pass-through curtains open to the stage on the south, a green-room trailer and tent, a generator, a goal-post truss with hanging cans,
// tripod work lights, stacks of road and flight cases, folding tables and chairs, and cable
// runs snaking over the ground. Every solid piece matches a BACKSTAGE_PIECES collider;
// the cables (and their ramps) are flat and walkable. Scenery only: no text, no signs.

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
  const cloth = new THREE.MeshStandardMaterial({ color: "#3a1d28", roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  const rail = new THREE.MeshStandardMaterial({ color: "#1c181a", metalness: 0.6, roughness: 0.4 });
  const n = Math.round((c.maxX - c.minX) / 1.6);
  const w = (c.maxX - c.minX) / n;
  const strips = [];
  for (let i = 0; i < n; i++) strips.push([c.minX + w * (i + 0.5), c.height / 2, c.z, w * 0.96, c.height - 0.1, 0.04, (i % 2 ? 1 : -1) * 0.04]);
  const inst = boxes(grp, cloth, strips, { cast: false });
  if (inst) {
    inst.name = "backstage-curtains";
    inst.userData.nonSolid = true;
  }
  boxes(grp, rail, [[(c.minX + c.maxX) / 2, c.height, c.z, c.maxX - c.minX, 0.08, 0.08]], { cast: false }).userData.nonSolid = true;
}

// ---------- Green-room trailer: two-tone body on wheels, lit windows, door steps ----------
function trailer(grp, glow) {
  for (const p of pieces("trailer")) {
    const [x, z] = mid(p);
    const W = p.maxX - p.minX;
    const D = p.maxZ - p.minZ;
    const body = new THREE.MeshStandardMaterial({ color: "#e6d6bc", roughness: 0.55, metalness: 0.15 });
    const stripe = new THREE.MeshStandardMaterial({ color: palette.terracotta, roughness: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: "#221a1e", roughness: 0.7 });
    const bodyH = p.height - 0.65;
    boxes(grp, body, [[x, 0.65 + bodyH / 2, z, W - 0.1, bodyH, D - 0.1]]);
    boxes(grp, stripe, [[x, 1.25, z, W - 0.06, 0.28, D - 0.06], [x, p.height - 0.12, z, W - 0.06, 0.14, D - 0.06]], { cast: false });
    const win = glowBasic("#ffcf94", glow, { day: 0.35, night: 1.6 });
    const front = p.maxZ;
    boxes(grp, win, [-4, -1.6, 2.6, 4.4].map((dx) => [x + dx, 2.3, front - 0.02, 1.1, 0.7, 0.04]), { cast: false });
    boxes(grp, dark, [[x + 0.6, 1.9, front - 0.01, 0.95, 2.0, 0.04]], { cast: false });
    // Wheels, hitch and steadying jacks.
    const wheels = [[-1.4, -1], [-1.4, 1], [-0.4, -1], [-0.4, 1]].map(([dx, s]) => [x + dx, 0.38, z + s * (D / 2 - 0.15)]);
    instanced(grp, new THREE.CylinderGeometry(0.38, 0.38, 0.26, 16), dark, wheels, ([wx, wy, wz], o) => {
      o.position.set(wx, wy, wz);
      o.rotation.x = Math.PI / 2;
    });
    boxes(grp, dark, [[p.maxX + 0.0, 0.5, z, 0.1, 0.1, 0.1], [p.minX + 0.6, 0.33, z - D / 2 + 0.4, 0.12, 0.66, 0.12], [p.maxX - 0.6, 0.33, z + D / 2 - 0.4, 0.12, 0.66, 0.12]], { cast: false });
    // Two low steps to the door (walkable: below the step height).
    const steps = new THREE.MeshStandardMaterial({ color: "#6a5a52", roughness: 0.8, metalness: 0.3 });
    boxes(grp, steps, [[x + 0.6, 0.12, front + 0.35, 1.1, 0.24, 0.6], [x + 0.6, 0.36, front + 0.1, 1.1, 0.24, 0.3]]);
  }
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

// ---------- Green-room tent: fabric back and side walls, peaked roof, string bulbs ----------
function tent(grp, glow) {
  const back = pieces("tent-back")[0];
  const sides = pieces("tent-side");
  if (!back) return;
  const fabric = new THREE.MeshStandardMaterial({ color: "#e8dcc6", roughness: 0.9, side: THREE.DoubleSide });
  const roofMat = new THREE.MeshStandardMaterial({ color: palette.duskPlum, roughness: 0.85, side: THREE.DoubleSide });
  const pole = new THREE.MeshStandardMaterial({ color: "#b8ada2", metalness: 0.6, roughness: 0.4 });
  const minX = back.minX;
  const maxX = back.maxX;
  const minZ = back.minZ;
  const maxZ = sides[0].maxZ;
  const eave = 2.6;
  const ridge = back.height;
  const walls = [[(minX + maxX) / 2, eave / 2, (back.minZ + back.maxZ) / 2, maxX - minX, eave, back.maxZ - back.minZ]];
  for (const s of sides) walls.push([(s.minX + s.maxX) / 2, eave / 2, (s.minZ + s.maxZ) / 2, s.maxX - s.minX, eave, s.maxZ - s.minZ]);
  boxes(grp, fabric, walls);
  // Gable ends close the triangle above the side walls.
  const gable = new THREE.Shape();
  const D = maxZ - minZ;
  gable.moveTo(-D / 2, 0);
  gable.lineTo(D / 2, 0);
  gable.lineTo(0, ridge - eave);
  gable.closePath();
  for (const s of sides) {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(gable), fabric);
    m.position.set((s.minX + s.maxX) / 2, eave, (minZ + maxZ) / 2);
    m.rotation.y = Math.PI / 2;
    grp.add(m);
  }
  // Two sloped roof panels from the ridge (along x) down to front and back eaves.
  const slope = Math.hypot(D / 2, ridge - eave);
  const tilt = Math.atan2(ridge - eave, D / 2);
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(maxX - minX + 0.3, slope + 0.15), roofMat);
    m.position.set((minX + maxX) / 2, (ridge + eave) / 2, (minZ + maxZ) / 2 + (s * D) / 4);
    m.rotation.set(-Math.PI / 2 + s * tilt, 0, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
  }
  const posts = [[minX + 0.1, maxZ], [maxX - 0.1, maxZ]];
  instanced(grp, new THREE.CylinderGeometry(0.05, 0.05, eave, 8), pole, posts, ([x, z], o) => o.position.set(x, eave / 2, z));
  // Rug inside, warm bulbs along the front eave.
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(maxX - minX - 1.2, D - 1.4), new THREE.MeshStandardMaterial({ color: "#8a4a3a", roughness: 1 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set((minX + maxX) / 2, 0.03, (minZ + maxZ) / 2);
  rug.receiveShadow = true;
  grp.add(rug);
  const bulbs = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    bulbs.push([minX + 0.2 + t * (maxX - minX - 0.4), eave - 0.15 - Math.sin(t * Math.PI * 3) ** 2 * 0.18, maxZ + 0.05]);
  }
  instanced(grp, new THREE.SphereGeometry(0.07, 8, 6), glowBasic("#ffd9a0", glow, { day: 0.5, night: 2.4 }), bulbs, ([x, y, z], o) => o.position.set(x, y, z), { cast: false });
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
    const yaw = Math.atan2(0 - x, -73 - z);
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
  instanced(grp, geo, ramp, [[-2.9, -76], [-3.2, -68.6]], ([x, z], o) => {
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
  trailer(grp, glow);
  generator(grp, glow);
  tent(grp, glow);
  lounges(grp);
  truss(grp, glow);
  workLights(grp, glow);
  cases(grp);
  cables(grp);
  return grp;
}
