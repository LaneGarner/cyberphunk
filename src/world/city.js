import * as THREE from "three";
import { FOOD_TRUCK, PIZZERIA_ROOF_Y, ROOFTOP_RAMP, rampHeightAt } from "./cityLayout.js";
import { buildHiddenRooms } from "./hiddenRooms.js";
import { palette, turntable, builtSpaces, stages, stageBand } from "../config.js";
import { computeStageLevels, equalPower, stageProximity } from "../mix.js";
import { siteBox, siteToLocal } from "../sites.js";
import { asphaltTexture, concreteTexture, vinylTexture, woodTexture, rng } from "./textures.js";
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
import { buildChargerPosts, CHARGER_POST_COLLIDERS } from "./vehicles.js";
import { buildSignsAndWindows } from "./signsAndWindows.js";
import { buildLoopTrain, LOOP_TRAIN_COLLIDERS, VIADUCT_DECKS, STATION_PLATFORMS, TRACK_Y } from "./loopTrain.js";
import { buildShell, shellColliders, SPACE_INTERIORS, SPACE_EXTENTS, SPACE_CEILINGS } from "./shells.js";
import {
  ROAD_HALF,
  WALK,
  CITY_EDGE,
  GROUND_HALF,
  EDGE_GLSL,
  WATERWAYS,
  clampToWalkLimit,
  STREETS,
  BLOCKS,
  PARKS,
  CENTRAL_SQUARE,
  RECORD_RING,
  streetRect,
  sidewalkRuns,
  laneDashes,
  lampSpots,
  streetFurniture,
  furnitureColliders,
  treeCanopyColliders,
  parkTreeCanopyColliders,
  blockBuildings,
  districtGround,
  districtColliders,
  FOUNTAINS,
} from "./cityLayout.js";
import { buildDistrict, buildLamps, buildStreetProps, createSway } from "./districts.js";
import { buildFountains } from "./fountains.js";
import { buildBackstage } from "./backstage.js";
import { buildCityBuildings, planCity, resetBuildingKit } from "./buildings.js";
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
function rotatedGearBoxes(st, { kind, x, z, rot = 0, w, d, h, segments = 1, gearSound }) {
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
      ...(gearSound ? { gearSound } : {}),
      kind,
    });
  }
  return out;
}

const GUITAR_TO_RECORD = Math.atan2(-26, -20); // guitar stage [26, 20] -> record (0, 0)
const BASS_TO_RECORD = Math.atan2(-26, 22);   // bass stage [26, -22] -> record (0, 0)

/** Declarative placement & footprints for every instrument, stand and amp on the four stages. */
// Band-in-a-circle orientation: every stage's primary instrument and player position faces
// the center of the square [0, 0] and the other three players, staying well on its platform.
const DRUMS_TO_CENTER = Math.atan2(26 - (-1.2), -(22 + 1.4));
const KEYS_TO_CENTER = Math.atan2(24 - (-2.0), 24 - (-3.2));
export const STAGE_GEAR = {
  guitar: [
    { kind: "guitar-rack", x: 2.6, z: 2.0, rot: GUITAR_TO_RECORD, w: 10.4, d: 2.5, h: 8.2, segments: 3, build: () => buildLaneGuitarRack(7.0) },
    { kind: "amp-head-cab", x: 7.4, z: -3.2, rot: GUITAR_TO_RECORD + 0.15, w: 2.4, d: 1.5, h: 5.4, build: () => buildHeadAndCab(6.2) },
    { kind: "amp-combo", x: 7.4, z: 5.0, rot: GUITAR_TO_RECORD, w: 2.2, d: 1.4, h: 3.4, build: () => buildComboAmp(6.4) },
    { kind: "amp-head-cab", x: -3.8, z: 5.4, rot: GUITAR_TO_RECORD - 0.18, w: 2.5, d: 1.5, h: 5.8, build: () => buildHeadAndCab(6.8) },
  ],
  drums: [
    { kind: "drum-kit", x: -1.2, z: 1.4, rot: DRUMS_TO_CENTER, w: 7.8, d: 2.8, h: 6.5, segments: 2, gearSound: "kick", build: () => buildDrumKit() },
    { kind: "drum-cymbal", x: 1.4, z: 2.6, rot: DRUMS_TO_CENTER, w: 2.2, d: 2.2, h: 5.8, gearSound: "crash", build: null },
    { kind: "drum-snare", x: -2.4, z: 0.4, rot: DRUMS_TO_CENTER, w: 2.0, d: 2.0, h: 3.4, gearSound: "snare", build: null },
  ],
  keys: [
    { kind: "electric-piano", x: -2.0, z: -3.2, rot: KEYS_TO_CENTER, w: 9.2, d: 3.4, h: 5.6, segments: 3, build: () => buildElectricPiano(1.75) },
    { kind: "amp-combo", x: 5.6, z: -4.4, rot: KEYS_TO_CENTER - 0.18, w: 2.2, d: 1.4, h: 3.1, build: () => buildComboAmp(5.6) },
    { kind: "amp-head-cab", x: -6.8, z: -4.8, rot: KEYS_TO_CENTER + 0.18, w: 2.7, d: 1.6, h: 5.5, build: () => buildHeadAndCab(6.4) },
  ],
  bass: [
    { kind: "bass-stand", x: 3.0, z: -2.6, rot: BASS_TO_RECORD, w: 2.6, d: 2.8, h: 9.8, build: () => buildPBassStyleBass(7.4, { mount: "hercules" }) },
    { kind: "amp-head-cab", x: -4.2, z: -5.2, rot: BASS_TO_RECORD + 0.18, w: 3.0, d: 1.8, h: 6.4, build: () => buildHeadAndCab(7.4) },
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

/** Height a space is lifted onto a roof by (0 for spaces on the street). */
export const siteLift = (site) => site?.y ?? 0;
// Lifted spaces (on a roof) raise their colliders by the lift and never reach below it.
const liftBox = (site, b) => {
  const y = siteLift(site);
  const out = siteBox(site, b);
  if (!y) return out;
  return { ...out, minY: (b.minY ?? 0) + y, height: b.height + y };
};
const placedColliders = builtSpaces.flatMap((s) => [...(spaceColliders[s.slug] ?? []), ...(shellColliders[s.slug] ?? [])].map((b) => liftBox(s.site, b)));
const groundSpaces = builtSpaces.filter((s) => spaceGround[s.slug]);

const rooftopSpace = groundSpaces.find((s) => s.slug === "rooftop");
function spaceGroundAt(s, x, z, fromY) {
  const lift = siteLift(s.site);
  if (lift && fromY < lift + 1) return null;
  const [lx, lz] = siteToLocal(s.site, x, z);
  const g = spaceGround[s.slug](lx, lz, fromY - lift);
  return g === null ? null : g + lift;
}

function insideBox(b, x, z) {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

// `fromY` (the player's current ground height) only matters under the elevated deck.
export function groundHeightAt(x, z, fromY = Infinity) {
  if (Math.hypot(x, z) < VINYL_RADIUS) return VINYL_TOP;
  // Up on the pizzeria roof (reached by the back ramp) the rooftop deck sits on top of it.
  if (fromY >= PIZZERIA_ROOF_Y - 1 && spaceExtents.pizzeria?.some((b) => insideBox(b, x, z))) {
    const deck = rooftopSpace ? spaceGroundAt(rooftopSpace, x, z, fromY) : null;
    return deck ?? PIZZERIA_ROOF_Y;
  }
  for (const s of groundSpaces) {
    const lift = siteLift(s.site);
    // A space on a roof only counts once you are up at its level.
    if (lift && fromY < lift + 1) continue;
    const [lx, lz] = siteToLocal(s.site, x, z);
    const g = spaceGround[s.slug](lx, lz, fromY - lift);
    if (g !== null) return g + lift;
  }
  for (const st of STAGES) if (insideBox(st.box, x, z)) return stageBand.height;
  return districtGround(x, z) ?? 0;
}

// ---------- Buildings on the blocks and street furniture (pure numbers, computed once) ----------
const grow = (b, m) => ({ minX: b.minX - m, maxX: b.maxX + m, minZ: b.minZ - m, maxZ: b.maxZ + m });

/**
 * Decorative low buildings and skyscrapers on the blocks, an alley's width clear of every
 * space building, each with its architecture plan (buildings.js) and planned roof height.
 */
export const cityBuildings = planCity(blockBuildings(allExtents), allExtents);

// Street furniture stays off doorways, building fronts, the stages and the waterway
// corridors (their street crossings are bridges); trees and benches also stay out of the
// central square so the stages and record stay open.
const doorways = builtSpaces.map((s) => grow({ minX: s.entrance[0], maxX: s.entrance[0], minZ: s.entrance[1], maxZ: s.entrance[1] }, 4));
const fountainZones = FOUNTAINS.map((f) => grow({ minX: f.x, maxX: f.x, minZ: f.z, maxZ: f.z }, f.radius + 1.5));
const furnitureAvoid = [...doorways, ...allExtents.map((b) => grow(b, 1)), ...STAGES.map((st) => grow(st.box, 2)), ...WATERWAYS.map((w) => grow(w, 1)), ...fountainZones];
/** Street trees [x, z, scale], benches [x, z, rotY] and lamps along the sidewalks. */
export const streetProps = streetFurniture(furnitureAvoid, [CENTRAL_SQUARE]);
export const streetPropColliders = furnitureColliders(streetProps);

/**
 * Every solid building footprint in the city, for player slide collision + camera clamping
 * (districtColliders carries the park trees and benches, fountain basins, the court's hoop
 * pole and fence, and the backstage gear).
 */
const baseAABBs = [...cityBuildings.map((t) => t.box), ...placedColliders, ...districtColliders, ...streetPropColliders, TONEARM_BOX];

/** Every solid footprint in the city for player slide collision (includes stage gear and stands). */
const poleAndTrunkCylinders = [
  ...lampSpots().map(([x, z]) => ({ shape: "cylinder", kind: "lamp", x, z, radius: 0.18, height: 5.5, minX: x - 0.18, maxX: x + 0.18, minZ: z - 0.18, maxZ: z + 0.18 })),
];
/** Walkable roof slabs. minY keeps them from blocking the room below; height is the walkable top. */
export const roofSlabs = [];
for (const [slug, ceil] of Object.entries(spaceCeilings)) {
  if (ceil == null) continue;
  const boxes = spaceExtents[slug]?.length ? spaceExtents[slug] : [];
  for (const b of boxes) {
    roofSlabs.push({
      minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ,
      height: ceil,
      minY: ceil - 0.4,
      roof: true,
      slug,
    });
  }
}
// Elevated loop viaduct decks, loop platforms (top at TRACK_Y) and their canopies; every
// landable slab is exactly the visible one in loopTrain.js.
for (const b of VIADUCT_DECKS) roofSlabs.push({ ...b, height: TRACK_Y, minY: TRACK_Y - 0.5, roof: true, slug: "viaduct" });
for (const p of STATION_PLATFORMS) {
  const { deck: d, canopy: c } = p;
  roofSlabs.push({ minX: d.minX, maxX: d.maxX, minZ: d.minZ, maxZ: d.maxZ, height: d.maxY, minY: d.minY, roof: true, slug: "train-platform" });
  roofSlabs.push({ minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ, height: c.maxY, minY: c.minY, roof: true, slug: "station-canopy" });
}

export const buildingAABBs = [...baseAABBs, ...stageGearColliders, ...CHARGER_POST_COLLIDERS, ...poleAndTrunkCylinders];
/** Player collision includes walkable roof slabs and loop-train support columns. Camera list stays unchanged. */
export const treeCanopies = [...treeCanopyColliders(streetProps), ...parkTreeCanopyColliders];
export const playerColliders = [...buildingAABBs, ...roofSlabs, ...LOOP_TRAIN_COLLIDERS, ...treeCanopies];

/** Camera clamping keeps small stage gear colliders separate so props do not snap the camera. */
export const cameraAABBs = baseAABBs;

/**
 * The invisible walk limit, for the rig's bounds clamp: the figure's body stays inside
 * the line where the edge fade reaches full black.
 */
export function cityWalkBounds(p, radius = 0) {
  return clampToWalkLimit(p, radius);
}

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

// Darkens a lit material to full black past the city edge, after fog, so neither the
// ground nor the haze shows any edge before the void (see cityLayout.js edgeFade).
function withEdgeFade(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vEdgeXZ;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvEdgeXZ = (modelMatrix * vec4(transformed, 1.0)).xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec2 vEdgeXZ;\n${EDGE_GLSL}`)
      .replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.rgb *= 1.0 - edgeFade(vEdgeXZ);");
  };
  mat.customProgramCacheKey = () => "city-edge-fade";
  return mat;
}

// ---------- Wet streets, sidewalks, crosswalks, amber streetlamps ----------
function buildStreets(glow) {
  const grp = new THREE.Group();
  // The ground runs a little past the walk limit and fades smoothly to full black on a
  // rounded line before it ends, so its edge is never visible against the void.
  const asphalt = asphaltTexture();
  const tile = 920 / 26;
  asphalt.repeat.set((GROUND_HALF * 2) / tile, (GROUND_HALF * 2) / tile);
  const groundMat = withEdgeFade(new THREE.MeshStandardMaterial({ map: asphalt, color: "#8a7a80", roughness: 0.42, metalness: 0.25 }));
  const ground = addMesh(grp, new THREE.PlaneGeometry(GROUND_HALF * 2, GROUND_HALF * 2), groundMat, [0, 0, 0], [-Math.PI / 2, 0, 0], false);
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

// Arm geometry (matches buildTurntable): the yaw pivot sits TONEARM_PIVOT_Y above the base and
// the arm runs along its local +Z, tipped down by the lift angle, out to the headshell.
export const TONEARM_PIVOT_Y = 1.9;
export const TONEARM_ARM_RADIUS = 0.42;

/**
 * The swinging arm as a solid capsule in world space for the current yaw / lift:
 * { ax, az, bx, bz, radius, topAt(t), bottomAt(t) } with t = 0 at the pivot and 1 at the head.
 */
export function tonearmCapsule(yaw, lift) {
  const [bx, bz] = turntable.tonearmBase;
  const L = turntable.tonearmLength;
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const drop = Math.sin(lift) * L;
  return {
    ax: bx,
    az: bz,
    bx: bx + dx * L * Math.cos(lift),
    bz: bz + dz * L * Math.cos(lift),
    radius: TONEARM_ARM_RADIUS,
    topAt: (t) => TONEARM_PIVOT_Y - drop * t + 0.25,
    bottomAt: (t) => TONEARM_PIVOT_Y - drop * t - 0.45,
  };
}

const NEEDLE_YAW_EPS = 0.02;
const NEEDLE_LIFT_EPS = 0.004;

export function needleOnRecord(arm) {
  return Math.abs(arm.yaw - TONEARM.playingYaw) < NEEDLE_YAW_EPS && Math.abs(arm.lift - TONEARM.playingLift) < NEEDLE_LIFT_EPS;
}

function approachArm(current, target, rate, dt) {
  return current + (target - current) * Math.min(1, dt * rate);
}

/**
 * Advances the tonearm one frame: lift then swing out on pause, swing in then lower on play.
 * Returns contact=true on the single frame the needle first touches the vinyl while playing.
 * Reduced motion skips the swing and drops the needle at once.
 */
export function stepTonearm(arm, { paused, reducedMotion = false, dt }) {
  if (reducedMotion) {
    arm.yaw = paused ? TONEARM.restingYaw : TONEARM.playingYaw;
    arm.lift = paused ? TONEARM.restingLift : TONEARM.playingLift;
  } else {
    const liftedEnough = arm.lift < TONEARM.restingLift * 0.6;
    const overRecord = Math.abs(arm.yaw - TONEARM.playingYaw) < NEEDLE_YAW_EPS;
    const yawTarget = paused ? (liftedEnough ? TONEARM.restingYaw : arm.yaw) : TONEARM.playingYaw;
    const liftTarget = paused ? TONEARM.restingLift : overRecord ? TONEARM.playingLift : TONEARM.restingLift;
    arm.lift = approachArm(arm.lift, liftTarget, 3, dt);
    arm.yaw = approachArm(arm.yaw, yawTarget, 1.8, dt);
  }
  const down = !paused && needleOnRecord(arm);
  const contact = down && !arm.needleDown;
  arm.needleDown = down;
  return { contact, down };
}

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
  yawPivot.position.y = TONEARM_PIVOT_Y;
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
      if (item.build) placeOn(stage, item.build(), item.x, item.z, item.rot);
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
    holder.position.set(s.site.at[0], siteLift(s.site), s.site.at[1]);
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

// Back ramp up the pizzeria's west side to the rooftop (surface matches rampHeightAt).
function buildRooftopRamp() {
  const r = ROOFTOP_RAMP;
  const grp = new THREE.Group();
  grp.name = "rooftop-ramp";
  const planks = new THREE.MeshStandardMaterial({ map: woodTexture({ light: "#b98154", dark: "#6b4127", lines: 60, seed: 61, vertical: true, repeat: [1, 6] }), roughness: 0.6 });
  const steel = new THREE.MeshStandardMaterial({ color: "#3a3134", metalness: 0.8, roughness: 0.35 });
  const run = r.maxZ - r.minZ;
  const len = Math.hypot(run, r.topY);
  const ang = Math.atan2(r.topY, run);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(r.maxX - r.minX, 0.2, len), planks);
  deck.position.set((r.minX + r.maxX) / 2, r.topY / 2 - 0.1, (r.minZ + r.maxZ) / 2);
  deck.rotation.x = ang;
  deck.receiveShadow = true;
  grp.add(deck);
  for (let z = r.maxZ - 3; z > r.minZ; z -= 3.5) {
    const h = rampHeightAt(z);
    for (const x of [r.minX + 0.3, r.maxX - 0.3]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, h, 0.2), steel);
      post.position.set(x, h / 2, z);
      grp.add(post);
    }
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len), steel);
  rail.position.set(r.minX + 0.05, r.topY / 2 + 1, (r.minZ + r.maxZ) / 2);
  rail.rotation.x = ang;
  rail.userData.nonSolid = true;
  grp.add(rail);
  return grp;
}

export function buildCityWorld() {
  const root = new THREE.Group();
  root.add(buildRooftopRamp());
  // Phase 11: Outdoor retro-cyberpunk food truck at the Farmer's Market north plaza
  {
    const ft = new THREE.Group();
    ft.name = "food-truck";
    const cx = (FOOD_TRUCK.minX + FOOD_TRUCK.maxX) / 2;
    const cz = (FOOD_TRUCK.minZ + FOOD_TRUCK.maxZ) / 2;
    ft.position.set(cx, 0, cz);
    const steel = new THREE.MeshStandardMaterial({ color: "#cfd6dc", metalness: 0.72, roughness: 0.3 });
    const coral = new THREE.MeshStandardMaterial({ color: "#d96b48", roughness: 0.42, metalness: 0.15 });
    const dark = new THREE.MeshStandardMaterial({ color: "#1d1a20", roughness: 0.75 });
    const glass = new THREE.MeshPhysicalMaterial({ color: "#b8d4e3", transparent: true, opacity: 0.42, roughness: 0.12 });
    const warmWin = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd488").multiplyScalar(1.6), toneMapped: false });
    const menuCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color("#48e8ff").multiplyScalar(1.8), toneMapped: false });
    const headLight = new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff1c4").multiplyScalar(1.9), toneMapped: false });
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      ft.add(m);
      return m;
    };
    add(new THREE.BoxGeometry(5.3, 2.35, 2.5), steel, -0.75, 1.65, 0);
    add(new THREE.BoxGeometry(5.34, 0.88, 2.54), coral, -0.75, 0.92, 0);
    add(new THREE.BoxGeometry(1.65, 1.85, 2.42), coral, 2.65, 1.4, 0);
    add(new THREE.BoxGeometry(0.12, 0.78, 2.1), glass, 3.46, 1.75, 0, 0, 0, -0.14);
    for (const lz of [-0.78, 0.78]) add(new THREE.BoxGeometry(0.08, 0.22, 0.34), headLight, 3.5, 0.95, lz);
    for (const wx of [-2.2, 2.3]) {
      for (const wz of [-1.25, 1.25]) {
        add(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 16), dark, wx, 0.46, wz, Math.PI / 2);
        add(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 12), steel, wx, 0.46, wz, Math.PI / 2);
      }
    }
    add(new THREE.BoxGeometry(2.8, 1.05, 0.14), warmWin, -0.5, 1.85, 1.24);
    add(new THREE.BoxGeometry(2.9, 0.1, 0.52), steel, -0.5, 1.26, 1.48);
    add(new THREE.BoxGeometry(3.2, 0.08, 1.15), coral, -0.5, 2.58, 1.72, 0.32);
    add(new THREE.BoxGeometry(1.15, 0.95, 0.08), dark, -2.65, 1.85, 1.28);
    for (let r = 0; r < 4; r++) {
      add(new THREE.BoxGeometry(0.82 - (r % 2) * 0.18, 0.08, 0.03), r === 0 ? menuCyan : warmWin, -2.65, 2.12 - r * 0.18, 1.33);
    }
    add(new THREE.BoxGeometry(1.4, 0.35, 1.1), steel, -0.8, 2.98, 0);
    // Round 4 Phase 10: Taco truck sign banner + animated taco plate hand-off at the service window
    const tacoCanvas = document.createElement("canvas");
    tacoCanvas.width = 256;
    tacoCanvas.height = 64;
    const tctx = tacoCanvas.getContext("2d");
    if (tctx) {
      tctx.fillStyle = "#1d1a20";
      tctx.fillRect(0, 0, 256, 64);
      tctx.strokeStyle = "#ffd166";
      tctx.lineWidth = 4;
      tctx.strokeRect(4, 4, 248, 56);
      tctx.fillStyle = "#ffd166";
      tctx.font = "bold 36px monospace";
      tctx.textAlign = "center";
      tctx.textBaseline = "middle";
      tctx.fillText("tacos", 128, 34);
    }
    const tacoSignTex = new THREE.CanvasTexture(tacoCanvas);
    const tacoSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.6),
      new THREE.MeshBasicMaterial({ map: tacoSignTex, toneMapped: false })
    );
    tacoSign.position.set(-0.5, 3.05, 1.28);
    ft.add(tacoSign);

    const tacoPlate = new THREE.Group();
    tacoPlate.userData.nonSolid = true;
    tacoPlate.visible = false;
    const plateMat = new THREE.MeshStandardMaterial({ color: "#f2eadc", roughness: 0.45 });
    const shellMat = new THREE.MeshStandardMaterial({ color: "#e8b44e", roughness: 0.72 });
    const fillingMat = new THREE.MeshStandardMaterial({ color: "#5c9e47", roughness: 0.78 });
    const pMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.03, 14), plateMat);
    tacoPlate.add(pMesh);
    for (const ox of [-0.1, 0, 0.1]) {
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 10, 1, false, 0, Math.PI), shellMat);
      sh.rotation.set(Math.PI / 2, 0, 0);
      sh.position.set(ox, 0.06, 0);
      tacoPlate.add(sh);
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.18), fillingMat);
      fl.position.set(ox, 0.08, 0);
      tacoPlate.add(fl);
    }
    tacoPlate.position.set(-0.5, 1.32, 0.9);
    ft.add(tacoPlate);

    root.userData.tacoAnim = {
      active: false,
      t: 0,
      duration: 4.5,
      start(reducedMotion = false) {
        if (reducedMotion) {
          this.active = false;
          tacoPlate.visible = true;
          tacoPlate.position.set(-0.5, 1.32, 1.56);
          return;
        }
        this.active = true;
        this.t = 0;
        tacoPlate.visible = true;
        tacoPlate.position.set(-0.5, 1.32, 0.8);
      },
      skip() { this.start(true); },
      update(dt) {
        if (!this.active) return;
        this.t += dt;
        const p = Math.min(1, this.t / this.duration);
        if (p < 0.55) {
          tacoPlate.position.set(-0.5 + Math.sin(p * Math.PI * 10) * 0.06, 1.32, 0.85);
        } else if (p < 1) {
          const u = (p - 0.55) / 0.45;
          tacoPlate.position.set(-0.5, 1.32, 0.85 + u * 0.72);
        } else {
          this.active = false;
          tacoPlate.position.set(-0.5, 1.32, 1.56);
        }
      },
    };

    const ftLight = new THREE.PointLight("#ffc87c", 18, 14, 1.5);
    ftLight.position.set(-0.5, 2.35, 2.1);
    ft.add(ftLight);
    root.add(ft);
  }
  // Phase 12: Connected city frontage, shared pedestrian plazas, and overhead arcade passages
  {
    const conn = new THREE.Group();
    conn.name = "connected-city-frontage";
    const plazaMat = new THREE.MeshStandardMaterial({ color: "#b69e8a", roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#6d554a", roughness: 0.65 });
    const iron = new THREE.MeshStandardMaterial({ color: "#2b2428", metalness: 0.65, roughness: 0.38 });
    const arcadeGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd08e").multiplyScalar(1.35), toneMapped: false });
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.receiveShadow = true;
      conn.add(m);
      return m;
    };
    // Shared continuous pedestrian plaza aprons linking neighboring spaces (flush walkable y = 0.024)
    const plazas = [
      // East square promenade between the train stop and the coffee shop
      { x: 73, z: 32, w: 30, d: 13 },
    ];
    for (const p of plazas) {
      add(new THREE.BoxGeometry(p.w, 0.03, p.d), plazaMat, p.x, 0.018, p.z);
      add(new THREE.BoxGeometry(p.w + 0.5, 0.025, 0.28), trimMat, p.x, 0.02, p.z - p.d / 2);
      add(new THREE.BoxGeometry(p.w + 0.5, 0.025, 0.28), trimMat, p.x, 0.02, p.z + p.d / 2);
    }
    // Overhead illuminated passage arches & string-light beams linking neighboring blocks (y >= 4.4, walk-clear)
    const passages = [];
    for (const ps of passages) {
      const g = new THREE.Group();
      g.position.set(ps.x, 4.6, ps.z);
      g.rotation.y = ps.rotY;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(ps.len, 0.14, 0.16), iron);
      g.add(beam);
      const count = Math.max(4, Math.floor(ps.len / 2.2));
      for (let i = 0; i < count; i++) {
        const lx = -ps.len / 2 + ((i + 0.5) / count) * ps.len;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), arcadeGlow);
        bulb.position.set(lx, -0.14, 0);
        g.add(bulb);
      }
      conn.add(g);
    }
    root.add(conn);
  }
  // Night-light callbacks (glow 0 = midday .. 1 = night), driven by the sky clock.
  const glow = [];
  const sky = buildCitySky();
  root.add(sky.group);
  root.add(buildStreets(glow));
  const plaza = buildVinylPlaza();
  root.add(plaza.group);
  root.add(buildCityBuildings(cityBuildings, glow));
  const stageRig = buildStages();
  root.add(stageRig.group);
  const sway = createSway();
  root.add(buildDistrict(glow, sway));
  const fountains = buildFountains(glow);
  root.add(fountains.group);
  root.add(buildBackstage(glow));
  const spaces = buildSpaces();
  const placed = placeSpaces(spaces);
  root.add(placed.group);
  root.add(buildSignsAndWindows(glow));
  const loopTrain = buildLoopTrain(glow);
  root.add(loopTrain.group);
  root.add(buildChargerPosts());
  const hiddenRooms = buildHiddenRooms();
  root.add(hiddenRooms.group);

  return {
    root,
    hiddenRooms,
    skyRig: sky.group,
    stars: sky.stars,
    clouds: sky.clouds,
    /** Applies a skyClock state to the sky dome, stars and every night light. */
    stageGlows: stageRig.stageGlows,
    setStageGlow: stageRig.setStageGlow,
    setTimeOfDay(state) {
      sky.apply(state);
      for (const fn of glow) fn(state.glow, state);
    },
    updateLoopTrain: loopTrain.update,
    /** Park tree sway uniforms (uTime, uSway) and fountain water uniforms (uTime, uCalm). */
    sway,
    fountainWater: fountains.uniforms,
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
    ovenGlow: spaces.ovenGlow,
    spaces: spaces.anims,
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
  resetBuildingKit();
}

// Keep one city world alive across realm switches. Leaving the city used to dispose
// the whole scene, and coming back rebuilt it and recompiled every shader, which
// froze phones. The cached world is reused instead.
let cachedCityWorld = null;
export function getCityWorld() {
  if (!cachedCityWorld) cachedCityWorld = buildCityWorld();
  return cachedCityWorld;
}
