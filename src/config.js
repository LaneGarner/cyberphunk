// World, camera, turntable and music configuration.
//
// Every space has a music slot: drop a trimmed loop in its slotDir and set "file",
// e.g. file: "/stems/rooftop/my-loop.wav", with matching bpm, key and bars.
// Leave "file" as null to play the "placeholder" Tone.js synth loop (named after the
// built space whose groove it borrows) instead.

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
  initialYaw: 0.1,
  initialPitch: 0.4,
  minDistance: 7.5,
  maxDistance: 125,
  minPitch: 0.16,
  maxPitch: 1.15,
  minHeightAbovePlayer: 1.5,
  bounds: 88,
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
  switchPosition: [15.8, -14.8],
  switchRadius: 1.15,
  rearmDistance: 1.75,
  dwellSeconds: 0.5,
  tonearmBase: [18.6, -14.2],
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
  gain: 0.5,
  compressor: { threshold: -14, ratio: 3, attack: 0.01, release: 0.18 },
  limiterDb: -1,
  meterSmoothing: 0.15,
  meterIntervalMs: 80,
  mixIntervalMs: 80,
  paramTimeConstant: 0.06,
  pauseFadeSeconds: 0.6,
  resumeFadeSeconds: 0.8,
};

export const drone = {
  id: "drone",
  name: "Open-street ambient drone",
  file: null,
  volume: 0.62,
  originLevel: 0.34,
  hiddenLevel: 0.05,
};

export const shimmer = {
  id: "shimmer",
  volume: 0.32,
};

export const spaces = [
  {
    slug: "rooftop",
    name: "Rooftop at Golden Hour",
    status: "built",
    center: [28, 22],
    bounds: { minX: 6, maxX: 36.5, minZ: 14.5, maxZ: 29.5 },
    spawn: [27, 22],
    bpm: 98,
    groove: "sun-washed groove",
    innerRadius: 9,
    outerRadius: 20,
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
    center: [-28, 18],
    bounds: { minX: -31, maxX: -25, minZ: 5, maxZ: 32 },
    spawn: [-28, 8],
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
    center: [26, -24],
    bounds: { minX: 18.5, maxX: 33.5, minZ: -33, maxZ: -15 },
    spawn: [26, -19],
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
    center: [-57, -14],
    bounds: { minX: -64, maxX: -50, minZ: -21, maxZ: -7 },
    spawn: [-57, -11],
    bpm: 108,
    groove: "late-night spin groove",
    innerRadius: 7.5,
    outerRadius: 16,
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
    center: [-52, -50],
    bounds: { minX: -61, maxX: -43, minZ: -58, maxZ: -41 },
    spawn: [-52, -47],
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
    center: [56, 0],
    bounds: { minX: 40, maxX: 64, minZ: -17, maxZ: 17 },
    spawn: [56, -4],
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
    center: [0, -50],
    bounds: { minX: -14, maxX: 14, minZ: -62, maxZ: -38 },
    spawn: [0, -43],
    bpm: 98,
    groove: "rain-mirror ambient groove",
    innerRadius: 9,
    outerRadius: 19,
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
    center: [-24, 54],
    bounds: { minX: -31, maxX: -17, minZ: 36, maxZ: 68 },
    spawn: [-24, 44],
    spawnYaw: Math.PI,
    bpm: 98,
    groove: "harbor beacon groove",
    innerRadius: 9,
    outerRadius: 20,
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
    center: [52, -50],
    bounds: { minX: 44, maxX: 60, minZ: -58, maxZ: -42 },
    spawn: [52, -45],
    bpm: 108,
    groove: "vintage gear funk groove",
    innerRadius: 8,
    outerRadius: 17,
    volume: 0.7,
    accent: palette.terracotta,
    slotDir: "public/stems/pawn-shop/",
    file: null,
    key: "E minor",
    bars: 2,
    placeholder: "noodle-alley",
  },
];

export const builtSpaces = spaces.filter((s) => s.status === "built");

export function getSpace(slug) {
  return spaces.find((s) => s.slug === slug) ?? null;
}

// Hidden realms reached from inside the city.
export const realms = {
  hidden: { slug: "hidden", returnTo: { place: null, spawn: [0, 5.5] } },
  origin: { slug: "origin", returnTo: { place: "rooftop", spawn: [31.5, 25] } },
};

export const originMonument = { position: [34.4, 27.6], radius: 1.1, dwellSeconds: 0.6 };

// Original PR 1 hidden-world zones, each driving one of the city's space layers.
export const hiddenZones = [
  { id: "pulse", layer: "record-shop", position: [0, 1], innerRadius: 4, outerRadius: 11, color: "#d97855", volume: 0.6 },
  { id: "low", layer: "noodle-alley", position: [-11, -6], innerRadius: 4, outerRadius: 11, color: "#5ba8a0", volume: 0.6 },
  { id: "keys", layer: "rooftop", position: [11, -6], innerRadius: 4, outerRadius: 11, color: "#f0b376", volume: 0.55 },
  { id: "air", layer: "rooftop", position: [0, -17], innerRadius: 4, outerRadius: 11, color: "#c48a86", volume: 0.45 },
];
