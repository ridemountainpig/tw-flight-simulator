// Taipei 101 in detail: podium, tapering base with its belt of coins, eight flared tiers of eight floors, crown and spire. Metres, foot at y = 0.
import { Shape, KIND } from '../core/core';
/** Curtain wall of the tower, and light strips that follow the colour of a tier (red channel: tier / 16). Drawn by the TOWER part of the object shader. */
export const WALL = 25,
  STRIP = 26;
export const TIERS = 8,
  FIRST = 118,
  RISE = 33.6,
  /** Half width of a tier at its foot and at its top. */ LOW = 22.4,
  HIGH = 26.6,
  ROOF = FIRST + TIERS * RISE;
/** Outline with the double step cut out of every corner, for half width h and step s. */
const outline = (h: number, s: number) => {
  const c = [
      [h, h - 2 * s],
      [h - s, h - 2 * s],
      [h - s, h - s],
      [h - 2 * s, h - s],
      [h - 2 * s, h],
    ],
    out: number[][] = [];
  for (let k = 0; k < 4; k++)
    for (const [x, z] of c)
      out.push(
        [
          [x, z],
          [-z, x],
          [-x, -z],
          [z, -x],
        ][k],
      );
  return out;
};
type Look = [string | number[], number];
function band(B: Shape, h0: number, h1: number, s0: number, s1: number, y0: number, y1: number, look: Look, v0 = 0) {
  const a = outline(h0, s0),
    b = outline(h1, s1),
    n = a.length;
  B.look(...look);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      p = a[j],
      q = a[i],
      P = b[j],
      Q = b[i],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]) / 2,
      L = Math.hypot(Q[0] - P[0], Q[1] - P[1]) / 2,
      /* the short walls of the corners are told apart by a shift of whole bays */ o = l < 8 ? 440 : 0;
    B.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [Q[0], y1, Q[1]], [P[0], y1, P[1]], [o - l, v0, o + l, v0, o + L, v0 + y1 - y0, o - L, v0 + y1 - y0]);
  }
}
function deck(B: Shape, h: number, s: number, y: number, look: Look, up = 1) {
  const a = outline(h, s);
  B.look(...look);
  for (let i = 0; i < a.length; i++) {
    const p = a[i],
      q = a[(i + 1) % a.length],
      t = up > 0 ? [q, p] : [p, q];
    B.v(0, y, 0, 0, up, 0);
    for (const [x, z] of t) B.v(x, y, z, 0, up, 0, x, z);
  }
}
/** A strip of lamps round an outline. */
function strip(B: Shape, h: number, s: number, y: number, tier: number, t = 0.5) {
  band(B, h, h, s, s, y, y + t, [[tier / 16, 1, 0], STRIP]);
}
const METAL: Look = ['#aab4b0', KIND.paint],
  DARK: Look = ['#59645f', KIND.paint];
/** The four sides, each with x along the face and z out of it. */
const sides = (B: Shape, f: () => void) => {
  for (let k = 0; k < 4; k++) {
    B.push(0, 0, 0, (k * Math.PI) / 2);
    f();
    B.pop();
  }
};
/** Ring in the plane of a face. */
function ring(B: Shape, x: number, y: number, z: number, R: number, r: number, n = 28, from = 0, to = Math.PI * 2, flat = 1) {
  for (let i = 0; i < n; i++) {
    const a = from + ((to - from) * i) / n,
      b = from + ((to - from) * (i + 1)) / n;
    B.tube([x + Math.cos(a) * R, y + Math.sin(a) * R * flat, z], [x + Math.cos(b) * R, y + Math.sin(b) * R * flat, z], r, r, 6, false);
  }
}
/** The ruyi: a cloud-head of two scrolls under a small arch, in metal. */
function ruyi(B: Shape, x: number, y: number, z: number, k: number) {
  B.push(x, y, z).look(...METAL);
  ring(B, -1.75 * k, 0, 0, 0.95 * k, 0.3 * k, 14, -0.4, 4.6);
  ring(B, 1.75 * k, 0, 0, 0.95 * k, 0.3 * k, 14, Math.PI - 4.6, Math.PI + 0.4);
  ring(B, 0, 0.5 * k, 0, 1.7 * k, 0.34 * k, 12, 0.25, Math.PI - 0.25, 0.9);
  B.box(5.6 * k, 0.55 * k, 0.6 * k, 0, -1.5 * k, 0).box(1.1 * k, 1.9 * k, 0.5 * k, 0, -1.2 * k, 0);
  B.pop();
}
export function tower101() {
  const B = new Shape(),
    glass: Look = ['#5f8f86', WALL];
  // podium: the mall with its stepped roofs, skylight and plant
  B.look('#b3b1a8', KIND.stone).box(118, 27, 96, 0, -10, 0);
  B.look('#6f9a92', KIND.glass).box(119, 9, 60, 0, 2, 0).box(84, 9, 97, 0, 2, 0);
  B.look('#c4c2ba', KIND.concrete).box(120, 1.4, 98, 0, 17, 0).box(96, 6, 80, 0, 18.4, 0).box(98, 0.9, 82, 0, 24.4, 0);
  for (const [x, z] of [
    [42, 34],
    [42, -34],
    [-42, 34],
    [-42, -34],
  ])
    B.look('#9aa09c', 0).box(7, 2.4, 5, x, 25.3, z).look('#7a807c', 0).box(5, 0.8, 3, x, 27.7, z);
  // base: twenty-five floors that lean in by about five degrees
  band(B, 31.2, 23.7, 2.6, 2.4, 0, 107, glass);
  for (const y of [25.4, 58, 90]) {
    const h = 31.2 - (7.5 * y) / 107;
    band(B, h + 0.45, h + 0.4, 2.6, 2.6, y, y + 0.9, METAL);
  }
  // belt: louvres, cornices and the four coins
  band(B, 24.6, 24.6, 2.4, 2.4, 107, 108.4, METAL);
  deck(B, 24.6, 2.4, 107, DARK, -1);
  band(B, 23.6, 23.6, 2.4, 2.4, 108.4, 114.5, DARK);
  for (let y = 109; y < 114.4; y += 0.9) band(B, 23.95, 23.95, 2.4, 2.4, y, y + 0.28, METAL);
  band(B, 24.6, 26.2, 2.4, 2.4, 114.5, 116.4, METAL);
  band(B, 26.2, 26.2, 2.4, 2.4, 116.4, FIRST, METAL);
  deck(B, 26.2, 2.4, FIRST, DARK);
  strip(B, 26.35, 2.4, 116.6, 0, 0.55);
  sides(B, () => {
    B.push(0, 106.5, 25.4);
    B.look(...DARK).tube([0, 0, -1.4], [0, 0, 0.2], 6.4, 6.4, 40);
    B.look(...METAL);
    ring(B, 0, 0, 0.35, 6.3, 0.75, 44);
    ring(B, 0, 0, 0.35, 4.9, 0.22, 40);
    for (let q = 0; q < 4; q++) {
      B.push(0, 0, 0.35, 0, 0, (q * Math.PI) / 2);
      B.box(3.9, 0.5, 0.7, 0, 1.75, 0);
      ring(B, 0, 3.35, 0, 0.7, 0.16, 10);
      B.pop();
    }
    B.look([0, 1, 0], STRIP);
    ring(B, 0, 0, 0.75, 5.6, 0.2, 44);
    B.pop();
  });
  // tiers: eight floors each, wider at the top, a cornice with lamps, ruyi in the middle and on the corners
  for (let i = 0; i < TIERS; i++) {
    const y = FIRST + i * RISE,
      top = y + RISE - 2.1,
      tall = RISE - 2.1;
    band(B, LOW, HIGH, 2.3, 2.7, y, top, glass);
    for (let f = 1; f < 8; f++) {
      const t = (f * 4.2) / tall;
      if (t > 0.97) break;
      const h = LOW + (HIGH - LOW) * t;
      band(B, h + 0.32, h + 0.36, 2.3 + 0.4 * t, 2.3 + 0.4 * t, y + f * 4.2 - 0.22, y + f * 4.2 + 0.2, DARK);
    }
    sides(B, () => {
      for (let c = -4; c <= 4; c++)
        B.look(...DARK).tube([c * 4.4 * (LOW / HIGH), y, LOW + 0.15], [c * 4.4, top, HIGH + 0.15], 0.24, 0.24, 4, false);
    });
    band(B, HIGH + 0.35, HIGH + 1.15, 2.7, 2.7, top, top + 0.9, METAL);
    deck(B, HIGH + 0.35, 2.7, top, DARK, -1);
    band(B, HIGH + 1.15, HIGH + 1.15, 2.7, 2.7, top + 0.9, y + RISE, METAL);
    deck(B, HIGH + 1.15, 2.7, y + RISE, ['#4c5a57', KIND.paint]);
    strip(B, HIGH + 1.28, 2.7, top + 1.05, i + 1, 0.6);
    // the foot of the next tier stands in a trough of lamps
    if (i < TIERS - 1) strip(B, LOW + 0.5, 2.3, y + RISE + 0.1, i + 2, 0.45);
    sides(B, () => {
      ruyi(B, 0, top + 1.5, HIGH + 1.5, 1.25);
      B.push(0, 0, 0, Math.PI / 4);
      ruyi(B, 0, top + 1.2, (HIGH - 2.7) * Math.SQRT2 + 1.7, 0.72);
      B.pop();
      B.look(...METAL);
      for (let c = -5; c <= 5; c++) B.box(0.16, 1.2, 0.16, c * 4.2, y + RISE, HIGH + 0.6);
      B.box(44, 0.12, 0.12, 0, y + RISE + 1.2, HIGH + 0.6);
    });
  }
  // crown: the observatory terrace, then the narrow head and its stepped roof
  const c0 = ROOF;
  band(B, 19, 18.2, 1.8, 1.8, c0, c0 + 8.4, glass);
  band(B, 19.4, 19.4, 1.8, 1.8, c0 + 8.4, c0 + 9.8, METAL);
  deck(B, 19.4, 1.8, c0 + 9.8, DARK);
  strip(B, 19.5, 1.8, c0 + 8.8, 9, 0.5);
  band(B, 14.8, 14, 1.6, 1.6, c0 + 9.8, c0 + 37, glass);
  for (let f = 1; f < 7; f++) band(B, 14.95 - f * 0.1, 14.95 - f * 0.1, 1.6, 1.6, c0 + 9.8 + f * 4, c0 + 10.15 + f * 4, DARK);
  band(B, 14.4, 15.6, 1.6, 1.6, c0 + 37, c0 + 38.6, METAL);
  deck(B, 15.6, 1.6, c0 + 38.6, DARK);
  strip(B, 15.7, 1.6, c0 + 37.9, 9, 0.5);
  band(B, 11.6, 10.6, 1.3, 1.3, c0 + 38.6, c0 + 47, glass);
  band(B, 11.2, 11.9, 1.3, 1.3, c0 + 47, c0 + 48.2, METAL);
  deck(B, 11.9, 1.3, c0 + 48.2, DARK);
  strip(B, 12, 1.3, c0 + 47.6, 9, 0.45);
  band(B, 7.6, 6.6, 0.9, 0.9, c0 + 48.2, c0 + 56, glass);
  band(B, 7.1, 7.7, 0.9, 0.9, c0 + 56, c0 + 57, METAL);
  deck(B, 7.7, 0.9, c0 + 57, DARK);
  strip(B, 7.8, 0.9, c0 + 56.4, 9, 0.4);
  // spire: a stem of stacked collars that thins out to the lamp at 508 m
  let y = c0 + 57,
    r = 3.6;
  B.look('#c3c9c6', KIND.paint).tube([0, y, 0], [0, y + 7, 0], 5.2, r, 24);
  y += 7;
  const N = 11,
    step = (498 - y) / N;
  for (let i = 0; i < N; i++) {
    const q = r * (1 - 0.055 * (i + 1) - 0.02);
    B.look('#c3c9c6', KIND.paint).tube([0, y, 0], [0, y + step * 0.8, 0], r * 0.82, q * 0.8, 20);
    B.look('#d9dddb', KIND.paint)
      .tube([0, y + step * 0.76, 0], [0, y + step * 0.86, 0], q * 0.9, q * 1.12, 20)
      .tube([0, y + step * 0.86, 0], [0, y + step, 0], q * 1.12, q * 0.82, 20);
    B.look([10 / 16, 1, 0], STRIP).tube([0, y + step * 0.68, 0], [0, y + step * 0.76, 0], q * 0.95, q * 0.95, 20, false);
    y += step;
    r = q;
  }
  B.look('#d8dcdc', 0).tube([0, 498, 0], [0, 505.6, 0], 0.55, 0.3, 10);
  B.look('#ff3b2a', KIND.light).tube([0, 505.6, 0], [0, 508, 0], 0.7, 0.45, 10);
  return B;
}
