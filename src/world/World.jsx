import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { stems, movement, spawn } from "../config.js";
import { updateMix } from "../audio/engine.js";

// Shared input. Keyboard and the touch joystick write here. The player reads it.
export const input = {
  keys: new Set(),
  stick: { x: 0, y: 0 }, // touch joystick, each axis -1..1
  target: null, // ground point from a click or tap: { x, z }
};

const noRaycast = () => null;

// Static star field, like the original demo. drei's Stars draw too small to see
// from this camera distance, so this uses fixed-size points.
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

const KEY_MAP = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  ShiftLeft: "run",
  ShiftRight: "run",
};

export function useKeyboard() {
  useEffect(() => {
    const down = (e) => {
      const action = KEY_MAP[e.code];
      if (!action) return;
      // Let the Start button and other controls keep their own keys.
      if (e.target instanceof HTMLButtonElement && action !== "run") return;
      e.preventDefault();
      input.keys.add(action);
      input.target = null;
    };
    const up = (e) => {
      const action = KEY_MAP[e.code];
      if (action) input.keys.delete(action);
    };
    const clear = () => input.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, []);
}

function Ground() {
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      onPointerDown={(e) => {
        input.target = { x: e.point.x, z: e.point.z };
      }}
    >
      <planeGeometry args={[200, 200]} />
      <meshLambertMaterial color="#1d2230" />
    </mesh>
  );
}

function Zone({ stem }) {
  const [x, z] = stem.position;
  return (
    <group position={[x, 0, z]}>
      {/* Outer ring: where the stem starts to fade in. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} raycast={noRaycast}>
        <ringGeometry args={[stem.outerRadius - 0.08, stem.outerRadius, 96]} />
        <meshBasicMaterial color={stem.color} transparent opacity={0.18} />
      </mesh>
      {/* Inner disc: where the stem is at full volume. */}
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

function Player({ reducedMotion, active }) {
  const group = useRef();
  const marker = useRef();
  const pos = useRef(new THREE.Vector3(spawn[0], 0, spawn[1]));
  const speed = useRef(0);
  const { camera, size } = useThree();
  const camTarget = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const p = pos.current;
    let dx = 0;
    let dz = 0;
    let fromTarget = false;
    // Fraction of run speed: walking is slower than running.
    const walkFraction = movement.walkSpeed / movement.runSpeed;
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
      // A small tilt walks. A full tilt runs.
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

    // Move. speedFraction is 0..1 of run speed, and sets the actual speed.
    let vx = 0;
    let vz = 0;
    if (dirLen > 0) {
      let distance = speedFraction * movement.runSpeed * dt;
      if (fromTarget) distance = Math.min(distance, dirLen); // do not pass the target
      vx = (dx / dirLen) * (distance / dt);
      vz = (dz / dirLen) * (distance / dt);
      p.x += vx * dt;
      p.z += vz * dt;
      if (fromTarget && distance >= dirLen) input.target = null;
    }

    // Keep the player inside the world.
    const r = Math.hypot(p.x, p.z);
    if (r > movement.bounds) {
      p.x *= movement.bounds / r;
      p.z *= movement.bounds / r;
    }

    const instant = Math.hypot(vx, vz);
    // Smooth the speed so the filter does not jump.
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

    // Camera follows behind and above the player.
    const aspect = size.width / size.height;
    const pullBack = aspect < 1 ? Math.min(1.8, 1 / Math.sqrt(aspect)) : 1;
    camTarget.set(p.x, 9 * pullBack, p.z + 13 * pullBack);
    if (reducedMotion) camera.position.copy(camTarget);
    else camera.position.lerp(camTarget, Math.min(1, dt * 3));
    look.set(p.x, 0.5, p.z - 2);
    camera.lookAt(look);

    if (active) updateMix(p.x, p.z, speed.current);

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
      <group ref={group} position={[spawn[0], 0, spawn[1]]}>
        <mesh position={[0, 0.6, 0]} raycast={noRaycast}>
          <capsuleGeometry args={[0.35, 0.5, 6, 16]} />
          <meshLambertMaterial color="#ffffff" />
        </mesh>
        {/* Nose shows which way the player faces. */}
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

export default function World({ reducedMotion, active }) {
  useKeyboard();
  return (
    <>
      <color attach="background" args={["#272727"]} />
      <Stars />
      <ambientLight intensity={0.6} />
      <directionalLight position={[10, 15, 10]} intensity={1.4} />
      <Ground />
      <gridHelper args={[60, 30, "#3a4258", "#2c3346"]} position={[0, 0.005, 0]} raycast={noRaycast} />
      {stems.map((stem) => (
        <Zone key={stem.id} stem={stem} />
      ))}
      <Player reducedMotion={reducedMotion} active={active} />
    </>
  );
}
