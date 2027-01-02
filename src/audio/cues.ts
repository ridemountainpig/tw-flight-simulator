// The short sounds of a flight deck: warnings, tones and switches. All of them are worked out here, sample by sample; nothing is recorded.
const TAU = Math.PI * 2,
  sin = (f: number, t: number) => Math.sin(TAU * f * t),
  /** Decay that starts at t = 0. */
  fade = (t: number, k: number) => (t < 0 ? 0 : Math.exp(-t * k)),
  /** Soft edges, so that a tone does not click at either end. */
  gate = (t: number, d: number, e = 0.006) => (t < 0 || t > d ? 0 : Math.min(1, t / e, (d - t) / e)),
  /** A reedy tone, as from a small warning loudspeaker. */
  reed = (f: number, t: number) => (sin(f, t) + sin(f * 3, t) * 0.34 + sin(f * 5, t) * 0.16) * 0.75,
  bell = (f: number, t: number, k: number) =>
    t < 0
      ? 0
      : (sin(f, t) * fade(t, k) + sin(f * 2.01, t) * 0.4 * fade(t, k * 1.7) + sin(f * 3.03, t) * 0.18 * fade(t, k * 3)) *
        Math.min(1, t * 700),
  /** One contact closing: a burst of noise and the ring of the housing. */
  snap = (t: number, n: number, f: number, k: number, body = 0.5) =>
    t < 0 ? 0 : (n * (1 - body) + sin(f, t) * body) * fade(t, k) * Math.min(1, t * 4000),
  tune = (t: number, notes: number[], step: number, on = 0.86) => {
    const i = Math.floor(t / step);
    return i < 0 || i >= notes.length || !notes[i] ? 0 : reed(notes[i], t) * gate(t - i * step, step * on, 0.004);
  };

interface Cue {
  /** Seconds. */
  d: number;
  /** Peak level it is played at. */
  level: number;
  /** Sample at t seconds; n is white noise and s the same noise with the edge taken off. */
  draw: (t: number, n: number, s: number) => number;
}
const cue = (d: number, level: number, draw: Cue['draw']): Cue => ({ d, level, draw });

const CUES = {
  // ---------- autopilot and altitude ----------
  /** Airbus and ATR: the "cavalry charge". */
  charge: cue(1.5, 0.15, (t) =>
    tune(t, [784, 784, 784, 1047, 1047, 784, 1047, 1047, 0, 784, 784, 784, 1047, 1047, 784, 1047, 1047], 0.086),
  ),
  /** Boeing: a rising wail. */
  wail: cue(1.44, 0.125, (t) => {
    const q = 0.36,
      u = t % q,
      a = 520,
      r = 3.1; // the pitch climbs evenly, so the phase is its integral
    return Math.tanh(1.6 * Math.sin((TAU * a * (Math.exp(r * u) - 1)) / r)) * gate(u, q, 0.012) * 0.8;
  }),
  /** Business jets, propeller aircraft and helicopters: a two-tone warble. */
  warble: cue(1.05, 0.11, (t) => tune(t, [1050, 790, 1050, 790, 1050, 790, 1050], 0.15, 0.96)),
  /** Three clicks: the automatics have changed what they do. */
  clicks: cue(0.62, 0.3, (t, n) => [0, 0.2, 0.4].reduce((v, a) => v + snap(t - a, n, 1900, 210, 0.55), 0)),
  /** Coming up to the selected altitude: a C major chord. */
  chord: cue(
    1.35,
    0.13,
    (t) => [523.25, 659.26, 783.99].reduce((v, f) => v + sin(f, t) + sin(f * 2, t) * 0.22, 0) * gate(t, 1.35, 0.03) * 0.28,
  ),
  tone: cue(0.75, 0.1, (t) => (sin(960, t) + sin(1920, t) * 0.18) * gate(t, 0.75, 0.02) * 0.85),
  // ---------- warnings ----------
  /** One caution chime. */
  chime: cue(1.1, 0.15, (t) => bell(988, t, 4.2)),
  /** One stroke of the continuous repetitive chime; the next follows while the warning lasts. */
  ding: cue(0.5, 0.17, (t) => bell(1175, t, 7)),
  /** Boeing caution beeper. */
  beeper: cue(0.62, 0.11, (t) => tune(t, [1480, 1480, 1480, 1480], 0.15, 0.55)),
  /** Boeing warning siren, high and low. */
  siren: cue(1, 0.115, (t) => tune(t, [930, 620], 0.5, 0.98)),
  /** Fire bell: a hammer going between two gongs. */
  fire: cue(1, 0.17, (t) => {
    const step = 1 / 22;
    let v = 0;
    for (let i = Math.max(0, Math.floor(t / step) - 5); i * step <= t; i++) v += bell(i % 2 ? 1610 : 1890, t - i * step, 17) * 0.6;
    return v * gate(t, 1, 0.01);
  }),
  /** Overspeed clacker. */
  clack: cue(0.6, 0.3, (t, n, s) => {
    const u = t % 0.12;
    return snap(u, n * 0.4 + s, 1250, 95, 0.5) + snap(u - 0.045, n * 0.3 + s, 880, 110, 0.5) * 0.7;
  }),
  /** Stall "cricket". */
  cricket: cue(0.5, 0.13, (t) => {
    const u = t % 0.25;
    return Math.tanh(2 * sin(2350, t)) * (0.5 + 0.5 * Math.tanh(4 * sin(62, t))) * gate(u, 0.17, 0.004) * 0.8;
  }),
  /** Birds against the airframe and into a fan: thuds, then the bang of a surging engine. */
  birds: cue(
    1.5,
    0.75,
    (t, n, s) =>
      snap(t, s, 120, 26, 0.9) +
      snap(t - 0.09, s, 95, 30, 0.9) * 0.8 +
      snap(t - 0.16, s, 140, 34, 0.9) * 0.6 +
      [0.34, 0.62, 0.95].reduce((v, a) => v + snap(t - a, n * 0.7 + s, 74, 15, 0.7), 0) +
      (t > 0.34 ? s * 0.5 * Math.exp(-(t - 0.34) * 2.6) : 0),
  ),
  /** Gear not down. */
  horn: cue(1, 0.12, (t) => Math.tanh(2.4 * (sin(312, t) + 0.5 * sin(318, t))) * gate(t, 0.92, 0.015) * 0.8),
  // ---------- switches: each has its own weight in the hand ----------
  /** Lit push button: in, and back out. */
  button: cue(0.16, 0.24, (t, n, s) => snap(t, n * 0.5 + s, 1500, 300, 0.45) + snap(t - 0.075, n * 0.5 + s, 2100, 380, 0.4) * 0.5),
  /** Rubber key of a management unit or radio. */
  key: cue(0.07, 0.13, (t, n, s) => snap(t, s, 720, 170, 0.6) + snap(t - 0.028, n, 2600, 600, 0.3) * 0.25),
  /** Metal toggle going over its spring. */
  toggle: cue(0.12, 0.3, (t, n) => snap(t, n, 3100, 420, 0.4) * 0.45 + snap(t - 0.018, n, 1750, 230, 0.55)),
  /** One detent of a rotary knob. */
  detent: cue(0.05, 0.13, (t, n) => snap(t, n, 3400, 620, 0.5)),
  /** Knob pushed or pulled. */
  push: cue(0.14, 0.2, (t, n, s) => snap(t, s, 950, 210, 0.6) + snap(t - 0.06, n * 0.5 + s, 1300, 280, 0.5) * 0.55),
  /** Guard lifted, then the button under it. */
  cover: cue(
    0.3,
    0.26,
    (t, n, s) => snap(t, s, 640, 130, 0.45) * 0.7 + snap(t - 0.05, n, 2400, 300, 0.3) * 0.3 + snap(t - 0.17, n * 0.5 + s, 1500, 280, 0.45),
  ),
  /** Flap or speed brake lever: out of one gate, along the quadrant, into the next. */
  gate: cue(
    0.34,
    0.32,
    (t, n, s) => snap(t, s, 520, 120, 0.5) * 0.6 + s * 0.1 * gate(t - 0.04, 0.15, 0.05) + snap(t - 0.2, n * 0.4 + s, 390, 75, 0.6),
  ),
  /** Landing gear lever: pulled out of its detent and down against the stop. */
  gear: cue(
    0.42,
    0.42,
    (t, n, s) =>
      snap(t, n * 0.5 + s, 820, 150, 0.4) * 0.5 + s * 0.12 * gate(t - 0.05, 0.16, 0.05) + snap(t - 0.23, n * 0.3 + s, 210, 42, 0.7),
  ),
  /** Parking brake: a ratchet and a thud. */
  brake: cue(0.4, 0.3, (t, n, s) => {
    let v = snap(t - 0.24, s, 180, 45, 0.7);
    for (let i = 0; i < 5; i++) v += snap(t - i * 0.04, n, 1900 - i * 90, 330, 0.4) * 0.4;
    return v;
  }),
  /** Contactors pulling in as a bus gets power. */
  relay: cue(
    0.3,
    0.3,
    (t, n, s) =>
      snap(t, n * 0.3 + s, 340, 80, 0.6) + snap(t - 0.07, n * 0.4 + s, 520, 120, 0.5) * 0.6 + snap(t - 0.16, s, 430, 100, 0.5) * 0.35,
  ),
  /** One stroke of the wiper across the glass and the knock at its end. */
  wiper: cue(0.62, 0.11, (t, n, s) => s * 0.55 * gate(t, 0.5, 0.2) * (0.8 + 0.2 * sin(31, t)) + snap(t - 0.5, s, 130, 40, 0.75)),
} satisfies Record<string, Cue>;
export type CueName = keyof typeof CUES;
export const levelOf = (name: CueName) => CUES[name].level;
export const NAMES = Object.keys(CUES) as CueName[];

/** One cue as samples with a peak of 1. The noise comes from a fixed seed, so a switch sounds the same every time. */
export function draw(name: CueName, rate: number) {
  const c: Cue = CUES[name],
    out = new Float32Array(Math.ceil(c.d * rate));
  let seed = 22695477,
    soft = 0,
    top = 0;
  for (let i = 0; i < out.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const n = seed / 2147483648;
    soft += (n - soft) * 0.22;
    top = Math.max(top, Math.abs((out[i] = c.draw(i / rate, n, soft * 2.2))));
  }
  const tail = Math.min(out.length, Math.round(rate * 0.004));
  for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, (out.length - 1 - i) / tail) / (top || 1);
  return out;
}

/** What a command sounds like when it comes from a key or a panel button instead of a switch in the cockpit. */
const LEVERS: Record<string, CueName> = {
  gear: 'gear',
  flapsDown: 'gate',
  flapsUp: 'gate',
  flaps: 'gate',
  spoilers: 'gate',
  arm: 'gate',
  park: 'brake',
  propBrake: 'brake',
  cl: 'toggle',
  pcl: 'gate',
  master: 'toggle',
  mode: 'push',
  managed: 'push',
  navMode: 'push',
  altMode: 'push',
  hdgMode: 'push',
};
const TURNED = ['selSpd', 'selHdg', 'selAlt', 'selVs', 'baro', 'tune', 'trim', 'ndMode', 'spoiler'];
export const commandCue = (k: string): CueName => LEVERS[k] ?? (TURNED.includes(k) ? 'detent' : 'button');
/** What a switch of a panel sounds like under the finger. */
export const switchCue = (i: { k?: string; cover?: unknown; guard?: unknown; face?: string }): CueName =>
  i.k === 'toggle' ? 'toggle' : i.k === 'knob' ? 'push' : i.cover || i.guard ? 'cover' : i.face === '#15181a' ? 'key' : 'button';
