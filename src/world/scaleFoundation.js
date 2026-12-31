// Round 4 Phase 14: Scale-up foundation — proximity interior LOD streaming,
// per-device performance budget detection, and WebGPU probe with WebGL2 fallback.
// Rule: never permanently cut visual quality; full detail always restores up close.

export const INTERIOR_STREAM_RADIUS = 98;
export const INTERIOR_RESTORE_HYSTERESIS = 10;

export function updateInteriorProximityLOD(spacesObj, spaceConfigs, playerPos, camDist = 30) {
  if (!spacesObj || !spaceConfigs) return { visible: 0, culled: 0 };
  const [px, pz] = playerPos;
  // When zoomed far out (star-globe / aerial overview), interior props are hidden cleanly
  // while exterior shells, roofs, parks, towers and signs remain 100% visible.
  const aerialOverview = camDist > 160;
  let visible = 0;
  let culled = 0;

  for (const cfg of spaceConfigs) {
    const entry = spacesObj[cfg.slug];
    if (!entry?.group) continue;
    // Outdoor spaces stay visible from afar so the city skyline & parks stay rich.
    if (cfg.outdoor) {
      entry.group.visible = true;
      visible++;
      continue;
    }
    const cx = cfg.center?.[0] ?? 0;
    const cz = cfg.center?.[1] ?? 0;
    const dist = Math.hypot(cx - px, cz - pz);
    const wasVisible = entry.group.visible !== false;
    const cutoff = wasVisible ? INTERIOR_STREAM_RADIUS + INTERIOR_RESTORE_HYSTERESIS : INTERIOR_STREAM_RADIUS;
    const shouldShow = !aerialOverview && dist <= cutoff;
    entry.group.visible = shouldShow;
    if (shouldShow) visible++;
    else culled++;
  }
  return { visible, culled };
}

export function detectDeviceBudget(nav = globalThis.navigator) {
  const cores = Number(nav?.hardwareConcurrency) || 4;
  const mem = Number(nav?.deviceMemory) || 4;
  const saveData = Boolean(nav?.connection?.saveData);
  if (saveData || cores <= 2 || mem <= 2) {
    return { tier: "light", maxDpr: 1.25, interiorRadius: 72, shadowMapSize: 1024 };
  }
  if (cores >= 8 && mem >= 8) {
    return { tier: "high", maxDpr: 1.5, interiorRadius: 115, shadowMapSize: 2048 };
  }
  return { tier: "standard", maxDpr: 1.5, interiorRadius: INTERIOR_STREAM_RADIUS, shadowMapSize: 2048 };
}

export async function probeWebGPUSupport(nav = globalThis.navigator) {
  if (!nav?.gpu || typeof nav.gpu.requestAdapter !== "function") {
    return { supported: false, backend: "webgl2" };
  }
  try {
    const adapter = await nav.gpu.requestAdapter();
    if (!adapter) return { supported: false, backend: "webgl2" };
    return { supported: true, backend: "webgpu-ready-fallback-webgl2" };
  } catch {
    return { supported: false, backend: "webgl2" };
  }
}
