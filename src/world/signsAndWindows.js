// Phase 15d: Business signs above every space entrance (all lowercase matching map names,
// styled per business: neon tube, painted wood/brass, or classic marquee) + cheap
// emissive-card mullioned exterior & interior windows (colliders stay solid).
import * as THREE from "three";
import { spaces } from "../config.js";
import { SPACE_INTERIORS, SPACE_CEILINGS } from "./shells.js";
import { siteToWorld, siteYaw } from "../sites.js";

export const SPACE_SIGN_SPECS = {
  rooftop:                   { label: "rooftop",          style: "marquee", accent: "#f0b376", windows: true },
  pizzeria:                  { label: "pizzeria",         style: "neon",    accent: "#ff6b6b", windows: true },
  "record-shop":             { label: "record shop",      style: "marquee", accent: "#ffd166", windows: true },
  "underground-club":        { label: "club",             style: "neon",    accent: "#ff4db8", windows: false },
  "elevated-train-platform": { label: "train",            style: "marquee", accent: "#f3c98b", windows: true },
  "pier-lighthouse":         { label: "pier",             style: "marquee", accent: "#7ae5dc", windows: true },
  "music-store":             { label: "music store",      style: "marquee", accent: "#ffd166", windows: true },
  "recording-studio":        { label: "recording studio", style: "neon",    accent: "#ff5c5c", windows: false },
  "music-hall":              { label: "music hall",       style: "wood",    accent: "#f3c68a", windows: true },
  "coffee-shop":             { label: "coffee shop",      style: "wood",    accent: "#f5c98b", windows: true },
  gym:                       { label: "gym",              style: "neon",    accent: "#4df0ff", windows: true },
  library:                   { label: "library",          style: "wood",    accent: "#ebd09c", windows: true },
  "juice-bar":               { label: "juice bar",        style: "neon",    accent: "#7eff8a", windows: true },
  "farmers-market":          { label: "market",           style: "wood",    accent: "#f6c97a", windows: false },
  "vegetable-garden":        { label: "garden",           style: "wood",    accent: "#b5e091", windows: false },
  "rooftop-pool":            { label: "roof pool",        style: "neon",    accent: "#60e8ff", windows: false },
  "river-walk":              { label: "river walk",       style: "wood",    accent: "#88e0d8", windows: false },
  greenbelt:                 { label: "greenbelt",        style: "wood",    accent: "#a9e09b", windows: false },
};

function makeSignTexture(label, style, accent) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const bg = style === "wood" ? "#2d1f16" : style === "marquee" ? "#1e1a18" : "#11121a";
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = style === "marquee" ? 8 : 5;
  ctx.strokeRect(8, 8, 496, 112);
  if (style === "marquee") {
    ctx.fillStyle = "#fff1c9";
    for (let x = 22; x <= 490; x += 28) {
      ctx.beginPath(); ctx.arc(x, 16, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x, 112, 3.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.font = style === "wood" ? "600 48px Georgia, serif" : "700 50px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (style === "neon") {
    ctx.shadowColor = accent;
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#ffffff";
  } else {
    ctx.fillStyle = style === "wood" ? "#f4d7a4" : "#fff5db";
  }
  ctx.fillText(label.toLowerCase(), 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWindowTexture(exterior, accent) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  if (exterior) {
    g.addColorStop(0, "#3a291f");
    g.addColorStop(0.55, "#c98b52");
    g.addColorStop(1, "#ffcb8a");
  } else {
    g.addColorStop(0, "#101628");
    g.addColorStop(0.62, "#243050");
    g.addColorStop(1, "#4e3958");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle silhouettes (warm interior shapes outside; distant city lights inside)
  if (exterior) {
    ctx.fillStyle = "rgba(28, 18, 14, 0.42)";
    ctx.fillRect(16, 78, 28, 50);
    ctx.fillRect(72, 66, 36, 62);
  } else {
    ctx.fillStyle = accent || "#ffd59a";
    for (const [x, y, w, h] of [[18, 92, 12, 36], [42, 74, 16, 54], [74, 84, 18, 44], [100, 96, 12, 32]]) {
      ctx.fillStyle = "#14192b";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#ffd99a";
      ctx.fillRect(x + 3, y + 6, 3, 3);
      ctx.fillRect(x + 8, y + 14, 3, 3);
    }
  }
  // Crisp mullion frame
  ctx.strokeStyle = "#1c1c22";
  ctx.lineWidth = 7;
  ctx.strokeRect(3, 3, 122, 122);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 0); ctx.lineTo(64, 128);
  ctx.moveTo(0, 64); ctx.lineTo(128, 64);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildSignsAndWindows(glow = []) {
  const group = new THREE.Group();
  group.name = "space-signs-and-windows";
  const extWinTex = makeWindowTexture(true, "#ffcb8a");
  const intWinTex = makeWindowTexture(false, "#ffd99a");
  const extWinMat = new THREE.MeshStandardMaterial({
    map: extWinTex, emissiveMap: extWinTex, emissive: new THREE.Color("#ffbe78"),
    emissiveIntensity: 0.9, roughness: 0.22, metalness: 0.1,
  });
  const intWinMat = new THREE.MeshStandardMaterial({
    map: intWinTex, emissiveMap: intWinTex, emissive: new THREE.Color("#6f8cd8"),
    emissiveIntensity: 0.75, roughness: 0.25, metalness: 0.1,
  });
  glow.push((g) => {
    extWinMat.emissiveIntensity = 0.35 + g * 1.15;
    intWinMat.emissiveIntensity = 0.35 + g * 0.95;
  });
  const winGeo = new THREE.PlaneGeometry(2.1, 2.2);
  const signGeo = new THREE.BoxGeometry(3.8, 0.92, 0.14);
  const frameMat = new THREE.MeshStandardMaterial({ color: "#1d1d24", roughness: 0.65, metalness: 0.4 });

  for (const s of spaces) {
    const spec = SPACE_SIGN_SPECS[s.slug];
    if (!spec) continue;
    const [ex, ez] = s.entrance;
    const [cx, cz] = s.center;
    const outDx = ex - cx;
    const outDz = ez - cz;
    const outYaw = Math.atan2(outDx, outDz);
    // Place lit business sign right above the entrance facing the street
    const tex = makeSignTexture(spec.label, spec.style, spec.accent);
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: new THREE.Color(spec.style === "neon" ? spec.accent : "#ffdcb0"),
      emissiveIntensity: spec.style === "neon" ? 1.25 : 0.65, roughness: 0.35,
    });
    glow.push((g) => {
      faceMat.emissiveIntensity = (spec.style === "neon" ? 0.55 : 0.25) + g * (spec.style === "neon" ? 1.15 : 0.75);
    });
    const sign = new THREE.Mesh(signGeo, [frameMat, frameMat, frameMat, frameMat, faceMat, frameMat]);
    sign.name = `sign-${s.slug}`;
    const len = Math.hypot(outDx, outDz) || 1;
    const signY = s.outdoor ? 3.6 : Math.min((SPACE_CEILINGS[s.slug] ?? 5.4) - 0.85, 4.35);
    // Pull slightly back toward the facade edge from the street entrance spot
    const pull = s.outdoor ? 0.6 : 1.35;
    sign.position.set(ex - (outDx / len) * pull, signY, ez - (outDz / len) * pull);
    sign.rotation.y = outYaw;
    group.add(sign);

    // Add cheap emissive-card mullioned exterior + matching interior windows on windowed buildings
    const box = SPACE_INTERIORS[s.slug];
    const ceil = SPACE_CEILINGS[s.slug];
    if (!spec.windows || !box || !ceil || s.outdoor) continue;
    const winY = Math.min(2.65, ceil - 1.6);
    const wallThick = 0.45;
    const addRow = (axis, fixed, from, to, normalSign) => {
      const span = to - from;
      const count = Math.max(1, Math.min(5, Math.floor(span / 4.2)));
      for (let i = 0; i < count; i++) {
        const u = from + ((i + 0.5) / count) * span;
        // Skip doorway zone near entrance
        const [wx, wz] = siteToWorld(s.site, axis === "x" ? u : fixed, axis === "x" ? fixed : u);
        if (Math.hypot(wx - ex, wz - ez) < 4.2) continue;
        const ext = new THREE.Mesh(winGeo, extWinMat);
        const intm = new THREE.Mesh(winGeo, intWinMat);
        const [ox, oz] = siteToWorld(s.site, axis === "x" ? u : fixed + normalSign * (wallThick + 0.04), axis === "x" ? fixed + normalSign * (wallThick + 0.04) : u);
        const [ix, iz] = siteToWorld(s.site, axis === "x" ? u : fixed - normalSign * 0.04, axis === "x" ? fixed - normalSign * 0.04 : u);
        const baseYaw = axis === "x" ? (normalSign > 0 ? 0 : Math.PI) : (normalSign > 0 ? Math.PI / 2 : -Math.PI / 2);
        const wy = siteYaw(s.site, baseYaw);
        ext.position.set(ox, winY, oz);
        ext.rotation.y = wy;
        intm.position.set(ix, winY, iz);
        intm.rotation.y = wy + Math.PI;
        group.add(ext, intm);
      }
    };
    addRow("x", box.minZ, box.minX + 1.5, box.maxX - 1.5, -1);
    addRow("x", box.maxZ, box.minX + 1.5, box.maxX - 1.5, 1);
    addRow("z", box.minX, box.minZ + 1.5, box.maxZ - 1.5, -1);
    addRow("z", box.maxX, box.minZ + 1.5, box.maxZ - 1.5, 1);
  }
  return group;
}
