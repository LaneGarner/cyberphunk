import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { input, pollKeys, consumeJump, disarmHop, queueTouchJump, setTouchJumpHold, setTouchFastDrop, steerX } from "./input.js";
import { hitsFigureTap } from "./tapJump.js";
import { boxAt, springArmTarget, stepSpringArm, cameraAboveGround, CAMERA_MIN_GAP, SPRING_MIN_GAP } from "./cameraClearance.js";
import {
  keySpeedFraction,
  moveWithSubsteps,
  hopPhysics,
  createHop,
  createJump,
  createTurnState,
  stepTurn,
  triggerJump,
  stepJump,
  applyLandingGrip,
  HOLD_TO_FLY_TAPS,
  JUMP_VY,
  JUMP_GRAVITY,
  stepSquash,
  wheelZoomLog,
  recordTap,
  stepTapSpeed,
  clickWalkFraction,
  stickSpeedForMagnitude,
  createFlight,
  stepFlight,
  stepFlightCamera,
  FLIGHT,
  TURN_TUNING,
} from "./motion.js";
import { intro, introProgress, flightCamera, FLIGHT_START } from "./intro.js";
import {
  DEFAULT_LOOK,
  FIRST_PERSON_FOV,
  canZoomIn,
  canZoomOut,
  clampLook,
  easeView,
  eyePose,
  facingForYaw,
  moveVector,
  prefersFirstPerson,
  prefersFollowCamera,
  stepFollowYaw,
  reportZoomLimits,
  stepViewBlend,
  zoomHold,
  zoomStep,
  effectiveMaxPitch,
  effectiveMinPitch,
  splitFollowPitch,
  cameraClipPlanes,
} from "./view.js";
import { cameraConfig, playerConfig } from "../config.js";
import { RETIRED_PLACES, PLACE_REDIRECTS } from "../places.js";
import { clampToPaddleWater, rideHop, riderPose, paddleDrift } from "./rides.js";
import { supportHeightAt, sweepVertical, canPassRoofs } from "./collision.js";
import { waterAt, swimPose, swimDrift } from "./swim.js";
import { createGearLandingTracker } from "./stageGearHit.js";

// Riding the e-bike or scooter, the camera sits a little further back to frame Dude and the ride.
const RIDE_CAMERA_PULL = 1.12;

const clamp = THREE.MathUtils.clamp;

const MEMORY_STORAGE_KEY = "cyberphunk:cameraMemory";
// Views saved for spaces that no longer exist are dropped on load (and so on the next save).
const RETIRED_MEMORY_KEYS = new Set(RETIRED_PLACES);

export const cameraMemory = new Map();

function hydrateCameraMemory() {
  try {
    const raw = window.sessionStorage?.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      for (const [k, v] of Object.entries(parsed)) {
        if (RETIRED_MEMORY_KEYS.has(k)) continue;
        const key = PLACE_REDIRECTS[k] ?? k;
        if (v && Number.isFinite(v.dist) && Number.isFinite(v.yaw) && Number.isFinite(v.pitch)) {
          if (!PLACE_REDIRECTS[k] || !cameraMemory.has(key)) cameraMemory.set(key, { dist: v.dist, yaw: v.yaw, pitch: v.pitch });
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
 * - WASD / arrows (+Shift run, +Cmd/Ctrl+Shift ultra) or the touch stick move relative to the camera yaw
 * - a lone Command (Ctrl off Mac) tap hops; the hop is visual, collisions use the ground position
 * - left-drag / one-finger drag orbits yaw + pitch, wheel / pinch zooms
 * - a short click / tap (< 6px) walks to that ground point (or hits onTap first)
 * - slide collision against building boxes, step limits from groundAt(); the camera keeps
 *   the chosen distance even with a building in the way, and only eases out when it would
 *   sit inside a building itself
 * - first person (view.js preference, after the intro lands): the camera eases to the eye
 *   pose from view.js eyePose(), the figure hides, drag looks (yaw + clamped pitch) and
 *   zoom input is swallowed. The eye sits on the figure's collision centre, so the
 *   collision radius keeps it (and the near plane) out of every wall.
 */
export function usePlayerRig({
  start,
  startFacing = Math.PI,
  startDistance = cameraConfig.initialDistance,
  startYaw = cameraConfig.initialYaw,
  startPitch = cameraConfig.initialPitch,
  groundAt = flatGround,
  colliders = [],
  cameraColliders = colliders,
  bounds = cameraConfig.bounds,
  scale = playerConfig.scale,
  walkSpeed = playerConfig.walkSpeed,
  runSpeed = playerConfig.runSpeed,
  minDistance = cameraConfig.minDistance,
  maxDistance = cameraConfig.maxDistance,
  wideLift = true,
  reducedMotion = false,
  memoryKey,
  rides = null,
  minPitch = cameraConfig.minPitch,
  maxPitch = cameraConfig.maxPitch,
  allowUnderground = false,
  ignoreSavedView = false,
  ignoreCameraBox = null,
  onTeleport,
  active = true,
  onTap,
}) {
  const { camera, gl, size } = useThree();
  const figure = useRef();
  const marker = useRef();
  const onTeleportRef = useRef(onTeleport);
  onTeleportRef.current = onTeleport;
  const activeRef = useRef(active);
  activeRef.current = active;
  const onTapRef = useRef(onTap);
  onTapRef.current = onTap;
  const ignoreCameraBoxRef = useRef(ignoreCameraBox);
  ignoreCameraBoxRef.current = ignoreCameraBox;
  const draggingRef = useRef(false);
  const lowestPitch = (d) => (allowUnderground ? minPitch : effectiveMinPitch(d, minPitch, cameraConfig.followPitch));

  const state = useMemo(() => {
    const y = groundAt(start[0], start[1]);
    const saved = !ignoreSavedView && memoryKey && cameraMemory.has(memoryKey) ? cameraMemory.get(memoryKey) : null;
    const yaw = saved?.yaw ?? startYaw;
    const pitch = saved?.pitch ?? startPitch;
    const dist = saved?.dist ?? startDistance;
    return {
      pos: new THREE.Vector3(start[0], y, start[1]),
      groundY: y,
      facing: startFacing,
      yaw,
      pitch,
      dist,
      tYaw: yaw,
      tPitch: pitch,
      tDist: dist,
      speed: 0,
      vx: 0,
      vz: 0,
      platformVX: 0,
      platformVZ: 0,
      flight: null,
      camPull: 1,
      riderLift: 0,
      hop: createHop(),
      jump: createJump(),
      turn: createTurnState(),
      shot: null,
      look: DEFAULT_LOOK,
      tLook: DEFAULT_LOOK,
      // 0 = third person, 1 = first person. A realm entered in first person starts there;
      // the Launch fly-in always lands in third person and eases in afterwards.
      viewBlend: prefersFirstPerson() && intro.phase === "done" && input.enabled ? 1 : 0,
      zoomHold: 0,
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
      gaze: new THREE.Quaternion(),
      gazeDir: new THREE.Vector3(),
      gazeMatrix: new THREE.Matrix4(),
      origin: new THREE.Vector3(),
      lookQuat: new THREE.Quaternion(),
      thirdPos: new THREE.Vector3(),
      thirdQuat: new THREE.Quaternion(),
      eyePos: new THREE.Vector3(),
      eyeQuat: new THREE.Quaternion(),
      eyeEuler: new THREE.Euler(0, 0, 0, "YXZ"),
      head: new THREE.Vector3(),
    }),
    []
  );

  // First person only once the world is live (after Launch and the fly-in), never in shots.
  const wantsFirstPerson = () => prefersFirstPerson() && intro.phase === "done" && input.enabled && !state.shot;

  // Pointer orbit / zoom / tap-to-walk. Drags start on the canvas, then follow the
  // pointer on window so the orbit never sticks when the cursor leaves the canvas.
  useEffect(() => {
    const dom = gl.domElement;
    const pointers = new Map();
    let drag = null;
    let pinch = null;
    let listening = false;

    // Zoom gestures do nothing in first person (their events are still swallowed).
    const zoomBy = (factor) => {
      if (wantsFirstPerson()) return;
      state.tDist = clamp(state.tDist * factor, minDistance, maxDistance);
    };

    const tap = (e) => {
      const rect = dom.getBoundingClientRect();
      if (!wantsFirstPerson() && hitsFigureTap({ clientX: e.clientX, clientY: e.clientY, rect, camera, pos: state.pos, pointerType: e.pointerType })) {
        queueTouchJump();
        return;
      }
      scratch.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      scratch.raycaster.setFromCamera(scratch.ndc, camera);
      if (onTapRef.current?.(scratch.raycaster)) return;
      scratch.plane.constant = -state.groundY;
      if (scratch.raycaster.ray.intersectPlane(scratch.plane, scratch.hit)) {
        input.target = { x: scratch.hit.x, z: scratch.hit.z };
        recordTap(input.tapCadence, performance.now() / 1000);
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
        draggingRef.current = true;
        if (drag.holdTimer) { clearTimeout(drag.holdTimer); drag.holdTimer = null; }
        if (drag.figureHeld) { setTouchFastDrop(false); setTouchJumpHold(false); drag.figureHeld = false; }
      }
      if (drag.moved && wantsFirstPerson()) {
        // Look around: same heading direction as the orbit, dragging down looks down.
        state.tYaw -= (e.clientX - drag.lx) * 0.0055;
        state.tLook = clampLook(state.tLook - (e.clientY - drag.ly) * 0.0045);
      } else if (drag.moved) {
        state.tYaw -= (e.clientX - drag.lx) * 0.0065;
        state.tPitch = clamp(state.tPitch + (e.clientY - drag.ly) * 0.005, lowestPitch(state.tDist), effectiveMaxPitch(state.tDist, maxPitch));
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
      const wasHold = Boolean(drag?.figureHeld);
      if (drag?.holdTimer) { clearTimeout(drag.holdTimer); drag.holdTimer = null; }
      if (wasHold) { setTouchFastDrop(false); setTouchJumpHold(false); }
      const wasTap = pointers.size === 1 && drag && !drag.moved && !wasHold && e.type === "pointerup";
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) {
        drag = null;
        draggingRef.current = false;
        stopListening();
      }
      if (wasTap) tap(e);
    };

    const onDown = (e) => {
      if (!input.enabled || !activeRef.current) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        const rect = dom.getBoundingClientRect();
        const onFigure = e.pointerType === "touch" && !wantsFirstPerson() && hitsFigureTap({ clientX: e.clientX, clientY: e.clientY, rect, camera, pos: state.pos, pointerType: e.pointerType });
        drag = { x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, figureHeld: false, holdTimer: null };
        if (onFigure && state.jump.air) {
          const curDrag = drag;
          const recentTap = state.jump.tapTimes?.length ? (performance.now() / 1000 - state.jump.tapTimes[state.jump.tapTimes.length - 1]) < 0.45 : false;
          const cruiseReady = state.jump.boosts >= HOLD_TO_FLY_TAPS && recentTap;
          curDrag.holdTimer = window.setTimeout(() => {
            curDrag.holdTimer = null;
            if (!curDrag.moved && state.jump.air) {
              curDrag.figureHeld = true;
              if (cruiseReady) setTouchJumpHold(true);
              else setTouchFastDrop(true);
            }
          }, 220);
        }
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

    // Trackpad, pinch (ctrlKey) and mouse wheel all zoom by a percentage of the distance.
    // Always swallowed, so the page never scrolls or zooms, even in first person.
    const onWheel = (e) => {
      if (!activeRef.current) return;
      e.preventDefault();
      if (!input.enabled) return;
      disarmHop();
      zoomBy(Math.exp(wheelZoomLog(e)));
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
      /** Persists the current view under the active memory key (e.g. after a map jump). */
      saveView() {
        saveViewRef.current();
      },
      teleport(x, z, y) {
        onTeleportRef.current?.(x, z);
        const gy = typeof y === "number" ? y : groundAt(x, z);
        state.pos.set(x, gy, z);
        state.groundY = state.pos.y;
        state.hop = createHop();
        state.jump = createJump();
        state.look = state.tLook = DEFAULT_LOOK;
        input.target = null;
      },
      /** One smooth exponential zoom step (third person): -1 in, +1 out. */
      zoomStep(dir) {
        if (!input.enabled || state.shot || wantsFirstPerson()) return;
        state.tDist = zoomStep(state.tDist, dir, minDistance, maxDistance);
      },
      /** Continuous zoom while a button is held: -1 in, +1 out, 0 stops. */
      setZoomHold(dir) {
        state.zoomHold = Math.sign(dir || 0);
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
      // `enterDist`: a first visit to this key from a wider view glides in to that distance.
      setMemoryKey(nextKey, { instant = false, enterDist } = {}) {
        const key = nextKey || null;
        if (key === activeKeyRef.current) return;
        saveViewRef.current(activeKeyRef.current);
        activeKeyRef.current = key;
        if (!key || state.shot) return;
        const saved = cameraMemory.get(key);
        if (saved) {
          api.setView({ dist: saved.dist, yaw: saved.yaw, pitch: saved.pitch, instant });
        } else if (typeof enterDist === "number" && state.tDist > enterDist) {
          api.setView({ dist: enterDist, instant });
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

  const hopPhys = useMemo(() => hopPhysics(scale), [scale]);
  const squashBody = useRef(null);

  useFrame((_, rawDelta) => {
    if (!activeRef.current) return;
    const dt = Number.isFinite(rawDelta) ? Math.min(Math.max(rawDelta, 1 / 240), 0.05) : 1 / 60;
    const p = state.pos;
    const k = input.keys;
    const shot = state.shot;
    const hop = state.hop;
    const jump = state.jump;
    let vx = 0;
    let vz = 0;
    let movingBack = false;

    const firstPerson = wantsFirstPerson();

    if (!shot && input.enabled) {
      pollKeys(performance.now());
      saveView();
      if (!firstPerson) {
        const zoomDir = (k.has("zoomOut") ? 1 : 0) - (k.has("zoomIn") ? 1 : 0) || state.zoomHold;
        if (zoomDir) state.tDist = zoomHold(state.tDist, zoomDir, dt, minDistance, maxDistance);
      }
      reportZoomLimits(canZoomIn(state.tDist, minDistance), canZoomOut(state.tDist, maxDistance));

      let inX = 0;
      let inZ = 0;
      const walkFrac = walkSpeed / runSpeed;
      let speedFrac = 0;
      if (k.has("forward")) inZ -= 1;
      if (k.has("back")) inZ += 1;
      const keyTurn = steerX((k.has("right") ? 1 : 0) - (k.has("left") ? 1 : 0));
      const rideSpec = rides?.activeSpec ?? null;
      const flying = !rideSpec && jump.air && !state.inWater;
      // In follow-camera mode, Left/Right smoothly steer yaw & heading instead of snapping 90°
      // (at the gentler air turn rate while flying).
      const steerTurn = !firstPerson && prefersFollowCamera() && keyTurn !== 0;
      const dYaw = stepTurn(state.turn, !firstPerson && prefersFollowCamera() ? keyTurn : 0, dt, { reducedMotion }) * (flying ? FLIGHT.turnRate / TURN_TUNING.maxRate : 1);
      if (dYaw !== 0) {
        state.tYaw -= dYaw;
        state.yaw -= dYaw * (reducedMotion ? 1 : 0.65);
      }
      if (!steerTurn) {
        inX = keyTurn;
      } else if (inZ === 0) {
        // Turning in place with Left/Right still gently turns the figure to face the new heading.
        state.facing += wrapAngle(facingForYaw(state.tYaw) - state.facing) * (reducedMotion ? 1 : Math.min(1, dt * 8));
      }
      if (inX !== 0 || inZ !== 0) speedFrac = keySpeedFraction(k, walkFrac);
      movingBack = inZ > 0 && Math.abs(inX) < 0.05 && keyTurn === 0;

      const stickMag = input.stick.mag || Math.hypot(input.stick.x, input.stick.y);
      let stickActive = false;
      if (speedFrac === 0 && stickMag > 0.08) {
        inX = steerX(input.stick.x);
        inZ = input.stick.y;
        stickActive = true;
        speedFrac = stickSpeedForMagnitude(stickMag, walkFrac, { runSpeed, ultraSpeed: playerConfig.ultraSpeed ?? 36 }) / runSpeed;
      }

      const jumpCount = consumeJump();
      let launchVX = state.vx;
      let launchVZ = state.vz;
      if (jumpCount > 0 && rideSpec) {
        // E-bike / scooter: one short bunny hop from the ground, no boosts, no hold-to-fly.
        if (!rideSpec.waterOnly) rideHop(jump, rideSpec, state.vx, state.vz);
      } else if (jumpCount > 0) {
        if (state.inWater) p.y = Math.max(p.y, state.inWater.surfaceY + 0.15);
        if (!jump.air) {
          // Leaving a moving platform (the spinning record) keeps its surface velocity.
          launchVX += state.platformVX || 0;
          launchVZ += state.platformVZ || 0;
        }
        for (let ji = 0; ji < jumpCount; ji++) triggerJump(jump, launchVX, launchVZ, { vy: JUMP_VY });
      }
      const flyingNow = !rideSpec && jump.air && !state.inWater;
      if (flyingNow && !state.flight) state.flight = createFlight(launchVX, launchVZ);
      else if (!flyingNow) state.flight = null;

      let dx = 0;
      let dz = 0;
      let len = Math.hypot(inX, inZ);
      let fromTarget = false;
      if (len > 0) {
        // Relative to the view heading: the orbit yaw, or where the eye looks in first person.
        ({ dx, dz } = moveVector(inX, inZ, state.yaw));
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
          // Quicker clicks/taps walk faster; Shift or Cmd/Ctrl+Shift still force jog / ultra.
          const tapFrac = stepTapSpeed(input.tapCadence, performance.now() / 1000, dt, walkFrac);
          speedFrac = clickWalkFraction(tapFrac, k, walkFrac);
        }
      }
      // Not walking to a spot: the next click-walk starts from walking pace again.
      if (!fromTarget) input.tapCadence.frac = null;

      let sx = 0;
      let sz = 0;
      let step = 0;
      if (state.flight) {
        // Flight handling: steady cruise (boost on run), gliding momentum, banked turns.
        const steering = len > 0;
        const throttle = !steering ? 0 : stickActive ? Math.min(1, stickMag / 0.9) : 1;
        const fv = stepFlight(state.flight, {
          dirX: steering ? dx / len : 0,
          dirZ: steering ? dz / len : 0,
          throttle,
          boost: k.has("run"),
          dt,
          reducedMotion,
        });
        sx = fv.vx * dt;
        sz = fv.vz * dt;
        if (fromTarget && len < 1) input.target = null;
      } else if (len > 0) {
        const waterScale = state.inWater ? (state.inWater.mode === "swim" ? (k.has("run") ? 0.84 : 0.58) : 0.78) : 1;
        const airMult = !rideSpec && jump.air ? (jump.airSpeedMult || 1) : 1;
        const activeSpeed = rideSpec
          ? (stickActive
              ? stickSpeedForMagnitude(stickMag, walkFrac, { rideSpeeds: rideSpec.speeds })
              : (k.has("run") ? (k.has("ultra") ? rideSpec.speeds[2] : rideSpec.speeds[1]) : rideSpec.speeds[0]))
          : speedFrac * runSpeed * waterScale * airMult;
        step = activeSpeed * dt;
        if (fromTarget) step = Math.min(step, len);
        sx = (dx / len) * step;
        sz = (dz / len) * step;
      } else if (jump.air) {
        sx = jump.carryX * dt;
        sz = jump.carryZ * dt;
      } else if (jump.landingGripTimer > 0 && (jump.carryX !== 0 || jump.carryZ !== 0)) {
        const g = applyLandingGrip(jump.carryX, jump.carryZ, dt, { hasMoveInput: false, groundSpeed: runSpeed });
        jump.carryX = g.vx;
        jump.carryZ = g.vz;
        sx = g.vx * dt;
        sz = g.vz * dt;
      }

      if (sx !== 0 || sz !== 0) {
        const x0 = p.x;
        const z0 = p.z;
        if (rideSpec?.waterOnly) {
          const [wx, wz] = clampToPaddleWater(p.x + sx, p.z + sz, 0.7);
          p.x = wx;
          p.z = wz;
        } else {
          moveWithSubsteps(p, state, sx, sz, {
            groundAt,
            colliders,
            radius: playerConfig.radius * scale * 0.7,
            stepHeight: playerConfig.stepHeight,
            bounds,
            airborne: jump.air,
          });
        }
        vx = (p.x - x0) / dt;
        vz = (p.z - z0) / dt;
        if (!Number.isFinite(vx)) vx = 0;
        if (!Number.isFinite(vz)) vz = 0;
        if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) {
          p.x = Number.isFinite(x0) ? x0 : 0;
          p.z = Number.isFinite(z0) ? z0 : 0;
        }
        if (jump.air) {
          jump.carryX = vx;
          jump.carryZ = vz;
        }
        // Walls and roofs a flight runs into take its speed away (no pushing on at cruise).
        if (state.flight) state.flight.speed = Math.min(state.flight.speed, Math.hypot(vx, vz) + 0.5);
        if (!state.flight && fromTarget && (step >= len || Math.hypot(vx, vz) < 0.2 * speedFrac * runSpeed)) input.target = null;
      }
    }
    state.vx = vx;
    state.vz = vz;

    let landed = false;
    const rideSpecNow = rides?.activeSpec ?? null;
    const colRadius = playerConfig.radius * scale * 0.7;
    if (shot) {
      if (hop.air || hop.squash) state.hop = createHop();
      if (jump.air) state.jump = createJump();
      const g = groundAt(p.x, p.z);
      state.groundY = g;
      p.y = g;
    } else if (rideSpecNow?.waterOnly) {
      state.jump = createJump();
      if (input.enabled) {
        // The river and creek current carries the board downstream; easy to paddle against.
        const [wx, wz] = paddleDrift(p.x, p.z, dt);
        p.x = wx;
        p.z = wz;
      }
      state.groundY = rideSpecNow.deckY;
      p.y += (state.groundY - p.y) * Math.min(1, dt * 14);
    } else {
      const baseG = groundAt(p.x, p.z);
      const floorY = supportHeightAt(p.x, p.z, p.y, baseG, colliders, colRadius);
      const wVol = waterAt(p.x, p.y, p.z);
      state.inWater = wVol;
      if (wVol && !jump.air) {
        if (input.enabled) {
          // River and creek currents gently pull a swimmer downstream.
          const [wx, wz] = swimDrift(wVol, p.x, p.z, dt);
          p.x = wx;
          p.z = wz;
        }
        const sp = swimPose(wVol, performance.now() / 1000, { running: input.keys.has("run"), reducedMotion });
        state.groundY = sp.y;
        p.y += (sp.y - p.y) * Math.min(1, dt * 10);
      } else {
        const prevY = p.y;
        const prevVy = jump.vy;
        const holdJump = k.has("jumpHold") || input.touchJumpHeld;
        const fastDrop = k.has("fastDrop") || input.touchFastDrop;
        const res = stepJump(jump, p.y, floorY, dt, { gravity: JUMP_GRAVITY, holdJump, fastDrop });
        landed = res.landed;
        if (jump.air || res.landed) {
          // After 7 taps, flying up inside a space passes out through its ceiling and roof.
          const swept = sweepVertical(p.x, p.z, prevY, res.y, colliders, colRadius, undefined, { passRoofs: canPassRoofs(jump) });
          if (swept.landed && res.y <= swept.y + 0.02) {
            res.y = swept.y;
            res.landed = true;
            jump.air = false;
            jump.vy = 0;
            landed = true;
          } else if (swept.hitCeiling) {
            res.y = swept.y;
            jump.vy = Math.min(jump.vy, 0);
          }
        }
        if (!jump.air && landed) {
          const gearHit = gearTracker.check({ landed: true, prevVy, x: p.x, z: p.z, y: res.y, colliders, radius: colRadius });
          if (gearHit && onGearLand) onGearLand(gearHit);
          p.y = res.y;
          state.groundY = res.y;
          const hasMove = k.has("forward") || k.has("back") || k.has("left") || k.has("right") || (input.stick.mag || 0) > 0.08 || Boolean(input.target);
          const g = applyLandingGrip(jump.carryX, jump.carryZ, dt, { hasMoveInput: hasMove, groundSpeed: runSpeed });
          jump.carryX = hasMove ? g.vx : g.vx * 0.25;
          jump.carryZ = hasMove ? g.vz : g.vz * 0.25;
          state.vx = jump.carryX;
          state.vz = jump.carryZ;
        } else if (jump.air) {
          p.y = res.y;
          state.groundY = floorY;
          if (wVol && jump.vy < 0 && p.y <= wVol.surfaceY) {
            jump.air = false;
            jump.vy = 0;
            jump.boosts = 0;
          }
        } else {
          state.groundY = floorY;
          p.y += (state.groundY - p.y) * Math.min(1, dt * 18);
        }
      }
      hop.air = jump.air;
      hop.vy = jump.vy;
      if (!jump.air) state.flight = null;
    }

    const moving = Math.hypot(vx, vz);
    state.speed += (moving - state.speed) * Math.min(1, dt * 6);
    if (rides?.active) {
      const spec = rides.activeSpec;
      const prevFacing = state._prevRideFacing ?? state.facing;
      let df = state.facing - prevFacing;
      if (!Number.isFinite(df)) df = 0;
      for (let wi = 0; wi < 8 && df > Math.PI; wi++) df -= Math.PI * 2;
      for (let wi = 0; wi < 8 && df < -Math.PI; wi++) df += Math.PI * 2;
      state._prevRideFacing = state.facing;
      const targetLean = spec?.leanMax ? Math.max(-spec.leanMax, Math.min(spec.leanMax, -df * 6)) : 0;
      state._rideLean = (state._rideLean ?? 0) + (targetLean - (state._rideLean ?? 0)) * Math.min(1, dt * 8);
      rides.syncActive(p.x, p.z, state.facing, state._rideLean);
    }
    // Dude sits on the saddle or stands on the deck, above the ride, not inside it.
    state.riderLift = rides?.active ? riderPose(rides.activeKind, p.y).figureY - p.y : 0;
    // In first person the figure faces where the eye looks (mini-map arrow, and the view
    // to come back to in third person).
    const wantFacing = firstPerson ? facingForYaw(state.yaw) : moving > 0.2 ? Math.atan2(vx, vz) : null;
    if (wantFacing !== null) {
      state.facing += wrapAngle(wantFacing - state.facing) * (reducedMotion ? 1 : Math.min(1, dt * 8));
    }
    if (!shot && !firstPerson && input.enabled && intro.phase === "done" && moving > 0.25 && prefersFollowCamera()) {
      state.tYaw = stepFollowYaw(state.tYaw, state.facing, dt, {
        active: true,
        dragging: draggingRef.current,
        movingBack,
        reducedMotion,
      });
    }

    if (figure.current) {
      figure.current.visible = true;
      figure.current.position.copy(p);
      figure.current.position.y += state.hop.y + state.riderLift;
      figure.current.rotation.y = state.facing;
      figure.current.rotation.z = state.flight ? state.flight.bank : 0;
      figure.current.userData.thrusterLevel = jump.air ? (jump.thrusterLevel || 0.25) : 0;
      figure.current.userData.reducedMotion = Boolean(reducedMotion);
      if (!squashBody.current) squashBody.current = figure.current.getObjectByName("squash") ?? null;
      const sq = reducedMotion ? 0 : stepSquash(state.hop, dt, hopPhys.speed, landed);
      if (squashBody.current) {
        const sy = 1 + sq;
        const sxz = 1 / Math.sqrt(sy);
        squashBody.current.scale.set(sxz, sy, sxz);
      }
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
    // Zooming out eases a look-up back to the follow floor.
    state.tPitch = Math.max(state.tPitch, lowestPitch(state.tDist));
    state.dist += (state.tDist - state.dist) * damp;
    state.yaw += (state.tYaw - state.yaw) * damp;
    state.pitch += (state.tPitch - state.pitch) * damp;
    state.look += (state.tLook - state.look) * damp;
    state.viewBlend = stepViewBlend(state.viewBlend, firstPerson, dt, reducedMotion);
    // The camera trails a little further back while flying (and while riding a land ride).
    state.camPull = stepFlightCamera(state.camPull ?? 1, Boolean(state.flight), dt, reducedMotion);

    // Launch intro: the same orbit, flown in from high overhead and landing exactly on this view.
    const flight = intro.phase !== "done" ? flightCamera(introProgress(), state, intro.reduced) : null;
    const yaw = flight ? flight.yaw : state.yaw;
    const aim = splitFollowPitch(flight ? flight.pitch : state.pitch, allowUnderground ? -Infinity : cameraConfig.orbitFloorPitch);
    const pitch = aim.orbit;
    const dist = flight ? flight.dist : state.dist;

    const portrait = size.width / size.height < 0.9;
    const farFade = 1 - clamp((state.dist - 160) / 140, 0, 1);
    const wide = wideLift ? clamp((state.dist - 20) / 105, 0, 1) * farFade : 0;
    const headY = p.y + 1.2 * scale + state.riderLift;
    const ridePull = rides?.active && !rides.activeSpec?.waterOnly ? RIDE_CAMERA_PULL : 1;
    const want = Math.max(CAMERA_MIN_GAP, dist * (portrait ? 1.18 : 1) * (flight ? 1 : state.camPull * ridePull));
    const cp = Math.cos(pitch);
    const dirX = Math.sin(yaw) * cp;
    const dirY = Math.sin(pitch);
    const dirZ = Math.cos(yaw) * cp;
    const farOut = want > 140;
    let camDist;
    if (farOut) {
      // Far above the city: drop spring-arm and height clamps so the island floats cleanly.
      camDist = want;
      state.armTarget = want;
      state.armDist = want;
    } else {
      const head = [p.x, headY, p.z];
      const dir = [dirX, dirY, dirZ];
      const arm = springArmTarget({
        head,
        dir,
        want,
        boxes: cameraColliders,
        minGap: SPRING_MIN_GAP,
        prevTarget: state.armTarget ?? null,
        ignoreBox: ignoreCameraBoxRef.current,
      });
      state.armTarget = arm.dist;
      camDist = stepSpringArm(state.armDist ?? want, arm.dist, dt, { reducedMotion });
      const cx = p.x + dirX * camDist;
      const cz = p.z + dirZ * camDist;
      const cy = allowUnderground ? headY + dirY * camDist : cameraAboveGround(Math.max(headY + dirY * camDist, p.y + cameraConfig.minHeightAbovePlayer), groundAt(cx, cz), p.y);
      const insideBox = boxAt(cx, cy, cz, cameraColliders);
      if (insideBox && !(ignoreCameraBoxRef.current && ignoreCameraBoxRef.current(insideBox))) {
        camDist = Math.min(camDist, arm.dist);
      }
      state.armDist = camDist;
    }

    const clips = cameraClipPlanes(camDist, cameraConfig.far);
    camera.near = clips.near;
    camera.far = clips.far;
    camera.fov = portrait ? 54 : 44;
    const camX = p.x + dirX * camDist;
    const camZ = p.z + dirZ * camDist;
    camera.position.set(
      camX,
      allowUnderground || farOut ? headY + dirY * camDist : cameraAboveGround(Math.max(headY + dirY * camDist, p.y + cameraConfig.minHeightAbovePlayer), groundAt(camX, camZ), p.y),
      camZ
    );
    // Zoomed out, look a little ahead and up so the skyline frames the plaza.
    camera.lookAt(p.x - Math.sin(state.yaw) * wide * 12, headY + wide * 4, p.z - Math.cos(state.yaw) * wide * 12);
    if (aim.tilt > 0) camera.rotateX(aim.tilt);
    if (flight && !intro.reduced) {
      // Start gazing out at the horizon (the stars), then tip down onto the figure.
      scratch.gazeDir.set(-Math.sin(flight.startYaw), FLIGHT_START.gazeLift, -Math.cos(flight.startYaw)).normalize();
      scratch.gazeMatrix.lookAt(scratch.origin, scratch.gazeDir, camera.up);
      scratch.gaze.setFromRotationMatrix(scratch.gazeMatrix);
      intro.gaze = scratch.gaze;
      if (flight.look < 1) {
        scratch.lookQuat.copy(camera.quaternion);
        camera.quaternion.slerpQuaternions(scratch.gaze, scratch.lookQuat, flight.look);
      }
    } else if (flight) {
      intro.gaze = null;
    }

    if (state.viewBlend > 0) {
      const eye = eyePose({ pos: p, hopY: state.hop.y, scale, yaw: state.yaw, look: state.look, reducedMotion });
      scratch.eyePos.set(eye.x, eye.y, eye.z);
      scratch.eyeEuler.set(eye.pitch, eye.yaw, 0);
      scratch.eyeQuat.setFromEuler(scratch.eyeEuler);
      const e = easeView(state.viewBlend);
      scratch.thirdPos.copy(camera.position);
      scratch.thirdQuat.copy(camera.quaternion);
      camera.position.lerpVectors(scratch.thirdPos, scratch.eyePos, e);
      camera.quaternion.slerpQuaternions(scratch.thirdQuat, scratch.eyeQuat, e);
      camera.fov += ((portrait ? FIRST_PERSON_FOV.portrait : FIRST_PERSON_FOV.landscape) - camera.fov) * e;
      // Hide the figure once the camera comes close enough to clip into it.
      scratch.head.set(p.x, headY, p.z);
      if (figure.current && camera.position.distanceTo(scratch.head) < 1.6 * scale) figure.current.visible = false;
    }
    camera.updateProjectionMatrix();
  });

  return { figure, marker, api, state };
}
