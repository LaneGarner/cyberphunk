import * as THREE from "three";

// Code-built scooter, e-bike, and Tesla Supercharger-styled charging posts (no logos).

export const CHARGER_POSTS = [
  // On the sidewalks, clear of the driving lanes.
  { id: "scooter-charger", forRide: "scooter-ne", x: 137.4, z: -92.4, yaw: -Math.PI / 2 },
  { id: "ebike-charger", forRide: "ebike-sw", x: -92.4, z: 89.4, yaw: Math.PI },
];

/** Solid colliders for the charging posts. */
export const CHARGER_POST_COLLIDERS = CHARGER_POSTS.map((p) => ({
  minX: p.x - 0.45,
  maxX: p.x + 0.45,
  minZ: p.z - 0.35,
  maxZ: p.z + 0.35,
  height: 2.2,
}));

/** Sleek white-and-charcoal arched charging post styled like a Supercharger stall (no logos). */
export function buildChargerPostMesh() {
  const grp = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: "#eceae6", roughness: 0.34, metalness: 0.15 });
  const dark = new THREE.MeshStandardMaterial({ color: "#1d1d22", roughness: 0.48, metalness: 0.35 });
  const glow = new THREE.MeshStandardMaterial({
    color: "#ff5a4a",
    emissive: "#ff3b2f",
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const cableMat = new THREE.MeshStandardMaterial({ color: "#18181b", roughness: 0.85 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.14, 0.56), dark);
  base.position.y = 0.07;
  grp.add(base);

  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.95, 0.42), white);
  leftPillar.position.set(-0.32, 1.1, 0);
  grp.add(leftPillar);
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.95, 0.42), white);
  rightPillar.position.set(0.32, 1.1, 0);
  grp.add(rightPillar);
  const topArch = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.22, 0.42), white);
  topArch.position.set(0, 2.02, 0);
  grp.add(topArch);

  const core = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.9, 0.32), dark);
  core.position.set(0, 0.62, 0);
  grp.add(core);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.34), glow);
  rim.position.set(0, 1.88, 0);
  grp.add(rim);

  const cable = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 6, 16, Math.PI * 1.1), cableMat);
  cable.position.set(0.36, 0.95, 0.16);
  cable.rotation.z = -Math.PI * 0.35;
  grp.add(cable);

  return grp;
}

/** Code-built electric kick scooter (no logos). */
export function buildScooterMesh() {
  const grp = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: "#23242a", roughness: 0.45, metalness: 0.55 });
  const accent = new THREE.MeshStandardMaterial({ color: "#d97855", roughness: 0.42, metalness: 0.2 });
  const tire = new THREE.MeshStandardMaterial({ color: "#141418", roughness: 0.88 });
  const headGlow = new THREE.MeshStandardMaterial({ color: "#fff5dc", emissive: "#ffe4a8", emissiveIntensity: 1.8 });
  const tailGlow = new THREE.MeshStandardMaterial({ color: "#ff4438", emissive: "#ff2a20", emissiveIntensity: 1.5 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 1.35), frame);
  deck.position.set(0, 0.22, 0);
  grp.add(deck);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 1.15), accent);
  strip.position.set(0, 0.27, 0);
  grp.add(strip);

  const wheelGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.11, 16);
  for (const wz of [-0.62, 0.62]) {
    const w = new THREE.Mesh(wheelGeo, tire);
    w.rotation.z = Math.PI / 2;
    w.position.set(0, 0.18, wz);
    grp.add(w);
  }

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 1.25, 10), frame);
  stem.position.set(0, 0.84, 0.54);
  stem.rotation.x = -0.14;
  grp.add(stem);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.68, 8), frame);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.44, 0.45);
  grp.add(bar);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.08), headGlow);
  head.position.set(0, 1.34, 0.55);
  grp.add(head);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.06), tailGlow);
  tail.position.set(0, 0.24, -0.7);
  grp.add(tail);

  return grp;
}

/** Code-built sleek electric bike with fat tires and downtube battery (no logos). */
export function buildEbikeMesh() {
  const grp = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: "#1f2228", roughness: 0.36, metalness: 0.68 });
  const battery = new THREE.MeshStandardMaterial({ color: "#323740", roughness: 0.42, metalness: 0.45 });
  const accent = new THREE.MeshStandardMaterial({ color: "#5ba8a0", roughness: 0.4, metalness: 0.3 });
  const tire = new THREE.MeshStandardMaterial({ color: "#141418", roughness: 0.88 });
  const saddleMat = new THREE.MeshStandardMaterial({ color: "#2b2420", roughness: 0.78 });
  const headGlow = new THREE.MeshStandardMaterial({ color: "#fff7e4", emissive: "#ffe8b8", emissiveIntensity: 2.0 });
  const tailGlow = new THREE.MeshStandardMaterial({ color: "#ff4438", emissive: "#ff2a20", emissiveIntensity: 1.6 });

  const wheelGeo = new THREE.TorusGeometry(0.36, 0.09, 10, 20);
  for (const wz of [-0.74, 0.74]) {
    const w = new THREE.Mesh(wheelGeo, tire);
    w.rotation.y = Math.PI / 2;
    w.position.set(0, 0.44, wz);
    grp.add(w);
  }

  const downtube = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 1.05), battery);
  downtube.position.set(0, 0.66, 0.18);
  downtube.rotation.x = -0.45;
  grp.add(downtube);
  const topTube = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.02), frame);
  topTube.position.set(0, 0.98, 0.08);
  grp.add(topTube);
  const rearStay = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.82), frame);
  rearStay.position.set(0, 0.66, -0.38);
  rearStay.rotation.x = 0.42;
  grp.add(rearStay);
  const fork = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.84, 0.09), accent);
  fork.position.set(0, 0.78, 0.66);
  fork.rotation.x = -0.22;
  grp.add(fork);

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.42), saddleMat);
  saddle.position.set(0, 1.08, -0.36);
  grp.add(saddle);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.78, 8), frame);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.24, 0.56);
  grp.add(bar);

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 12), headGlow);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, 1.12, 0.74);
  grp.add(head);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.07), tailGlow);
  tail.position.set(0, 0.98, -0.78);
  grp.add(tail);

  return grp;
}

/** Builds the two tucked-away Supercharger-styled charging posts for the city world. */
export function buildChargerPosts() {
  const grp = new THREE.Group();
  grp.name = "ride-chargers";
  for (const p of CHARGER_POSTS) {
    const post = buildChargerPostMesh();
    post.position.set(p.x, 0, p.z);
    post.rotation.y = p.yaw;
    grp.add(post);
  }
  return grp;
}

