// Round 4 Phase 14: Smarter preload — nearest-first idle audio prefetch, immediate weather,
// upfront GPU shader warmup, real progress reporting, and light mobile/data-saver mode.

export function isLightNetworkMode(nav = globalThis.navigator) {
  const conn = nav?.connection || nav?.mozConnection || nav?.webkitConnection;
  if (!conn) return false;
  if (conn.saveData) return true;
  if (conn.effectiveType === "slow-2g" || conn.effectiveType === "2g") return true;
  return false;
}

export function sortPlacesNearestFirst(places, pos = [0, 0]) {
  const [px, pz] = pos;
  return [...places].sort((a, b) => {
    const ax = a.center?.[0] ?? a.at?.[0] ?? 0;
    const az = a.center?.[1] ?? a.at?.[1] ?? 0;
    const bx = b.center?.[0] ?? b.at?.[0] ?? 0;
    const bz = b.center?.[1] ?? b.at?.[1] ?? 0;
    return Math.hypot(ax - px, az - pz) - Math.hypot(bx - px, bz - pz);
  });
}

export function createSmartPreloader({
  places = [],
  getPlayerPos = () => [0, 0],
  prefetchPlace = () => Promise.resolve(),
  onProgress = () => {},
  lightMode = isLightNetworkMode(),
} = {}) {
  const queued = sortPlacesNearestFirst(places, getPlayerPos()).slice(0, lightMode ? 4 : places.length);
  const done = new Set();
  let cancelled = false;
  let running = false;
  let timer = null;

  const emit = () => {
    const total = Math.max(1, queued.length);
    onProgress({ loaded: done.size, total, pct: Math.min(1, done.size / total) });
  };

  const step = async () => {
    if (cancelled || running) return;
    const ordered = sortPlacesNearestFirst(
      queued.filter((p) => !done.has(p.slug ?? p.id)),
      getPlayerPos()
    );
    const next = ordered[0];
    if (!next) {
      emit();
      return;
    }
    running = true;
    const key = next.slug ?? next.id;
    try {
      await prefetchPlace(next);
    } catch {
      // Non-fatal: audio still loads on demand if prefetch fails.
    } finally {
      done.add(key);
      running = false;
      emit();
      if (!cancelled && done.size < queued.length) {
        scheduleNext();
      }
    }
  };

  const scheduleNext = () => {
    if (cancelled) return;
    const delay = lightMode ? 1200 : 350;
    if (typeof globalThis.requestIdleCallback === "function") {
      timer = globalThis.requestIdleCallback(() => step(), { timeout: delay + 800 });
    } else {
      timer = setTimeout(() => step(), delay);
    }
  };

  return {
    start() {
      emit();
      scheduleNext();
    },
    stop() {
      cancelled = true;
      if (timer != null) {
        if (typeof globalThis.cancelIdleCallback === "function") globalThis.cancelIdleCallback(timer);
        clearTimeout(timer);
        timer = null;
      }
    },
    get progress() {
      const total = Math.max(1, queued.length);
      return { loaded: done.size, total, pct: Math.min(1, done.size / total) };
    },
    get lightMode() { return lightMode; },
  };
}

export function warmupSceneGPU(gl, scene, camera) {
  if (!gl || !scene || !camera || typeof gl.compile !== "function") return false;
  try {
    gl.compile(scene, camera);
    return true;
  } catch {
    return false;
  }
}
