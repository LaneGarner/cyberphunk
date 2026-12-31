// Automatic live-FPS quality scaling (Phase 14): steps down DPR, shadows, bloom,
// water shader quality, and far detail when slow, and steps back up when smooth.

export const QUALITY_TIERS = [
  { tier: 0, name: "low", dprMax: 1.0, shadows: false, bloom: false, waterQuality: 0.35, farScale: 0.5 },
  { tier: 1, name: "medium", dprMax: 1.35, shadows: true, bloom: false, waterQuality: 0.65, farScale: 0.78 },
  { tier: 2, name: "high", dprMax: 2.0, shadows: true, bloom: true, waterQuality: 1.0, farScale: 1.0 },
];

export const SCALER_CONFIG = {
  downFps: 36,
  upFps: 54,
  downHoldSec: 2.0,
  upHoldSec: 5.0,
  cooldownSec: 3.0,
  emaAlpha: 0.12,
};

export function createQualityScaler({ initialTier = 2 } = {}) {
  let tier = Math.max(0, Math.min(2, initialTier));
  let avgFps = 60;
  let slowSec = 0;
  let fastSec = 0;
  let cooldown = 1.5;

  return {
    get tier() { return tier; },
    get spec() { return QUALITY_TIERS[tier]; },
    get fps() { return avgFps; },
    step(dt) {
      if (!Number.isFinite(dt) || dt <= 0.001 || dt > 0.25) return { changed: false, spec: QUALITY_TIERS[tier], fps: avgFps };
      const instFps = Math.min(120, 1 / dt);
      avgFps = avgFps + (instFps - avgFps) * SCALER_CONFIG.emaAlpha;
      if (cooldown > 0) {
        cooldown = Math.max(0, cooldown - dt);
        return { changed: false, spec: QUALITY_TIERS[tier], fps: avgFps };
      }
      if (avgFps < SCALER_CONFIG.downFps && tier > 0) {
        slowSec += dt;
        fastSec = 0;
        if (slowSec >= SCALER_CONFIG.downHoldSec) {
          tier -= 1;
          slowSec = 0;
          cooldown = SCALER_CONFIG.cooldownSec;
          return { changed: true, spec: QUALITY_TIERS[tier], fps: avgFps };
        }
      } else if (avgFps > SCALER_CONFIG.upFps && tier < 2) {
        fastSec += dt;
        slowSec = 0;
        if (fastSec >= SCALER_CONFIG.upHoldSec) {
          tier += 1;
          fastSec = 0;
          cooldown = SCALER_CONFIG.cooldownSec;
          return { changed: true, spec: QUALITY_TIERS[tier], fps: avgFps };
        }
      } else {
        slowSec = Math.max(0, slowSec - dt * 0.5);
        fastSec = Math.max(0, fastSec - dt * 0.5);
      }
      return { changed: false, spec: QUALITY_TIERS[tier], fps: avgFps };
    },
  };
}
