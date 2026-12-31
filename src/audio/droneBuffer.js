// Pre-rendered seamless stereo street-drone synthesizer (no main-thread Tone scheduling).
// Synthesizes the 4-chord hazy analog pad + sub with slow filter movement and a
// cosine-crossfaded loop boundary so an AudioBufferSourceNode loops forever without clicks.

const NOTE_HZ = {
  A1: 55.0, C1: 32.703, E1: 41.203,
  A2: 110.0, B2: 123.471, C2: 65.406, E2: 82.407, G2: 97.999,
  E3: 164.814, "F#3": 184.997, G3: 195.998, A3: 220.0, B3: 246.942,
  D4: 293.665, E4: 329.628, "F#4": 369.994,
};

const VOICINGS = [
  ["E2", "B2", "G3", "D4", "F#4"],
  ["C2", "G2", "B3", "D4", "E4"],
  ["A2", "E3", "G3", "B3", "D4"],
  ["E2", "B2", "F#3", "A3", "D4"],
];

const SUB_NOTES = ["E1", "C1", "A1", "E1"];

export function synthesizeSeamlessDroneSamples({ sampleRate = 24000, durationSec = 16, crossfadeSec = 1.6 } = {}) {
  const total = Math.floor(sampleRate * durationSec);
  const xfade = Math.min(Math.floor(sampleRate * crossfadeSec), Math.floor(total * 0.2));
  const renderLen = total + xfade;
  const rawL = new Float32Array(renderLen);
  const rawR = new Float32Array(renderLen);
  const chordDur = durationSec / VOICINGS.length;
  const twoPi = Math.PI * 2;

  // Render overlapping warm detuned pad chords + sub sine
  for (let i = 0; i < renderLen; i++) {
    const t = i / sampleRate;
    const cycleT = t % durationSec;
    const idx = Math.floor(cycleT / chordDur) % VOICINGS.length;
    const nextIdx = (idx + 1) % VOICINGS.length;
    const local = (cycleT - idx * chordDur) / chordDur;
    // Smooth raised-cosine crossfade across chord boundaries
    const blend = local > 0.72 ? 0.5 - 0.5 * Math.cos(Math.PI * ((local - 0.72) / 0.28)) : 0;
    const lfo = 0.55 + 0.45 * Math.sin(twoPi * 0.0625 * t);
    const wobble = 1 + 0.0016 * Math.sin(twoPi * 0.35 * t);

    let sL = 0;
    let sR = 0;
    const addChord = (ci, w) => {
      if (w <= 0.0001) return;
      const notes = VOICINGS[ci];
      const subHz = NOTE_HZ[SUB_NOTES[ci]] || 41.2;
      const sub = Math.sin(twoPi * subHz * t) * 0.26;
      sL += sub * w;
      sR += sub * w;
      for (let n = 0; n < notes.length; n++) {
        const f = (NOTE_HZ[notes[n]] || 110) * wobble;
        const det = 1 + (n % 2 === 0 ? 0.0042 : -0.0042);
        const phL = twoPi * f * t + n * 0.7;
        const phR = twoPi * f * det * t + n * 1.1;
        // Warm band-limited saw/triangle blend modulated by slow LFO
        const harm2 = 0.36 * lfo;
        const harm3 = 0.14 * lfo;
        const vL = Math.sin(phL) + harm2 * Math.sin(phL * 2) + harm3 * Math.sin(phL * 3);
        const vR = Math.sin(phR) + harm2 * Math.sin(phR * 2) + harm3 * Math.sin(phR * 3);
        const g = (0.095 / (1 + n * 0.12)) * w;
        sL += vL * g;
        sR += vR * g;
      }
    };
    addChord(idx, 1 - blend);
    addChord(nextIdx, blend);
    rawL[i] = sL;
    rawR[i] = sR;
  }

  // Gentle one-pole lowpass to smooth upper harmonics (warm hazy analog pad)
  const alpha = 0.16;
  let lpL = 0, lpR = 0;
  for (let i = 0; i < renderLen; i++) {
    lpL += alpha * (rawL[i] - lpL);
    lpR += alpha * (rawR[i] - lpR);
    rawL[i] = lpL;
    rawR[i] = lpR;
  }

  // Equal-power cosine loop crossfade so end -> start has zero click
  const outL = new Float32Array(total);
  const outR = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    if (i < xfade) {
      const u = i / xfade;
      const fadeIn = Math.sin(u * Math.PI * 0.5);
      const fadeOut = Math.cos(u * Math.PI * 0.5);
      outL[i] = rawL[i] * fadeIn + rawL[total + i] * fadeOut;
      outR[i] = rawR[i] * fadeIn + rawR[total + i] * fadeOut;
    } else {
      outL[i] = rawL[i];
      outR[i] = rawR[i];
    }
  }
  return { left: outL, right: outR, sampleRate, length: total };
}

export function createSeamlessDroneBuffer(rawCtx) {
  const sr = Math.min(24000, rawCtx.sampleRate || 24000);
  const { left, right, length } = synthesizeSeamlessDroneSamples({ sampleRate: sr, durationSec: 16, crossfadeSec: 1.6 });
  const buf = rawCtx.createBuffer(2, length, sr);
  buf.getChannelData(0).set(left);
  buf.getChannelData(1).set(right);
  return buf;
}
