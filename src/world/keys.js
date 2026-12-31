// The one keymap. The key tracker, the global key handler and the Keyboard shortcuts
// list all read these tables, so the list in the menu can't drift from the code.
//
// Pure keyboard state for the walk rig: held keys -> actions, three walk speeds,
// and the Command-tap hop. macOS swallows keyup for other keys while Meta is held, so
// keys seen under Meta are leased: they stay held while key repeats keep arriving.

// Held keys -> rig actions.
export const MOVE_KEYS = {
  forward: ["KeyW", "ArrowUp"],
  left: ["KeyA", "ArrowLeft"],
  back: ["KeyS", "ArrowDown"],
  right: ["KeyD", "ArrowRight"],
};

// E is the one action key: a registered context action (shoot, ride, play an instrument,
// interact with a space) takes the press; with none available it falls back to holding zoom in.
export const CONTEXT_KEY = "KeyE";
export const JUMP_KEY = "Space";
export const FAST_DROP_KEY = "KeyC";

export const HELD_KEYS = {
  ...MOVE_KEYS,
  run: ["ShiftLeft", "ShiftRight"],
  jumpHold: [JUMP_KEY],
  fastDrop: [FAST_DROP_KEY],
  zoomIn: ["Equal", "NumpadAdd", CONTEXT_KEY],
  zoomOut: ["Minus", "NumpadSubtract", "KeyQ"],
};

export const KEY_ACTIONS = Object.fromEntries(Object.entries(HELD_KEYS).flatMap(([action, codes]) => codes.map((c) => [c, action])));

// One-press commands, matched by physical code or by produced character.
export const COMMAND_KEYS = {
  toggleView: { codes: ["KeyV"] },
  map: { codes: ["KeyM"] },
  menu: { codes: ["Backquote"] },
  shortcuts: { keys: ["?"] },
  back: { keys: ["Escape"] },
};

// Esc, strictly in this order: leave play mode, then close an open menu, dialog or map,
// then step out of a space back onto the street at its entrance.
export const ESCAPE_PRIORITY = { play: 40, map: 30, menu: 30, dialog: 30, space: 10 };

// E context actions, highest priority first. Zoom in is the fallback when none applies.
export const CONTEXT_PRIORITY = { shoot: 40, ride: 30, play: 20 };

// Play mode copies Logic Musical Typing / Ableton computer MIDI keyboard: the home row is the
// white keys from C, the row above holds the black keys. Listed in chromatic order from C.
export const PLAY_WHITE_KEYS = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote"];
export const PLAY_BLACK_KEYS = ["KeyW", "KeyE", "KeyT", "KeyY", "KeyU", "KeyO", "KeyP"];
export const PLAY_NOTE_KEYS = [
  "KeyA", "KeyW", "KeyS", "KeyE", "KeyD", "KeyF", "KeyT", "KeyG", "KeyY", "KeyH", "KeyU", "KeyJ",
  "KeyK", "KeyO", "KeyL", "KeyP", "Semicolon", "Quote",
];
export const PLAY_OCTAVE_DOWN_KEY = "KeyZ";
export const PLAY_OCTAVE_UP_KEY = "KeyX";
export const PLAY_VELOCITY_DOWN_KEY = "KeyC";
export const PLAY_VELOCITY_UP_KEY = "KeyV";
export const PLAY_SUSTAIN_KEY = "Tab";
export const PLAY_CHORDS_TOGGLE_KEY = "KeyQ";
export const PLAY_EXIT_KEYS = ["Escape"];

const MOVE_CODES = new Set(Object.values(MOVE_KEYS).flat());

// Defaults until the user's own key repeat timing has been observed.
export const META_LEASE_MS = 1200;
export const META_REPEAT_LEASE_MS = 220;
export const HOP_TAP_MAX_MS = 500;

const isShift = (c) => c === "ShiftLeft" || c === "ShiftRight";
const isMeta = (c) => c === "MetaLeft" || c === "MetaRight" || c === "OSLeft" || c === "OSRight";
const isCtrl = (c) => c === "ControlLeft" || c === "ControlRight";
const isAlt = (c) => c === "AltLeft" || c === "AltRight";
const isModifier = (c) => isShift(c) || isMeta(c) || isCtrl(c) || isAlt(c) || c === "CapsLock" || c === "Fn" || c === "FnLock";
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function isMacPlatform(nav) {
  const p = nav?.userAgentData?.platform || nav?.platform || nav?.userAgent || "";
  return /mac|iphone|ipad|ipod/i.test(p);
}

// Hop and the ultra modifier: Command on Mac, Ctrl elsewhere.
export const commandKeyCode = (isMac) => (isMac ? "MetaLeft" : "ControlLeft");

/** Name of the one-press command for this keydown, or null. Modifier shortcuts never match. */
export function commandFor(e) {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return null;
  for (const [name, def] of Object.entries(COMMAND_KEYS)) {
    if (def.codes?.includes(e.code) || def.keys?.includes(e.key)) return name;
  }
  return null;
}

const MOVE_ACTIONS = new Set(Object.keys(MOVE_KEYS));

/** Held action for this keydown's physical key ("forward", "zoomIn", ...), or null. */
export const heldActionFor = (e) => KEY_ACTIONS[e.code] ?? null;

// Characters the browser treats as page zoom under Cmd / Ctrl, on any keyboard layout.
export const PAGE_ZOOM_KEYS = ["+", "=", "-", "_"];

/**
 * True when the world owns this keydown and the browser must not act on it: walking keys
 * (no scrolling, no Cmd+arrow history) and every zoom key, including Cmd/Ctrl with +, = or -,
 * so the page itself never zooms. The rig ignores zoom keys in first person.
 */
export function blocksBrowserDefault(e) {
  if (heldActionFor(e) || e.code === JUMP_KEY) return true;
  return (e.metaKey || e.ctrlKey) && !e.altKey && PAGE_ZOOM_KEYS.includes(e.key);
}

export const isMoveAction = (action) => MOVE_ACTIONS.has(action);

/** A fresh, unmodified press of the context key (E). */
export const isContextPress = (e) => e.code === CONTEXT_KEY && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey;

/**
 * Standard modal focus trap: for a Tab keydown, the element focus should wrap to (or null
 * to let the browser move focus normally). Not a Tab press -> undefined.
 */
export function focusTrapTarget(e, focusables, active) {
  if (e.key !== "Tab") return undefined;
  if (!focusables.length) return null;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && active === first) return last;
  if (!e.shiftKey && active === last) return first;
  return null;
}

/**
 * Prioritised handlers: register({ id, priority, available, run }) -> unregister.
 * run() calls the highest-priority available handler and reports whether one ran.
 * Used for E context actions and the Esc chain.
 */
export function createPriorityChain() {
  const entries = new Set();
  const top = () => {
    let best = null;
    for (const e of entries) {
      if (e.available && !e.available()) continue;
      if (!best || e.priority > best.priority) best = e;
    }
    return best;
  };
  return {
    register(entry) {
      const e = { priority: 0, ...entry };
      entries.add(e);
      return () => entries.delete(e);
    },
    active: () => top()?.id ?? null,
    run() {
      const e = top();
      if (!e) return false;
      e.run();
      return true;
    },
    clear: () => entries.clear(),
  };
}

/**
 * Leases under Meta: macOS only auto-repeats the most recently pressed key, and its first
 * repeat can come up to ~1.8 s after the press. So every key held under Meta shares one
 * lease that any repeat (or new press) renews; diagonals hold as long as the newest key
 * repeats. When the keys go quiet, or Meta comes up, everything leased expires shortly
 * after, so nothing can stay stuck. Lease lengths follow the observed repeat timing.
 */
export function createKeyTracker({ isMac = false } = {}) {
  const held = new Map(); // code -> expiry time (Infinity = until keyup)
  const actions = new Set();
  const isCommand = isMac ? isMeta : isCtrl;
  const presses = new Map(); // code -> { at, last } for learning the repeat timing
  const timing = { delay: null, interval: null };
  const claimed = new Set(); // keys whose press a context action took; no held action until keyup
  let hop = null;
  let hopQueued = false;
  let jumpQueued = 0;

  const initialLease = () => (timing.delay ? clamp(timing.delay * 1.2 + 150, 400, 2400) : META_LEASE_MS);
  const repeatLease = () => (timing.interval ? clamp(timing.interval * 2.5 + 60, 150, 1500) : META_REPEAT_LEASE_MS);

  const anyHeld = (pred) => {
    for (const c of held.keys()) if (pred(c)) return true;
    return false;
  };
  const dropAll = (pred) => {
    for (const c of [...held.keys()]) if (pred(c)) held.delete(c);
  };
  const renewLeased = (until) => {
    for (const [c, exp] of held) if (Number.isFinite(exp) && exp < until) held.set(c, until);
  };

  function recompute() {
    actions.clear();
    for (const c of held.keys()) {
      if (claimed.has(c)) continue;
      const a = KEY_ACTIONS[c];
      if (a) actions.add(a);
    }
    if (actions.has("run") && anyHeld(isCommand)) actions.add("ultra");
  }

  function learn(code, repeat, now) {
    if (!repeat) {
      presses.set(code, { at: now, last: null });
      return;
    }
    const p = presses.get(code);
    if (!p) return;
    if (p.last === null) {
      const d = now - p.at;
      if (d >= 150 && d <= 2500) timing.delay = d;
    } else {
      const d = now - p.last;
      if (d >= 15 && d <= 1500) timing.interval = timing.interval ? timing.interval * 0.7 + d * 0.3 : d;
    }
    p.last = now;
  }

  // Keys already down when Meta goes down may lose their keyup from now on.
  function pressMeta(code, now) {
    const until = now + initialLease();
    for (const [c, exp] of held) if (!isModifier(c)) held.set(c, Math.min(exp, until));
    held.set(code, Infinity);
  }

  function releaseMeta(now) {
    dropAll(isMeta);
    const until = now + repeatLease();
    for (const [c, exp] of held) if (!isModifier(c) && exp > until) held.set(c, until);
  }

  // Event modifier flags are the source of truth for modifiers (left and right sides).
  function syncModifiers(e, now, isDown, code) {
    if (!e.shiftKey) dropAll(isShift);
    else if (isDown && !isShift(code) && !anyHeld(isShift)) held.set("ShiftLeft", Infinity);
    if (!e.metaKey) {
      if (anyHeld(isMeta)) releaseMeta(now);
    } else if (isDown && !isMeta(code) && !anyHeld(isMeta)) pressMeta("MetaLeft", now);
    if (!e.ctrlKey) dropAll(isCtrl);
    else if (isDown && !isCtrl(code) && !anyHeld(isCtrl)) held.set("ControlLeft", Infinity);
    if (!e.altKey) dropAll(isAlt);
  }

  function prune(now) {
    let changed = false;
    for (const [c, exp] of held) {
      if (exp <= now) {
        held.delete(c);
        changed = true;
      }
    }
    if (changed) recompute();
    return changed;
  }

  function holdKey(code, repeat, now) {
    if (!anyHeld(isMeta)) {
      // Without Meta the keyup will arrive, so the key is held until then.
      held.set(code, Infinity);
      return;
    }
    if (repeat) {
      const until = now + repeatLease();
      held.set(code, Math.max(held.get(code) ?? 0, until));
      renewLeased(until);
    } else {
      // The new key takes over repeating after the initial delay; keep the others with it.
      const until = now + initialLease();
      held.set(code, until);
      renewLeased(until);
    }
  }

  function down(e, now) {
    prune(now);
    const code = e.code;
    if (!code) return;
    if (code === JUMP_KEY && !e.repeat) { jumpQueued++; }
    // Auto-repeats of keys already held are not new presses, so they never cancel a hop.
    if (!isCommand(code) && !e.repeat) hop = null;
    syncModifiers(e, now, true, code);
    if (isCommand(code) && !e.repeat) {
      // Walking keys may already be down (hop while walking); anything else, or Shift, cancels.
      const others = anyHeld((c) => !isCommand(c) && !MOVE_CODES.has(c));
      const otherFlags = e.shiftKey || e.altKey || (isMac ? e.ctrlKey : e.metaKey);
      hop = others || otherFlags ? null : { at: now };
    }
    if (isMeta(code)) pressMeta(code, now);
    else if (isModifier(code)) held.set(code, Infinity);
    else {
      learn(code, e.repeat, now);
      holdKey(code, e.repeat, now);
    }
    recompute();
  }

  function up(e, now) {
    prune(now);
    const code = e.code;
    const tapped = Boolean(hop) && isCommand(code) && now - hop.at <= HOP_TAP_MAX_MS;
    held.delete(code);
    presses.delete(code);
    claimed.delete(code);
    if (isMeta(code) && !e.metaKey) releaseMeta(now);
    syncModifiers(e, now, false, code);
    if (isCommand(code)) {
      if (tapped) hopQueued = true;
      hop = null;
    }
    recompute();
  }

  return {
    actions,
    down,
    up,
    prune,
    timing,
    has: (code) => held.has(code),
    /** A context action took this key's press: it maps to no held action until released. */
    claim(code) {
      claimed.add(code);
      recompute();
    },
    disarmHop() {
      hop = null;
    },
    consumeHop() {
      const q = hopQueued;
      hopQueued = false;
      return q;
    },
    consumeJump() {
      const n = jumpQueued;
      jumpQueued = 0;
      return n;
    },
    clear() {
      held.clear();
      presses.clear();
      claimed.clear();
      actions.clear();
      hop = null;
      hopQueued = false;
      jumpQueued = 0;
    },
  };
}

// ---------- Keyboard shortcuts list (menu) ----------

const KEY_NAMES = {
  ArrowUp: ["↑", "Up arrow"],
  ArrowDown: ["↓", "Down arrow"],
  ArrowLeft: ["←", "Left arrow"],
  ArrowRight: ["→", "Right arrow"],
  Equal: ["+ / =", "Plus or equals"],
  Minus: ["−", "Minus"],
  NumpadAdd: ["Num +", "Numpad plus"],
  NumpadSubtract: ["Num −", "Numpad minus"],
  Escape: ["Esc", "Escape"],
  Backquote: ["`", "Backtick"],
  Space: ["Space", "Spacebar"],
  Semicolon: [";", "Semicolon"],
  Quote: ["'", "Apostrophe"],
  Tab: ["Tab", "Tab"],
};

/** Visible label and spoken name for a key code or character, with Mac or PC names. */
export function keyLabel(codeOrKey, isMac) {
  if (isShift(codeOrKey)) return isMac ? { text: "⇧ Shift", spoken: "Shift" } : { text: "Shift", spoken: "Shift" };
  if (isMeta(codeOrKey)) return { text: "⌘ Cmd", spoken: "Command" };
  if (isCtrl(codeOrKey)) return isMac ? { text: "⌃ Control", spoken: "Control" } : { text: "Ctrl", spoken: "Control" };
  const named = KEY_NAMES[codeOrKey];
  if (named) return { text: named[0], spoken: named[1] };
  if (codeOrKey === "?") return { text: "?", spoken: "Question mark" };
  const letter = /^Key([A-Z])$/.exec(codeOrKey);
  if (letter) return { text: letter[1], spoken: letter[1] };
  return { text: codeOrKey, spoken: codeOrKey };
}

const unique = (labels) => labels.filter((l, i) => labels.findIndex((o) => o.text === l.text) === i);
const pick = (codes, pred) => codes.filter(pred);

/**
 * Sections for the Keyboard shortcuts view. Each row: { label, ways: [{ keys, join }] },
 * where `join` is "+" for a chord and " " for a set of keys. Built from the tables above;
 * `commands` lists the one-press commands the app has handlers for.
 */
export function shortcutSections({ isMac = false, touch = false, commands = Object.keys(COMMAND_KEYS) } = {}) {
  const L = (c) => keyLabel(c, isMac);
  const moveOrder = ["forward", "left", "back", "right"];
  const letters = moveOrder.map((a) => pick(MOVE_KEYS[a], (c) => c.startsWith("Key"))[0]).map(L);
  const arrows = moveOrder.map((a) => pick(MOVE_KEYS[a], (c) => c.startsWith("Arrow"))[0]).map(L);
  const run = unique(HELD_KEYS.run.map(L));
  const cmd = L(commandKeyCode(isMac));
  const chordsOf = (codes) => unique(codes.map(L)).map((k) => ({ keys: [k], join: "+" }));
  const commandWays = (name) => {
    const def = COMMAND_KEYS[name];
    return [...(def.codes ?? []), ...(def.keys ?? [])].map((c) => ({ keys: [L(c)], join: "+" }));
  };

  const keyboard = [
    { label: "Walk", ways: [{ keys: letters, join: " " }, { keys: arrows, join: " " }] },
    { label: "Swivel launch stars", ways: [{ keys: arrows, join: " " }] },
    { label: "Run (hold while walking)", ways: run.map((k) => ({ keys: [k], join: "+" })) },
    { label: "Ultra speed (hold while walking)", ways: [{ keys: [cmd, run[0]], join: "+" }] },
    { label: "Jump and fly (tap faster to climb; after 7 taps, hold to cruise-fly)", ways: [{ keys: [L(JUMP_KEY)], join: "+" }] },
    { label: "Drop faster while airborne (hold)", ways: [{ keys: [L(FAST_DROP_KEY)], join: "+" }] },
    { label: "Hop while riding the e-bike or scooter", ways: [{ keys: [L(JUMP_KEY)], join: "+" }] },
    { label: "Zoom in (third person)", ways: [...chordsOf(HELD_KEYS.zoomIn), { keys: [cmd, L(HELD_KEYS.zoomIn[0])], join: "+" }] },
    { label: "Zoom out (third person)", ways: [...chordsOf(HELD_KEYS.zoomOut), { keys: [cmd, L(HELD_KEYS.zoomOut[0])], join: "+" }] },
    { label: "Action: ride, play an instrument, interact or shoot (otherwise zoom in)", ways: [{ keys: [L(CONTEXT_KEY)], join: "+" }] },
  ];
  const commandRows = {
    toggleView: "First-person view on or off",
    map: "Open or close the city map",
    menu: "Open or close the menu",
    shortcuts: "Show keyboard shortcuts",
    back: "Leave play mode, then close a menu, dialog or map, then return to the street from a space",
  };
  for (const name of Object.keys(COMMAND_KEYS)) {
    if (commands.includes(name)) keyboard.push({ label: commandRows[name] ?? name, ways: commandWays(name) });
  }

  // Mouse and touch gestures, shown as words rather than keycaps.
  const word = (text) => ({ text, spoken: text, gesture: true });
  const pointer = [
    { label: "Orbit the camera (look around in first person)", ways: [{ keys: [word("Drag")], join: "+" }] },
    { label: "Walk to a spot", ways: [{ keys: [word("Click the ground")], join: "+" }] },
    { label: "Jog, then ultra speed (click faster)", ways: [{ keys: [word("Click the ground repeatedly")], join: "+" }] },
    { label: "Jog or ultra speed to a spot", ways: [{ keys: [run[0], word("Click")], join: "+" }, { keys: [cmd, run[0], word("Click")], join: "+" }] },
    { label: "Zoom (third person)", ways: [{ keys: [word("Scroll")], join: "+" }, { keys: [word("Pinch")], join: "+" }] },
    { label: "Zoom one step, or hold to keep zooming", ways: [{ keys: [word("Zoom in / Zoom out buttons")], join: "+" }] },
  ];

  const playMode = [
    { label: "Enter play mode at an instrument", ways: [{ keys: [L(CONTEXT_KEY)], join: "+" }] },
    { label: "White keys, C up to F (drum pads on drums)", ways: [{ keys: PLAY_WHITE_KEYS.map(L), join: " " }] },
    { label: "Black keys (drum pads on drums)", ways: [{ keys: PLAY_BLACK_KEYS.map(L), join: " " }] },
    { label: "Octave down / up", ways: [{ keys: [L(PLAY_OCTAVE_DOWN_KEY), L(PLAY_OCTAVE_UP_KEY)], join: " " }] },
    { label: "Velocity down / up", ways: [{ keys: [L(PLAY_VELOCITY_DOWN_KEY), L(PLAY_VELOCITY_UP_KEY)], join: " " }] },
    { label: "Sustain (hold)", ways: [{ keys: [L(PLAY_SUSTAIN_KEY)], join: "+" }] },
    { label: "Notes or chords mode", ways: [{ keys: [L(PLAY_CHORDS_TOGGLE_KEY)], join: "+" }] },
    { label: "Leave play mode", ways: [{ keys: [L("Escape")], join: "+" }] },
  ];
  const sections = [
    { title: "Keyboard", rows: keyboard },
    { title: "Play mode", rows: playMode },
    { title: "Mouse and trackpad", rows: pointer },
  ];
  if (touch) {
    sections.push({
      title: "Touch",
      rows: [
        { label: "Walk (push farther to run; in first person, toward where you look)", ways: [{ keys: [word("Stick, bottom left")], join: "+" }] },
        { label: "Orbit the camera (look around in first person)", ways: [{ keys: [word("One-finger drag")], join: "+" }] },
        { label: "Jump and fly (tap figure; after 7 taps, hold to cruise-fly)", ways: [{ keys: [word("Tap figure")], join: "+" }] },
        { label: "Drop faster while airborne", ways: [{ keys: [word("Press and hold figure")], join: "+" }] },
        { label: "Zoom (third person)", ways: [{ keys: [word("Pinch")], join: "+" }, { keys: [word("Zoom buttons, bottom right")], join: "+" }] },
        { label: "Walk to a spot", ways: [{ keys: [word("Tap the ground")], join: "+" }] },
        { label: "Jog, then ultra speed (tap faster)", ways: [{ keys: [word("Tap the ground repeatedly")], join: "+" }] },
      ],
    });
  }
  return sections;
}
