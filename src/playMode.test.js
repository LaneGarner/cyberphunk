import test from "node:test";
import assert from "node:assert/strict";
import {
  SONG_KEY,
  NOTE_KEYS,
  NOTE_LABELS,
  VELOCITY,
  parseSongKey,
  chordFor,
  isNoteInScale,
  getInstrumentPads,
  quantizeTime,
  liveTriggerTime,
  findNearbyStage,
  limitPeakDb,
  createPlayModeController,
  createDrumVoicePool,
  transposeNote,
} from "./audio/playMode.js";
import { stages, masterBus } from "./config.js";
import { createKeyTracker, shortcutSections, keyLabel, PLAY_WHITE_KEYS, PLAY_BLACK_KEYS } from "./world/keys.js";

test("Round 5: play keys copy Logic Musical Typing / Ableton — chromatic from C on A, black keys on the row above", () => {
  assert.deepEqual(PLAY_WHITE_KEYS, ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote"]);
  assert.deepEqual(PLAY_BLACK_KEYS, ["KeyW", "KeyE", "KeyT", "KeyY", "KeyU", "KeyO", "KeyP"]);
  assert.equal(NOTE_KEYS.length, 18);
  assert.deepEqual(NOTE_LABELS, ["a", "w", "s", "e", "d", "f", "t", "g", "y", "h", "u", "j", "k", "o", "l", "p", ";", "'"]);
  const pads = getInstrumentPads("keys");
  assert.equal(pads.length, 18);
  const byKey = Object.fromEntries(pads.map((p) => [p.code, p.notes[0]]));
  assert.deepEqual(PLAY_WHITE_KEYS.map((c) => byKey[c]), ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5", "D5", "E5", "F5"]);
  assert.deepEqual(PLAY_BLACK_KEYS.map((c) => byKey[c]), ["C#4", "D#4", "F#4", "G#4", "A#4", "C#5", "D#5"]);
  for (const p of pads) assert.equal(p.black, PLAY_BLACK_KEYS.includes(p.code));
  for (const id of ["guitar", "bass"]) {
    const ps = getInstrumentPads(id);
    assert.equal(ps.length, 18);
    assert.ok(ps[0].notes[0].startsWith("C"), `${id} starts on C`);
  }
  // Drums: the same keys play pads like an Ableton drum rack (kick on A, snare on S).
  const drums = getInstrumentPads("drums");
  assert.equal(drums.length, 18);
  assert.deepEqual(drums[0].kit, ["kick"]);
  assert.equal(drums.find((p) => p.code === "KeyS").label, "snare");
  for (const p of drums) assert.ok(p.kit.length > 0 && p.label === p.label.toLowerCase());
});

test("Phase 15: enter and exit play mode suspends movement & shortcuts and restores without stuck keys", () => {
  const hits = [];
  const pm = createPlayModeController({ onTrigger: (id, pad) => hits.push([id, pad.label]) });
  const tracker = createKeyTracker({ isMac: true });

  // Hold W before entering play mode
  tracker.down({ code: "KeyW" }, 100);
  assert.ok(tracker.actions.has("forward"));

  // Enter play mode clears held keys so movement is suspended cleanly
  const guitar = stages.find((s) => s.id === "guitar");
  pm.enter(guitar);
  tracker.clear();
  assert.ok(pm.isActive());
  assert.equal(tracker.actions.size, 0, "no stuck movement keys when entering play mode");

  // Shortcuts like M (map), V (view; velocity in play mode), B (unused) are swallowed in play mode
  assert.equal(pm.handleKeyDown("KeyM").handled, true);
  assert.equal(pm.handleKeyDown("KeyV").handled, true);
  assert.equal(pm.handleKeyDown("KeyB").handled, true);
  assert.equal(hits.length, 0);

  // White and black note keys trigger hits
  const hitRes = pm.handleKeyDown("KeyA");
  assert.equal(hitRes.handled, true);
  assert.ok(hitRes.hit);
  pm.handleKeyDown("KeyW");
  assert.equal(hits.length, 2);

  // Esc exits cleanly
  const escRes = pm.handleKeyDown("Escape");
  assert.equal(escRes.exited, true);
  assert.equal(pm.isActive(), false);
  tracker.clear();
  assert.equal(tracker.actions.size, 0, "no stuck keys after exiting play mode");
});

test("Phase 15: stage glow brightens on hit and decays smoothly", () => {
  const pm = createPlayModeController();
  const keysStage = stages.find((s) => s.id === "keys");
  pm.enter(keysStage);
  const baseGlow = { guitar: 0.2, drums: 0.2, keys: 0.4, bass: 0.2 };
  pm.handleKeyDown("KeyD");
  const boosted = pm.applyGlowBoost(baseGlow);
  assert.ok(boosted.keys > baseGlow.keys, `keys stage glow should brighten (${boosted.keys} > ${baseGlow.keys})`);
  pm.step(1.0);
  assert.equal(pm.getBoost("keys"), 0, "boost decays back to 0");
});

test("Phase 15: overlapping hits stay bounded under the master limiter", () => {
  const peak = limitPeakDb(16, 0.35, masterBus.limiterDb);
  assert.ok(peak <= masterBus.limiterDb, `peak ${peak} dB must stay <= limiter ${masterBus.limiterDb} dB`);
  // Quantization stays within 16th-note lookahead window
  const q = quantizeTime(0.12, 104, 0.045);
  assert.ok(q >= 0.12 && q <= 0.165);
});

test("Phase 15: findNearbyStage detects stages and shortcutSections includes Play mode", () => {
  const g = stages.find((s) => s.id === "guitar");
  assert.equal(findNearbyStage(g.position[0], g.position[1], stages)?.id, "guitar");
  assert.equal(findNearbyStage(0, 0, stages), null);
  const sections = shortcutSections({ isMac: true, touch: false });
  assert.ok(sections.some((s) => s.title === "Play mode"), "Play mode section must appear in shortcutSections");
});

test("Phase 15 latency fix: live play uses immediate zero-quantize trigger (no Tone.now lookAhead)", async () => {
  const fs = await import("node:fs");
  assert.equal(liveTriggerTime(12.345), 12.345, "liveTriggerTime adds zero delay");
  const engineSrc = fs.readFileSync(new URL("./audio/engine.js", import.meta.url), "utf8");
  const fnBody = engineSrc.slice(engineSrc.indexOf("export function triggerPlayDown"));
  assert.ok(fnBody.includes("Tone.immediate()"), "triggerPlayHit must schedule with Tone.immediate()");
  assert.ok(!fnBody.includes("quantizeTime("), "triggerPlayHit must not quantize live hits");
  assert.ok(!fnBody.includes("Tone.now()"), "triggerPlayHit must not add Tone.now() lookAhead");
});


test("playable instruments: tap vs hold sustain, key repeat ignored, drums stay one-shot, release on blur/exit", () => {
  const attacks = [];
  const releases = [];
  let releaseAllCount = 0;
  const ctrl = createPlayModeController({
    onTrigger: (id, pad) => attacks.push({ id, key: pad.key }),
    onRelease: (id, pad) => releases.push({ id, key: pad.key }),
    onReleaseAll: () => { releaseAllCount++; },
  });
  // Melodic instrument (keys): attack on down, ignore key repeat, sustain until keyup
  ctrl.enter({ id: "keys", name: "Keys" });
  const d1 = ctrl.handleKeyDown("KeyA", { repeat: false });
  assert.equal(d1.handled, true);
  assert.equal(attacks.length, 1);
  assert.equal(ctrl.heldCount(), 1);
  const rep = ctrl.handleKeyDown("KeyA", { repeat: true });
  assert.equal(rep.ignored, true);
  assert.equal(attacks.length, 1, "key repeat must not re-trigger");
  // Overlapping note held while KeyA is still down (polyphonic)
  ctrl.handleKeyDown("KeyW", { repeat: false });
  assert.equal(ctrl.heldCount(), 2);
  // Quick release of KeyA -> staccato; Digit1 stays held
  ctrl.handleKeyUp("KeyA");
  assert.equal(releases.length, 1);
  assert.equal(ctrl.heldCount(), 1);
  // Blur / releaseAll clears remaining held notes cleanly
  ctrl.releaseAll();
  assert.equal(ctrl.heldCount(), 0);
  assert.equal(releases.length, 2);
  assert.ok(releaseAllCount >= 1);
  // Exiting play mode while holding a note releases it with no stuck notes
  ctrl.handleKeyDown("KeyS", { repeat: false });
  assert.equal(ctrl.heldCount(), 1);
  ctrl.exit();
  assert.equal(ctrl.heldCount(), 0);
  assert.equal(releases.length, 3);
  // Drums stay one-shot (no held note tracking, no release call)
  ctrl.enter({ id: "drums", name: "Drums" });
  const prevRel = releases.length;
  ctrl.handleKeyDown("KeyA", { repeat: false });
  assert.equal(ctrl.heldCount(), 0, "drums should remain one-shot");
  ctrl.handleKeyUp("KeyA");
  assert.equal(releases.length, prevRel);
});


test("Round 5: E is D#, Esc-only exit, Q toggles chords, Z/X octave shift, seamless instrument switch", () => {
  const attacks = [];
  const releases = [];
  let lastState = null;
  const ctrl = createPlayModeController({
    onTrigger: (id, pad) => attacks.push({ id, notes: pad.notes, kit: pad.kit, key: pad.key }),
    onRelease: (id, pad) => releases.push({ id, notes: pad.notes }),
    onStateChange: (st) => { lastState = st; },
  });
  ctrl.enter({ id: "keys", name: "Keys" });
  // E does not exit play mode; it is the D# note key
  const eRes = ctrl.handleKeyDown("KeyE", { repeat: false });
  assert.equal(eRes.handled, true);
  assert.ok(!eRes.exited, "E must not exit play mode");
  assert.deepEqual(eRes.hit.pad.notes, ["D#4"]);
  ctrl.handleKeyUp("KeyE");
  // Q toggles notes / chords and plays nothing (no zoom-out clash in play mode)
  const qRes = ctrl.handleKeyDown("KeyQ", { repeat: false });
  assert.equal(qRes.handled, true);
  assert.equal(qRes.hit, undefined);
  assert.equal(qRes.mode, "chords");
  assert.equal(lastState.mode, "chords");
  ctrl.handleKeyDown("KeyQ", { repeat: false });
  assert.equal(ctrl.getMode(), "notes");
  // F and P are note keys inside play mode
  assert.deepEqual(ctrl.handleKeyDown("KeyF").hit.pad.notes, ["F4"]);
  assert.deepEqual(ctrl.handleKeyDown("KeyP").hit.pad.notes, ["D#5"]);
  ctrl.releaseAll();
  // Digit1 is not mapped
  const d1 = ctrl.handleKeyDown("Digit1", { repeat: false });
  assert.equal(d1.handled, true);
  assert.equal(d1.hit, undefined);
  // Semicolon and quote are the top E and F
  assert.ok(ctrl.handleKeyDown("Semicolon").hit.pad.key === ";");
  assert.deepEqual(ctrl.handleKeyDown("Quote").hit.pad.notes, ["F5"]);
  // Octave shift Z / X clamps to [-2, +2] and transposes notes
  assert.equal(transposeNote("D4", 1), "D5");
  ctrl.handleKeyDown("KeyX", { repeat: false });
  assert.equal(ctrl.getOctave(), 1);
  assert.equal(lastState.octave, 1);
  ctrl.handleKeyDown("KeyX", { repeat: false });
  ctrl.handleKeyDown("KeyX", { repeat: false });
  assert.equal(ctrl.getOctave(), 2, "octave clamps at +2");
  ctrl.handleKeyDown("KeyA", { repeat: false });
  assert.equal(attacks.at(-1).notes[0], "C6");
  // Switching to another instrument mid-play releases held notes cleanly and clamps octave
  assert.ok(ctrl.heldCount() > 0);
  const relBefore = releases.length;
  ctrl.enter({ id: "drums", name: "Drums" });
  assert.equal(ctrl.heldCount(), 0, "held notes released on instrument switch");
  assert.ok(releases.length > relBefore);
  assert.equal(ctrl.getOctave(), 0, "drums clamps octave to 0");
  // Only Escape exits
  const esc = ctrl.handleKeyDown("Escape", { repeat: false });
  assert.equal(esc.exited, true);
  assert.equal(ctrl.isActive(), false);
});

test("Round 4 Phase 1: drums are fully polyphonic with simultaneous hits, rapid repeats, and hi-hat choke only", () => {
  const triggered = [];
  const stopped = [];
  const pool = createDrumVoicePool({
    voicesPerPiece: 4,
    onVoiceTrigger: (piece, voiceIndex, time) => triggered.push({ piece, voiceIndex, time }),
    onVoiceStop: (piece, voiceIndex, time) => stopped.push({ piece, voiceIndex, time }),
  });

  // Simultaneous kick + snare + openHat in the same frame
  pool.triggerMany(["kick", "snare", "openHat"], 1.0);
  assert.equal(triggered.length, 3);
  assert.equal(stopped.length, 0, "different drum pieces must not choke each other");
  assert.equal(pool.activeOpenHatCount(), 1);

  // Rapid repeated hits on snare use distinct voices without stealing
  pool.trigger("snare", 1.01);
  pool.trigger("snare", 1.02);
  const snareVoices = triggered.filter((e) => e.piece === "snare").map((e) => e.voiceIndex);
  assert.deepEqual(snareVoices, [0, 1, 2]);
  assert.equal(stopped.length, 0, "snare must not choke openHat");

  // Closed hi-hat chokes open hi-hat and nothing else
  const hatRes = pool.trigger("hat", 1.05);
  assert.equal(hatRes.choked.length, 1);
  assert.equal(hatRes.choked[0].piece, "openHat");
  assert.equal(stopped.length, 1);
  assert.equal(pool.activeOpenHatCount(), 0);
});

test("Round 5: C / V lower and raise velocity in Ableton steps, clamped to 1..127", () => {
  const vels = [];
  const ctrl = createPlayModeController({ onTrigger: (id, pad) => vels.push(pad.velocity) });
  ctrl.enter({ id: "keys", name: "Keys" });
  assert.equal(ctrl.getVelocity(), VELOCITY.initial);
  ctrl.handleKeyDown("KeyV");
  assert.equal(ctrl.getVelocity(), 120);
  ctrl.handleKeyDown("KeyV");
  ctrl.handleKeyDown("KeyV");
  assert.equal(ctrl.getVelocity(), 127, "clamps at 127");
  ctrl.handleKeyDown("KeyA");
  assert.equal(vels.at(-1), 1);
  for (let i = 0; i < 10; i++) ctrl.handleKeyDown("KeyC");
  assert.equal(ctrl.getVelocity(), 1, "clamps at 1");
  ctrl.handleKeyUp("KeyA");
  ctrl.handleKeyDown("KeyA");
  assert.ok(vels.at(-1) < 0.02, "quiet hits after lowering velocity");
});

test("Round 5: Tab holds sustain — released keys ring until Tab comes up, like Logic Musical Typing", () => {
  const releases = [];
  const attacks = [];
  const ctrl = createPlayModeController({
    onTrigger: (id, pad) => attacks.push(pad.notes[0]),
    onRelease: (id, pad) => releases.push(pad.notes[0]),
  });
  ctrl.enter({ id: "keys", name: "Keys" });
  assert.equal(ctrl.handleKeyDown("Tab").sustain, true);
  ctrl.handleKeyDown("KeyA");
  ctrl.handleKeyDown("KeyD");
  ctrl.handleKeyUp("KeyA");
  ctrl.handleKeyUp("KeyD");
  assert.deepEqual(releases, [], "notes keep ringing while sustain is held");
  assert.equal(ctrl.sustainedCount(), 2);
  // Re-striking a sustained key retriggers it cleanly
  ctrl.handleKeyDown("KeyA");
  assert.deepEqual(releases, ["C4"]);
  assert.equal(attacks.filter((n) => n === "C4").length, 2);
  ctrl.handleKeyUp("Tab");
  assert.deepEqual(releases.sort(), ["C4", "E4"], "dampers release the sustained note on Tab up; held A keeps sounding");
  assert.equal(ctrl.heldCount(), 1);
  ctrl.handleKeyUp("KeyA");
  assert.equal(releases.length, 3, "without sustain, keyup releases at once");
  // Exit releases everything, including sustained notes
  ctrl.handleKeyDown("Tab");
  ctrl.handleKeyDown("KeyS");
  ctrl.handleKeyUp("KeyS");
  ctrl.exit();
  assert.equal(ctrl.sustainedCount(), 0);
  assert.equal(ctrl.isSustained(), false);
});

test("Round 5: chords mode builds a chord on the pressed note that fits the song key; major triads with no key", () => {
  const dMajor = parseSongKey("D major");
  assert.deepEqual(chordFor(62, dMajor), ["D4", "F#4", "A4"], "I in D major");
  assert.deepEqual(chordFor(64, dMajor), ["E4", "G4", "B4"], "ii is minor");
  assert.deepEqual(chordFor(71, dMajor), ["B4", "D5", "F#5"], "vi is minor");
  assert.deepEqual(chordFor(61, dMajor), ["C#4", "E4", "G4"], "vii is diminished");
  assert.deepEqual(chordFor(60, dMajor), ["C4", "E4", "G4"], "out-of-key root falls back to major");
  assert.deepEqual(chordFor(64, null), ["E4", "G#4", "B4"], "no key: major triad");
  const fMinor = parseSongKey("F minor");
  assert.deepEqual(chordFor(65, fMinor), ["F4", "G#4", "C5"], "i in F minor");

  const attacks = [];
  const ctrl = createPlayModeController({ onTrigger: (id, pad) => attacks.push(pad.notes) });
  ctrl.enter({ id: "keys", name: "studio keys", songKey: "E minor" });
  ctrl.handleKeyDown("KeyQ");
  ctrl.handleKeyDown("KeyD");
  assert.deepEqual(attacks.at(-1), ["E4", "G4", "B4"], "E minor tonic chord");
  for (const n of attacks.at(-1)) assert.ok(isNoteInScale(n, parseSongKey("E minor")));
  ctrl.exit();
  ctrl.enter({ id: "keys", name: "mystery keys", songKey: null });
  ctrl.handleKeyDown("KeyQ");
  ctrl.handleKeyDown("KeyD");
  assert.deepEqual(attacks.at(-1), ["E4", "G#4", "B4"], "unknown key: major triad");
  // Stages default to the band key (D dorian): every chord on a scale note stays in scale.
  for (const p of getInstrumentPads("keys", 0, { mode: "chords", songKey: SONG_KEY })) {
    if (isNoteInScale(p.notes[0], SONG_KEY)) for (const n of p.notes) assert.ok(isNoteInScale(n, SONG_KEY), `${p.label} ${n}`);
  }
});

test("Round 5: play-mode label state reports notes / chords and every play key is in the shortcuts view", () => {
  let st = null;
  const ctrl = createPlayModeController({ onStateChange: (s) => { st = s; } });
  ctrl.enter({ id: "guitar", name: "guitar" });
  assert.equal(st.mode, "notes");
  ctrl.toggleMode();
  assert.equal(st.mode, "chords");
  assert.equal(st.pads.length, 18);
  for (const isMac of [true, false]) {
    const play = shortcutSections({ isMac }).find((s) => s.title === "Play mode");
    const shown = new Set(play.rows.flatMap((r) => r.ways.flatMap((w) => w.keys.map((k) => k.text))));
    for (const code of [...NOTE_KEYS, "KeyZ", "KeyX", "KeyC", "KeyV", "Tab", "KeyQ", "KeyE", "Escape"]) {
      assert.ok(shown.has(keyLabel(code, isMac).text), `${code} missing from play mode shortcuts`);
    }
    assert.ok(play.rows.some((r) => /chords/i.test(r.label)));
    assert.ok(play.rows.some((r) => /sustain/i.test(r.label)));
    assert.ok(play.rows.some((r) => /velocity/i.test(r.label)));
  }
});
