// View preference (first / third person, saved across reloads), the live zoom limits
// shared between the rig inside the Canvas and the on-screen controls, and the pure
// camera math both views use.
import { ZOOM } from "./motion.js";

const STORAGE_KEY = "cyberphunk:view";
const FOLLOW_STORAGE_KEY = "cyberphunk:followCamera";
export const GOOFY_STORAGE_KEY = "cyberphunk:goofy";

function loadGoofy() {
  try {
    return globalThis.localStorage?.getItem(GOOFY_STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

function loadFollowCamera() {
  try {
    return globalThis.localStorage?.getItem(FOLLOW_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

function loadFirstPerson() {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) === "first";
  } catch {
    return false;
  }
}

let snapshot = { firstPerson: loadFirstPerson(), followCamera: loadFollowCamera(), goofy: loadGoofy(), canZoomIn: true, canZoomOut: true };
const listeners = new Set();

function update(patch) {
  let changed = false;
  for (const k of Object.keys(patch)) if (snapshot[k] !== patch[k]) changed = true;
  if (!changed) return;
  snapshot = { ...snapshot, ...patch };
  for (const fn of listeners) fn();
}

export const subscribeView = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const getViewSnapshot = () => snapshot;

export const prefersFirstPerson = () => snapshot.firstPerson;

export function setFirstPerson(on) {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, on ? "first" : "third");
  } catch {
    // storage may be unavailable; the choice still holds for this visit
  }
  update({ firstPerson: Boolean(on) });
}

export const toggleFirstPerson = () => setFirstPerson(!snapshot.firstPerson);

export const prefersFollowCamera = () => snapshot.followCamera;

export function setFollowCamera(on) {
  const val = Boolean(on);
  try {
    globalThis.localStorage?.setItem(FOLLOW_STORAGE_KEY, val ? "on" : "off");
  } catch {
    // storage may be unavailable; the choice still holds for this visit
  }
  update({ followCamera: val });
}

export const toggleFollowCamera = () => setFollowCamera(!snapshot.followCamera);

/** Goofy-footed steering: left and right movement swap (camera look and menus do not). */
export const prefersGoofy = () => snapshot.goofy;

export function setGoofy(on) {
  const val = Boolean(on);
  try {
    globalThis.localStorage?.setItem(GOOFY_STORAGE_KEY, val ? "on" : "off");
  } catch {
    // storage may be unavailable; the choice still holds for this visit
  }
  update({ goofy: val });
}

/** Re-reads the saved goofy choice (a new visit). */
export const reloadGoofy = () => update({ goofy: loadGoofy() });

export function reportZoomLimits(canZoomIn, canZoomOut) {
  update({ canZoomIn, canZoomOut });
}

// ---------- Zoom (third person) ----------

const LIMIT_EPSILON = 1e-3;

export const canZoomIn = (dist, minDistance) => dist > minDistance * (1 + LIMIT_EPSILON);
export const canZoomOut = (dist, maxDistance) => dist < maxDistance * (1 - LIMIT_EPSILON);

/** One exponential zoom step (a button tap or wheel notch): dir -1 zooms in, +1 out. */
export function zoomStep(dist, dir, minDistance, maxDistance, log = ZOOM.mouseStep) {
  return Math.min(maxDistance, Math.max(minDistance, dist * Math.exp(dir * log)));
}

/** Continuous zoom while a key or button is held, at ZOOM.holdRate per second. */
export function zoomHold(dist, dir, dt, minDistance, maxDistance) {
  const rate = dist > 140 ? ZOOM.holdRate * 3.2 : ZOOM.holdRate;
  return zoomStep(dist, dir, minDistance, maxDistance, rate * dt);
}

/** Loosens max pitch when zoomed far out so you can look straight down on the whole city island. */
export function effectiveMaxPitch(dist, maxPitch) {
  if (dist <= 125) return maxPitch;
  const t = Math.min(1, (dist - 125) / 220);
  const farMax = Math.max(maxPitch, 1.52);
  return maxPitch + (farMax - maxPitch) * t;
}

// Past this distance the upward look eases out, so zoomed-out, star-globe and map views
// keep the old floor (the follow pitch) and never tip away from the island.
export const LOOK_UP_NEAR = 40;
export const LOOK_UP_FAR = 90;

/** Lowest pitch allowed at a zoom distance: the full look-up close in, the follow floor far out. */
export function effectiveMinPitch(dist, minPitch, followPitch) {
  if (minPitch >= followPitch || dist <= LOOK_UP_NEAR) return minPitch;
  if (dist >= LOOK_UP_FAR) return followPitch;
  const t = Math.min(1, (dist - LOOK_UP_NEAR) / (LOOK_UP_FAR - LOOK_UP_NEAR));
  return minPitch + (followPitch - minPitch) * t;
}

/**
 * Splits a camera pitch into the orbit pitch the camera sits at and an upward tilt of the
 * view. Above `floor` it is a plain orbit; below it the camera stays at the floor (low,
 * just above eye level) and the extra turns into looking up.
 */
export function splitFollowPitch(pitch, floor) {
  if (pitch >= floor) return { orbit: pitch, tilt: 0 };
  return { orbit: floor, tilt: floor - pitch };
}

/** Dynamic near/far planes to avoid z-fighting and clipping when zoomed thousands of units out. */
export function cameraClipPlanes(dist, baseFar = 14000) {
  const near = dist > 250 ? Math.min(2.5, dist * 0.0025) : 0.1;
  const far = Math.max(baseFar, dist * 6 + 2500);
  return { near, far };
}

// ---------- Movement and the first-person eye ----------

/**
 * Stick / key input (x right, z back) -> world direction for a view heading `yaw`.
 * Both views share the heading: the third-person camera sits at +yaw from the figure and
 * looks back along -yaw, which is exactly where the first-person eye looks.
 */
export function moveVector(inX, inZ, yaw) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { dx: inX * c + inZ * s, dz: -inX * s + inZ * c };
}

/** Horizontal direction the view looks along for heading `yaw`. */
export const lookDirection = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

/** Figure facing (atan2(x, z) convention) that matches a view heading. */
export const facingForYaw = (yaw) => Math.atan2(Math.sin(yaw + Math.PI), Math.cos(yaw + Math.PI));

/** Camera yaw that sits directly behind a figure facing `facing`. */
export const yawForFacing = (facing) => Math.atan2(Math.sin(facing + Math.PI), Math.cos(facing + Math.PI));

/**
 * Smoothly swings camera yaw behind the figure when follow-from-behind is active.
 * Pauses while dragging or walking straight backward so backing up never spins the camera.
 */
export function stepFollowYaw(yaw, facing, dt, { active = true, dragging = false, movingBack = false, reducedMotion = false, rate = 2.4 } = {}) {
  if (!active || dragging || movingBack) return yaw;
  const target = yawForFacing(facing);
  const diff = Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw));
  if (Math.abs(diff) < 1e-4) return yaw;
  if (reducedMotion) return yaw + diff;
  return yaw + diff * (1 - Math.exp(-rate * dt));
}

// Eye height in figure units: level with the headphone cups on PlayerFigure.
export const FIGURE_EYE_HEIGHT = 0.86;
export const LOOK_LIMIT = 1.25; // first-person pitch limit, radians up or down
export const DEFAULT_LOOK = -0.08; // a touch below the horizon
export const HOP_BOB = 0.55; // share of the hop height the eye follows
export const FIRST_PERSON_FOV = { landscape: 62, portrait: 72 };
export const VIEW_BLEND_SECONDS = 0.6;

export const clampLook = (look) => Math.min(LOOK_LIMIT, Math.max(-LOOK_LIMIT, look));

/**
 * First-person eye pose for a figure standing at `pos` (feet), as a position plus a
 * heading and pitch (camera rotation order YXZ: yaw about +Y, then pitch about +X).
 * The rig turns this into the camera transform. Kept separate from the rig so a future
 * WebXR mode can place its reference space at this pose and add the headset on top.
 */
export function eyePose({ pos, hopY = 0, scale = 1, yaw, look = 0, reducedMotion = false }) {
  const bob = reducedMotion ? 0 : hopY * HOP_BOB;
  return { x: pos.x, y: pos.y + FIGURE_EYE_HEIGHT * scale + bob, z: pos.z, yaw, pitch: clampLook(look) };
}

/** Eased 0..1 blend toward first person (1) or third person (0); instant under reduced motion. */
export function stepViewBlend(blend, wantFirst, dt, reducedMotion) {
  const target = wantFirst ? 1 : 0;
  if (reducedMotion) return target;
  const step = dt / VIEW_BLEND_SECONDS;
  return target > blend ? Math.min(target, blend + step) : Math.max(target, blend - step);
}

export const easeView = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * Farthest a corner of the camera's near plane reaches from the eye. While it stays under
 * the figure's collision radius, a first-person camera can never see through a wall.
 */
export function nearPlaneReach(fovDeg, aspect, near) {
  const h = Math.tan((fovDeg * Math.PI) / 360) * near;
  return Math.hypot(near, h, h * aspect);
}
