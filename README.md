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

## Adding your own songs

Each of the nine places has its own music slot in `src/config.js`, and you can fill one without changing any code.

1. Trim your song to a clean loop that starts on beat 1 and lasts a whole number of bars. Save it as a WAV.
2. Put it in that place's folder, `public/stems/<place>/`, for example `public/stems/rooftop/sunset.wav`. Create the folder if it doesn't exist yet.
3. In `src/config.js`, find that place and set `file: "/stems/<place>/<filename>.wav"`, for example `file: "/stems/rooftop/sunset.wav"`.
4. Set `bpm`, `key` and `bars` on the same place to match your loop.
5. Reload the page.

While `file` is `null`, the place plays the demo song for its `bpm` (see "Demo songs" below). The placeholder synth loop named in its `placeholder` field plays while the file loads, or for good if the file fails to load.

MP3 and M4A work as well as WAV, for spaces, stages and the street drone (`drone.file`):

- Silence at the start and end is trimmed and the loop point is crossfaded, so the loop has no gap or click.
- Several places can use the same `file`. It is downloaded and decoded once, and those places share one player.
- Files load lazily and never hold up the page or Launch. A space's file loads when you come within `masterBus.spacePreloadMargin` of it, or straight away if a link opens inside it. Stage and drone files load when the city starts. Until a file is ready the synth plays, then it crossfades to the file. A file that is missing, not audio (for example a server answering with `index.html`) or undecodable stays on the synth. A dropped connection is retried.
- Space files are treated as finished masters. They are scaled so they peak at `masterBus.songLevel.targetPeakDb` (-6 dBFS) at the output, and they skip the bus compressor. Stage and drone files are normalized to the synths' loudness (`masterBus.fileLoudness`) and play through the master bus.

### Demo songs

`public/audio/demo-98.mp3`, `demo-108.mp3` and `demo-120.mp3` are the final demo songs. Any space whose `file` is `null` plays the song that matches its `bpm` (see `songs` in `src/config.js`), so the nine spaces share these three files. To give one space its own song, set its `file`.

## Code map

- `src/config.js`: world, stems and music settings.
- `src/mix.js`: math for zone fades and the filter.
- `src/audio/engine.js`: Tone.js placeholders, file stems and the mix.
- `src/world/World.jsx`: the 3D scene, the player and the controls.
- `src/App.jsx`: the Start button and the touch joystick.

For testing, `window.__cyberphunk` shows the player position, speed, filter cutoff and stem levels.
