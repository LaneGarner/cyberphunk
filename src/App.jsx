import React, { useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import World, { input } from "./world/World.jsx";
import { startAudio } from "./audio/engine.js";
import { spawn } from "./config.js";

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

// Touch joystick. Shows only on devices with a coarse pointer (touch screens).
function Joystick() {
  const base = React.useRef(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pointerId = React.useRef(null);
  const RADIUS = 44;

  const update = (e) => {
    const rect = base.current.getBoundingClientRect();
    let x = e.clientX - (rect.left + rect.width / 2);
    let y = e.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(x, y);
    if (len > RADIUS) {
      x = (x / len) * RADIUS;
      y = (y / len) * RADIUS;
    }
    setKnob({ x, y });
    input.stick = { x: x / RADIUS, y: y / RADIUS };
  };

  const end = (e) => {
    if (pointerId.current !== e.pointerId) return;
    pointerId.current = null;
    setKnob({ x: 0, y: 0 });
    input.stick = { x: 0, y: 0 };
  };

  return (
    <div
      ref={base}
      className="joystick"
      aria-hidden="true"
      onPointerDown={(e) => {
        pointerId.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => {
        if (pointerId.current === e.pointerId) update(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

export default function App() {
  const reducedMotion = usePrefersReducedMotion();
  const [started, setStarted] = useState(false);
  const [starting, setStarting] = useState(false);

  const onStart = async () => {
    setStarting(true);
    try {
      await startAudio();
      setStarted(true);
    } catch (error) {
      console.error("Could not start audio.", error);
      setStarting(false);
    }
  };

  return (
    <>
      <Canvas
        camera={{ position: [spawnCameraX, 9, spawnCameraZ], fov: 55 }}
        dpr={[1, 2]}
      >
        <World reducedMotion={reducedMotion} active={started} />
      </Canvas>
      {started ? (
        <Joystick />
      ) : (
        <div className="start-overlay">
          <button type="button" className="start-button" onClick={onStart} disabled={starting}>
            Start
          </button>
        </div>
      )}
    </>
  );
}

// Start the camera behind the spawn point.
const spawnCameraX = spawn[0];
const spawnCameraZ = spawn[1] + 13;
