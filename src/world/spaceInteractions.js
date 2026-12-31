// Space interactions: instruments and room interactions, all on the E action key.
export const SPACE_PLAY_INSTRUMENTS = {
  "music-store": { id: "guitar", name: "music store guitar", prompt: "play guitar" },
  hall: { id: "keys", name: "concert grand piano", prompt: "play grand piano" },
  "recording-studio": { id: "keys", name: "studio keys", prompt: "play studio keys" },
};

// Each record maps to one real Cyberphunk song with its own sleeve color & title.
export const RECORD_SHOP_VINYLS = [
  { id: "golden-hour", title: "golden hour funk", file: "/audio/demo-98.mp3", sleeve: "#e8944a", notes: ["D3", "F3", "A3", "C4", "E4"] },
  { id: "cyberphunk-sessions", title: "cyberphunk sessions", file: "/audio/demo-108.mp3", sleeve: "#5ba8a0", notes: ["E3", "G3", "B3", "D4", "F#4"] },
  { id: "midnight-groove", title: "midnight groove lp", file: "/audio/demo-120.mp3", sleeve: "#d97855", notes: ["G3", "B3", "D4", "F#4"] },
];

export function createSpaceInteractions() {
  let vinylIndex = -1;
  let carriedRecord = null;
  let playingRecord = null;
  let coffeesPoured = 0;
  let coffeePouring = false;
  let pizzaCount = 0;
  let pizzaBaking = false;
  let tacosServed = 0;
  let tacoPrepping = false;
  let gymReps = 0;
  let gymLifting = false;

  return {
    promptFor(place, opts = {}) {
      if (SPACE_PLAY_INSTRUMENTS[place]) return SPACE_PLAY_INSTRUMENTS[place].prompt;
      if (place === "record-shop") {
        if (opts.inListeningRoom) {
          if (carriedRecord) return `play ${carriedRecord.title} on turntable`;
          if (playingRecord) return `stop ${playingRecord.title}`;
          return "pick a record from the bins";
        }
        if (carriedRecord) return `swap or put back (${carriedRecord.title})`;
        return "pick up a record";
      }
      if (place === "coffee-shop") return coffeePouring ? "skip pour-over" : coffeesPoured > 0 ? "make another pour-over" : "make pour-over";
      if (place === "pizzeria") return pizzaBaking ? "skip pizza bake" : pizzaCount === 0 ? "make pizza" : "make another pizza";
      if (place === "taco-truck") return tacoPrepping ? "skip taco prep" : tacosServed > 0 ? "get more tacos" : "get tacos";
      if (place === "gym") return gymLifting ? "finish set" : "lift weights";
      if (place === "library") return "read credits";
      return null;
    },
    instrumentFor(place) {
      return SPACE_PLAY_INSTRUMENTS[place] ?? null;
    },
    interact(place, opts = {}) {
      if (place === "record-shop") {
        if (opts.inListeningRoom) {
          if (carriedRecord) {
            playingRecord = carriedRecord;
            carriedRecord = null;
            return { kind: "turntable-play", record: playingRecord, notes: playingRecord.notes };
          }
          if (playingRecord) {
            const stopped = playingRecord;
            playingRecord = null;
            return { kind: "turntable-stop", record: stopped, notes: ["D3", "A3"] };
          }
          return null;
        }
        // Crate-dig at the bins: cycle through the records, then put back on wrap
        if (carriedRecord && vinylIndex === RECORD_SHOP_VINYLS.length - 1) {
          const returned = carriedRecord;
          carriedRecord = null;
          vinylIndex = -1;
          return { kind: "vinyl-return", record: returned, notes: ["D3", "A3"] };
        }
        vinylIndex = (vinylIndex + 1) % RECORD_SHOP_VINYLS.length;
        carriedRecord = RECORD_SHOP_VINYLS[vinylIndex];
        return { kind: "vinyl", record: carriedRecord, index: vinylIndex, notes: carriedRecord.notes };
      }
      if (place === "pizzeria") {
        if (pizzaBaking) {
          pizzaBaking = false;
          pizzaCount += 1;
          return { kind: "pizza-skip", count: pizzaCount };
        }
        pizzaBaking = true;
        return { kind: "pizza-start", count: pizzaCount + 1 };
      }
      if (place === "coffee-shop") {
        if (coffeePouring) {
          coffeePouring = false;
          return { kind: "coffee-skip", count: coffeesPoured };
        }
        coffeePouring = true;
        coffeesPoured += 1;
        return { kind: "coffee", count: coffeesPoured, notes: ["A4", "C#5", "E5"] };
      }
      if (place === "taco-truck") {
        if (tacoPrepping) {
          tacoPrepping = false;
          return { kind: "taco-skip", count: tacosServed };
        }
        tacoPrepping = true;
        tacosServed += 1;
        return { kind: "taco-start", count: tacosServed, notes: ["E4", "G#4", "B4"] };
      }
      if (place === "gym") {
        if (gymLifting) {
          gymLifting = false;
          return { kind: "gym-skip", count: gymReps };
        }
        gymLifting = true;
        gymReps += 1;
        return { kind: "gym-start", count: gymReps, notes: ["D3", "A3"] };
      }
      if (place === "library") {
        return { kind: "credits-open" };
      }
      return null;
    },
    /**
     * Leaving a space or area cancels whatever was going on there (records picked or playing,
     * pour-over, pizza, tacos, a set of weights). Instruments are not touched: play mode
     * carries on wherever Dude goes. Returns { kind, cancelled: [...] } or null.
     */
    onLeavePlace(prevPlace) {
      const cancelled = [];
      if (prevPlace === "record-shop") {
        if (playingRecord) { playingRecord = null; cancelled.push("turntable"); }
        if (carriedRecord) { carriedRecord = null; vinylIndex = -1; cancelled.push("record"); }
      }
      if (prevPlace === "coffee-shop" && coffeePouring) { coffeePouring = false; cancelled.push("coffee"); }
      if (prevPlace === "pizzeria" && pizzaBaking) { pizzaBaking = false; cancelled.push("pizza"); }
      if (prevPlace === "taco-truck" && tacoPrepping) { tacoPrepping = false; cancelled.push("taco"); }
      if (prevPlace === "gym" && gymLifting) { gymLifting = false; cancelled.push("gym"); }
      if (!cancelled.length) return null;
      return { kind: cancelled.includes("turntable") ? "turntable-stop" : "activity-cancel", cancelled };
    },
    get vinylIndex() { return vinylIndex; },
    finishPizza() { if (pizzaBaking) { pizzaBaking = false; pizzaCount += 1; } return pizzaCount; },
    finishCoffee() { coffeePouring = false; return coffeesPoured; },
    finishTaco() { tacoPrepping = false; return tacosServed; },
    finishGym() { gymLifting = false; return gymReps; },
    get tacosServed() { return tacosServed; },
    get gymReps() { return gymReps; },
    get pizzaCount() { return pizzaCount; },
    get pizzaBaking() { return pizzaBaking; },
    get carriedRecord() { return carriedRecord; },
    get playingRecord() { return playingRecord; },
    get coffeesPoured() { return coffeesPoured; },
  };
}

/**
 * Everything tied to an area stops when Dude leaves it: the space's own activity and the
 * basketball (dropped back on its court). A held or selected instrument (play mode) is left
 * alone so it stays playable anywhere. Returns the list of cancelled activities.
 */
export function leaveAreaActivities({ place, interactions, basketball = null, x = 0, z = 0 }) {
  const left = interactions?.onLeavePlace(place);
  const cancelled = [...(left?.cancelled ?? [])];
  if (basketball?.leaveCourtIfAway?.(x, z)) cancelled.push("basketball");
  return cancelled;
}

/**
 * Proximity + facing + grounded gate for space interaction hints (Items 18 & 75).
 */
export const INTERACTION_ENTER_DIST = 3.2;
export const INTERACTION_EXIT_DIST = 3.9;
export const INTERACTION_MAX_DY = 1.8;

export function isNearInteractionSpot({ pos, facing = 0, spot, airborne = false, wasActive = false }) {
  if (airborne || !pos || !spot) return false;
  const sy = spot.y ?? 0;
  if (Math.abs((pos.y ?? 0) - sy) > INTERACTION_MAX_DY) return false;
  const dx = spot.x - pos.x;
  const dz = spot.z - pos.z;
  const dist = Math.hypot(dx, dz);
  const limit = wasActive ? (spot.exitRadius ?? INTERACTION_EXIT_DIST) : (spot.radius ?? INTERACTION_ENTER_DIST);
  if (dist > limit) return false;
  if (dist <= 1.25) return true;
  const fx = Math.sin(facing);
  const fz = Math.cos(facing);
  const dot = (dx * fx + dz * fz) / dist;
  return dot >= (wasActive ? -0.35 : -0.15);
}
