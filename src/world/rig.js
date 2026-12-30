import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { input } from "./input.js";
import { resolveCircle, rayClamp } from "./collision.js";
import { cameraConfig, playerConfig } from "../config.js";

const clamp = THREE.MathUtils.clamp;

const MEMORY_STORAGE_KEY = "cyberphunk:cameraMemory";

export const cameraMemory = new Map();

function hydrateCameraMemory() {
  try {
    const raw = window.sessionStorage?.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      for (const [k, v] of Object.entries(parsed)) {
        if (v && Number.isFinite(v.dist) && Number.isFinite(v.yaw) && Number.isFinite(v.pitch)) {
          cameraMemory.set(k, { dist: v.dist, yaw: v.yaw, pitch: v.pitch });
        }
      }
    }
  } catch {
    // sessionStorage may be unavailable in restricted contexts
  }
}

function persistCameraMemory() {
  try {
    window.sessionStorage?.setItem(MEMORY_STORAGE_KEY, JSON.stringify(Object.fromEntries(cameraMemory)));
  } catch {
    // ignore quota or privacy errors
  }
}

hydrateCameraMemory();
const flatGround = () => 0;

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Shared figure + orbit camera rig (the original 2022 OrbitControls feel, rebuilt):
 * - WASD / arrows (+Shift) or the touch stick move relative to the camera yaw
 * - left-drag / one-finger drag orbits yaw + pitch, wheel / pinch zooms
 * - a short click / tap (< 6px) walks to that ground point (or hits onTap first)
 * - slide collision against building boxes, step limits from groundAt(), and the
 *   camera ray is clamped so it never ends up inside a building or under the ground
 */
export function usePlayerRig({
  start,
  startDistance = cameraConfig.initialDistance,
  startYaw = cameraConfig.initialYaw,
  startPitch = cameraConfig.initialPitch,
  groundAt = flatGround,
  colliders = [],
  bounds = cameraConfig.bounds,
  scale = playerConfig.scale,
  walkSpeed = playerConfig.walkSpeed,
  runSpeed = playerConfig.runSpeed,
  minDistance = cameraConfig.minDistance,
  maxDistance = cameraConfig.maxDistance,
  wideLift = true,
  reducedMotion = false,
  memoryKey,
  minPitch = cameraConfig.minPitch,
  maxPitch = cameraConfig.maxPitch,
  allowUnderground = false,
  onTap,
}) {
  const { camera, gl, size } = useThree();
  const figure = useRef();
  const marker = useRef();
  const onTapRef = useRef(onTap);
  onTapRef.current = onTap;

  const state = useMemo(() => {
    const y = groundAt(start[0], start[1]);
    const saved = memoryKey && cameraMemory.has(memoryKey) ? cameraMemory.get(memoryKey) : null;
    const yaw = saved?.yaw ?? startYaw;
    const pitch = saved?.pitch ?? startPitch;
    const dist = saved?.dist ?? startDistance;
    return {
      pos: new THREE.Vector3(start[0], y, start[1]),
      groundY: y,
      facing: Math.PI,
      yaw,
      pitch,
      dist,
      tYaw: yaw,
      tPitch: pitch,
      tDist: dist,
      speed: 0,
      shot: null,
    };
    // The rig is created once per scene mount; later starts go through api.teleport.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scratch = useMemo(
    () => ({
      raycaster: new THREE.Raycaster(),
      plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
      hit: new THREE.Vector3(),
      ndc: new THREE.Vector2(),
    }),
    []
  );

  // Pointer orbit / zoom / tap-to-walk. Drags start on the canvas, then follow the
  // pointer on window so the orbit never sticks when the cursor leaves the canvas.
  useEffect(() => {
    const dom = gl.domElement;
    const pointers = new Map();
    let drag = null;
    let pinch = null;
    let listening = false;

    const zoomBy = (factor) => {
      state.tDist = clamp(state.tDist * factor, minDistance, maxDistance);
    };

    const tap = (e) => {
      const rect = dom.getBoundingClientRect();
      scratch.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      scratch.raycaster.setFromCamera(scratch.ndc, camera);
      if (onTapRef.current?.(scratch.raycaster)) return;
      scratch.plane.constant = -state.groundY;
      if (scratch.raycaster.ray.intersectPlane(scratch.plane, scratch.hit)) {
        input.target = { x: scratch.hit.x, z: scratch.hit.z };
      }
    };

    const onMove = (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch && d > 10) zoomBy(pinch / d);
        pinch = d;
        return;
      }
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > cameraConfig.dragThresholdPx) {
        drag.moved = true;
      }
      if (drag.moved) {
        state.tYaw -= (e.clientX - drag.lx) * 0.0065;
        state.tPitch = clamp(state.tPitch + (e.clientY - drag.ly) * 0.005, minPitch, maxPitch);
      }
      drag.lx = e.clientX;
      drag.ly = e.clientY;
    };

    const stopListening = () => {
      if (!listening) return;
      listening = false;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    const onUp = (e) => {
      if (!pointers.has(e.pointerId)) return;
      const wasTap = pointers.size === 1 && drag && !drag.moved && e.type === "pointerup";
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) {
        drag = null;
        stopListening();
      }
      if (wasTap) tap(e);
    };

    const onDown = (e) => {
      if (!input.enabled) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        drag = { x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, moved: false };
      } else {
        if (drag) drag.moved = true;
        const [a, b] = [...pointers.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
      if (!listening) {
        listening = true;
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      }
    };

    const onWheel = (e) => {
      e.preventDefault();
      if (!input.enabled) return;
      zoomBy(Math.exp(e.deltaY * 0.0011));
    };

    dom.addEventListener("pointerdown", onDown);
    dom.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      dom.removeEventListener("pointerdown", onDown);
      dom.removeEventListener("wheel", onWheel);
      stopListening();
    };
  }, [gl, camera, state, scratch, minDistance, maxDistance, minPitch, maxPitch]);

  const activeKeyRef = useRef(memoryKey);

  const saveView = (key = activeKeyRef.current) => {
    if (!key || state.shot) return;
    const prev = cameraMemory.get(key);
    if (prev && prev.dist === state.tDist && prev.yaw === state.tYaw && prev.pitch === state.tPitch) return;
    cameraMemory.set(key, { dist: state.tDist, yaw: state.tYaw, pitch: state.tPitch });
    persistCameraMemory();
  };
  const saveViewRef = useRef(saveView);
  saveViewRef.current = saveView;
  useEffect(() => () => saveViewRef.current(), []);

  const api = useMemo(
    () => ({
      state,
      teleport(x, z) {
        state.pos.set(x, groundAt(x, z), z);
        state.groundY = state.pos.y;
        input.target = null;
      },
      setView({ dist, yaw, pitch, instant = true } = {}) {
        if (typeof dist === "number") state.tDist = clamp(dist, minDistance, maxDistance);
        if (typeof yaw === "number") state.tYaw = yaw;
        if (typeof pitch === "number") state.tPitch = clamp(pitch, minPitch, maxPitch);
        if (instant) {
          state.dist = state.tDist;
          state.yaw = state.tYaw;
          state.pitch = state.tPitch;
        }
      },
      setMemoryKey(nextKey, { instant = false } = {}) {
        const key = nextKey || null;
        if (key === activeKeyRef.current) return;
        saveViewRef.current(activeKeyRef.current);
        activeKeyRef.current = key;
        if (!key || state.shot) return;
        const saved = cameraMemory.get(key);
        if (saved) {
          api.setView({ dist: saved.dist, yaw: saved.yaw, pitch: saved.pitch, instant });
        }
      },
      setShot(shot) {
        state.shot = shot;
        if (!shot) return;
        if (shot.player) api.teleport(shot.player[0], shot.player[1]);
        if (typeof shot.facing === "number") state.facing = shot.facing;
        api.setView(shot);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state]
  );

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const p = state.pos;
    const k = input.keys;
    const shot = state.shot;
    let vx = 0;
    let vz = 0;

    if (!shot && input.enabled) {
      saveView();
      if (k.has("zoomIn")) state.tDist = Math.max(minDistance, state.tDist * (1 - dt * 1.4));
      if (k.has("zoomOut")) state.tDist = Math.min(maxDistance, state.tDist * (1 + dt * 1.4));

      let inX = 0;
      let inZ = 0;
      const walkFrac = walkSpeed / runSpeed;
      let speedFrac = 0;
      if (k.has("forward")) inZ -= 1;
      if (k.has("back")) inZ += 1;
      if (k.has("left")) inX -= 1;
      if (k.has("right")) inX += 1;
      if (inX !== 0 || inZ !== 0) speedFrac = k.has("run") ? 1 : walkFrac;

      const stickLen = Math.min(1, Math.hypot(input.stick.x, input.stick.y));
      if (speedFrac === 0 && stickLen > 0.08) {
        inX = input.stick.x;
        inZ = input.stick.y;
        speedFrac = walkFrac + (1 - walkFrac) * Math.max(0, (stickLen - 0.5) / 0.5);
      }

      let dx = 0;
      let dz = 0;
      let len = Math.hypot(inX, inZ);
      let fromTarget = false;
      if (len > 0) {
        const c = Math.cos(state.yaw);
        const s = Math.sin(state.yaw);
        dx = inX * c + inZ * s;
        dz = -inX * s + inZ * c;
        input.target = null;
      } else if (input.target) {
        dx = input.target.x - p.x;
        dz = input.target.z - p.z;
        len = Math.hypot(dx, dz);
        if (len < 0.12) {
          input.target = null;
          len = 0;
        } else {
          fromTarget = true;
          speedFrac = walkFrac;
        }
      }

      if (len > 0) {
        let step = speedFrac * runSpeed * dt;
        if (fromTarget) step = Math.min(step, len);
        const sx = (dx / len) * step;
        const sz = (dz / len) * step;
        const x0 = p.x;
        const z0 = p.z;
        if (Math.abs(groundAt(p.x + sx, p.z) - state.groundY) <= playerConfig.stepHeight) p.x += sx;
        if (Math.abs(groundAt(p.x, p.z + sz) - state.groundY) <= playerConfig.stepHeight) p.z += sz;
        resolveCircle(p, playerConfig.radius * scale * 0.7, colliders, playerConfig.stepHeight);
        const r = Math.hypot(p.x, p.z);
        if (r > bounds) {
          p.x *= bounds / r;
          p.z *= bounds / r;
        }
        vx = (p.x - x0) / dt;
        vz = (p.z - z0) / dt;
        if (fromTarget && (step >= len || Math.hypot(vx, vz) < 0.2 * speedFrac * runSpeed)) input.target = null;
      }
    }

    const g = groundAt(p.x, p.z);
    if (Math.abs(g - state.groundY) <= playerConfig.stepHeight + 0.05) state.groundY = g;
    p.y += (state.groundY - p.y) * Math.min(1, dt * 14);

    const moving = Math.hypot(vx, vz);
    state.speed += (moving - state.speed) * Math.min(1, dt * 6);
    if (moving > 0.2) {
      const want = Math.atan2(vx, vz);
      state.facing += wrapAngle(want - state.facing) * (reducedMotion ? 1 : Math.min(1, dt * 12));
    }

    if (figure.current) {
      figure.current.position.copy(p);
      figure.current.rotation.y = state.facing;
    }
    if (marker.current) {
      marker.current.visible = Boolean(input.target);
      if (input.target) marker.current.position.set(input.target.x, state.groundY + 0.05, input.target.z);
    }

    if (shot?.cam) {
      camera.fov = shot.cam.fov ?? 40;
      camera.position.set(...shot.cam.pos);
      camera.lookAt(...shot.cam.target);
      camera.updateProjectionMatrix();
      return;
    }

    const damp = reducedMotion ? 1 : Math.min(1, dt * 8);
    state.dist += (state.tDist - state.dist) * damp;
    state.yaw += (state.tYaw - state.yaw) * damp;
    state.pitch += (state.tPitch - state.pitch) * damp;

    const portrait = size.width / size.height < 0.9;
    const wide = wideLift ? clamp((state.dist - 20) / (maxDistance - 20), 0, 1) : 0;
    const headY = p.y + 1.2 * scale;
    const cp = Math.cos(state.pitch);
    const dirX = Math.sin(state.yaw) * cp;
    const dirY = Math.sin(state.pitch);
    const dirZ = Math.cos(state.yaw) * cp;
    const want = state.dist * (portrait ? 1.18 : 1);
    const free = rayClamp(p.x, headY, p.z, dirX, dirY, dirZ, want, colliders);
    const camDist = free < want ? Math.max(1.2, free - 0.35) : want;

    camera.fov = portrait ? 54 : 44;
    camera.position.set(
      p.x + dirX * camDist,
      allowUnderground ? headY + dirY * camDist : Math.max(headY + dirY * camDist, p.y + cameraConfig.minHeightAbovePlayer),
      p.z + dirZ * camDist
    );
    // Zoomed out, look a little ahead and up so the skyline frames the plaza.
    camera.lookAt(p.x - Math.sin(state.yaw) * wide * 12, headY + wide * 4, p.z - Math.cos(state.yaw) * wide * 12);
    camera.updateProjectionMatrix();
  });

  return { figure, marker, api, state };
}
