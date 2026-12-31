import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useRealmWarmup } from "./realmWarmup.js";
import * as THREE from "three";
import { PlayerFigure } from "./PlayerFigure.jsx";
import { cameraMemory, usePlayerRig } from "./rig.js";
import { buildStarField } from "./city.js";
import { input, worldState } from "./input.js";
import { palette } from "../config.js";
import { listener } from "../audio/engine.js";

// Lane's 2022 first commit (1d03bc1): a star field, a tilted plane and a box you click
// to make it jump. Its plane was rotated by (-π/2) - 30 rad, which leaves a 0.155 rad
// lean; here that lean becomes the gentle tilt of the walkable ground, in warm tones.

const TILT = 0.155;
const SLOPE = Math.tan(TILT);
const GRAVITY = -9.82;
const RESTITUTION = 0.45;
const CUBE_HALF = 0.5;
const RETURN_RING = [6, 5];
const noRaycast = () => null;

const groundAt = (x, z) => -SLOPE * z;
const cubeCollider = [{ minX: -0.6, maxX: 0.6, minZ: -0.6, maxZ: 0.6, height: 3 }];

export const ORIGIN_SHOTS = {
  origin: { player: [-2.5, 6], facing: Math.PI * 0.9, dist: 12, yaw: 0.25, pitch: 0.42 },
};

export default function OriginWorld({ reducedMotion, shot, onReturn, rigRef, active = true }) {
  const group = useRef();
  const activeRef = useRef(active);
  activeRef.current = active;
  const stars = useMemo(() => buildStarField({ count: 3000, radius: 100, minY: 0.02, seed: 2022 }), []);
  useEffect(
    () => () => {
      stars.geometry.dispose();
      stars.material.dispose();
    },
    [stars]
  );

  const cube = useRef();
  const body = useRef({ y: 2, vy: 0, spin: 0 });

  const onTap = useMemo(
    () => (raycaster) => {
      if (!cube.current || raycaster.intersectObject(cube.current, false).length === 0) return false;
      body.current.vy = 5.2;
      body.current.spin = (Math.random() - 0.5) * 6;
      return true;
    },
    []
  );

  const rig = usePlayerRig({
    memoryKey: "origin",
    minPitch: -1.42,
    maxPitch: 1.42,
    allowUnderground: true,
    start: [0, 6],
    startDistance: 12,
    startYaw: 0.25,
    startPitch: 0.42,
    groundAt,
    colliders: cubeCollider,
    bounds: 30,
    scale: 1,
    walkSpeed: 3.5,
    runSpeed: 7.5,
    maxDistance: 1500,
    active,
    wideLift: false,
    reducedMotion,
    onTap,
  });

  const background = useMemo(() => new THREE.Color("#241a22"), []);
  const fog = useMemo(() => new THREE.Fog("#3a2a30", 30, 120), []);
  useRealmWarmup(group, activeRef, () => {
    rig.api.teleport(0, 6);
    const saved = cameraMemory.get("origin");
    rig.api.setView({ ...(saved ?? { dist: 12, yaw: 0.25, pitch: 0.42 }), instant: true });
    rig.state.speed = 0;
    rig.state.facing = Math.PI;
    ringTimer.current = 0;
    body.current = { y: 2, vy: 0, spin: 0 };
  }, active, background, fog);

  useEffect(() => {
    if (!active) return undefined;
    if (rigRef) rigRef.current = rig.api;
    return () => {
      rig.api.saveView();
      if (rigRef && rigRef.current === rig.api) rigRef.current = null;
    };
  }, [rig.api, rigRef, active]);

  useEffect(() => {
    if (shot && ORIGIN_SHOTS[shot]) rig.api.setShot(ORIGIN_SHOTS[shot]);
  }, [shot, rig.api]);

  const ringTimer = useRef(0);
  const onReturnRef = useRef(onReturn);
  onReturnRef.current = onReturn;

  useFrame((_, rawDelta) => {
    if (!activeRef.current) return;
    const dt = Math.min(rawDelta, 0.05);

    // Smooth gravity + damped bounce on the tilted plane.
    const b = body.current;
    const rest = CUBE_HALF / Math.cos(TILT);
    b.vy += GRAVITY * dt;
    b.y += b.vy * dt;
    if (b.y <= rest) {
      b.y = rest;
      b.vy = Math.abs(b.vy) > 0.6 ? -b.vy * RESTITUTION : 0;
      b.spin *= 0.5;
    }
    if (cube.current) {
      cube.current.position.y = b.y;
      if (!reducedMotion) cube.current.rotation.y += b.spin * dt;
    }

    const p = rig.state.pos;
    listener.mode = "origin";
    listener.x = p.x;
    listener.z = p.z;
    worldState.realm = "origin";
    worldState.place = "origin";
    worldState.x = p.x;
    worldState.y = p.y;
    worldState.z = p.z;

    if (!rig.state.shot && input.enabled && Math.hypot(p.x - RETURN_RING[0], p.z - RETURN_RING[1]) < 1.5) {
      ringTimer.current += dt;
      if (ringTimer.current > 0.55) {
        ringTimer.current = 0;
        onReturnRef.current();
      }
    } else {
      ringTimer.current = 0;
    }
  });

  return (
    <>
      {active && <primitive object={background} attach="background" />}
      {active && <primitive object={fog} attach="fog" />}
      <group ref={group} visible={active}>
      <primitive object={stars} />
      <ambientLight intensity={0.55} color="#ffe2cc" />
      <hemisphereLight args={["#f3c3a4", "#2a2230", 0.5]} />
      <spotLight position={[10, 15, 10]} angle={0.3} penumbra={0.6} intensity={260} color="#ffd2b0" />
      <mesh rotation={[-Math.PI / 2 + TILT, 0, 0]} raycast={noRaycast}>
        <planeGeometry args={[100, 100]} />
        <meshLambertMaterial color={palette.originTeal} />
      </mesh>
      {/* Underside: back faces only, so it never draws over the opaque top (no z-fighting);
          see-through from below, no depth writes or shadows, drawn after opaque objects. */}
      <mesh rotation={[-Math.PI / 2 + TILT, 0, 0]} raycast={noRaycast} renderOrder={1}>
        <planeGeometry args={[100, 100]} />
        <meshLambertMaterial color={palette.originTeal} side={THREE.BackSide} transparent opacity={0.32} depthWrite={false} />
      </mesh>
      <mesh ref={cube} position={[0, 2, 0]} rotation={[TILT, 0, 0]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshLambertMaterial color={palette.coral} emissive="#4a1e14" />
      </mesh>
      <group position={[RETURN_RING[0], groundAt(...RETURN_RING) + 0.03, RETURN_RING[1]]} rotation={[TILT, 0, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <ringGeometry args={[1.0, 1.4, 48]} />
          <meshBasicMaterial color={palette.apricot} transparent opacity={0.85} toneMapped={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} raycast={noRaycast}>
          <circleGeometry args={[1.0, 48]} />
          <meshBasicMaterial color={palette.coral} transparent opacity={0.25} />
        </mesh>
      </group>
      <PlayerFigure ref={rig.figure} scale={1} castShadow={false} />
      <mesh ref={rig.marker} raycast={noRaycast} rotation={[-Math.PI / 2 + TILT, 0, 0]} visible={false}>
        <ringGeometry args={[0.3, 0.42, 32]} />
        <meshBasicMaterial color={palette.cream} transparent opacity={0.7} />
      </mesh>
      </group>
    </>
  );
}
