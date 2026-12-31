// Space interactions: instruments (P key) and room interactions (E key).
export const SPACE_PLAY_INSTRUMENTS = {
  "music-store": { id: "guitar", name: "music store guitar", prompt: "play guitar" },
  "music-hall": { id: "keys", name: "concert grand piano", prompt: "play grand piano" },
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
  let pizzaCount = 0;
  let pizzaBaking = false;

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
      if (place === "coffee-shop") return coffeesPoured > 0 ? "make another pour-over" : "make pour-over";
      if (place === "pizzeria") return pizzaBaking ? "skip pizza bake" : pizzaCount === 0 ? "make pizza" : "make another pizza";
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
        coffeesPoured += 1;
        return { kind: "coffee", count: coffeesPoured, notes: ["A4", "C#5", "E5"] };
      }
      return null;
    },
    onLeavePlace(prevPlace) {
      if (prevPlace === "record-shop" && playingRecord) {
        playingRecord = null;
        return { kind: "turntable-stop" };
      }
      return null;
    },
    get vinylIndex() { return vinylIndex; },
    finishPizza() { if (pizzaBaking) { pizzaBaking = false; pizzaCount += 1; } return pizzaCount; },
    get pizzaCount() { return pizzaCount; },
    get pizzaBaking() { return pizzaBaking; },
    get carriedRecord() { return carriedRecord; },
    get playingRecord() { return playingRecord; },
    get coffeesPoured() { return coffeesPoured; },
  };
}
