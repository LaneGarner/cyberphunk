# cyberphunk

A small prototype of a walkable 3D world where your position changes the music.

## Run

```
npm install
npm run dev
```

Open the local URL that Vite prints. Press **Start** to enter and start the sound.

- Move with WASD or the arrow keys. Hold Shift to run.
- Click or tap the ground to walk there.
- On a touch screen, use the joystick in the bottom left corner.

Build for hosting:

```
npm run build
```

The build goes to `build/`, the same folder the old Create React App setup used.

## How the music works

- There are four placeholder loops: drums, bass, keys and guitar.
- They are made with Tone.js synths. There are no audio samples.
- All loops play at 96 BPM in E minor, on one shared transport, so they stay in sync.
- Each loop has a zone around a colored object. The loop fades in as you get closer.
- Moving faster opens a low-pass filter on the whole mix. Standing still sounds darker.

## Use your own recorded loops

1. Put your stem files in `public/stems/`, for example `public/stems/drums.wav`.
2. Open `src/config.js` and set `file` on that stem, for example `file: "/stems/drums.wav"`.
3. Reload the page.

Rules for stem files:

- All stems must have the same length, tempo and key.
- Each file must start on beat 1 of the loop.
- The length should be a whole number of bars at the `bpm` in `src/config.js`.
- WAV is safest. MP3 can add a small gap at the loop point.

If a file fails to load, the placeholder plays instead.

You can also change each stem's zone position, fade distances, color and volume in `src/config.js`.

## Code map

- `src/config.js`: world, stems and music settings.
- `src/mix.js`: math for zone fades and the filter.
- `src/audio/engine.js`: Tone.js placeholders, file stems and the mix.
- `src/world/World.jsx`: the 3D scene, the player and the controls.
- `src/App.jsx`: the Start button and the touch joystick.

For testing, `window.__cyberphunk` shows the player position, speed, filter cutoff and stem levels.
