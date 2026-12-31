import * as THREE from "three";
import { palette } from "../config.js";
import { asphaltTexture, concreteTexture, glowTexture, rng } from "./textures.js";
import {
  PARKS,
  PARK_PATH_SAMPLES,
  PATH_WIDTH,
  POOL,
  PARK_TREES,
  TREE_SPECIES,
  TREE_HEIGHT,
  PARK_BENCHES,
  MARKET_BENCHES,
  FOUNTAINS,
  COURT,
  MARKET,
  MARKET_SPIRE,
  MARKET_PLANTERS,
  MARKET_STALLS,
  MARKET_POLES,
  POLE_HEIGHT,
  parkPathDistance,
  parkTreeTrunk,
} from "./cityLayout.js";

// Meshes for the public park (varied lawn, winding paths, swaying trees, a railed pool),
// the basketball half court in my space, the market square, the street lamps, trees and benches.
// (Past the city edge there is no skyline any more: the ground fades to black and the void
// holds only the 2022 stars.) Repeated props are instanced; every geometry, material and
// texture lives on a mesh under the returned groups so disposeObject() frees them. `glow`
// collects callbacks that brighten night lights from the sky clock (0 day .. 1 night).

const dummy = new THREE.Object3D();

function instanced(parent, geo, mat, items, place, { cast = false, receive = true, colors = null } = {}) {
  if (!items.length) return null;
  const inst = new THREE.InstancedMesh(geo, mat, items.length);
  inst.castShadow = cast;
  inst.receiveShadow = receive;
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

function plane(parent, mat, minX, maxX, minZ, maxZ, y) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(maxX - minX, maxZ - minZ), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set((minX + maxX) / 2, y, (minZ + maxZ) / 2);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Night-light material: a base colour scaled up after dark.
function glowBasic(color, glow, { day = 0.5, night = 1.7, ...opts } = {}) {
  const base = new THREE.Color(color);
  const mat = new THREE.MeshBasicMaterial({ color: base.clone(), toneMapped: false, ...opts });
  glow.push((g) => mat.color.copy(base).multiplyScalar(day + (night - day) * g));
  return mat;
}

// ---------- Street lamps (shared by streets and the park) ----------
export function buildLamps(spots, glow) {
  const grp = new THREE.Group();
  grp.name = "street-lamps";
  const poleMat = new THREE.MeshStandardMaterial({ color: "#2a2326", metalness: 0.7, roughness: 0.4 });
  const bulbMat = glowBasic("#ffc27e", glow, { day: 0.8, night: 2.0 });
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTexture(palette.sunsetAmber), transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending });
  glow.push((g) => {
    poolMat.opacity = 0.06 + 0.42 * g;
  });
  instanced(grp, new THREE.CylinderGeometry(0.08, 0.12, 5.2, 8), poleMat, spots, ([x, z], o) => o.position.set(x, 2.6, z), { cast: true });
  instanced(grp, new THREE.BoxGeometry(0.08, 0.08, 1.2), poleMat, spots, ([x, z, ox, oz], o) => {
    o.position.set(x + ox * 0.55, 5.15, z + oz * 0.55);
    o.rotation.y = Math.atan2(ox, oz);
  });
  instanced(grp, new THREE.SphereGeometry(0.2, 12, 8), bulbMat, spots, ([x, z, ox, oz], o) => o.position.set(x + ox * 1.1, 5.0, z + oz * 1.1), { receive: false });
  const pools = instanced(grp, new THREE.PlaneGeometry(7, 7), poolMat, spots, ([x, z, ox, oz], o) => {
    o.position.set(x + ox * 1.1, 0.09, z + oz * 1.1);
    o.rotation.x = -Math.PI / 2;
  }, { receive: false });
  if (pools) pools.renderOrder = 1;
  return grp;
}

// ---------- Park: lawn, paths, trees, benches and a railed reflecting pool ----------
function trees(grp, list) {
  const trunkMat = new THREE.MeshStandardMaterial({ color: "#3e2c24", roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85, flatShading: true });
  const leafColors = ["#6a7448", "#7c7a4a", "#5f7a66", "#8a7044", "#6e6a3e"];
  instanced(grp, new THREE.CylinderGeometry(0.22, 0.3, 1, 7), trunkMat, list, ([x, z, s, y0 = 0], o) => {
    o.position.set(x, y0 + (TREE_HEIGHT * s) / 2, z);
    o.scale.set(s, TREE_HEIGHT * s, s);
  }, { cast: true });
  instanced(grp, new THREE.IcosahedronGeometry(1, 1), leafMat, list, ([x, z, s, y0 = 0], o, i) => {
    o.position.set(x, y0 + TREE_HEIGHT * s + 1.2 * s, z);
    o.scale.set(2.3 * s, 2.0 * s, 2.3 * s);
    o.rotation.y = i * 1.7;
  }, { cast: true, colors: (_, i) => leafColors[i % leafColors.length] });
}

function benches(grp, list) {
  const wood = new THREE.MeshStandardMaterial({ color: "#6a4a34", roughness: 0.8 });
  const iron = new THREE.MeshStandardMaterial({ color: "#2a2326", metalness: 0.6, roughness: 0.45 });
  const at = ([x, z, rot], o, dy, dz) => {
    o.rotation.y = rot;
    o.position.set(x + Math.sin(rot) * dz, dy, z + Math.cos(rot) * dz);
  };
  instanced(grp, new THREE.BoxGeometry(1.8, 0.1, 0.5), wood, list, (b, o) => at(b, o, 0.45, 0));
  instanced(grp, new THREE.BoxGeometry(1.8, 0.42, 0.07), wood, list, (b, o) => at(b, o, 0.72, -0.26));
  instanced(grp, new THREE.BoxGeometry(1.7, 0.42, 0.42), iron, list, (b, o) => {
    at(b, o, 0.2, 0);
    o.scale.set(1, 1, 0.2);
  });
}

// Street trees and benches along the sidewalks (colliders come from cityLayout.js).
export function buildStreetProps({ trees: treeList, benches: benchList }) {
  const grp = new THREE.Group();
  grp.name = "street-props";
  trees(grp, treeList);
  benches(grp, benchList);
  return grp;
}

// ---------- Wind sway (park trees and shrubs) ----------
/** Shared sway uniforms: CityScene advances uTime and sets uSway to 0 for reduced motion. */
export function createSway() {
  return { uTime: { value: 0 }, uSway: { value: 1 } };
}

// Bends instanced geometry with the wind in the vertex shader: the offset grows with the
// square of the height above the ground, so trunks stay planted and crowns sway; each tree
// gets its own phase from its position, with a slow gust on top.
export function swaying(mat, sway, amount = 0.0045) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sway.uTime;
    shader.uniforms.uSway = sway.uSway;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uSway;").replace(
      "#include <project_vertex>",
      `
      vec4 swayP = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        swayP = instanceMatrix * swayP;
        vec2 swayRoot = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz;
      #else
        vec2 swayRoot = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
      #endif
      swayP = modelMatrix * swayP;
      float swayH = max(swayP.y, 0.0);
      float swayPh = dot(swayRoot, vec2(0.13, 0.09));
      float swayGust = 0.65 + 0.35 * sin(uTime * 0.31 + swayPh * 0.4);
      vec2 swayBend = vec2(sin(uTime * 1.05 + swayPh), 0.6 * sin(uTime * 0.77 + swayPh * 1.7)) * swayGust;
      swayP.xz += swayBend * uSway * swayH * swayH * ${amount.toFixed(5)};
      vec4 mvPosition = viewMatrix * swayP;
      gl_Position = projectionMatrix * mvPosition;
      `,
    );
  };
  mat.customProgramCacheKey = () => `park-sway-${amount}`;
  return mat;
}

// ---------- Park trees: four species, each a trunk plus canopy parts ----------
// Parts are [dx, dy above the trunk top, dz, sx, sy, sz] in tree-scale units.
const SPECIES_LOOK = {
  oak: {
    bark: "#3e2c24",
    trunkR: 0.3,
    shape: "blob",
    leaves: ["#56663c", "#5f6b3e", "#4d5e3a", "#6a6c3c"],
    parts: [[0, 1.2, 0, 2.1, 1.6, 2.1], [1.4, 0.8, 0.3, 1.5, 1.2, 1.5], [-1.2, 0.9, 0.6, 1.4, 1.2, 1.4], [0.2, 1.0, -1.4, 1.5, 1.2, 1.5], [-0.3, 2.1, -0.2, 1.4, 1.1, 1.4]],
  },
  pine: {
    bark: "#4a3224",
    trunkR: 0.24,
    shape: "cone",
    leaves: ["#3f5a44", "#4a5e40", "#3a5240"],
    parts: [[0, 0.7, 0, 1.8, 2.0, 1.8], [0, 2.0, 0, 1.4, 1.8, 1.4], [0, 3.2, 0, 1.0, 1.6, 1.0], [0, 4.2, 0, 0.55, 1.2, 0.55]],
  },
  birch: {
    bark: "#d9cdb8",
    trunkR: 0.15,
    shape: "blob",
    leaves: ["#8a8a4a", "#9a8a48", "#7e8446"],
    parts: [[0, 0.6, 0, 1.1, 1.9, 1.1], [0.55, -0.2, 0.3, 0.8, 1.2, 0.8], [-0.45, 1.4, -0.2, 0.75, 1.1, 0.75]],
  },
  maple: {
    bark: "#3a2a22",
    trunkR: 0.27,
    shape: "blob",
    leaves: ["#9a5e34", "#a8743a", "#7d7444", "#b0623a", "#8a6a3c"],
    parts: [[0, 1.1, 0, 1.9, 1.7, 1.9], [1.0, 0.5, -0.5, 1.25, 1.1, 1.25], [-0.9, 0.7, 0.6, 1.2, 1.1, 1.2]],
  },
};

const hash = (i, k = 0) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function parkTrees(grp, list, sway) {
  for (const [name, look] of Object.entries(SPECIES_LOOK)) {
    const mine = list.filter((t) => t[3] === name);
    if (!mine.length) continue;
    const spec = TREE_SPECIES[name];
    const trunkGeo = new THREE.CylinderGeometry(0.62, 1, 1, 8).translate(0, 0.5, 0);
    const trunkMat = swaying(new THREE.MeshStandardMaterial({ color: look.bark, roughness: 0.9 }), sway);
    instanced(grp, trunkGeo, trunkMat, mine, ([x, z, s], o) => {
      const r = Math.max(look.trunkR * s, parkTreeTrunk(s) * 0.9);
      o.position.set(x, 0, z);
      o.scale.set(r, spec.trunk * s + 0.8 * s, r);
    }, { cast: true });
    const parts = mine.flatMap((t, ti) => look.parts.map((p, pi) => [t, p, ti * 7 + pi]));
    const geo = look.shape === "cone" ? new THREE.ConeGeometry(1, 1, 9) : new THREE.IcosahedronGeometry(1, 1);
    const leafMat = swaying(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85, flatShading: true }), sway);
    instanced(grp, geo, leafMat, parts, ([[x, z, s], [dx, dy, dz, sx, sy, sz], seed], o) => {
      const yaw = hash(Math.round(x * 13 + z * 7)) * Math.PI * 2;
      const [c, sn] = [Math.cos(yaw), Math.sin(yaw)];
      o.position.set(x + (dx * c - dz * sn) * s, spec.trunk * s + dy * s, z + (dx * sn + dz * c) * s);
      const j = 0.9 + hash(seed, 1) * 0.2;
      o.scale.set(sx * s * j, sy * s * j, sz * s * j);
      o.rotation.y = yaw + seed;
    }, { cast: true, colors: ([, , seed]) => look.leaves[Math.floor(hash(seed, 2) * look.leaves.length)] });
  }
}

// Low shrub clumps round some trunks and along the park edges (ankle high, step-through).
function parkShrubs(grp, sway) {
  const r = rng(808);
  const spots = [];
  PARK_TREES.forEach(([x, z, s], i) => {
    if (hash(i, 5) < 0.45) return;
    for (let k = 0; k < 3; k++) {
      const a = r() * Math.PI * 2;
      const d = 1.0 + r() * 0.8;
      spots.push([x + Math.cos(a) * d, z + Math.sin(a) * d, 0.45 + r() * 0.35]);
    }
  });
  for (const park of PARKS) {
    for (let i = 0; i < 26; i++) {
      const edge = Math.floor(r() * 4);
      const t = r();
      const x = edge < 2 ? park.minX + 1 + t * (park.maxX - park.minX - 2) : edge === 2 ? park.minX + 0.9 : park.maxX - 0.9;
      const z = edge >= 2 ? park.minZ + 1 + t * (park.maxZ - park.minZ - 2) : edge === 0 ? park.minZ + 0.9 : park.maxZ - 0.9;
      spots.push([x, z, 0.5 + r() * 0.4]);
    }
  }
  const clear = spots.filter(([x, z]) => {
    if (parkPathDistance(x, z) < PATH_WIDTH / 2 + 0.6) return false;
    if (FOUNTAINS.some((f) => Math.hypot(f.x - x, f.z - z) < (f.plaza ?? f.radius) + 0.8)) return false;
    const s = COURT.surface;
    if (x > s.minX - 1 && x < s.maxX + 1.5 && z > s.minZ - 1.5 && z < s.maxZ + 0.6) return false;
    if (x > COURT.gap.minX - 1 && x < COURT.gap.maxX + 1 && z < COURT.gap.z + 1.1) return false;
    if (x > POOL.minX - 1 && x < POOL.maxX + 1 && z > POOL.minZ - 1 && z < POOL.maxZ + 1) return false;
    return !PARK_BENCHES.some(([bx, bz]) => Math.hypot(bx - x, bz - z) < 1.6);
  });
  const mat = swaying(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9, flatShading: true }), sway, 0.02);
  const tones = ["#56663c", "#647040", "#4c5a38", "#7a7040", "#8a6a3c"];
  instanced(grp, new THREE.IcosahedronGeometry(1, 0), mat, clear, ([x, z, s], o, i) => {
    o.position.set(x, s * 0.45, z);
    o.scale.set(s * 1.2, s * 0.75, s);
    o.rotation.y = i * 2.3;
  }, { colors: (_, i) => tones[i % tones.length] });
}

// ---------- Ground ribbons (paths, court lines) ----------
/** A flat strip of `width` along a polyline at height y; v runs along it in `vScale` units. */
export function ribbonGeometry(pts, width, y, vScale = 1) {
  const pos = [];
  const uv = [];
  const idx = [];
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, nz] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    if (i > 0) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const h = width / 2;
    pos.push(pts[i][0] + nx * h, y, pts[i][1] + nz * h, pts[i][0] - nx * h, y, pts[i][1] - nz * h);
    uv.push(0, run / vScale, 1, run / vScale);
    if (i > 0) {
      const k = i * 2;
      idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function mergedRibbons(parent, lines, width, y, mat) {
  for (const pts of lines) {
    const m = new THREE.Mesh(ribbonGeometry(pts, width, y, width), mat);
    m.receiveShadow = true;
    parent.add(m);
  }
}

// Fine grass blades in warm light greys; the lawn's vertex colours carry the hue.
function grassTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d");
  const r = rng(707);
  g.fillStyle = "#c8c4b0";
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    const v = 150 + Math.floor(r() * 90);
    g.strokeStyle = `rgba(${v},${v - 4},${v - 30},0.55)`;
    g.lineWidth = 1;
    const x = r() * S;
    const y = r() * S;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 4);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(9, 9);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Lawn with patchy warm colour: deeper greens, olive and sun-dried patches, darker in the
// shade under trees and worn toward tan beside the paths.
function lawn(parent, park, mat) {
  const W = park.maxX - park.minX;
  const D = park.maxZ - park.minZ;
  const geo = new THREE.PlaneGeometry(W, D, Math.round(W), Math.round(D));
  geo.rotateX(-Math.PI / 2);
  const tones = ["#4f5a37", "#5c673d", "#6e6e3e", "#83784a"].map((c) => new THREE.Color(c));
  const shade = new THREE.Color("#3f4a30");
  const worn = new THREE.Color("#7f6e4e");
  const col = new THREE.Color();
  const p = geo.attributes.position;
  const colors = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + (park.minX + park.maxX) / 2;
    const z = p.getZ(i) + (park.minZ + park.maxZ) / 2;
    const n = 0.5 + 0.28 * Math.sin(x * 0.21 + z * 0.13) + 0.16 * Math.sin(x * 0.07 - z * 0.19 + 1.3) + 0.12 * (hash(i, 9) - 0.5);
    const t = Math.min(0.999, Math.max(0, n)) * (tones.length - 1);
    const k = Math.floor(t);
    col.copy(tones[k]).lerp(tones[k + 1], t - k);
    const under = PARK_TREES.reduce((m, [tx, tz, s, sp]) => Math.max(m, 1 - Math.hypot(tx - x, tz - z) / (TREE_SPECIES[sp].spread * s + 0.8)), 0);
    if (under > 0) col.lerp(shade, under * 0.55);
    const edge = parkPathDistance(x, z) - PATH_WIDTH / 2;
    if (edge < 0.9) col.lerp(worn, (1 - Math.max(edge, 0) / 0.9) * 0.45);
    colors.push(col.r, col.g, col.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const m = new THREE.Mesh(geo, mat);
  m.position.set((park.minX + park.maxX) / 2, 0.03, (park.minZ + park.maxZ) / 2);
  m.receiveShadow = true;
  parent.add(m);
}

// ---------- Basketball half court ----------
const circlePts = (x, z, r, a0, a1, n = 48) => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + ((a1 - a0) * i) / n;
  return [x + Math.cos(a) * r, z + Math.sin(a) * r];
});

// Diamond chain-link mesh on a transparent ground (alpha-tested, double sided).
function chainLinkTexture() {
  const S = 64;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d");
  g.strokeStyle = "rgba(190,180,170,1)";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, S / 2);
  g.lineTo(S / 2, 0);
  g.lineTo(S, S / 2);
  g.lineTo(S / 2, S);
  g.closePath();
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function buildCourt() {
  const grp = new THREE.Group();
  grp.name = "basketball-court";
  const C = COURT;
  const L = C.lines;
  const s = C.surface;
  const tex = asphaltTexture();
  tex.repeat.set(2, 2);
  const apron = new THREE.MeshStandardMaterial({ map: tex, color: "#5a4a4c", roughness: 0.85 });
  plane(grp, apron, s.minX, s.maxX, s.minZ, s.maxZ, 0.05);
  const paint = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  plane(grp, paint("#6a4038"), L.minX, L.maxX, L.minZ, L.maxZ, 0.055);
  plane(grp, paint("#8e5440"), C.key.minX, C.key.maxX, C.key.minZ, C.key.maxZ, 0.058);

  // Crisp cream lines: boundary, half-court line and circle, key, free-throw circle, three-point line.
  const lineMat = new THREE.MeshStandardMaterial({ color: "#efe2c8", roughness: 0.6, emissive: new THREE.Color("#2a2018"), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const T = C.threePoint;
  const phi = Math.asin(T.cornerDz / T.radius);
  const K = C.key;
  const lines = [
    [[L.minX, L.minZ], [L.maxX, L.minZ], [L.maxX, L.maxZ], [L.minX, L.maxZ], [L.minX, L.minZ]],
    circlePts(C.centerCircle.x, C.centerCircle.z, C.centerCircle.radius, -Math.PI / 2, Math.PI / 2, 32),
    [[K.maxX, K.minZ], [K.minX, K.minZ], [K.minX, K.maxZ], [K.maxX, K.maxZ]],
    circlePts(C.freeThrow.x, C.freeThrow.z, C.freeThrow.radius, 0, Math.PI * 2, 48),
    [[L.maxX, T.z - T.cornerDz], [T.cornerX, T.z - T.cornerDz]],
    [[L.maxX, T.z + T.cornerDz], [T.cornerX, T.z + T.cornerDz]],
    circlePts(T.x, T.z, T.radius, Math.PI + phi, Math.PI - phi, 64).reverse(),
  ];
  mergedRibbons(grp, lines, C.lineWidth, 0.062, lineMat);

  // Hoop: padded pole behind the baseline, arm, backboard with a painted square, rim and net.
  const steel = new THREE.MeshStandardMaterial({ color: "#3a3034", metalness: 0.6, roughness: 0.45 });
  const P = C.pole;
  const B = C.backboard;
  const R = C.rim;
  const add = (geo, mat, x, y, z, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    grp.add(m);
    return m;
  };
  add(new THREE.CylinderGeometry(0.1, 0.12, P.height, 12), steel, P.x, P.height / 2, P.z);
  add(new THREE.BoxGeometry(P.half * 2 + 0.06, 1.8, P.half * 2 + 0.06), new THREE.MeshStandardMaterial({ color: palette.terracotta, roughness: 0.8 }), P.x, 0.9, P.z);
  const armY = (B.minY + B.maxY) / 2;
  add(new THREE.BoxGeometry(P.x - B.x, 0.1, 0.1), steel, (P.x + B.x) / 2 + B.thickness / 2, armY, P.z);
  add(new THREE.BoxGeometry(B.thickness, B.maxY - B.minY, B.maxZ - B.minZ), new THREE.MeshStandardMaterial({ color: "#efe6d8", roughness: 0.4 }), B.x + B.thickness / 2, armY, (B.minZ + B.maxZ) / 2);
  const sq = new THREE.MeshStandardMaterial({ color: palette.terracotta, roughness: 0.5 });
  const sqW = 0.59 * 0.93;
  const sqH = 0.45;
  const sqY = R.y + 0.15 + sqH / 2;
  for (const [w, h, dy, dz] of [[0.05, sqH, 0, -sqW / 2], [0.05, sqH, 0, sqW / 2], [sqW, 0.05, sqH / 2, 0], [sqW, 0.05, -sqH / 2, 0]]) {
    add(new THREE.BoxGeometry(0.01, h, w), sq, B.x - 0.005, sqY + dy, R.z + dz, false);
  }
  const rimMat = new THREE.MeshStandardMaterial({ color: "#d86a3a", metalness: 0.5, roughness: 0.4 });
  add(new THREE.TorusGeometry(R.radius, 0.012, 8, 32), rimMat, R.x, R.y, R.z).rotation.x = Math.PI / 2;
  add(new THREE.BoxGeometry(B.x - (R.x + R.radius), 0.03, 0.14), rimMat, (B.x + R.x + R.radius) / 2, R.y, R.z);
  const net = add(new THREE.CylinderGeometry(R.radius, R.radius * 0.62, 0.42, 12, 3, true), new THREE.MeshBasicMaterial({ color: "#f4ece0", wireframe: true, transparent: true, opacity: 0.85 }), R.x, R.y - 0.21, R.z, false);
  net.name = "court-net";

  // Chain-link fence: posts, top rail and alpha-tested mesh panels; the gap is the way in.
  const F = C.fence;
  const linkTex = chainLinkTexture();
  const posts = [];
  const rails = [];
  for (const seg of F.segments) {
    const alongX = seg.maxX - seg.minX > seg.maxZ - seg.minZ;
    const [a, b] = alongX ? [seg.minX, seg.maxX] : [seg.minZ, seg.maxZ];
    const fixed = alongX ? (seg.minZ + seg.maxZ) / 2 : (seg.minX + seg.maxX) / 2;
    const len = b - a;
    const n = Math.max(1, Math.round(len / 2.5));
    for (let i = 0; i <= n; i++) {
      const d = a + (len * i) / n;
      posts.push(alongX ? [d, fixed] : [fixed, d]);
    }
    rails.push({ alongX, mid: (a + b) / 2, fixed, len });
  }
  instanced(grp, new THREE.CylinderGeometry(0.045, 0.05, F.height, 8), steel, posts, ([x, z], o) => o.position.set(x, F.height / 2, z), { cast: true });
  instanced(grp, new THREE.CylinderGeometry(0.03, 0.03, 1, 6), steel, rails, (r, o) => {
    o.position.set(r.alongX ? r.mid : r.fixed, F.height - 0.03, r.alongX ? r.fixed : r.mid);
    o.rotation.set(r.alongX ? 0 : Math.PI / 2, 0, r.alongX ? Math.PI / 2 : 0);
    o.scale.set(1, r.len, 1);
  });
  for (const r of rails) {
    const t = linkTex.clone();
    t.repeat.set(r.len / 0.12, (F.height - 0.1) / 0.12);
    t.needsUpdate = true;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(r.len, F.height - 0.1), new THREE.MeshStandardMaterial({ map: t, alphaMap: t, color: "#b8aca2", metalness: 0.5, roughness: 0.5, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }));
    mesh.position.set(r.alongX ? r.mid : r.fixed, (F.height - 0.1) / 2 + 0.05, r.alongX ? r.fixed : r.mid);
    if (!r.alongX) mesh.rotation.y = Math.PI / 2;
    grp.add(mesh);
  }
  linkTex.dispose();
  return grp;
}

function buildPark(sway) {
  const grp = new THREE.Group();
  grp.name = "parks";
  const lawnMat = new THREE.MeshStandardMaterial({ map: grassTexture(), vertexColors: true, roughness: 0.95 });
  const curb = new THREE.MeshStandardMaterial({ color: "#8a7c76", roughness: 0.7 });
  const curbs = [];
  for (const park of PARKS) {
    lawn(grp, park, lawnMat);
    // Low stone curb round the lawn (ankle height, steps straight over).
    const W = park.maxX - park.minX;
    const D = park.maxZ - park.minZ;
    curbs.push(
      [(park.minX + park.maxX) / 2, park.minZ, W, 0.3],
      [(park.minX + park.maxX) / 2, park.maxZ, W, 0.3],
      [park.minX, (park.minZ + park.maxZ) / 2, 0.3, D],
      [park.maxX, (park.minZ + park.maxZ) / 2, 0.3, D],
    );
  }
  // Winding paths (paving slabs one path-width long) and the round fountain plaza.
  const path = new THREE.MeshStandardMaterial({ map: concreteTexture({ repeat: [1, 1], seed: 611 }), color: "#c2ad98", roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  mergedRibbons(grp, PARK_PATH_SAMPLES, PATH_WIDTH, 0.04, path);
  const plazaMat = new THREE.MeshStandardMaterial({ map: concreteTexture({ repeat: [3, 3], seed: 613 }), color: "#b8a28e", roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const f of FOUNTAINS.filter((x) => x.plaza)) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(f.plaza, 56), plazaMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(f.x, 0.045, f.z);
    disc.receiveShadow = true;
    grp.add(disc);
  }
  instanced(grp, new THREE.BoxGeometry(1, 0.16, 1), curb, curbs, ([x, z, w, d], o) => {
    o.position.set(x, 0.08, z);
    o.scale.set(w, 1, d);
  });

  // Reflecting pool: stone coping, dark glossy water, railing on the coping.
  const P = POOL;
  const c = P.coping;
  const stone = new THREE.MeshStandardMaterial({ map: concreteTexture({ repeat: [6, 1], seed: 612 }), color: "#9a8a80", roughness: 0.65 });
  const pw = P.maxX - P.minX;
  const pd = P.maxZ - P.minZ;
  const cx = (P.minX + P.maxX) / 2;
  const cz = (P.minZ + P.maxZ) / 2;
  instanced(grp, new THREE.BoxGeometry(1, 0.45, 1), stone, [
    [cx, P.minZ + c / 2, pw, c],
    [cx, P.maxZ - c / 2, pw, c],
    [P.minX + c / 2, cz, c, pd - 2 * c],
    [P.maxX - c / 2, cz, c, pd - 2 * c],
  ], ([x, z, w, d], o) => {
    o.position.set(x, 0.225, z);
    o.scale.set(w, 1, d);
  }, { cast: true });
  const water = new THREE.MeshPhysicalMaterial({ color: "#16252a", roughness: 0.05, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.1 });
  plane(grp, water, P.minX + c, P.maxX - c, P.minZ + c, P.maxZ - c, 0.3).name = "park-pool-water";
  const rail = new THREE.MeshStandardMaterial({ color: "#2a2326", metalness: 0.7, roughness: 0.4 });
  const posts = [];
  const ring = [
    [P.minX + c / 2, P.minZ + c / 2, P.maxX - c / 2, P.minZ + c / 2],
    [P.maxX - c / 2, P.minZ + c / 2, P.maxX - c / 2, P.maxZ - c / 2],
    [P.maxX - c / 2, P.maxZ - c / 2, P.minX + c / 2, P.maxZ - c / 2],
    [P.minX + c / 2, P.maxZ - c / 2, P.minX + c / 2, P.minZ + c / 2],
  ];
  for (const [x0, z0, x1, z1] of ring) {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2));
    for (let i = 0; i < n; i++) posts.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]);
  }
  instanced(grp, new THREE.CylinderGeometry(0.04, 0.05, P.rail - 0.45, 6), rail, posts, ([x, z], o) => o.position.set(x, (0.45 + P.rail) / 2, z));
  instanced(grp, new THREE.BoxGeometry(1, 0.05, 0.05), rail, ring.flatMap((r) => [[...r, P.rail - 0.03], [...r, 0.8]]), ([x0, z0, x1, z1, y], o) => {
    o.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    o.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    o.scale.set(Math.hypot(x1 - x0, z1 - z0), 1, 1);
  });

  parkTrees(grp, PARK_TREES, sway);
  parkShrubs(grp, sway);
  benches(grp, PARK_BENCHES);
  grp.add(buildCourt());
  return grp;
}

// ---------- Market square: paving, stepped spire, planters, stalls, string lights ----------
function catenary(a, b, n, sag) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]);
  }
  return pts;
}

function buildMarket(glow) {
  const grp = new THREE.Group();
  grp.name = "market-square";
  const paving = new THREE.MeshStandardMaterial({ map: concreteTexture({ repeat: [11, 12], seed: 621 }), color: "#b8a596", roughness: 0.5 });
  plane(grp, paving, MARKET.minX, MARKET.maxX, MARKET.minZ, MARKET.maxZ, 0.035);

  // Stepped plinth (walkable, see districtGround) and a slim stone spire with a warm lamp.
  const S = MARKET_SPIRE;
  const stone = new THREE.MeshStandardMaterial({ map: concreteTexture({ repeat: [2, 2], seed: 622 }), color: "#a8968a", roughness: 0.6 });
  let y0 = 0;
  for (const t of S.tiers) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(t.half * 2, t.y - y0, t.half * 2), stone);
    m.position.set(S.x, (y0 + t.y) / 2, S.z);
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
    y0 = t.y;
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.95, S.height - y0, 4), stone);
  spire.rotation.y = Math.PI / 4;
  spire.position.set(S.x, y0 + (S.height - y0) / 2, S.z);
  spire.castShadow = true;
  grp.add(spire);
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), glowBasic(palette.apricot, glow, { day: 0.7, night: 2.2 }));
  beacon.position.set(S.x, S.height + 0.5, S.z);
  grp.add(beacon);

  // Raised planters, each with a tree.
  const brick = new THREE.MeshStandardMaterial({ color: "#7a4a3a", roughness: 0.85 });
  instanced(grp, new THREE.BoxGeometry(1, 1, 1), brick, MARKET_PLANTERS, (p, o) => {
    o.position.set(p.x, p.height / 2, p.z);
    o.scale.set(p.maxX - p.minX, p.height, p.maxZ - p.minZ);
  }, { cast: true });
  const soil = new THREE.MeshStandardMaterial({ color: "#3a2c22", roughness: 1 });
  instanced(grp, new THREE.PlaneGeometry(1, 1), soil, MARKET_PLANTERS, (p, o) => {
    o.position.set(p.x, p.height + 0.01, p.z);
    o.rotation.x = -Math.PI / 2;
    o.scale.set(p.maxX - p.minX - 0.4, p.maxZ - p.minZ - 0.4, 1);
  });
  trees(grp, MARKET_PLANTERS.map((p, i) => [p.x, p.z, 1.05 + (i % 2) * 0.15, p.height]));

  // Market stalls: counter, four posts, a coloured canopy and a warm lit valance.
  const counter = new THREE.MeshStandardMaterial({ color: "#5a3e30", roughness: 0.7 });
  const canopy = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8, side: THREE.DoubleSide });
  const post = new THREE.MeshStandardMaterial({ color: "#2a2326", metalness: 0.6, roughness: 0.45 });
  const canopyColors = [palette.terracotta, palette.seafoam, palette.apricot, palette.duskPlum];
  instanced(grp, new THREE.BoxGeometry(2.4, 1.0, 3.4), counter, MARKET_STALLS, (s, o) => o.position.set(s.x, 0.5, s.z), { cast: true });
  const postSpots = MARKET_STALLS.flatMap((s) => [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => [s.x + a * 1.25, s.z + b * 1.7]));
  instanced(grp, new THREE.BoxGeometry(0.08, 2.6, 0.08), post, postSpots, ([x, z], o) => o.position.set(x, 1.3, z));
  instanced(grp, new THREE.BoxGeometry(3.0, 0.1, 4.0), canopy, MARKET_STALLS, (s, o) => {
    o.position.set(s.x + s.face * 0.25, 2.65, s.z);
    o.rotation.z = s.face * 0.12;
  }, { cast: true, colors: (_, i) => canopyColors[i % canopyColors.length] });
  instanced(grp, new THREE.BoxGeometry(0.06, 0.16, 3.8), glowBasic("#ffcf94", glow, { day: 0.4, night: 1.8 }), MARKET_STALLS, (s, o) => o.position.set(s.x + s.face * 1.68, 2.38, s.z), { receive: false });

  // String lights from four corner poles to the spire and round the square.
  instanced(grp, new THREE.CylinderGeometry(0.07, 0.1, POLE_HEIGHT, 8), post, MARKET_POLES, ([x, z], o) => o.position.set(x, POLE_HEIGHT / 2, z), { cast: true });
  const tops = MARKET_POLES.map(([x, z]) => [x, POLE_HEIGHT, z]);
  const spireTop = [S.x, 7.2, S.z];
  const strands = [
    ...tops.map((t) => catenary(t, spireTop, 12, 0.7)),
    catenary(tops[0], tops[1], 14, 0.9),
    catenary(tops[2], tops[3], 14, 0.9),
    catenary(tops[0], tops[2], 16, 1.0),
    catenary(tops[1], tops[3], 16, 1.0),
  ];
  const wire = [];
  for (const s of strands) for (let i = 0; i < s.length - 1; i++) wire.push(...s[i], ...s[i + 1]);
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3));
  grp.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: "#1e181c" })));
  const bulbs = strands.flatMap((s) => s.slice(1, -1));
  instanced(grp, new THREE.SphereGeometry(0.1, 6, 4), glowBasic("#ffd9a0", glow, { day: 0.5, night: 2.4 }), bulbs, ([x, y, z], o) => o.position.set(x, y - 0.12, z), { receive: false });

  benches(grp, MARKET_BENCHES);
  return grp;
}

export function buildDistrict(glow, sway) {
  const grp = new THREE.Group();
  grp.name = "south-district";
  grp.add(buildPark(sway));
  grp.add(buildMarket(glow));
  return grp;
}
