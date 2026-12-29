// Robinson R44 seen from outside: bubble cabin with real openings, tall mast fairing, two-blade teetering rotor, tail boom and skids.
// Built from published dimensions. Body frame: x left, y up, z nose, metres, origin under the mast.
import { DEG, clamp, mix, smooth, texture, white, Shape } from '../core/core';
import { LOOK, sheet, foil } from './airframe';
import { Rig, Skin, bladeOf, finOf, letters, paint, plan, side, smearOf, tailOf } from './rotorkit';
const PI = Math.PI,
  HALF = PI / 2;
export const HUB = [0, 2.03, 0],
  GROUND = -1.15;
/** Sections: distance forward, half width, bottom, top, height of the widest point, squareness. */
export const BODY = new Skin([
  [2.53, 0.02, -0.215, -0.185, -0.2, 1],
  [2.51, 0.13, -0.315, -0.045, -0.2, 0.98],
  [2.44, 0.255, -0.4, 0.115, -0.2, 0.95],
  [2.32, 0.365, -0.475, 0.265, -0.2, 0.92],
  [2.12, 0.47, -0.555, 0.425, -0.2, 0.88],
  [1.86, 0.555, -0.62, 0.575, -0.2, 0.84],
  [1.6, 0.605, -0.66, 0.68, -0.19, 0.8],
  [1.3, 0.632, -0.685, 0.742, -0.18, 0.77],
  [0.9, 0.64, -0.7, 0.765, -0.17, 0.75],
  [0.3, 0.64, -0.7, 0.76, -0.15, 0.75],
  [-0.3, 0.615, -0.69, 0.735, -0.13, 0.76],
  [-0.8, 0.545, -0.65, 0.69, -0.09, 0.8],
  [-1.2, 0.445, -0.56, 0.645, 0.0, 0.86],
  [-1.5, 0.335, -0.4, 0.6, 0.13, 0.92],
  [-1.7, 0.235, -0.09, 0.575, 0.31, 0.98],
  [-1.78, 0.19, 0.18, 0.565, 0.375, 1],
]);
const boom = (z: number) => {
  const t = clamp((-1.5 - z) / 4.4, 0, 1);
  return { y: 0.375 + 0.265 * t, r: 0.185 - 0.085 * t };
};
/** Where the glass begins, by angle round the section: 0 at the widest point, a quarter turn at the top. */
const edge = (a: number) => mix(1.7, 1.3, a / HALF),
  POST = 0.085;
/** Side windows, each as front and rear edge at the bottom and top, and heights. */
const FRONT = [
    [1.53, 1.3],
    [0.8, 0.74],
  ],
  REAR = [
    [0.66, 0.62],
    [0.17, 0.24],
  ],
  LOW = -0.03,
  HIGH = 0.565;

/** The skin of the cabin and engine bay at an offset, leaving the windows open. tone(part) sets the paint: 'skin', 'frame'. */
export function shell(B: Shape, off: number, tone: (s: number) => void, N: (n: number) => number) {
  for (const s of [1, -1]) {
    const P = (z: number, a: number) => {
        const p = BODY.point(z, a, off);
        return [p[0] * s, p[1], p[2]];
      },
      grid = (n: number, m: number, z0, z1, a0, a1) =>
        sheet(
          B,
          N(n),
          N(m),
          (u, v) => {
            const k = s > 0 ? u : 1 - u,
              at = (z: number) => mix(a0(z), a1(z), k);
            let z = mix(1.7, -1.78, v);
            for (let i = 0; i < 5; i++) {
              const a = at(z);
              z = mix(z0(a), z1(a), v);
            }
            return P(z, at(z));
          },
          side,
        ),
      c = (v: number) => () => v,
      lo = (z: number) => BODY.angle(z, LOW),
      hi = (z: number) => BODY.angle(z, HIGH);
    tone(s);
    sheet(
      B,
      N(22),
      N(60),
      (u, v) => {
        const k = s > 0 ? u : 1 - u,
          z = 2.53 - (2.53 + 1.78) * (v < 0.18 ? (1 - Math.cos((v / 0.18) * HALF)) * 0.17 : 0.17 + ((v - 0.18) / 0.82) * 0.83);
        return P(z, mix(-HALF, 0, k));
      },
      side,
    ); // below the waist
    const win = (q: number[][], i: number) => (a: number) => {
      let z = q[i][0];
      for (let n = 0; n < 4; n++) z = mix(q[i][0], q[i][1], clamp((BODY.point(z, a)[1] - LOW) / (HIGH - LOW), 0, 1));
      return z;
    };
    grid(6, 44, edge, c(-1.78), c(0), lo);
    grid(12, 44, edge, c(-1.78), hi, c(HALF)); // sill and roof
    grid(10, 4, edge, win(FRONT, 0), lo, hi);
    grid(10, 5, win(FRONT, 1), win(REAR, 0), lo, hi);
    grid(10, 30, win(REAR, 1), c(-1.78), lo, hi);
  }
}
/** Outline of a side window at a height above the skin. */
const glassy = (B: Shape, s: number, q: number[][], off: number, n: number) =>
  sheet(B, n, n, (u, v) => {
    const y = mix(LOW, HIGH, v),
      z = mix(mix(q[0][0], q[0][1], v), mix(q[1][0], q[1][1], v), s > 0 ? 1 - u : u);
    const p = BODY.point(z, BODY.angle(z, y), off);
    return [p[0] * s, p[1], z];
  });
export const windows = (B: Shape, off: number, n = 10) => {
  for (const s of [1, -1]) for (const q of [FRONT, REAR]) glassy(B, s, q, off, n);
};
/** The two halves of the bubble. */
export const bubble = (B: Shape, off: number, n = 26) => {
  for (const s of [1, -1])
    sheet(B, n, n, (u, v) => {
      const a = (s > 0 ? u : 1 - u) * HALF,
        z = mix(edge(a), 2.53, Math.sin(v * HALF));
      const p = BODY.point(z, a, off);
      return [p[0] * s, p[1], p[2]];
    });
};
/** Strips of frame: around the glass and down its middle. */
export function frames(B: Shape, off: number, c: string, kind = 0, w = 1) {
  for (const s of [1, -1]) {
    B.look(c, kind);
    sheet(B, 26, 2, (u, v) => {
      const a = u * HALF,
        p = BODY.point(edge(a) - 0.028 * w + v * 0.056 * w, a, off);
      return [p[0] * s, p[1], p[2]];
    }); // hoop between bubble and doors
    sheet(B, 30, 2, (u, v) => {
      const z = mix(1.72, 2.525, Math.sin(u * HALF)),
        p = BODY.point(z, mix(-0.035, 0.045, v) * w, off);
      return [p[0] * s, p[1], p[2]];
    }); // sill of the bubble
    for (const q of [FRONT, REAR]) {
      const at = (u: number, v: number, g: number) => {
        const y = mix(LOW, HIGH, v) + (v > 0.5 ? g : -g) * 0.028 * w,
          z = mix(mix(q[0][0], q[0][1], v), mix(q[1][0], q[1][1], v), u) + (u < 0.5 ? g : -g) * 0.028 * w,
          p = BODY.point(z, BODY.angle(z, y), off);
        return [p[0] * s, p[1], p[2]];
      };
      for (const [a, b] of [
        [
          [0, 0],
          [1, 0],
        ],
        [
          [1, 0],
          [1, 1],
        ],
        [
          [1, 1],
          [0, 1],
        ],
        [
          [0, 1],
          [0, 0],
        ],
      ])
        sheet(B, 12, 1, (u, v) => {
          const e = 1e-4 + u * (1 - 2e-4),
            x = mix(a[0], b[0], e),
            y = mix(a[1], b[1], e),
            C = v * 1.0,
            p0 = at(x, y, 0),
            k = [a[0] === b[0] ? 0 : 1, a[1] === b[1] ? 0 : 1];
          void k;
          const o = at(x < 0.5 && a[0] === b[0] ? 0 : x > 0.5 && a[0] === b[0] ? 1 : x, y, C);
          return C ? o : p0;
        });
    }
  }
  B.look(c, kind);
  sheet(B, 2, 34, (u, v) => {
    const z = mix(1.29, 2.532, Math.sin(v * HALF)),
      t = BODY.at(-z),
      x = (u - 0.5) * 0.042 * w;
    return [x, t[3] + off * (1 - v * 0.6), z + off * v];
  });
}

/** The four seats with their belts. */
function seats(B: Shape) {
  // four seats, cushions on boxes, with folded belts
  for (const z of [0.86, -0.12])
    for (const x of [0.29, -0.29]) {
      const f = z > 0;
      B.look('#3a3d40', 3).box(0.5, 0.24, 0.5, x, -0.56, z - 0.02);
      B.look('#54504a', 3).box(0.48, 0.1, 0.48, x, -0.32, z, 0.94);
      B.push(x, -0.24, z - 0.24, 0, -0.16)
        .box(0.47, f ? 0.56 : 0.62, 0.09, 0, 0, 0, 0.88)
        .pop();
      if (f)
        B.push(x, 0.34, z - 0.35, 0, -0.1)
          .box(0.24, 0.16, 0.06, 0, 0, 0, 0.88)
          .pop();
      B.look('#1c1e20', 3).quad(
        [x - 0.1, 0.28, z - 0.26],
        [x - 0.06, 0.28, z - 0.26],
        [x + 0.14, -0.2, z - 0.12],
        [x + 0.1, -0.2, z - 0.12],
      );
    }
}
/** The Robinson R44. `lite` gives the simpler shape used far away. */
export function r44(type, lite) {
  const B = new Shape(),
    N = (n: number) => (lite ? Math.max(3, Math.round(n * 0.5)) : n),
    glass = lite ? null : new Shape(),
    pane = lite ? B : glass,
    dark = '#1b1e20';
  shell(B, 0, (s) => paint(B, s), N);
  if (!lite) {
    shell(
      B,
      -0.016,
      () => B.look('#4a4d4f', 3),
      (n) => Math.max(3, Math.round(n * 0.5)),
    );
  }
  frames(B, 0.003, dark);
  if (!lite) frames(B, -0.02, dark, 0, 0.8);
  pane.look(lite ? '#0d1316' : '#0c1214', LOOK.pane);
  bubble(pane, lite ? 0.001 : 0, lite ? 12 : 30);
  windows(pane, 0.0, lite ? 4 : 12);
  if (!lite) {
    // inside: floor, seats, instrument post and T-bar
    B.look('#2b2e30', 3)
      .quad([0.56, -0.555, 1.9], [-0.56, -0.555, 1.9], [-0.56, -0.555, -0.45], [0.56, -0.555, -0.45])
      .quad([-0.55, -0.55, -0.46], [0.55, -0.55, -0.46], [0.52, 0.26, -0.5], [-0.52, 0.26, -0.5])
      .quad([-0.52, 0.26, -0.5], [0.52, 0.26, -0.5], [0.26, 0.63, -0.52], [-0.26, 0.63, -0.52]);
    seats(B);
    B.look('#17191b', 0)
      .push(0, -0.56, 1.72, 0, -0.22)
      .box(0.24, 0.42, 0.36, 0, 0, 0, 0.92)
      .pop()
      .push(0, -0.13, 1.8, 0, -0.12)
      .box(0.46, 0.27, 0.12, 0, 0, 0, 1.0)
      .pop();
    B.look('#e4e2d8', 4);
    for (const [x, y] of [
      [-0.15, 0.06],
      [-0.05, 0.06],
      [0.05, 0.06],
      [0.15, 0.06],
      [-0.1, -0.04],
      [0, -0.04],
      [0.1, -0.04],
    ])
      B.tube([x, y, 1.727], [x, y, 1.723], 0.04, 0.04, 16)
        .look('#101214', 3)
        .tube([x, y, 1.7235], [x, y, 1.7215], 0.037, 0.037, 16)
        .look('#e4e2d8', 4);
    B.look('#1d2022', 0)
      .tube([0, -0.55, 1.16], [0, -0.02, 1.28], 0.018, 0.018, 10)
      .tube([0.36, -0.04, 1.25], [-0.36, 0.02, 1.25], 0.015, 0.015, 10);
    for (const s of [1, -1]) B.look('#121415', 3).tube([s * 0.36, -0.03, 1.25], [s * 0.36, -0.17, 1.22], 0.018, 0.016, 10);
  }
  // rear of the engine bay: louvred cowl under the boom, exhaust, oil cooler intake
  paint(B, 1);
  sheet(
    B,
    N(20),
    2,
    (u, v) => {
      const p = BODY.point(-1.78, u * PI * 2);
      return [p[0] * v, mix(0.375, p[1], v), -1.78 - 0.02 * (1 - v)];
    },
    side,
  );
  B.look('#101213', 3);
  for (const s of [1, -1])
    for (let i = 0; i < 6; i++) {
      const y = -0.02 + i * 0.045,
        n = 5;
      for (let j = 0; j < n; j++) {
        const z0 = mix(-1.36 - i * 0.012, -1.66, j / n),
          z1 = mix(-1.36 - i * 0.012, -1.66, (j + 1) / n),
          q = (z: number, Y: number) => {
            const p = BODY.point(z, BODY.angle(z, Y), 0.004);
            return [p[0] * s, p[1], z];
          };
        s > 0
          ? B.quad(q(z1, y), q(z0, y), q(z0, y + 0.024), q(z1, y + 0.024))
          : B.quad(q(z0, y), q(z1, y), q(z1, y + 0.024), q(z0, y + 0.024));
      }
    }
  B.look('#5d564e', 13)
    .tube([-0.12, -0.55, -0.95], [-0.16, -0.74, -1.12], 0.045, 0.043, 16, false)
    .look('#0d0e0e', 3)
    .tube([-0.155, -0.72, -1.105], [-0.158, -0.735, -1.115], 0.04, 0.04, 14);
  // tail boom and its rings
  for (const s of [1, -1]) {
    paint(B, s, 0.3);
    sheet(
      B,
      N(14),
      N(36),
      (u, v) => {
        const z = mix(-1.52, -5.88, v),
          q = boom(z),
          a = (u - 0.5) * PI + (s > 0 ? 0 : PI);
        return [Math.cos(a) * q.r, q.y + Math.sin(a) * q.r * 1.06, z];
      },
      side,
    );
  }
  {
    const q = boom(-5.88);
    sheet(
      B,
      N(18),
      2,
      (u, v) => {
        const a = -u * PI * 2;
        return [Math.cos(a) * q.r * v, q.y + Math.sin(a) * q.r * v, -5.88 - 0.05 * (1 - v * v)];
      },
      side,
    );
  }
  // mast fairing: a tall fin-like shroud, open at the top with the rotor shaft in it
  {
    const S = (v: number) => {
      const y = mix(0.66, 1.76, v);
      return { y, a: mix(0.36, 0.16, v), b: mix(-0.46, -0.31, v), w: mix(0.17, 0.095, v) + 0.1 * (1 - smooth(0, 0.1, v)) };
    };
    for (const s of [1, -1]) {
      paint(B, s, 0.7);
      sheet(
        B,
        N(20),
        N(20),
        (u, v) => {
          const q = S(v),
            k = s > 0 ? u : 1 - u,
            m = Math.cos(k * PI);
          return [s * q.w * Math.sin(k * PI) ** 0.62, q.y, mix(q.b, q.a, 0.5 + 0.5 * m)];
        },
        side,
      );
    }
    B.look('#17191a', 3);
    sheet(B, N(16), 2, (u, v) => {
      const q = S(1),
        a = u * PI * 2;
      return [Math.sin(a) * q.w * 0.95 * v, 1.755, (q.a + q.b) / 2 + ((Math.cos(a) * (q.a - q.b)) / 2) * 0.95 * v];
    });
    B.look('#6b7174', 0)
      .tube([0, 1.6, 0], [0, 1.84, 0], 0.075, 0.07, 18)
      .look('#4a5053', 0)
      .tube([0, 1.79, 0], [0, 1.835, 0], 0.145, 0.145, 24);
  }
  // fins, stabiliser on the right, tail skid
  const faces = (tone: number) => (f: number) => paint(B, f, tone);
  finOf(
    B,
    [
      [0.6, -5.8, -6.28],
      [1.3, -5.98, -6.34],
      [1.74, -6.12, -6.38],
    ],
    0.09,
    (d, o, z) => [o, d, z],
    faces(0.5),
    side,
    N,
  );
  finOf(
    B,
    [
      [-0.02, -6.08, -6.32],
      [0.35, -5.93, -6.29],
      [0.66, -5.82, -6.28],
    ],
    0.09,
    (d, o, z) => [o, d, z],
    faces(0.5),
    side,
    N,
  );
  finOf(
    B,
    [
      [0, -5.9, -6.27],
      [0.98, -5.96, -6.24],
    ],
    0.1,
    (d, o, z) => [-d, 0.655 + o, z],
    (f) => paint(B, 1, f > 0 ? 0.5 : 0.6, 1),
    plan,
    N,
  );
  B.look('#2b2f31', 0).tube([0, 0.02, -6.22], [0, -0.13, -6.4], 0.016, 0.014, 8).tube([0, -0.13, -6.4], [0, -0.14, -6.47], 0.016, 0.012, 8);
  // gearbox and the output shaft of the tail rotor, on the left
  B.look('#9aa0a2', 0)
    .tube([0, 0.655, -5.93], [0.12, 0.655, -5.93], 0.055, 0.045, 14)
    .tube([0.12, 0.655, -5.93], [0.21, 0.655, -5.93], 0.03, 0.026, 12)
    .look('#c7cccd', 13)
    .tube([0.05, 0.655, -5.85], [0.05, 0.655, -5.99], 0.035, 0.035, 12);
  // striped guard under the tail rotor
  {
    const G = [
        [-4.75, 0.42],
        [-4.95, 0.17],
        [-5.25, 0.045],
        [-5.7, 0.02],
        [-6.35, 0.005],
        [-6.62, 0.0],
      ],
      pts = [];
    for (let i = 0; i < G.length - 1; i++)
      for (let j = 0; j < 4; j++)
        pts.push([
          0.03 + 0.05 * smooth(-4.7, -5.2, mix(G[i][0], G[i + 1][0], j / 4)),
          mix(G[i][1], G[i + 1][1], j / 4),
          mix(G[i][0], G[i + 1][0], j / 4),
        ]);
    pts.push([0.08, 0, -6.62]);
    pts.forEach((p, i) => {
      if (i) B.look(i % 2 ? '#c5251d' : '#f0efe9', 0).tube(pts[i - 1], p, 0.013, 0.013, 8);
    });
  }
  // skids with streamlined legs
  for (const s of [1, -1]) {
    const x = s * 1.085,
      y = GROUND + 0.032;
    B.look('#202325', 0).tube([x, y, -0.95], [x, y, 1.45], 0.032, 0.032, 14);
    for (const [a, b] of [
      [
        [1.45, y],
        [1.7, y + 0.035],
      ],
      [
        [1.7, y + 0.035],
        [1.88, y + 0.115],
      ],
      [
        [1.88, y + 0.115],
        [1.96, y + 0.19],
      ],
    ])
      B.tube([x, a[1], a[0]], [x, b[1], b[0]], 0.032, 0.03, 14);
    for (const z of [0.92, -0.62]) {
      paint(B, s, 0.9);
      sheet(
        B,
        N(18),
        5,
        (u, v) => {
          const a = u * PI * 2,
            t = v;
          return [
            s * mix(0.36, 1.075, t) + Math.cos(a) * 0.016,
            mix(-0.62, y + 0.02, t) + Math.cos(a) * 0.026,
            z + Math.sin(a) * mix(0.075, 0.055, t) + (Math.sin(a) < 0 ? Math.sin(a) * 0.035 : 0),
          ];
        },
        side,
      );
      B.look('#202325', 0).tube([x, y + 0.03, z + 0.08], [x, y + 0.03, z - 0.08], 0.042, 0.042, 12);
    }
    B.look('#7e8588', 13).box(0.05, 0.006, 0.55, x, y - 0.036, 0.0);
    B.look('#4b5053', 0)
      .tube([s * 0.52, -0.6, 1.05], [s * 0.8, -0.6, 1.05], 0.014, 0.014, 8)
      .box(0.14, 0.012, 0.09, s * 0.8, -0.606, 1.05);
    B.look('#d9dcdc', 13);
    for (const [z, y0] of [
      [0.83, 0.0],
      [0.16, 0.0],
    ]) {
      const p = BODY.wide(z, -0.12);
      B.push(s * (p + 0.008), -0.12 + y0, z)
        .box(0.012, 0.022, 0.11)
        .pop();
    } // door handles
    B.look('#23272a', 0);
    for (const y0 of [0.36, -0.28])
      for (const z of [1.42, 0.62]) {
        const Z = z + (y0 > 0 ? -0.14 : 0.12) * (z > 1 ? 1 : 0),
          p = BODY.wide(Z, y0);
        B.push(s * (p + 0.004), y0, Z)
          .box(0.014, 0.05, 0.028)
          .pop();
      }
    B.look(s > 0 ? '#b3261e' : '#1f8a4c', 11)
      .push(s * (BODY.wide(1.95, -0.33) + 0.005), -0.33, 1.95)
      .lathe(
        [
          [0.05, 0.008],
          [0.02, 0.026],
          [-0.03, 0.026],
          [-0.05, 0.008],
        ],
        12,
      )
      .pop();
  }
  // landing lights in the nose, pitot, aerials, beacon, cooling fan scroll
  for (const s of [1, -1]) {
    B.look('#1b1e20', 0)
      .push(s * 0.085, -0.335, 2.455, 0, 0.35)
      .tube([0, 0, -0.03], [0, 0, 0.028], 0.062, 0.062, 22)
      .look('#f4f0e2', 4)
      .tube([0, 0, 0.028], [0, 0, 0.032], 0.052, 0.052, 22)
      .pop();
  }
  B.look('#c9cdcf', 13).tube([0, 1.18, 0.3], [0, 1.18, 0.56], 0.011, 0.008, 8);
  B.look('#eceded', 0);
  for (const [z, h] of [
    [-2.25, 0.36],
    [-3.45, 0.34],
  ]) {
    const q = boom(z);
    B.tube([0, q.y + q.r, z], [0, q.y + q.r + h, z - 0.24], 0.012, 0.005, 8).tube(
      [0, q.y + q.r - 0.01, z],
      [0, q.y + q.r + 0.025, z],
      0.035,
      0.028,
      12,
    );
  }
  {
    const q = boom(-4.62);
    B.look('#2b2f31', 0)
      .tube([0, q.y + q.r - 0.01, -4.62], [0, q.y + q.r + 0.02, -4.62], 0.045, 0.045, 16)
      .look('#c5251d', 11)
      .push(0, q.y + q.r + 0.02, -4.62, 0, -HALF)
      .lathe(
        [
          [0.085, 0.006],
          [0.07, 0.028],
          [0, 0.036],
        ],
        14,
      )
      .pop();
  }
  B.look('#26292b', 0)
    .quad([0.006, -0.7, 0.35], [0.006, -0.7, 0.12], [0.004, -0.86, 0.02], [0.004, -0.86, 0.1])
    .quad([-0.006, -0.7, 0.12], [-0.006, -0.7, 0.35], [-0.004, -0.86, 0.1], [-0.004, -0.86, 0.02]);
  const blade = bladeOf(
    { r0: 0.18, r1: 4.93, c: 0.262, twist: 6, root: 0.62, tone: '#3a3e41', tip: [4.8, '#c9a227'], edge: 0.09 },
    N,
  ).geometry();
  return {
    geo: B.geometry(),
    skin: white,
    half: 1.1,
    lite,
    sheet: [2.6, -6.4],
    style: 12,
    decal: texture(letters('TW-44', 'R44'), { anisotropy: 8, flipY: true }),
    glass: glass?.geometry(),
    rotors: [
      {
        at: HUB,
        tilt: 2,
        n: 2,
        hinge: 0.1,
        r: 5.03,
        blade,
        hub: hub().geometry(),
        smear: smearOf(2, 0.42, 5.03, 0.5, true, { tone: '#33373a', tip: '#a5862a' }).geometry(),
        teeter: true,
      },
    ],
    tail: {
      at: [0.225, 0.655, -5.93],
      geo: tailGeo(N).geometry(),
      smear: smearOf(2, 0.1, 0.735, 1.3, false, {
        bands: [
          [0.4, '#26292b'],
          [0.48, '#e8e8e4'],
          [0.56, '#26292b'],
          [0.64, '#e8e8e4'],
          [0.735, '#26292b'],
        ],
      }).geometry(),
      ratio: 5.9,
    },
    rig: (a) => new Rig(a),
    lamps: LAMPS,
  };
}
const LAMPS = [
  [0.6, -0.33, 1.95, 0.5, 1, 0.05, 0.03, 0],
  [-0.6, -0.33, 1.95, 0.5, 0.05, 1, 0.3, 0],
  [0, 0.66, -6.42, 0.45, 0.8, 0.77, 0.72, 0],
  [0, 0.86, -4.62, 1.5, 1, 0.05, 0.03, 2],
  [0, 0.86, -4.62, 1.5, 1, 0.05, 0.03, 1],
  [0.085, -0.35, 2.52, 1.8, 1, 0.96, 0.88, 3],
  [-0.085, -0.35, 2.52, 1.8, 1, 0.96, 0.88, 3],
];
/** Teetering hub: a slab with three bolts, two spindles, pitch links and the swashplate below. */
export function hub() {
  const B = new Shape(),
    C = '#5b6164';
  B.look('#7e8588', 13).tube([0, -0.24, 0], [0, 0.03, 0], 0.05, 0.05, 16);
  for (const s of [1, -1]) {
    B.look(C, 0)
      .push(0, 0, s * 0.052)
      .box(0.3, 0.1, 0.022, 0, -0.05, 0)
      .box(0.15, 0.08, 0.022, 0, 0.045, 0, 0.8)
      .pop();
    B.look('#9aa0a3', 13).tube([0, 0.075, s * 0.03], [0, 0.075, s * 0.1], 0.028, 0.024, 14);
    for (const q of [1, -1]) B.tube([q * 0.1, 0.005, s * 0.03], [q * 0.1, 0.005, s * 0.095], 0.026, 0.022, 14);
  }
  B.look(C, 0).tube([0, -0.17, 0], [0, -0.12, 0], 0.12, 0.13, 24).look('#1b1d1f', 3).tube([0, -0.215, 0], [0, -0.17, 0], 0.105, 0.115, 22);
  for (const s of [1, -1]) {
    B.push(0, 0, 0, s > 0 ? 0 : PI);
    B.look('#4a5053', 0)
      .tube([0.12, 0, 0], [0.2, 0, 0], 0.052, 0.082, 20)
      .look('#1f2224', 3)
      .tube([0.2, 0, 0], [0.225, 0, 0], 0.088, 0.088, 22)
      .look(C, 0)
      .tube([0.225, 0, 0], [0.34, -0.002, 0], 0.08, 0.066, 20)
      .look('#8a9093', 13)
      .tube([0.17, -0.13, -0.15], [0.2, 0.03, -0.12], 0.012, 0.012, 8)
      .look(C, 0)
      .tube([0.2, 0.03, -0.12], [0.23, 0.01, -0.05], 0.018, 0.022, 8)
      .tube([0.09, -0.145, -0.08], [0.17, -0.13, -0.15], 0.02, 0.016, 8);
    B.pop();
  }
  return B;
}
/** The two-blade tail rotor. */
function tailGeo(N) {
  const B = new Shape().append(
    tailOf(
      [0, PI],
      0.735,
      0.13,
      0.2,
      [
        [0.4, '#26292b'],
        [0.48, '#e8e8e4'],
        [0.56, '#26292b'],
        [0.64, '#e8e8e4'],
        [0.735, '#26292b'],
      ],
      N,
    ),
  );
  B.look('#8f9699', 0).tube([-0.04, 0, 0], [0.045, 0, 0], 0.035, 0.032, 14);
  for (const s of [1, -1])
    B.look('#a3a9ab', 0)
      .box(0.045, 0.19, 0.055, 0, s > 0 ? 0.02 : -0.21, 0, 1)
      .look('#26292b', 0);
  return B;
}
void foil;
void DEG;
