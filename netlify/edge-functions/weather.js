// Netlify Edge Function: coarse city-level local weather via Open-Meteo (free, no API key).
// Uses Netlify geo context with zero browser permission prompts; never logs or stores location.
function mapWmo(code, cloudCover = 0, precip = 0, wind = 0) {
  const c = Number(code) || 0;
  const cc = Math.max(0, Math.min(1, (Number(cloudCover) || 0) / 100));
  const w = Math.max(0, Number(wind) || 0);
  if (c >= 95) return { kind: "thunder", intensity: 0.9, cloudCover: Math.max(0.85, cc), wind: w };
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { kind: "snow", intensity: Math.min(1, Math.max(0.45, (Number(precip) || 1) * 0.4)), cloudCover: Math.max(0.7, cc), wind: w };
  if (c === 65 || c === 82) return { kind: "heavy-rain", intensity: 0.95, cloudCover: Math.max(0.85, cc), wind: w };
  if ((c >= 61 && c <= 67) || c === 80 || c === 81) return { kind: "rain", intensity: 0.65, cloudCover: Math.max(0.75, cc), wind: w };
  if (c >= 51 && c <= 57) return { kind: "drizzle", intensity: 0.35, cloudCover: Math.max(0.65, cc), wind: w };
  if (c === 45 || c === 48) return { kind: "fog", intensity: 0.75, cloudCover: Math.max(0.6, cc), wind: w };
  if (c === 3 || cc >= 0.8) return { kind: "overcast", intensity: 0.4, cloudCover: Math.max(0.8, cc), wind: w };
  if (c === 1 || c === 2 || cc >= 0.25) return { kind: "partly-cloudy", intensity: 0.2, cloudCover: Math.max(0.3, cc), wind: w };
  return { kind: "clear", intensity: 0, cloudCover: cc, wind: w };
}

export default async (_req, context) => {
  const fallback = { kind: "clear", intensity: 0, cloudCover: 0, wind: 0 };
  const lat = context?.geo?.latitude;
  const lon = context?.geo?.longitude;
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" };
  if (typeof lat !== "number" || typeof lon !== "number") {
    return new Response(JSON.stringify(fallback), { headers });
  }
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=weather_code,cloud_cover,precipitation,wind_speed_10m`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return new Response(JSON.stringify(fallback), { headers });
    const data = await res.json();
    const cur = data?.current ?? {};
    const state = mapWmo(cur.weather_code, cur.cloud_cover, cur.precipitation, cur.wind_speed_10m);
    return new Response(JSON.stringify(state), { headers });
  } catch {
    return new Response(JSON.stringify(fallback), { headers });
  }
};
