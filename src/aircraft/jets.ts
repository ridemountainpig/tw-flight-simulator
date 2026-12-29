// F-CK-1 Ching-kuo and Mirage 2000-5 from outside, built from published dimensions.
// Body frame: x left, y up, z nose, metres; y 0 is close to the plane of the wing.
import { V, DEG, clamp, mix, smooth, white, Shape } from '../core/core';
import { LOOK, curve, sheet, foil } from './airframe';
import { ribs, well, Rig, flame, nozzle, office, paint, plate, plan, rim, ring, side, tab } from './fighter';
import { kingSkin, mirageSkin } from './skin';
const PI = Math.PI;
type Span = (x: number) => number;
interface Wing {
  le: Span;
  te: Span;
  y: Span;
  k: number;
}

/** Body from its table of sections: belly and spine take the paint from below and above, the flanks from the side. */
function hull(B: Shape, N, at, z0: number, z1: number, n: number, pow = 0.92, ease = 1.25, hole = null) {
  for (const s of [1, -1])
    for (const [lo, hi, up] of [
      [-0.5, -0.25, 1],
      [-0.25, 0.3, 0],
      [0.3, 0.5, 1],
    ]) {
      paint(B, s, up ? (lo < 0 ? 1 : 0) : 0.5, up);
      sheet(
        B,
        N(up ? 8 : 16),
        N(lo > 0 ? n * 2 : n),
        (u, v) => {
          const p = ring(at, mix(z0, z1, v ** ease), PI * mix(lo, hi, u), pow);
          return [p[0] * s, p[1], p[2]];
        },
        up ? plan : side,
        lo > 0 ? hole : null,
      );
    }
}
/** Slice of a wing between two spans and two lines across it. */
function slice(B: Shape, s: number, W: Wing, x0: number, x1: number, a: Span, b: Span, n: number, m: number, round = false) {
  const at = (x: number, t: number, f: number) => {
    const le = W.le(x),
      c = le - W.te(x),
      z = mix(a(x), b(x), t),
      u = clamp((le - z) / c, 0, 1),
      k = round ? Math.sqrt(1 - (1 - clamp(t / 0.25, 0, 1)) ** 2) : 1;
    return [x * s, W.y(x) + f * foil(u, W.k) * c * k, z];
  };
  for (const f of [1, -1]) {
    paint(B, s, f > 0 ? 0 : 1, 1);
    sheet(B, n, m, (u, v) => at(mix(x0, x1, v), a(1) === W.le(1) ? u * u : u, f), plan);
  }
  for (const x of [x0, x1]) {
    paint(B, s, 1, 1);
    sheet(B, n, 1, (u, v) => at(x, a(1) === W.le(1) ? u * u : u, v * 2 - 1), plan);
  }
  paint(B, s, 1, 1);
  sheet(B, m, 1, (u, v) => at(mix(x0, x1, u), 1, v * 2 - 1), plan);
  return B;
}
/** Skin that flows from the body out to the sharp edge of the wing root. */
function shoulder(
  B: Shape,
  N,
  s: number,
  body,
  edge,
  y0: number,
  z0: number,
  z1: number,
  hi = 0.3,
  lo = 0.22,
  thick = (z: number) => 0.05,
) {
  for (const f of [1, -1]) {
    paint(B, s, f > 0 ? 0 : 1, 1);
    sheet(
      B,
      N(14),
      N(50),
      (u, v) => {
        const z = mix(z0, z1, v),
          P = ring(body, z, f * (f > 0 ? hi : lo) * PI),
          e = Math.max(P[0], edge(-z)[1]),
          y = y0 + f * thick(z);
        return [mix(P[0], e, u) * s, y + (P[1] - y) * (1 - u) ** (f > 0 ? 2.4 : 2), z];
      },
      plan,
    );
  }
  paint(B, s, 0.5, 1);
  sheet(
    B,
    2,
    N(40),
    (u, v) => {
      const z = mix(z0, z1, v),
        t = thick(z);
      return [s * (edge(-z)[1] + 0.003), y0 + mix(-t, t, u), z];
    },
    plan,
  );
}
/** Upright fin from its table [height, leading edge, trailing edge]; u0 to u1 is the share of the chord. */
function blade(B: Shape, N, fin, y0: number, y1: number, u0: number, u1: number, k = 0.045, tone = 0.25, round = false) {
  const p = (s: number, y: number, q: number, t: number) => {
    const [, a, b] = fin(y),
      c = a - b;
    return [s * foil(q, k) * c * (round ? Math.sqrt(1 - (1 - clamp(t / 0.2, 0, 1)) ** 2) : 1), y, a - q * c];
  };
  for (const s of [1, -1]) {
    paint(B, s, tone);
    sheet(B, N(10), N(14), (u, v) => p(s, mix(y0, y1, v), mix(u0, u1, u0 ? u : u * u), u), side);
  }
  paint(B, 1, tone);
  sheet(B, N(10), 1, (u, v) => p(v * 2 - 1, y1, mix(u0, u1, u0 ? u : u * u), u), side);
  return B;
}
/** Canopy or windscreen: half width and height over the sill along its length. */
const bubble =
  (z0: number, z1: number, wide, high, sill) =>
  (u: number, v: number, off = 0) => {
    const z = mix(z0, z1, v),
      a = PI * u,
      w = wide(v)[1],
      h = high(v)[1],
      y = sill(z);
    return [Math.cos(a) * (w + off), y + Math.sin(a) ** 0.85 * (h + off), z];
  };
const line = (list: number[][]) => curve(list, (r: number) => r[0]);
/** Landing gear leg: from the body to the axle, with one or two wheels, a drag brace, a side brace and its door. */
function leg(
  s: number,
  top: number[],
  axle: number[],
  R: number,
  w: number,
  o: {
    twin?: number;
    brace: number[];
    stay?: number[];
    r?: number;
    door: [number, number, number, number, number];
    lamp?: number;
    bay: number[];
    fold: number[];
  },
) {
  const d = axle.map((v, i) => v - top[i]),
    S1 = new Shape(),
    W1 = new Shape(),
    D = new Shape(),
    L = (k: number, dx = 0, dy = 0, dz = 0) => [d[0] * k + dx, d[1] * k + dy, d[2] * k + dz],
    r = o.r ?? 0.06,
    paint_ = '#e4e6e6',
    q = o.twin ?? 0;
  S1.look(paint_, 0)
    .tube([0, 0.14, 0], L(0.6), r * 1.15, r, 16)
    .look('#c9cdcf', 13)
    .tube(L(0.58), L(0.92), r * 0.66, r * 0.66, 14)
    .look(paint_, 0)
    .tube(L(0.88), L(1.03), r * 0.95, r, 12)
    .tube(L(0.5), o.brace, r * 0.6, r * 0.62, 10);
  if (o.stay) S1.tube(L(0.46), o.stay, r * 0.5, r * 0.5, 9);
  S1.look('#d6d9d9', 0)
    .tube(L(0.52, 0, 0, -r), L(0.72, 0, 0, -r * 3), r * 0.28, r * 0.28, 7)
    .tube(L(0.72, 0, 0, -r * 3), L(0.92, 0, 0, -r), r * 0.28, r * 0.28, 7);
  S1.look('#b9bdbe', 0).tube(L(1, -(q + (s ? 0.12 : 0.06))), L(1, q + (s ? 0.12 : 0.06)), r * 0.55, r * 0.55, 10);
  if (s) S1.look('#5f5a55', 0).tube(L(1, -s * 0.05), L(1, -s * 0.12), R * 0.44, R * 0.44, 18);
  else if (!q)
    for (const k of [1, -1])
      S1.look(paint_, 0)
        .tube(L(0.8), L(0.84, k * (w / 2 + 0.04)), 0.032, 0.028, 8)
        .tube(L(0.84, k * (w / 2 + 0.04)), L(1, k * (w / 2 + 0.04)), 0.028, 0.028, 8);
  for (const k of [1, -1]) S1.look('#191b1d', 3).tube([k * r * 0.4, 0, r * 1.2], L(0.95, k * r * 0.4, 0, r * 1.1), 0.008, 0.008, 5);
  S1.look('#a43a2c', 0).tube(L(0.3, 0, 0, r), L(0.34, 0, 0, r), r * 1.2, r * 1.2, 10);
  if (o.lamp)
    for (const k of [1, -1])
      S1.look('#2c3033', 0)
        .tube(L(o.lamp, k * 0.1, 0, 0.02), L(o.lamp, k * 0.1, 0, 0.1), 0.05, 0.065, 14)
        .look('#fff6df', 4)
        .tube(L(o.lamp, k * 0.1, 0, 0.099), L(o.lamp, k * 0.1, 0, 0.105), 0.057, 0.057, 14);
  if (q)
    for (const k of [1, -1]) {
      const one = new Shape();
      rim(one, R, w);
      for (let i = 0; i < one.p.length; i += 3) one.p[i] += k * q;
      W1.append(one);
    }
  else rim(W1, R, w);
  const [dx, dy, z0, z1, h] = o.door;
  for (const e of [0, 0.022]) {
    D.look(e > 0 !== !s ? '#dfe2e2' : '#8b9196', 0);
    sheet(D, 5, 5, (u, v) => [s ? s * (dx + e + 0.1 * Math.sin(v * 1.4)) : dx + e, dy - v * h, mix(z0, z1, u) * (1 - 0.06 * v)]);
  }
  ribs(D, (u, v) => [s ? s * (dx - 0.01 + 0.1 * Math.sin(v * 1.4)) : dx + 0.032, dy - v * h, mix(z0, z1, u) * (1 - 0.06 * v)]);
  return { side: s, R, at: top, d, bay: o.bay, fold: o.fold, strut: S1.geometry(), wheel: W1.geometry(), door: D.geometry() };
}
/** Probe, small aerials and lights shared by both. */
const antenna = (B: Shape, y: number, z: number, h: number, l = 0.2) => {
  for (const x of [0.008, -0.008])
    B.quad([x, y - 0.03, z + l * 0.6], [x, y - 0.03, z - l * 0.6], [x, y + h, z - l * 0.75], [x, y + h, z - l * 0.2]);
};
const lamps = (tip: number[], tail: number[], fin: number[], nose: number[]) => [
  [...tip, 0.55, 1, 0.05, 0.03, 0],
  [-tip[0], tip[1], tip[2], 0.55, 0.05, 1, 0.3, 0],
  [...tail, 0.4, 0.8, 0.77, 0.72, 0],
  [...fin, 2.0, 1, 1, 1, 1],
  [fin[0], fin[1], fin[2] + 0.1, 1.1, 1, 0.05, 0.03, 2],
  [0.1, nose[0], nose[1], 2.0, 1, 0.96, 0.88, 3],
  [-0.1, nose[0], nose[1], 2.0, 1, 0.96, 0.88, 3],
];
const add = (moving: any[], shape: Shape, a: number[], b: number[], drive) => {
  const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  if (d.x < 0) d.negate();
  moving.push({ shape, geo: shape.geometry(), hinge: V(...(a as [any])), axis: d.normalize(), drive });
};

/* ------------------------------------------------------------------ F-CK-1 */
const KING = tab([
  [8.1, 0.07, -0.05, 0.09, 0.02],
  [7.7, 0.19, -0.165, 0.215, 0.025],
  [7.1, 0.3, -0.28, 0.335, 0.03],
  [6.55, 0.375, -0.36, 0.425, 0.045],
  [5.9, 0.44, -0.43, 0.505, 0.06],
  [5.2, 0.5, -0.48, 0.59, 0.08],
  [4.2, 0.555, -0.53, 0.68, 0.1],
  [3.2, 0.6, -0.56, 0.79, 0.12],
  [2.2, 0.64, -0.58, 0.9, 0.13],
  [1.0, 0.72, -0.6, 0.9, 0.13],
  [-0.6, 0.84, -0.6, 0.8, 0.12],
  [-2.2, 0.9, -0.54, 0.72, 0.1],
  [-3.6, 0.86, -0.44, 0.62, 0.1],
  [-4.5, 0.78, -0.34, 0.52, 0.1],
]);
const KEDGE = tab([
  [4.7, 0.53],
  [4.2, 0.6],
  [3.4, 0.74],
  [2.6, 0.95],
  [2.0, 1.14],
  [1.5, 1.26],
  [0.8, 1.3],
  [-2.0, 1.3],
  [-2.3, 1.22],
  [-3.0, 1.16],
  [-4.6, 1.12],
]);
/** Engine trunks: centre, half width, bottom, top. */
const TRUNK = tab([
  [2.1, 0.975, 0.285, -0.6, -0.02],
  [1.6, 0.95, 0.32, -0.66, 0.02],
  [0.6, 0.85, 0.37, -0.71, 0.08],
  [-0.8, 0.7, 0.41, -0.7, 0.18],
  [-2.2, 0.55, 0.42, -0.58, 0.3],
  [-3.5, 0.45, 0.405, -0.42, 0.42],
  [-4.55, 0.42, 0.385, -0.335, 0.435],
]);
const KFIN = line([
  [0.55, -2.15, -5.3],
  [1.2, -2.98, -5.44],
  [2.86, -4.95, -5.78],
]);
/** The F-CK-1. `lite` gives the simpler shape used far away. */
export function king(type, lite = false) {
  const N = (n: number) => Math.max(3, Math.round(n * (lite ? 0.45 : 1))),
    B = new Shape(),
    y0 = 0.08,
    W: Wing = { le: (x) => 1.18 - 0.52 * (x - 1.2), te: (x) => -2.08 + 0.2 * (x - 1.2), y: (x) => y0 - 0.012 * (x - 1.2), k: 0.042 },
    tip = 4.36;
  hull(B, N, KING, 8.1, -4.5, 64, 0.9, 1.25, well(type.eye[2] - 0.08));
  const thick = (z: number) => (z > 2.3 ? 0.012 : z < -2.2 ? 0.05 : 0.012 + 0.055 * smooth(2.3, 0.8, z));
  for (const s of [1, -1]) {
    shoulder(B, N, s, KING, KEDGE, y0, 4.7, -4.4, 0.26, 0.12, thick);
    const o = (z: number, a: number, off = 0) => {
        const [, c, w, b, t] = TRUNK(-z),
          m = (b + t) / 2,
          h = (t - b) / 2,
          k = Math.cos(a),
          q = Math.sin(a);
        return [s * (c + Math.sign(k) * Math.abs(k) ** 0.88 * (w + off)), m + Math.sign(q) * Math.abs(q) ** 0.88 * (h + off), z];
      },
      rake = (p: number[], k: number) => [p[0], p[1], p[2] + k * ((p[1] + 0.31) * 0.62 - (Math.abs(p[0]) - 0.97) * 0.35)];
    for (const [lo, hi, up] of [
      [-0.75, -0.25, 1],
      [-0.25, 0.25, 0],
      [0.25, 0.75, 1],
      [0.75, 1.25, 0],
    ]) {
      paint(B, up ? s : lo < 0 ? s : -s, 1, up);
      sheet(B, N(12), N(40), (u, v) => rake(o(mix(2.1, -4.5, v ** 1.15), PI * mix(lo, hi, u)), (1 - v) ** 7), up ? plan : side);
    }
    B.look('#c3c6c4', 0);
    sheet(B, N(30), N(5), (u, v) => rake(o(mix(2.1, 1.35, v), PI * 2 * u, -0.022 - 0.02 * v), 1 - v));
    B.look('#1a1c1e', 3);
    sheet(B, N(30), N(4), (u, v) => o(mix(1.35, 0.3, v), PI * 2 * u, -0.045));
    B.look('#070808', 3);
    sheet(B, N(24), 1, (u, v) => {
      const p = o(0.32, PI * 2 * u, -0.045),
        c = o(0.32, 0),
        m = s * TRUNK(-0.32)[1];
      return [mix(m, p[0], v), mix(c[1], p[1], v), 0.32];
    });
    paint(B, s, 0.5);
    sheet(B, N(30), 1, (u, v) => rake(o(2.1, PI * 2 * u, -0.022 * v), 1), side);
    for (const e of [0.03, 0.055]) {
      B.look('#5c6468', 0);
      sheet(B, 2, 8, (u, v) => {
        const z = mix(2.24, 1.2, v),
          [, c, w, b, t] = TRUNK(-Math.min(z, 2.1));
        return [s * (c - w - e), mix(b + 0.03, t - 0.02, u), z];
      });
    }
    B.look('#3a3e40', 0);
    {
      const [, c, w, b, t] = TRUNK(-2.1);
      B.tube([s * (c - w - 0.042), b + 0.03, 2.24], [s * (c - w - 0.042), t - 0.02, 2.24], 0.013, 0.013, 8);
    } // plate that keeps slow air next to the body out of the inlet
    slice(
      B,
      s,
      W,
      1.24,
      tip,
      (x) => W.le(x) - 0.13 * (W.le(x) - W.te(x)),
      (x) => W.te(x) + (x < 3.45 ? 0 : 0) + 0.24 * (W.le(x) - W.te(x)),
      N(16),
      N(10),
    );
    slice(B, s, W, 4.12, tip, (x) => W.te(x) + 0.245 * (W.le(x) - W.te(x)), W.te, N(5), 2);
    {
      const x = tip + 0.055,
        y = W.y(tip);
      B.look([0.36, 0.38, 0.4], 0)
        .tube([s * x, y, 0.62], [s * x, y, -1.72], 0.05, 0.05, 12)
        .tube([s * x, y, 0.92], [s * x, y, 0.62], 0.012, 0.05, 12)
        .look('#565c60', 0)
        .box(0.05, 0.035, 1.9, s * (x + 0.05), y - 0.02, -0.55);
    }
    if (!lite) {
      for (const x of [1.95, 3.1]) {
        paint(B, s, 1, 1);
        sheet(
          B,
          8,
          6,
          (u, v) => {
            const a = u * PI,
              k = Math.sin(PI * v ** 0.7);
            return [s * (x + Math.cos(a) * 0.045 * k), W.y(x) - 0.03 - Math.sin(a) * 0.08 * k, mix(-0.75, -2.05, v)];
          },
          plan,
        );
      }
      B.look('#8b8f92', 13)
        .tube([s * 0.33, 0.1, 6.6], [s * 0.43, 0.1, 6.63], 0.012, 0.01, 6)
        .tube([s * 0.3, 0.22, 6.35], [s * 0.45, 0.25, 6.38], 0.016, 0.014, 6)
        .tube([s * 0.45, 0.25, 6.36], [s * 0.45, 0.25, 6.58], 0.014, 0.008, 6); // probes beside the nose
      if (s > 0) {
        B.look('#17191b', 3);
        for (let i = 0; i < 6; i++) B.box(0.05, 0.055, 0.022, 0.615, 0.4, 2.95 - i * 0.055);
        sheet(B.look('#5a6064', 0), 8, 8, (u, v) => {
          const a = PI * u,
            k = Math.sin(PI * clamp(v * 0.94 + 0.06, 0, 1)) ** 0.5;
          return [0.6 + Math.sin(a) * 0.055 * k, 0.43 - Math.cos(a) * 0.075 * k, mix(3.32, 2.55, v)];
        });
      }
      B.look('#c9b27a', LOOK.pane)
        .push(s * 1.27, -0.2, 1.35)
        .lathe(
          [
            [0.1, 0.004],
            [0.05, 0.025],
            [-0.08, 0.025],
            [-0.12, 0.004],
          ],
          8,
        )
        .pop();
    }
    plate(
      B,
      s,
      [
        [s * 0.6, -0.5, -2.7],
        [s * 0.74, -0.86, -3.1],
        [s * 0.74, -0.86, -3.75],
        [s * 0.56, -0.44, -3.95],
      ],
      0.018,
      1,
      0,
    );
  }
  // shroud between the engines and the housing under the fin
  paint(B, 1, 0.5);
  sheet(
    B,
    N(16),
    N(10),
    (u, v) => {
      const a = PI * u,
        z = mix(-3.2, -5.35, v),
        k = 1 - 0.45 * v;
      return [Math.cos(a) * 0.17 * k, mix(0.48, 0.38, v) + Math.sin(a) * 0.17 * k, z];
    },
    side,
  );
  B.look('#33383b', 0).box(0.16, 0.12, 0.02, 0, 0.36, -5.36);
  for (const s of [1, -1]) {
    paint(B, s, 0.25);
    sheet(
      B,
      N(10),
      N(26),
      (u, v) => {
        const z = mix(-0.6, -5.42, v),
          y = KING(-Math.max(z, -4.5))[3],
          k = smooth(0, 0.42, v),
          a = (u * PI) / 2;
        return [
          s * (0.15 * k * (1 - 0.4 * smooth(0.8, 1, v)) + 0.004) * Math.cos(a) ** 0.6,
          y - 0.1 + (0.1 + 0.3 * k) * Math.sin(a) ** 0.7,
          z,
        ];
      },
      side,
    );
  }
  blade(B, N, KFIN, 0.55, 2.86, 0, 0.74);
  B.look([0.36, 0.38, 0.4], 0);
  {
    const [, a, b] = KFIN(2.86);
    B.box(0.1, 0.1, a - b + 0.06, 0, 2.83, (a + b) / 2 - 0.05, 0.7).tube([0, 2.7, b + 0.1], [0, 2.7, b - 0.16], 0.03, 0.03, 8);
  }
  B.look('#cfd1cf', 0)
    .tube([0, 0.02, 8.05], [0, 0.03, 8.32], 0.034, 0.018, 12)
    .look('#8d9194', 13)
    .tube([0, 0.03, 8.32], [0, 0.03, 8.55], 0.014, 0.008, 10);
  if (!lite) {
    B.look('#5b6064', 0);
    for (const x of [-0.17, -0.057, 0.057, 0.17])
      for (const e of [0.006, -0.006]) B.quad([x + e, 0.52, 5.78], [x + e, 0.52, 5.58], [x + e, 0.61, 5.56], [x + e, 0.6, 5.64]);
    B.look('#6f7579', 0);
    antenna(B, 0.88, 1.5, 0.17);
    antenna(B, 0.8, -0.3, 0.12);
    for (const z of [3.6, 2.6])
      for (const x of [0.008, -0.008]) B.quad([x, -0.54, z + 0.12], [x, -0.54, z - 0.1], [x, -0.74, z - 0.16], [x, -0.74, z - 0.05]);
  }
  for (const s of [1, -1]) {
    const n = N(30);
    B.look('#55504c', 13);
    sheet(B, n, 1, (u, v) => {
      const a = u * PI * 2,
        r = mix(0.395, 0.375, v);
      return [s * 0.42 + Math.cos(a) * r, 0.05 + Math.sin(a) * r, mix(-4.48, -4.62, v)];
    });
    B.look('#241f1c', 3);
    sheet(B, n, 2, (u, v) => {
      const a = u * PI * 2;
      return [s * 0.42 + Math.cos(a) * 0.3, 0.05 + Math.sin(a) * 0.3, mix(-4.75, -3.7, v)];
    });
    B.look('#0b0a09', 3);
    sheet(B, n, 1, (u, v) => {
      const a = u * PI * 2;
      return [s * 0.42 + Math.cos(a) * 0.3 * v, 0.05 + Math.sin(a) * 0.3 * v, -3.72];
    });
  }
  const eye = type.eye;
  office(B, eye[1] - 0.04, eye[2] - 0.08, 0.42);

  const moving = [];
  for (const s of [1, -1]) {
    const back = (x: number) => W.te(x) + 0.24 * (W.le(x) - W.te(x)),
      front = (x: number) => W.le(x) - 0.13 * (W.le(x) - W.te(x)),
      h = (x: number, f: Span) => [s * x, W.y(x), f(x)];
    add(
      moving,
      slice(new Shape(), s, W, 1.34, 4.1, (x) => back(x) + 0.02, W.te, N(7), N(9), true),
      h(1.34, back),
      h(4.1, back),
      (f) => -20 * DEG * (f.flap ?? 0) - s * (f.controls?.roll ?? 0) * 18 * DEG,
    );
    add(
      moving,
      slice(new Shape(), s, W, 1.34, tip - 0.02, W.le, front, N(7), N(9)),
      h(1.34, front),
      h(tip, front),
      (f) => ((f.gear ?? 1) > 0.5 ? (f.onGround ? 0 : 15) : clamp(((f.alpha ?? 0) / DEG - 2) * 1.6, 0, 25)) * DEG,
    );
    const T = new Shape(),
      y = (x: number) => 0.02 - (x - 1.1) * 0.13;
    plate(
      T,
      s,
      [
        [s * 1.12, y(1.12), -3.05],
        [s * 2.62, y(2.62), -4.22],
        [s * 2.62, y(2.62), -4.86],
        [s * 1.12, y(1.12), -4.98],
      ],
      0.038,
      0.1,
      1,
      N(12),
      N(8),
    );
    T.look('#6b7074', 0).tube([s * 1.02, 0.03, -4.1], [s * 1.16, 0.02, -4.1], 0.1, 0.08, 12);
    moving.push({
      shape: T,
      geo: T.geometry(),
      hinge: V(s * 1.12, 0.02, -4.1),
      axis: V(1, 0, 0),
      drive: (f) => ((f.controls?.pitch ?? 0) * 22 + (f.controls?.trim ?? 0) * 5 - s * (f.controls?.roll ?? 0) * 8) * DEG,
    });
  }
  {
    const T = blade(new Shape(), N, KFIN, 0.8, 2.7, 0.745, 1, 0.045, 0.25, true),
      h = (y: number) => {
        const [, a, b] = KFIN(y);
        return V(0, y, a - (a - b) * 0.75);
      };
    moving.push({
      shape: T,
      geo: T.geometry(),
      hinge: h(0.8),
      axis: h(2.7).sub(h(0.8)).normalize(),
      drive: (f) => -(f.controls?.yaw ?? 0) * 28 * DEG,
    });
  }
  {
    const T = new Shape();
    paint(T, 1, 1, 1);
    for (const e of [0, 0.02]) sheet(T, 6, 4, (u, v) => [mix(-0.3, 0.3, u), -0.625 + e, mix(-0.2, -1.35, v)], plan);
    T.look('#8f2a20', 0);
    sheet(T, 4, 1, (u, v) => [mix(-0.26, 0.26, u), -0.602, mix(-0.3, -1.25, v)]);
    moving.push({ shape: T, geo: T.geometry(), hinge: V(0, -0.61, -0.2), axis: V(1, 0, 0), drive: (f) => -(f.spoil ?? 0) * 52 * DEG });
  }

  const sill = (z: number) => KING(-z)[3] - 0.05,
    wide = line([
      [0, 0.02],
      [0.06, 0.22],
      [0.18, 0.36],
      [0.32, 0.425],
      [0.55, 0.44],
      [0.78, 0.37],
      [0.92, 0.25],
      [1, 0.12],
    ]),
    high = line([
      [0, 0.02],
      [0.08, 0.17],
      [0.2, 0.34],
      [0.32, 0.47],
      [0.44, 0.535],
      [0.55, 0.53],
      [0.7, 0.42],
      [0.85, 0.24],
      [1, 0.05],
    ]),
    cap = bubble(5.42, 1.95, wide, high, sill),
    arch = 0.315;
  const glass = new Shape().look('#0c0e10', LOOK.pane),
    screen = new Shape().look('#0c0e10', LOOK.pane),
    frame = new Shape(),
    F = [0.33, 0.35, 0.37];
  sheet(glass, N(24), N(24), (u, v) => cap(u, mix(arch, 0.86, v)));
  sheet(screen, N(24), N(12), (u, v) => cap(u, mix(0.0, arch, v)));
  B.look(F, 0);
  sheet(B, N(24), 1, (u, v) => cap(u, mix(arch - 0.022, arch - 0.003, v), 0.01));
  for (const q of [0, 1])
    sheet(B, 1, N(12), (u, v) => {
      const p = cap(q, v * arch, 0.014);
      return [p[0], p[1] + mix(-0.05, 0.03, u), p[2]];
    });
  frame.look(F, 0);
  sheet(frame, N(24), 1, (u, v) => cap(u, mix(arch + 0.003, arch + 0.024, v), 0.01));
  for (const q of [0, 1])
    sheet(frame, 1, N(20), (u, v) => {
      const p = cap(q, mix(arch, 0.9, v), 0.014);
      return [p[0], p[1] + mix(-0.05, 0.04, u), p[2]];
    });
  for (const s of [1, -1]) {
    paint(frame, s, 0, 1);
    sheet(frame, N(14), N(5), (u, v) => cap((s > 0 ? 0 : 0.5) + u * 0.5, mix(0.855, 1, v), 0.006), plan);
  }

  const g = type.groundY,
    legs = [1, -1].map((s) =>
      leg(s, [s * 0.92, -0.5, -0.42], [s * 1.05, g + 0.34, -0.6], 0.34, 0.22, {
        r: 0.066,
        brace: [-s * 0.12, 0.02, 0.62],
        stay: [-s * 0.42, -0.05, -0.05],
        door: [0.32, 0.02, 0.75, -0.55, 0.42],
        bay: [s * 0.98, -0.24, 0.55, 0.26],
        fold: [s * 0.32, 0.02, -s, -s * 0.18, 0.05, 0],
      }),
    );
  legs.push(
    leg(0, [0, -0.46, 4.3], [0, g + 0.245, 4.25], 0.245, 0.15, {
      r: 0.058,
      brace: [0, 0.04, 0.62],
      door: [-0.22, 0.02, 1.05, -0.35, 0.36],
      lamp: 0.36,
      bay: [0, -0.33, 3.25, 0.12, 1],
      fold: [-0.22, 0.02, 1, 0, 0.04, 0],
    }),
  );
  return {
    geo: B.geometry(),
    skin: white,
    paint: kingSkin,
    sheet: [8.6, -1.32],
    half: tip,
    lite,
    decal: white,
    moving,
    legs,
    glass: glass.geometry(),
    screen: screen.geometry(),
    canopy: frame.geometry(),
    hood: [0.86, 2.35],
    nozzle: [0.37, 0.41, 0.45, 0.49, 0.53].map((r) => nozzle(r, N, 0.67).geometry()),
    burners: [
      [0.42, 0.05, -4.5],
      [-0.42, 0.05, -4.5],
    ],
    flame: flame(),
    jet: 0.67,
    fire: 1.08,
    rig: (a) => new Rig(a),
    lamps: lamps([4.45, 0.05, 0.1], [0, 0.46, -5.42], [0, 2.92, -5.3], [-0.95, 4.45]),
    style: 6,
  };
}

/* ------------------------------------------------------------------ Mirage 2000-5 */
const MIR = tab([
  [7.8, 0.05, -0.03, 0.07, 0.02],
  [7.35, 0.165, -0.13, 0.215, 0.045],
  [6.8, 0.275, -0.215, 0.365, 0.08],
  [6.3, 0.355, -0.275, 0.485, 0.11],
  [5.6, 0.44, -0.32, 0.64, 0.17],
  [5.0, 0.49, -0.345, 0.75, 0.21],
  [4.2, 0.54, -0.37, 0.86, 0.26],
  [3.4, 0.585, -0.39, 1.0, 0.31],
  [2.6, 0.63, -0.405, 1.14, 0.36],
  [1.4, 0.68, -0.41, 1.22, 0.4],
  [-0.4, 0.73, -0.4, 1.23, 0.42],
  [-2.2, 0.75, -0.355, 1.2, 0.43],
  [-3.8, 0.71, -0.27, 1.13, 0.43],
  [-4.8, 0.65, -0.2, 1.06, 0.43],
  [-5.3, 0.61, -0.175, 1.035, 0.43],
]);
const MFIN = line([
  [1.0, -1.05, -5.18],
  [1.35, -1.62, -5.28],
  [3.18, -4.62, -5.72],
]);
/** The Mirage 2000-5. `lite` gives the simpler shape used far away. */
export function mirage(type, lite = false) {
  const N = (n: number) => Math.max(3, Math.round(n * (lite ? 0.45 : 1))),
    B = new Shape(),
    W: Wing = { le: (x) => 2.95 - 1.6 * (x - 0.62), te: (x) => -3.92 + 0.1 * (x - 0.62), y: (x) => -0.1 - 0.012 * (x - 0.62), k: 0.031 },
    tip = 4.5,
    hinge = (x: number) => W.te(x) + 0.62 - 0.05 * (x - 0.7),
    nose = (x: number) => W.le(x) - 0.3;
  hull(B, N, MIR, 7.8, -5.3, 66, 0.96, 1.25, well(type.eye[2] - 0.08));
  for (const s of [1, -1]) {
    slice(B, s, W, 0.45, 1.62, W.le, hinge, N(26), N(5));
    slice(B, s, W, 1.62, tip, nose, hinge, N(26), N(12));
    slice(B, s, W, 0.45, 0.8, (x) => hinge(x), W.te, N(5), 2);
    // fillet between wing and body, and the bulge that covers the gear and pumps underneath
    paint(B, s, 0, 1);
    sheet(
      B,
      N(8),
      N(40),
      (u, v) => {
        const z = mix(2.6, -3.9, v),
          [, w, , ,] = MIR(-z),
          r = 0.3 * Math.sin(PI * clamp(v * 0.94 + 0.03, 0, 1)) ** 0.5,
          x = w * 0.985,
          y = W.y(x) + 0.03;
        return [s * (x - 0.05 + (r + 0.05) * u), y + r * (1 - u) ** 2.3, z];
      },
      plan,
    );
    // half-round inlet with its shock cone, running back into the body
    const o = (z: number, a: number, off = 0) => {
      const v = clamp((3.42 - z) / 4.4, 0, 1),
        k = 1 - v * v * (3 - 2 * v),
        rx = 0.435 * k + 0.02,
        ry = 0.445 * (0.55 + 0.45 * k),
        bx = MIR(-z)[1] - 0.06;
      return [s * (bx + Math.max(0, Math.cos(a)) ** 0.92 * (rx + 0.06 + off)), 0.4 + Math.sin(a) * (ry + off), z];
    };
    for (const [lo, hi, up] of [
      [-0.5, -0.28, 1],
      [-0.28, 0.28, 0],
      [0.28, 0.5, 1],
    ]) {
      paint(B, s, up ? (lo < 0 ? 1 : 0) : 0.5, up);
      sheet(B, N(up ? 6 : 14), N(36), (u, v) => o(mix(3.42, -1.0, v ** 1.2), PI * mix(lo, hi, u)), up ? plan : side);
    }
    paint(B, s, 0.5);
    sheet(B, N(24), 1, (u, v) => o(3.42 - v * 0.02, PI * (u - 0.5), -0.018 * v), side);
    B.look('#9da3a4', 0);
    sheet(B, N(24), 3, (u, v) => o(mix(3.41, 2.7, v), PI * (u - 0.5), -0.018 - 0.03 * v));
    B.look('#141618', 3);
    sheet(B, N(24), 2, (u, v) => o(mix(2.7, 1.9, v), PI * (u - 0.5), -0.05));
    B.look('#060707', 3);
    sheet(B, N(20), 1, (u, v) => {
      const p = o(1.95, PI * (u - 0.5), -0.05);
      return [mix(s * 0.6, p[0], v), mix(0.4, p[1], v), 1.95];
    });
    paint(B, s, 0.5);
    sheet(
      B,
      N(16),
      N(10),
      (u, v) => {
        const z = mix(4.02, 3.15, v),
          a = PI * (u - 0.5),
          r = v < 0.72 ? 0.27 * (v / 0.72) ** 0.92 : mix(0.27, 0.2, (v - 0.72) / 0.28);
        return [s * (MIR(-z)[1] - 0.02 + Math.cos(a) * r), 0.4 + Math.sin(a) * r, z];
      },
      side,
    );
    // small strake on the shoulder of the inlet
    for (const f of [1, -1]) {
      paint(B, s, f > 0 ? 0 : 1, 1);
      sheet(
        B,
        6,
        10,
        (u, v) => {
          const z = mix(3.18, 2.02, v),
            p = o(z, 0.3 * PI),
            w = 0.3 * Math.sin(PI * clamp(v * 0.62, 0, 1));
          return [p[0] + s * w * u, p[1] + f * 0.012 * (1 - u) + 0.05 * u * v, z];
        },
        plan,
      );
    }
    if (!lite) {
      for (const [x, z, l] of [
        [1.35, -2.6, 0.95],
        [2.35, -2.8, 0.85],
        [3.4, -3.0, 0.7],
      ]) {
        paint(B, s, 1, 1);
        sheet(
          B,
          8,
          6,
          (u, v) => {
            const a = u * PI,
              k = Math.sin(PI * v ** 0.7);
            return [s * (x + Math.cos(a) * 0.05 * k), W.y(x) - 0.03 - Math.sin(a) * 0.09 * k, z + l * (0.5 - v)];
          },
          plan,
        );
      }
      B.look('#8b8f92', 13)
        .tube([s * 0.33, 0.12, 6.05], [s * 0.45, 0.12, 6.08], 0.012, 0.01, 6)
        .tube([s * 0.36, -0.06, 5.75], [s * 0.47, -0.08, 5.78], 0.014, 0.012, 6);
      B.look('#c9b27a', LOOK.pane)
        .push(s * 4.5, W.y(tip), -3.25)
        .lathe(
          [
            [0.1, 0.004],
            [0.05, 0.022],
            [-0.08, 0.022],
            [-0.12, 0.004],
          ],
          8,
        )
        .pop();
      B.look('#17191b', 3).box(0.03, 0.1, 0.34, s * 0.9, 0.72, 2.45);
    }
  }
  // fin with its long fillet, warning pods and the parachute housing at its foot
  for (const s of [1, -1]) {
    paint(B, s, 0.25);
    sheet(
      B,
      N(10),
      N(26),
      (u, v) => {
        const z = mix(0.2, -5.25, v),
          y = MIR(-z)[3],
          k = smooth(0, 0.4, v),
          a = (u * PI) / 2;
        return [
          s * (0.13 * k * (1 - 0.3 * smooth(0.85, 1, v)) + 0.004) * Math.cos(a) ** 0.6,
          y - 0.1 + (0.1 + 0.16 * k) * Math.sin(a) ** 0.7,
          z,
        ];
      },
      side,
    );
  }
  blade(B, N, MFIN, 1.0, 3.18, 0, 0.77, 0.04);
  {
    const top = line([
      [3.18, -4.62, -5.72],
      [3.4, -5.02, -5.84],
      [3.55, -5.42, -5.86],
    ]);
    blade(B, N, top, 3.18, 3.55, 0, 1, 0.035, 0.25);
  }
  B.look([0.45, 0.47, 0.48], 0)
    .tube([0, 1.2, -4.35], [0, 1.18, -5.62], 0.1, 0.135, 16)
    .look('#3a3e40', 0)
    .tube([0, 1.18, -5.62], [0, 1.18, -5.8], 0.125, 0.085, 16);
  B.look('#54595c', 0)
    .tube([0, 3.02, -5.2], [0, 3.02, -5.95], 0.045, 0.055, 12)
    .look('#1f2224', 0)
    .tube([0, 3.02, -5.95], [0, 3.02, -6.02], 0.052, 0.03, 12);
  {
    const [, a] = MFIN(2.75);
    B.look('#54595c', 0).tube([0, 2.75, a + 0.16], [0, 2.75, a - 0.25], 0.03, 0.05, 10);
  }
  B.look('#8d9194', 13).tube([0, 0.02, 7.74], [0, 0.02, 8.3], 0.026, 0.01, 10);
  if (!lite) {
    B.look('#b9a84a', 0);
    antenna(B, 1.17, 2.2, 0.13, 0.12);
    B.look('#6f7579', 0);
    antenna(B, 1.22, 0.9, 0.24);
    antenna(B, 1.22, -0.4, 0.12);
    for (const x of [0.008, -0.008]) B.quad([x, -0.36, 4.0], [x, -0.36, 3.8], [x, -0.55, 3.72], [x, -0.55, 3.84]);
    B.look('#8b8f92', 13).tube([0, -0.28, 6.05], [0, -0.42, 6.02], 0.014, 0.012, 6);
  }
  {
    const n = N(36),
      at = 0.43;
    B.look('#6a635c', 13);
    sheet(B, n, 1, (u, v) => {
      const a = u * PI * 2,
        r = mix(0.605, 0.59, v);
      return [Math.cos(a) * r, at + Math.sin(a) * r, mix(-5.28, -5.46, v)];
    });
    B.look('#241f1c', 3);
    sheet(B, n, 2, (u, v) => {
      const a = u * PI * 2;
      return [Math.cos(a) * 0.46, at + Math.sin(a) * 0.46, mix(-5.7, -4.3, v)];
    });
    B.look('#0b0a09', 3);
    sheet(B, n, 1, (u, v) => {
      const a = u * PI * 2;
      return [Math.cos(a) * 0.46 * v, at + Math.sin(a) * 0.46 * v, -4.32];
    });
  }
  const eye = type.eye;
  office(B, eye[1] - 0.04, eye[2] - 0.08, 0.4);

  const moving = [],
    P = (s: number, x: number, f: Span) => [s * x, W.y(x), f(x)];
  for (const s of [1, -1]) {
    for (const [a, b, r] of [
      [0.82, 2.6, 10],
      [2.62, 4.44, 14],
    ])
      add(
        moving,
        slice(new Shape(), s, W, a, b, (x) => hinge(x) - 0.012, W.te, N(6), N(7), true),
        P(s, a, hinge),
        P(s, b, hinge),
        (f) => ((f.controls?.pitch ?? 0) * 20 + (f.controls?.trim ?? 0) * 5 - s * (f.controls?.roll ?? 0) * r) * DEG,
      );
    add(
      moving,
      slice(new Shape(), s, W, 1.64, tip - 0.01, W.le, nose, N(6), N(9)),
      P(s, 1.64, nose),
      P(s, tip, nose),
      (f) => ((f.gear ?? 1) > 0.5 && (f.onGround ?? true) ? 0 : clamp(((f.alpha ?? 0) / DEG - 4) * 1.7, 0, 17)) * DEG,
    );
    for (const q of [1, -1]) {
      const T = new Shape();
      paint(T, s, q > 0 ? 0 : 1, 1);
      const x0 = 0.98,
        y = W.y(1.1) + q * 0.095;
      sheet(T, 4, 3, (u, v) => [s * mix(x0, x0 + 0.3, u), y + q * 0.012, mix(1.15, 0.6, v)], plan);
      T.look('#8f2a20', 0);
      sheet(T, 3, 1, (u, v) => [s * mix(x0 + 0.02, x0 + 0.28, u), y, mix(1.12, 0.63, v)]);
      moving.push({
        shape: T,
        geo: T.geometry(),
        hinge: V(s * 1.1, y, 1.15),
        axis: V(1, 0, 0),
        drive: (f) => q * (f.spoil ?? 0) * 68 * DEG,
      });
    }
  }
  {
    const T = blade(new Shape(), N, MFIN, 1.32, 3.1, 0.775, 1, 0.04, 0.25, true),
      h = (y: number) => {
        const [, a, b] = MFIN(y);
        return V(0, y, a - (a - b) * 0.78);
      };
    moving.push({
      shape: T,
      geo: T.geometry(),
      hinge: h(1.32),
      axis: h(3.1).sub(h(1.32)).normalize(),
      drive: (f) => -(f.controls?.yaw ?? 0) * 25 * DEG,
    });
  }

  const sill = (z: number) => MIR(-z)[3] - 0.07,
    wide = line([
      [0, 0.02],
      [0.08, 0.2],
      [0.22, 0.335],
      [0.38, 0.385],
      [0.6, 0.4],
      [0.82, 0.37],
      [1, 0.3],
    ]),
    high = line([
      [0, 0.02],
      [0.1, 0.14],
      [0.24, 0.32],
      [0.38, 0.45],
      [0.52, 0.5],
      [0.68, 0.47],
      [0.85, 0.37],
      [1, 0.24],
    ]),
    cap = bubble(5.42, 2.92, wide, high, sill),
    arch = 0.385;
  const glass = new Shape().look('#0c0e10', LOOK.pane),
    screen = new Shape().look('#0c0e10', LOOK.pane),
    frame = new Shape(),
    F = [0.42, 0.45, 0.47];
  sheet(glass, N(24), N(20), (u, v) => cap(u, mix(arch, 0.97, v)));
  sheet(screen, N(24), N(14), (u, v) => cap(u, v * arch));
  B.look(F, 0);
  sheet(B, N(24), 1, (u, v) => cap(u, mix(arch - 0.03, arch - 0.003, v), 0.012));
  for (const q of [0, 1])
    sheet(B, 1, N(12), (u, v) => {
      const p = cap(q, v * arch, 0.014);
      return [p[0], p[1] + mix(-0.05, 0.035, u), p[2]];
    });
  for (const u0 of [0.36, 0.64]) sheet(B, 1, N(10), (u, v) => cap(u0 + (u - 0.5) * 0.022, mix(0.05, arch, v), 0.008));
  frame.look(F, 0);
  for (const [a, b] of [
    [arch + 0.003, arch + 0.032],
    [0.95, 1],
  ])
    sheet(frame, N(24), 1, (u, v) => cap(u, mix(a, b, v), 0.012));
  for (const q of [0, 1])
    sheet(frame, 1, N(20), (u, v) => {
      const p = cap(q, mix(arch, 1, v), 0.014);
      return [p[0], p[1] + mix(-0.05, 0.055, u), p[2]];
    });
  for (const s of [1, -1]) {
    paint(B, s, 0, 1);
    sheet(
      B,
      N(14),
      N(12),
      (u, v) => {
        const z = mix(2.94, 0.9, v),
          e = 1 - smooth(0, 1, v),
          y = sill(z),
          a = PI * ((s > 0 ? 0 : 0.5) + u * 0.5);
        return [Math.cos(a) * (0.3 + 0.1 * v), y - 0.02 * v + Math.sin(a) ** 0.85 * (0.245 * e + 0.055), z];
      },
      plan,
    );
  }

  const g = type.groundY,
    legs = [1, -1].map((s) =>
      leg(s, [s * 1.52, -0.34, -0.5], [s * 1.7, g + 0.37, -0.6], 0.37, 0.2, {
        r: 0.07,
        brace: [-s * 0.1, 0.12, 0.7],
        stay: [-s * 0.75, 0.1, 0.02],
        door: [0.24, 0.12, 0.42, -0.42, 0.62],
        bay: [s * 0.4, -0.07, -0.55, 0.24, 1],
        fold: [s * 0.24, 0.12, s, 0, 0.01, 0],
      }),
    );
  legs.push(
    leg(0, [0, -0.3, 4.62], [0, g + 0.18, 4.45], 0.18, 0.115, {
      r: 0.056,
      twin: 0.115,
      brace: [0, 0.06, 0.6],
      door: [-0.2, 0.02, 0.3, -0.55, 0.34],
      lamp: 0.42,
      bay: [0, -0.2, 3.45, 0.08],
      fold: [-0.2, 0.02, 1, 0, 0.05, 0],
    }),
  );
  return {
    geo: B.geometry(),
    skin: white,
    paint: mirageSkin,
    sheet: [8.45, -1.02],
    half: tip,
    lite,
    decal: white,
    moving,
    legs,
    glass: glass.geometry(),
    screen: screen.geometry(),
    canopy: frame.geometry(),
    hood: [1.02, 2.96],
    nozzle: [0.37, 0.41, 0.45, 0.49, 0.53].map((r) => nozzle(r, N, 1.05).geometry()),
    burners: [[0, 0.43, -5.3]],
    flame: flame(),
    jet: 1.05,
    fire: 0.98,
    rig: (a) => new Rig(a),
    lamps: lamps([4.52, -0.14, -3.2], [0, 1.18, -5.84], [0, 3.6, -5.6], [-0.82, 4.75]),
    style: 6,
  };
}
/** What the pilot sees of the aircraft from the seat, in plain paint. */
export function outlook(id: string, B: Shape, eye: number[]) {
  const P = (p: number[]) => [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]],
    K = id === 'FCK1',
    at = K ? KING : MIR,
    dark = K ? '#6b7680' : '#7f8a92',
    midt = K ? '#7e8890' : '#8c969c',
    fin = K ? KFIN : MFIN,
    tip = K ? 4.36 : 4.5,
    le: Span = K ? (x) => 1.18 - 0.52 * (x - 1.2) : (x) => 2.95 - 1.6 * (x - 0.62),
    te: Span = K ? (x) => -2.08 + 0.2 * (x - 1.2) : (x) => -3.92 + 0.1 * (x - 0.62),
    wy = K ? 0.08 : -0.1,
    root = K ? 1.24 : 0.5,
    back = K ? 1.95 : 0.95;
  B.look(dark, 0);
  sheet(B, 26, 20, (u, v) => P(ring(at, mix(K ? 8.1 : 7.8, 5.4, v), PI * u)));
  sheet(B, 22, 26, (u, v) => P(ring(at, mix(back + 0.6, -4.4, v), PI * u)));
  for (const s of [1, -1]) {
    B.look(midt, 0);
    sheet(B, 14, 12, (u, v) => {
      const x = mix(root, tip, v),
        c = le(x) - te(x),
        q = u * u;
      return P([s * x, wy + foil(q, 0.035) * c, le(x) - q * c]);
    });
    if (K) {
      B.look(dark, 0);
      sheet(B, 8, 26, (u, v) => {
        const z = mix(4.7, -2, v),
          R = ring(at, z, 0.1 * PI),
          e = Math.max(R[0], KEDGE(-z)[1]);
        return P([s * mix(R[0], e, u), wy + (R[1] - wy) * (1 - u) ** 2.3, z]);
      });
    } else {
      B.look(dark, 0);
      sheet(B, 12, 14, (u, v) => {
        const z = mix(3.42, 0.2, v),
          a = PI * (u - 0.5),
          k = 1 - v * 0.8,
          x = MIR(-z)[1];
        return P([s * (x - 0.05 + Math.max(0, Math.cos(a)) * 0.48 * k), 0.4 + Math.sin(a) * 0.44, z]);
      });
    }
    B.look(midt, 0);
    sheet(B, 10, 10, (u, v) => {
      const y = mix(K ? 0.6 : 1.05, K ? 2.86 : 3.5, v),
        [, a, b] = fin(y),
        c = a - b,
        q = u * u;
      return P([s * foil(q, 0.045) * c, y, a - q * c]);
    });
  }
  B.look('#8d9194', 1).tube(P([0, 0.02, K ? 8.05 : 7.75]), P([0, 0.02, K ? 8.55 : 8.3]), 0.02, 0.008, 8);
}
