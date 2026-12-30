import * as THREE from "three";
import { palette, originMonument } from "../config.js";
import { woodTexture, brickTexture, cobbleTexture, sleeveAtlasTexture, glowTexture } from "./textures.js";
import { getInstrumentMaterials, buildStratStyleGuitar, buildPBassStyleBass, buildComboAmp } from "./instruments.js";
import { buildPhase2Spaces, phase2Colliders, phase2Ground } from "./spaces-phase2.js";

export { LAUNDRY, CLUB, STATION, PLAZA, PIER, PAWN, trainZAt } from "./spaces-phase2.js";

// The three Phase-1 walkable spaces, built in their design coordinates (Phase-2 spaces
// live in spaces-phase2.js and are combined here). city.js moves each one into its
// building with the `site` from config.js.

export const ROOFTOP = {
  deck: { minX: 20, maxX: 36, minZ: 15, maxZ: 29, y: 4 },
  ramp: { minX: 6, maxX: 20, minZ: 20, maxZ: 24 },
};

export const ALLEY = { minX: -31, maxX: -25, minZ: 5, maxZ: 32 };

export const SHOP = { minX: 18.5, maxX: 33.5, minZ: -33, maxZ: -17, wall: 0.4, height: 5, doorMinX: 23, doorMaxX: 29 };

const BOOTH = { minX: 28.5, maxX: 33.1, minZ: -32.6, maxZ: -28.5, doorMinX: 29, doorMaxX: 30.6 };

function aabb(minX, maxX, minZ, maxZ, height) {
  return { minX, maxX, minZ, maxZ, height };
}

const T = SHOP.wall;
// Solid boxes per space, in design coordinates.
export const spaceColliders = {
  rooftop: [aabb(ROOFTOP.deck.minX, ROOFTOP.deck.maxX, ROOFTOP.deck.minZ, ROOFTOP.deck.maxZ, ROOFTOP.deck.y)],
  // Noodle alley flanking blocks (noodle shop recess left open), counter, crates
  "noodle-alley": [
    aabb(-41, ALLEY.minX, ALLEY.minZ, ALLEY.maxZ, 8),
    aabb(ALLEY.maxX, -15, ALLEY.minZ, 13, 7.5),
    aabb(ALLEY.maxX, -15, 21, ALLEY.maxZ, 7.5),
    aabb(-21, -15, 13, 21, 7.5),
    aabb(-25, -24, 13.4, 20.6, 1.1),
    aabb(-31, -29.6, 27, 29.6, 1.6),
    aabb(-26.4, -25, 8.6, 10.2, 1.2),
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
    aabb(BOOTH.minX, BOOTH.minX + 0.1, BOOTH.minZ, BOOTH.maxZ, 3),
    aabb(BOOTH.minX, BOOTH.doorMinX, BOOTH.maxZ - 0.1, BOOTH.maxZ, 3),
    aabb(BOOTH.doorMaxX, BOOTH.maxX, BOOTH.maxZ - 0.1, BOOTH.maxZ, 3),
    aabb(30.2, 33, -21.2, -19.9, 1.1),
  ],
  ...phase2Colliders,
};

// Walkable heights per space in design coordinates, or null for the plain floor.
// `fromY` is the player's current ground height (lets the elevated station deck sit
// over a floor you can still walk along underneath).
export const spaceGround = {
  rooftop(x, z) {
    const d = ROOFTOP.deck;
    if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) return d.y;
    const r = ROOFTOP.ramp;
    if (x >= r.minX && x < r.maxX && z >= r.minZ && z <= r.maxZ) return ((x - r.minX) / (r.maxX - r.minX)) * d.y;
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
  const r = ROOFTOP.ramp;

  const brick = new THREE.MeshStandardMaterial({ map: brickTexture({ base: "#8a4a34", repeat: [5, 1.4] }), roughness: 0.82 });
  boxBetween(grp, brick, d.minX, d.maxX, 0, d.y - 0.2, d.minZ, d.maxZ);
  // Warm lit ground-floor windows on the street faces
  const win = glowMat(palette.apricot, 0.85);
  for (let i = 0; i < 5; i++) {
    addMesh(grp, new THREE.PlaneGeometry(1.8, 1.6), win, [d.minX + 2 + i * 3, 2, d.maxZ + 0.02], [0, 0, 0], false);
    addMesh(grp, new THREE.PlaneGeometry(1.6, 1.6), win, [d.maxX + 0.02, 2, d.minZ + 2 + i * 2.6], [0, Math.PI / 2, 0], false);
  }

  const planks = new THREE.MeshStandardMaterial({
    map: woodTexture({ light: "#b98154", dark: "#6b4127", lines: 60, seed: 61, vertical: true, repeat: [6, 1] }),
    roughness: 0.55,
  });
  boxBetween(grp, planks, d.minX, d.maxX, d.y - 0.2, d.y, d.minZ, d.maxZ, false);

  // Wide ramp up from the street
  const run = r.maxX - r.minX;
  const len = Math.hypot(run, d.y);
  const ang = Math.atan2(d.y, run);
  const rampMesh = addMesh(grp, new THREE.BoxGeometry(len, 0.2, r.maxZ - r.minZ), planks, [(r.minX + r.maxX) / 2, d.y / 2 - 0.1, (r.minZ + r.maxZ) / 2], [0, 0, ang]);
  rampMesh.receiveShadow = true;
  const steel = new THREE.MeshStandardMaterial({ color: "#3a3134", metalness: 0.8, roughness: 0.35 });
  for (let x = r.minX + 3; x < r.maxX; x += 3.5) {
    const h = ((x - r.minX) / run) * d.y;
    for (const z of [r.minZ + 0.3, r.maxZ - 0.3]) addMesh(grp, new THREE.BoxGeometry(0.2, h, 0.2), steel, [x, h / 2, z]);
  }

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
  railRun(d.minX, d.minZ, d.minX, r.minZ, y, y);
  railRun(d.minX, r.maxZ, d.minX, d.maxZ, y, y);
  railRun(r.minX, r.minZ, r.maxX, r.minZ, 0, y);
  railRun(r.minX, r.maxZ, r.maxX, r.maxZ, 0, y);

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
  const [mx, mz] = originMonument.position;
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

// ---------- 2. Noodle Bar Alley ----------
function storefront(parent, x, z, facing, glow, frameMat, awningColor) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = facing;
  addMesh(g, new THREE.PlaneGeometry(3.4, 2.4), glowMat(glow, 0.7), [0, 1.6, 0.02], [0, 0, 0], false);
  addMesh(g, new THREE.PlaneGeometry(3.4, 2.4), glassMat("#f4dcc0", 0.15), [0, 1.6, 0.08], [0, 0, 0], false);
  for (const sx of [-1.75, 0, 1.75]) addMesh(g, new THREE.BoxGeometry(0.12, 2.6, 0.12), frameMat, [sx, 1.6, 0.1]);
  addMesh(g, new THREE.BoxGeometry(3.6, 0.14, 0.14), frameMat, [0, 2.86, 0.1]);
  addMesh(g, new THREE.BoxGeometry(3.6, 0.5, 0.18), frameMat, [0, 0.25, 0.1]);
  const awning = addMesh(g, new THREE.PlaneGeometry(3.8, 1.1), new THREE.MeshStandardMaterial({ color: awningColor, roughness: 0.85, side: THREE.DoubleSide }), [0, 3.2, 0.5], [-1.0, 0, 0]);
  awning.castShadow = false;
  parent.add(g);
}

function buildNoodleAlley() {
  const grp = new THREE.Group();
  grp.name = "space-noodle-alley";
  const A = ALLEY;

  const floor = new THREE.MeshStandardMaterial({ map: cobbleTexture(), roughness: 0.22, metalness: 0.35, color: "#c8b4aa" });
  addMesh(grp, new THREE.PlaneGeometry(A.maxX - A.minX, A.maxZ - A.minZ), floor, [(A.minX + A.maxX) / 2, 0.025, (A.minZ + A.maxZ) / 2], [-Math.PI / 2, 0, 0], false);

  const brickA = new THREE.MeshStandardMaterial({ map: brickTexture({ base: "#7c4030", repeat: [6, 3] }), roughness: 0.85 });
  const brickB = new THREE.MeshStandardMaterial({ map: brickTexture({ base: "#6a3c36", seed: 8, repeat: [5, 3] }), roughness: 0.85 });
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture({ light: "#7a4a2c", dark: "#3a2012", seed: 81 }), roughness: 0.65 });
  boxBetween(grp, capped(brickA), -41, A.minX, 0, 8, A.minZ, A.maxZ);
  boxBetween(grp, capped(brickB), A.maxX, -15, 0, 7.5, A.minZ, 13);
  boxBetween(grp, capped(brickB), A.maxX, -15, 0, 7.5, 21, A.maxZ);
  boxBetween(grp, capped(brickB), -21, -15, 0, 7.5, 13, 21);
  boxBetween(grp, capped(brickB), A.maxX, -21, 3.4, 7.5, 13, 21);

  // Storefronts facing into the alley
  storefront(grp, A.minX + 0.01, 9, Math.PI / 2, palette.apricot, wood, palette.terracotta);
  storefront(grp, A.minX + 0.01, 17, Math.PI / 2, "#e8b98a", wood, palette.duskPlum);
  storefront(grp, A.minX + 0.01, 25, Math.PI / 2, palette.sunsetAmber, wood, palette.seafoam);
  storefront(grp, A.maxX - 0.01, 8.8, -Math.PI / 2, "#e9c39a", wood, palette.dustyRose);
  storefront(grp, A.maxX - 0.01, 26.5, -Math.PI / 2, palette.apricot, wood, palette.terracotta);

  // Open-front noodle counter with warm kitchen glow
  addMesh(grp, new THREE.PlaneGeometry(8, 3.4), glowMat("#f0a868", 0.75), [-21.02, 1.7, 17], [0, -Math.PI / 2, 0], false);
  boxBetween(grp, wood, -25, -24, 0, 1.0, 13.4, 20.6);
  boxBetween(grp, new THREE.MeshStandardMaterial({ color: "#c9925e", roughness: 0.35 }), -25.15, -23.85, 1.0, 1.1, 13.3, 20.7, false);
  const steel = new THREE.MeshStandardMaterial({ color: "#b9b2aa", metalness: 0.85, roughness: 0.3 });
  boxBetween(grp, steel, -22.2, -21.1, 0, 1.0, 13.6, 20.4);
  for (const pz of [15, 17, 19]) addMesh(grp, new THREE.CylinderGeometry(0.42, 0.38, 0.6, 18), steel, [-21.7, 1.3, pz]);
  for (let i = 0; i < 3; i++) boxBetween(grp, wood, -21.4, -21.05, 2.0 + i * 0.5, 2.06 + i * 0.5, 13.8, 20.2, false);
  const bowlMat = new THREE.MeshStandardMaterial({ color: palette.cream, roughness: 0.4 });
  for (let i = 0; i < 9; i++) addMesh(grp, new THREE.CylinderGeometry(0.14, 0.09, 0.12, 12), bowlMat, [-21.25, 2.14 + (i % 3) * 0.5, 14.4 + Math.floor(i / 3) * 2.3], [0, 0, 0], false);

  const kitchen = new THREE.PointLight("#ffae68", 26, 12, 1.8);
  kitchen.position.set(-22.5, 2.8, 17);
  grp.add(kitchen);

  // Bar stools along the counter
  for (const pz of [14.2, 15.8, 17.4, 19, 20.2]) {
    addMesh(grp, new THREE.CylinderGeometry(0.28, 0.28, 0.08, 16), wood, [-25.8, 0.78, pz]);
    addMesh(grp, new THREE.CylinderGeometry(0.04, 0.05, 0.74, 8), steel, [-25.8, 0.38, pz]);
    addMesh(grp, new THREE.TorusGeometry(0.18, 0.015, 6, 16), steel, [-25.8, 0.3, pz], [Math.PI / 2, 0, 0], false);
  }

  // Hanging cloth noren curtains over the opening
  const noren = new THREE.MeshStandardMaterial({ color: palette.duskPlum, roughness: 0.95, side: THREE.DoubleSide });
  const norenBand = new THREE.MeshStandardMaterial({ color: palette.cream, roughness: 0.9, side: THREE.DoubleSide });
  boxBetween(grp, wood, -25.2, -24.95, 3.25, 3.4, 13.2, 20.8, false);
  for (let i = 0; i < 4; i++) {
    const pz = 14.15 + i * 1.9;
    addMesh(grp, new THREE.PlaneGeometry(1.8, 1.0), noren, [-25.1, 2.75, pz], [0, Math.PI / 2, 0], false);
    addMesh(grp, new THREE.PlaneGeometry(1.8, 0.12), norenBand, [-25.12, 2.4, pz], [0, Math.PI / 2, 0], false);
  }

  // Stacked wooden crates
  const crate = new THREE.MeshStandardMaterial({ map: woodTexture({ light: "#9a6a42", dark: "#4d3020", seed: 91 }), roughness: 0.8 });
  const crateGeo = new THREE.BoxGeometry(0.75, 0.55, 0.75);
  for (const [cx, cy, cz, rot] of [
    [-30.6, 0.28, 27.5, 0.1], [-30.5, 0.28, 28.4, -0.05], [-30.6, 0.83, 27.9, 0.2], [-30.4, 0.28, 29.2, 0.0],
    [-25.6, 0.28, 9, 0.15], [-25.7, 0.28, 9.8, -0.1], [-25.6, 0.83, 9.4, 0.3],
  ]) addMesh(grp, crateGeo, crate, [cx, cy, cz], [0, rot, 0]);

  // Crisscrossing overhead paper lanterns
  const strands = [];
  for (let z = A.minZ + 1.5; z < A.maxZ - 2; z += 3) {
    strands.push([new THREE.Vector3(A.minX + 0.05, 5.4, z), new THREE.Vector3(A.maxX - 0.05, 5.4, z + 3)]);
    strands.push([new THREE.Vector3(A.maxX - 0.05, 5.2, z), new THREE.Vector3(A.minX + 0.05, 5.2, z + 3)]);
  }
  const lanternGeo = new THREE.CapsuleGeometry(0.2, 0.22, 4, 10);
  addStrands(grp, strands, {
    geo: lanternGeo,
    colors: ["#f0b376", "#d97855", "#f4e3c8", "#e8944a"],
    perStrand: 4,
    sag: 0.6,
  });

  // Soft rising steam wisps over the pots
  const steam = new THREE.Group();
  steam.name = "noodle-steam";
  const steamMat = new THREE.SpriteMaterial({ map: glowTexture("#fff4e8"), transparent: true, opacity: 0.18, depthWrite: false });
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Sprite(steamMat.clone());
    s.userData = { base: [-21.7 + (i % 2) * 0.15, 15 + (i % 3) * 2], phase: i / 9 };
    s.scale.setScalar(0.8);
    steam.add(s);
  }
  grp.add(steam);

  return { group: grp, steam };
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
  boxBetween(grp, binWood, 31, 32.9, 0, 0.9, -32.3, -30.8);
  const tt = new THREE.Group();
  tt.position.set(31.95, 0.9, -31.55);
  addMesh(tt, new THREE.BoxGeometry(0.9, 0.12, 0.7), binWood, [0, 0.06, 0]);
  addMesh(tt, new THREE.CylinderGeometry(0.28, 0.28, 0.03, 32), new THREE.MeshStandardMaterial({ color: "#121014", roughness: 0.3 }), [-0.08, 0.135, 0]);
  addMesh(tt, new THREE.CylinderGeometry(0.09, 0.09, 0.032, 24), new THREE.MeshStandardMaterial({ color: palette.terracotta }), [-0.08, 0.14, 0]);
  addMesh(tt, new THREE.BoxGeometry(0.02, 0.02, 0.36), M.chrome, [0.3, 0.17, 0.02], [0, 0.35, 0]);
  grp.add(tt);
  const lampShade = new THREE.MeshStandardMaterial({ color: palette.apricot, emissive: new THREE.Color(palette.sunsetAmber), emissiveIntensity: 0.9, side: THREE.DoubleSide });
  addMesh(grp, new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8), M.blackMetal, [32.6, 1.25, -32.1]);
  addMesh(grp, new THREE.ConeGeometry(0.24, 0.26, 18, 1, true), lampShade, [32.6, 1.65, -32.1]);
  const boothLight = new THREE.PointLight("#ffb46e", 10, 6, 1.8);
  boothLight.position.set(32.4, 1.7, -31.8);
  grp.add(boothLight);
  const phones = new THREE.Group();
  phones.position.set(31.4, 0.95, -31.1);
  phones.rotation.set(-Math.PI / 2, 0, 0.6);
  addMesh(phones, new THREE.TorusGeometry(0.13, 0.015, 8, 20, Math.PI), M.blackMetal);
  for (const sx of [-1, 1]) addMesh(phones, new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), M.leather, [sx * 0.13, 0, 0], [0, 0, Math.PI / 2]);
  grp.add(phones);
  addMesh(grp, new THREE.CylinderGeometry(0.26, 0.26, 0.08, 16), binWood, [30.7, 0.7, -30.6]);
  addMesh(grp, new THREE.CylinderGeometry(0.04, 0.05, 0.66, 8), M.chrome, [30.7, 0.33, -30.6]);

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
  amp.position.set(20.5, 0, -27.4);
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
  const alley = buildNoodleAlley();
  const shop = buildRecordShop(M);
  const phase2 = buildPhase2Spaces();
  return {
    ...phase2,
    groups: { rooftop: rooftop.group, "noodle-alley": alley.group, "record-shop": shop.group, ...phase2.groups },
    roofs: { "record-shop": [shop.roof], ...phase2.roofs },
    originMonument: rooftop.monument,
    originCube: rooftop.cube,
    steam: alley.steam,
  };
}
