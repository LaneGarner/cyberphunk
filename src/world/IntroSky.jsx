import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { intro, advanceIntro, introProgress, flightOverlay, finishIntro, originalStarData } from "./intro.js";
import { warmRenderer } from "./warmup.js";
import { setDroneEnvironment } from "../audio/engine.js";

const vertexShader = `
  uniform float time;
  uniform float pixelRatio;
  attribute float size;
  varying vec3 vColor;
  varying float vStagger;
  void main() {
    vColor = color;
    vStagger = clamp((size - 0.5) * 0.25, 0.0, 0.35);
    vec4 mvPosition = modelViewMatrix * vec4(position, 0.5);
    gl_PointSize = size * (30.0 / -mvPosition.z) * (3.0 + sin(mvPosition.x + 2.0 * time + 100.0)) * pixelRatio;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const fragmentShader = `
  uniform float opacity;
  uniform float fadeIn;
  varying vec3 vColor;
  varying float vStagger;
  void main() {
    float starFade = smoothstep(vStagger, 1.0, fadeIn);
    gl_FragColor = vec4(vColor, opacity * starFade);
  }
`;

function buildIntroSky() {
  const { positions, colors, sizes } = originalStarData();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, pixelRatio: { value: 1 }, opacity: { value: 1 }, fadeIn: { value: 0 } },
    vertexShader,
    fragmentShader,
    blending: THREE.AdditiveBlending,
    transparent: true,
    vertexColors: true,
  });
  const starScene = new THREE.Scene();
  starScene.add(new THREE.Points(geometry, material));
  const starCam = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
  starCam.position.set(0, 0, 5);
  starCam.rotation.order = "YXZ";

  const veilGeometry = new THREE.PlaneGeometry(2, 2);
  const veilMaterial = new THREE.MeshBasicMaterial({ color: "#272727", transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const veil = new THREE.Mesh(veilGeometry, veilMaterial);
  veil.frustumCulled = false;
  const veilScene = new THREE.Scene();
  veilScene.add(veil);
  const veilCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    geometry, material, starScene, starCam,
    veilGeometry, veilMaterial, veilScene, veilCam,
    forward: new THREE.Vector3(),
    clearColor: new THREE.Color(),
  };
}

export function IntroSky({ renderWorld = false, reducedMotion = false, onShadersReady }) {
  const { gl, scene, camera, size } = useThree();
  const sky = useMemo(buildIntroSky, []);
  const fadeRef = useRef(0);
  const dragRef = useRef({ active: false, pid: null, lastX: 0, lastY: 0, yaw: 0, pitch: 0, vyaw: 0, vpitch: 0 });

  useEffect(() => () => {
    sky.geometry.dispose();
    sky.material.dispose();
    sky.veilGeometry.dispose();
    sky.veilMaterial.dispose();
  }, [sky]);

  // Draggable star field on launch screen (rotate only with damping/inertia, NO zoom).
  useEffect(() => {
    const dom = gl.domElement;
    const d = dragRef.current;
    const onDown = (e) => {
      if (intro.phase !== "pre") return;
      if (e.target && e.target !== dom) return;
      d.active = true;
      d.pid = e.pointerId;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      d.vyaw = 0;
      d.vpitch = 0;
      dom.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e) => {
      if (!d.active || e.pointerId !== d.pid || intro.phase !== "pre") return;
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      const sens = 0.0042;
      d.yaw += dx * sens;
      d.pitch = Math.max(-1.35, Math.min(1.35, d.pitch + dy * sens));
      if (!reducedMotion && !intro.reduced) {
        d.vyaw = dx * sens * 0.85;
        d.vpitch = dy * sens * 0.85;
      }
      const dragEnergy = Math.min(1, Math.hypot(dx, dy) / 28);
      setDroneEnvironment({ starDrag: { vx: Math.max(-1, Math.min(1, dx / 24)), vy: Math.max(-1, Math.min(1, dy / 24)), energy: dragEnergy } });
    };
    const onUp = (e) => {
      if (!d.active || (e && e.pointerId !== d.pid)) return;
      d.active = false;
      d.pid = null;
    };
    dom.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      dom.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [gl, reducedMotion]);

  // Warm world shaders in idle time behind Launch screen.
  useEffect(() => {
    let cancelled = false;
    const done = () => { if (!cancelled) onShadersReady?.(); };
    const schedule = window.requestIdleCallback ? (fn) => window.requestIdleCallback(fn, { timeout: 280 }) : (fn) => setTimeout(fn, 60);
    const cancel = window.cancelIdleCallback ? (id) => window.cancelIdleCallback(id) : (id) => clearTimeout(id);
    const id = schedule(() => {
      if (cancelled) return;
      if (intro.phase !== "pre") { done(); return; }
      warmRenderer(gl, scene, camera).catch(() => {}).finally(done);
    });
    return () => { cancelled = true; cancel(id); };
  }, [gl, scene, camera, onShadersReady]);

  useFrame((_, delta) => advanceIntro(delta), -1);

  useFrame((state, delta) => {
    const { material, starCam, starScene, veilMaterial, veilScene, veilCam, forward } = sky;
    starCam.aspect = size.width / size.height;
    starCam.updateProjectionMatrix();
    material.uniforms.pixelRatio.value = gl.getPixelRatio();
    const rm = reducedMotion || intro.reduced;
    if (!rm) material.uniforms.time.value = state.clock.elapsedTime;
    // Slow ease-in fade on first load (~2.4s normal, ~0.35s reduced motion) so stars never flash in.
    const fadeDur = rm ? 0.35 : 2.4;
    fadeRef.current = Math.min(1, fadeRef.current + Math.min(delta, 0.05) / fadeDur);
    const t = fadeRef.current;
    material.uniforms.fadeIn.value = 1 - Math.pow(1 - t, 3);

    gl.setRenderTarget(null);
    const autoClear = gl.autoClear;
    gl.getClearColor(sky.clearColor);
    const clearAlpha = gl.getClearAlpha();

    if (intro.phase === "pre") {
      const d = dragRef.current;
      if (!d.active && !rm) {
        d.yaw += d.vyaw;
        d.pitch = Math.max(-1.35, Math.min(1.35, d.pitch + d.vpitch));
        const damp = Math.pow(0.92, Math.min(delta, 0.05) * 60);
        d.vyaw *= damp;
        d.vpitch *= damp;
      }
      starCam.position.set(0, 0, 5);
      starCam.rotation.set(d.pitch, d.yaw, 0, "YXZ");
      material.blending = THREE.AdditiveBlending;
      material.uniforms.opacity.value = 1;
      gl.autoClear = true;
      gl.setClearColor(0x000000, 0);
      // Default launch look stays the flat dark #272727 with the glowing name.
      // The per-frame rainLines crash used to stop this draw; keep the stars off
      // here so fixing that crash does not bring them back. Stars can fade in later.
      gl.clear();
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
      if (intro.gaze) starCam.quaternion.copy(intro.gaze).invert().multiply(camera.quaternion);
      else starCam.quaternion.identity();
      forward.set(0, 0, -1).applyQuaternion(starCam.quaternion);
      starCam.position.set(0, 0, 5).addScaledVector(forward, overlay.dolly);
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
