// Pure helpers for audio-file slots: response sniffing, silence trimming, a seamless
// loop crossfade, ITU-R BS.1770 integrated loudness and the normalization gain.
// No browser or Tone.js dependencies so it can be unit tested directly.

export function dbToGain(db) {
  return Math.pow(10, db / 20);
}

export function gainToDb(gain) {
  return 20 * Math.log10(gain);
}

/**
 * Rejects responses that are clearly not audio, such as a dev server or SPA fallback
 * that answers a missing file with index.html and status 200.
 */
export function looksLikeAudio(contentType, bytes) {
  const type = (contentType ?? "").toLowerCase();
  if (type.startsWith("text/") || type.includes("html") || type.includes("json") || type.includes("xml")) return false;
  if (!bytes || bytes.length < 16) return false;
  let i = 0;
  while (i < bytes.length && i < 64 && (bytes[i] === 0x20 || bytes[i] === 0x09 || bytes[i] === 0x0a || bytes[i] === 0x0d || bytes[i] === 0xef || bytes[i] === 0xbb || bytes[i] === 0xbf)) i++;
  return bytes[i] !== 0x3c; // "<" starts HTML / XML
}

/** Sample range [start, end) between the first and last sample above `threshold`. */
export function trimSilence(channels, threshold = 0.001) {
  const n = channels[0]?.length ?? 0;
  let start = n;
  let end = 0;
  for (const x of channels) {
    for (let i = 0; i < Math.min(start, n); i++) {
      if (Math.abs(x[i]) > threshold) {
        start = i;
        break;
      }
    }
    for (let i = n - 1; i >= Math.max(end, start); i--) {
      if (Math.abs(x[i]) > threshold) {
        end = i + 1;
        break;
      }
    }
  }
  return end > start ? { start, end } : { start: 0, end: 0 };
}

/**
 * Seamless loop of x[start, end): the last `fade` samples are crossfaded (equal power)
 * into the first `fade`, so the wrap from the final sample back to sample 0 is
 * continuous. The result is `fade` samples shorter than the trimmed range.
 */
export function crossfadeLoop(channels, start, end, fade) {
  const span = end - start;
  const f = Math.max(0, Math.min(fade, Math.floor(span / 4)));
  const length = span - f;
  return channels.map((x) => {
    const out = new Float32Array(length);
    out.set(x.subarray(start + f, start + length), f);
    for (let i = 0; i < f; i++) {
      const t = (i / f) * Math.PI * 0.5;
      out[i] = x[start + i] * Math.sin(t) + x[end - f + i] * Math.cos(t);
    }
    return out;
  });
}

export function samplePeak(channels) {
  let peak = 0;
  for (const x of channels) {
    for (let i = 0; i < x.length; i++) {
      const v = Math.abs(x[i]);
      if (v > peak) peak = v;
    }
  }
  return peak;
}

/** BS.1770 K-weighting (pre-filter shelf + RLB high-pass) for any sample rate. */
export function kWeightingFilters(sampleRate) {
  const shelf = (() => {
    const f0 = 1681.974450955533;
    const G = 3.999843853973347;
    const Q = 0.7071752369554196;
    const K = Math.tan((Math.PI * f0) / sampleRate);
    const Vh = Math.pow(10, G / 20);
    const Vb = Math.pow(Vh, 0.4996667741545416);
    const a0 = 1 + K / Q + K * K;
    return {
      b0: (Vh + (Vb * K) / Q + K * K) / a0,
      b1: (2 * (K * K - Vh)) / a0,
      b2: (Vh - (Vb * K) / Q + K * K) / a0,
      a1: (2 * (K * K - 1)) / a0,
      a2: (1 - K / Q + K * K) / a0,
    };
  })();
  const highpass = (() => {
    const f0 = 38.13547087602444;
    const Q = 0.5003270373238773;
    const K = Math.tan((Math.PI * f0) / sampleRate);
    const a0 = 1 + K / Q + K * K;
    return { b0: 1, b1: -2, b2: 1, a1: (2 * (K * K - 1)) / a0, a2: (1 - K / Q + K * K) / a0 };
  })();
  return [shelf, highpass];
}

/**
 * Integrated loudness in LUFS (400 ms blocks, 75 % overlap, -70 LUFS absolute and
 * -10 LU relative gates). A mono file is measured as dual mono, which is how it plays
 * through the stereo bus. Returns -Infinity for silence.
 */
export function integratedLoudness(channels, sampleRate) {
  const n = channels[0]?.length ?? 0;
  const seg = Math.max(1, Math.round(sampleRate * 0.1));
  const segCount = Math.max(1, Math.floor(n / seg));
  const energy = new Float64Array(segCount);
  const [s, h] = kWeightingFilters(sampleRate);
  const weight = channels.length === 1 ? 2 : 1;
  const limit = Math.min(n, segCount * seg);
  for (const x of channels.slice(0, 2)) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
    for (let i = 0; i < limit; i++) {
      const x0 = x[i];
      const y0 = s.b0 * x0 + s.b1 * x1 + s.b2 * x2 - s.a1 * y1 - s.a2 * y2;
      const z0 = h.b0 * y0 + h.b1 * y1 + h.b2 * y2 - h.a1 * z1 - h.a2 * z2;
      x2 = x1; x1 = x0;
      y2 = y1; y1 = y0;
      z2 = z1; z1 = z0;
      energy[(i / seg) | 0] += weight * z0 * z0;
    }
  }
  const blockSegs = Math.min(4, segCount);
  const blockLength = blockSegs * seg;
  const blocks = [];
  for (let b = 0; b + blockSegs <= segCount; b++) {
    let sum = 0;
    for (let k = 0; k < blockSegs; k++) sum += energy[b + k];
    blocks.push(sum / blockLength);
  }
  const lufs = (z) => -0.691 + 10 * Math.log10(z);
  const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const absolute = blocks.filter((z) => z > 0 && lufs(z) > -70);
  if (!absolute.length) return -Infinity;
  const relativeGate = lufs(mean(absolute)) - 10;
  const gated = absolute.filter((z) => lufs(z) > relativeGate);
  return lufs(mean(gated));
}

/**
 * Gain that brings a file to `targetLufs`, lowered if needed so its sample peak stays
 * at or below `maxPeakDb`. Null when the file is silent or unmeasurable.
 */
export function normalizationGain({ lufs, peak }, { targetLufs, maxPeakDb }) {
  if (!Number.isFinite(lufs) || !(peak > 0)) return null;
  return Math.min(dbToGain(targetLufs - lufs), dbToGain(maxPeakDb) / peak);
}

/**
 * Trims leading/trailing digital silence (encoder padding, fade-out tails) and
 * crossfades the wrap point. Returns the looped channels and their sample peak, or
 * null when the file is silent or shorter than half a second.
 */
export function makeSeamless(channels, sampleRate, { crossfadeSeconds = 0.03, silenceThreshold = 0.001 } = {}) {
  const { start, end } = trimSilence(channels, silenceThreshold);
  if (end - start < sampleRate * 0.5) return null;
  const looped = crossfadeLoop(channels, start, end, Math.round(sampleRate * crossfadeSeconds));
  const peak = samplePeak(looped);
  return peak > 0 ? { channels: looped, peak } : null;
}

/**
 * Gain that puts a mastered song's sample peak at `targetPeakDb` when its channel
 * plays at `referenceLevel` (the loudest mix level any of its spaces reaches) into a
 * unity-gain output bus.
 */
export function peakTargetGain(peak, { targetPeakDb, referenceLevel = 1 }) {
  if (!(peak > 0) || !(referenceLevel > 0)) return null;
  return dbToGain(targetPeakDb) / (peak * referenceLevel);
}

/** makeSeamless, then loudness-normalized: measures integrated loudness and the gain. */
export function prepareLoop(channels, sampleRate, { targetLufs, maxPeakDb, crossfadeSeconds = 0.03, silenceThreshold = 0.001 }) {
  const loop = makeSeamless(channels, sampleRate, { crossfadeSeconds, silenceThreshold });
  if (!loop) return null;
  const lufs = integratedLoudness(loop.channels, sampleRate);
  const gain = normalizationGain({ lufs, peak: loop.peak }, { targetLufs, maxPeakDb });
  if (gain === null) return null;
  return { channels: loop.channels, lufs, peak: loop.peak, gain };
}
