// World, camera, turntable and music configuration.
//
// Every space has a music slot: drop a trimmed loop in its slotDir and set "file",
// e.g. file: "/stems/rooftop/my-loop.wav", with matching bpm, key and bars.
// Leave "file" as null to play the "placeholder" Tone.js synth loop (named after the
// built space whose groove it borrows) instead.

import { siteToWorld, siteBox } from "./sites.js";

export const palette = {
  sunsetAmber: "#e8944a",
  apricot: "#f0b376",
  terracotta: "#d97855",
  seafoam: "#5ba8a0",
  duskPlum: "#7a546e",
  dustyRose: "#c48a86",
  cream: "#f4e3c8",
  coral: "#e67e62",
  originTeal: "#4c8e8a",
  night: "#1a1218",
};

export const cameraConfig = {
  initialDistance: 82,
  placeDistance: 22,
  placePitch: 0.5,
  initialYaw: 0.1,
  initialPitch: 0.4,
  minDistance: 7.5,
  maxDistance: 125,
  minPitch: 0.16,
  maxPitch: 1.15,
  minHeightAbovePlayer: 1.5,
  bounds: 100,
  dragThresholdPx: 6,
};

export const playerConfig = {
  start: [0, 11.5],
  scale: 1.45,
  radius: 0.62,
  stepHeight: 0.9,
  walkSpeed: 7.5,
  runSpeed: 16,
};

export const turntable = {
  switchPosition: [15.4, -13.2],
  switchRadius: 1.15,
  rearmDistance: 1.75,
  dwellSeconds: 0.5,
  tonearmBase: [18.2, -12.6],
  tonearmLength: 13,
  needleRadiusPlaying: 11,
  needleRadiusResting: 16.2,
  playingSpin: 0.32,
  reducedMotionSpin: 0.12,
};

export const vinylPortal = {
  triggerRadius: 3.8,
  cueRadius: 14,
  dwellSeconds: 0.6,
};

export const masterBus = {
  gain: 0.44,
  compressor: { threshold: -14, ratio: 3, attack: 0.01, release: 0.18 },
  limiterDb: -1,
  meterSmoothing: 0.15,
  meterIntervalMs: 80,
  mixIntervalMs: 80,
  paramTimeConstant: 0.06,
  pauseFadeSeconds: 0.6,
  resumeFadeSeconds: 0.8,
};

// Main-area drone: the 5174 hazy analog pad at its 5174 level. The hidden vinyl world
// and the origin room keep their own quieter ambient bed (originLevel / hiddenLevel).
export const drone = {
  id: "drone",
  name: "Open-street ambient drone",
  file: null,
  volume: 0.72,
  originLevel: 0.34,
  hiddenLevel: 0.05,
};

// Four instrument stages around the record (5174 layout). Near the stages the band plays
// a quiet bed; standing on a stage fades its own instrument up (equal power, by distance
// to the stage centre) while the drone dips. Out on the record itself the drone plays
// alone, like the 5174 wide view.
export const stageBand = {
  bpm: 96,
  innerRadius: 10,
  outerRadius: 24,
  bed: 0.08,
  areaInner: 16,
  areaOuter: 30,
  droneFloor: 0.4,
  height: 0.78,
};

export const stages = [
  { id: "guitar", name: "Guitar", file: null, position: [26, 20], size: [20, 15], volume: 0.4, color: palette.sunsetAmber },
  { id: "drums", name: "Drums", file: null, position: [-26, 22], size: [20, 16], volume: 0.42, color: palette.coral },
  { id: "keys", name: "Keys", file: null, position: [-24, -24], size: [20, 15], volume: 0.38, color: palette.seafoam },
  { id: "bass", name: "Bass", file: null, position: [26, -22], size: [20, 15], volume: 0.42, color: palette.dustyRose },
];

export function getStage(id) {
  return stages.find((s) => s.id === id) ?? null;
}

export const shimmer = {
  id: "shimmer",
  volume: 0.32,
};

// Each space is designed in its own frame (`design`, the coordinates its builder uses)
// and sits inside a closed building somewhere in the city: `site` moves the design
// `anchor` to the world point `at` and turns it by `turn` quarter turns. Every building
// is behind and away from the four stages, with its doorway facing away from the
// record plaza. `entrance` is the point just outside the doorway.
const designedSpaces = [
  {
    slug: "rooftop",
    name: "Rooftop at Golden Hour",
    status: "built",
    site: { anchor: [21.3, 22], at: [-68, 20], turn: 0 },
    design: {
      center: [28, 22],
      bounds: { minX: 5.4, maxX: 37.2, minZ: 13.8, maxZ: 30.2 },
      spawn: [27, 22],
      entrance: [3.4, 22],
    },
    bpm: 98,
    groove: "sun-washed groove",
    innerRadius: 9,
    outerRadius: 17,
    volume: 0.7,
    accent: palette.sunsetAmber,
    slotDir: "public/stems/rooftop/",
    file: null,
    key: "D major",
    bars: 2,
    placeholder: "rooftop",
  },
  {
    slug: "noodle-alley",
    name: "Noodle Bar Alley",
    status: "built",
    site: { anchor: [-28, 18.5], at: [-62, -26], turn: 0 },
    design: {
      center: [-28, 18],
      bounds: { minX: -31, maxX: -25, minZ: 5, maxZ: 32 },
      spawn: [-28, 8],
      entrance: [-28, 3],
    },
    bpm: 108,
    groove: "night-market funk loop",
    innerRadius: 9,
    outerRadius: 20,
    volume: 0.7,
    accent: palette.terracotta,
    slotDir: "public/stems/noodle-alley/",
    file: null,
    key: "E minor",
    bars: 2,
    placeholder: "noodle-alley",
  },
  {
    slug: "record-shop",
    name: "Record Shop with Listening Booth",
    status: "built",
    site: { anchor: [26, -25], at: [-84, 0], turn: 3 },
    design: {
      center: [26, -24],
      bounds: { minX: 18.9, maxX: 33.1, minZ: -32.6, maxZ: -17 },
      spawn: [26, -19],
      entrance: [26, -15.4],
    },
    bpm: 120,
    groove: "late-train-pulse groove",
    innerRadius: 8,
    outerRadius: 19,
    volume: 0.7,
    accent: palette.seafoam,
    slotDir: "public/stems/record-shop/",
    file: null,
    key: "A minor",
    bars: 2,
    placeholder: "record-shop",
  },
  {
    slug: "laundromat-2am",
    name: "Laundromat at 2AM",
    status: "built",
    site: { anchor: [-57, -14], at: [52, -64], turn: 2 },
    design: {
      center: [-57, -14],
      bounds: { minX: -64, maxX: -50, minZ: -21, maxZ: -7 },
      spawn: [-57, -11],
      entrance: [-57, -5.4],
    },
    bpm: 108,
    groove: "late-night spin groove",
    innerRadius: 6.5,
    outerRadius: 13,
    volume: 0.7,
    accent: palette.seafoam,
    slotDir: "public/stems/laundromat-2am/",
    file: null,
    key: "E minor",
    bars: 2,
    placeholder: "noodle-alley",
  },
  {
    slug: "underground-club",
    name: "Underground Club",
    status: "built",
    site: { anchor: [-52, -49.5], at: [-56, -63], turn: 2 },
    design: {
      center: [-52, -50],
      bounds: { minX: -61, maxX: -43, minZ: -58, maxZ: -41 },
      spawn: [-52, -47],
      entrance: [-52, -36.6],
    },
    bpm: 120,
    groove: "subterranean pulse groove",
    innerRadius: 8,
    outerRadius: 17,
    volume: 0.7,
    accent: palette.duskPlum,
    slotDir: "public/stems/underground-club/",
    file: null,
    key: "A minor",
    bars: 2,
    placeholder: "record-shop",
  },
  {
    slug: "elevated-train-platform",
    name: "Elevated Train Platform",
    status: "built",
    site: { anchor: [52.2, 0], at: [0, -62], turn: 3 },
    design: {
      center: [56, 0],
      bounds: { minX: 38.4, maxX: 66, minZ: -18.6, maxZ: 18.6 },
      spawn: [56, -4],
      entrance: [36.6, -12.25],
    },
    bpm: 120,
    groove: "elevated transit groove",
    innerRadius: 9,
    outerRadius: 19,
    volume: 0.7,
    accent: palette.apricot,
    slotDir: "public/stems/elevated-train-platform/",
    file: null,
    key: "A minor",
    bars: 2,
    placeholder: "record-shop",
  },
  {
    slug: "rain-soaked-plaza",
    name: "Rain-Soaked Plaza",
    status: "built",
    site: { anchor: [0, -50], at: [76, -30], turn: 1 },
    design: {
      center: [0, -50],
      bounds: { minX: -14.4, maxX: 14.4, minZ: -62.4, maxZ: -37.6 },
      spawn: [0, -43],
      entrance: [0, -35.6],
    },
    bpm: 98,
    groove: "rain-mirror ambient groove",
    innerRadius: 9,
    outerRadius: 16,
    volume: 0.7,
    accent: palette.originTeal,
    slotDir: "public/stems/rain-soaked-plaza/",
    file: null,
    key: "D major",
    bars: 2,
    placeholder: "rooftop",
  },
  {
    slug: "pier-lighthouse",
    name: "Pier & Lighthouse",
    status: "built",
    site: { anchor: [-24, 50.5], at: [64, 19], turn: 3 },
    design: {
      center: [-24, 54],
      bounds: { minX: -32.6, maxX: -15.4, minZ: 33, maxZ: 68 },
      spawn: [-24, 44],
      entrance: [-24, 31],
    },
    bpm: 98,
    groove: "harbor beacon groove",
    innerRadius: 9,
    outerRadius: 15,
    volume: 0.7,
    accent: palette.sunsetAmber,
    slotDir: "public/stems/pier-lighthouse/",
    file: null,
    key: "D major",
    bars: 2,
    placeholder: "rooftop",
  },
  {
    slug: "pawn-shop",
    name: "Pawn Shop",
    status: "built",
    site: { anchor: [52, -50], at: [52, -38], turn: 2 },
    design: {
      center: [52, -50],
      bounds: { minX: 44, maxX: 60, minZ: -58, maxZ: -42 },
      spawn: [52, -45],
      entrance: [52, -40.4],
    },
    bpm: 108,
    groove: "vintage gear funk groove",
    innerRadius: 7,
    outerRadius: 12,
    volume: 0.7,
    accent: palette.terracotta,
    slotDir: "public/stems/pawn-shop/",
    file: null,
    key: "E minor",
    bars: 2,
    placeholder: "noodle-alley",
  },
];

// World-space center / bounds / spawn / entrance used by place detection, the mix and spawns.
export const spaces = designedSpaces.map((s) => {
  const { design, site } = s;
  return {
    ...s,
    center: siteToWorld(site, ...design.center),
    bounds: siteBox(site, design.bounds),
    spawn: siteToWorld(site, ...design.spawn),
    entrance: siteToWorld(site, ...design.entrance),
  };
});

export const builtSpaces = spaces.filter((s) => s.status === "built");

export function getSpace(slug) {
  return spaces.find((s) => s.slug === slug) ?? null;
}

const rooftopSite = getSpace("rooftop").site;

// Hidden realms reached from inside the city. The origin room returns you to the
// rooftop deck beside the glowing cube.
export const realms = {
  hidden: { slug: "hidden", returnTo: { place: null, spawn: [0, 5.5] } },
  origin: { slug: "origin", returnTo: { place: "rooftop", spawn: siteToWorld(rooftopSite, 31.5, 25) } },
};

// Glowing cube on the rooftop deck (design position [34.4, 27.6]), placed with the rooftop.
export const originMonument = { position: siteToWorld(rooftopSite, 34.4, 27.6), radius: 1.1, dwellSeconds: 0.6 };

// Original PR 1 hidden-world zones, each driving one of the city's space layers.
export const hiddenZones = [
  { id: "pulse", layer: "record-shop", position: [0, 1], innerRadius: 4, outerRadius: 11, color: "#d97855", volume: 0.6 },
  { id: "low", layer: "noodle-alley", position: [-11, -6], innerRadius: 4, outerRadius: 11, color: "#5ba8a0", volume: 0.6 },
  { id: "keys", layer: "rooftop", position: [11, -6], innerRadius: 4, outerRadius: 11, color: "#f0b376", volume: 0.55 },
  { id: "air", layer: "rooftop", position: [0, -17], innerRadius: 4, outerRadius: 11, color: "#c48a86", volume: 0.45 },
];
