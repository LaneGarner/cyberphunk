import * as THREE from "three";
import { concreteTexture, glowTexture } from "./textures.js";
import { FOUNTAINS, FOUNTAIN_WALL, FOUNTAIN_SOUND, fountainBoxes } from "./cityLayout.js";

// Stone fountains: an octagonal basin (solid, see cityLayout.js fountainBoxes), a central
// column with one or two tiered bowls, a particle spray from the top, thin overflow
// curtains falling from each bowl and rippling water in the basin and bowls. One shared
// uniform set drives the animation: CityScene advances uTime (held still for reduced
// motion, where the spray also thins out via uCalm). Positions are exported for the map
// and the water ambience in the audio engine.

export { FOUNTAINS, FOUNTAIN_SOUND, fountainBoxes };

/** Distance from (x, z) to the nearest fountain's centre, and that fountain. */
export function nearestFountain(x, z) {
  let best = null;
  let d = Infinity;
  for (const f of FOUNTAINS) {
    const h = Math.hypot(x - f.x, z - f.z);
    if (h < d) {
      d = h;
      best = f;
    }
  }
  return { fountain: best, distance: d };
}

const WATER_Y = FOUNTAIN_WALL - 0.14;
const SPRAY_PER_FOUNTAIN = 260;

export function createFountainUniforms() {
  return { uTime: { value: 0 }, uCalm: { value: 0 } };
}

// Bowl heights and radii for a fountain's tiers (bottom to top).
function tierLayout(f) {
  const out = [];
  for (let i = 0; i < f.tiers; i++) {
    const t = f.tiers === 1 ? 0.55 : 0.45 + i * 0.35;
    out.push({ y: f.height * t, r: f.radius * (f.tiers === 1 ? 0.42 : 0.55 - i * 0.22) });
  }
  return out;
}

// Ripples: concentric rings travelling out from the centre, perturbing the surface normal.
function rippleWater(uniforms, { color = "#1d3236", strength = 0.22, freq = 7.0 } = {}) {
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.06, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.2, transparent: true, opacity: 0.92 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uCalm = uniforms.uCalm;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vRipple;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRipple = position.xy;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vRipple;\nuniform float uTime;\nuniform float uCalm;")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        float rr = length(vRipple);
        float rw = cos(rr * ${freq.toFixed(2)} - uTime * 3.2) + 0.5 * cos(rr * ${(freq * 2.3).toFixed(2)} - uTime * 5.1 + 1.7);
        vec2 rg = rr > 0.001 ? vRipple / rr * rw * ${strength.toFixed(3)} * mix(1.0, 0.35, uCalm) : vec2(0.0);
        normal = normalize(normal + (viewMatrix * vec4(rg.x, 0.0, -rg.y, 0.0)).xyz);`,
      );
  };
  mat.customProgramCacheKey = () => `fountain-ripple-${strength}-${freq}`;
  return mat;
}

// Spray: every particle flies a parabola from the top jet to the water and loops; the
// whole arc is computed in the vertex shader from uTime, so no per-frame CPU work.
function sprayPoints(uniforms) {
  const pos = [];
  const seed = [];
  for (const f of FOUNTAINS) {
    const tiers = tierLayout(f);
    const top = tiers[tiers.length - 1];
    const jetY = f.height;
    for (let i = 0; i < SPRAY_PER_FOUNTAIN; i++) {
      const a = (i / SPRAY_PER_FOUNTAIN) * Math.PI * 2 * 7.31;
      // Origin, landing radius (into the top bowl or out over it), phase, size.
      pos.push(f.x, jetY, f.z);
      const land = i % 3 === 0 ? top.r * (0.4 + 0.5 * ((i * 0.618) % 1)) : top.r + 0.15 + ((i * 0.377) % 1) * (f.radius * 0.35);
      const drop = i % 3 === 0 ? jetY - top.y : jetY - WATER_Y;
      seed.push(a, land, (i * 0.61803) % 1, drop);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...uniforms, uColor: { value: new THREE.Color("#f4ece0") }, uScale: { value: Math.min(2, window.devicePixelRatio || 1) * 1500 } },
    vertexShader: `
      attribute vec4 seed;
      uniform float uTime;
      uniform float uCalm;
      uniform float uScale;
      varying float vA;
      void main() {
        float t = fract(uTime * 0.55 + seed.z);
        float rise = 0.55;
        // Up then down: peak 0.55 above the jet, landing seed.w below it.
        float h = 4.0 * rise * t * (1.0 - t) * (1.0 - t) - seed.w * t * t;
        vec3 p = position + vec3(cos(seed.x) * seed.y * t, h, sin(seed.x) * seed.y * t);
        vA = (1.0 - smoothstep(0.75, 1.0, t)) * mix(0.8, 0.35, uCalm);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = min(uScale * 0.06 / -mv.z, 24.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, d) * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.name = "fountain-spray";
  return pts;
}

// Thin sheet of falling water round a bowl rim: streaks scroll downward.
function curtainMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { ...uniforms, uColor: { value: new THREE.Color("#e8f0ea") } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform float uTime;
      uniform float uCalm;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float streak = 0.5 + 0.5 * sin(vUv.x * 160.0 + sin(vUv.x * 23.0) * 3.0);
        float flow = 0.5 + 0.5 * sin((vUv.y + uTime * 1.6) * 26.0 + vUv.x * 40.0);
        float a = (0.18 + 0.32 * streak * flow) * smoothstep(0.0, 0.15, vUv.y) * mix(1.0, 0.6, uCalm);
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });
}

// Guitar basin outline in the fountain's own frame, as shape points (x, -z): the neck runs
// toward -z. Lower and upper bouts are circles (radius r and 0.78 r, 1.25 r apart) meeting
// at the waist; the neck (half width n) runs out to the head at distance L.
function guitarOutline(f, inset = 0) {
  const r = f.radius - inset;
  const r2 = f.radius * 0.78 - inset;
  const d = f.radius * 1.25;
  const n = 0.55 - inset;
  const hn = 0.85 - inset;
  const L = f.length - inset;
  const neckEnd = f.length - 1.6;
  const a = (d * d + r * r - r2 * r2) / (2 * d);
  const h = Math.sqrt(Math.max(r * r - a * a, 0.01));
  const pts = [];
  const arc = (cx, cz, rad, from, to, steps = 18) => {
    for (let i = 0; i <= steps; i++) {
      const t = from + ((to - from) * i) / steps;
      pts.push([cx + Math.cos(t) * rad, cz + Math.sin(t) * rad]);
    }
  };
  const waist = Math.atan2(-a, h);
  arc(0, 0, r, waist, Math.PI - waist, 28);
  const up = Math.atan2(d - a, -h);
  const neckA = Math.PI + Math.acos(Math.min(1, n / r2));
  arc(0, -d, r2, up, neckA, 12);
  pts.push([-n, -neckEnd], [-hn, -neckEnd], [-hn, -L], [hn, -L], [hn, -neckEnd], [n, -neckEnd]);
  arc(0, -d, r2, 3 * Math.PI - neckA, 2 * Math.PI + Math.atan2(d - a, h), 12);
  return pts.map(([x, z]) => new THREE.Vector2(x, -z));
}

function buildGuitarBasin(g, f, { stone, darkStone, basinWater, glowMat, add }) {
  const outer = guitarOutline(f);
  const inner = guitarOutline(f, 0.34);
  const shape = new THREE.Shape(outer);
  shape.holes.push(new THREE.Path(inner));
  const wallGeo = new THREE.ExtrudeGeometry(shape, { depth: FOUNTAIN_WALL, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 });
  wallGeo.rotateX(-Math.PI / 2);
  add(g, wallGeo, stone, 0, 0, 0);
  const pool = () => {
    const geo = new THREE.ShapeGeometry(new THREE.Shape(inner));
    geo.rotateX(-Math.PI / 2);
    return geo;
  };
  add(g, pool(), darkStone, 0, 0.06, 0, { cast: false });
  add(g, pool(), basinWater, 0, WATER_Y, 0, { cast: false }).name = "fountain-water";
  add(g, new THREE.PlaneGeometry(f.radius * 1.8, f.radius * 1.8), glowMat, 0, WATER_Y + 0.01, 0, { cast: false, rotX: -Math.PI / 2 }).renderOrder = 2;
  // Sound hole: a dark stone ring round the jet.
  add(g, new THREE.TorusGeometry(f.radius * 0.42, 0.07, 6, 28), darkStone, 0, WATER_Y + 0.03, 0, { rotX: Math.PI / 2 });
}

/** Meshes for every fountain plus the shared animation uniforms. */
export function buildFountains(glow, uniforms = createFountainUniforms()) {
  const grp = new THREE.Group();
  grp.name = "fountains";
  const stone = new THREE.MeshStandardMaterial({ map: concreteTexture({ repeat: [2, 1], seed: 641 }), color: "#b4a090", roughness: 0.7 });
  const darkStone = new THREE.MeshStandardMaterial({ color: "#4a3c38", roughness: 0.9 });
  const basinWater = rippleWater(uniforms);
  const bowlWater = rippleWater(uniforms, { strength: 0.3, freq: 11 });
  const curtain = curtainMaterial(uniforms);
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTexture("#ffb070"), transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending });
  glow.push((g) => {
    glowMat.opacity = 0.05 + 0.5 * g;
  });
  const add = (parent, geo, mat, x, y, z, { cast = true, rotX = 0, rotY = 0 } = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rotX, rotY, 0);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  for (const f of FOUNTAINS) {
    const g = new THREE.Group();
    g.name = `fountain-${f.id}`;
    g.position.set(f.x, 0, f.z);
    if (f.shape === "guitar") {
      g.rotation.y = Math.atan2(-f.neck[0], -f.neck[1]);
      buildGuitarBasin(g, f, { stone, darkStone, basinWater, glowMat, add });
      const tiers = tierLayout(f);
      add(g, new THREE.CylinderGeometry(0.22, 0.34, f.height - 0.2, 12), stone, 0, (f.height - 0.2) / 2, 0);
      tiers.forEach((t) => {
        add(g, new THREE.CylinderGeometry(t.r, t.r * 0.35, 0.36, 28), stone, 0, t.y - 0.18, 0);
        add(g, new THREE.CircleGeometry(t.r - 0.08, 28), bowlWater, 0, t.y + 0.012, 0, { cast: false, rotX: -Math.PI / 2 });
        const drop = t.y - WATER_Y - 0.02;
        add(g, new THREE.CylinderGeometry(t.r + 0.02, t.r + 0.1, drop, 40, 1, true), curtain, 0, WATER_Y + drop / 2, 0, { cast: false }).renderOrder = 3;
      });
      grp.add(g);
      continue;
    }
    // The visible octagon: apothem f.radius, flat sides on the axes (matches the colliders).
    const outerR = f.radius / Math.cos(Math.PI / 8);
    const wallT = 0.34;
    const innerR = (f.radius - wallT) / Math.cos(Math.PI / 8);
    const shape = new THREE.Shape();
    const hole = new THREE.Path();
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      const fn = i === 0 ? "moveTo" : "lineTo";
      shape[fn](Math.cos(a) * outerR, Math.sin(a) * outerR);
      hole[fn](Math.cos(a) * innerR, Math.sin(a) * innerR);
    }
    shape.holes.push(hole);
    const wallGeo = new THREE.ExtrudeGeometry(shape, { depth: FOUNTAIN_WALL, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 });
    wallGeo.rotateX(-Math.PI / 2);
    add(g, wallGeo, stone, 0, 0, 0);
    // Basin floor and water.
    const octa = (r) => new THREE.CircleGeometry(r, 8, Math.PI / 8);
    add(g, octa(innerR), darkStone, 0, 0.06, 0, { cast: false, rotX: -Math.PI / 2 });
    add(g, octa(innerR), basinWater, 0, WATER_Y, 0, { cast: false, rotX: -Math.PI / 2 }).name = "fountain-water";
    // Warm underwater glow after dark, kept inside the basin walls.
    add(g, new THREE.PlaneGeometry(innerR * 1.9, innerR * 1.9), glowMat, 0, WATER_Y + 0.01, 0, { cast: false, rotX: -Math.PI / 2 }).renderOrder = 2;

    // Column, tiered bowls with water and overflow curtains, finial and jet nozzle.
    const tiers = tierLayout(f);
    add(g, new THREE.CylinderGeometry(0.28, 0.42, f.height - 0.2, 12), stone, 0, (f.height - 0.2) / 2, 0);
    add(g, new THREE.CylinderGeometry(0.6, 0.75, 0.5, 12), stone, 0, 0.25, 0);
    tiers.forEach((t, i) => {
      add(g, new THREE.CylinderGeometry(t.r, t.r * 0.35, 0.36, 28), stone, 0, t.y - 0.18, 0);
      add(g, new THREE.TorusGeometry(t.r - 0.04, 0.06, 6, 28), stone, 0, t.y, 0, { rotX: Math.PI / 2 });
      add(g, new THREE.CircleGeometry(t.r - 0.08, 28), bowlWater, 0, t.y + 0.012, 0, { cast: false, rotX: -Math.PI / 2 });
      // Each bowl spills into the bowl below it (the lowest into the basin).
      const floor = i > 0 ? tiers[i - 1].y + 0.02 : WATER_Y;
      const drop = t.y - floor - 0.02;
      const sheet = add(g, new THREE.CylinderGeometry(t.r + 0.02, t.r + 0.1, drop, 40, 1, true), curtain, 0, floor + drop / 2, 0, { cast: false });
      sheet.renderOrder = 3;
    });
    add(g, new THREE.SphereGeometry(0.16, 12, 8), stone, 0, f.height - 0.12, 0);
    // Phase 7: Kansas City "City of Fountains" ornate neon-lit showcase on the West Park fountain
    if (f.id === "park-west") {
      const kcBronze = new THREE.MeshStandardMaterial({ color: "#7a5b3c", metalness: 0.78, roughness: 0.32 });
      const kcLimestone = new THREE.MeshStandardMaterial({ color: "#e6d8c3", roughness: 0.52 });
      const kcCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color("#48e8ff").multiplyScalar(1.9), toneMapped: false });
      const kcGold = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffbe5c").multiplyScalar(1.8), toneMapped: false });
      // Neon halo around basin inner lip and around each tiered bowl
      add(g, new THREE.TorusGeometry(f.radius - 0.34, 0.045, 8, 32), kcCyan, 0, WATER_Y + 0.08, 0, { cast: false, rotX: Math.PI / 2 });
      tiers.forEach((t, ti) => {
        add(g, new THREE.TorusGeometry(t.r + 0.02, 0.032, 6, 32), ti % 2 === 0 ? kcGold : kcCyan, 0, t.y - 0.04, 0, { cast: false, rotX: Math.PI / 2 });
      });
      // Sculpted bronze finial crest & glowing crown
      add(g, new THREE.CylinderGeometry(0.08, 0.24, 0.65, 12), kcBronze, 0, f.height + 0.18, 0);
      add(g, new THREE.TorusGeometry(0.28, 0.035, 8, 20), kcGold, 0, f.height + 0.38, 0, { cast: false, rotX: Math.PI / 2 });
      add(g, new THREE.SphereGeometry(0.18, 12, 10), kcBronze, 0, f.height + 0.62, 0);
      // Four ornate cardinal pedestals on the rim with sculpted urns and arched glowing water jets
      const jetCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(f.radius - 0.32, FOUNTAIN_WALL + 0.62, 0),
        new THREE.Vector3(f.radius * 0.45, f.height * 0.88, 0),
        new THREE.Vector3(0.42, tiers[tiers.length - 1].y + 0.1, 0),
      );
      const jetGeo = new THREE.TubeGeometry(jetCurve, 18, 0.038, 6, false);
      const jetMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#7cf0ff").multiplyScalar(1.5), transparent: true, opacity: 0.72, toneMapped: false });
      for (let k = 0; k < 4; k++) {
        const ang = (k * Math.PI) / 2;
        const px = Math.cos(ang) * (f.radius - 0.16);
        const pz = Math.sin(ang) * (f.radius - 0.16);
        add(g, new THREE.CylinderGeometry(0.24, 0.3, 0.42, 8), kcLimestone, px, FOUNTAIN_WALL + 0.21, pz);
        add(g, new THREE.CylinderGeometry(0.2, 0.12, 0.34, 12), kcBronze, px, FOUNTAIN_WALL + 0.56, pz);
        add(g, new THREE.TorusGeometry(0.21, 0.025, 6, 16), kcGold, px, FOUNTAIN_WALL + 0.72, pz, { cast: false, rotX: Math.PI / 2 });
        const jet = add(g, jetGeo, jetMat, 0, 0, 0, { cast: false, rotY: -ang });
        jet.renderOrder = 3;
      }
      const kcLight = new THREE.PointLight("#5ae6ff", 22, 16, 1.5);
      kcLight.position.set(0, f.height + 0.4, 0);
      g.add(kcLight);
    }
    grp.add(g);
  }
  const spray = sprayPoints(uniforms);
  spray.renderOrder = 4;
  grp.add(spray);
  return { group: grp, uniforms };
}
