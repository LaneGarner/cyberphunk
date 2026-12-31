// Carry a grounded figure with a platform. delta is the platform rotation around +Y
// (Three.js convention); dx and dz are its linear movement during the same frame.
export function platformDt(rawDelta) {
  return Number.isFinite(rawDelta) ? Math.min(Math.max(rawDelta, 0), 0.05) : 0;
}

export function carryOnPlatform(state, platform, delta, { rotateCamera = false, dx = 0, dz = 0 } = {}) {
  if (!state || state.shot || state.jump?.air || state.inWater) return false;
  if (!Number.isFinite(delta) || !Number.isFinite(dx) || !Number.isFinite(dz)) return false;
  const p = state.pos;
  const x = p.x - platform.x;
  const z = p.z - platform.z;
  if (!(Math.hypot(x, z) <= platform.radius)) return false;
  if (!(Math.abs(p.y - platform.y) <= (platform.tolerance ?? 0.2))) return false;
  if (delta === 0 && dx === 0 && dz === 0) return false;

  const c = Math.cos(delta);
  const s = Math.sin(delta);
  p.x = platform.x + x * c + z * s + dx;
  p.z = platform.z - x * s + z * c + dz;
  state.facing += delta;
  if (rotateCamera) {
    state.yaw += delta;
    state.tYaw += delta;
  }
  return true;
}

export function carryTarget(target, platform, delta) {
  if (!target || !delta) return;
  const x = target.x - platform.x;
  const z = target.z - platform.z;
  if (Math.hypot(x, z) > platform.radius) return;
  const c = Math.cos(delta);
  const s = Math.sin(delta);
  target.x = platform.x + x * c + z * s;
  target.z = platform.z - x * s + z * c;
}

/**
 * Velocity { vx, vz } of the platform surface under `pos` while it turns at `omega` rad/s
 * around +Y (the rotation carryOnPlatform applies per second). A jump off the record keeps it.
 */
export function platformVelocity(pos, platform, omega) {
  if (!Number.isFinite(omega) || omega === 0) return { vx: 0, vz: 0 };
  const x = pos.x - platform.x;
  const z = pos.z - platform.z;
  if (!(Math.hypot(x, z) <= platform.radius)) return { vx: 0, vz: 0 };
  return { vx: omega * z, vz: -omega * x };
}

/**
 * Keeps a figure (feet at pos.y, body radius `radius`, height `height`) out of a capsule
 * obstacle such as the tonearm: overlapping figures are pushed out sideways along the
 * shortest way. Figures whose feet clear the arm's top pass over it. Returns true on a push.
 */
export function pushOutOfCapsule(pos, cap, radius = 0.45, height = 1.45) {
  const ex = cap.bx - cap.ax;
  const ez = cap.bz - cap.az;
  const len2 = ex * ex + ez * ez;
  let t = len2 > 0 ? ((pos.x - cap.ax) * ex + (pos.z - cap.az) * ez) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  if (pos.y >= cap.topAt(t) || pos.y + height <= cap.bottomAt(t)) return false;
  const cx = cap.ax + ex * t;
  const cz = cap.az + ez * t;
  let dx = pos.x - cx;
  let dz = pos.z - cz;
  const min = radius + cap.radius;
  const d = Math.hypot(dx, dz);
  if (d >= min) return false;
  if (d < 1e-6) {
    // Dead centre: leave to the arm's right-hand side.
    const el = Math.sqrt(len2) || 1;
    dx = ez / el;
    dz = -ex / el;
  } else {
    dx /= d;
    dz /= d;
  }
  pos.x = cx + dx * min;
  pos.z = cz + dz * min;
  return true;
}
