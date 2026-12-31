import React, { forwardRef } from "react";
import * as THREE from "three";
import { palette } from "../config.js";
import { FIGURE_EYE_HEIGHT } from "./view.js";

const noRaycast = () => null;

// Visor wraps ~135° centred on +Z (front), reaching onto both sides, none on the back.
export const VISOR_ARC = (Math.PI * 3) / 4;

const BODY_RADIUS = 0.35;
const BODY_LENGTH = 0.5;

// Shared player figure for the city and both hidden worlds: a plain white pill wearing
// warm headphones and a soft glowing visor stripe that makes the facing direction obvious.
// The cups sit at eye level: the first-person camera (view.js eyePose) looks out from
// between them, and the rig hides the whole group while the camera is that close.
export const PlayerFigure = forwardRef(function PlayerFigure({ scale = 1, position, castShadow = true }, ref) {
  return (
    <group ref={ref} position={position} scale={scale}>
      {/* The rig squashes and stretches this group about the feet when the figure hops. */}
      <group name="squash">
        <mesh position={[0, BODY_LENGTH / 2 + BODY_RADIUS, 0]} castShadow={castShadow} raycast={noRaycast}>
          <capsuleGeometry args={[BODY_RADIUS, BODY_LENGTH, 8, 24]} />
          <meshStandardMaterial color="#ffffff" roughness={0.38} emissive="#fff1e2" emissiveIntensity={0.16} />
        </mesh>

        <mesh position={[0, FIGURE_EYE_HEIGHT + 0.02, 0]} castShadow={castShadow} raycast={noRaycast}>
          <torusGeometry args={[0.385, 0.034, 10, 32, Math.PI]} />
          <meshStandardMaterial color={palette.terracotta} roughness={0.45} metalness={0.1} />
        </mesh>
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.37, FIGURE_EYE_HEIGHT, 0]} rotation={[0, 0, Math.PI / 2]}>
            <mesh castShadow={castShadow} raycast={noRaycast}>
              <cylinderGeometry args={[0.13, 0.13, 0.09, 24]} />
              <meshStandardMaterial color={palette.terracotta} roughness={0.5} metalness={0.1} />
            </mesh>
            <mesh position={[0, side * 0.05, 0]} raycast={noRaycast}>
              <cylinderGeometry args={[0.1, 0.1, 0.02, 24]} />
              <meshStandardMaterial color={palette.apricot} roughness={0.6} />
            </mesh>
          </group>
        ))}

        <mesh position={[0, 0.62, 0]} raycast={noRaycast}>
          <cylinderGeometry args={[BODY_RADIUS + 0.012, BODY_RADIUS + 0.012, 0.085, 40, 1, true, -VISOR_ARC / 2, VISOR_ARC]} />
          <meshStandardMaterial
            color={palette.apricot}
            emissive={palette.sunsetAmber}
            emissiveIntensity={1.6}
            roughness={0.3}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
});
