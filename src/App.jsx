import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import CityScene from "./world/CityScene.jsx";
import HiddenWorld from "./world/HiddenWorld.jsx";
import OriginWorld from "./world/OriginWorld.jsx";
import { input, setInputEnabled, useKeyboard, worldState } from "./world/input.js";
import { startAudio, setPaused as setEnginePaused, isAudioStarted, resetPeak, audioSnapshot } from "./audio/engine.js";
import { cameraConfig, playerConfig, spaces, getSpace, realms } from "./config.js";
import { parsePlace, placeUrl } from "./places.js";

const SHOT_REALMS = { hidden: "hidden", origin: "origin" };

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function citySpawn(place) {
  const space = place ? getSpace(place) : null;
  if (space?.status === "built") {
    return { position: space.spawn, dist: cameraConfig.placeDistance, yaw: cameraConfig.initialYaw, pitch: cameraConfig.placePitch };
  }
  return { position: playerConfig.start, dist: cameraConfig.initialDistance, yaw: cameraConfig.initialYaw, pitch: cameraConfig.initialPitch };
}

function writePlace(place) {
  const next = placeUrl(window.location.href, place);
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) window.history.replaceState(null, "", next);
}

// Bottom-left thumb stick for phones (hidden on desktop via CSS).
function TouchStick() {
  const base = useRef();
  const knob = useRef();
  const pointerId = useRef(null);

  const setKnob = (nx, ny) => {
    input.stick.x = nx;
    input.stick.y = ny;
    if (knob.current) knob.current.style.transform = `translate(${nx * 36}px, ${ny * 36}px)`;
  };

  const update = (e) => {
    const rect = base.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const max = rect.width / 2;
    const len = Math.hypot(dx, dy);
    const scale = len > 0 ? Math.min(len, max) / len / max : 0;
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
      aria-hidden="true"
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

function PlaybackButton({ paused, onToggle }) {
  return (
    <button type="button" className="playback-button" aria-label={paused ? "Play" : "Pause"} aria-pressed={paused} onClick={onToggle}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
        {paused ? <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /> : <path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor" />}
      </svg>
    </button>
  );
}

export default function App() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const shot = params.get("shot");
  const debug = params.get("debug") === "1";
  const initial = useMemo(() => parsePlace(window.location.search, spaces), []);

  const [started, setStarted] = useState(Boolean(shot));
  const [starting, setStarting] = useState(false);
  const [paused, setPaused] = useState(false);
  const [realm, setRealm] = useState(() => (shot ? SHOT_REALMS[shot] ?? "city" : initial.realm));
  const [spawn, setSpawn] = useState(() => citySpawn(initial.place));
  const rigRef = useRef(null);
  const reducedMotion = useReducedMotion();

  useKeyboard();

  // Nothing in the world responds to input until Launch (shots start already launched).
  useEffect(() => {
    setInputEnabled(started);
    return () => setInputEnabled(false);
  }, [started]);

  useEffect(() => {
    setEnginePaused(paused);
  }, [paused]);

  const togglePlayback = useCallback(() => setPaused((p) => !p), []);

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

  const enterRealm = useCallback((next) => {
    if (!isAudioStarted()) startAudio().catch(() => {});
    input.target = null;
    writePlace(next);
    setRealm(next);
  }, []);

  const returnToCity = useCallback((from) => {
    const back = realms[from].returnTo;
    input.target = null;
    setSpawn({ position: back.spawn, dist: cameraConfig.placeDistance, yaw: cameraConfig.initialYaw, pitch: cameraConfig.placePitch });
    writePlace(back.place);
    setRealm("city");
  }, []);

  const onPlaceChange = useCallback((place) => writePlace(place), []);

  useEffect(() => {
    window.__cyberphunkControl = {
      setState: ({ x, z, dist, yaw, pitch } = {}) => {
        const rig = rigRef.current;
        if (!rig) return;
        if (typeof x === "number" || typeof z === "number") rig.teleport(x ?? rig.state.pos.x, z ?? rig.state.pos.z);
        rig.setView({ dist, yaw, pitch });
      },
      getState: () => {
        const s = rigRef.current?.state;
        return s ? { realm: worldState.realm, x: s.pos.x, y: s.pos.y, z: s.pos.z, dist: s.dist, yaw: s.yaw, pitch: s.pitch } : null;
      },
      togglePlayback,
      setPaused,
      enterRealm,
      resetPeak,
      audio: audioSnapshot,
    };
    return () => {
      delete window.__cyberphunkControl;
    };
  }, [togglePlayback, enterRealm]);

  // Debug view only with ?debug=1, rebuilt at most 4 times a second when read.
  useEffect(() => {
    if (!debug) return undefined;
    let cache = null;
    let at = 0;
    Object.defineProperty(window, "__cyberphunk", {
      configurable: true,
      get() {
        const now = performance.now();
        if (!cache || now - at > 250) {
          at = now;
          cache = { ...audioSnapshot(), ...worldState };
        }
        return cache;
      },
    });
    return () => {
      delete window.__cyberphunk;
    };
  }, [debug]);

  return (
    <main className="stage">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 44, near: 0.1, far: 1500, position: [8, 34, 90] }}
        gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      >
        {realm === "city" && (
          <CityScene
            reducedMotion={reducedMotion}
            paused={paused}
            spawn={spawn}
            shot={shot}
            onTogglePlayback={togglePlayback}
            onEnterRealm={enterRealm}
            onPlaceChange={onPlaceChange}
            rigRef={rigRef}
          />
        )}
        {realm === "hidden" && <HiddenWorld reducedMotion={reducedMotion} shot={shot} onReturn={() => returnToCity("hidden")} rigRef={rigRef} />}
        {realm === "origin" && <OriginWorld reducedMotion={reducedMotion} shot={shot} onReturn={() => returnToCity("origin")} rigRef={rigRef} />}
      </Canvas>

      {!started && (
        <div className="overlay">
          <button type="button" className="start-button" onClick={handleStart} disabled={starting} aria-busy={starting}>
            Launch Cyberphunk
          </button>
        </div>
      )}

      {started && (
        <>
          <PlaybackButton paused={paused} onToggle={togglePlayback} />
          <TouchStick />
        </>
      )}
    </main>
  );
}
