import { PADDLE_ROUTE, reservedSite } from "./cityLayout.js";
import { triggerJump } from "./motion.js";
import { RIDE_FIT } from "./vehicles.js";
import { currentAt, driftWithCurrent } from "./waterway.js";

// Shared ride system used by Phase 10 (paddleboard) and Phase 11 (scooter, e-bike).
// Pure state + geometry helpers so tests can verify mount, travel, water bounds, and dismount.

export const RIDE_SPECS = {
  paddleboard: {
    id: "paddleboard",
    label: "paddleboard",
    waterOnly: true,
    speeds: [7.5, 11.5, 14.5],
    hopEnabled: false,
    mountDist: 4.0,
    deckY: 0.14,
  },
  scooter: {
    id: "scooter",
    label: "scooter",
    waterOnly: false,
    speeds: [10, 16, 22],
    hopEnabled: true,
    hopVy: 5.6,
    mountDist: 3.4,
    deckY: 0.28,
    accel: 9.0,
    leanMax: 0.24,
  },
  ebike: {
    id: "ebike",
    label: "e-bike",
    waterOnly: false,
    speeds: [14, 26, 42],
    hopEnabled: true,
    hopVy: 6.0,
    mountDist: 3.4,
    deckY: 0.42,
    accel: 8.5,
    leanMax: 0.3,
  },
};

/**
 * Bunny hop on the e-bike or scooter (Space / touch jump): one short grounded hop that keeps
 * the forward momentum. No mid-air boosts and no hold-to-fly while riding.
 */
export function rideHop(jump, spec, vx = 0, vz = 0) {
  if (!spec?.hopEnabled || jump.air) return false;
  triggerJump(jump, vx, vz, { vy: spec.hopVy });
  jump.rideHop = true;
  jump.airSpeedMult = 1;
  return true;
}

/**
 * Where Dude and the ride mesh sit while riding `kind` with Dude's ground at groundY:
 * figureY is Dude's base (on the saddle or deck), meshY the ride's origin, and seatZ how far
 * the seat sits behind (negative) or ahead of the ride's centre along its heading.
 */
export function riderPose(kind, groundY = 0) {
  const fit = RIDE_FIT[kind];
  if (!fit) return { figureY: groundY, meshY: groundY, seatZ: 0 };
  const meshY = fit.meshY ?? groundY;
  return { figureY: meshY + fit.seatY, meshY, seatZ: fit.seatZ };
}

/** Ride mesh origin [x, z] so the seat lies under Dude at (x, z) facing `yaw`. */
export function rideMeshOrigin(kind, x, z, yaw) {
  const seatZ = RIDE_FIT[kind]?.seatZ ?? 0;
  return [x - Math.sin(yaw) * seatZ, z - Math.cos(yaw) * seatZ];
}

/** Paddleboard drift: the river / creek current carries the board, kept inside the water. */
export function paddleDrift(x, z, dt) {
  const c = currentAt(x, z);
  if (!c.vx && !c.vz) return [x, z];
  const [dx, dz] = driftWithCurrent(x, z, dt);
  return clampToPaddleWater(dx, dz, 0.7);
}

export const WATER_DOCKS = [
  // Boardwalk dock on the south river
  { id: "rw-dock-west", water: [-100, 140.6], bank: [-100, 136.6], radius: 4.2 },
  // West river landing at the end of the West avenue
  { id: "rw-dock-east", water: [-142.5, 0], bank: [-136.6, 0], radius: 4.2 },
  // Greenbelt dock at the creek mouth of the swimming hole
  { id: "gb-dock", water: [-126.2, 91], bank: [-122.6, 91], radius: 4.2 },
];

const RW_PARTS = reservedSite("river-walk").parts;

// Walkable bank strips directly beside the water where a paddleboard can also land:
// `edge` is the axis the water edge runs across ("z": a z = waterEdge line, "x": an x line).
export const WATER_BANKS = [
  { rect: RW_PARTS.walk, edge: "z", land: RW_PARTS.walk.maxZ - 1.4, waterEdge: RW_PARTS.water.minZ },
];

function inRect(r, x, z, pad = 0) {
  return x >= r.minX + pad && x <= r.maxX - pad && z >= r.minZ + pad && z <= r.maxZ - pad;
}

/** True when (x, z) lies inside the continuous Greenbelt <-> creek <-> River Walk water. */
export function isInPaddleWater(x, z, pad = 0) {
  return PADDLE_ROUTE.some((r) => inRect(r, x, z, pad));
}

/**
 * Clamps (x, z) to the nearest point inside the continuous PADDLE_ROUTE union so the
 * paddleboard glides smoothly along banks and around the west-edge creek corners.
 */
export function clampToPaddleWater(x, z, pad = 0.7) {
  if (isInPaddleWater(x, z, pad)) return [x, z];
  let bestX = x;
  let bestZ = z;
  let bestD2 = Infinity;
  for (const r of PADDLE_ROUTE) {
    const cx = Math.max(r.minX + pad, Math.min(x, r.maxX - pad));
    const cz = Math.max(r.minZ + pad, Math.min(z, r.maxZ - pad));
    const d2 = (x - cx) ** 2 + (z - cz) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestX = cx;
      bestZ = cz;
    }
  }
  return [bestX, bestZ];
}

/**
 * Returns a walkable dismount landing point [x, z] if the paddleboard is close enough to
 * a dock or bank, or null if out in open water (or narrow creek).
 */
export function paddleDismountPoint(x, z) {
  for (const d of WATER_DOCKS) {
    if (Math.hypot(x - d.water[0], z - d.water[1]) <= d.radius) {
      return [...d.bank];
    }
  }
  for (const b of WATER_BANKS) {
    if (b.edge === "z" && x >= b.rect.minX + 1.5 && x <= b.rect.maxX - 1.5 && Math.abs(z - b.waterEdge) <= 2.6) return [x, b.land];
    if (b.edge === "x" && z >= b.rect.minZ + 1.5 && z <= b.rect.maxZ - 1.5 && Math.abs(x - b.waterEdge) <= 2.6) return [b.land, z];
  }
  return null;
}

export function createDefaultVehicles() {
  return [
    { id: "paddleboard-rw", kind: "paddleboard", x: -100, z: 140.4, yaw: Math.PI / 2, lean: 0 },
    { id: "paddleboard-gb", kind: "paddleboard", x: -126.2, z: 91, yaw: 0, lean: 0 },
    { id: "scooter-ne", kind: "scooter", x: 136, z: -92.4, yaw: -Math.PI / 2, lean: 0 },
    { id: "ebike-sw", kind: "ebike", x: -92.4, z: 88, yaw: Math.PI, lean: 0 },
  ];
}

export function createRideController(initialVehicles = createDefaultVehicles()) {
  const vehicles = initialVehicles.map((v) => ({ ...v }));
  let activeId = null;

  const getActive = () => (activeId ? vehicles.find((v) => v.id === activeId) ?? null : null);

  return {
    vehicles,
    get active() { return getActive(); },
    get activeKind() { return getActive()?.kind ?? null; },
    get activeSpec() {
      const a = getActive();
      return a ? RIDE_SPECS[a.kind] : null;
    },

    /** Nearest parked vehicle within mount distance, or null. */
    nearbyVehicle(x, z) {
      if (activeId) return null;
      let best = null;
      let bestD = Infinity;
      for (const v of vehicles) {
        const spec = RIDE_SPECS[v.kind];
        if (!spec) continue;
        const d = Math.hypot(x - v.x, z - v.z);
        if (d <= spec.mountDist && d < bestD) {
          bestD = d;
          best = v;
        }
      }
      return best;
    },

    /** Contextual prompt label for the touch/HUD button, or null when nothing applies. */
    promptAt(x, z) {
      const active = getActive();
      if (active) {
        const spec = RIDE_SPECS[active.kind];
        if (spec.waterOnly) {
          return paddleDismountPoint(x, z) ? `dismount ${spec.label}` : null;
        }
        return `dismount ${spec.label}`;
      }
      const near = this.nearbyVehicle(x, z);
      return near ? `ride ${RIDE_SPECS[near.kind].label}` : null;
    },

    /**
     * Press E or tap the ride button: mounts a nearby vehicle or dismounts the active one.
     * Returns { action: "mount" | "dismount", kind, pos: [x, z], yaw } or null.
     */
    toggle(x, z, playerYaw = 0) {
      const active = getActive();
      if (active) {
        const spec = RIDE_SPECS[active.kind];
        if (spec.waterOnly) {
          const land = paddleDismountPoint(x, z);
          if (!land) return null;
          active.x = x;
          active.z = z;
          active.yaw = playerYaw;
          activeId = null;
          return { action: "dismount", kind: active.kind, pos: land, yaw: playerYaw };
        }
        active.x = x;
        active.z = z;
        active.yaw = playerYaw;
        activeId = null;
        return { action: "dismount", kind: active.kind, pos: [x + 1.2, z], yaw: playerYaw };
      }

      const near = this.nearbyVehicle(x, z);
      if (!near) return null;
      activeId = near.id;
      const pos = RIDE_SPECS[near.kind].waterOnly
        ? clampToPaddleWater(near.x, near.z, 0.8)
        : [near.x, near.z];
      return { action: "mount", kind: near.kind, pos, yaw: near.yaw };
    },

    /** Keeps the active vehicle synced with the player while riding. */
    syncActive(x, z, yaw, lean = 0) {
      const active = getActive();
      if (!active) return;
      active.x = x;
      active.z = z;
      active.yaw = yaw;
      active.lean = lean;
    },
    /** Parks a land ride outside the doorway when the player enters an indoor space. */
    parkAtDoorway(space) {
      const active = getActive();
      if (!active || !space || space.outdoor) return null;
      if (RIDE_SPECS[active.kind]?.waterOnly) return null;
      active.x = space.entrance[0];
      active.z = space.entrance[1];
      active.lean = 0;
      const kind = active.kind;
      activeId = null;
      return { action: "parked", kind, pos: [active.x, active.z] };
    },

    /** Force-dismounts (e.g. on map jump or deep link). */
    forceDismount() {
      activeId = null;
    },
  };
}

/** Shared runtime ride controller for the city scene. */
export const cityRides = createRideController();

