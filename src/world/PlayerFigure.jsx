import React, { forwardRef, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const noRaycast = () => null;

// Kept for backward compatibility with any external import.
export const VISOR_ARC = (Math.PI * 3) / 4;

const BODY_RADIUS = 0.35;
const SEAM_Y = 0.56;

const DOME_CENTER_Y = SEAM_Y + 0.18;
const HEADPHONE_WHITE = "#eeede9";
// Cups sit on the dome a touch above its widest line, tilted to follow its curve.
const CUP_TILT = 0.36;
const CUP_OFFSET = BODY_RADIUS + 0.045;
const CUSHION_OFFSET = BODY_RADIUS + 0.006;

// Slim headband: one smooth elliptical arc hugging the dome, its ends tucked into the cups.
const HEADBAND_GEOMETRY = (() => {
  const pts = [];
  const a = 0.36;
  const b = 0.166;
  const cy = 0.95;
  for (let i = 0; i <= 24; i++) {
    const th = -0.15 + (i / 24) * (Math.PI + 0.3);
    pts.push(new THREE.Vector3(a * Math.cos(th), cy + b * Math.sin(th), 0));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.014, 10, false);
})();

const NOZZLE_OFFSETS = [
  [-0.135, 0.11, -0.135],
  [0.135, 0.11, -0.135],
  [-0.135, 0.11, 0.135],
  [0.135, 0.11, 0.135],
];

// Dude (mockup M3): minimal floating pill capsule.
// Smoked dark glass top dome with two soft round amber eyes glowing inside,
// satin white lower body joined by one clean line, matte-white over-ear headphones
// (slim flat oval cups with soft cushions + a slim smooth headband), faint cyan hover glow underneath,
// and 4 sleek flush Roadster-style cold-gas thruster nozzles at the base.
export const PlayerFigure = forwardRef(function PlayerFigure({ scale = 1, position, castShadow = true }, ref) {
  const leftEyeRef = useRef(null);
  const rightEyeRef = useRef(null);
  const hoverGlowRef = useRef(null);
  const jetsGroupRef = useRef(null);
  const jetMatsRef = useRef([]);
  const blinkRef = useRef({ nextAt: 2.8, t: 0 });

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta || 1 / 60, 0.05);
    const t = state.clock.elapsedTime;
    const root = typeof ref === "object" && ref ? ref.current : null;
    const ud = root?.userData || {};
    const reducedMotion = Boolean(ud.reducedMotion);
    const thruster = Math.max(0, Math.min(1, ud.thrusterLevel || 0));

    // Gentle natural eye blink
    const b = blinkRef.current;
    b.t += dt;
    let eyeScaleY = 1;
    if (!reducedMotion && b.t >= b.nextAt) {
      const elapsed = b.t - b.nextAt;
      if (elapsed < 0.13) {
        eyeScaleY = Math.max(0.12, Math.abs(Math.cos((elapsed / 0.13) * Math.PI)));
      } else {
        b.nextAt = b.t + 2.6 + ((Math.sin(t * 7.3) * 0.5 + 0.5) * 3.2);
      }
    }
    if (leftEyeRef.current) leftEyeRef.current.scale.y = eyeScaleY;
    if (rightEyeRef.current) rightEyeRef.current.scale.y = eyeScaleY;

    // Subtle hover glow pulse underneath
    if (hoverGlowRef.current) {
      const pulse = reducedMotion ? 1 : 0.92 + 0.08 * Math.sin(t * 2.4);
      hoverGlowRef.current.material.opacity = (0.28 + thruster * 0.22) * pulse;
      const s = 1 + thruster * 0.25;
      hoverGlowRef.current.scale.set(s, s, 1);
    }

    // Roadster-style cold-gas thrusters: crisp white-to-pale-blue vapor cones while airborne
    if (jetsGroupRef.current) {
      const active = thruster > 0.02;
      jetsGroupRef.current.visible = active;
      if (active) {
        const sputter = reducedMotion ? 1 : 0.86 + 0.14 * Math.sin(t * 38.0);
        const len = (0.22 + thruster * 0.62) * sputter;
        const rad = 0.72 + thruster * 0.35;
        jetsGroupRef.current.children.forEach((cone, idx) => {
          const jitter = reducedMotion ? 1 : 0.93 + 0.07 * Math.sin(t * 44 + idx * 1.7);
          cone.scale.set(rad, len * jitter, rad);
          cone.position.y = -(len * jitter) * 0.5;
        });
        for (const mat of jetMatsRef.current) {
          if (mat) mat.opacity = Math.min(0.88, (0.25 + thruster * 0.65) * sputter);
        }
      }
    }
  });

  return (
    <group ref={ref} position={position} scale={scale}>
      {/* The rig squashes and stretches this group about the feet when Dude jumps. */}
      <group name="squash">
        {/* Lower satin white pill body: bottom hemisphere + lower cylinder */}
        <mesh position={[0, BODY_RADIUS, 0]} castShadow={castShadow} raycast={noRaycast}>
          <sphereGeometry args={[BODY_RADIUS, 32, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
          <meshStandardMaterial color="#f3f2ee" roughness={0.26} metalness={0.05} />
        </mesh>
        <mesh position={[0, (BODY_RADIUS + SEAM_Y) / 2, 0]} castShadow={castShadow} raycast={noRaycast}>
          <cylinderGeometry args={[BODY_RADIUS, BODY_RADIUS, SEAM_Y - BODY_RADIUS, 32, 1, false]} />
          <meshStandardMaterial color="#f3f2ee" roughness={0.26} metalness={0.05} />
        </mesh>

        {/* Single clean horizontal seam joining lower body and smoked glass dome */}
        <mesh position={[0, SEAM_Y, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <torusGeometry args={[BODY_RADIUS + 0.002, 0.006, 8, 36]} />
          <meshStandardMaterial color="#2a2826" roughness={0.4} metalness={0.35} />
        </mesh>

        {/* Inner dark core behind the smoked glass dome so eyes float inside */}
        <mesh position={[0, SEAM_Y + 0.09, 0]} raycast={noRaycast}>
          <cylinderGeometry args={[BODY_RADIUS - 0.032, BODY_RADIUS - 0.032, 0.18, 24]} />
          <meshStandardMaterial color="#14110f" roughness={0.85} metalness={0.05} />
        </mesh>
        <mesh position={[0, SEAM_Y + 0.18, 0]} raycast={noRaycast}>
          <sphereGeometry args={[BODY_RADIUS - 0.032, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#14110f" roughness={0.85} metalness={0.05} />
        </mesh>

        {/* Two soft round glowing amber eyes inside the smoked glass dome */}
        <mesh ref={leftEyeRef} position={[-0.105, SEAM_Y + 0.15, BODY_RADIUS - 0.045]} raycast={noRaycast}>
          <sphereGeometry args={[0.054, 16, 16]} />
          <meshStandardMaterial color="#ffbe66" emissive="#ff9c38" emissiveIntensity={2.1} roughness={0.25} toneMapped={false} />
        </mesh>
        <mesh ref={rightEyeRef} position={[0.105, SEAM_Y + 0.15, BODY_RADIUS - 0.045]} raycast={noRaycast}>
          <sphereGeometry args={[0.054, 16, 16]} />
          <meshStandardMaterial color="#ffbe66" emissive="#ff9c38" emissiveIntensity={2.1} roughness={0.25} toneMapped={false} />
        </mesh>

        {/* Outer smoked dark glass top dome (short cylinder + upper hemisphere) */}
        <mesh position={[0, SEAM_Y + 0.09, 0]} castShadow={castShadow} raycast={noRaycast}>
          <cylinderGeometry args={[BODY_RADIUS, BODY_RADIUS, 0.18, 32, 1, true]} />
          <meshPhysicalMaterial
            color="#26201c"
            roughness={0.08}
            metalness={0.08}
            clearcoat={1}
            clearcoatRoughness={0.06}
            transparent
            opacity={0.74}
          />
        </mesh>
        <mesh position={[0, SEAM_Y + 0.18, 0]} castShadow={castShadow} raycast={noRaycast}>
          <sphereGeometry args={[BODY_RADIUS, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshPhysicalMaterial
            color="#26201c"
            roughness={0.08}
            metalness={0.08}
            clearcoat={1}
            clearcoatRoughness={0.06}
            transparent
            opacity={0.74}
          />
        </mesh>

        {/* Matte-white over-ear headphones: slim flat oval cups with a soft cushion against the dome, slim smooth headband */}
        <mesh geometry={HEADBAND_GEOMETRY} castShadow={castShadow} raycast={noRaycast}>
          <meshStandardMaterial color={HEADPHONE_WHITE} roughness={0.72} metalness={0} />
        </mesh>
        {[-1, 1].map((side) => (
          <group key={side} position={[0, DOME_CENTER_Y, 0]} rotation={[0, 0, side * CUP_TILT]}>
            <mesh position={[side * CUP_OFFSET, 0, 0]} scale={[0.3, 1.14, 1]} castShadow={castShadow} raycast={noRaycast}>
              <sphereGeometry args={[0.112, 28, 18]} />
              <meshStandardMaterial color={HEADPHONE_WHITE} roughness={0.72} metalness={0} />
            </mesh>
            <mesh position={[side * CUSHION_OFFSET, 0, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1, 1.14, 1]} raycast={noRaycast}>
              <torusGeometry args={[0.086, 0.019, 12, 32]} />
              <meshStandardMaterial color={HEADPHONE_WHITE} roughness={0.85} metalness={0} />
            </mesh>
          </group>
        ))}

        {/* 4 flush minimal Roadster-style cold-gas thruster nozzles at the base */}
        {NOZZLE_OFFSETS.map(([nx, ny, nz], idx) => (
          <mesh key={idx} position={[nx, ny, nz]} raycast={noRaycast}>
            <cylinderGeometry args={[0.026, 0.032, 0.028, 12]} />
            <meshStandardMaterial color="#30343d" roughness={0.32} metalness={0.7} />
          </mesh>
        ))}

        {/* Cold-gas vapor jets (crisp white to pale blue cones, visible only while airborne) */}
        <group ref={jetsGroupRef} visible={false} position={[0, 0.095, 0]}>
          {NOZZLE_OFFSETS.map(([nx, , nz], idx) => (
            <mesh key={idx} position={[nx, -0.18, nz]} rotation={[Math.PI, 0, 0]} raycast={noRaycast}>
              <coneGeometry args={[0.045, 0.48, 12, 1, true]} />
              <meshBasicMaterial
                ref={(m) => { jetMatsRef.current[idx] = m; }}
                color={idx % 2 === 0 ? "#e8f8ff" : "#b8ecff"}
                transparent
                opacity={0.7}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                side={THREE.DoubleSide}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>

        {/* Faint cyan hover glow underneath */}
        <mesh ref={hoverGlowRef} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <circleGeometry args={[0.38, 24]} />
          <meshBasicMaterial
            color="#66e8ff"
            transparent
            opacity={0.3}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
});
