import React, { forwardRef } from "react";
import * as THREE from "three";
import { palette } from "../config.js";
import { FIGURE_EYE_HEIGHT } from "./view.js";

const noRaycast = () => null;

// Visor wraps ~135° centred on +Z (front), reaching onto both sides, none on the back.
export const VISOR_ARC = (Math.PI * 3) / 4;

const BODY_RADIUS = 0.35;
const BODY_LENGTH = 0.5;

// Shared player figure for the city and both hidden worlds: a satin-ceramic robot pill
// keeping the signature pill silhouette, with subtle chassis seams, dark recessed visor
// housing, glowing visor & optic dots, titanium-rimmed headphones, a slim ear antenna,
// and a clean back-mounted vent pack that reads well in the follow-from-behind view.
export const PlayerFigure = forwardRef(function PlayerFigure({ scale = 1, position, castShadow = true }, ref) {
  return (
    <group ref={ref} position={position} scale={scale}>
      {/* The rig squashes and stretches this group about the feet when the figure jumps. */}
      <group name="squash">
        {/* Core satin-ceramic pill body */}
        <mesh position={[0, BODY_LENGTH / 2 + BODY_RADIUS, 0]} castShadow={castShadow} raycast={noRaycast}>
          <capsuleGeometry args={[BODY_RADIUS, BODY_LENGTH, 10, 28]} />
          <meshStandardMaterial color="#f2f0ec" roughness={0.28} metalness={0.18} emissive="#fff1e2" emissiveIntensity={0.1} />
        </mesh>

        {/* Subtle robot chassis seam rings (waist & upper collar) */}
        <mesh position={[0, 0.48, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <torusGeometry args={[BODY_RADIUS + 0.004, 0.011, 8, 36]} />
          <meshStandardMaterial color="#383c46" roughness={0.34} metalness={0.68} />
        </mesh>
        <mesh position={[0, 0.78, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <torusGeometry args={[BODY_RADIUS + 0.003, 0.009, 8, 36]} />
          <meshStandardMaterial color="#383c46" roughness={0.34} metalness={0.68} />
        </mesh>

        {/* Articulated foot-collar base ring */}
        <mesh position={[0, 0.09, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <torusGeometry args={[0.25, 0.022, 8, 28]} />
          <meshStandardMaterial color="#2c303a" roughness={0.38} metalness={0.65} />
        </mesh>

        {/* Recessed dark visor housing behind the glowing strip */}
        <mesh position={[0, 0.63, 0]} raycast={noRaycast}>
          <cylinderGeometry args={[BODY_RADIUS + 0.008, BODY_RADIUS + 0.008, 0.135, 40, 1, true, -(VISOR_ARC + 0.14) / 2, VISOR_ARC + 0.14]} />
          <meshStandardMaterial color="#161922" roughness={0.18} metalness={0.82} side={THREE.DoubleSide} />
        </mesh>

        {/* Signature glowing visor stripe */}
        <mesh position={[0, 0.63, 0]} raycast={noRaycast}>
          <cylinderGeometry args={[BODY_RADIUS + 0.013, BODY_RADIUS + 0.013, 0.068, 40, 1, true, -VISOR_ARC / 2, VISOR_ARC]} />
          <meshStandardMaterial
            color={palette.apricot}
            emissive={palette.sunsetAmber}
            emissiveIntensity={1.65}
            roughness={0.28}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>

        {/* Subtle robot optic dots inside visor */}
        {[-0.1, 0.1].map((ox) => (
          <mesh key={ox} position={[ox, 0.63, BODY_RADIUS + 0.015]} raycast={noRaycast}>
            <sphereGeometry args={[0.02, 10, 10]} />
            <meshStandardMaterial color="#fff8eb" emissive="#ffe5b4" emissiveIntensity={2.1} toneMapped={false} />
          </mesh>
        ))}

        {/* Small chest status indicator */}
        <mesh position={[0, 0.38, BODY_RADIUS + 0.006]} raycast={noRaycast}>
          <boxGeometry args={[0.09, 0.026, 0.014]} />
          <meshStandardMaterial color="#7be8ff" emissive="#3fd4ff" emissiveIntensity={1.4} roughness={0.2} toneMapped={false} />
        </mesh>

        {/* Compact robot power-pack / vent module on the back (-Z) */}
        <group position={[0, 0.54, -(BODY_RADIUS - 0.01)]}>
          <mesh castShadow={castShadow} raycast={noRaycast}>
            <boxGeometry args={[0.24, 0.24, 0.085]} />
            <meshStandardMaterial color="#2f333e" roughness={0.36} metalness={0.62} />
          </mesh>
          {[-0.05, 0.01, 0.07].map((vy) => (
            <mesh key={vy} position={[0, vy, -0.044]} raycast={noRaycast}>
              <boxGeometry args={[0.16, 0.018, 0.012]} />
              <meshStandardMaterial color="#181b22" roughness={0.45} metalness={0.5} />
            </mesh>
          ))}
          <mesh position={[0, -0.08, -0.045]} raycast={noRaycast}>
            <boxGeometry args={[0.07, 0.016, 0.01]} />
            <meshStandardMaterial color={palette.apricot} emissive={palette.sunsetAmber} emissiveIntensity={1.3} toneMapped={false} />
          </mesh>
        </group>

        {/* Headphone arch with brushed-metal accent */}
        <mesh position={[0, FIGURE_EYE_HEIGHT + 0.02, 0]} castShadow={castShadow} raycast={noRaycast}>
          <torusGeometry args={[0.385, 0.034, 10, 32, Math.PI]} />
          <meshStandardMaterial color={palette.terracotta} roughness={0.42} metalness={0.2} />
        </mesh>
        <mesh position={[0, FIGURE_EYE_HEIGHT + 0.02, 0]} raycast={noRaycast}>
          <torusGeometry args={[0.398, 0.012, 8, 32, Math.PI]} />
          <meshStandardMaterial color="#4a505e" roughness={0.32} metalness={0.72} />
        </mesh>

        {/* Ear sensor pods / headphones */}
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.37, FIGURE_EYE_HEIGHT, 0]} rotation={[0, 0, Math.PI / 2]}>
            <mesh castShadow={castShadow} raycast={noRaycast}>
              <cylinderGeometry args={[0.135, 0.135, 0.095, 24]} />
              <meshStandardMaterial color="#3c414d" roughness={0.36} metalness={0.68} />
            </mesh>
            <mesh position={[0, side * 0.01, 0]} castShadow={castShadow} raycast={noRaycast}>
              <cylinderGeometry args={[0.115, 0.115, 0.098, 24]} />
              <meshStandardMaterial color={palette.terracotta} roughness={0.48} metalness={0.14} />
            </mesh>
            <mesh position={[0, side * 0.052, 0]} raycast={noRaycast}>
              <cylinderGeometry args={[0.092, 0.092, 0.02, 24]} />
              <meshStandardMaterial color={palette.apricot} roughness={0.55} />
            </mesh>
          </group>
        ))}

        {/* Slim right-side robot antenna with tiny warm beacon tip */}
        <group position={[0.42, FIGURE_EYE_HEIGHT + 0.14, -0.02]}>
          <mesh castShadow={castShadow} raycast={noRaycast}>
            <cylinderGeometry args={[0.01, 0.014, 0.22, 10]} />
            <meshStandardMaterial color="#464b58" roughness={0.3} metalness={0.75} />
          </mesh>
          <mesh position={[0, 0.12, 0]} raycast={noRaycast}>
            <sphereGeometry args={[0.024, 12, 12]} />
            <meshStandardMaterial color={palette.apricot} emissive={palette.sunsetAmber} emissiveIntensity={1.6} toneMapped={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
});
