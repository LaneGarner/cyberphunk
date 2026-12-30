import * as THREE from "three";
import { palette, turntable, builtSpaces } from "../config.js";
import { asphaltTexture, concreteTexture, vinylTexture, woodTexture, glassFacadeTextures, glowTexture, rng } from "./textures.js";
import {
  getInstrumentMaterials,
  resetInstrumentMaterials,
  buildStratStyleGuitar,
  buildPBassStyleBass,
  buildDrumKit,
  buildElectricPiano,
  buildComboAmp,
  buildHeadAndCab,
} from "./instruments.js";
import { buildSpaces, spaceColliders, spaceGroundAt, ROOFTOP, ALLEY, SHOP, LAUNDRY, CLUB, STATION, PLAZA, PIER, PAWN } from "./spaces.js";

export const VINYL_RADIUS = 15;
export const VINYL_TOP = 0.65;
const ROAD_HALF = 4;
const RING = [16.5, 21];

// Intro showcase stage, angled to face the plaza.
export const STAGE = { center: [-25, -23], halfW: 12, halfD: 6, height: 0.6 };
STAGE.yaw = Math.atan2(-STAGE.center[0], -STAGE.center[1]);

const TONEARM_BOX = (() => {
  const [bx, bz] = turntable.tonearmBase;
  return { minX: bx - 1.3, maxX: bx + 1.3, minZ: bz - 1.3, maxZ: bz + 1.3, height: 2.1 };
})();

function stageLocal(x, z) {
  const dx = x - STAGE.center[0];
  const dz = z - STAGE.center[1];
  const c = Math.cos(-STAGE.yaw);
  const s = Math.sin(-STAGE.yaw);
  return [dx * c + dz * s, -dx * s + dz * c];
}

// `fromY` (the player's current ground height) only matters under the elevated deck.
export function groundHeightAt(x, z, fromY = Infinity) {
  if (Math.hypot(x, z) < VINYL_RADIUS) return VINYL_TOP;
  const space = spaceGroundAt(x, z, fromY);
  if (space !== null) return space;
  const [lx, lz] = stageLocal(x, z);
  if (Math.abs(lx) < STAGE.halfW && Math.abs(lz) < STAGE.halfD) return STAGE.height;
  return 0;
}

// ---------- Skyline layout (pure numbers, computed once) ----------
const keepClear = [
  { minX: ROOFTOP.ramp.minX - 4, maxX: ROOFTOP.deck.maxX + 5, minZ: ROOFTOP.deck.minZ - 5, maxZ: ROOFTOP.deck.maxZ + 5 },
  { minX: -46, maxX: -10, minZ: ALLEY.minZ - 5, maxZ: ALLEY.maxZ + 5 },
  { minX: SHOP.minX - 5, maxX: SHOP.maxX + 5, minZ: SHOP.minZ - 5, maxZ: -4 },
  { minX: LAUNDRY.minX - 4, maxX: LAUNDRY.maxX + 4, minZ: LAUNDRY.minZ - 4, maxZ: -4 },
  { minX: CLUB.minX - 4, maxX: CLUB.maxX + 4, minZ: CLUB.minZ - 4, maxZ: CLUB.entryMaxZ + 3 },
  { minX: STATION.ramp.minX - 3, maxX: 68, minZ: STATION.deck.minZ - 3, maxZ: STATION.deck.maxZ + 3 },
  { minX: 58, maxX: 68, minZ: STATION.trackMinZ - 3, maxZ: STATION.trackMaxZ + 3 },
  { minX: PLAZA.minX - 4, maxX: PLAZA.maxX + 4, minZ: PLAZA.minZ - 4, maxZ: PLAZA.maxZ + 2 },
  { minX: PAWN.minX - 4, maxX: PAWN.maxX + 4, minZ: PAWN.minZ - 4, maxZ: PAWN.maxZ + 4 },
  { minX: PIER.minX - 6, maxX: PIER.maxX + 6, minZ: PIER.rampMinZ - 4, maxZ: PIER.maxZ + 6 },
  // Seawall promenade from the South avenue west to the pier entrance
  { minX: PIER.minX - 2, maxX: ROAD_HALF + 4, minZ: 29, maxZ: 36 },
  // Harbor water
  { minX: -80, maxX: 80, minZ: 35, maxZ: 200 },
];

function overlaps(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

function layoutSkyline() {
  const r = rng(42);
  const towers = [];
  const step = 12.5;
  for (let gx = -9; gx <= 9; gx++) {
    for (let gz = -9; gz <= 9; gz++) {
      const x = gx * step + (r() - 0.5) * 4.2;
      const z = gz * step + (r() - 0.5) * 4.2;
      const style = Math.floor(r() * 3);
      const w = 5.4 + r() * 4.4;
      const d = 5.2 + r() * 4.2;
      const rad = Math.hypot(x, z);
      const h = 8 + r() * 11 + Math.max(0, rad - 46) * 0.34 + (r() > 0.8 && rad > 52 ? 10 + r() * 16 : 0);
      const rotY = (r() > 0.5 ? 0 : Math.PI / 2) + (r() - 0.5) * 0.12;
      const setback = h > 24 && r() < 0.48 ? { w: 0.64 + r() * 0.14, d: 0.64 + r() * 0.14, h: 5 + r() * 10 } : null;
      const extras = { penthouse: r() < 0.65, antenna: r() < 0.35 ? 6 + r() * 9 : 0, crown: r() < 0.12, crownColor: r(), gap: r() < 0.14 };

      if (rad < 27 || rad > 118 || extras.gap) continue;
      if (z > 28 && Math.abs(x) < 58) continue;
      const hx = Math.abs(Math.cos(rotY)) * (w / 2) + Math.abs(Math.sin(rotY)) * (d / 2);
      const hz = Math.abs(Math.sin(rotY)) * (w / 2) + Math.abs(Math.cos(rotY)) * (d / 2);
      const box = { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz };
      if (Math.abs(x) - hx < ROAD_HALF + 3 || Math.abs(z) - hz < ROAD_HALF + 3) continue;
      if (keepClear.some((k) => overlaps(box, k))) continue;
      if (Math.hypot(x - STAGE.center[0], z - STAGE.center[1]) < 18) continue;

      const topY = setback ? h + setback.h : h;
      towers.push({ x, z, w, d, h, rotY, style, setback, topY, extras, box: { ...box, height: topY } });
    }
  }
  return towers;
}

const towers = layoutSkyline();

/** Every solid building footprint in the city, for player slide collision + camera clamping. */
export const buildingAABBs = [...towers.map((t) => t.box), ...spaceColliders, TONEARM_BOX];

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

function groundDecal(parent, tex, x, z, size, opacity, y = 0.03) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// ---------- Golden-hour sky dome ----------
function buildSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vP;
      void main() {
        vP = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vP;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 dir = normalize(vP);
        float h = dir.y;
        vec3 hor = vec3(0.91, 0.58, 0.29);
        vec3 peach = vec3(0.85, 0.47, 0.33);
        vec3 rose = vec3(0.48, 0.30, 0.36);
        vec3 plum = vec3(0.17, 0.11, 0.18);
        vec3 night = vec3(0.05, 0.04, 0.08);
        vec3 col = mix(hor, peach, smoothstep(-0.02, 0.07, h));
        col = mix(col, rose, smoothstep(0.06, 0.17, h));
        col = mix(col, plum, smoothstep(0.15, 0.3, h));
        col = mix(col, night, smoothstep(0.28, 0.62, h));
        // Low sun glow toward the west horizon
        float sun = max(dot(dir, normalize(vec3(-0.8, 0.06, -0.6))), 0.0);
        col += vec3(1.0, 0.62, 0.32) * pow(sun, 18.0) * 0.45 * (1.0 - smoothstep(0.0, 0.3, h));
        col += (hash(gl_FragCoord.xy * 0.5) - 0.5) * 0.016;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(620, 48, 24), mat);
  sky.renderOrder = -2;
  return sky;
}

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
function buildStreets() {
  const grp = new THREE.Group();
  const groundMat = new THREE.MeshStandardMaterial({ map: asphaltTexture(), color: "#8a7a80", roughness: 0.42, metalness: 0.25 });
  const ground = addMesh(grp, new THREE.PlaneGeometry(920, 920), groundMat, [0, 0, 0], [-Math.PI / 2, 0, 0], false);
  ground.name = "city-ground";

  const roadMat = new THREE.MeshStandardMaterial({ color: "#2a2228", roughness: 0.16, metalness: 0.55 });
  const walkTex = concreteTexture({ repeat: [1, 12] });
  const walkMat = new THREE.MeshStandardMaterial({ map: walkTex, color: "#b09a92", roughness: 0.5, metalness: 0.1 });
  const pavingMat = new THREE.MeshStandardMaterial({ map: concreteTexture({ repeat: [6, 6], seed: 31 }), color: "#a8928a", roughness: 0.45 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: "#e9dcc6", roughness: 0.5, emissive: new THREE.Color("#3a2c20") });

  // Plaza paving + ring road around the vinyl
  addMesh(grp, new THREE.RingGeometry(VINYL_RADIUS - 0.2, RING[0], 96), pavingMat, [0, 0.02, 0], [-Math.PI / 2, 0, 0], false);
  addMesh(grp, new THREE.RingGeometry(RING[0], RING[1], 96), roadMat, [0, 0.015, 0], [-Math.PI / 2, 0, 0], false);
  addMesh(grp, new THREE.RingGeometry(RING[1], RING[1] + 1.6, 96), pavingMat, [0, 0.03, 0], [-Math.PI / 2, 0, 0], false);

  const lampTex = glowTexture(palette.sunsetAmber);
  const poleMat = new THREE.MeshStandardMaterial({ color: "#2a2326", metalness: 0.7, roughness: 0.4 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffc27e").multiplyScalar(1.6), toneMapped: false });
  const lamps = [];
  const inSpace = (x, z) => builtSpaces.some((s) => x > s.bounds.minX - 1 && x < s.bounds.maxX + 1 && z > s.bounds.minZ - 1 && z < s.bounds.maxZ + 1);
  const lampAllowed = (x, z) => !inSpace(x, z) && z <= 34 && z >= -37;

  // East & West avenues run out to 70; the South avenue meets the seawall promenade and the
  // North avenue opens straight into the rain plaza.
  const armEnd = (along, sign) => (along === "x" ? 70 : sign === 1 ? 35.5 : 38);
  for (let arm = 0; arm < 4; arm++) {
    const along = arm % 2 === 0 ? "x" : "z";
    const sign = arm < 2 ? 1 : -1;
    const end = armEnd(along, sign);
    const len = end - RING[1];
    const mid = (RING[1] + end) / 2;
    const g = new THREE.Group();
    // Local +x maps to world +x (East/West) or world +z (South/North), mirrored by sign.
    g.rotation.y = along === "x" ? 0 : -Math.PI / 2;
    g.scale.x = sign;
    addMesh(g, new THREE.PlaneGeometry(len, ROAD_HALF * 2), roadMat, [mid, 0.015, 0], [-Math.PI / 2, 0, 0], false);
    for (const side of [-1, 1]) {
      addMesh(g, new THREE.BoxGeometry(len, 0.08, 2.5), walkMat, [mid, 0.04, side * (ROAD_HALF + 1.25)], [0, 0, 0], false);
    }
    for (let d = RING[1] + 7; d < end - 1; d += 4.5) addMesh(g, new THREE.PlaneGeometry(2, 0.14), stripeMat, [d, 0.025, 0], [-Math.PI / 2, 0, 0], false);
    for (let i = -3; i <= 3; i++) addMesh(g, new THREE.PlaneGeometry(2.6, 0.55), stripeMat, [RING[1] + 2.2, 0.026, i * 1.1], [-Math.PI / 2, 0, 0], false);
    grp.add(g);
    for (let d = RING[1] + 5; d < Math.min(68, end - 2); d += 14) {
      for (const side of [-1, 1]) {
        const lx = along === "x" ? sign * d : side * (ROAD_HALF + 1.6);
        const lz = along === "x" ? side * (ROAD_HALF + 1.6) : sign * d;
        if (lampAllowed(lx, lz)) lamps.push([lx, lz, along === "x" ? -side : 0, along === "z" ? -side : 0]);
      }
    }
  }

  // Record-shop forecourt between the avenue and its wide entrance
  addMesh(grp, new THREE.PlaneGeometry(SHOP.maxX - SHOP.minX + 2, -ROAD_HALF - 2.5 - SHOP.maxZ), pavingMat, [(SHOP.minX + SHOP.maxX) / 2, 0.022, (SHOP.maxZ - ROAD_HALF - 2.5) / 2], [-Math.PI / 2, 0, 0], false);

  for (const [x, z, ox, oz] of lamps) {
    const lamp = new THREE.Group();
    lamp.position.set(x, 0, z);
    addMesh(lamp, new THREE.CylinderGeometry(0.08, 0.12, 5.2, 8), poleMat, [0, 2.6, 0]);
    addMesh(lamp, new THREE.BoxGeometry(0.08, 0.08, 1.2), poleMat, [ox * 0.55, 5.15, oz * 0.55], [0, Math.atan2(ox, oz), 0], false);
    addMesh(lamp, new THREE.SphereGeometry(0.2, 12, 8), bulbMat, [ox * 1.1, 5.0, oz * 1.1], [0, 0, 0], false);
    grp.add(lamp);
    groundDecal(grp, lampTex, x + ox * 1.1, z + oz * 1.1, 7, 0.32);
  }

  // Rain puddles: glossy mirror-like patches on the roads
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
    if ((arm === 1 && d > 33.5) || (arm === 3 && d > 36)) continue;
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
function buildGlassSkyline() {
  const grp = new THREE.Group();
  const styles = [
    glassFacadeTextures({ seed: 1, glassTint: "#3a3442", mullionColor: "#16121a", accentColor: palette.sunsetAmber, cols: 8, rows: 16, litChance: 0.44 }),
    glassFacadeTextures({ seed: 2, glassTint: "#4a3a36", mullionColor: "#1a1414", accentColor: palette.dustyRose, cols: 6, rows: 14, litChance: 0.38 }),
    glassFacadeTextures({ seed: 3, glassTint: "#2e4446", mullionColor: "#111818", accentColor: palette.seafoam, cols: 10, rows: 18, litChance: 0.42 }),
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

  for (let s = 0; s < 3; s++) {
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
  instanced(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color("#d9614a").multiplyScalar(1.4), toneMapped: false }), tall, (t) => {
    dummy.position.set(t.x, t.topY + t.extras.antenna + 1.3, t.z);
    dummy.scale.set(1, 1, 1);
  });

  // Soft, sparse warm crown lights on a few towers
  const crownColors = [palette.sunsetAmber, palette.apricot, palette.terracotta, palette.seafoam];
  for (const t of towers.filter((tw) => tw.extras.crown)) {
    const color = crownColors[Math.floor(t.extras.crownColor * crownColors.length)];
    const g = new THREE.Group();
    g.position.set(t.x, t.topY + 0.1, t.z);
    g.rotation.y = t.rotY;
    const w = t.setback ? t.w * t.setback.w : t.w;
    const d = t.setback ? t.d * t.setback.d : t.d;
    addMesh(g, new THREE.BoxGeometry(w + 0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.2), toneMapped: false }), [0, 0, d / 2], [0, 0, 0], false);
    grp.add(g);
  }
  return grp;
}

// ---------- Intro showcase stage ----------
function buildIntroStage() {
  const grp = new THREE.Group();
  grp.name = "intro-stage";
  grp.position.set(STAGE.center[0], 0, STAGE.center[1]);
  grp.rotation.y = STAGE.yaw;
  const M = getInstrumentMaterials();
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture({ light: "#5a3a26", dark: "#24150c", lines: 75, seed: 55, repeat: [3, 1] }), roughness: 0.5 });
  const W = STAGE.halfW * 2;
  const D = STAGE.halfD * 2;
  addMesh(grp, new THREE.BoxGeometry(W, STAGE.height, D), wood, [0, STAGE.height / 2, 0]);
  addMesh(grp, new THREE.BoxGeometry(W - 0.6, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: new THREE.Color(palette.sunsetAmber).multiplyScalar(1.3), toneMapped: false }), [0, STAGE.height * 0.55, D / 2 + 0.05], [0, 0, 0], false);
  addMesh(grp, new THREE.BoxGeometry(W + 0.1, 0.07, 0.08), M.chrome, [0, STAGE.height + 0.02, -D / 2], [0, 0, 0], false);

  const y = STAGE.height;
  const place = (obj, x, z, rot = 0) => {
    obj.position.set(x, y, z);
    obj.rotation.y = rot;
    grp.add(obj);
  };
  place(buildStratStyleGuitar(5.2), -6.5, 2.6, 0.2);
  place(buildPBassStyleBass(5.2), 0.4, 3.2, -0.12);
  place(buildComboAmp(4.2), -9.4, -2.6, 0.3);
  place(buildHeadAndCab(4.4), -3.6, -3.6, 0.1);
  const drums = buildDrumKit();
  drums.scale.setScalar(0.62);
  place(drums, 5, -2.4, -0.25);
  place(buildElectricPiano(1.3), 9.2, 1.8, -0.45);

  const key = new THREE.PointLight("#ffb77a", 70, 30, 1.6);
  key.position.set(0, 9, 6);
  grp.add(key);
  return grp;
}

export function buildCityWorld() {
  const root = new THREE.Group();
  root.add(buildSky());
  root.add(buildStarField());
  root.add(buildStreets());
  const plaza = buildVinylPlaza();
  root.add(plaza.group);
  root.add(buildGlassSkyline());
  root.add(buildIntroStage());
  const spaces = buildSpaces();
  root.add(spaces.group);
  return {
    root,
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
    shopRoof: spaces.shopRoof,
    laundromatRoof: spaces.laundromatRoof,
    clubRoof: spaces.clubRoof,
    pawnRoof: spaces.pawnRoof,
    stationCanopy: spaces.stationCanopy,
    washerDrums: spaces.washerDrums,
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
