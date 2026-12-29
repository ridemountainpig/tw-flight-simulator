// AH-64E seen from outside, built from published dimensions: slim tandem fuselage with flat glass, avionics bays along the sides,
// two engines on the shoulders, stub wings with empty pylons, a four-blade rotor under the radar dome. No weapons are carried or modelled.
// Body frame: x left, y up, z nose, metres, origin under the mast.
import { DEG, clamp, mix, smooth, texture, white, Shape } from '../core/core';
import { LOOK, sheet } from './airframe';
import { Rig, Skin, bladeOf, finOf, letters, paint, plan, side, smearOf, tailOf, tyreOf } from './rotorkit';
const PI = Math.PI,
  HALF = PI / 2,
  sg = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
const lin = (P: number[][]) => (z: number) => {
  if (z >= P[0][0]) return P[0][1];
  for (let i = 1; i < P.length; i++) if (z >= P[i][0]) return mix(P[i][1], P[i - 1][1], (z - P[i][0]) / (P[i - 1][0] - P[i][0]));
  return P[P.length - 1][1];
};
export const HUB = [0, 2.29, 0],
  GROUND = -1.53,
  TAIL = [0.4, 2.0, -9.2];
export const BODY = new Skin([
  [4.45, 0.4, -0.5, 0.24, -0.1, 0.62],
  [4.2, 0.475, -0.6, 0.31, -0.1, 0.62],
  [3.75, 0.53, -0.68, 0.43, -0.1, 0.6],
  [3.3, 0.555, -0.73, 0.82, -0.05, 0.56],
  [2.2, 0.58, -0.77, 1.32, 0.05, 0.52],
  [1.0, 0.59, -0.78, 1.46, 0.1, 0.5],
  [0.4, 0.6, -0.78, 1.52, 0.15, 0.5],
  [-0.6, 0.62, -0.79, 1.5, 0.15, 0.55],
  [-2.0, 0.6, -0.83, 1.26, 0.1, 0.62],
  [-2.9, 0.56, -0.9, 0.88, 0.0, 0.72],
  [-3.6, 0.52, -0.97, 0.5, -0.2, 0.84],
  [-4.3, 0.475, -0.86, 0.34, -0.26, 0.9],
  [-5.0, 0.44, -0.72, 0.28, -0.24, 0.92],
  [-6.5, 0.395, -0.695, 0.21, -0.25, 0.92],
  [-7.9, 0.35, -0.68, 0.14, -0.27, 0.92],
  [-8.9, 0.31, -0.665, 0.06, -0.3, 0.92],
]);
/** The canopy: sill and eave along the length, flat panels between them, and the places of the panes (forward edge and rear edge at sill and eave). */
export const FACE = 3.75,
  BACK = 0.85,
  sill = lin([
    [3.75, -0.05],
    [3.6, 0.0],
    [2.2, 0.47],
    [2.06, 0.42],
    [0.85, 0.52],
  ]),
  eave = lin([
    [3.75, 0.425],
    [3.36, 0.755],
    [2.2, 1.15],
    [0.85, 1.33],
  ]),
  brow = lin([
    [3.75, 0.46],
    [3.36, 0.42],
    [2.2, 0.405],
    [0.85, 0.4],
  ]);
const W1 = [
    [3.6, 3.37],
    [2.22, 2.27],
  ],
  W2 = [
    [2.05, 2.14],
    [1.32, 1.03],
  ],
  LO = 0.05,
  HI = 0.95;
export const flat = (s: number, z: number, v: number, off = 0) => {
  const y = sill(z),
    x = BODY.wide(z, y),
    X = mix(x, brow(z), v),
    Y = mix(y, eave(z), v),
    n = Math.hypot(eave(z) - y, x - brow(z)) || 1;
  return [s * (X + (off * (eave(z) - y)) / n), Y + (off * (x - brow(z))) / n, z];
};
export const lid = (x: number, z: number, off = 0) => [x * brow(z), eave(z) + 0.055 * (1 - x * x) + off, z];
/** Fixed parts of the canopy at an offset from its outer face. w widens the strips. */
export function posts(B: Shape, off: number, n = 12, w = 1) {
  const e = 0.05 * w;
  for (const s of [1, -1]) {
    const F = (a, b, v0: number, v1: number, nu = 3, nv = 6) =>
        sheet(
          B,
          nu,
          nv,
          (u, v) => {
            const V = mix(v0, v1, v),
              k = s > 0 ? 1 - u : u;
            return flat(s, mix(a(V), b(V), k), V, off);
          },
          side,
        ),
      c = (v: number) => () => v,
      E =
        (q: number[], d = 0) =>
        (v: number) =>
          mix(q[0], q[1], v) + d,
      g = 0.03 * (w - 1);
    F(c(FACE), c(BACK), 0, e, n, 1);
    F(c(FACE), c(BACK), 1 - e, 1, n, 1);
    F(c(FACE), E(W1[0], -g), 0, 1);
    F(E(W1[1], g), E(W2[0], -g), 0, 1);
    F(E(W2[1], g), c(BACK), 0, 1);
    sheet(
      B,
      1,
      n,
      (u, v) => {
        const x = mix(0.9 - 0.03 * (w - 1), 1, u) * s;
        return lid(x, mix(FACE, BACK, v), off);
      },
      plan,
    );
  }
  for (const [a, b] of [
    [FACE, 3.7],
    [3.42, 3.33],
    [2.28, 2.1],
    [1.16, BACK],
  ])
    sheet(B, 8, 2, (u, v) => lid(1 - 2 * u, mix(a + (w - 1) * 0.02, b - (w - 1) * 0.02, v), off), plan);
}
/** The flat canopy panes on both sides, set off from the hull by `off`. */
export function glazed(B: Shape, off: number, n = 5) {
  for (const s of [1, -1])
    for (const W of [W1, W2])
      sheet(B, n, n, (u, v) => {
        const V = mix(LO, HI, v),
          k = s > 0 ? 1 - u : u;
        return flat(s, mix(mix(W[0][0], W[0][1], V), mix(W[1][0], W[1][1], V), k), V, off);
      });
  for (const [a, b] of [
    [3.7, 3.42],
    [3.33, 2.28],
    [2.1, 1.16],
  ])
    sheet(B, n + 2, n, (u, v) => lid(0.9 * (1 - 2 * u), mix(a, b, v), off));
}
/** Avionics bay: a long box on each side, flush with the nose in front and widest under the wing. */
const bay = {
  x: lin([
    [4.12, 0.6],
    [3.9, 0.7],
    [3.0, 0.9],
    [2.0, 1.02],
    [1.0, 1.08],
    [-0.45, 1.08],
  ]),
  t: lin([
    [4.12, -0.24],
    [3.75, -0.17],
    [2.1, 0.15],
    [0.5, 0.28],
    [-0.45, 0.28],
  ]),
  b: lin([
    [4.12, -0.58],
    [3.6, -0.7],
    [2.5, -0.77],
    [-0.45, -0.78],
  ]),
};
export const bayAt = (z: number, a: number, off = 0) => {
  const x1 = bay.x(z),
    t = bay.t(z),
    b = bay.b(z),
    x0 = 0.42;
  return [x0 + (x1 + off - x0) * Math.max(0, Math.cos(a)) ** 0.26, (t + b) / 2 + sg(Math.sin(a), 0.36) * ((t - b) / 2 + off), z];
};
const dark = '#23262a',
  METAL = '#777e81';

/** The Apache. `lite` gives the simpler shape used far away. */
export function ah64(type, lite) {
  const B = new Shape(),
    N = (n: number) => (lite ? Math.max(3, Math.round(n * 0.5)) : n),
    glass = lite ? null : new Shape(),
    pane = lite ? B : glass;
  for (const s of [1, -1]) {
    const hull = (z0: number, z1: number, top, n: number, m: number) => {
      paint(B, s);
      sheet(
        B,
        N(n),
        N(m),
        (u, v) => {
          const k = s > 0 ? u : 1 - u,
            z = mix(z0, z1, v),
            p = BODY.point(z, mix(-HALF, top(z), k));
          return [p[0] * s, p[1], z];
        },
        side,
      );
    };
    hull(4.45, FACE, () => HALF, 28, 10);
    hull(FACE, BACK, (z: number) => BODY.angle(z, sill(z)), 18, 24);
    hull(BACK, -8.9, () => HALF, 34, 70);
    paint(B, s);
    sheet(
      B,
      N(26),
      N(34),
      (u, v) => {
        const k = s > 0 ? u : 1 - u,
          p = bayAt(mix(4.12, -0.45, v), (k - 0.5) * PI);
        return [p[0] * s, p[1], p[2]];
      },
      side,
    );
    for (const [z, f] of [
      [4.12, 1],
      [-0.45, -1],
    ])
      sheet(
        B,
        N(22),
        2,
        (u, v) => {
          const p = bayAt(z, (u - 0.5) * PI * s * f),
            y = (bay.t(z) + bay.b(z)) / 2;
          return [s * mix(0.42, p[0], v), mix(y, p[1], v), z + f * 0.05 * (1 - v * v)];
        },
        side,
      );
    // panel edges, louvres, steps and handles on the bay
    const onBay = (z: number, y: number, o: number) => [s * (bay.x(z) + o), y, z];
    B.look('#15171a', 3);
    for (const [z, y, h, w] of [
      [1.03, 0.03, 0.12, 0.2],
      [1.32, -0.62, 0.14, 0.2],
    ])
      B.quad(
        ...([onBay(z + w / 2, y, 0.006), onBay(z - w / 2, y, 0.006), onBay(z - w / 2, y + h, 0.006), onBay(z + w / 2, y + h, 0.006)] as [
          any,
          any,
          any,
          any,
        ]),
      );
    for (let i = 0; i < 4; i++) B.look('#3b3f3e', 0).box(0.03, 0.015, 0.2, s * 1.085, -0.52 + i * 0.12, 1.03);
    B.look(dark, 0);
    for (const [z, y] of [
      [1.1, 0.6],
      [0.66, 0.6],
    ]) {
      const x = s * (BODY.wide(z, y) + 0.05);
      B.tube([x - s * 0.06, y, z], [x, y, z], 0.013, 0.013, 6)
        .tube([x, y, z], [x, y + 0.42, z - 0.04], 0.013, 0.013, 6)
        .tube([x, y + 0.42, z - 0.04], [x - s * 0.07, y + 0.42, z - 0.04], 0.013, 0.013, 6);
    }
    B.push(s * 0.6, 0.02, 4.02);
    paint(B, s);
    sheet(
      B,
      N(12),
      N(10),
      (u, v) => {
        const a = (u - 0.5) * PI,
          z = mix(0.3, -0.3, v),
          r = 0.12 * Math.sqrt(Math.max(0, 1 - (z / 0.3) ** 4));
        return [s * (Math.cos(a) * r - 0.05), Math.sin(a) * r, z];
      },
      (u, v, p) => [p[2] + 4.02, p[1]],
    );
    B.pop();
    // engine nacelle on the shoulder, its gearbox in front and the open suppressor behind
    const X = 1.02,
      Y = 0.83,
      R = lin([
        [-0.42, 0.28],
        [-0.55, 0.36],
        [-0.8, 0.405],
        [-1.2, 0.42],
        [-2.7, 0.42],
        [-3.17, 0.385],
      ]);
    paint(B, s, 0.3);
    sheet(
      B,
      N(34),
      N(26),
      (u, v) => {
        const a = u * PI * 2,
          z = v < 0.4 ? mix(-0.42, -1.2, (v / 0.4) ** 1.4) : mix(-1.2, -3.17, (v - 0.4) / 0.6),
          r = R(z),
          e = mix(1, 0.62, smooth(-0.6, -1.4, z));
        return [s * X + sg(Math.cos(a), e) * r, Y + sg(Math.sin(a), e) * r, z];
      },
      side,
    );
    B.push(s * X, Y, 0);
    B.look('#1a1c1f', 3).lathe(
      [
        [-0.42, 0.285],
        [-0.4, 0.26],
        [-0.6, 0.235],
        [-0.9, 0.2],
      ],
      N(24),
    );
    paint(B, s, 0.3);
    B.look([s > 0 ? 1 : 0, 0.3, 0], LOOK.hawk);
    sheet(
      B,
      N(22),
      N(10),
      (u, v) => {
        const a = u * PI * 2,
          z = mix(-0.02, -0.75, v),
          r = 0.2 * Math.sqrt(1 - Math.max(0, 1 - v * 3.2) ** 2);
        return [Math.cos(a) * r, Math.sin(a) * r, z];
      },
      (u, v, p) => [p[2], p[1] + Y],
    );
    B.look('#0b0c0d', 0)
      .tube([0, 0, -0.012], [0, 0, -0.03], 0.055, 0.06, 16)
      .look(METAL, 13)
      .tube([0, 0, -0.004], [0, 0, -0.03], 0.024, 0.024, 12);
    B.look('#101112', 3);
    sheet(B, N(24), 2, (u, v) => {
      const a = -u * PI * 2,
        r = 0.36 * v;
      return [sg(Math.cos(a), 0.62) * r, sg(Math.sin(a), 0.62) * r, -3.08];
    });
    for (let i = -1; i <= 1; i++) {
      B.look('#4a4b47', 0).box(0.012, 0.6, 0.25, i * 0.13 + 0.065 * (i || 0), -0.3, -3.04);
    }
    B.look('#2a2b29', 0);
    for (let i = 0; i < 5; i++) B.box(0.62, 0.012, 0.22, 0, -0.24 + i * 0.12, -3.05);
    B.pop();
    paint(B, s);
    sheet(
      B,
      N(8),
      N(16),
      (u, v) => {
        const z = mix(-0.55, -3.0, v),
          k = s > 0 ? 1 - u : u,
          x0 = 0.3;
        return [s * mix(x0, X, k), mix(BODY.roof(z, x0) - 0.01, Y + R(z) - 0.02, k) + 0.05 * Math.sin(k * PI) * 0.3, z];
      },
      side,
    );
    sheet(
      B,
      N(8),
      N(16),
      (u, v) => {
        const z = mix(-0.55, -3.0, v),
          k = s > 0 ? u : 1 - u,
          y = 0.18;
        return [s * mix(BODY.wide(z, y), X, k), mix(y, Y - R(z) + 0.02, k), z];
      },
      side,
    );
    B.look('#15171a', 3);
    for (let i = 0; i < 7; i++) B.box(0.012, 0.03, 0.42, s * (BODY.wide(-0.2, 0.55) + 0.006), 0.42 + i * 0.055, 0.02); // cooling louvres
    // stub wing with two bare pylons and the lamp at its tip
    finOf(
      B,
      [
        [0.55, 0.42, -0.86],
        [1.05, 0.36, -0.84],
        [2.55, 0.16, -0.78],
      ],
      0.15,
      (d, o, z) => [s * d, 0.14 + o, z],
      (f) => paint(B, s, f > 0 ? 0.6 : 0.7, 1),
      plan,
      N,
    );
    paint(B, s, 0.7);
    sheet(
      B,
      N(12),
      N(14),
      (u, v) => {
        const a = u * PI * 2,
          q = v,
          w = 0.075 * Math.sin(q * PI) ** 0.5;
        return [s * 2.6 + Math.cos(a) * w * 0.8, 0.14 + Math.sin(a) * w * 1.1, mix(0.3, -0.95, q)];
      },
      side,
    );
    for (const x of [1.62, 2.28]) {
      paint(B, s, 0.7);
      sheet(
        B,
        N(20),
        N(8),
        (u, v) => {
          const a = u * PI * 2,
            y = mix(0.1, -0.36, v),
            k = 1 - 0.25 * smooth(0.6, 1, v),
            z = -0.22 + Math.cos(a) * 0.46 * k + 0.02;
          return [s * x + sg(Math.sin(a), 0.8) * 0.085 * k, y, z - 0.1 * v];
        },
        side,
      );
      B.look('#2a2d30', 0).box(0.1, 0.05, 0.62, s * x, -0.4, -0.3);
    }
    B.look(s > 0 ? '#b3261e' : '#1f8a4c', 11)
      .push(s * 2.66, 0.14, 0.12)
      .lathe(
        [
          [0.08, 0.01],
          [0.03, 0.045],
          [-0.05, 0.045],
          [-0.09, 0.01],
        ],
        12,
      )
      .pop();
    // chaff and flare box, tail fairings, handholds on the boom
    B.look('#2c2f30', 0).box(0.06, 0.2, 0.24, s * 0.45, -0.35, -4.62);
    for (const [z, y, h] of [
      [-6.3, -0.42, 0.07],
      [-7.1, -0.42, 0.05],
      [-7.6, -0.42, 0.06],
    ]) {
      B.push(s * BODY.wide(z, y), y, z);
      paint(B, s, 0.5);
      sheet(
        B,
        8,
        6,
        (u, v) => {
          const a = (u - 0.5) * PI;
          return [s * Math.cos(a) * h * Math.sin(v * PI) ** 0.6, Math.sin(a) * h * Math.sin(v * PI) ** 0.6, mix(0.16, -0.16, v)];
        },
        (u, v, p) => [p[2] + z, p[1] + y],
      );
      B.pop();
    }
  }
  // canopy, its seals, wipers and the bulkhead behind it
  paint(B, 1, 0.8, 1);
  posts(B, 0.004, N(20));
  if (!lite) {
    B.look('#1a1c1e', 3);
    posts(B, -0.02, 14, 1.15);
  }
  B.look('#0b1013', LOOK.pane);
  if (glass) glass.look('#0c1214', LOOK.pane);
  glazed(pane, 0, lite ? 3 : 6);
  B.look('#a5aaa6', 0);
  for (const s of [1, -1])
    for (const W of [W1, W2]) {
      const L = (a, b) => {
        for (let i = 0; i < 5; i++) {
          const q = (t: number) => {
            const z0 = mix(W[0][0], W[0][1], a[1] + (b[1] - a[1]) * t),
              z1 = mix(W[1][0], W[1][1], a[1] + (b[1] - a[1]) * t);
            return flat(s, mix(z0, z1, a[0] + (b[0] - a[0]) * t), mix(LO, HI, a[1] + (b[1] - a[1]) * t), 0.007);
          };
          B.tube(q(i / 5), q((i + 1) / 5), 0.012, 0.012, 5);
        }
      };
      L([0, 0], [1, 0]);
      L([1, 0], [1, 1]);
      L([1, 1], [0, 1]);
      L([0, 1], [0, 0]);
    }
  B.look('#1c1e20', 0)
    .tube(lid(0.75, 3.76, 0.02), lid(-0.1, 3.7, 0.03), 0.009, 0.008, 6)
    .tube(lid(-0.75, 3.3, 0.03), lid(0.0, 3.26, 0.03), 0.009, 0.008, 6);
  paint(B, 1, 0.8, 1);
  sheet(
    B,
    N(22),
    3,
    (u, v) => {
      const a = u * PI,
        p = BODY.point(BACK, a);
      return [p[0] * mix(0.55, 1, v), mix(eave(BACK) - 0.05, p[1], v), BACK + 0.02 * (1 - v)];
    },
    plan,
  );
  if (!lite) {
    // the two stations: tubs, seats, panels
    B.look('#1f2224', 3)
      .quad([0.5, -0.45, 3.7], [-0.5, -0.45, 3.7], [-0.5, -0.45, 0.9], [0.5, -0.45, 0.9])
      .quad([-0.5, -0.45, 0.88], [0.5, -0.45, 0.88], [0.4, 1.34, 0.88], [-0.4, 1.34, 0.88]);
    for (const [z, y] of [
      [2.72, 0.0],
      [1.42, 0.42],
    ]) {
      B.look('#33383a', 3).box(0.48, 0.12, 0.46, 0, y - 0.12, z + 0.08);
      B.push(0, y, z - 0.18, 0, -0.12)
        .box(0.46, 0.6, 0.1, 0, 0, 0, 0.9)
        .box(0.26, 0.18, 0.08, 0, 0.6, 0.02, 0.9)
        .pop();
      B.look('#15171a', 3)
        .push(0, y + 0.12, z + 0.66, 0, -0.2)
        .box(0.8, 0.42, 0.14, 0, 0, 0, 0.92)
        .pop();
      for (const s of [1, -1])
        B.look('#1c4a2c', 4)
          .push(s * 0.14, y + 0.3, z + 0.58, 0, -0.2)
          .box(0.17, 0.17, 0.004)
          .pop();
    }
    B.look('#26292b', 3).quad([0.46, -0.4, 2.14], [-0.46, -0.4, 2.14], [-0.4, 0.62, 2.14], [0.4, 0.62, 2.14]);
  }
  // sensor turret: two rounded drums side by side, the pilot's camera above them
  {
    B.look('#1d2022', 0).tube([0, -0.13, 4.44], [0, -0.13, 4.62], 0.36, 0.33, 28);
    paint(B, 1, 0.8, 1);
    for (const s of [1, -1]) {
      B.push(s * 0.31, -0.29, 4.83);
      sheet(
        B,
        N(26),
        N(16),
        (u, v) => {
          const a = u * PI * 2,
            x = mix(-0.19, 0.23, v),
            t = Math.abs(v * 2 - 1),
            r = 0.285 * Math.sqrt(Math.max(0, 1 - t ** 4.5));
          return [s * x, Math.cos(a) * r, Math.sin(a) * r * 1.02];
        },
        plan,
      );
      B.look('#101315', 0)
        .push(0, 0.02, 0.262)
        .box(0.26, 0.26, 0.02, 0, -0.13, 0)
        .look(s > 0 ? '#1c3340' : '#2a2238', LOOK.pane)
        .box(0.21, 0.2, 0.012, 0, -0.1, 0.012)
        .pop();
      paint(B, 1, 0.8, 1);
      B.pop();
    }
    B.box(0.24, 0.5, 0.3, 0, -0.53, 4.68, 0.9);
    B.look('#202427', 0).tube([0, -0.1, 4.7], [0, 0.04, 4.7], 0.17, 0.19, 24);
    paint(B, 1, 0.8, 1);
    sheet(
      B,
      N(24),
      N(10),
      (u, v) => {
        const a = u * PI * 2,
          q = v * HALF;
        return [
          sg(Math.sin(a), 0.7) * 0.25 * Math.cos(q) ** 0.4,
          0.04 + 0.24 * Math.sin(q) ** 0.9,
          4.72 + sg(Math.cos(a), 0.7) * 0.23 * Math.cos(q) ** 0.4,
        ];
      },
      plan,
    );
    B.look('#111416', 0)
      .box(0.24, 0.17, 0.04, -0.03, 0.055, 4.935)
      .look('#26324a', LOOK.pane)
      .tube([-0.03, 0.14, 4.955], [-0.03, 0.14, 4.985], 0.062, 0.058, 18);
  }
  // front bulkhead, belly, mast and the radar dome that does not turn
  paint(B, 1);
  sheet(
    B,
    N(26),
    2,
    (u, v) => {
      const p = BODY.point(4.45, u * PI * 2);
      return [p[0] * v, mix(-0.13, p[1], v), 4.45 + 0.02 * (1 - v)];
    },
    side,
  );
  {
    const p0 = (a: number, v: number) => {
      const p = BODY.point(-8.9, a);
      return [p[0] * v, mix(-0.3, p[1], v), -8.9 - 0.1 * (1 - v * v)];
    };
    paint(B, 1, 0.5);
    sheet(B, N(22), 3, (u, v) => p0(-u * PI * 2, v), side);
  }
  paint(B, 1, 0.8, 1);
  sheet(
    B,
    N(26),
    4,
    (u, v) => {
      const a = u * PI * 2,
        k = mix(1, 0.62, smooth(0, 1, v));
      return [Math.cos(a) * 0.36 * k, mix(1.44, 1.74, v), -0.05 + Math.sin(a) * 0.52 * k];
    },
    plan,
  );
  B.look('#3c4144', 0)
    .tube([0, 1.7, 0], [0, 2.95, 0], 0.13, 0.115, 22)
    .look('#2a2e30', 0)
    .tube([0, 2.8, 0], [0, 2.86, 0], 0.27, 0.27, 28)
    .tube([0, 2.7, 0], [0, 2.8, 0], 0.17, 0.25, 24);
  paint(B, 1, 0.8, 1);
  sheet(
    B,
    N(44),
    N(16),
    (u, v) => {
      const a = u * PI * 2,
        q = (v - 0.5) * PI,
        r = 0.7 * Math.max(0, Math.cos(q)) ** 0.42;
      return [Math.cos(a) * r, 3.2 + 0.27 * sg(Math.sin(q), 0.86), Math.sin(a) * r];
    },
    plan,
  );
  B.look('#33373a', 0).tube([0, 2.92, 0], [0, 2.95, 0], 0.18, 0.2, 24);
  // doghouse fittings: wire cutter, air data arms, aerials, beacon
  B.look(dark, 0)
    .box(0.03, 0.22, 0.16, 0, 1.4, 1.38, 0.6)
    .box(0.24, 0.24, 0.18, 0, 1.45, -0.5, 0.92)
    .box(0.18, 0.2, 0.14, 0.36, 1.32, -2.15, 0.9);
  for (const s of [1, -1])
    B.tube([s * 1.05, 1.22, -2.1], [s * 1.05, 1.46, -2.1], 0.03, 0.025, 8)
      .tube([s * 1.05, 1.46, -2.0], [s * 1.05, 1.46, -2.62], 0.018, 0.018, 8)
      .tube([s * 1.05, 1.46, -2.6], [s * 1.3, 1.3, -2.68], 0.016, 0.016, 8)
      .tube([s * 1.3, 1.32, -2.6], [s * 1.3, 1.25, -2.74], 0.035, 0.03, 10);
  B.look('#2a2d30', 0)
    .quad([0.012, -0.8, -2.4], [0.012, -0.8, -2.62], [0.007, -1.2, -2.58], [0.007, -1.2, -2.44])
    .quad([-0.012, -0.8, -2.62], [-0.012, -0.8, -2.4], [-0.007, -1.2, -2.44], [-0.007, -1.2, -2.58])
    .box(0.02, 0.02, 0.55, 0, -1.215, -2.78);
  for (const [z, y, h] of [
    [-4.88, -0.72, -0.24],
    [-3.05, 0.95, 0.0],
  ])
    if (h)
      B.quad([0.01, y, z + 0.08], [0.01, y, z - 0.08], [0.005, y + h, z - 0.1], [0.005, y + h, z]).quad(
        [-0.01, y, z - 0.08],
        [-0.01, y, z + 0.08],
        [-0.005, y + h, z],
        [-0.005, y + h, z - 0.1],
      );
  {
    const z = -4.04,
      y = 0.4;
    B.tube([0, y, z], [0, y + 0.1, z], 0.05, 0.03, 10);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * PI * 2,
        b = ((i + 1) / 16) * PI * 2;
      B.tube(
        [Math.cos(a) * 0.12, y + 0.22 + Math.sin(a) * 0.12, z],
        [Math.cos(b) * 0.12, y + 0.22 + Math.sin(b) * 0.12, z],
        0.011,
        0.011,
        5,
      );
    }
    B.tube([0, y + 0.1, z], [0, y + 0.34, z], 0.018, 0.018, 6);
  }
  // fin, tailplane, tail rotor gearbox and the drive shaft cover along the boom
  finOf(
    B,
    [
      [-0.1, -7.55, -8.8],
      [0.2, -7.86, -8.88],
      [1.0, -8.27, -9.22],
      [2.4, -8.99, -9.9],
    ],
    0.1,
    (d, o, z) => [o, d, z],
    (f) => paint(B, f, 0.5),
    side,
    N,
  );
  paint(B, 1, 0.5);
  sheet(
    B,
    N(10),
    6,
    (u, v) => {
      const z = mix(-8.95, -9.98, v),
        a = (u - 0.5) * PI,
        w = 0.075 * Math.sin(clamp(v * 1.06, 0, 1) * PI) ** 0.4;
      return [Math.sin(a) * w, 2.39 + Math.cos(a) * 0.06 * Math.min(1, v * 6), z];
    },
    side,
  );
  finOf(
    B,
    [
      [0, -8.55, -9.72],
      [0.5, -8.62, -9.72],
      [1.7, -8.86, -9.7],
    ],
    0.09,
    (d, o, z) => [d, 0.03 + o, z],
    (f) => paint(B, 1, f > 0 ? 0.6 : 0.7, 1),
    plan,
    N,
  );
  finOf(
    B,
    [
      [0, -8.55, -9.72],
      [0.5, -8.62, -9.72],
      [1.7, -8.86, -9.7],
    ],
    0.09,
    (d, o, z) => [-d, 0.03 + o, z],
    (f) => paint(B, 0, f > 0 ? 0.6 : 0.7, 1),
    plan,
    N,
  );
  B.push(-0.1, 2.0, -9.08);
  paint(B, 0, 0.5);
  sheet(
    B,
    N(16),
    N(14),
    (u, v) => {
      const a = u * PI * 2,
        q = v * HALF;
      return [-Math.sin(q) * 0.2, Math.cos(a) * 0.27 * Math.cos(q), Math.sin(a) * 0.34 * Math.cos(q)];
    },
    (u, v, p) => [p[2] - 9.08, p[1] + 2.0],
  );
  B.pop();
  B.look('#4d5356', 0)
    .tube([0.05, 2.0, -9.2], [0.3, 2.0, -9.2], 0.14, 0.09, 18)
    .look(METAL, 13)
    .tube([0.3, 2.0, -9.2], [0.4, 2.0, -9.2], 0.05, 0.05, 12);
  paint(B, 1, 0.8, 1);
  sheet(
    B,
    N(12),
    N(18),
    (u, v) => {
      const z = mix(-4.45, -7.75, v),
        a = (u - 0.5) * PI,
        y = BODY.top(z);
      return [Math.sin(a) * 0.13, y - 0.04 + Math.cos(a) * 0.1, z];
    },
    plan,
  );
  B.look('#25282b', 0).tube([0, 2.42, -9.25], [0, 3.35, -9.3], 0.014, 0.005, 6);
  B.look('#c5251d', 11)
    .push(0, 2.45, -9.45, 0, -HALF)
    .lathe(
      [
        [0.07, 0.006],
        [0.055, 0.03],
        [0, 0.04],
      ],
      14,
    )
    .pop();
  // legs. Each is drawn about its wheel
  const g = (f) => {
      const S = new Shape();
      f(S);
      return S.geometry();
    },
    leg = (s: number) =>
      g((S: Shape) => {
        S.look('#3a3f41', 0)
          .tube([-s * 0.34, 0.5, 0.92], [-s * 0.2, 0, 0], 0.075, 0.062, 14)
          .tube([-s * 0.75, 0.52, 0.92], [-s * 0.34, 0.5, 0.92], 0.07, 0.07, 12)
          .look('#4a5053', 0)
          .tube([-s * 0.4, 0.8, 0.28], [-s * 0.24, 0.24, 0.1], 0.062, 0.058, 12)
          .look('#c9cdcf', 13)
          .tube([-s * 0.24, 0.26, 0.1], [-s * 0.2, 0.02, 0.03], 0.036, 0.036, 12)
          .look('#3a3f41', 0)
          .tube([-s * 0.24, 0, 0], [0, 0, 0], 0.055, 0.05, 12)
          .look('#15171a', 3)
          .tube([-s * 0.33, 0.46, 0.8], [-s * 0.16, 0.05, 0.06], 0.011, 0.011, 5);
      }),
    aft = g((S: Shape) => {
      S.look('#3a3f41', 0);
      for (const s of [1, -1])
        S.tube([s * 0.17, 0.66, 0.42], [s * 0.05, 0.27, 0.05], 0.035, 0.03, 8)
          .tube([s * 0.05, 0.25, 0.04], [s * 0.095, 0.17, 0.0], 0.026, 0.024, 8)
          .tube([s * 0.095, 0.17, 0], [s * 0.095, 0, 0], 0.024, 0.024, 8);
      S.look('#c9cdcf', 13)
        .tube([0, 0.8, 0.33], [0, 0.32, 0.06], 0.034, 0.03, 12)
        .look('#3a3f41', 0)
        .tube([0, 0.36, 0.05], [0, 0.22, 0.03], 0.05, 0.05, 12);
    });
  const M = tyreOf(0.33, 0.235, '#565c5e').geometry(),
    T = tyreOf(0.2, 0.13, '#565c5e').geometry(),
    legs = [
      { x: 1.02, z: 1.12, R: 0.33, i: 0, geo: leg(1), wheel: M },
      { x: -1.02, z: 1.12, R: 0.33, i: 1, geo: leg(-1), wheel: M },
      { x: 0, z: -9.35, R: 0.2, nose: true, steer: true, geo: aft, wheel: T },
    ];
  const blade = bladeOf({ r0: 0.42, r1: 6.98, c: 0.533, twist: 9, root: 0.45, sweep: 0.2, tone: '#26292a' }, N).geometry(),
    A = [0, 55 * DEG, PI, PI + 55 * DEG];
  return {
    geo: B.geometry(),
    skin: white,
    half: 1.1,
    lite,
    sheet: [4.5, -8.9],
    style: 13,
    decal: texture(letters('TW-64', '806'), { anisotropy: 8, flipY: true }),
    glass: glass?.geometry(),
    legs,
    rotors: [
      {
        at: HUB,
        tilt: 4,
        n: 4,
        hinge: 0.335,
        r: 7.315,
        blade,
        hub: hub().geometry(),
        smear: smearOf(4, 0.75, 7.315, 0.42, true, { tone: '#1d2022' }).geometry(),
        sag: 0.028,
      },
    ],
    tail: {
      at: TAIL,
      geo: new Shape()
        .append(tailOf(A, 1.4, 0.253, 0.16, [[1.4, '#26292a']], N))
        .look('#4d5356', 0)
        .tube([-0.09, 0, 0], [0.12, 0, 0], 0.075, 0.065, 16)
        .geometry(),
      smear: smearOf(4, 0.16, 1.4, 1.2, false).geometry(),
      ratio: 4.85,
    },
    rig: (a) => new Rig(a),
    lamps: LAMPS,
  };
}
const LAMPS = [
  [2.7, 0.14, 0.1, 0.7, 1, 0.05, 0.03, 0],
  [-2.7, 0.14, 0.1, 0.7, 0.05, 1, 0.3, 0],
  [0, 2.38, -9.96, 0.5, 0.8, 0.77, 0.72, 0],
  [2.7, 0.16, -0.05, 2.0, 1, 1, 1, 1],
  [-2.7, 0.16, -0.05, 2.0, 1, 1, 1, 1],
  [0, 2.52, -9.45, 1.7, 1, 0.05, 0.03, 2],
  [0.0, -0.86, 2.9, 2.2, 1, 0.96, 0.88, 3],
  [0.25, -0.86, 2.9, 2.0, 1, 0.96, 0.88, 3],
];
/** Hub plates with strap packs, lead-lag links and dampers, pitch housings, pitch links and the swashplate. */
export function hub() {
  const B = new Shape(),
    C = '#4c5255';
  B.look('#4f5558', 0)
    .tube([0, -0.45, 0], [0, 0.2, 0], 0.15, 0.15, 24)
    .look(C, 0)
    .tube([0, 0.045, 0], [0, 0.075, 0], 0.36, 0.36, 28)
    .tube([0, -0.075, 0], [0, -0.045, 0], 0.36, 0.36, 28)
    .tube([0, 0.075, 0], [0, 0.17, 0], 0.24, 0.19, 24)
    .look('#33383a', 0)
    .tube([0, -0.55, 0], [0, -0.47, 0], 0.34, 0.34, 28)
    .tube([0, -0.63, 0], [0, -0.56, 0], 0.3, 0.3, 26);
  for (let i = 0; i < 4; i++) {
    B.push(0, 0, 0, i * HALF);
    B.look(C, 0)
      .box(0.42, 0.028, 0.26, 0.42, 0.045, 0, 0.92)
      .box(0.42, 0.028, 0.26, 0.42, -0.073, 0, 0.92)
      .look('#8a9092', 13)
      .box(0.3, 0.012, 0.16, 0.36, -0.006, 0)
      .look('#5b6164', 0)
      .tube([0.36, 0, 0], [0.88, 0, 0], 0.095, 0.075, 16)
      .tube([0.62, -0.1, 0], [0.62, 0.1, 0], 0.055, 0.055, 14);
    for (const s of [1, -1])
      B.look('#2b2f31', 0)
        .tube([0.4, 0.01, s * 0.17], [0.82, 0.01, s * 0.13], 0.042, 0.038, 12)
        .look(METAL, 13)
        .tube([0.78, 0.01, s * 0.13], [0.92, 0.01, s * 0.08], 0.022, 0.022, 8);
    B.look(C, 0)
      .tube([0.52, -0.02, 0.05], [0.5, -0.05, 0.3], 0.035, 0.028, 10)
      .look(METAL, 13)
      .tube([0.5, -0.05, 0.3], [0.3, -0.5, 0.16], 0.021, 0.021, 8);
    B.pop();
  }
  return B;
}
