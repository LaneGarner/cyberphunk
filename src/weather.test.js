import test from "node:test";
import assert from "node:assert/strict";
import { CLEAR_WEATHER, parseWeatherOverride, weatherVisuals, fetchLiveWeather, getEnvSettings, setTimeSetting, setWeatherSetting, TIME_STORAGE_KEY, WEATHER_STORAGE_KEY } from "./world/weather.js";
import { parsePlace, RETIRED_PLACES } from "./places.js";
import { spaces } from "./config.js";

test("Phase 15c: rain-soaked-plaza is retired and redirects to city start", () => {
  assert.ok(RETIRED_PLACES.includes("rain-soaked-plaza"));
  assert.equal(spaces.some((s) => s.slug === "rain-soaked-plaza"), false);
  const p = parsePlace("?place=rain-soaked-plaza", spaces);
  assert.deepEqual(p, { realm: "city", place: null });
});

test("Phase 15c: live weather override, manual switch, persistence, and fallback", async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  setTimeSetting("golden");
  setWeatherSetting("snow");
  assert.equal(getEnvSettings().timeSetting, "golden");
  assert.equal(getEnvSettings().weatherSetting, "snow");
  assert.equal(store.get(TIME_STORAGE_KEY), "golden");
  assert.equal(store.get(WEATHER_STORAGE_KEY), "snow");
  // Manual snow wins when no ?weather= override is set
  const man = await fetchLiveWeather({ search: "", setting: "snow" });
  assert.equal(man.kind, "snow");
  // ?weather= override wins over manual setting for testing
  const ov = await fetchLiveWeather({ search: "?weather=rain", setting: "snow" });
  assert.equal(ov.kind, "rain");
  const vRain = weatherVisuals(ov);
  assert.ok(vRain.rainRate > 0.5 && vRain.wetSheen > 0.5 && vRain.snowRate === 0);
  const vFog = weatherVisuals(parseWeatherOverride("?weather=fog"));
  assert.ok(vFog.fogMul > 2.5);
  // Reset to local & test offline fallback
  setTimeSetting("local");
  setWeatherSetting("local");
  const fb = await fetchLiveWeather({ search: "", setting: "local", fetcher: async () => { throw new Error("offline"); } });
  assert.deepEqual(fb, CLEAR_WEATHER);
});
