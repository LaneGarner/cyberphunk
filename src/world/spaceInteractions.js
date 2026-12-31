// Phase 15: Space interactions (reusing existing E context key and play-mode instruments).
export const SPACE_PLAY_INSTRUMENTS = {
  "music-store": { id: "guitar", name: "Music Store Guitar", prompt: "Play guitar" },
  "music-hall": { id: "keys", name: "Concert Grand Piano", prompt: "Play grand piano" },
  "recording-studio": { id: "keys", name: "Studio Keys", prompt: "Play studio keys" },
};

export const RECORD_SHOP_VINYLS = [
  { title: "Midnight Funk LP", notes: ["D3", "F3", "A3", "C4", "E4"] },
  { title: "Golden Hour Dub", notes: ["G3", "B3", "D4", "F#4"] },
  { title: "Cyberphunk Sessions", notes: ["E3", "G3", "B3", "D4", "F#4"] },
];

export function createSpaceInteractions() {
  let vinylIndex = -1;
  let coffeesPoured = 0;
  return {
    promptFor(place) {
      if (SPACE_PLAY_INSTRUMENTS[place]) return SPACE_PLAY_INSTRUMENTS[place].prompt;
      if (place === "record-shop") return vinylIndex < 0 ? "Spin a record" : "Next record (" + RECORD_SHOP_VINYLS[vinylIndex].title + ")";
      if (place === "coffee-shop") return coffeesPoured > 0 ? "Pour another coffee" : "Pour coffee";
      return null;
    },
    instrumentFor(place) {
      return SPACE_PLAY_INSTRUMENTS[place] ?? null;
    },
    interact(place) {
      if (place === "record-shop") {
        vinylIndex = (vinylIndex + 1) % RECORD_SHOP_VINYLS.length;
        return { kind: "vinyl", record: RECORD_SHOP_VINYLS[vinylIndex], index: vinylIndex };
      }
      if (place === "coffee-shop") {
        coffeesPoured += 1;
        return { kind: "coffee", count: coffeesPoured, notes: ["A4", "C#5", "E5"] };
      }
      return null;
    },
    get vinylIndex() { return vinylIndex; },
    get coffeesPoured() { return coffeesPoured; },
  };
}
