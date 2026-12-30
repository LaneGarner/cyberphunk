// World and music setup.
//
// To use your own recorded loops, put the files in public/stems/ and set
// "file" on a stem (or on "drone"), for example: file: "/stems/drums.wav".
// Rules for stem files:
// - All stems must have the same length, tempo and key.
// - Each file must start on beat 1 of the loop.
// - The length should be a whole number of bars at "bpm".
// - WAV is safest. MP3 can add a small gap at the loop point.
// Leave "file" as null to use the built-in placeholder synth/loop.

export const music = {
  bpm: 96,
  bars: 2, // length of the placeholder groove loops
  key: "E minor",
};

export const palette = {
  magenta: "#ff2f8a",
  orange: "#ff7a1f",
  amber: "#ffb23a",
  teal: "#19d3c5",
  violet: "#8a4dff",
  cream: "#ffe2b0",
};

// Camera zoom bounds and mix ranges.
// Wide view: ambient drone dominates.
// Mid zoom toward a district: its groove comes in.
// Close zoom on a district: that part pulls forward solo-ish.
export const cameraConfig = {
  initialTarget: [0, 0, -4],
  initialDistance: 86,
  initialYaw: 0.1,
  minDistance: 8,
  maxDistance: 120,
  bounds: 64,
  panSpeed: 0.9,
};

export const drone = {
  id: "drone",
  name: "Ambient Drone",
  file: null,
  volume: 0.72,
  wideDistance: 68,   // full drone at or above this camera distance
  closeDistance: 18,  // minimal drone at or below this camera distance
  minLevel: 0.08,     // subtle bed even up close
};

// Low-pass filter opens as you zoom in from wide view into the groove.
export const filter = {
  wideHz: 850,
  closeHz: 16500,
};

export const stems = [
  {
    id: "guitar",
    name: "Guitar",
    file: null,
    position: [26, 20],
    color: palette.orange,
    volume: 0.88,
  },
  {
    id: "drums",
    name: "Drums",
    file: null,
    position: [-26, 22],
    color: palette.magenta,
    volume: 0.92,
  },
  {
    id: "keys",
    name: "Keys",
    file: null,
    position: [-24, -24],
    color: palette.teal,
    volume: 0.82,
  },
  {
    id: "bass",
    name: "Bass",
    file: null,
    position: [26, -22],
    color: palette.violet,
    volume: 0.92,
  },
];
