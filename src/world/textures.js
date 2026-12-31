import * as THREE from "three";

// Procedural canvas textures — 100% generated in code, zero external image assets.

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}

function toTex(c, { repeat = [1, 1], srgb = true, clamp = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 3-Tone Sunburst (alder grain + amber center -> cherry red -> espresso-black edge).
// Designed for normalized [0,1]x[0,1] UVs where body sits horizontally or vertically.
export function sunburstTexture() {
  const S = 1024;
  const [c, g] = makeCanvas(S, S);
  const r = rng(101);

  // Base warm alder wood
  g.fillStyle = "#e8a838";
  g.fillRect(0, 0, S, S);

  // Fine alder wood grain running along X (neck-to-tail axis)
  for (let i = 0; i < 160; i++) {
    const y = r() * S;
    g.strokeStyle = r() > 0.45 ? "rgba(130, 58, 14, 0.22)" : "rgba(255, 226, 158, 0.26)";
    g.lineWidth = 0.8 + r() * 3.2;
    g.beginPath();
    const amp = 4 + r() * 14;
    const freq = 0.008 + r() * 0.012;
    for (let x = 0; x <= S; x += 12) {
      const yy = y + Math.sin(x * freq + i) * amp;
      if (x === 0) g.moveTo(x, yy);
      else g.lineTo(x, yy);
    }
    g.stroke();
  }

  // Elliptical 3-tone burst centered slightly toward the bridge/lower bout
  g.save();
  g.translate(S * 0.46, S * 0.5);
  g.scale(1.08, 0.92);
  const grd = g.createRadialGradient(0, 0, S * 0.08, 0, 0, S * 0.56);
  grd.addColorStop(0.0, "rgba(248, 188, 62, 0.12)");
  grd.addColorStop(0.36, "rgba(232, 132, 28, 0.35)");
  grd.addColorStop(0.56, "rgba(168, 36, 18, 0.78)");
  grd.addColorStop(0.76, "rgba(58, 14, 10, 0.95)");
  grd.addColorStop(0.92, "rgba(16, 8, 8, 0.99)");
  grd.addColorStop(1.0, "rgba(10, 6, 6, 1.0)");
  g.fillStyle = grd;
  g.fillRect(-S, -S, S * 2, S * 2);
  g.restore();

  return toTex(c, { clamp: true });
}

// Rich red-brown tortoiseshell pickguard texture for the P-Bass.
export function tortoiseshellTexture() {
  const S = 512;
  const [c, g] = makeCanvas(S, S);
  const r = rng(209);

  g.fillStyle = "#260908";
  g.fillRect(0, 0, S, S);

  const blotches = [
    { count: 140, color: "#6e160d", minR: 16, maxR: 54, alpha: 0.65 },
    { count: 120, color: "#b83614", minR: 10, maxR: 36, alpha: 0.55 },
    { count: 95, color: "#e87822", minR: 6, maxR: 22, alpha: 0.45 },
    { count: 80, color: "#120404", minR: 12, maxR: 40, alpha: 0.7 },
    { count: 50, color: "#ffb84d", minR: 4, maxR: 12, alpha: 0.3 },
  ];

  for (const b of blotches) {
    g.fillStyle = b.color;
    g.globalAlpha = b.alpha;
    for (let i = 0; i < b.count; i++) {
      const x = r() * S;
      const y = r() * S;
      const rx = b.minR + r() * (b.maxR - b.minR);
      const ry = rx * (0.45 + r() * 0.7);
      const ang = r() * Math.PI;
      g.beginPath();
      g.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;
  return toTex(c, { repeat: [1.5, 1.5] });
}

// Wood grain helper (rosewood fretboard, maple neck, stage planks).
export function woodTexture({ light = "#b5652a", dark = "#4a220e", lines = 80, seed = 3, vertical = false, repeat = [1, 1] } = {}) {
  const S = 512;
  const [c, g] = makeCanvas(S, S);
  const r = rng(seed);
  g.fillStyle = light;
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < lines; i++) {
    const p = r() * S;
    g.strokeStyle = dark;
    g.globalAlpha = 0.14 + r() * 0.3;
    g.lineWidth = 0.6 + r() * 2.8;
    g.beginPath();
    const wob = 5 + r() * 14;
    for (let t = 0; t <= S; t += 8) {
      const off = p + Math.sin(t * 0.012 + i) * wob + Math.sin(t * 0.05 + i * 2) * 1.5;
      if (vertical) {
        if (t === 0) g.moveTo(off, t);
        else g.lineTo(off, t);
      } else {
        if (t === 0) g.moveTo(t, off);
        else g.lineTo(t, off);
      }
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  return toTex(c, { repeat });
}

// Concentric lathed bronze cymbal texture.
export function cymbalTexture() {
  const S = 512;
  const [c, g] = makeCanvas(S, S);
  const cx = S / 2;
  const cy = S / 2;
  const grd = g.createRadialGradient(cx, cy, 8, cx, cy, S * 0.5);
  grd.addColorStop(0, "#e6c678");
  grd.addColorStop(0.25, "#c99b44");
  grd.addColorStop(0.7, "#b68834");
  grd.addColorStop(1, "#8d6422");
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);

  for (let rad = 14; rad < S * 0.5; rad += 2.2) {
    g.strokeStyle = rad % 4.4 < 2.2 ? "rgba(255,235,175,0.22)" : "rgba(70,45,10,0.25)";
    g.lineWidth = 0.9;
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.stroke();
  }
  return toTex(c, { clamp: true });
}

// Black amp tolex texture.
export function tolexTexture({ base = "#151214", repeat = [3, 3] } = {}) {
  const [c, g] = makeCanvas(256, 256);
  const r = rng(7);
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7000; i++) {
    const x = r() * 256;
    const y = r() * 256;
    const s = 1 + r() * 2;
    g.fillStyle = r() > 0.5 ? "rgba(255,240,220,0.06)" : "rgba(0,0,0,0.35)";
    g.beginPath();
    g.ellipse(x, y, s, s * 0.7, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  return toTex(c, { repeat });
}

// Woven speaker grille cloth with subtle speaker cones visible underneath.
export function grilleClothTexture({
  base = "#3a2a18",
  thread = "#8a6a3a",
  cone = "#0e0b0a",
  cones = [[0.27, 0.28], [0.73, 0.28], [0.27, 0.74], [0.73, 0.74]],
} = {}) {
  const S = 512;
  const [c, g] = makeCanvas(S, S);
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  for (const [cx, cy] of cones) {
    const x = cx * S;
    const y = cy * S;
    const R = S * 0.2;
    const grd = g.createRadialGradient(x, y, R * 0.05, x, y, R);
    grd.addColorStop(0, "#3a3330");
    grd.addColorStop(0.18, cone);
    grd.addColorStop(0.75, "#1a1513");
    grd.addColorStop(0.92, "#4a4038");
    grd.addColorStop(1, base);
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, R, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 0.26;
  for (let x = 0; x < S; x += 5) {
    g.fillStyle = thread;
    g.fillRect(x, 0, 1.5, S);
    g.fillStyle = "#000";
    g.fillRect(x + 2.6, 0, 1.1, S);
  }
  for (let y = 0; y < S; y += 5) {
    g.fillStyle = thread;
    g.fillRect(0, y, S, 1.4);
    g.fillStyle = "#000";
    g.fillRect(0, y + 2.6, S, 1.1);
  }
  g.globalAlpha = 1;
  return toTex(c, { clamp: true });
}

// Vinyl record plaza top texture.
export function vinylTexture({ label = "#e0632a", label2 = "#f2c14e" } = {}) {
  const S = 1024;
  const [c, g] = makeCanvas(S, S);
  const cx = S / 2;
  const cy = S / 2;

  g.fillStyle = "#0d0a10";
  g.fillRect(0, 0, S, S);

  // Subtle anisotropic sheen wedges
  for (let a = 0; a < 2; a++) {
    const start = a * Math.PI + 0.55;
    const grd = g.createRadialGradient(cx, cy, S * 0.16, cx, cy, S * 0.49);
    grd.addColorStop(0, "rgba(255,190,150,0.0)");
    grd.addColorStop(0.5, "rgba(255,200,160,0.14)");
    grd.addColorStop(1, "rgba(255,190,150,0.0)");
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, S * 0.49, start, start + 0.45);
    g.closePath();
    g.fill();
  }

  // Concentric grooves
  for (let rad = S * 0.18; rad < S * 0.49; rad += 2.2) {
    const band = Math.abs(rad - S * 0.28) < 4 || Math.abs(rad - S * 0.38) < 4;
    g.strokeStyle = band ? "rgba(255,220,200,0.18)" : rad % 4.4 < 2.2 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.55)";
    g.lineWidth = band ? 2.2 : 1.0;
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.stroke();
  }

  // Center label
  const labR = S * 0.165;
  const lgrd = g.createRadialGradient(cx, cy, 4, cx, cy, labR);
  lgrd.addColorStop(0, label2);
  lgrd.addColorStop(0.55, label);
  lgrd.addColorStop(1, "#8a2638");
  g.fillStyle = lgrd;
  g.beginPath();
  g.arc(cx, cy, labR, 0, Math.PI * 2);
  g.fill();

  g.strokeStyle = "rgba(255,240,210,0.45)";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, cy, labR * 0.72, 0, Math.PI * 2);
  g.stroke();

  g.fillStyle = "#080608";
  g.beginPath();
  g.arc(cx, cy, S * 0.012, 0, Math.PI * 2);
  g.fill();

  return toTex(c, { clamp: true });
}

// Wet urban asphalt texture for the city floor.
export function asphaltTexture() {
  const S = 512;
  const [c, g] = makeCanvas(S, S);
  const r = rng(33);
  g.fillStyle = "#191520";
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 12000; i++) {
    const x = r() * S;
    const y = r() * S;
    const v = Math.floor(20 + r() * 34);
    g.fillStyle = `rgb(${v + 4},${v},${v + 10})`;
    g.fillRect(x, y, 1.8, 1.8);
  }
  // Subtle pavement tile seams
  g.strokeStyle = "rgba(240, 210, 180, 0.045)";
  g.lineWidth = 1.5;
  for (let p = 0; p < S; p += 128) {
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(S, p); g.stroke();
  }
  return toTex(c, { repeat: [26, 26] });
}

// ---------- City facades: masonry, curtain wall, storefronts, ghost signs, marquees ----------
// Every facade tile is FACADE_COLS bays x FACADE_ROWS floors (one 128 px cell each), so the
// building code can fit whole bays to each wall and line floors up across setbacks.
// Bump (R) and roughness (G) share one packed texture: three reads bumpMap.r and
// roughnessMap.g, so one canvas serves both slots.
export const FACADE_COLS = 4;
export const FACADE_ROWS = 6;
const CELL = 128;

const shade = (hex, k) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
const pack = (height, rough) => `rgb(${Math.round(height)},${Math.round(rough)},0)`;

// Warm, real-world masonry: Kansas City red brick, New York tan brick and brownstone,
// Austin limestone, art deco buff stone with piers, and painted stucco.
const SKINS = {
  brick: { wall: "#8a4230", mortar: "#5e4136", pattern: "brick", win: [0.5, 0.62, 0.2], frame: "#2a1c18", trim: "#b9a488", lintel: "arch", panes: [3, 3], glass: "#2c2428", lit: 0.42 },
  tanBrick: { wall: "#a9876a", mortar: "#7c6654", pattern: "brick", win: [0.42, 0.6, 0.2], frame: "#3a2e28", trim: "#ddcdb2", lintel: "flat", panes: [1, 2], glass: "#2a2a30", lit: 0.46 },
  brownstone: { wall: "#60402f", pattern: "stone", win: [0.38, 0.64, 0.18], frame: "#1f1612", trim: "#7a5440", lintel: "hood", panes: [1, 2], glass: "#262024", lit: 0.5 },
  limestone: { wall: "#cdb999", pattern: "ashlar", win: [0.56, 0.56, 0.22], frame: "#3c3430", trim: "#e2d4bb", lintel: "none", panes: [2, 1], glass: "#2e3436", lit: 0.4 },
  deco: { wall: "#c4a882", pattern: "piers", win: [0.36, 0.66, 0.18], frame: "#2e2824", trim: "#e0cba8", lintel: "none", panes: [1, 3], glass: "#2a2c30", lit: 0.44, spandrel: "#8a6a50" },
  stucco: { wall: "#c98d6a", pattern: "stucco", win: [0.46, 0.52, 0.24], frame: "#4a3028", trim: "#efd9b8", lintel: "flat", panes: [2, 2], glass: "#2c2624", lit: 0.5 },
};
export const FACADE_SKINS = Object.keys(SKINS);

function drawWall(gMap, gPack, S, W, H, r) {
  gMap.fillStyle = S.mortar ?? S.wall;
  gMap.fillRect(0, 0, W, H);
  gPack.fillStyle = pack(150, 215);
  gPack.fillRect(0, 0, W, H);
  if (S.pattern === "brick") {
    gPack.fillStyle = pack(80, 250);
    gPack.fillRect(0, 0, W, H);
    const ch = 4;
    const bw = 11;
    for (let y = 0; y < H; y += ch) {
      const off = (y / ch) % 2 ? bw / 2 : 0;
      for (let x = -bw; x < W + bw; x += bw) {
        gMap.fillStyle = shade(S.wall, 0.8 + r() * 0.34);
        gMap.fillRect(x + off, y, bw - 1, ch - 1);
        gPack.fillStyle = pack(165 + r() * 30, 215 + r() * 30);
        gPack.fillRect(x + off, y, bw - 1, ch - 1);
      }
    }
  } else if (S.pattern === "ashlar" || S.pattern === "stone") {
    const bh = S.pattern === "ashlar" ? 26 : 32;
    const bw = S.pattern === "ashlar" ? 64 : 96;
    gMap.fillStyle = shade(S.wall, 0.72);
    gMap.fillRect(0, 0, W, H);
    gPack.fillStyle = pack(100, 235);
    gPack.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += bh) {
      const off = (y / bh) % 2 ? bw / 2 : 0;
      for (let x = -bw; x < W + bw; x += bw) {
        gMap.fillStyle = shade(S.wall, 0.92 + r() * 0.14);
        gMap.fillRect(x + off + 1, y + 1, bw - 2, bh - 2);
        gPack.fillStyle = pack(160 + r() * 20, 185 + r() * 30);
        gPack.fillRect(x + off + 1, y + 1, bw - 2, bh - 2);
      }
    }
  } else {
    gMap.fillStyle = S.wall;
    gMap.fillRect(0, 0, W, H);
  }
  // Grain, weathering blotches and fine speckle on every skin.
  for (let i = 0; i < 2600; i++) {
    const v = r();
    gMap.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.03 + r() * 0.05})` : `rgba(255,236,210,${0.03 + r() * 0.04})`;
    const s = 1 + r() * (S.pattern === "stucco" ? 6 : 2);
    gMap.fillRect(r() * W, r() * H, s, s);
  }
  if (S.pattern === "piers") {
    // Art deco: continuous vertical piers between the window bays.
    for (let x = 0; x <= W; x += CELL) {
      gMap.fillStyle = shade(S.wall, 1.12);
      gMap.fillRect(x - 16, 0, 32, H);
      gMap.fillStyle = "rgba(0,0,0,0.18)";
      gMap.fillRect(x + 14, 0, 3, H);
      gPack.fillStyle = pack(210, 175);
      gPack.fillRect(x - 16, 0, 32, H);
    }
  }
}

function drawWindow(g, S, col, row, r, litChance) {
  const { gMap, gPack, gEmis } = g;
  const [fw, fh, fy] = S.win;
  const ww = fw * CELL;
  const wh = fh * CELL;
  const cx = col * CELL + CELL / 2;
  const floorBottom = (row + 1) * CELL;
  const x = cx - ww / 2;
  const y = floorBottom - fy * CELL - wh;
  if (S.spandrel) {
    // Deco spandrel below each window with an abstract chevron relief.
    const sy = y + wh + 4;
    const sh = CELL - wh - 8;
    gMap.fillStyle = S.spandrel;
    gMap.fillRect(x, sy, ww, sh);
    gPack.fillStyle = pack(120, 190);
    gPack.fillRect(x, sy, ww, sh);
    gMap.strokeStyle = shade(S.spandrel, 1.35);
    gPack.strokeStyle = pack(175, 170);
    for (const c of [gMap, gPack]) {
      c.lineWidth = 2;
      c.beginPath();
      for (let i = 0; i <= 6; i++) c.lineTo(x + (ww * i) / 6, sy + (i % 2 ? sh * 0.25 : sh * 0.75));
      c.stroke();
    }
  }
  // Reveal: the wall returns into the opening (recessed window).
  gMap.fillStyle = shade(S.wall, 0.42);
  gMap.fillRect(x - 4, y - 4, ww + 8, wh + 8);
  gPack.fillStyle = pack(55, 220);
  gPack.fillRect(x - 4, y - 4, ww + 8, wh + 8);
  if (S.lintel === "arch") {
    gMap.fillStyle = shade(S.wall, 0.42);
    gMap.beginPath();
    gMap.ellipse(cx, y, ww / 2 + 4, 12, 0, Math.PI, 0);
    gMap.fill();
  }
  // Glass: dark with a soft warm sky reflection.
  const refl = gMap.createLinearGradient(x, y, x + ww * 0.6, y + wh);
  refl.addColorStop(0, shade(S.glass, 2.2));
  refl.addColorStop(0.5, S.glass);
  refl.addColorStop(1, shade(S.glass, 0.7));
  gMap.fillStyle = refl;
  gMap.fillRect(x, y, ww, wh);
  if (S.lintel === "arch") {
    gMap.beginPath();
    gMap.ellipse(cx, y, ww / 2, 9, 0, Math.PI, 0);
    gMap.fill();
  }
  gMap.fillStyle = "rgba(0,0,0,0.35)";
  gMap.fillRect(x, y, ww, 4);
  gMap.fillRect(x, y, 3, wh);
  gPack.fillStyle = pack(35, 30);
  gPack.fillRect(x, y, ww, wh);
  const lit = r() < litChance;
  if (!lit && r() < 0.35) {
    gMap.fillStyle = `rgba(230,210,180,${0.12 + r() * 0.12})`;
    gMap.fillRect(r() < 0.5 ? x : x + ww * 0.62, y, ww * 0.38, wh);
  }
  if (lit) {
    const warm = ["#f6cf98", "#f0b376", "#f4e3c8", "#e8a060", "#ffd9a8"];
    const room = gEmis.createLinearGradient(x, y, x, y + wh);
    const c = warm[Math.floor(r() * warm.length)];
    room.addColorStop(0, c);
    room.addColorStop(0.55, c);
    room.addColorStop(1, "#24160e");
    gEmis.save();
    gEmis.globalAlpha = 0.4 + r() * 0.6;
    gEmis.fillStyle = room;
    gEmis.fillRect(x + 2, y + 2, ww - 4, wh - 4);
    gEmis.fillStyle = "#000";
    if (r() < 0.4) gEmis.fillRect(x, y, ww, wh * (0.15 + r() * 0.4));
    if (r() < 0.35) gEmis.fillRect(x + ww * (0.15 + r() * 0.5), y + wh * 0.5, ww * 0.18, wh * 0.5);
    gEmis.restore();
    gMap.fillStyle = "rgba(255,214,160,0.16)";
    gMap.fillRect(x, y, ww, wh);
  }
  // Mullions / sash bars.
  const [pc, pr] = S.panes;
  gMap.fillStyle = S.frame;
  gPack.fillStyle = pack(90, 140);
  gEmis.fillStyle = "#000";
  for (const c of [gMap, gPack, gEmis]) {
    c.fillRect(x, y, ww, 3);
    c.fillRect(x, y + wh - 3, ww, 3);
    c.fillRect(x, y, 3, wh);
    c.fillRect(x + ww - 3, y, 3, wh);
    for (let i = 1; i < pc; i++) c.fillRect(x + (ww * i) / pc - 1.5, y, 3, wh);
    for (let j = 1; j < pr; j++) c.fillRect(x, y + (wh * j) / pr - 1.5, ww, 3);
  }
  // Stone sill (and its drip shadow), then the lintel or hood.
  gMap.fillStyle = S.trim;
  gMap.fillRect(x - 7, y + wh + 3, ww + 14, 7);
  gMap.fillStyle = "rgba(0,0,0,0.25)";
  gMap.fillRect(x - 7, y + wh + 10, ww + 14, 3);
  gMap.fillStyle = "rgba(0,0,0,0.06)";
  gMap.fillRect(x + 4, y + wh + 13, ww - 8, 26);
  gPack.fillStyle = pack(225, 195);
  gPack.fillRect(x - 7, y + wh + 3, ww + 14, 7);
  if (S.lintel === "flat") {
    gMap.fillStyle = S.trim;
    gMap.fillRect(x - 5, y - 13, ww + 10, 9);
    gPack.fillRect(x - 5, y - 13, ww + 10, 9);
  } else if (S.lintel === "hood") {
    gMap.fillStyle = S.trim;
    gMap.fillRect(x - 9, y - 18, ww + 18, 13);
    gMap.fillStyle = shade(S.trim, 1.3);
    gMap.fillRect(x - 11, y - 20, ww + 22, 4);
    gPack.fillStyle = pack(235, 195);
    gPack.fillRect(x - 11, y - 20, ww + 22, 17);
  } else if (S.lintel === "arch") {
    gMap.strokeStyle = shade(S.wall, 0.72);
    gMap.lineWidth = 7;
    gMap.beginPath();
    gMap.ellipse(cx, y, ww / 2 + 8, 16, 0, Math.PI, 0);
    gMap.stroke();
    gPack.strokeStyle = pack(190, 225);
    gPack.lineWidth = 7;
    gPack.beginPath();
    gPack.ellipse(cx, y, ww / 2 + 8, 16, 0, Math.PI, 0);
    gPack.stroke();
  }
}

/**
 * Masonry facade tile for `skin`: map, packed bump/roughness, lit-window emissive, plus a
 * window-less wall (wallMap / wallPack) for party walls and interiors.
 */
export function facadeTextures(skin = "brick", seed = 1) {
  const S = SKINS[skin];
  const W = FACADE_COLS * CELL;
  const H = FACADE_ROWS * CELL;
  const r = rng(seed * 131 + 7);
  const [cMap, gMap] = makeCanvas(W, H);
  const [cPack, gPack] = makeCanvas(W, H);
  // Window light and the plain walls read fine at half resolution (a quarter of the memory).
  const [cEmis, gEmis] = makeCanvas(W / 2, H / 2);
  gEmis.scale(0.5, 0.5);
  drawWall(gMap, gPack, S, W, H, r);
  const [cWall, gWall] = makeCanvas(W / 2, H / 2);
  gWall.drawImage(cMap, 0, 0, W / 2, H / 2);
  const [cWallPack, gWallPack] = makeCanvas(W / 2, H / 2);
  gWallPack.drawImage(cPack, 0, 0, W / 2, H / 2);
  gEmis.fillStyle = "#000";
  gEmis.fillRect(0, 0, W, H);
  const g = { gMap, gPack, gEmis };
  for (let row = 0; row < FACADE_ROWS; row++) {
    // A few floors are mostly dark (empty offices, people out).
    const litChance = S.lit * (r() < 0.15 ? 0.2 : 1);
    for (let col = 0; col < FACADE_COLS; col++) drawWindow(g, S, col, row, r, litChance);
  }
  const packed = toTex(cPack, { srgb: false });
  const wallPack = toTex(cWallPack, { srgb: false });
  return { map: toTex(cMap), bumpMap: packed, roughnessMap: packed, emissiveMap: toTex(cEmis), wallMap: toTex(cWall), wallPack };
}

/** Glass curtain wall tile (Austin towers): mullions, spandrels, office lights after dark. */
export function curtainWallTextures({ seed = 1, tint = "#3a4446", mullion = "#1c1a1c", spandrel = "#2a2628", litChance = 0.45 } = {}) {
  const W = FACADE_COLS * CELL;
  const H = FACADE_ROWS * CELL;
  const r = rng(seed * 97 + 13);
  const [cMap, gMap] = makeCanvas(W, H);
  const [cPack, gPack] = makeCanvas(W, H);
  const [cEmis, gEmis] = makeCanvas(W / 2, H / 2);
  gEmis.scale(0.5, 0.5);
  // One sky reflection sweeping across the whole wall, so panes read as one sheet of glass.
  const sky = gMap.createLinearGradient(0, 0, W * 0.7, H);
  sky.addColorStop(0, shade(tint, 1.9));
  sky.addColorStop(0.45, tint);
  sky.addColorStop(0.7, shade(tint, 1.25));
  sky.addColorStop(1, shade(tint, 0.65));
  gMap.fillStyle = sky;
  gMap.fillRect(0, 0, W, H);
  gPack.fillStyle = pack(128, 22);
  gPack.fillRect(0, 0, W, H);
  gEmis.fillStyle = "#000";
  gEmis.fillRect(0, 0, W, H);
  const band = 26;
  const warm = ["#f6dcb0", "#f0c08a", "#fbe9cf", "#e9b37e", "#cfe0da"];
  for (let row = 0; row < FACADE_ROWS; row++) {
    const y0 = row * CELL;
    const activity = r() < 0.18 ? 0.06 : litChance * (0.6 + r() * 0.8);
    for (let col = 0; col < FACADE_COLS; col++) {
      const x0 = col * CELL;
      gMap.fillStyle = `rgba(${r() < 0.5 ? "255,230,200" : "0,0,0"},${r() * 0.07})`;
      gMap.fillRect(x0, y0 + band, CELL, CELL - band);
      if (r() < activity) {
        const c = warm[Math.floor(r() * warm.length)];
        gEmis.save();
        gEmis.globalAlpha = 0.35 + r() * 0.6;
        const room = gEmis.createLinearGradient(0, y0 + band, 0, y0 + CELL);
        room.addColorStop(0, "#fff4de");
        room.addColorStop(0.08, c);
        room.addColorStop(1, shade(c, 0.35));
        gEmis.fillStyle = room;
        gEmis.fillRect(x0 + 3, y0 + band, CELL - 6, CELL - band);
        if (r() < 0.3) {
          gEmis.fillStyle = "#000";
          gEmis.fillRect(x0 + 3, y0 + band, CELL - 6, (CELL - band) * (0.2 + r() * 0.3));
        }
        gEmis.restore();
      }
    }
    // Spandrel panel over the slab edge.
    gMap.fillStyle = spandrel;
    gMap.fillRect(0, y0, W, band);
    gMap.fillStyle = "rgba(255,240,220,0.08)";
    gMap.fillRect(0, y0 + 2, W, 3);
    gPack.fillStyle = pack(150, 110);
    gPack.fillRect(0, y0, W, band);
    gEmis.fillStyle = "#000";
    gEmis.fillRect(0, y0, W, band);
  }
  // Vertical mullions (two per bay) and the transom bar.
  for (let x = 0; x < W; x += CELL / 2) {
    const wide = x % CELL === 0;
    gMap.fillStyle = mullion;
    gMap.fillRect(x - (wide ? 4 : 2), 0, wide ? 8 : 4, H);
    gPack.fillStyle = pack(wide ? 200 : 170, 120);
    gPack.fillRect(x - (wide ? 4 : 2), 0, wide ? 8 : 4, H);
    gEmis.fillStyle = "#000";
    gEmis.fillRect(x - (wide ? 4 : 2), 0, wide ? 8 : 4, H);
  }
  const packed = toTex(cPack, { srgb: false });
  return { map: toTex(cMap), bumpMap: packed, roughnessMap: packed, emissiveMap: toTex(cEmis) };
}

/** Street-level shopfront tile, FACADE_COLS bays x one storey: pilasters, blank sign band, glass, a door. */
export function storefrontTextures({ seed = 5 } = {}) {
  const W = FACADE_COLS * CELL;
  const H = 256;
  const r = rng(seed * 53 + 3);
  const [cMap, gMap] = makeCanvas(W, H);
  const [cPack, gPack] = makeCanvas(W, H);
  const [cEmis, gEmis] = makeCanvas(W, H);
  gEmis.fillStyle = "#000";
  gEmis.fillRect(0, 0, W, H);
  const fill = (x, y, w, h, color, height, rough) => {
    gMap.fillStyle = color;
    gMap.fillRect(x, y, w, h);
    gPack.fillStyle = pack(height, rough);
    gPack.fillRect(x, y, w, h);
  };
  for (let col = 0; col < FACADE_COLS; col++) {
    const x0 = col * CELL;
    fill(x0, 0, CELL, H, "#4a3a34", 150, 170);
    // Blank painted sign band (no lettering) with a thin moulding.
    fill(x0, 6, CELL, 36, "#5a3e34", 165, 160);
    fill(x0, 40, CELL, 4, "#a89078", 210, 170);
    fill(x0, 2, CELL, 4, "#a89078", 210, 170);
    // Pilasters.
    fill(x0, 44, 11, H - 44, "#8c7a68", 205, 200);
    fill(x0 + CELL - 11, 44, 11, H - 44, "#8c7a68", 205, 200);
    const door = col === 1;
    // Transom lights and the main glass.
    for (let i = 0; i < 4; i++) fill(x0 + 15 + i * 25, 50, 22, 24, "#2a2224", 60, 30);
    const gx = x0 + 15;
    const gw = CELL - 30;
    const gy = 80;
    const gh = 148;
    const glassGrad = gMap.createLinearGradient(gx, gy, gx + gw, gy + gh);
    glassGrad.addColorStop(0, "#5a4a46");
    glassGrad.addColorStop(0.5, "#2a2022");
    glassGrad.addColorStop(1, "#3a2c2a");
    gMap.fillStyle = glassGrad;
    gMap.fillRect(gx, gy, gw, gh + (door ? 22 : 0));
    gPack.fillStyle = pack(70, 25);
    gPack.fillRect(gx, gy, gw, gh + (door ? 22 : 0));
    // Warm interior: brighter near the ceiling, shelves and pendants as silhouettes.
    const glow = gEmis.createLinearGradient(0, gy, 0, gy + gh);
    glow.addColorStop(0, "#ffd9a0");
    glow.addColorStop(0.6, "#e8a060");
    glow.addColorStop(1, "#5a3220");
    gEmis.save();
    gEmis.globalAlpha = 0.55 + r() * 0.45;
    gEmis.fillStyle = glow;
    gEmis.fillRect(gx, gy, gw, gh + (door ? 22 : 0));
    gEmis.fillStyle = "#000";
    for (let s = 0; s < 3; s++) gEmis.fillRect(gx + r() * gw * 0.6, gy + 60 + s * 26, gw * (0.2 + r() * 0.3), 5);
    gEmis.globalAlpha = 1;
    gEmis.fillStyle = "#fff0d0";
    for (let p = 0; p < 3; p++) gEmis.fillRect(gx + 10 + p * 30, gy + 14, 4, 4);
    for (let i = 0; i < 4; i++) gEmis.fillRect(x0 + 15 + i * 25, 50, 22, 24);
    gEmis.restore();
    gEmis.fillStyle = "rgba(0,0,0,0.6)";
    for (let i = 0; i < 4; i++) gEmis.fillRect(x0 + 15 + i * 25, 50, 22, 3);
    // Frames, mullion, kickplate (or the door).
    gMap.fillStyle = "#1e1614";
    gPack.fillStyle = pack(100, 120);
    for (const c of [gMap, gPack]) {
      c.fillRect(gx, gy, gw, 4);
      c.fillRect(gx + gw / 2 - 2, gy, 4, gh + (door ? 22 : 0));
      if (door) {
        c.fillRect(gx + gw / 2 - 26, gy, 4, gh + 22);
        c.fillRect(gx + gw / 2 + 22, gy, 4, gh + 22);
        c.fillRect(gx + gw / 2 - 22, gy + 100, 44, 4);
      }
    }
    if (!door) fill(gx, gy + gh, gw, 18, "#2a1e1a", 140, 160);
    fill(x0, H - 10, CELL, 10, "#7a6a5c", 190, 220);
  }
  const packed = toTex(cPack, { srgb: false });
  return { map: toTex(cMap), bumpMap: packed, roughnessMap: packed, emissiveMap: toTex(cEmis) };
}

/**
 * Faded painted wall-sign atlas (2 x 2 cells) for old brick: colour bands, rings, stripes
 * and sunbursts worn into the mortar. Purely abstract: no letters, logos or brands.
 */
export function ghostSignTexture({ seed = 71 } = {}) {
  const S = 512;
  const C = S / 2;
  const [c, g] = makeCanvas(S, S);
  const r = rng(seed);
  const inks = ["#e8dcc0", "#b4553e", "#4c6a78", "#d8a24a", "#7a5a46", "#3e4a3a"];
  for (let k = 0; k < 4; k++) {
    const x0 = (k % 2) * C;
    const y0 = Math.floor(k / 2) * C;
    g.save();
    g.translate(x0, y0);
    g.fillStyle = inks[1 + (k % 4)];
    g.fillRect(12, 12, C - 24, C - 24);
    g.fillStyle = inks[0];
    g.fillRect(22, 22, C - 44, C - 44);
    if (k === 0) {
      for (let i = 0; i < 3; i++) {
        g.fillStyle = inks[1 + i];
        g.fillRect(22, 40 + i * 42, C - 44, 26);
      }
      g.strokeStyle = inks[2];
      g.lineWidth = 8;
      for (const rad of [28, 44]) {
        g.beginPath();
        g.arc(C / 2, C - 62, rad, 0, Math.PI * 2);
        g.stroke();
      }
    } else if (k === 1) {
      g.fillStyle = inks[3];
      for (let i = -4; i < 10; i++) {
        g.beginPath();
        g.moveTo(22 + i * 26, C - 22);
        g.lineTo(36 + i * 26, C - 22);
        g.lineTo(36 + i * 26 + 120, 22);
        g.lineTo(22 + i * 26 + 120, 22);
        g.fill();
      }
      g.fillStyle = inks[0];
      g.fillRect(50, 80, C - 100, 70);
      g.fillStyle = inks[1];
      g.beginPath();
      g.moveTo(70, 115);
      g.lineTo(C - 90, 92);
      g.lineTo(C - 70, 115);
      g.lineTo(C - 90, 138);
      g.fill();
    } else if (k === 2) {
      g.fillStyle = inks[3];
      for (let i = 0; i < 12; i++) {
        const a0 = Math.PI + (i * Math.PI) / 12;
        g.beginPath();
        g.moveTo(C / 2, C - 40);
        g.arc(C / 2, C - 40, C * 0.42, a0, a0 + Math.PI / 24);
        g.fill();
      }
      g.fillStyle = inks[1];
      g.fillRect(22, C - 40, C - 44, 18);
    } else {
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 6; j++) {
          if ((i + j) % 2) continue;
          g.fillStyle = inks[2 + ((i * j) % 3)];
          g.fillRect(30 + i * 33, 30 + j * 33, 30, 30);
        }
      }
    }
    // Wear: mortar lines and flaking paint show through.
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = "rgba(0,0,0,0.5)";
    for (let y = 0; y < C; y += 4) g.fillRect(0, y, C, 1);
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`;
      g.fillRect(r() * C, r() * C, 2 + r() * 10, 1 + r() * 5);
    }
    g.restore();
  }
  return toTex(c, { clamp: true });
}

/** Marquee face for the live-music rooms: bulbs round a blank warm field (no lettering). */
export function marqueeTexture() {
  const W = 256;
  const H = 64;
  const [c, g] = makeCanvas(W, H);
  g.fillStyle = "#2a1a14";
  g.fillRect(0, 0, W, H);
  const field = g.createLinearGradient(0, 14, 0, H - 14);
  field.addColorStop(0, "#f4c27a");
  field.addColorStop(1, "#c8743e");
  g.fillStyle = field;
  g.fillRect(16, 16, W - 32, H - 32);
  g.fillStyle = "#fff1c8";
  for (let x = 8; x < W; x += 12) {
    for (const y of [8, H - 8]) {
      g.beginPath();
      g.arc(x, y, 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  for (let y = 20; y < H - 12; y += 12) {
    for (const x of [8, W - 8]) {
      g.beginPath();
      g.arc(x, y, 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  return toTex(c, { clamp: true });
}

// Pebbled amp tolex with fine leather-like grain.
export function pebbledTolexTexture({ base = "#17130f", repeat = [2, 2], seed = 11 } = {}) {
  const S = 256;
  const [c, g] = makeCanvas(S, S);
  const r = rng(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 1.4 + r() * 2.6;
    const grd = g.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 0, x, y, rad);
    grd.addColorStop(0, "rgba(255,236,210,0.10)");
    grd.addColorStop(0.7, "rgba(0,0,0,0.0)");
    grd.addColorStop(1, "rgba(0,0,0,0.45)");
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }
  return toTex(c, { repeat });
}

// Pebble bump map that matches pebbledTolexTexture's grain.
export function pebbleBumpTexture({ repeat = [2, 2], seed = 11 } = {}) {
  const S = 256;
  const [c, g] = makeCanvas(S, S);
  const r = rng(seed);
  g.fillStyle = "#808080";
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 1.4 + r() * 2.6;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, "#c8c8c8");
    grd.addColorStop(1, "#5a5a5a");
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }
  return toTex(c, { repeat, srgb: false });
}

// Warm aged brick for alley storefronts.
export function brickTexture({ base = "#7a3f2c", mortar = "#3a2620", repeat = [4, 3], seed = 5 } = {}) {
  const W = 512;
  const H = 512;
  const [c, g] = makeCanvas(W, H);
  const r = rng(seed);
  g.fillStyle = mortar;
  g.fillRect(0, 0, W, H);
  const bh = 32;
  const bw = 96;
  for (let row = 0; row < H / bh; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let x = -bw; x < W + bw; x += bw) {
      const tint = 0.78 + r() * 0.35;
      const col = new THREE.Color(base).multiplyScalar(tint);
      g.fillStyle = `#${col.getHexString()}`;
      g.fillRect(x + off + 3, row * bh + 3, bw - 6, bh - 6);
      g.fillStyle = "rgba(0,0,0,0.12)";
      g.fillRect(x + off + 3, row * bh + bh - 9, bw - 6, 6);
    }
  }
  return toTex(c, { repeat });
}

// Rain-wet cobblestone for the alley floor.
export function cobbleTexture({ repeat = [2, 8], seed = 9 } = {}) {
  const S = 512;
  const [c, g] = makeCanvas(S, S);
  const r = rng(seed);
  g.fillStyle = "#1c1618";
  g.fillRect(0, 0, S, S);
  const cell = 42;
  for (let y = 0; y < S; y += cell) {
    const off = (y / cell) % 2 ? cell / 2 : 0;
    for (let x = -cell; x < S + cell; x += cell) {
      const v = 46 + Math.floor(r() * 30);
      g.fillStyle = `rgb(${v + 10},${v},${v - 2})`;
      g.beginPath();
      g.ellipse(x + off + cell / 2, y + cell / 2, cell * 0.44, cell * 0.4, r() * 0.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "rgba(255,210,170,0.06)";
      g.beginPath();
      g.ellipse(x + off + cell * 0.42, y + cell * 0.38, cell * 0.2, cell * 0.12, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  return toTex(c, { repeat });
}

// Pale poured concrete for sidewalks and plaza paving.
export function concreteTexture({ repeat = [8, 8], seed = 21 } = {}) {
  const S = 256;
  const [c, g] = makeCanvas(S, S);
  const r = rng(seed);
  g.fillStyle = "#5a4f4c";
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 5000; i++) {
    const v = 70 + Math.floor(r() * 40);
    g.fillStyle = `rgba(${v + 8},${v},${v - 4},0.35)`;
    g.fillRect(r() * S, r() * S, 1.5, 1.5);
  }
  g.strokeStyle = "rgba(20,14,14,0.5)";
  g.lineWidth = 2;
  g.strokeRect(1, 1, S - 2, S - 2);
  return toTex(c, { repeat });
}

// Grid of warm-toned abstract album sleeves (no text, no logos).
export function sleeveAtlasTexture({ seed = 77, cols = 8, rows = 4 } = {}) {
  const W = 1024;
  const H = 512;
  const [c, g] = makeCanvas(W, H);
  const r = rng(seed);
  const tones = ["#e8944a", "#f0b376", "#d97855", "#5ba8a0", "#7a546e", "#c48a86", "#f4e3c8", "#3e4a5a", "#a65a3a", "#2c2426"];
  const pick = () => tones[Math.floor(r() * tones.length)];
  const cw = W / cols;
  const ch = H / rows;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cw;
      const y = row * ch;
      g.fillStyle = pick();
      g.fillRect(x, y, cw, ch);
      const kind = Math.floor(r() * 4);
      g.fillStyle = pick();
      if (kind === 0) {
        g.beginPath();
        g.arc(x + cw * (0.3 + r() * 0.4), y + ch * (0.3 + r() * 0.4), cw * (0.18 + r() * 0.18), 0, Math.PI * 2);
        g.fill();
      } else if (kind === 1) {
        for (let i = 0; i < 5; i++) {
          g.fillStyle = pick();
          g.fillRect(x, y + ch * (0.5 + i * 0.1), cw, ch * 0.06);
        }
      } else if (kind === 2) {
        g.beginPath();
        g.moveTo(x, y + ch);
        g.lineTo(x + cw * r(), y + ch * 0.35);
        g.lineTo(x + cw, y + ch);
        g.fill();
      } else {
        const grd = g.createLinearGradient(x, y, x, y + ch);
        grd.addColorStop(0, pick());
        grd.addColorStop(1, pick());
        g.fillStyle = grd;
        g.fillRect(x + cw * 0.1, y + ch * 0.1, cw * 0.8, ch * 0.8);
      }
      g.strokeStyle = "rgba(0,0,0,0.35)";
      g.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
    }
  }
  return toTex(c, { clamp: true });
}

// Soft radial glow for lamp light pools and portal halos.
export function glowTexture(color = "#f0b376") {
  const S = 128;
  const [c, g] = makeCanvas(S, S);
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  const col = new THREE.Color(color);
  const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
  grd.addColorStop(0, `rgba(${rgb},0.9)`);
  grd.addColorStop(0.4, `rgba(${rgb},0.35)`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  return toTex(c, { clamp: true });
}
