import {
  PLAY_NOTE_KEYS,
  PLAY_BLACK_KEYS,
  PLAY_OCTAVE_DOWN_KEY,
  PLAY_OCTAVE_UP_KEY,
  PLAY_VELOCITY_DOWN_KEY,
  PLAY_VELOCITY_UP_KEY,
  PLAY_SUSTAIN_KEY,
  PLAY_CHORDS_TOGGLE_KEY,
  PLAY_EXIT_KEYS,
  keyLabel,
} from "../world/keys.js";

// Playable stage and room instruments.
// Pure, testable play-mode controller laid out like Logic Musical Typing / Ableton's computer
// MIDI keyboard: chromatic keys from C, Z/X octave, C/V velocity, Tab sustain, Q notes/chords.

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_TO_SHARP = { Db: "C#", Eb: "D#", Gb: "F#", Ab: "G#", Bb: "A#", Cb: "B", Fb: "E" };
const MODE_STEPS = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
};

/** Parses "D major" / "F minor" / "D dorian" into { root, mode, pitchClasses, scaleNotes }, or null. */
export function parseSongKey(text) {
  const m = /^\s*([A-Ga-g])([#b]?)\s*(major|minor|dorian|mixolydian)?\s*$/i.exec(String(text || ""));
  if (!m) return null;
  let root = m[1].toUpperCase() + m[2];
  root = FLAT_TO_SHARP[root] ?? root;
  const rootPc = NOTE_NAMES.indexOf(root);
  if (rootPc < 0) return null;
  const mode = (m[3] || "major").toLowerCase();
  const scaleNotes = MODE_STEPS[mode].map((st) => NOTE_NAMES[(rootPc + st) % 12]);
  return { root, mode, label: `${root.toLowerCase()} ${mode}`, rootPc, steps: MODE_STEPS[mode], pitchClasses: new Set(scaleNotes), scaleNotes };
}

// The stage band's key (outdoor stages around the record).
export const SONG_KEY = parseSongKey("D dorian");

export const NOTE_KEYS = PLAY_NOTE_KEYS;
export const NOTE_LABELS = PLAY_NOTE_KEYS.map((c) => keyLabel(c).text.toLowerCase());
export const OCTAVE_DOWN_KEY = PLAY_OCTAVE_DOWN_KEY;
export const OCTAVE_UP_KEY = PLAY_OCTAVE_UP_KEY;
export const VELOCITY_DOWN_KEY = PLAY_VELOCITY_DOWN_KEY;
export const VELOCITY_UP_KEY = PLAY_VELOCITY_UP_KEY;
export const SUSTAIN_KEY = PLAY_SUSTAIN_KEY;
export const CHORDS_TOGGLE_KEY = PLAY_CHORDS_TOGGLE_KEY;
export const PLAY_MODES = ["notes", "chords"];

// Ableton-style velocity steps: 1..127, ±20 per press.
export const VELOCITY = { min: 1, max: 127, step: 20, initial: 100 };

export const OCTAVE_RANGES = {
  guitar: [-2, 2],
  keys: [-2, 2],
  bass: [-1, 2],
  drums: [0, 0],
};

// MIDI note of the A key (C) at octave 0.
const BASE_MIDI = { keys: 60, guitar: 48, bass: 36 };

export function octaveRangeFor(stageId) {
  return OCTAVE_RANGES[stageId] ?? [-2, 2];
}

export function midiToNote(midi) {
  return NOTE_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}

export function noteToMidi(noteName) {
  const m = /^([A-G][#b]?)(-?\d+)$/.exec(String(noteName || ""));
  if (!m) return null;
  const pc = NOTE_NAMES.indexOf(FLAT_TO_SHARP[m[1]] ?? m[1]);
  return pc < 0 ? null : (Number(m[2]) + 1) * 12 + pc;
}

export function pitchClassOf(noteName) {
  const m = /^([A-G][#b]?)(-?\d+)$/.exec(String(noteName || ""));
  return m ? FLAT_TO_SHARP[m[1]] ?? m[1] : null;
}

export function transposeNote(noteName, octaveShift = 0) {
  if (!octaveShift) return noteName;
  const m = /^([A-G][#b]?)(-?\d+)$/.exec(String(noteName || ""));
  if (!m) return noteName;
  const nextOct = Math.max(0, Math.min(8, Number(m[2]) + octaveShift));
  return m[1] + nextOct;
}

export function isNoteInScale(noteName, key = SONG_KEY) {
  const pc = pitchClassOf(noteName);
  return Boolean(pc && key?.pitchClasses.has(pc));
}

/**
 * Triad built on `rootMidi`: diatonic to `songKey` when the root is in its scale (so its
 * quality fits the song), otherwise a major triad. No key known -> major triad.
 */
export function chordFor(rootMidi, songKey = null) {
  const pc = ((rootMidi % 12) + 12) % 12;
  if (songKey) {
    const degree = songKey.steps.findIndex((st) => (songKey.rootPc + st) % 12 === pc);
    if (degree >= 0) {
      const at = (i) => {
        const d = degree + i;
        return songKey.steps[d % 7] + 12 * Math.floor(d / 7) - songKey.steps[degree];
      };
      return [0, at(2), at(4)].map((iv) => midiToNote(rootMidi + iv));
    }
  }
  return [0, 4, 7].map((iv) => midiToNote(rootMidi + iv));
}

const QUALITY = { "4,7": "", "3,7": "m", "3,6": "dim", "4,8": "aug" };
function chordLabel(notes) {
  const [r, a, b] = notes.map(noteToMidi);
  return pitchClassOf(notes[0]).toLowerCase() + (QUALITY[`${a - r},${b - r}`] ?? "");
}

// Ableton drum rack: the keys play pads chromatically from C1 (general MIDI drum layout).
const DRUM_PADS = [
  { label: "kick", kit: ["kick"] },
  { label: "rim", kit: ["rim"] },
  { label: "snare", kit: ["snare"] },
  { label: "clap", kit: ["clap"] },
  { label: "snare 2", kit: ["snare", "rim"] },
  { label: "floor tom", kit: ["lowTom"] },
  { label: "closed hat", kit: ["hat"] },
  { label: "low tom", kit: ["lowTom"] },
  { label: "pedal hat", kit: ["hat"] },
  { label: "mid tom", kit: ["midTom"] },
  { label: "open hat", kit: ["openHat"] },
  { label: "mid tom 2", kit: ["midTom"] },
  { label: "high tom", kit: ["midTom", "rim"] },
  { label: "crash", kit: ["crash"] },
  { label: "high tom 2", kit: ["midTom"] },
  { label: "ride", kit: ["hat", "rim"] },
  { label: "china", kit: ["crash", "openHat"] },
  { label: "ride bell", kit: ["rim", "openHat"] },
];

const BLACK = new Set(PLAY_BLACK_KEYS);

/**
 * The 18 pads under the play keys for an instrument: chromatic from C, one per key.
 * mode "chords" turns each melodic key into a chord built on its note.
 */
export function getInstrumentPads(stageId, octaveShift = 0, { mode = "notes", songKey = null } = {}) {
  return PLAY_NOTE_KEYS.map((code, i) => {
    const base = { index: i, code, key: NOTE_LABELS[i], black: BLACK.has(code) };
    if (stageId === "drums") return { ...base, ...DRUM_PADS[i], kind: "drum" };
    const root = (BASE_MIDI[stageId] ?? BASE_MIDI.keys) + 12 * octaveShift + i;
    if (mode === "chords") {
      const notes = chordFor(root, songKey);
      return { ...base, label: chordLabel(notes), notes, kind: "chord" };
    }
    const note = midiToNote(root);
    return { ...base, label: note.toLowerCase(), notes: [note], kind: "note" };
  });
}

// Lightly quantize toward the next sixteenth-note grid when within a small lookahead window.
export function quantizeTime(nowSec, bpm = 104, maxWaitSec = 0.045) {
  const sixteenth = 60 / bpm / 4;
  const nextGrid = Math.ceil(nowSec / sixteenth) * sixteenth;
  const wait = nextGrid - nowSec;
  return wait > 0 && wait <= maxWaitSec ? nextGrid : nowSec;
}

// Live play triggers immediately with zero lookAhead or quantization wait.
export function liveTriggerTime(immediateSec) {
  return immediateSec;
}

export function findNearbyStage(x, z, stages, margin = 4.5) {
  let best = null;
  let bestDist = Infinity;
  for (const st of stages) {
    const [sx, sz] = st.position;
    const [w, d] = st.size;
    const dx = Math.max(0, Math.abs(x - sx) - w / 2);
    const dz = Math.max(0, Math.abs(z - sz) - d / 2);
    const dist = Math.hypot(dx, dz);
    if (dist <= margin && dist < bestDist) {
      bestDist = dist;
      best = st;
    }
  }
  return best;
}

// Simulates the master limiter bound for overlapping hits (pure helper for unit tests).
export function limitPeakDb(hitCount, perHitGain = 0.35, limiterDb = -1.5) {
  const raw = Math.max(1e-6, hitCount * perHitGain);
  const rawDb = 20 * Math.log10(raw);
  return Math.min(limiterDb, rawDb);
}

export const DRUM_PIECES = ["kick", "snare", "hat", "openHat", "lowTom", "midTom", "rim", "clap", "crash"];

/**
 * Polyphonic drum voice allocator.
 * Each drum piece has its own independent round-robin voice pool so simultaneous hits
 * across pieces and rapid repeated hits on one piece never choke or steal voices.
 * Only closed hi-hat ("hat") chokes active open hi-hat ("openHat") voices.
 */
export function createDrumVoicePool({ voicesPerPiece = 4, onVoiceTrigger, onVoiceStop } = {}) {
  const cursors = Object.fromEntries(DRUM_PIECES.map((p) => [p, 0]));
  const activeOpenHats = new Set();

  function trigger(piece, time, velocity = 1) {
    const p = DRUM_PIECES.includes(piece) ? piece : "hat";
    const choked = [];
    if (p === "hat" && activeOpenHats.size > 0) {
      for (const vIdx of activeOpenHats) {
        onVoiceStop?.("openHat", vIdx, time);
        choked.push({ piece: "openHat", voiceIndex: vIdx });
      }
      activeOpenHats.clear();
    }
    const voiceIndex = cursors[p];
    cursors[p] = (cursors[p] + 1) % voicesPerPiece;
    if (p === "openHat") activeOpenHats.add(voiceIndex);
    onVoiceTrigger?.(p, voiceIndex, time, velocity);
    return { piece: p, voiceIndex, choked };
  }

  function triggerMany(pieces, time, velocity = 1) {
    const results = [];
    for (const piece of pieces) results.push(trigger(piece, time, velocity));
    return results;
  }

  return {
    trigger,
    triggerMany,
    activeOpenHatCount: () => activeOpenHats.size,
  };
}

export function createPlayModeController({ onTrigger, onRelease, onReleaseAll, onStateChange } = {}) {
  let stage = null;
  let songKey = null;
  let octave = 0;
  let octaveSeq = 0;
  let velocity = VELOCITY.initial;
  let mode = "notes";
  let sustain = false;
  const hitBoost = { guitar: 0, drums: 0, keys: 0, bass: 0 };
  const held = new Map(); // index -> { stageId, pad } while the key is down
  const sustained = new Map(); // index -> { stageId, pad } released keys ringing under sustain

  function clampOctave(stageId, val) {
    const [lo, hi] = octaveRangeFor(stageId);
    return Math.max(lo, Math.min(hi, val));
  }

  const currentPads = () => getInstrumentPads(stage.id, octave, { mode, songKey });

  function notify() {
    if (!stage) {
      onStateChange?.(null);
      return;
    }
    const [octaveMin, octaveMax] = octaveRangeFor(stage.id);
    onStateChange?.({
      stageId: stage.id,
      stageName: stage.name,
      octave,
      octaveMin,
      octaveMax,
      octaveSeq,
      velocity,
      velocityMin: VELOCITY.min,
      velocityMax: VELOCITY.max,
      mode,
      sustain,
      songKey: songKey?.label ?? null,
      pads: currentPads(),
    });
  }

  function releaseEntry(entry) {
    if (entry.stageId !== "drums") onRelease?.(entry.stageId, entry.pad);
  }

  function releaseAll() {
    for (const entry of held.values()) releaseEntry(entry);
    for (const entry of sustained.values()) releaseEntry(entry);
    held.clear();
    sustained.clear();
    onReleaseAll?.();
  }

  function enter(st, { songKey: key } = {}) {
    if (!st) return false;
    const nextKey = key === undefined ? (st.songKey !== undefined ? st.songKey : SONG_KEY) : key;
    const parsedKey = typeof nextKey === "string" ? parseSongKey(nextKey) : nextKey;
    if (stage && stage.id === st.id && stage.name === st.name) {
      if (parsedKey?.label !== songKey?.label) {
        songKey = parsedKey;
        notify();
      }
      return true;
    }
    if (stage) releaseAll();
    stage = st;
    songKey = parsedKey ?? null;
    octave = clampOctave(st.id, octave);
    notify();
    return true;
  }

  function shiftOctave(delta) {
    if (!stage) return octave;
    const next = clampOctave(stage.id, octave + delta);
    if (next === octave) return octave;
    releaseAll();
    octave = next;
    octaveSeq += 1;
    notify();
    return octave;
  }

  function shiftVelocity(delta) {
    if (!stage) return velocity;
    const next = Math.max(VELOCITY.min, Math.min(VELOCITY.max, velocity + delta * VELOCITY.step));
    if (next === velocity) return velocity;
    velocity = next;
    notify();
    return velocity;
  }

  function toggleMode() {
    if (!stage) return mode;
    mode = mode === "notes" ? "chords" : "notes";
    notify();
    return mode;
  }

  function setSustain(on) {
    const next = Boolean(on);
    if (next === sustain) return sustain;
    sustain = next;
    if (!sustain) {
      // Dampers up: everything ringing only because of sustain stops.
      for (const entry of sustained.values()) releaseEntry(entry);
      sustained.clear();
    }
    if (stage) notify();
    return sustain;
  }

  function exit() {
    if (!stage) return false;
    releaseAll();
    stage = null;
    songKey = null;
    octave = 0;
    mode = "notes";
    sustain = false;
    notify();
    return true;
  }

  function triggerPadDown(index) {
    if (!stage) return null;
    const base = currentPads()[index];
    if (!base) return null;
    const pad = { ...base, velocity: velocity / VELOCITY.max };
    if (stage.id !== "drums") {
      if (held.has(index)) return null;
      const ringing = sustained.get(index);
      if (ringing) {
        sustained.delete(index);
        releaseEntry(ringing);
      }
      held.set(index, { stageId: stage.id, pad });
    }
    hitBoost[stage.id] = Math.min(0.55, (hitBoost[stage.id] || 0) + 0.35);
    onTrigger?.(stage.id, pad);
    return { stageId: stage.id, pad, boost: hitBoost[stage.id] };
  }

  function triggerPadUp(index) {
    const entry = held.get(index);
    if (!entry) return false;
    held.delete(index);
    if (sustain) sustained.set(index, entry);
    else releaseEntry(entry);
    return true;
  }

  function handleKeyDown(code, { repeat = false } = {}) {
    if (!stage) return { handled: false };
    if (PLAY_EXIT_KEYS.includes(code)) {
      exit();
      return { handled: true, exited: true };
    }
    if (repeat) return { handled: true, ignored: true };
    if (code === OCTAVE_DOWN_KEY) return { handled: true, octave: shiftOctave(-1) };
    if (code === OCTAVE_UP_KEY) return { handled: true, octave: shiftOctave(1) };
    if (code === VELOCITY_DOWN_KEY) return { handled: true, velocity: shiftVelocity(-1) };
    if (code === VELOCITY_UP_KEY) return { handled: true, velocity: shiftVelocity(1) };
    if (code === CHORDS_TOGGLE_KEY) return { handled: true, mode: toggleMode() };
    if (code === SUSTAIN_KEY) return { handled: true, sustain: setSustain(true) };
    const ni = NOTE_KEYS.indexOf(code);
    if (ni >= 0) return { handled: true, hit: triggerPadDown(ni) };
    return { handled: true };
  }

  function handleKeyUp(code) {
    if (!stage && held.size === 0 && sustained.size === 0) return { handled: false };
    if (code === SUSTAIN_KEY) return { handled: true, sustain: setSustain(false) };
    const ni = NOTE_KEYS.indexOf(code);
    if (ni >= 0) return { handled: true, released: triggerPadUp(ni) };
    return { handled: false };
  }

  function step(dt) {
    for (const id of Object.keys(hitBoost)) {
      if (hitBoost[id] > 0) hitBoost[id] = Math.max(0, hitBoost[id] - dt * 2.2);
    }
  }

  function applyGlowBoost(glowById) {
    const out = { ...glowById };
    for (const [id, boost] of Object.entries(hitBoost)) {
      if (boost > 0) out[id] = Math.min(1.5, (out[id] || 0) + boost);
    }
    return out;
  }

  return {
    enter,
    exit,
    shiftOctave,
    shiftVelocity,
    toggleMode,
    setSustain,
    triggerPad: triggerPadDown,
    triggerPadDown,
    triggerPadUp,
    releaseAll,
    handleKeyDown,
    handleKeyUp,
    step,
    applyGlowBoost,
    isActive: () => Boolean(stage),
    activeStage: () => stage,
    getOctave: () => octave,
    getVelocity: () => velocity,
    getMode: () => mode,
    isSustained: () => sustain,
    getSongKey: () => songKey,
    heldCount: () => held.size,
    sustainedCount: () => sustained.size,
    getBoost: (id) => hitBoost[id] || 0,
  };
}
