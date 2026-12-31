// Launch intro: the 2022 star field, then one eased flight from the stars down to the
// rig's starting view. Pure state + path math; IntroSky renders it and the rig follows it.

export const FLIGHT_SECONDS = 3.6;
export const REDUCED_FADE_SECONDS = 0.45;
// A single slow frame (e.g. first-use shader compiles) may advance the flight at most this much;
// ordinary low frame rates still run on real elapsed time.
export const MAX_FRAME_SECONDS = 0.25;

export const FLIGHT_START = { dist: 420, pitch: 1.45, yawSweep: 0.9, gazeLift: 0.15 };
export const STAR_DOLLY = 150;

export const intro = {
  phase: "done", // "pre" (stars + Launch button) | "flight" | "done"
  elapsed: 0,
  duration: FLIGHT_SECONDS,
  reduced: false,
  gaze: null, // camera orientation at the start of the flight (set by the rig)
  onDone: null,
};

export function resetIntro(phase) {
  intro.phase = phase;
  intro.elapsed = 0;
  intro.duration = FLIGHT_SECONDS;
  intro.reduced = false;
  intro.gaze = null;
  intro.onDone = null;
}

export function beginFlight({ reduced = false, onDone } = {}) {
  if (intro.phase !== "pre") return false;
  intro.phase = "flight";
  intro.elapsed = 0;
  intro.reduced = reduced;
  intro.duration = reduced ? REDUCED_FADE_SECONDS : FLIGHT_SECONDS;
  intro.onDone = onDone ?? null;
  return true;
}

export function advanceIntro(delta) {
  if (intro.phase !== "flight") return;
  intro.elapsed = Math.min(intro.duration, intro.elapsed + Math.min(Math.max(delta, 0), MAX_FRAME_SECONDS));
}

export function introProgress() {
  if (intro.phase === "pre") return 0;
  if (intro.phase === "done") return 1;
  return Math.min(1, intro.elapsed / intro.duration);
}

// Called after the frame is drawn: the landing frame is drawn at exactly t = 1 first.
let introDoneListener = null;
export function onIntroDone(callback) {
  introDoneListener = callback;
}

export function skipIntro() {
  if (intro.phase !== "flight") return false;
  intro.elapsed = intro.duration;
  return finishIntro();
}

export function finishIntro() {
  if (intro.phase !== "flight" || intro.elapsed < intro.duration) return false;
  intro.phase = "done";
  const done = intro.onDone;
  intro.onDone = null;
  done?.();
  introDoneListener?.();
  return true;
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeInCubic = (x) => x * x * x;
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * Orbit parameters around the figure at flight progress t, ending exactly on `final`.
 * Distance shrinks first (log-space, high overhead so the view stays above the roofs),
 * then the pitch settles into the final view. `look` blends the gaze from the horizon
 * (stars) to the figure.
 */
export function flightCamera(t, final, reduced = false) {
  if (reduced || t >= 1) return { dist: final.dist, pitch: final.pitch, yaw: final.yaw, look: 1, startYaw: final.yaw };
  // Fresh Launch (street follow pitch < 0.35): dive to a close front view of Dude's face, then swing smoothly behind him.
  // Deep-link ?place= spawns keep a direct overhead fly-in so the orbit never clips adjacent storefront walls.
  const frontOrbit = final.frontOrbit ?? (Math.abs(final.yaw) < 0.001 && final.pitch < 0.25);
  if (!frontOrbit) {
    const travel = easeInOutCubic(clamp01(t / 0.85));
    const settle = easeInOutCubic(clamp01((t - 0.4) / 0.6));
    const startYaw = final.yaw + FLIGHT_START.yawSweep;
    return {
      dist: Math.exp(Math.log(FLIGHT_START.dist) * (1 - travel) + Math.log(final.dist) * travel),
      pitch: FLIGHT_START.pitch + (final.pitch - FLIGHT_START.pitch) * settle,
      yaw: final.yaw + FLIGHT_START.yawSweep * (1 - easeInOutCubic(clamp01(t))),
      look: easeInOutCubic(clamp01(t / 0.5)),
      startYaw,
    };
  }
  const closeDist = Math.min(3.2, final.dist * 0.45);
  const closePitch = Math.max(0.12, final.pitch);
  const frontYaw = final.yaw + Math.PI;
  const startYaw = final.yaw + FLIGHT_START.yawSweep;
  const split = 0.72;
  if (t <= split) {
    const u = clamp01(t / split);
    const travel = easeInOutCubic(u);
    const drop = easeInOutCubic(clamp01((u - 0.68) / 0.32));
    const yawBlend = easeInOutCubic(clamp01((u - 0.45) / 0.55));
    return {
      dist: Math.exp(Math.log(FLIGHT_START.dist) * (1 - travel) + Math.log(closeDist) * travel),
      pitch: FLIGHT_START.pitch + (closePitch - FLIGHT_START.pitch) * drop,
      yaw: startYaw + (frontYaw - startYaw) * yawBlend,
      look: easeInOutCubic(clamp01(u / 0.5)),
      startYaw,
    };
  }
  const v = easeInOutCubic(clamp01((t - split) / (1 - split)));
  return {
    dist: closeDist + (final.dist - closeDist) * v,
    pitch: closePitch + (final.pitch - closePitch) * v,
    yaw: frontYaw - Math.PI * v,
    look: 1,
    startYaw,
  };
}

// Overlay opacities: the #272727 veil over the world and the original star field.
export function flightOverlay(t, reduced = false) {
  if (t >= 1) return { veil: 0, stars: 0, dolly: 0 };
  if (reduced) return { veil: 1 - smoothstep(0, 1, t), stars: 1 - smoothstep(0, 0.7, t), dolly: 0 };
  return {
    veil: 1 - smoothstep(0.08, 0.42, t),
    stars: 1 - smoothstep(0.12, 0.5, t),
    dolly: STAR_DOLLY * easeInCubic(clamp01(t / 0.5)),
  };
}

/**
 * The original drei 1.5.7 <Stars /> distribution: r starts at radius + depth and
 * shrinks cumulatively by (depth / count) * random() per star; grey HSL colours;
 * sizes (0.5 + 0.5 * random) * factor. Random call order matches the original.
 */
export function originalStarData({ radius = 100, depth = 50, count = 5000, saturation = 0, factor = 4 } = {}, random = Math.random) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  for (let i = 0; i < count; i++) sizes[i] = (0.5 + 0.5 * random()) * factor;
  let r = radius + depth;
  const increment = depth / count;
  for (let i = 0; i < count; i++) {
    r -= increment * random();
    // Vector3.setFromSpherical(new Spherical(r, acos(1 - 2u), 2πv))
    const phi = Math.acos(1 - random() * 2);
    const theta = random() * 2 * Math.PI;
    const s = Math.sin(phi) * r;
    positions[i * 3] = s * Math.sin(theta);
    positions[i * 3 + 1] = Math.cos(phi) * r;
    positions[i * 3 + 2] = s * Math.cos(theta);
    const [cr, cg, cb] = hslToRgb(i / count, saturation, 0.9);
    colors[i * 3] = cr;
    colors[i * 3 + 1] = cg;
    colors[i * 3 + 2] = cb;
  }
  return { positions, colors, sizes };
}

// three.js Color.setHSL without colour management (three 0.122 wrote these values raw).
function hslToRgb(h, s, l) {
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * 6 * (2 / 3 - t);
    return p;
  };
  h = ((h % 1) + 1) % 1;
  s = clamp01(s);
  l = clamp01(l);
  if (s === 0) return [l, l, l];
  const p = l <= 0.5 ? l * (1 + s) : l + s - l * s;
  const q = 2 * l - p;
  return [hue2rgb(q, p, h + 1 / 3), hue2rgb(q, p, h), hue2rgb(q, p, h - 1 / 3)];
}
