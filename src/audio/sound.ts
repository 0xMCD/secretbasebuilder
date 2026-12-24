/**
 * Procedural sound: every effect is synthesized with WebAudio oscillators +
 * filtered noise — no audio files, nothing to download. One shared context,
 * created lazily on the first user gesture (browser autoplay rules), with a
 * master gain and a persisted mute toggle.
 *
 * Sounds are short and soft on purpose: this is a sandbox kids leave running.
 */

const MUTE_KEY = 'secret-base-builder:muted';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = readMuted();
const listeners = new Set<() => void>();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(m: boolean): void {
  muted = m;
  try {
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    // storage blocked: mute still works for this session
  }
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.7, ctx.currentTime, 0.02);
  for (const l of listeners) l();
}

export function onMuteChange(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Call from any user gesture: creates/resumes the context (autoplay policy). */
export function unlockAudio(): void {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.7;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function ready(): AudioContext | null {
  if (!ctx || !master || muted || ctx.state !== 'running') return null;
  return ctx;
}

/** A pitched blip with an attack/decay envelope, optional pitch glide. */
function tone(
  freq: number,
  dur: number,
  opts: { type?: OscillatorType; vol?: number; glide?: number; delay?: number } = {},
): void {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + (opts.delay ?? 0);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (opts.glide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * opts.glide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.vol ?? 0.2, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master!);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** A burst of band-filtered noise (thumps, whooshes, steam, footsteps). */
function noise(
  dur: number,
  opts: { freq?: number; q?: number; vol?: number; delay?: number; sweepTo?: number; type?: BiquadFilterType } = {},
): void {
  const c = ready();
  if (!c || !noiseBuf) return;
  const t = c.currentTime + (opts.delay ?? 0);
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = opts.type ?? 'bandpass';
  f.frequency.setValueAtTime(opts.freq ?? 800, t);
  if (opts.sweepTo) f.frequency.exponentialRampToValueAtTime(opts.sweepTo, t + dur);
  f.Q.value = opts.q ?? 1;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.vol ?? 0.2, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master!);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

/** Rate limiter so ambient sounds never pile up. */
const lastPlayed = new Map<string, number>();
function throttle(key: string, ms: number): boolean {
  const now = performance.now();
  if (now - (lastPlayed.get(key) ?? -Infinity) < ms) return false;
  lastPlayed.set(key, now);
  return true;
}

export const sfx = {
  /** A room lands: soft thud + wooden knock. */
  place(): void {
    if (!throttle('place', 60)) return;
    noise(0.18, { freq: 180, q: 0.8, vol: 0.5, type: 'lowpass' });
    tone(110, 0.16, { type: 'triangle', vol: 0.25, glide: 0.6 });
    tone(520, 0.05, { type: 'square', vol: 0.04, delay: 0.01 });
  },
  /** A room moves to a new spot. */
  move(): void {
    if (!throttle('place', 60)) return;
    noise(0.12, { freq: 260, q: 0.8, vol: 0.35, type: 'lowpass' });
    tone(150, 0.1, { type: 'triangle', vol: 0.18, glide: 0.7 });
  },
  /** A room is removed: puff of air. */
  remove(): void {
    if (!throttle('remove', 60)) return;
    noise(0.28, { freq: 1800, q: 0.7, vol: 0.25, sweepTo: 300 });
    tone(330, 0.18, { type: 'sine', vol: 0.08, glide: 0.5 });
  },
  /** Dropped somewhere it doesn't fit: gentle "nope" (never harsh). */
  invalid(): void {
    if (!throttle('invalid', 150)) return;
    tone(220, 0.09, { type: 'square', vol: 0.06 });
    tone(175, 0.12, { type: 'square', vol: 0.06, delay: 0.1 });
  },
  /** Tap/select. */
  tap(): void {
    if (!throttle('tap', 50)) return;
    tone(880, 0.05, { type: 'sine', vol: 0.06, glide: 1.3 });
  },
  /** Elevator arrives. */
  ding(): void {
    if (!throttle('ding', 2500)) return;
    tone(1318, 0.5, { type: 'sine', vol: 0.06 });
    tone(1046, 0.7, { type: 'sine', vol: 0.05, delay: 0.16 });
  },
  /** A soft footstep (throttled hard; only played when zoomed in). */
  footstep(): void {
    if (!throttle('step', 280)) return;
    noise(0.05, { freq: 900 + Math.random() * 400, q: 2, vol: 0.035 });
  },
  /** Down the fireman pole: a falling whoosh. */
  slide(): void {
    if (!throttle('slide', 900)) return;
    noise(0.7, { freq: 1800, q: 1.2, vol: 0.09, sweepTo: 300 });
    tone(720, 0.6, { type: 'sine', vol: 0.05, glide: 0.35 });
  },
  /** A bookcase swinging on old hinges. */
  creak(): void {
    if (!throttle('creak', 700)) return;
    tone(150, 0.32, { type: 'sawtooth', vol: 0.025, glide: 1.5 });
    noise(0.3, { freq: 420, q: 3, vol: 0.06, delay: 0.05 });
  },
  /** A spade biting into dirt. */
  dig(): void {
    noise(0.14, { freq: 420, q: 0.8, vol: 0.4, type: 'lowpass' });
    noise(0.1, { freq: 2200, q: 1.5, vol: 0.08, delay: 0.03 });
    tone(140, 0.09, { type: 'triangle', vol: 0.14, glide: 0.6 });
  },
  /** Treasure! A bright little ta-da. */
  treasure(): void {
    if (!throttle('treasure', 300)) return;
    noise(0.2, { freq: 300, q: 0.8, vol: 0.35, type: 'lowpass' });
    [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.11, delay: 0.08 + i * 0.07 }));
    tone(2093, 0.6, { type: 'sine', vol: 0.05, delay: 0.38 });
  },
  /** Gems into the purse: a quick run of chimes, longer for a big pile. */
  gems(n: number): void {
    const run = [1047, 1319, 1568, 2093, 2637].slice(0, Math.min(5, 1 + Math.ceil(n / 3)));
    run.forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.09, delay: i * 0.055 }));
  },
  /** A resident tips a load into the vault. */
  gemsIn(): void {
    if (!throttle('gemsin', 500)) return;
    [1319, 1760].forEach((f, i) => tone(f, 0.14, { type: 'triangle', vol: 0.045, delay: i * 0.07 }));
  },
  /** A resident leaves a gem behind. */
  gemDrop(): void {
    if (!throttle('gemdrop', 400)) return;
    tone(1760, 0.09, { type: 'sine', vol: 0.035, glide: 1.25 });
  },
  /** Ding-dong: someone's at the hatch. */
  doorbell(): void {
    tone(660, 0.7, { type: 'sine', vol: 0.14 });
    tone(524, 0.9, { type: 'sine', vol: 0.14, delay: 0.38 });
  },
  /** Delivery drone passing over. */
  drone(): void {
    tone(120, 4.6, { type: 'sawtooth', vol: 0.035, glide: 1.25 });
    tone(181, 4.6, { type: 'triangle', vol: 0.05, glide: 1.2 });
  },
  bark(): void {
    if (!throttle('bark', 200)) return;
    for (const d of [0, 0.2]) {
      tone(430, 0.1, { type: 'square', vol: 0.06, glide: 0.55, delay: d });
      noise(0.08, { freq: 900, q: 1.2, vol: 0.12, delay: d });
    }
  },
  /** A wish on a falling star. */
  wish(): void {
    if (!throttle('wish', 120)) return;
    [1568, 1976, 2637, 3136].forEach((f, i) => tone(f, 0.5, { type: 'sine', vol: 0.05, delay: i * 0.06 }));
  },
  /** Official stamp on an official report. */
  stamp(): void {
    noise(0.12, { freq: 260, q: 0.8, vol: 0.4, type: 'lowpass' });
    tone(880, 0.25, { type: 'triangle', vol: 0.08, delay: 0.2 });
    tone(1175, 0.35, { type: 'triangle', vol: 0.08, delay: 0.32 });
  },
  /** Submarine sonar: ping… ping… */
  sonar(): void {
    for (let i = 0; i < 3; i++) tone(1040, 1.1, { type: 'sine', vol: 0.1 - i * 0.03, glide: 0.92, delay: i * 1.1 });
  },
  /** Rocket test-fire: countdown beeps, then a long roar. */
  rocket(): void {
    for (let i = 0; i < 3; i++) tone(660, 0.12, { type: 'square', vol: 0.07, delay: i * 0.8 });
    tone(990, 0.3, { type: 'square', vol: 0.08, delay: 2.4 });
    noise(3.4, { freq: 120, q: 0.5, vol: 0.45, delay: 2.4, type: 'lowpass' });
    noise(3.0, { freq: 1400, q: 0.4, vol: 0.12, delay: 2.5, sweepTo: 500 }); // steam hiss
  },
  /** Disco party: a little four-on-the-floor loop with a bassline. */
  disco(seconds: number): void {
    const beat = 0.42;
    const bass = [110, 110, 165, 147];
    for (let b = 0; b < Math.floor(seconds / beat); b++) {
      const d = b * beat;
      tone(60, 0.12, { type: 'sine', vol: 0.22, glide: 0.5, delay: d }); // kick
      if (b % 2 === 1) noise(0.08, { freq: 6000, q: 0.8, vol: 0.05, delay: d, type: 'highpass' }); // hat
      tone(bass[b % 4], beat * 0.8, { type: 'triangle', vol: 0.08, delay: d });
      if (b % 4 === 0) {
        const chord = [440, 554, 659];
        chord.forEach((f, i) => tone(f, 0.18, { type: 'square', vol: 0.025, delay: d + 0.21 + i * 0.01 }));
      }
    }
  },
  /** Aquarium feeding: bubbly blips. */
  bubbles(): void {
    for (let i = 0; i < 10; i++) tone(500 + Math.random() * 700, 0.08, { vol: 0.05, glide: 1.8, delay: i * 0.18 + Math.random() * 0.1 });
  },
  /** Trampoline: springy boings. */
  boing(): void {
    for (let i = 0; i < 4; i++) tone(180, 0.35, { type: 'sine', vol: 0.12, glide: 2.6, delay: i * 0.9 });
  },
  /** Challenge complete: rising arpeggio. */
  fanfare(): void {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, { type: 'triangle', vol: 0.12, delay: i * 0.11 }));
    tone(1568, 0.5, { type: 'sine', vol: 0.06, delay: 0.46 });
  },
};
