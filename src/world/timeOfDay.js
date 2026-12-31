import * as THREE from "three";
import { rng } from "./textures.js";
import { SKY_RADIUS, STAR_RADIUS, EDGE_GLSL } from "./cityLayout.js";
import { originalStarData } from "./intro.js";

/** Sets a THREE.Color from an sRGB triple (0..1). */
export function setSrgb(color, rgb) {
  return color.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
}

// Sky dome around the camera. Directions are measured from the camera (the dome moves
// with it), so the horizon always sits at eye level. Rays that leave the city column low
// (past the faded edge) see the black void; steep rays see the time-of-day sky overhead.
function buildSkyDome() {
  const uniforms = {
    uZenith: { value: new THREE.Color() },
    uMid: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uFog: { value: new THREE.Color() },
    uSunColor: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(-0.8, 0.06, -0.6).normalize() },
    uSunGlow: { value: 1 },
    uSunDisc: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uFog;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uSunGlow;
      uniform float uSunDisc;
      varying vec3 vDir;
      ${EDGE_GLSL}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        vec3 col = mix(uHorizon, uMid, smoothstep(0.02, 0.24, h));
        col = mix(col, uZenith, smoothstep(0.2, 0.8, h));
        vec3 sunDir = normalize(uSunDir);
        float s = max(dot(dir, sunDir), 0.0);
        float low = 1.0 - smoothstep(0.0, 0.45, h);
        col += uSunColor * uSunGlow * (pow(s, 22.0) * 0.5 + pow(s, 5.0) * 0.14 * low);
        col += uSunColor * (0.6 + uSunGlow) * smoothstep(0.9993, 0.9997, s) * uSunDisc;
        col = mix(uFog, col, smoothstep(-0.015, 0.09, h));
        float voidAmt = skyVoid(cameraPosition, dir);
        col += (hash(gl_FragCoord.xy * 0.5) - 0.5) * 0.012 * (1.0 - voidAmt);
        col = mix(col, vec3(0.0), voidAmt);
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS, 48, 24), material);
  dome.name = "city-sky";
  dome.renderOrder = -2;
  dome.frustumCulled = false;
  dome.raycast = () => null;
  return dome;
}

// 2022-style star field (drei <Stars />: white / light-grey points of varying size,
// soft round falloff, additive) on a full dome around the camera down to the horizon.
// Stars sit beyond every building, and none sit below eye level, so they can never be
// drawn over the ground.
export function buildSkyStars({ count = 5000, radius = STAR_RADIUS, seed = 2022 } = {}) {
  const r = rng(seed);
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const color = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const speed = new Float32Array(count);
  const core = new Float32Array(count);
  const layers = [0.78, 1.0, 1.28];
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const y = r();
    const theta = r() * Math.PI * 2;
    const ring = Math.sqrt(1 - y * y);
    // 3 depth layers for subtle parallax at the black edge
    const layerR = radius * layers[i % 3];
    pos[i * 3] = Math.cos(theta) * ring * layerR;
    pos[i * 3 + 1] = y * layerR;
    pos[i * 3 + 2] = Math.sin(theta) * ring * layerR;
    // Few bright glowing core stars (~3.5%) over a dim field
    const isCore = r() < 0.035 ? 1 : 0;
    core[i] = isCore;
    size[i] = (isCore ? 1.45 + 0.65 * r() : 0.45 + 0.55 * r()) * 4 * (30 / (100 + 50 * r()));
    phase[i] = r() * Math.PI * 2;
    speed[i] = 0.6 + r() * 1.9;
    // Mostly blue-white, with faint amber and cyan accents
    const roll = r();
    const lum = isCore ? 0.96 : 0.68 + r() * 0.24;
    if (roll < 0.14) c.setRGB(lum, lum * 0.89, lum * 0.74, THREE.SRGBColorSpace); // faint amber
    else if (roll < 0.26) c.setRGB(lum * 0.8, lum * 0.96, lum, THREE.SRGBColorSpace); // faint cyan
    else c.setRGB(lum * 0.88, lum * 0.93, lum, THREE.SRGBColorSpace); // blue-white
    color[i * 3] = c.r;
    color[i * 3 + 1] = c.g;
    color[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("size", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("starColor", new THREE.BufferAttribute(color, 3));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  geo.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));
  geo.setAttribute("aCore", new THREE.BufferAttribute(core, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uDroneBreath: { value: 0 },
      uStageGlow: { value: 0 },
      uReducedMotion: { value: 0 },
    },
    vertexShader: `
      attribute float size;
      attribute vec3 starColor;
      attribute float aPhase;
      attribute float aSpeed;
      attribute float aCore;
      uniform float uTime;
      uniform float uDroneBreath;
      uniform float uStageGlow;
      uniform float uReducedMotion;
      varying vec3 vColor;
      varying float vFade;
      varying float vCore;
      varying float vTwinkle;
      ${EDGE_GLSL}
      void main() {
        float motion = 1.0 - uReducedMotion;
        // Slow celestial drift
        float drift = uTime * 0.004 * motion;
        float cd = cos(drift);
        float sd = sin(drift);
        vec3 p = vec3(position.x * cd - position.z * sd, position.y, position.x * sd + position.z * cd);
        vColor = starColor;
        vCore = aCore;
        float tw = 0.78 + 0.22 * sin(uTime * aSpeed * motion + aPhase);
        float shimmer = 1.0 + motion * (uDroneBreath * 0.12 + uStageGlow * 0.18 * (0.4 + 0.6 * aCore));
        vTwinkle = tw * shimmer;
        vFade = smoothstep(0.0, 0.07, normalize(p).y) * (1.0 - skyVoid(cameraPosition, normalize(p)));
        gl_PointSize = size * (2.6 + 0.7 * tw + aCore * 1.1) * (1.0 + uStageGlow * 0.1 * motion);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vFade;
      varying float vCore;
      varying float vTwinkle;
      void main() {
        float d = distance(gl_PointCoord, vec2(0.5));
        float soft = 1.0 / (1.0 + exp(16.0 * (d - 0.25)));
        float hotCore = vCore * smoothstep(0.22, 0.0, d) * 0.65;
        float a = (soft + hotCore) * uOpacity * vFade * vTwinkle;
        if (a < 0.003) discard;
        gl_FragColor = vec4(vColor + vec3(hotCore * 0.25), min(1.0, a));
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.name = "city-stars";
  points.renderOrder = -1;
  points.frustumCulled = false;
  points.raycast = () => null;
  return points;
}

/**
 * The original 2022 star field (originalStarData, the drei 1.5.7 <Stars /> distribution
 * and look: square grey points, 30 / depth size falloff, slow size pulse) in every
 * direction around the camera, shown only where the sky looks into the black void past
 * the city edge, at any time of day. `uTime` is shared with the night stars.
 */
export function buildVoidStars({ seed = 2022, radius = STAR_RADIUS * 0.98, uTime = { value: 0 } } = {}) {
  const { positions, colors, sizes } = originalStarData({}, rng(seed));
  const count = sizes.length;
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.fromArray(positions, i * 3);
    // Pixel size as the original drew it from its 100..150 shell, now on the far dome.
    size[i] = sizes[i] * (30 / v.length());
    v.normalize().multiplyScalar(radius).toArray(pos, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("size", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    fog: false,
    uniforms: { uTime, uPixelRatio: { value: typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1) } },
    vertexShader: `
      attribute float size;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      ${EDGE_GLSL}
      void main() {
        vColor = color * skyVoid(cameraPosition, normalize(position));
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * (3.0 + sin(mvPosition.x * 0.1 + 2.0 * uTime + 100.0)) * uPixelRatio;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        if (max(vColor.r, max(vColor.g, vColor.b)) < 0.004) discard;
        gl_FragColor = vec4(vColor, 1.0);
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.name = "void-stars";
  points.renderOrder = -1;
  points.frustumCulled = false;
  points.raycast = () => null;
  return points;
}

export const CLOUD_COUNT = 26;
// Share of the cloud cards out on a clear day; weather cloud cover adds the rest.
export const CLEAR_SKY_CLOUDS = 0.3;
export const cloudCoverage = (cloudCover = 0) => Math.min(1, CLEAR_SKY_CLOUDS + (1 - CLEAR_SKY_CLOUDS) * Math.max(0, cloudCover));

/**
 * Soft drifting clouds: one instanced card per cloud on a ring inside the sky dome, each
 * facing the camera (the rig is centred on it). Every card has its own cover threshold,
 * so clouds fade in and out one by one as coverage changes, never popping.
 */
export function buildSkyClouds({ count = CLOUD_COUNT, radius = SKY_RADIUS * 0.8, seed = 4140 } = {}) {
  const r = rng(seed);
  const geo = new THREE.PlaneGeometry(1, 1);
  const seeds = new Float32Array(count);
  const thresholds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    seeds[i] = r() * 100;
    thresholds[i] = (i + r() * 0.8) / count;
  }
  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
  geo.setAttribute("aThreshold", new THREE.InstancedBufferAttribute(thresholds, 1));
  const uniforms = {
    uCover: { value: CLEAR_SKY_CLOUDS },
    uLit: { value: new THREE.Color() },
    uShade: { value: new THREE.Color() },
  };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `
      attribute float aSeed;
      attribute float aThreshold;
      uniform float uCover;
      varying vec2 vUv;
      varying float vSeed;
      varying float vAmt;
      void main() {
        vUv = uv;
        vSeed = aSeed;
        vAmt = smoothstep(aThreshold - 0.12, aThreshold + 0.02, uCover);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uLit;
      uniform vec3 uShade;
      varying vec2 vUv;
      varying float vSeed;
      varying float vAmt;
      float puff(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return 1.0 - smoothstep(0.35, 1.0, dot(d, d)); }
      void main() {
        if (vAmt < 0.003) discard;
        vec2 p = vUv - 0.5;
        float d = 0.0;
        for (int i = 0; i < 5; i++) {
          float f = float(i);
          vec2 c = vec2((f - 2.0) * 0.16 + 0.04 * sin(vSeed + f * 2.1), 0.03 * cos(vSeed * 1.7 + f));
          vec2 rad = vec2(0.2 + 0.05 * sin(vSeed * 0.7 + f), 0.16 + 0.07 * cos(vSeed * 1.3 + f * 1.9));
          d = max(d, puff(p, c, rad));
        }
        float a = d * vAmt * 0.82 * smoothstep(0.5, 0.36, abs(p.x)) * smoothstep(0.5, 0.3, abs(p.y));
        if (a < 0.003) discard;
        vec3 col = mix(uShade, uLit, smoothstep(-0.25, 0.25, p.y));
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  const mesh = new THREE.InstancedMesh(geo, material, count);
  mesh.name = "sky-clouds";
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  mesh.raycast = () => null;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const look = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const az = ((i * 2.39996) % (Math.PI * 2)) + r() * 0.3;
    const el = 0.12 + r() * 0.42;
    const dist = radius * (0.85 + r() * 0.15);
    pos.set(Math.cos(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.sin(az) * Math.cos(el) * dist);
    look.position.copy(pos);
    look.up.set(0, 1, 0);
    look.lookAt(0, 0, 0);
    q.copy(look.quaternion);
    const w = dist * (0.22 + r() * 0.18);
    scl.set(w, w * (0.32 + r() * 0.12), 1);
    m.compose(pos, q, scl);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  let target = CLEAR_SKY_CLOUDS;
  return {
    mesh,
    uniforms,
    /** Coverage the clouds ease toward (0..1); see cloudCoverage. */
    setCoverage(v) { target = Math.min(1, Math.max(0, v)); },
    get coverage() { return uniforms.uCover.value; },
    /** Eases coverage and drifts the ring slowly around the city. */
    update(dt, reducedMotion = false) {
      const c = uniforms.uCover.value;
      uniforms.uCover.value = reducedMotion ? target : c + (target - c) * (1 - Math.exp(-0.6 * dt));
      if (!reducedMotion) mesh.rotation.y += dt * 0.0035;
    },
  };
}

/** Sky dome + stars in one group that CityScene keeps centred on the camera. */
export function buildCitySky() {
  const dome = buildSkyDome();
  const stars = buildSkyStars();
  const voidStars = buildVoidStars({ uTime: stars.material.uniforms.uTime });
  const clouds = buildSkyClouds();
  const group = new THREE.Group();
  group.name = "sky-rig";
  group.add(dome, voidStars, stars, clouds.mesh);
  const u = dome.material.uniforms;
  return {
    group,
    stars,
    voidStars,
    clouds,
    dome,
    apply(sky) {
      setSrgb(u.uZenith.value, sky.zenith);
      setSrgb(u.uMid.value, sky.mid);
      setSrgb(u.uHorizon.value, sky.horizon);
      setSrgb(u.uFog.value, sky.fog);
      setSrgb(u.uSunColor.value, sky.sun);
      u.uSunDir.value.set(sky.sunDir[0], sky.sunDir[1], sky.sunDir[2]);
      u.uSunGlow.value = sky.sunGlow;
      u.uSunDisc.value = sky.sunDisc ?? 1;
      if (sky.cloudLit) setSrgb(clouds.uniforms.uLit.value, sky.cloudLit);
      if (sky.cloudShade) setSrgb(clouds.uniforms.uShade.value, sky.cloudShade);
      stars.material.uniforms.uOpacity.value = sky.stars;
      stars.visible = sky.stars > 0.005;
    },
  };
}

/** Fog, hemisphere, sun (or moon) light and warm fill lights from the sky state. */
export function applySkyLights({ fog, hemi, sun, fills = [] }, sky) {
  if (fog) setSrgb(fog.color, sky.fog);
  if (hemi) {
    setSrgb(hemi.color, sky.hemiSky);
    setSrgb(hemi.groundColor, sky.hemiGround);
    hemi.intensity = sky.hemiIntensity;
  }
  if (sun) {
    setSrgb(sun.color, sky.sun);
    sun.intensity = sky.sunIntensity;
    sun.position.set(sky.lightDir[0], sky.lightDir[1], sky.lightDir[2]).multiplyScalar(110);
  }
  for (const f of fills) {
    if (f.light) f.light.intensity = f.base * (0.6 + 0.6 * sky.glow);
  }
}
