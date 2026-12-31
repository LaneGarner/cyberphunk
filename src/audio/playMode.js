import {
  PLAY_NOTE_KEYS,
  PLAY_CHORD_KEYS,
  PLAY_OCTAVE_DOWN_KEY,
  PLAY_OCTAVE_UP_KEY,
  PLAY_EXIT_KEYS,
} from "../world/keys.js";

// Playable stage and room instruments.
// Pure, testable play-mode controller, key/scale mappings, octave shifting,
// polyphonic drum voice pooling, light quantization, and stage glow boost.

export const SONG_KEY = {
  root: "D",
  mode: "dorian",
  // D dorian pitch classes: D, E, F, G, A, B, C
  pitchClasses: new Set(["D", "E", "F", "G", "A", "B", "C"]),
  scaleNotes: ["D", "E", "F", "G", "A", "B", "C"],
};

export const NOTE_KEYS = PLAY_NOTE_KEYS;
export const NOTE_LABELS = ["A", "S", "D", "F", "J", "K", "L", ";"];
export const CHORD_KEYS = PLAY_CHORD_KEYS;
export const CHORD_LABELS = ["Q", "W", "E", "R", "U", "I", "O", "P"];
export const OCTAVE_DOWN_KEY = PLAY_OCTAVE_DOWN_KEY;
export const OCTAVE_UP_KEY = PLAY_OCTAVE_UP_KEY;

export const OCTAVE_RANGES = {
  guitar: [-2, 2],
  keys: [-2, 2],
  bass: [-1, 2],
  drums: [0, 0],
};

export function octaveRangeFor(stageId) {
  return OCTAVE_RANGES[stageId] ?? [-2, 2];
}

export function pitchClassOf(noteName) {
  const m = /^([A-G][#b]?)(-?\d+)$/.exec(String(noteName || ""));
  return m ? m[1] : null;
}

export function transposeNote(noteName, octaveShift = 0) {
  if (!octaveShift) return noteName;
  const m = /^([A-G][#b]?)(-?\d+)$/.exec(String(noteName || ""));
  if (!m) return noteName;
  const nextOct = Math.max(0, Math.min(8, Number(m[2]) + octaveShift));
  return m[1] + nextOct;
}

export function transposePad(pad, octaveShift = 0) {
  if (!pad || !octaveShift || !pad.notes?.length) return pad;
  const notes = pad.notes.map((n) => transposeNote(n, octaveShift));
  const label = pad.kind === "note" && notes.length === 1 ? notes[0] : pad.label;
  return { ...pad, label, notes };
}

export function isNoteInScale(noteName, key = SONG_KEY) {
  const pc = pitchClassOf(noteName);
  return Boolean(pc && key.pitchClasses.has(pc));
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

function withKeys(list, labels) {
  return list.map((item, i) => ({ ...item, key: labels[i] }));
}

const PADS_BY_STAGE = {
  guitar: {
    notes: withKeys([
      { label: "D3", notes: ["D3"], kind: "note" },
      { label: "E3", notes: ["E3"], kind: "note" },
      { label: "F3", notes: ["F3"], kind: "note" },
      { label: "G3", notes: ["G3"], kind: "note" },
      { label: "A3", notes: ["A3"], kind: "note" },
      { label: "B3", notes: ["B3"], kind: "note" },
      { label: "C4", notes: ["C4"], kind: "note" },
      { label: "D4", notes: ["D4"], kind: "note" },
    ], NOTE_LABELS),
    chords: withKeys([
      { label: "Dm7", notes: ["D3", "F3", "A3", "C4"], kind: "chord" },
      { label: "Em7", notes: ["E3", "G3", "B3", "D4"], kind: "chord" },
      { label: "Fmaj7", notes: ["F3", "A3", "C4", "E4"], kind: "chord" },
      { label: "G7", notes: ["G3", "B3", "D4", "F4"], kind: "chord" },
      { label: "Am7", notes: ["A3", "C4", "E4", "G4"], kind: "chord" },
      { label: "Bm7b5", notes: ["B3", "D4", "F4", "A4"], kind: "chord" },
      { label: "Cmaj7", notes: ["C3", "E3", "G3", "B3"], kind: "chord" },
      { label: "Dm9", notes: ["D3", "F3", "A3", "C4", "E4"], kind: "chord" },
    ], CHORD_LABELS),
  },
  keys: {
    notes: withKeys([
      { label: "D4", notes: ["D4"], kind: "note" },
      { label: "E4", notes: ["E4"], kind: "note" },
      { label: "F4", notes: ["F4"], kind: "note" },
      { label: "G4", notes: ["G4"], kind: "note" },
      { label: "A4", notes: ["A4"], kind: "note" },
      { label: "B4", notes: ["B4"], kind: "note" },
      { label: "C5", notes: ["C5"], kind: "note" },
      { label: "D5", notes: ["D5"], kind: "note" },
    ], NOTE_LABELS),
    chords: withKeys([
      { label: "Dm9", notes: ["D3", "F3", "A3", "C4", "E4"], kind: "chord" },
      { label: "Em7", notes: ["E3", "G3", "B3", "D4"], kind: "chord" },
      { label: "Fmaj7", notes: ["F3", "A3", "C4", "E4"], kind: "chord" },
      { label: "G9", notes: ["G3", "B3", "D4", "F4", "A4"], kind: "chord" },
      { label: "Am7", notes: ["A3", "C4", "E4", "G4"], kind: "chord" },
      { label: "Bm7b5", notes: ["B3", "D4", "F4", "A4"], kind: "chord" },
      { label: "Cmaj9", notes: ["C3", "E3", "G3", "B3", "D4"], kind: "chord" },
      { label: "Dm11", notes: ["D3", "F3", "A3", "C4", "G4"], kind: "chord" },
    ], CHORD_LABELS),
  },
  bass: {
    notes: withKeys([
      { label: "D2", notes: ["D2"], kind: "note" },
      { label: "E2", notes: ["E2"], kind: "note" },
      { label: "F2", notes: ["F2"], kind: "note" },
      { label: "G2", notes: ["G2"], kind: "note" },
      { label: "A2", notes: ["A2"], kind: "note" },
      { label: "B2", notes: ["B2"], kind: "note" },
      { label: "C3", notes: ["C3"], kind: "note" },
      { label: "D3", notes: ["D3"], kind: "note" },
    ], NOTE_LABELS),
    chords: withKeys([
      { label: "D5", notes: ["D2", "A2"], kind: "chord" },
      { label: "E5", notes: ["E2", "B2"], kind: "chord" },
      { label: "F5", notes: ["F2", "C3"], kind: "chord" },
      { label: "G5", notes: ["G2", "D3"], kind: "chord" },
      { label: "A5", notes: ["A2", "E3"], kind: "chord" },
      { label: "Bdim", notes: ["B2", "F3"], kind: "chord" },
      { label: "C5", notes: ["C3", "G3"], kind: "chord" },
      { label: "Doct", notes: ["D2", "D3"], kind: "chord" },
    ], CHORD_LABELS),
  },
  drums: {
    notes: withKeys([
      { label: "Kick", kit: ["kick"], kind: "drum" },
      { label: "Snare", kit: ["snare"], kind: "drum" },
      { label: "Hat", kit: ["hat"], kind: "drum" },
      { label: "Open Hat", kit: ["openHat"], kind: "drum" },
      { label: "Low Tom", kit: ["lowTom"], kind: "drum" },
      { label: "Mid Tom", kit: ["midTom"], kind: "drum" },
      { label: "Rim", kit: ["rim"], kind: "drum" },
      { label: "Clap", kit: ["clap"], kind: "drum" },
    ], NOTE_LABELS),
    chords: withKeys([
      { label: "Kick+Hat", kit: ["kick", "hat"], kind: "drum" },
      { label: "Snare+Hat", kit: ["snare", "hat"], kind: "drum" },
      { label: "Kick+Clap", kit: ["kick", "clap"], kind: "drum" },
      { label: "Rim+Hat", kit: ["rim", "hat"], kind: "drum" },
      { label: "Low+Mid", kit: ["lowTom", "midTom"], kind: "drum" },
      { label: "Kick+Open", kit: ["kick", "openHat"], kind: "drum" },
      { label: "Snare+Clap", kit: ["snare", "clap"], kind: "drum" },
      { label: "Crash", kit: ["kick", "crash"], kind: "drum" },
    ], CHORD_LABELS),
  },
};

export function getInstrumentPads(stageId, octaveShift = 0) {
  const base = PADS_BY_STAGE[stageId] ?? PADS_BY_STAGE.keys;
  if (!octaveShift || stageId === "drums") return base;
  return {
    notes: base.notes.map((p) => transposePad(p, octaveShift)),
    chords: base.chords.map((p) => transposePad(p, octaveShift)),
  };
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

  function trigger(piece, time) {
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
    onVoiceTrigger?.(p, voiceIndex, time);
    return { piece: p, voiceIndex, choked };
  }

  function triggerMany(pieces, time) {
    const results = [];
    for (const piece of pieces) results.push(trigger(piece, time));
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
  let octave = 0;
  let octaveSeq = 0;
  const hitBoost = { guitar: 0, drums: 0, keys: 0, bass: 0 };
  const held = new Map(); // id -> { stageId, pad }

  function clampOctave(stageId, val) {
    const [lo, hi] = octaveRangeFor(stageId);
    return Math.max(lo, Math.min(hi, val));
  }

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
      pads: getInstrumentPads(stage.id, octave),
    });
  }

  function releaseAll() {
    if (held.size > 0) {
      for (const { stageId, pad } of held.values()) {
        if (stageId !== "drums") onRelease?.(stageId, pad);
      }
      held.clear();
    }
    onReleaseAll?.();
  }

  function enter(st) {
    if (!st) return false;
    if (stage && stage.id === st.id && stage.name === st.name) return true;
    if (stage) releaseAll();
    stage = st;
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

  function exit() {
    if (!stage) return false;
    releaseAll();
    stage = null;
    octave = 0;
    notify();
    return true;
  }

  function padKey(group, index) {
    return group + "-" + index;
  }

  function triggerPadDown(group, index) {
    if (!stage) return null;
    const pads = getInstrumentPads(stage.id, octave);
    const list = group === "chords" ? pads.chords : pads.notes;
    const pad = list[index];
    if (!pad) return null;
    const id = padKey(group, index);
    if (stage.id !== "drums" && held.has(id)) return null;
    if (stage.id !== "drums") held.set(id, { stageId: stage.id, pad });
    hitBoost[stage.id] = Math.min(0.55, (hitBoost[stage.id] || 0) + 0.35);
    onTrigger?.(stage.id, pad);
    return { stageId: stage.id, pad, boost: hitBoost[stage.id] };
  }

  function triggerPadUp(group, index) {
    const id = padKey(group, index);
    const entry = held.get(id);
    if (!entry) return false;
    held.delete(id);
    if (entry.stageId !== "drums") onRelease?.(entry.stageId, entry.pad);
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
    const ni = NOTE_KEYS.indexOf(code);
    if (ni >= 0) return { handled: true, hit: triggerPadDown("notes", ni) };
    const ci = CHORD_KEYS.indexOf(code);
    if (ci >= 0) return { handled: true, hit: triggerPadDown("chords", ci) };
    return { handled: true };
  }

  function handleKeyUp(code) {
    if (!stage && held.size === 0) return { handled: false };
    const ni = NOTE_KEYS.indexOf(code);
    if (ni >= 0) return { handled: true, released: triggerPadUp("notes", ni) };
    const ci = CHORD_KEYS.indexOf(code);
    if (ci >= 0) return { handled: true, released: triggerPadUp("chords", ci) };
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
    heldCount: () => held.size,
    getBoost: (id) => hitBoost[id] || 0,
  };
}
