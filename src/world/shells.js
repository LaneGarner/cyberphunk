import * as THREE from "three";
import { concreteTexture } from "./textures.js";
import { ALLEY, SHOP, CLUB, STATION, PIER, PAWN } from "./spaces.js";
import { BAY_W, FLOOR_H, Buckets, getBuildingKit } from "./buildings.js";

// Closed buildings around every space, in each space's design coordinates. Spaces that
// were already buildings (record shop, club, pawn shop) keep their own walls and roof;
// the open-air ones (rooftop, alley, train platform, plaza, pier) get an outer shell with
// one doorway and a roof that hides while you are inside.
//
// `interior` is where the roof hides, `extent` is the full footprint kept clear of the
// skyline (walls, stoops, awnings, train tunnels). Outdoor spaces (parks, courts) have no
// entry in SPACE_INTERIORS / SPACE_CEILINGS: city.js falls back to their design bounds
// and treats them as roofless.

const box = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });
const inset = (b, t) => box(b.minX + t, b.maxX - t, b.minZ + t, b.maxZ - t);

const ROOFTOP_SHELL = { box: box(5, 37.6, 13.4, 30.6), height: 9.5, wall: 0.4, door: { side: "minX", from: 19.6, to: 24.4, height: 3.6 }, style: "brick", floor: true };
const STATION_SHELL = { box: box(38, 66.4, -19, 19), height: 10.5, wall: 0.4, door: { side: "minX", from: -15, to: -9.5, height: 4.2 }, style: "concrete", floor: true, ownEnds: true };
const PLAZA_SHELL = { box: box(-14.8, 14.8, -62.8, -37.2), height: 17, wall: 0.4, door: { side: "maxZ", from: -3, to: 3, height: 4.2 }, style: "brick" };
const PIER_SHELL = { box: box(PIER.hall.minX, PIER.hall.maxX, PIER.hall.minZ, PIER.hall.maxZ), height: 21, wall: PIER.hall.wall, door: { side: "minZ", from: -26.5, to: -21.5, height: 4.2 }, style: "stone" };

// Train tunnels: closed annexes either end of the hall that the train runs into.
const TUNNEL = { minX: 59.8, maxX: 66.4, reach: STATION.trackMaxZ + 0.4, height: 9.5, open: { minX: 60.2, maxX: 66, minY: 3.4, maxY: 8.8 } };

export const SHELL_SPECS = {
  rooftop: ROOFTOP_SHELL,
  "elevated-train-platform": STATION_SHELL,
  "rain-soaked-plaza": PLAZA_SHELL,
  "pier-lighthouse": PIER_SHELL,
};

export const SPACE_INTERIORS = {
  rooftop: inset(ROOFTOP_SHELL.box, ROOFTOP_SHELL.wall),
  "noodle-alley": box(ALLEY.minX, -21, ALLEY.minZ, ALLEY.maxZ),
  "record-shop": box(SHOP.minX, SHOP.maxX, SHOP.minZ, SHOP.maxZ),
  "underground-club": box(CLUB.minX, CLUB.maxX, CLUB.minZ, CLUB.maxZ),
  "elevated-train-platform": inset(STATION_SHELL.box, STATION_SHELL.wall),
  "rain-soaked-plaza": inset(PLAZA_SHELL.box, PLAZA_SHELL.wall),
  "pier-lighthouse": inset(PIER_SHELL.box, PIER_SHELL.wall),
  "pawn-shop": box(PAWN.minX, PAWN.maxX, PAWN.minZ, PAWN.maxZ),
};

// Roof height of each space's building (y, from street level).
export const SPACE_CEILINGS = {
  rooftop: ROOFTOP_SHELL.height,
  "noodle-alley": 8,
  "record-shop": SHOP.height,
  "underground-club": CLUB.height,
  "elevated-train-platform": STATION_SHELL.height,
  "rain-soaked-plaza": PLAZA_SHELL.height,
  "pier-lighthouse": PIER_SHELL.height,
  "pawn-shop": PAWN.height,
};

export const SPACE_EXTENTS = {
  rooftop: [ROOFTOP_SHELL.box],
  "noodle-alley": [box(-41, -15, 4.6, 32.4)],
  "record-shop": [box(SHOP.minX, SHOP.maxX, SHOP.minZ, SHOP.maxZ + 1.6)],
  "underground-club": [box(CLUB.minX, CLUB.maxX, CLUB.minZ, CLUB.entryMaxZ)],
  "elevated-train-platform": [
    STATION_SHELL.box,
    box(TUNNEL.minX, TUNNEL.maxX, STATION_SHELL.box.maxZ, TUNNEL.reach),
    box(TUNNEL.minX, TUNNEL.maxX, -TUNNEL.reach, STATION_SHELL.box.minZ),
  ],
  "rain-soaked-plaza": [PLAZA_SHELL.box],
  "pier-lighthouse": [PIER_SHELL.box],
  "pawn-shop": [box(PAWN.minX, PAWN.maxX, PAWN.minZ, PAWN.maxZ + 0.6)],
};

// ---------- wall layout (pure numbers) ----------
// A solid slab: x/z extent plus y range; `collide` slabs become player colliders.
function slab(minX, maxX, minZ, maxZ, minY, maxY, collide = true) {
  return { minX, maxX, minZ, maxZ, minY, maxY, collide };
}

// Four walls of `spec.box` with one doorway (and a lintel above it).
function shellSlabs(spec) {
  const { box: b, wall: t, height: H, door } = spec;
  const out = [];
  const sides = {
    minX: (a, c) => slab(b.minX, b.minX + t, a, c, 0, H),
    maxX: (a, c) => slab(b.maxX - t, b.maxX, a, c, 0, H),
    minZ: (a, c) => slab(a, c, b.minZ, b.minZ + t, 0, H),
    maxZ: (a, c) => slab(a, c, b.maxZ - t, b.maxZ, 0, H),
  };
  for (const side of Object.keys(sides)) {
    if (spec.ownEnds && (side === "minZ" || side === "maxZ")) continue;
    const alongX = side === "minZ" || side === "maxZ";
    const lo = alongX ? b.minX : b.minZ;
    const hi = alongX ? b.maxX : b.maxZ;
    if (door.side !== side) {
      out.push(sides[side](lo, hi));
      continue;
    }
    out.push(sides[side](lo, door.from), sides[side](door.to, hi));
    const lintel = sides[side](door.from, door.to);
    out.push({ ...lintel, minY: door.height, collide: false });
  }
  return out;
}

function alleySlabs() {
  // End walls across both mouths of the alley; the doorway is in the south (design -z) wall.
  const H = 8;
  const z0 = 4.6;
  const z1 = 32.4;
  return [
    slab(-41, -30, z0, ALLEY.minZ, 0, H),
    slab(-26, -15, z0, ALLEY.minZ, 0, H),
    slab(-30, -26, z0, ALLEY.minZ, 3.6, H, false),
    slab(-41, -15, ALLEY.maxZ, z1, 0, H),
    // Parapet closing the gap between the lower east block and the alley roof
    slab(-25.2, -25, ALLEY.minZ, ALLEY.maxZ, 7.5, 8.3, false),
  ];
}

function stationExtraSlabs() {
  const out = [];
  const b = STATION_SHELL.box;
  const H = STATION_SHELL.height;
  const t = STATION_SHELL.wall;
  const o = TUNNEL.open;
  for (const sg of [-1, 1]) {
    const zIn = sg * (b.maxZ - t);
    const zOut = sg * b.maxZ;
    const [w0, w1] = [Math.min(zIn, zOut), Math.max(zIn, zOut)];
    // Hall end wall, with the track opening into the tunnel
    out.push(slab(b.minX, o.minX, w0, w1, 0, H));
    out.push(slab(o.minX, o.maxX, w0, w1, 0, o.minY));
    out.push(slab(o.minX, o.maxX, w0, w1, o.maxY, H, false));
    out.push(slab(o.maxX, b.maxX, w0, w1, 0, H));
    // Tunnel annex: two side walls, an end cap and a roof
    const a0 = Math.min(sg * b.maxZ, sg * TUNNEL.reach);
    const a1 = Math.max(sg * b.maxZ, sg * TUNNEL.reach);
    out.push(slab(TUNNEL.minX, TUNNEL.minX + t, a0, a1, 0, TUNNEL.height));
    out.push(slab(TUNNEL.maxX - t, TUNNEL.maxX, a0, a1, 0, TUNNEL.height));
    const c0 = sg > 0 ? TUNNEL.reach - t : -TUNNEL.reach;
    out.push(slab(TUNNEL.minX, TUNNEL.maxX, c0, c0 + t, 0, TUNNEL.height));
    out.push({ ...slab(TUNNEL.minX, TUNNEL.maxX, a0, a1, TUNNEL.height, TUNNEL.height + 0.3, false), roof: "fixed" });
  }
  return out;
}

function slabsFor(slug) {
  if (slug === "noodle-alley") return alleySlabs();
  const spec = SHELL_SPECS[slug];
  if (!spec) return [];
  const slabs = shellSlabs(spec);
  // The station hall builds its own end walls, with the track opening into each tunnel.
  return slug === "elevated-train-platform" ? [...slabs, ...stationExtraSlabs()] : slabs;
}

/** Shell wall colliders per space, design coordinates (base at y = 0). */
export const shellColliders = Object.fromEntries(
  Object.keys(SPACE_INTERIORS).map((slug) => [
    slug,
    slabsFor(slug)
      .filter((s) => s.collide)
      .map((s) => ({ minX: s.minX, maxX: s.maxX, minZ: s.minZ, maxZ: s.maxZ, height: s.maxY })),
  ])
);

// ---------- meshes ----------
const ROOF_Y = { "noodle-alley": SPACE_CEILINGS["noodle-alley"] };
const ROOF_BOX = { "noodle-alley": box(ALLEY.minX - 0.2, ALLEY.maxX + 0.2, 4.6, 32.4) };

// Exterior skins matching the city's blocks: KC red brick, art deco stone for the station
// hall, Austin limestone for the pier hall. Outward faces get the windowed facade, inward
// faces the same masonry without windows, wall tops a stone coping.
const SKIN = { brick: "brick", concrete: "deco", stone: "limestone" };
const TINT = { brick: "#f0d8cc", concrete: "#ffffff", stone: "#f6ecdc" };
const EPS = 0.01;

const inSlab = (s, x, y, z) => x > s.minX + 1e-4 && x < s.maxX - 1e-4 && y > s.minY + 1e-4 && y < s.maxY - 1e-4 && z > s.minZ + 1e-4 && z < s.maxZ - 1e-4;

// Faces that lie flat against another slab of the same shell (corner ends) are skipped so
// two differently mapped faces never fight on one plane.
function wallFaces(s, all, interior, K, skin) {
  const facade = { mat: K.facade[skin], map: { kind: "fit", bay: BAY_W, floor: FLOOR_H, base: 0 } };
  const plain = { mat: K.plain[skin], map: { kind: "world", su: BAY_W * 4, sv: FLOOR_H * 6 } };
  const cy = (s.minY + s.maxY) / 2;
  const sides = {
    minX: { out: s.minX <= interior.minX + EPS, p: [s.minX, cy, (s.minZ + s.maxZ) / 2], n: [-1, 0, 0] },
    maxX: { out: s.maxX >= interior.maxX - EPS, p: [s.maxX, cy, (s.minZ + s.maxZ) / 2], n: [1, 0, 0] },
    minZ: { out: s.minZ <= interior.minZ + EPS, p: [(s.minX + s.maxX) / 2, cy, s.minZ], n: [0, 0, -1] },
    maxZ: { out: s.maxZ >= interior.maxZ - EPS, p: [(s.minX + s.maxX) / 2, cy, s.maxZ], n: [0, 0, 1] },
  };
  const faces = {};
  for (const [key, f] of Object.entries(sides)) {
    const [x, y, z] = [f.p[0] - f.n[0] * 0.02, f.p[1], f.p[2] - f.n[2] * 0.02];
    if (all.some((o) => o !== s && inSlab(o, x, y, z))) continue;
    faces[key] = f.out && s.minY === 0 ? facade : plain;
  }
  if (s.minY > 0) faces.bottom = plain;
  return faces;
}

function addBox(parent, mat, s, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(s.maxX - s.minX, s.maxY - s.minY, s.maxZ - s.minZ), mat);
  m.position.set((s.minX + s.maxX) / 2, (s.minY + s.maxY) / 2, (s.minZ + s.maxZ) / 2);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Builds the outer shell for a space (or null). The returned roof hides while inside. */
export function buildShell(slug) {
  const slabs = slabsFor(slug);
  if (!slabs.length) return null;
  const spec = SHELL_SPECS[slug];
  const group = new THREE.Group();
  group.name = `${slug}-shell`;
  const style = spec?.style ?? "brick";
  const skin = SKIN[style];
  const K = getBuildingKit();
  const B = new Buckets(K);
  const roofMat = new THREE.MeshStandardMaterial({ color: "#2e2426", roughness: 0.82, metalness: 0.1 });
  const interior = SPACE_INTERIORS[slug];
  const walls = slabs.filter((s) => !s.roof);
  const H = ROOF_Y[slug] ?? spec.height;
  for (const s of slabs) {
    if (s.roof) {
      addBox(group, roofMat, s);
      continue;
    }
    const faces = wallFaces(s, walls, interior, K, skin);
    if (s.maxY !== H) faces.top = faces.top ?? { mat: K.plain[skin], map: { kind: "world" } };
    B.box(s, faces, TINT[style]);
  }
  // Stone coping on every full-height wall (a low parapet once the roof hides), wide
  // enough to cover the roof slab's lip.
  const copings = walls.filter((s) => s.maxY === H).map((s) => ({ minX: s.minX - 0.18, maxX: s.maxX + 0.18, minZ: s.minZ - 0.18, maxZ: s.maxZ + 0.18, minY: H, maxY: H + 0.45 }));
  for (const c of copings) B.solid(c, K.trim, "#e6d8c0", { kind: "world", su: 3, sv: 3 }, true);
  group.add(B.group(`${slug}-shell-walls`));

  const roof = new THREE.Group();
  roof.name = `${slug}-shell-roof`;
  const rb = ROOF_BOX[slug] ?? spec.box;
  const ry = ROOF_Y[slug] ?? spec.height;
  addBox(roof, roofMat, { minX: rb.minX - 0.15, maxX: rb.maxX + 0.15, minZ: rb.minZ - 0.15, maxZ: rb.maxZ + 0.15, minY: ry, maxY: ry + 0.3 });
  group.add(roof);

  if (spec?.floor) {
    const inner = inset(spec.box, spec.wall);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(inner.maxX - inner.minX, inner.maxZ - inner.minZ),
      new THREE.MeshStandardMaterial({ map: concreteTexture({ repeat: [6, 6], seed: 404 }), color: "#8e7a72", roughness: 0.6 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((inner.minX + inner.maxX) / 2, 0.012, (inner.minZ + inner.maxZ) / 2);
    floor.receiveShadow = true;
    group.add(floor);
  }
  return { group, roof };
}
