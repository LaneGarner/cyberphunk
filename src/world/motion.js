import { resolveCircle } from "./collision.js";

// ---------- Smooth frame-rate-independent arrow/key turning ----------
// A quick tap gives a small, precise turn; holding ramps angular velocity smoothly over
// ~0.28 s up to maxRate, and releasing eases back down to zero with no snap.
export const TURN_TUNING = {
  rampSeconds: 0.28,
  releaseRate: 14,
  minRate: 0.55, // rad/s at initial tap
  maxRate: 2.35, // rad/s at full hold
};

export function createTurnState() {
  return { hold: 0, dir: 0, vel: 0 };
}

/**
 * Steps smooth turning for input direction `inDir` (-1 left, +1 right, 0 released).
 * Returns the yaw delta (radians) to apply this frame. Frame-rate independent.
 */
export function stepTurn(turn, inDir, dt, { reducedMotion = false } = {}) {
  const dir = Math.sign(inDir || 0);
  if (dir !== 0) {
    if (dir !== turn.dir) turn.hold = 0;
    turn.dir = dir;
    turn.hold = Math.min(TURN_TUNING.rampSeconds, turn.hold + dt);
    const t = turn.hold / TURN_TUNING.rampSeconds;
    // Smoothstep ease-in from gentle tap rate to full hold rate
    const ease = t * t * (3 - 2 * t);
    const targetVel = dir * (TURN_TUNING.minRate + (TURN_TUNING.maxRate - TURN_TUNING.minRate) * ease);
    turn.vel = reducedMotion ? targetVel : turn.vel + (targetVel - turn.vel) * (1 - Math.exp(-16 * dt));
  } else {
    turn.hold = 0;
    turn.dir = 0;
    turn.vel = reducedMotion ? 0 : turn.vel * Math.exp(-TURN_TUNING.releaseRate * dt);
    if (Math.abs(turn.vel) < 1e-4) turn.vel = 0;
  }
  return turn.vel * dt;
}

// Walk = walkSpeed, Shift = runSpeed, Cmd/Ctrl+Shift = runSpeed * ULTRA_MULTIPLIER.
export const ULTRA_MULTIPLIER = 2.25;

// Longest move per collision substep. Must stay under (wall thickness / 2 + radius) so a
// 0.4-thick wall can never be crossed in one substep, even at ultra speed.
export const MAX_SUBSTEP = 0.2;

export function keySpeedFraction(keys, walkFrac) {
  if (keys.has("ultra")) return ULTRA_MULTIPLIER;
  if (keys.has("run")) return 1;
  return walkFrac;
}

// ---------- Click / tap cadence -> walk speed (mouse and touch alike) ----------
// Intervals are in seconds. A single or slow click walks; quicker clicks ramp to a jog
// (the Shift speed) and very quick ones to ultra. Speed eases back as clicking slows.
export const TAP_SPEED = {
  windowSeconds: 1.2, // only taps this recent count
  maxTaps: 4, // the rolling window holds at most this many taps
  walkInterval: 0.6, // average gap at or above this walks
  jogInterval: 0.34, // ...this jogs
  ultraInterval: 0.18, // ...this or quicker is ultra
  riseRate: 9, // per second, easing up toward the target speed
  fallRate: 2.5, // per second, easing back down
};

export function createTapCadence() {
  return { taps: [], frac: null };
}

export function resetTapCadence(c) {
  c.taps.length = 0;
  c.frac = null;
}

function recentTaps(c, now) {
  while (c.taps.length && now - c.taps[0] > TAP_SPEED.windowSeconds) c.taps.shift();
  return c.taps;
}

export function recordTap(c, now) {
  const taps = recentTaps(c, now);
  taps.push(now);
  while (taps.length > TAP_SPEED.maxTaps) taps.shift();
}

const ramp = (from, to, t) => from + (to - from) * t * t * (3 - 2 * t);

/** Speed fraction (of runSpeed) the current tap rhythm asks for. */
export function tapTargetFraction(c, now, walkFrac) {
  const taps = recentTaps(c, now);
  if (taps.length < 2) return walkFrac;
  const mean = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
  // A pause since the last tap counts as a slower rhythm, so speed falls as clicking stops.
  const gap = Math.max(mean, now - taps[taps.length - 1]);
  const { walkInterval: w, jogInterval: j, ultraInterval: u } = TAP_SPEED;
  if (gap >= w) return walkFrac;
  if (gap >= j) return ramp(walkFrac, 1, (w - gap) / (w - j));
  if (gap > u) return ramp(1, ULTRA_MULTIPLIER, (j - gap) / (j - u));
  return ULTRA_MULTIPLIER;
}

/** Eased tap speed for this frame. Starts at walk; rises quickly, falls gently. */
export function stepTapSpeed(c, now, dt, walkFrac) {
  const target = tapTargetFraction(c, now, walkFrac);
  if (c.frac === null) c.frac = walkFrac;
  const rate = target > c.frac ? TAP_SPEED.riseRate : TAP_SPEED.fallRate;
  c.frac += (target - c.frac) * Math.min(1, dt * rate);
  return c.frac;
}

/** Click-to-walk speed: the tap rhythm, unless Shift (jog) or Cmd/Ctrl+Shift (ultra) force more. */
/** Smooth touch-joystick speed mapping: walk->run inside ring (mag <= 1), overdrive up to ultra/ride top speed beyond ring. */
export function stickSpeedForMagnitude(mag, walkFrac, { runSpeed = 12, ultraSpeed = 36, rideSpeeds = null } = {}) {
  if (mag <= 0.08) return 0;
  const walk = rideSpeeds ? rideSpeeds[0] : walkFrac * runSpeed;
  const run = rideSpeeds ? rideSpeeds[1] : runSpeed;
  const ultra = rideSpeeds ? rideSpeeds[2] : ultraSpeed;
  if (mag <= 1) {
    const u = Math.max(0, Math.min(1, (mag - 0.5) / 0.5));
    const s = u * u * (3 - 2 * u);
    return walk + (run - walk) * s;
  }
  const t = Math.max(0, Math.min(1, (mag - 1) / 2.2));
  const s = t * t * (3 - 2 * t);
  return run + (ultra - run) * s;
}

export function clickWalkFraction(tapFrac, keys, walkFrac) {
  return Math.max(tapFrac, keySpeedFraction(keys, walkFrac));
}

/**
 * Moves p by (sx, sz) in short substeps. Each substep runs the per-axis step-height
 * check, circle collision and the bounds clamp; ground.groundY follows the floor in
 * between so stairs taken at speed behave like stairs taken slowly.
 */
export function moveWithSubsteps(p, ground, sx, sz, { groundAt, colliders, radius, stepHeight, bounds, airborne = false, maxStep = MAX_SUBSTEP }) {
  if (!Number.isFinite(sx) || !Number.isFinite(sz) || !Number.isFinite(p.x) || !Number.isFinite(p.z)) {
    if (!Number.isFinite(p.x)) p.x = 0;
    if (!Number.isFinite(p.z)) p.z = 0;
    return;
  }
  const dist = Math.hypot(sx, sz);
  // Cap substeps so a huge or infinite step cannot freeze the frame.
  const n = Math.min(240, Math.max(1, Math.ceil(dist / maxStep)));
  const dx = sx / n;
  const dz = sz / n;
  for (let i = 0; i < n; i++) {
    if (airborne) {
      p.x += dx;
      p.z += dz;
    } else {
      // Allow stepping up by <= stepHeight, or stepping off a ledge (downward drop triggers fall).
      const gx = groundAt(p.x + dx, p.z);
      if (gx - ground.groundY <= stepHeight) p.x += dx;
      const gz = groundAt(p.x, p.z + dz);
      if (gz - ground.groundY <= stepHeight) p.z += dz;
    }
    resolveCircle(p, radius, colliders, stepHeight);
    // `bounds` is a radius, or a function that clamps p (and the body radius) inside a shape.
    if (typeof bounds === "function") {
      bounds(p, radius);
    } else {
      const r = Math.hypot(p.x, p.z);
      if (r > bounds) {
        p.x *= bounds / r;
        p.z *= bounds / r;
      }
    }
    if (i < n - 1) {
      const g = groundAt(p.x, p.z);
      if (Math.abs(g - ground.groundY) <= stepHeight + 0.05) ground.groundY = g;
    }
  }
}

// ---------- Multi-jump, float, hold-to-fly, fast-drop & landing grip (no fall damage) ----------
export const JUMP_VY = 7.6;
export const JUMP_GRAVITY = 13.5;
export const HOLD_TO_FLY_TAPS = 7;
export const APEX_VY_BAND = 2.6;
export const CRUISE_VY = 2.4;
export const CRUISE_SPEED_MULT = 1.65;
export const MAX_AIR_SPEED_MULT = 2.8;
export const FAST_DROP_GRAVITY_MULT = 2.6;
export const FAST_DROP_MAX_VY = -24;

export function createJump() {
  return {
    air: false,
    vy: 0,
    carryX: 0,
    carryZ: 0,
    boosts: 0,
    tapTimes: [],
    tapRate: 0,
    airSpeedMult: 1,
    holdFlying: false,
    fastDropping: false,
    thrusterLevel: 0,
    landingGripTimer: 0,
    rideHop: false,
  };
}

export function triggerJump(jump, vx = 0, vz = 0, { vy = JUMP_VY, now = null } = {}) {
  const t = typeof now === "number" ? now : (typeof performance !== "undefined" ? performance.now() / 1000 : 0);
  if (!Array.isArray(jump.tapTimes)) jump.tapTimes = [];
  jump.tapTimes.push(t);
  const cutoff = t - 1.5;
  while (jump.tapTimes.length > 0 && jump.tapTimes[0] < cutoff) jump.tapTimes.shift();
  const span = jump.tapTimes.length >= 2 ? Math.max(0.25, t - jump.tapTimes[0]) : 1.0;
  const tapRate = jump.tapTimes.length >= 2 ? (jump.tapTimes.length - 1) / span : 0;
  jump.tapRate = tapRate;

  const rateBoost = Math.max(0, Math.min(0.55, (tapRate - 1.5) * 0.14));
  const boostVy = vy * (1 + rateBoost);
  jump.vy = jump.air ? Math.max(jump.vy, 0) * 0.45 + boostVy : vy;
  jump.air = true;
  jump.carryX = vx;
  jump.carryZ = vz;
  jump.boosts += 1;
  jump.airSpeedMult = 1 + Math.max(0, Math.min(MAX_AIR_SPEED_MULT - 1, (tapRate - 1.2) * 0.36));
  jump.thrusterLevel = Math.min(1, 0.48 + tapRate * 0.11);
  jump.landingGripTimer = 0;
  return jump.vy;
}

export function applyLandingGrip(vx, vz, dt, { hasMoveInput = false, groundSpeed = 5.5 } = {}) {
  const speed = Math.hypot(vx, vz);
  if (speed < 1e-4) return { vx: 0, vz: 0 };
  if (!hasMoveInput) {
    const damp = Math.exp(-26 * dt);
    const nx = vx * damp;
    const nz = vz * damp;
    return Math.hypot(nx, nz) < 0.08 ? { vx: 0, vz: 0 } : { vx: nx, vz: nz };
  }
  if (speed <= groundSpeed) return { vx, vz };
  const excess = speed - groundSpeed;
  const nextSpeed = groundSpeed + excess * Math.exp(-16 * dt);
  const scale = nextSpeed / speed;
  return { vx: vx * scale, vz: vz * scale };
}

export function stepJump(jump, y, floorY, dt, { gravity = JUMP_GRAVITY, holdJump = false, fastDrop = false } = {}) {
  if (jump.landingGripTimer > 0) jump.landingGripTimer = Math.max(0, jump.landingGripTimer - dt);
  if (!jump.air) {
    jump.holdFlying = false;
    jump.fastDropping = false;
    jump.thrusterLevel = 0;
    if (floorY < y - 0.35) {
      jump.air = true;
      jump.vy = 0;
    } else {
      return { y: floorY, landed: false, impactSpeed: 0 };
    }
  }

  const holdFlying = Boolean(holdJump && jump.boosts >= HOLD_TO_FLY_TAPS && !fastDrop && !jump.rideHop);
  const fastDropping = Boolean(fastDrop);
  jump.holdFlying = holdFlying;
  jump.fastDropping = fastDropping;

  if (holdFlying) {
    jump.vy += (CRUISE_VY - jump.vy) * Math.min(1, dt * 6);
    jump.airSpeedMult = Math.max(jump.airSpeedMult || 1, CRUISE_SPEED_MULT);
    jump.thrusterLevel = Math.max(jump.thrusterLevel || 0, 0.72);
  } else if (fastDropping) {
    jump.vy = Math.max(FAST_DROP_MAX_VY, jump.vy - gravity * FAST_DROP_GRAVITY_MULT * dt);
    jump.thrusterLevel = Math.max(0, (jump.thrusterLevel || 0) - dt * 5);
  } else {
    const gScale = Math.abs(jump.vy) < APEX_VY_BAND ? 0.52 : jump.vy < 0 ? 0.78 : 1.0;
    jump.vy -= gravity * gScale * dt;
    jump.airSpeedMult = 1 + ((jump.airSpeedMult || 1) - 1) * Math.exp(-1.1 * dt);
    jump.thrusterLevel = Math.max(0, (jump.thrusterLevel || 0) - dt * 1.4);
  }

  const nextY = y + jump.vy * dt;
  if (jump.vy <= 0 && nextY <= floorY) {
    const impactSpeed = Math.abs(jump.vy);
    jump.air = false;
    jump.vy = 0;
    jump.boosts = 0;
    jump.tapTimes = [];
    jump.tapRate = 0;
    jump.airSpeedMult = 1;
    jump.holdFlying = false;
    jump.fastDropping = false;
    jump.thrusterLevel = 0;
    jump.rideHop = false;
    jump.landingGripTimer = 0.28;
    return { y: floorY, landed: true, impactSpeed };
  }
  return { y: nextY, landed: false, impactSpeed: 0 };
}

// ---------- Flight: gliding momentum, banked turns and a steady cruise ----------
// While airborne the walk / run / ultra tiers and instant turns give way to flight handling:
// speed eases toward a steady cruise (boost on the run key), the heading swings toward the
// wanted direction at an air-tuned rate (wide banked turns), and with no input the figure
// glides on, slowing only gently. The camera trails a little further back.
export const FLIGHT = {
  cruiseSpeed: 17,
  boostSpeed: 30,
  accel: 1.7, // 1/s toward the target speed
  glideDrag: 0.32, // 1/s speed loss with no input
  turnRate: 1.45, // rad/s at full bank (ground turning snaps instantly)
  turnGain: 2.4, // heading error -> turn rate
  turnAccel: 4.5, // 1/s toward the wanted turn rate
  bankMax: 0.42, // rad of roll at full turn rate
  cameraPull: 1.22, // camera distance multiplier while flying
};

const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createFlight(vx = 0, vz = 0) {
  const speed = Math.hypot(vx, vz);
  return { heading: speed > 1e-3 ? Math.atan2(vx, vz) : 0, speed, turnVel: 0, bank: 0, vx, vz };
}

/**
 * One flight step. `dirX, dirZ` is the wanted travel direction (any length, 0 = no input),
 * `throttle` 0..1, `boost` the run key. Returns { vx, vz } and updates heading, speed and bank.
 */
export function stepFlight(f, { dirX = 0, dirZ = 0, throttle = 0, boost = false, dt, reducedMotion = false }) {
  const steering = throttle > 0.05 && Math.hypot(dirX, dirZ) > 1e-4;
  if (steering && f.speed < 0.5) f.heading = Math.atan2(dirX, dirZ);
  let wantTurn = 0;
  if (steering) {
    const err = wrapPi(Math.atan2(dirX, dirZ) - f.heading);
    wantTurn = Math.max(-FLIGHT.turnRate, Math.min(FLIGHT.turnRate, err * FLIGHT.turnGain));
  }
  f.turnVel = reducedMotion ? wantTurn : f.turnVel + (wantTurn - f.turnVel) * (1 - Math.exp(-FLIGHT.turnAccel * dt));
  f.heading = wrapPi(f.heading + f.turnVel * dt);
  if (steering) {
    const target = (boost ? FLIGHT.boostSpeed : FLIGHT.cruiseSpeed) * Math.min(1, throttle);
    f.speed += (target - f.speed) * (1 - Math.exp(-FLIGHT.accel * dt));
  } else {
    f.speed *= Math.exp(-FLIGHT.glideDrag * dt);
    if (f.speed < 0.05) f.speed = 0;
  }
  const bankTarget = -(f.turnVel / FLIGHT.turnRate) * FLIGHT.bankMax;
  f.bank = reducedMotion ? 0 : f.bank + (bankTarget - f.bank) * (1 - Math.exp(-6 * dt));
  f.vx = Math.sin(f.heading) * f.speed;
  f.vz = Math.cos(f.heading) * f.speed;
  return { vx: f.vx, vz: f.vz };
}

/** Camera distance multiplier easing toward the flight pull while airborne. */
export function stepFlightCamera(pull, flying, dt, reducedMotion = false) {
  const target = flying ? FLIGHT.cameraPull : 1;
  return reducedMotion ? target : pull + (target - pull) * (1 - Math.exp(-2.5 * dt));
}

// ---------- Hop: a small visual arc above the ground position ----------
export const HOP_HEIGHT = 0.55; // in figure scale units
export const HOP_SECONDS = 0.42; // takeoff to landing

export function hopPhysics(scale) {
  const h = HOP_HEIGHT * scale;
  return { speed: (4 * h) / HOP_SECONDS, gravity: (8 * h) / (HOP_SECONDS * HOP_SECONDS) };
}

export function createHop() {
  return { air: false, y: 0, vy: 0, carryX: 0, carryZ: 0, squash: 0, squashV: 0 };
}

export function startHop(hop, speed, vx, vz) {
  if (hop.air) return false;
  hop.air = true;
  hop.y = 0;
  hop.vy = speed;
  hop.carryX = vx;
  hop.carryZ = vz;
  return true;
}

// Returns true on the frame the figure lands.
export function stepHop(hop, dt, gravity) {
  if (!hop.air) return false;
  hop.vy -= gravity * dt;
  hop.y += hop.vy * dt;
  if (hop.y > 0) return false;
  hop.air = false;
  hop.y = 0;
  hop.vy = 0;
  return true;
}

// Squash & stretch: stretch with vertical speed in the air, a springy squash on landing.
export function stepSquash(hop, dt, speed, landed) {
  const target = hop.air ? 0.08 * Math.min(1, Math.abs(hop.vy) / speed) : 0;
  if (landed) hop.squashV -= 3.4;
  hop.squashV += (-420 * (hop.squash - target) - 22 * hop.squashV) * dt;
  hop.squash += hop.squashV * dt;
  if (!hop.air && Math.abs(hop.squash) < 1e-4 && Math.abs(hop.squashV) < 1e-3) {
    hop.squash = 0;
    hop.squashV = 0;
  }
  hop.squash = Math.max(-0.2, Math.min(0.14, hop.squash));
  return hop.squash;
}

// ---------- Wheel / trackpad / pinch zoom ----------
export const ZOOM = {
  trackpadPerPixel: 0.006, // log-distance per pixel of two-finger scroll (a ~300-400 px swipe crosses most of the range)
  pinchPerPixel: 0.015, // ctrlKey wheel (macOS pinch)
  mouseStep: 0.15, // log-distance per discrete wheel notch (~16%); also one zoom-button tap
  holdRate: 1.4, // log-distance per second while a zoom key or button is held
  maxStepsPerEvent: 3,
  maxLogPerEvent: 0.6,
  gestureGapMs: 140, // wheel events closer than this belong to one gesture
};

const looksLikeNotch = (deltaY, deltaX = 0) => Number.isInteger(deltaY) && Math.abs(deltaY) >= 50 && !deltaX;

/**
 * Tells mouse-wheel notches from trackpad scrolls by gesture history, not by single events:
 * a trackpad gesture ramps up from small deltas and can later emit large whole-pixel ones,
 * which must not turn into notches. A gesture that starts with a notch-like delta is a
 * wheel until any smooth delta shows up in it. Returns "wheel" | "trackpad" | "pinch".
 */
export function createWheelSource() {
  let lastAt = -Infinity;
  let kind = "trackpad";
  return ({ deltaY = 0, deltaX = 0, deltaMode = 0, ctrlKey = false }, now) => {
    if (ctrlKey) return "pinch";
    const fresh = now - lastAt > ZOOM.gestureGapMs;
    lastAt = now;
    if (deltaMode === 1 || deltaMode === 2) kind = "wheel";
    else if (fresh) kind = looksLikeNotch(deltaY, deltaX) ? "wheel" : "trackpad";
    else if (kind === "wheel" && !looksLikeNotch(deltaY, deltaX)) kind = "trackpad";
    return kind;
  };
}

/**
 * Wheel event -> change in log(distance). Positive zooms out. Discrete mouse wheels
 * move a fixed step per notch; trackpad scrolls and pinches scale with the delta, so
 * each gesture is a percentage of the current distance. `source` comes from
 * createWheelSource; without it a single event is judged on its own.
 */
export function wheelZoomLog({ deltaY = 0, deltaX = 0, deltaMode = 0, ctrlKey = false }, source) {
  if (!deltaY || !Number.isFinite(deltaY)) return 0;
  const kind = source ?? (ctrlKey ? "pinch" : deltaMode !== 0 || looksLikeNotch(deltaY, deltaX) ? "wheel" : "trackpad");
  const sign = Math.sign(deltaY);
  let log;
  if (kind === "pinch") {
    log = deltaY * ZOOM.pinchPerPixel;
  } else if (kind === "wheel") {
    const notches = deltaMode === 1 ? Math.abs(deltaY) / 3 : deltaMode === 2 ? Math.abs(deltaY) : Math.abs(deltaY) / 100;
    log = sign * Math.min(Math.max(notches, deltaMode === 0 ? 0.5 : 1), ZOOM.maxStepsPerEvent) * ZOOM.mouseStep;
  } else {
    log = deltaY * ZOOM.trackpadPerPixel;
  }
  return Math.max(-ZOOM.maxLogPerEvent, Math.min(ZOOM.maxLogPerEvent, log));
}
