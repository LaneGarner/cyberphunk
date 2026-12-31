import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { intro } from "./intro.js";
import { input } from "./input.js";
import { IDLE_AFTER_MS, IDLE_FPS, LAUNCH_FPS, renderMode } from "./frameBudget.js";
import { setPageHidden } from "../audio/engine.js";

// Controls how often the canvas renders.
// - Hidden tab: stop the loop and suspend audio.
// - Static launch screen: very low frame rate, preload still runs from effects/idle callbacks.
// - City idle: 30 fps so water, train and particles keep moving.
// - Otherwise: full display rate.
export function FrameBudget() {
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    const canvas = get().gl?.domElement;
    if (!canvas) return undefined;
    const onLost = (e) => {
      e.preventDefault();
      window.__contextLost = true;
    };
    const onRestored = () => {
      window.__contextLost = false;
      invalidate();
    };
    canvas.addEventListener("webglcontextlost", onLost, false);
    canvas.addEventListener("webglcontextrestored", onRestored, false);
    return () => {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    };
  }, [get, invalidate]);

  useEffect(() => {
    let lastActive = performance.now();
    let timer = 0;
    let mode = "full";

    const markActive = () => {
      lastActive = performance.now();
      if (mode !== "full" && !document.hidden) wakeFull();
    };

    const setLoop = (next) => {
      const state = get();
      if (state.frameloop !== next) state.frameloop = next;
    };

    const wakeFull = () => {
      mode = "full";
      setLoop("always");
      invalidate();
    };

    const stopTimer = () => {
      if (timer) {
        clearInterval(timer);
        timer = 0;
      }
    };

    const tickMode = () => {
      const hidden = document.hidden || document.visibilityState === "hidden";
      const launchStatic = intro.phase === "pre";
      const keys = input.keys;
      const keyActive = keys && (keys.forward || keys.back || keys.left || keys.right || keys.run || keys.jump);
      const stickActive = Math.hypot(input.stick?.x || 0, input.stick?.y || 0) > 0.05;
      if (keyActive || stickActive || input.target) lastActive = performance.now();
      const idle = !launchStatic && performance.now() - lastActive > IDLE_AFTER_MS;
      const next = renderMode({ hidden, launchStatic, idle });
      window.__frameMode = { next, mode, launchStatic, idle, hidden, phase: intro.phase, frameloop: get().frameloop };
      if (next === mode && next !== "hidden") {
        // keep pulsing demand modes
      }
      if (next !== mode) {
        mode = next;
        stopTimer();
        if (next === "full") {
          setLoop("always");
          invalidate();
        } else if (next === "hidden") {
          setLoop("demand");
          setPageHidden(true);
        } else {
          setLoop("demand");
          const fps = next === "launch" ? LAUNCH_FPS : IDLE_FPS;
          timer = setInterval(() => {
            if (document.hidden) return;
            invalidate();
          }, Math.round(1000 / fps));
          invalidate();
        }
        if (next !== "hidden") setPageHidden(false);
      }
      if (hidden && mode !== "hidden") {
        mode = "hidden";
        stopTimer();
        setLoop("demand");
        setPageHidden(true);
      }
    };

    const onVis = () => {
      if (!document.hidden) {
        lastActive = performance.now();
        setPageHidden(false);
        wakeFull();
      }
      tickMode();
    };

    window.addEventListener("pointerdown", markActive, { passive: true });
    window.addEventListener("pointermove", markActive, { passive: true });
    window.addEventListener("wheel", markActive, { passive: true });
    window.addEventListener("keydown", markActive);
    window.addEventListener("touchstart", markActive, { passive: true });
    window.addEventListener("resize", markActive);
    document.addEventListener("visibilitychange", onVis);

    const poll = setInterval(tickMode, 200);
    tickMode();

    return () => {
      stopTimer();
      clearInterval(poll);
      window.removeEventListener("pointerdown", markActive);
      window.removeEventListener("pointermove", markActive);
      window.removeEventListener("wheel", markActive);
      window.removeEventListener("keydown", markActive);
      window.removeEventListener("touchstart", markActive);
      window.removeEventListener("resize", markActive);
      document.removeEventListener("visibilitychange", onVis);
      setLoop("always");
      setPageHidden(false);
    };
  }, [get, invalidate]);

  return null;
}
