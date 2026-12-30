import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

import { buildCityWorld } from "./city.js";
import { input } from "./input.js";
import { cameraConfig } from "../config.js";
import { updateCameraMix } from "../audio/engine.js";

const WALK_SPEED = 7.5;
const RUN_SPEED = 16.0;
const noRaycast = () => null;

// Optional deterministic camera presets for automated verification & PR screenshots (?shot=...)
const SHOTS = {
  desktop: {
    wide: { pos: [4, 30, 82], target: [0, 8, -12], fov: 46, player: [0, 12] },
    district: { pos: [38, 14, 42], target: [26, 2.5, 20], fov: 40, player: [19, 25] },
    close: { pos: [29.6, 7.2, 30.2], target: [25.5, 2.0, 20.6], fov: 35, player: [18, 27] },
    guitar: { pos: [29.6, 7.2, 30.2], target: [25.5, 2.0, 20.6], fov: 35, player: [18, 27] },
    bass: { pos: [30.4, 7.4, -11.2], target: [25.8, 2.1, -21.2], fov: 35, player: [19, -15] },
    drums: { pos: [-16.0, 10.5, 36.5], target: [-26.0, 2.6, 22.0], fov: 38, player: [-18, 27] },
    keys: { pos: [-14.0, 10.0, -10.0], target: [-24.5, 2.5, -23.5], fov: 38, player: [-17, -18] },
    city: { pos: [0, 16, 48], target: [0, 20, -48], fov: 48, player: [0, 12] },
  },
  phone: {
    wide: { pos: [0, 44, 108], target: [0, 10, -10], fov: 58, player: [0, 12] },
    district: { pos: [36, 19, 46], target: [26, 2.5, 20], fov: 46, player: [19, 25] },
    close: { pos: [29.4, 8.8, 32.0], target: [25.5, 2.0, 20.6], fov: 42, player: [18, 27] },
    bass: { pos: [30.0, 9.0, -9.2], target: [25.8, 2.1, -21.2], fov: 42, player: [19, -15] },
  },
};

// Warm sunset-gradient studio environment map so glass skyscrapers & clearcoat instruments gleam realistically.
function SunsetEnv() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = new THREE.Scene();

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: `
        varying vec3 vP;
        void main() {
          float h = normalize(vP).y;
          vec3 ground = vec3(0.08, 0.04, 0.08);
          vec3 hor = vec3(0.95, 0.52, 0.30);
          vec3 mid = vec3(0.45, 0.20, 0.35);
          vec3 top = vec3(0.12, 0.08, 0.22);
          vec3 c = mix(ground, hor, smoothstep(-0.35, 0.05, h));
          c = mix(c, mid, smoothstep(0.05, 0.38, h));
          c = mix(c, top, smoothstep(0.38, 0.9, h));
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat));

    const addPanel = (color, pos, size, intensity) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(size, size),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(color).multiplyScalar(intensity),
          side: THREE.DoubleSide,
        })
      );
      m.position.set(pos[0], pos[1], pos[2]);
      m.lookAt(0, 0, 0);
      envScene.add(m);
    };
    addPanel("#ffc080", [22, 32, 14], 20, 4.5);
    addPanel("#ff4fa0", [-32, 10, 12], 16, 2.8);
    addPanel("#36e0d4", [14, 10, -32], 16, 2.2);
    addPanel("#a26bff", [28, 12, -24], 14, 2.0);

    const rt = pmrem.fromScene(envScene, 0.05);
    scene.environment = rt.texture;
    scene.environmentIntensity = 1.05;
    return () => {
      rt.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

function BloomPost() {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    const c = new EffectComposer(gl);
    c.addPass(new RenderPass(scene, camera));
    const b = new UnrealBloomPass(new THREE.Vector2(size.width, size.height), 0.25, 0.42, 1.38);
    c.addPass(b);
    c.addPass(new OutputPass());
    return c;
  }, [gl, scene, camera]);

  useEffect(() => {
    composer.setSize(size.width, size.height);
  }, [composer, size]);

  useFrame(() => {
    composer.render();
  }, 1);

  return null;
}

function CityPlayerAndCamera({ reducedMotion, active, shotPreset, onEnterHiddenWorld }) {
  const group = useRef();
  const marker = useRef();
  const { camera, gl, size } = useThree();

  // Start the small figure near the front rim of the vinyl plaza facing into the city.
  const pos = useRef(new THREE.Vector3(0, 0.65, 11.5));
  const yawRef = useRef(cameraConfig.initialYaw);
  const targetYawRef = useRef(cameraConfig.initialYaw);
  const distRef = useRef(cameraConfig.initialDistance);
  const targetDistRef = useRef(cameraConfig.initialDistance);
  const portalTimer = useRef(0);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const groundPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const hitPoint = useMemo(() => new THREE.Vector3(), []);

  // Pointer orbit + wheel zoom + pinch zoom + short tap/click-to-walk on the canvas DOM element.
  useEffect(() => {
    const dom = gl.domElement;
    const pointers = new Map();
    let dragStart = null;
    let dragged = false;
    let lastPinchDist = null;

    const onWheel = (e) => {
      e.preventDefault();
      const factor = Math.exp(e.deltaY * 0.0011);
      targetDistRef.current = THREE.MathUtils.clamp(
        targetDistRef.current * factor,
        cameraConfig.minDistance,
        cameraConfig.maxDistance
      );
    };

    const onPointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      dom.setPointerCapture?.(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        dragStart = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY };
        dragged = false;
        lastPinchDist = null;
      } else if (pointers.size === 2) {
        dragged = true;
        const pts = [...pointers.values()];
        lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    };

    const onPointerMove = (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 2) {
        const pts = [...pointers.values()];
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (lastPinchDist && d > 10) {
          const ratio = lastPinchDist / d;
          targetDistRef.current = THREE.MathUtils.clamp(
            targetDistRef.current * ratio,
            cameraConfig.minDistance,
            cameraConfig.maxDistance
          );
        }
        lastPinchDist = d;
      } else if (pointers.size === 1 && dragStart) {
        const totalDist = Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y);
        if (totalDist > 6) dragged = true;
        if (dragged) {
          const dx = e.clientX - dragStart.lastX;
          targetYawRef.current -= dx * 0.0065;
        }
        dragStart.lastX = e.clientX;
        dragStart.lastY = e.clientY;
      }
    };

    const onPointerUp = (e) => {
      const wasSingleTap = pointers.size === 1 && !dragged;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastPinchDist = null;
      if (pointers.size === 0) dragStart = null;

      // Short click/tap without dragging walks the figure to that point on the ground plane!
      if (wasSingleTap) {
        const rect = dom.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.setFromCamera(ndc, camera);
        if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
          input.target = { x: hitPoint.x, z: hitPoint.z };
        }
      }
    };

    dom.addEventListener("wheel", onWheel, { passive: false });
    dom.addEventListener("pointerdown", onPointerDown);
    dom.addEventListener("pointermove", onPointerMove);
    dom.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("pointercancel", onPointerUp);
    return () => {
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("pointercancel", onPointerUp);
    };
  }, [gl, camera, raycaster, groundPlane, hitPoint]);

  // Expose helper for automated verification of zoom/pan/position/mix
  useEffect(() => {
    window.__cyberphunkControl = {
      setState: ({ x, z, dist, yaw }) => {
        if (typeof x === "number") pos.current.x = x;
        if (typeof z === "number") pos.current.z = z;
        if (typeof dist === "number") {
          targetDistRef.current = THREE.MathUtils.clamp(dist, cameraConfig.minDistance, cameraConfig.maxDistance);
          distRef.current = targetDistRef.current;
        }
        if (typeof yaw === "number") {
          targetYawRef.current = yaw;
          yawRef.current = yaw;
        }
        input.target = null;
      },
      getState: () => ({
        x: pos.current.x,
        z: pos.current.z,
        dist: distRef.current,
        yaw: yawRef.current,
      }),
    };
    return () => {
      delete window.__cyberphunkControl;
    };
  }, []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    if (shotPreset) {
      camera.fov = shotPreset.fov;
      camera.position.set(...shotPreset.pos);
      camera.lookAt(...shotPreset.target);
      camera.updateProjectionMatrix();
      const [px, pz] = shotPreset.player || [0, 12];
      if (group.current) group.current.position.set(px, Math.hypot(px, pz) < 15.2 ? 0.65 : 0, pz);
      const d = Math.hypot(
        shotPreset.pos[0] - shotPreset.target[0],
        shotPreset.pos[1] - shotPreset.target[1],
        shotPreset.pos[2] - shotPreset.target[2]
      );
      updateCameraMix(shotPreset.target[0], shotPreset.target[2], d);
      return;
    }

    // Keyboard zoom (+/- or E/Q)
    const k = input.keys;
    if (k.has("zoomIn")) targetDistRef.current = Math.max(cameraConfig.minDistance, targetDistRef.current * (1 - dt * 1.4));
    if (k.has("zoomOut")) targetDistRef.current = Math.min(cameraConfig.maxDistance, targetDistRef.current * (1 + dt * 1.4));

    // Smoothly damp camera distance & yaw
    const damp = reducedMotion ? 1 : Math.min(1, dt * 8);
    distRef.current += (targetDistRef.current - distRef.current) * damp;
    yawRef.current += (targetYawRef.current - yawRef.current) * damp;

    // Player movement relative to current camera yaw!
    const p = pos.current;
    let inX = 0;
    let inZ = 0;
    let fromTarget = false;
    const walkFrac = WALK_SPEED / RUN_SPEED;
    let speedFrac = 0;

    if (k.has("forward")) inZ -= 1;
    if (k.has("back")) inZ += 1;
    if (k.has("left")) inX -= 1;
    if (k.has("right")) inX += 1;
    if (inX !== 0 || inZ !== 0) speedFrac = k.has("run") ? 1 : walkFrac;

    const stickLen = Math.min(1, Math.hypot(input.stick.x, input.stick.y));
    if (speedFrac === 0 && stickLen > 0.08) {
      inX = input.stick.x;
      inZ = input.stick.y;
      speedFrac = walkFrac + (1 - walkFrac) * Math.max(0, (stickLen - 0.5) / 0.5);
    }

    let dx = 0;
    let dz = 0;
    let dirLen = Math.hypot(inX, inZ);
    if (dirLen > 0) {
      // Rotate screen-space input by camera yaw so Up always moves into the screen
      const cosY = Math.cos(yawRef.current);
      const sinY = Math.sin(yawRef.current);
      dx = inX * cosY + inZ * sinY;
      dz = -inX * sinY + inZ * cosY;
      input.target = null;
    } else if (input.target) {
      dx = input.target.x - p.x;
      dz = input.target.z - p.z;
      dirLen = Math.hypot(dx, dz);
      if (dirLen < 0.12) {
        input.target = null;
        dirLen = 0;
      } else {
        fromTarget = true;
        speedFrac = walkFrac;
      }
    }

    let vx = 0;
    let vz = 0;
    if (dirLen > 0) {
      let stepDist = speedFrac * RUN_SPEED * dt;
      if (fromTarget) stepDist = Math.min(stepDist, dirLen);
      vx = (dx / dirLen) * (stepDist / dt);
      vz = (dz / dirLen) * (stepDist / dt);
      p.x += vx * dt;
      p.z += vz * dt;
      if (fromTarget && stepDist >= dirLen) input.target = null;
    }

    // Keep player inside the playable city radius
    const rad = Math.hypot(p.x, p.z);
    if (rad > cameraConfig.bounds) {
      p.x *= cameraConfig.bounds / rad;
      p.z *= cameraConfig.bounds / rad;
    }

    // Raise figure slightly when standing on the vinyl record disc or a stage platform
    let groundY = 0;
    if (rad < 15.1) groundY = 0.65;
    else if (
      (Math.abs(p.x - 26) < 10.2 && Math.abs(p.z - 20) < 7.7) ||
      (Math.abs(p.x + 26) < 10.2 && Math.abs(p.z - 22) < 8.2) ||
      (Math.abs(p.x + 24) < 10.2 && Math.abs(p.z + 24) < 7.7) ||
      (Math.abs(p.x - 26) < 10.2 && Math.abs(p.z + 22) < 7.7)
    ) {
      groundY = 0.8;
    }
    p.y += (groundY - p.y) * Math.min(1, dt * 14);

    if (group.current) {
      group.current.position.set(p.x, p.y, p.z);
      if (!reducedMotion && Math.hypot(vx, vz) > 0.2) {
        group.current.rotation.y = Math.atan2(vx, vz);
      }
    }
    if (marker.current) {
      marker.current.visible = Boolean(input.target);
      if (input.target) marker.current.position.set(input.target.x, groundY + 0.04, input.target.z);
    }

    // Position camera smoothly around the figure based on zoom distance & yaw
    const d = distRef.current;
    const aspect = size.width / size.height;
    const portraitBoost = aspect < 0.9 ? 1.18 : 1.0;
    const effDist = d * portraitBoost;
    // Pitch tilts gently lower as you zoom in close to inspect instruments & skyscrapers
    const zoomFrac = THREE.MathUtils.clamp((d - cameraConfig.minDistance) / (cameraConfig.maxDistance - cameraConfig.minDistance), 0, 1);
    const pitch = THREE.MathUtils.lerp(0.36, 0.48, zoomFrac);
    const horiz = effDist * Math.cos(pitch);
    const elev = effDist * Math.sin(pitch);

    const lookX = p.x;
    const lookY = p.y + THREE.MathUtils.lerp(1.4, 3.2, zoomFrac);
    const lookZ = p.z - THREE.MathUtils.lerp(0.5, 4.0, zoomFrac);

    camera.fov = aspect < 0.9 ? 54 : 44;
    camera.position.set(
      lookX + Math.sin(yawRef.current) * horiz,
      Math.max(2.2, p.y + elev),
      lookZ + Math.cos(yawRef.current) * horiz
    );
    camera.lookAt(lookX, lookY, lookZ);
    camera.updateProjectionMatrix();

    // Music follows both player position and camera zoom distance!
    updateCameraMix(p.x, p.z, d);

    // Hidden portal discovery: stand on the glowing vinyl center spindle and zoom in close!
    if (active && rad < 2.4 && d < 26) {
      if (portalTimer.current === 0) portalTimer.current = performance.now();
      if (performance.now() - portalTimer.current > 650) {
        portalTimer.current = 0;
        input.target = null;
        onEnterHiddenWorld();
      }
    } else {
      portalTimer.current = 0;
    }

    if (typeof window !== "undefined") {
      window.__cyberphunk = {
        ...(window.__cyberphunk || {}),
        player: { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)) },
      };
    }
  });

  // Same small white capsule + pink nose figure from PR 1, scaled for the city (1.45x).
  return (
    <>
      <group ref={group} position={[0, 0.65, 11.5]} scale={1.45}>
        <mesh position={[0, 0.6, 0]} castShadow raycast={noRaycast}>
          <capsuleGeometry args={[0.35, 0.5, 6, 16]} />
          <meshStandardMaterial color="#ffffff" roughness={0.35} emissive="#ffeedd" emissiveIntensity={0.18} />
        </mesh>
        <mesh position={[0, 0.75, 0.42]} castShadow raycast={noRaycast}>
          <sphereGeometry args={[0.12, 12, 12]} />
          <meshStandardMaterial color="#ff69b4" emissive="#ff2f8a" emissiveIntensity={0.5} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} raycast={noRaycast}>
          <ringGeometry args={[0.42, 0.58, 32]} />
          <meshBasicMaterial color="#ff69b4" transparent opacity={0.55} />
        </mesh>
      </group>
      <mesh ref={marker} raycast={noRaycast} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.45, 0.65, 32]} />
        <meshBasicMaterial color="#ffe2b0" transparent opacity={0.75} />
      </mesh>
    </>
  );
}

export default function CityScene({ reducedMotion, active, onEnterHiddenWorld }) {
  const world = useMemo(() => buildCityWorld(), []);
  const vinylRef = useRef(null);

  useEffect(() => {
    vinylRef.current = world.getObjectByName("vinyl-disc");
  }, [world]);

  // Gently spin the giant vinyl plaza when audio is active and reducedMotion is off.
  useFrame((_, rawDelta) => {
    if (vinylRef.current && active && !reducedMotion) {
      vinylRef.current.rotation.y -= Math.min(rawDelta, 0.05) * 0.14;
    }
  });

  // Check optional ?shot= query param for deterministic captures
  const shotPreset = useMemo(() => {
    const q = new URLSearchParams(window.location.search);
    const shot = q.get("shot");
    if (!shot) return null;
    const view = q.get("view") || (window.innerWidth < 700 ? "phone" : "desktop");
    return SHOTS[view]?.[shot] || SHOTS.desktop[shot] || null;
  }, []);

  return (
    <>
      <fogExp2 attach="fog" args={["#5a2736", 0.0046]} />
      <SunsetEnv />
      <hemisphereLight args={["#e89c94", "#321a28", 1.25]} />
      <directionalLight
        position={[-44, 62, 36]}
        intensity={2.0}
        color="#ffd4b2"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-85}
        shadow-camera-right={85}
        shadow-camera-top={85}
        shadow-camera-bottom={-85}
        shadow-camera-far={220}
      />
      {/* Warm rim/key lights for the 4 districts and vinyl plaza */}
      <pointLight position={[26, 14, 24]} intensity={55} distance={48} color="#ff9852" />
      <pointLight position={[-26, 14, 26]} intensity={52} distance={48} color="#ff56a2" />
      <pointLight position={[-24, 14, -20]} intensity={48} distance={48} color="#34dcd0" />
      <pointLight position={[26, 14, -18]} intensity={55} distance={48} color="#a876ff" />
      <pointLight position={[0, 16, 0]} intensity={55} distance={44} color="#ffc274" />
      <primitive object={world} />
      <CityPlayerAndCamera
        reducedMotion={reducedMotion}
        active={active}
        shotPreset={shotPreset}
        onEnterHiddenWorld={onEnterHiddenWorld}
      />
      <BloomPost />
    </>
  );
}
