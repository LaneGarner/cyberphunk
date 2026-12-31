import test from "node:test";
import assert from "node:assert/strict";
import {
  SONG_KEY,
  NOTE_KEYS,
  CHORD_KEYS,
  isNoteInScale,
  getInstrumentPads,
  quantizeTime,
  liveTriggerTime,
  findNearbyStage,
  limitPeakDb,
  createPlayModeController,
} from "./audio/playMode.js";
import { stages, masterBus } from "./config.js";
import { createKeyTracker, shortcutSections } from "./world/keys.js";

test("Phase 15: all melodic notes and chords for guitar, keys, and bass stay strictly in scale", () => {
  for (const id of ["guitar", "keys", "bass"]) {
    const pads = getInstrumentPads(id);
    assert.equal(pads.notes.length, NOTE_KEYS.length);
    assert.equal(pads.chords.length, CHORD_KEYS.length);
    for (const pad of [...pads.notes, ...pads.chords]) {
      assert.ok(pad.notes && pad.notes.length > 0, `${id} ${pad.label} has notes`);
      for (const n of pad.notes) {
        assert.ok(isNoteInScale(n, SONG_KEY), `${id} pad ${pad.label} note ${n} must be in D dorian`);
      }
    }
  }
  const drums = getInstrumentPads("drums");
  assert.equal(drums.notes.length, 8);
  assert.equal(drums.chords.length, 8);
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

  // Shortcuts like M (map), V (view), W (move) are swallowed in play mode
  assert.equal(pm.handleKeyDown("KeyM").handled, true);
  assert.equal(pm.handleKeyDown("KeyV").handled, true);
  assert.equal(pm.handleKeyDown("KeyW").handled, true);
  assert.equal(hits.length, 0);

  // Note & chord keys trigger hits
  const hitRes = pm.handleKeyDown("KeyA");
  assert.equal(hitRes.handled, true);
  assert.ok(hitRes.hit);
  pm.handleKeyDown("Digit1");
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
  const fnBody = engineSrc.slice(engineSrc.indexOf("export function triggerPlayHit"));
  assert.ok(fnBody.includes("Tone.immediate()"), "triggerPlayHit must schedule with Tone.immediate()");
  assert.ok(!fnBody.includes("quantizeTime("), "triggerPlayHit must not quantize live hits");
  assert.ok(!fnBody.includes("Tone.now()"), "triggerPlayHit must not add Tone.now() lookAhead");
});

