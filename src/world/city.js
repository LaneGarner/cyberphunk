import * as THREE from "three";
import { palette, stems } from "../config.js";
import {
  asphaltTexture,
  vinylTexture,
  woodTexture,
  glassFacadeTextures,
  rng,
} from "./textures.js";
import {
  getInstrumentMaterials,
  buildStratStyleGuitar,
  buildPBassStyleBass,
  buildDrumKit,
  buildElectricPiano,
  buildFunkSynth,
  buildAmpStack,
  buildSpeakerCab,
  buildWahPedal,
  buildMicStand,
} from "./instruments.js";

function addMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function neonRing(radius, color, tubeRadius = 0.08, intensity = 2.4) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: new THREE.Color(color),
    emissiveIntensity: intensity,
    roughness: 0.2,
    toneMapped: false,
  });
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tubeRadius, 12, 128), mat);
  m.rotation.x = Math.PI / 2;
  return m;
}

function neonBar(length, color, radius = 0.055, intensity = 2.5) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: new THREE.Color(color),
    emissiveIntensity: intensity,
    roughness: 0.2,
    toneMapped: false,
  });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 8), mat);
  m.rotation.z = Math.PI / 2;
  return m;
}

// ---- DUSK SKY DOME (warm plum-to-peach sunset horizon + starfield) ----
function buildSky() {
  const geo = new THREE.SphereGeometry(620, 32, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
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
        float h = normalize(vP).y;
        vec3 top = vec3(0.055, 0.032, 0.11);
        vec3 upper = vec3(0.24, 0.095, 0.21);
        vec3 mid = vec3(0.56, 0.24, 0.25);
        vec3 hor = vec3(0.86, 0.48, 0.26);
        vec3 col = mix(hor, mid, smoothstep(-0.02, 0.14, h));
        col = mix(col, upper, smoothstep(0.12, 0.36, h));
        col = mix(col, top, smoothstep(0.32, 0.72, h));
        // Subtle warm sunset glow band
        float sunGlow = exp(-pow(h - 0.05, 2.0) * 90.0) * 0.18;
        col += vec3(1.0, 0.65, 0.35) * sunGlow;
        // Subtle analog grain
        float grain = (hash(gl_FragCoord.xy * 0.5) - 0.5) * 0.022;
        col += grain;
        // Subtle stars in upper sky
        vec2 uv = vec2(atan(vP.z, vP.x), h) * 180.0;
        vec2 cell = floor(uv);
        float s = hash(cell);
        if (s > 0.986 && h > 0.16) {
          vec2 f = fract(uv) - 0.5;
          float d = length(f);
          col += vec3(1.0, 0.92, 0.84) * smoothstep(0.18, 0.0, d) * (s - 0.986) * 38.0;
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

// ---- WET ASPHALT GROUND & NEON AVENUES ----
function buildGroundAndStreets() {
  const grp = new THREE.Group();
  const groundMat = new THREE.MeshStandardMaterial({
    map: asphaltTexture(),
    color: "#8e8094",
    roughness: 0.36,
    metalness: 0.32,
  });
  const plane = addMesh(grp, new THREE.PlaneGeometry(920, 920), groundMat, [0, 0, 0], [-Math.PI / 2, 0, 0], false);
  plane.name = "city-ground";

  // Glowing radial avenues from vinyl plaza to each district
  for (const s of stems) {
    const [x, z] = s.position;
    const len = Math.hypot(x, z);
    const a = Math.atan2(x, z);
    const lineMat = new THREE.MeshStandardMaterial({
      color: "#201018",
      emissive: new THREE.Color(s.color),
      emissiveIntensity: 1.8,
      roughness: 0.4,
    });
    for (const off of [-1.7, 1.7]) {
      const line = addMesh(grp, new THREE.PlaneGeometry(0.13, len - 17), lineMat, [0, 0, 0], [-Math.PI / 2, 0, 0], false);
      line.position.set(x / 2 + Math.cos(a) * off, 0.02, z / 2 - Math.sin(a) * off);
      line.rotation.z = -a;
    }
  }

  // Urban street grid bands
  const roadMat = new THREE.MeshStandardMaterial({
    color: "#1b1622",
    roughness: 0.55,
    metalness: 0.2,
    transparent: true,
    opacity: 0.42,
  });
  for (let i = -8; i <= 8; i++) {
    const p = i * 13 + 6.5;
    for (const horiz of [false, true]) {
      const m = addMesh(grp, new THREE.PlaneGeometry(240, 3.4), roadMat, [0, 0, 0], [-Math.PI / 2, 0, 0], false);
      if (horiz) m.position.set(0, 0.012, p);
      else {
        m.position.set(p, 0.012, 0);
        m.rotation.z = Math.PI / 2;
      }
    }
  }
  return grp;
}

// ---- GIANT VINYL RECORD PLAZA (with hidden portal at the center spindle!) ----
function buildVinylPlaza() {
  const grp = new THREE.Group();
  const M = getInstrumentMaterials();
  const R = 15;

  const sideMat = new THREE.MeshStandardMaterial({ color: "#0c0910", roughness: 0.28, metalness: 0.25 });
  const topMat = new THREE.MeshPhysicalMaterial({
    map: vinylTexture(),
    roughness: 0.24,
    metalness: 0.12,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.01, 0.65, 128), [sideMat, topMat, sideMat]);
  disc.position.y = 0.325;
  disc.receiveShadow = true;
  disc.castShadow = true;
  disc.name = "vinyl-disc";
  grp.add(disc);

  // Outer magenta neon rim + inner amber label ring
  const outerRing = neonRing(R + 0.85, palette.magenta, 0.09, 2.5);
  outerRing.position.y = 0.09;
  grp.add(outerRing);

  const labelRing = neonRing(R * 0.34, palette.amber, 0.055, 2.2);
  labelRing.position.y = 0.68;
  grp.add(labelRing);

  // Subtle strange portal vortex ring right around the spindle (leads to the hidden PR 1 world)
  const portalRing = neonRing(2.1, "#ff69b4", 0.045, 2.8);
  portalRing.position.y = 0.69;
  portalRing.name = "hidden-portal-ring";
  grp.add(portalRing);

  // Chrome spindle
  addMesh(grp, new THREE.CylinderGeometry(0.18, 0.18, 1.5, 16), M.chrome, [0, 1.05, 0]);

  // Turntable tonearm resting on the grooves
  const arm = new THREE.Group();
  addMesh(arm, new THREE.CylinderGeometry(1.15, 1.35, 1.4, 24), M.blackMetal, [0, 0.7, 0]);
  addMesh(arm, new THREE.CylinderGeometry(0.72, 0.72, 0.5, 24), M.chrome, [0, 1.6, 0]);
  addMesh(arm, new THREE.CylinderGeometry(0.15, 0.15, 13.5, 12), M.chrome, [0, 1.9, 6.2], [Math.PI / 2 - 0.02, 0, 0]);
  addMesh(arm, new THREE.BoxGeometry(0.72, 0.36, 1.65), M.blackMetal, [0, 1.75, 13.0]);
  addMesh(arm, new THREE.CylinderGeometry(0.55, 0.55, 0.9, 20), M.chrome, [0, 1.9, -1.3], [Math.PI / 2, 0, 0]);
  arm.position.set(R + 2.2, 0, -R - 1.2);
  arm.rotation.y = -2.35;
  grp.add(arm);

  return grp;
}

// ---- REALISTIC INSTANCED GLASS-CURTAIN-WALL SKYSCRAPERS ----
function buildGlassSkyline() {
  const grp = new THREE.Group();
  const r = rng(42);

  // 3 distinct realistic glass architectural styles
  const styles = [
    glassFacadeTextures({ seed: 1, glassTint: "#28466a", mullionColor: "#11161f", accentColor: "#ff9e5e", cols: 8, rows: 16, litChance: 0.44 }),
    glassFacadeTextures({ seed: 2, glassTint: "#3c324e", mullionColor: "#16131c", accentColor: "#ff66b2", cols: 6, rows: 14, litChance: 0.38 }),
    glassFacadeTextures({ seed: 3, glassTint: "#204b56", mullionColor: "#101a1e", accentColor: "#56e6dc", cols: 10, rows: 18, litChance: 0.46 }),
  ];

  const roofMat = new THREE.MeshStandardMaterial({ color: "#171a22", roughness: 0.65, metalness: 0.45 });
  const glassMaterials = styles.map((tex) => {
    const facadeMat = new THREE.MeshPhysicalMaterial({
      map: tex.map,
      roughnessMap: tex.roughnessMap,
      emissiveMap: tex.emissiveMap,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 1.25,
      roughness: 0.34,
      metalness: 0.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 1.0,
    });
    // BoxGeometry material order: +x, -x, +y (roof), -y, +z, -z
    return [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat];
  });

  const districtCenters = stems.map((s) => s.position);

  // Collect tower descriptors per glass style so we can render them with InstancedMesh!
  const buckets = [[], [], []];
  const setbacks = [[], [], []];
  const penthouses = [];
  const antennas = [];
  const beacons = [];
  const neonAccents = [];

  const accentPalette = [palette.orange, palette.magenta, palette.teal, palette.violet, palette.amber];
  const step = 12.5;

  for (let gx = -9; gx <= 9; gx++) {
    for (let gz = -9; gz <= 9; gz++) {
      const x = gx * step + (r() - 0.5) * 4.2;
      const z = gz * step + (r() - 0.5) * 4.2;
      const rad = Math.hypot(x, z);
      // Keep central vinyl plaza & outer boundary clean
      if (rad < 25 || rad > 118) continue;
      // Leave a wide foreground sightline corridor so the vinyl plaza and all 4 districts read clearly
      if (z > 28 && Math.abs(x) < 58) continue;
      // Keep the immediate inner plaza ring clear of tall obstructions
      if (rad < 34 && z > 0) continue;
      // Random gaps for streets & plazas
      if (r() < 0.14) continue;

      // Clear buffer around each of the 4 instrument stages
      let tooClose = false;
      for (const [dx, dz] of districtCenters) {
        if (Math.hypot(x - dx, z - dz) < 16.5) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const styleIdx = Math.floor(r() * 3);
      const w = 5.4 + r() * 4.4;
      const d = 5.2 + r() * 4.2;
      // Realistic skyline stepping: mid-rises near the districts, tall glass skyscrapers further out
      const h = 10 + r() * 14 + Math.max(0, rad - 42) * 0.46 + (r() > 0.76 && rad > 46 ? 14 + r() * 18 : 0);
      const rotY = (r() > 0.5 ? 0 : Math.PI / 2) + (r() - 0.5) * 0.12;

      buckets[styleIdx].push({ x, z, w, h, d, rotY });

      let topY = h;
      // ~45% of tall towers get a realistic stepped upper glass setback
      if (h > 24 && r() < 0.48) {
        const sw = w * (0.64 + r() * 0.14);
        const sd = d * (0.64 + r() * 0.14);
        const sh = 5 + r() * 10;
        setbacks[styleIdx].push({ x, y: h + sh / 2, z, w: sw, h: sh, d: sd, rotY });
        topY = h + sh;
      }

      // Rooftop mechanical penthouse
      if (r() < 0.65) {
        penthouses.push({ x, y: topY + 0.9, z, w: w * 0.36, h: 1.8, d: d * 0.36, rotY });
      }

      // Tall chrome spire + red aviation beacon on selected skyscrapers
      if (topY > 30 && r() < 0.35) {
        const antH = 6 + r() * 9;
        antennas.push({ x, y: topY + antH / 2 + 1.2, z, h: antH });
        beacons.push({ x, y: topY + antH + 1.3, z });
      }

      // Subtle cyberpunk-funk neon crown rim on ~32% of buildings
      if (r() < 0.32) {
        neonAccents.push({
          x,
          y: topY + 0.12,
          z,
          w: w + 0.12,
          d: d + 0.12,
          rotY,
          color: accentPalette[Math.floor(r() * accentPalette.length)],
        });
      }
    }
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const dummy = new THREE.Object3D();

  // Instanced main glass towers + setbacks
  for (let s = 0; s < 3; s++) {
    const items = buckets[s];
    if (items.length > 0) {
      const inst = new THREE.InstancedMesh(unitBox, glassMaterials[s], items.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      items.forEach((b, i) => {
        dummy.position.set(b.x, b.h / 2, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      grp.add(inst);
    }

    const sets = setbacks[s];
    if (sets.length > 0) {
      const inst = new THREE.InstancedMesh(unitBox, glassMaterials[s], sets.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      sets.forEach((b, i) => {
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      grp.add(inst);
    }
  }

  // Instanced rooftop mechanical penthouses
  if (penthouses.length > 0) {
    const phMat = new THREE.MeshStandardMaterial({ color: "#1c202a", roughness: 0.55, metalness: 0.5 });
    const inst = new THREE.InstancedMesh(unitBox, phMat, penthouses.length);
    penthouses.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(p.w, p.h, p.d);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    grp.add(inst);
  }

  // Instanced spire antennas + aviation beacons
  if (antennas.length > 0) {
    const antGeo = new THREE.CylinderGeometry(0.04, 0.14, 1, 6);
    const antMat = new THREE.MeshStandardMaterial({ color: "#cfd6e0", metalness: 0.9, roughness: 0.25 });
    const inst = new THREE.InstancedMesh(antGeo, antMat, antennas.length);
    antennas.forEach((a, i) => {
      dummy.position.set(a.x, a.y, a.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, a.h, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    grp.add(inst);
  }

  if (beacons.length > 0) {
    const bGeo = new THREE.SphereGeometry(0.24, 8, 8);
    const bMat = new THREE.MeshStandardMaterial({
      color: "#ff2a44",
      emissive: new THREE.Color("#ff2244"),
      emissiveIntensity: 3.0,
      toneMapped: false,
    });
    const inst = new THREE.InstancedMesh(bGeo, bMat, beacons.length);
    beacons.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    grp.add(inst);
  }

  // Subtle neon crown bars on selected towers
  for (const n of neonAccents) {
    const g = new THREE.Group();
    g.position.set(n.x, n.y, n.z);
    g.rotation.y = n.rotY;
    const bar = neonBar(n.w, n.color, 0.065, 2.2);
    bar.position.set(0, 0, n.d / 2);
    g.add(bar);
    grp.add(g);
  }

  return grp;
}

// ---- STAGE PLATFORM ----
function buildStage(w, d, color) {
  const M = getInstrumentMaterials();
  const grp = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTexture({ light: "#3d261a", dark: "#160d09", lines: 75, seed: 55 }),
    color: "#362520",
    roughness: 0.48,
    metalness: 0.08,
  });
  addMesh(grp, new THREE.BoxGeometry(w, 0.78, d), woodMat, [0, 0.39, 0]);
  // Chrome rails around stage perimeter
  for (const sz of [-1, 1]) addMesh(grp, new THREE.BoxGeometry(w + 0.1, 0.08, 0.09), M.chrome, [0, 0.8, sz * (d / 2)], [0, 0, 0], false);
  for (const sx of [-1, 1]) addMesh(grp, new THREE.BoxGeometry(0.09, 0.08, d + 0.1), M.chrome, [sx * (w / 2), 0.8, 0], [0, 0, 0], false);
  // Neon strip along the front lip
  const strip = neonBar(w - 0.6, color, 0.06, 2.8);
  strip.position.set(0, 0.46, d / 2 + 0.06);
  grp.add(strip);
  return grp;
}

// ---- FOUR INSTRUMENT DISTRICTS ----
function buildGuitarDistrict() {
  const grp = new THREE.Group();
  grp.add(buildStage(20, 15, palette.orange));

  // Realistic Stratocaster-style sunburst guitar on low display stand
  const guitar = buildStratStyleGuitar(8.4);
  guitar.position.set(-0.6, 0.8, 0.8);
  guitar.rotation.y = -0.35;
  grp.add(guitar);

  // Wah pedal + coiled instrument cable + mic stand
  const wah = buildWahPedal(1.8);
  wah.position.set(6.0, 0.8, 4.0);
  wah.rotation.y = -0.4;
  grp.add(wah);

  const mic = buildMicStand();
  mic.position.set(7.6, 0.8, 1.4);
  grp.add(mic);

  // Backline amp stacks
  const s1 = buildAmpStack(1.35, "gold");
  s1.position.set(-6.4, 0.8, -5.0);
  s1.rotation.y = 0.25;
  grp.add(s1);

  const s2 = buildAmpStack(1.15, "silver");
  s2.position.set(-1.6, 0.8, -5.6);
  s2.rotation.y = 0.04;
  grp.add(s2);

  const s3 = buildAmpStack(1.5, "oxblood");
  s3.position.set(6.2, 0.8, -4.6);
  s3.rotation.y = -0.28;
  grp.add(s3);

  return grp;
}

function buildDrumsDistrict() {
  const grp = new THREE.Group();
  grp.add(buildStage(20, 16, palette.magenta));
  const kit = buildDrumKit();
  kit.position.set(0, 0.8, 0.4);
  kit.rotation.y = 0.35;
  grp.add(kit);
  return grp;
}

function buildKeysDistrict() {
  const grp = new THREE.Group();
  grp.add(buildStage(20, 15, palette.teal));

  const ep = buildElectricPiano(1.75);
  ep.position.set(-1.4, 0.8, 1.6);
  ep.rotation.y = 0.28;
  grp.add(ep);

  const synth = buildFunkSynth(1.55);
  synth.position.set(5.4, 0.8, -2.0);
  synth.rotation.y = -0.58;
  grp.add(synth);

  // Vintage rotary speaker cabinet beside the electric piano
  const leslieBottom = buildSpeakerCab(3.2, 4.0, 2.4, "oxblood");
  leslieBottom.position.set(-6.8, 0.8 + 2.0, -4.2);
  leslieBottom.rotation.y = 0.35;
  grp.add(leslieBottom);

  const leslieTop = buildSpeakerCab(3.2, 2.2, 2.4, "oxblood");
  leslieTop.position.set(-6.8, 0.8 + 5.1, -4.2);
  leslieTop.rotation.y = 0.35;
  grp.add(leslieTop);

  return grp;
}

function buildBassDistrict() {
  const grp = new THREE.Group();
  grp.add(buildStage(20, 15, palette.violet));

  // Realistic Precision-Bass-style Olympic White + tortoiseshell bass on low display stand
  const bass = buildPBassStyleBass(8.0);
  bass.position.set(-0.4, 0.8, 1.0);
  bass.rotation.y = 0.3;
  grp.add(bass);

  // Twin tall silver-grille bass stacks
  const s1 = buildAmpStack(1.65, "silver");
  s1.position.set(-6.4, 0.8, -4.8);
  s1.rotation.y = 0.28;
  grp.add(s1);

  const s2 = buildAmpStack(1.65, "silver");
  s2.position.set(5.8, 0.8, -4.8);
  s2.rotation.y = -0.28;
  grp.add(s2);

  return grp;
}

export function buildCityWorld() {
  const root = new THREE.Group();
  root.add(buildSky());
  root.add(buildGroundAndStreets());
  root.add(buildVinylPlaza());
  root.add(buildGlassSkyline());

  const builders = {
    guitar: buildGuitarDistrict,
    drums: buildDrumsDistrict,
    keys: buildKeysDistrict,
    bass: buildBassDistrict,
  };

  for (const s of stems) {
    const fn = builders[s.id];
    if (!fn) continue;
    const d = fn();
    d.position.set(s.position[0], 0, s.position[1]);
    root.add(d);
  }

  return root;
}
