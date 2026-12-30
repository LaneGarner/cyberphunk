// Clean-headroom Tone.js engine: the 5174 open-street drone, the four 5174 stage
// instruments (guitar, drums, keys, bass) on their own channels, a quieter ambient bed
// for the hidden vinyl world and the origin room, one shared channel per placeholder
// groove (each on its own sixteenth-note clock) plus a dedicated channel for any space
// with its own loaded stem, a harmonic shimmer cue near the vinyl centre, and a single
// master chain. Every node is created exactly once.
//
// Scenes only write numbers into `listener` each frame; a ~12 Hz tick turns that into
// a mix and moves native AudioParams with cancelScheduledValues + setTargetAtTime, so
// automation queues never grow no matter how long you play.

import * as Tone from "tone";
import { builtSpaces, getSpace, drone as droneCfg, shimmer as shimmerCfg, masterBus, vinylPortal, hiddenZones, stages, stageBand } from "../config.js";
import { computeCityMix, computeHiddenMix, computeOriginMix, loopStepSeconds } from "../mix.js";

const STEPS = 32;

export const listener = { mode: "city", x: 0, z: 0, speed: 0 };

let engine = null;
let starting = null;
let paused = false;
let pauseToken = 0;
let meterDb = -Infinity;
let peakDb = -Infinity;
let lastMix = null;

function setParam(param, value, timeConstant = masterBus.paramTimeConstant) {
  const now = Tone.getContext().rawContext.currentTime;
  param.cancelScheduledValues(now);
  param.setTargetAtTime(value, now, timeConstant);
}

function nativeGain(value) {
  const g = Tone.getContext().rawContext.createGain();
  g.gain.value = value;
  return g;
}

function pattern(str) {
  const hits = new Set();
  for (let i = 0; i < str.length; i++) if (str[i] !== ".") hits.add(i);
  return hits;
}

// ---------- Hidden-world / origin-room ambient bed (warm, hazy, slow) ----------
function buildRealmDrone(out) {
  const reverb = new Tone.Reverb({ decay: 7, wet: 0.55 }).connect(out);
  const chorus = new Tone.Chorus({ frequency: 0.28, delayTime: 4.8, depth: 0.6, wet: 0.5 }).connect(reverb).start();
  const padFilter = new Tone.Filter({ type: "lowpass", frequency: 700, Q: 0.9 }).connect(chorus);
  new Tone.LFO({ frequency: 0.05, min: 380, max: 1100 }).start().connect(padFilter.frequency);

  const pad = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "fatsawtooth", count: 3, spread: 24 },
    envelope: { attack: 3, decay: 2, sustain: 0.85, release: 4 },
  }).connect(padFilter);
  pad.volume.value = -24;

  const sub = new Tone.Synth({
    oscillator: { type: "sine" },
    envelope: { attack: 2.5, decay: 1, sustain: 0.9, release: 3.5 },
  }).connect(out);
  sub.volume.value = -22;

  const voicings = [
    ["D2", "A2", "F#3", "C#4", "E4"],
    ["B1", "F#2", "D3", "A3", "C#4"],
    ["G1", "D2", "B2", "F#3", "A3"],
    ["A1", "E2", "C#3", "G#3", "B3"],
  ];
  let i = 0;
  const bar = 9.6;
  new Tone.Loop((time) => {
    const chord = voicings[i++ % voicings.length];
    pad.triggerAttackRelease(chord, bar * 0.92, time, 0.45);
    sub.triggerAttackRelease(chord[0], bar * 0.92, time, 0.5);
  }, bar).start(0);
}

// ---------- 5174 main-area drone + stage instruments ----------
// Copied from the 5174 demo engine; its transport ran at 96 BPM, so its Tone time
// strings are fixed seconds here and every band loop shares one 96 BPM grid.
const BAND_BEAT = 60 / stageBand.bpm;
const BAND = {
  m4: BAND_BEAT * 16,
  n8d: BAND_BEAT * 0.75,
  n8: BAND_BEAT / 2,
  n16: BAND_BEAT / 4,
  n32: BAND_BEAT / 8,
};

function makeDrone(out) {
  // Warm, hazy analog-style ambient pad with slow filter movement and subtle tape wobble.
  const reverb = new Tone.Reverb({ decay: 7.5, wet: 0.58 }).connect(out);
  const wobble = new Tone.Vibrato({ frequency: 0.35, depth: 0.08, wet: 0.55 }).connect(reverb);
  const chorus = new Tone.Chorus({ frequency: 0.28, delayTime: 4.8, depth: 0.6, wet: 0.5 }).connect(wobble).start();
  const padFilter = new Tone.Filter({ type: "lowpass", frequency: 680, Q: 1.2 }).connect(chorus);

  const lfo = new Tone.LFO({ frequency: 0.055, min: 340, max: 1120 }).start();
  lfo.connect(padFilter.frequency);

  const pad = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "fatsawtooth", count: 3, spread: 28 },
    envelope: { attack: 2.8, decay: 1.8, sustain: 0.85, release: 4.0 },
  }).connect(padFilter);
  pad.volume.value = -16;

  const shimmer = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "triangle" },
    envelope: { attack: 3.2, decay: 2.0, sustain: 0.7, release: 4.5 },
  }).connect(chorus);
  shimmer.volume.value = -20;

  const sub = new Tone.Synth({
    oscillator: { type: "sine" },
    envelope: { attack: 2.5, decay: 1.0, sustain: 0.9, release: 3.5 },
  }).connect(out);
  sub.volume.value = -15;

  const voicings = [
    ["E2", "B2", "G3", "D4", "F#4"],
    ["C2", "G2", "B3", "D4", "E4"],
    ["A2", "E3", "G3", "B3", "D4"],
    ["E2", "B2", "F#3", "A3", "D4"],
  ];
  let idx = 0;
  new Tone.Loop((time) => {
    const chord = voicings[idx % voicings.length];
    idx++;
    pad.triggerAttackRelease(chord, BAND.m4, time, 0.52);
    shimmer.triggerAttackRelease(chord.slice(2), BAND.m4, time, 0.35);
    sub.triggerAttackRelease(chord[0].replace("2", "1"), BAND.m4, time, 0.6);
  }, BAND.m4).start(0);
}
function makeDrums(out) {
  // Soft, punchy downtempo-funk kit.
  const kick = new Tone.MembraneSynth({
    pitchDecay: 0.05,
    octaves: 4.2,
    envelope: { attack: 0.004, decay: 0.32, sustain: 0 },
  }).connect(out);
  kick.volume.value = -2;

  const snareNoise = new Tone.NoiseSynth({
    noise: { type: "pink" },
    envelope: { attack: 0.002, decay: 0.13, sustain: 0 },
  });
  const snareFilter = new Tone.Filter({ type: "bandpass", frequency: 1450, Q: 0.9 }).connect(out);
  snareNoise.connect(snareFilter);
  snareNoise.volume.value = -4;

  const hat = new Tone.MetalSynth({
    frequency: 240,
    envelope: { attack: 0.002, decay: 0.05, release: 0.02 },
    harmonicity: 5.1,
    modulationIndex: 22,
    resonance: 3200,
    octaves: 1.2,
  }).connect(out);
  hat.volume.value = -17;

  const kicks = new Set([0, 6, 10, 16, 22, 26, 30]);
  const snares = new Set([4, 12, 20, 28]);
  const ghosts = new Set([7, 15, 23, 31]);

  let step = 0;
  new Tone.Loop((time) => {
    const s = step % STEPS;
    step += 1;
    if (kicks.has(s)) kick.triggerAttackRelease("E1", BAND.n8, time, 0.85);
    if (snares.has(s)) snareNoise.triggerAttackRelease(BAND.n16, time, 0.66);
    else if (ghosts.has(s)) snareNoise.triggerAttackRelease(BAND.n32, time, 0.2);
    if (s % 2 === 0) hat.triggerAttackRelease(BAND.n32, time, s % 4 === 0 ? 0.45 : 0.22);
  }, BAND.n16).start(0);
}

function makeBass(out) {
  // Round, warm P-bass fingered funk groove.
  const synth = new Tone.MonoSynth({
    oscillator: { type: "triangle" },
    filter: { Q: 1.4, type: "lowpass", rolloff: -24 },
    envelope: { attack: 0.012, decay: 0.24, sustain: 0.42, release: 0.16 },
    filterEnvelope: {
      attack: 0.01,
      decay: 0.2,
      sustain: 0.25,
      release: 0.14,
      baseFrequency: 95,
      octaves: 2.2,
    },
  }).connect(out);
  synth.volume.value = -3;

  const notes = {
    0: ["E1", BAND.n8, 0.92],
    3: ["E1", BAND.n16, 0.58],
    6: ["G1", BAND.n16, 0.78],
    8: ["A1", BAND.n8, 0.85],
    10: ["B1", BAND.n16, 0.8],
    14: ["D2", BAND.n16, 0.7],
    16: ["E1", BAND.n8, 0.92],
    19: ["E2", BAND.n16, 0.72],
    22: ["D2", BAND.n16, 0.72],
    24: ["B1", BAND.n8, 0.84],
    26: ["A1", BAND.n16, 0.75],
    28: ["G1", BAND.n8, 0.8],
    30: ["D1", BAND.n16, 0.62],
  };

  let step = 0;
  new Tone.Loop((time) => {
    const entry = notes[step % STEPS];
    step += 1;
    if (entry) synth.triggerAttackRelease(entry[0], entry[1], time, entry[2]);
  }, BAND.n16).start(0);
}

function makeKeys(out) {
  // Warm Rhodes-like electric piano with slow stereo chorus and soft reverb.
  const reverb = new Tone.Reverb({ decay: 2.8, wet: 0.3 }).connect(out);
  const chorus = new Tone.Chorus({ frequency: 1.1, delayTime: 3.8, depth: 0.42, wet: 0.4 }).connect(reverb).start();
  const synth = new Tone.PolySynth(Tone.FMSynth, {
    harmonicity: 2,
    modulationIndex: 1.1,
    envelope: { attack: 0.012, decay: 0.55, sustain: 0.3, release: 0.7 },
    modulationEnvelope: { attack: 0.015, decay: 0.25, sustain: 0.1, release: 0.25 },
  }).connect(chorus);
  synth.volume.value = -9;

  const chords = {
    0: [["E3", "G3", "B3", "D4"], BAND.n8, 0.68],
    6: [["E3", "G3", "B3", "D4"], BAND.n16, 0.48],
    10: [["A3", "C4", "E4", "G4"], BAND.n8, 0.64],
    16: [["E3", "G3", "B3", "D4"], BAND.n8, 0.68],
    22: [["G3", "B3", "D4", "F#4"], BAND.n16, 0.54],
    26: [["A3", "C4", "E4", "G4"], BAND.n8, 0.66],
    30: [["B3", "D4", "F#4", "A4"], BAND.n16, 0.48],
  };

  let step = 0;
  new Tone.Loop((time) => {
    const entry = chords[step % STEPS];
    step += 1;
    if (entry) synth.triggerAttackRelease(entry[0], entry[1], time, entry[2]);
  }, BAND.n16).start(0);
}

function makeGuitar(out) {
  // Sun-washed, chorused clean Strat-style funk chords with gentle dotted-eighth delay.
  const delay = new Tone.PingPongDelay({ delayTime: BAND.n8d, feedback: 0.24, wet: 0.25 }).connect(out);
  const chorus = new Tone.Chorus({ frequency: 0.85, delayTime: 3.2, depth: 0.48, wet: 0.45 }).connect(delay).start();
  const toneFilter = new Tone.Filter({ type: "lowpass", frequency: 2800, Q: 0.8 }).connect(chorus);
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "triangle" },
    envelope: { attack: 0.005, decay: 0.14, sustain: 0.04, release: 0.12 },
  }).connect(toneFilter);
  synth.volume.value = -8;

  const hits = {
    2: [["E4", "G4", "B4"], 0.6],
    5: [["E4", "G4", "B4"], 0.34],
    7: [["E4", "G4", "B4"], 0.65],
    10: [["G4", "B4", "D5"], 0.62],
    14: [["E4", "G4", "B4"], 0.52],
    18: [["E4", "G4", "B4"], 0.62],
    21: [["E4", "G4", "B4"], 0.36],
    23: [["A4", "C5", "E5"], 0.68],
    26: [["G4", "B4", "D5"], 0.6],
    29: [["E4", "G4", "B4"], 0.42],
    31: [["E4", "G4", "B4"], 0.56],
  };

  let step = 0;
  new Tone.Loop((time) => {
    const entry = hits[step % STEPS];
    step += 1;
    if (entry) synth.triggerAttackRelease(entry[0], BAND.n16, time, entry[1]);
  }, BAND.n16).start(0);
}

const STAGE_BUILDERS = { guitar: makeGuitar, drums: makeDrums, keys: makeKeys, bass: makeBass };

// ---------- Harmonic shimmer cue near the vinyl centre ----------
function buildShimmer(out) {
  const reverb = new Tone.Reverb({ decay: 6, wet: 0.7 }).connect(out);
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "sine" },
    envelope: { attack: 1.6, decay: 0.8, sustain: 0.8, release: 3 },
  }).connect(reverb);
  synth.volume.value = -24;
  const partials = [["A5", "E6"], ["F#5", "C#6"], ["D6", "A6"], ["E5", "B5"]];
  let i = 0;
  new Tone.Loop((time) => {
    synth.triggerAttackRelease(partials[i++ % partials.length], 3.6, time, 0.4);
  }, 2.4).start(0);
}

// ---------- Space grooves ----------
function buildKit(out, { kickDb, snareDb, hatDb, snareHz }) {
  const kick = new Tone.MembraneSynth({
    pitchDecay: 0.045,
    octaves: 4,
    envelope: { attack: 0.004, decay: 0.3, sustain: 0 },
  }).connect(out);
  kick.volume.value = kickDb;
  const snareFilter = new Tone.Filter({ type: "bandpass", frequency: snareHz, Q: 0.9 }).connect(out);
  const snare = new Tone.NoiseSynth({ noise: { type: "pink" }, envelope: { attack: 0.002, decay: 0.13, sustain: 0 } }).connect(snareFilter);
  snare.volume.value = snareDb;
  const hatFilter = new Tone.Filter({ type: "highpass", frequency: 7000 }).connect(out);
  const hat = new Tone.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.001, decay: 0.035, sustain: 0 } }).connect(hatFilter);
  hat.volume.value = hatDb;
  return { kick, snare, hat };
}

function buildBass(out, db, type = "triangle") {
  const bass = new Tone.MonoSynth({
    oscillator: { type },
    filter: { Q: 1.2, type: "lowpass", rolloff: -24 },
    envelope: { attack: 0.01, decay: 0.22, sustain: 0.4, release: 0.15 },
    filterEnvelope: { attack: 0.01, decay: 0.2, sustain: 0.25, release: 0.14, baseFrequency: 90, octaves: 2.2 },
  }).connect(out);
  bass.volume.value = db;
  return bass;
}

function buildKeys(out, db, { harmonicity = 2, modulationIndex = 1.1, chorusWet = 0.4, decay = 0.55 } = {}) {
  const reverb = new Tone.Reverb({ decay: 2.6, wet: 0.28 }).connect(out);
  const chorus = new Tone.Chorus({ frequency: 1.1, delayTime: 3.6, depth: 0.4, wet: chorusWet }).connect(reverb).start();
  const keys = new Tone.PolySynth(Tone.FMSynth, {
    harmonicity,
    modulationIndex,
    envelope: { attack: 0.01, decay, sustain: 0.28, release: 0.6 },
    modulationEnvelope: { attack: 0.015, decay: 0.25, sustain: 0.1, release: 0.25 },
  }).connect(chorus);
  keys.volume.value = db;
  return keys;
}

function buildPluck(out, db, delayTime) {
  const delay = new Tone.FeedbackDelay({ delayTime, feedback: 0.22, wet: 0.22 }).connect(out);
  const filter = new Tone.Filter({ type: "lowpass", frequency: 2600, Q: 0.7 }).connect(delay);
  const pluck = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "triangle" },
    envelope: { attack: 0.004, decay: 0.14, sustain: 0.04, release: 0.12 },
  }).connect(filter);
  pluck.volume.value = db;
  return pluck;
}

const GROOVES = {
  // 98 BPM, D major 7 haze: lazy kick, rim-ish snare, shaker hats, Rhodes and clean guitar.
  rooftop: (out) => {
    const kit = buildKit(out, { kickDb: -14, snareDb: -20, hatDb: -30, snareHz: 1800 });
    const bass = buildBass(out, -15);
    const keys = buildKeys(out, -21);
    const gtr = buildPluck(out, -23, 0.459);
    const kicks = pattern("x.....x...x.....x.....x..x......");
    const snares = pattern("....x.......x.......x.......x...");
    const bassLine = { 0: ["D2", 0.3], 6: ["D2", 0.15], 10: ["F#2", 0.2], 16: ["B1", 0.3], 22: ["A1", 0.15], 26: ["A1", 0.2], 30: ["C#2", 0.12] };
    const chords = { 0: ["D3", "F#3", "A3", "C#4"], 16: ["B2", "D3", "F#3", "A3"], 24: ["G2", "B2", "D3", "F#3"] };
    const plucks = { 3: ["F#4", "A4"], 11: ["E4", "A4"], 19: ["F#4", "B4"], 27: ["E4", "G4"] };
    return (s, time) => {
      if (kicks.has(s)) kit.kick.triggerAttackRelease("D1", "8n", time, 0.8);
      if (snares.has(s)) kit.snare.triggerAttackRelease("16n", time, 0.5);
      if (s % 2 === 0) kit.hat.triggerAttackRelease("32n", time, s % 4 === 2 ? 0.5 : 0.25);
      if (bassLine[s]) bass.triggerAttackRelease(bassLine[s][0], bassLine[s][1], time, 0.85);
      if (chords[s]) keys.triggerAttackRelease(chords[s], 0.9, time, 0.55);
      if (plucks[s]) gtr.triggerAttackRelease(plucks[s], 0.12, time, 0.5);
    };
  },
  // 108 BPM night-market funk: syncopated bass, clav chops, busy hats.
  "noodle-alley": (out) => {
    const kit = buildKit(out, { kickDb: -13, snareDb: -18, hatDb: -30, snareHz: 1500 });
    const bass = buildBass(out, -14, "square");
    const clav = buildKeys(out, -24, { harmonicity: 3.01, modulationIndex: 6, chorusWet: 0.2, decay: 0.18 });
    const gtr = buildPluck(out, -24, 0.139);
    const kicks = pattern("x..x..x...x.....x..x....x.x.....");
    const snares = pattern("....x..x....x.......x..x....x..x");
    const bassLine = {
      0: ["E2", 0.18], 3: ["E2", 0.08], 6: ["G2", 0.1], 8: ["A2", 0.18], 10: ["B2", 0.08], 14: ["D3", 0.08],
      16: ["E2", 0.18], 19: ["E3", 0.08], 22: ["D3", 0.08], 24: ["B2", 0.18], 26: ["A2", 0.08], 28: ["G2", 0.18],
    };
    const clavHits = pattern("..x..x.x..x...x...x..x.x..x...x.");
    return (s, time) => {
      if (kicks.has(s)) kit.kick.triggerAttackRelease("E1", "8n", time, 0.8);
      if (snares.has(s)) kit.snare.triggerAttackRelease("16n", time, s % 4 === 0 ? 0.55 : 0.18);
      kit.hat.triggerAttackRelease("32n", time, s % 2 === 0 ? 0.45 : 0.2);
      if (bassLine[s]) bass.triggerAttackRelease(bassLine[s][0], bassLine[s][1], time, 0.8);
      if (clavHits.has(s)) clav.triggerAttackRelease(s < 16 ? ["E4", "G4", "B4"] : ["A4", "C5", "E5"], 0.09, time, 0.5);
      if (s === 7 || s === 23) gtr.triggerAttackRelease(["B4", "D5"], 0.08, time, 0.4);
    };
  },
  // 120 BPM late-train pulse: soft four-on-the-floor, motorik eighth bass, arpeggio.
  "record-shop": (out) => {
    const kit = buildKit(out, { kickDb: -14, snareDb: -21, hatDb: -29, snareHz: 2100 });
    const bass = buildBass(out, -16, "sawtooth");
    const keys = buildKeys(out, -23, { harmonicity: 1, modulationIndex: 0.8, chorusWet: 0.5, decay: 1.2 });
    const arp = buildPluck(out, -25, 0.375);
    const roots = ["A1", "A1", "F1", "G1"];
    const arpNotes = ["A4", "C5", "E5", "G5", "E5", "C5"];
    const chordAt = { 0: ["A3", "C4", "E4", "G4"], 16: ["F3", "A3", "C4", "E4"], 24: ["G3", "B3", "D4", "E4"] };
    return (s, time) => {
      if (s % 4 === 0) kit.kick.triggerAttackRelease("A0", "8n", time, 0.75);
      if (s % 8 === 4) kit.snare.triggerAttackRelease("16n", time, 0.35);
      if (s % 4 === 2) kit.hat.triggerAttackRelease("32n", time, 0.55);
      if (s % 2 === 0) bass.triggerAttackRelease(roots[Math.floor(s / 8)], 0.1, time, s % 4 === 0 ? 0.85 : 0.6);
      if (chordAt[s]) keys.triggerAttackRelease(chordAt[s], 1.6, time, 0.4);
      if (s % 2 === 1) arp.triggerAttackRelease(arpNotes[(s >> 1) % arpNotes.length], 0.1, time, 0.35);
    };
  },
};

async function attachFile(file, channel) {
  try {
    const player = new Tone.Player({ url: file, loop: true });
    await Tone.loaded();
    player.connect(channel);
    player.sync().start(0);
    return true;
  } catch (error) {
    console.warn(`Could not load "${file}". Using the built-in groove.`, error);
    return false;
  }
}

// One shared synth chain per placeholder groove (rooftop / noodle-alley / record-shop),
// no matter how many spaces borrow it. A space with its own loaded stem gets a
// dedicated channel instead.
function placeholderKey(space) {
  const key = space.placeholder ?? space.slug;
  return GROOVES[key] ? key : "rooftop";
}

function buildPlaceholderChannel(key, bus) {
  const channel = nativeGain(0);
  channel.connect(bus);
  const tone = new Tone.Gain(1).connect(channel);
  const step = GROOVES[key](tone);
  const bpm = getSpace(key)?.bpm ?? 108;
  let s = 0;
  new Tone.Loop((time) => {
    step(s, time);
    s = (s + 1) % STEPS;
  }, loopStepSeconds(bpm)).start(0);
  return { key, channel, source: "groove", members: [], level: 0 };
}

async function buildSpaceChannels(bus) {
  const channels = [];
  const shared = new Map();
  const bySpace = {};
  for (const space of builtSpaces) {
    if (space.file) {
      const channel = nativeGain(0);
      channel.connect(bus);
      const tone = new Tone.Gain(1).connect(channel);
      if (await attachFile(space.file, tone)) {
        const own = { key: space.slug, channel, source: "file", members: [space.slug], level: 0 };
        channels.push(own);
        bySpace[space.slug] = own;
        continue;
      }
      tone.dispose();
      channel.disconnect();
    }
    const key = placeholderKey(space);
    let ch = shared.get(key);
    if (!ch) {
      ch = buildPlaceholderChannel(key, bus);
      shared.set(key, ch);
      channels.push(ch);
    }
    ch.members.push(space.slug);
    bySpace[space.slug] = ch;
  }
  return { channels, bySpace };
}

export function startAudio() {
  if (engine) return Promise.resolve(engine);
  if (starting) return starting;
  starting = (async () => {
    await Tone.start();
    const transport = Tone.getTransport();

    const meter = new Tone.Meter({ normalRange: false, smoothing: masterBus.meterSmoothing }).toDestination();
    const limiter = new Tone.Limiter(masterBus.limiterDb).connect(meter);
    const compressor = new Tone.Compressor(masterBus.compressor).connect(limiter);
    const master = nativeGain(0);
    Tone.connect(master, compressor);

    // Space layers share a bus with a lowpass that the hidden world sweeps with speed.
    const spaceFilter = Tone.getContext().rawContext.createBiquadFilter();
    spaceFilter.type = "lowpass";
    spaceFilter.frequency.value = 18000;
    spaceFilter.connect(master);

    const droneChannel = nativeGain(0);
    droneChannel.connect(master);
    const droneIn = new Tone.Gain(1).connect(droneChannel);
    let droneSource = "groove";
    if (droneCfg.file && (await attachFile(droneCfg.file, droneIn))) droneSource = "file";
    else makeDrone(droneIn);

    const realmDroneChannel = nativeGain(0);
    realmDroneChannel.connect(master);
    buildRealmDrone(new Tone.Gain(1).connect(realmDroneChannel));

    const stageChannels = [];
    for (const st of stages) {
      const channel = nativeGain(0);
      channel.connect(master);
      const tone = new Tone.Gain(1).connect(channel);
      let source = "groove";
      if (st.file && (await attachFile(st.file, tone))) source = "file";
      else STAGE_BUILDERS[st.id]?.(tone);
      stageChannels.push({ key: st.id, channel, source, level: 0 });
    }

    const shimmerChannel = nativeGain(0);
    shimmerChannel.connect(master);
    buildShimmer(new Tone.Gain(1).connect(shimmerChannel));

    const { channels, bySpace } = await buildSpaceChannels(spaceFilter);

    engine = {
      master,
      meter,
      spaceFilter,
      drone: { channel: droneChannel, source: droneSource, level: 0 },
      realmDrone: { channel: realmDroneChannel, level: 0 },
      stageChannels,
      shimmer: { channel: shimmerChannel, level: 0 },
      channels,
      bySpace,
      filterHz: 18000,
      timer: null,
    };

    applyMix(true);
    if (!paused) {
      transport.start();
      setParam(master.gain, masterBus.gain, masterBus.resumeFadeSeconds / 4);
    }
    engine.timer = setInterval(tick, masterBus.mixIntervalMs);
    return engine;
  })();
  return starting;
}

function computeMix() {
  const common = { spaces: builtSpaces, drone: droneCfg, master: masterBus.gain, stages, paused };
  if (listener.mode === "hidden") {
    return computeHiddenMix({ ...common, x: listener.x, z: listener.z, speed: listener.speed, zones: hiddenZones });
  }
  if (listener.mode === "origin") return computeOriginMix(common);
  return computeCityMix({ ...common, x: listener.x, z: listener.z, shimmer: shimmerCfg, portal: vinylPortal, band: stageBand });
}

function moveLevel(holder, target, force) {
  if (!force && Math.abs(target - holder.level) < 0.001) return;
  holder.level = target;
  setParam(holder.channel.gain, target);
}

function applyMix(force = false) {
  if (!engine) return;
  const mix = computeMix();
  lastMix = mix;
  moveLevel(engine.drone, mix.droneLevel, force);
  moveLevel(engine.realmDrone, mix.realmDroneLevel, force);
  for (const ch of engine.stageChannels) moveLevel(ch, mix.stageLevels[ch.key] ?? 0, force);
  moveLevel(engine.shimmer, mix.shimmerLevel, force);
  for (const ch of engine.channels) {
    moveLevel(ch, Math.max(0, ...ch.members.map((slug) => mix.levels[slug] ?? 0)), force);
  }
  if (force || Math.abs(mix.filterHz - engine.filterHz) > 10) {
    engine.filterHz = mix.filterHz;
    setParam(engine.spaceFilter.frequency, mix.filterHz, 0.12);
  }
}

function tick() {
  if (paused) return;
  applyMix();
  const v = engine.meter.getValue();
  meterDb = typeof v === "number" ? v : Math.max(...v);
  if (meterDb > peakDb) peakDb = meterDb;
}

export function setPaused(next) {
  if (paused === next) return;
  paused = next;
  if (!engine) return;
  const token = ++pauseToken;
  const transport = Tone.getTransport();
  if (next) {
    setParam(engine.master.gain, 0, masterBus.pauseFadeSeconds / 4);
    setTimeout(() => {
      if (token === pauseToken && paused) transport.pause();
    }, masterBus.pauseFadeSeconds * 1000 + 120);
  } else {
    applyMix(true);
    if (transport.state !== "started") transport.start();
    setParam(engine.master.gain, masterBus.gain, masterBus.resumeFadeSeconds / 4);
  }
}

export function isAudioStarted() {
  return engine !== null;
}

export function resetPeak() {
  peakDb = -Infinity;
}

export function audioSnapshot() {
  const levels = {};
  const channels = {};
  const stageLevels = {};
  if (engine) {
    for (const ch of engine.stageChannels) stageLevels[ch.key] = Number(ch.level.toFixed(3));
    for (const s of builtSpaces) levels[s.slug] = Number((lastMix?.levels[s.slug] ?? 0).toFixed(3));
    for (const ch of engine.channels) channels[ch.key] = Number(ch.level.toFixed(3));
  }
  return {
    audioStarted: engine !== null,
    contextState: engine ? Tone.getContext().state : "uninitialized",
    transportState: engine ? Tone.getTransport().state : "stopped",
    paused,
    mode: listener.mode,
    activeSpace: lastMix ? lastMix.activeSpace : null,
    activeStage: lastMix ? lastMix.activeStage : null,
    droneLevel: engine ? Number(engine.drone.level.toFixed(3)) : null,
    realmDroneLevel: engine ? Number(engine.realmDrone.level.toFixed(3)) : null,
    stageLevels,
    shimmerLevel: engine ? Number(engine.shimmer.level.toFixed(3)) : null,
    filterHz: engine ? Math.round(engine.filterHz) : null,
    levels,
    channels,
    sources: engine
      ? Object.fromEntries([
          ["drone", engine.drone.source],
          ...engine.stageChannels.map((ch) => [ch.key, ch.source]),
          ...builtSpaces.map((s) => [s.slug, engine.bySpace[s.slug].source]),
        ])
      : {},
    meterDb: Number.isFinite(meterDb) ? Number(meterDb.toFixed(2)) : null,
    peakDb: Number.isFinite(peakDb) ? Number(peakDb.toFixed(2)) : null,
  };
}
