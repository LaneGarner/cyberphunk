// Placeholder sun-washed cyber-funk groove loops + hazy analog ambient drone
// made with Tone.js, plus optional audio-file stems.
// All stems share one transport so they stay in sync.

import * as Tone from "tone";
import { music, drone as droneCfg, filter as filterCfg, stems } from "../config.js";
import { computeMix, smoothstep, distance2d } from "../mix.js";

const STEPS = music.bars * 16; // 16th notes in the loop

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
    pad.triggerAttackRelease(chord, "4m", time, 0.52);
    shimmer.triggerAttackRelease(chord.slice(2), "4m", time, 0.35);
    sub.triggerAttackRelease(chord[0].replace("2", "1"), "4m", time, 0.6);
  }, "4m").start(0);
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
    if (kicks.has(s)) kick.triggerAttackRelease("E1", "8n", time, 0.85);
    if (snares.has(s)) snareNoise.triggerAttackRelease("16n", time, 0.66);
    else if (ghosts.has(s)) snareNoise.triggerAttackRelease("32n", time, 0.2);
    if (s % 2 === 0) hat.triggerAttackRelease("32n", time, s % 4 === 0 ? 0.45 : 0.22);
  }, "16n").start(0);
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
    0: ["E1", "8n", 0.92],
    3: ["E1", "16n", 0.58],
    6: ["G1", "16n", 0.78],
    8: ["A1", "8n", 0.85],
    10: ["B1", "16n", 0.8],
    14: ["D2", "16n", 0.7],
    16: ["E1", "8n", 0.92],
    19: ["E2", "16n", 0.72],
    22: ["D2", "16n", 0.72],
    24: ["B1", "8n", 0.84],
    26: ["A1", "16n", 0.75],
    28: ["G1", "8n", 0.8],
    30: ["D1", "16n", 0.62],
  };

  let step = 0;
  new Tone.Loop((time) => {
    const entry = notes[step % STEPS];
    step += 1;
    if (entry) synth.triggerAttackRelease(entry[0], entry[1], time, entry[2]);
  }, "16n").start(0);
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
    0: [["E3", "G3", "B3", "D4"], "8n", 0.68],
    6: [["E3", "G3", "B3", "D4"], "16n", 0.48],
    10: [["A3", "C4", "E4", "G4"], "8n", 0.64],
    16: [["E3", "G3", "B3", "D4"], "8n", 0.68],
    22: [["G3", "B3", "D4", "F#4"], "16n", 0.54],
    26: [["A3", "C4", "E4", "G4"], "8n", 0.66],
    30: [["B3", "D4", "F#4", "A4"], "16n", 0.48],
  };

  let step = 0;
  new Tone.Loop((time) => {
    const entry = chords[step % STEPS];
    step += 1;
    if (entry) synth.triggerAttackRelease(entry[0], entry[1], time, entry[2]);
  }, "16n").start(0);
}

function makeGuitar(out) {
  // Sun-washed, chorused clean Strat-style funk chords with gentle dotted-eighth delay.
  const delay = new Tone.PingPongDelay({ delayTime: "8n.", feedback: 0.24, wet: 0.25 }).connect(out);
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
    if (entry) synth.triggerAttackRelease(entry[0], "16n", time, entry[1]);
  }, "16n").start(0);
}

const placeholders = {
  drone: makeDrone,
  drums: makeDrums,
  bass: makeBass,
  keys: makeKeys,
  guitar: makeGuitar,
};

let engine = null;
let lastMixState = null;

async function makeStem(stem, destination, initialGain = 0) {
  const channel = new Tone.Gain(initialGain).connect(destination);
  let source = "placeholder";
  if (stem.file) {
    try {
      const player = new Tone.Player({ url: stem.file, loop: true });
      await Tone.loaded();
      player.connect(channel);
      player.sync().start(0);
      source = "file";
    } catch (error) {
      console.warn(`Could not load stem "${stem.file}". Using the placeholder.`, error);
    }
  }
  if (source === "placeholder") {
    const build = placeholders[stem.id];
    if (build) build(channel);
    else console.warn(`Stem "${stem.id}" has no file and no placeholder.`);
  }
  return { stem, channel, source, level: initialGain };
}

export async function startAudio() {
  if (engine) return engine;
  await Tone.start();

  const transport = Tone.getTransport();
  transport.bpm.value = music.bpm;

  const limiter = new Tone.Limiter(-1).toDestination();
  const lowpass = new Tone.Filter({
    type: "lowpass",
    frequency: filterCfg.wideHz,
    rolloff: -24,
  }).connect(limiter);

  const droneChannel = await makeStem(droneCfg, limiter, droneCfg.volume);
  const channels = [];
  for (const stem of stems) channels.push(await makeStem(stem, lowpass, 0));

  transport.start();
  engine = { lowpass, droneChannel, channels, cutoff: filterCfg.wideHz };

  if (lastMixState) applyMixToEngine(lastMixState);
  publishDebug();
  return engine;
}

function applyMixToEngine(mix) {
  if (!engine) return;
  if (Math.abs(mix.droneLevel - engine.droneChannel.level) > 0.002) {
    engine.droneChannel.level = mix.droneLevel;
    engine.droneChannel.channel.gain.rampTo(mix.droneLevel, 0.14);
  }
  for (const c of engine.channels) {
    const level = mix.levels[c.stem.id] ?? 0;
    if (Math.abs(level - c.level) > 0.002) {
      c.level = level;
      c.channel.gain.rampTo(level, 0.12);
    }
  }
  if (Math.abs(mix.filterHz - engine.cutoff) > 8) {
    engine.cutoff = mix.filterHz;
    engine.lowpass.frequency.rampTo(mix.filterHz, 0.15);
  }
}

export function updateCameraMix(targetX, targetZ, cameraDist) {
  const mix = computeMix({
    targetX,
    targetZ,
    cameraDist,
    stems,
    drone: droneCfg,
    filter: filterCfg,
  });
  lastMixState = { ...mix, targetX, targetZ, cameraDist, mode: "city" };
  applyMixToEngine(mix);
  publishDebug();
  return mix;
}

// Original PR 1 proximity + speed mix for the hidden starry world.
export function updateHiddenMix(x, z, speed, hiddenStems) {
  const levels = {};
  for (const hs of hiddenStems) {
    const d = distance2d(x, z, hs.position[0], hs.position[1]);
    const lv = (1 - smoothstep(hs.innerRadius, hs.outerRadius, d)) * hs.volume;
    levels[hs.id] = lv;
  }
  const t = Math.max(0, Math.min(1, speed / 7));
  const filterHz = 350 * Math.pow(14000 / 350, t);
  const mix = {
    zoomT: 1,
    droneLevel: 0.06,
    levels,
    filterHz,
    activeDistrict: null,
  };
  lastMixState = { ...mix, targetX: x, targetZ: z, cameraDist: 16, mode: "hidden" };
  applyMixToEngine(mix);
  publishDebug();
  return mix;
}

export function isAudioStarted() {
  return engine !== null;
}

function publishDebug() {
  if (typeof window === "undefined") return;
  const levels = {};
  const sources = {};
  if (engine) {
    for (const c of engine.channels) {
      levels[c.stem.id] = Number(c.level.toFixed(3));
      sources[c.stem.id] = c.source;
    }
    sources.drone = engine.droneChannel.source;
  } else if (lastMixState) {
    for (const s of stems) {
      levels[s.id] = Number((lastMixState.levels[s.id] ?? 0).toFixed(3));
    }
  }

  window.__cyberphunk = {
    ...(window.__cyberphunk || {}),
    audioStarted: engine !== null,
    contextState: engine ? Tone.getContext().state : "uninitialized",
    transportState: engine ? Tone.getTransport().state : "stopped",
    mode: lastMixState ? lastMixState.mode : "city",
    filterHz: lastMixState ? Math.round(lastMixState.filterHz) : null,
    zoomT: lastMixState ? Number(lastMixState.zoomT.toFixed(3)) : null,
    cameraDist: lastMixState ? Number(lastMixState.cameraDist.toFixed(2)) : null,
    target: lastMixState ? [Number(lastMixState.targetX.toFixed(2)), Number(lastMixState.targetZ.toFixed(2))] : null,
    activeDistrict: lastMixState ? lastMixState.activeDistrict : null,
    droneLevel: lastMixState ? Number(lastMixState.droneLevel.toFixed(3)) : null,
    levels,
    sources,
  };
}
