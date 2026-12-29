// Placeholder groove loops made with Tone.js synths, plus optional audio-file stems.
// All stems share one transport, so they stay in sync.

import * as Tone from "tone";
import { music, movement, filter, stems } from "../config.js";
import { zoneLevel, filterCutoff, distance2d } from "../mix.js";

const STEPS = music.bars * 16; // 16th notes in the loop

// Step patterns use 16th-note indexes: 0 is beat 1, 4 is beat 2, and so on.

function makeDrums(out) {
  const kick = new Tone.MembraneSynth({
    pitchDecay: 0.04,
    octaves: 5,
    envelope: { attack: 0.001, decay: 0.35, sustain: 0 },
  }).connect(out);
  const snareTone = new Tone.NoiseSynth({
    noise: { type: "white" },
    envelope: { attack: 0.001, decay: 0.16, sustain: 0 },
    volume: -8,
  });
  snareTone.connect(new Tone.Filter(1200, "highpass").connect(out));
  const hat = new Tone.NoiseSynth({
    noise: { type: "white" },
    envelope: { attack: 0.001, decay: 0.035, sustain: 0 },
    volume: -18,
  });
  hat.connect(new Tone.Filter(7500, "highpass").connect(out));

  const kicks = new Set([0, 3, 6, 10, 16, 19, 22, 25, 30]);
  const snares = new Set([4, 12, 20, 28]);
  const ghosts = new Set([7, 15, 23]);

  return new Tone.Sequence(
    (time, step) => {
      if (kicks.has(step)) kick.triggerAttackRelease("C1", "8n", time);
      if (snares.has(step)) snareTone.triggerAttackRelease("16n", time, 1);
      else if (ghosts.has(step)) snareTone.triggerAttackRelease("16n", time, 0.25);
      if (step % 2 === 0) hat.triggerAttackRelease("32n", time, step % 4 === 2 ? 0.6 : 1);
      else if (step % 8 === 7) hat.triggerAttackRelease("32n", time, 0.4);
    },
    Array.from({ length: STEPS }, (_, i) => i),
    "16n",
  ).start(0);
}

function makeBass(out) {
  const bass = new Tone.MonoSynth({
    oscillator: { type: "sawtooth" },
    filter: { Q: 2, type: "lowpass" },
    envelope: { attack: 0.005, decay: 0.18, sustain: 0.35, release: 0.08 },
    filterEnvelope: {
      attack: 0.005,
      decay: 0.12,
      sustain: 0.25,
      release: 0.1,
      baseFrequency: 120,
      octaves: 2.6,
    },
    volume: -6,
  }).connect(out);

  // Funk bass line in E minor, with octave jumps.
  const line = {
    0: ["E1", "8n"],
    3: ["E1", "16n"],
    4: ["E2", "16n"],
    6: ["G1", "16n"],
    7: ["A1", "8n"],
    10: ["B1", "16n"],
    11: ["D2", "16n"],
    12: ["E2", "16n"],
    14: ["D2", "16n"],
    16: ["E1", "8n"],
    19: ["E1", "16n"],
    20: ["G1", "16n"],
    22: ["A1", "8n"],
    25: ["B1", "16n"],
    26: ["D2", "16n"],
    28: ["B1", "16n"],
    30: ["D2", "16n"],
    31: ["E2", "16n"],
  };

  return new Tone.Sequence(
    (time, step) => {
      const note = line[step];
      if (note) bass.triggerAttackRelease(note[0], note[1], time);
    },
    Array.from({ length: STEPS }, (_, i) => i),
    "16n",
  ).start(0);
}

function makeKeys(out) {
  const keys = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "triangle" },
    envelope: { attack: 0.004, decay: 0.22, sustain: 0.15, release: 0.12 },
    volume: -12,
  }).connect(out);

  // E minor 9 and A dominant 9 (with C#, from E Dorian), a common funk vamp.
  const em9 = ["E3", "G3", "B3", "D4", "F#4"];
  const a9 = ["E3", "G3", "A3", "C#4", "B4"];
  // Off-beat stabs.
  const stabs = {
    2: em9,
    6: em9,
    11: em9,
    14: em9,
    18: a9,
    22: a9,
    27: a9,
    30: em9,
  };

  return new Tone.Sequence(
    (time, step) => {
      const chord = stabs[step];
      if (chord) keys.triggerAttackRelease(chord, "16n", time, 0.8);
    },
    Array.from({ length: STEPS }, (_, i) => i),
    "16n",
  ).start(0);
}

function makeGuitar(out) {
  const guitar = new Tone.PluckSynth({
    attackNoise: 1.2,
    dampening: 3800,
    resonance: 0.92,
    volume: -4,
  }).connect(out);

  // Single-note funk riff on the E minor pentatonic scale.
  const riff = {
    0: "E4",
    3: "G4",
    4: "E4",
    6: "A4",
    8: "B4",
    10: "A4",
    11: "G4",
    14: "E4",
    16: "E4",
    19: "D4",
    20: "E4",
    22: "G4",
    24: "A4",
    26: "B4",
    27: "D5",
    30: "B4",
  };

  return new Tone.Sequence(
    (time, step) => {
      if (riff[step]) guitar.triggerAttack(riff[step], time);
    },
    Array.from({ length: STEPS }, (_, i) => i),
    "16n",
  ).start(0);
}

const placeholders = {
  drums: makeDrums,
  bass: makeBass,
  keys: makeKeys,
  guitar: makeGuitar,
};

let engine = null;

async function makeStem(stem, destination) {
  const channel = new Tone.Gain(0).connect(destination);
  channel.gain.value = 0;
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
  return { stem, channel, source, level: 0 };
}

// Starts audio. Call this from a click or tap handler only.
export async function startAudio() {
  if (engine) return engine;
  await Tone.start();

  const transport = Tone.getTransport();
  transport.bpm.value = music.bpm;

  const limiter = new Tone.Limiter(-1).toDestination();
  const lowpass = new Tone.Filter({
    type: "lowpass",
    frequency: filter.stillHz,
    rolloff: -24,
  }).connect(limiter);

  const channels = [];
  for (const stem of stems) channels.push(await makeStem(stem, lowpass));

  transport.start();
  engine = { lowpass, channels, cutoff: filter.stillHz };
  publishDebug();
  return engine;
}

// Updates stem volumes from the player position and the filter from speed.
export function updateMix(x, z, speed) {
  if (!engine) return;
  for (const c of engine.channels) {
    const d = distance2d(x, z, c.stem.position[0], c.stem.position[1]);
    const level = zoneLevel(d, c.stem.innerRadius, c.stem.outerRadius) * c.stem.volume;
    if (Math.abs(level - c.level) > 0.002) {
      c.level = level;
      c.channel.gain.rampTo(level, 0.1);
    }
  }
  const cutoff = filterCutoff(speed, movement.runSpeed, filter.stillHz, filter.movingHz);
  engine.cutoff = cutoff;
  engine.lowpass.frequency.rampTo(cutoff, 0.15);
  publishDebug();
}

export function isAudioStarted() {
  return engine !== null;
}

// Read-only state for testing in the browser console: window.__cyberphunk
function publishDebug() {
  if (typeof window === "undefined") return;
  const levels = {};
  const sources = {};
  if (engine) {
    for (const c of engine.channels) {
      levels[c.stem.id] = Number(c.channel.gain.value.toFixed(3));
      sources[c.stem.id] = c.source;
    }
  }
  window.__cyberphunk = {
    ...(window.__cyberphunk || {}),
    audioStarted: engine !== null,
    contextState: Tone.getContext().state,
    transportState: Tone.getTransport().state,
    filterHz: engine ? Math.round(engine.lowpass.frequency.value) : null,
    levels,
    sources,
  };
}
