// The sounds, all synthesised: no file is fetched, nothing is sampled, and the same events always
// make the same noise. The engine is one sawtooth whose pitch follows the speed, the tyres are
// filtered noise that opens when a drift starts, and each pickup is a short blip. A browser only
// lets audio start after a key press, so nothing here makes a sound until `unlock()` is called.

const ENGINE_BASE = 58;
const ENGINE_TOP = 168;

export function createSound() {
  let context = null;
  let master = null;
  let engine = null;
  let engineGain = null;
  let engineFilter = null;
  let tyre = null;
  let tyreGain = null;
  let ready = false;

  function node(type, frequency) {
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    return osc;
  }

  function unlock() {
    if (ready) return;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      context = new Ctor();
    } catch {
      return;
    }
    master = context.createGain();
    master.gain.value = 0.32;
    master.connect(context.destination);

    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 620;
    engine = node('sawtooth', ENGINE_BASE);
    engine.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engine.start();

    // Tyre noise: a looping buffer of seeded white noise through a band-pass that opens on a drift.
    const frames = context.sampleRate;
    const buffer = context.createBuffer(1, frames, context.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x51ed270b;
    for (let i = 0; i < frames; i += 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = (seed / 0x3fffffff - 1) * 0.6;
    }
    tyre = context.createBufferSource();
    tyre.buffer = buffer;
    tyre.loop = true;
    const tyreFilter = context.createBiquadFilter();
    tyreFilter.type = 'bandpass';
    tyreFilter.frequency.value = 1650;
    tyreFilter.Q.value = 0.9;
    tyreGain = context.createGain();
    tyreGain.gain.value = 0;
    tyre.connect(tyreFilter);
    tyreFilter.connect(tyreGain);
    tyreGain.connect(master);
    tyre.start();
    ready = true;
  }

  function blip(type, from, to, seconds, volume) {
    if (!ready) return;
    const now = context.currentTime;
    const osc = node(type, from);
    const gain = context.createGain();
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), now + seconds);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noiseBurst(seconds, volume, frequency) {
    if (!ready) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = tyre.buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
    source.stop(now + seconds + 0.02);
  }

  return {
    unlock,
    /** Called every frame: engine pitch and tyre squeal follow the kart on screen. */
    drive(speedRatio, drifting, charge, surface) {
      if (!ready) return;
      const now = context.currentTime;
      const pitch = ENGINE_BASE + (ENGINE_TOP - ENGINE_BASE) * Math.min(1, speedRatio);
      engine.frequency.setTargetAtTime(pitch, now, 0.06);
      engineGain.gain.setTargetAtTime(0.055 + 0.07 * Math.min(1, speedRatio), now, 0.08);
      const squeal = drifting ? 0.05 + 0.06 * Math.min(1, charge) : surface === 'cut' ? 0.035 : 0;
      tyreGain.gain.setTargetAtTime(squeal, now, 0.05);
    },
    event(name, power = 0) {
      switch (name) {
        case 'drift': blip('triangle', 300, 520, 0.12, 0.08); break;
        case 'boost': blip('sawtooth', 180, 900, 0.42, 0.16); noiseBurst(0.3, 0.1, 900); break;
        case 'pickup': blip('square', 720, 1080, 0.1, 0.1); blip('square', 1080, 1440, 0.12, 0.06); break;
        case 'hit': blip('sawtooth', 640, 90, 0.35, 0.14); break;
        case 'bolt': blip('square', 900, 260, 0.18, 0.1); break;
        case 'invalid': blip('sawtooth', 220, 140, 0.28, 0.09); break;
        case 'scrape': noiseBurst(0.12, 0.05 + 0.08 * power, 2200); break;
        case 'bump': noiseBurst(0.09, 0.06 + 0.09 * power, 320); break;
        case 'lap': blip('square', 660, 660, 0.1, 0.09); blip('square', 990, 990, 0.16, 0.08); break;
        case 'gate': blip('sine', 480, 520, 0.05, 0.03); break;
        case 'count': blip('square', 440, 440, 0.12, 0.09); break;
        case 'go': blip('square', 880, 880, 0.3, 0.11); break;
        case 'flag': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip('triangle', f, f, 0.24, 0.12), i * 110)); break;
        default: break;
      }
    },
    mute() {
      if (ready) master.gain.setTargetAtTime(0, context.currentTime, 0.05);
    },
  };
}
