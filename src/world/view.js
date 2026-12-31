// View preference (first / third person, saved across reloads) and the live zoom limits,
// shared between the rig inside the Canvas and the on-screen controls.

const STORAGE_KEY = "cyberphunk:view";

function loadFirstPerson() {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) === "first";
  } catch {
    return false;
  }
}

let snapshot = { firstPerson: loadFirstPerson(), canZoomIn: true, canZoomOut: true };
const listeners = new Set();

function update(patch) {
  let changed = false;
  for (const k of Object.keys(patch)) if (snapshot[k] !== patch[k]) changed = true;
  if (!changed) return;
  snapshot = { ...snapshot, ...patch };
  for (const fn of listeners) fn();
}

export const subscribeView = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const getViewSnapshot = () => snapshot;

export const prefersFirstPerson = () => snapshot.firstPerson;

export function setFirstPerson(on) {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, on ? "first" : "third");
  } catch {
    // storage may be unavailable; the choice still holds for this visit
  }
  update({ firstPerson: Boolean(on) });
}

export const toggleFirstPerson = () => setFirstPerson(!snapshot.firstPerson);

export function reportZoomLimits(canZoomIn, canZoomOut) {
  update({ canZoomIn, canZoomOut });
}
