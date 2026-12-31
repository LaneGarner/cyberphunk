// Lean live interactive Web Audio street & launch drone.
// Real oscillators (1 warm sub sine + 3 detuned pad voices) -> lowpass filter ->
// LFO-modulated delay chorus/vibrato -> feedback delay wash (reverb send).
// Zero heavy ConvolverNode, zero 15-oscillator Tone.PolySynth, zero main-thread Tone ticks.

export const PLACE_DRONE_VIBES = {
  "vegetable-garden": { filterMult: 0.88, lfoRateMult: 0.85, lfoDepthMult: 1.05, reverbAdd: 0.04, detuneAdd: 3 },
  "rooftop-pool": { filterMult: 1.24, lfoRateMult: 1.12, lfoDepthMult: 1.15, reverbAdd: 0.12, detuneAdd: 5 },
  "river-walk": { filterMult: 1.08, lfoRateMult: 0.92, lfoDepthMult: 1.28, reverbAdd: 0.16, detuneAdd: 6 },
  "the-boardwalk": { filterMult: 1.08, lfoRateMult: 0.92, lfoDepthMult: 1.28, reverbAdd: 0.16, detuneAdd: 6 },
  greenbelt: { filterMult: 0.82, lfoRateMult: 0.78, lfoDepthMult: 1.18, reverbAdd: 0.14, detuneAdd: 4 },
  "basketball-court": { filterMult: 1.18, lfoRateMult: 1.18, lfoDepthMult: 0.9, reverbAdd: -0.04, detuneAdd: 2 },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Pure, deterministic modulation mapping from weather, time of day, launch star drag,
 * and outdoor place vibe to live drone synth parameters.
 */
export function computeDroneParams({ weather = "clear", hour = 18, starDrag = null, place = null } = {}) {
  // Base golden-hour warm sound
  let filterHz = 820;
  let lfoRateHz = 0.28;
  let lfoDepth = 0.0032; // delay-time modulation depth in seconds
  let reverbSend = 0.28;
  let detuneCents = 7;

  // Time of day: night is darker & slower; golden hour is warmer & brighter; midday is open.
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  if (h >= 21 || h < 5) {
    filterHz *= 0.62;
    lfoRateHz *= 0.68;
    reverbSend += 0.1;
    detuneCents += 2;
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
  } else if (w === "fog") {
    filterHz *= 0.65;
    lfoRateHz *= 0.72;
    reverbSend += 0.18;
    detuneCents += 4;
  } else if (w === "snow") {
    filterHz *= 1.16;
    lfoRateHz *= 0.85;
    reverbSend += 0.15;
  }

  // Outdoor place vibe modulation
  const vibe = place ? PLACE_DRONE_VIBES[place] : null;
  if (vibe) {
    filterHz *= vibe.filterMult;
    lfoRateHz *= vibe.lfoRateMult;
    lfoDepth *= vibe.lfoDepthMult;
    reverbSend += vibe.reverbAdd;
    detuneCents += vibe.detuneAdd;
  }

  // Launch star drag shapes filter, modulation depth & rate, and reverb send in real time
  if (starDrag) {
    const energy = clamp(Number(starDrag.energy) || 0, 0, 1);
    const vx = clamp(Number(starDrag.vx) || 0, -1, 1);
    const vy = clamp(Number(starDrag.vy) || 0, -1, 1);
    filterHz *= 1 + energy * 1.15 - vy * 0.25;
    lfoRateHz *= 1 + energy * 2.4;
    lfoDepth *= 1 + energy * 1.8;
    reverbSend += energy * 0.22;
    detuneCents += Math.abs(vx) * 14 + energy * 6;
  }

  return {
    filterHz: Math.round(clamp(filterHz, 220, 4200)),
    lfoRateHz: Number(clamp(lfoRateHz, 0.08, 3.2).toFixed(3)),
    lfoDepth: Number(clamp(lfoDepth, 0.0008, 0.014).toFixed(5)),
    reverbSend: Number(clamp(reverbSend, 0.05, 0.78).toFixed(3)),
    detuneCents: Number(clamp(detuneCents, 2, 32).toFixed(2)),
  };
}

// Em9 / warm Tycho-funk voicings (Hz) for slow organic drift
const CHORD_FREQS = [
  [41.203, 82.407, 195.998, 293.665],   // E1, E2, G3, D4
  [32.703, 97.999, 246.942, 329.628],   // C1, G2, B3, E4
  [55.0, 110.0, 195.998, 293.665],      // A1, A2, G3, D4
  [41.203, 123.471, 184.997, 293.665],  // E1, B2, F#3, D4
];

export function createLiveDrone(rawCtx, out) {
  const sum = rawCtx.createGain();
  sum.gain.value = 0.24;

  const filter = rawCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 820;
  filter.Q.value = 1.1;

  // Lean LFO-modulated delay chorus/vibrato
  const chorusDelay = rawCtx.createDelay(0.1);
  chorusDelay.delayTime.value = 0.018;
  const lfo = rawCtx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 0.28;
  const lfoGain = rawCtx.createGain();
  lfoGain.gain.value = 0.0032;
  lfo.connect(lfoGain);
  lfoGain.connect(chorusDelay.delayTime);

  const chorusWet = rawCtx.createGain();
  chorusWet.gain.value = 0.48;
  const dry = rawCtx.createGain();
  dry.gain.value = 0.72;

  // Lean feedback delay wash (reverb send) — zero heavy ConvolverNode
  const washSend = rawCtx.createGain();
  washSend.gain.value = 0.28;
  const washDelayL = rawCtx.createDelay(1.0);
  washDelayL.delayTime.value = 0.31;
  const washFb = rawCtx.createGain();
  washFb.gain.value = 0.42;
  const washTone = rawCtx.createBiquadFilter();
  washTone.type = "lowpass";
  washTone.frequency.value = 1600;

  const trim = rawCtx.createGain();
  trim.gain.value = 0.72;

  sum.connect(filter);
  filter.connect(dry);
  filter.connect(chorusDelay);
  chorusDelay.connect(chorusWet);
  filter.connect(washSend);
  washSend.connect(washDelayL);
  washDelayL.connect(washTone);
  washTone.connect(washFb);
  washFb.connect(washDelayL);
  washTone.connect(trim);
  dry.connect(trim);
  chorusWet.connect(trim);

  // Connect to Tone output node or raw Web Audio node
  if (out && typeof out.input !== "undefined") {
    try { sum.context && out.context && trim.connect(out.input); } catch {}
  } else if (out && typeof out.connect === "function") {
    try { trim.connect(out); } catch {}
  }

  let oscs = null;
  let chordIdx = 0;
  let chordTimer = null;

  function applyChord(idx, tau = 1.8) {
    if (!oscs) return;
    const freqs = CHORD_FREQS[idx % CHORD_FREQS.length];
    const now = rawCtx.currentTime;
    for (let i = 0; i < oscs.length; i++) {
      try { oscs[i].osc.frequency.setTargetAtTime(freqs[i], now, tau); } catch {}
    }
  }

  function ensureRunning() {
    if (oscs) return;
    const types = ["sine", "triangle", "triangle", "sawtooth"];
    const gains = [0.42, 0.24, 0.22, 0.12];
    const freqs = CHORD_FREQS[0];
    oscs = types.map((type, i) => {
      const osc = rawCtx.createOscillator();
      osc.type = type;
      osc.frequency.value = freqs[i];
      osc.detune.value = i === 0 ? 0 : (i % 2 === 0 ? 1 : -1) * 7;
      const g = rawCtx.createGain();
      g.gain.value = gains[i];
      osc.connect(g);
      g.connect(sum);
      try { osc.start(); } catch {}
      return { osc, g };
    });
    try { lfo.start(); } catch {}
    if (!chordTimer) {
      chordTimer = setInterval(() => {
        if (rawCtx.state !== "running") return;
        chordIdx = (chordIdx + 1) % CHORD_FREQS.length;
        applyChord(chordIdx, 1.8);
      }, 4500);
    }
  }

  function updateParams(params) {
    if (!params) return;
    const now = rawCtx.currentTime;
    const tau = 0.22;
    try {
      filter.frequency.setTargetAtTime(params.filterHz, now, tau);
      lfo.frequency.setTargetAtTime(params.lfoRateHz, now, tau);
      lfoGain.gain.setTargetAtTime(params.lfoDepth, now, tau);
      washSend.gain.setTargetAtTime(params.reverbSend, now, tau);
      if (oscs) {
        for (let i = 1; i < oscs.length; i++) {
          const sign = i % 2 === 0 ? 1 : -1;
          oscs[i].osc.detune.setTargetAtTime(sign * params.detuneCents * (i === 3 ? 1.25 : 1), now, tau);
        }
      }
    } catch {}
  }

  ensureRunning();
  return { output: trim, ensureRunning, updateParams };
}
