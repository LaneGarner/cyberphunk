// Phase 15d: Business signs above every space entrance (all lowercase matching map names,
// styled per business: neon tube, painted wood/brass, or classic marquee) + cheap
// emissive-card mullioned exterior & interior windows (colliders stay solid).
import * as THREE from "three";
import { spaces } from "../config.js";
import { SPACE_INTERIORS, SPACE_CEILINGS } from "./shells.js";
import { siteToWorld, siteYaw } from "../sites.js";

export const SPACE_SIGN_SPECS = {
  rooftop:                   { label: "rooftop",          design: "brass-arch",      bg: "#261c14", fg: "#ffe6b8", accent: "#f0b376", frame: "#b88a4a", font: "600 46px Georgia, serif",                shape: "arch",   emissive: 0.9,  windows: true },
  pizzeria:                  { label: "pizzeria",         design: "neon-pill",       bg: "#160d12", fg: "#fff5f0", accent: "#ff5e5e", frame: "#2a161c", font: "700 50px system-ui, sans-serif",         shape: "pill",   emissive: 1.35, windows: true },
  "record-shop":             { label: "record shop",      design: "vinyl-marquee",   bg: "#1e1814", fg: "#fff2cc", accent: "#ffd166", frame: "#3b2c1e", font: "700 46px 'Space Mono', monospace",       shape: "wide",   emissive: 0.95, windows: true },
  "underground-club":        { label: "club",             design: "steel-neon-bar",  bg: "#0e0b16", fg: "#ffe8f8", accent: "#ff4db8", frame: "#1a1726", font: "800 56px system-ui, sans-serif",         shape: "slim",   emissive: 1.45, windows: false },
  "elevated-train-platform": { label: "train",            design: "deco-bronze",     bg: "#1b1815", fg: "#f7e2b8", accent: "#e5b869", frame: "#7a5e32", font: "700 48px Georgia, serif",                shape: "deco",   emissive: 0.85, windows: true },
  "pier-lighthouse":         { label: "pier",             design: "driftwood-beacon",bg: "#182428", fg: "#dff9f6", accent: "#7ae5dc", frame: "#4a5c5e", font: "600 48px Georgia, serif",                shape: "plank",  emissive: 0.95, windows: true },
  "music-store":             { label: "music store",      design: "amp-faceplate",   bg: "#151518", fg: "#f5e9cc", accent: "#f2c14e", frame: "#8d929c", font: "700 44px 'Space Mono', monospace",       shape: "amp",    emissive: 0.9,  windows: true },
  "recording-studio":        { label: "recording studio", design: "on-air-lightbox", bg: "#1c1210", fg: "#fff2ea", accent: "#ff4f4f", frame: "#5e3d28", font: "700 40px 'Space Mono', monospace",       shape: "box",    emissive: 1.25, windows: false },
  hall:                      { label: "hall",             design: "walnut-chamber",  bg: "#231710", fg: "#f6dfba", accent: "#e8c080", frame: "#6b472b", font: "600 46px Georgia, serif",                shape: "arch",   emissive: 0.78, windows: true },
  "coffee-shop":             { label: "coffee shop",      design: "ceramic-oak",     bg: "#2c221b", fg: "#f7ead8", accent: "#d8a472", frame: "#8a6242", font: "500 44px Georgia, serif",                shape: "plaque", emissive: 0.68, windows: true },
  gym:                       { label: "gym",              design: "iron-led-bar",    bg: "#10161e", fg: "#e6fcff", accent: "#4df0ff", frame: "#2d3846", font: "800 54px system-ui, sans-serif",         shape: "slim",   emissive: 1.3,  windows: true },
  library:                   { label: "library",          design: "green-bookplate", bg: "#14241c", fg: "#f0ddb0", accent: "#d4b06a", frame: "#856a38", font: "600 48px Georgia, serif",                shape: "plaque", emissive: 0.65, windows: true },
  "juice-bar":               { label: "juice bar",        design: "citrus-prism",    bg: "#122416", fg: "#f2ffe8", accent: "#7eff8a", frame: "#2d5a34", font: "700 46px system-ui, sans-serif",         shape: "pill",   emissive: 1.25, windows: true },
  "farmers-market":          { label: "market",           design: "timber-canopy",   bg: "#302114", fg: "#fff0cf", accent: "#f6c97a", frame: "#7d5530", font: "700 48px Georgia, serif",                shape: "plank",  emissive: 0.72, windows: false },
  "vegetable-garden":        { label: "garden",           design: "cedar-botanical", bg: "#1d2618", fg: "#e5f4d4", accent: "#b5e091", frame: "#5a4630", font: "600 46px Georgia, serif",                shape: "plank",  emissive: 0.7,  windows: false },
  "rooftop-pool":            { label: "roof pool",        design: "aqua-glass-neon", bg: "#0e222b", fg: "#e8fcff", accent: "#60e8ff", frame: "#285e70", font: "700 46px system-ui, sans-serif",         shape: "pill",   emissive: 1.3,  windows: false },
  "the-boardwalk":           { label: "the boardwalk",    design: "nautical-lantern",bg: "#162426", fg: "#e2f8f5", accent: "#88e0d8", frame: "#6d553a", font: "600 42px Georgia, serif",                shape: "plank",  emissive: 0.85, windows: false },
  greenbelt:                 { label: "greenbelt",        design: "limestone-trail", bg: "#272520", fg: "#e6f2d8", accent: "#9be588", frame: "#6e6a5c", font: "600 46px Georgia, serif",                shape: "plaque", emissive: 0.72, windows: false },
};

function makeSignTexture(spec) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = spec.bg;
  ctx.fillRect(0, 0, 512, 128);

  // Per-design bespoke border & graphic motif
  ctx.strokeStyle = spec.accent;
  if (spec.design === "vinyl-marquee") {
    ctx.lineWidth = 7;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = "#fff1c9";
    for (let x = 26; x <= 486; x += 28) {
      ctx.beginPath(); ctx.arc(x, 16, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x, 112, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    // Twin vinyl disc emblems flanking the label
    for (const cx of [46, 466]) {
      ctx.strokeStyle = spec.accent; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, 64, 22, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = spec.accent;
      ctx.beginPath(); ctx.arc(cx, 64, 6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (spec.design === "neon-pill" || spec.design === "citrus-prism" || spec.design === "aqua-glass-neon") {
    ctx.lineWidth = 6;
    ctx.shadowColor = spec.accent;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.roundRect?.(12, 14, 488, 100, 48) ?? ctx.strokeRect(12, 14, 488, 100);
    ctx.stroke();
    ctx.shadowBlur = 0;
  } else if (spec.design === "deco-bronze" || spec.design === "brass-arch" || spec.design === "walnut-chamber") {
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, 492, 108);
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 472, 88);
  } else if (spec.design === "amp-faceplate") {
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    // Pilot jewel + tiny knob ticks
    ctx.fillStyle = "#ff4a4a";
    ctx.beginPath(); ctx.arc(38, 64, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = spec.accent; ctx.lineWidth = 2;
    for (const kx of [456, 476]) { ctx.beginPath(); ctx.arc(kx, 64, 6, 0, Math.PI * 2); ctx.stroke(); }
  } else if (spec.design === "on-air-lightbox") {
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, 492, 108);
    ctx.fillStyle = "#ff4f4f";
    ctx.beginPath(); ctx.arc(36, 64, 9, 0, Math.PI * 2); ctx.fill();
  } else if (spec.design === "steel-neon-bar" || spec.design === "iron-led-bar") {
    ctx.fillStyle = spec.accent;
    ctx.fillRect(20, 16, 472, 4);
    ctx.fillRect(20, 108, 472, 4);
  } else {
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, 488, 104);
  }

  ctx.font = spec.font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (spec.emissive >= 1.1) {
    ctx.shadowColor = spec.accent;
    ctx.shadowBlur = 18;
  }
  ctx.fillStyle = spec.fg;
  ctx.fillText(spec.label.toLowerCase(), 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Where a space's business sign hangs (x, z): just back from the entrance toward the facade. */
export function signSpot(s) {
  const [cx, cz] = s.center;
  const [ex, ez] = s.entrance;
  const len = Math.hypot(ex - cx, ez - cz) || 1;
  const pull = s.outdoor ? 0.6 : 1.35;
  return [ex - ((ex - cx) / len) * pull, ez - ((ez - cz) / len) * pull];
}

/** Structural mount spec for a space sign so no sign ever floats. */
export function signMountSpec(s) {
  const baseY = s.bounds?.minY ?? 0;
  const signY = baseY + (s.outdoor ? 3.6 : Math.min((SPACE_CEILINGS[s.slug] ?? 5.4) - 0.85, 4.35));
  if (s.outdoor) {
    return { kind: "posts", baseY, topY: signY - 0.42, touchesGround: true };
  }
  return { kind: "wall-brackets", baseY: signY, topY: signY, touchesWall: true };
}

export function buildSignsAndWindows(glow = []) {
  const group = new THREE.Group();
  group.name = "space-signs-and-windows";
  const signGeo = new THREE.BoxGeometry(3.8, 0.92, 0.14);
  const postMat = new THREE.MeshStandardMaterial({ color: "#262830", roughness: 0.55, metalness: 0.55 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: "#44464e", roughness: 0.8, metalness: 0.15 });

  for (const s of spaces) {
    const spec = SPACE_SIGN_SPECS[s.slug];
    if (!spec) continue;
    const [ex, ez] = s.entrance;
    const [cx, cz] = s.center;
    const outDx = ex - cx;
    const outDz = ez - cz;
    const outYaw = Math.atan2(outDx, outDz);
    const tex = makeSignTexture(spec);
    const baseEm = spec.emissive ?? 0.85;
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: new THREE.Color(baseEm >= 1.1 ? spec.accent : "#ffdcb0"),
      emissiveIntensity: baseEm, roughness: 0.32,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: spec.frame || "#1d1d24", roughness: 0.55, metalness: 0.45 });
    glow.push((g) => {
      faceMat.emissiveIntensity = baseEm * 0.45 + g * baseEm * 0.9;
    });
    const sx = spec.shape === "wide" ? 1.14 : spec.shape === "slim" ? 0.92 : 1.0;
    const sy = spec.shape === "slim" ? 0.78 : spec.shape === "arch" || spec.shape === "deco" ? 1.12 : 1.0;
    const mount = signMountSpec(s);
    const signY = (s.bounds?.minY ?? 0) + (s.outdoor ? 3.6 : Math.min((SPACE_CEILINGS[s.slug] ?? 5.4) - 0.85, 4.35));
    const [sxw, szw] = signSpot(s);

    const holder = new THREE.Group();
    holder.name = "sign-" + s.slug;
    holder.position.set(sxw, 0, szw);
    holder.rotation.y = outYaw;

    const sign = new THREE.Mesh(signGeo, [trimMat, trimMat, trimMat, trimMat, faceMat, trimMat]);
    sign.scale.set(sx, sy, 1);
    sign.position.set(0, signY, 0);
    holder.add(sign);

    const halfSpan = Math.max(1.2, 1.55 * sx);
    if (mount.kind === "posts") {
      const postH = Math.max(0.5, mount.topY - mount.baseY);
      const postGeo = new THREE.CylinderGeometry(0.065, 0.08, postH, 8);
      const plinthGeo = new THREE.BoxGeometry(0.32, 0.16, 0.32);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(side * halfSpan, mount.baseY + postH * 0.5, 0);
        holder.add(post);
        const plinth = new THREE.Mesh(plinthGeo, plinthMat);
        plinth.position.set(side * halfSpan, mount.baseY + 0.08, 0);
        holder.add(plinth);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 0.2, 0.08, 0.1), postMat);
      bar.position.set(0, mount.topY, 0);
      holder.add(bar);
    } else {
      const strutGeo = new THREE.BoxGeometry(0.09, 0.1, 0.95);
      const plateGeo = new THREE.BoxGeometry(0.24, 0.28, 0.06);
      for (const side of [-1, 1]) {
        const strut = new THREE.Mesh(strutGeo, postMat);
        strut.position.set(side * halfSpan * 0.75, signY, -0.48);
        holder.add(strut);
        const plate = new THREE.Mesh(plateGeo, postMat);
        plate.position.set(side * halfSpan * 0.75, signY, -0.92);
        holder.add(plate);
      }
    }
    group.add(holder);
  }
  return group;
}
