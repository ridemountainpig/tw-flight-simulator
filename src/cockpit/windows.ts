// Windscreen and side windows of the airliners: moulded frames with round corners, the brow above them and the place each type puts them.
import { V, DEG, Shape } from '../core/core';
import { round, screw } from './cabin';
import { over, tone } from './deck';
import type { Cockpit } from './cockpit';

type P3 = number[];
/** sill and roof run from the centre post back along the captain's side (x before the cabin width is applied); panes join their stations; edge is half the width of the posts at each end. */
export interface Windows {
  sill: P3[];
  roof: P3[];
  panes: { from: number; to: number; edge: [number, number]; r?: number }[];
  low?: number;
  high?: number;
}

const BACK_SILL = [
    [1.12, -0.27, -0.75],
    [1.12, -0.27, -1.24],
  ],
  BACK_ROOF = [
    [0.95, 0.38, -0.75],
    [0.95, 0.38, -1.24],
  ];
const six = (corner: P3, side: P3, rear: P3, top: P3[], posts: [number, number, number], r = 0.075, mid = 0.03): Windows => ({
  sill: [[0, -0.355, 1.36], corner, side, rear, ...BACK_SILL],
  roof: [...top, ...BACK_ROOF],
  panes: [
    { from: 0, to: 1, edge: [mid, posts[0]], r },
    { from: 1, to: 2, edge: [posts[0], posts[1]], r },
    { from: 2, to: 3, edge: [posts[1], posts[2]], r },
  ],
});
const middle = (a: P3, b: P3) => a.map((v, i) => (v + b[i]) / 2);
const four = (corner: P3, rear: P3, [mid, front, back]: P3[], posts: [number, number], r = 0.11, post = 0.03): Windows => ({
  sill: [[0, -0.355, 1.38], corner, middle(corner, rear), rear, ...BACK_SILL],
  roof: [mid, front, middle(front, back), back, ...BACK_ROOF],
  panes: [
    { from: 0, to: 1, edge: [post, posts[0]], r },
    { from: 1, to: 3, edge: [posts[0], posts[1]], r },
  ],
});
/** Read off photographs of each flight deck: how far round the windscreen goes, how the side windows fall away and how round their corners are. */
export const WINDOWS: Record<string, Windows> = {
  A320: six(
    [0.97, -0.345, 0.93],
    [1.09, -0.3, 0.3],
    [1.12, -0.27, -0.3],
    [
      [0, 0.335, 0.94],
      [0.8, 0.32, 0.61],
      [0.915, 0.325, 0.12],
      [0.94, 0.3, -0.3],
    ],
    [0.045, 0.042, 0.07],
    0.07,
  ),
  A350: six(
    [0.96, -0.345, 0.95],
    [1.09, -0.3, 0.3],
    [1.12, -0.26, -0.32],
    [
      [0, 0.345, 0.92],
      [0.8, 0.33, 0.6],
      [0.915, 0.32, 0.12],
      [0.94, 0.28, -0.32],
    ],
    [0.05, 0.05, 0.08],
    0.13,
  ),
  A380: six(
    [0.95, -0.345, 0.95],
    [1.08, -0.3, 0.32],
    [1.12, -0.27, -0.3],
    [
      [0, 0.34, 0.94],
      [0.79, 0.325, 0.62],
      [0.91, 0.32, 0.13],
      [0.94, 0.3, -0.3],
    ],
    [0.05, 0.048, 0.075],
    0.1,
  ),
  B737: six(
    [0.95, -0.34, 0.95],
    [1.09, -0.285, 0.34],
    [1.12, -0.23, -0.26],
    [
      [0, 0.315, 0.95],
      [0.8, 0.295, 0.63],
      [0.91, 0.31, 0.16],
      [0.94, 0.33, -0.26],
    ],
    [0.045, 0.045, 0.075],
    0.06,
  ),
  B777: six(
    [0.95, -0.345, 0.95],
    [1.08, -0.3, 0.34],
    [1.12, -0.27, -0.28],
    [
      [0, 0.335, 0.94],
      [0.8, 0.32, 0.62],
      [0.91, 0.315, 0.14],
      [0.94, 0.29, -0.28],
    ],
    [0.05, 0.048, 0.08],
    0.075,
  ),
  B787: four(
    [1.0, -0.345, 0.84],
    [1.12, -0.26, -0.36],
    [
      [0, 0.355, 0.92],
      [0.84, 0.335, 0.52],
      [0.94, 0.27, -0.36],
    ],
    [0.062, 0.09],
    0.15,
  ),
  ATR72: six(
    [0.95, -0.34, 0.95],
    [1.09, -0.29, 0.32],
    [1.12, -0.26, -0.32],
    [
      [0, 0.335, 0.94],
      [0.79, 0.32, 0.62],
      [0.91, 0.325, 0.14],
      [0.94, 0.31, -0.32],
    ],
    [0.045, 0.045, 0.075],
    0.07,
  ),
  G650: four(
    [1.0, -0.335, 0.86],
    [1.12, -0.25, -0.4],
    [
      [0, 0.325, 0.94],
      [0.83, 0.315, 0.55],
      [0.94, 0.29, -0.4],
    ],
    [0.055, 0.08],
    0.14,
    0.042,
  ),
  CJ4: four(
    [1.02, -0.325, 0.8],
    [1.12, -0.24, -0.42],
    [
      [0, 0.385, 0.92],
      [0.86, 0.36, 0.48],
      [0.94, 0.32, -0.42],
    ],
    [0.075, 0.09],
    0.19,
    0.055,
  ),
  B350: six(
    [0.93, -0.33, 0.98],
    [1.09, -0.27, 0.4],
    [1.12, -0.24, -0.28],
    [
      [0, 0.31, 0.97],
      [0.78, 0.3, 0.68],
      [0.9, 0.33, 0.24],
      [0.94, 0.33, -0.28],
    ],
    [0.05, 0.05, 0.08],
    0.12,
    0.045,
  ),
};

export const DEPTH = 0.05;
/** Way into the cabin at each station, shared by the panes on both sides of a post. */
export function inward(sill: P3[], roof: P3[], panes: Windows['panes']) {
  const face = (i: number) => {
    const a = V(...sill[i]),
      n = V(...sill[i + 1])
        .sub(a)
        .cross(V(...roof[i]).sub(a))
        .normalize();
    return n.dot(V(0.2, 0, 0.1).sub(a)) < 0 ? n.negate() : n;
  };
  const out = sill.map((_, i) => {
    if (i === 0) {
      const n = face(0);
      n.x = 0;
      return n.normalize();
    }
    return face(Math.max(0, i - 1))
      .add(face(Math.min(sill.length - 2, i)))
      .normalize();
  });
  for (const { from, to } of panes)
    for (let i = from + 1; i < to; i++)
      out[i] = out[from]
        .clone()
        .lerp(out[to], (i - from) / (to - from))
        .normalize();
  return out; // a long pane passes its middle station straight
}
/** The ceiling lining above the windows. k runs from their top edge to the centre line; every type meets the overhead panel at the same height. */
export const ceiling = (p: P3, k: number, peak = 0.56) => {
  const z = p[2] > 0 ? p[2] * 0.45 - 0.1 : Math.min(p[2], -0.17);
  return [p[0] * (1 - k), p[1] + (peak - p[1]) * Math.sin((Math.min(1, k * 1.5) * Math.PI) / 2), p[2] + (z - p[2]) * Math.min(1, k * 1.6)];
};

const RINGS = [
  [0, 1],
  [0.3, 1],
  [0.52, 0.965],
  [0.7, 0.84],
  [0.84, 0.6],
  [0.94, 0.3],
  [1, 0],
]; // across a frame from the middle of the post to the glass: how far, how deep
/** Frames of one side. Colours: the lining round the glass and the rubber that holds it. */
export function frames(pit: Cockpit, w: Windows, sill: P3[], roof: P3[], colour: string, side: number) {
  const B: Shape = pit.body,
    N = inward(sill, roof, w.panes),
    n = 14;
  for (const { from, to, edge, r = 0.08 } of w.panes) {
    const a = V(...sill[from]),
      b = V(...sill[to]),
      c = V(...roof[from]),
      d = V(...roof[to]),
      W = (a.distanceTo(b) + c.distanceTo(d)) / 2,
      H = (a.distanceTo(c) + b.distanceTo(d)) / 2,
      low = w.low ?? 0.034,
      high = w.high ?? 0.05;
    const at = (x: number, y: number, h: number) => {
      const u = x / W,
        v = y / H,
        p = a.clone().lerp(b, u).lerp(c.clone().lerp(d, u), v);
      p.addScaledVector(N[from].clone().lerp(N[to], u).normalize(), h);
      p.x *= side;
      return p;
    };
    // the glass is a rectangle with round corners; each of its points has a partner on the middle of the post beside it
    const x0 = edge[0],
      x1 = W - edge[1],
      y0 = low,
      y1 = H - high,
      R = Math.min(r, (y1 - y0) / 2.2, (x1 - x0) / 2.2),
      inner: P3[] = [],
      outer: P3[] = [];
    for (const [cx, cy, q] of [
      [x1 - R, y0 + R, -1],
      [x1 - R, y1 - R, 0],
      [x0 + R, y1 - R, 1],
      [x0 + R, y0 + R, 2],
    ]) {
      const ex = q === -1 || q === 0 ? W : 0,
        ey = q === 0 || q === 1 ? H : 0,
        turn = Math.round((Math.abs((Math.atan2(ey - cy, ex - cx) - (q * Math.PI) / 2 + Math.PI * 4) % (Math.PI * 2)) / (Math.PI / 2)) * n);
      for (let i = 0; i <= n; i++) {
        const t = ((q + i / n) * Math.PI) / 2,
          s = Math.sin(t),
          k = Math.cos(t),
          far = Math.min(Math.abs(k) < 1e-6 ? 9 : ((k > 0 ? W : 0) - cx) / k, Math.abs(s) < 1e-6 ? 9 : ((s > 0 ? H : 0) - cy) / s);
        inner.push([cx + k * R, cy + s * R]);
        outer.push(i === turn ? [ex, ey] : [cx + k * far, cy + s * far]);
      }
    }
    const m = inner.length,
      ring = (j: number, i: number) => {
        const [f, h] = RINGS[j],
          p = outer[(i + m) % m],
          q = inner[(i + m) % m];
        return at(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, h * DEPTH);
      };
    const G = RINGS.map((_, j) => Array.from({ length: m }, (_, i) => ring(j, i))),
      nor = (j: number, i: number) => {
        const u = G[j][(i + 1) % m].clone().sub(G[j][(i + m - 1) % m]),
          v = G[Math.min(RINGS.length - 1, j + 1)][i].clone().sub(G[Math.max(0, j - 1)][i]),
          o = u.cross(v).multiplyScalar(-side);
        return o.normalize();
      };
    const quad = (q: [number, number][]) => {
      for (const k of side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
        const [j, i] = q[k],
          p = G[j][i % m],
          o = nor(j, i % m);
        B.v(p.x, p.y, p.z, o.x, o.y, o.z, p.z, p.y);
      }
    };
    B.look(colour, 7);
    for (let j = 0; j < RINGS.length - 1; j++)
      for (let i = 0; i < m; i++)
        quad([
          [j, i],
          [j, i + 1],
          [j + 1, i + 1],
          [j + 1, i],
        ]);
    // rubber: a flat black band on the edge of the glass with a rounded lip
    const lip = (i: number, k: number, h: number) => {
      const [x, y] = inner[i % m],
        cx = (x0 + x1) / 2,
        cy = (y0 + y1) / 2,
        l = Math.hypot(x - cx, y - cy);
      return at(x + ((cx - x) / l) * k, y + ((cy - y) / l) * k, h).toArray() as P3;
    };
    B.look('#0e1011', 4);
    for (let i = 0; i < m; i++) {
      const A = [lip(i, -0.004, 0.012), lip(i, 0.006, 0.011), lip(i, 0.013, 0.003)],
        C = [lip(i + 1, -0.004, 0.012), lip(i + 1, 0.006, 0.011), lip(i + 1, 0.013, 0.003)];
      for (let k = 0; k < 2; k++) side > 0 ? B.quad(A[k], C[k], C[k + 1], A[k + 1]) : B.quad(C[k], A[k], A[k + 1], C[k + 1]);
    }
    // screws round the frame
    B.look(tone(colour, 0.55), 1);
    const len = inner.map((p, i) => Math.hypot(p[0] - inner[(i + 1) % m][0], p[1] - inner[(i + 1) % m][1])),
      all = len.reduce((x, y) => x + y, 0),
      step = all / Math.round(all / 0.16);
    let run = 0,
      next = step / 2;
    for (let i = 0; i < m; i++) {
      while (run + len[i] > next) {
        const f = (next - run) / len[i],
          e = (j: number) => G[j][i].clone().lerp(G[j][(i + 1) % m], f),
          p = e(2),
          o = nor(2, i);
        B.tube(p.toArray(), p.clone().addScaledVector(o, 0.0015).toArray(), 0.0042, 0.0036, 8);
        next += step;
      }
      run += len[i];
    }
  }
}
/** Outline of the sill seen from above: height and place of the window foot at a distance from the centre line. */
export const foot = (w: Windows, x: number) => {
  const a = w.sill[0],
    b = w.sill[1],
    c = w.sill[2],
    [p, q] = x < b[0] ? [a, b] : [b, c],
    t = Math.min(1.15, (x - p[0]) / (q[0] - p[0]));
  return [p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
};

/** Outer end of the instrument board (metres, before the cabin width) by type; the corner panel runs from there round to the side wall. */
const CORNER: Record<
  string,
  { x: number; z: number; end?: number; screen?: boolean; speaker?: boolean; bare?: boolean; wall?: number; c?: string }
> = {
  A320: { x: 0.788, z: 0.905, speaker: true },
  A350: { x: 0.9, z: 0.8, end: 0.47, screen: true },
  A380: { x: 0.8, z: 0.895, end: 0.56, screen: true },
  B737: { x: 0.762, z: 0.905 },
  B777: { x: 0.762, z: 0.905, end: 0.52, screen: true },
  B787: { x: 0.752, z: 0.905, end: 0.52, screen: true },
  ATR72: { x: 0.8, z: 0.905 },
  G650: { x: 0.752, z: 0.905 },
  CJ4: { x: 0.637, z: 0.905, end: 0.56, wall: 0.865, c: '#26282a' },
  B350: { x: 0.602, z: 0.905, end: 0.64, wall: 0.8, c: '#1c1e20', bare: true },
};
/** The panel that closes the corner between the instrument board and the side wall, with what the type carries there. */
export function corner(pit: Cockpit, X: (v: number) => number, st, id: string) {
  const o = CORNER[id];
  if (!o) return;
  const xw = o.wall ?? X(1.055),
    zw = o.end ?? 0.43,
    dx = xw - o.x,
    dz = o.z - zw,
    w = Math.hypot(dx, dz),
    a = Math.atan2(dz, dx) / DEG,
    h = 0.31,
    y = -0.475;
  for (const s of [1, -1]) {
    const P = pit.panel(
        w * 1000,
        h * 1000,
        { x: s * (o.x + dx / 2), y, z: zw + dz / 2, t: 8, yaw: a * s },
        { bg: o.c ?? st.corner ?? tone(st.main, 0.92), base: '#0d1012', ppm: 2.2, name: s > 0 ? '左側轉角面板' : '右側轉角面板' },
      ),
      W = w * 1000,
      m = (x: number) => (s > 0 ? W - x : x); // x counts from the board towards the wall
    P.unit([2, 2, W - 2, 308], { plain: true, z: 0.003 });
    for (const x of [14, W - 14])
      for (const v of [30, 296]) {
        const b = over(pit, P, x, v);
        screw(b, 0, 0, 0.003, 0.0045);
        b.pop();
      }
    const vent = (x: number, v: number) => {
      const b = over(pit, P, m(x), v);
      b.look('#17191b', 0)
        .lathe(
          [
            [0, 0.043],
            [0.01, 0.041],
            [0.013, 0.034],
            [0.002, 0.029],
          ],
          28,
        )
        .look('#050606', 0)
        .tube([0, 0, 0.003], [0, 0, 0.004], 0.03, 0.03, 20);
      for (const e of [-0.016, -0.005, 0.006, 0.017]) round(b.look('#2b2f31', 0), 0.05, 0.002, 0.012, 0, e, 0.006, 0.0008, 1);
      b.pop();
    };
    const grille = (x: number, v: number, r: number) => {
      const b = over(pit, P, m(x), v);
      b.look(tone(st.main, 0.74), 7)
        .lathe(
          [
            [0.003, r],
            [0.008, r * 0.97],
            [0.0085, r * 0.86],
          ],
          8,
        )
        .look('#101315', 0)
        .lathe(
          [
            [0.003, r * 0.86],
            [0.0048, r * 0.85],
            [0.005, 0.001],
          ],
          8,
        )
        .look(tone(st.main, 0.5), 0);
      for (let i = -4; i <= 4; i++) b.box(Math.sqrt(1 - (i / 5.4) ** 2) * r * 1.6, 0.0022, 0.002, 0, i * r * 0.17 - 0.0011, 0.0058);
      b.pop();
    };
    if (o.screen) {
      if (id === 'A350') vent(W - 200, 90);
      continue;
    }
    if (o.bare) {
      vent(W / 2, 96);
      continue;
    }
    vent(95, 96);
    if (o.speaker) grille(110, 218, 0.062);
    else grille(108, 210, 0.05);
  }
}
