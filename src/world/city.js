import * as THREE from "three";
import { palette, turntable, builtSpaces, stages, stageBand } from "../config.js";
import { computeStageLevels, equalPower, stageProximity } from "../mix.js";
import { siteBox, siteToLocal } from "../sites.js";
import { asphaltTexture, concreteTexture, vinylTexture, woodTexture, glassFacadeTextures, rng } from "./textures.js";
import {
  getInstrumentMaterials,
  resetInstrumentMaterials,
  buildLaneGuitarRack,
  buildPBassStyleBass,
  buildDrumKit,
  buildElectricPiano,
  buildComboAmp,
  buildHeadAndCab,
} from "./instruments.js";
import { buildSpaces, spaceColliders, spaceGround } from "./spaces.js";
import { buildShell, shellColliders, SPACE_INTERIORS, SPACE_EXTENTS, SPACE_CEILINGS } from "./shells.js";
import {
  ROAD_HALF,
  WALK,
  CITY_EDGE,
  GROUND_RADIUS,
  STREETS,
  BLOCKS,
  PARKS,
  CENTRAL_SQUARE,
  RECORD_RING,
  streetRect,
  sidewalkRuns,
  laneDashes,
  crosswalks,
  lampSpots,
  streetFurniture,
  furnitureColliders,
  blockBuildings,
  districtGround,
  districtColliders,
  PERIMETER_BLOCKS,
  distantCameraBoxes,
} from "./cityLayout.js";
import { buildDistrict, buildDistantSkyline, buildLamps, buildStreetProps } from "./districts.js";
import { buildCitySky } from "./timeOfDay.js";

export const VINYL_RADIUS = 15;
export const VINYL_TOP = 0.65;
const RING = RECORD_RING;

// Four instrument stages around the record (5174 layout), axis aligned.
export const STAGES = stages.map((st) => {
  const [x, z] = st.position;
  const [w, d] = st.size;
  return { ...st, box: { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 } };
});

/** The only solid box on the record plaza: the tonearm pedestal. */

// Tight axis-aligned collider boxes for a piece of stage gear (long angled gear uses segments so players can walk right up to it).
function rotatedGearBoxes(st, { kind, x, z, rot = 0, w, d, h, segments = 1 }) {
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const c = Math.abs(cosR);
  const s = Math.abs(sinR);
  const segW = w / segments;
  const hx = (segW * c + d * s) * 0.5;
  const hz = (segW * s + d * c) * 0.5;
  const out = [];
  for (let i = 0; i < segments; i++) {
    const localOff = -w * 0.5 + segW * (i + 0.5);
    const wx = st.position[0] + x + localOff * cosR;
    const wz = st.position[1] + z - localOff * sinR;
    out.push({
      minX: wx - hx,
      maxX: wx + hx,
      minZ: wz - hz,
      maxZ: wz + hz,
      height: stageBand.height + h,
      stageId: st.id,
      kind,
    });
  }
  return out;
}

const GUITAR_TO_RECORD = Math.atan2(-26, -20); // guitar stage [26, 20] -> record (0, 0)
const BASS_TO_RECORD = Math.atan2(-26, 22);   // bass stage [26, -22] -> record (0, 0)

/** Declarative placement & footprints for every instrument, stand and amp on the four stages. */
export const STAGE_GEAR = {
  guitar: [
    { kind: "guitar-rack", x: 2.6, z: 2.0, rot: GUITAR_TO_RECORD, w: 10.4, d: 2.5, h: 8.2, segments: 3, build: () => buildLaneGuitarRack(7.0) },
    { kind: "amp-head-cab", x: 7.6, z: -2.8, rot: GUITAR_TO_RECORD + 0.15, w: 2.4, d: 1.5, h: 5.4, build: () => buildHeadAndCab(6.2) },
    { kind: "amp-combo", x: 7.6, z: 5.2, rot: GUITAR_TO_RECORD, w: 2.2, d: 1.4, h: 3.4, build: () => buildComboAmp(6.4) },
    { kind: "amp-head-cab", x: -3.6, z: 5.4, rot: GUITAR_TO_RECORD - 0.18, w: 2.5, d: 1.5, h: 5.8, build: () => buildHeadAndCab(6.8) },
  ],
  drums: [
    { kind: "drum-kit", x: -2.4, z: 3.6, rot: 0.2, w: 8.2, d: 3.8, h: 6.5, segments: 2, build: () => buildDrumKit() },
  ],
  keys: [
    { kind: "electric-piano", x: -2.0, z: -3.2, rot: 0.42, w: 9.2, d: 3.4, h: 5.6, segments: 3, build: () => buildElectricPiano(1.75) },
    { kind: "amp-combo", x: 5.8, z: -4.2, rot: 0.18, w: 2.2, d: 1.4, h: 3.1, build: () => buildComboAmp(5.6) },
    { kind: "amp-head-cab", x: -6.8, z: -4.8, rot: 0.62, w: 2.7, d: 1.6, h: 5.5, build: () => buildHeadAndCab(6.4) },
  ],
  bass: [
    { kind: "bass-stand", x: 3.0, z: -2.6, rot: BASS_TO_RECORD, w: 2.6, d: 2.8, h: 9.8, build: () => buildPBassStyleBass(7.4, { mount: "hercules" }) },
    { kind: "amp-head-cab", x: -4.0, z: -5.2, rot: BASS_TO_RECORD + 0.18, w: 3.0, d: 1.8, h: 6.4, build: () => buildHeadAndCab(7.4) },
    { kind: "amp-head-cab", x: 6.6, z: -4.4, rot: BASS_TO_RECORD - 0.14, w: 3.0, d: 1.8, h: 6.4, build: () => buildHeadAndCab(7.4) },
  ],
};

/** Solid colliders for every stage instrument, stand and amp (player collision only). */
export const stageGearColliders = STAGES.flatMap((st) =>
  (STAGE_GEAR[st.id] ?? []).flatMap((item) => rotatedGearBoxes(st, item)),
);

/**
 * Active-stage glow levels (0 on every inactive stage or while inside a space).
 * Tracks the audio boost curve from mix.js, with a gentle pulse that stops under reduced motion.
 */
export function computeStageGlow({ x, z, stages: list = stages, band = stageBand, place = null, time = 0, reducedMotion = false }) {
  const out = {};
  for (const st of list) out[st.id] = 0;
  if (place) return out;
  const { activeStage } = computeStageLevels(x, z, list, band);
  if (!activeStage) return out;
  const st = list.find((s) => s.id === activeStage);
  if (!st) return out;
  const boost = equalPower(stageProximity(x, z, st, band)).fadeIn;
  const pulse = reducedMotion ? 1 : 1 + 0.08 * Math.sin(time * 2.4);
  out[st.id] = Math.max(0, boost * pulse);
  return out;
}

export const TONEARM_BOX = (() => {
  const [bx, bz] = turntable.tonearmBase;
  return { minX: bx - 1.3, maxX: bx + 1.3, minZ: bz - 1.3, maxZ: bz + 1.3, height: 2.1 };
})();

// ---------- Spaces placed in their buildings (world coordinates) ----------
export const SPACE_SITES = Object.fromEntries(builtSpaces.map((s) => [s.slug, s.site]));

const isOutdoor = (s) => Boolean(s.outdoor) || !SPACE_INTERIORS[s.slug];

/** World-space roof-hide zone of each space (its building interior); null for outdoor spaces. */
export const spaceInteriors = Object.fromEntries(builtSpaces.map((s) => [s.slug, isOutdoor(s) ? null : siteBox(s.site, SPACE_INTERIORS[s.slug])]));

/** Roof height (y) of each space's building; null for outdoor spaces (open sky). */
export const spaceCeilings = Object.fromEntries(builtSpaces.map((s) => [s.slug, isOutdoor(s) ? null : SPACE_CEILINGS[s.slug] ?? null]));

/** World-space footprint boxes of each building (walls, stoops, awnings, train tunnels). */
export const spaceExtents = Object.fromEntries(builtSpaces.map((s) => [s.slug, (SPACE_EXTENTS[s.slug] ?? [s.design.bounds]).map((b) => siteBox(s.site, b))]));
const allExtents = Object.values(spaceExtents).flat();

export function spaceLocal(slug, x, z) {
  return siteToLocal(SPACE_SITES[slug], x, z);
}

const placedColliders = builtSpaces.flatMap((s) => [...(spaceColliders[s.slug] ?? []), ...(shellColliders[s.slug] ?? [])].map((b) => siteBox(s.site, b)));
const groundSpaces = builtSpaces.filter((s) => spaceGround[s.slug]);

function insideBox(b, x, z) {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

// `fromY` (the player's current ground height) only matters under the elevated deck.
export function groundHeightAt(x, z, fromY = Infinity) {
  if (Math.hypot(x, z) < VINYL_RADIUS) return VINYL_TOP;
  for (const s of groundSpaces) {
    const [lx, lz] = siteToLocal(s.site, x, z);
    const g = spaceGround[s.slug](lx, lz, fromY);
    if (g !== null) return g;
  }
  for (const st of STAGES) if (insideBox(st.box, x, z)) return stageBand.height;
  return districtGround(x, z) ?? 0;
}

// ---------- Buildings on the blocks and street furniture (pure numbers, computed once) ----------
const grow = (b, m) => ({ minX: b.minX - m, maxX: b.maxX + m, minZ: b.minZ - m, maxZ: b.maxZ + m });

/** Decorative low buildings and skyscrapers on the blocks, an alley's width clear of every space building. */
export const cityBuildings = blockBuildings(allExtents);

// Street furniture stays off doorways, building fronts and the stages; trees and benches
// also stay out of the central square so the stages and record stay open.
const doorways = builtSpaces.map((s) => grow({ minX: s.entrance[0], maxX: s.entrance[0], minZ: s.entrance[1], maxZ: s.entrance[1] }, 4));
const furnitureAvoid = [...doorways, ...allExtents.map((b) => grow(b, 1)), ...STAGES.map((st) => grow(st.box, 2))];
/** Street trees [x, z, scale], benches [x, z, rotY] and lamps along the sidewalks. */
export const streetProps = streetFurniture(furnitureAvoid, [CENTRAL_SQUARE]);
export const streetPropColliders = furnitureColliders(streetProps);

// The closed ring of perimeter blocks just outside the ring road: the walkable city ends
// at their walls, never at an invisible line in open space.
function layoutPerimeterTowers() {
  return PERIMETER_BLOCKS.map((p) => ({
    x: p.x,
    z: p.z,
    w: p.w,
    d: p.d,
    h: p.h,
    rotY: 0,
    style: p.style,
    setback: null,
    topY: p.h,
    extras: { penthouse: p.penthouse, antenna: 0, crown: p.crown, crownColor: p.crownColor, gap: false },
    perimeter: p.face,
    box: { minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minZ: p.z - p.d / 2, maxZ: p.z + p.d / 2, height: p.h },
  }));
}

const perimeterTowers = layoutPerimeterTowers();
const towers = [...cityBuildings, ...perimeterTowers];

const baseAABBs = [...towers.map((t) => t.box), ...placedColliders, ...districtColliders, ...streetPropColliders, TONEARM_BOX];

/** Every solid footprint in the city for player slide collision (includes stage gear and stands). */
export const buildingAABBs = [...baseAABBs, ...stageGearColliders];

/** Camera clamping keeps small stage gear colliders separate so props do not snap the camera. */
export const cameraAABBs = [...baseAABBs, ...distantCameraBoxes];

export { CITY_EDGE };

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

function glowRing(radius, color, tube, opacity) {
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 128), mat);
  m.rotation.x = Math.PI / 2;
  return m;
}

// The city sky (time-of-day dome + 2022-style stars around the camera) lives in
// timeOfDay.js. This older origin-centred star field is still used by the hidden and
// origin realms.
// Crisp star field that only lives in the darkened upper sky (dir.y > 0.25).
export function buildStarField({ count = 2600, radius = 560, minY = 0.25, seed = 2022, color = "#fff4e6" } = {}) {
  const r = rng(seed);
  const pos = [];
  const size = [];
  while (pos.length / 3 < count) {
    const y = minY + r() * (1 - minY);
    const theta = r() * Math.PI * 2;
    const ring = Math.sqrt(1 - y * y);
    pos.push(Math.cos(theta) * ring * radius, y * radius, Math.sin(theta) * ring * radius);
    size.push(r() < 0.06 ? 2.6 + r() * 1.2 : 1.1 + r() * 1.1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("size", new THREE.Float32BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: { uColor: { value: new THREE.Color(color) }, uMinY: { value: minY }, uPixelRatio: { value: Math.min(2, window.devicePixelRatio || 1) } },
    vertexShader: `
      attribute float size;
      uniform float uMinY;
      uniform float uPixelRatio;
      varying float vFade;
      void main() {
        vFade = smoothstep(uMinY, uMinY + 0.16, normalize(position).y);
        gl_PointSize = size * uPixelRatio;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vFade;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.15, d) * vFade;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.renderOrder = -1;
  points.frustumCulled = false;
  return points;
}

// ---------- Wet streets, sidewalks, crosswalks, amber streetlamps ----------
function buildStreets(glow) {
  const grp = new THREE.Group();
  // One round ground disc, far larger than anything the camera can reach: its rim is
  // deep inside full fog, so no edge ever shows against the sky.
  const asphalt = asphaltTexture();
  const tile = 920 / 26;
  asphalt.repeat.set((GROUND_RADIUS * 2) / tile, (GROUND_RADIUS * 2) / tile);
  const groundMat = new THREE.MeshStandardMaterial({ map: asphalt, color: "#8a7a80", roughness: 0.42, metalness: 0.25 });
  const ground = addMesh(grp, new THREE.CircleGeometry(GROUND_RADIUS, 96), groundMat, [0, 0, 0], [-Math.PI / 2, 0, 0], false);
  ground.name = "city-ground";

  const roadMat = new THREE.MeshStandardMaterial({ color: "#2a2228", roughness: 0.16, metalness: 0.55 });
  const walkTex = concreteTexture({ repeat: [1, 12] });
  const walkMat = new THREE.MeshStandardMaterial({ map: walkTex, color: "#b09a92", roughness: 0.5, metalness: 0.1 });
  const curbMat = new THREE.MeshStandardMaterial({ color: "#cdbcb0", roughness: 0.55 });
  const pavingMat = new THREE.MeshStandardMaterial({ map: concreteTexture({ repeat: [6, 6], seed: 31 }), color: "#a8928a", roughness: 0.45 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: "#e9dcc6", roughness: 0.5, emissive: new THREE.Color("#3a2c20") });

  // Central square paving under the stages, then block paving on every block that is not a park.
  const squareMat = new THREE.MeshStandardMaterial({ map: concreteTexture({ repeat: [16, 16], seed: 33 }), color: "#9e8a82", roughness: 0.42, metalness: 0.08 });
  const sq = CENTRAL_SQUARE;
  addMesh(grp, new THREE.PlaneGeometry(sq.maxX - sq.minX, sq.maxZ - sq.minZ), squareMat, [(sq.minX + sq.maxX) / 2, 0.01, (sq.minZ + sq.maxZ) / 2], [-Math.PI / 2, 0, 0], false);
  const lotMat = new THREE.MeshStandardMaterial({ map: concreteTexture({ repeat: [5, 5], seed: 35 }), color: "#857470", roughness: 0.6 });
  for (const b of BLOCKS) {
    if (PARKS.some((p) => p.minX === b.minX && p.minZ === b.minZ && p.maxX === b.maxX && p.maxZ === b.maxZ)) continue;
    addMesh(grp, new THREE.PlaneGeometry(b.maxX - b.minX, b.maxZ - b.minZ), lotMat, [(b.minX + b.maxX) / 2, 0.01, (b.minZ + b.maxZ) / 2], [-Math.PI / 2, 0, 0], false);
  }

  // Plaza paving + ring road around the vinyl
  addMesh(grp, new THREE.RingGeometry(VINYL_RADIUS - 0.2, RING[0], 96), pavingMat, [0, 0.02, 0], [-Math.PI / 2, 0, 0], false);
  addMesh(grp, new THREE.RingGeometry(RING[0], RING[1], 96), roadMat, [0, 0.015, 0], [-Math.PI / 2, 0, 0], false);
  addMesh(grp, new THREE.RingGeometry(RING[1], RING[1] + 1.6, 96), pavingMat, [0, 0.03, 0], [-Math.PI / 2, 0, 0], false);

  // Roads: the four avenues run out from the record ring through the square; the street
  // grid between the blocks ends at the ring road, just inside the perimeter blocks.
  for (const s of STREETS) {
    const b = streetRect(s);
    const y = s.id.startsWith("ring") ? 0.014 : 0.016;
    addMesh(grp, new THREE.PlaneGeometry(b.maxX - b.minX, b.maxZ - b.minZ), roadMat, [(b.minX + b.maxX) / 2, y, (b.minZ + b.maxZ) / 2], [-Math.PI / 2, 0, 0], false);
  }

  const dummy = new THREE.Object3D();
  const instanced = (geo, mat, items, place) => {
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    inst.receiveShadow = true;
    items.forEach((it, i) => {
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      place(it);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    grp.add(inst);
    return inst;
  };

  // Raised sidewalks with a pale curb along the road edge, gaps at every junction.
  const runs = sidewalkRuns();
  const placeRun = (lateral, axis, a, b, y) => {
    const mid = (a + b) / 2;
    if (axis === "x") {
      dummy.position.set(mid, y, lateral);
    } else {
      dummy.position.set(lateral, y, mid);
      dummy.rotation.y = Math.PI / 2;
    }
    dummy.scale.x = b - a;
  };
  instanced(new THREE.BoxGeometry(1, 0.12, WALK), walkMat, runs, ({ axis, along: [a, b], lateral }) => placeRun(lateral, axis, a, b, 0.06));
  instanced(new THREE.BoxGeometry(1, 0.16, 0.22), curbMat, runs, ({ axis, along: [a, b], at, side }) => placeRun(at + side * (ROAD_HALF + 0.11), axis, a, b, 0.08));

  // Centre dashes, zebra crossings on every arm of every junction, and where the avenues meet the record ring.
  instanced(new THREE.PlaneGeometry(2, 0.14), stripeMat, laneDashes(), ([x, z, axis]) => {
    dummy.position.set(x, 0.025, z);
    dummy.rotation.set(-Math.PI / 2, 0, axis === "x" ? 0 : Math.PI / 2);
  });
  const zebra = crosswalks();
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let i = -3; i <= 3; i++) {
      const along = RING[1] + 2.2;
      zebra.push(dx ? [dx * along, i * 1.1, "x"] : [i * 1.1, dz * along, "z"]);
    }
  }
  instanced(new THREE.PlaneGeometry(2.6, 0.55), stripeMat, zebra, ([x, z, axis]) => {
    dummy.position.set(x, 0.026, z);
    dummy.rotation.set(-Math.PI / 2, 0, axis === "x" ? 0 : Math.PI / 2);
  });

  grp.add(buildLamps(lampSpots(furnitureAvoid), glow));
  grp.add(buildStreetProps(streetProps));

  // Rain puddles: glossy mirror-like patches on the avenues
  const puddleMat = new THREE.MeshStandardMaterial({ color: "#1a1418", roughness: 0.03, metalness: 0.9 });
  const r = rng(7);
  for (let i = 0; i < 34; i++) {
    const d = RING[1] + 2 + r() * 44;
    const lateral = (r() - 0.5) * ROAD_HALF * 1.6;
    const arm = Math.floor(r() * 4);
    const x = arm === 0 ? d : arm === 2 ? -d : lateral;
    const z = arm === 1 ? d : arm === 3 ? -d : lateral;
    const size = 0.6 + r() * 1.3;
    const spin = r() * 3;
    const squash = 0.45 + r() * 0.4;
    if (arm === 3 && d > 46) continue;
    const p = addMesh(grp, new THREE.CircleGeometry(size, 18), puddleMat, [x, 0.02, z], [-Math.PI / 2, 0, spin], false);
    p.scale.set(1, squash, 1);
  }
  return grp;
}

// ---------- Giant vinyl record plaza + turntable tonearm + power switch ----------
function tonearmAngle(needleRadius) {
  const [bx, bz] = turntable.tonearmBase;
  const B = Math.hypot(bx, bz);
  const L = turntable.tonearmLength;
  const toCenter = Math.atan2(-bx, -bz);
  const phi = Math.acos(THREE.MathUtils.clamp((B * B + L * L - needleRadius * needleRadius) / (2 * B * L), -1, 1));
  return toCenter + phi;
}

export const TONEARM = {
  playingYaw: tonearmAngle(turntable.needleRadiusPlaying),
  restingYaw: tonearmAngle(turntable.needleRadiusResting),
  playingLift: 0.075,
  restingLift: -0.12,
};

function buildVinylPlaza() {
  const grp = new THREE.Group();
  const M = getInstrumentMaterials();
  const R = VINYL_RADIUS;

  const sideMat = new THREE.MeshStandardMaterial({ color: "#0d0a0e", roughness: 0.3, metalness: 0.2 });
  const topMat = new THREE.MeshPhysicalMaterial({ map: vinylTexture({ label: palette.terracotta, label2: palette.apricot }), roughness: 0.24, metalness: 0.1, clearcoat: 0.85, clearcoatRoughness: 0.14 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.01, VINYL_TOP, 128), [sideMat, topMat, sideMat]);
  disc.position.y = VINYL_TOP / 2;
  disc.receiveShadow = true;
  disc.castShadow = true;
  disc.name = "vinyl-disc";
  grp.add(disc);

  // Soft warm rim light (sparse, not neon)
  const rim = glowRing(R + 0.6, palette.sunsetAmber, 0.05, 0.55);
  rim.position.y = 0.06;
  grp.add(rim);

  addMesh(grp, new THREE.CylinderGeometry(0.18, 0.18, 1.5, 16), M.chrome, [0, VINYL_TOP + 0.4, 0], [0, 0, 0]).raycast = () => null;

  // Hidden-world approach cues: glow rings + swirling motes that intensify near the label
  const cue = new THREE.Group();
  cue.name = "vinyl-portal-cue";
  [1.3, 2.3, 3.3].forEach((radius, i) => {
    const ring = glowRing(radius, i === 1 ? palette.coral : palette.apricot, 0.035, 0);
    ring.position.y = VINYL_TOP + 0.04 + i * 0.01;
    ring.name = `portal-ring-${i}`;
    cue.add(ring);
  });
  const r = rng(99);
  const motes = [];
  for (let i = 0; i < 140; i++) {
    const a = r() * Math.PI * 2;
    const rad = 0.5 + r() * 3.2;
    motes.push(Math.cos(a) * rad, VINYL_TOP + 0.2 + r() * 2.4, Math.sin(a) * rad);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.Float32BufferAttribute(motes, 3));
  const moteMat = new THREE.PointsMaterial({ color: palette.apricot, size: 0.12, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const particles = new THREE.Points(moteGeo, moteMat);
  particles.name = "portal-particles";
  cue.add(particles);
  grp.add(cue);

  // Tonearm: base pedestal + yaw pivot + lift pivot holding the arm along local +Z
  const [bx, bz] = turntable.tonearmBase;
  const base = new THREE.Group();
  base.position.set(bx, 0, bz);
  const pedestal = addMesh(base, new THREE.CylinderGeometry(1.15, 1.35, 1.4, 32), M.blackMetal, [0, 0.7, 0]);
  addMesh(base, new THREE.CylinderGeometry(0.72, 0.72, 0.5, 24), M.chrome, [0, 1.6, 0]);
  const yawPivot = new THREE.Group();
  yawPivot.position.y = 1.9;
  yawPivot.rotation.y = TONEARM.playingYaw;
  const liftPivot = new THREE.Group();
  liftPivot.rotation.x = TONEARM.playingLift;
  const L = turntable.tonearmLength;
  addMesh(liftPivot, new THREE.CylinderGeometry(0.15, 0.15, L - 0.8, 12), M.chrome, [0, 0, (L - 0.8) / 2], [Math.PI / 2, 0, 0]);
  addMesh(liftPivot, new THREE.BoxGeometry(0.72, 0.32, 1.5), M.blackMetal, [0, -0.08, L - 0.4]);
  addMesh(liftPivot, new THREE.BoxGeometry(0.1, 0.32, 0.1), M.chrome, [0, -0.36, L - 0.3]);
  addMesh(liftPivot, new THREE.CylinderGeometry(0.55, 0.55, 0.9, 20), M.chrome, [0, 0, -1.3], [Math.PI / 2, 0, 0]);
  yawPivot.add(liftPivot);
  base.add(yawPivot);
  // Arm rest post where the arm parks when paused
  grp.add(base);

  // Power switch pad + toggle lever next to the tonearm
  const [sx, sz] = turntable.switchPosition;
  const sw = new THREE.Group();
  sw.position.set(sx, 0, sz);
  const padLight = new THREE.MeshStandardMaterial({ color: "#3a2a26", emissive: new THREE.Color(palette.sunsetAmber), emissiveIntensity: 1.2, roughness: 0.4 });
  const pad = addMesh(sw, new THREE.CylinderGeometry(turntable.switchRadius, turntable.switchRadius, 0.06, 40), M.brushedAlum, [0, 0.03, 0], [0, 0, 0], false);
  const padRing = addMesh(sw, new THREE.TorusGeometry(turntable.switchRadius - 0.08, 0.05, 8, 48), padLight, [0, 0.07, 0], [Math.PI / 2, 0, 0], false);
  const toward = Math.atan2(bx - sx, bz - sz);
  const housing = new THREE.Group();
  housing.position.set(Math.sin(toward) * 1.55, 0, Math.cos(toward) * 1.55);
  housing.rotation.y = toward + Math.PI / 2;
  addMesh(housing, new THREE.BoxGeometry(0.9, 0.9, 0.6), M.blackMetal, [0, 0.45, 0]);
  addMesh(housing, new THREE.BoxGeometry(0.7, 0.05, 0.42), M.brushedAlum, [0, 0.92, 0]);
  const lever = new THREE.Group();
  lever.position.set(0, 0.95, 0);
  addMesh(lever, new THREE.CylinderGeometry(0.05, 0.06, 0.7, 10), M.chrome, [0, 0.35, 0]);
  addMesh(lever, new THREE.SphereGeometry(0.11, 14, 10), padLight, [0, 0.72, 0]);
  housing.add(lever);
  sw.add(housing);
  grp.add(sw);

  const interactive = [pad, padRing, housing, pedestal];
  return { group: grp, disc, cue, particles, yawPivot, liftPivot, lever, padLight, interactive };
}

// ---------- Glass skyline (instanced) ----------
function buildGlassSkyline(glow) {
  const grp = new THREE.Group();
  const styles = [
    glassFacadeTextures({ seed: 1, glassTint: "#3a3442", mullionColor: "#16121a", accentColor: palette.sunsetAmber, cols: 8, rows: 16, litChance: 0.44 }),
    glassFacadeTextures({ seed: 2, glassTint: "#4a3a36", mullionColor: "#1a1414", accentColor: palette.dustyRose, cols: 6, rows: 14, litChance: 0.38 }),
    glassFacadeTextures({ seed: 3, glassTint: "#2e4446", mullionColor: "#111818", accentColor: palette.seafoam, cols: 10, rows: 18, litChance: 0.42 }),
    // Low buildings: warm brick-toned walls with a few large windows.
    glassFacadeTextures({ seed: 4, glassTint: "#5a3a32", mullionColor: "#2a1a16", accentColor: palette.apricot, cols: 4, rows: 3, litChance: 0.5 }),
  ];
  const roofMat = new THREE.MeshStandardMaterial({ color: "#1c171c", roughness: 0.65, metalness: 0.45 });
  const glassMaterials = styles.map((tex) => {
    const facade = new THREE.MeshPhysicalMaterial({
      map: tex.map,
      roughnessMap: tex.roughnessMap,
      emissiveMap: tex.emissiveMap,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 1.1,
      roughness: 0.3,
      metalness: 0.55,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    // Lit windows: faint by day, glowing after dark.
    glow.push((g) => {
      facade.emissiveIntensity = 0.3 + 1.3 * g;
    });
    return [facade, facade, roofMat, roofMat, facade, facade];
  });

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();
  const instanced = (geo, mat, items, place) => {
    if (!items.length) return;
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    items.forEach((it, i) => {
      place(it);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    grp.add(inst);
  };

  for (let s = 0; s < styles.length; s++) {
    const mine = towers.filter((t) => t.style === s);
    instanced(unitBox, glassMaterials[s], mine, (t) => {
      dummy.position.set(t.x, t.h / 2, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.w, t.h, t.d);
    });
    instanced(unitBox, glassMaterials[s], mine.filter((t) => t.setback), (t) => {
      dummy.position.set(t.x, t.h + t.setback.h / 2, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.w * t.setback.w, t.setback.h, t.d * t.setback.d);
    });
  }
  instanced(unitBox, new THREE.MeshStandardMaterial({ color: "#211b20", roughness: 0.55, metalness: 0.5 }), towers.filter((t) => t.extras.penthouse), (t) => {
    dummy.position.set(t.x, t.topY + 0.9, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.set(t.w * 0.36, 1.8, t.d * 0.36);
  });
  const tall = towers.filter((t) => t.topY > 30 && t.extras.antenna);
  instanced(new THREE.CylinderGeometry(0.04, 0.14, 1, 6), new THREE.MeshStandardMaterial({ color: "#cfc6bc", metalness: 0.9, roughness: 0.25 }), tall, (t) => {
    dummy.position.set(t.x, t.topY + t.extras.antenna / 2 + 1.2, t.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, t.extras.antenna, 1);
  });
  const glowing = (hex, scale) => {
    const base = new THREE.Color(hex).multiplyScalar(scale);
    const mat = new THREE.MeshBasicMaterial({ color: base.clone(), toneMapped: false });
    glow.push((g) => mat.color.copy(base).multiplyScalar(0.55 + 0.7 * g));
    return mat;
  };
  instanced(new THREE.SphereGeometry(0.22, 8, 8), glowing("#d9614a", 1.4), tall, (t) => {
    dummy.position.set(t.x, t.topY + t.extras.antenna + 1.3, t.z);
    dummy.scale.set(1, 1, 1);
  });

  // Soft, sparse warm crown lights on a few towers (one shared material per colour)
  const crownColors = [palette.sunsetAmber, palette.apricot, palette.terracotta, palette.seafoam];
  const crownMats = crownColors.map((c) => glowing(c, 1.2));
  for (const t of towers.filter((tw) => tw.extras.crown)) {
    const g = new THREE.Group();
    g.position.set(t.x, t.topY + 0.1, t.z);
    g.rotation.y = t.rotY;
    const w = t.setback ? t.w * t.setback.w : t.w;
    const d = t.setback ? t.d * t.setback.d : t.d;
    // Perimeter crowns face into the city.
    const faceZ = t.perimeter === "south" ? -d / 2 : t.perimeter === "north" ? d / 2 : null;
    const faceX = t.perimeter === "east" ? -w / 2 : t.perimeter === "west" ? w / 2 : null;
    const mat = crownMats[Math.floor(t.extras.crownColor * crownColors.length)];
    if (faceX !== null) addMesh(g, new THREE.BoxGeometry(0.1, 0.1, d + 0.1), mat, [faceX, 0, 0], [0, 0, 0], false);
    else addMesh(g, new THREE.BoxGeometry(w + 0.1, 0.1, 0.1), mat, [0, 0, faceZ ?? d / 2], [0, 0, 0], false);
    grp.add(g);
  }

  // Warm storefront bands along the street face of the perimeter blocks.
  const fronts = towers.filter((t) => t.perimeter && (t.perimeter === "east" || t.perimeter === "west" ? Math.abs(t.z) : Math.abs(t.x)) < CITY_EDGE);
  instanced(new THREE.BoxGeometry(1, 1, 1), glowing("#ffc98e", 0.9), fronts, (t) => {
    dummy.rotation.set(0, 0, 0);
    const sx = t.perimeter === "east" ? -1 : t.perimeter === "west" ? 1 : 0;
    const sz = t.perimeter === "south" ? -1 : t.perimeter === "north" ? 1 : 0;
    dummy.position.set(t.x + (sx * t.w) / 2 + sx * 0.06, 3.3, t.z + (sz * t.d) / 2 + sz * 0.06);
    dummy.scale.set(sx ? 0.12 : t.w * 0.82, 0.32, sz ? 0.12 : t.d * 0.82);
  });
  // Lit shopfront band wrapping the ground floor of every low building on the blocks.
  instanced(new THREE.BoxGeometry(1, 1, 1), glowing("#ffc98e", 0.75), cityBuildings.filter((t) => t.low), (t) => {
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(t.x, 3.0, t.z);
    dummy.scale.set(t.w + 0.12, 0.26, t.d + 0.12);
  });
  return grp;
}

// ---------- Four instrument stages (5174 stage build, warm palette + active-only glow) ----------
function buildStage(w, d, color) {
  const M = getInstrumentMaterials();
  const grp = new THREE.Group();
  const H = stageBand.height;
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture({ light: "#5a3a26", dark: "#24150c", lines: 75, seed: 55, repeat: [3, 1] }), roughness: 0.5 });
  addMesh(grp, new THREE.BoxGeometry(w, H, d), wood, [0, H / 2, 0]);
  for (const sz of [-1, 1]) addMesh(grp, new THREE.BoxGeometry(w + 0.1, 0.08, 0.09), M.chrome, [0, H + 0.02, sz * (d / 2)], [0, 0, 0], false);
  for (const sx of [-1, 1]) addMesh(grp, new THREE.BoxGeometry(0.09, 0.08, d + 0.1), M.chrome, [sx * (w / 2), H + 0.02, 0], [0, 0, 0], false);
  // 4-sided emissive rim around the stage lip: strictly zero glow when inactive, brightens with boost when active
  const rimMat = new THREE.MeshStandardMaterial({
    color: "#382820",
    emissive: new THREE.Color(color),
    emissiveIntensity: 0,
    roughness: 0.35,
    metalness: 0.25,
    toneMapped: false,
  });
  for (const sz of [-1, 1]) addMesh(grp, new THREE.BoxGeometry(w - 0.3, 0.09, 0.09), rimMat, [0, H * 0.6, sz * (d / 2 + 0.05)], [0, 0, 0], false);
  for (const sx of [-1, 1]) addMesh(grp, new THREE.BoxGeometry(0.09, 0.09, d - 0.3), rimMat, [sx * (w / 2 + 0.05), H * 0.6, 0], [0, 0, 0], false);
  return { group: grp, rimMat };
}

function placeOn(grp, obj, x, z, rot = 0) {
  obj.position.set(x, stageBand.height, z);
  obj.rotation.y = rot;
  grp.add(obj);
  return obj;
}

function buildStages() {
  const grp = new THREE.Group();
  grp.name = "instrument-stages";
  const stageGlows = {};
  for (const st of STAGES) {
    const { group: stage, rimMat } = buildStage(st.size[0], st.size[1], st.color);
    stage.name = `stage-${st.id}`;
    stage.position.set(st.position[0], 0, st.position[1]);
    for (const item of STAGE_GEAR[st.id] ?? []) {
      placeOn(stage, item.build(), item.x, item.z, item.rot);
    }
    // Modest neutral overhead key so unlit stages stay readable without glowing
    const key = new THREE.PointLight("#ffd6b0", 22, 24, 1.6);
    key.position.set(0, 9.5, 0);
    stage.add(key);
    // Active-stage gentle colored glow light (strictly 0 when inactive)
    const glowLight = new THREE.PointLight(st.color, 0, 28, 1.5);
    glowLight.position.set(0, 6.5, 0);
    stage.add(glowLight);
    stageGlows[st.id] = { rimMat, glowLight };
    grp.add(stage);
  }
  return {
    group: grp,
    stageGlows,
    setStageGlow(glowById) {
      for (const id of Object.keys(stageGlows)) {
        const g = Math.max(0, glowById?.[id] ?? 0);
        stageGlows[id].rimMat.emissiveIntensity = g * 1.85;
        stageGlows[id].glowLight.intensity = g * 42;
      }
    },
  };
}

// Each space (design coordinates) plus its outer shell, moved and turned onto its site.
function placeSpaces(spaces) {
  const grp = new THREE.Group();
  grp.name = "spaces";
  const roofs = [];
  for (const s of builtSpaces) {
    const holder = new THREE.Group();
    holder.name = `site-${s.slug}`;
    holder.position.set(s.site.at[0], 0, s.site.at[1]);
    holder.rotation.y = (s.site.turn * Math.PI) / 2;
    const inner = new THREE.Group();
    inner.position.set(-s.site.anchor[0], 0, -s.site.anchor[1]);
    inner.add(spaces.groups[s.slug]);
    const own = spaces.roofs[s.slug] ?? [];
    const shell = buildShell(s.slug);
    if (shell) inner.add(shell.group);
    roofs.push({ slug: s.slug, objects: shell ? [...own, shell.roof] : own, zone: spaceInteriors[s.slug] });
    holder.add(inner);
    grp.add(holder);
  }
  return { group: grp, roofs };
}

export function buildCityWorld() {
  const root = new THREE.Group();
  // Night-light callbacks (glow 0 = midday .. 1 = night), driven by the sky clock.
  const glow = [];
  const sky = buildCitySky();
  root.add(sky.group);
  root.add(buildStreets(glow));
  const plaza = buildVinylPlaza();
  root.add(plaza.group);
  root.add(buildGlassSkyline(glow));
  const stageRig = buildStages();
  root.add(stageRig.group);
  root.add(buildDistrict(glow));
  root.add(buildDistantSkyline(glow));
  const spaces = buildSpaces();
  const placed = placeSpaces(spaces);
  root.add(placed.group);
  return {
    root,
    skyRig: sky.group,
    stars: sky.stars,
    /** Applies a skyClock state to the sky dome, stars and every night light. */
    stageGlows: stageRig.stageGlows,
    setStageGlow: stageRig.setStageGlow,
    setTimeOfDay(state) {
      sky.apply(state);
      for (const fn of glow) fn(state.glow, state);
    },
    disc: plaza.disc,
    portalCue: plaza.cue,
    portalParticles: plaza.particles,
    tonearmYaw: plaza.yawPivot,
    tonearmLift: plaza.liftPivot,
    switchLever: plaza.lever,
    switchLight: plaza.padLight,
    turntableTargets: plaza.interactive,
    originMonument: spaces.originMonument,
    originCube: spaces.originCube,
    steam: spaces.steam,
    roofs: placed.roofs,
    stationCanopy: spaces.stationCanopy,
    clubLights: spaces.clubLights,
    trainGroup: spaces.trainGroup,
    rainLines: spaces.rainLines,
    lighthouseBeam: spaces.lighthouseBeam,
  };
}

// Frees GPU memory for a procedural world (geometries, materials, textures).
export function disposeObject(root) {
  const seen = new Set();
  root.traverse((obj) => {
    if (obj.geometry && !seen.has(obj.geometry)) {
      seen.add(obj.geometry);
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      if (seen.has(m)) continue;
      seen.add(m);
      for (const value of Object.values(m)) {
        if (value && value.isTexture && !seen.has(value)) {
          seen.add(value);
          value.dispose();
        }
      }
      if (m.uniforms) {
        for (const u of Object.values(m.uniforms)) if (u.value?.isTexture) u.value.dispose();
      }
      m.dispose();
    }
    if (obj.isInstancedMesh) obj.dispose();
  });
  resetInstrumentMaterials();
}
