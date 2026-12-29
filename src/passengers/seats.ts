// Soft furnishings of the passenger cabin: cushions, economy seats in banks, curtains and the people a few rows ahead.
// Frame of a seat: x left, y up from the floor, z forward, metres.
import { Shape, V, random } from '../core/core';
import { round } from '../cockpit/cabin';

/** How one airline type furnishes its seats. back: hard shell behind the cushion; tv: screens in the seatbacks. */
export interface SeatStyle {
  cloth: string[];
  kind: number;
  head: string;
  back: string;
  tray: string;
  arm: string;
  card: string;
  tv: boolean;
  /** Washable cover pulled over the top of the backrest. */ cover?: boolean;
}
const DEG90 = Math.PI / 2;

/** Upholstered slab: rounded outline in x and y, rolled edges, crowned faces, bent along its height. It stands on y = 0, centred on x and z. */
export function pad(
  B: Shape,
  w: number,
  h: number,
  d: number,
  {
    R = 0.05,
    foot = R,
    e = d * 0.45,
    crown = 0,
    bend = null,
    taper = 1,
    seg = 4,
    roll = 3,
  }: {
    R?: number;
    foot?: number;
    e?: number;
    crown?: number;
    bend?: ((y: number) => number) | null;
    taper?: number;
    seg?: number;
    roll?: number;
  } = {},
) {
  R = Math.min(R, w / 2 - 1e-4, h / 2 - 1e-4);
  foot = Math.min(foot, w / 2 - 1e-4, h / 2 - 1e-4);
  e = Math.min(e, d / 2, Math.max(0.002, Math.min(R, foot)) * 0.98 + 0.002);
  const O: number[][] = [],
    corner = (cx: number, cy: number, r: number, a0: number) => {
      for (let i = 0; i <= seg; i++) {
        const a = a0 + (i / seg) * DEG90;
        O.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]);
      }
    },
    side = (x: number, y0: number, y1: number, n: number) => {
      const m = seg > 2 ? 4 : 1;
      for (let i = 1; i < m; i++) O.push([x, y0 + ((y1 - y0) * i) / m, n, 0]);
    };
  corner(w / 2 - R, h - R, R, 0);
  corner(-w / 2 + R, h - R, R, DEG90);
  side(-w / 2, h - R, foot, -1);
  corner(-w / 2 + foot, foot, foot, Math.PI);
  corner(w / 2 - foot, foot, foot, Math.PI * 1.5);
  side(w / 2, foot, h - R, 1);
  const n = O.length,
    rings: number[][][] = [],
    put = (x: number, y: number, z: number) => [x * (1 - ((1 - taper) * y) / h), y, z + (bend ? bend(y / h) : 0)];
  const inner = (k: number, s: number) =>
    O.map(([x, y, nx, ny]) => put((x - nx * e) * k, h / 2 + (y - ny * e - h / 2) * k, s * (d / 2 + crown * (1 - k * k))));
  const K = seg > 2 ? [0.82, 0.55, 0.28, 0] : [0.5, 0];
  for (const k of [...K].reverse()) rings.push(inner(k, -1));
  for (let i = 0; i <= roll * 2 + 1; i++) {
    const a = i <= roll ? -DEG90 + (i / roll) * DEG90 : ((i - roll - 1) / roll) * DEG90;
    rings.push(
      O.map(([x, y, nx, ny]) =>
        put(x - nx * e * (1 - Math.cos(a)), y - ny * e * (1 - Math.cos(a)), (i <= roll ? -1 : 1) * (d / 2 - e) + e * Math.sin(a)),
      ),
    );
  }
  for (const k of K) rings.push(inner(k, 1));
  const m = rings.length,
    N = rings.map((r, j) =>
      r.map((p, i) => {
        const a = rings[Math.max(0, j - 1)][i],
          b = rings[Math.min(m - 1, j + 1)][i],
          c = r[(i + n - 1) % n],
          q = r[(i + 1) % n];
        let u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          v = [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
        let x = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]],
          l = Math.hypot(...x);
        if (l < 1e-9 || j === 0 || j === m - 1) {
          x = [0, 0, j * 2 < m ? -1 : 1];
          l = 1;
        }
        const f = j < K.length ? -1 : j >= m - K.length ? 1 : 0;
        if (f) {
          const g = p[1] / h,
            t = bend ? (bend(Math.min(1, g + 0.02)) - bend(Math.max(0, g - 0.02))) / (h * 0.04) : 0;
          x = [(8 * crown * p[0]) / (w * w), (8 * crown * (p[1] - h / 2)) / (h * h) - t * f, f];
          l = Math.hypot(...x);
        }
        return [x[0] / l, x[1] / l, x[2] / l];
      }),
    );
  for (let j = 0; j < m - 1; j++)
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      for (const [a, b] of [
        [j, i],
        [j, k],
        [j + 1, k],
        [j, i],
        [j + 1, k],
        [j + 1, i],
      ]) {
        const p = rings[a][b],
          q = N[a][b];
        B.v(p[0], p[1], p[2], q[0], q[1], q[2], p[0], p[1]);
      }
    }
  return B;
}
export const LEAN = -0.115,
  BACK = [0.42, 0.0],
  SCREEN = [0.455, -0.0935]; // tilt of the backrest, its foot (y, z), and where the screen sits on it
const curve = (t: number) => 0.022 * Math.sin(Math.min(1, t / 0.62) * Math.PI) + (0.028 * Math.max(0, t - 0.62)) / 0.38;

/** One seat. fine: full detail, for the rows close by; mine: the seat beside or under the viewer, with its belt. */
export function seat(B: Shape, S: SeatStyle, cloth: string, { fine = true, mine = false }: { fine?: boolean; mine?: boolean } = {}) {
  const seg = fine ? 8 : 3,
    roll = fine ? 3 : 1;
  // cushion on its pan
  B.push(0, 0.385, 0.49, 0, -DEG90 + 0.05);
  pad(B.look(cloth, S.kind), 0.45, 0.47, 0.125, { R: 0.05, crown: 0.012, seg, roll });
  B.pop();
  if (fine) {
    round(B.look('#2a2d30', 0), 0.43, 0.05, 0.42, 0, 0.29, 0.25, 0.015, 1);
    round(B.look('#a33a22', 0), 0.2, 0.05, 0.16, 0, 0.235, 0.2, 0.012, 1);
  }
  B.push(0, BACK[0], BACK[1], 0, LEAN);
  pad(B.look(cloth, S.kind), 0.452, 0.735, 0.105, { R: 0.105, foot: 0.03, crown: 0.012, bend: curve, taper: 0.965, seg, roll });
  if (fine) {
    // the panel between the stitched seams, the wings of the headrest and its washable cover
    pad(B, 0.29, 0.44, 0.05, { R: 0.03, crown: 0.012, bend: (t) => curve(t * 0.6 + 0.06) + 0.036, seg: 4, roll: 2 });
    B.push(0, 0.52, 0.066);
    pad(B, 0.37, 0.195, 0.06, { R: 0.045, crown: 0.01, bend: () => 0.012, seg: 4, roll: 3 });
    for (const s of [1, -1]) {
      B.push(s * 0.172, 0, 0.012, -s * 0.4);
      pad(B, 0.075, 0.19, 0.055, { R: 0.03, seg: 3, roll: 2 });
      B.pop();
    }
    pad(B.look(S.head, 4), 0.275, 0.165, 0.064, { R: 0.022, crown: 0.0125, bend: () => 0.0145, seg: 4, roll: 2 });
    B.pop();
  } else {
    B.push(0, 0.53, 0.07);
    pad(B.look(S.head, 4), 0.31, 0.18, 0.06, { R: 0.04, seg: 2, roll: 1 });
    B.pop();
  }
  if (fine) {
    B.look('#20242a', 0);
    for (const k of [1, -1]) {
      let q = null;
      for (let i = 0; i <= 10; i++) {
        const t = (i / 10) * 0.6 + 0.04,
          p = [k * 0.1545, t * 0.735, 0.0535 + curve(t) + 0.004];
        if (q) B.tube(q, p, 0.0016, 0.0016, 5, false);
        q = p;
      }
    }
  }
  // hard back
  pad(B.look(S.back, 0), 0.428, 0.69, 0.05, {
    R: 0.095,
    foot: 0.02,
    crown: 0.004,
    bend: (t) => curve(t) * 0.35 - 0.052,
    taper: 0.965,
    seg,
    roll,
  });
  if (S.tv) {
    B.push(0, SCREEN[0] - 0.102, -0.079);
    pad(B.look('#14171a', 0), 0.284, 0.21, 0.024, { R: 0.016, e: 0.007, seg: fine ? 4 : 2, roll: fine ? 2 : 1 });
    B.pop();
    if (fine) {
      for (let i = 0; i < 4; i++) round(B.look('#3b4146', 0), 0.012, 0.006, 0.004, -0.03 + i * 0.02, SCREEN[0] - 0.092, -0.092, 0.002, 1);
      round(B.look('#0b0c0d', 0), 0.02, 0.009, 0.003, 0.115, SCREEN[0] - 0.094, -0.0915, 0.001, 1);
    }
  } else {
    round(B.look('#1d2023', 9), 0.33, 0.17, 0.02, 0, 0.43, -0.08, 0.008, 1); // the literature pocket; covers of the near rows are printed labels
    round(B.look(S.tray, 0), 0.35, 0.022, 0.03, 0, 0.425, -0.086, 0.01, fine ? 2 : 1);
    if (!fine) B.look('#54707f', 0).quad([0.14, 0.445, -0.0965], [-0.05, 0.445, -0.0965], [-0.05, 0.64, -0.0935], [0.14, 0.64, -0.0935]);
    if (!fine) B.look('#dfe3e4', 0).quad([0.03, 0.445, -0.0955], [-0.135, 0.445, -0.0955], [-0.145, 0.6, -0.093], [0.02, 0.605, -0.093]);
  }
  if (S.cover) {
    B.push(0, 0.565, 0.004);
    pad(B.look(S.head, 4), 0.3, 0.155, 0.142, {
      R: 0.03,
      foot: 0.006,
      e: 0.03,
      crown: 0.002,
      bend: (t) => 0.02 + t * 0.006,
      seg: fine ? 5 : 2,
      roll: fine ? 3 : 1,
    });
    B.pop();
  }
  if (fine) {
    round(B.look('#3a3f44', 0), 0.016, 0.03, 0.014, -0.165, 0.55, -0.083, 0.005, 2);
  }
  // table with its catch, the slot for the safety card, the net below
  B.push(0, 0.115, -0.083);
  pad(B.look(S.tray, 0), 0.372, 0.215, 0.018, { R: 0.022, e: 0.006, seg: fine ? 4 : 2, roll: fine ? 2 : 1 });
  B.pop();
  round(B.look('#3a3f44', 0), 0.052, 0.018, 0.012, 0, 0.322, -0.092, 0.005, fine ? 2 : 1);
  if (fine) {
    B.look('#25282b', 0).box(0.3, 0.002, 0.004, 0, 0.145, -0.0935);
    round(B.look('#262a2d', 9), 0.36, 0.19, 0.026, 0, -0.09, -0.08, 0.01, 2);
    round(B.look(S.tray, 0), 0.365, 0.014, 0.03, 0, 0.09, -0.083, 0.006, 1);
    B.look('#eceae3', 0).quad([0.02, 0.05, -0.0865], [-0.14, 0.05, -0.0865], [-0.14, 0.103, -0.0885], [0.02, 0.103, -0.0885]);
  }
  B.pop();
  if (mine) {
    B.look('#23272b', 9);
    for (const s of [1, -1]) {
      B.quad([s * 0.215, 0.46, 0.07], [s * 0.215, 0.452, 0.115], [s * 0.03, 0.468, 0.25], [s * 0.03, 0.468, 0.205]);
    }
    round(B.look('#b9bec1', 1), 0.062, 0.014, 0.05, 0.0, 0.462, 0.228, 0.005, 2);
    round(B.look('#8d9396', 1), 0.04, 0.005, 0.034, 0.004, 0.475, 0.228, 0.002, 1);
  }
}
/** Armrest over the gap between two seats; the one at the aisle stands on a closed side panel. */
function armrest(B: Shape, S: SeatStyle, x: number, end: number, fine: boolean) {
  B.push(x, 0.665, 0.035, 0, DEG90 - 0.02);
  pad(B.look(S.arm, 4), 0.052, 0.36, 0.032, { R: 0.018, e: 0.012, seg: fine ? 4 : 2, roll: fine ? 3 : 1 });
  B.pop();
  if (end) {
    B.push(x + end * 0.004, 0.33, 0.2, DEG90);
    pad(B.look(S.back, 0), 0.33, 0.315, 0.034, { R: 0.05, foot: 0.09, e: 0.012, seg: fine ? 4 : 2, roll: fine ? 2 : 1 });
    B.pop();
    if (fine) {
      B.push(x + end * 0.023, 0.36, 0.2, DEG90);
      pad(B.look(S.tray, 0), 0.25, 0.2, 0.004, { R: 0.03, e: 0.002, seg: 4, roll: 1 });
      B.pop();
    }
  } else if (fine) round(B.look(S.back, 0), 0.026, 0.2, 0.07, x, 0.45, 0.06, 0.01, 1);
  if (fine) round(B.look('#17191b', 0), 0.03, 0.004, 0.05, x, 0.683, 0.33, 0.0015, 1);
}
/** Seats side by side with their arms, spars and legs. The aisle ends carry the side panels. */
export function bank(
  S: SeatStyle,
  n: number,
  step: number,
  { fine, mine = false, ends = [1, 1], shift = 0 }: { fine: boolean; mine?: boolean; ends?: number[]; shift?: number },
) {
  const B = new Shape();
  for (let i = 0; i < n; i++) {
    B.push(-i * step, 0, 0);
    seat(B, S, S.cloth[(i + shift) % S.cloth.length], { fine, mine });
    B.pop();
  }
  for (let i = 0; i <= n; i++) armrest(B, S, (0.5 - i) * step, i === 0 && ends[0] ? 1 : i === n && ends[1] ? -1 : 0, fine);
  const w = n * step,
    c = ((1 - n) * step) / 2;
  B.look('#8c9296', 1);
  for (const z of [0.1, 0.36]) B.tube([c + w / 2 - 0.03, 0.27, z], [c - w / 2 + 0.03, 0.27, z], 0.021, 0.021, fine ? 10 : 6);
  for (const s of n > 1 ? [1, -1] : [0]) {
    const x = c + s * (w / 2 - 0.3 * Math.min(1, n / 3));
    B.look('#7d8488', 1)
      .tube([x, 0.27, 0.36], [x, 0.02, 0.43], 0.017, 0.017, fine ? 8 : 5)
      .tube([x, 0.27, 0.1], [x, 0.02, -0.02], 0.017, 0.017, fine ? 8 : 5)
      .tube([x, 0.05, 0.0], [x, 0.25, 0.34], 0.011, 0.011, 5);
    round(B, 0.045, 0.02, 0.56, x, 0, 0.2, 0.006, 1);
  }
  return B;
}
/** The top of someone's head over a seatback, seen from behind. */
export function head(B: Shape, seed: number) {
  const r = random(seed * 7919 + 13),
    hair = ['#1b1613', '#241c17', '#171413', '#33271f', '#443327', '#77736e'][Math.floor(r() * 6)],
    tall = r() * 0.05,
    n = 10,
    m = 20,
    turn = (r() - 0.5) * 0.7,
    part = (r() - 0.5) * 0.8;
  B.push((r() - 0.5) * 0.05, 1.085 + tall, 0.03, turn, 0.12);
  // skull: long front to back, flat at the sides, fuller at the back, with uneven locks
  const at = (i: number, j: number) => {
      const a = (i / n) * Math.PI,
        b = (j / m) * Math.PI * 2,
        s = Math.sin(a),
        lock = 1 + 0.022 * Math.sin(b * 7 + seed) * s + 0.016 * Math.sin(b * 13 + a * 5 + seed),
        z = -Math.cos(b) * s * (Math.cos(b) > 0 ? 0.108 : 0.094);
      return V(Math.sin(b) * s * 0.083 * lock + part * 0.01 * s, Math.cos(a) * 0.125 * lock, z * lock);
    },
    N = (i: number, j: number) =>
      at(Math.min(n, i + 1), j)
        .sub(at(Math.max(0, i - 1), j))
        .cross(at(i, j + 1).sub(at(i, j - 1)))
        .normalize()
        .negate();
  B.look(hair, 8);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++)
      for (const [a, b] of [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j],
        [i + 1, j + 1],
        [i, j + 1],
      ]) {
        const p = at(a, b),
          q = a === 0 ? V(0, 1, 0) : N(a, b);
        B.v(p.x, p.y, p.z, q.x, q.y, q.z, p.x, p.z);
      }
  B.pop();
}
/** Gathered curtain between x0 and x1, facing both ways. */
export function curtain(B: Shape, x0: number, x1: number, y0: number, y1: number, z: number, colour: string) {
  const w = x1 - x0,
    folds = Math.max(3, Math.round(Math.abs(w) / 0.085)),
    n = folds * 8;
  B.look(colour, 13);
  const at = (i: number) => {
    const t = (i / n) * folds * Math.PI * 2;
    return [
      x0 + (w * i) / n,
      z + 0.026 * Math.sin(t) + 0.008 * Math.sin(t * 0.5 + 1),
      (0.026 * Math.cos(t) * folds * Math.PI * 2) / Math.abs(w),
    ];
  };
  for (let i = 0; i < n; i++) {
    const [a, p, s] = at(i),
      [b, q, u] = at(i + 1),
      N = (k: number) => {
        const l = Math.hypot(k, 1);
        return [k / l, 0, -1 / l];
      },
      f = [
        [a, y0, p, ...N(s)],
        [b, y0, q, ...N(u)],
        [b, y1, q, ...N(u)],
        [a, y1, p, ...N(s)],
      ];
    for (const k of [0, 1, 2, 0, 2, 3]) B.v(...(f[k] as [number, number, number, number, number, number]), f[k][0], f[k][1]);
  }
}
