// World, camera, turntable and music configuration.
//
// Every space, stage and the street drone has a music slot: put an mp3 / m4a / wav in
// public/... and set "file", e.g. file: "/stems/rooftop/song.mp3". Files loop
// seamlessly (silence trimmed, wrap crossfaded) and are loaded lazily, never blocking
// the page or Launch: a space's file loads when the listener approaches it, stage and
// drone files when the city starts. Until a file is ready, or if it is missing or
// can't be decoded, the Tone.js synth plays instead (for spaces, the "placeholder"
// groove it borrows). Slots that name the same file share one decoded copy and player.
//
// Spaces with file: null use the demo song matching their bpm (`songs` below).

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
  // Default follow angle: low behind the figure, near eye level (the old look-up limit).
  initialPitch: 0.16,
  followPitch: 0.16,
  minDistance: 7.5,
  maxDistance: 4000,
  // Dragging below orbitFloorPitch keeps the camera low and tilts the view up instead,
  // down to minPitch, so the sky and rooftops come into view.
  minPitch: -0.9,
  orbitFloorPitch: 0.04,
  maxPitch: 1.15,
  minHeightAbovePlayer: 1.5,
  // Radial walk bound for realms without their own. The city passes its own clamp instead
  // (cityLayout.js WALK_LIMIT: the rounded line where the edge fade reaches full black).
  bounds: 230,
  far: 14000,
  dragThresholdPx: 6,
};

export const playerConfig = {
  start: [0, 17.0],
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

// gain 0.44 measured about -23 dBFS sample peak / -33 LUFS on the open street, so it
// is raised ~14 dB: street drone peaks near -9 dBFS (RMS near -18), stage drums near
// -6 dBFS. The compressor only acts on peaks above -14 dBFS and the -1 dBFS limiter is a
// safety net.
export const masterBus = {
  gain: 2.2,
  compressor: { threshold: -14, ratio: 3, attack: 0.01, release: 0.18 },
  limiterDb: -1,
  meterSmoothing: 0.15,
  meterIntervalMs: 80,
  mixIntervalMs: 80,
  paramTimeConstant: 0.06,
  pauseFadeSeconds: 0.6,
  resumeFadeSeconds: 0.8,
  // Layers whose level has been 0 this long stop playing notes and leave the graph,
  // so only audible layers cost audio CPU. They rejoin as soon as their level rises.
  idleReleaseMs: 2500,
  // Audio-file slots never block Launch. A failed network fetch is retried after
  // fileRetryMs if the listener is still nearby; a bad file stays on its synth.
  fileFetchTimeoutMs: 30000,
  fileRetryMs: 15000,
  // How often the listener position is checked for files to load (also before Launch,
  // so a deep link starts downloading its song straight away; decoding waits for Launch).
  fileWatchMs: 250,
  // A space's song loads once the listener is within its outerRadius + this margin
  // (about 2-4 s of walking or running). Hidden-world zones use their own margin.
  spacePreloadMargin: 30,
  hiddenPreloadMargin: 6,
  // When a file finishes loading while its synth is audible, the synth crossfades to it.
  fileSwapSeconds: 1.2,
  // Late players start this far ahead on the transport, at the loop offset they would
  // have reached had they started at 0.
  fileStartLeadSeconds: 0.1,
  // Stage and drone files are normalized to the loudness of the synth layer they
  // replace at unity channel level, peak capped, and play through the master chain.
  fileLoudness: { targetLufs: -23, maxPeakDb: -10, crossfadeSeconds: 0.03 },
  // Space songs are finished masters (peaks near 0 dBFS). They skip the bus
  // compressor (whose makeup gain would shift their level) and go straight to the
  // limiter, scaled so their sample peak at a space's full level is targetPeakDb at
  // the final output. The -1 dBFS limiter is only a safety net for overlaps.
  songLevel: { targetPeakDb: -6, crossfadeSeconds: 0.05 },
};

// Final demo songs, shared by every space with the same bpm.
const audioBase = import.meta.env?.BASE_URL ?? "/";
export const songs = {
  98: `${audioBase}audio/demo-98.mp3`,
  108: `${audioBase}audio/demo-108.mp3`,
  120: `${audioBase}audio/demo-120.mp3`,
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
// and sits inside a building on one of the city blocks (cityLayout.js): `site` moves the
// design `anchor` to the world point `at` and turns it by `turn` quarter turns. Every
// building stands away from the central square, its doorway on a street and facing away
// from the record plaza. `entrance` is the point just outside the doorway. A space marked
// `outdoor: true` has no walls or roof: the place view and roof hiding skip its ceiling.
const designedSpaces = [
  {
    slug: "rooftop",
    name: "Rooftop at Golden Hour",
    status: "built",
    outdoor: true,
    site: { anchor: [28, 22], at: [-73, -25], turn: 0, y: 6.25 },
    design: {
      center: [28, 22],
      bounds: { minX: 14.1, maxX: 41.9, minZ: 9, maxZ: 35, minY: 8.6 },
      spawn: [27, 22],
      entrance: [12, 34.5],
      facing: Math.PI / 2,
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
    slug: "pizzeria",
    name: "Pizzeria",
    status: "built",
    site: { anchor: [-28, 18.5], at: [-73, -25], turn: 3 },
    design: {
      center: [-28, 13.5],
      bounds: { minX: -40.6, maxX: -15.4, minZ: 5, maxZ: 22, maxY: 8.6 },
      spawn: [-28, 8.8],
      entrance: [-28, 3],
    },
    bpm: 108,
    groove: "brick-oven funk loop",
    innerRadius: 9,
    outerRadius: 20,
    volume: 0.7,
    accent: palette.terracotta,
    slotDir: "public/stems/pizzeria/",
    file: null,
    key: "E minor",
    bars: 2,
    placeholder: "noodle-alley",
  },
  {
    slug: "record-shop",
    name: "Record Shop with Listening Booth",
    status: "built",
    site: { anchor: [26, -25], at: [-73, 80], turn: 0 },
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
    slug: "underground-club",
    name: "Underground Club",
    status: "built",
    site: { anchor: [-52, -49.5], at: [73, -78.5], turn: 2 },
    design: {
      center: [-52, -50],
      bounds: { minX: -63, maxX: -41, minZ: -59.6, maxZ: -41 },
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
    site: { anchor: [52.2, 0], at: [74, -24], turn: 3 },
    design: {
      center: [56, 0],
      bounds: { minX: 38.4, maxX: 66, minZ: -16, maxZ: 16 },
      spawn: [42.5, -12.25],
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
    slug: "pier-lighthouse",
    name: "Pier & Lighthouse",
    status: "built",
    outdoor: true,
    site: { anchor: [-24, 36], at: [-119, 139], turn: 0 },
    design: {
      center: [-24, 44],
      bounds: { minX: -28.4, maxX: -19.6, minZ: 38.6, maxZ: 50 },
      spawn: [-24, 41],
      entrance: [-24, 37.6],
      facing: 0,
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
    slug: "music-store",
    name: "Music Store",
    status: "built",
    site: { anchor: [52, -50], at: [24, 81], turn: 0 },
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
    slotDir: "public/stems/music-store/",
    file: null,
    key: "E minor",
    bars: 2,
    placeholder: "noodle-alley",
  },
  {
    slug: "coffee-shop",
    name: "Coffee Shop",
    status: "built",
    site: { anchor: [61, 14.5], at: [76, 17.5], turn: 0 },
    design: {
      center: [61, 14.5],
      bounds: { minX: 55.5, maxX: 66.5, minZ: 7.5, maxZ: 21.5 },
      spawn: [63.1, 10.2],
      entrance: [63.1, 5.2],
    },
    bpm: 98,
    groove: "espresso-bar groove",
    innerRadius: 7,
    outerRadius: 15,
    volume: 0.68,
    accent: palette.apricot,
    slotDir: "public/stems/coffee-shop/",
    file: null,
    key: "D major",
    bars: 2,
    placeholder: "rooftop",
  },
  {
    slug: "gym",
    name: "Gym",
    status: "built",
    site: { anchor: [73, 86], at: [76, -125], turn: 0 },
    design: {
      center: [73, 86],
      bounds: { minX: 62.4, maxX: 83.6, minZ: 75.4, maxZ: 96.6, maxY: 5.5 },
      spawn: [73, 93],
      entrance: [73, 99],
    },
    bpm: 120,
    groove: "iron-room pulse",
    innerRadius: 8,
    outerRadius: 17,
    volume: 0.72,
    accent: palette.coral,
    slotDir: "public/stems/gym/",
    file: null,
    key: "F minor",
    bars: 2,
    placeholder: "record-shop",
  },
  {
    slug: "library",
    name: "Library",
    status: "built",
    site: { anchor: [-25, -114.5], at: [-24, 116.5], turn: 0 },
    design: {
      center: [-25, -114.5],
      bounds: { minX: -39.6, maxX: -10.4, minZ: -122.6, maxZ: -106.4 },
      spawn: [-35, -114.5],
      entrance: [-42, -114.5],
    },
    bpm: 98,
    groove: "quiet-stacks hush",
    innerRadius: 11,
    outerRadius: 21,
    volume: 0.62,
    accent: palette.sunsetAmber,
    slotDir: "public/stems/library/",
    file: null,
    key: "D major",
    bars: 2,
    placeholder: "rooftop",
  },
  {
    slug: "juice-bar",
    name: "Juice Bar",
    status: "built",
    site: { anchor: [-61, 61], at: [-81, 114], turn: 1 },
    design: {
      center: [-61, 61],
      bounds: { minX: -66.6, maxX: -55.4, minZ: 55.4, maxZ: 66.6 },
      spawn: [-56.8, 61],
      entrance: [-53.2, 61],
    },
    bpm: 120,
    groove: "citrus-press bounce",
    innerRadius: 6,
    outerRadius: 13,
    volume: 0.7,
    accent: palette.seafoam,
    slotDir: "public/stems/juice-bar/",
    file: null,
    key: "G major",
    bars: 2,
    placeholder: "record-shop",
  },
  {
    slug: "farmers-market",
    name: "Farmer's Market",
    status: "built",
    outdoor: true,
    site: { anchor: [0, 0], at: [0, 0], turn: 0 },
    design: {
      center: [24, 121.5],
      bounds: { minX: 8, maxX: 40, minZ: 106, maxZ: 138 },
      spawn: [12, 121.8],
      entrance: [5.4, 121.8],
      facing: Math.PI / 2,
    },
    bpm: 108,
    groove: "sunday-canopy stroll",
    innerRadius: 12,
    outerRadius: 24,
    volume: 0.7,
    accent: palette.sunsetAmber,
    slotDir: "public/stems/farmers-market/",
    file: null,
    key: "A major",
    bars: 2,
    placeholder: "noodle-alley",
  },
  {
    slug: "vegetable-garden",
    name: "Vegetable Garden",
    status: "built",
    outdoor: true,
    site: { anchor: [-33.5, 63.75], at: [-114, -117], turn: 0 },
    design: {
      center: [-33.5, 63.75],
      bounds: { minX: -39, maxX: -28, minZ: 57, maxZ: 70.5 },
      spawn: [-33.5, 63.75],
      entrance: [-33.5, 72],
    },
    bpm: 108,
    groove: "cedar-bed calm",
    innerRadius: 6,
    outerRadius: 14,
    volume: 0.65,
    accent: palette.seafoam,
    slotDir: "public/stems/vegetable-garden/",
    file: null,
    key: "E minor",
    bars: 2,
    placeholder: "noodle-alley",
  },
  {
    slug: "rooftop-pool",
    name: "Rooftop Pool",
    status: "built",
    outdoor: true,
    site: { anchor: [0, 0], at: [0, 0], turn: 0 },
    design: {
      center: [76, -125],
      bounds: { minX: 66, maxX: 86, minZ: -135, maxZ: -115, minY: 5.5 },
      spawn: [76, -120.8],
      entrance: [64.2, -125],
    },
    bpm: 98,
    groove: "skyline-pool shimmer",
    innerRadius: 10,
    outerRadius: 19,
    volume: 0.68,
    accent: palette.seafoam,
    slotDir: "public/stems/rooftop-pool/",
    file: null,
    key: "D major",
    bars: 2,
    placeholder: "rooftop",
  },
  {
    slug: "the-boardwalk",
    name: "the boardwalk",
    status: "built",
    outdoor: true,
    site: { anchor: [0, 0], at: [0, 0], turn: 0 },
    design: {
      center: [-73, 133.5],
      bounds: { minX: -139, maxX: -7, minZ: 128, maxZ: 139 },
      spawn: [-54, 132],
      entrance: [-54, 126.5],
      facing: 0,
    },
    bpm: 108,
    groove: "boardwalk-ripple drift",
    innerRadius: 6,
    outerRadius: 14,
    volume: 0.68,
    accent: palette.seafoam,
    slotDir: "public/stems/the-boardwalk/",
    file: null,
    key: "A minor",
    bars: 2,
    placeholder: "noodle-alley",
  },
  {
    slug: "greenbelt",
    name: "Greenbelt",
    status: "built",
    outdoor: true,
    site: { anchor: [0, 0], at: [0, 0], turn: 0 },
    design: {
      center: [-122, 91.5],
      bounds: { minX: -139, maxX: -105, minZ: 55, maxZ: 128 },
      spawn: [-110, 62],
      entrance: [-110, 53.5],
      facing: -Math.PI / 2,
    },
    bpm: 98,
    groove: "limestone-creek calm",
    innerRadius: 14,
    outerRadius: 26,
    volume: 0.62,
    accent: palette.seafoam,
    slotDir: "public/stems/greenbelt/",
    file: null,
    key: "D major",
    bars: 2,
    placeholder: "rooftop",
  },
  {
    slug: "recording-studio",
    name: "Recording Studio",
    status: "built",
    site: { anchor: [122, -81], at: [-81, -73], turn: 0 },
    design: {
      center: [122, -81],
      bounds: { minX: 112, maxX: 132, minZ: -91, maxZ: -71 },
      spawn: [122, -88.2],
      entrance: [122, -93.4],
    },
    bpm: 108,
    groove: "analog studio session funk",
    innerRadius: 7,
    outerRadius: 12,
    volume: 0.72,
    accent: palette.sunsetAmber,
    slotDir: "public/stems/recording-studio/",
    file: null,
    key: "D minor",
    bars: 2,
    placeholder: "rooftop",
  },
  {
    slug: "hall",
    name: "hall",
    status: "built",
    site: { anchor: [0, 0], at: [0, 0], turn: 0 },
    design: {
      center: [-125, -82],
      bounds: { minX: -135, maxX: -115, minZ: -91, maxZ: -73 },
      spawn: [-125, -88.2],
      entrance: [-125, -93.4],
    },
    bpm: 98,
    groove: "warm wooden chamber acoustic",
    innerRadius: 7,
    outerRadius: 12,
    volume: 0.72,
    accent: palette.apricot,
    slotDir: "public/stems/hall/",
    file: null,
    key: "G major",
    bars: 2,
    placeholder: "rooftop",
  },
];

// World-space center / bounds / spawn / entrance used by place detection, the mix and spawns.
// `site.y` lifts a space onto a roof; bounds may carry minY / maxY so stacked places (the
// rooftop over the pizzeria, the pool over the gym) tell apart by height. `facing` is the
// spawn heading: inward from the entrance unless the design names a main feature to face.
const inwardFacing = (spawn, entrance) => Math.atan2(spawn[0] - entrance[0], spawn[1] - entrance[1]);
export const spaces = designedSpaces.map((s) => {
  const { design, site } = s;
  const spawn = siteToWorld(site, ...design.spawn);
  const entrance = siteToWorld(site, ...design.entrance);
  return {
    ...s,
    file: s.file ?? songs[s.bpm] ?? null,
    center: siteToWorld(site, ...design.center),
    bounds: siteBox(site, design.bounds),
    spawn,
    entrance,
    facing: design.facing ?? inwardFacing(spawn, entrance),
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
