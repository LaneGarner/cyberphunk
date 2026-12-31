import PlayPads from "./PlayPads.jsx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import CityScene from "./world/CityScene.jsx";
import { CREDITS } from "./data/credits.js";
import { createSmartPreloader } from "./world/preload.js";
import { probeWebGPUSupport } from "./world/scaleFoundation.js";
import { prefetchDestinationAudio } from "./audio/engine.js";
import HiddenWorld from "./world/HiddenWorld.jsx";
import OriginWorld from "./world/OriginWorld.jsx";
import { IntroSky } from "./world/IntroSky.jsx";
import { FrameBudget } from "./world/FrameBudget.jsx";
import { cappedPixelRatio, isCoarsePointer } from "./world/frameBudget.js";
import { beginFlight, resetIntro } from "./world/intro.js";
import { input, registerContextAction, registerEscape, resetInput, setInputEnabled, useKeyboard, worldState } from "./world/input.js";
import { ESCAPE_PRIORITY } from "./world/keys.js";
import { fadeRealmAudio, loadDestinationAudio, preloadAudio, startAudio, unlockAudioGesture, setPaused as setEnginePaused, dropNeedle, isAudioStarted, resetPeak, audioSnapshot } from "./audio/engine.js";
import { cameraConfig, playerConfig, spaces, getSpace, realms } from "./config.js";
import { parsePlace, placeUrl } from "./places.js";
import { MAP_LANDMARKS, landmarkBySlug } from "./mapData.js";
import { CityMap } from "./CityMap.jsx";
import { createRealmTransition } from "./world/realmTransition.js";
import { idle } from "./world/realmWarmup.js";
import { ControlsMenu } from "./ControlsMenu.jsx";
import { cameraMemory } from "./world/rig.js";
import { cityRides } from "./world/rides.js";
import { placeStartView } from "./world/placeView.js";

const SHOT_REALMS = { hidden: "hidden", origin: "origin" };
// Dev-site-only bottom clearance for the Netlify badge (enabled solely when VITE_DEV_SITE=1).
if (typeof document !== "undefined" && import.meta.env?.VITE_DEV_SITE === "1") {
  document.documentElement.dataset.devSite = "1";
}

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

function citySpawn(place, landmark = null) {
  const mark = landmark ? landmarkBySlug(landmark) : null;
  if (mark) return { position: mark.land, facing: mark.facing, dist: mark.view.dist, yaw: mark.cameraYaw, pitch: mark.view.pitch };
  const space = place ? getSpace(place) : null;
  if (space?.status === "built") {
    return { position: space.spawn, level: space.bounds.minY ?? 0, dist: cameraConfig.placeDistance, yaw: cameraConfig.initialYaw, pitch: cameraConfig.placePitch };
  }
  return { position: playerConfig.start, dist: cameraConfig.initialDistance, yaw: cameraConfig.initialYaw, pitch: cameraConfig.initialPitch };
}

// A fresh Launch flies all the way in to the closest zoom on the figure (a built ?place=
// still lands on its own deep-link view).
function launchSpawn(place, landmark = null) {
  const spawn = citySpawn(place, landmark);
  if (spawn.position !== playerConfig.start) return spawn;
  return { ...spawn, dist: cameraConfig.minDistance, fresh: true };
}

function writePlace(place) {
  const next = placeUrl(window.location.href, place);
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) window.history.replaceState(null, "", next);
}

// True once world input is live (after Launch and any intro flight); polled, so it only
// re-renders when the flag actually flips.
function useInputReady(active) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!active) {
      setReady(false);
      return undefined;
    }
    const check = () => setReady(input.enabled);
    check();
    const id = setInterval(check, 250);
    return () => clearInterval(id);
  }, [active]);
  return ready;
}

// Bottom-left thumb stick for phones (hidden on desktop via CSS).
function TouchStick() {
  const base = useRef();
  const knob = useRef();
  const pointerId = useRef(null);

  const setKnob = (nx, ny, mag = 0) => {
    input.stick.x = nx;
    input.stick.y = ny;
    input.stick.mag = mag;
    if (knob.current) knob.current.style.transform = `translate(${nx * 36}px, ${ny * 36}px)`;
    if (base.current) base.current.classList.toggle("overdrive", mag > 1.05);
  };

  const update = (e) => {
    const rect = base.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const max = rect.width / 2;
    const len = Math.hypot(dx, dy);
    const scale = len > 0 ? Math.min(len, max) / len / max : 0;
    setKnob(dx * scale, dy * scale, max > 0 ? len / max : 0);
  };

  const end = (e) => {
    if (e && pointerId.current !== null && e.pointerId !== pointerId.current) return;
    pointerId.current = null;
    setKnob(0, 0, 0);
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
        if (e.pointerId === pointerId.current) {
          e.stopPropagation();
          update(e);
        }
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div ref={knob} className="knob" />
    </div>
  );
}

export default function App() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const shot = params.get("shot");
  const debug = params.get("debug") === "1";
  const initial = useMemo(() => parsePlace(window.location.search, spaces, MAP_LANDMARKS), []);

  const [started, setStarted] = useState(Boolean(shot));
  const [starting, setStarting] = useState(false);
  const [preloadSteps, setPreloadSteps] = useState(() => ({
    scene: Boolean(shot),
    shaders: Boolean(shot),
    audio: Boolean(shot),
    timedOut: Boolean(shot),
  }));
  const markSceneReady = useCallback(() => setPreloadSteps((s) => (s.scene ? s : { ...s, scene: true })), []);
  const markShadersReady = useCallback(() => setPreloadSteps((s) => (s.shaders ? s : { ...s, shaders: true })), []);
  const freshIdleStart = !shot && !initial.place && initial.realm === "city";
  const [paused, setPaused] = useState(() => freshIdleStart);
  const recordEngagedRef = useRef(!freshIdleStart);
  const [wordmarkStage, setWordmarkStage] = useState(() => (shot ? "docked" : "launch"));
  const forceLiveIntro = useMemo(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("intro") === "live", []);
  const [introVideoState, setIntroVideoState] = useState("idle"); // "idle" | "playing" | "fading" | "done"
  const introVideoRef = useRef(null);
  const [ridePrompt, setRidePrompt] = useState(null);
  const [ballState, setBallState] = useState(null);
  const [playState, setPlayState] = useState(null);
  const [playPrompt, setPlayPrompt] = useState(null);
  const [holdingRecord, setHoldingRecord] = useState(null);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const creditsCloseRef = useRef(null);
  const creditsReturnFocusRef = useRef(null);
  const [skyMarkers, setSkyMarkers] = useState([]);
  useEffect(() => {
    probeWebGPUSupport().catch(() => {});
    const preloader = createSmartPreloader({
      places: spaces,
      getPlayerPos: () => {
        const p = rigRef.current?.state?.pos;
        return p ? [p.x, p.z] : [0, 17];
      },
      prefetchPlace: (sp) => {
        prefetchDestinationAudio({ place: sp.slug, x: sp.center?.[0] ?? 0, z: sp.center?.[1] ?? 0 });
      },
    });
    preloader.start();
    return () => preloader.stop();
  }, []);
  useEffect(() => {
    if (!creditsOpen) return;
    creditsReturnFocusRef.current = document.activeElement;
    requestAnimationFrame(() => creditsCloseRef.current?.focus());
    const unregCtx = registerContextAction({ id: "credits-close", priority: 100, available: () => true, run: () => setCreditsOpen(false) });
    const unregEsc = registerEscape({ id: "dialog", priority: ESCAPE_PRIORITY.dialog, available: () => true, run: () => setCreditsOpen(false) });
    return () => {
      unregCtx();
      unregEsc();
      const prev = creditsReturnFocusRef.current;
      if (prev && typeof prev.focus === "function") prev.focus();
    };
  }, [creditsOpen]);
  const hintAnchorRef = useRef(null);
  const [realm, setRealm] = useState(() => (shot ? SHOT_REALMS[shot] ?? "city" : initial.realm));
  const [cityKept] = useState(true);
  const [spawn, setSpawn] = useState(() => (shot ? citySpawn(initial.place, initial.landmark) : launchSpawn(initial.place, initial.landmark)));
  // Shots start launched and landed; otherwise the intro owns the screen until the flight lands.
  const [unlocked, setUnlocked] = useState(() => {
    resetIntro(shot ? "done" : "pre");
    return Boolean(shot);
  });
  const rigRef = useRef(null);
  const reducedMotion = useReducedMotion();

  useKeyboard();

  useEffect(() => {
    if (!unlocked || realm !== "city") return;
    const id = setInterval(() => {
      const m = window.__cyberphunkSkyMarkers;
      if (Array.isArray(m)) setSkyMarkers(m);
    }, 120);
    return () => clearInterval(id);
  }, [unlocked, realm]);

  // A deep link downloads only its destination's music immediately, at high priority.
  useEffect(() => {
    if (initial.realm === "hidden") loadDestinationAudio({ mode: "hidden", x: 0, z: 8.5 });
    else if (initial.realm === "city" && initial.place && getSpace(initial.place)?.status === "built") {
      const space = getSpace(initial.place);
      loadDestinationAudio({ place: space.slug, x: space.spawn[0], z: space.spawn[1] });
    }
  }, [initial]);

  // Nothing in the world responds to input until Launch and the fly-in have finished.
  useEffect(() => {
    setInputEnabled(unlocked);
    return () => setInputEnabled(false);
  }, [unlocked]);

  // Pausing silences at once; playing in the city waits for the needle to touch the vinyl.
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  useEffect(() => {
    if (paused) setEnginePaused(true);
    else if (realm !== "city" || shot) setEnginePaused(false);
  }, [paused, realm, shot]);

  const onNeedleContact = useCallback(() => {
    if (!pausedRef.current) dropNeedle();
  }, []);

  // Mark non-city realms' scene step ready immediately on mount.
  useEffect(() => {
    if (realm !== "city") markSceneReady();
  }, [realm, markSceneReady]);

  // Safety timeout: never let the launch screen get stuck if preload fails or takes >10s.
  useEffect(() => {
    if (started) return undefined;
    const id = setTimeout(() => setPreloadSteps((s) => ({ ...s, timedOut: true })), 10000);
    return () => clearTimeout(id);
  }, [started]);

  // Preload Tone synths & effects in idle time after scene/shaders so the intro sky stays smooth.
  useEffect(() => {
    if (started || preloadSteps.audio || !preloadSteps.scene) return undefined;
    const schedule = window.requestIdleCallback
      ? (fn) => window.requestIdleCallback(fn, { timeout: 350 })
      : (fn) => setTimeout(fn, 100);
    const cancel = window.cancelIdleCallback
      ? (id) => window.cancelIdleCallback(id)
      : (id) => clearTimeout(id);
    const id = schedule(() => {
      preloadAudio();
      setPreloadSteps((s) => (s.audio ? s : { ...s, audio: true }));
    });
    return () => cancel(id);
  }, [started, preloadSteps.scene, preloadSteps.audio]);

  const preloadPct = preloadSteps.timedOut
    ? 100
    : 12 + (preloadSteps.scene ? 35 : 0) + (preloadSteps.shaders ? 33 : 0) + (preloadSteps.audio ? 20 : 0);
  const preloadReady = preloadSteps.timedOut || (preloadSteps.scene && preloadSteps.shaders && preloadSteps.audio);

  const togglePlayback = useCallback(() => {
    recordEngagedRef.current = true;
    setPaused((p) => !p);
  }, []);


  useEffect(() => {
    const unlock = () => unlockAudioGesture();
    window.addEventListener("touchend", unlock, { passive: true });
    window.addEventListener("pointerup", unlock, { passive: true });
    return () => {
      window.removeEventListener("touchend", unlock);
      window.removeEventListener("pointerup", unlock);
    };
  }, []);

  const handleStart = async () => {
    // iOS unlock must run synchronously in this gesture, before any await.
    unlockAudioGesture();
    if (starting || started) return;
    setStarting(true);
    try {
      await startAudio();
      if (!recordEngagedRef.current) setEnginePaused(true);
      setStarted(true);
      const finishWordmark = () => {
        setUnlocked(true);
        setWordmarkStage("glide");
        window.setTimeout(() => setWordmarkStage("docked"), 1350);
      };
      if (reducedMotion) {
        setWordmarkStage("docked");
        beginFlight({ reduced: true, onDone: () => setUnlocked(true) });
      } else if (!forceLiveIntro && !initial.place && initial.realm === "city" && typeof window !== "undefined" && !shot) {
        // Item 8: play pre-rendered intro video (desktop or mobile) with 0.5s crossfade; fall back to live flight on error.
        setWordmarkStage("grow");
        setIntroVideoState("playing");
        beginFlight({ reduced: true, onDone: () => {} });
      } else {
        setWordmarkStage("grow");
        beginFlight({
          reduced: false,
          onDone: finishWordmark,
        });
      }
    } finally {
      setStarting(false);
    }
  };

  const engageRecord = useCallback(() => {
    if (recordEngagedRef.current) return;
    recordEngagedRef.current = true;
    setPaused(false);
  }, []);

  const transitionOverlay = useRef(null);
  const realmTransition = useRef(null);
  if (!realmTransition.current) {
    let restoreInput = false;
    realmTransition.current = createRealmTransition({
      setOverlay(covered) {
        transitionOverlay.current?.classList.toggle("is-on", covered);
      },
      swapAudio: fadeRealmAudio,
      isCovered() {
        const el = transitionOverlay.current;
        return !el || Number(getComputedStyle(el).opacity) >= 0.99;
      },
      lock() {
        restoreInput = input.enabled;
        setInputEnabled(false);
      },
      unlock() {
        if (restoreInput) setInputEnabled(true);
      },
    });
  }
  useEffect(() => () => realmTransition.current.cancel(), []);

  const realmRef = useRef(realm);
  realmRef.current = realm;
  const [keptRealms, setKeptRealms] = useState(() => ({
    hidden: realm === "hidden",
    origin: realm === "origin",
  }));

  // Mount one realm at a time in idle time after the entry flight.
  useEffect(() => {
    if (!unlocked || shot) return undefined;
    let cancel = () => {};
    const mount = (next) => {
      cancel = idle(() => {
        setKeptRealms((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
        if (next === "hidden") cancel = idle(() => mount("origin"));
      });
    };
    const delay = setTimeout(() => mount("hidden"), 1500);
    return () => {
      clearTimeout(delay);
      cancel();
    };
  }, [unlocked, shot]);

  const enterRealm = useCallback((next) => {
    if (realmTransition.current.busy || realmRef.current === next) return;
    // Start loading the destination music when the transition begins.
    loadDestinationAudio(next === "hidden" ? { mode: "hidden", x: 0, z: 8.5 } : { mode: next });
    if (!isAudioStarted()) startAudio().catch(() => {});
    realmTransition.current.start(() => {
      input.target = null;
      writePlace(next);
      setKeptRealms((prev) => ({ ...prev, [next]: true }));
      setRealm(next);
    });
  }, []);

  const returnToCity = useCallback((from) => {
    if (realmTransition.current.busy || realmRef.current !== from) return;
    const back = realms[from].returnTo;
    loadDestinationAudio({ place: back.place, x: back.spawn[0], z: back.spawn[1] });
    realmTransition.current.start(() => {
      input.target = null;
      setSpawn({ position: back.spawn, dist: cameraConfig.placeDistance, yaw: cameraConfig.initialYaw, pitch: cameraConfig.placePitch });
      writePlace(back.place);
      setRealm("city");
    });
  }, []);

  const onPlaceChange = useCallback((place) => writePlace(place), []);

  const inputReady = useInputReady(started);

  // Map jump: a space lands exactly like its ?place= deep link (spawn, remembered view or
  // place start view); stages and the record get a framed street view.
  const jumpTo = useCallback((target) => {
    const rig = rigRef.current;
    if (rig && input.enabled && worldState.realm === "city") {
      loadDestinationAudio({ place: target.place, x: target.land[0], z: target.land[1] });
    }
    cityRides.forceDismount();
    if (!rig || !input.enabled || worldState.realm !== "city") return;
    resetInput();
    const saved = target.place ? cameraMemory.get(target.memoryKey) : null;
    const base = target.view ?? saved ?? placeStartView(target.place);
    // Land facing in from the entrance with the camera straight behind the figure.
    const view = target.cameraYaw == null ? base : { ...base, yaw: target.cameraYaw };
    // Switching keys first saves the view being left (e.g. the city's) under its own key.
    rig.setMemoryKey(target.memoryKey, { instant: true });
    rig.setView({ ...view, instant: true });
    // The city rig's teleport also syncs the stable place (URL, roofs, audio) with no bounce.
    rig.teleport(target.land[0], target.land[1], target.landLevel);
    rig.state.facing = target.facing;
    rig.state.speed = 0;
    rig.saveView();
  }, []);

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
    <main className={unlocked ? "stage" : "stage stage--intro"}>
      <Canvas
        shadows
        dpr={[1, cappedPixelRatio(typeof window !== "undefined" ? window.devicePixelRatio : 1, { coarse: isCoarsePointer() })]}
        camera={{ fov: 44, near: 0.1, far: cameraConfig.far, position: [8, 34, 90] }}
        gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      >
        <FrameBudget />
        {(realm === "city" || cityKept) && (
          <CityScene
            reducedMotion={reducedMotion}
            paused={paused}
            spawn={spawn}
            shot={shot}
            onTogglePlayback={togglePlayback}
            onEngageRecord={engageRecord}
            onNeedleContact={onNeedleContact}
            onEnterRealm={enterRealm}
            onPlaceChange={onPlaceChange}
            onRidePrompt={setRidePrompt}
            onBallState={setBallState}
            onPlayState={setPlayState}
            onPlayPrompt={setPlayPrompt}
            onHoldingRecord={setHoldingRecord}
            onOpenCredits={() => setCreditsOpen(true)}
            hintAnchorRef={hintAnchorRef}
            onReady={markSceneReady}
            rigRef={rigRef}
            active={realm === "city"}
          />
        )}
        {(realm === "hidden" || keptRealms.hidden) && <HiddenWorld active={realm === "hidden"} reducedMotion={reducedMotion} shot={shot} onReturn={() => returnToCity("hidden")} rigRef={rigRef} />}
        {(realm === "origin" || keptRealms.origin) && <OriginWorld active={realm === "origin"} reducedMotion={reducedMotion} shot={shot} onReturn={() => returnToCity("origin")} rigRef={rigRef} />}
        {!unlocked && <IntroSky renderWorld={realm !== "city"} reducedMotion={reducedMotion} onShadersReady={markShadersReady} />}
      </Canvas>

      <div ref={transitionOverlay} className="realm-transition" aria-hidden="true" />

      {(introVideoState === "playing" || introVideoState === "fading") && (
        <div
          className={`intro-video-wrap${introVideoState === "fading" ? " is-fading" : ""}`}
          onClick={() => {
            setIntroVideoState("fading");
            setUnlocked(true);
            setWordmarkStage("glide");
            window.setTimeout(() => { setIntroVideoState("done"); setWordmarkStage("docked"); }, 500);
          }}
        >
          <video
            ref={introVideoRef}
            className="intro-video"
            src={isCoarsePointer() || (typeof window !== "undefined" && window.innerWidth < 768) ? "/intro-mobile.mp4" : "/intro-desktop.mp4"}
            autoPlay
            muted
            playsInline
            preload="auto"
            onEnded={() => {
              setIntroVideoState("fading");
              setUnlocked(true);
              setWordmarkStage("glide");
              window.setTimeout(() => { setIntroVideoState("done"); setWordmarkStage("docked"); }, 500);
            }}
            onError={() => {
              // Fallback seamlessly to live 3D flight if video is absent or cannot play
              setIntroVideoState("done");
              resetIntro("pre");
              beginFlight({
                reduced: false,
                onDone: () => {
                  setUnlocked(true);
                  setWordmarkStage("glide");
                  window.setTimeout(() => setWordmarkStage("docked"), 1350);
                },
              });
            }}
          />
        </div>
      )}

      {!started && (
        <div className="overlay overlay--intro">
          <span className="sr-only" role="status" aria-live="polite">
            {preloadReady ? "cyberphunk ready" : ""}
          </span>
          <div className="launch-slot">
            {preloadReady ? (
              <button
                type="button"
                className="start-button start-button--ready launch-word launch-word--kerned"
                aria-label="enter cyberphunk"
                onPointerMove={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / Math.max(1, r.width)) * 100));
                  const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / Math.max(1, r.height)) * 100));
                  e.currentTarget.style.setProperty("--glow-x", `${x.toFixed(1)}%`);
                  e.currentTarget.style.setProperty("--glow-y", `${y.toFixed(1)}%`);
                }}
                onPointerLeave={(e) => {
                  e.currentTarget.style.removeProperty("--glow-x");
                  e.currentTarget.style.removeProperty("--glow-y");
                }}
                onPointerUp={() => unlockAudioGesture()}
                onClick={handleStart}
                disabled={starting}
                aria-busy={starting}
              >
                {[
                  ["c", "-0.10em"], ["y", "-0.08em"], ["b", "-0.08em"], ["e", "-0.10em"], ["r", "-0.10em"],
                  ["p", "-0.08em"], ["h", "-0.08em"], ["u", "-0.08em"], ["n", "-0.14em"], ["k", "0em"],
                ].map(([ch, mr], i) => (
                  <span key={i} aria-hidden="true" style={{ marginRight: mr }}>
                    {ch}
                  </span>
                ))}
              </button>
            ) : (
              <span className="launch-word launch-word--loading launch-word--kerned" role="status" aria-live="polite">
                <span className="sr-only">loading...</span>
                {[
                  ["l", "-0.16em"], ["o", "-0.08em"], ["a", "-0.08em"], ["d", "-0.16em"],
                  ["i", "-0.16em"], ["n", "-0.08em"], ["g", "-0.14em"],
                  [".", "-0.28em"], [".", "-0.28em"], [".", "0em"],
                ].map(([ch, mr], i) => (
                  <span key={i} aria-hidden="true" style={{ marginRight: mr }}>
                    {ch}
                  </span>
                ))}
              </span>
            )}
            <div
              className={`launch-progress${preloadReady ? " launch-progress--done" : ""}`}
              role="progressbar"
              aria-label="loading cyberphunk"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={preloadReady ? 100 : preloadPct}
              aria-hidden={preloadReady || undefined}
            >
              <div className="launch-progress__fill" style={{ width: `${preloadReady ? 100 : preloadPct}%` }} />
            </div>
          </div>
        </div>
      )}

      {started && (
        <span
          className={`city-wordmark launch-word--kerned city-wordmark--${wordmarkStage}`}
          aria-label="cyberphunk"
        >
          {[
            ["c", "-0.10em"], ["y", "-0.08em"], ["b", "-0.08em"], ["e", "-0.10em"], ["r", "-0.10em"],
            ["p", "-0.08em"], ["h", "-0.08em"], ["u", "-0.08em"], ["n", "-0.14em"], ["k", "0em"],
          ].map(([ch, mr], i) => (
            <span key={i} aria-hidden="true" style={{ marginRight: mr }}>
              {ch}
            </span>
          ))}
        </span>
      )}

      {unlocked && (
        <>
          <ControlsMenu paused={paused} onTogglePlayback={togglePlayback} rigRef={rigRef} />
          <TouchStick />
          {creditsOpen && (
            <div className="credits-backdrop" role="dialog" aria-modal="true" aria-label="cyberphunk credits" onClick={() => setCreditsOpen(false)}>
              <div className="credits-panel" onClick={(e) => e.stopPropagation()}>
                <header className="credits-header">
                  <button ref={creditsCloseRef} type="button" className="map-close" onClick={() => setCreditsOpen(false)} aria-label="close credits">
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
                      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </button>
                  <h2 className="credits-title">{CREDITS.title}</h2>
                </header>
                <p className="credits-subtitle">{CREDITS.subtitle}</p>
                {CREDITS.sections.map((sec) => (
                  <div key={sec.heading} className="credits-section">
                    <h3 className="credits-heading">{sec.heading}</h3>
                    <ul className="credits-list">
                      {sec.items.map((item) => (
                        <li key={item.name} className="credits-item">
                          <span className="credits-name">{item.name}</span>
                          <span className="credits-role">{item.role}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
          {realm === "city" && skyMarkers.length > 0 && (
            <div className="sky-markers" aria-label="places below">
              {skyMarkers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="sky-marker"
                  style={{ left: `${m.x}%`, top: `${m.y}%` }}
                  onClick={() => {
                    if (reducedMotion) {
                      jumpTo({ id: m.id, name: m.name, landing: m.landing });
                    } else {
                      window.__cyberphunkFlyTo?.(m);
                    }
                  }}
                >
                  <span className="sky-marker-dot" aria-hidden="true" />
                  <span className="sky-marker-label">{m.name}</span>
                </button>
              ))}
            </div>
          )}
          {realm === "city" && holdingRecord && (
            <div className="holding-cue" role="status" aria-live="polite" style={{ position: "fixed", left: "50%", top: "calc(max(1rem, env(safe-area-inset-top)) + 0.4rem)", transform: "translateX(-50%)", zIndex: 24, padding: "6px 14px", borderRadius: "999px", background: "rgba(22,16,28,0.82)", border: "1px solid rgba(255,209,102,0.45)", color: "#fff4e6", fontSize: "13px", pointerEvents: "none", backdropFilter: "blur(8px)" }}>
              holding: {holdingRecord}
            </div>
          )}
          {realm === "city" && (
            <div
              ref={hintAnchorRef}
              className="world-action-hints"
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                zIndex: 25,
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                pointerEvents: "none",
                willChange: "transform",
              }}
            >
              <span className="sr-only" role="status" aria-live="polite">
                {!playState && playPrompt
                  ? (typeof playPrompt === "string" ? `${playPrompt} (e)` : `${playPrompt.text} (${playPrompt.key})`)
                  : ridePrompt
                    ? `${ridePrompt} (e)`
                    : ballState?.held
                      ? "hold to shoot (e)"
                      : ""}
              </span>
              {!playState && playPrompt && (
                <button
                  type="button"
                  className="play-prompt-button"
                  onClick={() => window.__cyberphunkEnterPlay?.()}
                  style={{
                    pointerEvents: "auto",
                    padding: "10px 16px",
                    borderRadius: "999px",
                    border: "1px solid rgba(175,235,215,0.45)",
                    background: "rgba(22,16,28,0.84)",
                    color: "#fff4e6",
                    fontSize: "14px",
                    fontWeight: 600,
                    cursor: "pointer",
                    backdropFilter: "blur(8px)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {typeof playPrompt === "string" ? `${playPrompt} (e)` : `${playPrompt.text} (${playPrompt.key})`}
                </button>
              )}
              {ridePrompt && (
                <button
                  type="button"
                  className="ride-button"
                  onClick={() => window.__cyberphunkToggleRide?.()}
                  style={{
                    pointerEvents: "auto",
                    padding: "10px 16px",
                    borderRadius: "999px",
                    border: "1px solid rgba(255,215,165,0.4)",
                    background: "rgba(22,16,28,0.84)",
                    color: "#fff4e6",
                    fontSize: "14px",
                    fontWeight: 600,
                    cursor: "pointer",
                    backdropFilter: "blur(8px)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {ridePrompt} (e)
                </button>
              )}
              {ballState?.held && (
                <button
                  type="button"
                  className="shoot-button"
                  onPointerDown={() => window.__cyberphunkShootStart?.()}
                  onPointerUp={() => window.__cyberphunkShootRelease?.()}
                  onPointerCancel={() => window.__cyberphunkShootRelease?.()}
                  style={{
                    pointerEvents: "auto",
                    padding: "10px 18px",
                    borderRadius: "999px",
                    border: "1px solid rgba(255,215,165,0.45)",
                    background: ballState.charging
                      ? `linear-gradient(90deg, rgba(217,120,85,0.92) ${Math.round(ballState.charge * 100)}%, rgba(22,16,28,0.84) ${Math.round(ballState.charge * 100)}%)`
                      : "rgba(22,16,28,0.84)",
                    color: "#fff4e6",
                    fontSize: "14px",
                    fontWeight: 600,
                    cursor: "pointer",
                    backdropFilter: "blur(8px)",
                    whiteSpace: "nowrap",
                  }}
                >
                  hold to shoot (e)
                </button>
              )}
            </div>
          )}
          {realm === "city" && playState && (
            <PlayPads playState={playState} onTrigger={(i) => window.__cyberphunkTriggerPad?.(i)} onRelease={(i) => window.__cyberphunkTriggerPadUp?.(i)} onOctave={(d) => window.__cyberphunkShiftOctave?.(d)} onVelocity={(d) => window.__cyberphunkShiftVelocity?.(d)} onToggleChords={() => window.__cyberphunkToggleChords?.()} onExit={() => window.__cyberphunkExitPlay?.()} />
          )}
          {inputReady && realm === "city" && <CityMap rigRef={rigRef} reducedMotion={reducedMotion} onJump={jumpTo} />}
        </>
      )}
    </main>
  );
}
