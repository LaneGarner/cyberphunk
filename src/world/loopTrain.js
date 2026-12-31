// Elevated city loop train: one closed loop round the outer corridor (cityLayout.js
// LOOP_PATH), straight through the train stop on the east side of the square, four
// stations, deterministic clock-driven motion, instanced 3-car train mesh, and the
// boarding/alighting state machine. There are no dead ends anywhere on the line.
import * as THREE from "three";
import { LOOP_PATH, LOOP_TRACK_Y, STREETS, streetRect, PIER_LOT } from "./cityLayout.js";

export const TRACK_Y = LOOP_TRACK_Y;
export const CAR_DECK_Y = TRACK_Y + 0.45;
/** Riding the loop, Dude stands inside the car on its deck; the car glass clears so he shows. */
export const TRAIN_RIDER_Y = TRACK_Y + 0.3;
export const RIDING_CAR_OPACITY = 0.32;
export const TRAIN_SPEED = 18; // calm m/s
export const STATION_DWELL_S = 5.0;
/** Width of the viaduct deck. */
export const DECK_WIDTH = 3.2;

/** Loop segments { a, b, len, s0, dir } in travel order (s0 = distance along the loop at a). */
export const LOOP_SEGMENTS = (() => {
  let s0 = 0;
  return LOOP_PATH.map((a, i) => {
    const b = LOOP_PATH[(i + 1) % LOOP_PATH.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const seg = { a, b, len, s0, dir: [(b[0] - a[0]) / len, (b[1] - a[1]) / len] };
    s0 += len;
    return seg;
  });
})();
export const LOOP_LENGTH = LOOP_SEGMENTS.reduce((t, g) => t + g.len, 0);

const wrapS = (s) => ((s % LOOP_LENGTH) + LOOP_LENGTH) % LOOP_LENGTH;

/** Distance along the loop of the point (x, z) on it (nearest segment). */
export function loopDistanceAt(x, z) {
  let best = { d: Infinity, s: 0 };
  for (const g of LOOP_SEGMENTS) {
    const t = Math.max(0, Math.min(g.len, (x - g.a[0]) * g.dir[0] + (z - g.a[1]) * g.dir[1]));
    const d = Math.hypot(g.a[0] + g.dir[0] * t - x, g.a[1] + g.dir[1] * t - z);
    if (d < best.d) best = { d, s: g.s0 + t };
  }
  return best.s;
}

export function pointOnLoop(sRaw) {
  const s = wrapS(sRaw);
  const g = LOOP_SEGMENTS.find((seg) => s < seg.s0 + seg.len) ?? LOOP_SEGMENTS[LOOP_SEGMENTS.length - 1];
  const t = s - g.s0;
  return { x: g.a[0] + g.dir[0] * t, z: g.a[1] + g.dir[1] * t, yaw: Math.atan2(g.dir[0], g.dir[1]) };
}

// The city side of the track at s (the loop runs clockwise seen from above, so the
// inside is on the right of the direction of travel).
function inwardAt(s) {
  const p = pointOnLoop(s);
  const g = LOOP_SEGMENTS.find((seg) => wrapS(s) < seg.s0 + seg.len) ?? LOOP_SEGMENTS[0];
  return { ...p, along: g.dir, inward: [-g.dir[1], g.dir[0]] };
}

const PLATFORM_OFFSET = 3.5;
const PLATFORM_LEN = 14;
function station(id, name, x, z, { platform = null, building = false } = {}) {
  const s = loopDistanceAt(x, z);
  const p = inwardAt(s);
  const plat = platform ?? [p.x + p.inward[0] * PLATFORM_OFFSET, p.z + p.inward[1] * PLATFORM_OFFSET];
  return { id, name, s, x: p.x, z: p.z, platform: plat, along: p.along, inward: p.inward, building };
}

// 4 stations along the loop, in travel order from the train stop beside the square.
export const TRAIN_STATIONS = [
  station("union", "union station", 74, -13.95, { platform: [74, -20.2], building: true }),
  station("south", "south station", -119, 157),
  station("west", "west station", -146, 0),
  station("backstage", "north station", 0, -144),
];

// Legs between consecutive stations: dwell, then travel at TRAIN_SPEED (eased).
const LEGS = TRAIN_STATIONS.map((st, i) => {
  const next = TRAIN_STATIONS[(i + 1) % TRAIN_STATIONS.length];
  const len = wrapS(next.s - st.s) || LOOP_LENGTH;
  return { station: st, len, travel: len / TRAIN_SPEED };
});
let legStart = 0;
for (const leg of LEGS) {
  leg.t0 = legStart;
  legStart += STATION_DWELL_S + leg.travel;
}
export const FULL_LOOP_S = legStart;
/** When (seconds into the loop) the train arrives at each station. */
export const STATION_ARRIVAL_S = Object.fromEntries(LEGS.map((l) => [l.station.id, l.t0]));

export function trainStateAt(timeSec = 0) {
  const t = ((timeSec % FULL_LOOP_S) + FULL_LOOP_S) % FULL_LOOP_S;
  let leg = LEGS[LEGS.length - 1];
  for (const l of LEGS) if (t >= l.t0) leg = l;
  const local = t - leg.t0;
  const st = leg.station;
  if (local < STATION_DWELL_S) {
    const p = pointOnLoop(st.s);
    return { ...p, y: TRACK_Y, s: st.s, stoppedAt: st, speed: 0, progress: t / FULL_LOOP_S };
  }
  const u = Math.min(1, (local - STATION_DWELL_S) / leg.travel);
  // Smooth ease-in-out between stations
  const eased = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  const s = wrapS(st.s + eased * leg.len);
  const p = pointOnLoop(s);
  const speed = TRAIN_SPEED * Math.sin(u * Math.PI) * 1.5;
  return { ...p, y: TRACK_Y, s, stoppedAt: null, speed, progress: t / FULL_LOOP_S };
}

export function canBoardTrain(pos, train) {
  if (!train?.stoppedAt || !pos) return null;
  const st = train.stoppedAt;
  const [px, pz] = st.platform;
  // Boarding works from platform or street-level elevator kiosk beside the station
  const d = Math.hypot(pos.x - px, pos.z - pz);
  return d <= 7.5 ? st : null;
}

export function stepTrainBoarding({ riding, wantToggle, pos, train, mapJump = false }) {
  if (mapJump) return { riding: false, alightPos: null, changed: riding };
  if (!wantToggle) return { riding, alightPos: null, changed: false };
  if (!riding) {
    const st = canBoardTrain(pos, train);
    return st ? { riding: true, alightPos: null, changed: true } : { riding: false, alightPos: null, changed: false };
  }
  // Alighting is ONLY allowed while stopped at a station
  if (train?.stoppedAt) {
    const [ax, az] = train.stoppedAt.platform;
    return { riding: false, alightPos: [ax, az], changed: true };
  }
  return { riding: true, alightPos: null, changed: false };
}

// ---------- Viaduct, supports, platforms and canopies (pure numbers) ----------
/** The train stop's hall: the loop runs through it on the hall's own track bed. */
export const STATION_HALL = { minX: 57.6, maxX: 90.4, minZ: -38.2, maxZ: -9.8 };
const segBox = (g, from, to, half) => {
  const ax = g.a[0] + g.dir[0] * from;
  const az = g.a[1] + g.dir[1] * from;
  const bx = g.a[0] + g.dir[0] * to;
  const bz = g.a[1] + g.dir[1] * to;
  const ex = g.dir[0] === 0 ? half : 0;
  const ez = g.dir[1] === 0 ? half : 0;
  return { minX: Math.min(ax, bx) - ex, maxX: Math.max(ax, bx) + ex, minZ: Math.min(az, bz) - ez, maxZ: Math.max(az, bz) + ez };
};
const inside = (b, x, z, m = 0) => x >= b.minX - m && x <= b.maxX + m && z >= b.minZ - m && z <= b.maxZ + m;

/** Viaduct deck boxes (top at TRACK_Y), one per straight run; corners overlap so the deck is continuous. */
export const VIADUCT_DECKS = LOOP_SEGMENTS.flatMap((g) => {
  const half = DECK_WIDTH / 2;
  const box = segBox(g, -half, g.len + half, half);
  // Inside the train stop the hall's own track bed carries the train.
  if (g.dir[0] !== 0 && box.minZ < STATION_HALL.maxZ && box.maxZ > STATION_HALL.minZ && box.maxX > STATION_HALL.minX && box.minX < STATION_HALL.maxX) {
    return [
      { ...box, maxX: STATION_HALL.minX },
      { ...box, minX: STATION_HALL.maxX },
    ].filter((b) => b.maxX - b.minX > 0.5);
  }
  return [box];
});

const ROAD_RECTS = STREETS.map((s) => streetRect(s));
const SUPPORT_KEEPOUTS = [STATION_HALL, PIER_LOT];
const SUPPORT_HALF = 0.55;
/** Street-level support columns: every ~22 m along the loop, never in a road or a building. */
export const LOOP_SUPPORTS = (() => {
  const out = [];
  for (const g of LOOP_SEGMENTS) {
    for (let t = 0; t <= g.len; t += 22) {
      for (const nudge of [0, 3, -3, 6, -6]) {
        const d = Math.max(0, Math.min(g.len, t + nudge));
        const x = g.a[0] + g.dir[0] * d;
        const z = g.a[1] + g.dir[1] * d;
        if (ROAD_RECTS.some((r) => inside(r, x, z, SUPPORT_HALF + 0.6))) continue;
        if (SUPPORT_KEEPOUTS.some((r) => inside(r, x, z, SUPPORT_HALF + 1))) continue;
        if (out.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < 8)) break;
        out.push([x, z]);
        break;
      }
    }
  }
  return out;
})();


const CANOPY_RISE = 3.1;
const CANOPY_THICK = 0.16;
/**
 * Each loop platform (the train stop uses its own hall deck): the platform slab, its
 * canopy slab (landable top = the visible slab top), the canopy's posts standing on the
 * platform, and the street-level lift kiosk.
 */
export const STATION_PLATFORMS = TRAIN_STATIONS.filter((st) => !st.building).map((st) => {
  const [px, pz] = st.platform;
  const alongX = st.along[0] !== 0;
  const [hx, hz] = alongX ? [PLATFORM_LEN / 2, DECK_WIDTH / 2] : [DECK_WIDTH / 2, PLATFORM_LEN / 2];
  const deck = { minX: px - hx, maxX: px + hx, minZ: pz - hz, maxZ: pz + hz, minY: TRACK_Y - 0.4, maxY: TRACK_Y };
  const [cx, cz] = alongX ? [hx - 1, hz - 0.2] : [hx - 0.2, hz - 1];
  const canopy = { minX: px - cx, maxX: px + cx, minZ: pz - cz, maxZ: pz + cz, minY: TRACK_Y + CANOPY_RISE - CANOPY_THICK / 2, maxY: TRACK_Y + CANOPY_RISE + CANOPY_THICK / 2 };
  const ix = cx - 0.35;
  const iz = cz - 0.35;
  const posts = [[-ix, -iz], [ix, -iz], [ix, iz], [-ix, iz]].map(([dx, dz]) => ({ x: px + dx, z: pz + dz, half: 0.09, minY: TRACK_Y, maxY: canopy.minY }));
  const kiosk = [px + st.along[0] * (PLATFORM_LEN / 2 + 1.5), pz + st.along[1] * (PLATFORM_LEN / 2 + 1.5)];
  return { id: st.id, deck, canopy, posts, kiosk };
});

/** Solid viaduct supports (street level) and canopy posts (standing on each platform). */
export const LOOP_TRAIN_COLLIDERS = [
  ...LOOP_SUPPORTS.map(([x, z]) => ({
    minX: x - SUPPORT_HALF, maxX: x + SUPPORT_HALF, minZ: z - SUPPORT_HALF, maxZ: z + SUPPORT_HALF, height: TRACK_Y - 0.25,
  })),
  ...STATION_PLATFORMS.flatMap((p) => p.posts.map((q) => ({
    minX: q.x - q.half, maxX: q.x + q.half, minZ: q.z - q.half, maxZ: q.z + q.half, minY: q.minY, height: q.maxY,
  }))),
];

export function buildLoopTrain(glow = []) {
  const group = new THREE.Group();
  group.name = "elevated-loop-train";
  const steelMat = new THREE.MeshStandardMaterial({ color: "#343946", roughness: 0.55, metalness: 0.6 });
  const deckMat = new THREE.MeshStandardMaterial({ color: "#282c36", roughness: 0.72, metalness: 0.25 });
  const stripMat = new THREE.MeshStandardMaterial({ color: "#f3c98b", emissive: "#f0b376", emissiveIntensity: 0.7, roughness: 0.3 });
  glow.push((g) => { stripMat.emissiveIntensity = 0.25 + g * 1.1; });

  const slab = (b, minY, maxY, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.maxX - b.minX, maxY - minY, b.maxZ - b.minZ), mat);
    m.position.set((b.minX + b.maxX) / 2, (minY + maxY) / 2, (b.minZ + b.maxZ) / 2);
    group.add(m);
    return m;
  };

  // Elevated track spans forming the one closed loop
  for (const b of VIADUCT_DECKS) slab(b, TRACK_Y - 0.5, TRACK_Y, deckMat).receiveShadow = true;

  // Instanced street-level support columns
  const colGeo = new THREE.BoxGeometry(SUPPORT_HALF * 2, TRACK_Y - 0.5, SUPPORT_HALF * 2);
  const cols = new THREE.InstancedMesh(colGeo, steelMat, LOOP_SUPPORTS.length);
  const dummy = new THREE.Object3D();
  LOOP_SUPPORTS.forEach(([x, z], i) => {
    dummy.position.set(x, (TRACK_Y - 0.5) / 2, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cols.setMatrixAt(i, dummy.matrix);
  });
  cols.instanceMatrix.needsUpdate = true;
  group.add(cols);

  // Platforms, canopies on their posts, and street-level lift kiosks
  const kioskMat = new THREE.MeshStandardMaterial({ color: "#2b3242", roughness: 0.4, metalness: 0.5 });
  for (const p of STATION_PLATFORMS) {
    slab(p.deck, p.deck.minY, p.deck.maxY, deckMat);
    slab(p.canopy, p.canopy.minY, p.canopy.maxY, stripMat);
    for (const post of p.posts) slab({ minX: post.x - post.half, maxX: post.x + post.half, minZ: post.z - post.half, maxZ: post.z + post.half }, post.minY, post.maxY, steelMat);
    const lift = new THREE.Mesh(new THREE.BoxGeometry(1.8, TRACK_Y, 1.8), kioskMat);
    lift.position.set(p.kiosk[0], TRACK_Y / 2, p.kiosk[1]);
    group.add(lift);
  }

  // Instanced 3-car train (one draw call for body + one for glowing window bands)
  const CAR_COUNT = 3;
  const CAR_LEN = 8.4;
  const CAR_GAP = 9.2;
  const carBody = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.5, 2.7, CAR_LEN),
    new THREE.MeshStandardMaterial({ color: "#cfd6e4", roughness: 0.32, metalness: 0.55 }),
    CAR_COUNT,
  );
  const carWin = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.56, 0.95, CAR_LEN - 0.9),
    new THREE.MeshStandardMaterial({ color: "#ffe3b0", emissive: "#ffb96e", emissiveIntensity: 1.0, roughness: 0.2 }),
    CAR_COUNT,
  );
  glow.push((g) => { carWin.material.emissiveIntensity = 0.4 + g * 1.1; });
  carBody.userData.noFade = true;
  carWin.userData.noFade = true;
  group.add(carBody, carWin);

  carBody.material.transparent = true;
  carWin.material.transparent = true;
  const update = (timeSec, { riding = false } = {}) => {
    const head = trainStateAt(timeSec);
    const op = riding ? RIDING_CAR_OPACITY : 1;
    carBody.material.opacity = op;
    carWin.material.opacity = riding ? 0.45 : 1;
    carBody.material.depthWrite = !riding;
    carWin.material.depthWrite = !riding;
    for (let i = 0; i < CAR_COUNT; i++) {
      const cp = pointOnLoop(head.s - i * CAR_GAP);
      dummy.position.set(cp.x, TRACK_Y + 1.4, cp.z);
      dummy.rotation.set(0, cp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carBody.setMatrixAt(i, dummy.matrix);
      dummy.position.y = TRACK_Y + 1.7;
      dummy.updateMatrix();
      carWin.setMatrixAt(i, dummy.matrix);
    }
    carBody.instanceMatrix.needsUpdate = true;
    carWin.instanceMatrix.needsUpdate = true;
    return head;
  };
  update(0);
  return { group, update };
}


/**
 * Round 4 Phase 7: Smart train scheduler.
 * When Dude approaches any station platform (or its stairs/elevator), smoothly accelerates
 * the nearest train along the track (zero teleporting!) so it arrives right as he gets there,
 * then holds it at the platform while he is waiting until he boards or leaves.
 */
export function createSmartTrainScheduler({ approachRadius = 28, holdRadius = 11.5, maxCatchupRate = 3.3 } = {}) {
  let trainTime = 0;

  function step(dt, { pos = null, riding = false } = {}) {
    const safeDt = Math.max(0, Math.min(dt || 0, 0.1));
    if (!pos || riding) {
      trainTime = (trainTime + safeDt) % FULL_LOOP_S;
      return { trainTime, state: trainStateAt(trainTime), mode: "normal" };
    }

    // Find nearest station to Dude
    let nearest = null;
    let nearestIdx = -1;
    let nearestDist = Infinity;
    for (let i = 0; i < TRAIN_STATIONS.length; i++) {
      const st = TRAIN_STATIONS[i];
      const d = Math.hypot(pos.x - st.platform[0], pos.z - st.platform[1]);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = st;
        nearestIdx = i;
      }
    }

    if (!nearest || nearestDist > approachRadius) {
      trainTime = (trainTime + safeDt) % FULL_LOOP_S;
      return { trainTime, state: trainStateAt(trainTime), mode: "normal" };
    }

    const cur = trainStateAt(trainTime);
    // Hold train smoothly at the platform while Dude is right there and hasn't boarded yet
    if (cur.stoppedAt && cur.stoppedAt.id === nearest.id && nearestDist <= holdRadius) {
      const dwellMid = STATION_ARRIVAL_S[nearest.id] + STATION_DWELL_S * 0.45;
      const curMod = ((trainTime % FULL_LOOP_S) + FULL_LOOP_S) % FULL_LOOP_S;
      if (curMod > dwellMid) trainTime = dwellMid;
      else trainTime = Math.min(dwellMid, curMod + safeDt * 0.35);
      return { trainTime, state: trainStateAt(trainTime), mode: "holding" };
    }

    // Smoothly retime train forward (no teleporting!) so it arrives as Dude reaches the platform
    const targetArrival = STATION_ARRIVAL_S[nearest.id] + 0.2;
    const forwardGap = ((targetArrival - trainTime) % FULL_LOOP_S + FULL_LOOP_S) % FULL_LOOP_S;
    const rate = forwardGap > 2.2 ? Math.min(maxCatchupRate, 1 + (forwardGap / 4)) : 1.0;
    trainTime = (trainTime + safeDt * rate) % FULL_LOOP_S;
    return { trainTime, state: trainStateAt(trainTime), mode: rate > 1.05 ? "arriving" : "normal" };
  }

  return {
    step,
    getTime: () => trainTime,
    setTime: (t) => { trainTime = ((t % FULL_LOOP_S) + FULL_LOOP_S) % FULL_LOOP_S; },
  };
}
