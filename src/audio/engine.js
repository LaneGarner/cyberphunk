// Clean-headroom Tone.js engine: the 5174 open-street drone, the four 5174 stage
// instruments (guitar, drums, keys, bass) on their own channels, a quieter ambient bed
// for the hidden vinyl world and the origin room, one shared channel per placeholder
// groove (each on its own sixteenth-note clock) plus a dedicated channel for any space
// with its own loaded stem, a harmonic shimmer cue near the vinyl centre, and a single
// master chain. Every node is created exactly once.
//
// Audio CPU: a synth layer whose mix level has been 0 for masterBus.idleReleaseMs stops
// triggering notes and is disconnected, so the browser stops rendering its synths,
// reverbs and choruses. Its step clock keeps counting, so when its level rises it
// reconnects in time with the transport (long pad chords pick up mid-chord).
//
// File slots (drone, stages, spaces) load lazily as the listener approaches them, so
// neither the page nor Launch waits for audio. Each URL is decoded once, trimmed and
// crossfaded into a seamless loop and shared by every slot naming it. Until a file is
// ready, or if it fails, the synth plays; when it arrives the synth crossfades to it.
// Space songs (finished masters) skip the bus compressor and are scaled to peak at
// masterBus.songLevel.targetPeakDb at the output; stage / drone files are
// loudness-normalized into the master chain.
//
// Scenes only write numbers into `listener` each frame; a ~12 Hz tick turns that into
// a mix and moves native AudioParams with cancelScheduledValues + setTargetAtTime, so
// automation queues never grow no matter how long you play.
//
// Fountains: one quiet water layer (soft filtered noise, panned toward the nearest
// fountain from the camera heading) on its own channel into the master bus, well under
// the music. It fades in near a fountain on the street and stays silent indoors, in the
// other realms and while paused; its noise sources only run while the layer is audible.

import * as Tone from "tone";
import { installStrictToneTiming } from "./strictTiming.js";

installStrictToneTiming(Tone);
import { builtSpaces, getSpace, drone as droneCfg, shimmer as shimmerCfg, masterBus, vinylPortal, hiddenZones, stages, stageBand } from "../config.js";
import { computeCityMix, computeHiddenMix, computeOriginMix, loopStepSeconds, smoothstep, spacesToPreload, SPACE_FADE_TIME_CONSTANT } from "../mix.js";
import { SPACE_CEILINGS } from "../world/shells.js";
import { placeAt } from "../places.js";
import { gainToDb, integratedLoudness, looksLikeAudio, makeSeamless, normalizationGain, peakTargetGain } from "./loopFile.js";
import { createLiveDrone, computeDroneParams } from "./liveDrone.js";
import { createSeamlessDroneBuffer } from "./droneBuffer.js";
import { intro, onIntroDone } from "../world/intro.js";
import { FOUNTAIN_SOUND, nearestFountain } from "../world/fountains.js";

const STEPS = 32;

// `place`: the city's stable doorway place (null = street), written by the city scene.
// `headX` / `headZ`: the camera's horizontal heading, for panning the fountain water.
export const listener = { mode: "city", x: 0, y: 0, z: 0, speed: 0, place: null, headX: 0, headZ: -1 };

let engine = null;
let starting = null;
let paused = false;
let pageHidden = false;
let pauseToken = 0;
let meterDb = -Infinity;
let peakDb = -Infinity;
let samplePeakDb = -Infinity;
let maxSamplePeakDb = -Infinity;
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
let sharedReverb = null;
function getSharedReverb(out) {
  if (!sharedReverb) sharedReverb = new Tone.Reverb({ decay: 4.2, wet: 0.48 }).connect(out);
  return sharedReverb;
}

function buildRealmDrone(out, gate) {
  const reverb = getSharedReverb(out);
  const chorus = new Tone.Chorus({ frequency: 0.28, delayTime: 4.8, depth: 0.6, wet: 0.42 }).connect(reverb).start();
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
  const play = (chord, dur, time) => {
    pad.triggerAttackRelease(chord, dur, time, 0.45);
    sub.triggerAttackRelease(chord[0], dur, time, 0.5);
  };
  padLoop(gate, bar, bar * 0.92, () => voicings[i++ % voicings.length], play);
}

// Long pad chords: while the layer is gated off the chord clock keeps running, and on
// return the chord that is currently sounding is picked up for its remaining length.
function padLoop(gate, bar, length, nextChord, play) {
  let current = null;
  new Tone.Loop((time) => {
    current = { chord: nextChord(), time };
    if (gate.open) play(current.chord, length, time);
  }, bar).start(0);
  gate.resume = (time) => {
    if (!current) return;
    const left = current.time + length - time;
    if (left > 1.5 && time >= current.time) play(current.chord, left, time);
  };
}

function gated(gate, loopSeconds, step) {
  let s = 0;
  new Tone.Loop((time) => {
    const at = s;
    s = (s + 1) % STEPS;
    if (gate.open) step(at, time);
  }, loopSeconds).start(0);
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

const droneEnv = { weather: "clear", hour: 18, starDrag: null, place: null };
let recordShopTrackUrl = null;

export function getRecordShopTrack() {
  return recordShopTrackUrl;
}

export function setRecordShopTrack(url) {
  recordShopTrackUrl = url || null;
  if (url) {
    loadFile(url, { priority: true });
    // Subtle needle-drop crackle burst when a record hits the platter
    try {
      const rack = ensurePlayRack();
      if (rack?.drumPool) rack.drumPool.trigger("hat", liveTriggerTime(Tone.immediate()));
    } catch {}
  }
  applyMix(true);
}

export function setDroneEnvironment(update = {}) {
  if (update.weather !== undefined) droneEnv.weather = update.weather;
  if (update.hour !== undefined) droneEnv.hour = update.hour;
  if (update.starDrag !== undefined) droneEnv.starDrag = update.starDrag;
  if (update.place !== undefined) droneEnv.place = update.place;
  if (engine?.drone?.synth?.gate?.updateParams) {
    engine.drone.synth.gate.updateParams(computeDroneParams(droneEnv));
  }
}

export function getDroneEnvironment() {
  return { ...droneEnv };
}

function makeDrone(out, gate) {
  // The original recorded seamless loop, processed live by weather, time, stars & place vibe.
  const rawCtx = Tone.getContext().rawContext;
  const live = createLiveDrone(rawCtx, createSeamlessDroneBuffer(rawCtx));
  Tone.connect(live.output, out);
  live.updateParams(computeDroneParams(droneEnv));
  gate.ensureRunning = live.ensureRunning;
  gate.updateParams = live.updateParams;
  gate.needleDrop = live.restart;
  gate.resume = () => live.ensureRunning();
}

function makeDrums(out, gate) {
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

  gated(gate, BAND.n16, (s, time) => {
    if (kicks.has(s)) kick.triggerAttackRelease("E1", BAND.n8, time, 0.85);
    if (snares.has(s)) snareNoise.triggerAttackRelease(BAND.n16, time, 0.66);
    else if (ghosts.has(s)) snareNoise.triggerAttackRelease(BAND.n32, time, 0.2);
    if (s % 2 === 0) hat.triggerAttackRelease(BAND.n32, time, s % 4 === 0 ? 0.45 : 0.22);
  });
}

function makeBass(out, gate) {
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

  gated(gate, BAND.n16, (s, time) => {
    const entry = notes[s];
    if (entry) synth.triggerAttackRelease(entry[0], entry[1], time, entry[2]);
  });
}

function makeKeys(out, gate) {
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

  gated(gate, BAND.n16, (s, time) => {
    const entry = chords[s];
    if (entry) synth.triggerAttackRelease(entry[0], entry[1], time, entry[2]);
  });
}

function makeGuitar(out, gate) {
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

  gated(gate, BAND.n16, (s, time) => {
    const entry = hits[s];
    if (entry) synth.triggerAttackRelease(entry[0], BAND.n16, time, entry[1]);
  });
}

const STAGE_BUILDERS = { guitar: makeGuitar, drums: makeDrums, keys: makeKeys, bass: makeBass };

// ---------- Harmonic shimmer cue near the vinyl centre ----------
function buildShimmer(out, gate) {
  const reverb = new Tone.Reverb({ decay: 6, wet: 0.7 }).connect(out);
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "sine" },
    envelope: { attack: 1.6, decay: 0.8, sustain: 0.8, release: 3 },
  }).connect(reverb);
  synth.volume.value = -24;
  const partials = [["A5", "E6"], ["F#5", "C#6"], ["D6", "A6"], ["E5", "B5"]];
  let i = 0;
  new Tone.Loop((time) => {
    const notes = partials[i++ % partials.length];
    if (gate.open) synth.triggerAttackRelease(notes, 3.6, time, 0.4);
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

// ---------- Audio-file slots (lazy) ----------
// Nothing is fetched at page load. A ~4 Hz watcher looks at the listener and requests
// the files it is about to hear: drone and stage files in the city, a space's song
// once the listener is within spacePreloadMargin of it (deep links spawn inside a
// space, so its song is requested on the first check, even before Launch). Fetching
// may start before Launch; decoding waits for the AudioContext. Each URL is fetched
// and decoded once and shared by every slot that names it.
const fetched = new Map();
const decoded = new Map();
const ready = new Map();
const fileStatus = new Map();

const slotFiles = new Set([droneCfg.file, ...stages.map((st) => st.file)].filter(Boolean));

function spacesUsing(url) {
  return builtSpaces.filter((s) => s.file === url);
}

// Loudest mix level any user of this song reaches: its spaces, or a hidden-world zone
// driving one of them.
function songReferenceLevel(url) {
  const slugs = new Set(spacesUsing(url).map((s) => s.slug));
  const levels = [...spacesUsing(url).map((s) => s.volume), ...hiddenZones.filter((z) => slugs.has(z.layer)).map((z) => z.volume)];
  return Math.max(0, ...levels);
}

function fetchFile(url, priority = "auto") {
  if (!fetched.has(url)) {
    fileStatus.set(url, "fetching");
    fetched.set(
      url,
      (async () => {
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), masterBus.fileFetchTimeoutMs);
        try {
          const res = await fetch(url, priority === "auto" ? { signal: abort.signal } : { signal: abort.signal, priority });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.arrayBuffer();
          if (!looksLikeAudio(res.headers.get("content-type"), new Uint8Array(data, 0, Math.min(64, data.byteLength)))) {
            throw new Error(`server returned ${res.headers.get("content-type") || "a non-audio response"}`);
          }
          if (fileStatus.get(url) === "fetching") fileStatus.set(url, "fetched");
          return data;
        } finally {
          clearTimeout(timer);
        }
      })().catch((error) => {
        // Network errors and timeouts are retried later; a 404 or a non-audio response is not.
        const retry = error?.name === "AbortError" || error?.name === "TypeError";
        console.warn(`Could not fetch "${url}". Using the built-in synth${retry ? " for now" : ""}.`, error);
        fileStatus.set(url, "failed");
        if (retry) {
          setTimeout(() => {
            fetched.delete(url);
            decoded.delete(url);
            fileStatus.delete(url);
          }, masterBus.fileRetryMs);
        }
        return null;
      }),
    );
  }
  return fetched.get(url);
}

async function decodeFile(url) {
  const data = await fetchFile(url);
  if (!data) return null;
  try {
    fileStatus.set(url, "decoding");
    const raw = Tone.getContext().rawContext;
    const audio = await raw.decodeAudioData(data);
    const channels = Array.from({ length: audio.numberOfChannels }, (_, c) => audio.getChannelData(c));
    const crossfadeSeconds = spacesUsing(url).length ? masterBus.songLevel.crossfadeSeconds : masterBus.fileLoudness.crossfadeSeconds;
    const loop = makeSeamless(channels, audio.sampleRate, { crossfadeSeconds });
    if (!loop) throw new Error("file is silent or too short to loop");
    // Integrated loudness is only needed for stage / drone files (and costs a full pass).
    const lufs = slotFiles.has(url) ? integratedLoudness(loop.channels, audio.sampleRate) : null;
    const buffer = raw.createBuffer(loop.channels.length, loop.channels[0].length, audio.sampleRate);
    loop.channels.forEach((ch, c) => buffer.copyToChannel(ch, c));
    fileStatus.set(url, "ready");
    return { buffer: new Tone.ToneAudioBuffer(buffer), duration: buffer.duration, peak: loop.peak, lufs };
  } catch (error) {
    console.warn(`Could not decode "${url}". Using the built-in synth.`, error);
    fileStatus.set(url, "failed");
    return null;
  }
}

function requestFile(url) {
  fetchFile(url);
  if (!engine || decoded.has(url)) return;
  decoded.set(
    url,
    decodeFile(url).then((loop) => {
      if (loop) {
        ready.set(url, loop);
        attachFile(url, loop);
      }
      return loop;
    }),
  );
}

function wantedFiles() {
  const files = new Set();
  if (listener.mode === "city") slotFiles.forEach((url) => files.add(url));
  const near = spacesToPreload(listener, {
    spaces: builtSpaces,
    zones: hiddenZones,
    cityMargin: masterBus.spacePreloadMargin,
    hiddenMargin: masterBus.hiddenPreloadMargin,
  });
  for (const slug of near) {
    const file = getSpace(slug)?.file;
    if (file) files.add(file);
  }
  return files;
}

// The destination chosen by a teleport. Only compressed bytes are fetched before
// audio starts and before the entry flight ends.
let arrivalAudio = null;

function destinationAudio({ place = null, x, z, mode = "city" } = {}) {
  if (mode === "origin") return null;
  if (mode === "hidden") {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const zones = [...hiddenZones].sort((a, b) => Math.hypot(x - a.position[0], z - a.position[1]) - Math.hypot(x - b.position[0], z - b.position[1]));
    for (const zone of zones) {
      if (Math.hypot(x - zone.position[0], z - zone.position[1]) < zone.outerRadius + masterBus.hiddenPreloadMargin) {
        const file = getSpace(zone.layer)?.file;
        if (file) return file;
      }
    }
    return null;
  }
  const selected = place ? getSpace(place) : null;
  if (selected?.status === "built" && selected.file) return selected.file;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const inside = placeAt(x, z, builtSpaces);
  if (inside) return getSpace(inside)?.file ?? null;
  // Train stations and other outdoor landings: the nearest space within the usual margin.
  let best = null;
  let bestDistance = Infinity;
  for (const s of builtSpaces) {
    if (!s.file) continue;
    const d = Math.hypot(x - s.center[0], z - s.center[1]);
    if (d < s.outerRadius + masterBus.spacePreloadMargin && d < bestDistance) {
      best = s.file;
      bestDistance = d;
    }
  }
  return best;
}

/** Request the destination's own music now, ahead of proximity-based loading. */
export function loadDestinationAudio(destination) {
  if (typeof fetch !== "function") return null;
  const url = destinationAudio(destination);
  arrivalAudio = url;
  if (url) {
    fetchFile(url, "high");
    if (engine && intro.phase === "done") requestFile(url);
  }
  return url;
}

let hoverPrefetch = null;
/** Optional fetch of compressed bytes only. Skip it on connections saving data. */
export function prefetchDestinationAudio(destination) {
  if (typeof fetch !== "function" || typeof navigator === "undefined") return;
  const connection = navigator.connection;
  if (connection?.saveData || ["slow-2g", "2g", "3g"].includes(connection?.effectiveType)) return;
  const url = destinationAudio(destination);
  if (!url || fetched.has(url) || hoverPrefetch) return;
  hoverPrefetch = url;
  fetchFile(url, "low").finally(() => {
    hoverPrefetch = null;
  });
}

function watchFiles() {
  // Keep song decode off the first entry zoom.
  if (intro.phase !== "done") return;
  if (arrivalAudio && engine && !decoded.has(arrivalAudio)) {
    // Retry a transient failure only while the destination is still relevant.
    const status = fileStatus.get(arrivalAudio);
    if (status !== undefined) requestFile(arrivalAudio);
    else if (wantedFiles().has(arrivalAudio)) requestFile(arrivalAudio);
  }
  for (const url of wantedFiles()) requestFile(url);
}

if (typeof window !== "undefined" && typeof fetch === "function") {
  setInterval(watchFiles, masterBus.fileWatchMs);
  onIntroDone(watchFiles);
}

// Starts a looping player on the transport at the offset it would have reached had it
// started at 0, so pause / play keep it in step like every other layer.
function startPlayer(loop, gain, out) {
  const transport = Tone.getTransport();
  const player = new Tone.Player({ url: loop.buffer, loop: true, fadeIn: 0.005, fadeOut: 0.005 }).connect(out);
  player.volume.value = gainToDb(gain);
  const at = transport.state === "stopped" ? 0 : transport.seconds + masterBus.fileStartLeadSeconds;
  player.sync().start(at, at % loop.duration);
  return player;
}

// A loaded file gets its own channel (one per URL and kind, shared by every slot
// naming it). The synths it replaces crossfade out over fileSwapSeconds.
function attachFile(url, loop) {
  if (!engine) return;
  const now = performance.now();
  const swapUntil = now + masterBus.fileSwapSeconds * 1000;
  const users = spacesUsing(url);
  if (users.length && !engine.fileLayers.has(`space:${url}`)) {
    const gain = peakTargetGain(loop.peak, { targetPeakDb: masterBus.songLevel.targetPeakDb, referenceLevel: songReferenceLevel(url) });
    if (gain !== null) {
      const layer = makeLayer({ key: url, dest: engine.songFilter, source: "file" });
      layer.swapUntil = swapUntil;
      startPlayer(loop, gain, layer.input);
      engine.fileLayers.set(`space:${url}`, layer);
      for (const s of users) engine.grooveBySpace[s.slug].swapUntil = swapUntil;
    }
  }
  const slots = [engine.drone, ...engine.stageSlots].filter((slot) => slot.file === url);
  if (slots.length && !engine.fileLayers.has(`slot:${url}`)) {
    const gain = normalizationGain({ lufs: loop.lufs, peak: loop.peak }, masterBus.fileLoudness);
    if (gain !== null) {
      const layer = makeLayer({ key: url, dest: engine.master, source: "file" });
      layer.swapUntil = swapUntil;
      startPlayer(loop, gain, layer.input);
      engine.fileLayers.set(`slot:${url}`, layer);
      for (const slot of slots) slot.synth.swapUntil = swapUntil;
    }
  }
  applyMix();
}

// ---------- Layers ----------
// A layer is one channel gain into the master (or space) bus. Synth layers only play
// notes and stay connected while audible; file layers stay connected so their playhead
// keeps following the transport.
function makeLayer({ key, dest, source = "groove", members = [] }) {
  const channel = nativeGain(0);
  const input = new Tone.Gain(1).connect(channel);
  const persistent = source === "file";
  if (persistent) channel.connect(dest);
  return { key, channel, input, dest, source, members, gate: { open: false, resume: null }, persistent, connected: persistent, level: 0, idleSince: null };
}

function setLayerActive(layer, on) {
  if (layer.persistent || layer.connected === on) return;
  layer.connected = on;
  if (on) {
    layer.channel.connect(layer.dest);
    layer.gate.open = true;
    layer.gate.resume?.(Tone.now());
  } else {
    layer.gate.open = false;
    layer.channel.disconnect();
  }
}

// One shared synth chain per placeholder groove (rooftop / noodle-alley / record-shop),
// no matter how many spaces borrow it. Once a space's file is ready it is routed to
// that file's shared channel instead.
function placeholderKey(space) {
  const key = space.placeholder ?? space.slug;
  return GROOVES[key] ? key : "rooftop";
}

function buildPlaceholderChannel(key, bus) {
  const layer = makeLayer({ key, dest: bus });
  const step = GROOVES[key](layer.input);
  gated(layer.gate, loopStepSeconds(getSpace(key)?.bpm ?? 108), step);
  return layer;
}

function buildGrooves(bus) {
  const grooves = [];
  const shared = new Map();
  const grooveBySpace = {};
  for (const space of builtSpaces) {
    const key = placeholderKey(space);
    let ch = shared.get(key);
    if (!ch) {
      ch = buildPlaceholderChannel(key, bus);
      shared.set(key, ch);
      grooves.push(ch);
    }
    ch.members.push(space.slug);
    grooveBySpace[space.slug] = ch;
  }
  return { grooves, grooveBySpace };
}

// Fountain water: pink noise through a soft, slowly wandering band (the splash) plus a
// little low brown noise (the basin), panned and then into its own layer channel.
function buildWater(dest) {
  const layer = makeLayer({ key: "fountain-water", dest });
  const panner = new Tone.Panner(0).connect(layer.input);
  const air = new Tone.Filter({ type: "lowpass", frequency: 2600, Q: 0.4 }).connect(panner);
  const splash = new Tone.Filter({ type: "bandpass", frequency: 1100, Q: 0.7 }).connect(air);
  new Tone.LFO({ frequency: 0.23, min: 800, max: 1500 }).start().connect(splash.frequency);
  const body = new Tone.Filter({ type: "lowpass", frequency: 380, Q: 0.3 }).connect(panner);
  const noises = [new Tone.Noise({ type: "pink", volume: -6 }).connect(splash), new Tone.Noise({ type: "brown", volume: -14 }).connect(body)];
  return { layer, panner, noises, running: false, pan: 0 };
}

// Level and pan of the water for the listener: full (and still quiet) beside a basin,
// gone by FOUNTAIN_SOUND.far; only on the street in the city, never while paused.
function waterMix() {
  if (paused || listener.mode !== "city" || listener.place) return { level: 0, pan: 0 };
  const { fountain, distance } = nearestFountain(listener.x, listener.z);
  if (!fountain) return { level: 0, pan: 0 };
  const near = 1 - smoothstep(FOUNTAIN_SOUND.near, FOUNTAIN_SOUND.far, distance);
  const dx = fountain.x - listener.x;
  const dz = fountain.z - listener.z;
  const len = Math.hypot(dx, dz) || 1;
  const hl = Math.hypot(listener.headX, listener.headZ) || 1;
  // Screen right of the heading is (-headZ, headX); pan narrows right beside the basin.
  const side = (dx * -listener.headZ + dz * listener.headX) / (len * hl);
  const pan = Math.max(-0.7, Math.min(0.7, side * 0.7)) * Math.min(1, distance / FOUNTAIN_SOUND.near);
  return { level: FOUNTAIN_SOUND.level * near * near, pan };
}

function applyWater(force) {
  const w = engine.water;
  const { level, pan } = waterMix();
  moveLevel(w.layer, level, force);
  if (w.layer.connected !== w.running) {
    w.running = w.layer.connected;
    for (const n of w.noises) w.running ? n.start() : n.stop();
  }
  if (force || Math.abs(pan - w.pan) > 0.02) {
    w.pan = pan;
    setParam(w.panner.pan, pan, 0.15);
  }
}

function buildSynthLayer(key, dest, synth) {
  const layer = makeLayer({ key, dest });
  synth(layer.input, layer.gate);
  return layer;
}

// Drone / stage slot: its synth, plus its file's channel once that file is ready.
function buildSlot(key, file, dest, synth) {
  return { key, file: file ?? null, synth: buildSynthLayer(key, dest, synth) };
}

function slotRoute(slot) {
  return (slot.file && engine.fileLayers.get(`slot:${slot.file}`)) || slot.synth;
}

function spaceRoute(slug) {
  const file = getSpace(slug)?.file;
  return (file && engine.fileLayers.get(`space:${file}`)) || engine.grooveBySpace[slug];
}

let realmCrossfadeUntil = 0;
export function fadeRealmAudio(direction) {
  if (!engine || paused) return;
  if (direction === "out") {
    setOutputs(false, 0.32);
  } else {
    realmCrossfadeUntil = performance.now() + 700;
    applyMix(true);
    setOutputs(true, 0.4);
  }
}

function setOutputs(on, seconds) {
  setParam(engine.master.gain, on ? masterBus.gain : 0, seconds / 4);
  setParam(engine.songMaster.gain, on ? 1 : 0, seconds / 4);
}

let preloadedGraph = null;

function buildAudioGraph() {
  if (preloadedGraph) return preloadedGraph;
  const meter = new Tone.Meter({ normalRange: false, smoothing: masterBus.meterSmoothing }).toDestination();
  const limiter = new Tone.Limiter(masterBus.limiterDb).connect(meter);
  const compressor = new Tone.Compressor(masterBus.compressor).connect(limiter);
  const peakTap = Tone.getContext().rawContext.createAnalyser();
  peakTap.fftSize = 4096;
  limiter.connect(peakTap);
  const lightTap = Tone.getContext().rawContext.createAnalyser();
  lightTap.fftSize = 1024;
  lightTap.smoothingTimeConstant = 0.55;
  limiter.connect(lightTap);
  const master = nativeGain(0);
  Tone.connect(master, compressor);

  // Space layers share a bus with a lowpass that the hidden world sweeps with speed.
  const spaceFilter = Tone.getContext().rawContext.createBiquadFilter();
  spaceFilter.type = "lowpass";
  spaceFilter.frequency.value = 18000;
  spaceFilter.connect(master);

  // Space songs: the same speed-swept lowpass, then a unity output gain straight into
  // the limiter (mastered songs bypass the bus compressor).
  const songMaster = nativeGain(0);
  Tone.connect(songMaster, limiter);
  const songFilter = Tone.getContext().rawContext.createBiquadFilter();
  songFilter.type = "lowpass";
  songFilter.frequency.value = 18000;
  songFilter.connect(songMaster);

  const drone = buildSlot("drone", droneCfg.file, master, makeDrone);
  const realmDrone = buildSynthLayer("realm-drone", master, buildRealmDrone);
  const stageSlots = stages.map((st) => buildSlot(st.id, st.file, master, STAGE_BUILDERS[st.id]));
  const shimmer = buildSynthLayer("shimmer", master, buildShimmer);
  const { grooves, grooveBySpace } = buildGrooves(spaceFilter);
  const water = buildWater(master);

  preloadedGraph = {
    water,
    master,
    songMaster,
    meter,
    peakTap,
    peakBuffer: new Float32Array(peakTap.fftSize),
    lightTap,
    lightBins: new Uint8Array(lightTap.frequencyBinCount),
    spaceFilter,
    songFilter,
    drone,
    realmDrone,
    stageSlots,
    shimmer,
    grooves,
    grooveBySpace,
    fileLayers: new Map(),
    filterHz: 18000,
    timer: null,
  };
  return preloadedGraph;
}

/**
 * Pre-build Tone synths, buses and effects behind the Launch screen without starting
 * or resuming the AudioContext (no user gesture required).
 */
export function preloadAudio() {
  if (engine || preloadedGraph) return true;
  try {
    buildAudioGraph();
    preloadPlayRack();
    return true;
  } catch {
    return false;
  }
}


/**
 * Unlock Web Audio inside a user gesture (iOS requires this).
 * Must be called synchronously from pointerup/click/touchend, before any await.
 */
export function unlockAudioGesture() {
  try {
    if (typeof navigator !== "undefined" && navigator.audioSession) {
      navigator.audioSession.type = "playback";
    }
  } catch {}
  let raw = null;
  try {
    raw = Tone.getContext().rawContext;
  } catch {
    return;
  }
  if (!raw) return;
  if (raw.state === "suspended" || raw.state === "interrupted") {
    try { raw.resume(); } catch {}
  }
  try {
    const buf = raw.createBuffer(1, 1, raw.sampleRate || 22050);
    const src = raw.createBufferSource();
    src.buffer = buf;
    src.connect(raw.destination);
    src.start(0);
  } catch {}
  try { Tone.start(); } catch {}
}

export function startAudio() {
  if (engine) return Promise.resolve(engine);
  if (starting) return starting;
  starting = (async () => {
    // Resumed synchronously inside the Launch click. Preloaded synths/buses are reused immediately.
    await Tone.start();
    // Generous lookAhead for scheduled loops while live play mode still uses Tone.immediate().
    Tone.getContext().lookAhead = 0.18;
    const transport = Tone.getTransport();
    engine = buildAudioGraph();

    applyMix(true);
    if (!paused) {
      transport.start();
      setOutputs(true, masterBus.resumeFadeSeconds);
    }
    engine.timer = setInterval(tick, masterBus.mixIntervalMs);
    watchFiles();
    // AudioContext watchdog: recover cleanly from tab switch, iOS interruption, or device change.
    const rawCtx = Tone.getContext().rawContext;
    const recoverAudio = () => {
      if (paused || pageHidden) return;
      if (typeof document !== "undefined" && document.hidden) return;
      if (rawCtx.state === "suspended" || rawCtx.state === "interrupted") {
        rawCtx.resume().catch(() => {});
      }
      if (transport.state !== "started") transport.start();
      engine.drone?.synth?.gate?.ensureRunning?.();
      applyMix(true);
    };
    rawCtx.addEventListener?.("statechange", recoverAudio);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", recoverAudio);
    if (typeof window !== "undefined") window.addEventListener("pageshow", recoverAudio);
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
  return computeCityMix({ ...common, x: listener.x, y: listener.y, z: listener.z, place: listener.place, ceilings: SPACE_CEILINGS, shimmer: shimmerCfg, portal: vinylPortal, band: stageBand });
}

function moveLevel(layer, target, force, tau = masterBus.paramTimeConstant) {
  const now = performance.now();
  if (target > 0) {
    layer.idleSince = null;
    setLayerActive(layer, true);
  } else if (layer.connected && layer.idleSince === null) {
    layer.idleSince = now;
  }
  if (force || Math.abs(target - layer.level) >= 0.001 || (target === 0 && layer.level !== 0)) {
    layer.level = target;
    const swapping = layer.swapUntil && now < layer.swapUntil;
    setParam(layer.channel.gain, target, swapping ? masterBus.fileSwapSeconds / 4 : tau);
  }
  if (layer.idleSince !== null && now - layer.idleSince > masterBus.idleReleaseMs) {
    layer.idleSince = null;
    setLayerActive(layer, false);
  }
}

function allLayers() {
  return [
    engine.drone.synth,
    engine.realmDrone,
    engine.shimmer,
    ...engine.stageSlots.map((st) => st.synth),
    ...engine.grooves,
    ...engine.fileLayers.values(),
  ];
}

// Each slot's level goes to its file channel when that file is ready, otherwise to its
// synth; a shared channel takes the loudest of its slots. Everything else goes to 0.
function applyMix(force = false) {
  if (!engine) return;
  const mix = computeMix();
  lastMix = mix;
  const targets = new Map();
  const add = (layer, level) => targets.set(layer, Math.max(targets.get(layer) ?? 0, level));
  add(slotRoute(engine.drone), mix.droneLevel);
  add(engine.realmDrone, mix.realmDroneLevel);
  add(engine.shimmer, mix.shimmerLevel);
  for (const st of engine.stageSlots) add(slotRoute(st), mix.stageLevels[st.key] ?? 0);
  for (const s of builtSpaces) {
    if (s.slug === "record-shop" && mix.activeSpace === "record-shop" && recordShopTrackUrl) {
      const fl = engine.fileLayers.get(recordShopTrackUrl);
      if (fl) add(fl, s.volume);
      else add(spaceRoute(s.slug), s.volume);
    } else {
      add(spaceRoute(s.slug), mix.levels[s.slug] ?? 0);
    }
  }
  const spaceLayers = new Set([...engine.grooves, ...engine.fileLayers.values(), engine.drone.synth]);
  for (const layer of allLayers()) {
    const tau = performance.now() < realmCrossfadeUntil ? 0.12 : spaceLayers.has(layer) ? SPACE_FADE_TIME_CONSTANT : masterBus.paramTimeConstant;
    moveLevel(layer, targets.get(layer) ?? 0, force, tau);
  }
  if (engine.drone?.synth?.gate?.updateParams) {
    engine.drone.synth.gate.updateParams(computeDroneParams({ ...droneEnv, place: mix.droneVibe || droneEnv.place }));
  }
  applyWater(force);
  if (force || Math.abs(mix.filterHz - engine.filterHz) > 10) {
    engine.filterHz = mix.filterHz;
    setParam(engine.spaceFilter.frequency, mix.filterHz, 0.12);
    setParam(engine.songFilter.frequency, mix.filterHz, 0.12);
  }
}

function tick() {
  if (paused) return;
  applyMix();
  const v = engine.meter.getValue();
  meterDb = typeof v === "number" ? v : Math.max(...v);
  if (meterDb > peakDb) peakDb = meterDb;
  engine.peakTap.getFloatTimeDomainData(engine.peakBuffer);
  let peak = 0;
  for (const s of engine.peakBuffer) if (Math.abs(s) > peak) peak = Math.abs(s);
  samplePeakDb = peak > 0 ? gainToDb(peak) : -Infinity;
  if (samplePeakDb > maxSamplePeakDb) maxSamplePeakDb = samplePeakDb;
}


/** Suspend the audio context while the tab is hidden, and resume it when the tab is visible again. */
export function setPageHidden(hidden) {
  pageHidden = Boolean(hidden);
  if (!engine) return;
  const rawCtx = Tone.getContext().rawContext;
  if (pageHidden) {
    if (rawCtx.state === "running") rawCtx.suspend().catch(() => {});
    return;
  }
  if (paused) return;
  if (rawCtx.state === "suspended" || rawCtx.state === "interrupted") rawCtx.resume().catch(() => {});
  const transport = Tone.getTransport();
  if (transport.state !== "started") transport.start();
  engine.drone?.synth?.gate?.ensureRunning?.();
}

export function setPaused(next) {
  if (paused === next) return;
  paused = next;
  if (!engine) return;
  const token = ++pauseToken;
  const transport = Tone.getTransport();
  if (next) {
    setOutputs(false, masterBus.pauseFadeSeconds);
    setTimeout(() => {
      if (token === pauseToken && paused) transport.pause();
    }, masterBus.pauseFadeSeconds * 1000 + 120);
  } else {
    applyMix(true);
    if (transport.state !== "started") transport.start();
    setOutputs(true, masterBus.resumeFadeSeconds);
  }
}

/** The needle touched the vinyl: the drone loop starts from its top and the music fades in. */
export function dropNeedle() {
  if (!paused) return false;
  engine?.drone?.synth?.gate?.needleDrop?.();
  setPaused(false);
  return true;
}

export function isAudioStarted() {
  return engine !== null;
}

const mixBands = { low: 0, mid: 0, high: 0, active: false };

// Band edges (Hz) for the club lights: kick / low end, mids, highs.
const BAND_EDGES = [[30, 160], [300, 2400], [4000, 12000]];

/**
 * Live low / mid / high energy (0..1) of the main mix, read from one analyser tap after
 * the limiter. Reuses one object and one buffer (no per-frame allocation). Silent and
 * inactive before audio starts or while paused.
 */
export function getMixBands() {
  const g = engine;
  if (!g || paused || pageHidden) {
    mixBands.low = mixBands.mid = mixBands.high = 0;
    mixBands.active = false;
    return mixBands;
  }
  const bins = g.lightBins;
  g.lightTap.getByteFrequencyData(bins);
  const hzPerBin = g.lightTap.context.sampleRate / g.lightTap.fftSize;
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const lo = Math.max(1, Math.floor(BAND_EDGES[k][0] / hzPerBin));
    const hi = Math.min(bins.length - 1, Math.ceil(BAND_EDGES[k][1] / hzPerBin));
    let sum = 0;
    for (let i = lo; i <= hi; i++) sum += bins[i];
    out[k] = hi >= lo ? sum / ((hi - lo + 1) * 255) : 0;
  }
  mixBands.low = out[0];
  mixBands.mid = out[1];
  mixBands.high = out[2];
  mixBands.active = true;
  return mixBands;
}

export function resetPeak() {
  peakDb = -Infinity;
  maxSamplePeakDb = -Infinity;
}

export function audioSnapshot() {
  const levels = {};
  const channels = {};
  const stageLevels = {};
  if (engine) {
    for (const st of engine.stageSlots) stageLevels[st.key] = Number(slotRoute(st).level.toFixed(3));
    for (const s of builtSpaces) levels[s.slug] = Number((lastMix?.levels[s.slug] ?? 0).toFixed(3));
    for (const ch of [...engine.grooves, ...engine.fileLayers.values()]) channels[ch.key] = Number(ch.level.toFixed(3));
  }
  return {
    audioStarted: engine !== null,
    contextState: engine ? Tone.getContext().state : "uninitialized",
    transportState: engine ? Tone.getTransport().state : "stopped",
    paused,
    mode: listener.mode,
    place: listener.place,
    activeSpace: lastMix ? lastMix.activeSpace : null,
    activeStage: lastMix ? lastMix.activeStage : null,
    droneLevel: engine ? Number(slotRoute(engine.drone).level.toFixed(3)) : null,
    realmDroneLevel: engine ? Number(engine.realmDrone.level.toFixed(3)) : null,
    stageLevels,
    shimmerLevel: engine ? Number(engine.shimmer.level.toFixed(3)) : null,
    waterLevel: engine ? Number(engine.water.layer.level.toFixed(3)) : null,
    filterHz: engine ? Math.round(engine.filterHz) : null,
    levels,
    channels,
    sources: engine
      ? Object.fromEntries([
          ["drone", slotRoute(engine.drone).source],
          ...engine.stageSlots.map((st) => [st.key, slotRoute(st).source]),
          ...builtSpaces.map((s) => [s.slug, spaceRoute(s.slug).source]),
        ])
      : {},
    // Per URL: fetching / fetched / decoding / ready / failed. Absent = not requested yet.
    files: Object.fromEntries(fileStatus),
    activeLayers: engine ? [...allLayers(), engine.water.layer].filter((l) => l.connected).map((l) => l.key) : [],
    // meterDb / peakDb are smoothed RMS (Tone.Meter); samplePeakDb is the true sample peak.
    meterDb: Number.isFinite(meterDb) ? Number(meterDb.toFixed(2)) : null,
    peakDb: Number.isFinite(peakDb) ? Number(peakDb.toFixed(2)) : null,
    samplePeakDb: Number.isFinite(samplePeakDb) ? Number(samplePeakDb.toFixed(2)) : null,
    maxSamplePeakDb: Number.isFinite(maxSamplePeakDb) ? Number(maxSamplePeakDb.toFixed(2)) : null,
  };
}


import { liveTriggerTime, createDrumVoicePool } from "./playMode.js";
let playRack = null;
function makeDrumVoices(count, factory) {
  return Array.from({ length: count }, () => ({ synth: factory(), lastTime: -Infinity }));
}
function nextVoiceTime(voice, t) {
  const safe = Math.max(t, voice.lastTime + 0.0005);
  voice.lastTime = safe;
  return safe;
}
function ensurePlayRack() {
  if (!engine) return null;
  if (playRack) return playRack;
  const guitar = new Tone.PolySynth(Tone.Synth, { maxPolyphony: 12, oscillator: { type: "triangle" }, envelope: { attack: 0.003, decay: 0.18, sustain: 0.62, release: 0.18 } });
  guitar.volume.value = -9;
  guitar.connect(engine.master);
  const keys = new Tone.PolySynth(Tone.FMSynth, { maxPolyphony: 16, harmonicity: 2, modulationIndex: 1.8, envelope: { attack: 0.003, decay: 0.22, sustain: 0.72, release: 0.24 } });
  keys.volume.value = -10;
  keys.connect(engine.master);
  const bass = new Tone.PolySynth(Tone.MonoSynth, { maxPolyphony: 6, oscillator: { type: "triangle" }, filter: { Q: 1.5, type: "lowpass", rolloff: -24 }, envelope: { attack: 0.003, decay: 0.16, sustain: 0.74, release: 0.16 }, filterEnvelope: { attack: 0.003, decay: 0.18, sustain: 0.35, baseFrequency: 110, octaves: 2.2 } });
  bass.volume.value = -7;
  bass.connect(engine.master);

  const DRUM_VOICES = 4;
  const connectVol = (synth, db) => { synth.volume.value = db; synth.connect(engine.master); return synth; };
  const drumVoices = {
    kick: makeDrumVoices(DRUM_VOICES, () => connectVol(new Tone.MembraneSynth({ pitchDecay: 0.04, octaves: 6, envelope: { attack: 0.002, decay: 0.26, sustain: 0, release: 0.1 } }), -5)),
    lowTom: makeDrumVoices(DRUM_VOICES, () => connectVol(new Tone.MembraneSynth({ pitchDecay: 0.03, octaves: 3, envelope: { attack: 0.003, decay: 0.22, sustain: 0, release: 0.1 } }), -8)),
    midTom: makeDrumVoices(DRUM_VOICES, () => connectVol(new Tone.MembraneSynth({ pitchDecay: 0.03, octaves: 3, envelope: { attack: 0.003, decay: 0.19, sustain: 0, release: 0.09 } }), -8)),
    rim: makeDrumVoices(DRUM_VOICES, () => connectVol(new Tone.MembraneSynth({ pitchDecay: 0.015, octaves: 2, envelope: { attack: 0.001, decay: 0.055, sustain: 0, release: 0.03 } }), -9)),
    snare: makeDrumVoices(DRUM_VOICES, () => connectVol(new Tone.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.002, decay: 0.15, sustain: 0, release: 0.06 } }), -9)),
    clap: makeDrumVoices(DRUM_VOICES, () => connectVol(new Tone.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.004, decay: 0.13, sustain: 0, release: 0.05 } }), -9)),
    hat: makeDrumVoices(DRUM_VOICES, () => connectVol(new Tone.NoiseSynth({ noise: { type: "pink" }, envelope: { attack: 0.001, decay: 0.045, sustain: 0, release: 0.02 } }), -13)),
    openHat: makeDrumVoices(DRUM_VOICES, () => connectVol(new Tone.NoiseSynth({ noise: { type: "pink" }, envelope: { attack: 0.002, decay: 0.28, sustain: 0, release: 0.09 } }), -12)),
    crash: makeDrumVoices(DRUM_VOICES, () => connectVol(new Tone.NoiseSynth({ noise: { type: "pink" }, envelope: { attack: 0.003, decay: 0.48, sustain: 0, release: 0.18 } }), -11)),
  };
  const drumPool = createDrumVoicePool({
    voicesPerPiece: DRUM_VOICES,
    onVoiceTrigger(piece, idx, t, vel = 1) {
      const v = drumVoices[piece]?.[idx];
      if (!v) return;
      const safeT = nextVoiceTime(v, t);
      if (piece === "kick") v.synth.triggerAttackRelease("C1", "8n", safeT, vel);
      else if (piece === "lowTom") v.synth.triggerAttackRelease("G2", "8n", safeT, vel);
      else if (piece === "midTom") v.synth.triggerAttackRelease("C3", "8n", safeT, vel);
      else if (piece === "rim") v.synth.triggerAttackRelease("E4", "32n", safeT, vel);
      else if (piece === "snare") v.synth.triggerAttackRelease("16n", safeT, vel);
      else if (piece === "clap") v.synth.triggerAttackRelease("16n", safeT, vel);
      else if (piece === "openHat") v.synth.triggerAttackRelease("4n", safeT, vel);
      else if (piece === "crash") v.synth.triggerAttackRelease("2n", safeT, vel);
      else v.synth.triggerAttackRelease("32n", safeT, vel);
    },
    onVoiceStop(piece, idx, t) {
      const v = drumVoices[piece]?.[idx];
      if (!v) return;
      const safeT = nextVoiceTime(v, t);
      try { v.synth.triggerRelease(safeT); } catch {}
    },
  });
  playRack = { guitar, keys, bass, drumVoices, drumPool };
  return playRack;
}
export function preloadPlayRack() {
  return ensurePlayRack();
}
export function triggerPlayDown(stageId, pad) {
  const rack = ensurePlayRack();
  if (!rack || !pad) return;
  const t = liveTriggerTime(Tone.immediate());
  const velocity = Math.max(0.01, Math.min(1, pad.velocity ?? 0.8));
  if (stageId === "drums" && pad.kit) {
    rack.drumPool.triggerMany(pad.kit, t, velocity);
    return;
  }
  if (!pad.notes?.length) return;
  if (stageId === "bass") rack.bass.triggerAttack(pad.notes, t, velocity);
  else if (stageId === "guitar") rack.guitar.triggerAttack(pad.notes, t, velocity);
  else rack.keys.triggerAttack(pad.notes, t, velocity);
}

export function triggerPlayUp(stageId, pad) {
  const rack = ensurePlayRack();
  if (!rack || !pad || stageId === "drums" || !pad.notes?.length) return;
  const t = liveTriggerTime(Tone.immediate());
  if (stageId === "bass") rack.bass.triggerRelease(pad.notes, t);
  else if (stageId === "guitar") rack.guitar.triggerRelease(pad.notes, t);
  else rack.keys.triggerRelease(pad.notes, t);
}

export function releaseAllPlayNotes() {
  if (!playRack) return;
  const t = liveTriggerTime(Tone.immediate());
  playRack.guitar.releaseAll(t);
  playRack.keys.releaseAll(t);
  playRack.bass.releaseAll(t);
}

export const triggerPlayHit = triggerPlayDown;
