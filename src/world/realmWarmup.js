import { useLayoutEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { initSceneTextures } from "./warmup.js";

export function idle(callback) {
  let cancelled = false;
  let handle = null;
  let kind = "timer";
  const run = (deadline) => {
    if (cancelled) return;
    if (document.hidden) {
      kind = "timer";
      handle = setTimeout(run, 500);
      return;
    }
    callback(deadline);
  };
  handle = setTimeout(() => {
    if (cancelled) return;
    if (window.requestIdleCallback) {
      kind = "idle";
      handle = window.requestIdleCallback(run, { timeout: 1000 });
    } else run();
  }, 32);
  return () => {
    cancelled = true;
    if (kind === "idle") window.cancelIdleCallback?.(handle);
    else clearTimeout(handle);
  };
}

// Compile a kept realm under the same lighting, fog and output conditions it uses
// when active. Restore the visible scene before yielding to the browser.
export function withRealmEnvironment(scene, group, { background, fog }, fn) {
  const children = scene.children.map((child) => [child, child.visible]);
  const oldBackground = scene.background;
  const oldFog = scene.fog;
  const groupVisible = group.visible;
  try {
    for (const [child] of children) child.visible = child === group;
    group.visible = true;
    scene.background = background;
    scene.fog = fog === undefined ? oldFog : fog;
    return fn();
  } finally {
    for (const [child, visible] of children) child.visible = visible;
    group.visible = groupVisible;
    scene.background = oldBackground;
    scene.fog = oldFog;
  }
}

export function warmRealm({ group, gl, scene, camera, env }) {
  if (!group) return undefined;
  let cancelled = false;
  let cancelIdle = () => {};

  let generation = 0;
  const schedule = (fn) => {
    cancelIdle = idle((deadline) => {
      if (!cancelled) fn(deadline);
    });
  };

  const start = () => {
    const run = ++generation;
    const objects = [];
    group.traverse((o) => {
      if (o.isMesh || o.isPoints || o.isLine || o.isSprite) objects.push(o);
    });
    let index = 0;
    const step = (deadline) => {
      if (cancelled || run !== generation) return;
      const began = performance.now();
      const budget = deadline && !deadline.didTimeout ? Math.min(8, Math.max(3, deadline.timeRemaining())) : 6;
      while (index < objects.length) {
        const object = objects[index++];
        try {
          withRealmEnvironment(scene, group, env, () => {
            const done = typeof gl.compileAsync === "function"
              ? gl.compileAsync(object, camera, scene)
              : gl.compile(object, camera, scene);
            Promise.resolve(done).catch(() => {});
          });
          initSceneTextures(gl, object);
        } catch (error) {
          console.warn("Could not prepare realm shader.", error);
        }
        if (performance.now() - began >= budget) break;
      }
      if (index < objects.length) schedule(step);
    };
    step();
  };

  schedule(start);
  const restored = () => {
    cancelIdle();
    schedule(start);
  };
  gl.domElement.addEventListener("webglcontextrestored", restored);
  return () => {
    cancelled = true;
    cancelIdle();
    gl.domElement.removeEventListener("webglcontextrestored", restored);
  };
}

export function useRealmWarmup(groupRef, activeRef, reset, active, background, fog) {
  const { gl, scene, camera } = useThree();
  const resetRef = useRef(reset);
  resetRef.current = reset;
  const previous = useRef(active);
  const env = useMemo(() => ({ background, fog }), [background, fog]);

  useLayoutEffect(() => {
    const was = previous.current;
    previous.current = active;
    if (active && !was) resetRef.current?.();
  }, [active]);

  useLayoutEffect(() => {
    return warmRealm({ group: groupRef.current, gl, scene, camera, env });
  }, [gl, scene, camera, groupRef, env]);
}
