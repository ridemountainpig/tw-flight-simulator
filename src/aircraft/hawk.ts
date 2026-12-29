// The UH-60M as seen from outside: cabin, engine deck, folding tail, four-blade main rotor, canted tail rotor and fixed gear.
// Built from published dimensions. Body frame: x left, y up, z nose, metres, origin at the centre of gravity.
import { THREE, DEG, clamp, mix, smooth, texture, white, Shape } from '../core/core';
import { LOOK, curve, sheet, foil } from './airframe';
import type { Vec } from '../core/domain';
const PI = Math.PI,
  H = LOOK.hawk,
  HUB = [0, 2.05, 0],
  TAIL = [-0.42, 1.98, -9.93],
  sg = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

/** Sections: distance forward, half width, bottom, top, height of the widest point, squareness (small is square). */
const BODY = [
  [4.5, 0.1, -0.66, -0.46, -0.56, 0.9],
  [4.45, 0.34, -0.9, -0.33, -0.58, 0.78],
  [4.28, 0.6, -1.06, -0.2, -0.6, 0.68],
  [3.9, 0.8, -1.18, -0.1, -0.6, 0.6],
  [3.5, 0.92, -1.22, 0.0, -0.55, 0.54],
  [3.05, 1.04, -1.29, 0.37, -0.45, 0.48],
  [2.62, 1.11, -1.33, 0.69, -0.35, 0.44],
  [2.3, 1.15, -1.34, 0.76, -0.3, 0.42],
  [1.4, 1.18, -1.35, 0.78, -0.3, 0.38],
  [-1.2, 1.18, -1.35, 0.78, -0.3, 0.38],
  [-1.9, 1.12, -1.31, 0.77, -0.27, 0.42],
  [-2.7, 0.92, -1.12, 0.75, -0.18, 0.5],
  [-3.5, 0.68, -0.82, 0.72, -0.05, 0.58],
  [-4.3, 0.5, -0.56, 0.68, 0.06, 0.64],
  [-6.2, 0.38, -0.32, 0.62, 0.15, 0.7],
  [-8.2, 0.27, -0.1, 0.58, 0.24, 0.74],
  [-8.75, 0.2, 0.0, 0.52, 0.26, 0.8],
];
const COWL = [
  [2.66, 0.18, 0.5, 0.68, 0.6, 0.8],
  [2.4, 0.36, 0.5, 0.83, 0.6, 0.66],
  [1.9, 0.46, 0.5, 1.02, 0.7, 0.58],
  [1.2, 0.52, 0.5, 1.22, 0.8, 0.54],
  [0.5, 0.55, 0.5, 1.46, 0.9, 0.52],
  [-0.4, 0.55, 0.5, 1.48, 0.9, 0.52],
  [-1.3, 0.54, 0.5, 1.28, 0.85, 0.54],
  [-2.3, 0.5, 0.5, 1.12, 0.8, 0.58],
  [-3.2, 0.4, 0.45, 0.94, 0.65, 0.62],
  [-4.2, 0.24, 0.4, 0.72, 0.55, 0.7],
  [-4.7, 0.1, 0.4, 0.6, 0.5, 0.8],
];
const tab = (T: number[][]) => curve(T, (r: number) => -r[0]),
  body = tab(BODY),
  cowl = tab(COWL);
const ring = (f, z: number, a: number, off = 0) => {
  const [, w, b, t, c, e] = f(-z),
    s = Math.sin(a),
    k = Math.cos(a);
  return [sg(k, e) * (w + off), c + sg(s, e) * ((s > 0 ? t - c : c - b) + off), z];
};
/** Half width of the body at a height, and its top at a distance sideways. */
const wide = (z: number, y: number) => {
  const [, w, b, t, c, e] = body(-z),
    q = clamp(y > c ? (y - c) / (t - c) : (c - y) / (c - b), 0, 1) ** (1 / e);
  return w * Math.sqrt(Math.max(0, 1 - q * q)) ** e;
};
const roof = (z: number, x: number) => {
  const [, w, , t, c, e] = body(-z),
    q = clamp(Math.abs(x) / w, 0, 1) ** (1 / e);
  return c + (t - c) * Math.sqrt(Math.max(0, 1 - q * q)) ** e;
};
const side = (u: number, v: number, p: Vec) => [p[2], p[1]],
  plan = (u: number, v: number, p: Vec) => [p[0], p[2]],
  paint = (B: Shape, s: number, tone = 0) => B.look([s > 0 ? 1 : 0, tone, 0], H);
/** A piece of the side, between two heights that may slope; and of the roof. */
/** Angle round the body of a height on its side, and of a distance from the middle of its roof. Laying glass out by angle keeps it on the skin where the shoulder turns. */
const angY = (z: number, y: number) => {
    const [, , b, t, c, e] = body(-z),
      q = clamp(y > c ? (y - c) / (t - c) : (c - y) / (c - b), 0, 1) ** (1 / e);
    return (y > c ? 1 : -1) * Math.asin(q);
  },
  angX = (z: number, x: number) => {
    const [, w, , , , e] = body(-z);
    return Math.acos(clamp(Math.abs(x) / w, 0, 1) ** (1 / e)) * 1;
  };
const patch = (B: Shape, s: number, z0: number, z1: number, lo, hi, off: number, n = 14, m = 16) =>
  sheet(B, n, m, (u, v) => {
    const z = mix(z0, z1, u),
      p = ring(body, z, mix(angY(z, lo(z)), angY(z, hi(z)), v), off);
    return [s * p[0], p[1], z];
  });
const over = (B: Shape, x0: number, x1: number, z0: number, z1: number, off: number, n = 20, m = 28) =>
  sheet(B, n, m, (u, v) => {
    const z = mix(z0, z1, v),
      X = (q: number) => q * (Math.abs(q) > 0.22 ? 1 + (0.36 * (3.5 - z) * (Math.abs(q) - 0.22)) / 0.66 : 1),
      A = (q: number) => (q < 0 ? PI - angX(z, X(q)) : angX(z, X(q))),
      p = ring(body, z, mix(A(x0), A(x1), u), off);
    return [p[0], p[1], z + off * 0.5];
  });
/** Skin beside the windscreen, from a place on the roof round the shoulder down to a height. */
const rib = (B: Shape, k: number, z0: number, z1: number, x, y, off: number, n = 14, m = 16) =>
  sheet(B, m, n, (v, u) => {
    const z = mix(z0, z1, v),
      [, w, , t, c, e] = body(-z),
      a0 = Math.acos(clamp(x(z) / w, 0, 1) ** (1 / e)),
      a1 = Math.asin(clamp((y(z) - c) / (t - c), 0, 1) ** (1 / e)),
      p = ring(body, z, mix(a0, a1, u), off);
    return [k * p[0], p[1], p[2]];
  });
const line = (z0: number, y0: number, z1: number, y1: number) => (z: number) => mix(y0, y1, (z - z0) / (z1 - z0));

/** The Black Hawk. `lite` gives the simpler shape used far away. */
export function hawk(type, lite) {
  const B = new Shape(),
    N = (n: number) => (lite ? Math.max(4, Math.round(n * 0.55)) : n);
  for (const s of [1, -1]) {
    paint(B, s);
    sheet(
      B,
      N(36),
      N(110),
      (u, v) => {
        const p = ring(body, mix(4.5, -8.75, v), PI * (u - 0.5));
        return [p[0] * s, p[1], p[2]];
      },
      side,
    );
    paint(B, s);
    sheet(
      B,
      N(20),
      N(56),
      (u, v) => {
        const p = ring(cowl, mix(2.66, -4.7, v), PI * 0.5 * (1 - u) + (u - 1) * 0 + 0 - 0.25 * u);
        return [p[0] * s, p[1], p[2]];
      },
      side,
    );
  }
  paint(B, 1);
  sheet(
    B,
    N(24),
    3,
    (u, v) => {
      const p = ring(body, 4.5, u * PI * 2);
      return [p[0] * v, mix(-0.56, p[1], v), 4.5 + 0.02 * (1 - v * v)];
    },
    side,
  );

  // ---- glass: windscreens, door windows, chin windows, cabin windows, each in its frame
  const frame = '#23272a',
    pane = (s: number, z0: number, z1: number, lo, hi) => {
      const e = 0.035,
        L = (f, d: number) => (z) => f(z) + d;
      B.look(frame, 0);
      patch(B, s, z0 + e, z1 - e, L(lo, -e), L(hi, e), 0.01);
      B.look('#0b1013', LOOK.pane);
      patch(B, s, z0, z1, lo, hi, 0.018);
    };
  for (const [a, b] of [
    [0.22, 0.8],
    [-0.22, -0.8],
    [-0.15, 0.15],
  ]) {
    B.look(frame, 0);
    over(B, a - Math.sign(b - a) * 0.025, b + Math.sign(b - a) * 0.04, 3.52, 2.6, 0.01);
    B.look('#0b1013', LOOK.pane);
    over(B, a, b, 3.47, 2.66, 0.018);
  }
  B.look('#2a2e31', 0);
  for (const s of [1, -1]) {
    B.tube([s * 0.27, roof(3.5, 0.27) + 0.015, 3.52], [s * 0.8, roof(3.44, 0.8) + 0.022, 3.45], 0.007, 0.005, 6).tube(
      [s * 0.27, roof(3.5, 0.27) + 0.0, 3.52],
      [s * 0.27, roof(3.5, 0.27) + 0.03, 3.52],
      0.015,
      0.015,
      8,
    );
  } // wipers
  for (const s of [1, -1]) {
    pane(s, 3.02, 2.3, () => 0.0, line(3.02, 0.16, 2.3, 0.61));
    pane(
      s,
      2.18,
      1.72,
      () => 0.0,
      () => 0.61,
    ); // door and the pane behind it
    B.look(frame, 0);
    patch(B, s, 4.18, 3.3, line(4.18, -0.86, 3.3, -1.1), line(4.18, -0.55, 3.3, -0.46), 0.005);
    B.look('#0b1013', LOOK.pane);
    patch(B, s, 4.13, 3.35, line(4.13, -0.83, 3.35, -1.05), line(4.13, -0.58, 3.35, -0.5), 0.012); // chin
    pane(
      s,
      1.42,
      1.08,
      () => -0.06,
      () => 0.56,
    );
    pane(
      s,
      1.02,
      0.68,
      () => -0.06,
      () => 0.56,
    ); // gunner's windows
    pane(
      s,
      0.3,
      -0.36,
      () => -0.02,
      () => 0.58,
    );
    pane(
      s,
      -0.56,
      -1.22,
      () => -0.02,
      () => 0.58,
    ); // cargo door
    B.look('#3b4043', 0);
    for (const [z, y] of [
      [2.22, -0.28],
      [-1.24, -0.32],
    ])
      patch(
        B,
        s,
        z,
        z - 0.17,
        () => y,
        () => y + 0.05,
        0.028,
        2,
        2,
      ); // handles
    B.look('#4a5053', 0);
    for (const y of [0.7, -1.12])
      patch(
        B,
        s,
        0.55,
        -2.75,
        () => y,
        () => y + 0.035,
        0.02,
        14,
        2,
      ); // door rails
    B.look('#26292b', 3).box(0.3, 0.03, 0.62, s * 1.2, -1.22, 2.35);
    for (const z of [2.6, 2.1]) B.look('#33383a', 0).tube([s * 1.02, -1.12, z], [s * 1.3, -1.2, z], 0.018, 0.018, 6); // cockpit step
    // Engine nacelle, its inlet with the particle separator, and the suppressor behind it
    const e = 0.83,
      y = 1.02;
    B.push(s * e, y, 0);
    paint(B, s);
    sheet(
      B,
      N(30),
      N(24),
      (u, v) => {
        const a = u * PI * 2,
          z = mix(0.62, -1.55, v),
          r = 0.37 * (0.8 + 0.2 * Math.sin((clamp(v * 2.4, 0, 1) * PI) / 2)) * (1 - 0.1 * smooth(0.7, 1, v));
        return [Math.cos(a) * r, Math.sin(a) * r * 0.98, z];
      },
      (u, v, p) => [p[2], p[1] + y],
    );
    B.look('#c6cacb', 13).lathe(
      [
        [0.55, 0.305],
        [0.63, 0.298],
        [0.665, 0.275],
        [0.645, 0.25],
        [0.55, 0.24],
      ],
      N(30),
    );
    B.look('#1d2022', 0).lathe(
      [
        [0.56, 0.24],
        [0.1, 0.2],
      ],
      N(24),
    );
    B.look('#8a9093', 13).lathe(
      [
        [0.76, 0.01],
        [0.7, 0.07],
        [0.5, 0.125],
        [0.2, 0.13],
      ],
      20,
    );
    B.look('#0c0d0e', 3);
    sheet(B, N(24), 1, (u, v) => [Math.cos(u * PI * 2) * 0.24 * v, Math.sin(u * PI * 2) * 0.24 * v, 0.22]);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * PI * 2;
      B.look('#5a6063', 0).tube(
        [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.42],
        [Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.42],
        0.008,
        0.008,
        4,
      );
    }
    B.pop();
    paint(B, s);
    sheet(
      B,
      N(10),
      N(20),
      (u, v) => {
        const z = mix(0.45, -1.5, v);
        return [s * mix(0.42, e, u), y + mix(0.3, 0.355, u) - 0.05 * Math.sin(u * PI) * 0, z];
      },
      side,
    ); // fairing to the centre deck
    {
      const S = (v: number) => [s * (e + 0.16 * smooth(0.05, 0.9, v)), y - 0.03 + 0.05 * v, mix(-1.45, -3.05, v)],
        w = (v: number) => 0.33 - 0.05 * smooth(0.6, 1, v),
        h = (v: number) => 0.34 + 0.02 * v;
      B.look('#3a3d3c', 0);
      sheet(B, N(30), N(16), (u, v) => {
        const a = u * PI * 2,
          c = S(v),
          q = 1 - 0.9 * smooth(0.93, 1, v);
        return [c[0] + sg(Math.cos(a), 0.6) * w(v) * q, c[1] + sg(Math.sin(a), 0.6) * h(v) * q, c[2]];
      });
      for (let i = 0; i < (lite ? 5 : 11); i++) {
        const t = 0.22 + i * 0.065,
          c = S(t);
        B.look('#141515', 3).box(0.012, 0.44, 0.055, c[0] + s * (w(t) + 0.003), c[1] - 0.22, c[2]);
        B.look('#4b4f4e', 0)
          .push(c[0] + s * (w(t) + 0.02), c[1] - 0.22, c[2] - 0.03, s * 0.6)
          .box(0.006, 0.44, 0.06)
          .pop();
      }
      {
        const c = S(1);
        B.look('#191b1b', 3);
        sheet(B, N(24), 2, (u, v) => {
          const a = -u * PI * 2;
          return [c[0] + sg(Math.cos(a), 0.6) * w(1) * 0.93 * v, c[1] + sg(Math.sin(a), 0.6) * h(1) * 0.93 * v, -3.052 + 0.006 * v];
        });
      }
      B.look('#0b0b0b', 3)
        .push(S(0.8)[0], S(0.8)[1] + 0.3, S(0.8)[2])
        .box(0.34, 0.075, 0.42)
        .pop();
    }
    B.look('#1c1f20', 3);
    for (let i = 0; i < 6; i++) B.box(0.01, 0.12, 0.018, s * 0.555, 0.98, 1.35 - i * 0.05); // cooler grille
    paint(B, s);
    sheet(
      B,
      N(18),
      N(14),
      (u, v) => {
        const a = (u - 0.5) * PI,
          b = (v - 0.5) * PI;
        return [s * (1.11 + 0.2 * Math.cos(a) * Math.cos(b)), -0.3 + 0.52 * Math.sin(b), 1.33 + 0.2 * Math.sin(a) * Math.cos(b)];
      },
      side,
    ); // fairing over the shock strut
    const w0 = [s * 1.35, type.groundY + 0.33, 1.33];
    B.look('#2f3335', 0)
      .push(s * 1.13, -0.98, 1.98)
      .lathe(
        [
          [0.16, 0.02],
          [0.08, 0.12],
          [-0.08, 0.14],
          [-0.2, 0.05],
        ],
        14,
      )
      .pop();
    // lamps, handholds and drain masts
    B.look(s > 0 ? '#b3261e' : '#1f8a4c', 0)
      .push(s * (wide(-3.0, -0.35) + 0.0), -0.35, -3.0)
      .lathe(
        [
          [0.07, 0.01],
          [0.03, 0.045],
          [-0.05, 0.045],
          [-0.09, 0.01],
        ],
        12,
      )
      .pop();
    B.look('#2e3234', 0);
    for (const [z, y0] of [
      [1.55, 0.25],
      [1.55, -0.55],
    ])
      B.tube([s * 1.19, y0, z], [s * 1.215, y0 + 0.02, z], 0.01, 0.01, 5)
        .tube([s * 1.215, y0, z], [s * 1.215, y0 + 0.24, z], 0.01, 0.01, 6)
        .tube([s * 1.19, y0 + 0.24, z], [s * 1.215, y0 + 0.22, z], 0.01, 0.01, 5);
    void w0;
  }
  // nose: pitot masts, sensor ball, wire cutter, landing lights, aerials
  for (const s of [1, -1])
    B.look('#2d3134', 0)
      .tube([s * 0.55, 0.72, 2.35], [s * 0.6, 0.93, 2.42], 0.022, 0.016, 8)
      .look('#b9bec0', 13)
      .tube([s * 0.6, 0.93, 2.34], [s * 0.6, 0.93, 2.72], 0.017, 0.012, 8);
  B.look('#22262a', 0).push(0, -1.13, 4.02).tube([0, 0.12, 0], [0, -0.02, 0], 0.1, 0.12, 18);
  B.lathe(
    [
      [0.17, 0.01],
      [0.14, 0.09],
      [0.06, 0.155],
      [-0.06, 0.155],
      [-0.14, 0.09],
      [-0.17, 0.01],
    ],
    20,
  )
    .look('#1a3140', LOOK.pane)
    .tube([0.05, 0, 0.12], [0.05, 0, 0.165], 0.05, 0.05, 14)
    .tube([-0.06, 0.02, 0.12], [-0.06, 0.02, 0.16], 0.03, 0.03, 12)
    .pop();
  B.look('#2a2e30', 0)
    .quad([0.008, 0.78, 2.45], [0.008, 0.8, 2.15], [0.008, 1.08, 2.28], [0.008, 1.1, 2.36])
    .quad([0.008, -1.25, 3.2], [0.008, -1.32, 2.9], [0.008, -1.56, 3.05], [0.008, -1.54, 3.12]);
  B.look('#202427', 0)
    .push(0.42, -1.33, 2.7)
    .tube([0, 0.05, 0], [0, -0.05, 0.02], 0.1, 0.1, 18)
    .look('#f3eedd', 4)
    .tube([0, -0.052, 0.02], [0, -0.056, 0.02], 0.082, 0.082, 18)
    .pop();
  B.look('#202427', 0)
    .push(-0.42, -1.33, 2.7)
    .tube([0, 0.05, 0], [0, -0.05, 0.02], 0.1, 0.1, 18)
    .look('#f3eedd', 4)
    .tube([0, -0.052, 0.02], [0, -0.056, 0.02], 0.082, 0.082, 18)
    .pop();
  B.look('#d9dcdd', 0)
    .push(0, 0.64, -5.4)
    .lathe(
      [
        [0.26, 0.01],
        [0.16, 0.07],
        [0, 0.09],
        [-0.2, 0.06],
        [-0.28, 0.01],
      ],
      16,
    )
    .pop();
  for (const [y, z, h] of [
    [-1.35, 0.6, -0.26],
    [-1.34, -1.6, -0.22],
    [0.62, -6.6, 0.28],
  ])
    B.look('#2e3235', 0)
      .quad([0.012, y, z + 0.13], [0.012, y, z - 0.13], [0.006, y + h, z - 0.17], [0.006, y + h, z - 0.05])
      .quad([-0.012, y, z - 0.13], [-0.012, y, z + 0.13], [-0.006, y + h, z - 0.05], [-0.006, y + h, z - 0.17]);
  for (const s of [1, -1]) {
    B.look('#33383a', 0);
    for (const z of [-4.6, -5.8, -7.0]) B.tube([s * wide(z, 0.2), 0.22, z], [s * (wide(z, 0.2) + 0.09), 0.24, z], 0.01, 0.01, 5);
    B.tube([s * (wide(-4.6, 0.2) + 0.09), 0.24, -4.55], [s * (wide(-7, 0.2) + 0.09), 0.24, -7.05], 0.011, 0.011, 6);
  } // long-wire aerial
  // Rescue hoist over the right-hand door
  B.look('#d8dbdc', 0)
    .tube([-1.0, 0.86, 0.55], [-1.52, 0.98, 0.55], 0.055, 0.045, 12)
    .push(-1.46, 0.96, 0.55)
    .tube([0, 0, 0.22], [0, 0, -0.2], 0.105, 0.105, 18)
    .look('#c03a22', 0)
    .tube([0, -0.1, 0], [0, -0.22, 0], 0.035, 0.05, 12)
    .look('#c9cdcf', 13)
    .tube([0, -0.22, 0], [0, -0.4, 0], 0.012, 0.022, 8)
    .pop();

  // ---- tail: pylon swept back, gearbox fairing
  const P = [
      [0.3, -7.55, -9.05],
      [1.0, -8.25, -9.45],
      [2.12, -9.38, -10.28],
    ],
    py = curve(P, (r) => r[0]);
  for (const s of [1, -1]) {
    paint(B, s, 0.5);
    sheet(
      B,
      N(18),
      N(18),
      (u, v) => {
        const y = mix(0.26, 2.12, v),
          [, a, b] = py(y),
          c = a - b,
          q = u * u;
        return [s * (foil(q, 0.075) * c + 0.05 * smooth(0.75, 1, v) * Math.sin(PI * q)), y, a - q * c];
      },
      side,
    );
  }
  paint(B, 1, 0.5);
  sheet(
    B,
    N(12),
    4,
    (u, v) => {
      const [, a, b] = py(2.12),
        c = a - b,
        a_ = u * 2 - 1,
        q = Math.abs(a_) ** 2;
      return [
        Math.sign(a_ || 1) * (foil(q, 0.075) * c + 0.05 * Math.sin(PI * q)) * Math.cos((v * PI) / 2),
        2.12 + 0.07 * Math.sin((v * PI) / 2) * Math.sin(PI * Math.min(1, q + 0.05)),
        a - q * c,
      ];
    },
    side,
  );
  B.look('#c9cccd', 0).tube([0.06, TAIL[1] - 0.1, TAIL[2]], [TAIL[0] + 0.1, TAIL[1] - 0.02, TAIL[2]], 0.17, 0.13, 18);
  B.look('#26292b', 0).tube([-0.2, 0.44, -8.62], [0.2, 0.44, -8.62], 0.075, 0.075, 12);
  for (const s of [1, -1])
    B.look('#2a2d30', 3).quad([s * 0.13, 1.35, -8.75], [s * 0.13, 1.35, -8.95], [s * 0.13, 1.5, -9.05], [s * 0.13, 1.5, -8.88]); // vents
  // tail wheel leg
  B.look('#2f3335', 0)
    .tube([0, -0.05, -6.95], [0, -0.92, -7.3], 0.045, 0.045, 10)
    .look('#c9cdcf', 13)
    .tube([0, 0.0, -7.62], [0, -0.7, -7.42], 0.04, 0.035, 12);

  // ---- moving parts
  const g = (f) => {
    const S_ = new Shape();
    f(S_);
    return S_.geometry();
  };
  const stab = g((S_) => {
    for (const f of [1, -1]) {
      S_.look([1, f > 0 ? 0.5 : 0.6, 1], H);
      sheet(
        S_,
        N(14),
        N(24),
        (u, v) => {
          const q = u * u,
            c = 1.02 - 0.08 * Math.abs(v * 2 - 1),
            e = 1 - Math.abs(v * 2 - 1) ** 14 * 0.6;
          return [mix(-2.19, 2.19, v), f * foil(q, 0.07) * c * e, 0.28 - q * c];
        },
        plan,
      );
    }
  });
  const leg = (s: number) =>
    g((S_) => {
      const w = [s * 0.18, 0, 0];
      S_.look('#e4e7e7', 0)
        .tube([-s * 0.21, 0.28, 0.72], [0, 0, 0], 0.075, 0.062, 12)
        .look('#e4e7e7', 0)
        .tube([-s * 0.16, 1.02, -0.02], [-s * 0.03, 0.42, 0], 0.075, 0.07, 14)
        .look('#c9cdcf', 13)
        .tube([-s * 0.05, 0.5, 0], [0, 0.02, 0], 0.045, 0.045, 12)
        .look('#5a5f62', 0)
        .tube([-s * 0.03, 0, 0], w, 0.045, 0.045, 10)
        .look('#17191a', 3)
        .tube([-s * 0.16, 0.9, 0.07], [0, 0.1, 0.07], 0.01, 0.01, 5);
    });
  const tyre = (R: number, w: number) =>
    g((S_) => {
      const Q = [
          [-0.5, 0.6],
          [-0.5, 0.8],
          [-0.42, 0.93],
          [-0.25, 0.99],
          [0, 1],
          [0.25, 0.99],
          [0.42, 0.93],
          [0.5, 0.8],
          [0.5, 0.6],
        ],
        M = [
          [0.45, 0.61],
          [0.36, 0.5],
          [0.2, 0.3],
          [0.28, 0.02],
        ];
      for (const [q, l] of [
        [Q, ['#1c1d1f', 3]],
        [M, ['#d4d8d8', 0]],
        [M.map(([a, b]) => [-a, b]), ['#d4d8d8', 0]],
      ]) {
        S_.look(...l);
        sheet(S_, 26, q.length - 1, (u, v) => {
          const t = Math.min(q.length - 1.0001, v * (q.length - 1)),
            i = Math.floor(t),
            k = t - i,
            a = u * PI * 2;
          return [
            mix(q[i][0], q[i + 1][0], k) * w,
            Math.cos(a) * mix(q[i][1], q[i + 1][1], k) * R,
            Math.sin(a) * mix(q[i][1], q[i + 1][1], k) * R,
          ];
        });
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * PI * 2;
        for (const e of [1, -1])
          S_.look('#54595c', 0).tube(
            [e * w * 0.2, Math.cos(a) * R * 0.38, Math.sin(a) * R * 0.38],
            [e * w * 0.34, Math.cos(a) * R * 0.38, Math.sin(a) * R * 0.38],
            R * 0.05,
            R * 0.05,
            6,
          );
      }
    });
  return {
    geo: B.geometry(),
    skin: white,
    half: 1.35,
    lite,
    decal: decal(),
    stab,
    legs: [1, -1].map((s) => ({ s, geo: leg(s), wheel: tyre(0.33, 0.24) })),
    tailWheel: tyre(0.19, 0.14),
    fork: g((S_) => {
      S_.look('#4c5154', 0)
        .tube([0, 0.3, 0.04], [0, 0.23, 0.02], 0.05, 0.05, 12)
        .look('#c9cdcf', 13)
        .tube([0, 0.78, 0.23], [0, 0.26, 0.03], 0.034, 0.034, 12)
        .look('#4c5154', 0);
      for (const s of [1, -1])
        S_.tube([0, 0.24, 0.02], [s * 0.1, 0.19, 0.01], 0.03, 0.026, 8).tube([s * 0.1, 0.19, 0.01], [s * 0.1, 0, 0], 0.026, 0.026, 8);
    }),
    blade: blade(N).geometry(),
    hub: hub().geometry(),
    smear: smear(HUBR, 8.18, 0.42, true).geometry(),
    tailBlades: tailRotor().geometry(),
    tailSmear: smear(0.16, 1.675, 1.57, false).geometry(),
    rig: (a) => new Rig(a),
    lamps: LAMPS,
    style: 6,
  };
}
const HUBR = 0.85;
const LAMPS = [
  [0.98, -0.35, -3.0, 0.7, 1, 0.05, 0.03, 0],
  [-0.98, -0.35, -3.0, 0.7, 0.05, 1, 0.3, 0],
  [0, 0.9, -9.7, 0.5, 0.8, 0.77, 0.72, 0],
  [0, 2.28, -9.8, 2.4, 1, 1, 1, 1],
  [0, 2.26, -9.8, 1.7, 1, 0.05, 0.03, 2],
  [0, -1.42, -1.0, 1.7, 1, 0.05, 0.03, 2],
  [0.42, -1.4, 2.75, 2.2, 1, 0.96, 0.88, 3],
  [-0.42, -1.4, 2.75, 2.2, 1, 0.96, 0.88, 3],
];

/** One main blade along +x from the hinge, leading edge toward −z because the left blade retreats: twist, swept tip, abrasion strip, trim tab. */
export function blade(N = (n: number) => n) {
  const B = new Shape(),
    r0 = 0.7,
    r1 = 7.8,
    tw = (t: number) => (13 - 16 * t) * DEG,
    sw = (r: number) => 0.3 * smooth(7.35, 7.8, r) ** 1.4,
    ch = (r: number) => 0.53 * (r < 1.25 ? mix(0.42, 1, smooth(0.7, 1.25, r)) : 1) * (1 - 0.35 * smooth(7.45, 7.8, r)),
    at = (r: number, q: number, f: number) => {
      const c = ch(r),
        t = (r - r0) / (r1 - r0),
        a = tw(t),
        z = (q - 0.27) * c + sw(r),
        y = f * foil(clamp(q, 0, 1), 0.1) * c;
      return [r, y * Math.cos(a) - z * Math.sin(a) - 0.01 * t * t * 7, z * Math.cos(a) + y * Math.sin(a)];
    };
  for (const f of [1, -1])
    for (const [a, b, l] of [
      [r0, 7.25, ['#1e2124', 0]],
      [7.25, 7.42, ['#d9b21c', 0]],
      [7.42, r1, ['#1e2124', 0]],
    ]) {
      B.look(...(l as [any, any]));
      sheet(B, N(12), Math.max(2, Math.round(((b as any) - (a as any)) * 4)), (u, v) => at(mix(a as any, b as any, v), 0.06 + 0.94 * u, f));
      B.look('#7d8386', 13);
      sheet(B, 4, Math.max(2, Math.round(((b as any) - (a as any)) * 4)), (u, v) => at(mix(a as any, b as any, v), 0.06 * u * u, f));
    }
  B.look('#1e2124', 0);
  sheet(B, N(8), 1, (u, v) => at(r1, u, v * 2 - 1));
  B.look('#34393c', 0);
  sheet(B, 1, 6, (u, v) => {
    const p = at(mix(5.3, 6.2, v), 1, 0);
    return [p[0], p[1] - u * 0.004, p[2] + u * 0.05];
  });
  return B;
}
/** Titanium hub with four spindles, dampers, pitch links, the swashplate and the vibration absorber on top. */
export function hub() {
  const B = new Shape();
  B.look('#6f7477', 0)
    .tube([0, -0.78, 0], [0, -0.1, 0], 0.115, 0.13, 20)
    .look('#84898c', 13)
    .tube([0, -0.12, 0], [0, 0.12, 0], 0.27, 0.25, 24)
    .look('#4a4f52', 0)
    .tube([0, 0.12, 0], [0, 0.24, 0], 0.17, 0.14, 20)
    .look('#55595c', 0)
    .tube([0, -0.58, 0], [0, -0.5, 0], 0.33, 0.33, 26)
    .look('#3c4144', 0)
    .tube([0, -0.66, 0], [0, -0.59, 0], 0.3, 0.3, 26);
  for (let i = 0; i < 4; i++) {
    B.push(0, 0, 0, (i * PI) / 2);
    B.look('#7c8184', 13).box(0.34, 0.17, 0.24, 0.36, -0.085, 0);
    B.look('#2b2f31', 0)
      .tube([0.4, 0, 0], [0.52, 0, 0], 0.115, 0.115, 16)
      .look('#8a8f92', 13)
      .tube([0.52, 0, 0], [1.12, 0, 0], 0.085, 0.07, 14)
      .look('#5a5f62', 0)
      .tube([0.34, 0.05, -0.2], [0.86, 0.03, -0.15], 0.045, 0.04, 12)
      .tube([0.62, -0.02, 0.0], [0.6, -0.05, 0.24], 0.03, 0.025, 8)
      .look('#b9bec0', 13)
      .tube([0.6, -0.05, 0.24], [0.3, -0.52, 0.16], 0.02, 0.02, 8);
    B.pop();
    B.push(0, 0.26, 0, (i * PI) / 2 + PI / 4);
    B.look('#3a3f42', 0).box(0.58, 0.035, 0.11, 0.3, 0, 0, 0.9).look('#5c6164', 0).tube([0.6, -0.06, 0], [0.6, 0.09, 0], 0.075, 0.075, 14);
    B.pop();
  }
  return B;
}
/** The four-blade tail rotor. */
function tailRotor() {
  // four blades in the plane across x
  const B = new Shape();
  B.look('#7a7f82', 13).tube([-0.07, 0, 0], [0.12, 0, 0], 0.1, 0.12, 18);
  for (let i = 0; i < 4; i++) {
    B.push(0, 0, 0, 0, (i * PI) / 2);
    for (const f of [1, -1])
      for (const [a, b, l] of [
        [0.12, 1.42, '#24272a'],
        [1.42, 1.52, '#c9302a'],
        [1.52, 1.6, '#e8e8e4'],
        [1.6, 1.675, '#c9302a'],
      ]) {
        B.look(l, 0);
        sheet(B, 8, 4, (u, v) => {
          const r = mix(a as any, b as any, v),
            c = 0.247 * smooth(0.0, 0.4, r),
            t = (9 - r * 6) * DEG,
            z = (u - 0.3) * c,
            x = f * foil(u, 0.1) * c;
          return [x * Math.cos(t) + z * Math.sin(t), r, z * Math.cos(t)];
        });
      }
    B.pop();
  }
  return B;
}
/** What the eye sees of a turning rotor: a fan behind each blade, in layers. flat: around y with one metre of cone, otherwise around x. */
export function smear(r0: number, r1: number, w: number, flat: boolean, kind = 3) {
  const B = new Shape();
  for (let i = 0; i < 4; i++)
    for (const side of [1, -1])
      for (const [k, o] of [
        [PI / 2 / w, -0.004],
        [1, 0],
        [0.62, 0.004],
        [0.3, 0.008],
      ])
        for (const [a, b, l] of [
          [r0, r1 * 0.925, '#1d2022'],
          [r1 * 0.925, r1 * 0.95, '#c9a41f'],
          [r1 * 0.95, r1, '#1d2022'],
        ]) {
          B.look(l, kind);
          sheet(B, Math.max(3, Math.round(w * k * 14)), flat ? 4 : 2, (u, v) => {
            const t = (i * PI) / 2 + (u - 0.5) * side * w * k,
              r = mix(a as any, b as any, v);
            return flat ? [Math.cos(t) * r, r / r1 + o, -Math.sin(t) * r] : [o, Math.cos(t) * r, Math.sin(t) * r];
          });
        }
  return B;
}
export const SMEAR = (a: number) => ({
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.ConstantAlphaFactor,
  blendDst: THREE.OneMinusConstantAlphaFactor,
  blendAlpha: a,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
});
/** The RESCUE lettering, as a texture. */
function decal() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#f00';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 118px "Helvetica Neue", Arial, sans-serif';
  g.letterSpacing = '14px';
  g.fillText('RESCUE', 512, 68, 980);
  g.fillText('H-608', 512, 196, 980);
  return texture(c, { anisotropy: 8, flipY: true });
}

/** The nose as the crew sees it from inside, in the paint of this aircraft. eye: height and distance forward of the seats. */
export function nose(B: Shape, eye: Vec, c: string) {
  B.push(0, -eye[1], -eye[2]);
  B.look(c, 0);
  sheet(B, 30, 14, (u, v) => ring(body, mix(4.5, 3.49, v), PI * u));
  B.look('#2a2e31', 0);
  for (const s of [1, -1]) B.tube([s * 0.27, roof(3.5, 0.27) + 0.015, 3.52], [s * 0.8, roof(3.44, 0.8) + 0.022, 3.45], 0.007, 0.005, 6);
  B.pop();
}
export { wide, roof, patch, over as canopy, line, rib };

/** Everything that moves on one aircraft. */
class Rig {
  a: any;
  stab: any;
  legs: any;
  fork: any;
  tw: any;
  hub: any;
  blades: any[];
  tail: any;
  smear: any;
  tailSmear: any;
  held: any;
  constructor(a) {
    this.a = a;
    const m = a.m;
    this.stab = a.part(m.stab);
    this.legs = m.legs.map((l) => ({ s: l.s, leg: a.part(l.geo), wheel: a.part(l.wheel) }));
    this.fork = a.part(m.fork);
    this.tw = a.part(m.tailWheel);
    this.hub = a.part(m.hub);
    this.blades = [0, 1, 2, 3].map(() => a.part(m.blade));
    this.tail = a.part(m.tailBlades);
    this.smear = a.part(m.smear, { cast: false, blend: SMEAR(0.15) });
    this.smear.mesh.renderOrder = 9;
    this.tailSmear = a.part(m.tailSmear, { cast: false, blend: SMEAR(0.1) });
    this.tailSmear.mesh.renderOrder = 9;
  }
  show() {}
  pose(B, f) {
    const M = new THREE.Matrix4(),
      R = new THREE.Matrix4(),
      a = this.a,
      T = a.type,
      put = (p, m: THREE.Matrix4) => p.model.multiplyMatrices(B, m),
      nr = f.nr ?? (f.engines?.[0]?.n1 > 0.3 ? 1 : 0),
      az = f.azimuth ?? (f.time ?? 0) * 27 * nr,
      c = f.controls ?? {},
      set = (p, on: boolean, keep?: boolean) => {
        p.off = !on && !keep;
        p.mesh.visible = a.visible && on;
        if (p.cast) p.cast.visible = a.visible && (on || keep);
      };
    const spin = -(f.spin ?? 0);
    this.legs.forEach((L, i: number) => {
      const press = f.press?.[i] ?? (f.onGround ? T.give : 0);
      M.makeTranslation(L.s * 1.35 - L.s * 0.18, T.groundY + 0.33 + press - (f.onGround ? 0 : 0.0), 1.33);
      put(L.leg, M);
      M.multiply(R.makeTranslation(L.s * 0.18, 0, 0)).multiply(R.makeRotationX(spin));
      put(L.wheel, M);
    });
    {
      const press = Math.max(f.press?.[2] ?? 0, T.give);
      M.makeTranslation(0, T.groundY + 0.19 + press * 0.5, T.noseZ).multiply(
        R.makeRotationY(f.onGround ? clamp((c.yaw ?? 0) * -0.6, -0.6, 0.6) : 0),
      );
      put(this.fork, M);
      M.multiply(R.makeRotationX(spin * 1.74));
      put(this.tw, M);
    }
    const kt = (f.ias ?? 0) * 1.944,
      down = (this.held =
        f.stabAuto === false ? (this.held ?? 0) : f.powered === false ? 0 : mix(38, 2, smooth(30, 85, kt)) - (c.pitch ?? 0) * 4);
    M.makeTranslation(0, 0.44, -8.72).multiply(R.makeRotationX(-down * DEG));
    put(this.stab, M);
    const cone = (f.coning ?? 0) * clamp(nr * nr, 0, 1) - 0.03 * (1 - clamp(nr * 1.6, 0, 1)),
      H0 = new THREE.Matrix4().makeTranslation(...(HUB as [any])).multiply(R.makeRotationX(T.mast * DEG)),
      disc = H0.clone().multiply(R.makeRotationFromEuler(new THREE.Euler(-(c.pitch ?? 0) * 0.055, 0, (c.roll ?? 0) * -0.045))),
      fast = nr > 0.34;
    M.copy(H0).multiply(R.makeRotationY(az));
    put(this.hub, M);
    this.blades.forEach((b, i) => {
      M.copy(disc)
        .multiply(R.makeRotationY(az + (i * PI) / 2))
        .multiply(R.makeTranslation(0.38, 0, 0))
        .multiply(R.makeRotationZ(cone));
      put(b, M);
      set(b, !fast, true);
    });
    M.copy(disc)
      .multiply(R.makeRotationY(az))
      .multiply(R.makeScale(1, Math.max(0.02, cone * 8.18), 1));
    put(this.smear, M);
    set(this.smear, fast);
    M.makeTranslation(...(TAIL as [any]))
      .multiply(R.makeRotationZ(-20 * DEG))
      .multiply(R.makeRotationX(az * 4.62));
    put(this.tail, M);
    set(this.tail, nr < 0.12);
    put(this.tailSmear, M);
    set(this.tailSmear, nr >= 0.12);
  }
  dispose() {}
}
