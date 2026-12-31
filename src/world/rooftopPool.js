import * as THREE from "three";

// Rooftop pool: tall tower on the reserved "rooftop-pool" site (105..125, 55..75)
// with a ground-floor elevator lobby on the south street and a lit open-air pool deck at y = 26.

export const POOL_SITE = { minX: 105, maxX: 125, minZ: 55, maxZ: 75 };
export const POOL_ROOF_Y = 26;

export const POOL_WATER = { minX: 109.2, maxX: 120.8, minZ: 58.6, maxZ: 66.2 };
export const POOL_SPAWN = [115, 69.2];
export const POOL_ENTRANCE = [103.2, 65];

// Elevator trigger zones (ground lobby & roof kiosk).
export const GROUND_ELEVATOR_ZONE = { minX: 106.8, maxX: 108.8, minZ: 63.4, maxZ: 66.6 };
export const ROOF_ELEVATOR_ZONE = { minX: 113.6, maxX: 116.4, minZ: 72.4, maxZ: 74.2 };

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
 * Ground-level tower shell (solid core + open south lobby) plus roof-level colliders
 * (glass safety rails, deep water boundary, loungers) tagged with minY so they never
 * block the ground-floor lobby.
 */
export const ROOFTOP_POOL_COLLIDERS = [
  // Ground-to-roof solid tower core (leaves west street lobby 105..109, 62..68 open at street level)
  aabb(109.0, 125, 55, 75, POOL_ROOF_Y),
  aabb(105, 109.0, 55, 62.0, POOL_ROOF_Y),
  aabb(105, 109.0, 68.0, 75, POOL_ROOF_Y),
  // Roof-level glass safety railings (keep the player on the deck)
  aabb(105, 125, 55, 55.4, POOL_ROOF_Y + 1.4, POOL_ROOF_Y - 0.5),
  aabb(105, 125, 74.6, 75, POOL_ROOF_Y + 1.4, POOL_ROOF_Y - 0.5),
  aabb(105, 105.4, 55.4, 74.6, POOL_ROOF_Y + 1.4, POOL_ROOF_Y - 0.5),
  aabb(124.6, 125, 55.4, 74.6, POOL_ROOF_Y + 1.4, POOL_ROOF_Y - 0.5),
  // Deep water boundary (keeps the figure out of the deep pool)
  aabb(POOL_WATER.minX, POOL_WATER.maxX, POOL_WATER.minZ, POOL_WATER.maxZ, POOL_ROOF_Y + 1.4, POOL_ROOF_Y - 0.5),
  // Poolside loungers (west & east deck strips, flush against railings so no sliver)
  aabb(105.4, 107.0, 58.6, 65.8, POOL_ROOF_Y + 1.2, POOL_ROOF_Y - 0.5),
  aabb(123.0, 124.6, 58.6, 65.8, POOL_ROOF_Y + 1.2, POOL_ROOF_Y - 0.5),
];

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

/** Builds the tall tower, ground elevator lobby, and lit rooftop pool deck. */
export function buildRooftopPool() {
  const grp = new THREE.Group();
  grp.name = "space-rooftop-pool";

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const stone = std({ color: "#3b3840", roughness: 0.72, metalness: 0.15 });
  const trim = std({ color: "#27242c", roughness: 0.55, metalness: 0.35 });
  const windowBand = std({ color: "#2b3b4e", roughness: 0.2, metalness: 0.65, emissive: "#ffd59c", emissiveIntensity: 0.28 });
  const brass = std({ color: "#d4ae64", roughness: 0.28, metalness: 0.85 });
  const deckMat = std({ color: "#c9baa6", roughness: 0.78 });
  const copingMat = std({ color: "#ebe4d8", roughness: 0.52 });
  const poolBasin = std({ color: "#125c78", roughness: 0.35, emissive: "#1ba8c8", emissiveIntensity: 0.65 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: "#38d0e8",
    emissive: "#1cb6d4",
    emissiveIntensity: 0.55,
    roughness: 0.14,
    metalness: 0.25,
    transparent: true,
    opacity: 0.82,
  });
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

  // Tower body (leaves ground-floor west lobby 105..109, 62..68 open up to y = 4.2)
  addBox(stone, 109.0, 125, 0, POOL_ROOF_Y, 55, 75);
  addBox(stone, 105, 109.0, 0, POOL_ROOF_Y, 55, 62.0);
  addBox(stone, 105, 109.0, 0, POOL_ROOF_Y, 68.0, 75);
  addBox(stone, 105, 109.0, 4.2, POOL_ROOF_Y, 62.0, 68.0);

  // Architectural window bands on all 4 tower facades
  for (let y = 5.6; y < POOL_ROOF_Y - 1.5; y += 3.6) {
    addBox(windowBand, 104.92, 125.08, y, y + 1.8, 55.6, 74.4);
    addBox(windowBand, 105.6, 124.4, y, y + 1.8, 54.92, 75.08);
  }
  addBox(trim, 104.8, 125.2, POOL_ROOF_Y - 0.5, POOL_ROOF_Y + 0.05, 54.8, 75.2);

  // Ground-floor elevator lobby (y = 0, facing west street at x = 105)
  addBox(lobbyFloor, 104.8, 109.0, 0, 0.05, 62.0, 68.0);
  addBox(brass, 108.78, 108.98, 0.05, 3.2, 63.4, 66.6);
  addBox(elevGlow, 108.75, 108.95, 3.35, 3.65, 64.2, 65.8);
  const lobbyLight = new THREE.PointLight("#ffd69c", 18, 12, 1.5);
  lobbyLight.position.set(106.8, 3.6, 65);
  grp.add(lobbyLight);

  // Rooftop deck (y = POOL_ROOF_Y)
  const Y = POOL_ROOF_Y;
  addBox(deckMat, 105.2, 124.8, Y - 0.04, Y + 0.04, 55.2, 74.8);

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

  return { group: grp, water: waterMesh, poolLight };
}

