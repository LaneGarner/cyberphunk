import { useEffect } from "react";
import {
  CONTEXT_KEY,
  blocksBrowserDefault,
  commandFor,
  createKeyTracker,
  createPriorityChain,
  focusTrapTarget,
  heldActionFor,
  isContextPress,
  isMacPlatform,
  isMoveAction,
} from "./keys.js";
import { createTapCadence, resetTapCadence } from "./motion.js";
import { prefersGoofy } from "./view.js";

const keyTracker = createKeyTracker({ isMac: isMacPlatform(globalThis.navigator) });

// Shared player & camera input. Keyboard, touch joystick, pointer drag/pinch, and tap-to-walk write here.
// `enabled` stays false until "Launch Cyberphunk" is pressed and the intro flight has landed:
// no keyboard, pointer, wheel, pinch, stick or in-world interaction reaches the world before that.
export const input = {
  enabled: false,
  keys: keyTracker.actions, // actions held right now ("forward", "run", "ultra", ...)
  stick: { x: 0, y: 0, mag: 0 }, // touch joystick, each axis -1..1
  target: null,
  touchJumpHeld: false,
  touchFastDrop: false,          // ground point from click/tap: { x, z }
  tapCadence: createTapCadence(), // recent ground clicks/taps, for click-to-walk speed
};

/**
 * Left/right movement steering after the goofy setting: keyboard turns and strafes and
 * the touch stick's x swap when goofy is on. Camera look and menus never pass through here.
 */
export function steerX(x, goofy = prefersGoofy()) {
  return goofy && x ? -x : x;
}

// Latest figure position per frame (mutated in place, read lazily by the debug view).
export const worldState = { realm: "city", place: null, x: 0, y: 0, z: 0 };

// One-press command handlers by COMMAND_KEYS name; E context actions; the Esc chain.
const commandHandlers = new Map();
const contextActions = createPriorityChain();
const escapeChain = createPriorityChain();
let playKeyIntercept = null;
const anyKeyListeners = new Set();
export function onAnyKeyPress(fn) { anyKeyListeners.add(fn); return () => anyKeyListeners.delete(fn); }
export function setPlayKeyIntercept(fn) { playKeyIntercept = fn; }

/** Handle a COMMAND_KEYS command ("map", "ride", ...). Returns an unregister function. */
export function registerCommand(name, handler) {
  commandHandlers.set(name, handler);
  return () => {
    if (commandHandlers.get(name) === handler) commandHandlers.delete(name);
  };
}

export const registeredCommands = () => [...commandHandlers.keys(), "back"];

/**
 * E context action: { id, priority (CONTEXT_PRIORITY), available(), run() }. The highest
 * priority available one takes the press; with none, E holds zoom in.
 */
export const registerContextAction = (entry) => contextActions.register(entry);

/** Esc layer: { id, priority (ESCAPE_PRIORITY), available(), run() }. Topmost open layer closes. */
export const registerEscape = (entry) => escapeChain.register(entry);

export function runCommand(name) {
  if (name === "back") return escapeChain.run();
  const handler = commandHandlers.get(name);
  if (!handler) return false;
  handler();
  return true;
}

/** Drops every held key, the stick, the walk target and the tap rhythm. */
export function resetInput() {
  keyTracker.clear();
  input.stick.x = 0;
  input.stick.y = 0;
  input.stick.mag = 0;
  input.target = null;
  input.touchJumpHeld = false;
  input.touchFastDrop = false;
  resetTapCadence(input.tapCadence);
}

export function setInputEnabled(enabled) {
  input.enabled = enabled;
  resetInput();
}

// Expires keys whose keyup macOS may have swallowed while Meta was held.
export function pollKeys(now) {
  keyTracker.prune(now);
}

let touchJumps = 0;
export function setTouchJumpHold(held) { input.touchJumpHeld = Boolean(held); }
export function setTouchFastDrop(held) { input.touchFastDrop = Boolean(held); }
export function queueTouchJump() {
  if (input.enabled) touchJumps++;
}
export function consumeJump() {
  if (!input.enabled) {
    touchJumps = 0;
    keyTracker.consumeJump();
    return 0;
  }
  const n = keyTracker.consumeJump() + touchJumps;
  touchJumps = 0;
  return n;
}
export function consumeHop() {
  return keyTracker.consumeHop() && input.enabled;
}

export function disarmHop() {
  keyTracker.disarmHop();
}

function isEditable(el) {
  if (!el || el === window || el === document) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(el.isContentEditable);
}

/**
 * Keys inside a modal dialog (which stops them reaching the world): one-press commands
 * still work (Esc closes the topmost layer, M closes the map), and Tab stays trapped.
 */
export function handleModalKey(e, dialog) {
  const command = commandFor(e);
  if (command && runCommand(command)) {
    e.preventDefault();
    return;
  }
  const focusables = [...dialog.querySelectorAll("button:not([disabled])")];
  const next = focusTrapTarget(e, focusables, document.activeElement);
  if (next) {
    e.preventDefault();
    next.focus();
  }
}

/**
 * Keys inside a non-modal popover (the controls menu): one-press commands still work and
 * nothing reaches the world, but the page never zooms on Cmd/Ctrl with + or -.
 */
export function handlePopoverKey(e) {
  e.stopPropagation();
  const command = commandFor(e);
  if (command && runCommand(command)) {
    e.preventDefault();
    return;
  }
  if (blocksBrowserDefault(e) && !isMoveAction(heldActionFor(e))) e.preventDefault();
}

export function useKeyboard() {
  useEffect(() => {
    const down = (e) => {
      for (const fn of anyKeyListeners) fn(e);
      if (!input.enabled || isEditable(e.target)) return;
      if (playKeyIntercept && playKeyIntercept(e)) { e.preventDefault(); return; }
      const command = commandFor(e);
      if (command && runCommand(command)) {
        e.preventDefault();
        return;
      }
      keyTracker.down(e, performance.now());
      if (isContextPress(e) && contextActions.run()) keyTracker.claim(CONTEXT_KEY);
      // Walking keys, zoom keys and Cmd/Ctrl with + = -: no scrolling, history or page zoom.
      if (blocksBrowserDefault(e)) e.preventDefault();
      if (isMoveAction(heldActionFor(e))) input.target = null;
    };
    const up = (e) => keyTracker.up(e, performance.now());
    const clear = () => keyTracker.clear();
    const onVisibility = () => {
      if (document.hidden) clear();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    window.addEventListener("pointerdown", disarmHop, true);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      window.removeEventListener("pointerdown", disarmHop, true);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
}
