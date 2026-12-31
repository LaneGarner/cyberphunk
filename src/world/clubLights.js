// Club lights driven by the music: a pure mapping from live analyser bands
// { low, mid, high, active } (0..1) to a light state the scene applies each frame.
//
// - Kick / low end pulses the main lights (`pulse`).
// - Mids and highs shift the colour (`hue`, 0 warm amber .. 1 plum) and the accent strips.
// - Detected beats drive the moving lights (`sweep`) and a short `flash`.
// - Calm idle (slow breathing, slow drift) when nothing plays.
// Beats (and so flashes) never come faster than 3 per second (WCAG 2.3.1); with
// prefers-reduced-motion they are capped at 1 per second, dimmer, and the sweep slows.

export const CLUB_FLASH_HZ = 3;
export const CLUB_REDUCED_FLASH_HZ = 1;
const SILENCE = 0.04;

const ease = (x, target, tau, dt) => x + (target - x) * (1 - Math.exp(-dt / Math.max(tau, 1e-4)));
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function createClubLights() {
  const s = {
    time: 0,
    low: 0,
    mid: 0,
    high: 0,
    lowAvg: 0,
    music: 0,
    lastBeat: -Infinity,
    beats: 0,
    beat: false,
    flash: 0,
    sweep: 0,
    pulse: 0.55,
    hue: 0.5,
    accent: 0.3,
    idle: true,
  };

  function step(bands, dt, { reducedMotion = false } = {}) {
    const d = Math.max(0, Math.min(dt, 0.1));
    s.time += d;
    const rawLow = bands?.active ? clamp01(bands.low) : 0;
    const rawMid = bands?.active ? clamp01(bands.mid) : 0;
    const rawHigh = bands?.active ? clamp01(bands.high) : 0;
    const playing = rawLow + rawMid + rawHigh > SILENCE;

    s.low = ease(s.low, rawLow, rawLow > s.low ? (reducedMotion ? 0.6 : 0.3) : reducedMotion ? 0.9 : 0.5, d);
    s.mid = ease(s.mid, rawMid, reducedMotion ? 0.6 : 0.2, d);
    s.high = ease(s.high, rawHigh, reducedMotion ? 0.6 : 0.2, d);
    s.lowAvg = ease(s.lowAvg, rawLow, 1.0, d);
    s.music = ease(s.music, playing ? 1 : 0, 0.6, d);

    const minGap = 1 / (reducedMotion ? CLUB_REDUCED_FLASH_HZ : CLUB_FLASH_HZ);
    s.beat = playing && rawLow > 0.18 && rawLow > s.lowAvg * 1.25 + 0.04 && s.time - s.lastBeat >= minGap;
    if (s.beat) {
      s.lastBeat = s.time;
      s.beats += 1;
      s.flash = reducedMotion ? 0.35 : 1;
    } else {
      s.flash *= Math.exp(-d / (reducedMotion ? 0.3 : 0.12));
    }

    const drift = reducedMotion ? 0.05 : 0.15;
    s.sweep += d * (drift + s.music * (reducedMotion ? 0.05 : 0.25 + 0.5 * s.low)) + (s.beat && !reducedMotion ? 0.3 : 0);

    const idlePulse = reducedMotion ? 0.6 : 0.58 + 0.06 * Math.sin(s.time * 0.8);
    const idleHue = reducedMotion ? 0.5 : 0.5 + 0.12 * Math.sin(s.time * 0.12);
    const livePulse = reducedMotion ? 0.5 + 0.3 * s.low + 0.15 * s.flash : 0.42 + 0.5 * s.low + 0.4 * s.flash;
    const liveHue = clamp01(0.15 + 0.6 * s.mid + 1.1 * s.high);
    const liveAccent = reducedMotion ? 0.3 + 0.4 * s.high : 0.25 + 1.1 * s.high + 0.3 * s.flash;
    const m = s.music;
    s.pulse = idlePulse + (livePulse - idlePulse) * m;
    s.hue = idleHue + (liveHue - idleHue) * m;
    s.accent = 0.3 + (liveAccent - 0.3) * m;
    s.idle = m < 0.05;
    return s;
  }

  return { state: s, step };
}
