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
