import * as THREE from "three";
import {
  sunburstTexture,
  tortoiseshellTexture,
  woodTexture,
  cymbalTexture,
  grilleClothTexture,
  pebbledTolexTexture,
  pebbleBumpTexture,
} from "./textures.js";

// All instrument geometry is 100% procedural Three.js (zero external models, zero trademarks/logos).
// Headstocks are original straight-tapered 6-in-line / 4-in-line outlines with every
// tuner on the bass (+Y) side: no scroll silhouette, no logos, no wordmarks.

let sharedMats = null;

export function resetInstrumentMaterials() {
  sharedMats = null;
}

export function getInstrumentMaterials() {
  if (sharedMats) return sharedMats;

  const sunburstMap = sunburstTexture();
  const tortoiseMap = tortoiseshellTexture();
  const rosewoodMap = woodTexture({ light: "#4a2718", dark: "#1d0d08", lines: 90, seed: 17 });
  const mapleMap = woodTexture({ light: "#e7c38a", dark: "#b6884a", lines: 55, seed: 23 });
  const walnutMap = woodTexture({ light: "#6b3c1f", dark: "#2b1408", lines: 70, seed: 41 });
  const cymbalMap = cymbalTexture();
  const tolexMap = pebbledTolexTexture();
  const tolexBump = pebbleBumpTexture();

  sharedMats = {
    sunburst: new THREE.MeshPhysicalMaterial({
      map: sunburstMap,
      roughness: 0.16,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
    }),
    olympicWhite: new THREE.MeshPhysicalMaterial({
      color: "#e6dbc4",
      roughness: 0.16,
      metalness: 0.03,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
    tortoiseshell: new THREE.MeshPhysicalMaterial({
      map: tortoiseMap,
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    }),
    mintPickguard: new THREE.MeshPhysicalMaterial({
      color: "#d4dfd0",
      roughness: 0.28,
      metalness: 0.02,
      clearcoat: 0.5,
      clearcoatRoughness: 0.18,
    }),
    creamPlastic: new THREE.MeshStandardMaterial({
      color: "#f0e2be",
      roughness: 0.32,
      metalness: 0.02,
    }),
    blackPlastic: new THREE.MeshStandardMaterial({
      color: "#151418",
      roughness: 0.35,
      metalness: 0.08,
    }),
    rosewood: new THREE.MeshStandardMaterial({
      map: rosewoodMap,
      roughness: 0.52,
      metalness: 0.02,
    }),
    maple: new THREE.MeshPhysicalMaterial({
      map: mapleMap,
      roughness: 0.3,
      metalness: 0.02,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
    }),
    walnut: new THREE.MeshPhysicalMaterial({
      map: walnutMap,
      roughness: 0.38,
      metalness: 0.04,
      clearcoat: 0.5,
      clearcoatRoughness: 0.22,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: "#eceef2",
      roughness: 0.12,
      metalness: 0.96,
    }),
    brushedAlum: new THREE.MeshStandardMaterial({
      color: "#cfd4dc",
      roughness: 0.32,
      metalness: 0.86,
    }),
    nickelString: new THREE.MeshStandardMaterial({
      color: "#dfe3ea",
      roughness: 0.22,
      metalness: 0.92,
    }),
    blackMetal: new THREE.MeshStandardMaterial({
      color: "#1c1a20",
      roughness: 0.4,
      metalness: 0.72,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: "#121114",
      roughness: 0.88,
      metalness: 0.02,
    }),
    pearl: new THREE.MeshPhysicalMaterial({
      color: "#f5f2e8",
      roughness: 0.18,
      metalness: 0.15,
      clearcoat: 0.8,
    }),
    drumShellRed: new THREE.MeshPhysicalMaterial({
      color: "#8f3a24",
      roughness: 0.16,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
    drumShellGold: new THREE.MeshPhysicalMaterial({
      color: "#d4a448",
      roughness: 0.2,
      metalness: 0.82,
      clearcoat: 0.8,
    }),
    drumHeadCoated: new THREE.MeshStandardMaterial({
      color: "#f2eadc",
      roughness: 0.72,
      metalness: 0.02,
    }),
    drumHeadFront: new THREE.MeshStandardMaterial({
      color: "#16131a",
      roughness: 0.38,
      metalness: 0.08,
    }),
    cymbal: new THREE.MeshStandardMaterial({
      map: cymbalMap,
      roughness: 0.24,
      metalness: 0.9,
      side: THREE.DoubleSide,
    }),
    whiteKey: new THREE.MeshPhysicalMaterial({
      color: "#f7f4ec",
      roughness: 0.18,
      metalness: 0.02,
      clearcoat: 0.7,
    }),
    blackKey: new THREE.MeshStandardMaterial({
      color: "#151418",
      roughness: 0.24,
      metalness: 0.08,
    }),
    tolex: new THREE.MeshStandardMaterial({
      map: tolexMap,
      bumpMap: tolexBump,
      bumpScale: 0.6,
      roughness: 0.74,
      metalness: 0.04,
    }),
    grilleWheat: new THREE.MeshStandardMaterial({
      map: grilleClothTexture({ base: "#4a3a26", thread: "#c9a874", cones: [[0.5, 0.5]] }),
      roughness: 0.88,
    }),
    grilleCab: new THREE.MeshStandardMaterial({
      map: grilleClothTexture({ base: "#2a2420", thread: "#b8a488" }),
      roughness: 0.86,
    }),
    piping: new THREE.MeshStandardMaterial({ color: "#efe2c6", roughness: 0.4, metalness: 0.02 }),
    leather: new THREE.MeshStandardMaterial({ color: "#2a1c16", roughness: 0.62, metalness: 0.02 }),
    jewel: new THREE.MeshStandardMaterial({
      color: "#ffb070",
      emissive: new THREE.Color("#ff7a2a"),
      emissiveIntensity: 3.2,
      roughness: 0.15,
      toneMapped: false,
    }),
  };

  return sharedMats;
}

// Normalizes UV coordinates on an ExtrudeGeometry to [0, 1] over its XY bounding box
// so radial finishes like 3-tone sunburst center cleanly on the body.
function normalizeExtrudeUVs(geo) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const dx = Math.max(1e-5, bb.max.x - bb.min.x);
  const dy = Math.max(1e-5, bb.max.y - bb.min.y);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / dx, (pos.getY(i) - bb.min.y) / dy);
  }
  uv.needsUpdate = true;
}

function addMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addString(parent, a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 6), mat);
  m.position.addVectors(a, b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(m);
}

// Tapered 3D trapezoid prism for guitar/bass neck and fretboard.
function taperedSlab(length, wStart, wEnd, thickness) {
  const s = new THREE.Shape();
  s.moveTo(0, -wStart / 2);
  s.lineTo(length, -wEnd / 2);
  s.lineTo(length, wEnd / 2);
  s.lineTo(0, wStart / 2);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: false,
  });
  return geo;
}

// Stadium / rounded-pill shape for single-coil pickup covers.
function pillShape(w, h) {
  const r = Math.min(w, h) * 0.45;
  const hw = w / 2;
  const hh = h / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

// Straight-tapered modern in-line headstock (original outline, not a scroll). All tuners
// sit along the bass (+Y) edge. Returns the tuner post positions from nut outward.
function buildInlineHeadstock(parent, M, { nutX, faceZ, wNut, count, length, spacing, firstPost, postR, keyW, thick }) {
  const tipBass = 0.024 + count * 0.0005;
  const bassEdge = (x) => wNut / 2 + 0.019 - (x - 0.03) * ((wNut / 2 + 0.019 - tipBass) / (length - 0.03));
  const hs = new THREE.Shape();
  hs.moveTo(0, -wNut / 2);
  hs.lineTo(length - 0.012, -0.006);
  hs.lineTo(length, tipBass - 0.004);
  hs.lineTo(length - 0.006, tipBass);
  hs.lineTo(0.03, wNut / 2 + 0.019);
  hs.quadraticCurveTo(0.008, wNut / 2 + 0.012, 0, wNut / 2);
  hs.closePath();
  const geo = new THREE.ExtrudeGeometry(hs, {
    depth: thick,
    bevelEnabled: true,
    bevelThickness: 0.0018,
    bevelSize: 0.0018,
    bevelSegments: 3,
    curveSegments: 16,
  });
  addMesh(parent, geo, M.maple, [nutX, 0, faceZ - 0.004]);

  const topZ = faceZ - 0.004 + thick + 0.0018;
  const posts = [];
  for (let i = 0; i < count; i++) {
    const lx = firstPost + i * spacing;
    const px = nutX + lx;
    const py = bassEdge(lx) - postR * 2.6;
    addMesh(parent, new THREE.CylinderGeometry(postR, postR, 0.016, 12), M.chrome, [px, py, topZ + 0.008], [Math.PI / 2, 0, 0]);
    addMesh(parent, new THREE.CylinderGeometry(postR * 1.6, postR * 1.6, 0.0022, 14), M.chrome, [px, py, topZ + 0.001], [Math.PI / 2, 0, 0], false);
    // Gear housing behind the headstock + shaft + key button past the bass edge
    addMesh(parent, new THREE.BoxGeometry(keyW * 0.9, 0.012, 0.012), M.chrome, [px, py + 0.004, faceZ - 0.012]);
    addMesh(parent, new THREE.CylinderGeometry(0.0018, 0.0018, 0.03, 8), M.chrome, [px, py + 0.02, faceZ - 0.012]);
    addMesh(parent, new THREE.BoxGeometry(keyW, keyW * 0.9, 0.005), M.chrome, [px, py + 0.036 + keyW * 0.3, faceZ - 0.012]);
    posts.push([px, py, topZ]);
  }
  return posts;
}

function contourShadeTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 128, 4, 64, 128, 128);
  grd.addColorStop(0, "rgba(255, 214, 150, 0.0)");
  grd.addColorStop(0.55, "rgba(40, 12, 6, 0.28)");
  grd.addColorStop(0.85, "rgba(255, 220, 170, 0.22)");
  grd.addColorStop(1, "rgba(0, 0, 0, 0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Simple adjustable floor stand for showing an instrument upright.
function uprightStand(M, height) {
  const grp = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    addMesh(grp, new THREE.CylinderGeometry(0.012, 0.012, 0.32, 8), M.blackMetal, [Math.cos(a) * 0.13, 0.04, Math.sin(a) * 0.13 - 0.06], [Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25]);
  }
  addMesh(grp, new THREE.CylinderGeometry(0.012, 0.014, height, 8), M.blackMetal, [0, height / 2, -0.06]);
  addMesh(grp, new THREE.BoxGeometry(0.26, 0.02, 0.07), M.rubber, [0, 0.16, 0.01]);
  addMesh(grp, new THREE.CylinderGeometry(0.02, 0.02, 0.05, 8), M.rubber, [0, height, -0.03], [Math.PI / 2, 0, 0]);
  return grp;
}

// Places an instrument either flat-ish on a low display stand or upright on a floor stand.
function mountInstrument(root, inst, M, scale, { mount, bodyLen, tailX, displayX }) {
  if (mount === "upright") {
    inst.rotation.set(-0.14, 0, Math.PI / 2);
    inst.position.set(0, -tailX * scale + 0.03 * scale, 0.02 * scale);
    inst.scale.setScalar(scale);
    root.add(inst);
    const stand = uprightStand(M, bodyLen * 1.9);
    stand.scale.setScalar(scale);
    root.add(stand);
    return;
  }
  inst.rotation.set(-Math.PI / 2 + 0.28, 0, 0);
  inst.position.set(displayX, 0.18, 0);
  inst.scale.setScalar(scale);
  root.add(inst);
  const stand = stageDisplayStand(scale * 0.42, scale * 0.34, M);
  stand.position.set(displayX * scale, 0, 0);
  root.add(stand);
}

// Sleek low velvet/metal display stand that tilts the instrument slightly toward the viewer.
function stageDisplayStand(width, depth, M) {
  const grp = new THREE.Group();
  addMesh(grp, new THREE.BoxGeometry(width, 0.08, depth), M.blackMetal, [0, 0.04, 0]);
  // Two angled support cradles
  for (const sx of [-width * 0.32, width * 0.32]) {
    addMesh(grp, new THREE.CylinderGeometry(0.055, 0.065, 0.72, 10), M.blackMetal, [sx, 0.38, -depth * 0.25], [0.22, 0, 0]);
    addMesh(grp, new THREE.CylinderGeometry(0.055, 0.065, 0.36, 10), M.blackMetal, [sx, 0.2, depth * 0.32], [-0.15, 0, 0]);
    addMesh(grp, new THREE.BoxGeometry(0.14, 0.07, depth * 0.65), M.rubber, [sx, 0.11, 0]);
  }
  return grp;
}

/**
 * Realistic Stratocaster-STYLE Electric Guitar (100% procedural, zero trademarks/logos).
 * Local coordinate system before stand tilt:
 *   +X = toward headstock (neck axis), -X = toward tail/lower bout
 *   +Y = bass side (upper horn), -Y = treble side (lower horn)
 *   +Z = front face (pickguard, strings, frets)
 * Scale 1.0 ~= 1.0m real guitar length (~0.99m). We pass scale ~ 5.5 for monumental stage scale.
 */
export function buildStratStyleGuitar(scale = 5.5, { mount = "display" } = {}) {
  const M = getInstrumentMaterials();
  const root = new THREE.Group();
  const guitar = new THREE.Group();

  // ---- 1. OFFSET DOUBLE-CUTAWAY BODY (Strat proportions: ~0.46m long x 0.32m wide x 0.045m thick) ----
  const body = new THREE.Shape();
  // Start at tail center (-0.23, 0), trace counter-clockwise: treble side (-Y) -> lower horn -> neck pocket -> upper horn (+Y) -> back to tail
  body.moveTo(-0.23, 0.0);
  // Lower bout, treble side (-Y)
  body.bezierCurveTo(-0.23, -0.115, -0.165, -0.162, -0.075, -0.16);
  // Treble waist (offset slightly forward compared to bass waist)
  body.bezierCurveTo(-0.01, -0.158, 0.01, -0.112, 0.048, -0.11);
  // Lower (treble) horn — shorter and sharper
  body.bezierCurveTo(0.095, -0.108, 0.145, -0.142, 0.168, -0.118);
  body.bezierCurveTo(0.184, -0.102, 0.165, -0.068, 0.138, -0.056);
  // Treble cutaway into neck pocket
  body.bezierCurveTo(0.112, -0.044, 0.105, -0.032, 0.125, -0.028);
  // Neck pocket end
  body.lineTo(0.125, 0.028);
  // Bass cutaway curving out to longer upper horn (+Y)
  body.bezierCurveTo(0.108, 0.034, 0.125, 0.052, 0.158, 0.062);
  // Upper (bass) horn — distinctively longer!
  body.bezierCurveTo(0.198, 0.075, 0.232, 0.108, 0.214, 0.134);
  body.bezierCurveTo(0.196, 0.158, 0.138, 0.146, 0.088, 0.122);
  // Bass waist (offset further back than treble waist)
  body.bezierCurveTo(0.035, 0.098, -0.015, 0.112, -0.058, 0.142);
  // Lower bout, bass side (+Y) back to tail
  body.bezierCurveTo(-0.12, 0.172, -0.23, 0.132, -0.23, 0.0);

  const bodyThick = 0.036;
  const bodyGeo = new THREE.ExtrudeGeometry(body, {
    depth: bodyThick,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.009,
    bevelSegments: 8,
    curveSegments: 56,
  });
  normalizeExtrudeUVs(bodyGeo);
  addMesh(guitar, bodyGeo, M.sunburst, [0, 0, 0]);

  // Sculpted forearm contour (front, bass-side lower bout) and belly cut (back) shading
  const shade = new THREE.MeshBasicMaterial({ map: contourShadeTexture(), transparent: true, depthWrite: false });
  const arm = addMesh(guitar, new THREE.CircleGeometry(0.11, 32, 0, Math.PI), shade, [-0.1, 0.098, bodyThick + 0.0092], [0, 0, 0.42], false);
  arm.renderOrder = 1;
  const belly = addMesh(guitar, new THREE.CircleGeometry(0.13, 32, 0, Math.PI), shade, [0.0, 0.07, -0.0092], [Math.PI, 0, 2.9], false);
  belly.renderOrder = 1;

  const faceZ = bodyThick + 0.008; // exact front face height of body

  // ---- 2. 3-PLY STRAT-STYLE PICKGUARD ----
  const pg = new THREE.Shape();
  pg.moveTo(-0.145, -0.038);
  // Sweep along treble lower bout around the 3 knobs
  pg.bezierCurveTo(-0.14, -0.105, -0.08, -0.138, -0.01, -0.125);
  // Curve up toward lower horn
  pg.bezierCurveTo(0.05, -0.112, 0.115, -0.116, 0.142, -0.098);
  pg.bezierCurveTo(0.154, -0.09, 0.136, -0.064, 0.114, -0.048);
  // Around neck pocket
  pg.lineTo(0.114, 0.032);
  // Sweep along bass side above neck/middle/bridge pickups
  pg.bezierCurveTo(0.095, 0.056, 0.045, 0.064, -0.025, 0.058);
  // Cut neatly around the tremolo bridge
  pg.bezierCurveTo(-0.075, 0.054, -0.095, 0.046, -0.104, 0.038);
  pg.lineTo(-0.104, -0.036);
  pg.bezierCurveTo(-0.115, -0.038, -0.135, -0.035, -0.145, -0.038);

  const pgBlackGeo = new THREE.ExtrudeGeometry(pg, { depth: 0.0018, bevelEnabled: false, curveSegments: 32 });
  const pgTopGeo = new THREE.ExtrudeGeometry(pg, { depth: 0.0022, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 32 });
  addMesh(guitar, pgBlackGeo, M.blackPlastic, [0, 0, faceZ]);
  addMesh(guitar, pgTopGeo, M.mintPickguard, [0, 0, faceZ + 0.0016]);
  const pgZ = faceZ + 0.0046;

  // Tiny chrome pickguard mounting screws
  const screwCoords = [
    [0.128, -0.092], [0.065, -0.106], [-0.015, -0.116], [-0.095, -0.114],
    [-0.134, -0.058], [-0.088, 0.042], [0.01, 0.052], [0.095, 0.044],
  ];
  const screwGeo = new THREE.CylinderGeometry(0.0024, 0.0024, 0.0016, 8);
  for (const [sx, sy] of screwCoords) {
    addMesh(guitar, screwGeo, M.chrome, [sx, sy, pgZ + 0.0006], [Math.PI / 2, 0, 0], false);
  }

  // ---- 3. THREE SINGLE-COIL PICKUPS (neck, middle, angled bridge) ----
  const pickupSpec = [
    { x: 0.082, y: 0.0, rotZ: 0 },
    { x: 0.022, y: 0.0, rotZ: 0 },
    { x: -0.042, y: -0.002, rotZ: -0.17 }, // classic slanted bridge pickup!
  ];
  const puCoverGeo = new THREE.ExtrudeGeometry(pillShape(0.018, 0.072), {
    depth: 0.009,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.001,
    bevelSegments: 2,
  });
  const poleGeo = new THREE.CylinderGeometry(0.0024, 0.0024, 0.003, 10);

  for (const p of pickupSpec) {
    const puGrp = new THREE.Group();
    puGrp.position.set(p.x, p.y, pgZ);
    puGrp.rotation.z = p.rotZ;
    addMesh(puGrp, puCoverGeo, M.creamPlastic, [0, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const py = -0.025 + i * 0.01;
      addMesh(puGrp, poleGeo, M.chrome, [0, py, 0.0102], [Math.PI / 2, 0, 0], false);
    }
    guitar.add(puGrp);
  }

  // ---- 4. SYNCHRONIZED CHROME TREMOLO BRIDGE + 6 SADDLES + WHAMMY BAR ----
  const bridgeX = -0.118;
  // Baseplate
  addMesh(guitar, new THREE.BoxGeometry(0.044, 0.082, 0.004), M.chrome, [bridgeX, 0, faceZ + 0.003]);
  // 6 individual bent-steel saddles
  for (let i = 0; i < 6; i++) {
    const sy = -0.0265 + i * 0.0106;
    const stagger = (i % 3) * 0.0025;
    addMesh(guitar, new THREE.BoxGeometry(0.019, 0.0088, 0.008), M.chrome, [bridgeX - 0.004 + stagger, sy, faceZ + 0.009]);
  }
  // Curved chrome whammy bar (tremolo arm) with cream tip
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(bridgeX - 0.006, -0.032, faceZ + 0.006),
    new THREE.Vector3(bridgeX - 0.012, -0.032, faceZ + 0.032),
    new THREE.Vector3(bridgeX - 0.085, -0.048, faceZ + 0.048),
    new THREE.Vector3(bridgeX - 0.145, -0.056, faceZ + 0.044),
  ]);
  addMesh(guitar, new THREE.TubeGeometry(armCurve, 20, 0.0026, 8, false), M.chrome);
  addMesh(guitar, new THREE.CylinderGeometry(0.0042, 0.0038, 0.024, 10), M.creamPlastic, [bridgeX - 0.155, -0.058, faceZ + 0.043], [0, 0, Math.PI / 2 - 0.12]);

  // ---- 5. CONTROLS: 5-WAY SELECTOR SWITCH, 3 SKIRTED KNOBS, BOAT OUTPUT JACK ----
  // 5-way switch slot + lever + cream tip
  addMesh(guitar, new THREE.BoxGeometry(0.038, 0.004, 0.002), M.blackPlastic, [-0.062, -0.095, pgZ + 0.001], [0, 0, 0.18]);
  addMesh(guitar, new THREE.BoxGeometry(0.004, 0.003, 0.014), M.chrome, [-0.06, -0.095, pgZ + 0.008], [0, 0.25, 0.18]);
  addMesh(guitar, new THREE.BoxGeometry(0.011, 0.006, 0.01), M.creamPlastic, [-0.057, -0.095, pgZ + 0.015], [0, 0.25, 0.18]);

  // 3 cream Strat-style skirted knobs (Vol, Tone, Tone)
  const knobCoords = [
    [-0.044, -0.062],
    [-0.078, -0.078],
    [-0.112, -0.092],
  ];
  for (const [kx, ky] of knobCoords) {
    addMesh(guitar, new THREE.CylinderGeometry(0.011, 0.013, 0.011, 18), M.creamPlastic, [kx, ky, pgZ + 0.006], [Math.PI / 2, 0, 0]);
    addMesh(guitar, new THREE.CylinderGeometry(0.009, 0.009, 0.0015, 18), M.chrome, [kx, ky, pgZ + 0.0118], [Math.PI / 2, 0, 0], false);
  }

  // Recessed angled chrome boat-style output jack plate on lower treble body
  const jackGrp = new THREE.Group();
  jackGrp.position.set(-0.145, -0.105, faceZ + 0.002);
  jackGrp.rotation.z = 0.55;
  addMesh(jackGrp, new THREE.ExtrudeGeometry(pillShape(0.022, 0.064), { depth: 0.003, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 2 }), M.chrome, [0, 0, 0]);
  addMesh(jackGrp, new THREE.CylinderGeometry(0.0065, 0.0065, 0.006, 12), M.blackMetal, [0, 0, 0.003], [Math.PI / 2, 0, 0]);
  guitar.add(jackGrp);

  // ---- 6. NECK, ROSEWOOD FRETBOARD, 22 FRETS, DOT INLAYS, NUT ----
  const scaleLen = 0.648; // real 25.5" Strat scale length in meters!
  const nutX = bridgeX + scaleLen; // ~0.530
  const neckStartX = 0.112;
  const neckLen = nutX - neckStartX;
  const wHeel = 0.056;
  const wNut = 0.042;

  // Maple neck shaft
  const neckGeo = taperedSlab(neckLen + 0.01, wHeel, wNut, 0.018);
  addMesh(guitar, neckGeo, M.maple, [neckStartX, 0, faceZ - 0.008]);

  // Rosewood fretboard sitting cleanly on top of the maple neck
  const fbGeo = taperedSlab(neckLen, wHeel - 0.001, wNut, 0.0055);
  addMesh(guitar, fbGeo, M.rosewood, [neckStartX, 0, faceZ + 0.01]);
  const fbTopZ = faceZ + 0.0155;

  // Bone nut
  addMesh(guitar, new THREE.BoxGeometry(0.005, wNut + 0.001, 0.005), M.creamPlastic, [nutX, 0, fbTopZ + 0.002]);

  // 22 nickel frets using exact 12-TET spacing from nut toward bridge
  const dotFrets = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
  let prevFretX = nutX;
  for (let n = 1; n <= 22; n++) {
    const distFromNut = scaleLen * (1 - Math.pow(2, -n / 12));
    const fx = nutX - distFromNut;
    if (fx < neckStartX + 0.006) break;
    const t = (fx - neckStartX) / neckLen;
    const wAtFret = wHeel + (wNut - wHeel) * t;
    addMesh(guitar, new THREE.BoxGeometry(0.0022, wAtFret - 0.002, 0.0018), M.chrome, [fx, 0, fbTopZ + 0.0009], [0, 0, 0], false);

    // Pearl dot inlays centered between fret n-1 and fret n
    const midX = (prevFretX + fx) * 0.5;
    if (dotFrets.has(n)) {
      addMesh(guitar, new THREE.CylinderGeometry(0.0032, 0.0032, 0.0012, 12), M.pearl, [midX, 0, fbTopZ + 0.0004], [Math.PI / 2, 0, 0], false);
    } else if (n === 12) {
      addMesh(guitar, new THREE.CylinderGeometry(0.0032, 0.0032, 0.0012, 12), M.pearl, [midX, -0.011, fbTopZ + 0.0004], [Math.PI / 2, 0, 0], false);
      addMesh(guitar, new THREE.CylinderGeometry(0.0032, 0.0032, 0.0012, 12), M.pearl, [midX, 0.011, fbTopZ + 0.0004], [Math.PI / 2, 0, 0], false);
    }
    prevFretX = fx;
  }

  // ---- 7. STRAIGHT-TAPERED 6-IN-LINE HEADSTOCK (ORIGINAL OUTLINE, ZERO LOGOS) ----
  const posts = buildInlineHeadstock(guitar, M, {
    nutX,
    faceZ,
    wNut,
    count: 6,
    length: 0.19,
    spacing: 0.0255,
    firstPost: 0.04,
    postR: 0.0034,
    keyW: 0.014,
    thick: 0.014,
  });
  // String tree holding the B and high-e strings down
  addMesh(guitar, new THREE.CylinderGeometry(0.003, 0.003, 0.012, 8), M.chrome, [nutX + 0.075, -0.003, faceZ + 0.017], [0, 0, Math.PI / 2]);

  // ---- 8. SIX GRADUATED NICKEL STRINGS (saddles -> nut -> in-line posts) ----
  // i = 0 is low E on the +Y bass side, wound to the post nearest the nut.
  const stringZ = fbTopZ + 0.0042;
  for (let i = 0; i < 6; i++) {
    const syBridge = 0.0265 - i * 0.0106;
    const syNut = 0.0175 - i * 0.007;
    const radius = 0.0014 - i * 0.00014;
    const [postX, postY, postZ] = posts[i];
    const p0 = new THREE.Vector3(bridgeX - 0.004, syBridge, faceZ + 0.0135);
    const p1 = new THREE.Vector3(nutX, syNut, stringZ);
    const p2 = new THREE.Vector3(postX, postY, postZ + 0.008);
    addString(guitar, p0, p1, radius, M.nickelString);
    addString(guitar, p1, p2, radius, M.nickelString);
  }

  // ---- 9. CHROME STRAP BUTTONS ----
  addMesh(guitar, new THREE.CylinderGeometry(0.006, 0.005, 0.01, 12), M.chrome, [-0.238, 0, bodyThick * 0.5], [0, 0, Math.PI / 2]);
  addMesh(guitar, new THREE.CylinderGeometry(0.006, 0.005, 0.01, 12), M.chrome, [0.224, 0.132, bodyThick * 0.5], [0, 0, Math.PI / 2 - 0.5]);

  mountInstrument(root, guitar, M, scale, { mount, bodyLen: 0.46, tailX: -0.238, displayX: -0.08 });
  return root;
}

/**
 * Realistic Precision-Bass-STYLE Electric Bass (100% procedural, zero trademarks/logos).
 * Vintage Olympic Cream-White gloss clearcoat + tortoiseshell pickguard + staggered split-coil pickup
 * + 20 frets + straight-tapered 4-in-line headstock + 4 thick wound bass strings.
 */
export function buildPBassStyleBass(scale = 5.6, { mount = "display" } = {}) {
  const M = getInstrumentMaterials();
  const root = new THREE.Group();
  const bass = new THREE.Group();

  // ---- 1. OFFSET DOUBLE-CUTAWAY P-BASS BODY (~0.51m long x 0.335m wide) ----
  const body = new THREE.Shape();
  body.moveTo(-0.255, 0.0);
  // Lower bout, treble side (-Y)
  body.bezierCurveTo(-0.255, -0.125, -0.18, -0.17, -0.08, -0.168);
  // Treble waist
  body.bezierCurveTo(-0.01, -0.165, 0.015, -0.118, 0.055, -0.116);
  // Lower (treble) horn
  body.bezierCurveTo(0.105, -0.114, 0.155, -0.148, 0.178, -0.122);
  body.bezierCurveTo(0.194, -0.104, 0.172, -0.068, 0.142, -0.056);
  // Treble cutaway to neck pocket
  body.bezierCurveTo(0.116, -0.044, 0.11, -0.033, 0.132, -0.03);
  body.lineTo(0.132, 0.03);
  // Bass cutaway curving into long P-bass upper horn (+Y)
  body.bezierCurveTo(0.114, 0.036, 0.135, 0.055, 0.172, 0.066);
  body.bezierCurveTo(0.222, 0.082, 0.262, 0.116, 0.242, 0.142);
  body.bezierCurveTo(0.222, 0.166, 0.156, 0.154, 0.1, 0.128);
  // Bass waist
  body.bezierCurveTo(0.04, 0.102, -0.015, 0.118, -0.065, 0.15);
  // Lower bout, bass side (+Y) back to tail
  body.bezierCurveTo(-0.135, 0.182, -0.255, 0.142, -0.255, 0.0);

  const bodyThick = 0.04;
  const bodyGeo = new THREE.ExtrudeGeometry(body, {
    depth: bodyThick,
    bevelEnabled: true,
    bevelThickness: 0.0085,
    bevelSize: 0.0085,
    bevelSegments: 5,
    curveSegments: 44,
  });
  normalizeExtrudeUVs(bodyGeo);
  addMesh(bass, bodyGeo, M.olympicWhite, [0, 0, 0]);

  const faceZ = bodyThick + 0.0085;

  // ---- 2. CLASSIC TORTOISESHELL P-BASS PICKGUARD ----
  const pg = new THREE.Shape();
  pg.moveTo(-0.155, -0.095);
  // Lower control wing sweeping forward
  pg.bezierCurveTo(-0.12, -0.146, -0.045, -0.145, 0.015, -0.122);
  // Curve along treble horn
  pg.bezierCurveTo(0.07, -0.106, 0.125, -0.116, 0.152, -0.1);
  pg.bezierCurveTo(0.164, -0.092, 0.144, -0.064, 0.12, -0.048);
  // Around neck pocket
  pg.lineTo(0.12, 0.036);
  // Sweep out into upper horn
  pg.bezierCurveTo(0.145, 0.056, 0.195, 0.088, 0.182, 0.11);
  pg.bezierCurveTo(0.168, 0.128, 0.115, 0.104, 0.065, 0.084);
  // Sweep back down past split-coil pickup
  pg.bezierCurveTo(0.01, 0.065, -0.03, 0.054, -0.052, 0.036);
  pg.bezierCurveTo(-0.072, 0.016, -0.076, -0.025, -0.1, -0.058);
  pg.bezierCurveTo(-0.122, -0.084, -0.168, -0.074, -0.155, -0.095);

  const pgWhiteGeo = new THREE.ExtrudeGeometry(pg, { depth: 0.0018, bevelEnabled: false, curveSegments: 32 });
  const pgTortGeo = new THREE.ExtrudeGeometry(pg, { depth: 0.0024, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 32 });
  normalizeExtrudeUVs(pgTortGeo);
  addMesh(bass, pgWhiteGeo, M.creamPlastic, [0, 0, faceZ]);
  addMesh(bass, pgTortGeo, M.tortoiseshell, [0, 0, faceZ + 0.0016]);
  const pgZ = faceZ + 0.0048;

  // ---- 3. SIGNATURE STAGGERED SPLIT-COIL P-BASS PICKUP ----
  // Upper half (E & A strings, +Y side, closer to neck)
  // Lower half (D & G strings, -Y side, shifted toward bridge)
  const splitHalfGeo = new THREE.BoxGeometry(0.028, 0.056, 0.014);
  const bassPoleGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 0.0035, 10);

  // Bass half (E & A)
  const puUpperX = -0.002;
  const puUpperY = 0.019;
  addMesh(bass, splitHalfGeo, M.blackPlastic, [puUpperX, puUpperY, pgZ + 0.006]);
  for (const py of [0.006, 0.015, 0.024, 0.033]) {
    addMesh(bass, bassPoleGeo, M.chrome, [puUpperX, py, pgZ + 0.0135], [Math.PI / 2, 0, 0], false);
  }

  // Treble half (D & G) — shifted toward bridge!
  const puLowerX = -0.036;
  const puLowerY = -0.019;
  addMesh(bass, splitHalfGeo, M.blackPlastic, [puLowerX, puLowerY, pgZ + 0.006]);
  for (const py of [-0.033, -0.024, -0.015, -0.006]) {
    addMesh(bass, bassPoleGeo, M.chrome, [puLowerX, py, pgZ + 0.0135], [Math.PI / 2, 0, 0], false);
  }

  // ---- 4. HEAVY 4-SADDLE CHROME BASS BRIDGE ----
  const bridgeX = -0.175;
  addMesh(bass, new THREE.BoxGeometry(0.054, 0.088, 0.005), M.chrome, [bridgeX, 0, faceZ + 0.0035]);
  addMesh(bass, new THREE.BoxGeometry(0.012, 0.088, 0.014), M.chrome, [bridgeX - 0.021, 0, faceZ + 0.009]);
  for (let i = 0; i < 4; i++) {
    const sy = 0.0285 - i * 0.019;
    addMesh(bass, new THREE.CylinderGeometry(0.0062, 0.0062, 0.015, 12), M.chrome, [bridgeX + 0.004 - i * 0.0018, sy, faceZ + 0.011]);
  }

  // ---- 5. CONTROLS: 2 KNURLED CHROME FLAT-TOP KNOBS + OUTPUT JACK ON PICKGUARD ----
  for (const [kx, ky] of [[-0.068, -0.088], [-0.106, -0.104]]) {
    addMesh(bass, new THREE.CylinderGeometry(0.0115, 0.0115, 0.015, 20), M.chrome, [kx, ky, pgZ + 0.0075], [Math.PI / 2, 0, 0]);
  }
  // Chrome output jack nut on lower pickguard tail
  addMesh(bass, new THREE.CylinderGeometry(0.007, 0.007, 0.006, 8), M.chrome, [-0.142, -0.095, pgZ + 0.003], [Math.PI / 2, 0, 0]);
  addMesh(bass, new THREE.CylinderGeometry(0.004, 0.004, 0.007, 10), M.blackMetal, [-0.142, -0.095, pgZ + 0.0035], [Math.PI / 2, 0, 0]);

  // ---- 6. LONG-SCALE MAPLE NECK + ROSEWOOD FRETBOARD + 20 FRETS ----
  const scaleLen = 0.864; // real 34" P-Bass scale length in meters!
  const nutX = bridgeX + scaleLen; // ~0.689
  const neckStartX = 0.12;
  const neckLen = nutX - neckStartX;
  const wHeel = 0.062;
  const wNut = 0.041;

  const neckGeo = taperedSlab(neckLen + 0.01, wHeel, wNut, 0.02);
  addMesh(bass, neckGeo, M.maple, [neckStartX, 0, faceZ - 0.009]);

  const fbGeo = taperedSlab(neckLen, wHeel - 0.001, wNut, 0.006);
  addMesh(bass, fbGeo, M.rosewood, [neckStartX, 0, faceZ + 0.011]);
  const fbTopZ = faceZ + 0.017;

  // Bone nut
  addMesh(bass, new THREE.BoxGeometry(0.006, wNut + 0.001, 0.006), M.creamPlastic, [nutX, 0, fbTopZ + 0.0025]);

  // 20 nickel frets using exact 12-TET spacing
  const dotFrets = new Set([3, 5, 7, 9, 15, 17, 19]);
  let prevFretX = nutX;
  for (let n = 1; n <= 20; n++) {
    const distFromNut = scaleLen * (1 - Math.pow(2, -n / 12));
    const fx = nutX - distFromNut;
    if (fx < neckStartX + 0.006) break;
    const t = (fx - neckStartX) / neckLen;
    const wAtFret = wHeel + (wNut - wHeel) * t;
    addMesh(bass, new THREE.BoxGeometry(0.0026, wAtFret - 0.002, 0.002), M.chrome, [fx, 0, fbTopZ + 0.001], [0, 0, 0], false);

    const midX = (prevFretX + fx) * 0.5;
    if (dotFrets.has(n)) {
      addMesh(bass, new THREE.CylinderGeometry(0.0038, 0.0038, 0.0012, 12), M.pearl, [midX, 0, fbTopZ + 0.0005], [Math.PI / 2, 0, 0], false);
    } else if (n === 12) {
      addMesh(bass, new THREE.CylinderGeometry(0.0038, 0.0038, 0.0012, 12), M.pearl, [midX, -0.012, fbTopZ + 0.0005], [Math.PI / 2, 0, 0], false);
      addMesh(bass, new THREE.CylinderGeometry(0.0038, 0.0038, 0.0012, 12), M.pearl, [midX, 0.012, fbTopZ + 0.0005], [Math.PI / 2, 0, 0], false);
    }
    prevFretX = fx;
  }

  // ---- 7. STRAIGHT-TAPERED 4-IN-LINE BASS HEADSTOCK (ORIGINAL OUTLINE, ZERO LOGOS) ----
  const posts = buildInlineHeadstock(bass, M, {
    nutX,
    faceZ,
    wNut,
    count: 4,
    length: 0.2,
    spacing: 0.042,
    firstPost: 0.045,
    postR: 0.0062,
    keyW: 0.024,
    thick: 0.016,
  });
  addMesh(bass, new THREE.CylinderGeometry(0.004, 0.004, 0.016, 8), M.chrome, [nutX + 0.09, -0.004, faceZ + 0.02], [0, 0, Math.PI / 2]);

  // ---- 8. FOUR THICK WOUND BASS STRINGS (E, A, D, G -> posts from nut outward) ----
  const stringZ = fbTopZ + 0.0055;
  for (let i = 0; i < 4; i++) {
    const syBridge = 0.0285 - i * 0.019;
    const syNut = 0.0165 - i * 0.011;
    const radius = 0.0027 - i * 0.00038;
    const [postX, postY, postZ] = posts[i];
    const p0 = new THREE.Vector3(bridgeX + 0.004, syBridge, faceZ + 0.0165);
    const p1 = new THREE.Vector3(nutX, syNut, stringZ);
    const p2 = new THREE.Vector3(postX, postY, postZ + 0.01);
    addString(bass, p0, p1, radius, M.nickelString);
    addString(bass, p1, p2, radius, M.nickelString);
  }

  // Chrome strap buttons
  addMesh(bass, new THREE.CylinderGeometry(0.007, 0.006, 0.011, 12), M.chrome, [-0.264, 0, bodyThick * 0.5], [0, 0, Math.PI / 2]);
  addMesh(bass, new THREE.CylinderGeometry(0.007, 0.006, 0.011, 12), M.chrome, [0.252, 0.142, bodyThick * 0.5], [0, 0, Math.PI / 2 - 0.5]);

  mountInstrument(root, bass, M, scale, { mount, bodyLen: 0.51, tailX: -0.264, displayX: -0.14 });
  return root;
}

// ---- REALISTIC DRUM KIT ----
function buildDrumShell({ r, h, shellMat, lugs = 8, frontBlack = false }, M) {
  const grp = new THREE.Group();
  // Shell cylinder
  addMesh(grp, new THREE.CylinderGeometry(r, r, h, 36, 1, true), shellMat);
  // Top & bottom heads
  addMesh(grp, new THREE.CylinderGeometry(r * 0.985, r * 0.985, 0.04, 36), M.drumHeadCoated, [0, h / 2 - 0.02, 0]);
  addMesh(grp, new THREE.CylinderGeometry(r * 0.985, r * 0.985, 0.04, 36), frontBlack ? M.drumHeadFront : M.drumHeadCoated, [0, -h / 2 + 0.02, 0]);
  // Chrome tension hoops
  for (const sy of [-h / 2, h / 2]) {
    addMesh(grp, new THREE.TorusGeometry(r + 0.03, 0.055, 10, 36), M.chrome, [0, sy, 0], [Math.PI / 2, 0, 0]);
  }
  // Chrome lugs + tension rods
  for (let i = 0; i < lugs; i++) {
    const a = (i / lugs) * Math.PI * 2;
    const lx = Math.cos(a) * (r + 0.04);
    const lz = Math.sin(a) * (r + 0.04);
    addMesh(grp, new THREE.BoxGeometry(0.11, h * 0.24, 0.11), M.chrome, [lx, 0, lz], [0, -a, 0], false);
    addMesh(grp, new THREE.CylinderGeometry(0.018, 0.018, h * 0.94, 6), M.chrome, [Math.cos(a) * (r + 0.055), 0, Math.sin(a) * (r + 0.055)], [0, 0, 0], false);
  }
  return grp;
}

function buildCymbalStand(height, radius, tilt, M, isHiHat = false) {
  const grp = new THREE.Group();
  // Tripod legs
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const leg = addMesh(grp, new THREE.CylinderGeometry(0.045, 0.045, 1.5, 8), M.chrome, [Math.cos(a) * 0.55, 0.45, Math.sin(a) * 0.55]);
    leg.rotation.z = Math.cos(a) * 0.72;
    leg.rotation.x = -Math.sin(a) * 0.72;
  }
  // Vertical chrome tube
  addMesh(grp, new THREE.CylinderGeometry(0.05, 0.065, height, 10), M.chrome, [0, height / 2 + 0.3, 0]);
  // Cymbal profile using LatheGeometry for realistic bell + bow taper!
  const pts = [
    new THREE.Vector2(0.04, 0.18),
    new THREE.Vector2(radius * 0.18, 0.17),
    new THREE.Vector2(radius * 0.25, 0.06),
    new THREE.Vector2(radius * 0.65, 0.025),
    new THREE.Vector2(radius, -0.02),
  ];
  const cymGeo = new THREE.LatheGeometry(pts, 40);
  const cym = addMesh(grp, cymGeo, M.cymbal, [0, height + 0.28, 0], [tilt, 0, 0]);
  if (isHiHat) {
    const bottom = addMesh(grp, cymGeo, M.cymbal, [0, height + 0.16, 0], [Math.PI, 0, 0]);
    bottom.scale.set(1, 0.85, 1);
  }
  // Felt washer + wingnut
  addMesh(grp, new THREE.CylinderGeometry(0.08, 0.08, 0.12, 10), M.rubber, [0, height + 0.45, 0], [tilt, 0, 0]);
  return grp;
}

export function buildDrumKit() {
  const M = getInstrumentMaterials();
  const grp = new THREE.Group();

  // 22" Kick drum
  const kick = buildDrumShell({ r: 2.35, h: 2.1, shellMat: M.drumShellRed, lugs: 10, frontBlack: true }, M);
  kick.rotation.x = Math.PI / 2;
  kick.position.set(0, 2.4, -0.8);
  grp.add(kick);
  // Kick spurs
  for (const sx of [-1, 1]) {
    addMesh(grp, new THREE.CylinderGeometry(0.05, 0.04, 2.2, 8), M.chrome, [sx * 2.15, 0.9, -0.2], [0.25, 0, sx * -0.45]);
  }
  // Tom mount post rising out of kick drum
  addMesh(grp, new THREE.CylinderGeometry(0.08, 0.08, 1.5, 10), M.chrome, [0, 5.1, -0.8]);

  // 2 Mounted Rack Toms angled toward drummer
  const tom1 = buildDrumShell({ r: 1.25, h: 1.15, shellMat: M.drumShellRed, lugs: 6 }, M);
  tom1.position.set(-1.35, 5.2, -0.6);
  tom1.rotation.set(0.32, 0, 0.15);
  grp.add(tom1);

  const tom2 = buildDrumShell({ r: 1.4, h: 1.25, shellMat: M.drumShellRed, lugs: 6 }, M);
  tom2.position.set(1.45, 5.1, -0.6);
  tom2.rotation.set(0.32, 0, -0.15);
  grp.add(tom2);

  // 14" Brass/Chrome Snare Drum on Tripod Stand
  const snare = buildDrumShell({ r: 1.45, h: 0.72, shellMat: M.drumShellGold, lugs: 8 }, M);
  snare.position.set(-3.1, 2.55, 1.7);
  snare.rotation.set(0.12, 0, 0.08);
  grp.add(snare);
  addMesh(grp, new THREE.CylinderGeometry(0.06, 0.07, 2.1, 10), M.chrome, [-3.1, 1.1, 1.7]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = addMesh(grp, new THREE.CylinderGeometry(0.04, 0.04, 1.2, 8), M.chrome, [-3.1 + Math.cos(a) * 0.45, 0.35, 1.7 + Math.sin(a) * 0.45]);
    leg.rotation.z = Math.cos(a) * 0.75;
    leg.rotation.x = -Math.sin(a) * 0.75;
  }

  // 16" Floor Tom on 3 Chrome Legs
  const floor = buildDrumShell({ r: 1.75, h: 1.85, shellMat: M.drumShellRed, lugs: 8 }, M);
  floor.position.set(3.55, 2.05, 1.1);
  grp.add(floor);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    addMesh(grp, new THREE.CylinderGeometry(0.045, 0.04, 2.1, 8), M.chrome, [3.55 + Math.cos(a) * 1.82, 1.05, 1.1 + Math.sin(a) * 1.82]);
  }

  // Hi-Hat, Crash, Ride cymbals
  const hh = buildCymbalStand(3.6, 1.35, 0.04, M, true);
  hh.position.set(-4.85, 0, 0.3);
  grp.add(hh);

  const crash = buildCymbalStand(5.6, 1.95, 0.28, M);
  crash.position.set(-3.4, 0, -2.8);
  grp.add(crash);

  const ride = buildCymbalStand(4.9, 2.35, 0.22, M);
  ride.position.set(4.5, 0, -2.2);
  grp.add(ride);

  // Drum throne
  addMesh(grp, new THREE.CylinderGeometry(0.88, 0.88, 0.38, 24), M.rubber, [0, 1.85, 3.6]);
  addMesh(grp, new THREE.CylinderGeometry(0.08, 0.09, 1.7, 10), M.chrome, [0, 0.9, 3.6]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = addMesh(grp, new THREE.CylinderGeometry(0.04, 0.04, 1.1, 8), M.chrome, [Math.cos(a) * 0.42, 0.32, 3.6 + Math.sin(a) * 0.42]);
    leg.rotation.z = Math.cos(a) * 0.72;
    leg.rotation.x = -Math.sin(a) * 0.72;
  }

  return grp;
}

// ---- REALISTIC STAGE ELECTRIC PIANO (Rhodes-style silhouette, zero logos) ----
function buildKeybed(numWhiteKeys, keyWidth, keyDepth, M) {
  const grp = new THREE.Group();
  const totalW = numWhiteKeys * keyWidth;
  const startX = -totalW / 2 + keyWidth / 2;
  const blackPattern = [1, 1, 0, 1, 1, 1, 0]; // C# D# _ F# G# A# _

  const whiteGeo = new THREE.BoxGeometry(keyWidth * 0.91, 0.14, keyDepth);
  const blackGeo = new THREE.BoxGeometry(keyWidth * 0.56, 0.16, keyDepth * 0.62);

  for (let i = 0; i < numWhiteKeys; i++) {
    const x = startX + i * keyWidth;
    addMesh(grp, whiteGeo, M.whiteKey, [x, 0, 0], [0, 0, 0], false);
    if (i < numWhiteKeys - 1 && blackPattern[i % 7]) {
      addMesh(grp, blackGeo, M.blackKey, [x + keyWidth * 0.5, 0.08, -keyDepth * 0.19], [0, 0, 0], false);
    }
  }
  return grp;
}

export function buildElectricPiano(scale = 1.65) {
  const M = getInstrumentMaterials();
  const grp = new THREE.Group();
  const W = 5.4;
  const D = 2.4;
  const legH = 2.4;

  // 4 angled brushed-chrome tubular legs + cross-braces
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addMesh(grp, new THREE.CylinderGeometry(0.065, 0.055, legH + 0.15, 10), M.chrome, [sx * (W * 0.43), legH * 0.5, sz * (D * 0.38)], [sz * -0.1, 0, sx * 0.1]);
    }
  }
  // Sustain pedal + vertical chrome push-rod
  addMesh(grp, new THREE.BoxGeometry(0.45, 0.12, 0.9), M.chrome, [0, 0.06, 0.15]);
  addMesh(grp, new THREE.CylinderGeometry(0.035, 0.035, legH, 8), M.chrome, [0, legH * 0.5, 0]);

  // Lower tolex harp case
  addMesh(grp, new THREE.BoxGeometry(W, 0.62, D), M.tolex, [0, legH + 0.31, 0]);
  // Chrome corner protectors
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addMesh(grp, new THREE.BoxGeometry(0.18, 0.66, 0.18), M.chrome, [sx * (W / 2 - 0.06), legH + 0.31, sz * (D / 2 - 0.06)], [0, 0, 0], false);
    }
  }

  // Curved matte fiberglass top lid (iconic rounded-back Rhodes-style silhouette)
  const lid = new THREE.Shape();
  lid.moveTo(-D * 0.5, 0);
  lid.lineTo(D * 0.16, 0);
  lid.quadraticCurveTo(D * 0.16, 0.66, -D * 0.08, 0.68);
  lid.lineTo(-D * 0.38, 0.66);
  lid.quadraticCurveTo(-D * 0.5, 0.62, -D * 0.5, 0);
  const lidGeo = new THREE.ExtrudeGeometry(lid, {
    depth: W - 0.12,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  lidGeo.rotateY(-Math.PI / 2);
  addMesh(grp, lidGeo, M.blackPlastic, [(W - 0.12) / 2, legH + 0.62, 0]);

  // Brushed aluminum control rail + volume/tone/vibrato knobs (no brand logos)
  addMesh(grp, new THREE.BoxGeometry(W - 0.3, 0.24, 0.06), M.brushedAlum, [0, legH + 0.78, D * 0.18]);
  for (let i = 0; i < 4; i++) {
    addMesh(grp, new THREE.CylinderGeometry(0.065, 0.075, 0.12, 12), M.blackMetal, [-W * 0.36 + i * 0.32, legH + 0.78, D * 0.23], [Math.PI / 2, 0, 0], false);
  }

  // Full 36-white-key (61-key) keybed recessed cleanly in front
  const keys = buildKeybed(36, (W - 0.42) / 36, 0.85, M);
  keys.position.set(0, legH + 0.62, D * 0.31);
  grp.add(keys);

  grp.scale.setScalar(scale);
  return grp;
}

// ---- REALISTIC AMPS (generic, zero logos) ----
// Shared amp details: piping frame, corner protectors, handle, control panel.
function ampPiping(grp, M, w, h, z, t = 0.03) {
  addMesh(grp, new THREE.BoxGeometry(w, t, t), M.piping, [0, h / 2, z], [0, 0, 0], false);
  addMesh(grp, new THREE.BoxGeometry(w, t, t), M.piping, [0, -h / 2, z], [0, 0, 0], false);
  addMesh(grp, new THREE.BoxGeometry(t, h, t), M.piping, [-w / 2, 0, z], [0, 0, 0], false);
  addMesh(grp, new THREE.BoxGeometry(t, h, t), M.piping, [w / 2, 0, z], [0, 0, 0], false);
}

function ampCorners(grp, M, w, h, d, size) {
  const geo = new THREE.BoxGeometry(size, size, size);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const mat = sy < 0 ? M.blackMetal : M.chrome;
        addMesh(grp, geo, mat, [sx * (w / 2 - size * 0.4), sy * (h / 2 - size * 0.4), sz * (d / 2 - size * 0.4)], [0, 0, 0], false);
      }
    }
  }
}

function ampHandle(grp, M, y, span) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-span / 2, y, 0),
    new THREE.Vector3(-span * 0.32, y + span * 0.16, 0),
    new THREE.Vector3(span * 0.32, y + span * 0.16, 0),
    new THREE.Vector3(span / 2, y, 0),
  ]);
  const strap = addMesh(grp, new THREE.TubeGeometry(curve, 20, span * 0.05, 8, false), M.leather);
  strap.scale.z = 1.6;
  for (const sx of [-1, 1]) {
    addMesh(grp, new THREE.BoxGeometry(span * 0.16, span * 0.06, span * 0.16), M.chrome, [sx * span * 0.5, y + span * 0.02, 0]);
  }
}

// Recessed brushed panel: chicken-head knobs, 1/4" jacks, toggle switches, jewel pilot light.
function ampControlPanel(M, w, h, knobs) {
  const grp = new THREE.Group();
  addMesh(grp, new THREE.BoxGeometry(w, h, 0.02), M.brushedAlum, [0, 0, 0]);
  addMesh(grp, new THREE.BoxGeometry(w + 0.03, 0.02, 0.05), M.blackMetal, [0, h / 2, 0.01], [0, 0, 0], false);
  addMesh(grp, new THREE.BoxGeometry(w + 0.03, 0.02, 0.05), M.blackMetal, [0, -h / 2, 0.01], [0, 0, 0], false);
  const r = h * 0.17;
  for (let i = 0; i < 2; i++) {
    const x = -w / 2 + w * 0.06 + i * w * 0.07;
    addMesh(grp, new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.03, 14), M.chrome, [x, 0, 0.02], [Math.PI / 2, 0, 0], false);
    addMesh(grp, new THREE.CylinderGeometry(r * 0.28, r * 0.28, 0.032, 10), M.rubber, [x, 0, 0.022], [Math.PI / 2, 0, 0], false);
  }
  for (let i = 0; i < knobs; i++) {
    const x = -w / 2 + w * 0.24 + (i * w * 0.56) / Math.max(1, knobs - 1);
    const knob = new THREE.Group();
    knob.position.set(x, 0, 0.012);
    knob.rotation.z = -0.9 + ((i * 0.73) % 1.8);
    addMesh(knob, new THREE.CylinderGeometry(r * 0.9, r, r * 0.5, 18), M.blackPlastic, [0, 0, r * 0.25], [Math.PI / 2, 0, 0], false);
    addMesh(knob, new THREE.BoxGeometry(r * 0.42, r * 1.9, r * 0.5), M.blackPlastic, [0, r * 0.35, r * 0.6], [0, 0, 0], false);
    addMesh(knob, new THREE.BoxGeometry(r * 0.1, r * 0.8, 0.004), M.piping, [0, r * 0.8, r * 0.86], [0, 0, 0], false);
    grp.add(knob);
  }
  for (let i = 0; i < 2; i++) {
    const x = w / 2 - w * 0.17 + i * w * 0.06;
    addMesh(grp, new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.02, 10), M.chrome, [x, 0, 0.015], [Math.PI / 2, 0, 0], false);
    addMesh(grp, new THREE.CylinderGeometry(r * 0.07, r * 0.07, r * 1.1, 8), M.chrome, [x, r * 0.2, r * 0.5], [Math.PI / 2 - 0.5, 0, 0], false);
  }
  addMesh(grp, new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.02, 14), M.chrome, [w / 2 - w * 0.05, 0, 0.012], [Math.PI / 2, 0, 0], false);
  addMesh(grp, new THREE.SphereGeometry(r * 0.38, 16, 12), M.jewel, [w / 2 - w * 0.05, 0, 0.03], [0, 0, 0], false);
  return grp;
}

/** 1x12 combo amp: top-mounted control panel, cream piping, wheat grille, leather handle. */
export function buildComboAmp(scale = 1) {
  const M = getInstrumentMaterials();
  const grp = new THREE.Group();
  const w = 0.62;
  const h = 0.5;
  const d = 0.26;
  const body = new THREE.Group();
  body.position.y = h / 2 + 0.025;
  addMesh(body, new THREE.BoxGeometry(w, h, d), M.tolex, [0, 0, 0]);
  const gw = w * 0.86;
  const gh = h * 0.66;
  const gy = -h * 0.1;
  addMesh(body, new THREE.PlaneGeometry(gw, gh), M.grilleWheat, [0, gy, d / 2 - 0.008], [0, 0, 0], false);
  const pipe = new THREE.Group();
  pipe.position.set(0, gy, d / 2 - 0.004);
  ampPiping(pipe, M, gw, gh, 0, 0.012);
  body.add(pipe);
  // Recessed top-front control panel strip
  const panel = ampControlPanel(M, w * 0.88, h * 0.16, 6);
  panel.position.set(0, h / 2 - h * 0.1, d / 2 - 0.018);
  body.add(panel);
  ampCorners(body, M, w, h, d, 0.05);
  ampHandle(body, M, h / 2, w * 0.36);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) addMesh(grp, new THREE.CylinderGeometry(0.018, 0.022, 0.025, 10), M.rubber, [sx * w * 0.4, 0.0125, sz * d * 0.35]);
  }
  grp.add(body);
  grp.scale.setScalar(scale);
  return grp;
}

/** Head-and-cab stack: 4x12 cabinet + amp head with front control panel. */
export function buildHeadAndCab(scale = 1) {
  const M = getInstrumentMaterials();
  const grp = new THREE.Group();
  const w = 0.76;
  const ch = 0.76;
  const cd = 0.36;
  const cab = new THREE.Group();
  cab.position.y = ch / 2 + 0.03;
  addMesh(cab, new THREE.BoxGeometry(w, ch, cd), M.tolex, [0, 0, 0]);
  addMesh(cab, new THREE.PlaneGeometry(w * 0.88, ch * 0.88), M.grilleCab, [0, 0, cd / 2 - 0.008], [0, 0, 0], false);
  const cabPipe = new THREE.Group();
  cabPipe.position.z = cd / 2 - 0.004;
  ampPiping(cabPipe, M, w * 0.88, ch * 0.88, 0, 0.012);
  cab.add(cabPipe);
  ampCorners(cab, M, w, ch, cd, 0.06);
  for (const sx of [-1, 1]) addMesh(cab, new THREE.BoxGeometry(0.03, 0.08, 0.14), M.blackMetal, [sx * (w / 2 + 0.012), 0.05, 0]);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) addMesh(grp, new THREE.CylinderGeometry(0.022, 0.026, 0.03, 10), M.rubber, [sx * w * 0.4, 0.015, sz * cd * 0.36]);
  }
  grp.add(cab);

  const hh = 0.26;
  const hd = 0.27;
  const head = new THREE.Group();
  head.position.y = ch + 0.03 + hh / 2 + 0.005;
  addMesh(head, new THREE.BoxGeometry(w, hh, hd), M.tolex, [0, 0, 0]);
  addMesh(head, new THREE.PlaneGeometry(w * 0.9, hh * 0.34), M.grilleWheat, [0, hh * 0.24, hd / 2 - 0.006], [0, 0, 0], false);
  const headPipe = new THREE.Group();
  headPipe.position.set(0, hh * 0.24, hd / 2 - 0.003);
  ampPiping(headPipe, M, w * 0.9, hh * 0.34, 0, 0.01);
  head.add(headPipe);
  const panel = ampControlPanel(M, w * 0.9, hh * 0.36, 7);
  panel.position.set(0, -hh * 0.2, hd / 2 - 0.016);
  head.add(panel);
  ampCorners(head, M, w, hh, hd, 0.045);
  ampHandle(head, M, hh / 2, w * 0.34);
  grp.add(head);

  grp.scale.setScalar(scale);
  return grp;
}
