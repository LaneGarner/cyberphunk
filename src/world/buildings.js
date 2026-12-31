import * as THREE from "three";
import { SHARED_WALL } from "./cityLayout.js";
import {
  FACADE_COLS,
  FACADE_ROWS,
  FACADE_SKINS,
  facadeTextures,
  curtainWallTextures,
  storefrontTextures,
  ghostSignTexture,
  marqueeTexture,
  woodTexture,
  concreteTexture,
  rng,
} from "./textures.js";

// Realistic city architecture for the decorative blocks, a blend of three cities:
//   Austin      glass towers on limestone podiums, warm limestone mid-rises, low-rise
//               live-music rooms with marquees and awnings beside the high-rises.
//   Kansas City red-brick warehouses with corbelled parapets, faded painted wall signs
//               (abstract, never lettering), art deco stepped towers with lit crowns.
//   New York    brownstones with heavy cornices and fire escapes, tan-brick setback
//               towers, wooden rooftop water tanks.
//
// planBuilding() is pure numbers (massing, trims, rooftop kit, overhangs) so tests can hold
// the meshes to the colliders: every wall from the ground up stands inside the lot box,
// the ground storey fills it exactly, and the only things past it are awnings, marquees
// and fire escapes, all above head height. buildCityBuildings() merges everything into a
// handful of meshes per material, all sharing one procedural texture kit.

export const STORE_H = 4.4;
export const FLOOR_H = 3.4;
export const BAY_W = 3.0;
const GLASS_BAY = 1.5;
const GLASS_FLOOR = 3.8;
/** Upper walls step back this far from the lot edge (party walls stay flush). */
export const UPPER_INSET = 0.35;
/** Nothing may reach past a building's collider below this height. */
export const OVERHEAD_CLEAR = 3.0;
/** How far awnings, marquees and fire escapes may hang past the lot edge. */
export const OVERHANG_MAX = 1.2;
/** Storefront cornice band between the ground storey and the upper floors. */
export const BAND = [STORE_H - 0.3, STORE_H + 0.2];
export const BUILDING_KINDS = ["glass", "deco", "setback", "limestone", "warehouse", "brownstone", "music"];

const SIDES = ["minX", "maxX", "minZ", "maxZ"];
const OUT = { minX: [-1, 0], maxX: [1, 0], minZ: [0, -1], maxZ: [0, 1] };
const alongX = (s) => s === "minZ" || s === "maxZ";
const level = (n) => STORE_H + n * FLOOR_H;
const fpOf = (b) => ({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ });

function insetBy(b, f) {
  return { minX: b.minX + f("minX"), maxX: b.maxX - f("maxX"), minZ: b.minZ + f("minZ"), maxZ: b.maxZ - f("maxZ") };
}

// Grows `b` by g on every side, but never past the lot footprint.
function growWithin(b, g, fp) {
  return { minX: Math.max(fp.minX, b.minX - g), maxX: Math.min(fp.maxX, b.maxX + g), minZ: Math.max(fp.minZ, b.minZ - g), maxZ: Math.min(fp.maxZ, b.maxZ + g) };
}

function centredTier(b, fx, fz, fp) {
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const hw = Math.max(2.5, ((fp.maxX - fp.minX) * fx) / 2);
  const hd = Math.max(2.5, ((fp.maxZ - fp.minZ) * fz) / 2);
  return { minX: Math.max(b.minX, cx - hw), maxX: Math.min(b.maxX, cx + hw), minZ: Math.max(b.minZ, cz - hd), maxZ: Math.min(b.maxZ, cz + hd) };
}

const sideLength = (b, s) => (alongX(s) ? b.maxX - b.minX : b.maxZ - b.minZ);

/**
 * What each side of a lot faces: "street" (on the block edge), "shared" (a party wall
 * against a neighbour, with that neighbour's height) or "alley" (open gap).
 */
export function sideKinds(box, streetSides, others) {
  const out = {};
  for (const s of SIDES) {
    if (streetSides.includes(s)) {
      out[s] = { kind: "street" };
      continue;
    }
    let top = -1;
    for (const o of others) {
      if (o === box) continue;
      const facing = s === "minX" ? o.maxX : s === "maxX" ? o.minX : s === "minZ" ? o.maxZ : o.minZ;
      const gap = s.startsWith("min") ? box[s] - facing : facing - box[s];
      if (gap < -0.01 || gap > SHARED_WALL) continue;
      const span = alongX(s) ? Math.min(box.maxX, o.maxX) - Math.max(box.minX, o.minX) : Math.min(box.maxZ, o.maxZ) - Math.max(box.minZ, o.minZ);
      if (span >= 1) top = Math.max(top, o.height ?? 10);
    }
    out[s] = top >= 0 ? { kind: "shared", neighborTop: top } : { kind: "alley" };
  }
  return out;
}

// Archetype rotations: towers alternate Austin glass, KC deco and NY setbacks; narrow street
// fronts lean to brownstones, wide ones to warehouses, with music rooms and limestone mixed in.
const CYCLES = {
  tall: ["glass", "deco", "setback", "glass", "setback", "deco", "glass"],
  narrow: ["brownstone", "music", "brownstone", "warehouse", "limestone", "brownstone", "music"],
  wide: ["warehouse", "music", "limestone", "warehouse", "brownstone", "limestone", "music"],
};

function cycleOf(t) {
  const frontage = Math.max(0, ...t.streetSides.map((s) => sideLength(t.box, s)));
  return !t.low ? "tall" : frontage > 0 && frontage < 13 ? "narrow" : "wide";
}

/** Archetype (t.kind from planCity, or a seeded pick) and snapped roof height for a block building. */
export function massing(t) {
  const r = rng(t.seed);
  const tall = !t.low;
  const kind = t.kind ?? CYCLES[cycleOf(t)][Math.floor(r() * CYCLES[cycleOf(t)].length)];
  const target = t.h + (t.setback?.h ?? 0);
  // Towers round up (never below their target); low buildings get 1-3 floors over the shop.
  let floors = tall ? Math.ceil((target - STORE_H) / FLOOR_H) : Math.min(3, Math.max(1, Math.round((target - STORE_H) / FLOOR_H)));
  if (kind === "music") floors = Math.min(floors, 2);
  if (kind === "warehouse" || kind === "brownstone") floors = Math.max(floors, 2);
  return { kind, floors, top: level(floors) };
}

const TINTS = {
  brick: ["#ffffff", "#f2d8cc", "#e6c8bc", "#ffe6d6"],
  tanBrick: ["#ffffff", "#f4e4d2", "#e8d6c4"],
  brownstone: ["#ffffff", "#ead6c8", "#f6e2d0"],
  limestone: ["#ffffff", "#f8eedc", "#efe2cc"],
  deco: ["#ffffff", "#f6e6cc", "#eadac4"],
  stucco: ["#ffffff", "#f2c2a8", "#e8d0a0", "#d8b0a8", "#e0c8b0"],
  glass: ["#ffffff", "#f0e0d4", "#d8e4e0", "#e8d8cc"],
};
const AWNINGS = ["#8a3a2a", "#2f5a56", "#b07a2a", "#5a3a4e", "#3e4a32", "#a0522d"];
const TRIM = { brick: "#d8c4a4", tanBrick: "#eadcc4", brownstone: "#8a6450", limestone: "#efe4d0", deco: "#f0dfc0", stucco: "#f4e2c4", glass: "#d8d0c4" };
const CROWNS = ["#ffc98e", "#ffb070", "#f4e3c8", "#ffd6a0"];

/**
 * Full plan of one block building in world coordinates. `sides` comes from sideKinds().
 * Masses carry per-face finishes ("facade" with windows, "plain" party wall).
 */
export function planBuilding(t, sides) {
  const { kind, floors: n, top } = massing(t);
  const r = rng(t.seed + 1);
  const fp = fpOf(t.box);
  const w = fp.maxX - fp.minX;
  const d = fp.maxZ - fp.minZ;
  const upper = insetBy(fp, (s) => (sides[s].kind === "shared" ? 0 : UPPER_INSET));
  const skin = { glass: "glass", deco: "deco", setback: r() < 0.3 ? "brownstone" : "tanBrick", limestone: "limestone", warehouse: "brick", brownstone: "brownstone", music: "stucco" }[kind];
  const tint = TINTS[skin][Math.floor(r() * TINTS[skin].length)];
  const plan = {
    kind,
    skin,
    tint,
    trimTint: TRIM[skin],
    top,
    floors: n,
    sides,
    ground: { ...fp, minY: 0, maxY: BAND[0], skin: skin === "glass" ? "limestone" : skin },
    band: { ...fp, minY: BAND[0], maxY: BAND[1] },
    masses: [],
    trims: [],
    roofs: [],
    parapets: [],
    hvac: [],
    fins: [],
    glows: [],
    waterTowers: [],
    spires: [],
    antennas: [],
    awnings: [],
    marquees: [],
    fireEscapes: [],
    ghostSigns: [],
    blankSides: [],
  };
  const mass = (b, minY, maxY, s, base = STORE_H) => {
    const m = { ...b, minY, maxY, skin: s, base };
    plan.masses.push(m);
    return m;
  };
  const ledge = (b, y, g = 0.15, h = 0.24) => plan.trims.push({ ...growWithin(b, g, fp), minY: y - h / 2, maxY: y + h / 2 });
  const cornice = (b, y, heavy = false) => {
    plan.trims.push({ ...growWithin(b, heavy ? 0.22 : 0.12, fp), minY: y - (heavy ? 0.85 : 0.55), maxY: y - (heavy ? 0.4 : 0.25) });
    plan.trims.push({ ...growWithin(b, heavy ? 0.35 : 0.25, fp), minY: y - (heavy ? 0.4 : 0.25), maxY: y });
  };
  const roofDeck = (b, y, parapet = 0.9) => {
    plan.roofs.push({ ...b, minY: y, maxY: y + 0.04 });
    if (parapet <= 0) return;
    const T = 0.28;
    plan.parapets.push(
      { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.minZ + T, minY: y, maxY: y + parapet },
      { minX: b.minX, maxX: b.maxX, minZ: b.maxZ - T, maxZ: b.maxZ, minY: y, maxY: y + parapet },
      { minX: b.minX, maxX: b.minX + T, minZ: b.minZ + T, maxZ: b.maxZ - T, minY: y, maxY: y + parapet },
      { minX: b.maxX - T, maxX: b.maxX, minZ: b.minZ + T, maxZ: b.maxZ - T, minY: y, maxY: y + parapet },
    );
  };
  const hvac = (b, y, count) => {
    for (let i = 0; i < count; i++) {
      const sw = 1.4 + r() * 1.6;
      const sd = 1.2 + r() * 1.2;
      const fw = b.maxX - b.minX - 2;
      const fd = b.maxZ - b.minZ - 2;
      if (fw < sw || fd < sd) return;
      const x = b.minX + 1 + r() * (fw - sw);
      const z = b.minZ + 1 + r() * (fd - sd);
      plan.hvac.push({ minX: x, maxX: x + sw, minZ: z, maxZ: z + sd, minY: y, maxY: y + 1 + r() * 0.8 });
    }
  };
  const waterTower = (b, y) => {
    const rad = Math.min(1.9, 1.2 + r() * 0.7);
    const fw = b.maxX - b.minX;
    const fd = b.maxZ - b.minZ;
    if (fw < 2 * rad + 1.2 || fd < 2 * rad + 1.2) return;
    const x = b.minX + rad + 0.6 + r() * (fw - 2 * rad - 1.2);
    const z = b.minZ + rad + 0.6 + r() * (fd - 2 * rad - 1.2);
    plan.waterTowers.push({ x, z, y, r: rad, legs: 2.2 + r() * 1.2 });
  };
  const crown = (b, y, color) => {
    const t2 = 0.12;
    plan.glows.push(
      { minX: b.minX - 0.05, maxX: b.maxX + 0.05, minZ: b.minZ - 0.05, maxZ: b.minZ - 0.05 + t2, minY: y - 0.7, maxY: y - 0.55, color },
      { minX: b.minX - 0.05, maxX: b.maxX + 0.05, minZ: b.maxZ + 0.05 - t2, maxZ: b.maxZ + 0.05, minY: y - 0.7, maxY: y - 0.55, color },
      { minX: b.minX - 0.05, maxX: b.minX - 0.05 + t2, minZ: b.minZ, maxZ: b.maxZ, minY: y - 0.7, maxY: y - 0.55, color },
      { minX: b.maxX + 0.05 - t2, maxX: b.maxX + 0.05, minZ: b.minZ, maxZ: b.maxZ, minY: y - 0.7, maxY: y - 0.55, color },
    );
  };
  const crownColor = CROWNS[Math.floor(r() * CROWNS.length)];

  if (kind === "glass") {
    const podN = Math.min(n - 2, 1 + (r() < 0.5 ? 1 : 0));
    const podTop = level(podN);
    mass(upper, BAND[1], podTop, "limestone");
    cornice(upper, podTop);
    const ti = Math.min(2.5, Math.max(1.0, Math.min(w, d) * 0.12));
    const tower = insetBy(fp, () => ti);
    let mainTop = top;
    if (t.setback) mainTop = level(Math.max(podN + 2, n - Math.max(1, Math.round(t.setback.h / FLOOR_H))));
    mass(tower, podTop, mainTop, "glass", podTop);
    let crest = tower;
    if (mainTop < top) {
      crest = centredTier(tower, t.setback.w * 0.9, t.setback.d * 0.9, fp);
      mass(crest, mainTop, top, "glass", podTop);
    }
    roofDeck(crest, top, 1.1);
    for (const tb of mainTop < top ? [tower, crest] : [tower]) {
      const y0 = podTop;
      const y1 = tb === crest ? top + 1.1 : mainTop + 0.4;
      for (const [x, z] of [[tb.minX, tb.minZ], [tb.maxX, tb.minZ], [tb.minX, tb.maxZ], [tb.maxX, tb.maxZ]]) {
        plan.fins.push({ minX: x - 0.16, maxX: x + 0.16, minZ: z - 0.16, maxZ: z + 0.16, minY: tb === crest ? mainTop : y0, maxY: y1 });
      }
    }
    if (t.extras?.crown || r() < 0.45) crown(crest, top + 1.1, crownColor);
    const pen = centredTier(crest, 0.3, 0.3, fp);
    plan.hvac.push({ ...pen, minY: top, maxY: top + 3.2 });
    hvac(crest, top, 2);
    if (t.extras?.antenna) plan.antennas.push({ x: (crest.minX + crest.maxX) / 2, z: (crest.minZ + crest.maxZ) / 2, y: top + 3.2, h: t.extras.antenna });
  } else if (kind === "deco" || kind === "setback") {
    const deco = kind === "deco";
    const t1 = level(Math.max(2, Math.round(n * (deco ? 0.6 : 0.55))));
    const t2 = level(Math.max(3, Math.round(n * (deco ? 0.82 : 0.8))));
    const m1 = mass(upper, BAND[1], Math.min(t1, top), skin);
    const tiers = [m1];
    if (t1 < top) tiers.push(mass(centredTier(upper, deco ? 0.76 : 0.7, deco ? 0.76 : 0.7, fp), t1, Math.min(t2, top), skin));
    if (t2 < top) tiers.push(mass(centredTier(upper, deco ? 0.52 : 0.44, deco ? 0.52 : 0.44, fp), t2, top, skin));
    tiers.forEach((m, i) => {
      const last = i === tiers.length - 1;
      if (deco) ledge(m, m.maxY - 0.25, 0.25, 0.5);
      else cornice(m, m.maxY, true);
      roofDeck(m, m.maxY, last ? 1.0 : 0.6);
      if (!last) hvac(m, m.maxY, 2);
      for (let f = 3; f < n; f += 3) if (level(f) > m.minY + 1 && level(f) < m.maxY - 1) ledge(m, level(f));
    });
    const crest = tiers[tiers.length - 1];
    if (deco) {
      crown(crest, top + 1.0, crownColor);
      const rad = Math.max(0.5, Math.min(crest.maxX - crest.minX, crest.maxZ - crest.minZ) * 0.14);
      plan.spires.push({ x: (crest.minX + crest.maxX) / 2, z: (crest.minZ + crest.maxZ) / 2, y: top + 1.0, h: 6 + r() * 8, r: rad });
    } else {
      waterTower(crest, top + 0.04);
      hvac(crest, top, 1);
    }
    if (t.extras?.antenna && !deco) plan.antennas.push({ x: (crest.minX + crest.maxX) / 2, z: (crest.minZ + crest.maxZ) / 2, y: top, h: t.extras.antenna });
  } else {
    const m = mass(upper, BAND[1], top, skin);
    const heavy = kind === "brownstone" || kind === "warehouse";
    if (kind === "limestone") for (let f = 2; f < n; f += 2) ledge(m, level(f));
    if (kind === "warehouse") for (let f = 1; f < n; f++) ledge(m, level(f), 0.08, 0.18);
    cornice(upper, top, heavy);
    const deck = growWithin(upper, 0.35, fp);
    roofDeck(deck, top, kind === "warehouse" ? 1.2 : kind === "music" ? 1.0 : 0.7);
    // Corbelled stepped parapet over the main street front of a warehouse.
    const front = t.streetSides[0];
    if (kind === "warehouse" && front) {
      const len = sideLength(deck, front);
      const a = (alongX(front) ? deck.minX : deck.minZ) + len * 0.3;
      const b = a + len * 0.4;
      const [ox, oz] = OUT[front];
      const at = deck[front];
      const T = 0.28;
      const rect = alongX(front)
        ? { minX: a, maxX: b, minZ: oz > 0 ? at - T : at, maxZ: oz > 0 ? at : at + T }
        : { minZ: a, maxZ: b, minX: ox > 0 ? at - T : at, maxX: ox > 0 ? at : at + T };
      plan.parapets.push({ ...rect, minY: top + 1.2, maxY: top + 2.2 });
    }
    hvac(deck, top, 1 + Math.floor(r() * 2));
    if ((kind === "warehouse" && r() < 0.5) || (kind === "brownstone" && r() < 0.3)) waterTower(deck, top + 0.04);

    // Fire escapes on the street front (the alley wall stays blank for a painted sign).
    const roll = r();
    const escapeSide = (kind === "brownstone" && roll < 0.75) || (kind === "warehouse" && roll < 0.6) ? t.streetSides[t.streetSides.length - 1] : null;
    if (escapeSide && n >= 2) {
      const len = sideLength(upper, escapeSide);
      const span = Math.min(len - 1.2, 2 * BAY_W);
      if (span >= 3.5) {
        const start = (alongX(escapeSide) ? upper.minX : upper.minZ) + 0.6 + r() * (len - 1.2 - span);
        plan.fireEscapes.push({ side: escapeSide, wall: upper[escapeSide], a0: start, a1: start + span, depth: 1.0, levels: Array.from({ length: n }, (_, k) => level(k) + 0.05) });
      }
    }
    // Faded painted signs on brick party walls that rise above the neighbour, or on a
    // warehouse's blank alley wall.
    if (kind === "warehouse" || (kind === "brownstone" && r() < 0.4)) {
      for (const s of SIDES) {
        const side = sides[s];
        const wallTop = top - 0.9;
        const blankAlley = kind === "warehouse" && side.kind === "alley" && s !== escapeSide;
        let y0 = side.kind === "shared" ? side.neighborTop + 0.8 : blankAlley ? BAND[1] + 1.0 : Infinity;
        y0 = Math.max(y0, BAND[1] + 0.6);
        if (wallTop - y0 < 3.2) continue;
        if (blankAlley) plan.blankSides.push(s);
        const len = sideLength(upper, s);
        const sw = Math.min(len * 0.7, (wallTop - y0) * 1.4);
        const a0 = (alongX(s) ? upper.minX : upper.minZ) + (len - sw) / 2;
        plan.ghostSigns.push({ side: s, wall: upper[s], a0, a1: a0 + sw, y0, y1: wallTop, cell: Math.floor(r() * 4), plainWall: side.kind === "shared" });
        break;
      }
    }
  }

  // Street fronts: awnings over shop bays (and a marquee on a live-music room).
  if (kind !== "glass") {
    const color = AWNINGS[Math.floor(r() * AWNINGS.length)];
    t.streetSides.forEach((s, i) => {
      const len = sideLength(fp, s);
      const bays = Math.max(1, Math.round(len / BAY_W));
      const bw = len / bays;
      const a = alongX(s) ? fp.minX : fp.minZ;
      const marqueeBay = kind === "music" && i === 0 ? Math.floor(bays / 2) : -1;
      const continuous = r() < 0.35;
      if (marqueeBay >= 0) {
        const a0 = a + bw * marqueeBay - Math.min(0.8, bw * 0.3);
        const a1 = a + bw * (marqueeBay + 1) + Math.min(0.8, bw * 0.3);
        plan.marquees.push({ side: s, wall: fp[s], a0: Math.max(a + 0.2, a0), a1: Math.min(a + len - 0.2, a1), y0: 3.15, y1: 4.0, depth: 1.1 });
      }
      if (kind !== "music" && kind !== "limestone" && kind !== "brownstone" && r() < 0.4) return;
      for (let k = 0; k < bays; k++) {
        if (k === marqueeBay || Math.abs(k - marqueeBay) === 1 && marqueeBay >= 0) continue;
        if (!continuous && r() < 0.25) continue;
        plan.awnings.push({ side: s, wall: fp[s], a0: a + k * bw + (continuous ? 0 : 0.25), a1: a + (k + 1) * bw - (continuous ? 0 : 0.25), yHigh: BAND[0] - 0.15, yLow: OVERHEAD_CLEAR + 0.3, depth: 1.0, color });
      }
    });
  }
  return plan;
}

/**
 * Plans every decorative building: archetype and snapped height first (so party walls
 * know their neighbours' real heights), then the full plan. The collider height follows
 * the planned roof. `extents` are the enterable buildings' footprints.
 */
export function planCity(buildings, extents = []) {
  const counters = { tall: 0, narrow: 0, wide: 0 };
  for (const t of buildings) {
    const c = cycleOf(t);
    t.kind = CYCLES[c][(counters[c] + (t.seed % 3)) % CYCLES[c].length];
    counters[c]++;
    const { top } = massing(t);
    t.topY = top;
    t.box.height = top;
  }
  const others = [...buildings.map((t) => t.box), ...extents];
  for (const t of buildings) t.plan = planBuilding(t, sideKinds(t.box, t.streetSides, others));
  return buildings;
}

/** Every box of a plan that stands on or rises from the building (walls, trims, roof kit). */
export function planSolids(plan) {
  return [plan.ground, plan.band, ...plan.masses, ...plan.trims, ...plan.roofs, ...plan.parapets, ...plan.hvac, ...plan.fins];
}

/** Overhead pieces that may hang past the lot edge, as world boxes (min/max x, y, z). */
export function planOverhangs(plan) {
  const box = (side, wall, a0, a1, y0, y1, depth) => {
    const [ox, oz] = OUT[side];
    const out = wall + (ox || oz) * depth;
    const [lo, hi] = [Math.min(wall, out), Math.max(wall, out)];
    return alongX(side) ? { minX: a0, maxX: a1, minZ: lo, maxZ: hi, minY: y0, maxY: y1, side } : { minX: lo, maxX: hi, minZ: a0, maxZ: a1, minY: y0, maxY: y1, side };
  };
  return [
    ...plan.awnings.map((a) => box(a.side, a.wall, a.a0, a.a1, a.yLow - 0.3, a.yHigh, a.depth)),
    ...plan.marquees.map((m) => box(m.side, m.wall, m.a0, m.a1, m.y0, m.y1, m.depth)),
    ...plan.fireEscapes.map((f) => box(f.side, f.wall, f.a0, f.a1, f.levels[0], f.levels[f.levels.length - 1] + 1.05, f.depth)),
  ];
}

// ---------- Shared texture + material kit (one per world build) ----------
let kit = null;

function std(opts) {
  return new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...opts });
}

/** Lazily builds the shared facade materials; disposeObject() frees them with the world. */
export function getBuildingKit() {
  if (kit) return kit;
  const facade = {};
  const plain = {};
  FACADE_SKINS.forEach((skin, i) => {
    const tex = facadeTextures(skin, 11 + i * 17);
    facade[skin] = std({ map: tex.map, bumpMap: tex.bumpMap, bumpScale: 0.8, roughnessMap: tex.roughnessMap, emissiveMap: tex.emissiveMap, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.4, metalness: 0.02, vertexColors: true });
    plain[skin] = std({ map: tex.wallMap, bumpMap: tex.wallPack, bumpScale: 0.8, roughnessMap: tex.wallPack, metalness: 0.02, vertexColors: true });
  });
  const glassTex = curtainWallTextures({ seed: 3 });
  facade.glass = new THREE.MeshPhysicalMaterial({
    map: glassTex.map,
    bumpMap: glassTex.bumpMap,
    bumpScale: 0.4,
    roughnessMap: glassTex.roughnessMap,
    roughness: 1,
    metalness: 0.6,
    clearcoat: 0.6,
    clearcoatRoughness: 0.1,
    emissiveMap: glassTex.emissiveMap,
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: 0.4,
    vertexColors: true,
  });
  plain.glass = plain.limestone;
  const storeTex = storefrontTextures({ seed: 5 });
  const store = std({ map: storeTex.map, bumpMap: storeTex.bumpMap, bumpScale: 0.6, roughnessMap: storeTex.roughnessMap, emissiveMap: storeTex.emissiveMap, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.8, metalness: 0.05, vertexColors: true });
  const k = {
    facade,
    plain,
    store,
    trim: std({ map: concreteTexture({ repeat: [1, 1], seed: 88 }), color: "#ffffff", roughness: 0.82, vertexColors: true }),
    roof: std({ map: concreteTexture({ repeat: [1, 1], seed: 90 }), color: "#6a5c58", roughness: 0.95 }),
    metal: std({ roughness: 0.5, metalness: 0.7, vertexColors: true }),
    wood: std({ map: woodTexture({ light: "#8a6444", dark: "#3e2a1c", lines: 40, seed: 61, vertical: true, repeat: [3, 1] }), roughness: 0.85 }),
    fabric: std({ roughness: 0.9, side: THREE.DoubleSide, vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    marquee: new THREE.MeshBasicMaterial({ map: marqueeTexture(), toneMapped: false }),
    ghost: std({ map: ghostSignTexture(), transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.95, vertexColors: true }),
  };
  // Window lights follow the sky clock (glow 0 = midday .. 1 = night).
  k.applyGlow = (g) => {
    for (const skin of FACADE_SKINS) facade[skin].emissiveIntensity = 0.03 + 1.3 * g;
    facade.glass.emissiveIntensity = 0.05 + 1.15 * g;
    store.emissiveIntensity = 0.35 + 0.95 * g;
    k.glow.color.setScalar(0.45 + 1.35 * g);
    k.marquee.color.setScalar(0.75 + 0.85 * g);
  };
  k.applyGlow(0.5);
  kit = k;
  return k;
}

/** Frees every kit material and texture (including any no mesh ended up using) and forgets it. */
export function resetBuildingKit() {
  if (!kit) return;
  const mats = new Set([...Object.values(kit.facade), ...Object.values(kit.plain), ...Object.values(kit).filter((v) => v?.isMaterial)]);
  for (const m of mats) {
    for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
    m.dispose();
  }
  kit = null;
}

// ---------- Merged geometry buckets ----------
const tmpColor = new THREE.Color();

class Bucket {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
    this.idx = [];
  }

  quad(v, n, uv, color) {
    const base = this.pos.length / 3;
    for (let i = 0; i < 4; i++) {
      this.pos.push(v[i][0], v[i][1], v[i][2]);
      this.nor.push(n[0], n[1], n[2]);
      this.uv.push(uv[i][0], uv[i][1]);
      this.col.push(color.r, color.g, color.b);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  geometry(geo, matrix, color) {
    const g = geo;
    const p = g.attributes.position;
    const nAttr = g.attributes.normal;
    const uvAttr = g.attributes.uv;
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    const v = new THREE.Vector3();
    const base = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nAttr, i).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
      this.uv.push(uvAttr ? uvAttr.getX(i) : 0, uvAttr ? uvAttr.getY(i) : 0);
      this.col.push(color.r, color.g, color.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
  }

  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    geo.computeBoundingSphere();
    return geo;
  }
}

// Box faces: corners bottom-left, bottom-right, top-right, top-left seen from outside;
// `a` is the along-wall coordinate of each corner (left to right).
const FACES = {
  maxX: (b) => ({ n: [1, 0, 0], v: [[b.maxX, b.minY, b.maxZ], [b.maxX, b.minY, b.minZ], [b.maxX, b.maxY, b.minZ], [b.maxX, b.maxY, b.maxZ]], a: [-b.maxZ, -b.minZ] }),
  minX: (b) => ({ n: [-1, 0, 0], v: [[b.minX, b.minY, b.minZ], [b.minX, b.minY, b.maxZ], [b.minX, b.maxY, b.maxZ], [b.minX, b.maxY, b.minZ]], a: [b.minZ, b.maxZ] }),
  maxZ: (b) => ({ n: [0, 0, 1], v: [[b.minX, b.minY, b.maxZ], [b.maxX, b.minY, b.maxZ], [b.maxX, b.maxY, b.maxZ], [b.minX, b.maxY, b.maxZ]], a: [b.minX, b.maxX] }),
  minZ: (b) => ({ n: [0, 0, -1], v: [[b.maxX, b.minY, b.minZ], [b.minX, b.minY, b.minZ], [b.minX, b.maxY, b.minZ], [b.maxX, b.maxY, b.minZ]], a: [-b.maxX, -b.minX] }),
  top: (b) => ({ n: [0, 1, 0], v: [[b.minX, b.maxY, b.maxZ], [b.maxX, b.maxY, b.maxZ], [b.maxX, b.maxY, b.minZ], [b.minX, b.maxY, b.minZ]] }),
  bottom: (b) => ({ n: [0, -1, 0], v: [[b.minX, b.minY, b.minZ], [b.maxX, b.minY, b.minZ], [b.maxX, b.minY, b.maxZ], [b.minX, b.minY, b.maxZ]] }),
};

// UV mappings. "fit": whole window bays across the wall and floors from `base`;
// "store": whole shop bays, one storey tall; "world": plain world-scale tiling.
function faceUV(face, b, map) {
  if (!face.a) {
    const s = map.top ?? 6;
    return face.v.map(([x, , z]) => [x / s, -z / s]);
  }
  const [a0, a1] = face.a;
  const len = a1 - a0;
  const [y0, y1] = [b.minY, b.maxY];
  if (map.kind === "world") {
    const su = map.su ?? 4;
    const sv = map.sv ?? 4;
    return [[a0 / su, y0 / sv], [a1 / su, y0 / sv], [a1 / su, y1 / sv], [a0 / su, y1 / sv]];
  }
  if (map.kind === "unit") return [[0, 0], [1, 0], [1, 1], [0, 1]];
  const bays = Math.max(1, Math.round(len / map.bay));
  const u0 = map.u ?? 0;
  const u1 = u0 + bays / FACADE_COLS;
  if (map.kind === "store") {
    const v0 = y0 / map.height;
    const v1 = y1 / map.height;
    return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  }
  const span = map.floor * FACADE_ROWS;
  const v0 = (y0 - map.base) / span + (map.v ?? 0);
  const v1 = (y1 - map.base) / span + (map.v ?? 0);
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
}

/** Collects merged geometry per material; `mesh()` turns it into one group. */
export class Buckets {
  constructor(materials) {
    this.materials = materials;
    this.list = new Map();
  }

  bucket(mat) {
    if (!this.list.has(mat)) this.list.set(mat, new Bucket());
    return this.list.get(mat);
  }

  /** Box with per-face material + mapping: faces[key] = { mat, map } (missing = skipped). */
  box(b, faces, color = "#ffffff") {
    tmpColor.set(color);
    for (const key of Object.keys(faces)) {
      const spec = faces[key];
      if (!spec) continue;
      const face = FACES[key](b);
      this.bucket(spec.mat).quad(face.v, face.n, faceUV(face, b, spec.map ?? { kind: "world" }), tmpColor);
    }
  }

  /** Same material + mapping on every face (bottom optional). */
  solid(b, mat, color = "#ffffff", map = { kind: "world" }, bottom = false) {
    const f = { mat, map };
    this.box(b, { maxX: f, minX: f, maxZ: f, minZ: f, top: f, bottom: bottom ? f : null }, color);
  }

  quad(mat, v, n, uv, color = "#ffffff") {
    this.bucket(mat).quad(v, n, uv, tmpColor.set(color));
  }

  geometry(mat, geo, matrix, color = "#ffffff") {
    this.bucket(mat).geometry(geo, matrix, tmpColor.set(color));
  }

  group(name, { cast = true } = {}) {
    const grp = new THREE.Group();
    grp.name = name;
    for (const [mat, b] of this.list) {
      if (!b.idx.length) continue;
      const m = new THREE.Mesh(b.build(), mat);
      const unlit = mat.isMeshBasicMaterial || mat.transparent;
      m.castShadow = cast && !unlit;
      m.receiveShadow = !unlit;
      m.raycast = () => null;
      grp.add(m);
    }
    return grp;
  }
}

// ---------- Plan -> meshes ----------
const unitBox = () => new THREE.BoxGeometry(1, 1, 1);
const mat4 = new THREE.Matrix4();
const scaleM = new THREE.Matrix4();

// Thin box from `start` to `end` (along local x), `width` along `side`, `thick` across both.
function strut(B, mat, geo, start, end, sideAxis, width, thick, color) {
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = dir.length();
  dir.normalize();
  const z = sideAxis.clone().normalize();
  const y = new THREE.Vector3().crossVectors(z, dir).normalize();
  mat4.makeBasis(dir, y, z);
  mat4.setPosition(new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5));
  scaleM.makeScale(len, thick, width);
  B.geometry(mat, geo, mat4.clone().multiply(scaleM), color);
}

function emitPlan(B, K, plan, seed) {
  const r = rng(seed + 2);
  const tint = plan.tint;
  const trimTint = plan.trimTint;
  const facadeFace = (m) => {
    const glass = m.skin === "glass";
    return {
      mat: K.facade[m.skin],
      map: { kind: "fit", bay: glass ? GLASS_BAY : BAY_W, floor: glass ? GLASS_FLOOR : FLOOR_H, base: m.base, u: Math.floor(r() * FACADE_COLS) / FACADE_COLS, v: Math.floor(r() * FACADE_ROWS) / FACADE_ROWS },
    };
  };
  const plainFace = (skin) => ({ mat: K.plain[skin], map: { kind: "world", su: BAY_W * FACADE_COLS, sv: FLOOR_H * FACADE_ROWS } });
  const g = plan.ground;
  const gf = {};
  for (const s of SIDES) {
    gf[s] = plan.sides[s].kind === "street" ? { mat: K.store, map: { kind: "store", bay: BAY_W, height: BAND[0], u: Math.floor(r() * FACADE_COLS) / FACADE_COLS } } : plainFace(g.skin);
  }
  B.box(g, gf, tint);
  B.solid(plan.band, K.trim, trimTint);
  const fp = plan.band;
  for (const m of plan.masses) {
    const f = { top: { mat: K.roof, map: { kind: "world" } } };
    for (const s of SIDES) {
      const flush = Math.abs(m[s] - fp[s]) < 1e-6;
      const blank = (flush && plan.sides[s].kind === "shared") || plan.blankSides.includes(s);
      f[s] = blank ? plainFace(m.skin === "glass" ? "limestone" : m.skin) : facadeFace(m);
    }
    B.box(m, f, tint);
  }
  for (const t of plan.trims) B.solid(t, K.trim, trimTint, { kind: "world", su: 3, sv: 3 }, true);
  for (const t of plan.roofs) B.solid(t, K.roof, "#ffffff");
  for (const t of plan.parapets) B.solid(t, K.trim, trimTint, { kind: "world", su: 3, sv: 3 });
  for (const t of plan.hvac) B.solid(t, K.metal, r() < 0.5 ? "#8a8684" : "#a29c96");
  for (const t of plan.fins) B.solid(t, K.metal, "#3a3438");
  for (const t of plan.glows) B.solid(t, K.glow, t.color);
}

function emitDetails(B, K, plans, T) {
  for (const plan of plans) {
    // Water tanks: wooden barrel, conical cap, steel legs and deck.
    for (const w of plan.waterTowers) {
      const y = w.y + w.legs;
      mat4.makeScale(w.r, 2.8, w.r).setPosition(w.x, y + 1.4, w.z);
      B.geometry(K.wood, T.barrel, mat4);
      mat4.makeScale(w.r * 1.12, 1.2, w.r * 1.12).setPosition(w.x, y + 2.8 + 0.6, w.z);
      B.geometry(K.metal, T.cone, mat4, "#4a3c36");
      for (const hb of [0.5, 2.1]) {
        mat4.makeScale(w.r * 1.02, 0.08, w.r * 1.02).setPosition(w.x, y + hb, w.z);
        B.geometry(K.metal, T.barrel, mat4, "#2a2426");
      }
      B.solid({ minX: w.x - w.r - 0.2, maxX: w.x + w.r + 0.2, minZ: w.z - w.r - 0.2, maxZ: w.z + w.r + 0.2, minY: y - 0.15, maxY: y }, K.metal, "#2e2a2a", undefined, true);
      const lo = w.r * 0.7;
      for (const [dx, dz] of [[-lo, -lo], [lo, -lo], [-lo, lo], [lo, lo]]) {
        B.solid({ minX: w.x + dx - 0.09, maxX: w.x + dx + 0.09, minZ: w.z + dz - 0.09, maxZ: w.z + dz + 0.09, minY: w.y, maxY: y - 0.15 }, K.metal, "#2e2a2a");
      }
      strut(B, K.metal, T.box, new THREE.Vector3(w.x - lo, w.y + 0.3, w.z - lo), new THREE.Vector3(w.x + lo, y - 0.4, w.z - lo), new THREE.Vector3(0, 0, 1), 0.05, 0.05, "#2e2a2a");
      strut(B, K.metal, T.box, new THREE.Vector3(w.x - lo, w.y + 0.3, w.z + lo), new THREE.Vector3(w.x - lo, y - 0.4, w.z - lo), new THREE.Vector3(1, 0, 0), 0.05, 0.05, "#2e2a2a");
    }
    for (const s of plan.spires) {
      mat4.makeScale(s.r, s.h, s.r).setPosition(s.x, s.y + s.h / 2, s.z);
      B.geometry(K.trim, T.spire, mat4, plan.trimTint);
    }
    for (const a of plan.antennas) {
      mat4.makeScale(0.14, a.h, 0.14).setPosition(a.x, a.y + a.h / 2, a.z);
      B.geometry(K.metal, T.mast, mat4, "#cfc6bc");
      B.solid({ minX: a.x - 0.18, maxX: a.x + 0.18, minZ: a.z - 0.18, maxZ: a.z + 0.18, minY: a.y + a.h, maxY: a.y + a.h + 0.36 }, K.glow, "#d9614a");
    }
    // Awnings: a sloped canvas sheet with a short valance, above head height.
    for (const aw of plan.awnings) {
      const [ox, oz] = OUT[aw.side];
      const along = alongX(aw.side) ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      const at = (a, out, y) => (alongX(aw.side) ? new THREE.Vector3(a, y, aw.wall + oz * out) : new THREE.Vector3(aw.wall + ox * out, y, a));
      const mid = (aw.a0 + aw.a1) / 2;
      strut(B, K.fabric, T.box, at(mid, 0.02, aw.yHigh), at(mid, aw.depth, aw.yLow), along, aw.a1 - aw.a0, 0.05, aw.color);
      const v0 = at(aw.a0, aw.depth, aw.yLow - 0.3);
      const v1 = at(aw.a1, aw.depth, aw.yLow);
      B.solid({ minX: Math.min(v0.x, v1.x) - (alongX(aw.side) ? 0 : 0.02), maxX: Math.max(v0.x, v1.x) + (alongX(aw.side) ? 0 : 0.02), minZ: Math.min(v0.z, v1.z) - (alongX(aw.side) ? 0.02 : 0), maxZ: Math.max(v0.z, v1.z) + (alongX(aw.side) ? 0.02 : 0), minY: aw.yLow - 0.3, maxY: aw.yLow }, K.fabric, aw.color);
    }
    for (const m of plan.marquees) {
      const [ox, oz] = OUT[m.side];
      const out = m.wall + (ox || oz) * m.depth;
      const [lo, hi] = [Math.min(m.wall, out), Math.max(m.wall, out)];
      const b = alongX(m.side) ? { minX: m.a0, maxX: m.a1, minZ: lo, maxZ: hi, minY: m.y0, maxY: m.y1 } : { minX: lo, maxX: hi, minZ: m.a0, maxZ: m.a1, minY: m.y0, maxY: m.y1 };
      const f = { mat: K.marquee, map: { kind: "unit" } };
      B.box(b, { maxX: f, minX: f, maxZ: f, minZ: f, bottom: { mat: K.glow, map: { kind: "unit" } }, top: { mat: K.metal, map: { kind: "world" } } }, "#ffffff");
    }
    // Fire escapes: iron landings, rails, balusters and stairs between floors.
    for (const fe of plan.fireEscapes) {
      const [ox, oz] = OUT[fe.side];
      const ax = alongX(fe.side);
      const P = (a, out, y) => (ax ? new THREE.Vector3(a, y, fe.wall + oz * out) : new THREE.Vector3(fe.wall + ox * out, y, a));
      const iron = "#262022";
      const slab = (a0, a1, o0, o1, y0, y1) => {
        const p0 = P(a0, o0, y0);
        const p1 = P(a1, o1, y1);
        B.solid({ minX: Math.min(p0.x, p1.x), maxX: Math.max(p0.x, p1.x), minZ: Math.min(p0.z, p1.z), maxZ: Math.max(p0.z, p1.z), minY: y0, maxY: y1 }, K.metal, iron, undefined, true);
      };
      fe.levels.forEach((y, k) => {
        slab(fe.a0, fe.a1, 0, fe.depth, y, y + 0.07);
        slab(fe.a0, fe.a1, fe.depth - 0.05, fe.depth, y + 0.95, y + 1.0);
        slab(fe.a0, fe.a0 + 0.05, 0, fe.depth, y + 0.95, y + 1.0);
        slab(fe.a1 - 0.05, fe.a1, 0, fe.depth, y + 0.95, y + 1.0);
        for (let a = fe.a0; a <= fe.a1 + 1e-6; a += 0.45) slab(Math.min(a, fe.a1 - 0.03), Math.min(a, fe.a1 - 0.03) + 0.03, fe.depth - 0.04, fe.depth - 0.01, y + 0.07, y + 0.95);
        const next = fe.levels[k + 1];
        if (next !== undefined) {
          const flip = k % 2 === 0;
          const s0 = P(flip ? fe.a0 + 0.4 : fe.a1 - 0.4, fe.depth * 0.5, y + 0.07);
          const s1 = P(flip ? fe.a1 - 1.0 : fe.a0 + 1.0, fe.depth * 0.5, next);
          strut(B, K.metal, T.box, s0, s1, new THREE.Vector3(ox, 0, oz), 0.55, 0.06, iron);
        }
      });
      // Drop ladder folded up under the lowest landing.
      const y = fe.levels[0];
      slab(fe.a1 - 0.7, fe.a1 - 0.66, fe.depth - 0.3, fe.depth - 0.25, y - 1.2 > OVERHEAD_CLEAR ? y - 1.2 : OVERHEAD_CLEAR + 0.05, y);
      slab(fe.a1 - 0.2, fe.a1 - 0.16, fe.depth - 0.3, fe.depth - 0.25, y - 1.2 > OVERHEAD_CLEAR ? y - 1.2 : OVERHEAD_CLEAR + 0.05, y);
    }
    // Ghost signs: worn paint decals a hair off the brick.
    for (const gs of plan.ghostSigns) {
      const [ox, oz] = OUT[gs.side];
      const off = gs.wall + (ox || oz) * 0.03;
      const cell = gs.cell;
      const u0 = (cell % 2) / 2;
      const v0 = 1 - (Math.floor(cell / 2) + 1) / 2;
      const uv = [[u0, v0], [u0 + 0.5, v0], [u0 + 0.5, v0 + 0.5], [u0, v0 + 0.5]];
      let v;
      if (gs.side === "maxX") v = [[off, gs.y0, gs.a1], [off, gs.y0, gs.a0], [off, gs.y1, gs.a0], [off, gs.y1, gs.a1]];
      else if (gs.side === "minX") v = [[off, gs.y0, gs.a0], [off, gs.y0, gs.a1], [off, gs.y1, gs.a1], [off, gs.y1, gs.a0]];
      else if (gs.side === "maxZ") v = [[gs.a0, gs.y0, off], [gs.a1, gs.y0, off], [gs.a1, gs.y1, off], [gs.a0, gs.y1, off]];
      else v = [[gs.a1, gs.y0, off], [gs.a0, gs.y0, off], [gs.a0, gs.y1, off], [gs.a1, gs.y1, off]];
      B.quad(K.ghost, v, [ox, 0, oz], uv, "#ffffff");
    }
  }
}

function templates() {
  return {
    box: unitBox(),
    barrel: new THREE.CylinderGeometry(1, 1, 1, 16, 1, false),
    cone: new THREE.ConeGeometry(1, 1, 16, 1),
    spire: new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4),
    mast: new THREE.CylinderGeometry(0.3, 1, 1, 6),
  };
}

/**
 * Meshes for every planned block building (t.plan from planCity), merged per material.
 * Registers the window-light callback on `glow`.
 */
export function buildCityBuildings(buildings, glow) {
  const K = getBuildingKit();
  glow.push((g) => K.applyGlow(g));
  const B = new Buckets(K);
  const T = templates();
  for (const t of buildings) emitPlan(B, K, t.plan, t.seed);
  emitDetails(B, K, buildings.map((t) => t.plan), T);
  for (const geo of Object.values(T)) geo.dispose();
  return B.group("city-buildings");
}
