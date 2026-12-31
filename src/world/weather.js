// Live local weather & persisted Time/Weather user settings (Phase 15c).
import { parseTimeParam, sunTimes } from "../skyClock.js";
export const CLEAR_WEATHER = { kind: "clear", intensity: 0, cloudCover: 0, wind: 0 };
export const WEATHER_REFRESH_MS = 15 * 60 * 1000;
export const TIME_STORAGE_KEY = "cyberphunk.timeSetting";
export const WEATHER_STORAGE_KEY = "cyberphunk.weatherSetting";

// Clock hours for each Time choice (null = the visitor's own clock).
export const TIME_PRESETS = {
  local: null,
  dawn: 6.2,
  day: 13.0,
  golden: 17.6,
  dusk: 19.6,
  night: 23.0,
};

export const WEATHER_PRESETS = {
  clear: { kind: "clear", intensity: 0, cloudCover: 0, wind: 2 },
  "partly-cloudy": { kind: "partly-cloudy", intensity: 0.2, cloudCover: 0.45, wind: 5 },
  cloudy: { kind: "overcast", intensity: 0.4, cloudCover: 0.88, wind: 8 },
  overcast: { kind: "overcast", intensity: 0.4, cloudCover: 0.88, wind: 8 },
  fog: { kind: "fog", intensity: 0.8, cloudCover: 0.72, wind: 3 },
  drizzle: { kind: "drizzle", intensity: 0.35, cloudCover: 0.72, wind: 6 },
  rain: { kind: "rain", intensity: 0.7, cloudCover: 0.84, wind: 12 },
  "heavy-rain": { kind: "heavy-rain", intensity: 0.95, cloudCover: 0.94, wind: 18 },
  thunder: { kind: "thunder", intensity: 0.95, cloudCover: 0.95, wind: 22 },
  snow: { kind: "snow", intensity: 0.72, cloudCover: 0.82, wind: 7 },
};

function readStored(key, allowed, fallback) {
  try {
    const v = globalThis.localStorage?.getItem(key);
    return v && Object.prototype.hasOwnProperty.call(allowed, v) ? v : fallback;
  } catch {
    return fallback;
  }
}

const WEATHER_OPTIONS = { local: true, clear: true, cloudy: true, fog: true, rain: true, snow: true, thunder: true };
let envSnap = {
  timeSetting: readStored(TIME_STORAGE_KEY, TIME_PRESETS, "local"),
  weatherSetting: readStored(WEATHER_STORAGE_KEY, WEATHER_OPTIONS, "local"),
};
const envListeners = new Set();
const emitEnv = () => { for (const fn of envListeners) fn(); };

export function getEnvSettings() { return envSnap; }
export function subscribeEnvSettings(fn) { envListeners.add(fn); return () => envListeners.delete(fn); }

// A ?time= link pins the sky only until the visitor picks a time themselves.
let manualTimeChosen = false;
export const timeChosenManually = () => manualTimeChosen;

function dropTimeParam() {
  try {
    const loc = globalThis.location;
    const hist = globalThis.history;
    if (!loc || !hist?.replaceState) return false;
    const q = new URLSearchParams(loc.search);
    if (!q.has("time")) return false;
    q.delete("time");
    const rest = q.toString();
    hist.replaceState(hist.state, "", `${loc.pathname}${rest ? `?${rest}` : ""}${loc.hash}`);
    return true;
  } catch {
    return false;
  }
}

export function setTimeSetting(next) {
  const v = Object.prototype.hasOwnProperty.call(TIME_PRESETS, next) ? next : "local";
  const wasManual = manualTimeChosen;
  manualTimeChosen = true;
  const droppedUrl = dropTimeParam();
  if (envSnap.timeSetting === v) {
    if (!wasManual || droppedUrl) emitEnv();
    return;
  }
  envSnap = { ...envSnap, timeSetting: v };
  try { globalThis.localStorage?.setItem(TIME_STORAGE_KEY, v); } catch {}
  emitEnv();
}

export function setWeatherSetting(next) {
  const v = Object.prototype.hasOwnProperty.call(WEATHER_OPTIONS, next) ? next : "local";
  if (envSnap.weatherSetting === v) return;
  envSnap = { ...envSnap, weatherSetting: v };
  try { globalThis.localStorage?.setItem(WEATHER_STORAGE_KEY, v); } catch {}
  emitEnv();
}

// Dawn, golden hour and dusk follow the day's sunrise / sunset (the sky keyframes), so
// each choice shows its own sky in any month; day and night are fixed clock times.
const SUN_ANCHORED = {
  dawn: (sun) => sun.sunrise - 25,
  golden: (sun) => sun.sunset - 55,
  dusk: (sun) => sun.sunset + 30,
};

/** Minutes after midnight a Time choice pins the sky to, or null for the live clock. */
export function presetMinutes(setting, date = new Date()) {
  const h = TIME_PRESETS[setting];
  if (h == null) return null;
  const anchored = SUN_ANCHORED[setting];
  return anchored ? anchored(sunTimes(date)) : h * 60;
}

/**
 * The sky's pinned time in minutes, or null for the live clock. A valid ?time=HH:MM wins
 * until the visitor picks a time in the controls menu; after that their choice always wins.
 */
export function effectiveTimeOverride(search = "", setting = envSnap.timeSetting, manual = manualTimeChosen, date = new Date()) {
  if (!manual) {
    const fromUrl = parseTimeParam(search);
    if (fromUrl !== null) return fromUrl;
  }
  return presetMinutes(setting, date);
}

export function parseWeatherOverride(search = "") {
  const q = new URLSearchParams(search);
  const raw = (q.get("weather") || "").trim().toLowerCase();
  return WEATHER_PRESETS[raw] ?? null;
}

export function weatherVisuals(w = CLEAR_WEATHER) {
  const kind = w?.kind || "clear";
  const intensity = Math.max(0, Math.min(1, Number(w?.intensity) || 0));
  const cloudCover = Math.max(0, Math.min(1, Number(w?.cloudCover) || 0));
  const isRain = kind === "drizzle" || kind === "rain" || kind === "heavy-rain" || kind === "thunder";
  const isSnow = kind === "snow";
  const fogMul = kind === "fog" ? 3.2 : kind === "heavy-rain" || kind === "thunder" ? 1.85 : isRain || isSnow ? 1.45 : 1 + cloudCover * 0.25;
  const starDim = Math.max(0.12, 1 - cloudCover * 0.82);
  const wetSheen = isRain ? Math.min(1, 0.45 + intensity * 0.55) : 0;
  return { kind, cloudCover, rainRate: isRain ? Math.max(0.25, intensity) : 0, snowRate: isSnow ? Math.max(0.35, intensity) : 0, fogMul, starDim, wetSheen, thunder: kind === "thunder", wind: Math.max(0, Number(w?.wind) || 0) };
}

export async function fetchLiveWeather({ search = "", setting = envSnap.weatherSetting, fetcher = globalThis.fetch } = {}) {
  const ov = parseWeatherOverride(search);
  if (ov) return ov;
  if (setting && setting !== "local" && WEATHER_PRESETS[setting]) return WEATHER_PRESETS[setting];
  if (typeof fetcher !== "function") return CLEAR_WEATHER;
  try {
    const res = await fetcher("/api/weather");
    if (!res.ok) return CLEAR_WEATHER;
    const data = await res.json();
    if (!data || !WEATHER_PRESETS[data.kind]) return CLEAR_WEATHER;
    return {
      kind: data.kind,
      intensity: Math.max(0, Math.min(1, Number(data.intensity) || 0)),
      cloudCover: Math.max(0, Math.min(1, Number(data.cloudCover) || 0)),
      wind: Math.max(0, Number(data.wind) || 0),
    };
  } catch {
    return CLEAR_WEATHER;
  }
}
