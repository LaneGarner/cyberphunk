// Pure time-of-day model for the city sky: the visitor's local clock (or a ?time=HH:MM
// test override) becomes sky, fog, light and night-glow values. No three.js here so it
// can be unit tested; colours are sRGB triples in 0..1.

const hm = (h, m) => h * 60 + m;
const DAY = 1440;

// Approximate local sunrise / sunset clock times at mid-month for a mid-northern city
// that keeps daylight saving. No geolocation: close enough to feel right.
export const SUN_TIMES = [
  [hm(7, 15), hm(17, 0)],
  [hm(6, 50), hm(17, 40)],
  [hm(7, 5), hm(19, 5)],
  [hm(6, 25), hm(19, 40)],
  [hm(5, 55), hm(20, 10)],
  [hm(5, 35), hm(20, 30)],
  [hm(5, 50), hm(20, 25)],
  [hm(6, 20), hm(19, 50)],
  [hm(6, 50), hm(19, 0)],
  [hm(7, 20), hm(18, 15)],
  [hm(6, 50), hm(16, 50)],
  [hm(7, 15), hm(16, 35)],
];

/** Sunrise / sunset (minutes after midnight) for a date, blended between mid-months. */
export function sunTimes(date) {
  const month = date.getMonth();
  const days = new Date(date.getFullYear(), month + 1, 0).getDate();
  const p = month + (date.getDate() - 15) / days;
  const i = Math.floor(p);
  const t = p - i;
  const a = SUN_TIMES[(i + 12) % 12];
  const b = SUN_TIMES[(i + 13) % 12];
  return { sunrise: a[0] + (b[0] - a[0]) * t, sunset: a[1] + (b[1] - a[1]) * t };
}

export function minutesOfDay(date) {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

/** Minutes after midnight from a ?time=HH:MM query (testing only), or null if absent/invalid. */
export function parseTimeParam(search) {
  const raw = new URLSearchParams(search).get("time");
  if (raw == null) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

// Highest sun of the day (radians), ~26° at the winter solstice to ~73° in June.
export function noonElevation(date) {
  const start = new Date(date.getFullYear(), 0, 1);
  const doy = Math.round((date - start) / 86400000);
  return ((50 + 23.5 * Math.sin((2 * Math.PI * (doy - 80)) / 365)) * Math.PI) / 180;
}

// Tycho-palette keyframes. `sun` is the directional light (moonlight at night), `glow`
// drives window, street-lamp and park lights, `stars` the star field opacity.
export const SKY_KEYS = {
  night: {
    zenith: "#060409", mid: "#110b16", horizon: "#2b1b28", fog: "#1d131b",
    sun: "#9aa6c8", sunIntensity: 0.35, hemiSky: "#4c3c5e", hemiGround: "#0f0a10", hemiIntensity: 0.4,
    stars: 1, glow: 1, env: 0.32, sunGlow: 0,
  },
  dawn: {
    zenith: "#231c33", mid: "#5e4060", horizon: "#c98070", fog: "#4e3340",
    sun: "#ffb08c", sunIntensity: 0.8, hemiSky: "#b88a98", hemiGround: "#20141b", hemiIntensity: 0.7,
    stars: 0.4, glow: 0.7, env: 0.55, sunGlow: 0.55,
  },
  sunrise: {
    zenith: "#5f6f80", mid: "#c99a8a", horizon: "#f0b376", fog: "#8a6260",
    sun: "#ffc490", sunIntensity: 1.8, hemiSky: "#f0c0a4", hemiGround: "#2c1e22", hemiIntensity: 0.95,
    stars: 0, glow: 0.3, env: 0.85, sunGlow: 0.85,
  },
  day: {
    zenith: "#86aaa4", mid: "#d4c4aa", horizon: "#efd9b6", fog: "#b08c7c",
    sun: "#fff0d6", sunIntensity: 3.0, hemiSky: "#f4e3c8", hemiGround: "#4a3a34", hemiIntensity: 1.25,
    stars: 0, glow: 0.08, env: 1.1, sunGlow: 0.35,
  },
  golden: {
    zenith: "#5a6276", mid: "#d3966e", horizon: "#f2aa62", fog: "#8c5c4e",
    sun: "#ffbb78", sunIntensity: 2.6, hemiSky: "#f0b08e", hemiGround: "#2c1a22", hemiIntensity: 1.05,
    stars: 0, glow: 0.35, env: 1.0, sunGlow: 0.9,
  },
  sunset: {
    zenith: "#2e2034", mid: "#a85a60", horizon: "#e8944a", fog: "#6c4044",
    sun: "#ff9c5c", sunIntensity: 1.7, hemiSky: "#e0a08a", hemiGround: "#26161c", hemiIntensity: 0.9,
    stars: 0.08, glow: 0.65, env: 0.85, sunGlow: 1.0,
  },
  dusk: {
    zenith: "#110b18", mid: "#3a2638", horizon: "#93524c", fog: "#3a2430",
    sun: "#d88a6c", sunIntensity: 0.6, hemiSky: "#8a6070", hemiGround: "#160e14", hemiIntensity: 0.55,
    stars: 0.7, glow: 0.9, env: 0.5, sunGlow: 0.35,
  },
};

const COLOR_FIELDS = ["zenith", "mid", "horizon", "fog", "sun", "hemiSky", "hemiGround"];
const NUMBER_FIELDS = ["sunIntensity", "hemiIntensity", "stars", "glow", "env", "sunGlow"];

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const KEY_RGB = Object.fromEntries(
  Object.entries(SKY_KEYS).map(([k, v]) => [k, Object.fromEntries(COLOR_FIELDS.map((f) => [f, hexToRgb(v[f])]))])
);

/** Keyframes (minute, key) through one day, in order, for given sunrise / sunset. */
export function skyTimeline({ sunrise: R, sunset: S }) {
  return [
    [R - 70, "night"],
    [R - 25, "dawn"],
    [R + 15, "sunrise"],
    [R + 100, "day"],
    [S - 110, "day"],
    [S - 55, "golden"],
    [S - 5, "sunset"],
    [S + 30, "dusk"],
    [S + 75, "night"],
  ];
}

const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smoothstep = (a, b, v) => smooth(clamp((v - a) / (b - a), 0, 1));
const wrap = (m) => ((m % DAY) + DAY) % DAY;

function normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

// The sun rises toward +x/-z, passes over +z at noon and sets toward -x/-z (the low glow
// the start view looks into).
const AZ_START = Math.atan2(-0.6, 0.8);
const AZ_SPAN = Math.PI + 2 * Math.atan2(0.6, 0.8);
const MOON = normalize([0.35, 0.8, 0.48]);

export function sunDirection(minutes, { sunrise: R, sunset: S }, noonEl = (50 * Math.PI) / 180) {
  const m = wrap(minutes);
  const f = (m - R) / (S - R);
  let el;
  if (f >= 0 && f <= 1) {
    el = noonEl * Math.sin(Math.PI * f);
  } else {
    const g = wrap(m - S) / (DAY - (S - R));
    el = -noonEl * 0.7 * Math.sin(Math.PI * g);
  }
  const az = AZ_START + clamp(f, -0.15, 1.15) * AZ_SPAN;
  return [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
}

/** Sky state at `minutes` after local midnight. */
export function skyAt(minutes, sun, noonEl) {
  const tl = skyTimeline(sun);
  let m = wrap(minutes);
  if (m < tl[0][0]) m += DAY;
  let from = tl[tl.length - 1];
  let to = [tl[0][0] + DAY, tl[0][1]];
  for (let i = 0; i < tl.length - 1; i++) {
    if (m >= tl[i][0] && m < tl[i + 1][0]) {
      from = tl[i];
      to = tl[i + 1];
      break;
    }
  }
  const t = smooth(clamp((m - from[0]) / (to[0] - from[0]), 0, 1));
  const a = SKY_KEYS[from[1]];
  const b = SKY_KEYS[to[1]];
  const out = { minutes: wrap(minutes), sunrise: sun.sunrise, sunset: sun.sunset, phase: t < 0.5 ? from[1] : to[1], from: from[1], to: to[1], t };
  for (const f of COLOR_FIELDS) {
    const ca = KEY_RGB[from[1]][f];
    const cb = KEY_RGB[to[1]][f];
    out[f] = [0, 1, 2].map((i) => ca[i] + (cb[i] - ca[i]) * t);
  }
  for (const f of NUMBER_FIELDS) out[f] = a[f] + (b[f] - a[f]) * t;

  const dir = sunDirection(minutes, sun, noonEl);
  out.sunDir = dir;
  // 0 with the sun down, 1 once it clears the rooftops. Stars only show without it.
  out.daylight = smoothstep(-0.04, 0.14, dir[1]);
  out.stars *= 1 - smoothstep(0, 0.12, dir[1]);
  out.sunDisc = smoothstep(-0.03, 0.03, dir[1]);
  // Cloud cards: sunlit tops warm toward the sun colour by day, dim blue-grey at night.
  const lit = 0.18 + 0.82 * out.daylight;
  out.cloudLit = [0, 1, 2].map((i) => (out.sun[i] * 0.55 + out.horizon[i] * 0.45) * lit);
  out.cloudShade = [0, 1, 2].map((i) => out.mid[i] * (0.45 + 0.4 * out.daylight) + out.zenith[i] * 0.15);
  // Shadow-casting light: the sun while it is up, easing to a high moon after dark,
  // never grazing the ground.
  const up = normalize([dir[0], Math.max(dir[1], 0.12), dir[2]]);
  const w = smoothstep(-0.03, 0.14, dir[1]);
  let light = normalize([MOON[0] + (up[0] - MOON[0]) * w, MOON[1] + (up[1] - MOON[1]) * w, MOON[2] + (up[2] - MOON[2]) * w]);
  if (light[1] < 0.2) {
    const k = Math.sqrt(1 - 0.04) / (Math.hypot(light[0], light[2]) || 1);
    light = [light[0] * k, 0.2, light[2] * k];
  }
  out.lightDir = light;
  return out;
}

/** Sky for a date (the visitor's clock), optionally pinned to `overrideMinutes`. */
export function skyForDate(date, overrideMinutes = null) {
  const minutes = overrideMinutes ?? minutesOfDay(date);
  return skyAt(minutes, sunTimes(date), noonElevation(date));
}

/** Changes only when the environment map would look meaningfully different. */
// Six steps per keyframe blend (none while holding one key) plus the sun panel moving.
export function envSignature(sky) {
  const step = sky.from === sky.to ? 0 : Math.round(sky.t * 6);
  return `${sky.from}>${sky.to}:${step}|${sky.lightDir.map((v) => Math.round(v * 6)).join(",")}`;
}
