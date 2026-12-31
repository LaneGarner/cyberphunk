import * as THREE from "three";
import { COURT } from "./cityLayout.js";

/** Holding or shooting the ball stops once Dude is this far outside the court surface. */
export const COURT_LEAVE_MARGIN = 3;

/** True when (x, z) has left the half court (its painted pad plus a small margin). */
export function awayFromCourt(x, z, margin = COURT_LEAVE_MARGIN) {
  const s = COURT.surface;
  return x < s.minX - margin || x > s.maxX + margin || z < s.minZ - margin || z > s.maxZ + margin;
}

// Basketball shooting side game on the east-park half court.
// Walk into the ball to pick it up; hold E (or the touch shoot button) to charge and release to shoot.
// No score UI — just rim/backboard/ground physics, net swish glow, and court respawn.

export const BALL_RADIUS = 0.19;
export const BALL_GRAVITY = -14.5;
export const SWEET_CHARGE = 0.62;
export const CHARGE_RATE = 0.92;
export const PICKUP_DIST = 1.35;

/** Computes initial velocity [vx, vy, vz] for a shot from (x, y, z) with charge 0..1. */
export function computeShotVelocity(x, y, z, charge) {
  const rim = COURT.rim;
  const dx = rim.x - x;
  const dz = rim.z - z;
  const horiz = Math.max(0.5, Math.hypot(dx, dz));
  const t = Math.max(0.55, Math.min(1.25, 0.48 + horiz * 0.068));
  const idealVx = dx / t;
  const idealVz = dz / t;
  const idealVy = (rim.y + 0.12 - y - 0.5 * BALL_GRAVITY * t * t) / t;

  const err = charge - SWEET_CHARGE;
  const scale = 1 + err * 0.72;
  return {
    vx: idealVx * scale,
    vy: idealVy * (0.94 + 0.18 * charge),
    vz: idealVz * scale,
  };
}

export function createBasketballGame() {
  const center = COURT.center;
  const ball = {
    x: center[0],
    y: BALL_RADIUS,
    z: center[1],
    vx: 0,
    vy: 0,
    vz: 0,
  };
  let mode = "loose";
  let charging = false;
  let charge = 0;
  let pickupCooldown = 0;
  let swishTimer = 0;
  let madeThisShot = false;
  let lastShotResult = null;
  let idleTimer = 0;

  function respawn() {
    ball.x = center[0];
    ball.y = BALL_RADIUS;
    ball.z = center[1];
    ball.vx = ball.vy = ball.vz = 0;
    mode = "loose";
    charging = false;
    charge = 0;
    pickupCooldown = 0.25;
    idleTimer = 0;
  }

  return {
    ball,
    get mode() { return mode; },
    get held() { return mode === "held"; },
    get charging() { return charging; },
    get charge() { return charge; },
    get swishGlow() { return swishTimer > 0 ? Math.min(1, swishTimer / 0.8) : 0; },
    get lastShotResult() { return lastShotResult; },

    respawn,

    /** Leaving the court with the ball (held or charging) puts it back on the court. */
    leaveCourtIfAway(x, z) {
      if (mode !== "held" || !awayFromCourt(x, z)) return false;
      respawn();
      return true;
    },

    startCharge() {
      if (mode !== "held") return false;
      charging = true;
      charge = 0.08;
      return true;
    },

    releaseShot(playerX, playerY, playerZ, playerFacing = 0) {
      if (mode !== "held") return false;
      const sx = playerX + Math.sin(playerFacing) * 0.5;
      const sy = playerY + 1.55;
      const sz = playerZ + Math.cos(playerFacing) * 0.5;
      const vel = computeShotVelocity(sx, sy, sz, charge);
      ball.x = sx;
      ball.y = sy;
      ball.z = sz;
      ball.vx = vel.vx;
      ball.vy = vel.vy;
      ball.vz = vel.vz;
      mode = "flight";
      charging = false;
      charge = 0;
      pickupCooldown = 0.45;
      madeThisShot = false;
      lastShotResult = null;
      idleTimer = 0;
      return true;
    },

    step(dt, player) {
      if (pickupCooldown > 0) pickupCooldown = Math.max(0, pickupCooldown - dt);
      if (swishTimer > 0) swishTimer = Math.max(0, swishTimer - dt);

      if (mode === "held") {
        if (charging) charge = Math.min(1, charge + CHARGE_RATE * dt);
        const f = player.facing ?? 0;
        ball.x = player.x + Math.sin(f) * 0.58;
        ball.y = player.y + 1.12;
        ball.z = player.z + Math.cos(f) * 0.58;
        return;
      }

      if (pickupCooldown <= 0 && ball.y < 1.35) {
        const d = Math.hypot(player.x - ball.x, player.z - ball.z);
        if (d <= PICKUP_DIST) {
          mode = "held";
          charging = false;
          charge = 0;
          ball.vx = ball.vy = ball.vz = 0;
          return;
        }
      }

      const sub = 4;
      const h = dt / sub;
      const rim = COURT.rim;
      const bb = COURT.backboard;
      const surf = COURT.surface;

      for (let i = 0; i < sub; i++) {
        const prevY = ball.y;
        ball.vy += BALL_GRAVITY * h;
        ball.x += ball.vx * h;
        ball.y += ball.vy * h;
        ball.z += ball.vz * h;

        if (
          ball.x + BALL_RADIUS >= bb.x &&
          ball.x - BALL_RADIUS <= bb.x + 0.16 &&
          ball.y >= bb.minY - BALL_RADIUS &&
          ball.y <= bb.maxY + BALL_RADIUS &&
          ball.z >= bb.minZ - BALL_RADIUS &&
          ball.z <= bb.maxZ + BALL_RADIUS &&
          ball.vx > 0
        ) {
          ball.x = bb.x - BALL_RADIUS;
          ball.vx = -Math.abs(ball.vx) * 0.68;
          ball.vy *= 0.88;
        }

        const rdx = ball.x - rim.x;
        const rdz = ball.z - rim.z;
        const rDist = Math.hypot(rdx, rdz);
        if (!madeThisShot && prevY >= rim.y && ball.y < rim.y && ball.vy < 0 && rDist <= rim.radius + 0.08) {
          madeThisShot = true;
          lastShotResult = "made";
          swishTimer = 0.85;
          ball.vx *= 0.25;
          ball.vz *= 0.25;
          ball.vy *= 0.65;
        } else if (Math.abs(ball.y - rim.y) < BALL_RADIUS + 0.04 && Math.abs(rDist - rim.radius) < BALL_RADIUS * 0.85 && rDist > 1e-4) {
          const nx = rdx / rDist;
          const nz = rdz / rDist;
          const vn = ball.vx * nx + ball.vz * nz;
          if (vn < 0) {
            ball.vx -= 1.6 * vn * nx;
            ball.vz -= 1.6 * vn * nz;
            ball.vy = Math.abs(ball.vy) * 0.45 + 1.4;
          }
        }

        if (ball.y <= BALL_RADIUS) {
          ball.y = BALL_RADIUS;
          if (Math.abs(ball.vy) > 0.6) {
            ball.vy = -ball.vy * 0.68;
          } else {
            ball.vy = 0;
          }
          ball.vx *= Math.max(0, 1 - 1.6 * h);
          ball.vz *= Math.max(0, 1 - 1.6 * h);
          if (mode === "flight") {
            if (!madeThisShot) lastShotResult = "missed";
            mode = "loose";
          }
        }
      }

      const outOfBounds =
        ball.x < surf.minX - 2.5 || ball.x > surf.maxX + 2.5 ||
        ball.z < surf.minZ - 2.5 || ball.z > surf.maxZ + 2.5;
      const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
      if (speed < 0.25 && Math.hypot(ball.x - center[0], ball.z - center[1]) > 1.0) {
        idleTimer += dt;
      } else {
        idleTimer = 0;
      }
      if (outOfBounds || idleTimer > 6) {
        respawn();
      }
    },
  };
}

/** Builds the basketball mesh and subtle rim swish-glow ring. */
export function buildBasketballVisuals() {
  const grp = new THREE.Group();
  grp.name = "basketball-game";

  const ballMat = new THREE.MeshStandardMaterial({ color: "#d96828", roughness: 0.72 });
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 16, 12), ballMat);
  ballMesh.castShadow = true;
  ballMesh.position.set(COURT.center[0], BALL_RADIUS, COURT.center[1]);
  grp.add(ballMesh);

  const swishMat = new THREE.MeshStandardMaterial({
    color: "#ffe49e",
    emissive: "#ffc857",
    emissiveIntensity: 0,
    transparent: true,
    opacity: 0,
    roughness: 0.3,
  });
  const swishRing = new THREE.Mesh(new THREE.TorusGeometry(COURT.rim.radius + 0.04, 0.035, 8, 24), swishMat);
  swishRing.rotation.x = Math.PI / 2;
  swishRing.position.set(COURT.rim.x, COURT.rim.y, COURT.rim.z);
  grp.add(swishRing);

  return { group: grp, ballMesh, swishMat };
}

