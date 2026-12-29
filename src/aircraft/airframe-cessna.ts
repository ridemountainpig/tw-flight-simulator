// The Cessna 172 seen from outside, and the people in its seats.

import { Frame, LOOK, sheet, curve, planks, LIGHT_CUTS, on, slab, foil } from './airframe';
import { Shape, clamp, mix } from '../core/core';
import type { AircraftType } from '../core/domain';
import { cowlFace, lens, cushion } from './fine';

/** Cessna 172: one skin from cowling to tail cone, the cabin on top with its windows, high wing, struts and spatted gear legs. */
export function cessna(type: AircraftType, lite: boolean) {
  const G = new Frame(type),
    F = G.F,
    B = new Shape(),
    S = (n: number) => Math.max(2, Math.round(n * (lite ? 0.5 : 1))),
    L = F.tip - G.end,
    W = '#f0f0ec',
    half = 5.32;
  for (const s of [1, -1]) {
    B.look([s > 0 ? 1 : 0, 0, 0], LOOK.hull);
    sheet(
      B,
      S(26),
      S(60),
      (u, v) => {
        const p = G.skin(2.029 - (v < 0.2 ? (v / 0.2) ** 2 * 0.25 : 0.25 + ((L - 0.261) * (v - 0.2)) / 0.8), Math.PI * u);
        return [p[0] * s, p[1], p[2]];
      },
      (u, v, p) => [p[2], p[1]],
    );
  }
  cowlFace(B, G, W, lite);
  // Cabin
  const C = curve(
      [
        [0.62, 0.5, 0.41],
        [0.45, 0.535, 0.57],
        [0.25, 0.545, 0.77],
        [0.08, 0.55, 0.925],
        [-0.1, 0.55, 0.985],
        [-1.0, 0.54, 0.985],
        [-1.3, 0.505, 0.93],
        [-1.6, 0.435, 0.755],
        [-1.95, 0.36, 0.55],
        [-2.4, 0.3, 0.4],
      ].map(([z, w, t]) => [-z, w, t]),
      (r: number) => r[0],
    ),
    base = 0.22,
    e = 5,
    X = (z: number, y: number) => {
      const [, w, t] = C(-z),
        k = clamp((y - base) / (t - base), 0, 1);
      return (w - 0.07 * k) * (1 - k ** e) ** (1 / e);
    },
    Y = (z: number, x: number) => {
      const [, w, t] = C(-z);
      return base + (t - base) * (1 - clamp(Math.abs(x) / (w - 0.04), 0, 0.999) ** e) ** (1 / e);
    };
  // Fairing from the cowl up to the foot of the windscreen
  {
    const [, w, t] = C(-0.62),
      end = G.atY(0.84, 0.27);
    for (const s of [1, -1]) {
      B.look([s, 0, 0], LOOK.hull);
      sheet(
        B,
        S(24),
        6,
        (u, v) => {
          const a = (u * Math.PI) / 2,
            k = Math.sin(a) ** 0.4,
            p = [(w - 0.07 * k) * Math.cos(a) ** 0.4, base + (t - base) * k, 0.62],
            q = G.skin(0.84, end * (1 - u), -0.004),
            h = v * v * (3 - 2 * v);
          return [s * mix(p[0], q[0], h), mix(p[1], q[1], h), mix(0.62, 0.84, v)];
        },
        (u, v, p) => [0.42, p[1]],
      );
    }
  }
  // Real openings, so the seats and the people in them show through the glass. Parked aircraft far away keep dark panes.
  const SIDES = [
      [
        [0.33, 0.47],
        [-0.47, 0.47],
        [-0.47, 0.87],
        [0.08, 0.87],
      ],
      [
        [-0.62, 0.47],
        [-1.17, 0.47],
        [-1.09, 0.85],
        [-0.62, 0.87],
      ],
    ],
    FRONT = [
      [0.555, 0],
      [0.47, 0.44],
      [0.12, 0.41],
      [0.105, 0],
    ],
    REAR = [
      [-1.36, 0],
      [-1.36, 0.36],
      [-1.78, 0.25],
      [-1.82, 0],
    ],
    glass = lite ? null : new Shape();
  const within = (q: number[][], a: number, b: number) => {
      let s0 = 0;
      for (let i = 0; i < 4; i++) {
        const p = q[i],
          r = q[(i + 1) % 4],
          c = (r[0] - p[0]) * (b - p[1]) - (r[1] - p[1]) * (a - p[0]);
        if (s0 && c * s0 < 0) return false;
        s0 = c || s0;
      }
      return true;
    },
    hole = lite
      ? null
      : ([x, y, z]) =>
          (Math.abs(x) > 0.4 && SIDES.some((q) => within(q, z, y)) && Math.abs(Math.abs(x) - X(z, y)) < 0.03) ||
          (z > 0 || z < -1.3 ? within(z > 0 ? FRONT : REAR, z, Math.max(0.021, Math.abs(x))) : false);
  for (const s of [1, -1]) {
    B.look([s, 0, 0], LOOK.hull);
    sheet(
      B,
      lite ? 9 : 44,
      lite ? 17 : 126,
      (u, v) => {
        const z = 0.62 - 3.02 * v,
          [, w, t] = C(-z),
          a = (u * Math.PI) / 2,
          k = Math.sin(a) ** 0.4;
        return [s * (w - 0.07 * k) * Math.cos(a) ** 0.4, base + (t - base) * k, z];
      },
      (u, v, p) => [p[2], 0.42 + p[1] * 0.02],
      hole,
    );
  }
  const pane = (at, n = S(8), whole = true) => {
      if (glass) {
        glass.look('#0c1214', LOOK.pane);
        sheet(glass, n, n, (u, v) => at(u, v, 0.004));
        for (const [k, c] of [
          [0.007, '#dcddd9'],
          [0.01, '#17191a'],
          [-0.014, '#9a958b'],
        ]) {
          B.look(c, 0);
          const slim = k === 0.01,
            g = (slim ? 0.012 : 0.034) + (whole ? 0 : 0.022),
            R = [
              [-g, -g],
              [1 + g, -g],
              [1 + g, 1 + g],
              [-g, 1 + g],
            ],
            I = whole
              ? [
                  [0.012, 0.02],
                  [0.988, 0.02],
                  [0.988, 0.98],
                  [0.012, 0.98],
                ]
              : [
                  [0, 0.02],
                  [1, 0.02],
                  [1, 0.98],
                  [0, 0.98],
                ];
          for (let i = 0; i < 4; i++) {
            if (!whole && i === 3) continue;
            const j = (i + 1) % 4;
            sheet(B, 12, 1, (u, v) => {
              const a = mix(mix(R[i][0], R[j][0], u), mix(I[i][0], I[j][0], u), v),
                b = mix(mix(R[i][1], R[j][1], u), mix(I[i][1], I[j][1], u), v);
              return at(a, b, k);
            });
          }
        }
        return;
      }
      B.look('#23272a', 0);
      sheet(B, n, n, (u, v) => at(u * 1.09 - 0.045, v * 1.13 - 0.065, 0.004));
      B.look('#101619', LOOK.pane);
      sheet(B, n, n, (u, v) => at(u, v, 0.01));
    },
    quad = (c: number[][], u: number, v: number) => {
      const a = [mix(c[0][0], c[1][0], u), mix(c[0][1], c[1][1], u)],
        b = [mix(c[3][0], c[2][0], u), mix(c[3][1], c[2][1], u)];
      return [mix(a[0], b[0], v), mix(a[1], b[1], v)];
    };
  for (const s of [1, -1]) {
    for (const c of SIDES)
      pane((u: number, v: number, o) => {
        const [z, y] = quad(c, u, v);
        return [s * (X(z, y) + o), y, z];
      });
    pane(
      (u: number, v: number, o) => {
        const [z, x] = quad(FRONT, u, v);
        return [s * x, Y(z, x) + o, z + o];
      },
      S(14),
      false,
    );
    pane(
      (u: number, v: number, o) => {
        const [z, x] = quad(REAR, u, v);
        return [s * x, Y(z, x) + o, z - o];
      },
      S(10),
      false,
    );
    if (!lite) {
      B.look('#a3a7a8', 0);
      for (const L of [
        [
          [0.44, 0.25],
          [0.37, 0.45],
          [0.1, 0.905],
        ],
        [
          [-0.545, 0.25],
          [-0.545, 0.6],
          [-0.545, 0.905],
        ],
        [
          [0.1, 0.905],
          [-0.2, 0.905],
          [-0.545, 0.905],
        ],
      ])
        for (let i = 0; i < 2; i++)
          B.tube(
            [s * (X(L[i][0], L[i][1]) + 0.001), L[i][1], L[i][0]],
            [s * (X(L[i + 1][0], L[i + 1][1]) + 0.001), L[i + 1][1], L[i + 1][0]],
            0.0022,
            0.0022,
            5,
            false,
          );
    }
  }
  for (const s of [1, -1]) {
    const m = (p: number[]) => [p[0] * s, p[1], p[2]];
    planks(B, G, s, half, LIGHT_CUTS, S, 0.55);
    const q = G.station(half),
      c = q.le - q.te;
    B.look([0, 1, 0], LOOK.wing);
    for (const f of [1, -1])
      sheet(
        B,
        S(14),
        4,
        (u, v) => {
          const g = Math.sin((v * Math.PI) / 2),
            h = Math.cos((v * Math.PI) / 2),
            w = u * u,
            y0 = on(q, w, 1),
            y1 = on(q, w, -1),
            mid = (y0[1] + y1[1]) / 2;
          return m([
            half + 0.13 * g * Math.sin(Math.PI * Math.min(1, w * 0.9 + 0.1)),
            mid + (f > 0 ? y0[1] - mid : y1[1] - mid) * h,
            q.le - w * c,
          ]);
        },
        (u, v) => [half, u * u],
      );
    slab(B, F.tail, 0.7, s, S(4), S(10));
    const foil2 = (a: number[], b: number[], r: number) => {
      B.look(W, 0);
      sheet(B, 12, 6, (u, v) => {
        const t = u * Math.PI * 2;
        return [mix(a[0], b[0], v) * s, mix(a[1], b[1], v) + Math.sin(t) * r * 0.34, mix(a[2], b[2], v) + Math.cos(t) * r];
      });
    };
    foil2([0.52, -0.46, 0.08], [2.5, 0.955, -0.12], 0.085);
    B.look(W, 0)
      .tube(m([2.42, 0.9, -0.12]), m([2.56, 1.0, -0.13]), 0.07, 0.09, 10)
      .tube(m([0.5, -0.48, 0.08]), m([0.6, -0.41, 0.075]), 0.08, 0.06, 10);
    foil2([0.3, -0.63, -0.3], [1.24, -1.0, -0.42], 0.075);
    B.look('#3a3e41', 0)
      .tube(m([0.572, -0.02, -0.42]), m([0.585, -0.02, -0.5]), 0.014, 0.014, 6)
      .look('#8b9093', 0)
      .tube(m([1.4, 1.115, -0.15]), m([1.4, 1.125, -0.15]), 0.045, 0.04, 12);
  }
  B.look('#6b655d', 13).tube([-0.2, -0.6, 1.35], [-0.2, -0.76, 1.22], 0.035, 0.035, 12, false);
  if (!lite) lens(B, (x, u, f) => on(G.station(x), u, f), 2.55, 0.26, 1);
  {
    const N = S(8),
      T = curve(F.fin, (r: number) => r[0]),
      y0 = 0.3,
      y1 = 1.58;
    for (const f of [1, -1]) {
      B.look([f > 0 ? 1 : 0, 0.5, 0], LOOK.hull);
      sheet(
        B,
        S(12),
        N * 2,
        (u, v) => {
          const y = mix(y0, y1, v),
            [, a, b] = T(y),
            c = a - b,
            q = u * u * 0.72;
          return [f * foil(q, 0.085) * c * (v > 0.94 ? 1 - (v - 0.94) * 9 : 1), y, a - q * c];
        },
        (u, v, p) => [p[2], p[1]],
      );
    }
  }
  if (!lite) {
    for (const [z, x] of [
      [-0.5, 0.18],
      [-0.9, -0.16],
    ]) {
      B.look('#e9ebec', 0)
        .tube([x, 1.1, z], [x * 1.05, 1.42, z - 0.12], 0.011, 0.005, 6)
        .tube([x, 1.09, z], [x, 1.12, z], 0.035, 0.03, 10);
    }
    B.look('#aeb4b7', 13)
      .tube([2.95, 0.93, 0.1], [2.95, 0.86, 0.12], 0.01, 0.01, 6)
      .tube([2.95, 0.86, 0.12], [2.95, 0.86, 0.36], 0.01, 0.008, 6);
  }
  if (!lite) crew(B);
  B.look('#b3201c', 11)
    .push(0, 1.6, -5.05, 0, -Math.PI / 2)
    .lathe(
      [
        [0.1, 0.005],
        [0.07, 0.03],
        [0, 0.04],
      ],
      12,
    )
    .pop();
  return { shape: B, frame: G, glass };
}
/** What shows through the windows of the light aircraft: panel top, four seats, a pilot with a headset, and the lining. */
function crew(B: Shape) {
  B.look('#23262a', 3).box(0.8, 0.09, 0.26, 0, 0.37, 0.3).look('#2c3034', 0).box(0.86, 0.035, 0.08, 0, 0.45, 0.2);
  for (const x of [0.24, -0.24]) B.look('#0d1a22', LOOK.pane).box(0.26, 0.08, 0.01, x, 0.37, 0.165);
  for (const [x, z] of [
    [0.25, -0.42],
    [-0.25, -0.42],
    [0.25, -1.12],
    [-0.25, -1.12],
  ]) {
    B.look('#7d766a', 3);
    cushion(B, x, 0.33, z, 0.4, 0.33, 0.12, -0.16);
    B.look('#8d8679', 3);
    cushion(B, x, 0.36, z + 0.035, 0.24, 0.27, 0.09, -0.16, 9);
    B.look('#6d665b', 3);
    cushion(B, x, 0.68, z - 0.055, 0.24, 0.14, 0.085, -0.1, 9);
    B.look('#34383b', 0)
      .tube([x - 0.05, 0.62, z - 0.05], [x - 0.05, 0.72, z - 0.06], 0.007, 0.007, 6)
      .tube([x + 0.05, 0.62, z - 0.05], [x + 0.05, 0.72, z - 0.06], 0.007, 0.007, 6);
  }
  const x = 0.25,
    z = -0.24;
  B.look('#e8e9ea', 3)
    .push(x, 0.28, z - 0.02)
    .lathe(
      [
        [0.24, 0.07],
        [0.22, 0.12],
        [0.16, 0.17],
        [0.09, 0.175],
      ],
      18,
    )
    .pop();
  B.look('#e8e9ea', 3).push(x, 0.375, z).box(0.36, 0.095, 0.18, 0, 0, 0, 0.9).pop();
  B.look('#1f2a3c', 0).box(0.045, 0.11, 0.01, x, 0.37, z + 0.093);
  B.look('#c99a78', 3).tube([x, 0.46, z], [x, 0.56, z + 0.005], 0.05, 0.048, 12);
  const ball = (c: string, r: number, h: number, y: number, dz = 0) => {
    B.look(c, 3);
    sheet(B, 18, 12, (u, v) => {
      const a = u * Math.PI * 2,
        b = (v - 0.5) * Math.PI;
      return [x + Math.cos(a) * Math.cos(b) * r, y + Math.sin(b) * h, z + 0.01 + dz + Math.sin(a) * Math.cos(b) * r * 1.16];
    });
  };
  ball('#c99a78', 0.074, 0.105, 0.665, 0.008);
  ball('#2a211b', 0.079, 0.075, 0.712, -0.012);
  B.look('#17191b', 0);
  for (const s of [1, -1]) B.tube([x + s * 0.074, 0.665, z + 0.01], [x + s * 0.104, 0.665, z + 0.01], 0.036, 0.031, 14);
  let q = null;
  for (let i = 0; i <= 10; i++) {
    const a = (Math.PI * i) / 10,
      p = [x + Math.cos(a) * 0.092, 0.68 + Math.sin(a) * 0.118, z];
    if (q) B.tube(q, p, 0.007, 0.007, 6, false);
    q = p;
  }
  B.tube([x + 0.09, 0.65, z + 0.02], [x + 0.03, 0.605, z + 0.1], 0.004, 0.006, 6);
  for (const s of [1, -1]) B.look('#dfe1e2', 3).tube([x + s * 0.17, 0.435, z], [x + s * 0.15, 0.4, z + 0.2], 0.045, 0.035, 10);
}
