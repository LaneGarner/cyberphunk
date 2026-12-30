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

/**
 * Generates realistic architectural glass curtain-wall skyscraper textures:
 * - map: tinted glass panels + dark metallic mullions + horizontal floor spandrels
 * - roughnessMap: smooth reflective glass (dark = low roughness) vs brushed mullions (bright)
 * - emissiveMap: lit interior dusk office/loft rooms with blinds & warm/cool lighting
 */
export function glassFacadeTextures({
  seed = 1,
  glassTint = "#2c4666",
  mullionColor = "#141820",
  accentColor = "#ffaa66",
  cols = 8,
  rows = 16,
  litChance = 0.42,
} = {}) {
  const W = 512;
  const H = 1024;
  const r = rng(seed * 97 + 13);

  const [cMap, gMap] = makeCanvas(W, H);
  const [cRough, gRough] = makeCanvas(W, H);
  const [cEmis, gEmis] = makeCanvas(W, H);

  // Base mullion / structural frame
  gMap.fillStyle = mullionColor;
  gMap.fillRect(0, 0, W, H);
  gRough.fillStyle = "#a8a8a8"; // mullions are semi-matte
  gRough.fillRect(0, 0, W, H);
  gEmis.fillStyle = "#000000";
  gEmis.fillRect(0, 0, W, H);

  const cellW = W / cols;
  const cellH = H / rows;
  const mullX = Math.max(3, cellW * 0.1);
  const spandrelH = Math.max(6, cellH * 0.24); // structural floor slab band

  const warmColors = ["#f6cf98", "#f0b376", "#f4e3c8", "#e8944a"];
  const coolColors = ["#9cc9c2", "#d9b9a6", "#c48a86", accentColor];

  for (let row = 0; row < rows; row++) {
    // Some entire floors are dark mechanical/unoccupied, others lively
    const floorActivity = r() < 0.14 ? 0.05 : litChance * (0.6 + r() * 0.8);
    const y0 = row * cellH;

    // Subtle horizontal metallic spandrel sheen
    gMap.fillStyle = "#1c222d";
    gMap.fillRect(0, y0, W, spandrelH * 0.65);

    for (let col = 0; col < cols; col++) {
      const x0 = col * cellW;
      const px = x0 + mullX * 0.5;
      const py = y0 + spandrelH;
      const pw = cellW - mullX;
      const ph = cellH - spandrelH - 2;

      // Glass pane base albedo with subtle per-pane reflection shift
      const shift = (r() - 0.5) * 16;
      gMap.fillStyle = glassTint;
      gMap.fillRect(px, py, pw, ph);
      gMap.fillStyle = shift > 0 ? `rgba(255,215,190,${Math.abs(shift) / 140})` : `rgba(10,18,35,${Math.abs(shift) / 100})`;
      gMap.fillRect(px, py, pw, ph);

      // Subtle diagonal sky reflection gradient per pane
      const refl = gMap.createLinearGradient(px, py, px + pw, py + ph);
      refl.addColorStop(0, "rgba(255, 200, 175, 0.14)");
      refl.addColorStop(0.5, "rgba(232, 148, 74, 0.08)");
      refl.addColorStop(1, "rgba(30, 16, 22, 0.18)");
      gMap.fillStyle = refl;
      gMap.fillRect(px, py, pw, ph);

      // Glass is very glossy (low roughness = dark in roughnessMap)
      gRough.fillStyle = "#141414";
      gRough.fillRect(px, py, pw, ph);

      // Lit interior office / apartment room behind the glass
      if (r() < floorActivity) {
        const isWarm = r() < 0.72;
        const paletteList = isWarm ? warmColors : coolColors;
        const roomCol = paletteList[Math.floor(r() * paletteList.length)];
        const brightness = 0.35 + r() * 0.65;

        // Vertical gradient inside room (brighter ceiling fixtures, dimmer floor)
        const roomGrd = gEmis.createLinearGradient(px, py, px, py + ph);
        roomGrd.addColorStop(0.0, roomCol);
        roomGrd.addColorStop(0.45, roomCol);
        roomGrd.addColorStop(1.0, "#1a1218");

        gEmis.save();
        gEmis.globalAlpha = brightness;
        gEmis.fillStyle = roomGrd;
        gEmis.fillRect(px + 1, py + 1, pw - 2, ph - 2);

        // Occasional window blinds partially drawn from top
        if (r() < 0.35) {
          gEmis.fillStyle = "#08060a";
          gEmis.globalAlpha = 0.68;
          gEmis.fillRect(px + 1, py + 1, pw - 2, ph * (0.2 + r() * 0.35));
        }

        // Occasional interior vertical partition / desk silhouette
        if (r() < 0.4) {
          gEmis.fillStyle = "#0c0810";
          gEmis.globalAlpha = 0.5;
          gEmis.fillRect(px + pw * (0.2 + r() * 0.5), py + ph * 0.45, pw * 0.2, ph * 0.55);
        }
        gEmis.restore();
      }
    }
  }

  return {
    map: toTex(cMap, { repeat: [1, 1], srgb: true }),
    roughnessMap: toTex(cRough, { repeat: [1, 1], srgb: false }),
    emissiveMap: toTex(cEmis, { repeat: [1, 1], srgb: true }),
  };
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
