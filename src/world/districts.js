import * as THREE from "three";
import { palette } from "../config.js";
import { concreteTexture, glowTexture } from "./textures.js";
import {
  PARKS,
  PARK_PATHS,
  POOL,
  PARK_TREES,
  TREE_HEIGHT,
  BENCHES,
  MARKET,
  MARKET_SPIRE,
  MARKET_PLANTERS,
  MARKET_STALLS,
  MARKET_POLES,
  POLE_HEIGHT,
  DISTANT_BLOCKS,
} from "./cityLayout.js";
import { setSrgb } from "./timeOfDay.js";

// Meshes for the two south parks (one with a railed pool), the market square, the street
// lamps, trees and benches, and the distant skyline. Repeated props are instanced; every
// geometry, material and texture lives on a mesh under the returned groups so
// disposeObject() frees them. `glow` collects callbacks that brighten night lights from
// the sky clock (0 day .. 1 night).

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

function buildPark() {
  const grp = new THREE.Group();
  grp.name = "parks";
  const lawn = new THREE.MeshStandardMaterial({ color: "#5a6140", roughness: 0.95 });
  const curb = new THREE.MeshStandardMaterial({ color: "#8a7c76", roughness: 0.7 });
  const curbs = [];
  for (const park of PARKS) {
    plane(grp, lawn, park.minX, park.maxX, park.minZ, park.maxZ, 0.03);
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
  const path = new THREE.MeshStandardMaterial({ map: concreteTexture({ repeat: [14, 1], seed: 611 }), color: "#c2ad98", roughness: 0.6 });
  for (const p of PARK_PATHS) plane(grp, path, p.minX, p.maxX, p.minZ, p.maxZ, 0.04);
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

  trees(grp, PARK_TREES);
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

  benches(grp, BENCHES);
  return grp;
}

export function buildDistrict(glow) {
  const grp = new THREE.Group();
  grp.name = "south-district";
  grp.add(buildPark());
  grp.add(buildMarket(glow));
  return grp;
}

// ---------- Distant skyline: one instanced draw, unlit, procedural windows, fogged ----------
export function buildDistantSkyline(glow) {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    { uBase: { value: new THREE.Color("#2a2228") }, uTop: { value: new THREE.Color("#3a3036") }, uLit: { value: new THREE.Color(palette.apricot) }, uGlow: { value: 0.65 } },
  ]);
  const mat = new THREE.ShaderMaterial({
    fog: true,
    uniforms,
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      varying vec3 vW;
      varying vec3 vN;
      varying float vSeed;
      void main() {
        vec4 local = vec4(position, 1.0);
        vec3 n = normal;
        vSeed = 0.0;
        #ifdef USE_INSTANCING
          local = instanceMatrix * local;
          n = mat3(instanceMatrix) * normal;
          vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
        #endif
        vN = normalize(n);
        vec4 world = modelMatrix * local;
        vW = world.xyz;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      uniform vec3 uBase;
      uniform vec3 uTop;
      uniform vec3 uLit;
      uniform float uGlow;
      varying vec3 vW;
      varying vec3 vN;
      varying float vSeed;
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      void main() {
        vec3 n = normalize(vN);
        float top = step(0.5, n.y);
        float along = abs(n.x) > 0.5 ? vW.z : vW.x;
        vec2 g = vec2(along / 2.6, vW.y / 3.3);
        vec2 cell = floor(g);
        vec2 f = fract(g);
        float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.3, f.y) * step(f.y, 0.82) * step(1.0, cell.y);
        float lit = step(0.6, hash21(cell + vSeed * 91.0 + n.xz * 7.0));
        float aa = clamp(1.0 - 1.5 * max(fwidth(g.x), fwidth(g.y)), 0.0, 1.0);
        float lights = mix(0.14, win * lit, aa) * (1.0 - top);
        float shade = top > 0.5 ? 1.0 : (abs(n.x) > 0.5 ? 0.8 : 0.64);
        vec3 col = top > 0.5 ? uTop : uBase * shade;
        col += uLit * lights * uGlow * (0.7 + 0.6 * vSeed);
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }
    `,
  });
  const facade = new THREE.Color("#3a3036");
  const hemi = new THREE.Color();
  glow.push((g, sky) => {
    uniforms.uGlow.value = 0.12 + 1.25 * g;
    if (!sky) return;
    const light = 0.3 + sky.hemiIntensity * 0.55 + sky.sunIntensity * 0.08;
    setSrgb(hemi, sky.hemiSky);
    uniforms.uBase.value.copy(facade).multiply(hemi).multiplyScalar(light);
    uniforms.uTop.value.copy(uniforms.uBase.value).multiplyScalar(1.2);
  });
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const inst = new THREE.InstancedMesh(geo, mat, DISTANT_BLOCKS.length);
  inst.name = "distant-skyline";
  inst.castShadow = false;
  inst.receiveShadow = false;
  DISTANT_BLOCKS.forEach((b, i) => {
    dummy.position.set(b.x, 0, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  inst.raycast = () => null;
  return inst;
}
