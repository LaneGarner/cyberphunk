import React, { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { input } from "./input.js";
import { updateHiddenMix } from "../audio/engine.js";

// The original PR 1 walkable 3D music world, preserved as a hidden strange place
// discovered inside the center of the city's giant vinyl record plaza.

const HIDDEN_STEMS = [
  { id: "drums", position: [0, 1], innerRadius: 4, outerRadius: 11, color: "#ff69b4", volume: 0.9 },
  { id: "bass", position: [-11, -6], innerRadius: 4, outerRadius: 11, color: "#4fd1ff", volume: 0.9 },
  { id: "keys", position: [11, -6], innerRadius: 4, outerRadius: 11, color: "#ffd166", volume: 0.8 },
  { id: "guitar", position: [0, -17], innerRadius: 4, outerRadius: 11, color: "#9bff8a", volume: 0.8 },
];

const RETURN_PORTAL = [0, 13.5];
const WALK_SPEED = 3;
const RUN_SPEED = 7;
const BOUNDS = 26;
const noRaycast = () => null;

function Stars({ count = 1500, radius = 90 }) {
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = 2 * Math.PI * Math.random();
      const phi = Math.acos(2 * Math.random() - 1);
      const r = radius * (0.85 + 0.15 * Math.random());
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.cos(phi);
      arr[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    return arr;
  }, [count, radius]);
  return (
    <points raycast={noRaycast}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#ffffff" size={1.6} sizeAttenuation={false} />
    </points>
  );
}

function Zone({ stem }) {
  const [x, z] = stem.position;
  return (
    <group position={[x, 0, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} raycast={noRaycast}>
        <ringGeometry args={[stem.outerRadius - 0.08, stem.outerRadius, 96]} />
        <meshBasicMaterial color={stem.color} transparent opacity={0.18} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} raycast={noRaycast}>
        <circleGeometry args={[stem.innerRadius, 64]} />
        <meshBasicMaterial color={stem.color} transparent opacity={0.1} />
      </mesh>
      <mesh position={[0, 1.2, 0]} raycast={noRaycast}>
        <icosahedronGeometry args={[0.9, 0]} />
        <meshLambertMaterial color={stem.color} flatShading />
      </mesh>
    </group>
  );
}

function HiddenPlayer({ reducedMotion, active, onReturnToCity }) {
  const group = useRef();
  const marker = useRef();
  const pos = useRef(new THREE.Vector3(0, 0, 8.5));
  const speed = useRef(0);
  const portalTimer = useRef(0);
  const { camera, size } = useThree();
  const camTarget = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const p = pos.current;
    let dx = 0;
    let dz = 0;
    let fromTarget = false;
    const walkFraction = WALK_SPEED / RUN_SPEED;
    let speedFraction = 0;

    const k = input.keys;
    if (k.has("forward")) dz -= 1;
    if (k.has("back")) dz += 1;
    if (k.has("left")) dx -= 1;
    if (k.has("right")) dx += 1;
    if (dx !== 0 || dz !== 0) speedFraction = k.has("run") ? 1 : walkFraction;

    const stickLen = Math.min(1, Math.hypot(input.stick.x, input.stick.y));
    if (speedFraction === 0 && stickLen > 0.08) {
      dx = input.stick.x;
      dz = input.stick.y;
      speedFraction = walkFraction + (1 - walkFraction) * Math.max(0, (stickLen - 0.5) / 0.5);
    }

    let dirLen = Math.hypot(dx, dz);
    if (dirLen > 0) {
      input.target = null;
    } else if (input.target) {
      dx = input.target.x - p.x;
      dz = input.target.z - p.z;
      dirLen = Math.hypot(dx, dz);
      if (dirLen < 0.05) {
        input.target = null;
        dirLen = 0;
      } else {
        fromTarget = true;
        speedFraction = walkFraction;
      }
    }

    let vx = 0;
    let vz = 0;
    if (dirLen > 0) {
      let distance = speedFraction * RUN_SPEED * dt;
      if (fromTarget) distance = Math.min(distance, dirLen);
      vx = (dx / dirLen) * (distance / dt);
      vz = (dz / dirLen) * (distance / dt);
      p.x += vx * dt;
      p.z += vz * dt;
      if (fromTarget && distance >= dirLen) input.target = null;
    }

    const r = Math.hypot(p.x, p.z);
    if (r > BOUNDS) {
      p.x *= BOUNDS / r;
      p.z *= BOUNDS / r;
    }

    const instant = Math.hypot(vx, vz);
    speed.current += (instant - speed.current) * Math.min(1, dt * 6);

    if (group.current) {
      group.current.position.set(p.x, 0, p.z);
      if (!reducedMotion && instant > 0.1) {
        group.current.rotation.y = Math.atan2(vx, vz);
      }
    }
    if (marker.current) {
      marker.current.visible = Boolean(input.target);
      if (input.target) marker.current.position.set(input.target.x, 0.02, input.target.z);
    }

    const aspect = size.width / size.height;
    const pullBack = aspect < 1 ? Math.min(1.8, 1 / Math.sqrt(aspect)) : 1;
    camTarget.set(p.x, 9 * pullBack, p.z + 13 * pullBack);
    if (reducedMotion) camera.position.copy(camTarget);
    else camera.position.lerp(camTarget, Math.min(1, dt * 3));
    look.set(p.x, 0.5, p.z - 2);
    camera.lookAt(look);

    if (active) updateHiddenMix(p.x, p.z, speed.current, HIDDEN_STEMS);

    // Step onto the glowing return portal ring to climb back up into the city.
    const distPortal = Math.hypot(p.x - RETURN_PORTAL[0], p.z - RETURN_PORTAL[1]);
    if (distPortal < 1.8) {
      portalTimer.current += dt;
      if (portalTimer.current > 0.55) {
        portalTimer.current = 0;
        input.target = null;
        onReturnToCity();
      }
    } else {
      portalTimer.current = 0;
    }

    if (typeof window !== "undefined") {
      window.__cyberphunk = {
        ...(window.__cyberphunk || {}),
        player: { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)) },
        speed: Number(speed.current.toFixed(2)),
      };
    }
  });

  return (
    <>
      <group ref={group} position={[0, 0, 8.5]}>
        <mesh position={[0, 0.6, 0]} raycast={noRaycast}>
          <capsuleGeometry args={[0.35, 0.5, 6, 16]} />
          <meshLambertMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0.75, 0.42]} raycast={noRaycast}>
          <sphereGeometry args={[0.12, 12, 12]} />
          <meshLambertMaterial color="#ff69b4" />
        </mesh>
      </group>
      <mesh ref={marker} raycast={noRaycast} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.3, 0.42, 32]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.7} />
      </mesh>
    </>
  );
}

export default function HiddenWorld({ reducedMotion, active, onReturnToCity }) {
  return (
    <>
      <color attach="background" args={["#272727"]} />
      <Stars />
      <ambientLight intensity={0.6} />
      <directionalLight position={[10, 15, 10]} intensity={1.4} />
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerDown={(e) => {
          input.target = { x: e.point.x, z: e.point.z };
        }}
      >
        <planeGeometry args={[200, 200]} />
        <meshLambertMaterial color="#1d2230" />
      </mesh>
      <gridHelper args={[60, 30, "#3a4258", "#2c3346"]} position={[0, 0.005, 0]} raycast={noRaycast} />
      {HIDDEN_STEMS.map((stem) => (
        <Zone key={stem.id} stem={stem} />
      ))}
      {/* Glowing warm sunset portal ring back to the city */}
      <group position={[RETURN_PORTAL[0], 0.02, RETURN_PORTAL[1]]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <ringGeometry args={[1.35, 1.85, 48]} />
          <meshBasicMaterial color="#ff7a1f" transparent opacity={0.75} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} raycast={noRaycast}>
          <circleGeometry args={[1.35, 48]} />
          <meshBasicMaterial color="#ff2f8a" transparent opacity={0.22} />
        </mesh>
      </group>
      <HiddenPlayer reducedMotion={reducedMotion} active={active} onReturnToCity={onReturnToCity} />
    </>
  );
}
