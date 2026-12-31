// Phase 15e: Elevated city loop train, 4 stations, deterministic clock-driven motion,
// instanced 3-car train mesh, and boarding/alighting state machine.
import * as THREE from "three";

export const LOOP_HALF_X = 100;
export const LOOP_HALF_Z = 98;
export const TRACK_Y = 7.4;
export const CAR_DECK_Y = 7.85;
export const TRAIN_SPEED = 18; // calm m/s
export const STATION_DWELL_S = 5.0;

// 4 perimeter stations along the loop (clockwise from East / Union Station)
export const TRAIN_STATIONS = [
  { id: "union",     name: "union station",  s: 0,   x:  100, z:   0, platform: [ 96.5,   0] },
  { id: "south",     name: "south station",  s: 198, x:    0, z:  98, platform: [   0,  94.5] },
  { id: "west",      name: "west station",   s: 396, x: -100, z:   0, platform: [-96.5,   0] },
  { id: "backstage", name: "north station",  s: 594, x:    0, z: -98, platform: [   0, -94.5] },
];

const SEG_X = LOOP_HALF_X * 2; // 200
const SEG_Z = LOOP_HALF_Z * 2; // 196
export const LOOP_LENGTH = 2 * (SEG_X + SEG_Z); // 792m
const LEG_LEN = LOOP_LENGTH / 4; // 198m between stations
const LEG_TRAVEL_S = LEG_LEN / TRAIN_SPEED; // 11s
const LEG_CYCLE_S = STATION_DWELL_S + LEG_TRAVEL_S; // 16s per quarter-loop
export const FULL_LOOP_S = LEG_CYCLE_S * 4; // 64s full deterministic loop

export function pointOnLoop(sRaw) {
  const s = ((sRaw % LOOP_LENGTH) + LOOP_LENGTH) % LOOP_LENGTH;
  // s=0 at (100, 0) heading +z toward (100, 98)
  if (s < LOOP_HALF_Z) return { x: LOOP_HALF_X, z: s, yaw: 0 };
  let r = s - LOOP_HALF_Z;
  if (r < SEG_X) return { x: LOOP_HALF_X - r, z: LOOP_HALF_Z, yaw: -Math.PI / 2 };
  r -= SEG_X;
  if (r < SEG_Z) return { x: -LOOP_HALF_X, z: LOOP_HALF_Z - r, yaw: Math.PI };
  r -= SEG_Z;
  if (r < SEG_X) return { x: -LOOP_HALF_X + r, z: -LOOP_HALF_Z, yaw: Math.PI / 2 };
  r -= SEG_X;
  return { x: LOOP_HALF_X, z: -LOOP_HALF_Z + r, yaw: 0 };
}

export function trainStateAt(timeSec = 0) {
  const t = ((timeSec % FULL_LOOP_S) + FULL_LOOP_S) % FULL_LOOP_S;
  const leg = Math.floor(t / LEG_CYCLE_S);
  const local = t - leg * LEG_CYCLE_S;
  const station = TRAIN_STATIONS[leg];
  if (local < STATION_DWELL_S) {
    const p = pointOnLoop(station.s);
    return { ...p, y: TRACK_Y, s: station.s, stoppedAt: station, speed: 0, progress: t / FULL_LOOP_S };
  }
  const u = (local - STATION_DWELL_S) / LEG_TRAVEL_S;
  // Smooth ease-in-out between stations
  const eased = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  const s = (station.s + eased * LEG_LEN) % LOOP_LENGTH;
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

// Street-level support column positions clear of intersections and doorways
export const LOOP_SUPPORTS = [
  [100, -70], [100, -34], [100, 34], [100, 70],
  [-100, -70], [-100, -34], [-100, 34], [-100, 70],
  [-70, 98], [-34, 98], [34, 98], [70, 98],
  [-70, -98], [-34, -98], [34, -98], [70, -98],
];

export const LOOP_TRAIN_COLLIDERS = LOOP_SUPPORTS.map(([x, z]) => ({
  minX: x - 0.55, maxX: x + 0.55, minZ: z - 0.55, maxZ: z + 0.55, height: TRACK_Y,
}));

export function buildLoopTrain(glow = []) {
  const group = new THREE.Group();
  group.name = "elevated-loop-train";
  const steelMat = new THREE.MeshStandardMaterial({ color: "#343946", roughness: 0.55, metalness: 0.6 });
  const deckMat = new THREE.MeshStandardMaterial({ color: "#282c36", roughness: 0.72, metalness: 0.25 });
  const stripMat = new THREE.MeshStandardMaterial({ color: "#f3c98b", emissive: "#f0b376", emissiveIntensity: 0.7, roughness: 0.3 });
  glow.push((g) => { stripMat.emissiveIntensity = 0.25 + g * 1.1; });

  // 4 elevated track spans forming the closed perimeter loop
  const spans = [
    [ LOOP_HALF_X, TRACK_Y - 0.25, 0, 3.2, 0.5, SEG_Z + 3.2],
    [-LOOP_HALF_X, TRACK_Y - 0.25, 0, 3.2, 0.5, SEG_Z + 3.2],
    [0, TRACK_Y - 0.25,  LOOP_HALF_Z, SEG_X + 3.2, 0.5, 3.2],
    [0, TRACK_Y - 0.25, -LOOP_HALF_Z, SEG_X + 3.2, 0.5, 3.2],
  ];
  for (const [x, y, z, w, h, d] of spans) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), deckMat);
    beam.position.set(x, y, z);
    beam.receiveShadow = true;
    group.add(beam);
  }

  // Instanced street-level support columns
  const colGeo = new THREE.BoxGeometry(0.95, TRACK_Y - 0.4, 0.95);
  const cols = new THREE.InstancedMesh(colGeo, steelMat, LOOP_SUPPORTS.length);
  const dummy = new THREE.Object3D();
  LOOP_SUPPORTS.forEach(([x, z], i) => {
    dummy.position.set(x, (TRACK_Y - 0.4) / 2, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cols.setMatrixAt(i, dummy.matrix);
  });
  cols.instanceMatrix.needsUpdate = true;
  group.add(cols);

  // 4 station platforms + street-level elevator kiosks
  const kioskMat = new THREE.MeshStandardMaterial({ color: "#2b3242", roughness: 0.4, metalness: 0.5 });
  for (const st of TRAIN_STATIONS) {
    const [px, pz] = st.platform;
    const plat = new THREE.Mesh(new THREE.BoxGeometry(st.x === 0 ? 14 : 3.2, 0.4, st.x === 0 ? 3.2 : 14), deckMat);
    plat.position.set(px, TRACK_Y - 0.2, pz);
    group.add(plat);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(st.x === 0 ? 12 : 2.8, 0.16, st.x === 0 ? 2.8 : 12), stripMat);
    canopy.position.set(px, TRACK_Y + 3.1, pz);
    group.add(canopy);
    const lift = new THREE.Mesh(new THREE.BoxGeometry(1.8, TRACK_Y, 1.8), kioskMat);
    lift.position.set(px + (st.x === 0 ? 5.2 : 0), TRACK_Y / 2, pz + (st.x === 0 ? 0 : 5.2));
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
  group.add(carBody, carWin);

  const update = (timeSec) => {
    const head = trainStateAt(timeSec);
    for (let i = 0; i < CAR_COUNT; i++) {
      const cp = pointOnLoop(head.s - i * CAR_GAP);
      dummy.position.set(cp.x, TRACK_Y + 1.55, cp.z);
      dummy.rotation.set(0, cp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carBody.setMatrixAt(i, dummy.matrix);
      dummy.position.y = TRACK_Y + 1.85;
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
export function createSmartTrainScheduler({ approachRadius = 28, holdRadius = 11.5, maxCatchupRate = 2.6 } = {}) {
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
      const dwellMid = nearestIdx * LEG_CYCLE_S + STATION_DWELL_S * 0.45;
      const curMod = ((trainTime % FULL_LOOP_S) + FULL_LOOP_S) % FULL_LOOP_S;
      if (curMod > dwellMid) trainTime = dwellMid;
      else trainTime = Math.min(dwellMid, curMod + safeDt * 0.35);
      return { trainTime, state: trainStateAt(trainTime), mode: "holding" };
    }

    // Smoothly retime train forward (no teleporting!) so it arrives as Dude reaches the platform
    const targetArrival = nearestIdx * LEG_CYCLE_S + 0.2;
    const forwardGap = ((targetArrival - trainTime) % FULL_LOOP_S + FULL_LOOP_S) % FULL_LOOP_S;
    const rate = forwardGap > 2.2 ? Math.min(maxCatchupRate, 1 + (forwardGap / 14)) : 1.0;
    trainTime = (trainTime + safeDt * rate) % FULL_LOOP_S;
    return { trainTime, state: trainStateAt(trainTime), mode: rate > 1.05 ? "arriving" : "normal" };
  }

  return {
    step,
    getTime: () => trainTime,
    setTime: (t) => { trainTime = ((t % FULL_LOOP_S) + FULL_LOOP_S) % FULL_LOOP_S; },
  };
}
