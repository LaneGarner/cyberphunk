// Fade through a deep color. The same fade is used with reduced motion.
export const REALM_FADE_OUT_MS = 350;
export const REALM_FADE_IN_MS = 350;

export function createRealmTransition({
  setOverlay,
  swapAudio = () => {},
  lock = () => {},
  unlock = () => {},
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  nextFrame = (fn) => requestAnimationFrame(fn),
  isCovered = () => true,
}) {
  let busy = false;
  let generation = 0;
  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimer(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };

  function start(swap) {
    if (busy) return false;
    busy = true;
    const run = ++generation;
    lock();
    setOverlay(true);
    swapAudio("out");
    let coverChecks = 0;
    const covered = () => {
      if (run !== generation) return;
      if (!isCovered() && coverChecks++ < 10) {
        later(covered, 20);
        return;
      }
      try {
        swap();
      } catch (error) {
        finish();
        throw error;
      }
      let revealed = false;
      const reveal = () => {
        if (revealed || run !== generation) return;
        revealed = true;
        setOverlay(false);
        swapAudio("in");
        later(() => finish(), REALM_FADE_IN_MS);
      };
      // Keep the cover until the destination has rendered.
      nextFrame(() => nextFrame(() => nextFrame(() => later(reveal, 50))));
      later(reveal, 1000);
    };
    later(covered, REALM_FADE_OUT_MS);
    return true;
  }

  function finish() {
    if (!busy) return;
    busy = false;
    setOverlay(false);
    unlock();
  }

  return {
    start,
    get busy() { return busy; },
    cancel() {
      generation++;
      for (const id of timers) clearTimer(id);
      timers.clear();
      if (busy) {
        swapAudio("in");
        finish();
      }
    },
  };
}
