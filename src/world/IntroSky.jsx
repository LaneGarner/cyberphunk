import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { intro, advanceIntro, introProgress, flightOverlay, finishIntro, skipIntro, originalStarData } from "./intro.js";
import { input } from "./input.js";
export const LAUNCH_IDLE_STAR_MS = 5000;
import { warmRenderer } from "./warmup.js";
import { setDroneEnvironment } from "../audio/engine.js";
import { onAnyKeyPress } from "./input.js";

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
  const starsAwakeRef = useRef(false);
  const dragRef = useRef({ active: false, pid: null, lastX: 0, lastY: 0, yaw: 0, pitch: 0, vyaw: 0, vpitch: 0, energy: 0 });

  useEffect(() => () => {
    sky.geometry.dispose();
    sky.material.dispose();
    sky.veilGeometry.dispose();
    sky.veilMaterial.dispose();
  }, [sky]);

  // Wake stars slowly on any pre-launch interaction other than the cyberphunk button.
  // Scrolling only triggers fade-in and never zooms the launch screen.
  useEffect(() => {
    const isStartBtn = (target) => Boolean(target && typeof target.closest === "function" && target.closest(".start-button"));
    const wake = (e) => {
      if (intro.phase !== "pre") return;
      if (isStartBtn(e.target)) return;
      starsAwakeRef.current = true;
    };
    const onWheel = (e) => {
      if (intro.phase !== "pre") return;
      e.preventDefault();
      if (!isStartBtn(e.target)) starsAwakeRef.current = true;
    };
    window.addEventListener("pointerdown", wake, { passive: true });
    const idleTimer = window.setTimeout(() => {
      if (intro.phase === "pre") starsAwakeRef.current = true;
    }, LAUNCH_IDLE_STAR_MS);
    const onSkipPointer = () => {
      if (intro.phase === "flight" && intro.elapsed > 0.12) skipIntro();
    };
    const onKey = (e) => {
      if (intro.phase === "flight" && intro.elapsed > 0.12) {
        skipIntro();
        return;
      }
      wake(e);
    };
    window.addEventListener("pointerdown", onSkipPointer, { passive: true });
    const unsubKey = onAnyKeyPress(onKey);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.clearTimeout(idleTimer);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("pointerdown", onSkipPointer);
      unsubKey();
      window.removeEventListener("wheel", onWheel);
    };
  }, []);

  // Draggable star field on launch screen (rotate only with damping/inertia, NO zoom).
  useEffect(() => {
    const dom = gl.domElement;
    const d = dragRef.current;
    const onDown = (e) => {
      if (intro.phase !== "pre") return;
      if (e.target && e.target !== dom) return;
      starsAwakeRef.current = true;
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
      d.energy = Math.max(d.energy, dragEnergy);
      setDroneEnvironment({ starDrag: { vx: Math.max(-1, Math.min(1, dx / 24)), vy: Math.max(-1, Math.min(1, dy / 24)), energy: d.energy } });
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
    // Stars stay dark by default until non-button interaction wakes them, then fade in slowly.
    if (intro.phase === "pre") {
      const kYaw = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const kPitch = (input.back ? 1 : 0) - (input.forward ? 1 : 0);
      if (kYaw !== 0 || kPitch !== 0) {
        starsAwakeRef.current = true;
        const d = dragRef.current;
        const kSpeed = Math.min(delta, 0.05) * 1.15;
        d.yaw += kYaw * kSpeed;
        d.pitch = Math.max(-1.35, Math.min(1.35, d.pitch + kPitch * kSpeed));
        if (!rm) {
          d.vyaw = kYaw * 0.018;
          d.vpitch = kPitch * 0.018;
        }
      }
    }
    if (starsAwakeRef.current || intro.phase !== "pre") {
      const fadeDur = rm ? 0.35 : 2.4;
      fadeRef.current = Math.min(1, fadeRef.current + Math.min(delta, 0.05) / fadeDur);
    }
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
      if (d.energy > 0.005 && !d.active) {
        d.energy *= Math.pow(0.92, Math.min(delta, 0.05) * 60);
        setDroneEnvironment({ starDrag: d.energy > 0.01 ? { vx: d.vyaw * 12, vy: d.vpitch * 12, energy: d.energy } : null });
      }
      // Default launch look stays dark #272727 with only the glowing name; stars render
      // only after non-button interaction wakes them and fade in slowly.
      gl.clear();
      if (starsAwakeRef.current && fadeRef.current > 0) {
        gl.render(starScene, starCam);
      }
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
