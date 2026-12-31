import * as THREE from "three";
import { createWaterMaterial } from "./waterShader.js";
import { sharedWaterUniforms } from "./waterway.js";

// Rooftop pool: an open-air pool deck upstairs on the gym's roof (my space, top row). It is
// not a building of its own: the gym below carries it, and an elevator pad just inside the
// gym rides up to the deck. Laid out in its original frame (105..125, 55..75) and moved
// onto the gym roof by POOL_SHIFT, so every export here is in world coordinates.

export const POOL_SHIFT = [-39, -190];
const [SX, SZ] = POOL_SHIFT;
const shift = (b) => ({ ...b, minX: b.minX + SX, maxX: b.maxX + SX, minZ: b.minZ + SZ, maxZ: b.maxZ + SZ });
/** Gym roof height (y); the pool deck sits just on top of it. */
export const GYM_ROOF_Y = 7;
export const POOL_SITE = shift({ minX: 105, maxX: 125, minZ: 55, maxZ: 75 });
export const POOL_ROOF_Y = GYM_ROOF_Y + 0.85;

export const POOL_WATER = shift({ minX: 109.2, maxX: 120.8, minZ: 58.6, maxZ: 66.2 });
export const POOL_SPAWN = [115 + SX, 69.2 + SZ];
export const POOL_ENTRANCE = [103.2 + SX, 65 + SZ];

// Elevator trigger zones (pad inside the gym & roof kiosk).
export const GROUND_ELEVATOR_ZONE = shift({ minX: 106.8, maxX: 108.8, minZ: 63.4, maxZ: 66.6 });
export const ROOF_ELEVATOR_ZONE = shift({ minX: 113.6, maxX: 116.4, minZ: 72.4, maxZ: 74.2 });

export const ELEVATOR_FADE_HALF = 0.22;
export const ELEVATOR_COOLDOWN = 1.2;

const aabb = (minX, maxX, minZ, maxZ, height, minY = 0) =>
  minY ? { minX, maxX, minZ, maxZ, height, minY } : { minX, maxX, minZ, maxZ, height };

function inRect(r, x, z) {
  return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
}

/**
 * Ground height for rooftop-pool: returns POOL_ROOF_Y when on the roof (or spawning via
 * deep link / map jump where fromY === Infinity), and 0 in the ground-floor lobby.
 */
export function rooftopPoolGround(x, z, fromY = Infinity) {
  if (!inRect(POOL_SITE, x, z)) return null;
  if (fromY >= POOL_ROOF_Y - 4) return POOL_ROOF_Y;
  return 0;
}

/**
 * Roof-level colliders (glass safety rails, loungers) tagged with minY so they never block
 * the gym below.
 */
export const ROOFTOP_POOL_COLLIDERS = [
  // Roof-level glass safety railings (keep the player on the deck)
  aabb(105, 125, 55, 55.4, POOL_ROOF_Y + 1.4, POOL_ROOF_Y - 0.5),
  aabb(105, 125, 74.6, 75, POOL_ROOF_Y + 1.4, POOL_ROOF_Y - 0.5),
  aabb(105, 105.4, 55.4, 74.6, POOL_ROOF_Y + 1.4, POOL_ROOF_Y - 0.5),
  aabb(124.6, 125, 55.4, 74.6, POOL_ROOF_Y + 1.4, POOL_ROOF_Y - 0.5),
  // Phase 4: rooftop pool is enterable for swimming (glass safety rails still keep you on the deck)
  // Poolside loungers (west & east deck strips, flush against railings so no sliver)
  aabb(105.4, 107.0, 58.6, 65.8, POOL_ROOF_Y + 1.2, POOL_ROOF_Y - 0.5),
  aabb(123.0, 124.6, 58.6, 65.8, POOL_ROOF_Y + 1.2, POOL_ROOF_Y - 0.5),
].map(shift);

/**
 * Pure elevator state machine: triggers a smooth fade-out -> teleport -> fade-in ride
 * between the ground lobby and the rooftop pool deck, with a cooldown so the player
 * is never bounced immediately back.
 */
export function createElevatorController() {
  let state = "idle"; // "idle" | "fadeOut" | "fadeIn"
  let timer = 0;
  let cooldown = 0;
  let direction = null; // "up" | "down"
  let pendingDest = null;

  return {
    get state() { return state; },
    get cooldown() { return cooldown; },
    get fade() {
      if (state === "fadeOut") return Math.min(1, timer / ELEVATOR_FADE_HALF);
      if (state === "fadeIn") return Math.max(0, 1 - timer / ELEVATOR_FADE_HALF);
      return 0;
    },
    reset() {
      state = "idle";
      timer = 0;
      cooldown = 0;
      direction = null;
      pendingDest = null;
    },
    /**
     * Advance by dt seconds. Returns { teleport: [x, z, y], direction } on the exact
     * frame the fade reaches black, or null otherwise.
     */
    step(x, y, z, dt) {
      if (cooldown > 0) cooldown = Math.max(0, cooldown - dt);

      if (state === "fadeOut") {
        timer += dt;
        if (timer >= ELEVATOR_FADE_HALF) {
          const dest = pendingDest;
          const dir = direction;
          pendingDest = null;
          state = "fadeIn";
          timer = 0;
          cooldown = ELEVATOR_COOLDOWN;
          return { teleport: dest, direction: dir };
        }
        return null;
      }

      if (state === "fadeIn") {
        timer += dt;
        if (timer >= ELEVATOR_FADE_HALF) {
          state = "idle";
          timer = 0;
          direction = null;
        }
        return null;
      }

      if (cooldown > 0) return null;

      // Ground lobby -> roof
      if (y < 4 && inRect(GROUND_ELEVATOR_ZONE, x, z)) {
        state = "fadeOut";
        timer = 0;
        direction = "up";
        pendingDest = [POOL_SPAWN[0], POOL_SPAWN[1], POOL_ROOF_Y];
        return null;
      }

      // Roof kiosk -> street entrance outside the building
      if (y >= POOL_ROOF_Y - 2 && inRect(ROOF_ELEVATOR_ZONE, x, z)) {
        state = "fadeOut";
        timer = 0;
        direction = "down";
        pendingDest = [POOL_ENTRANCE[0], POOL_ENTRANCE[1], 0];
        return null;
      }

      return null;
    },
  };
}

/** Builds the lit pool deck on the gym roof and the elevator pad inside the gym. */
export function buildRooftopPool() {
  const outer = new THREE.Group();
  outer.name = "space-rooftop-pool";
  const grp = new THREE.Group();
  grp.position.set(SX, 0, SZ);
  outer.add(grp);

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const trim = std({ color: "#27242c", roughness: 0.55, metalness: 0.35 });
  const brass = std({ color: "#d4ae64", roughness: 0.28, metalness: 0.85 });
  const deckMat = std({ color: "#c9baa6", roughness: 0.78 });
  const copingMat = std({ color: "#ebe4d8", roughness: 0.52 });
  const poolBasin = std({ color: "#125c78", roughness: 0.35, emissive: "#1ba8c8", emissiveIntensity: 0.65 });
  const waterMat = createWaterMaterial("pool", sharedWaterUniforms);
  const glassRail = new THREE.MeshStandardMaterial({
    color: "#b8dce8",
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.34,
  });
  const loungerMat = std({ color: "#f0e8dc", roughness: 0.82 });
  const umbrellaMat = std({ color: "#e87a5a", roughness: 0.78 });
  const lobbyFloor = std({ color: "#4a434a", roughness: 0.4 });
  const elevGlow = new THREE.MeshStandardMaterial({
    color: "#ffe4b5",
    emissive: "#ffd188",
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });

  const addBox = (mat, x0, x1, y0, y1, z0, z1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    grp.add(m);
    return m;
  };

  // Elevator pad just inside the gym's west wall (y = 0)
  addBox(lobbyFloor, 106.8, 108.8, 0.01, 0.05, 63.4, 66.6);
  addBox(brass, 106.62, 106.82, 0.05, 3.2, 63.4, 66.6);
  addBox(elevGlow, 106.65, 106.85, 3.35, 3.65, 64.2, 65.8);
  const lobbyLight = new THREE.PointLight("#ffd69c", 18, 12, 1.5);
  lobbyLight.position.set(107.8, 3.6, 65);
  grp.add(lobbyLight);

  // Rooftop deck (y = POOL_ROOF_Y)
  const Y = POOL_ROOF_Y;
  addBox(deckMat, 105.2, 124.8, GYM_ROOF_Y, Y + 0.04, 55.2, 74.8);

  // Pool coping, glowing basin, and animated water surface
  const W = POOL_WATER;
  addBox(copingMat, W.minX - 0.35, W.maxX + 0.35, Y, Y + 0.14, W.minZ - 0.35, W.maxZ + 0.35);
  addBox(poolBasin, W.minX, W.maxX, Y + 0.02, Y + 0.16, W.minZ, W.maxZ);
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(W.maxX - W.minX - 0.1, W.maxZ - W.minZ - 0.1, 14, 10), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set((W.minX + W.maxX) / 2, Y + 0.22, (W.minZ + W.maxZ) / 2);
  waterMesh.name = "rooftop-pool-water";
  grp.add(waterMesh);

  const poolLight = new THREE.PointLight("#4ce2ff", 28, 22, 1.4);
  poolLight.position.set((W.minX + W.maxX) / 2, Y + 2.4, (W.minZ + W.maxZ) / 2);
  grp.add(poolLight);

  // Glass safety railing around all 4 roof edges
  addBox(glassRail, 105.1, 124.9, Y + 0.05, Y + 1.25, 55.1, 55.28);
  addBox(glassRail, 105.1, 124.9, Y + 0.05, Y + 1.25, 74.72, 74.9);
  addBox(glassRail, 105.1, 105.28, Y + 0.05, Y + 1.25, 55.28, 74.72);
  addBox(glassRail, 124.72, 124.9, Y + 0.05, Y + 1.25, 55.28, 74.72);
  addBox(brass, 105.1, 124.9, Y + 1.25, Y + 1.32, 55.08, 55.3);
  addBox(brass, 105.1, 124.9, Y + 1.25, Y + 1.32, 74.7, 74.92);
  addBox(brass, 105.08, 105.3, Y + 1.25, Y + 1.32, 55.3, 74.7);
  addBox(brass, 124.7, 124.92, Y + 1.25, Y + 1.32, 55.3, 74.7);

  // 4 poolside loungers + 2 umbrellas
  for (const lx of [106.2, 123.8]) {
    for (const lz of [60.2, 64.0]) {
      addBox(trim, lx - 0.55, lx + 0.55, Y + 0.04, Y + 0.28, lz - 1.1, lz + 1.1);
      addBox(loungerMat, lx - 0.48, lx + 0.48, Y + 0.28, Y + 0.42, lz - 1.0, lz + 1.0);
    }
    // Umbrella between each pair of loungers
    addBox(brass, lx - 0.05, lx + 0.05, Y + 0.04, Y + 2.5, 62.05, 62.15);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.55, 8), umbrellaMat);
    canopy.position.set(lx, Y + 2.6, 62.1);
    grp.add(canopy);
  }

  // Roof elevator kiosk (south edge, open north face toward pool)
  addBox(trim, 113.2, 116.8, Y + 0.04, Y + 3.4, 74.1, 74.55);
  addBox(trim, 113.2, 113.5, Y + 0.04, Y + 3.4, 72.4, 74.55);
  addBox(trim, 116.5, 116.8, Y + 0.04, Y + 3.4, 72.4, 74.55);
  addBox(trim, 113.1, 116.9, Y + 3.35, Y + 3.6, 72.3, 74.6);
  addBox(brass, 113.7, 116.3, Y + 0.05, Y + 2.8, 73.92, 74.1);
  addBox(elevGlow, 114.3, 115.7, Y + 2.95, Y + 3.22, 73.9, 74.1);

  return { group: outer, water: waterMesh, poolLight };
}

