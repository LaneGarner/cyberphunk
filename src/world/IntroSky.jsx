import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { intro, advanceIntro, introProgress, flightOverlay, finishIntro, originalStarData } from "./intro.js";

// drei 1.5.7 StarfieldMaterial with fade = false (square, opaque points). The added
// pixelRatio keeps the 2022 on-screen size (react-three-fiber 5 rendered at 1x), and
// opacity fades the stars out during the flight.
const vertexShader = `
  uniform float time;
  uniform float pixelRatio;
  attribute float size;
  varying vec3 vColor;
  void main() {
    vColor = color;
    vec4 mvPosition = modelViewMatrix * vec4(position, 0.5);
    gl_PointSize = size * (30.0 / -mvPosition.z) * (3.0 + sin(mvPosition.x + 2.0 * time + 100.0)) * pixelRatio;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const fragmentShader = `
  uniform float opacity;
  varying vec3 vColor;
  void main() {
    gl_FragColor = vec4(vColor, opacity);
  }
`;

function buildIntroSky() {
  const { positions, colors, sizes } = originalStarData();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, pixelRatio: { value: 1 }, opacity: { value: 1 } },
    vertexShader,
    fragmentShader,
    blending: THREE.AdditiveBlending,
    transparent: true,
    vertexColors: true,
  });
  const starScene = new THREE.Scene();
  starScene.add(new THREE.Points(geometry, material));
  // react-three-fiber 5's default camera.
  const starCam = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
  starCam.position.set(0, 0, 5);

  const veilGeometry = new THREE.PlaneGeometry(2, 2);
  const veilMaterial = new THREE.MeshBasicMaterial({ color: "#272727", transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const veil = new THREE.Mesh(veilGeometry, veilMaterial);
  veil.frustumCulled = false;
  const veilScene = new THREE.Scene();
  veilScene.add(veil);
  const veilCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    geometry,
    material,
    starScene,
    starCam,
    veilGeometry,
    veilMaterial,
    veilScene,
    veilCam,
    forward: new THREE.Vector3(),
    clearColor: new THREE.Color(),
  };
}

/**
 * Owns rendering until the intro lands. Before Launch only the 2022 star field is drawn
 * (on a transparent canvas over the #272727 stage), so no world is ever visible. During
 * the flight the world renders underneath (BloomPost for the city, here for the hidden
 * worlds) while the veil and stars fade out in step with the camera.
 */
export function IntroSky({ renderWorld = false, reducedMotion = false, onShadersReady }) {
  const { gl, scene, camera, size } = useThree();
  const sky = useMemo(buildIntroSky, []);

  useEffect(
    () => () => {
      sky.geometry.dispose();
      sky.material.dispose();
      sky.veilGeometry.dispose();
      sky.veilMaterial.dispose();
    },
    [sky]
  );

  // Warm the world's shaders and materials in idle time behind the Launch screen so the
  // intro stars stay smooth and clicking Launch reveals the ready city without a hitch.
  useEffect(() => {
    let cancelled = false;
    const done = () => {
      if (!cancelled) onShadersReady?.();
    };
    const schedule = window.requestIdleCallback
      ? (fn) => window.requestIdleCallback(fn, { timeout: 280 })
      : (fn) => setTimeout(fn, 60);
    const cancel = window.cancelIdleCallback
      ? (id) => window.cancelIdleCallback(id)
      : (id) => clearTimeout(id);
    const id = schedule(() => {
      if (cancelled) return;
      if (intro.phase !== "pre") {
        done();
        return;
      }
      if (typeof gl.compileAsync === "function") {
        gl.compileAsync(scene, camera).catch(() => {}).finally(done);
      } else {
        try {
          gl.compile(scene, camera);
        } catch {}
        done();
      }
    });
    return () => {
      cancelled = true;
      cancel(id);
    };
  }, [gl, scene, camera, onShadersReady]);

  // Before the rig (priority 0) so the camera and overlays share this frame's progress.
  useFrame((_, delta) => advanceIntro(delta), -1);

  useFrame((state) => {
    const { material, starCam, starScene, veilMaterial, veilScene, veilCam, forward } = sky;
    starCam.aspect = size.width / size.height;
    starCam.updateProjectionMatrix();
    material.uniforms.pixelRatio.value = gl.getPixelRatio();
    if (!reducedMotion && !intro.reduced) material.uniforms.time.value = state.clock.elapsedTime;

    gl.setRenderTarget(null);
    const autoClear = gl.autoClear;
    gl.getClearColor(sky.clearColor);
    const clearAlpha = gl.getClearAlpha();

    if (intro.phase === "pre") {
      starCam.position.set(0, 0, 5);
      starCam.quaternion.identity();
      material.blending = THREE.AdditiveBlending;
      material.uniforms.opacity.value = 1;
      gl.autoClear = true;
      gl.setClearColor(0x000000, 0);
      gl.render(starScene, starCam);
      gl.setClearColor(sky.clearColor, clearAlpha);
      gl.autoClear = autoClear;
      return;
    }

    const overlay = flightOverlay(introProgress(), intro.reduced);
    if (renderWorld) gl.render(scene, camera);
    gl.autoClear = false;
    if (overlay.veil > 0) {
      veilMaterial.opacity = overlay.veil;
      gl.render(veilScene, veilCam);
    }
    if (overlay.stars > 0) {
      // The stars turn with the camera as it tips from the horizon down to the city.
      if (intro.gaze) starCam.quaternion.copy(intro.gaze).invert().multiply(camera.quaternion);
      else starCam.quaternion.identity();
      forward.set(0, 0, -1).applyQuaternion(starCam.quaternion);
      starCam.position.set(0, 0, 5).addScaledVector(forward, overlay.dolly);
      // Normal blending over the opaque veil matches the pre-launch additive-on-transparent look.
      material.blending = THREE.NormalBlending;
      material.uniforms.opacity.value = overlay.stars;
      gl.clearDepth();
      gl.render(starScene, starCam);
    }
    gl.autoClear = autoClear;
    finishIntro();
  }, 2);

  return null;
}
