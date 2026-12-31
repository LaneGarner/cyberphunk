import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useRealmWarmup } from "./realmWarmup.js";
import { PlayerFigure } from "./PlayerFigure.jsx";
import * as THREE from "three";
import { cameraMemory, usePlayerRig } from "./rig.js";
import { buildStarField } from "./city.js";
import { input, worldState } from "./input.js";
import { hiddenZones, palette } from "../config.js";
import { listener } from "../audio/engine.js";

// The original PR 1 walkable music world, preserved as a dark starry place hidden
// inside the centre of the city's giant vinyl record.

const RETURN_PORTAL = [0, 13.5];
const noRaycast = () => null;

export const HIDDEN_SHOTS = {
  hidden: { player: [0, 8.5], facing: Math.PI, dist: 16, yaw: 0, pitch: 0.62 },
};

function Zone({ zone }) {
  const [x, z] = zone.position;
  return (
    <group position={[x, 0, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} raycast={noRaycast}>
        <ringGeometry args={[zone.outerRadius - 0.08, zone.outerRadius, 96]} />
        <meshBasicMaterial color={zone.color} transparent opacity={0.2} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} raycast={noRaycast}>
        <circleGeometry args={[zone.innerRadius, 64]} />
        <meshBasicMaterial color={zone.color} transparent opacity={0.1} />
      </mesh>
      <mesh position={[0, 1.2, 0]} raycast={noRaycast}>
        <icosahedronGeometry args={[0.9, 0]} />
        <meshLambertMaterial color={zone.color} flatShading />
      </mesh>
    </group>
  );
}

export default function HiddenWorld({ reducedMotion, shot, onReturn, rigRef, active = true }) {
  const group = useRef();
  const activeRef = useRef(active);
  activeRef.current = active;
  const stars = useMemo(() => buildStarField({ count: 1500, radius: 90, minY: -1, seed: 1 }), []);
  useEffect(
    () => () => {
      stars.geometry.dispose();
      stars.material.dispose();
    },
    [stars]
  );

  const rig = usePlayerRig({
    memoryKey: "hidden",
    start: [0, 8.5],
    startDistance: 16,
    startYaw: 0,
    startPitch: 0.62,
    bounds: 26,
    scale: 1,
    walkSpeed: 3,
    runSpeed: 7,
    maxDistance: 45,
    active,
    wideLift: false,
    reducedMotion,
  });

  const background = useMemo(() => new THREE.Color("#272727"), []);
  useRealmWarmup(group, activeRef, () => {
    rig.api.teleport(0, 8.5);
    const saved = cameraMemory.get("hidden");
    rig.api.setView({ ...(saved ?? { dist: 16, yaw: 0, pitch: 0.62 }), instant: true });
    rig.state.speed = 0;
    rig.state.facing = Math.PI;
    portalTimer.current = 0;
  }, active, background);

  useEffect(() => {
    if (!active) return undefined;
    if (rigRef) rigRef.current = rig.api;
    return () => {
      rig.api.saveView();
      if (rigRef && rigRef.current === rig.api) rigRef.current = null;
    };
  }, [rig.api, rigRef, active]);

  useEffect(() => {
    if (shot && HIDDEN_SHOTS[shot]) rig.api.setShot(HIDDEN_SHOTS[shot]);
  }, [shot, rig.api]);

  const portalTimer = useRef(0);
  const onReturnRef = useRef(onReturn);
  onReturnRef.current = onReturn;

  useFrame((_, rawDelta) => {
    if (!activeRef.current) return;
    const dt = Math.min(rawDelta, 0.05);
    const p = rig.state.pos;
    listener.mode = "hidden";
    listener.x = p.x;
    listener.z = p.z;
    listener.speed = rig.state.speed;
    worldState.realm = "hidden";
    worldState.place = "hidden";
    worldState.x = p.x;
    worldState.y = p.y;
    worldState.z = p.z;

    // Step onto the glowing return ring to climb back up into the city.
    if (!rig.state.shot && input.enabled && Math.hypot(p.x - RETURN_PORTAL[0], p.z - RETURN_PORTAL[1]) < 1.8) {
      portalTimer.current += dt;
      if (portalTimer.current > 0.55) {
        portalTimer.current = 0;
        onReturnRef.current();
      }
    } else {
      portalTimer.current = 0;
    }
  });

  return (
    <>
      {active && <primitive object={background} attach="background" />}
      <group ref={group} visible={active}>
      <primitive object={stars} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[10, 15, 10]} intensity={1.4} color="#ffe6cc" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
        <planeGeometry args={[200, 200]} />
        <meshLambertMaterial color="#1f1c22" />
      </mesh>
      <gridHelper args={[60, 30, "#4a3e44", "#332c33"]} position={[0, 0.005, 0]} raycast={noRaycast} />
      {hiddenZones.map((zone) => (
        <Zone key={zone.id} zone={zone} />
      ))}
      <group position={[RETURN_PORTAL[0], 0.02, RETURN_PORTAL[1]]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <ringGeometry args={[1.35, 1.85, 48]} />
          <meshBasicMaterial color={palette.sunsetAmber} transparent opacity={0.8} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} raycast={noRaycast}>
          <circleGeometry args={[1.35, 48]} />
          <meshBasicMaterial color={palette.coral} transparent opacity={0.25} />
        </mesh>
      </group>
      <PlayerFigure ref={rig.figure} scale={1} castShadow={false} />
      <mesh ref={rig.marker} raycast={noRaycast} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.3, 0.42, 32]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.7} />
      </mesh>
      </group>
    </>
  );
}
