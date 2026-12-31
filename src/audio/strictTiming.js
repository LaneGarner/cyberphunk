// Tone clamps late notes to the current audio time. If two notes restart the same
// voice at that time, Tone throws "Start time must be strictly greater than
// previous start time". Give every voice strictly increasing attack times.
const STEP = 0.001;
const installed = new WeakSet();

function findPrototype(C, method) {
  for (let p = C?.prototype; p; p = Object.getPrototypeOf(p)) {
    if (Object.prototype.hasOwnProperty.call(p, method)) return p;
  }
  return null;
}

function patch(proto, isNoise) {
  installed.add(proto);
  const attack = proto.triggerAttack;
  const release = proto.triggerRelease;
  const states = new WeakMap();

  function attackTime(voice, time) {
    const requested = voice.toSeconds(time);
    const now = voice.context?.currentTime;
    const effective = Number.isFinite(now) ? Math.max(requested, now) : requested;
    const prev = states.get(voice);
    if (prev && effective <= prev.actual + 1e-6) {
      const actual = prev.actual + STEP;
      states.set(voice, { actual, shift: actual - requested });
      return actual;
    }
    states.set(voice, { actual: effective, shift: 0 });
    return time;
  }

  proto.triggerRelease = function (time, ...rest) {
    const s = states.get(this);
    if (this._synced || !s || time === undefined) return release.call(this, time, ...rest);
    const requested = this.toSeconds(time);
    const adjusted = requested + s.shift;
    if (s.shift || adjusted <= s.actual) {
      return release.call(this, Math.max(adjusted, s.actual + STEP), ...rest);
    }
    return release.call(this, time, ...rest);
  };

  if (isNoise) {
    proto.triggerAttack = function (time, velocity = 1) {
      if (this._synced) return attack.call(this, time, velocity);
      return attack.call(this, attackTime(this, time), velocity);
    };
  } else {
    proto.triggerAttack = function (note, time, velocity = 1) {
      if (this._synced) return attack.call(this, note, time, velocity);
      return attack.call(this, note, attackTime(this, time), velocity);
    };
  }
}

export function installStrictToneTiming(Tone) {
  const mono = findPrototype(Tone.Synth, "triggerAttack");
  const noise = findPrototype(Tone.NoiseSynth, "triggerAttack");
  if (mono && !installed.has(mono)) patch(mono, false);
  if (noise && !installed.has(noise)) patch(noise, true);
}
