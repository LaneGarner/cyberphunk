// Live interactive street drone built on the original recorded seamless loop (droneBuffer.js).
// No synthesized oscillator voices: the loop itself plays through a gentle real-time chain —
// two crossfaded loop layers -> slowly swept lowpass -> LFO vibrato/chorus delay -> feedback
// delay wash. Every move is slow and small (a few cents, wide filter sweeps, low Q) so it stays
// serene and the groove of the loop is never broken.

export const PLACE_DRONE_VIBES = {
  "vegetable-garden": { filterMult: 0.88, lfoRateMult: 0.85, lfoDepthMult: 1.05, reverbAdd: 0.04, detuneAdd: 1, layerAdd: 0.06 },
  "rooftop-pool": { filterMult: 1.24, lfoRateMult: 1.12, lfoDepthMult: 1.15, reverbAdd: 0.12, detuneAdd: 2, layerAdd: 0.1 },
  "river-walk": { filterMult: 1.08, lfoRateMult: 0.92, lfoDepthMult: 1.28, reverbAdd: 0.16, detuneAdd: 2, layerAdd: 0.16 },
  "the-boardwalk": { filterMult: 1.08, lfoRateMult: 0.92, lfoDepthMult: 1.28, reverbAdd: 0.16, detuneAdd: 2, layerAdd: 0.16 },
  greenbelt: { filterMult: 0.82, lfoRateMult: 0.78, lfoDepthMult: 1.18, reverbAdd: 0.14, detuneAdd: 1.5, layerAdd: 0.12 },
  "basketball-court": { filterMult: 1.18, lfoRateMult: 1.18, lfoDepthMult: 0.9, reverbAdd: -0.04, detuneAdd: 0.5, layerAdd: -0.04 },
};

// Hard ceilings that keep the drone peaceful: no siren-like pitch sweeps, no harsh resonance.
export const DRONE_LIMITS = {
  maxDetuneCents: 8,
  minPlaybackRate: 0.996,
  maxPlaybackRate: 1.004,
  maxLfoRateHz: 0.6,
  maxFilterQ: 0.9,
  maxSweepHz: 0.08,
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Pure, deterministic modulation mapping from weather, time of day, launch star drag,
 * and outdoor place vibe to live processing parameters for the recorded drone loop.
 */
export function computeDroneParams({ weather = "clear", hour = 18, starDrag = null, place = null } = {}) {
  let filterHz = 1800;
  let filterQ = 0.6;
  let lfoRateHz = 0.18;
  let lfoDepth = 0.0018;
  let reverbSend = 0.24;
  let detuneCents = 3;
  let playbackRate = 1;
  let layerMix = 0.22;
  let sweepHz = 0.035;
  let sweepDepth = 0.18;

  // Time of day: night is darker & slower; golden hour is warmer & brighter; midday is open.
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  if (h >= 21 || h < 5) {
    filterHz *= 0.62;
    lfoRateHz *= 0.68;
    reverbSend += 0.1;
    layerMix += 0.08;
    playbackRate -= 0.002;
  } else if ((h >= 17 && h < 21) || (h >= 5 && h < 8)) {
    filterHz *= 1.18;
    lfoRateHz *= 1.05;
    lfoDepth *= 1.12;
    reverbSend += 0.05;
  } else {
    filterHz *= 1.06;
  }

  // Weather: rain is wetter/washed out; fog is hazier/darker; snow is crisper/sparklier.
  const w = String(weather || "clear").toLowerCase();
  if (w === "rain") {
    filterHz *= 0.78;
    reverbSend += 0.24;
    lfoDepth *= 1.25;
    layerMix += 0.1;
  } else if (w === "fog") {
    filterHz *= 0.65;
    lfoRateHz *= 0.72;
    reverbSend += 0.18;
    detuneCents += 1.5;
    sweepHz *= 0.7;
  } else if (w === "snow") {
    filterHz *= 1.16;
    lfoRateHz *= 0.85;
    reverbSend += 0.15;
  }

  const vibe = place ? PLACE_DRONE_VIBES[place] : null;
  if (vibe) {
    filterHz *= vibe.filterMult;
    lfoRateHz *= vibe.lfoRateMult;
    lfoDepth *= vibe.lfoDepthMult;
    reverbSend += vibe.reverbAdd;
    detuneCents += vibe.detuneAdd;
    layerMix += vibe.layerAdd;
  }

  // Launch star drag opens the filter and quickens the shimmer, always within gentle limits.
  if (starDrag) {
    const energy = clamp(Number(starDrag.energy) || 0, 0, 1);
    const vx = clamp(Number(starDrag.vx) || 0, -1, 1);
    const vy = clamp(Number(starDrag.vy) || 0, -1, 1);
    filterHz *= 1 + energy * 0.9 - vy * 0.2;
    lfoRateHz *= 1 + energy * 1.4;
    lfoDepth *= 1 + energy * 0.8;
    reverbSend += energy * 0.18;
    detuneCents += Math.abs(vx) * 2.5 + energy * 1.5;
    playbackRate += vx * 0.003;
    layerMix += energy * 0.15;
    sweepDepth += energy * 0.08;
  }

  return {
    filterHz: Math.round(clamp(filterHz, 380, 5200)),
    filterQ: Number(clamp(filterQ, 0.4, DRONE_LIMITS.maxFilterQ).toFixed(3)),
    lfoRateHz: Number(clamp(lfoRateHz, 0.05, DRONE_LIMITS.maxLfoRateHz).toFixed(3)),
    lfoDepth: Number(clamp(lfoDepth, 0.0005, 0.004).toFixed(5)),
    reverbSend: Number(clamp(reverbSend, 0.05, 0.7).toFixed(3)),
    detuneCents: Number(clamp(detuneCents, 0, DRONE_LIMITS.maxDetuneCents).toFixed(2)),
    playbackRate: Number(clamp(playbackRate, DRONE_LIMITS.minPlaybackRate, DRONE_LIMITS.maxPlaybackRate).toFixed(4)),
    layerMix: Number(clamp(layerMix, 0, 0.6).toFixed(3)),
    sweepHz: Number(clamp(sweepHz, 0.015, DRONE_LIMITS.maxSweepHz).toFixed(3)),
    sweepDepth: Number(clamp(sweepDepth, 0.05, 0.3).toFixed(3)),
  };
}

/**
 * Plays the recorded loop `buffer` through the live chain. Returns { output, ensureRunning,
 * updateParams, restart }; restart() drops the loop back to its top (the needle drop).
 */
export function createLiveDrone(rawCtx, buffer) {
  const layerA = rawCtx.createGain();
  layerA.gain.value = 0.78;
  const layerB = rawCtx.createGain();
  layerB.gain.value = 0.22;
  const layerBTone = rawCtx.createBiquadFilter();
  layerBTone.type = "lowpass";
  layerBTone.frequency.value = 900;
  layerBTone.Q.value = 0.5;
  layerB.connect(layerBTone);

  const sum = rawCtx.createGain();
  sum.gain.value = 1;
  layerA.connect(sum);
  layerBTone.connect(sum);

  const filter = rawCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1800;
  filter.Q.value = 0.6;
  sum.connect(filter);

  // Very slow filter sweep LFO around the base cutoff.
  const sweep = rawCtx.createOscillator();
  sweep.type = "sine";
  sweep.frequency.value = 0.035;
  const sweepGain = rawCtx.createGain();
  sweepGain.gain.value = 1800 * 0.18;
  sweep.connect(sweepGain);
  sweepGain.connect(filter.frequency);

  // Gentle vibrato / chorus delay.
  const chorusDelay = rawCtx.createDelay(0.1);
  chorusDelay.delayTime.value = 0.016;
  const lfo = rawCtx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 0.18;
  const lfoGain = rawCtx.createGain();
  lfoGain.gain.value = 0.0018;
  lfo.connect(lfoGain);
  lfoGain.connect(chorusDelay.delayTime);
  const chorusWet = rawCtx.createGain();
  chorusWet.gain.value = 0.32;
  const dry = rawCtx.createGain();
  dry.gain.value = 0.8;

  // Feedback delay wash (reverb / delay send).
  const washSend = rawCtx.createGain();
  washSend.gain.value = 0.24;
  const washDelay = rawCtx.createDelay(1.0);
  washDelay.delayTime.value = 0.375;
  const washTone = rawCtx.createBiquadFilter();
  washTone.type = "lowpass";
  washTone.frequency.value = 1400;
  washTone.Q.value = 0.5;
  const washFb = rawCtx.createGain();
  washFb.gain.value = 0.38;

  const trim = rawCtx.createGain();
  trim.gain.value = 0.72;

  filter.connect(dry);
  filter.connect(chorusDelay);
  chorusDelay.connect(chorusWet);
  filter.connect(washSend);
  washSend.connect(washDelay);
  washDelay.connect(washTone);
  washTone.connect(washFb);
  washFb.connect(washDelay);
  washTone.connect(trim);
  dry.connect(trim);
  chorusWet.connect(trim);

  let sources = null;
  let lfosStarted = false;
  let current = computeDroneParams();

  function startSources(offsetSec = 0) {
    if (!buffer) return;
    const len = buffer.duration || buffer.length / (buffer.sampleRate || 24000);
    const make = (dest, offset, detuneSign) => {
      const node = rawCtx.createBufferSource();
      node.buffer = buffer;
      node.loop = true;
      node.playbackRate.value = current.playbackRate;
      if (node.detune) node.detune.value = detuneSign * current.detuneCents;
      node.connect(dest);
      try { node.start(0, ((offset % len) + len) % len); } catch {}
      return node;
    };
    // Layer B runs half a loop apart so the crossfade blends two moments of the same groove.
    sources = [make(layerA, offsetSec, 0), make(layerB, offsetSec + len / 2, 1)];
  }

  function stopSources() {
    if (!sources) return;
    for (const node of sources) {
      try { node.stop(); } catch {}
      try { node.disconnect(); } catch {}
    }
    sources = null;
  }

  function ensureRunning() {
    if (!lfosStarted) {
      lfosStarted = true;
      try { lfo.start(); } catch {}
      try { sweep.start(); } catch {}
    }
    if (!sources) startSources(0);
  }

  function restart() {
    stopSources();
    ensureRunning();
  }

  function updateParams(params, tau = 1.2) {
    if (!params) return;
    current = params;
    const now = rawCtx.currentTime;
    try {
      filter.frequency.setTargetAtTime(params.filterHz, now, tau);
      filter.Q.setTargetAtTime(params.filterQ, now, tau);
      sweep.frequency.setTargetAtTime(params.sweepHz, now, tau);
      sweepGain.gain.setTargetAtTime(params.filterHz * params.sweepDepth, now, tau);
      lfo.frequency.setTargetAtTime(params.lfoRateHz, now, tau);
      lfoGain.gain.setTargetAtTime(params.lfoDepth, now, tau);
      washSend.gain.setTargetAtTime(params.reverbSend, now, tau);
      layerA.gain.setTargetAtTime(Math.cos(params.layerMix * Math.PI * 0.5), now, tau);
      layerB.gain.setTargetAtTime(Math.sin(params.layerMix * Math.PI * 0.5), now, tau);
      if (sources) {
        sources.forEach((node, i) => {
          node.playbackRate.setTargetAtTime(params.playbackRate, now, tau * 2);
          if (node.detune) node.detune.setTargetAtTime(i * params.detuneCents, now, tau * 2);
        });
      }
    } catch {}
  }

  ensureRunning();
  updateParams(current, 0.01);
  return { output: trim, ensureRunning, updateParams, restart };
}
