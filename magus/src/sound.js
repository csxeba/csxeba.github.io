import { SOUND_CUES, soundForEvent, soundsForEvents } from "./sound-model.js";

const MASTER_GAIN = 0.22;
const MUTE_KEY = "magus-sound-muted";
const STAGGER_SECONDS = 0.09;
const FLOOR = 0.0001;

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function createSoundEngine({ storage = defaultStorage() } = {}) {
  const store = storage;
  let context = null;
  let master = null;
  let noiseBuffer = null;

  function readMuted() {
    try {
      const value = store && typeof store.getItem === "function" ? store.getItem(MUTE_KEY) : null;
      return value === "true" || value === "1";
    } catch {
      return false;
    }
  }

  let muted = readMuted();

  function ensureContext() {
    if (context) {
      return context;
    }
    const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext || null;
    if (!Ctor) {
      return null;
    }
    try {
      const created = new Ctor();
      const gain = created.createGain();
      gain.gain.value = MASTER_GAIN;
      gain.connect(created.destination);
      context = created;
      master = gain;
      noiseBuffer = null;
      return context;
    } catch {
      context = null;
      master = null;
      return null;
    }
  }

  function resumeContext() {
    if (!context || context.state !== "suspended") {
      return;
    }
    if (typeof context.resume !== "function") {
      return;
    }
    try {
      const result = context.resume();
      if (result && typeof result.catch === "function") {
        result.catch(() => {});
      }
    } catch {
      return;
    }
  }

  function getNoiseBuffer() {
    if (noiseBuffer) {
      return noiseBuffer;
    }
    const rate = context.sampleRate || 44100;
    const length = Math.max(1, Math.floor(rate * 2));
    const buffer = context.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buffer;
    return buffer;
  }

  function shapeEnvelope(param, start, duration, peak, attack, release) {
    const level = Math.max(peak, FLOOR);
    const end = start + duration;
    const attackEnd = start + Math.min(attack, duration * 0.5);
    param.setValueAtTime(FLOOR, start);
    param.exponentialRampToValueAtTime(level, attackEnd);
    if (release > 0 && end - release > attackEnd) {
      param.setValueAtTime(level, end - release);
      param.exponentialRampToValueAtTime(FLOOR, end);
    } else {
      param.exponentialRampToValueAtTime(FLOOR, end);
    }
  }

  function tone({
    type = "sine",
    from,
    to = from,
    start,
    duration,
    peak = 0.3,
    attack = 0.005,
    release = 0,
    filterType = null,
    filterFrom = null,
    filterTo = null,
    q = 1,
  }) {
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(from, 0.001), start);
    if (to !== from) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(to, 0.001), start + duration);
    }
    const gain = context.createGain();
    shapeEnvelope(gain.gain, start, duration, peak, attack, release);
    if (filterType) {
      const filter = context.createBiquadFilter();
      filter.type = filterType;
      const baseFrom = filterFrom ?? from;
      filter.frequency.setValueAtTime(Math.max(baseFrom, 0.001), start);
      if (filterTo != null && filterTo !== baseFrom) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(filterTo, 0.001), start + duration);
      }
      filter.Q.value = q;
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
    return osc;
  }

  function noise({
    start,
    duration,
    peak = 0.3,
    attack = 0.004,
    release = 0,
    filterType = "bandpass",
    filterFrom = 1200,
    filterTo = filterFrom,
    q = 1,
  }) {
    const source = context.createBufferSource();
    source.buffer = getNoiseBuffer();
    const filter = context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(filterFrom, 0.001), start);
    if (filterTo !== filterFrom) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(filterTo, 0.001), start + duration);
    }
    filter.Q.value = q;
    const gain = context.createGain();
    shapeEnvelope(gain.gain, start, duration, peak, attack, release);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
    source.stop(start + duration + 0.02);
    return source;
  }

  function brass(start, frequency, duration, peak, release) {
    tone({
      type: "sawtooth",
      from: frequency,
      start,
      duration,
      peak,
      attack: 0.02,
      release,
      filterType: "lowpass",
      filterFrom: 1400,
      filterTo: 800,
      q: 0.8,
    });
    tone({
      type: "triangle",
      from: frequency,
      start,
      duration,
      peak: peak * 0.5,
      attack: 0.02,
      release,
    });
  }

  function somber(start, frequency, duration, peak) {
    const release = Math.min(0.16, duration * 0.45);
    tone({
      type: "triangle",
      from: frequency,
      start,
      duration,
      peak,
      attack: 0.03,
      release,
      filterType: "lowpass",
      filterFrom: 700,
      filterTo: 420,
      q: 0.8,
    });
    tone({
      type: "sine",
      from: frequency / 2,
      start,
      duration,
      peak: peak * 0.35,
      attack: 0.03,
      release,
    });
  }

  function renderCue(cue, start) {
    switch (cue) {
      case "sword":
        noise({
          start,
          duration: 0.07,
          peak: 0.5,
          attack: 0.002,
          filterType: "bandpass",
          filterFrom: 1900,
          filterTo: 1050,
          q: 0.9,
        });
        tone({
          type: "triangle",
          from: 1400,
          to: 900,
          start,
          duration: 0.12,
          peak: 0.22,
          attack: 0.002,
          filterType: "bandpass",
          filterFrom: 1400,
          filterTo: 900,
          q: 14,
        });
        break;
      case "crit":
        noise({
          start,
          duration: 0.085,
          peak: 0.42,
          attack: 0.002,
          filterType: "bandpass",
          filterFrom: 2400,
          filterTo: 1200,
          q: 0.8,
        });
        tone({
          type: "sawtooth",
          from: 440,
          to: 330,
          start,
          duration: 0.32,
          peak: 0.28,
          attack: 0.003,
          filterType: "bandpass",
          filterFrom: 1100,
          filterTo: 650,
          q: 10,
        });
        tone({ type: "sine", from: 880, start, duration: 0.28, peak: 0.2, attack: 0.003 });
        tone({ type: "sine", from: 1320, start, duration: 0.32, peak: 0.14, attack: 0.003 });
        break;
      case "whoosh":
        noise({
          start,
          duration: 0.11,
          peak: 0.38,
          attack: 0.015,
          filterType: "bandpass",
          filterFrom: 700,
          filterTo: 220,
          q: 1.1,
        });
        break;
      case "bow":
        tone({ type: "triangle", from: 260, to: 130, start, duration: 0.14, peak: 0.4, attack: 0.002 });
        noise({
          start,
          duration: 0.07,
          peak: 0.18,
          attack: 0.003,
          filterType: "highpass",
          filterFrom: 1600,
          filterTo: 900,
          q: 0.7,
        });
        break;
      case "hit":
        tone({ type: "sine", from: 140, to: 48, start, duration: 0.13, peak: 0.55, attack: 0.003 });
        noise({
          start,
          duration: 0.055,
          peak: 0.22,
          attack: 0.002,
          filterType: "lowpass",
          filterFrom: 420,
          filterTo: 180,
          q: 0.8,
        });
        break;
      case "heavy_hit":
        tone({ type: "sine", from: 140, to: 48, start, duration: 0.2, peak: 0.68, attack: 0.003 });
        noise({
          start,
          duration: 0.09,
          peak: 0.32,
          attack: 0.002,
          filterType: "lowpass",
          filterFrom: 320,
          filterTo: 120,
          q: 0.9,
        });
        break;
      case "armor_block":
        tone({ type: "triangle", from: 920, start, duration: 0.095, peak: 0.28, attack: 0.001 });
        tone({ type: "triangle", from: 1480, start, duration: 0.095, peak: 0.18, attack: 0.001 });
        noise({
          start,
          duration: 0.045,
          peak: 0.14,
          attack: 0.001,
          filterType: "highpass",
          filterFrom: 1800,
          q: 0.8,
        });
        break;
      case "dice": {
        const offsets = [0, 0.045, 0.095];
        const frequencies = [1800, 2100, 2400];
        for (let i = 0; i < offsets.length; i += 1) {
          const at = start + offsets[i];
          const freq = frequencies[i];
          noise({
            start: at,
            duration: 0.03,
            peak: 0.32,
            attack: 0.001,
            filterType: "bandpass",
            filterFrom: freq,
            filterTo: freq * 0.82,
            q: 5,
          });
          tone({
            type: "triangle",
            from: freq * 0.45,
            to: freq * 0.35,
            start: at,
            duration: 0.025,
            peak: 0.09,
            attack: 0.001,
          });
        }
        break;
      }
      case "step":
        tone({
          type: "sine",
          from: 110,
          to: 88,
          start,
          duration: 0.055,
          peak: 0.08,
          attack: 0.004,
          filterType: "lowpass",
          filterFrom: 160,
          q: 0.7,
        });
        break;
      case "draw":
        noise({
          start,
          duration: 0.15,
          peak: 0.25,
          attack: 0.01,
          filterType: "highpass",
          filterFrom: 900,
          filterTo: 2400,
          q: 1.2,
        });
        tone({
          type: "triangle",
          from: 900,
          to: 2400,
          start,
          duration: 0.15,
          peak: 0.1,
          attack: 0.008,
          filterType: "highpass",
          filterFrom: 900,
          filterTo: 2400,
          q: 0.8,
        });
        break;
      case "potion": {
        const notes = [523.25, 659.25, 783.99];
        for (let i = 0; i < notes.length; i += 1) {
          const at = start + i * 0.06;
          const freq = notes[i];
          tone({ type: "sine", from: freq, start: at, duration: 0.12, peak: 0.25, attack: 0.008, release: 0.05 });
          tone({ type: "sine", from: freq * 2, start: at, duration: 0.09, peak: 0.055, attack: 0.006 });
        }
        break;
      }
      case "door":
        tone({
          type: "sawtooth",
          from: 95,
          to: 68,
          start,
          duration: 0.22,
          peak: 0.28,
          attack: 0.015,
          filterType: "lowpass",
          filterFrom: 280,
          filterTo: 220,
          q: 1.4,
        });
        noise({
          start: start + 0.03,
          duration: 0.12,
          peak: 0.15,
          attack: 0.006,
          filterType: "lowpass",
          filterFrom: 360,
          filterTo: 180,
          q: 0.8,
        });
        break;
      case "lever":
        tone({
          type: "triangle",
          from: 180,
          to: 120,
          start,
          duration: 0.14,
          peak: 0.34,
          attack: 0.002,
          filterType: "lowpass",
          filterFrom: 520,
          q: 0.9,
        });
        tone({
          type: "triangle",
          from: 1100,
          to: 900,
          start: start + 0.04,
          duration: 0.035,
          peak: 0.15,
          attack: 0.001,
          filterType: "bandpass",
          filterFrom: 1100,
          q: 6,
        });
        noise({
          start,
          duration: 0.02,
          peak: 0.12,
          attack: 0.001,
          filterType: "bandpass",
          filterFrom: 1400,
          q: 4,
        });
        break;
      case "coins":
        tone({ type: "sine", from: 2600, start, duration: 0.085, peak: 0.18, attack: 0.001 });
        tone({ type: "sine", from: 3400, start: start + 0.06, duration: 0.1, peak: 0.16, attack: 0.001 });
        break;
      case "interact":
        tone({
          type: "triangle",
          from: 420,
          to: 300,
          start,
          duration: 0.08,
          peak: 0.24,
          attack: 0.002,
          filterType: "lowpass",
          filterFrom: 900,
          q: 0.8,
        });
        noise({ start, duration: 0.025, peak: 0.1, attack: 0.001, filterType: "lowpass", filterFrom: 600, q: 0.8 });
        break;
      case "alert":
        tone({
          type: "sawtooth",
          from: 293,
          start,
          duration: 0.26,
          peak: 0.18,
          attack: 0.025,
          release: 0.09,
          filterType: "lowpass",
          filterFrom: 1000,
          filterTo: 850,
          q: 0.8,
        });
        tone({
          type: "sawtooth",
          from: 311,
          start,
          duration: 0.26,
          peak: 0.16,
          attack: 0.025,
          release: 0.09,
          filterType: "lowpass",
          filterFrom: 1000,
          filterTo: 850,
          q: 0.8,
        });
        break;
      case "down":
        tone({ type: "sine", from: 120, to: 38, start, duration: 0.26, peak: 0.6, attack: 0.004 });
        noise({
          start,
          duration: 0.1,
          peak: 0.22,
          attack: 0.003,
          filterType: "lowpass",
          filterFrom: 300,
          filterTo: 100,
          q: 0.8,
        });
        break;
      case "victory":
        brass(start, 261.63, 0.22, 0.16, 0.06);
        brass(start + 0.12, 329.63, 0.22, 0.16, 0.06);
        brass(start + 0.24, 392, 0.24, 0.18, 0.07);
        brass(start + 0.38, 523.25, 0.44, 0.22, 0.14);
        brass(start + 0.38, 261.63, 0.44, 0.06, 0.14);
        brass(start + 0.38, 329.63, 0.44, 0.06, 0.14);
        brass(start + 0.38, 392, 0.44, 0.06, 0.14);
        break;
      case "defeat":
      case "draw_end":
        somber(start, 220, 0.32, 0.2);
        somber(start + 0.22, 174.61, 0.34, 0.2);
        somber(start + 0.46, 164.81, 0.5, 0.24);
        break;
      case "ui_click":
        tone({
          type: "triangle",
          from: 600,
          to: 500,
          start,
          duration: 0.035,
          peak: 0.06,
          attack: 0.001,
          filterType: "lowpass",
          filterFrom: 1800,
          q: 0.7,
        });
        break;
      case "power": {
        const notes = [523.25, 783.99, 1046.5, 1318.51];
        for (let i = 0; i < notes.length; i += 1) {
          const at = start + i * 0.07;
          const freq = notes[i];
          tone({
            type: "sine",
            from: freq,
            to: freq * 1.01,
            start: at,
            duration: 0.3,
            peak: 0.16,
            attack: 0.025,
            release: 0.14,
          });
          tone({
            type: "triangle",
            from: freq * 2,
            start: at,
            duration: 0.18,
            peak: 0.045,
            attack: 0.012,
            release: 0.08,
          });
        }
        noise({
          start,
          duration: 0.52,
          peak: 0.07,
          attack: 0.16,
          release: 0.2,
          filterType: "bandpass",
          filterFrom: 2400,
          filterTo: 5600,
          q: 2.4,
        });
        break;
      }
      default:
        break;
    }
  }

  function unlock() {
    const ctx = ensureContext();
    if (!ctx) {
      return;
    }
    resumeContext();
  }

  function isMuted() {
    return muted;
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    try {
      if (store && typeof store.setItem === "function") {
        store.setItem(MUTE_KEY, muted ? "true" : "false");
      }
    } catch {
      return muted;
    }
    return muted;
  }

  function setSessionMuted(nextMuted) {
    muted = Boolean(nextMuted);
    return muted;
  }

  function toggleMuted() {
    return setMuted(!muted);
  }

  function play(cue) {
    if (muted || !SOUND_CUES.includes(cue)) {
      return;
    }
    const ctx = ensureContext();
    if (!ctx) {
      return;
    }
    resumeContext();
    const now = typeof ctx.currentTime === "number" ? ctx.currentTime : 0;
    renderCue(cue, now);
  }

  function playEvent(event) {
    const cue = soundForEvent(event);
    if (cue) {
      play(cue);
    }
    return cue;
  }

  function playEvents(events) {
    const cues = soundsForEvents(events);
    if (muted || cues.length === 0) {
      return;
    }
    const ctx = ensureContext();
    if (!ctx) {
      return;
    }
    resumeContext();
    const now = typeof ctx.currentTime === "number" ? ctx.currentTime : 0;
    for (let i = 0; i < cues.length; i += 1) {
      renderCue(cues[i], now + i * STAGGER_SECONDS);
    }
  }

  return {
    unlock,
    isMuted,
    setMuted,
    setSessionMuted,
    toggleMuted,
    play,
    playEvent,
    playEvents,
  };
}
