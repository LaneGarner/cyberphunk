import { PLAY_NOTE_KEYS, PLAY_CHORD_KEYS, PLAY_EXIT_KEYS } from "../world/keys.js";
// Phase 15 — Playable stage instruments.
// Pure, testable play-mode controller, key/scale mappings, light quantization, and stage glow boost.

export const SONG_KEY = {
  root: "D",
  mode: "dorian",
  // D dorian pitch classes: D, E, F, G, A, B, C
  pitchClasses: new Set(["D", "E", "F", "G", "A", "B", "C"]),
  scaleNotes: ["D", "E", "F", "G", "A", "B", "C"],
};

export const NOTE_KEYS = PLAY_NOTE_KEYS;
export const NOTE_LABELS = ["A", "S", "D", "F", "G", "H", "J", "K"];
export const CHORD_KEYS = PLAY_CHORD_KEYS;
export const CHORD_LABELS = ["1", "2", "3", "4", "5", "6", "7", "8"];

export function pitchClassOf(noteName) {
  const m = /^([A-G][#b]?)(-?\d+)$/.exec(String(noteName || ""));
  return m ? m[1] : null;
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

const PADS_BY_STAGE = {
  guitar: {
    notes: [
      { label: "D3", key: "A", notes: ["D3"], kind: "note" },
      { label: "E3", key: "S", notes: ["E3"], kind: "note" },
      { label: "F3", key: "D", notes: ["F3"], kind: "note" },
      { label: "G3", key: "F", notes: ["G3"], kind: "note" },
      { label: "A3", key: "G", notes: ["A3"], kind: "note" },
      { label: "B3", key: "H", notes: ["B3"], kind: "note" },
      { label: "C4", key: "J", notes: ["C4"], kind: "note" },
      { label: "D4", key: "K", notes: ["D4"], kind: "note" },
    ],
    chords: [
      { label: "Dm7", key: "1", notes: ["D3", "F3", "A3", "C4"], kind: "chord" },
      { label: "Em7", key: "2", notes: ["E3", "G3", "B3", "D4"], kind: "chord" },
      { label: "Fmaj7", key: "3", notes: ["F3", "A3", "C4", "E4"], kind: "chord" },
      { label: "G7", key: "4", notes: ["G3", "B3", "D4", "F4"], kind: "chord" },
      { label: "Am7", key: "5", notes: ["A3", "C4", "E4", "G4"], kind: "chord" },
      { label: "Bm7b5", key: "6", notes: ["B3", "D4", "F4", "A4"], kind: "chord" },
      { label: "Cmaj7", key: "7", notes: ["C3", "E3", "G3", "B3"], kind: "chord" },
      { label: "Dm9", key: "8", notes: ["D3", "F3", "A3", "C4", "E4"], kind: "chord" },
    ],
  },
  keys: {
    notes: [
      { label: "D4", key: "A", notes: ["D4"], kind: "note" },
      { label: "E4", key: "S", notes: ["E4"], kind: "note" },
      { label: "F4", key: "D", notes: ["F4"], kind: "note" },
      { label: "G4", key: "F", notes: ["G4"], kind: "note" },
      { label: "A4", key: "G", notes: ["A4"], kind: "note" },
      { label: "B4", key: "H", notes: ["B4"], kind: "note" },
      { label: "C5", key: "J", notes: ["C5"], kind: "note" },
      { label: "D5", key: "K", notes: ["D5"], kind: "note" },
    ],
    chords: [
      { label: "Dm9", key: "1", notes: ["D3", "F3", "A3", "C4", "E4"], kind: "chord" },
      { label: "Em7", key: "2", notes: ["E3", "G3", "B3", "D4"], kind: "chord" },
      { label: "Fmaj7", key: "3", notes: ["F3", "A3", "C4", "E4"], kind: "chord" },
      { label: "G9", key: "4", notes: ["G3", "B3", "D4", "F4", "A4"], kind: "chord" },
      { label: "Am7", key: "5", notes: ["A3", "C4", "E4", "G4"], kind: "chord" },
      { label: "Bm7b5", key: "6", notes: ["B3", "D4", "F4", "A4"], kind: "chord" },
      { label: "Cmaj9", key: "7", notes: ["C3", "E3", "G3", "B3", "D4"], kind: "chord" },
      { label: "Dm11", key: "8", notes: ["D3", "F3", "A3", "C4", "G4"], kind: "chord" },
    ],
  },
  bass: {
    notes: [
      { label: "D2", key: "A", notes: ["D2"], kind: "note" },
      { label: "E2", key: "S", notes: ["E2"], kind: "note" },
      { label: "F2", key: "D", notes: ["F2"], kind: "note" },
      { label: "G2", key: "F", notes: ["G2"], kind: "note" },
      { label: "A2", key: "G", notes: ["A2"], kind: "note" },
      { label: "B2", key: "H", notes: ["B2"], kind: "note" },
      { label: "C3", key: "J", notes: ["C3"], kind: "note" },
      { label: "D3", key: "K", notes: ["D3"], kind: "note" },
    ],
    chords: [
      { label: "D5", key: "1", notes: ["D2", "A2"], kind: "chord" },
      { label: "E5", key: "2", notes: ["E2", "B2"], kind: "chord" },
      { label: "F5", key: "3", notes: ["F2", "C3"], kind: "chord" },
      { label: "G5", key: "4", notes: ["G2", "D3"], kind: "chord" },
      { label: "A5", key: "5", notes: ["A2", "E3"], kind: "chord" },
      { label: "Bdim", key: "6", notes: ["B2", "F3"], kind: "chord" },
      { label: "C5", key: "7", notes: ["C3", "G3"], kind: "chord" },
      { label: "Doct", key: "8", notes: ["D2", "D3"], kind: "chord" },
    ],
  },
  drums: {
    notes: [
      { label: "Kick", key: "A", kit: ["kick"], kind: "drum" },
      { label: "Snare", key: "S", kit: ["snare"], kind: "drum" },
      { label: "Hat", key: "D", kit: ["hat"], kind: "drum" },
      { label: "Open Hat", key: "F", kit: ["openHat"], kind: "drum" },
      { label: "Low Tom", key: "G", kit: ["lowTom"], kind: "drum" },
      { label: "Mid Tom", key: "H", kit: ["midTom"], kind: "drum" },
      { label: "Rim", key: "J", kit: ["rim"], kind: "drum" },
      { label: "Clap", key: "K", kit: ["clap"], kind: "drum" },
    ],
    chords: [
      { label: "Kick+Hat", key: "1", kit: ["kick", "hat"], kind: "drum" },
      { label: "Snare+Hat", key: "2", kit: ["snare", "hat"], kind: "drum" },
      { label: "Kick+Clap", key: "3", kit: ["kick", "clap"], kind: "drum" },
      { label: "Rim+Hat", key: "4", kit: ["rim", "hat"], kind: "drum" },
      { label: "Low+Mid", key: "5", kit: ["lowTom", "midTom"], kind: "drum" },
      { label: "Kick+Open", key: "6", kit: ["kick", "openHat"], kind: "drum" },
      { label: "Snare+Clap", key: "7", kit: ["snare", "clap"], kind: "drum" },
      { label: "Crash", key: "8", kit: ["kick", "crash"], kind: "drum" },
    ],
  },
};

export function getInstrumentPads(stageId) {
  return PADS_BY_STAGE[stageId] ?? PADS_BY_STAGE.keys;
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

export function createPlayModeController({ onTrigger, onRelease, onReleaseAll, onStateChange } = {}) {
  let stage = null;
  const hitBoost = { guitar: 0, drums: 0, keys: 0, bass: 0 };
  const held = new Map(); // id -> { stageId, pad }

  function notify() {
    onStateChange?.(stage ? { stageId: stage.id, stageName: stage.name, pads: getInstrumentPads(stage.id) } : null);
  }

  function enter(st) {
    if (!st) return false;
    stage = st;
    notify();
    return true;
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

  function exit() {
    if (!stage) return false;
    releaseAll();
    stage = null;
    notify();
    return true;
  }

  function padKey(group, index) {
    return group + "-" + index;
  }

  function triggerPadDown(group, index) {
    if (!stage) return null;
    const pads = getInstrumentPads(stage.id);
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
    heldCount: () => held.size,
    getBoost: (id) => hitBoost[id] || 0,
  };
}

