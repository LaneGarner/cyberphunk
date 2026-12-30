import React, { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import CityScene from "./world/CityScene.jsx";
import HiddenWorld from "./world/HiddenWorld.jsx";
import { input, useKeyboard } from "./world/input.js";
import { startAudio } from "./audio/engine.js";

function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

// On-screen thumb stick for phones (from PR 1). Hidden on desktop via CSS.
function TouchStick() {
  const base = useRef();
  const knob = useRef();
  const pointerId = useRef(null);

  const setKnob = (nx, ny) => {
    input.stick.x = nx;
    input.stick.y = ny;
    if (knob.current) {
      knob.current.style.transform = `translate(${nx * 36}px, ${ny * 36}px)`;
    }
  };

  const update = (e) => {
    const rect = base.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const max = rect.width / 2;
    const len = Math.hypot(dx, dy);
    const clamped = Math.min(len, max);
    const scale = len > 0 ? clamped / len / max : 0;
    setKnob(dx * scale, dy * scale);
  };

  const end = () => {
    pointerId.current = null;
    setKnob(0, 0);
  };

  return (
    <div
      ref={base}
      className="joystick"
      aria-label="Move"
      onPointerDown={(e) => {
        e.stopPropagation();
        pointerId.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        input.target = null;
        update(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerId === pointerId.current) update(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div ref={knob} className="knob" />
    </div>
  );
}

export default function App() {
  const [started, setStarted] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    return Boolean(q.get("shot"));
  });
  const [starting, setStarting] = useState(false);
  const [realm, setRealm] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    return q.get("realm") === "hidden" ? "hidden" : "city";
  });
  const reducedMotion = useReducedMotion();

  useKeyboard();

  // Expose realm switcher for automated verification
  useEffect(() => {
    window.__cyberphunkRealm = setRealm;
    return () => {
      delete window.__cyberphunkRealm;
    };
  }, []);

  const handleStart = async () => {
    if (starting || started) return;
    setStarting(true);
    try {
      await startAudio();
      setStarted(true);
    } finally {
      setStarting(false);
    }
  };

  return (
    <main className="stage">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 44, near: 0.1, far: 1500, position: [8, 38, 86] }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
      >
        {realm === "city" ? (
          <CityScene
            reducedMotion={reducedMotion}
            active={started}
            onEnterHiddenWorld={() => setRealm("hidden")}
          />
        ) : (
          <HiddenWorld
            reducedMotion={reducedMotion}
            active={started}
            onReturnToCity={() => setRealm("city")}
          />
        )}
      </Canvas>

      {!started && (
        <div className="overlay">
          <button
            type="button"
            className="start-button"
            onClick={handleStart}
            disabled={starting}
          >
            {starting ? "Starting..." : "Enter"}
          </button>
        </div>
      )}

      {started && <TouchStick />}
    </main>
  );
}
