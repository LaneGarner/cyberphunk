import * as THREE from "three";

// Realistic stylized water shader for Cyberphunk (Tycho + cyberpunk palette, not glossy plastic):
// - Dual scrolling wave normal perturbation
// - Fresnel sky / golden-hour / subtle neon reflection
// - Per-type depth coloring (turquoise Greenbelt creek, deep blue-green River Walk, lit caustic pool, coastal ocean, fountain)
// - Soft edge foam along banks & docks
// - Interactive expanding swim/paddleboard ripples around the player
// - Quality uniform (uQuality: 0 cheap mobile, 1 full desktop) & reduced-motion support
// - Downstream flow (river, creek, swimming hole): surface waves and foam streaks drift with
//   the current; under reduced motion the streaks hold still

export const WATER_PRESETS = {
  river: { shallow: "#216b7e", deep: "#0b2436", foam: "#d7e8ec", neon: "#ff9e66", caustics: 0.0, waveScale: 0.22, opacity: 0.92 },
  creek: { shallow: "#2ca39b", deep: "#11484f", foam: "#dcf0ec", neon: "#7ae2d0", caustics: 0.35, waveScale: 0.34, opacity: 0.86 },
  greenbelt: { shallow: "#299e94", deep: "#0f464d", foam: "#d9efe9", neon: "#8ce6c8", caustics: 0.35, waveScale: 0.3, opacity: 0.86 },
  pool: { shallow: "#34b8d4", deep: "#125b7a", foam: "#e4f7ff", neon: "#6ee8ff", caustics: 0.7, waveScale: 0.38, opacity: 0.88 },
  ocean: { shallow: "#16485e", deep: "#071726", foam: "#cddce3", neon: "#e89262", caustics: 0.0, waveScale: 0.14, opacity: 0.95 },
  fountain: { shallow: "#26747e", deep: "#0d2e38", foam: "#e2f0f2", neon: "#f2a870", caustics: 0.25, waveScale: 0.55, opacity: 0.9 },
};

export function createSharedWaterUniforms() {
  return {
    uTime: { value: 0 },
    uQuality: { value: 1 },
    uReducedMotion: { value: 0 },
    uSkyHorizon: { value: new THREE.Color("#e89a68") },
    uSkyZenith: { value: new THREE.Color("#1c243a") },
    uSunDir: { value: new THREE.Vector3(-0.6, 0.25, -0.7).normalize() },
    uRipplePos: { value: new THREE.Vector3(9999, 9999, 0) }, // x, z, strength (0..1)
  };
}

/** Flow uniforms: mode 0 still, 1 river (south down the west edge, then east), 2 creek (+z), 3 swimming hole (-x). */
export function flowUniforms(flow = null) {
  return {
    uFlowMode: { value: flow?.mode ?? 0 },
    uFlowSpeed: { value: flow?.speed ?? 0 },
    uFlowBend: { value: new THREE.Vector2(flow?.bendX ?? 0, flow?.bendZ ?? 0) },
  };
}

export function createWaterMaterial(kind = "river", shared = createSharedWaterUniforms(), { flow = null } = {}) {
  const p = WATER_PRESETS[kind] ?? WATER_PRESETS.river;
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: shared.uTime,
      uQuality: shared.uQuality,
      uReducedMotion: shared.uReducedMotion,
      uSkyHorizon: shared.uSkyHorizon,
      uSkyZenith: shared.uSkyZenith,
      uSunDir: shared.uSunDir,
      uRipplePos: shared.uRipplePos,
      uShallow: { value: new THREE.Color(p.shallow) },
      uDeep: { value: new THREE.Color(p.deep) },
      uFoam: { value: new THREE.Color(p.foam) },
      uNeon: { value: new THREE.Color(p.neon) },
      uCaustics: { value: p.caustics },
      uWaveScale: { value: p.waveScale },
      uOpacity: { value: p.opacity },
      ...flowUniforms(flow),
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uQuality;
      uniform float uReducedMotion;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyZenith;
      uniform vec3 uSunDir;
      uniform vec3 uRipplePos;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uFoam;
      uniform vec3 uNeon;
      uniform float uCaustics;
      uniform float uWaveScale;
      uniform float uOpacity;
      uniform float uFlowMode;
      uniform float uFlowSpeed;
      uniform vec2 uFlowBend;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      float wave(vec2 p, float t) {
        return sin(p.x * 1.3 + t * 1.4) * cos(p.y * 1.1 - t * 1.1)
             + 0.5 * sin((p.x + p.y) * 2.1 - t * 1.8);
      }

      void main() {
        float t = uTime * mix(1.0, 0.25, uReducedMotion);

        // Downstream direction for this pixel
        vec2 flowDir = vec2(0.0);
        if (uFlowMode > 0.5 && uFlowMode < 1.5) {
          float southness = smoothstep(uFlowBend.y - 4.0, uFlowBend.y + 4.0, vWorldPos.z);
          float westness = 1.0 - smoothstep(uFlowBend.x - 4.0, uFlowBend.x + 4.0, vWorldPos.x);
          flowDir = normalize(vec2(southness, 1.0 - southness * (1.0 - westness)));
        } else if (uFlowMode > 1.5 && uFlowMode < 2.5) {
          flowDir = vec2(0.0, 1.0);
        } else if (uFlowMode > 2.5) {
          flowDir = vec2(-1.0, 0.0);
        }
        float flowT = uTime * (1.0 - uReducedMotion) * uFlowSpeed;
        vec2 wp = (vWorldPos.xz - flowDir * flowT) * uWaveScale;

        // Dual scrolling wave normal perturbation
        float w1 = wave(wp + vec2(t * 0.28, -t * 0.19), t);
        float w2 = uQuality > 0.5 ? wave(wp * 1.73 - vec2(t * 0.22, t * 0.31), t * 1.2) : 0.0;
        vec2 grad = vec2(
          cos(wp.x * 1.3 + t * 1.4) * 0.18 + w2 * 0.09,
          sin(wp.y * 1.1 - t * 1.1) * 0.18 - w1 * 0.09
        );

        // Interactive swim / paddleboard ripple rings
        float rDist = length(vWorldPos.xz - uRipplePos.xy);
        float rStr = uRipplePos.z * smoothstep(5.5, 0.2, rDist);
        float rRing = sin(rDist * 6.5 - t * 6.0) * rStr;
        grad += normalize(vWorldPos.xz - uRipplePos.xy + vec2(1e-4)) * rRing * 0.22;

        vec3 N = normalize(vec3(grad.x, 1.0, grad.y));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndotv, 3.6);

        // Edge proximity for shallow depth tint & soft bank/dock foam
        float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float depthFactor = smoothstep(0.0, 0.26, edge);
        vec3 baseCol = mix(uShallow, uDeep, depthFactor);

        // Subtle pool / shallow-creek caustics (desktop quality)
        if (uCaustics > 0.01 && uQuality > 0.5) {
          float c1 = abs(sin(wp.x * 3.4 + t * 1.3) + cos(wp.y * 3.1 - t * 1.1));
          float c2 = abs(sin((wp.x - wp.y) * 2.7 + t * 0.9));
          float caust = smoothstep(1.35, 1.95, c1 + c2 * 0.5) * uCaustics * (1.0 - fresnel * 0.7);
          baseCol += uFoam * caust * 0.28;
        }

        // Sky, golden-hour & subtle cyberpunk neon reflections
        vec3 R = reflect(-V, N);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, clamp(R.y * 1.6, 0.0, 1.0));
        float sunSpec = pow(max(dot(R, normalize(uSunDir)), 0.0), 42.0);
        float neonShimmer = smoothstep(0.35, 0.95, w1 * 0.5 + 0.5) * (0.12 + 0.25 * fresnel);

        vec3 col = mix(baseCol, skyRefl, clamp(0.18 + fresnel * 0.72, 0.0, 0.88));
        col += uNeon * neonShimmer * 0.35 + uSkyHorizon * sunSpec * 0.55;

        // Soft edge foam + swim splash ring highlight
        float foamEdge = (1.0 - smoothstep(0.0, 0.065 + 0.02 * w1, edge)) * 0.42;
        float splashFoam = max(0.0, rRing) * 0.45;
        col = mix(col, uFoam, clamp(foamEdge + splashFoam, 0.0, 0.75));

        // Foam streaks drifting downstream with the current
        if (uFlowMode > 0.5) {
          vec2 across = vec2(-flowDir.y, flowDir.x);
          float a = dot(vWorldPos.xz, flowDir) - flowT * 2.4;
          float c = dot(vWorldPos.xz, across);
          float lanes = smoothstep(0.8, 1.0, sin(c * 1.6 + sin(a * 0.11) * 1.8) * 0.5 + 0.5);
          float dashes = smoothstep(0.45, 1.0, sin(a * 0.75 + c * 0.37) * 0.5 + 0.5);
          col = mix(col, uFoam, lanes * dashes * (0.16 + 0.08 * uQuality));
        }

        gl_FragColor = vec4(col, uOpacity);
      }
    `,
  });
}
