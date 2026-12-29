// The F-16V as seen from outside: blended body, bubble canopy with its pilot, all-moving tail, nozzle and afterburner.
// Built from published dimensions. Body frame: x left, y up, z nose, metres, origin at the centre of gravity.
import { THREE, V, DEG, clamp, mix, smooth, material, texture, white, Shape } from '../core/core';
import * as S from '../render/shaders';
import { LOOK, curve, sheet, foil } from './airframe';
import { viperSkin } from './skin';
import type { Vec } from '../core/domain';
import type { Flight } from '../flight/physics';
export const tab = (T: number[][]) =>
  curve(
    T.map((r) => [...r]),
    (r: number) => -r[0],
  );
const PI = Math.PI,
  W = LOOK.war,
  sg = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

/** Upper body: distance forward, half width, bottom, top, height of the widest point. */
const BODY = [
  [8.42, 0.075, -0.175, -0.025, -0.1],
  [8.0, 0.2, -0.29, 0.1, -0.095],
  [7.4, 0.325, -0.405, 0.235, -0.085],
  [6.75, 0.42, -0.485, 0.36, -0.065],
  [6.2, 0.475, -0.53, 0.44, -0.05],
  [5.4, 0.515, -0.555, 0.49, -0.03],
  [4.4, 0.545, -0.565, 0.52, 0],
  [3.4, 0.585, -0.58, 0.6, 0.02],
  [2.6, 0.625, -0.6, 0.79, 0.03],
  [1.4, 0.67, -0.63, 0.83, 0.03],
  [-0.4, 0.7, -0.66, 0.77, 0.03],
  [-2.0, 0.7, -0.68, 0.71, 0.03],
  [-3.2, 0.665, -0.655, 0.67, 0.03],
  [-4.0, 0.62, -0.6, 0.65, 0.03],
  [-4.5, 0.585, -0.555, 0.615, 0.03],
];
/** Inlet trunk under it. */
const DUCT = [
  [3.95, 0.545, -1.0, -0.605, -0.7],
  [3.3, 0.59, -1.055, -0.56, -0.7],
  [2.2, 0.635, -1.075, -0.5, -0.7],
  [0.6, 0.66, -1.065, -0.4, -0.66],
  [-1.0, 0.655, -0.99, -0.3, -0.58],
  [-2.4, 0.61, -0.85, -0.2, -0.45],
  [-3.5, 0.52, -0.69, -0.1, -0.3],
];
/** Outer edge of the strake, wing root and tail shelf. */
const EDGE = [
  [5.5, 0.505],
  [5.0, 0.545],
  [4.2, 0.65],
  [3.3, 0.8],
  [2.5, 0.965],
  [1.85, 1.1],
  [1.2, 1.15],
  [-0.5, 1.16],
  [-2.24, 1.15],
  [-2.6, 1.05],
  [-3.4, 1.0],
  [-4.3, 0.985],
];
const TE = -2.24,
  TIP = 4.6,
  LE = (x: number) => 2.73 - 0.839 * x,
  FIN = [
    [0.62, -2.35, -5.02],
    [1.2, -2.98, -5.28],
    [3.02, -4.95, -6.05],
  ];
const body = tab(BODY),
  duct = tab(DUCT),
  edge = tab(EDGE),
  fin = curve(FIN, (r: number) => r[0]);
export const ring = (f, z: number, a: number, pow = 0.92, off = 0) => {
  const [, w, b, t, c] = f(-z),
    s = Math.sin(a),
    k = Math.cos(a);
  return [sg(k, pow) * (w + off), c + sg(s, pow) * ((s > 0 ? t - c : c - b) + off), z];
};
export const side = (u: number, v: number, p: Vec) => [p[2], p[1]],
  plan = (u: number, v: number, p: Vec) => [p[0], p[2]];
/** Paint: which side, tone 0 upper / 0.5 side / 1 lower, and whether the pattern is laid out from the side or from above. */
export const paint = (B: Shape, s: number, tone: number, up = 0) => B.look([s > 0 ? 1 : 0, tone, up], W);

/** A slice of the wing between two spans and two shares of the chord. */
function wing(B: Shape, s: number, x0: number, x1: number, u0: number, u1: number, n: number, m: number, k = 0.04, round = false) {
  // slice of the wing between two shares of the chord
  const at = (x: number, u: number, f: number) => {
    const c = LE(x) - TE,
      t = clamp((u - u0) / 0.12, 0, 1),
      h = foil(clamp(u, 0, 1), k) * (round ? Math.sqrt(1 - (1 - t) ** 2) : 1);
    return [x * s, f * h * c, LE(x) - u * c];
  };
  for (const f of [1, -1]) {
    paint(B, s, f > 0 ? 0 : 1, 1);
    sheet(B, n, m, (u, v) => at(mix(x0, x1, v), u0 ? mix(u0, u1, u) : u * u * u1, f), plan);
  }
  for (const x of [x0, x1]) {
    paint(B, s, 1, 1);
    sheet(B, n, 1, (u, v) => at(x, mix(u0, u1, u0 ? u : u * u), v * 2 - 1), plan);
  }
  return B;
}
/** A thin lifting surface through four corners. */
export function plate(B: Shape, s: number, P, th: number, tone: number, up: number, n = 8, m = 6) {
  // thin lifting surface through four corners, leading edge first: root le, tip le, tip te, root te
  for (const f of [1, -1]) {
    paint(B, s, up ? (f > 0 ? tone : 1) : tone, up);
    sheet(
      B,
      n,
      m,
      (u, v) => {
        const a = P[0].map((q, i) => mix(q, P[1][i], v)),
          b = P[3].map((q, i) => mix(q, P[2][i], v)),
          w = u * u * 0.4 + u * 0.6,
          h = f * th * Math.sin(PI * clamp(w ** 0.6, 0, 1)) ** 0.8,
          p = a.map((q, i) => mix(q, b[i], w));
        return up ? [p[0], p[1] + h, p[2]] : [p[0] + h, p[1], p[2]];
      },
      up ? plan : side,
    );
  }
  return B;
}
const canopyAt = (u: number, v: number, off = 0) => {
  // bubble: u across, v from the windscreen foot to the back edge
  const z = mix(6.12, 2.62, v),
    base = body(-z)[3] - 0.04,
    up = [0, 0.13, 0.27, 0.385, 0.45, 0.485, 0.49, 0.465, 0.41, 0.33, 0.235],
    q = v * 10,
    i = Math.min(9, Math.floor(q)),
    g = q - i,
    P = (j: number) => (j < 0 ? 2 * up[0] - up[1] : j > 10 ? 2 * up[10] - up[9] : up[j]),
    h =
      up[i] +
      0.5 *
        g *
        (P(i + 1) -
          P(i - 1) +
          g * (2 * P(i - 1) - 5 * up[i] + 4 * P(i + 1) - P(i + 2) + g * (3 * (up[i] - P(i + 1)) + P(i + 2) - P(i - 1)))),
    w = 0.435 * Math.sin(PI * clamp(0.1 + v * 0.72, 0, 1)) ** 0.42 * smooth(-0.02, 0.17, v) ** 0.6 + 0.0,
    a = PI * u,
    sill = 0.36 + 0.03 * v;
  return [Math.cos(a) * (w + off), mix(Math.min(base, sill), base + h + off, Math.sin(a) ** 0.82), z];
};

/** The F-16V. `lite` gives the simpler shape used far away. */
export function viper(type, lite = false) {
  const N = (n: number) => Math.max(3, Math.round(n * (lite ? 0.45 : 1))),
    B = new Shape();
  // Body, trunk and the shoulder that blends both into strake and wing
  for (const s of [1, -1]) {
    const m = (p) => [p[0] * s, p[1], p[2]];
    for (const [lo, hi, up] of [
      [-0.5, -0.24, 1],
      [-0.24, 0.3, 0],
      [0.3, 0.5, 1],
    ]) {
      paint(B, s, up ? (lo < 0 ? 1 : 0) : 0.5, up);
      sheet(
        B,
        N(up ? 8 : 16),
        N(lo > 0 ? 120 : 64),
        (u, v) => m(ring(body, mix(8.42, -4.5, v ** 1.25), PI * mix(lo, hi, u))),
        up ? plan : side,
        lo > 0 ? well(4.62) : null,
      );
    }
    for (const [lo, hi, up] of [
      [-0.5, -0.27, 1],
      [-0.27, 0.5, 0],
    ]) {
      paint(B, s, 1, up);
      sheet(
        B,
        N(up ? 12 : 22),
        N(34),
        (u, v) => {
          const z = mix(3.95, -3.5, v),
            p = ring(duct, z, PI * mix(lo, hi, u), 0.7);
          return m([p[0], p[1], z + (1 - v) ** 6 * (p[1] + 0.8) * 0.55]);
        },
        up ? plan : side,
      );
    }
    B.look('#1f2224', 3);
    sheet(B, N(30), N(8), (u, v) => {
      const p = ring(duct, 3.95 - v * 1.7, PI * (u - 0.5), 0.7, -0.028);
      return m([p[0], p[1], p[2] + (v === 0 ? (p[1] + 0.8) * 0.55 : 0)]);
    });
    paint(B, s, 0.5);
    sheet(
      B,
      N(30),
      1,
      (u, v) => {
        const p = ring(duct, 3.95, PI * (u - 0.5), 0.7, -0.028 * v);
        return m([p[0], p[1], p[2] + (p[1] + 0.8) * 0.55]);
      },
      side,
    );
    B.look('#0b0c0d', 3);
    sheet(B, N(20), 1, (u, v) => {
      const p = ring(duct, 2.27, PI * (u - 0.5), 0.7, -0.028);
      return m([p[0] * v, mix(-0.8, p[1], v), 2.27]);
    });
    for (const f of [1, -1]) {
      paint(B, s, f > 0 ? 0 : 1, 1);
      sheet(
        B,
        N(14),
        N(56),
        (u, v) => {
          const z = mix(5.5, -4.3, v),
            P = ring(body, z, f * (f > 0 ? 0.3 : 0.22) * PI),
            e = edge(-z)[1],
            th = z < -2.2 ? 0.055 : z > 1.9 ? 0.012 : 0.055 * smooth(1.9, 0.6, z) + 0.012,
            k = 1 - u,
            y = f * th + (P[1] - f * th) * k ** (f > 0 ? 2.3 : 2.0);
          return m([mix(P[0], e, u), y, z]);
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
        const z = mix(5.5, -4.3, v),
          th = z < -2.2 ? 0.055 : z > 1.9 ? 0.012 : 0.055 * smooth(1.9, 0.6, z) + 0.012;
        return m([edge(-z)[1] + 0.004, mix(-th, th, u), z]);
      },
      plan,
    );
    paint(B, s, 0.5);
    sheet(B, 6, 1, (u, v) => m([mix(0.4, 0.985, u), mix(-0.055, 0.055, v), -4.302]), side);
    // Fixed part of the wing, the launcher rail on its tip and the ventral fin
    wing(B, s, 1.02, TIP, 0.135, 0.775, N(16), N(10));
    wing(B, s, 3.62, TIP, 0.77, 1, N(6), N(3));
    B.look([0.4, 0.42, 0.44], 0);
    const r = TIP + 0.055;
    B.tube([s * r, 0, -0.62], [s * r, 0, -2.62], 0.052, 0.052, 10)
      .tube([s * r, 0, -0.42], [s * r, 0, -0.62], 0.02, 0.052, 10)
      .look('#5d6367', 0)
      .box(0.05, 0.035, 1.9, s * (r + 0.05), -0.02, -1.62);
    plate(B, s, [m([0.5, -0.6, -2.75]), m([0.72, -1.17, -3.28]), m([0.72, -1.17, -4.0]), m([0.5, -0.55, -4.12])], 0.02, 1, 0);
    // Flap actuator fairings, chin aerials, lights, pitot and vanes
    if (!lite) {
      for (const x of [1.45, 2.5, 3.5]) {
        paint(B, s, 1, 1);
        sheet(
          B,
          8,
          6,
          (u, v) => {
            const a = u * PI,
              k = Math.sin(PI * v ** 0.7);
            return m([x + Math.cos(a) * 0.045 * k, -0.02 - Math.sin(a) * 0.075 * k, mix(-1.15, -2.45, v)]);
          },
          plan,
        );
      }
      B.look('#c9b27a', LOOK.pane)
        .push(s * 0.575, -0.72, 3.55)
        .lathe(
          [
            [0.1, 0.004],
            [0.05, 0.028],
            [-0.08, 0.028],
            [-0.12, 0.004],
          ],
          8,
        )
        .pop();
      B.look('#8b8f92', 13)
        .tube(m([0.2, -0.05, 8.0]), m([0.27, -0.04, 8.03]), 0.012, 0.01, 6)
        .tube(m([0.255, -0.27, 7.55]), m([0.32, -0.3, 7.56]), 0.022, 0.016, 8); // angle of attack probes
      B.look('#101214', 3);
      if (s > 0) B.tube([0.615, 0.33, 2.35], [0.6, 0.335, 2.88], 0.028, 0.036, 10); // shoulder port on the left only
      for (const z of [-0.2, -1.5]) B.look([0.36, 0.38, 0.4], 0).box(0.02, 0.012, 0.5, s * 0.42, 0.665, z);
    }
  }
  // Air data boom, radome joint, interrogator blades ahead of the canopy, spine aerials
  B.look('#8d9194', 13).tube([0, -0.1, 8.42], [0, -0.095, 9.05], 0.024, 0.01, 10);
  B.look([0.5, 0.53, 0.56], 0)
    .push(0, -0.1, 8.42)
    .lathe(
      [
        [0.1, 0.02],
        [0, 0.076],
      ],
      20,
    )
    .pop();
  if (!lite) {
    for (const x of [-0.19, -0.065, 0.065, 0.19]) {
      const z = 6.42;
      B.look('#5b6064', 0);
      B.quad([x, 0.38, z + 0.13], [x, 0.38, z - 0.09], [x, 0.485, z - 0.1], [x, 0.48, z - 0.02]);
    }
    B.look('#7a8084', 0);
    for (const [z, h] of [
      [1.7, 0.16],
      [0.4, 0.12],
    ]) {
      const y = body(-z)[3];
      B.quad([0, y - 0.02, z + 0.16], [0, y - 0.02, z - 0.12], [0, y + h, z - 0.18], [0, y + h, z - 0.04]);
    }
    for (const z of [2.9, 1.9]) B.quad([0, -1.05, z + 0.14], [0, -1.05, z - 0.1], [0, -1.24, z - 0.17], [0, -1.24, z - 0.05]);
    B.look('#3a3f43', 0).box(0.3, 0.012, 0.62, 0, 0.8, -0.25);
    B.look('#25282a', 3).box(0.09, 0.01, 0.3, 0, 0.812, -0.25);
  } // refuelling receptacle
  // Fin: fairing along the spine, blade, and the box at its foot
  {
    const F = (v) => mix(-1.35, -5.55, v);
    for (const s of [1, -1]) {
      paint(B, s, 0);
      sheet(
        B,
        N(10),
        N(24),
        (u, v) => {
          const z = F(v),
            y = body(-Math.max(z, -4.5))[3],
            k = smooth(0, 0.35, v),
            h = 0.3 * k,
            w = 0.17 * k * (1 - 0.45 * smooth(0.8, 1, v)) + 0.004,
            a = (u * PI) / 2;
          return [s * w * Math.cos(a) ** 0.6, y - 0.09 + (h + 0.09) * Math.sin(a) ** 0.7, z];
        },
        side,
      );
    }
    for (const s of [1, -1]) {
      paint(B, s, 0.25);
      sheet(
        B,
        N(12),
        N(14),
        (u, v) => {
          const y = mix(0.72, 3.02, v),
            [, a, b] = fin(y),
            c = a - b,
            q = u * u * 0.73;
          return [s * foil(q, 0.05) * c, y, a - q * c];
        },
        side,
      );
    }
    B.look([0.42, 0.44, 0.46], 0);
    {
      const [, a, b] = fin(3.02);
      B.tube([0, 3.03, a - 0.05], [0, 3.05, b - 0.02], 0.03, 0.045, 8);
    }
    B.look('#1b1d1f', 3).tube([0, 0.88, -5.45], [0, 0.88, -5.62], 0.1, 0.09, 12);
  }
  // Engine bay ring, and the tunnel seen up the nozzle
  {
    const n = N(36);
    B.look('#4d4a47', 13);
    sheet(B, n, 2, (u, v) => {
      const a = u * PI * 2,
        r = mix(0.585, 0.56, v);
      return [Math.cos(a) * r, 0.03 + Math.sin(a) * r, mix(-4.48, -4.66, v)];
    });
    B.look('#2b2724', 3);
    sheet(B, n, 3, (u, v) => {
      const a = u * PI * 2;
      return [Math.cos(a) * 0.44, 0.03 + Math.sin(a) * 0.44, mix(-4.9, -3.4, v)];
    });
    B.look('#0d0c0b', 3);
    sheet(B, n, 1, (u, v) => {
      const a = u * PI * 2;
      return [Math.cos(a) * 0.44 * v, 0.03 + Math.sin(a) * 0.44 * v, -3.45];
    });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      B.look('#37302b', 0)
        .box(0.02, 0.01, 0.02, 0, 0, 0)
        .tube([Math.cos(a) * 0.1, 0.03 + Math.sin(a) * 0.1, -3.6], [Math.cos(a) * 0.42, 0.03 + Math.sin(a) * 0.42, -3.75], 0.012, 0.012, 5);
    }
  }
  office(B, 0.71, 4.62, 0.44);

  // ---- parts that move. A turn about +x lifts a trailing edge.
  const moving = [],
    add = (shape: Shape, hinge, axis: THREE.Vector3Tuple | number[], drive) =>
      moving.push({ shape, geo: shape.geometry(), hinge: V(...hinge), axis: V(...axis).normalize(), drive }),
    X = (s: number, x0: number, x1: number, u: number) => {
      const p = (x: number) => V(s * x, 0, mix(LE(x), TE, u)),
        d = p(x1).sub(p(x0));
      return s < 0 ? d.negate().toArray() : d.toArray();
    };
  for (const s of [1, -1]) {
    const m = (p) => [p[0] * s, p[1], p[2]];
    add(
      wing(new Shape(), s, 1.14, 3.6, 0.775, 1, N(8), N(8), 0.04, true),
      [s * 1.14, 0, mix(LE(1.14), TE, 0.79)],
      X(s, 1.14, 3.6, 0.79),
      (f) => -20 * DEG * (f.flap ?? 0) - s * (f.controls?.roll ?? 0) * 18 * DEG,
    );
    add(
      wing(new Shape(), s, 1.16, TIP - 0.02, 0, 0.14, N(8), N(8)),
      [s * 1.16, 0, mix(LE(1.16), TE, 0.14)],
      X(s, 1.16, TIP, 0.14),
      (f) => ((f.gear ?? 1) > 0.5 ? (f.onGround ? -2 : 15) : clamp(((f.alpha ?? 0) / DEG - 2) * 1.6, 0, 25)) * DEG,
    );
    {
      const T = new Shape(),
        y = (x: number) => -0.03 - (x - 1.02) * 0.176,
        P = [
          [1.02, y(1.02), -3.72],
          [2.79, y(2.79), -5.2],
          [2.79, y(2.79), -5.66],
          [2.62, y(2.62), -6.0],
          [1.02, y(1.02), -6.02],
        ];
      plate(T, s, [m(P[0]), m(P[1]), m(P[2]), m([1.02, y(1.02), -6.02])], 0.042, 0.1, 1, N(12), N(8));
      T.look('#6b7074', 0).tube(m([0.96, -0.03, -4.95]), m([1.06, -0.035, -4.95]), 0.11, 0.09, 12);
      add(
        T,
        [s * 1.0, -0.03, -4.95],
        [1, -s * 0.176, 0],
        (f) => ((f.controls?.pitch ?? 0) * 18 - s * (f.controls?.roll ?? 0) * 6 + (f.powered === false ? -8 : -1)) * DEG,
      );
    }
    for (const q of [1, -1]) {
      const T = new Shape();
      paint(T, s, q > 0 ? 0 : 1, 1);
      for (const o of [0.055, 0.004])
        sheet(T, 5, 5, (u, v) => m([mix(0.56, 0.97, u), q * mix(o, o > 0.01 ? 0.028 : 0.002, v), mix(-4.31, -5.16, v)]), plan);
      T.look('#8f2a20', 0);
      sheet(T, 1, 5, (u, v) => m([mix(0.6, 0.93, u), q * 0.002, mix(-4.4, -5.1, v)]));
      add(T, [s * 0.76, q * 0.03, -4.31], [1, 0, 0], (f) => q * (f.spoil ?? 0) * ((f.gear ?? 0) > 0.5 && f.onGround ? 43 : 60) * DEG);
    }
  }
  {
    const T = new Shape();
    for (const s of [1, -1]) {
      paint(T, s, 0.25);
      sheet(
        T,
        6,
        N(10),
        (u, v) => {
          const y = mix(0.98, 2.95, v),
            [, a, b] = fin(y),
            c = a - b,
            q = mix(0.735, 1, u),
            k = Math.sqrt(1 - (1 - clamp(u / 0.2, 0, 1)) ** 2);
          return [s * foil(q, 0.05) * c * k, y, a - q * c];
        },
        side,
      );
    }
    const h = (y: number) => {
        const [, a, b] = fin(y);
        return V(0, y, a - (a - b) * 0.75);
      },
      d = h(2.95).sub(h(0.98));
    add(T, h(0.98).toArray(), d.toArray(), (f) => (f.controls?.yaw ?? 0) * 26 * DEG);
  }

  // ---- canopy: frame turns with the glass
  const glass = new Shape().look('#1a1408', LOOK.pane),
    frame = new Shape();
  sheet(glass, N(24), N(30), (u, v) => canopyAt(u, v));
  frame.look('#5f656a', 0);
  for (const q of [0, 1])
    sheet(frame, 1, N(24), (u, v) => {
      const p = canopyAt(q, v, 0.012);
      return [p[0], p[1] + mix(-0.03, 0.045, u), p[2]];
    });
  sheet(frame, N(20), 1, (u, v) => canopyAt(u, mix(0.785, 0.82, v), 0.006));
  sheet(frame, N(20), 3, (u, v) => canopyAt(u, mix(0.965, 1.0, v), 0.008));

  // ---- landing gear
  const legs = lite ? [gearLeg(1), gearLeg(-1), gearLeg(0)] : [gearLeg(1), gearLeg(-1), gearLeg(0)];
  return {
    geo: B.geometry(),
    skin: white,
    viper: true,
    paint: viperSkin,
    sheet: [8.6, -1.32],
    half: TIP,
    lite,
    decal: decal(),
    moving,
    legs,
    glass: glass.geometry(),
    canopy: frame.geometry(),
    nozzle: [0.37, 0.41, 0.45, 0.49, 0.53].map((r) => nozzle(r, N).geometry()),
    burners: [[0, 0.03, -4.5]],
    flame: flame(),
    rig: (a) => new Rig(a),
    lamps: LAMPS,
    style: 6,
  };
}
/** The opening in the top of the body over the cockpit, round a helmet at z. */
export const well = (z: number) => (p: number[]) => p[2] < z + 0.5 && p[2] > z - 0.62;
/** What shows through the canopy: seat, straps, pilot, instrument hood and head-up display. y, z: the middle of the helmet; w: half the width between the sills. */
export function office(B: Shape, y: number, z: number, w: number) {
  const at = (dx: number, dy: number, dz: number) => [dx, y + dy, z + dz];
  B.look('#1d2123', 3)
    .push(0, y - 0.72, z - 0.2, 0, -0.3)
    .box(0.42, 0.7, 0.12, 0, 0, 0)
    .pop();
  B.look('#2c3134', 0)
    .push(0, y - 0.06, z - 0.27, 0, -0.3)
    .box(0.3, 0.26, 0.13, 0, 0, 0, 0.8)
    .box(0.05, 0.4, 0.05, 0.17, -0.3, -0.02)
    .box(0.05, 0.4, 0.05, -0.17, -0.3, -0.02)
    .pop();
  B.look('#c9a227', 0);
  for (const s of [1, -1]) B.tube(at(s * 0.05, 0.2, -0.27), at(s * 0.09, 0.17, -0.17), 0.011, 0.011, 7);
  B.look('#3f4a33', 3)
    .push(0, y - 0.62, z - 0.03, 0, -0.12)
    .lathe(
      [
        [0.17, 0.06, 0.18, 1.2],
        [0.13, 0.18, 0.2, 1.05],
        [0, 0.24, 0.2, 0.95],
        [-0.12, 0.17, 0.2, 1.1],
        [-0.14, 0.05, 0.2, 1.2],
      ],
      18,
    )
    .pop();
  B.look('#58604a', 0)
    .push(0, y - 0.5, z + 0.1)
    .box(0.24, 0.24, 0.1, 0, 0, 0, 0.85)
    .pop();
  for (const s of [1, -1])
    B.look('#3f4a33', 3)
      .tube(at(s * 0.19, -0.24, -0.02), at(s * 0.27, -0.5, 0.1), 0.062, 0.052, 10)
      .tube(at(s * 0.27, -0.5, 0.1), at(s * 0.24, -0.55, 0.4), 0.052, 0.04, 10)
      .look('#6b705c', 3)
      .tube(at(s * 0.24, -0.55, 0.4), at(s * 0.24, -0.54, 0.49), 0.045, 0.04, 8);
  B.look('#9a8f6a', 0);
  for (const s of [1, -1]) B.tube(at(s * 0.07, -0.18, 0.02), at(s * 0.09, -0.46, 0.2), 0.013, 0.013, 6);
  // helmet: smooth shell, ear cups, visor under its cover, mask with its hose, chin strap
  const dome = (c: string, k: number, a0: number, a1: number, b0: number, b1: number, r: number, n = 24, m = 14) => {
    B.look(c, k);
    sheet(B, n, m, (u, v) => {
      const a = mix(a0, a1, u),
        b = mix(b0, b1, v),
        q = Math.sin(b),
        Y = 0.142 * Math.cos(b);
      return [
        q * Math.sin(a) * 0.119 * r,
        y + Math.max(Y, -0.098) * r + 0.004,
        z - 0.008 + q * Math.cos(a) * 0.146 * r * (Y < 0 && Math.cos(a) > 0 ? 1 - 0.1 * clamp(-Y / 0.1, 0, 1) : 1),
      ];
    });
  };
  dome('#c4c7c3', 0, 0, PI * 2, 0.001, PI * 0.82, 1, 32, 20);
  dome('#0e1113', LOOK.pane, -1.28, 1.28, PI * 0.37, PI * 0.585, 1.035);
  dome('#a9ada9', 0, -1.34, 1.34, PI * 0.2, PI * 0.375, 1.055);
  dome('#2a2f32', 0, -1.31, 1.31, PI * 0.585, PI * 0.605, 1.04, 24, 2);
  B.look('#3a4043', 0).box(0.05, 0.02, 0.03, 0, y + 0.105, z + 0.1);
  for (const s of [1, -1])
    B.look('#b4b8b4', 0)
      .tube(at(s * 0.105, -0.045, -0.01), at(s * 0.128, -0.045, -0.01), 0.05, 0.042, 18)
      .look('#23282a', 3)
      .tube(at(s * 0.112, -0.075, 0.04), at(s * 0.055, -0.085, 0.13), 0.009, 0.009, 7);
  B.look('#23282a', 3)
    .tube(at(0, -0.062, 0.09), at(0, -0.088, 0.172), 0.056, 0.036, 16)
    .tube(at(0, -0.088, 0.172), at(0, -0.092, 0.186), 0.036, 0.022, 16);
  for (let i = 0; i < 9; i++) {
    const a = i / 9,
      b = (i + 1) / 9,
      h = (k: number) => at(0.03 + 0.1 * k, -0.11 - 0.26 * k, 0.165 + 0.03 * Math.sin(k * PI));
    B.tube(h(a), h(b), 0.019, 0.016, 10);
  }
  // seat: padded head box, rails up both sides, canopy breakers, survival vest pockets and the collar
  B.look('#15181a', 3)
    .push(0, y + 0.0, z - 0.185, 0, -0.3)
    .box(0.2, 0.17, 0.045, 0, -0.06, 0)
    .pop();
  B.look('#4a5155', 0);
  for (const s of [1, -1])
    B.push(s * 0.185, y - 0.78, z - 0.12, 0, -0.3)
      .box(0.035, 0.92, 0.07)
      .pop();
  B.look('#8f2a1e', 0)
    .push(0, y + 0.13, z - 0.315, 0, -0.3)
    .box(0.22, 0.03, 0.06)
    .pop();
  B.look('#b8b39a', 9);
  for (const s of [1, -1]) B.tube(at(s * 0.085, -0.15, -0.13), at(s * 0.1, -0.24, 0.045), 0.016, 0.016, 6);
  B.look('#3f4a33', 3).tube(at(0, -0.2, -0.02), at(0, -0.11, -0.005), 0.085, 0.066, 18);
  B.look('#6a6f58', 3);
  for (const s of [1, -1]) B.box(0.085, 0.1, 0.045, s * 0.1, y - 0.42, z + 0.155);
  B.look('#c8b87a', 0).box(0.05, 0.03, 0.004, 0.1, y - 0.29, z + 0.165);
  // tub: walls, floor, bulkheads, the rail round its edge; consoles with their panels, throttle and stick, gloves on them
  const X = w * 0.76,
    top = -0.3,
    low = -1.0;
  B.look('#4a5358', 0);
  for (const s of [1, -1]) {
    sheet(B, 1, 6, (u, v) => at(s * X, mix(top, low, u), mix(0.54, -0.68, v)));
  }
  sheet(B, 1, 1, (u, v) => at(mix(-X, X, u), mix(top, low, v), -0.68));
  sheet(B, 1, 1, (u, v) => at(mix(-X, X, u), mix(top, low, v), 0.54));
  B.look('#23282a', 3);
  sheet(B, 1, 1, (u, v) => at(mix(-X, X, u), low, mix(-0.68, 0.54, v)));
  B.look('#1b1f21', 3);
  for (const s of [1, -1]) {
    B.tube(at(s * X, top + 0.012, 0.54), at(s * X, top + 0.012, -0.68), 0.022, 0.022, 8).tube(
      at(s * X, top + 0.03, 0.54),
      at(0, top + 0.13, 0.54),
      0.016,
      0.016,
      8,
    );
    B.look('#5b646a', 0).box(X - w * 0.5, 0.16, 1.0, (s * (X + w * 0.5)) / 2, y - 0.63, z - 0.05);
    for (let i = 0; i < 5; i++) {
      B.look('#15181a', 0).box((X - w * 0.5) * 0.84, 0.008, 0.15, (s * (X + w * 0.5)) / 2, y - 0.47, z + 0.32 - i * 0.18);
      B.look('#c9cdca', 0);
      for (const q of [-0.03, 0.0, 0.03])
        B.box(0.006, 0.014, 0.006, (s * (X + w * 0.5)) / 2 + q, y - 0.462, z + 0.32 - i * 0.18 + (q ? 0.02 : -0.03));
    }
    B.look('#1b1f21', 3);
  }
  B.look('#15181a', 0)
    .tube(at(-w * 0.62, -0.46, 0.34), at(-w * 0.62, -0.3, 0.36), 0.018, 0.024, 10)
    .tube(at(w * 0.62, -0.46, 0.3), at(w * 0.62, -0.37, 0.34), 0.016, 0.03, 10);
  // hood over the instruments, falling away to the front, and the combiner glass on its bracket
  B.look('#191c1e', 3);
  sheet(B, 14, 6, (u, v) => {
    const k = mix(0.86, 0.6, v) * w,
      a = PI * u;
    return [Math.cos(a) * k, y - 0.46 + Math.sin(a) ** 0.6 * mix(0.19, 0.1, v) - v * 0.06, z + mix(0.52, 1.02, v)];
  });
  sheet(B, 14, 1, (u, v) => {
    const k = 0.86 * w,
      a = PI * u;
    return [Math.cos(a) * k * v, y - 0.46 + Math.sin(a) ** 0.6 * 0.19 * v, z + 0.52];
  });
  B.look('#24292b', 0)
    .push(0, y - 0.29, z + 0.66)
    .box(0.15, 0.07, 0.24, 0, 0, 0)
    .pop();
  for (const s of [1, -1]) B.look('#15181a', 0).tube(at(s * 0.085, -0.24, 0.62), at(s * 0.085, -0.03, 0.7), 0.007, 0.007, 6);
  B.look('#6f9a86', LOOK.pane).quad(at(0.08, -0.22, 0.63), at(-0.08, -0.22, 0.63), at(-0.08, -0.03, 0.7), at(0.08, -0.03, 0.7));
  B.look('#24282a', 3);
  for (const s of [1, -1])
    B.quad(
      ...((s > 0
        ? [at(w * 0.5, -0.475, 0.45), at(w * 0.5, -0.475, -0.55), at(X, -0.472, -0.55), at(X, -0.472, 0.45)]
        : [at(-w * 0.5, -0.475, 0.45), at(-X, -0.472, 0.45), at(-X, -0.472, -0.55), at(-w * 0.5, -0.475, -0.55)]) as [any, any, any, any]),
    );
  B.look('#1b1e20', 3)
    .push(0, y - 0.6, z - 0.7)
    .box(w * 1.5, 0.36, 0.05, 0, 0, 0)
    .pop();
}
const LAMPS = [
  [4.68, 0.03, -0.75, 0.55, 1, 0.05, 0.03, 0],
  [-4.68, 0.03, -0.75, 0.55, 0.05, 1, 0.3, 0],
  [0.6, -0.72, 3.6, 0.45, 1, 0.05, 0.03, 0],
  [-0.6, -0.72, 3.6, 0.45, 0.05, 1, 0.3, 0],
  [0, 0.98, -5.62, 0.4, 0.8, 0.77, 0.72, 0],
  [0, 3.06, -5.55, 2.2, 1, 1, 1, 1],
  [0, 3.06, -5.5, 1.1, 1, 0.05, 0.03, 2],
  [0.12, -1.35, 3.6, 2.0, 1, 0.96, 0.88, 3],
  [-0.12, -1.35, 3.6, 2.0, 1, 0.96, 0.88, 3],
];

/** Divergent flaps of the exhaust, drawn for one opening. */
export function nozzle(r: number, N, size = 1) {
  // drawn around the axis, fire at the origin
  const B = new Shape(),
    n = N(75),
    pt = (rad, z: number, a: number, w = 0.012) => {
      const k = rad * (1 + w * Math.cos(a * 15));
      return [Math.cos(a) * k * size, Math.sin(a) * k * size, (z + 4.5) * size];
    },
    end = -5.36 - (0.53 - r) * 0.25;
  B.look('#5b5550', 13);
  sheet(B, n, 7, (u, v) => pt(mix(0.56, r, v ** 1.35), mix(-4.64, end, v), u * PI * 2));
  B.look('#8a8178', 0);
  sheet(B, n, 5, (u, v) => pt(mix(r - 0.012, 0.33, Math.sin((v * PI) / 2)), mix(end, -4.85, v), u * PI * 2, 0.02));
  B.look('#6e655d', 0);
  sheet(B, n, 2, (u, v) => pt(mix(0.33, 0.44, v), mix(-4.85, -4.6, v), u * PI * 2, 0));
  // fifteen petals: a raised seal over every joint, its actuator link, and the scorched lip
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * PI * 2,
      w = 0.034;
    B.look('#3f3a37', 13);
    sheet(B, 1, 5, (u, v) => pt(mix(0.572, r + 0.012, v ** 1.35), mix(-4.68, end + 0.02, v), a + (u - 0.5) * w * 2, 0));
    B.look('#2a2624', 3);
    for (const q of [1, -1])
      sheet(B, 1, 4, (u, v) => pt(mix(0.564, r + 0.003, v ** 1.35) + u * 0.006, mix(-4.7, end + 0.03, v), a + q * (w + 0.008 * u), 0));
  }
  B.look('#2c2725', 13);
  sheet(B, n, 1, (u, v) => pt(r + 0.004 - v * 0.018, end - 0.004, u * PI * 2));
  return B;
}
/** The space the flame can fill, one metre long; the shader gathers its light. */
export function flame() {
  const g = new THREE.CylinderGeometry(1, 1, 1, 24, 6);
  g.rotateX(Math.PI / 2).translate(0, 0, -0.5);
  return g;
}
/** Tyre and wheel about the x axis. */
export function rim(W1: Shape, R: number, w: number) {
  const P = [
      [-0.5, 0.6],
      [-0.5, 0.8],
      [-0.42, 0.93],
      [-0.25, 0.99],
      [-0.1, 1],
      [-0.085, 0.975],
      [0.085, 0.975],
      [0.1, 1],
      [0.25, 0.99],
      [0.42, 0.93],
      [0.5, 0.8],
      [0.5, 0.6],
    ],
    M = [
      [0.45, 0.61],
      [0.5, 0.57],
      [0.36, 0.5],
      [0.22, 0.3],
      [0.32, 0.22],
      [0.4, 0.02],
    ];
  for (const [Q, look] of [
    [P, ['#1d1e20', 3]],
    [M, ['#dadddd', 0]],
    [M.map(([a, b]) => [-a, b]), ['#c4c8c9', 0]],
  ]) {
    W1.look(...(look as [any, any]));
    sheet(W1, 30, Q.length - 1, (u, v) => {
      const t = Math.min(Q.length - 1.0001, v * (Q.length - 1)),
        i = Math.floor(t),
        g = t - i,
        a = u * PI * 2;
      return [
        mix(Q[i][0], Q[i + 1][0], g) * w,
        Math.cos(a) * mix(Q[i][1], Q[i + 1][1], g) * R,
        Math.sin(a) * mix(Q[i][1], Q[i + 1][1], g) * R,
      ];
    });
  }
  for (const e of [1, -1])
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2;
      W1.look('#3c4043', 0).tube(
        [e * w * 0.2, Math.cos(a) * R * 0.4, Math.sin(a) * R * 0.4],
        [e * w * 0.29, Math.cos(a) * R * 0.4, Math.sin(a) * R * 0.4],
        R * 0.07,
        R * 0.07,
        7,
      );
    }
}
/** Inner face of a gear door: stiffeners, lightening holes, hinges along the top and the red edge. at(u, v): u along the door, v downwards. */
export function ribs(D: Shape, at: (u: number, v: number) => number[]) {
  const run = (P: number[][], r: number) => {
      for (let i = 1; i < P.length; i++) D.tube(P[i - 1], P[i], r, r, 6, i === 1 || i === P.length - 1);
    },
    along = (v: number) => Array.from({ length: 7 }, (_, i) => at(0.04 + (i / 6) * 0.92, v)),
    down = (u: number, a = 0.05, b = 0.95) => Array.from({ length: 5 }, (_, i) => at(u, a + ((b - a) * i) / 4));
  D.look('#c3c9ca', 0);
  run(along(0.06), 0.014);
  run(along(0.52), 0.011);
  for (const u of [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95]) run(down(u), 0.011);
  D.look('#a52a20', 0);
  run(along(0.985), 0.008);
  run(down(0.015, 0, 1), 0.007);
  run(down(0.985, 0, 1), 0.007);
  D.look('#4b5256', 13);
  for (const u of [0.16, 0.5, 0.84]) {
    const a = at(u - 0.02, 0.0),
      b = at(u + 0.02, 0.0);
    D.tube(a, b, 0.024, 0.024, 10);
  }
  D.look('#5a6165', 3);
  for (const u of [0.125, 0.275, 0.425, 0.575, 0.725, 0.875])
    for (const v of [0.29, 0.76]) {
      const a = at(u, v),
        b = at(u + 0.012, v);
      void b;
      D.box(0.006, 0.05, 0.07, a[0], a[1] - 0.025, a[2]);
    }
}
/** How a leg folds into its bay. L.bay: where the axle comes to rest, how far the pivot draws up into the airframe, whether the wheel lies flat there, and how far the pivot slides aft. */
function stow(L) {
  const [x, y, z, lift, flat, back = 0] = L.bay,
    d = V(...(L.d as [any])),
    to = V(x - L.at[0], y - L.at[1] - lift, z - L.at[2] + back),
    k = to.length() / d.length();
  const frame = (along, axle) => {
    const a = along.clone().normalize(),
      b = axle.addScaledVector(a, -axle.dot(a)).normalize();
    return new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b));
  };
  return {
    lift,
    back,
    k,
    line: frame(d, V(1, 0, 0)),
    q: new THREE.Quaternion().setFromRotationMatrix(
      frame(to, flat ? V(0, L.side || 1, 0) : V(1, 0, 0)).multiply(frame(d, V(1, 0, 0)).transpose()),
    ),
  };
}
/** One landing gear leg: `s` is the side, 0 is the nose leg. */
function gearLeg(s: number) {
  // main legs splay out of the belly; the nose leg stands under the trunk
  const T = { groundY: -2.02 },
    front = !s,
    R = front ? 0.23 : 0.35,
    w = front ? 0.145 : 0.22,
    top = front ? [0, -0.86, 3.62] : [s * 0.44, -0.86, -0.42],
    axle = front ? [0, T.groundY + R, 3.4] : [s * 1.18, T.groundY + R, -0.62],
    d = axle.map((v, i) => v - top[i]),
    S1 = new Shape(),
    W1 = new Shape(),
    D = new Shape(),
    L = (k: number, dx = 0, dy = 0, dz = 0) => [d[0] * k + dx, d[1] * k + dy, d[2] * k + dz],
    white_ = '#e6e8e8';
  if (front) {
    S1.look(white_, 0)
      .tube([0, 0.15, 0.02], L(0.5), 0.062, 0.055, 14)
      .look('#c9cdcf', 13)
      .tube(L(0.48), L(0.82), 0.04, 0.04, 12)
      .look(white_, 0);
    const f = L(0.8);
    for (const q of [1, -1])
      S1.tube(f, [q * (w / 2 + 0.045), d[1] * 0.86, d[2] * 0.9], 0.036, 0.03, 8).tube(
        [q * (w / 2 + 0.045), d[1] * 0.86, d[2] * 0.9],
        [q * (w / 2 + 0.045), d[1], d[2]],
        0.03,
        0.03,
        8,
      );
    S1.tube(L(0.3), [0, 0.1, 0.62], 0.035, 0.035, 8)
      .tube(L(0.45, 0, 0, -0.05), L(0.62, 0, 0, -0.17), 0.018, 0.018, 6)
      .tube(L(0.62, 0, 0, -0.17), L(0.8, 0, 0, -0.05), 0.018, 0.018, 6);
    for (const q of [1, -1])
      S1.look('#2c3033', 0)
        .tube([q * 0.11, d[1] * 0.4, 0.0], [q * 0.11, d[1] * 0.4, 0.09], 0.06, 0.075, 14)
        .look('#fff6df', 4)
        .tube([q * 0.11, d[1] * 0.4, 0.088], [q * 0.11, d[1] * 0.4, 0.094], 0.066, 0.066, 14);
  } else {
    S1.look(white_, 0)
      .tube([0, 0.12, 0], L(0.62), 0.075, 0.07, 14)
      .look('#c9cdcf', 13)
      .tube(L(0.6), L(0.9), 0.05, 0.05, 12)
      .look(white_, 0)
      .tube(L(0.88), L(1), 0.07, 0.075, 12)
      .tube(L(0.55), [s * 0.06, 0.05, 0.85], 0.04, 0.045, 10)
      .tube(L(0.5), [-s * 0.18, -0.12, -0.15], 0.032, 0.032, 8)
      .tube(L(1), [d[0] - s * 0.16, d[1], d[2]], 0.05, 0.05, 10)
      .look('#5f5a55', 0)
      .tube([d[0] - s * 0.09, d[1], d[2]], [d[0] - s * 0.13, d[1], d[2]], 0.15, 0.15, 18);
    for (const o of [0.075, -0.075]) S1.look('#1c1e20', 3).tube([0, 0, o], L(0.92, 0, 0, o), 0.01, 0.01, 5);
  }
  rim(W1, R, w);
  if (front)
    for (const o of [0, 0.02]) {
      D.look(o ? '#e8eaea' : '#8b9196', 0);
      sheet(D, 6, 4, (u, v) => [-0.24 - v * 0.05 - o, -v * 0.52, mix(0.62, -0.62, u) * (1 - 0.1 * v)]);
    }
  else
    for (const o of [0, 0.02]) {
      D.look(o ? '#8b9196' : '#e8eaea', 0);
      sheet(D, 6, 5, (u, v) => [s * (0.18 + 0.3 * Math.sin(v * 1.3) + o), 0.1 - v * 0.46, mix(1.0, -0.65, u) * (1 - 0.08 * v)]);
    }
  ribs(D, (u, v) =>
    front
      ? [-0.23 - v * 0.05, -v * 0.52, mix(0.62, -0.62, u) * (1 - 0.1 * v)]
      : [s * (0.17 + 0.3 * Math.sin(v * 1.3)), 0.1 - v * 0.46, mix(1.0, -0.65, u) * (1 - 0.08 * v)],
  );
  return {
    side: s,
    R,
    at: top,
    d,
    bay: front ? [0, -0.94, 2.45, 0.02, 1, 0.42] : [s * 0.33, -0.62, 0.75, 0.14],
    fold: front ? [-0.24, 0, 1, 0, -0.04, -0.62] : [s * 0.18, 0.1, -s, 0, 0.06, 0],
    strut: S1.geometry(),
    wheel: W1.geometry(),
    door: D.geometry(),
  };
}
/** Tail number for both sides, drawn once. */
function decal() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#f00';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 112px "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  g.fillText('6708', 256, 68, 480);
  return texture(c, { anisotropy: 8, flipY: true });
}

/** Everything that moves on one aircraft. */
export class Rig {
  a: any;
  moving: any;
  legs: any;
  canopy: any;
  glass: any;
  screen: any;
  on: any;
  /** One for each engine: nozzle, flame, and the opening the nozzle is drawn for. */
  jets: {
    at: Vec;
    nozzle: any;
    burn: THREE.Vector4;
    from: THREE.Vector3;
    jet: THREE.Vector3;
    model: THREE.Matrix4;
    fire: THREE.Mesh<any, THREE.RawShaderMaterial>;
    open?: number;
  }[];
  constructor(a) {
    this.a = a;
    const m = a.m;
    this.moving = m.moving.map((q) => Object.assign(a.part(q.geo), q, { geo: undefined }));
    this.legs = m.legs.map((l) => ({ ...l, strut: a.part(l.strut), door: a.part(l.door), wheel: a.part(l.wheel) }));
    this.canopy = a.part(m.canopy);
    const pane = (q) => {
      const p = a.part(q, {
        cast: false,
        blend: {
          transparent: true,
          forceSinglePass: false,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendEquation: THREE.AddEquation,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.ConstantAlphaFactor,
          blendAlpha: 0.62,
          blendSrcAlpha: THREE.ZeroFactor,
          blendDstAlpha: THREE.OneFactor,
        },
      });
      p.mesh.renderOrder = 8;
      return p;
    };
    this.glass = pane(m.glass);
    if (m.screen) this.screen = pane(m.screen);
    this.jets = m.burners.map((at: Vec) => {
      const u = {
          ...a.shared,
          uModel: { value: new THREE.Matrix4() },
          uBurn: { value: new THREE.Vector4() },
          uFrom: { value: V() },
          uJet: { value: V(m.jet ?? 1, 0.53, -0.86) },
        },
        fire = new THREE.Mesh(
          m.flame,
          material(S.flameVertex, S.flameFragment.replace('STEPS', m.lite ? '24' : '44'), u, {
            transparent: true,
            depthWrite: false,
            side: THREE.FrontSide,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneMinusSrcAlphaFactor,
            blendSrcAlpha: THREE.OneFactor,
            blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
          }),
        );
      fire.frustumCulled = false;
      fire.renderOrder = 12;
      a.t.scene.add(fire);
      return { at, nozzle: a.part(m.nozzle[0]), burn: u.uBurn.value, from: u.uFrom.value, jet: u.uJet.value, model: u.uModel.value, fire };
    });
  }
  show(on) {
    this.on = on;
    for (const j of this.jets) j.fire.visible = on && j.burn.x > 0.01;
  }
  pose(B: Shape, f: Flight) {
    const M = new THREE.Matrix4(),
      R = new THREE.Matrix4(),
      a = this.a,
      put = (p, m: THREE.Matrix4) => p.model.multiplyMatrices(B, m);
    for (const q of this.moving) {
      M.makeTranslation(q.hinge.x, q.hinge.y, q.hinge.z)
        .multiply(R.makeRotationAxis(q.axis, q.drive(f)))
        .multiply(R.makeTranslation(-q.hinge.x, -q.hinge.y, -q.hinge.z));
      put(q, M);
    }
    {
      const o = f.canopy ?? 0;
      const [hy, hz] = a.m.hood ?? [0.72, 2.75];
      M.makeTranslation(0, hy, hz)
        .multiply(R.makeRotationX(-o * 30 * DEG))
        .multiply(R.makeTranslation(0, -hy, -hz));
      put(this.canopy, M);
      put(this.glass, M);
      this.screen?.model.copy(B);
    }
    const g = f.gear ?? 1,
      up = 1 - g,
      e = up * up * (3 - 2 * up),
      spin = -(f.spin ?? 0);
    this.legs.forEach((L, i: number) => {
      const off = g < 0.03;
      for (const q of [L.strut, L.door, L.wheel]) {
        q.off = off;
        q.mesh.visible = a.visible && !off;
        if (q.cast) q.cast.visible = q.mesh.visible;
      }
      if (off) return;
      const press = f.press?.[i] ?? (f.onGround ? a.type.give : 0),
        s = L.side;
      M.makeTranslation(...(L.at as [any]));
      {
        const [hx, hy, way, dx, dy, dz] = L.fold,
          c = smooth(0.75, 0.97, up);
        put(
          L.door,
          M.clone()
            .multiply(R.makeTranslation(hx + dx * c, hy + dy * c, dz * c))
            .multiply(R.makeRotationZ(way * 1.57 * c))
            .multiply(R.makeTranslation(-hx, -hy, 0)),
        );
      }
      const w = (L.stow ??= stow(L)),
        k = 1 + (w.k - 1) * e;
      M.makeTranslation(L.at[0], L.at[1] + w.lift * e * e, L.at[2] - w.back * e).multiply(
        R.makeRotationFromQuaternion(w.q.clone().identity().slerp(w.q, e)),
      );
      if (!s) M.multiply(R.makeRotationY(-(f.steerAngle ?? 0) * g));
      M.multiply(R.makeTranslation(0, press * g, 0));
      {
        /* the braces fold against the leg */ const n = 1 - 0.9 * e * e;
        put(
          L.strut,
          M.clone()
            .multiply(w.line)
            .multiply(R.makeScale(k, n, n))
            .multiply(R.copy(w.line).transpose()),
        );
      }
      M.multiply(R.makeTranslation(L.d[0] * k, L.d[1] * k, L.d[2] * k)).multiply(R.makeRotationX(spin));
      put(L.wheel, M);
    });
    this.jets.forEach((J, k) => {
      const E = f.engines?.[k],
        ab = E?.ab ?? 0,
        n = E?.n1 ?? 0,
        open = ab > 0.02 ? 2 + ab * 2.4 : n < 0.1 ? 4 : clamp(4.2 - (n - 0.2) * 5.6, 0, 4),
        i = Math.round(clamp(open, 0, 4));
      if (i !== J.open) {
        J.open = i;
        const G = a.m.nozzle[i];
        J.nozzle.mesh.geometry = G;
        if (J.nozzle.cast) J.nozzle.cast.geometry = G;
      }
      M.makeTranslation(J.at[0], J.at[1], J.at[2]).premultiply(B as any);
      J.nozzle.model.copy(M);
      J.model.copy(M);
      const dry = clamp((n - 0.75) * 4, 0, 1) * 0.16 * (E?.run ? 1 : 0);
      J.burn.set(ab > 0.01 ? ab : dry, ab > 0.01 ? 0 : dry, (2.6 + ab * 5.2) * (a.m.fire ?? 1), (f.time ?? 0) % 100);
      J.from.copy(a.origin.value).negate().applyMatrix4(R.copy(M).invert()).divideScalar(J.jet.x);
      {
        const q = [0.37, 0.41, 0.45, 0.49, 0.53][J.open ?? 0];
        J.jet.y = q - 0.014;
        J.jet.z = -0.86 - (0.53 - q) * 0.25 + 0.01;
        const c = J.from;
        J.fire.material.side = Math.hypot(c.x, c.y) < 0.66 && c.z < J.jet.z && c.z > -J.burn.z ? THREE.BackSide : THREE.FrontSide;
      }
      J.fire.visible = a.visible && J.burn.x > 0.01;
    });
  }
  dispose() {
    for (const j of this.jets) {
      this.a.t.scene.remove(j.fire);
      j.fire.material.dispose();
    }
  }
}
/** The parts of the aircraft the pilot can see from the seat, in plain paint. eye: where the seat is. */
export function shell(B: Shape, eye: number[]) {
  const P = (p) => [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]],
    dark = '#5c6369',
    midt = '#747b81';
  B.look(dark, 0);
  sheet(B, 26, 20, (u, v) => P(ring(body, mix(8.42, 6.05, v), PI * u)));
  sheet(B, 22, 26, (u, v) => P(ring(body, mix(2.65, -4.4, v), PI * u)));
  for (const s of [1, -1]) {
    B.look(dark, 0);
    sheet(B, 10, 30, (u, v) => {
      const z = mix(5.5, -4.3, v),
        R = ring(body, z, (z > 2.6 ? 0.03 : 0.3) * PI),
        e = edge(-z)[1];
      return P([mix(R[0], e, u) * s, 0.02 + (R[1] - 0.02) * (1 - u) ** 2.3, z]);
    });
    B.look(midt, 0);
    for (const [x0, x1, u0, u1] of [
      [1.12, TIP, 0, 0.77],
      [1.12, 3.6, 0.775, 1],
      [3.62, TIP, 0.77, 1],
    ])
      sheet(B, 10, 6, (u, v) => {
        const x = mix(x0, x1, v),
          c = LE(x) - TE,
          q = u0 ? mix(u0, u1, u) : u * u * u1;
        return P([x * s, foil(q, 0.04) * c, LE(x) - q * c]);
      });
    B.look('#70777c', 0).tube(P([s * (TIP + 0.055), 0, -0.55]), P([s * (TIP + 0.055), 0, -2.62]), 0.052, 0.052, 10);
    sheet(B.look(midt, 0), 8, 5, (u, v) => {
      const x = mix(1.02, 2.79, v),
        a = mix(-3.72, -5.2, v),
        b = mix(-6.02, -5.7, v);
      return P([x * s, -0.03 - (x - 1.02) * 0.176 + 0.03 * Math.sin(PI * u), mix(a, b, u)]);
    });
    sheet(B.look(midt, 0), 10, 10, (u, v) => {
      const y = mix(0.72, 3.02, v),
        [, a, b] = fin(y),
        c = a - b,
        q = u * u;
      return P([s * foil(q, 0.05) * c, y, a - q * c]);
    });
  }
  for (const x of [-0.19, -0.065, 0.065, 0.19])
    B.look('#4a5054', 0).quad(P([x, 0.38, 6.55]), P([x, 0.38, 6.33]), P([x, 0.52, 6.32]), P([x, 0.51, 6.42]));
  B.look('#8d9194', 1).tube(P([0, -0.1, 8.42]), P([0, -0.095, 9.05]), 0.024, 0.01, 8);
}
