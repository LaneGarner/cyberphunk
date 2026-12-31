import * as THREE from "three";
import { originalStarData } from "./intro.js";

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/**
 * Smoothly blends the city's surrounding star globe in as camera distance pulls
 * out past startDist toward fullDist, reversing smoothly on zoom-in.
 */
export function starGlobeBlend(dist, startDist = 320, fullDist = 1400) {
  if (!Number.isFinite(dist) || dist <= startDist) return 0;
  const t = clamp01((dist - startDist) / Math.max(1, fullDist - startDist));
  return t * t * (3 - 2 * t);
}

const globeVertexShader = `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReducedMotion;
  attribute float size;
  varying vec3 vColor;
  void main() {
    vColor = color;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float twinkle = uReducedMotion > 0.5 ? 1.0 : (0.78 + 0.22 * sin(position.x * 0.05 + position.z * 0.04 + uTime * 1.9));
    float atten = clamp(620.0 / max(80.0, -mvPosition.z), 0.7, 3.4);
    gl_PointSize = size * atten * twinkle * uPixelRatio;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const globeFragmentShader = `
  uniform float uOpacity;
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = dot(c, c);
    if (d > 0.25) discard;
    float soft = smoothstep(0.25, 0.02, d);
    gl_FragColor = vec4(vColor, uOpacity * soft);
  }
`;

export function buildStarGlobe() {
  const group = new THREE.Group();
  group.name = "star-globe";
  group.visible = false;

  // Deterministic PRNG so the star globe matches across reloads
  let seed = 20220127;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Reuse the launch star distribution across two spherical shells around the city
  const inner = originalStarData({ radius: 440, depth: 180, count: 2400, saturation: 0.14, factor: 3.4 }, rand);
  const outer = originalStarData({ radius: 760, depth: 320, count: 1600, saturation: 0.18, factor: 4.2 }, rand);

  const count = 4000;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  positions.set(inner.positions, 0);
  positions.set(outer.positions, inner.positions.length);
  colors.set(inner.colors, 0);
  colors.set(outer.colors, inner.colors.length);
  sizes.set(inner.sizes, 0);
  sizes.set(outer.sizes, inner.sizes.length);

  // Subtle warm amber / cyan / blue-white star tints
  for (let i = 0; i < count; i++) {
    const r = rand();
    if (r < 0.14) { colors[i * 3] = 1.0; colors[i * 3 + 1] = 0.86; colors[i * 3 + 2] = 0.68; }
    else if (r < 0.28) { colors[i * 3] = 0.72; colors[i * 3 + 1] = 0.92; colors[i * 3 + 2] = 1.0; }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uOpacity: { value: 0 },
      uReducedMotion: { value: 0 },
    },
    vertexShader: globeVertexShader,
    fragmentShader: globeFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  group.add(points);

  // Faint spherical star-globe rim shell so the city reads as sitting inside a globe
  const shellGeo = new THREE.SphereGeometry(540, 32, 20);
  const shellMat = new THREE.MeshBasicMaterial({
    color: "#6bb8e8",
    transparent: true,
    opacity: 0,
    wireframe: false,
    side: THREE.BackSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const shell = new THREE.Mesh(shellGeo, shellMat);
  shell.frustumCulled = false;
  group.add(shell);

  return {
    group,
    material,
    shellMat,
    update(dist, elapsedTime, pixelRatio, reducedMotion) {
      const blend = starGlobeBlend(dist);
      group.visible = blend > 0.005;
      if (!group.visible) return blend;
      material.uniforms.uOpacity.value = blend * 0.92;
      material.uniforms.uTime.value = elapsedTime;
      material.uniforms.uPixelRatio.value = pixelRatio;
      material.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
      shellMat.opacity = blend * 0.055;
      if (!reducedMotion) {
        group.rotation.y = elapsedTime * 0.018;
      }
      return blend;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      shellGeo.dispose();
      shellMat.dispose();
    },
  };
}
