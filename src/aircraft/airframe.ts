// The airliners, built from section tables: fuselage, windscreen, wings with slats, flaps and spoilers cut out, nacelles, pylons, tail and landing gear.
import { cessna } from './airframe-cessna';
import { FRAMES } from './airframe-data';
import { nacelles, pods } from './airframe-engines';
import { V, clamp, mix, Shape } from '../core/core';
import type { AircraftType, Vec } from '../core/domain';
import { belly, finFoot, tailEnd, pane as glazing, lens, skinWork } from './fine';

export const LOOK = { hull: 10, pane: 11, wing: 12, chrome: 13, war: 20, hawk: 21 };
const both = (l) => l.flatMap((p: Vec) => [p, [-p[0], ...p.slice(1)]]);
/** Smooth values along a table, in the square root of the distance from the nose so that the tip comes out round. */
export function curve(rows, key) {
  const x = rows.map(key),
    n = x.length,
    d = [],
    c = rows[0].length,
    M = Array.from({ length: c }, () => []);
  for (let j = 1; j < c; j++) {
    for (let i = 0; i < n - 1; i++) d[i] = (rows[i + 1][j] - rows[i][j]) / (x[i + 1] - x[i]);
    M[j][0] = d[0];
    M[j][n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) M[j][i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  }
  return (at: number) => {
    let i = 0;
    while (i < n - 2 && x[i + 1] < at) i++;
    const h = x[i + 1] - x[i],
      t = clamp((at - x[i]) / h, 0, 1),
      a = t * t * (3 - 2 * t),
      out = [0];
    for (let j = 1; j < c; j++)
      out[j] = rows[i][j] + (rows[i + 1][j] - rows[i][j]) * a + h * (M[j][i] * t * (1 - t) ** 2 - M[j][i + 1] * t * t * (1 - t));
    return out;
  };
}
/** Measures of an airliner body: the cross-section and skin position at any station. */
export class Frame {
  F: any;
  type: AircraftType;
  rib: (at: number) => number[];
  end: any;
  span: (at: number) => number[];
  constructor(type: AircraftType) {
    this.F = FRAMES[type.id];
    this.type = type;
    const F = this.F,
      t = F.tip,
      a = F.body[0],
      y = (a[2] + a[3]) / 2,
      rows = [[t, 0.004, y - 0.004, y + 0.004, y], ...F.body];
    this.rib = curve(rows, (r: number) => Math.sqrt(Math.max(0, t - r[0])));
    this.end = F.body[F.body.length - 1][0];
    this.span = curve(
      F.wing.map((r) => [...r]),
      (r: number) => r[0],
    );
  }
  /** Point of the skin. Turn is measured from the top, positive to the left side. */
  skin(z: number, turn: number, off = 0) {
    const [, w, b, t, c] = this.rib(Math.sqrt(Math.max(0, this.F.tip - z))),
      e = this.F.pow ?? 1,
      sq = (v: number) => (e === 1 ? v : Math.sign(v) * Math.abs(v) ** e),
      s = sq(Math.sin(turn)),
      k = sq(Math.cos(turn)),
      h = k > 0 ? t - c : c - b,
      l = Math.hypot(s / w, k / h) || 1;
    return [w * s + (off * s) / w / l, c + h * k + (off * k) / h / l, z];
  }
  /** Turn at which the upper or lower side reaches a height, or a distance from the middle. */
  atY(z: number, y: number) {
    const [, , b, t, c] = this.rib(Math.sqrt(Math.max(0, this.F.tip - z)));
    return Math.acos(clamp((y - c) / (y > c ? t - c : c - b), -1, 1));
  }
  atX(z: number, x: number) {
    const [, w] = this.rib(Math.sqrt(Math.max(0, this.F.tip - z)));
    return Math.asin(clamp(x / w, -1, 1));
  }
  crown(y: number) {
    let a = this.F.tip,
      b = Math.min(8, this.F.tip - 5);
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      if (this.rib(Math.sqrt(this.F.tip - m))[3] > y) b = m;
      else a = m;
    }
    return a;
  }
  /** Wing section: leading edge, trailing edge, height, thickness and the line it stands along, for a distance out. */
  station(x: number) {
    const T = this.F.wing,
      n = T.length;
    let i = 0;
    while (i < n - 2 && T[i + 1][0] < x) i++;
    const a = T[i],
      b = T[i + 1],
      t = (x - a[0]) / (b[0] - a[0]),
      l = (j: number) => a[j] + (b[j] - a[j]) * t;
    const y = this.span(Math.min(x, T[n - 1][0]))[3];
    return { x, le: l(1), te: l(2), y: x > T[n - 1][0] ? l(3) : y, k: l(4), up: 0 };
  }
}
/** Smooth surface over two parameters. */
export function sheet(B: Shape, nu: number, nv: number, f, uv: (...a: any[]) => number[] = () => [0, 0], hole = null) {
  const P = [],
    N = [],
    T = [],
    e = 1e-3;
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu,
        v = j / nv,
        p = f(u, v),
        u0 = Math.max(0, u - e),
        u1 = Math.min(1, u + e),
        v0 = Math.max(0, v - e),
        v1 = Math.min(1, v + e),
        a = f(u0, v),
        b = f(u1, v),
        c = f(u, v0),
        d = f(u, v1),
        A = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        C = [d[0] - c[0], d[1] - c[1], d[2] - c[2]],
        n = [A[1] * C[2] - A[2] * C[1], A[2] * C[0] - A[0] * C[2], A[0] * C[1] - A[1] * C[0]],
        l = Math.hypot(...n) || 1;
      P.push(p);
      N.push([n[0] / l, n[1] / l, n[2] / l]);
      T.push(uv(u, v, p));
    }
  const w = nu + 1;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      if (hole && hole(f((i + 0.5) / nu, (j + 0.5) / nv))) continue;
      for (const k of [0, 1, w + 1, 0, w + 1, w]) {
        const q = j * w + i + k;
        B.v(...(P[q] as [any, any, any]), ...(N[q] as [any, any, any]), ...T[q]);
      }
    }
  return B;
}
export const foil = (u: number, k: number) =>
  5 * k * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1021 * u ** 4);
/** Height of the upper (1) or lower (-1) face of a wing section, in chords. */
export const face = (u: number, k: number, s: number) =>
  (s > 0 ? foil(u, k) * 1.12 : -foil(u, k) * 0.88) +
  0.018 * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (u < 0.87 ? 1 : (1 - u) / 0.13) +
  0.035 * (0.5 - u);
export const on = (q, u: number | string | number, s: number) => {
  const c = q.le - q.te,
    h = face(u as any, q.k, s) * c,
    a = q.up ?? 0;
  return [q.x - Math.sin(a) * h, q.y + 0.02 * c + Math.cos(a) * h, q.le - (u as any) * c];
};
const rounding = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);

/** Where each moving surface lies on the wing: name, from, to (half spans), and share of the chord it takes. */
export const LIGHT_CUTS = [
  ['flap', 0.105, 0.485, 0.75],
  ['aileron', 0.495, 0.93, 0.75],
];
export const CUTS = [
    ['flap', 0.135, 0.37, 0.72],
    ['flap', 0.375, 0.73, 0.73],
    ['aileron', 0.745, 0.93, 0.74],
  ],
  SPOIL = [
    [0.2, 0.31],
    [0.4, 0.495],
    [0.5, 0.595],
    [0.6, 0.695],
  ],
  SLATS = [
    [0.17, 0.29],
    [0.37, 0.53],
    [0.535, 0.69],
    [0.695, 0.83],
    [0.835, 0.95],
  ];

/** High wing turboprop: two flaps and an aileron each side, one roll spoiler, no slats. */
const PROP_CUTS = [
    ['flap', 0.112, 0.268, 0.7],
    ['flap', 0.352, 0.715, 0.7],
    ['aileron', 0.73, 0.985, 0.7],
  ],
  PROP_SPOIL = [[0.6, 0.705]];
/** Low wing twin turboprop: flap inboard and outboard of each nacelle, long aileron. */
const TWIN_CUTS = [
  ['flap', 0.112, 0.245, 0.74],
  ['flap', 0.385, 0.63, 0.74],
  ['aileron', 0.645, 0.95, 0.74],
];
const cutsOf = (T: AircraftType) => (T.prop ? LIGHT_CUTS : T.turbo ? (T.light ? TWIN_CUTS : PROP_CUTS) : CUTS);

/** The complete outside of an airliner. `lite` gives the simpler shape used far away. */
export function hull(type: AircraftType, lite = false) {
  if (type.prop) return cessna(type, lite);
  const G = new Frame(type),
    F = G.F,
    B = new Shape(),
    R = Math.max(...F.body.map((r: number) => r[1])),
    L = F.tip - G.end,
    half = F.wing[F.wing.length - 1][0],
    big = R > 2.5 ? 1.45 : 1,
    S = (n: number) => Math.max(2, Math.round(n * (lite ? 0.45 : 1)));
  const zAt = (v: number) => F.tip - (v < 0.42 ? (v / 0.42) ** 2 * L * 0.3 : L * (0.3 + (0.7 * (v - 0.42)) / 0.58));
  for (const s of [1, -1]) {
    B.look([s > 0 ? 1 : 0, 0, 0], LOOK.hull);
    sheet(
      B,
      S(30),
      S(84),
      (u, v) => {
        const p = G.skin(zAt(v), Math.PI * u);
        return [p[0] * s, p[1], p[2]];
      },
      (u, v, p) => [p[2], p[1]],
    );
  }
  // Belly fairing over the wing box
  if (type.biz) belly(B, G, S);
  else {
    const [z0, z1, w, y] = F.fair;
    for (const s of [1, -1]) {
      B.look([s > 0 ? 1 : 0, 0.25, 0], LOOK.hull);
      sheet(
        B,
        S(18),
        S(26),
        (u, v) => {
          const z = z0 + (z1 - z0) * v,
            k = Math.min(1, Math.sin(Math.PI * clamp(v, 0, 1)) ** 0.42 * 1.04),
            a = (u * Math.PI) / 2,
            q = 0.62,
            top = -R * 0.42,
            W = w * (0.6 + 0.4 * k),
            H = (top - y) * (0.72 + 0.28 * k);
          return [s * W * Math.cos(a) ** q, top - H * Math.sin(a) ** q, z];
        },
        (u, v, p) => [p[2], p[1]],
      );
    }
  }
  // Windscreen and side windows, laid on the skin
  {
    const { sill, roof, k, panes, mask, frame } = F.glass,
      zb = G.crown(sill),
      zt = G.crown(roof),
      P = [],
      X = (z: number, x: number) => [z, G.atX(z, x)],
      Y = (z: number, y: number) => [z, G.atY(z, y)];
    const fb = zb - 0.36 * k,
      ft = zt - 0.05 * k,
      yb = G.skin(fb, G.atX(fb, 0.74 * k))[1],
      yt = G.skin(ft, G.atX(ft, 0.64 * k))[1];
    P.push([X(zb - 0.02, 0.035), X(fb, 0.74 * k), X(ft, 0.64 * k), X(zt + 0.02, 0.035)]);
    if (panes === 3)
      P.push(
        [Y(fb - 0.08 * k, yb - 0.02), Y(fb - 0.86 * k, yb - 0.1 * k), Y(ft - 0.78 * k, yt - 0.06 * k), Y(ft - 0.09 * k, yt - 0.01)],
        [Y(fb - 0.93 * k, yb - 0.1 * k), Y(fb - 1.5 * k, yb - 0.05 * k), Y(ft - 1.18 * k, yt - 0.2 * k), Y(ft - 0.85 * k, yt - 0.07 * k)],
      );
    else
      P.push([Y(fb - 0.08 * k, yb - 0.02), Y(fb - 1.35 * k, yb - 0.06 * k), Y(ft - 0.95 * k, yt - 0.1 * k), Y(ft - 0.09 * k, yt - 0.01)]);
    for (const s of [1, -1])
      P.forEach((c, i) => {
        const at = (u: number, v: number, g: number, off: number) => {
          u = u * (1 + 2 * g) - g;
          v = v * (1 + 2 * g) - g;
          const a = [mix(c[0][0], c[1][0], u), mix(c[0][1], c[1][1], u)],
            b = [mix(c[3][0], c[2][0], u), mix(c[3][1], c[2][1], u)],
            p = G.skin(mix(a[0], b[0], v), mix(a[1], b[1], v), off);
          return [p[0] * s, p[1], p[2]];
        };
        const n = S(type.biz ? 16 : 9);
        if (type.biz) {
          glazing(B, at, n, frame, k, lite, i ? 7 : 9);
          if (i === 0 && !lite && type.turbo) {
            const w = (u: number, v: number) => at(u, v, 0, 0.035);
            B.look('#15171a', 0).tube(w(0.1, -0.05), w(0.62, 0.07), 0.007, 0.005, 6).tube(w(0.26, 0.05), w(0.84, 0.06), 0.006, 0.006, 6);
          }
          return;
        }
        B.look(mask ? '#0b0c0d' : (frame ?? '#2b2f33'), 0);
        sheet(B, n, n, (u, v) => at(u, v, mask ? 0.13 : 0.075, 0.008));
        B.look('#0e1417', LOOK.pane);
        sheet(B, n, n, (u, v) => at(u, v, 0, 0.018));
        if (i === 0 && !lite) {
          const w = (u: number, v: number) => at(u, v, 0, 0.045);
          B.look('#15171a', 0)
            .tube(w(0.12, -0.06), w(0.72, 0.1), 0.014 * k, 0.01 * k, 6)
            .tube(w(0.3, 0.09), w(0.86, 0.1), 0.012 * k, 0.012 * k, 6);
        }
      });
  }
  for (const s of [1, -1]) {
    const m = (p) => [p[0] * s, p[1], p[2]];
    planks(B, G, s, half, cutsOf(type), S, big);
    // Tip device
    const q = G.station(half),
      c = q.le - q.te,
      K = F.curl;
    if (K.kind === 'cap') {
      B.look([0, 1, 0], LOOK.wing);
      for (const f of [1, -1])
        sheet(
          B,
          S(14),
          5,
          (u, v) => {
            const g = Math.sin((v * Math.PI) / 2),
              h = Math.cos((v * Math.PI) / 2),
              w = u * u,
              y0 = on(q, w, 1)[1],
              y1 = on(q, w, -1)[1],
              mid = (y0 + y1) / 2;
            return m([
              half + 0.26 * g * Math.sin(Math.PI * Math.min(1, w * 0.85 + 0.15)),
              mid + (f > 0 ? y0 - mid : y1 - mid) * h,
              q.le - w * c,
            ]);
          },
          (u, v) => [half, u * u],
        );
    } else if (K.kind === 'fence') {
      B.look([0, 0.5, 0], LOOK.wing);
      for (const f of [1, -1])
        sheet(
          B,
          6,
          8,
          (u, v) => {
            const y = mix(-1.0, 1.15, v),
              k = Math.abs(v - 0.46) / 0.54,
              z = q.le - 1.1 - k * 1.7,
              d = mix(2.7, 0.75, k);
            return m([half + 0.05 + f * foil(u, 0.05) * d, q.y + y, z - u * d]);
          },
          (u, v) => [half, u],
        );
    } else {
      const N = S(16),
        arc = (v: number) => {
          const e = rounding(v);
          if (K.kind === 'blend') {
            const a = clamp(v / 0.42, 0, 1) * 1.33,
              r = K.out / 1.02,
              b = Math.max(0, v - 0.42) / 0.58;
            const x = Math.sin(a) * r + b * 0.27,
              y = (1 - Math.cos(a)) * r + b * (K.up - r * 0.76);
            return {
              x: half + x,
              y: q.y + y,
              le: q.le - (0.15 * v + 0.85 * v ** 1.25) * (K.sweep + 0.55),
              ch: mix(c, K.end, v ** 0.8),
              up: a,
            };
          }
          const p = v ** 1.9;
          return {
            x: half + K.out * (K.kind === 'curve' ? Math.sin(v * 1.35) / 0.976 : v),
            y: q.y + v * K.out * 0.14 + K.up * p,
            le: q.le - K.out * 0.72 * v - (K.sweep - K.out * 0.72) * v ** 2.2,
            ch: mix(c, K.end, v ** 1.35),
            up: Math.atan((K.up / K.out) * 1.7 * v),
          };
        };
      for (const f of [1, -1]) {
        B.look([0, K.kind === 'blend' ? 0.75 : f > 0 ? 1 : 0, 0], LOOK.wing);
        sheet(
          B,
          S(16),
          N,
          (u, v) => {
            const a = arc(v);
            return m(on({ x: a.x, le: a.le, te: a.le - a.ch, y: a.y - 0.02 * (a.ch - c) * 0, k: mix(q.k, 0.08, v), up: a.up }, u * u, f));
          },
          (u, v) => [half + v * 2, u * u],
        );
      }
      const a = arc(1);
      B.look('#dfe3e6', 0);
      sheet(B, S(8), 1, (u, v) => m(on({ x: a.x, le: a.le, te: a.le - a.ch, y: a.y, k: 0.08, up: a.up }, u * u, v ? 1 : -1)));
    }
    for (const t of tracks(type)) fairing(B, G, t * half, s, type.biz ? trackSize(type) : big, 0, S); // the rear half rides on the flap
    // Tailplane, without the elevator
    slab(B, F.tail, 0.7, s, S(7), S(12));
    if (!lite) {
      for (let i = 0; i < 6; i++) {
        const w = G.station(half * (0.78 + i * 0.035)),
          a = on(w, 1, 1);
        B.look('#22262a', 0).tube(m(a), m([a[0], a[1] - 0.01, a[2] - 0.22 * big]), 0.006, 0.003, 5);
      }
    }
  }
  // Fin
  {
    const N = S(12),
      T = curve(F.fin, (r: number) => r[0]),
      y0 = F.fin[0][0],
      y1 = F.fin[F.fin.length - 1][0];
    for (const f of [1, -1]) {
      B.look([f > 0 ? 1 : 0, 0.5, 0], LOOK.hull);
      sheet(
        B,
        S(14),
        N * 2,
        (u, v) => {
          const y = mix(y0, y1, v),
            [, a, b] = T(y),
            c = a - b,
            q = u * u * 0.72;
          return [f * foil(q, 0.1) * c * mix(1, 0.85, v), y, a - q * c];
        },
        (u, v, p) => [p[2], p[1]],
      );
    }
    const [, a, b] = T(y1),
      c = a - b;
    B.look([1, 0.5, 0], LOOK.hull);
    sheet(
      B,
      10,
      3,
      (u, v) => {
        const x = v * 2 - 1,
          q = u * u;
        return [x * foil(q, 0.085) * c, y1 + 0.09 * big * (1 - x * x) * Math.sin(Math.PI * Math.min(1, q * 1.4 + 0.1)), a - q * c];
      },
      (u, v, p) => [p[2], p[1]],
    );
  }
  if (type.biz) {
    finFoot(
      B,
      G,
      curve(F.fin, (r: number) => r[0]),
      foil,
      S,
    );
    tailEnd(B, G, S, lite);
  }
  if (type.turbo && type.light) twin(B, type, S, lite);
  else if (type.turbo) nacelles(B, type, G, S, lite);
  else pods(B, type, G, S, lite);
  fittings(B, type, G, lite, big);
  return { shape: B, frame: G };
}
const trackSize = (type: AircraftType) => (type.biz ? 0.42 : type.wide ? 1.45 : 1);
const tracks = (type: AircraftType) =>
  type.id === 'CJ4'
    ? [0.17, 0.33, 0.47]
    : type.turbo || type.biz
      ? []
      : type.id === 'A380'
        ? [0.2, 0.31, 0.42, 0.52, 0.62, 0.71]
        : type.wide
          ? [0.2, 0.33, 0.47, 0.6, 0.71]
          : [0.24, 0.43, 0.57, 0.7];
/** Flap track fairing: the fixed front (0) or the drooping rear (1). */
function fairing(B: Shape, G, x: number, s: number, big: number, part: number, S = (n: number) => n) {
  const w = G.station(x),
    d = w.le - w.te,
    l = Math.min(d * 0.62, 3.6 * big),
    L = l + 0.35 * big,
    h = 0.17 * big * (d > 3 ? 1.25 : 1),
    cut = (0.1 * d) / L;
  B.look('#c6ccd0', 0);
  sheet(B, 10, S(9), (u, q) => {
    const v = part ? mix(cut, 1, q) : cut * 1.25 * q,
      r = Math.sin(Math.PI * v ** 0.72) ** 0.7,
      a = u * Math.PI * 2,
      z = w.te + d * 0.36 - v * L,
      y0 = on(w, clamp((w.le - z) / d, 0, 1), -1)[1];
    return [(w.x + Math.cos(a) * h * 0.72 * r) * s, y0 - h * 0.72 * r * (0.7 + v * 0.35) + Math.sin(a) * h * r, z];
  });
}
/** One wing with its moving parts cut away. */
export function planks(B: Shape, G, s: number, half: number, cuts: (string | number)[][], S, big: number) {
  const st = [G.F.wing[0][0], ...new Set(cuts.flatMap((c) => [(c[1] as any) * half, (c[2] as any) * half])), half],
    m = (p: Vec) => [p[0] * s, p[1], p[2]];
  for (let i = 0; i < st.length - 1; i++) {
    const cut = cuts.find((c) => Math.abs((c[1] as any) * half - st[i]) < 1e-6),
      u1 = cut ? cut[3] : 1,
      n = S(Math.max(2, Math.round((st[i + 1] - st[i]) / (1.1 * big)))),
      Q = (v: number) => G.station(mix(st[i], st[i + 1], v));
    for (const f of [1, -1]) {
      B.look([0, f > 0 ? 1 : 0, 0], LOOK.wing);
      const last = cut && f > 0 ? (u1 as any) + 0.1 : u1;
      sheet(
        B,
        S(22),
        n,
        (u, v) => m(on(Q(v), u * u * last, f)),
        (u, v) => [mix(st[i], st[i + 1], v), u * u * last],
      );
    }
    if (cut) {
      B.look('#4b5156', 0);
      sheet(B, 3, n, (u, v) => {
        const q = Q(v),
          a = on(q, (u1 as any) + 0.1, 1),
          b = on(q, u1, -1);
        return m([a[0], mix(b[1], a[1], u), mix(b[2], b[2] + 0.02, u)]);
      });
    } else if (i) {
      B.look([0, 1, 0], LOOK.wing);
    } // plain section to the trailing edge
    if (cut)
      for (const e of [0, 1]) {
        const q = Q(e);
        B.look('#80878b', 0);
        sheet(B, 4, 1, (u, v) => m(on(q, mix(u1 as any, 1, u), v ? 1 : -1)));
      }
  }
}
/** Tail surface up to the hinge. */
export function slab(B: Shape, T, to: number, s: number, nx: number, nu: number, from = 0) {
  const C = curve(T, (r: number) => r[0]),
    x0 = T[0][0],
    x1 = T[T.length - 1][0];
  for (const f of [1, -1]) {
    B.look([0, f > 0 ? 1 : 0, 1], LOOK.wing);
    sheet(
      B,
      nu,
      nx,
      (u, v) => {
        const x = mix(x0, x1, v),
          [, a, b, y] = C(x),
          c = a - b,
          q = from ? mix(from, to, u) : u * u * to;
        return [s * x, y + f * foil(q, 0.095) * c, a - q * c];
      },
      (u, v) => [mix(x0, x1, v), mix(from, to, u)],
    );
  }
  const [, a, b, y] = C(x1),
    c = a - b;
  B.look('#e4e7e9', 0);
  sheet(B, nu, 1, (u, v) => {
    const q = mix(from, to, u * u);
    return [s * x1, y + (v * 2 - 1) * foil(q, 0.095) * c, a - q * c];
  });
}
/** Nacelles of a low wing twin: a long cowl ahead of the wing with a smile shaped intake under the spinner and an exhaust stub on each side, thinning out over the flap; plus the strakes under the tail. */
function twin(B: Shape, type: AircraftType, S, lite: boolean) {
  const sg = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e,
    ROW = [
      [3.22, 0.25, -0.62, -0.09],
      [3.14, 0.3, -0.7, -0.045],
      [2.95, 0.36, -0.92, 0.0],
      [2.5, 0.42, -1.02, 0.05],
      [1.8, 0.46, -1.07, 0.09],
      [1.0, 0.465, -1.08, 0.06],
      [0.2, 0.42, -1.06, -0.08],
      [-0.5, 0.33, -0.98, -0.28],
      [-1.1, 0.2, -0.84, -0.42],
      [-1.6, 0.04, -0.66, -0.53],
    ],
    C = curve(ROW, (r: number) => -r[0]);
  for (const [x, y] of type.pods) {
    const s = x > 0 ? 1 : -1;
    B.look([s > 0 ? 1 : 0, 0.25, 0], LOOK.hull);
    sheet(
      B,
      S(34),
      S(46),
      (u, v) => {
        const z = mix(3.22, -1.6, v),
          [, w, b, t] = C(-z),
          a = u * Math.PI * 2,
          c = (b + t) / 2;
        return [x + sg(Math.cos(a), 0.8) * w, c + (sg(Math.sin(a), 0.8) * (t - b)) / 2, z];
      },
      (u, v, p) => [p[2], p[1]],
    );
    B.look('#0f1112', 3);
    sheet(B, S(24), 1, (u, v) => {
      const a = u * 6.2832;
      return [x + Math.cos(a) * 0.252 * v, -0.355 + Math.sin(a) * 0.268 * v, 3.225];
    });
    // Intake: a wide smile with a polished lip, dark inside
    const lip = (a: number, k: number, z: number) => {
      const q = sg(Math.cos(a), 0.75) * 0.285 * k;
      return [x + q, -0.8 + q * q * 0.22 + sg(Math.sin(a), 0.8) * 0.088 * k, z];
    };
    B.look([s > 0 ? 1 : 0, 0.25, 0], LOOK.hull);
    sheet(
      B,
      S(28),
      S(6),
      (u, v) => {
        const p = lip(u * 6.2832, 1.2 + v * 0.25, mix(3.2, 2.45, v));
        return [p[0], p[1] - v * 0.06, p[2]];
      },
      () => [2.5, -0.8],
    );
    B.look('#d9dde0', LOOK.chrome);
    sheet(B, S(28), S(8), (u, v) => {
      const b = v * Math.PI,
        k = 1.07 - Math.cos(b) * 0.15;
      return lip(u * 6.2832, k, 3.2 + Math.sin(b) * 0.06);
    });
    B.look('#08090a', 3);
    sheet(B, S(28), 1, (u, v) => lip(u * 6.2832, v, 3.16));
    // Exhaust stubs, swept back and out
    for (const q of [1, -1]) {
      const e = (t: number) => [x + q * (0.3 + 0.35 * Math.sin(t * 1.45)), -0.34 + 0.02 * t, 2.74 - 0.46 * Math.max(0, t) ** 1.5];
      B.look('#a39c93', LOOK.chrome);
      for (const g of [0.105, 0.094])
        sheet(B, S(22), S(14), (u, v) => {
          const o = e(v),
            d = Math.atan2(e(v + 0.02)[0] - e(v - 0.02)[0], e(v - 0.02)[2] - e(v + 0.02)[2]),
            a = u * 6.2832 * (g > 0.12 ? 1 : -1);
          return [o[0] + Math.cos(a) * g * Math.cos(d), o[1] + Math.sin(a) * g * 0.92, o[2] + Math.cos(a) * g * Math.sin(d)];
        });
      const p = e(1),
        o = e(0.9);
      B.look('#15110f', 3).tube(o, [o[0] + (p[0] - o[0]) * 0.2, o[1], o[2] + (p[2] - o[2]) * 0.2], 0.09, 0.09, 18);
      if (!lite) {
        B.look('#2a2d30', 0);
        for (let i = 0; i < 4; i++) B.tube([x + q * 0.43, -0.52, 2.62 - i * 0.06], [x + q * 0.43, -0.42, 2.6 - i * 0.06], 0.008, 0.008, 5);
      }
    }
    if (!lite) {
      B.look('#101214', 0);
      for (const z of [1.5, 0.35]) B.tube([x, C(-z)[2] - 0.012, z], [x, C(-z)[2] - 0.012, z - 0.004], 0.03, 0.03, 10);
    }
  }
  for (const s of [1, -1]) {
    B.look([s > 0 ? 1 : 0, 0, 0], LOOK.hull);
    for (const o of [0, 0.03])
      sheet(
        B,
        S(12),
        4,
        (u, v) => {
          const z = mix(-4.0, -6.5, u),
            t = clamp((z + 4.0) / -0.7, 0, 1);
          return [s * (0.26 - 0.1 * u + v * 0.13 * t + o), mix(-0.34, 0.1, u) - v * 0.4 * t, z];
        },
        (u, v, p) => [p[2], p[1]],
      );
  }
}
/** One blade of the six: root on the hub, swept towards the tip, along +x with the disc facing +z. */
export function paddle(r: number, lite?: boolean, slim = false) {
  const B = new Shape(),
    n = lite ? 6 : 14;
  for (const f of [1, -1])
    for (const [a, b, c] of [
      [0.115, 0.93, '#24272a'],
      [0.93, 1, '#e9e9e2'],
    ]) {
      B.look(c, 0);
      sheet(B, lite ? 3 : 6, n, (u, v) => {
        const t = mix(a as any, b as any, v),
          ra = t * r,
          w =
            (slim
              ? 0.07 + 0.062 * Math.sin(Math.PI * clamp((t - 0.05) / 1.05, 0, 1) ** 1.1)
              : 0.075 + 0.085 * Math.sin(Math.PI * clamp((t - 0.1) / 1.0, 0, 1) ** 0.8)) *
            r *
            (t > 0.95 ? Math.sqrt(Math.max(0.05, 1 - ((t - 0.95) / 0.052) ** 2)) : 1),
          sweep = (0.05 * r * Math.sin((t - 0.1) * 3.1) - 0.1 * r * Math.max(0, t - 0.55) ** 1.5 * 2) * (slim ? 0.35 : 1),
          tw = mix(0.95, 0.1, ((t - 0.1) / 0.9) ** 0.75),
          o = (0.5 - u) * w + sweep,
          h = f * foil(u * 0.98 + 0.01, mix(0.2, 0.05, t)) * w;
        return [ra, o * Math.cos(tw) - h * Math.sin(tw), o * Math.sin(tw) + h * Math.cos(tw)];
      });
    }
  B.look('#3d4346', 0).tube([0.06 * r, 0, 0], [0.13 * r, 0, 0], 0.055, 0.05, 12);
  return B;
}
export const spinner = (bright?: boolean) =>
  bright
    ? new Shape().look('#dfe3e6', LOOK.chrome).lathe(
        [
          [0.52, 0.004],
          [0.47, 0.06],
          [0.36, 0.13],
          [0.2, 0.195],
          [0.05, 0.235],
          [-0.1, 0.25],
          [-0.12, 0.02],
        ],
        34,
      )
    : new Shape().look('#e9ebec', 0).lathe(
        [
          [0.46, 0.006],
          [0.42, 0.075],
          [0.32, 0.155],
          [0.17, 0.225],
          [0.02, 0.265],
          [-0.13, 0.28],
          [-0.14, 0.02],
        ],
        30,
      );
/** Main leg of an aircraft with its wheels beside the cabin: a pivoting beam with a shock strut, folding into the fairing. */
export function sideLeg(type: AircraftType, x: number | boolean) {
  const S = new Shape(),
    W = leg(type, x, 0, false, 0).W,
    D = new Shape(),
    s = (x as any) > 0 ? 1 : -1,
    top = -1.02,
    R = type.tyre[0],
    len = top - (type.groundY + R),
    in_ = -s * 0.62;
  S.look('#e4e7e8', 0)
    .tube([in_, 0.0, 0.36], [in_, 0.0, -0.36], 0.075, 0.075, 14)
    .tube([in_, 0, 0.22], [0, -len + 0.05, 0.02], 0.085, 0.1, 14)
    .tube([in_, 0, -0.28], [-s * 0.08, -len + 0.06, -0.05], 0.06, 0.07, 12)
    .look('#cfd4d6', 13)
    .tube([-s * 0.1, -len + 0.07, -0.02], [-s * 0.3, 0.1, -0.02], 0.045, 0.045, 14)
    .look('#d8dcdd', 0)
    .tube([-s * 0.21, -len * 0.42, -0.02], [-s * 0.32, 0.16, -0.02], 0.072, 0.072, 14)
    .tube([-0.32, -len, 0], [0.32, -len, 0], 0.05, 0.05, 14)
    .look('#5f5a55', 0);
  for (const q of [1, -1]) S.tube([q * 0.1, -len, 0], [q * 0.17, -len, 0], 0.17, 0.17, 18);
  S.look('#1c1e20', 3).tube([in_, 0.05, -0.1], [-s * 0.05, -len + 0.14, -0.1], 0.012, 0.012, 6);
  D.look([0.9, 0.91, 0.92], 0);
  for (const o of [0, 0.02])
    sheet(D, 8, 4, (u, v) => [s * mix(-0.1, 0.1, v) + s * o, mix(-0.62, -0.18, v), mix(0.62, -0.62, u) * (1 - 0.1 * v)]);
  return { S, W, D, R, len, top, axles: [0] };
}
/** Aerials, probes, beacons, tail pipe and lenses. */
function fittings(B: Shape, type: AircraftType, G, lite: boolean, big: number) {
  const F = G.F,
    top = (z: number | number | boolean) => G.skin(z, 0)[1],
    low = (z: number) => G.skin(z, Math.PI)[1],
    blade = (z: number, up: boolean, h = 0.32, c = 0.3) => {
      if (type.biz) {
        h *= type.light ? 0.62 : 0.85;
        c *= type.light ? 0.62 : 0.85;
      }
      const y = up ? top(z) : low(z),
        s = up ? 1 : -1;
      B.look('#e6e9ea', 0);
      for (const f of [1, -1])
        sheet(B, 4, 2, (u, v) => [
          f * foil(u, 0.11) * c * (1 - v * 0.5),
          y - s * 0.02 + s * v * h,
          z - v * h * 0.55 - u * c * (1 - v * 0.45),
        ]);
    };
  if (!F.blade) {
    const e = G.end,
      p = G.skin(e, 0),
      q = G.skin(e, Math.PI),
      y = (p[1] + q[1]) / 2,
      r = (p[1] - q[1]) / 2;
    B.look('#5b5e60', 0)
      .tube([0, y, e + 0.05], [0, y, e - 0.18 * big], r * 0.92, r * 0.8, 20, false)
      .look('#141516', 3)
      .tube([0, y, e - 0.1 * big], [0, y, e - 0.11 * big], r * 0.78, r * 0.78, 20);
  }
  if (!type.turbo) {
    const w = G.station(F.wing[0][0] + 0.9 * big),
      p = on(w, 0.004, 1);
    G.beam = type.biz ? on(G.station(F.wing[0][0] + (type.light ? 0.62 : 0.95)), 0, 1) : [w.x, p[1] - 0.045 * big, p[2] + 0.05];
    if (type.biz) G.beam[2] += 0.05;
  }
  if (lite) return;
  for (const z of [F.tip * 0.52, -F.tip * 0.2]) blade(z, true);
  for (const z of [F.tip * 0.62, F.tip * 0.45, -F.tip * 0.42]) blade(z, false, 0.26, 0.24);
  if (F.bullet && !lite) {
    const [r, a, b] = F.bullet,
      y = F.fin[F.fin.length - 1][0];
    B.look([1, 0.5, 0], LOOK.hull);
    sheet(
      B,
      18,
      14,
      (u, v) => {
        const q = Math.sin(Math.PI * v ** 0.62) ** 0.75 * r,
          t = u * Math.PI * 2;
        return [Math.cos(t) * q, y + Math.sin(t) * q * 1.05, mix(a, b, v)];
      },
      (u, v, p) => [p[2], p[1]],
    );
  }
  if (!type.turbo && F.dome !== false) {
    const z = -F.tip * 0.33,
      l = 1.15 * big;
    B.look([1, 0.75, 0], LOOK.hull);
    sheet(
      B,
      12,
      10,
      (u, v) => {
        const a = (u - 0.5) * Math.PI,
          r = Math.sin(Math.PI * v ** 0.7) ** 0.6;
        return [Math.sin(a) * 0.42 * big * r, top(z - v * l * 2) - 0.03 + Math.cos(a) * 0.24 * big * r, z - v * l * 2];
      },
      (u, v, p) => [p[2], p[1]],
    );
  } // satellite dome
  for (const [z, up] of [
    [1.2, true],
    [type.light ? 0.2 : 2.4, false],
  ]) {
    const e = type.light ? 0.55 : 1;
    const y = up ? (type.turbo && !type.light ? 1.8 : top(z)) : F.fair[3];
    B.look('#b3201c', 11)
      .push(0, y, z, 0, up ? -Math.PI / 2 : Math.PI / 2)
      .lathe(
        [
          [0.16, 0.01],
          [0.13, 0.06],
          [0.05, 0.085],
          [-0.03, 0.09],
        ].map(([a, b]) => [a * e, b * e]),
        14,
      )
      .pop();
  }
  if (type.biz) skinWork(B, type, G);
  else
    for (const s of [1, -1]) {
      for (const [dz, y] of [
        [2.35, -0.55],
        [2.75, -0.75],
      ]) {
        const z = F.tip - dz * big,
          a = Math.PI - G.atY(z, 0) + 0,
          t = G.atY(z, y * big),
          p = G.skin(z, t, 0.09),
          q = G.skin(z, t);
        B.look('#aeb4b7', LOOK.chrome)
          .tube([q[0] * s, q[1], q[2]], [p[0] * s, p[1], p[2] + 0.03], 0.016, 0.012, 7)
          .tube([p[0] * s, p[1], p[2] + 0.03], [p[0] * s, p[1], p[2] + 0.22], 0.012, 0.007, 7);
      }
    }
  if (type.biz && !type.turbo)
    for (const s of [1, -1])
      lens(B, (x, u, f) => on(G.station(x), u, f), F.wing[0][0] + (type.light ? 0.62 : 0.95), type.light ? 0.2 : 0.34, s);
  else if (!type.turbo) {
    const w = G.station(F.wing[0][0] + 0.9 * big);
    for (const s of [1, -1]) {
      const p = on(w, 0.004, 1);
      B.look('#f7f5ee', LOOK.pane)
        .push(s * w.x, p[1] - 0.045 * big, p[2] - 0.05 * big)
        .lathe(
          [
            [0.075 * big, 0.01],
            [0.06 * big, 0.05 * big],
            [0.02 * big, 0.085 * big],
            [-0.05, 0.095 * big],
          ],
          18,
        )
        .pop();
    }
  }
}

/** Moving surfaces: mesh, hinge, axis and chord of each. */
export function surfaces(G, half) {
  const F = G.F,
    light = G.type.prop,
    turbo = G.type.turbo,
    cuts = cutsOf(G.type),
    out = [],
    add = (kind: string | number | string, s: number, B: Shape, a, b, chord: number) => {
      const h = V(...a),
        x = V(...b)
          .sub(h)
          .normalize();
      if (s < 0 && kind !== 'rudder') x.negate();
      out.push({ kind, side: s, shape: B, hinge: h, axis: x, chord });
    };
  for (const s of [1, -1]) {
    const m = (p) => [p[0] * s, p[1], p[2]];
    for (const [kind, a, b, u0] of cuts) {
      const x0 = (a as any) * half + 0.012,
        x1 = (b as any) * half - 0.012,
        B = new Shape(),
        Q = (v: number) => G.station(mix(x0, x1, v)),
        n = 6;
      for (const f of [1, -1]) {
        B.look([0, f > 0 ? 1 : 0, kind === 'flap' ? 0.5 : 0.25], LOOK.wing);
        sheet(
          B,
          10,
          n,
          (u, v) => {
            const q = Q(v),
              c = mix((u0 as any) + 0.004, 1, u),
              p = on(q, c, f),
              e = clamp(u / 0.18, 0, 1),
              mid = (on(q, c, 1)[1] + on(q, c, -1)[1]) / 2;
            return m([p[0], mix(mid, p[1], Math.sqrt(1 - (1 - e) ** 2)), p[2]]);
          },
          (u, v) => [mix(x0, x1, v), mix(u0 as any, 1, u)],
        );
      }
      for (const e of [0, 1]) {
        B.look('#c9ced1', 0);
        sheet(B, 8, 1, (u, v) => {
          const q = Q(e),
            c = mix((u0 as any) + 0.01, 1, u),
            g = Math.sqrt(1 - (1 - clamp(u / 0.18, 0, 1)) ** 2),
            y1 = on(q, c, 1)[1],
            y0 = on(q, c, -1)[1],
            mid = (y0 + y1) / 2,
            p = on(q, c, 1);
          return m([p[0], mix(mid, v ? y1 : y0, g), p[2]]);
        });
      }
      if (kind === 'flap' && !light)
        for (const t of tracks(G.type)) if (t > (a as any) && t < (b as any)) fairing(B, G, t * half, s, trackSize(G.type), 1);
      const q0 = Q(0),
        q1 = Q(1),
        h = (q) => {
          const a1 = on(q, (u0 as any) + 0.03, 1),
            b1 = on(q, (u0 as any) + 0.03, -1);
          return m([q.x, (a1[1] + b1[1]) / 2, a1[2]]);
        };
      add(kind, s, B, h(q0), h(q1), (q0.le - q0.te) * (1 - (u0 as any)));
    }
    if (!light && !(turbo && G.type.light))
      for (const [a, b] of turbo ? PROP_SPOIL : SPOIL) {
        const x0 = a * half + 0.02,
          x1 = b * half - 0.02,
          B = new Shape(),
          Q = (v: number) => G.station(mix(x0, x1, v));
        for (const f of [0.014, -0.004]) {
          B.look(f > 0 ? [0, 1, 0.75] : [0.5, 0.5, 0.5], f > 0 ? LOOK.wing : 0);
          sheet(
            B,
            5,
            4,
            (u, v) => {
              const p = on(Q(v), mix(0.64, 0.8, u), 1);
              return m([p[0], p[1] + f, p[2]]);
            },
            (u, v) => [mix(x0, x1, v), mix(0.64, 0.8, u)],
          );
        }
        add('spoiler', s, B, m(on(Q(0), 0.64, 1)), m(on(Q(1), 0.64, 1)), 1);
      }
    if (!light && !turbo && F.slats !== false)
      for (const [a, b] of SLATS) {
        const x0 = a * half,
          x1 = b * half - 0.03,
          B = new Shape(),
          Q = (v: number) => G.station(mix(x0, x1, v));
        if (G.type.pods.some((p) => p[0] > 0 && p[0] > x0 - p[3] * 0.1 && p[0] < x1 + p[3] * 0.1 && x1 - x0 < p[3])) continue;
        for (const [f, to] of [
          [1, 0.17],
          [-1, 0.045],
        ]) {
          B.look([0, f > 0 ? 1 : 0, 1], LOOK.wing);
          sheet(
            B,
            10,
            5,
            (u, v) => {
              const q = Q(v),
                p = on(q, u * u * to, f);
              return m([p[0], p[1] + f * 0.006, p[2] + 0.012]);
            },
            (u, v) => [mix(x0, x1, v), u * u * to],
          );
        }
        B.look('#70777b', 0);
        sheet(B, 2, 5, (u, v) => {
          const q = Q(v),
            p = on(q, 0.17, 1),
            k = on(q, 0.045, -1);
          return m([p[0], mix(p[1], k[1], u) + 0.0, mix(p[2], k[2], u) + 0.02 * Math.sin(u * 3.14)]);
        });
        const c = Q(0);
        add('slat', s, B, m(on(Q(0), 0.05, 1)), m(on(Q(1), 0.05, 1)), Math.min(2.2, (c.le - c.te) * 0.17));
      }
    {
      const B = new Shape();
      slab(B, F.tail, 1, s, 7, 7, 0.705);
      const C = curve(F.tail, (r: number) => r[0]),
        h = (x) => {
          const [, a, b, y] = C(x);
          return [s * x, y, a - (a - b) * 0.72];
        };
      add('elevator', s, B, h(F.tail[0][0]), h(F.tail[F.tail.length - 1][0]), 1);
    }
  }
  {
    const T = curve(F.fin, (r: number) => r[0]),
      y0 = F.fin[0][0] + (light ? 0.1 : 0.25),
      y1 = F.fin[F.fin.length - 1][0],
      B = new Shape();
    for (const f of [1, -1]) {
      B.look([f > 0 ? 1 : 0, 0.5, 0], LOOK.hull);
      sheet(
        B,
        6,
        12,
        (u, v) => {
          const y = mix(y0, y1, v),
            [, a, b] = T(y),
            c = a - b,
            q = mix(0.722, 1, u);
          return [f * foil(q, 0.1) * c * mix(1, 0.85, v), y, a - q * c];
        },
        (u, v, p) => [p[2], p[1]],
      );
    }
    const h = (y) => {
      const [, a, b] = T(y);
      return [0, y, a - (a - b) * 0.735];
    };
    add('rudder', -1, B, h(y0), h(y1), 1);
  }
  return out;
}

/** A hose hanging in a bow through three points. */
function hose(S: Shape, a: number[], b: number[], c: number[], r: number, n = 8) {
  let p = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n,
      q = a.map((v, k) => (1 - t) ** 2 * v + 2 * t * (1 - t) * b[k] + t * t * c[k]);
    S.tube(p, q, r, r, 6, false);
    p = q;
  }
}
/** What is bolted to a leg: gland nut, clamps, manifold, looms, and at each wheel the brake pack with its pistons, hose and torque rod. */
function plumbing(
  S: Shape,
  o: { R: number; w: number; gap: number; len: number; axles: number[]; front: boolean; side: number; lone: number; fork: boolean },
) {
  const { R, w, gap, len, axles, front, side, lone, fork } = o,
    r = R * 0.27,
    steel = '#c4c9cb',
    rubber = '#1c1e20';
  // rings around the cylinder that hold the lines, and the worn paint at its foot
  for (const k of [0.14, 0.27, 0.4])
    S.look('#8d9396', 0)
      .tube([0, -len * k - R * 0.03, 0], [0, -len * k + R * 0.03, 0], r * 1.09, r * 1.09, 18)
      .box(R * 0.3, R * 0.06, R * 0.1, 0, -len * k - R * 0.03, r * 1.05);
  if (!fork)
    S.look('#6d6a62', 0)
      .tube([0, -len * 0.56, 0], [0, -len * 0.575, 0], R * 0.2, R * 0.2, 18)
      .look('#b9a24a', 0)
      .tube([0, -len * 0.495, 0], [0, -len * 0.507, 0], R * 0.315, R * 0.315, 18);
  // valve block and junction box
  S.look('#596065', 0)
    .box(R * 0.34, R * 0.3, R * 0.16, 0, -len * 0.34, r + R * 0.06)
    .look('#33383c', 0)
    .box(R * 0.2, R * 0.24, R * 0.14, -side * r * 0.9, -len * 0.24, -r * 0.8)
    .look('#c8412c', 0)
    .box(R * 0.1, R * 0.05, R * 0.02, 0, -len * 0.31, r + R * 0.15);
  for (const k of [-1, 0, 1])
    S.look(steel, 0).tube([k * R * 0.1, -len * 0.34, r + R * 0.1], [k * R * 0.1, -len * 0.34, r + R * 0.19], R * 0.03, R * 0.03, 6);
  // bright metal pipes down the cylinder
  for (const [x, c] of [
    [-0.18, '#a9b0b3'],
    [-0.24, '#a9b0b3'],
    [0.2, '#8c7a3d'],
  ] as [number, string][])
    S.look(c, 0).tube([x * R, -len * 0.02, -r * 0.85], [x * R, -len * 0.5, -r * 0.85], R * 0.022, R * 0.022, 6);
  if (front) {
    // steering actuators, tow lugs and the spray flap's bar
    if (!fork)
      for (const q of [1, -1])
        S.look('#aeb4b7', 0)
          .tube([q * R * 0.36, -len * 0.44, -R * 0.3], [q * R * 0.36, -len * 0.44, R * 0.18], R * 0.085, R * 0.085, 12)
          .look('#dfe3e4', 13)
          .tube([q * R * 0.36, -len * 0.44, R * 0.18], [q * R * 0.3, -len * 0.44, R * 0.36], R * 0.045, R * 0.045, 10)
          .look('#b03a2a', 0)
          .tube([q * R * 0.14, -len * 0.93, R * 0.2], [q * R * 0.14, -len * 0.93, R * 0.36], R * 0.06, R * 0.045, 8);
    return;
  }
  for (const a of axles)
    for (const q of lone ? [1] : [1, -1]) {
      const c = lone || q * gap,
        i = lone ? -side : -q,
        n = 6,
        at = (k: number) => c + i * w * k;
      // the pack: stator and rotor discs inside the rim, the carrier that holds them, and a ring of pistons
      for (let k = 0; k < 4; k++)
        S.look(k % 2 ? '#2b2a29' : '#4a4644', 3).tube(
          [at(0.1 + k * 0.085), -len, a],
          [at(0.17 + k * 0.085), -len, a],
          R * (k % 2 ? 0.46 : 0.49),
          R * (k % 2 ? 0.46 : 0.49),
          22,
        );
      S.look('#7a7468', 0).tube([at(0.45), -len, a], [at(0.54), -len, a], R * 0.44, R * 0.4, 22);
      for (let k = 0; k < n; k++) {
        const t = (k / n) * 6.2832 + 0.3,
          y = -len + Math.sin(t) * R * 0.32,
          z = a + Math.cos(t) * R * 0.32;
        S.look('#a7a294', 0).tube([at(0.54), y, z], [at(0.66), y, z], R * 0.066, R * 0.06, 9);
      }
      const y1 = -len + R * 0.34,
        z1 = a + (a > 0 ? -1 : 1) * R * 0.12;
      S.look('#c1c6c8', 0).tube([at(0.62), -len + R * 0.3, a], [at(0.62), -len + R * 0.2, a ? a * 0.3 : -R * 0.5], R * 0.045, R * 0.045, 8);
      S.look(rubber, 3);
      hose(S, [at(0.66), y1, z1], [at(0.95), -len + R * 0.9, a * 0.6], [i * -0.12 * R, -len * 0.8, R * 0.2], R * 0.03);
      hose(S, [at(0.66), y1 - R * 0.12, z1], [at(0.9), -len + R * 0.6, a * 0.5], [i * -0.2 * R, -len * 0.82, -R * 0.1], R * 0.022);
    }
}
/** The open bay of the nose wheel: dark, with frames, pipes and a loom, laid just below the skin. */
function bay(D: Shape, R: number, drop: number, small: boolean) {
  const w = R * (small ? 0.8 : 1.0),
    front = R * (small ? 0.75 : 0.95),
    back = -R * (small ? 1.15 : 1.6),
    y = -drop - 0.012;
  D.look('#15171a', 3).quad([-w, y, back], [w, y, back], [w, y, front], [-w, y, front]);
  D.look('#0a0b0c', 3).quad(
    [-w * 0.72, y - 0.004, back * 0.86],
    [w * 0.72, y - 0.004, back * 0.86],
    [w * 0.72, y - 0.004, front * 0.8],
    [-w * 0.72, y - 0.004, front * 0.8],
  );
  for (let i = 0; i < 6; i++) {
    const z = back + ((front - back) * (i + 0.5)) / 6;
    D.look('#6f7358', 0).box(w * 2, 0.012, R * 0.05, 0, y - 0.016, z);
  }
  for (const [x, c, r] of [
    [-0.86, '#a9b0b3', 0.022],
    [-0.8, '#a9b0b3', 0.022],
    [0.84, '#8c7a3d', 0.028],
    [0.76, '#26282a', 0.034],
  ] as [number, string, number][])
    D.look(c, 0).tube([x * w, y - 0.02, back * 0.96], [x * w, y - 0.02, front * 0.94], R * r, R * r, 6);
  for (const x of [w, -w]) D.look('#c9cdcf', 0).tube([x, y + 0.004, back], [x, y + 0.004, front], R * 0.03, R * 0.03, 6);
}
/** One landing gear leg: fixed part, wheel and doors. Origin at the top of the leg. */
export function leg(type: AircraftType, x: number | boolean, z: number, front: boolean, low: number, fine = false) {
  const T = type,
    R = front ? T.noseTyre[0] : T.tyre[0],
    w = front ? T.noseTyre[1] : T.tyre[1],
    gap = front ? T.noseTyre[2] : T.tyre[2],
    bogie = !front && T.bogie > 1,
    axles = bogie ? (T.bogie > 2 ? [R * 2.2, 0, -R * 2.2] : [R * 1.16, -R * 1.16]) : [0],
    top = front && T.biz ? Math.max(T.legTop, low + 0.06) : T.legTop,
    len = top - (T.groundY + R),
    S = new Shape(),
    W = new Shape(),
    D = new Shape(),
    s = (x as any) > 0 ? 1 : -1,
    steel = '#d9dcdd',
    paint = '#eceeef',
    k = R / 0.56;
  // Cylinder, chromed piston, collars and the axle beam
  const lamp = T.biz && T.light ? 0.6 : 0.85,
    ahead = T.turbo && T.light ? -0.32 : 0.5;
  S.look(paint, 0)
    .tube([0, front ? (T.biz ? 0.1 : 0.25) : T.biz ? 0 : 0.25, 0], [0, -len * 0.52, 0], R * 0.27, R * 0.25, 18)
    .tube([0, -len * 0.5, 0], [0, -len * 0.56, 0], R * 0.31, R * 0.31, 18);
  const fork = front && !gap;
  if (fork) {
    const y = -len + R * 1.12;
    S.look('#cfd4d6', 13)
      .tube([0, -len * 0.4, 0], [0, y, 0], R * 0.18, R * 0.18, 16)
      .look(paint, 0)
      .tube([-w * 0.72, y, 0], [w * 0.72, y, 0], R * 0.16, R * 0.16, 12);
    for (const q of [1, -1]) S.tube([q * w * 0.72, y, 0], [q * w * 0.72, -len, 0], R * 0.13, R * 0.12, 10);
  } else
    S.look('#cfd4d6', 13)
      .tube([0, -len * 0.55, 0], [0, -len * 0.86, 0], R * 0.18, R * 0.18, 16)
      .look(paint, 0)
      .tube([0, -len * 0.84, 0], [0, -len, 0], R * 0.22, R * 0.24, 16);
  // Torque links fold behind the piston
  if (!fork)
    for (const q of [1, -1])
      S.look(steel, 0)
        .tube([q * R * 0.17, -len * 0.55, -R * 0.22], [q * R * 0.05, -len * 0.73, -R * 0.68], R * 0.06, R * 0.05, 8)
        .tube([q * R * 0.05, -len * 0.73, -R * 0.68], [q * R * 0.17, -len * 0.92, -R * 0.2], R * 0.05, R * 0.06, 8);
  S.tube([-R * 0.12, -len * 0.73, -R * 0.68], [R * 0.12, -len * 0.73, -R * 0.68], R * 0.05, R * 0.05, 8);
  // Brace, lock stay and hydraulic lines
  if (front) {
    for (const q of [1, -1])
      S.look(paint, 0).tube([q * R * 0.24, -len * 0.4, 0], [q * R * 0.62, T.biz ? 0.05 : 0.12, len * ahead], R * 0.1, R * 0.12, 10);
    S.tube([-R * 0.4, -len * 0.18, len * ahead * 0.56], [R * 0.4, -len * 0.18, len * ahead * 0.56], R * 0.07, R * 0.07, 8).tube(
      [-R * 0.34, -len * 0.44, 0],
      [R * 0.34, -len * 0.44, 0],
      R * 0.13,
      R * 0.13,
      10,
    );
    if (T.biz)
      for (const q of T.light ? [1, -1] : [1.15, 0, -1.15]) {
        const x0 = q * R * 0.42,
          y0 = -len * (T.light ? 0.4 : 0.44),
          z0 = R * (q || T.light ? 0.62 : 0.72),
          r0 = R * lamp * 0.27;
        S.look('#c9ced1', 13)
          .tube([x0, y0, z0 - r0 * 0.9], [x0, y0, z0], r0 * 0.6, r0 * 1.08, 18)
          .look('#fff6df', 4)
          .tube([x0, y0, z0], [x0, y0, z0 + r0 * 0.14], r0 * 0.94, r0 * 0.8, 18)
          .look('#8f959a', 0)
          .tube([x0, y0, z0 + r0 * 0.13], [x0, y0, z0 + r0 * 0.18], r0 * 0.16, r0 * 0.12, 8)
          .look(steel, 0)
          .tube([q * R * 0.1, y0, R * 0.1], [x0, y0, z0 - r0 * 0.8], R * 0.05, R * 0.05, 6);
      }
    else
      for (const q of [1, -1])
        S.look('#3a3f43', 0)
          .tube([q * R * 0.62, -len * 0.36, R * 0.3], [q * R * 0.62, -len * 0.36, R * 0.62], R * 0.3, R * 0.36, 16)
          .look('#fff6df', 4)
          .tube([q * R * 0.62, -len * 0.36, R * 0.6], [q * R * 0.62, -len * 0.36, R * 0.64], R * 0.31, R * 0.31, 16)
          .look(steel, 0)
          .tube([q * R * 0.2, -len * 0.36, R * 0.1], [q * R * 0.6, -len * 0.36, R * 0.32], R * 0.06, R * 0.06, 6);
  } else {
    S.look(paint, 0)
      .tube([0, -len * 0.46, 0], [-s * len * 0.52, 0.06, 0.08], R * 0.13, R * 0.13, 10)
      .tube([-s * R * 0.2, -len * 0.08, 0], [-s * len * 0.25, -len * 0.22, 0.05], R * 0.07, R * 0.07, 8)
      .tube([0, -len * 0.1, 0], [0, -len * 0.04, len * 0.42], R * 0.12, R * 0.12, 8);
  }
  for (const [a, b] of [
    [0.15, 0.24],
    [-0.1, 0.27],
  ])
    S.look('#1c1e20', 3)
      .tube(
        [a * R, -0.05, b * R + R * 0.06],
        [a * R, -len * 0.62, b * R + R * 0.03],
        R * (T.biz ? 0.016 : 0.028),
        R * (T.biz ? 0.016 : 0.028),
        5,
      )
      .tube([a * R, -len * 0.62, b * R + R * 0.03], [a * R * 2.6, -len * 0.93, R * 0.16], R * 0.028, R * 0.028, 5);
  if (bogie) {
    S.look(paint, 0)
      .tube([0, -len, axles[0] + R * 0.1], [0, -len, axles[axles.length - 1] - R * 0.1], R * 0.2, R * 0.2, 14)
      .look(steel, 0)
      .tube([0, -len * 0.62, R * 0.2], [0, -len * 0.96, axles[0] * 0.7], R * 0.08, R * 0.06, 8);
  }
  const lone = gap ? 0 : front ? 1e-6 : s * (w * 0.5 + R * 0.3);
  if (lone) S.look(steel, 0).tube([-w * 0.8, -len, 0], [w * 0.8 + Math.max(0, lone), -len, 0], R * 0.1, R * 0.1, 12);
  else
    for (const a of axles) {
      S.look(steel, 0).tube([-gap - w * 0.5, -len, a], [gap + w * 0.5, -len, a], R * 0.12, R * 0.12, 12);
      if (!front)
        for (const q of [1, -1])
          S.look('#5f5a55', 0).tube([q * (gap - w * 0.44), -len, a], [q * (gap - w * 0.05), -len, a], R * 0.42, R * 0.42, 18);
    }
  if (fine) plumbing(S, { R, w, gap, len, axles, front, side: s, lone, fork });
  // Tyre with a rounded shoulder and tread grooves, and a dished rim
  for (const q of lone ? [1] : [1, -1]) {
    const c = lone || q * gap,
      P = [
        [-0.5, 0.6],
        [-0.5, 0.78],
        [-0.44, 0.91],
        [-0.3, 0.985],
        [-0.17, 1],
        [-0.155, 0.982],
        [-0.135, 0.982],
        [-0.12, 1],
        [0.12, 1],
        [0.135, 0.982],
        [0.155, 0.982],
        [0.17, 1],
        [0.3, 0.985],
        [0.44, 0.91],
        [0.5, 0.78],
        [0.5, 0.6],
      ],
      M = [
        [0.42, 0.61],
        [0.5, 0.585],
        [0.45, 0.54],
        [0.28, 0.5],
        [0.22, 0.3],
        [0.34, 0.24],
        [0.42, 0.2],
        [0.44, 0.02],
      ],
      n = 32;
    for (const [L, look] of [
      [P, ['#1d1e20', 3]],
      [M, ['#d4d8da', 0]],
      [
        M.map(([a, b]) => [-a, b]).slice(0, fine && !front && !T.biz ? 4 : undefined),
        [fine ? '#8a8780' : '#a7acaf', 0],
      ] /* open on the side of the brake, and dusty */,
    ]) {
      W.look(...(look as [any, any]));
      sheet(W, n, L.length - 1, (u, v) => {
        const t = Math.min(L.length - 1.0001, v * (L.length - 1)),
          i = Math.floor(t),
          g = t - i,
          a = u * Math.PI * 2,
          o = mix(L[i][0], L[i + 1][0], g) * w,
          r = mix(L[i][1], L[i + 1][1], g) * R;
        return [c + o, Math.cos(a) * r, Math.sin(a) * r];
      });
    }
    for (const e of [1, -1])
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.2832,
          r = R * 0.4;
        W.look('#4b5053', 0).tube(
          [c + e * w * 0.24, Math.cos(a) * r, Math.sin(a) * r],
          [c + e * w * 0.27, Math.cos(a) * r, Math.sin(a) * r],
          R * 0.058,
          R * 0.058,
          8,
        );
      }
  }
  if (T.biz && !front)
    for (const q of lone ? [1] : [1, -1]) {
      const c = lone || q * gap,
        i = lone ? -s : -q;
      for (let k = 0; k < 4; k++) {
        const a = -0.5 + k * 0.5,
          r = R * 0.36;
        S.look('#33383b', 0).tube(
          [c + i * w * 0.62, -len + Math.sin(a) * r, Math.cos(a) * r],
          [c + i * w * 0.4, -len + Math.sin(a) * r, Math.cos(a) * r],
          R * 0.075,
          R * 0.075,
          10,
        );
      }
    }
  // Doors: thin, curved with the skin
  const skin = (h: number, d: number, at: number, f: number) => {
    D.look([0.9, 0.91, 0.92], 0);
    for (const o of [0, 0.03])
      sheet(D, 6, 5, (u, v) => {
        const yy = -v * h,
          b = at + f * (0.1 * Math.sin(Math.PI * v) * h * 0.5 + o);
        return [b, yy, (0.5 - u) * d * (1 - 0.12 * v)];
      });
    for (const e of [0, 1])
      D.look('#aab0b3', 0).tube(
        [at + f * 0.015, 0, (0.5 - e) * d * 0.98],
        [at + f * 0.015, -h, (0.5 - e) * d * 0.87],
        0.016 * k,
        0.016 * k,
        5,
      );
    D.look(steel, 0).tube([at, -h * 0.45, 0], [at - f * R * 0.6, -h * 0.2, 0], 0.025 * k, 0.025 * k, 6);
    if (fine) {
      // stiffeners on the inner face, hinges and the red edge that warns of it
      const y = at - f * 0.012 * k;
      for (const v of [0.2, 0.42, 0.64, 0.86]) {
        const e = at + f * 0.1 * Math.sin(Math.PI * v) * h * 0.5 - f * 0.014 * k,
          g = d * 0.46 * (1 - 0.12 * v);
        D.look('#b9b6a4', 0).tube([e, -v * h, g], [e, -v * h, -g], 0.018 * k, 0.018 * k, 6);
      }
      for (const q of [0.3, -0.3]) D.look('#c3c0ad', 0).tube([y, -h * 0.03, q * d], [y, -h * 0.95, q * d * 0.9], 0.014 * k, 0.014 * k, 6);
      for (const q of [0.38, 0, -0.38])
        D.look('#7d8386', 0).tube([y, -0.01, q * d - 0.05 * k], [y, -0.01, q * d + 0.05 * k], 0.035 * k, 0.035 * k, 8);
      D.look('#b8392b', 0).tube([at + f * 0.015, -h, d * 0.43], [at + f * 0.015, -h, -d * 0.43], 0.012 * k, 0.012 * k, 5);
    }
  };
  const drop = top - low;
  if (front) {
    for (const q of [1, -1]) {
      D.push(q * R * 1.05, -Math.max(0, drop) + 0.04, -R * 0.35, 0, 0, q * 0.12);
      skin(R * (T.turbo && T.light ? 0.8 : 1.45), R * (T.turbo && T.light ? 1.9 : 2.5), 0, q);
      D.pop();
    }
    if (fine) bay(D, R, Math.max(0, drop), !!(T.turbo && T.light));
  } else {
    D.push(s * R * 0.62, -len * 0.06, 0, 0, 0, s * 0.04);
    skin(len * 0.6, R * (T.bogie > 2 ? 4.6 : bogie ? 3.1 : 2.1), 0, s);
    D.pop();
  }
  return { S, W, D, R, len, top, axles };
}
/** Fan of swept, twisted blades behind a spinner with a white spiral. */
export function fan(type: AircraftType, r: number) {
  const B = new Shape(),
    n = type.wide ? 20 : 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2,
      tone = 0.24 + 0.04 * (i % 2);
    B.look([tone, tone * 1.04, tone * 1.08], 13);
    sheet(B, 3, 7, (u, v) => {
      const ra = mix(0.26, 0.985, v) * r,
        tw = mix(0.35, 1.08, v),
        c = mix(0.3, 0.4, Math.sin(v * 2.2)) * r,
        sw = 0.16 * Math.sin(v * 2.9) - 0.12 * v * v,
        o = (u - 0.5) * c,
        g = a + sw + (o * Math.sin(tw)) / ra;
      return [Math.cos(g) * ra, Math.sin(g) * ra, -o * Math.cos(tw) + 0.05 * r * Math.sin(u * 3.14)];
    });
  }
  B.look('#25282b', 0).lathe(
    [
      [0.52 * r, 0.004],
      [0.47 * r, 0.07 * r],
      [0.34 * r, 0.155 * r],
      [0.16 * r, 0.23 * r],
      [0, 0.275 * r],
      [-0.1 * r, 0.28 * r],
    ],
    28,
  );
  B.look('#f0f0ec', 0);
  const sp = (t: number, e: number) => {
    const z = mix(0.46, 0.08, t),
      k = [
        [0.52, 0.004],
        [0.47, 0.07],
        [0.34, 0.155],
        [0.16, 0.23],
        [0, 0.275],
      ],
      j = k.findIndex((p) => p[0] <= z),
      g = (k[j - 1][0] - z) / (k[j - 1][0] - k[j][0]),
      h = z * r,
      q = (mix(k[j - 1][1], k[j][1], g) + 0.006) * r,
      a = t * 5.2 + e;
    return [Math.cos(a) * q, Math.sin(a) * q, h];
  };
  sheet(B, 26, 1, (u, v) => sp(u, v * 0.55 * Math.sin(Math.PI * u) ** 0.5));
  B.look('#101113', 3);
  sheet(B, 32, 1, (u, v) => {
    const a = u * 6.2832,
      q = mix(0.2, 1, v) * r;
    return [Math.cos(a) * q, Math.sin(a) * q, -0.34 * r];
  });
  B.look('#2c3033', 0);
  for (const d of [1, -1])
    sheet(B, 40, 1, (u, v) => {
      const a = d * u * 6.2832;
      return [Math.cos(a) * 0.99 * r, Math.sin(a) * 0.99 * r, mix(0.1, -0.34, v) * r];
    });
  return B;
}
/** Wheel fairing of the light aircraft, with the wheel standing out below. */
export function spat(front: boolean) {
  const B = new Shape().look('#f0f0ec', 0),
    at = (t: number) => 0.44 - t * 1.12; // round nose, flat sides, a long tail that rises a little
  sheet(B, 32, 34, (u, v) => {
    const t = v * v * (3 - 2 * v) * 0.35 + v * 0.65,
      h = 0.176 * Math.sqrt(1 - (1 - clamp(t / 0.27, 0, 1)) ** 2) * (1 - 0.93 * clamp((t - 0.42) / 0.58, 0, 1) ** 1.55),
      a = u * Math.PI * 2,
      C = Math.cos(a),
      Q = Math.sin(a),
      p = 0.78;
    return [
      Math.sign(C) * Math.abs(C) ** p * h * 0.64,
      0.045 + 0.085 * clamp((t - 0.35) / 0.65, 0, 1) ** 1.4 + Math.sign(Q) * Math.abs(Q) ** p * h * (Q < 0 ? 0.88 : 1),
      at(t),
    ];
  });
  B.look('#8f9599', 0);
  for (const s of [1, -1]) for (const z of [0.09, -0.09]) B.tube([s * 0.106, 0.03, z], [s * 0.115, 0.03, z], 0.007, 0.007, 8);
  if (!front) B.look('#2a2d30', 0).box(0.09, 0.006, 0.16, 0, 0.206, -0.02);
  if (front)
    B.look('#e4e7e8', 0)
      .tube([0, 0.16, -0.02], [0, 0.72, 0.12], 0.045, 0.055, 14)
      .look('#b9bec1', 13)
      .tube([0, 0.34, 0.03], [0, 0.5, 0.065], 0.034, 0.034, 12)
      .look('#c9cdcf', 0)
      .tube([0, 0.3, -0.06], [0, 0.42, -0.15], 0.014, 0.014, 6)
      .tube([0, 0.42, -0.15], [0, 0.55, -0.02], 0.014, 0.014, 6);
  return B;
}
