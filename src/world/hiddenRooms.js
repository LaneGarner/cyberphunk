import * as THREE from "three";

// Three unmarked secret chambers hidden around the city (never shown on the map).
// Each room is discoverable by exploring off the beaten path and resonates with the
// emotional arc: peace -> curiosity -> mystery -> oneness.
export const HIDDEN_ROOMS = [
  {
    id: "secret-echo-vault",
    x: -112.0,
    y: 0.05,
    z: -118.5,
    radius: 5.5,
    tone: [196.0, 293.66, 392.0], // G3 - D4 - G4 open fifth resonance
    color: "#6ad8e8",
  },
  {
    id: "secret-sky-sanctuary",
    x: 92.0,
    y: 26.0,
    z: -92.0,
    radius: 6.5,
    tone: [220.0, 329.63, 440.0, 554.37], // A major 7th sky chord
    color: "#ffd088",
  },
  {
    id: "secret-oneness-atrium",
    x: 0.0,
    y: 0.05,
    z: -162.0,
    radius: 7.0,
    tone: [146.83, 220.0, 293.66, 369.99, 440.0], // D9 harmonic bloom
    color: "#e6a8ff",
  },
];

export function detectHiddenRoom(x, y, z) {
  for (const r of HIDDEN_ROOMS) {
    const dx = x - r.x;
    const dz = z - r.z;
    const dy = Math.abs(y - r.y);
    if (dx * dx + dz * dz <= r.radius * r.radius && dy < 4.5) return r;
  }
  return null;
}

export function buildHiddenRooms() {
  const grp = new THREE.Group();
  grp.name = "hidden-rooms";
  grp.userData.nonSolid = true;

  const animated = [];

  // 1. Secret Echo Vault (tucked behind the library's northwest stone garden)
  {
    const r = HIDDEN_ROOMS[0];
    const g = new THREE.Group();
    g.position.set(r.x, r.y, r.z);
    const stone = new THREE.MeshStandardMaterial({ color: "#1a222b", roughness: 0.72, metalness: 0.25 });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(r.color).multiplyScalar(1.35), transparent: true, opacity: 0.78, toneMapped: false });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(r.radius, 28), stone);
    floor.rotation.x = -Math.PI / 2;
    g.add(floor);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.4, 10), stone);
      col.position.set(Math.cos(a) * 4.4, 2.2, Math.sin(a) * 4.4);
      g.add(col);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.055, 10, 32), glow);
    ring.position.set(0, 2.2, 0);
    g.add(ring);
    const light = new THREE.PointLight(r.color, 20, 14, 1.5);
    light.position.set(0, 2.6, 0);
    g.add(light);
    animated.push({ obj: ring, speed: 0.45, axis: "y" });
    grp.add(g);
  }

  // 2. Secret Sky Sanctuary (floating glass pavilion high above the northeast skyline — reachable by hold-to-fly!)
  {
    const r = HIDDEN_ROOMS[1];
    const g = new THREE.Group();
    g.position.set(r.x, r.y, r.z);
    const deckMat = new THREE.MeshStandardMaterial({ color: "#e8e4dc", roughness: 0.35, metalness: 0.15 });
    const goldGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(r.color).multiplyScalar(1.4), transparent: true, opacity: 0.8, toneMapped: false });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(r.radius, r.radius * 0.92, 0.35, 32), deckMat);
    deck.position.y = -0.18;
    g.add(deck);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r.radius - 0.15, 0.06, 8, 40), goldGlow);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.04;
    g.add(rim);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), goldGlow);
    orb.position.set(0, 2.5, 0);
    g.add(orb);
    const light = new THREE.PointLight(r.color, 26, 18, 1.4);
    light.position.set(0, 3.0, 0);
    g.add(light);
    animated.push({ obj: orb, speed: 0.55, axis: "both" });
    grp.add(g);
  }

  // 3. Secret Oneness Atrium (beyond the northern horizon edge — a serene concentric mirror-pool & floating light rings)
  {
    const r = HIDDEN_ROOMS[2];
    const g = new THREE.Group();
    g.position.set(r.x, r.y, r.z);
    const mirror = new THREE.MeshStandardMaterial({ color: "#1c1828", roughness: 0.08, metalness: 0.92 });
    const violetGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(r.color).multiplyScalar(1.4), transparent: true, opacity: 0.72, toneMapped: false });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(r.radius, 36), mirror);
    pool.rotation.x = -Math.PI / 2;
    g.add(pool);
    for (let k = 0; k < 3; k++) {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(1.4 + k * 1.15, 0.045, 10, 40), violetGlow);
      halo.position.set(0, 2.6 + k * 0.4, 0);
      halo.rotation.x = Math.PI / 3 + k * 0.4;
      g.add(halo);
      animated.push({ obj: halo, speed: 0.25 + k * 0.14, axis: "both" });
    }
    const light = new THREE.PointLight(r.color, 28, 20, 1.4);
    light.position.set(0, 3.5, 0);
    g.add(light);
    grp.add(g);
  }

  return {
    group: grp,
    groundHeightAt(x, z, fromY = 0) {
      const sky = HIDDEN_ROOMS[1];
      const d2 = (x - sky.x) ** 2 + (z - sky.z) ** 2;
      if (d2 <= sky.radius * sky.radius && fromY >= sky.y - 2.5 && fromY !== Infinity) {
        return sky.y;
      }
      return null;
    },
    update(t, reducedMotion = false) {
      if (reducedMotion) return;
      for (const a of animated) {
        a.obj.rotation.y = t * a.speed;
        if (a.axis === "both") {
          a.obj.rotation.x = Math.sin(t * a.speed * 0.7) * 0.45;
        }
      }
    },
  };
}
