// World and music setup.
//
// To use your own recorded loops, put the files in public/stems/ and set
// "file" on a stem, for example: file: "/stems/drums.wav".
// Rules for stem files:
// - All stems must have the same length, tempo and key.
// - Each file must start on beat 1 of the loop.
// - The length should be a whole number of bars at "bpm".
// - WAV is safest. MP3 can add a small gap at the loop point.
// Leave "file" as null to use the built-in placeholder pattern.
//
// Each stem plays near its "position" [x, z] on the ground.
// It is at full volume inside "innerRadius" and silent past "outerRadius".
// Between the two, it fades smoothly.

export const music = {
  bpm: 96,
  bars: 2, // length of the placeholder loop
  key: "E minor",
};

export const movement = {
  walkSpeed: 3, // units per second
  runSpeed: 7, // units per second while Shift is held, or at full joystick tilt
  bounds: 26, // the player stays inside this distance from the center
};

// Speed opens a low-pass filter on the whole mix.
// Standing still: dark (low cutoff). Running: bright (high cutoff).
export const filter = {
  stillHz: 350,
  movingHz: 14000,
};

export const spawn = [0, 9];

export const stems = [
  {
    id: "drums",
    name: "Drums",
    file: null,
    position: [0, 1],
    innerRadius: 4,
    outerRadius: 11,
    color: "#ff69b4",
    volume: 0.9,
  },
  {
    id: "bass",
    name: "Bass",
    file: null,
    position: [-11, -6],
    innerRadius: 4,
    outerRadius: 11,
    color: "#4fd1ff",
    volume: 0.9,
  },
  {
    id: "keys",
    name: "Keys",
    file: null,
    position: [11, -6],
    innerRadius: 4,
    outerRadius: 11,
    color: "#ffd166",
    volume: 0.8,
  },
  {
    id: "guitar",
    name: "Guitar",
    file: null,
    position: [0, -17],
    innerRadius: 4,
    outerRadius: 11,
    color: "#9bff8a",
    volume: 0.8,
  },
];
