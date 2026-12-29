// CH-47SD seen from outside, built from published dimensions and measured photographs: boxy cabin with long side tanks, ramp, two rotor
// pylons, engines beside the rear one and two counter-rotating three-blade rotors that mesh. Body frame: x left, y up, z nose, metres.
import { clamp, mix, smooth, texture, white, Shape } from '../core/core';
import { LOOK, sheet } from './airframe';
import { Rig, Skin, bladeOf, letters, paint, plan, side, smearOf, tyreOf } from './rotorkit';
const PI = Math.PI,
  HALF = PI / 2,
  sg = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
const lin = (P: number[][]) => (z: number) => {
  if (z >= P[0][0]) return P[0][1];
  for (let i = 1; i < P.length; i++) if (z >= P[i][0]) return mix(P[i][1], P[i - 1][1], (z - P[i][0]) / (P[i - 1][0] - P[i][0]));
  return P[P.length - 1][1];
};
export const GROUND = -2.3,
  FRONT = [0, 1.98, 5.93],
  AFT = [0, 3.34, -5.93],
  TILT = [7, 3];
export const BLADE = { r0: 0.95, r1: 9.144 - 0.62, c: 0.81, twist: 11, root: 0.3, tone: '#1f2224', edge: 0.05 };
export const BODY = new Skin([
  [8.06, 0.16, -1.0, -0.7, -0.85, 1],
  [7.98, 0.38, -1.14, -0.55, -0.86, 0.96],
  [7.75, 0.66, -1.31, -0.41, -0.87, 0.86],
  [7.35, 0.93, -1.46, -0.27, -0.84, 0.74],
  [7.05, 1.05, -1.53, 0.1, -0.72, 0.56],
  [6.75, 1.14, -1.57, 0.57, -0.58, 0.44],
  [6.45, 1.19, -1.6, 0.8, -0.5, 0.42],
  [6.0, 1.22, -1.62, 0.92, -0.45, 0.44],
  [5.0, 1.24, -1.63, 0.99, -0.42, 0.46],
  [2.0, 1.25, -1.64, 1.0, -0.4, 0.45],
  [-4.7, 1.25, -1.64, 1.0, -0.4, 0.45],
  [-5.3, 1.25, -1.42, 1.0, -0.25, 0.46],
  [-6.4, 1.24, -0.72, 1.0, 0.16, 0.48],
  [-7.2, 1.2, -0.14, 0.97, 0.45, 0.52],
  [-7.6, 1.12, 0.16, 0.9, 0.53, 0.6],
]);
/** Point of the skin seen from the front at (x, y): how far forward the nose reaches there. */
export function ahead(x: number, y: number, off = 0): number[] {
  let a = 6.1,
    b = 8.05;
  for (let i = 0; i < 26; i++) {
    const m = (a + b) / 2;
    if (y < BODY.top(m) && y > BODY.belly(m) && BODY.wide(m, y) > Math.abs(x)) a = m;
    else b = m;
  }
  const e = 0.02,
    f = (p: number, q: number) => {
      let c = 6.0,
        d = 8.05;
      for (let i = 0; i < 22; i++) {
        const m = (c + d) / 2;
        if (q < BODY.top(m) && q > BODY.belly(m) && BODY.wide(m, q) > p) c = m;
        else d = m;
      }
      return c;
    };
  if (!off) return [x, y, a];
  const X = Math.abs(x),
    n = [-(f(X + e, y) - f(Math.max(0, X - e), y)) / (2 * e), -(f(X, y + e) - f(X, y - e)) / (2 * e), 1],
    l = Math.hypot(n[0], n[1], 1);
  return [x + ((Math.sign(x) * n[0]) / l) * off, y + (n[1] / l) * off, a + off / l];
}
/** The flight deck windows, left half: front view (x, y) or side view (z, y), corners in order round the pane. */
export const PANES: { front: boolean; at: number[][] }[] = [
  {
    front: true,
    at: [
      [0.05, -0.21],
      [0.9, -0.25],
      [0.8, 0.42],
      [0.05, 0.46],
    ],
  },
  {
    front: true,
    at: [
      [0.14, 0.54],
      [0.8, 0.51],
      [0.74, 0.68],
      [0.42, 0.72],
    ],
  },
  {
    front: false,
    at: [
      [6.9, -0.24],
      [6.28, -0.24],
      [6.28, 0.44],
      [6.53, 0.44],
    ],
  },
  {
    front: false,
    at: [
      [6.86, -1.04],
      [6.28, -1.04],
      [6.28, -0.4],
      [6.9, -0.4],
    ],
  },
  {
    front: false,
    at: [
      [7.52, -1.18],
      [6.98, -1.3],
      [6.98, -0.72],
      [7.44, -0.72],
    ],
  },
];
export const onPane = (s: number, w, u: number, v: number, off = 0) => {
  const [a, b, c, d] = w.at,
    p = [0, 1].map((i) => mix(mix(a[i], b[i], u), mix(d[i], c[i], u), v));
  if (w.front) return ahead(s * p[0], p[1], off);
  const q = BODY.point(p[0], BODY.angle(p[0], p[1]), off);
  return [s * q[0], q[1], q[2]];
};
export const inPane = (p: number[]) =>
  PANES.some((w) => {
    const q = w.front ? [Math.abs(p[0]), p[1]] : [p[2], p[1]];
    if ((w.front && p[2] < 6.3) || (!w.front && Math.abs(p[0]) < 0.45)) return false;
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const a = w.at[i],
        b = w.at[(i + 1) % 4];
      n += Math.sign((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]));
    }
    return Math.abs(n) === 4;
  });
/** Spreads steps from belly (0) to roof (1) evenly over a squarish section, as an angle. */
export const even = (k: number) => {
  const t = Math.abs(k * 2 - 1);
  return (Math.sign(k - 0.5) * HALF * t * t) / (t * t + (1 - t) ** 2);
};
/** Frame round every pane: a strip lying on the skin, w metres to each side of the edge. */
export function frames(B: Shape, off: number, w: number, n = 8) {
  for (const s of [1, -1])
    for (const W of PANES) {
      const c = [0, 1].map((i) => W.at.reduce((q, p) => q + p[i], 0) / 4),
        at = (k: number) => ({
          front: W.front,
          at: W.at.map((p) => {
            const l = Math.hypot(p[0] - c[0], p[1] - c[1]);
            return [Math.max(W.front ? 0.004 : -9, p[0] + ((p[0] - c[0]) / l) * k), p[1] + ((p[1] - c[1]) / l) * k];
          }),
        }),
        I = at(-w * 0.8),
        O = at(w * 1.3);
      for (let e = 0; e < 4; e++) {
        const E = (q, t: number) => {
          const a = q.at[e],
            b = q.at[(e + 1) % 4];
          return [mix(a[0], b[0], t), mix(a[1], b[1], t)];
        };
        sheet(
          B,
          n,
          2,
          (u, v) => {
            const a = E(I, u),
              b = E(O, u),
              p = [mix(a[0], b[0], v), mix(a[1], b[1], v)];
            if (W.front) return ahead(s * p[0], p[1], off);
            const q = BODY.point(p[0], BODY.angle(p[0], p[1]), off);
            return [s * q[0], q[1], q[2]];
          },
          side,
        );
      }
    }
}
/** Side tank fairing. a runs from its lower to its upper edge. */
const tank = {
  x: lin([
    [4.74, 1.26],
    [4.68, 1.44],
    [4.52, 1.62],
    [4.2, 1.8],
    [3.8, 1.89],
    [-1.6, 1.89],
    [-3.4, 1.76],
    [-4.6, 1.52],
    [-5.4, 1.26],
  ]),
  t: lin([
    [4.74, -0.95],
    [4.68, -0.76],
    [4.52, -0.6],
    [4.2, -0.48],
    [3.8, -0.43],
    [-1.6, -0.43],
    [-3.2, -0.62],
    [-5.4, -0.66],
  ]),
  b: lin([
    [4.74, -1.12],
    [4.68, -1.32],
    [4.52, -1.48],
    [4.2, -1.6],
    [3.8, -1.66],
    [-4.4, -1.68],
    [-5.4, -1.36],
  ]),
};
const tankAt = (z: number, a: number, off = 0) => {
  const x1 = tank.x(z),
    t = tank.t(z),
    b = tank.b(z),
    x0 = 1.0;
  return [x0 + (x1 + off - x0) * Math.max(0, Math.cos(a)) ** 0.62, (t + b) / 2 + sg(Math.sin(a), 0.72) * ((t - b) / 2 + off), z];
};
const DARK = '#23272a',
  METAL = '#777e81';
/** A rotor pylon: q along it from the leading edge, v from the roof to the top. */
function pylon(
  B: Shape,
  o: {
    lead: (y: number) => number;
    trail: (y: number) => number;
    half: (y: number) => number;
    top: (q: number) => number;
    tail: number;
    flare: number;
    deep: number;
  },
  N,
) {
  const wide = (q: number, y: number) =>
      o.half(y) * (q < 0.42 ? Math.sin(clamp(q / 0.42, 0, 1) * HALF) ** 0.62 : mix(1, o.tail, smooth(0.42, 1, q) ** 1.15)),
    at = (q: number, v: number, s: number, k = 1) => {
      let y = mix(0.94, o.top(q), v);
      const z = mix(o.lead(y), o.trail(y), q),
        low = Math.max(0, 1 - (y - 0.94) / o.deep),
        x = (wide(q, y) + o.flare * low ** 2.4) * k;
      if (v < 0.001) y = Math.min(BODY.roof(z, x) - 0.03, 0.98);
      return [s * x, y, z];
    };
  const Q = (u: number) => ((1 - Math.cos(u * HALF)) * 0.42) / 0.42;
  for (const s of [1, -1]) {
    paint(B, s, 0.5);
    sheet(B, N(34), N(18), (u, v) => at(Q(s > 0 ? 1 - u : u), v, s), side);
    sheet(B, N(4), N(18), (u, v) => at(1, v, s, s > 0 ? 1 - u : u), side);
    paint(B, s, 0.8, 1);
    sheet(
      B,
      N(8),
      N(30),
      (u, v) => {
        const k = s > 0 ? 1 - u : u,
          p = at(Q(v), 1, s, k);
        return [p[0], p[1] + 0.05 * (1 - k * k), p[2]];
      },
      plan,
    );
  }
}
/** The Chinook. `lite` gives the simpler shape used far away. */
export function ch47(type, lite) {
  const B = new Shape(),
    N = (n: number) => (lite ? Math.max(3, Math.round(n * 0.45)) : n),
    glass = lite ? null : new Shape(),
    pane = lite ? B : glass,
    hole = lite ? null : inPane;
  for (const s of [1, -1]) {
    const hull = (z0: number, z1: number, n: number, m: number, cut = null) => {
      paint(B, s);
      sheet(
        B,
        lite ? N(n) : n,
        lite ? N(m) : m,
        (u, v) => {
          const k = s > 0 ? u : 1 - u,
            p = BODY.point(mix(z0, z1, v), cut || lite ? even(k) : mix(-HALF, HALF, k));
          return [p[0] * s, p[1], p[2]];
        },
        side,
        cut,
      );
    };
    hull(8.06, 7.62, 40, 14);
    hull(7.62, 6.25, lite ? 30 : 118, lite ? 20 : 60, hole);
    hull(6.25, -7.6, 34, 62);
    paint(B, s, 0.3);
    sheet(
      B,
      N(28),
      N(52),
      (u, v) => {
        const k = s > 0 ? u : 1 - u,
          p = tankAt(v < 0.22 ? mix(4.74, 3.7, (v / 0.22) ** 1.5) : mix(3.7, -5.4, (v - 0.22) / 0.78), (k - 0.5) * PI);
        return [p[0] * s, p[1], p[2]];
      },
      side,
    );
    sheet(
      B,
      N(16),
      2,
      (u, v) => {
        const p = tankAt(4.74, (u - 0.5) * PI * s);
        return [s * mix(1.1, p[0], v), mix(-1.03, p[1], v), 4.74 + 0.01 * (1 - v)];
      },
      side,
    );
    // cabin portholes, bulged glass in a dark ring; the emergency exit and its white outline, a door on the right
    const skin = (z: number, y: number, o: number) => {
        const p = BODY.point(z, BODY.angle(z, y), o);
        return [s * p[0], p[1], p[2]];
      },
      disc = (z: number, y: number, r: number, look: () => void, bulge: number, o = 0.006, r0 = 0, q = 1.12) => {
        look();
        sheet(
          B,
          N(30),
          r0 ? 1 : 5,
          (u, v) => {
            const a = -u * PI * 2 * s,
              k = mix(r0, r, v);
            return skin(z + Math.cos(a) * k, y + Math.sin(a) * k * q, o + bulge * (1 - (k / r) ** 2));
          },
          side,
        );
      };
    for (const z of [3.13, 1.03, -1.11, -3.28]) {
      disc(z, -0.1, 0.225, () => B.look('#0b1013', LOOK.pane), z === -1.11 ? 0.13 : 0.03);
      disc(z, -0.1, 0.255, () => B.look('#2a2e2c', 0), 0, 0.008, 0.222);
    }
    const outline = (z0: number, z1: number, y0: number, y1: number, w: number, look: string, o: number) => {
      B.look(look, 0);
      const r = 0.1,
        P: number[][] = [];
      for (const [cz, cy, a0] of [
        [z1 + r, y1 - r, 90],
        [z1 + r, y0 + r, 180],
        [z0 - r, y0 + r, 270],
        [z0 - r, y1 - r, 0],
      ])
        for (let i = 0; i <= 6; i++) {
          const a = ((a0 + i * 15) * PI) / 180;
          P.push([cz + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]);
        }
      const n = P.length;
      for (let i = 0; i < n; i++) {
        const a = P[i],
          b = P[(i + 1) % n],
          m = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.12));
        sheet(
          B,
          m,
          1,
          (u, v) => skin(mix(a[0], b[0], u) + mix(a[2], b[2], u) * w * v, mix(a[1], b[1], u) + mix(a[3], b[3], u) * w * v, o),
          side,
        );
      }
    };
    if (s > 0) {
      outline(5.62, 4.86, -0.38, 0.4, 0.035, '#d9dcd8', 0.006);
      outline(5.56, 4.92, -0.32, 0.34, 0.008, '#1a1c1b', 0.007);
      disc(5.24, 0.02, 0.2, () => B.look('#0b1013', LOOK.pane), 0.02);
      disc(5.24, 0.02, 0.23, () => B.look('#2a2e2c', 0), 0, 0.008, 0.198);
    } else {
      outline(5.66, 4.86, -1.4, 0.46, 0.035, '#d9dcd8', 0.006);
      outline(5.6, 4.92, -1.34, 0.4, 0.008, '#1a1c1b', 0.007);
      disc(5.26, 0.0, 0.2, () => B.look('#0b1013', LOOK.pane), 0.02);
      disc(5.26, 0.0, 0.23, () => B.look('#2a2e2c', 0), 0, 0.008, 0.198);
    }
    B.look('#d9dcd8', 0);
    {
      const L = [
        [-4.66, -1.3],
        [-5.55, -0.98],
        [-5.6, -0.78],
        [-6.4, -0.42],
        [-7.2, 0.18],
        [-7.5, 0.5],
      ];
      for (let i = 0; i < L.length - 1; i++) {
        const [a, b] = [L[i], L[i + 1]],
          l = Math.hypot(a[0] - b[0], a[1] - b[1]),
          nx = ((b[1] - a[1]) / l) * 0.022,
          ny = (-(b[0] - a[0]) / l) * 0.022;
        sheet(
          B,
          Math.max(2, Math.round(l / 0.15)),
          1,
          (u, v) => skin(mix(a[0], b[0], u) + nx * (v * 2 - 1), mix(a[1], b[1], u) + ny * (v * 2 - 1), 0.012),
          side,
        );
      }
    }
    // engine: screened intake cone, cowling and the ringed exhaust, on a short pylon
    const X = 1.52,
      Y = 1.22;
    B.push(s * X, Y, 0);
    B.look('#33362f', 3);
    sheet(B, N(30), N(12), (u, v) => {
      const a = u * PI * 2,
        z = mix(-3.02, -3.78, v),
        r = 0.5 * Math.min(1, 0.13 + v * 0.9 + (v > 0.97 ? -0.02 : 0));
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    });
    paint(B, s, 0.4);
    const R = lin([
      [-3.78, 0.5],
      [-3.86, 0.505],
      [-3.9, 0.42],
      [-4.2, 0.405],
      [-4.9, 0.38],
      [-5.22, 0.33],
    ]);
    sheet(
      B,
      N(34),
      N(26),
      (u, v) => {
        const a = u * PI * 2,
          z = v < 0.3 ? mix(-3.76, -3.92, v / 0.3) : mix(-3.92, -5.22, (v - 0.3) / 0.7),
          r = R(z);
        return [Math.cos(a) * r, Math.sin(a) * r, z];
      },
      (u, v, p) => [p[2], p[1] + Y],
    );
    B.look('#6d6257', 13);
    for (const [a, b] of [
      [-5.18, -5.38],
      [-5.4, -5.6],
      [-5.62, -5.86],
    ])
      B.tube([0, 0, a], [0, 0, b], 0.305, 0.3, N(30))
        .look('#4b4540', 13)
        .tube([0, 0, b + 0.01], [0, 0, b - 0.012], 0.325, 0.325, N(30))
        .look('#6d6257', 13);
    B.look('#0b0b0c', 3).lathe(
      [
        [-5.87, 0.3],
        [-5.5, 0.27],
        [-5.3, 0.1],
        [-5.45, 0.02],
      ],
      N(24),
    );
    B.look('#2a2b2b', 0).box(0.6, 0.016, 0.1, 0, -0.008, -5.8).box(0.016, 0.6, 0.1, 0, -0.3, -5.8);
    B.look('#15171a', 3);
    for (const z of [-4.35, -4.66]) for (let i = 0; i < 4; i++) B.box(0.2, 0.004, 0.014, -s * 0.02, -0.418 + z * 0 + 0.012, z - i * 0.05);
    B.pop();
    paint(B, s, 0.4);
    for (const [y0, y1] of [
      [1.34, 1.3],
      [0.8, 0.98],
    ])
      sheet(
        B,
        6,
        8,
        (u, v) => {
          const k = s > 0 ? u : 1 - u,
            z = mix(-3.95, -5.0, v);
          return [s * mix(0.62, 1.42, k), mix(y0, y1, k), z];
        },
        plan,
      );
    for (const z of [-3.95, -5.0])
      B.quad(
        ...([
          [s * 0.62, 0.8, z],
          [s * 1.42, 0.98, z],
          [s * 1.42, 1.3, z],
          [s * 0.62, 1.34, z],
        ] as [any, any, any, any]),
      );
    // pitot tubes, chin aerials, handholds, wire strike cutters, lamps
    {
      const p = ahead(s * 0.42, -0.66);
      B.look(DARK, 0)
        .tube([p[0], p[1], p[2] - 0.05], [p[0], p[1] + 0.03, p[2] + 0.16], 0.03, 0.022, 10)
        .tube([p[0], p[1] + 0.03, p[2] + 0.12], [p[0], p[1] + 0.03, p[2] + 0.62], 0.018, 0.012, 10);
    }
    B.look('#2b2f30', 0).box(0.1, 0.1, 0.12, s * 1.24, -0.98, 5.95, 0.8);
    B.push(s * 0.85, 1.3, 6.05)
      .look('#c7ccd0', 13)
      .tube([0, 0, 0], [0, 0, 0.02], 0.07, 0.07, 14)
      .pop();
    for (let i = 0; i < 3; i++) B.look('#2c302e', 0).box(0.02, 0.05, 0.16, ...(skin(5.95, 0.1 + i * 0.3, 0.008) as [any, any, any]));
    B.look(DARK, 0)
      .tube([s * 1.22, 0.45, -1.2], [s * 1.36, 0.52, -1.2], 0.02, 0.02, 8)
      .tube([s * 1.36, 0.52, -1.2], [s * 1.36, 0.52, -3.6], 0.012, 0.012, 7);
    B.look(s > 0 ? '#b3261e' : '#1f8a4c', 11)
      .push(s * 1.9, -0.95, 3.2, s * HALF)
      .lathe(
        [
          [0.05, 0.004],
          [0.03, 0.03],
          [-0.02, 0.045],
        ],
        12,
      )
      .pop();
  }
  // flight deck panes and frames; the deck seen through them
  B.look('#0b1013', LOOK.pane);
  glass?.look('#0c1214', LOOK.pane);
  for (const s of [1, -1])
    for (const w of PANES) sheet(pane, N(10), N(10), (u, v) => onPane(s, w, s > 0 ? 1 - u : u, v, lite ? 0.006 : 0), side);
  paint(B, 1, 0.8, 1);
  frames(B, 0.006, 0.026, N(10));
  paint(B, 1, 0.8, 1);
  if (!lite) {
    B.look('#1a1c1e', 3);
    frames(B, -0.03, 0.035, 8);
  }
  if (!lite) {
    B.look('#26292a', 3).box(2.3, 0.03, 1.9, 0, -1.28, 6.55).look('#2f3336', 3).box(2.3, 2.0, 0.03, 0, -1.25, 5.72);
    round_(B);
  }
  // tail end above the ramp, roof tunnel for the drive shaft, and the two pylons
  paint(B, 1);
  sheet(
    B,
    N(40),
    4,
    (u, v) => {
      const p = BODY.point(8.06, -u * PI * 2),
        k = Math.sin(v * HALF);
      return [p[0] * k, mix(-0.85, p[1], k), 8.06 + 0.05 * Math.cos(v * HALF)];
    },
    side,
  );
  sheet(
    B,
    N(40),
    6,
    (u, v) => {
      const p = BODY.point(-7.6, u * PI * 2),
        k = Math.sin(v * HALF);
      return [p[0] * k, mix(0.53, p[1], k), -7.6 - 0.16 * Math.cos(v * HALF)];
    },
    side,
  );
  paint(B, 1, 0.8, 1);
  sheet(
    B,
    N(14),
    N(24),
    (u, v) => {
      const a = (u - 0.5) * PI,
        z = mix(4.5, -3.1, v);
      return [Math.sin(a) * 0.3, 0.95 + Math.cos(a) ** 0.6 * 0.12, z];
    },
    plan,
  );
  pylon(
    B,
    {
      lead: lin([
        [1.9, 6.5],
        [0.9, 6.62],
      ]),
      trail: lin([
        [1.9, 4.45],
        [0.9, 4.25],
      ]),
      half: lin([
        [1.9, 0.5],
        [1.5, 0.58],
        [0.9, 0.62],
      ]),
      top: (q) => mix(1.76, 1.34, smooth(0.5, 1, q)),
      tail: 0.42,
      flare: 0.42,
      deep: 0.55,
    },
    N,
  );
  pylon(
    B,
    {
      lead: lin([
        [3.2, -5.0],
        [2.95, -4.45],
        [2.7, -3.8],
        [2.35, -3.45],
        [1.7, -3.1],
        [0.9, -2.72],
      ]),
      trail: lin([
        [3.2, -7.3],
        [2.8, -7.46],
        [0.9, -7.6],
      ]),
      half: lin([
        [3.2, 0.44],
        [2.4, 0.54],
        [1.5, 0.6],
        [0.9, 0.64],
      ]),
      top: (q) => mix(3.05, 2.82, smooth(0.62, 1, q)),
      tail: 0.3,
      flare: 0.36,
      deep: 0.8,
    },
    N,
  );
  // pylon fittings: cooling grilles, beacons, blade aerials, radar warning blisters, hoist and hook
  B.look('#121416', 3).box(0.3, 0.5, 0.03, 0, 1.2, -7.6, 0.9);
  for (const y of [2.0, 2.45]) for (const s of [1, -1]) B.look('#2b2f30', 0).box(0.1, 0.1, 0.12, s * 0.17, y, -7.5, 0.8);
  for (const [z, y] of [
    [2.6, 1.05],
    [-1.6, 1.05],
  ])
    B.look(DARK, 0).box(0.02, 0.22, 0.2, 0, y, z, 0.6);
  B.look('#c5251d', 11)
    .push(0, 3.06, -7.05, 0, -HALF)
    .lathe(
      [
        [0.09, 0.006],
        [0.07, 0.04],
        [0, 0.055],
      ],
      14,
    )
    .pop()
    .push(0, -1.66, 1.4, 0, HALF)
    .lathe(
      [
        [0.09, 0.006],
        [0.07, 0.04],
        [0, 0.055],
      ],
      14,
    )
    .pop();
  B.look('#2a2d30', 0)
    .box(0.1, 0.16, 0.12, 0, -1.82, 0.3)
    .tube([0, -1.82, 0.36], [0, -1.94, 0.3], 0.03, 0.02, 8)
    .quad([0.012, -1.55, 6.6], [0.012, -1.55, 6.3], [0.008, -1.9, 6.2], [0.008, -1.9, 6.3])
    .quad([-0.012, -1.55, 6.3], [-0.012, -1.55, 6.6], [-0.008, -1.9, 6.3], [-0.008, -1.9, 6.2])
    .tube([0, -1.9, 6.24], [0, -1.92, 5.75], 0.012, 0.012, 7);
  {
    const p = ahead(0.0, -1.18);
    B.look('#d9dde0', 13).tube([0, -1.62, 5.7], [0, -1.66, 5.72], 0.1, 0.1, 16);
    void p;
  }
  {
    const y = -0.27,
      z = 7.36;
    for (const s of [1, -1])
      B.look(DARK, 0)
        .tube([s * 0.42, y + 0.02, z], [s * 0.4, 0.18, 7.02], 0.012, 0.01, 7)
        .tube([s * 0.4, -0.12, 7.27], [s * 0.39, 0.34, 6.92], 0.016, 0.01, 7);
  }
  // hub fairings under both rotors
  for (const [at, y0] of [
    [FRONT, 1.72],
    [AFT, 3.02],
  ] as [number[], number][]) {
    paint(B, 1, 0.8, 1);
    sheet(
      B,
      N(32),
      4,
      (u, v) => {
        const a = u * PI * 2,
          r = mix(0.52, 0.4, smooth(0, 1, v));
        return [Math.cos(a) * r, y0 + v * 0.13, at[2] + Math.sin(a) * r * 1.05];
      },
      plan,
    );
    sheet(
      B,
      N(32),
      1,
      (u, v) => {
        const a = u * PI * 2,
          r = 0.4 * v;
        return [Math.cos(a) * r, y0 + 0.13, at[2] + Math.sin(a) * r * 1.05];
      },
      plan,
    );
  }
  // legs, each drawn about its wheel: twin wheels in front, single wheels behind
  const g = (f) => {
      const S = new Shape();
      f(S);
      return S.geometry();
    },
    fore = (s: number) =>
      g((S: Shape) =>
        S.look('#3a3f41', 0)
          .tube([0, 0.62, 0], [0, 0.2, 0], 0.085, 0.08, 16)
          .look('#c9cdcf', 13)
          .tube([0, 0.24, 0], [0, 0.02, 0], 0.052, 0.052, 14)
          .look('#3a3f41', 0)
          .tube([-0.17, 0, 0], [0.17, 0, 0], 0.05, 0.05, 12)
          .tube([-s * 0.45, 0.6, -0.1], [-s * 0.04, 0.24, 0], 0.035, 0.035, 10)
          .tube([0, 0.3, -0.08], [0, 0.05, -0.12], 0.02, 0.02, 7),
      ),
    rear = (s: number) =>
      g((S: Shape) =>
        S.look('#3a3f41', 0)
          .tube([-s * 0.3, 0.62, 0.3], [-s * 0.24, 0.3, 0.02], 0.075, 0.07, 14)
          .look('#c9cdcf', 13)
          .tube([-s * 0.24, 0.34, 0.03], [-s * 0.22, 0.02, 0], 0.048, 0.048, 12)
          .look('#3a3f41', 0)
          .tube([-s * 0.24, 0, 0], [0, 0, 0], 0.052, 0.048, 12)
          .tube([-s * 0.45, 0.6, 0.1], [-s * 0.26, 0.22, 0], 0.032, 0.032, 9),
      );
  const W = tyreOf(0.32, 0.2, '#4e5354').geometry(),
    pair = new Shape();
  for (const s of [1, -1]) {
    const t = tyreOf(0.32, 0.2, '#4e5354'),
      k = pair.p.length;
    pair.append(t);
    for (let i = k; i < pair.p.length; i += 3) pair.p[i] += s * 0.165;
  }
  const P = pair.geometry();
  const legs = [1, -1].flatMap((s, i) => [
    { x: s * 1.6, z: 3.6, R: 0.32, i, geo: fore(s), wheel: P },
    { x: s * 1.68, z: -4.27, R: 0.32, nose: true, steer: s < 0, geo: rear(s), wheel: W },
  ]);
  const blade = bladeOf(BLADE, N).geometry(),
    head = hub().geometry(),
    smear = smearOf(3, 0.95, 9.144, 0.36, true, { tone: '#1b1e20' }).geometry(),
    turn = (at: number[], tilt: number, dir: number, phase: number) => ({
      at,
      tilt,
      n: 3,
      hinge: 0.62,
      r: 9.144,
      blade,
      hub: head,
      smear,
      sag: 0.045,
      dir,
      phase,
    });
  return {
    geo: B.geometry(),
    skin: white,
    half: 1.9,
    lite,
    sheet: [8.1, -7.7],
    style: 14,
    decal: texture(letters('CH-47SD', 'TW-47'), { anisotropy: 8, flipY: true }),
    glass: glass?.geometry(),
    legs,
    rotors: [turn(FRONT, TILT[0], 1, 0), turn(AFT, TILT[1], -1, PI / 3)],
    rig: (a) => new Rig(a),
    lamps: LAMPS,
  };
}
/** The front seats and the instrument panel seen through the windscreen. */
function round_(B: Shape) {
  for (const s of [1, -1]) {
    B.look('#3a3f38', 3)
      .box(0.5, 0.12, 0.48, s * 0.53, -0.86, 6.22)
      .push(s * 0.53, -0.76, 6.0, 0, -0.1)
      .box(0.5, 0.7, 0.1, 0, 0, 0, 0.9)
      .box(0.28, 0.2, 0.09, 0, 0.68, 0, 0.9)
      .pop();
  }
  B.look('#14171a', 3).push(0, -0.98, 7.1, 0, -0.16).box(1.86, 0.62, 0.1, 0, 0, 0, 0.94).pop().box(0.42, 0.5, 0.9, 0, -1.26, 6.65);
  for (const x of [0.62, 0.36, -0.36, -0.62]) B.look('#1c4a2c', 4).push(x, -0.66, 7.035, 0, -0.16).box(0.17, 0.2, 0.004).pop();
}
const LAMPS = [
  [1.94, -0.95, 3.2, 0.8, 1, 0.05, 0.03, 0],
  [-1.94, -0.95, 3.2, 0.8, 0.05, 1, 0.3, 0],
  [0, 0.55, -7.8, 0.35, 0.8, 0.77, 0.72, 0],
  [1.95, -0.9, 3.1, 2.0, 1, 1, 1, 1],
  [-1.95, -0.9, 3.1, 2.0, 1, 1, 1, 1],
  [0, 3.18, -7.05, 1.9, 1, 0.05, 0.03, 2],
  [0, -1.78, 1.4, 1.9, 1, 0.05, 0.03, 2],
  [0.0, -1.7, 5.7, 2.4, 1, 0.96, 0.88, 3],
  [0.3, -1.62, 6.3, 2.2, 1, 0.96, 0.88, 3],
];
/** Three-armed hub with hinges, shock absorbers, pitch housings and links, swashplate below. */
export function hub() {
  const B = new Shape(),
    C = '#363b3e';
  B.look('#4f5558', 0)
    .tube([0, -0.3, 0], [0, 0.16, 0], 0.14, 0.14, 22)
    .look(C, 0)
    .tube([0, -0.1, 0], [0, 0.1, 0], 0.27, 0.27, 26)
    .tube([0, 0.1, 0], [0, 0.2, 0], 0.2, 0.17, 22)
    .look('#26292b', 0)
    .tube([0, 0.2, 0], [0, 0.25, 0], 0.13, 0.11, 18)
    .tube([0, -0.26, 0], [0, -0.17, 0], 0.36, 0.36, 26);
  for (let i = 0; i < 3; i++) {
    B.push(0, 0, 0, (i * 2 * PI) / 3);
    B.look(C, 0)
      .box(0.34, 0.15, 0.2, 0.36, -0.075, 0, 0.92)
      .tube([0.58, 0, -0.17], [0.58, 0, 0.17], 0.095, 0.095, 16)
      .look('#26292b', 0)
      .tube([0.52, 0, 0], [0.98, 0, 0], 0.13, 0.115, 18)
      .look(C, 0)
      .tube([0.98, -0.16, 0], [0.98, 0.16, 0], 0.085, 0.085, 16)
      .look('#26292b', 0)
      .tube([0.98, 0, 0], [1.4, 0, 0], 0.09, 0.075, 14)
      .look(METAL, 13)
      .tube([0.5, 0.03, 0.2], [1.05, 0.03, 0.15], 0.036, 0.03, 12)
      .look('#26292b', 0)
      .tube([0.6, 0.03, 0.19], [0.88, 0.03, 0.17], 0.055, 0.05, 12)
      .look(C, 0)
      .box(0.16, 0.06, 0.24, 0.76, -0.06, -0.16, 0.9)
      .look(METAL, 13)
      .tube([0.74, -0.04, -0.27], [0.34, -0.21, -0.16], 0.022, 0.022, 8);
    B.pop();
  }
  return B;
}
