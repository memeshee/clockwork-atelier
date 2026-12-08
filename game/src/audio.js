// Clockwork Atelier — the table's voice.
// One job: a tiny WebAudio synth, unlocked by the first key or click. No audio files, no
// downloads: every sound is an oscillator and a gain envelope built here.

let audioContext = null;
let master = null;
let muted = false;

function ensureContext() {
  if (muted) return null;
  if (!audioContext) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    audioContext = new Ctor();
    master = audioContext.createGain();
    master.gain.value = 0.17;
    master.connect(audioContext.destination);
  }
  if (audioContext.state === 'suspended') audioContext.resume();
  return audioContext;
}

function blip({ freq, endFreq = freq, dur = 0.1, type = 'square', gain = 0.4, delay = 0 }) {
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), start);
  if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + dur);
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(env);
  env.connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.03);
}

function noise({ dur = 0.12, gain = 0.3, band = 1200, delay = 0 }) {
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const frames = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < frames; i += 1) {
    const white = Math.random() * 2 - 1;
    last = last * 0.75 + white * 0.25;
    data[i] = last;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = band;
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, start);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  source.connect(filter);
  filter.connect(env);
  env.connect(master);
  source.start(start);
}

const SOUNDS = {
  flipper() {
    noise({ dur: 0.045, gain: 0.32, band: 900 });
    blip({ freq: 190, endFreq: 90, dur: 0.05, type: 'square', gain: 0.22 });
  },
  bumper() {
    blip({ freq: 540, endFreq: 300, dur: 0.09, type: 'triangle', gain: 0.5 });
    blip({ freq: 1080, endFreq: 720, dur: 0.05, type: 'sine', gain: 0.22 });
  },
  sling() {
    blip({ freq: 760, endFreq: 420, dur: 0.06, type: 'square', gain: 0.3 });
  },
  target() {
    blip({ freq: 880, endFreq: 620, dur: 0.07, type: 'triangle', gain: 0.4 });
  },
  spinner() {
    blip({ freq: 1420, endFreq: 1180, dur: 0.03, type: 'square', gain: 0.12 });
  },
  ramp() {
    blip({ freq: 320, endFreq: 980, dur: 0.22, type: 'sawtooth', gain: 0.26 });
    blip({ freq: 640, endFreq: 1560, dur: 0.2, type: 'sine', gain: 0.16, delay: 0.05 });
  },
  lane() {
    blip({ freq: 1180, endFreq: 1180, dur: 0.06, type: 'sine', gain: 0.24 });
  },
  lanes() {
    [784, 988, 1175].forEach((freq, i) => blip({ freq, dur: 0.16, type: 'sine', gain: 0.3, delay: i * 0.07 }));
  },
  modeStart() {
    [392, 523, 659, 784].forEach((freq, i) => blip({ freq, dur: 0.22, type: 'triangle', gain: 0.34, delay: i * 0.075 }));
  },
  extraBall() {
    [659, 880, 1319].forEach((freq, i) => blip({ freq, dur: 0.18, type: 'sine', gain: 0.32, delay: i * 0.08 }));
  },
  launch() {
    blip({ freq: 140, endFreq: 720, dur: 0.26, type: 'sawtooth', gain: 0.3 });
    noise({ dur: 0.2, gain: 0.16, band: 1800 });
  },
  start() {
    [262, 330, 392, 523].forEach((freq, i) => blip({ freq, dur: 0.2, type: 'triangle', gain: 0.3, delay: i * 0.09 }));
  },
  drain() {
    blip({ freq: 300, endFreq: 60, dur: 0.5, type: 'sawtooth', gain: 0.34 });
  },
  ballSave() {
    [523, 784].forEach((freq, i) => blip({ freq, dur: 0.16, type: 'triangle', gain: 0.3, delay: i * 0.1 }));
  },
  gameOver() {
    [392, 330, 262, 196].forEach((freq, i) => blip({ freq, dur: 0.3, type: 'triangle', gain: 0.3, delay: i * 0.16 }));
  },
  nudge() {
    noise({ dur: 0.09, gain: 0.22, band: 500 });
  },
};

export function createAudio() {
  return {
    /** Call from the first gesture; browsers only start an AudioContext inside one. */
    unlock() {
      ensureContext();
    },
    play(id) {
      const sound = SOUNDS[id];
      if (sound) sound();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.17;
      return muted;
    },
    isMuted() {
      return muted;
    },
    soundNames: Object.keys(SOUNDS),
  };
}
