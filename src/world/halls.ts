// The terminals built one by one after photographs of the real ones. Each works in its own frame: x along the front, y up, z towards the town.
import { KIND, clamp, random } from '../core/core';
import type { Shape } from '../core/core';
import { Plot, walls, sheet, along, ledge, ribs, plant, parapet, grow } from './facilities';

type P3 = [number, number, number];
type Look = [any, number?];
const { sin, cos, PI, hypot, abs, max, min, round } = Math;
const TEAL: Look = ['#5d8f93', KIND.glass],
  BLUE: Look = ['#5f86a8', KIND.glass],
  DARK: Look = ['#4c5a60', KIND.glass],
  CLEAR: Look = ['#7b8a92', KIND.glass];

/** The frame of a front that faces the direction t: its middle, its turn, its width and its depth. */
function facing(P: Plot, tx: number, tz: number) {
  const d = P.d,
    n = P.n,
    [v, L, W] = [
      [n, P.L, P.W],
      [[-n[0], -n[1]], P.L, P.W],
      [d, P.W, P.L],
      [[-d[0], -d[1]], P.W, P.L],
    ].sort((a: any, b: any) => b[0][0] * tx + b[0][1] * tz - (a[0][0] * tx + a[0][1] * tz))[0] as [number[], number, number],
    u = [v[1], -v[0]];
  return {
    c: P.c,
    u,
    v,
    L,
    W,
    ry: Math.atan2(-u[1], u[0]),
    at: (x: number, z: number) => [P.c[0] + u[0] * x + v[0] * z, P.c[1] + u[1] * x + v[1] * z],
    face: Math.atan2(v[0], v[1]),
  };
}
type Frame = ReturnType<typeof facing>;
/** A smooth surface from a function of s and t, both 0 to 1. Its lit side is ds x dt. */
function surf(
  B: Shape,
  f: (s: number, t: number) => P3,
  n: number,
  m: number,
  look: Look,
  { both = false, scale = [1, 1], back = look }: any = {},
) {
  const g = (s: number, t: number) => {
    const e = 1e-3,
      i = (q: number) => clamp(q, 0, 1),
      a = f(i(s + e), t),
      b = f(i(s - e), t),
      c = f(s, i(t + e)),
      d = f(s, i(t - e)),
      p = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
      q = [c[0] - d[0], c[1] - d[1], c[2] - d[2]],
      o = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
      l = hypot(...o) || 1;
    return [o[0] / l, o[1] / l, o[2] / l];
  };
  const V = Array.from({ length: n + 1 }, (_, i) =>
      Array.from({ length: m + 1 }, (_, j) => ({ p: f(i / n, j / m), n: g(i / n, j / m), u: 0, v: 0 })),
    ),
    far = (a: any, b: any) => hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= m; j++) {
      if (i) V[i][j].u = V[i - 1][j].u + far(V[i][j], V[i - 1][j]) * scale[0];
      if (j) V[i][j].v = V[i][j - 1].v + far(V[i][j], V[i][j - 1]) * scale[1];
    }
  for (const k of both ? [1, -1] : [1]) {
    B.look(...((k > 0 ? look : back) as [any, any]));
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const q = [V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1]],
          w = k > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (const h of w) {
          const a = q[h];
          B.v(...a.p, a.n[0] * k, a.n[1] * k, a.n[2] * k, a.u, a.v);
        }
      }
  }
}
/** A roof with the outline list [z, y], z growing, run along x from a to b, with a skin below and closed edges. */
function roof(
  B: Shape,
  line: number[][],
  a: number,
  b: number,
  top: Look,
  { t = 0.6, under = ['#c3c7c7', KIND.panel] as Look, edge = ['#e8eaea', 0] as Look, turn = false } = {},
) {
  const N = line.map((p, i) => {
    const q = line[max(0, i - 1)],
      r = line[min(line.length - 1, i + 1)],
      l = hypot(r[0] - q[0], r[1] - q[1]);
    return [-(r[1] - q[1]) / l, (r[0] - q[0]) / l];
  });
  let s = 0;
  const S = line.map((p, i) => (s += i ? hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0));
  for (let i = 0; i < line.length - 1; i++) {
    const [z0, y0] = line[i],
      [z1, y1] = line[i + 1],
      n0 = N[i],
      n1 = N[i + 1],
      w = (x: number, q: number) => (turn ? [S[q], x - a] : [x - a, S[q]]) as [number, number];
    B.look(...(top as [any, any]));
    for (const [x, z, y, n, q] of [
      [a, z1, y1, n1, i + 1],
      [b, z1, y1, n1, i + 1],
      [b, z0, y0, n0, i],
      [a, z1, y1, n1, i + 1],
      [b, z0, y0, n0, i],
      [a, z0, y0, n0, i],
    ] as any)
      B.v(x, y, z, 0, n[1], n[0], ...w(x, q));
    B.look(...(under as [any, any]));
    for (const [x, z, y, n, q] of [
      [a, z0, y0, n0, i],
      [b, z0, y0, n0, i],
      [b, z1, y1, n1, i + 1],
      [a, z0, y0, n0, i],
      [b, z1, y1, n1, i + 1],
      [a, z1, y1, n1, i + 1],
    ] as any)
      B.v(x, y - t, z, 0, -n[1], -n[0], ...w(x, q));
    B.look(...(edge as [any, any]))
      .quad([b, y1 - t, z1], [b, y0 - t, z0], [b, y0, z0], [b, y1, z1])
      .quad([a, y0 - t, z0], [a, y1 - t, z1], [a, y1, z1], [a, y0, z0]);
  }
  const [z0, y0] = line[0],
    [z1, y1] = line[line.length - 1];
  B.look(...(edge as [any, any]))
    .quad([a, y1 - t, z1], [b, y1 - t, z1], [b, y1, z1], [a, y1, z1])
    .quad([b, y0 - t, z0], [a, y0 - t, z0], [a, y0, z0], [b, y0, z0]);
}
/** The wall under a roof line, at x, looking along +x or -x. */
function gable(B: Shape, line: number[][], x: number, side: number, y: number | number[], look: Look) {
  B.look(...(look as [any, any]));
  const lo = (i: number) => (typeof y === 'number' ? y : y[i]);
  for (let i = 0; i < line.length - 1; i++) {
    const [z0, y0] = line[i],
      [z1, y1] = line[i + 1],
      a: P3 = [x, lo(i), z0],
      b: P3 = [x, lo(i + 1), z1],
      c: P3 = [x, y1, z1],
      d: P3 = [x, y0, z0],
      u = [z0, lo(i), z1, lo(i + 1), z1, y1, z0, y0];
    side < 0 ? B.quad(a, b, c, d, u) : B.quad(b, a, d, c, [u[2], u[3], u[0], u[1], u[6], u[7], u[4], u[5]]);
  }
}
const curve = (a: number, b: number, n: number, f: (z: number) => number) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const z = a + ((b - a) * i) / n;
    return [z, f(z)];
  });
const under = (line: number[][], z: number) => {
  for (let i = 0; i < line.length - 1; i++)
    if (z <= line[i + 1][0]) {
      const [a, b] = [line[i], line[i + 1]];
      return a[1] + (b[1] - a[1]) * clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
    }
  return line[line.length - 1][1];
};
/** A flat pane facing +z (or -z) with its mullions and transoms. */
function curtain(
  B: Shape,
  a: number,
  b: number,
  z: number,
  y0: number,
  y1: number,
  glass: Look,
  bar: Look,
  { su = 3, sy = 3, w = 0.16, side = 1 } = {},
) {
  B.look(...(glass as [any, any]));
  side > 0
    ? B.quad([a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z], [0, y0, b - a, y0, b - a, y1, 0, y1])
    : B.quad([b, y0, z], [a, y0, z], [a, y1, z], [b, y1, z], [0, y0, b - a, y0, b - a, y1, 0, y1]);
  B.look(...(bar as [any, any]));
  const n = max(1, round((b - a) / su)),
    m = max(1, round((y1 - y0) / sy));
  for (let i = 0; i <= n; i++) B.box(w, y1 - y0, 0.24, a + ((b - a) * i) / n, y0, z + 0.1 * side);
  for (let i = 0; i <= m; i++) B.box(b - a, w, 0.2, (a + b) / 2, y0 + ((y1 - y0) * i) / m - w / 2, z + 0.08 * side);
}
/** Glass doors every so often. */
const doors = (B: Shape, a: number, b: number, z: number, gap = 22) => {
  const n = max(1, round((b - a) / gap));
  for (let i = 0; i < n; i++) {
    const x = a + ((b - a) * (i + 0.5)) / n;
    B.look('#30383d', 0)
      .box(5, 3.2, 0.3, x, 0.1, z)
      .look('#91a3ac', KIND.glass)
      .box(2.2, 2.9, 0.1, x - 1.15, 0.1, z + 0.16)
      .box(2.2, 2.9, 0.1, x + 1.15, 0.1, z + 0.16);
  }
};
/** Taxis and cars along a kerb. */
const rank = (F: Frame, ctx, a: number, b: number, z: number, seed: number, taxi = 0.55) => {
  const r = random(seed);
  for (let x = a; x < b; x += 6.6)
    if (r() > 0.4) {
      const p = F.at(x, z);
      ctx.car(p[0], p[1], F.ry, r() < taxi ? 1 : 0);
    }
};
const kerb = (B: Shape, a: number, b: number, z0: number, z1: number) =>
  B.look('#b7b5ad', KIND.concrete).box(b - a, 0.9, z1 - z0, (a + b) / 2, -0.72, (z0 + z1) / 2);
/** The ways a wall on the apron is usually put together: roller doors below, windows above. */
const apron = (B: Shape, P: Plot, y: number, H: number, wall: Look, cap: Look, ctx, skip?) => {
  walls(
    B,
    P,
    y,
    null,
    (e) =>
      ctx.paved(...(along(e, e.l / 2, 14) as [any, any]))
        ? [
            [4.4, ['#c9c6bb', KIND.ramp]],
            [5.1, cap],
            [[H], wall],
          ]
        : [[[H], wall]],
    { skip },
  );
  sheet(B, P, y + H, () => 0, { top: ['#a9aaa6', KIND.concrete], step: 900, thick: 0.2, edge: cap });
  parapet(B, P, y, H, 1.1, [wall[0], KIND.panel], cap as any);
};
const sign = (ctx, F: Frame, text: string, x: number, z: number, y: number, w: number, o: any = {}) =>
  ctx.name(text, ...F.at(x, z), y, F.face + (o.back ? PI : 0), w, o);

// ---------- Taoyuan ----------
/** Terminal 1: a hall hung between two ridges, and since 2013 a great curved roof of louvres running down from each of them. */
function tp1(B: Shape, b, P: Plot, y: number, ctx) {
  const F = facing(P, -0.78, 0.62),
    L = F.L,
    h = F.W / 2,
    R = 42,
    top = 30,
    eave = 6.6,
    E = h + 7,
    fall = (z: number) => {
      const s = clamp((abs(z) - R) / (E - R), 0, 1),
        k = 1 - s;
      return eave + (top - eave) * (0.42 * k + 0.58 * k * k);
    },
    mid = (z: number) => top - 8.2 * (1 - (z / R) ** 2) - 0.3,
    half = L / 2 - 1;
  B.push(F.c[0], y, F.c[1], F.ry);
  const M = curve(-R, R, 16, mid);
  roof(B, M, -half, half, ['#b08a78', KIND.concrete], { t: 1, under: ['#8b6f49', KIND.panel], edge: ['#e4e6e4', 0] });
  for (const s of [1, -1]) {
    // the louvres: long flat blades, each a step below the last
    const n = ctx.lite ? 20 : 28,
      line = curve(R - 1, E, 14, fall).map(([z, v]) => [z * s, v]);
    if (s < 0) line.reverse();
    for (let i = 0; i < n; i++) {
      const z0 = R - 1 + ((E - R + 1) * i) / n,
        z1 = R - 1 + ((E - R + 1) * (i + 1)) / n,
        y0 = fall(z0),
        y1 = fall(z1) + 0.3,
        a: P3 = [-half, y1, z1 * s],
        c: P3 = [half, y1, z1 * s],
        d: P3 = [half, y0, z0 * s],
        e: P3 = [-half, y0, z0 * s],
        u = [0, 0, L / 3, 0, L / 3, 0.5, 0, 0.5];
      B.look('#bcc3c5', KIND.seam);
      s > 0 ? B.quad(a, c, d, e, u) : B.quad(c, a, e, d, u);
      B.look('#a3aaac', 0);
      const g: P3 = [-half, y1 - 0.4, z1 * s],
        q: P3 = [half, y1 - 0.4, z1 * s];
      s > 0 ? B.quad(g, q, c, a) : B.quad(q, g, a, c);
    }
    roof(
      B,
      line.map(([z, v]) => [z, v - 0.5]),
      -half,
      half,
      ['#aab0b1', 0],
      { t: 0.5, under: ['#d8dbda', KIND.metal], edge: ['#f0f2f1', 0] },
    );
    B.look('#f4f5f4', 0)
      .box(L, 1.5, 2.2, 0, top - 0.6, s * (R - 0.4))
      .box(L, 0.9, 0.7, 0, eave - 0.7, s * (E - 0.1));
    const zg = h - 15,
      yg = fall(zg) - 1.2;
    s > 0
      ? curtain(B, -half + 14, half - 14, zg, 0, yg, TEAL, ['#e6e9e8', 0], { su: 6, sy: 3.4 })
      : curtain(B, -half + 14, half - 14, -zg, 0, yg, TEAL, ['#e6e9e8', 0], { su: 6, sy: 3.4, side: -1 });
    for (let x = -half + 10; x <= half - 9; x += (L - 21) / 20)
      B.look('#d9d2c2', KIND.concrete).tube([x, 0, s * (zg + 3.5)], [x, fall(zg + 8) - 1, s * (zg + 8)], 0.75, 0.5, 10, false); // the slanting pillars of 1979
    for (let x = -half + 5; x <= half - 4; x += (L - 10) / 12)
      B.look('#eceeed', 0).tube([x, -0.5, s * (h + 3)], [x, fall(h + 3) - 0.9, s * (h + 3)], 0.34, 0.34, 10, false);
    if (s > 0) {
      doors(B, -half + 16, half - 16, zg + 0.2, 26);
      kerb(B, -half + 6, half - 6, zg, h + 1);
    }
  }
  for (const s of [1, -1]) {
    const W = [...curve(-E + 5, -R, 10, fall), ...M.slice(1), ...curve(R, E - 5, 10, fall).slice(1)],
      x = s * (half - 2.2);
    gable(
      B,
      W.map(([z, v]) => [z, v - 1]),
      x,
      s,
      -1,
      ['#e9ebe9', KIND.metal],
    );
    for (let z = -h + 6; z < h - 4; z += 6) B.look('#f2f3f1', 0).box(0.5, under(W, z) - 1, 0.5, x + s * 0.3, 0, z);
    B.look('#5a6468', KIND.glass)
      .box(0.3, 8, 58, x + s * 0.3, 0, 0)
      .look('#f0f1ef', 0)
      .box(3.4, 0.6, 62, x + s * 1.6, 8, 0);
    for (const q of [1, -1]) B.look('#cfccc2', KIND.concrete).box(9, eave - 0.6, 9, s * (half - 6), 0, q * (h - 2));
  }
  for (let i = 0; i < 9; i++)
    B.look('#a49c93', KIND.metal).box(3.2, 1.6, 2.4, -L * 0.36 + i * L * 0.09, mid(-18 + (i % 3) * 16) - 0.1, -18 + (i % 3) * 16);
  {
    const z0 = h + 19,
      z1 = h + 35;
    if (!ctx.lite || 1) {
      roof(
        B,
        [
          [z0, 7.6],
          [z1, 7],
        ],
        -half + 8,
        half - 8,
        ['#eef0ef', KIND.panel],
        { t: 0.4, under: ['#d8dbda', KIND.metal] },
      );
      for (let x = -half + 14; x < half - 10; x += 16)
        B.look('#dfe2e1', 0).tube([x, -0.5, (z0 + z1) / 2], [x, 7, (z0 + z1) / 2], 0.28, 0.28, 8, false);
    }
  } // the bus canopy across the road
  B.pop();
  rank(F, ctx, -half + 20, half - 20, h + 9.5, 11);
  sign(ctx, F, '桃園國際機場 第一航廈|TAOYUAN INTERNATIONAL AIRPORT', 0, E + 0.5, y + eave - 1.2, 56, { flat: 1 });
  return top;
}
/** Terminal 2: a wide low hall under a flat-topped glass lantern, a skirt of space frame hung out over the kerb, and an end block with a gold edge on each side. */
function tp2(B: Shape, b, P: Plot, y: number, ctx) {
  const F = facing(P, -0.78, 0.62),
    L = F.L,
    h = F.W / 2,
    e = 17,
    S = L / 2 - 25,
    grey: Look = ['#8a8d89', KIND.concrete],
    bar: Look = ['#8797a1', 0];
  B.push(F.c[0], y, F.c[1], F.ry);
  B.look('#c6c9c5', KIND.panel)
    .box(2 * S, e + 1, F.W - 14, 0, -1, -7)
    .look(...(grey as [any, any]))
    .box(2 * S + 1, 0.8, F.W - 13, 0, e, -7);
  {
    const y0 = e + 0.8,
      y1 = 28.5,
      a = [-S * 0.84, S * 0.84, -h * 0.62, h * 0.42],
      c = [a[0] + 11, a[1] - 11, a[2] + 11, a[3] - 11],
      q = (A: P3, C: P3, D: P3, G: P3, l: number) => {
        B.look('#3f5663', KIND.glass).quad(A, C, D, G, [0, 0, l, 0, l - 11, 15, 11, 15]);
      }; // the lantern
    q([a[0], y0, a[3]], [a[1], y0, a[3]], [c[1], y1, c[3]], [c[0], y1, c[3]], a[1] - a[0]);
    q([a[1], y0, a[2]], [a[0], y0, a[2]], [c[0], y1, c[2]], [c[1], y1, c[2]], a[1] - a[0]);
    q([a[1], y0, a[3]], [a[1], y0, a[2]], [c[1], y1, c[2]], [c[1], y1, c[3]], a[3] - a[2]);
    q([a[0], y0, a[2]], [a[0], y0, a[3]], [c[0], y1, c[3]], [c[0], y1, c[2]], a[3] - a[2]);
    for (const [x0, x1, z0, z1, X0, X1, Z0, Z1, n] of [
      [a[0], a[1], a[3], a[3], c[0], c[1], c[3], c[3], 30],
      [a[0], a[1], a[2], a[2], c[0], c[1], c[2], c[2], 30],
      [a[1], a[1], a[2], a[3], c[1], c[1], c[2], c[3], 14],
      [a[0], a[0], a[2], a[3], c[0], c[0], c[2], c[3], 14],
    ])
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        B.look('#7d8b93', 0).tube(
          [x0 + (x1 - x0) * k, y0, z0 + (z1 - z0) * k],
          [X0 + (X1 - X0) * k, y1, Z0 + (Z1 - Z0) * k],
          0.12,
          0.12,
          5,
          false,
        );
      }
    B.look('#e9ebe9', 0)
      .box(c[1] - c[0] + 3, 1.2, c[3] - c[2] + 3, 0, y1, (c[2] + c[3]) / 2)
      .look(...(grey as [any, any]))
      .box(c[1] - c[0] + 1.6, 0.1, c[3] - c[2] + 1.6, 0, y1 + 1.2, (c[2] + c[3]) / 2);
    for (const [x, z, w] of [
      [-S * 0.42, -8, 1],
      [S * 0.12, -20, 1],
      [S * 0.45, 2, -1],
      [-S * 0.05, 4, -1],
    ]) {
      const k = 13;
      B.look('#35464f', KIND.glass).quad(
        [x - k, y1 + 1.36, z + k * 0.45],
        [x + k, y1 + 1.36, z + k * 0.45 * w],
        [x + k * w, y1 + 1.36, z - k * 0.4],
        [x - k * 0.2, y1 + 1.36, z - k * 0.4],
      );
    }
  }
  {
    const z0 = h - 15,
      z1 = h + 9,
      yt = e + 3.4,
      yb = 7.2,
      n = ctx.lite ? 26 : 44,
      m = 6,
      f = (s: number, t: number): P3 => [-S + 2 + (2 * S - 4) * s, yb + (yt - yb) * t, z1 - (z1 - z0 - 9) * t * 0.62]; // the skirt of glass
    const cut = (s: number) => {
        const d = abs(s - 0.5) * 2;
        return d < 0.13 ? 0.62 : d < 0.2 ? (0.62 * (0.2 - d)) / 0.07 : d > 0.52 && d < 0.68 ? 0.4 * (1 - abs(d - 0.6) / 0.08) : 0;
      },
      g = (s: number, t: number): P3 => f(s, cut(s) + (1 - cut(s)) * t);
    surf(B, g, n, m, ['#46708c', KIND.glass], { both: true });
    B.look(...(bar as [any, any]));
    for (let i = 0; i <= n; i++) B.tube(g(i / n, 0), g(i / n, 1), 0.1, 0.1, 4, false);
    for (let j = 0; j <= m; j++)
      for (let i = 0; i < n; i++) {
        const A = g(i / n, j / m),
          C = g((i + 1) / n, j / m);
        B.tube(A, C, 0.08, 0.08, 4, false);
        if (j < m && !ctx.lite) B.tube(A, g((i + 1) / n, (j + 1) / m), 0.05, 0.05, 4, false);
      }
    const zt = f(0, 1)[2];
    B.look('#dfe2e1', 0)
      .box(2 * S - 2, 0.9, 1.2, 0, yt - 0.4, zt)
      .look('#cfd3d2', KIND.metal)
      .quad([-S + 2, yt, zt], [S - 2, yt, zt], [S - 2, e + 0.9, z0 - 6], [-S + 2, e + 0.9, z0 - 6])
      .quad([S - 2, yt - 0.5, zt], [-S + 2, yt - 0.5, zt], [-S + 2, e, z0 - 6], [S - 2, e, z0 - 6]);
    for (let i = 0; i < 14; i++) {
      const x = -S + 9 + (i * (2 * S - 18)) / 13,
        p = (k: number) => [e + 0.9 + (yt - e - 0.9) * k + 0.12, z0 - 6 + (zt - z0 + 6) * k];
      const [ya, za] = p(0.18),
        [yc, zc] = p(0.86);
      B.look('#4f7f86', KIND.glass).quad([x - 2.9, yc, zc], [x + 2.9, yc, zc], [x + 2.9, ya, za], [x - 2.9, ya, za]);
    }
    curtain(B, -S + 3, S - 3, z0 + 1, 7.4, e, CLEAR, ['#d8dcdb', 0], { su: 5, sy: 3.2 });
    curtain(B, -S + 3, S - 3, z0 + 1, 0, 6.2, TEAL, ['#d8dcdb', 0], { su: 5, sy: 3.1 });
    B.look('#c8c8c0', KIND.concrete).box(2 * S - 2, 1.2, 25, 0, 6.2, z0 + 13);
    for (let x = -S + 8; x < S - 5; x += 14)
      B.look('#d5d7d3', KIND.concrete)
        .tube([x, -0.5, z0 + 22], [x, 6.3, z0 + 22], 0.8, 0.8, 12, false)
        .look('#c9ced0', 0)
        .tube([x, 7.4, z0 + 6], [x, e + 1, z0 + 6], 0.85, 0.85, 14, false);
    doors(B, -S + 8, S - 8, z0 + 1.2, 18);
    kerb(B, -S, S, z0, z0 + 12);
  }
  for (const s of [1, -1]) {
    const x = s * (S + 12.5),
      z = -2,
      d = F.W - 10,
      w = 25,
      t = 21,
      gold = '#e3a72c',
      f = z + d / 2; // the end blocks
    B.look('#d4d7d5', KIND.panel)
      .box(w, t + 1, d, x, -1, z)
      .look('#b9bdbb', KIND.concrete)
      .box(w - 1, 0.5, d - 1, x, t, z)
      .look(gold, 0)
      .box(w + 1.2, 1, 1.1, x, t - 0.1, f + 0.1)
      .box(1.1, 1, d * 0.34, x + (s * w) / 2, t - 0.1, f - d * 0.17)
      .box(1.1, 1, d * 0.2, x - (s * w) / 2, t - 0.1, f - d * 0.1)
      .box(w + 1.2, 0.9, 1, x, 7.6, f + 4.6);
    for (const q of [1, -1]) B.look(gold, 0).tube([x + (q * w) / 2, t + 0.3, f + 0.3], [x + (q * w) / 2, 8, f + 4.8], 0.55, 0.55, 6, false);
    B.look('#4b8f8c', KIND.glass).quad(
      [x - w / 2, 8.4, f + 4.5],
      [x + w / 2, 8.4, f + 4.5],
      [x + w / 2, t, f + 0.4],
      [x - w / 2, t, f + 0.4],
      [0, 0, w, 0, w, 13, 0, 13],
    );
    for (let i = 0; i <= 8; i++)
      B.look('#f3f4f2', 0).tube([x - w / 2 + (w * i) / 8, 8.4, f + 4.6], [x - w / 2 + (w * i) / 8, t, f + 0.5], 0.17, 0.17, 4, false);
    for (let j = 0; j <= 5; j++) B.box(w, 0.3, 0.3, x, 8.4 + (12.6 * j) / 5, f + 4.6 - (4.1 * j) / 5);
    B.look('#d4d7d5', KIND.panel).box(w, 1.6, 5, x, 6.2, f + 2.4);
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 7; j++) B.look('#33454e', KIND.glass).box(2.3, 0.5, 2.3, x - 7 + i * 3.4, t + 0.4, z - 6 + j * 3.4);
    curtain(B, x - w / 2 + 1, x + w / 2 - 1, f + 0.1, 0, 6, TEAL, ['#d8dcdb', 0], { su: 4 });
  }
  const r = random(4);
  for (let i = 0; i < 16; i++) B.look('#b9bebf', KIND.metal).box(5, 1.8, 2.6, (r() - 0.5) * 2 * S * 0.9, e + 0.8, -h + 8 + r() * 9);
  B.pop();
  rank(F, ctx, -S + 8, S - 8, h + 5, 5);
  sign(ctx, F, '桃園國際機場 第二航廈|TAOYUAN INTERNATIONAL AIRPORT', 0, h - 8, y + e + 3.2, 52);
  return 30;
}

// ---------- Taipei Songshan ----------
/** Terminal 1: bare concrete columns, dark red panels between them, and the long yellow tiled brow with a small one over every door. */
function ss1(B: Shape, b, P: Plot, y: number, ctx) {
  const H = 14.4,
    Y: Look = ['#d98e1e', KIND.seam],
    C: Look = ['#87817a', KIND.concrete],
    town = (e) => e.n[1] > 0.8 && e.l > 9;
  apron(B, P, y, H, ['#dcdcd6', KIND.ribbon], ['#c9cac6', 0], ctx, town);
  plant(B, P, y, H, null, 7, 24, ctx);
  const brow = (x0: number, x1: number, z0: number, y0: number, h: number, out: number) => {
    const d = out * 0.42;
    B.look(...(Y as [any, any]))
      .quad(
        [x0, y0, z0 + out],
        [x1, y0, z0 + out],
        [x1 - d, y0 + h, z0 + out - d],
        [x0 + d, y0 + h, z0 + out - d],
        [0, 0, x1 - x0, 0, x1 - x0, h, 0, h],
      )
      .quad([x1, y0, z0 + out], [x1, y0, z0], [x1 - d, y0 + h, z0], [x1 - d, y0 + h, z0 + out - d], [0, 0, out, 0, out, h, 0, h])
      .quad([x0, y0, z0], [x0, y0, z0 + out], [x0 + d, y0 + h, z0 + out - d], [x0 + d, y0 + h, z0], [0, 0, out, 0, out, h, 0, h])
      .look('#c98a1f', 0)
      .box(x1 - x0 - d * 2, 0.16, out - d, (x0 + x1) / 2, y0 + h - 0.1, z0 + (out - d) / 2)
      .look('#8a8379', KIND.concrete)
      .box(x1 - x0, 0.3, out, (x0 + x1) / 2, y0 - 0.3, z0 + out / 2)
      .look('#f3bd4c', 0)
      .box(x1 - x0 + 0.1, 0.22, 0.14, (x0 + x1) / 2, y0, z0 + out + 0.05);
  };
  let main = null;
  for (const e of P.e) {
    if (!town(e)) continue;
    if (!main || e.l > main.l) main = e;
    B.push(e.p[0], y, e.p[1], e.ry);
    const n = max(1, round(e.l / 10.2)),
      w = e.l / n;
    B.look('#4a2a24', 0).box(e.l, H + 1, 0.2, e.l / 2, -1, -0.1);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * w;
      if (i % 3 === 1) {
        B.look('#8f8b80', KIND.glass)
          .box(w - 2, 6.6, 0.2, x, 5, 0.1)
          .look('#b5b0a5', KIND.concrete);
        for (let k = 0; k <= 8; k++) B.box(0.1, 6.6, 0.12, x - (w - 2) / 2 + ((w - 2) * k) / 8, 5, 0.24);
        for (let k = 0; k <= 6; k++) B.box(w - 2, 0.1, 0.12, x, 5 + k * 1.1, 0.24);
      } else
        for (let k = 0; k < 5; k++)
          B.look(k % 2 ? '#5f2c23' : '#55271f', KIND.panel).box((w - 1.4) / 5 - 0.14, 7.4, 0.3, x + ((k - 2) * (w - 1.4)) / 5, 4.7, 0.08);
      B.look('#3d4a50', KIND.glass)
        .box(w - 1.2, 3.7, 0.2, x, 0.2, 0.1)
        .look('#5e5750', 0)
        .box(w - 1.2, 0.5, 0.6, x, 4.05, 0.2);
    }
    for (let i = 0; i <= n; i++) {
      const x = clamp(i * w, 0.6, e.l - 0.6);
      B.look(...(C as [any, any]))
        .box(1.05, H - 1.2, 1.05, x, -1, 3.1)
        .box(0.8, 1.1, 4.6, x, H - 2.6, 2.1)
        .box(0.55, 0.9, 1.2, x, H - 3.5, 1.8);
    }
    B.box(e.l, 0.9, 0.7, e.l / 2, H - 1.9, 3.1);
    brow(-0.4, e.l + 0.4, 0, H - 0.6, 3.1, 4.9);
    if (e.l > 60) {
      kerb(B, 0, e.l, 0, 8.5);
      for (let x = w * 1.5, i = 0; x < e.l - w; x += w * 2, i++) {
        const k = i % 3 === 1;
        if (k) {
          B.look('#4a3f39', 0).box(9.4, 0.5, 4.8, x, 0, 5.9).look('#55636a', KIND.glass).box(9.2, 3.8, 4.6, x, 0.4, 5.9);
          for (const q of [-4.6, -1.5, 1.5, 4.6]) B.look('#3b332f', 0).box(0.24, 3.9, 4.8, x + q, 0.4, 5.9);
          brow(x - 5.6, x + 5.6, 2.8, 4.7, 1.5, 6.6);
        } else {
          doors(B, x - 3, x + 3, 0.4, 9);
          brow(x - 4.8, x + 4.8, 0.2, 4.4, 1.4, 5.2);
        }
      }
    }
    B.pop();
  }
  const mid = along(main, main.l / 2, 2.2),
    w = 62;
  ctx.name(b.n2, mid[0], mid[1], y + H + 2, Math.atan2(main.n[0], main.n[1]), w, { board: 1 });
  {
    const r = random(9);
    for (let s = 14; s < main.l - 10; s += 6.6)
      if (r() > 0.4) {
        const p = along(main, s, 11.5);
        ctx.car(p[0], p[1], main.ry, r() < 0.7 ? 1 : 0);
      }
  }
  {
    const p = along(main, main.l * 0.42, 1);
    B.push(p[0], y + H + 2, p[1])
      .look('#e4e6e5', 0)
      .tube([0, 0, 0], [0, 9, 0], 0.08, 0.05, 6, false)
      .look('#c3202c', 0)
      .box(2.6, 1.7, 0.04, 1.35, 7.2, 0)
      .look('#1c3f94', 0)
      .box(1.3, 0.86, 0.06, 0.7, 8.04, 0)
      .pop();
  }
  return H + 3;
}
/** Terminal 2: a cream box with a violet mosaic band along the front and a rippling canopy on bent steel legs. */
function ss2(B: Shape, b, P: Plot, y: number, ctx) {
  const F = facing(P, 0, 1),
    L = F.L,
    h = F.W / 2,
    H = 17,
    W: Look = ['#ece5d6', KIND.panel];
  apron(B, P, y, H, W, ['#d8d2c4', 0], ctx, (e) => e.n[1] > 0.8);
  plant(B, P, y, H, null, 21, 16, ctx);
  B.push(F.c[0], y, F.c[1], F.ry);
  const z = h - 0.4;
  B.look(...(W as [any, any])).box(L - 0.6, H + 1.1, 1, 0, 0, z - 0.5);
  B.look('#5f58a6', KIND.stone).quad(
    [-L / 2 + 1, 6.6, z + 0.12],
    [L / 2 - 3.4, 6.6, z + 0.12],
    [L / 2 - 3.4, 15.6, z + 0.12],
    [-L / 2 + 1, 15.6, z + 0.12],
    [0, 0, L * 2.4, 0, L * 2.4, 22, 0, 22],
  );
  const r = random(31);
  for (let i = 0; i < 260; i++)
    B.look(['#4c4596', '#6f68b4', '#424c9c', '#857fc0'][i % 4], 0).box(
      0.5 + r() * 1.6,
      0.32,
      0.03,
      (r() - 0.5) * (L - 8) - 1.2,
      6.8 + r() * 8.2,
      z + 0.14,
    );
  curtain(B, -L / 2 + 4, L / 2 - 3.4, z + 0.05, 0, 4.7, DARK, ['#c9c4b8', 0], { su: 3.4, sy: 2.3 });
  doors(B, -L / 2 + 10, L / 2 - 10, z + 0.3, 32);
  B.look('#e4decf', KIND.panel).box(L * 0.42, 0.9, 6, -L * 0.22, 5, z + 3);
  kerb(B, -L / 2, L / 2, z, z + 9);
  const x0 = -L * 0.08,
    x1 = L / 2 + 6,
    f = (s: number, t: number): P3 => {
      const x = x0 + (x1 - x0) * s,
        d = 2.4 + 8 * (0.35 + 0.65 * min(1, s * 3)) * (1 - t);
      return [x, 5.7 + 0.95 * sin(s * 11) + 1.2 * sin(t * PI) - 0.5 * (1 - t), z + d];
    },
    n = ctx.lite ? 26 : 44;
  surf(B, f, n, 6, ['#b9c4c0', KIND.metal], { both: true, scale: [0.2, 0.2], back: ['#9fb0ab', 0] });
  B.look('#eceeec', 0);
  for (let i = 0; i <= n; i++) for (let j = 0; j < 6; j++) B.tube(f(i / n, j / 6), f(i / n, (j + 1) / 6), 0.07, 0.07, 4, false);
  for (let j = 0; j <= 6; j += 2) for (let i = 0; i < n; i++) B.tube(f(i / n, j / 6), f((i + 1) / n, j / 6), 0.09, 0.09, 4, false);
  for (let i = 1; i < 9; i++) {
    const s = i / 9,
      a = f(s, 0.16),
      m: P3 = [a[0], 3, a[2] + 0.5],
      g: P3 = [a[0], -0.4, a[2] - 0.7];
    B.look('#d9dcda', KIND.metal).tube(g, m, 0.34, 0.26, 8, false).tube(m, a, 0.26, 0.2, 8, false);
  }
  B.pop();
  rank(F, ctx, -L / 2 + 14, L / 2 - 10, h + 13, 3, 0.3);
  sign(ctx, F, '台北航空站 第二航站大廈|', L * 0.14, h + 0.05, y + 9.6, 34, { flat: 1, ink: '#e9ebee' });
  return H + 1;
}

// ---------- Kaohsiung ----------
/** The international terminal: long barrel vaults with round glazed ends, and a hall behind a deep flat brow with skylights in it. */
function kh1(B: Shape, b, P: Plot, y: number, ctx) {
  const W: Look = ['#dfe4e4', KIND.metal],
    rib: Look = ['#f2f4f3', 0],
    vault = (r: number) => curve(-r, r, 18, (z) => 8.6 + r * 0.62 * Math.sqrt(max(0, 1 - (z / (r * 1.001)) ** 2)));
  const wing = (a: number[], c: number[], r: number, ends: number[]) => {
    const l = hypot(c[0] - a[0], c[1] - a[1]),
      d = [(c[0] - a[0]) / l, (c[1] - a[1]) / l];
    B.push((a[0] + c[0]) / 2, y, (a[1] + c[1]) / 2, Math.atan2(-d[1], d[0]));
    const V = vault(r),
      h = l / 2,
      T = V[9][1];
    roof(B, V, -h, h, W, { t: 0.5 });
    for (const s of [1, -1]) {
      const z = s * (r - 0.3),
        q = (y0: number, y1: number, look: Look) => {
          B.look(...(look as [any, any]));
          s > 0
            ? B.quad([-h, y0, z], [h, y0, z], [h, y1, z], [-h, y1, z], [0, y0, l, y0, l, y1, 0, y1])
            : B.quad([h, y0, z], [-h, y0, z], [-h, y1, z], [h, y1, z], [0, y0, l, y0, l, y1, 0, y1]);
        };
      q(-1, 4.4, ['#c3c6c4', KIND.ramp]);
      q(4.4, 8.9, ['#5c8a94', KIND.glass]);
      B.look(...(rib as [any, any]))
        .box(l, 0.5, 0.8, 0, 4.2, z)
        .box(l, 0.7, 1.1, 0, 8.5, z);
      const n = round(l / 8);
      for (let i = 0; i <= n; i++) B.box(0.5, 9.4, 0.7, -h + 0.3 + ((l - 0.6) * i) / n, 0, z + s * 0.25);
    }
    {
      const n = round(l / 16);
      for (let i = 1; i < n; i++) {
        const x = -h + (l * i) / n;
        for (let k = 0; k < V.length - 1; k++)
          B.look(...(rib as [any, any])).tube([x, V[k][1] + 0.05, V[k][0]], [x, V[k + 1][1] + 0.05, V[k + 1][0]], 0.22, 0.22, 4, false);
      }
      B.look('#9fb4ba', KIND.glass)
        .box(l - 12, 0.8, 5.4, 0, T - 0.35, 0)
        .look(...(rib as [any, any]))
        .box(l - 11, 0.3, 0.5, 0, T + 0.1, 2.8)
        .box(l - 11, 0.3, 0.5, 0, T + 0.1, -2.8);
    }
    for (const s of ends) {
      const x = s * (h + 0.1);
      gable(B, V, x, s, -1, ['#e4e7e6', KIND.panel]);
      const G = V.filter((_, i) => i > 1 && i < V.length - 2).map(([z, v]) => [z * 0.86, (v - 8.6) * 0.86 + 8.6]);
      gable(B, G, x + s * 0.25, s, 5, TEAL);
      for (let k = 0; k < V.length - 1; k++)
        B.look(...(rib as [any, any])).tube(
          [x + s * 0.4, V[k][1] - 0.4, V[k][0]],
          [x + s * 0.4, V[k + 1][1] - 0.4, V[k + 1][0]],
          0.75,
          0.75,
          8,
          false,
        );
      for (let k = 0; k < G.length; k += 2) B.box(0.2, G[k][1] - 5, 0.2, x + s * 0.35, 5, G[k][0]);
      for (const v of [5, 8.6, 12, 15.4]) {
        const w = G.filter((p) => p[1] > v),
          z = w.length ? abs(w[0][0]) : 0;
        if (z) B.box(0.2, 0.22, z * 2, x + s * 0.35, v, 0);
      }
    }
    B.pop();
  };
  wing([-1112, 383], [-1118.6, 584], 16, [-1]);
  wing([-845.5, 392], [-852.5, 590], 16, [-1]);
  wing([-1134, 584], [-834, 591], 16.6, [1, -1]);
  const x0 = -1054.5,
    x1 = -912.5,
    c = [(x0 + x1) / 2, 645],
    a = 0.0345,
    L = x1 - x0,
    h = 38;
  B.push(c[0], y, c[1], -a);
  const V = curve(-h, h, 16, (z) => 15.5 + 7.5 * (1 - (z / h) ** 2)); // the hall
  roof(B, V, -L / 2, L / 2, W, { t: 0.8 });
  for (const s of [1, -1]) {
    gable(B, V, s * (L / 2 - 1.5), s, -1, ['#dadedd', KIND.panel]);
    for (let z = -30; z <= 30; z += 10) B.look(...(rib as [any, any])).box(0.5, under(V, z), 0.7, s * (L / 2 - 1.2), 0, z);
    B.look('#5c8a94', KIND.glass).box(0.2, 6, 56, s * (L / 2 - 1.3), 7, 0);
  }
  for (let i = 1; i < 8; i++) {
    const x = -L / 2 + (L * i) / 8;
    for (let k = 0; k < V.length - 1; k++)
      B.look(...(rib as [any, any])).tube([x, V[k][1], V[k][0]], [x, V[k + 1][1], V[k + 1][0]], 0.28, 0.28, 4, false);
  }
  curtain(B, -L / 2 + 2, L / 2 - 2, h - 2, 0, 15.4, ['#5b9298', KIND.glass], rib, { su: 4, sy: 3 });
  B.look('#d3d6d3', KIND.panel).box(L + 8, 1.6, 17, 0, 8.6, h + 6);
  for (let i = 0; i < 11; i++) {
    const x = -L / 2 + 6.5 + (i * (L - 13)) / 10;
    B.look('#eef0ee', 0)
      .box(7.4, 0.7, 8, x, 10.2, h + 6, 0.9)
      .look('#8fb0b2', KIND.glass)
      .box(6.4, 0.6, 6.8, x, 10.7, h + 6, 0.7)
      .box(5.8, 0.1, 6.4, x, 8.52, h + 6);
    B.look('#b3b1aa', KIND.stone).box(2, 9.6, 1.4, x + 6.4, -1, h - 0.6);
    B.look('#c9ccc8', 0).tube([x + 6.4, 5.6, h + 0.1], [x + 6.4, 8.7, h + 5.5], 0.3, 0.3, 7, false);
  }
  doors(B, -L / 2 + 6, L / 2 - 6, h - 1.7, 20);
  kerb(B, -L / 2, L / 2, h - 2, h + 12);
  B.pop();
  const F = {
    ...facing(P, 0, 1),
    c,
    ry: -a,
    face: -a,
    at: (x: number, z: number) => [c[0] + cos(a) * x - sin(a) * z, c[1] + sin(a) * x + cos(a) * z],
  } as Frame;
  rank(F, ctx, -L / 2 + 6, L / 2 - 6, h + 16, 2);
  sign(ctx, F, b.n2, 0, h + 14, y + 10, 58);
  return 24;
}
/** The domestic terminal: cream concrete in stepped decks, each with its long balcony. */
function kh2(B: Shape, b, P: Plot, y: number, ctx) {
  const W: Look = ['#eee5d0', KIND.ribbon],
    cap: Look = ['#f4ecd9', 0];
  apron(B, P, y, 9, W, cap, ctx);
  for (const h of [4.6, 8.7]) ledge(B, P, y + h, 0.6, 1.5, ['#f0e7d3', KIND.concrete], (e) => e.l > 12);
  const F = facing(P, 0, 1),
    at = (x0: number, x1: number, z0: number, z1: number, h0: number, h: number, look: Look) => {
      const Q = new Plot([
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
      ]);
      walls(B, Q, y + h0, null, () => [[h, look]], { ground: 1 });
      sheet(B, Q, y + h0 + h, () => 0, {
        over: 1.3,
        thick: 0.8,
        top: ['#b9b5a9', KIND.concrete],
        edge: ['#f4ecd9', 0],
        under: ['#d8cfbb', 0],
        step: 900,
      });
      return Q;
    };
  at(-600, -466, 657, 716, 9, 4.6, W);
  const Q = at(-588, -478, 664, 706, 13.6, 4.4, W);
  for (let x = -596; x < -468; x += 8)
    B.look('#f4ecd9', 0)
      .box(0.6, 9, 1.4, x, y + 5, 656.4)
      .box(0.6, 9, 1.4, x, y + 5, 716.6);
  at(-448, -392, 657, 661.5, 9, 3, W);
  plant(B, Q, y, 18, null, 3, 9, ctx);
  B.push(-530, y, 723, 0).look('#e9dfc9', KIND.concrete).box(112, 0.9, 10, 0, 5, 4.6);
  for (let x = -54; x <= 54; x += 12) B.look('#dcd2bd', KIND.concrete).box(0.9, 6, 0.9, x, -1, 8.6);
  curtain(B, -55, 55, 0.6, 0, 4.8, TEAL, ['#e9e2d2', 0], { su: 4, sy: 2.4 });
  doors(B, -50, 50, 0.9, 20);
  kerb(B, -56, 56, 0, 9.4);
  B.pop();
  const r = random(8);
  for (let x = -580; x < -480; x += 6.6) if (r() > 0.4) ctx.car(x, 736, 0, r() < 0.6 ? 1 : 0);
  ctx.name('高雄國際航空站|KAOHSIUNG INTERNATIONAL AIRPORT', -533, 718, y + 13.9, 0, 50, {});
  ctx.name('高雄|KAOHSIUNG', -533, 655.3, y + 9.2, PI, 30, { flat: 1, ink: '#5b4a34' });
  return 18;
}

// ---------- Taichung ----------
/** The international terminal: a dark grey hall on columns, pointed at its south end, under one long lopsided arch with its trusses showing. */
function mq1(B: Shape, b, P: Plot, y: number, ctx) {
  const F = facing(P, -0.9, -0.43),
    k = F.u[0] * P.d[0] + F.u[1] * P.d[1] > 0 ? 1 : -1,
    L = F.L,
    h = F.W / 2,
    e0 = 12.5,
    G: Look = ['#6d7379', KIND.metal],
    bar: Look = ['#4c5257', 0],
    hill = (x: number) => {
      const s = clamp((x + L / 2) / L, 0, 1),
        p = 0.4;
      return s < p ? 5 + 11.5 * sin(((s / p) * PI) / 2) : 2.5 + 14 * (0.5 + 0.5 * cos(((s - p) / (1 - p)) * PI));
    },
    H = (u: number, v: number) => hill(u * k) - 0.02 * abs(v);
  walls(B, P, y, H, (e) => [[[e0], e.l > 8 ? G : ['#7b8187', KIND.panel]]], { step: 7, ground: 9 });
  sheet(B, P, y + e0, H, {
    over: 3.4,
    thick: 1.3,
    top: ['#868c91', KIND.seam],
    edge: ['#9a9fa3', 0],
    under: ['#5d6368', KIND.panel],
    step: 9,
  });
  sheet(B, P, y + 7.6, () => 0, { thick: 1.2, top: ['#5d6368', 0], edge: ['#8a9095', 0], step: 900, over: 0.4 });
  const I = new Plot(grow(P.r, -8));
  walls(B, I, y, null, () => [[6.6, DARK]], {});
  ribs(B, P, y, -1, 7.6, null, 11, 1, 1, ['#8d9296', KIND.concrete], { out: -1.4 });
  sheet(B, new Plot(grow(P.r, 1.5)), y + 0.14, () => 0, { thick: 0.6, top: ['#b7b5ad', KIND.concrete], step: 900 });
  const far = P.e.filter((e) => e.n[0] * F.v[0] + e.n[1] * F.v[1] > 0.75 && e.l > 60).sort((a, c) => c.l - a.l)[0],
    X = (s: number) => {
      const p = along(far, s);
      return (p[0] - F.c[0]) * F.u[0] + (p[1] - F.c[1]) * F.u[1];
    },
    D = X(far.l) > X(0) ? 1 : -1,
    up = (s: number) => e0 + hill(X(s));
  B.push(far.p[0], y, far.p[1], far.ry);
  for (let s = 6; s < far.l - 4; s += 9) B.look('#565c61', 0).box(0.35, up(s) - 9.4, 0.5, s, 8.6, 0.15);
  for (const [q, w, v] of [
    [0.2, 22, 12],
    [0.44, 26, 12.4],
    [0.66, 20, 12],
    [0.84, 15, 11.6],
  ]) {
    const s = far.l * (D > 0 ? q : 1 - q);
    B.look('#40484d', 0)
      .box(w + 0.8, 3.5, 0.3, s, v - 0.25, 0.16)
      .look('#9fc3bd', KIND.glass)
      .box(w, 3, 0.2, s, v, 0.3);
  }
  {
    const n = ctx.lite ? 12 : 20,
      a = 4,
      c = far.l * 0.9,
      at = (i: number) => (D > 0 ? a + ((c - a) * i) / n : far.l - a - ((c - a) * i) / n),
      m = 5,
      o = (j: number) => -2 + (11.5 * j) / m,
      q = (i: number, j: number, d: number): P3 => [at(i), up(at(i)) + 1.7 + d - j * 0.28, o(j)];
    B.look(...(bar as [any, any])); // the open lattice over the front
    for (let i = 0; i <= n; i++)
      for (let j = 0; j < m; j++) {
        B.tube(q(i, j, 0), q(i, j + 1, 0), 0.16, 0.16, 4, false)
          .tube(q(i, j, -1.3), q(i, j + 1, -1.3), 0.11, 0.11, 4, false)
          .tube(q(i, j, j % 2 ? -1.3 : 0), q(i, j + 1, j % 2 ? 0 : -1.3), 0.08, 0.08, 4, false);
      }
    for (let j = 0; j <= m; j++)
      for (let i = 0; i < n; i++) {
        B.tube(q(i, j, 0), q(i + 1, j, 0), 0.13, 0.13, 4, false);
        if (!ctx.lite) B.tube(q(i, j, 0), q(i + 1, j, -1.3), 0.08, 0.08, 4, false);
      }
    for (let i = 1; i < n; i += 3) {
      const p = q(i, m, -0.4),
        d = at(i + 1.6) - at(i);
      B.look('#5a6065', 0)
        .tube([p[0] + d, 9, 0.2], p, 0.4, 0.26, 7, false)
        .tube([p[0] - d, 9, 0.2], p, 0.4, 0.26, 7, false);
    }
  }
  B.look('#c9c6bc', KIND.concrete).box(far.l * 0.8, 0.9, 8, far.l / 2, 5, 7);
  for (let s = far.l * 0.12; s < far.l * 0.9; s += 11) B.box(0.8, 6, 0.8, s, -1, 10);
  B.pop();
  {
    const s = X(0) > X(far.l) ? far.l * 0.13 : far.l * 0.87,
      p = along(far, s, 1.5);
    ctx.name('臺中國際機場|TAICHUNG AIRPORT', p[0], p[1], y + up(s) + 1.4, F.face, 40, { ink: '#1f9fb0' });
  }
  rank(F, ctx, -L * 0.36, L * 0.3, h + 14, 4, 0.5);
  return e0 + 17;
}
/** The domestic terminal: a long glass front whose roof sweeps up into a point at its north end. */
function mq2(B: Shape, b, P: Plot, y: number, ctx) {
  const F = facing(P, -0.9, -0.43),
    W: Look = ['#c9c5ba', KIND.panel],
    inv = (p) => [(p[0] - F.c[0]) * F.u[0] + (p[1] - F.c[1]) * F.u[1], (p[0] - F.c[0]) * F.v[0] + (p[1] - F.c[1]) * F.v[1]],
    far = P.e.filter((e) => e.n[0] * F.v[0] + e.n[1] * F.v[1] > 0.75).sort((a, c) => c.l - a.l)[0],
    X = [inv(far.p)[0], inv(far.q)[0]].sort((a, c) => a - c),
    z1 = max(inv(far.p)[1], inv(far.q)[1]) - 0.5,
    z0 = -F.W / 2 + 1,
    [xa, xb] = X,
    low = 11.5;
  const wing = new Plot([F.at(-F.L / 2 + 1, z0), F.at(xa, z0), F.at(xa, z0 + 20), F.at(-F.L / 2 + 1, z0 + 20)]);
  apron(B, wing, y, 8, ['#d3cfc4', KIND.ribbon], ['#e2dfd5', 0], ctx);
  B.push(F.c[0], y, F.c[1], F.ry);
  const zp = z1 - 12,
    top = (x: number, z: number) => {
      const k = clamp(1 - (x - xa) / 62, 0, 1),
        q = abs(z - zp) / (z > zp ? 13 : z1 - z0),
        s = max(0, 1 - q);
      return low + 15 * k ** 2.6 * (0.25 + 0.75 * s * s) - 1.2 * clamp((x - xa) / (xb - xa), 0, 1);
    },
    over = 1.8,
    f = (s: number, t: number): P3 => {
      const x = xa - over + (xb - xa + 2 * over) * s ** 1.5,
        z = z1 + over - (z1 - z0 + 2 * over) * t ** 1.2;
      return [x, top(max(x, xa), clamp(z, z0, z1)) + 0.9, z];
    };
  surf(B, f, 26, 14, ['#aeb4b6', KIND.seam]);
  surf(
    B,
    (s, t) => {
      const p = f(s, 1 - t);
      return [p[0], p[1] - 0.8, p[2]];
    },
    26,
    14,
    ['#c5c4bc', KIND.panel],
  );
  for (const [q, n] of [
    [(k: number) => f(k, 0), 26],
    [(k: number) => f(k, 1), 26],
    [(k: number) => f(0, k), 14],
    [(k: number) => f(1, k), 14],
  ] as any)
    for (let i = 0; i < n; i++) {
      const A = q(i / n),
        C = q((i + 1) / n),
        d = (p, v: number): P3 => [p[0], p[1] + v, p[2]];
      B.look('#dcd9cf', 0).quad(d(A, -0.85), d(C, -0.85), d(C, 0.05), d(A, 0.05)).quad(d(C, -0.85), d(A, -0.85), d(A, 0.05), d(C, 0.05));
    }
  const strip = (x0: number, x1: number, z: number, lo: number, look: Look, side: number, n = 14) => {
    B.look(...(look as [any, any]));
    for (let i = 0; i < n; i++) {
      const a = x0 + ((x1 - x0) * i) / n,
        c = x0 + ((x1 - x0) * (i + 1)) / n,
        A = top(a, z) + 0.2,
        C = top(c, z) + 0.2;
      side > 0
        ? B.quad([a, lo, z], [c, lo, z], [c, C, z], [a, A, z], [a, lo, c, lo, c, C, a, A])
        : B.quad([c, lo, z], [a, lo, z], [a, A, z], [c, C, z], [c, lo, a, lo, a, A, c, C]);
    }
  };
  const mid = xa + 38;
  strip(xa, mid, z1, -1, W, 1);
  strip(mid, xb, z1, 1, ['#5b86a0', KIND.glass], 1);
  strip(xa, xb, z0, 4.4, ['#d3cfc4', KIND.ribbon], -1);
  B.look('#c9c6bb', KIND.ramp).quad([xb, -1, z0], [xa, -1, z0], [xa, 4.4, z0], [xb, 4.4, z0], [xb, 0, xa, 0, xa, 5.4, xb, 5.4]);
  for (const s of [-1, 1]) {
    const x = s < 0 ? xa : xb,
      line = curve(z0, z1, 16, (z) => top(x, z) + 0.2);
    gable(B, line, x, s, -1, W);
  }
  B.look('#40515a', KIND.glass);
  for (const z of [z1 - 7, z1 - 16, z1 - 25]) B.box(0.2, 1.7, 4.4, xa - 0.05, 8.2, z);
  for (const x of [xa + 8, xa + 22]) B.box(6, 1.7, 0.2, x, 7.4, z1 + 0.05).box(6, 1.7, 0.2, x, 3.2, z1 + 0.05);
  B.look('#8d9390', KIND.metal).box(4.4, 0.4, z1 - z0 - 8, xa - 2.1, 4.8, (z0 + z1) / 2);
  B.look('#e6ebea', 0);
  for (let x = mid; x <= xb + 0.1; x += (xb - mid) / round((xb - mid) / 4)) B.box(0.2, top(x, z1), 0.35, x, 0, z1 + 0.15);
  for (const v of [3.6, 6, 8.4]) B.box(xb - mid, 0.18, 0.3, (mid + xb) / 2, v, z1 + 0.15);
  B.look('#c9d3d2', 0).box(xb - mid - 4, 0.35, 6, (mid + xb) / 2, 4, z1 + 3);
  for (let x = mid + 5; x < xb - 4; x += 9) B.tube([x, -0.5, z1 + 5.4], [x, 4, z1 + 5.4], 0.17, 0.17, 8, false);
  doors(B, mid + 4, xb - 4, z1 + 0.2, 20);
  kerb(B, xa, xb, z1, z1 + 7);
  B.pop();
  sign(ctx, F, '台中航空站|TAICHUNG AIRPORT', (mid + xb) / 2, z1 + 0.6, y + low + 0.4, 50, { ink: '#1d2430' });
  rank(F, ctx, mid, xb - 4, z1 + 10, 6);
  return low + 15;
}

// ---------- Tainan, Chiayi ----------
/** Tainan: terracotta tile with white bands, and in the middle a white pylon with a round window between two rising glass wings. */
function nn(B: Shape, b, P: Plot, y: number, ctx) {
  const BR: Look = ['#b5745a', KIND.stone],
    WH: Look = ['#e6e6e0', KIND.panel],
    H = 10.4,
    white: Look = ['#eceeec', 0];
  walls(
    B,
    P,
    y,
    null,
    () => [
      [3.7, ['#d9d6cd', KIND.stone]],
      [4.7, WH],
      [8.8, BR],
      [9.5, WH],
      [H, BR],
    ],
    {},
  );
  sheet(B, P, y + H, () => 0, { top: ['#a9a69e', KIND.concrete], step: 900, thick: 0.2, edge: white });
  parapet(B, P, y, H, 0.7, WH as any, ['#f0f1ee', 0]);
  plant(B, P, y, H, null, 5, 9, ctx);
  for (const e of P.e) {
    B.push(e.p[0], y, e.p[1], e.ry);
    const n = Math.floor((e.l - 3) / 3.4);
    for (let i = 0; i < n; i++) {
      const x = e.l / 2 + (i - (n - 1) / 2) * 3.4;
      B.look('#e9e9e3', 0).box(1.7, 1.6, 0.14, x, 5.7, 0.04).look('#3c4d55', KIND.glass).box(1.35, 1.25, 0.2, x, 5.87, 0.05);
      if (i % 2) B.look('#3c4d55', KIND.glass).box(4.2, 2.3, 0.14, x, 0.9, 0.04);
    }
    B.pop();
  }
  const e = P.e.filter((q) => q.n[0] > 0.8).sort((a, c) => c.l - a.l)[0],
    m = e.l / 2 - 3,
    R = 5,
    c = 14.6;
  B.push(e.p[0], y, e.p[1], e.ry);
  B.look(...(WH as [any, any]))
    .box(R * 2.1, c + 0.4, 3, m, 0, 0.2)
    .tube([m, c, -1.4], [m, c, 1.8], R * 1.05, R * 1.05, 40)
    .look('#d4d9d7', KIND.panel)
    .tube([m, c, 1.8], [m, c, 1.86], R * 0.9, R * 0.9, 40)
    .look('#8c9694', 0);
  const ring = (q: number, w: number) => {
    for (let i = 0; i < 36; i++) {
      const p = (k: number): P3 => [m + cos((k / 18) * PI) * q, c + sin((k / 18) * PI) * q, 1.95];
      B.tube(p(i), p(i + 1), w, w, 5, false);
    }
  };
  ring(R * 0.9, 0.16);
  ring(R * 0.56, 0.12);
  ring(R * 0.16, 0.12);
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    for (const d of [-0.18, 0.18])
      B.tube(
        [m + cos(a + d) * R * 0.2, c + sin(a + d) * R * 0.2, 1.95],
        [m + cos(a + d * 0.3) * R * 0.88, c + sin(a + d * 0.3) * R * 0.88, 1.95],
        0.1,
        0.1,
        5,
        false,
      );
  }
  for (const [s, w, hi] of [
    [-1, 11.5, 18.4],
    [1, 11.5, 16.4],
  ]) {
    const x0 = m + s * R * 1.05,
      x1 = x0 + s * w,
      a = min(x0, x1),
      d = max(x0, x1),
      ya = s < 0 ? hi : 13.4,
      yd = s < 0 ? 13.4 : hi,
      q = (z: number, k: number, look: Look) => {
        B.look(...(look as [any, any]));
        k > 0
          ? B.quad([a, H, z], [d, H, z], [d, yd, z], [a, ya, z], [0, 0, w, 0, w, yd - H, 0, ya - H])
          : B.quad([d, H, z], [a, H, z], [a, ya, z], [d, yd, z], [0, 0, w, 0, w, ya - H, 0, yd - H]);
      };
    q(-0.3, 1, ['#4a76a8', KIND.glass]);
    q(-17, -1, ['#4a76a8', KIND.glass]);
    const xo = x1,
      yo = hi;
    B.look(...(WH as [any, any]));
    s > 0
      ? B.quad([xo, H, -0.3], [xo, H, -17], [xo, yo, -17], [xo, yo, -0.3])
      : B.quad([xo, H, -17], [xo, H, -0.3], [xo, yo, -0.3], [xo, yo, -17]);
    B.look('#e9ebe9', 0);
    for (const [z, t] of [[0.6, 0.9]]) {
      B.quad([a - 0.6, ya + t - 0.1, z], [d + 0.6, yd + t - 0.1, z], [d + 0.6, yd + t - 0.1, -17.8], [a - 0.6, ya + t - 0.1, -17.8])
        .quad([a - 0.6, ya - 0.1, z], [d + 0.6, yd - 0.1, z], [d + 0.6, yd + t - 0.1, z], [a - 0.6, ya + t - 0.1, z])
        .quad([d + 0.6, yd - 0.1, -17.8], [a - 0.6, ya - 0.1, -17.8], [a - 0.6, ya + t - 0.1, -17.8], [d + 0.6, yd + t - 0.1, -17.8])
        .quad([a - 0.6, ya - 0.1, -17.8], [d + 0.6, yd - 0.1, -17.8], [d + 0.6, yd - 0.1, z], [a - 0.6, ya - 0.1, z]);
    }
    for (let i = 1; i < 4; i++) {
      const x = a + ((d - a) * i) / 4;
      B.box(0.22, ya + ((yd - ya) * i) / 4 - H, 0.3, x, H, -0.2);
    }
  }
  B.look('#dfe2df', KIND.panel).box(e.l * 0.72, 0.9, 9, m, 4.4, 4.4);
  for (let x = m - e.l * 0.33; x <= m + e.l * 0.34; x += e.l * 0.11) B.look('#cfd2cd', KIND.panel).box(0.9, 5.4, 0.9, x, -1, 8);
  curtain(B, m - 14, m + 14, 0.15, 0, 4.3, DARK, white, { su: 3.5, sy: 2.1 });
  doors(B, m - 10, m + 10, 0.4, 9);
  kerb(B, m - 22, m + 22, 0, 9.5);
  for (let x = m + 24; x < e.l + 16; x += 5.5)
    B.look('#2653b8', 0).tube([x, -0.5, 6], [x, 3.7, 6], 0.24, 0.24, 10, false).look('#cfd4d2', KIND.metal).box(5.6, 0.28, 5, x, 3.7, 6);
  {
    const w = 5,
      n = 7,
      x0 = m - 24,
      z0 = 17;
    for (let i = 0; i < n; i++) {
      surf(
        B,
        (s, t) => {
          const a = t * PI * 0.62;
          return [x0 + (i + s) * w, 0.5 + 3.4 * sin(a) + 0.35 * sin(s * PI) * sin(a), z0 + 2.4 - 4.9 * cos(a) - 0];
        },
        5,
        10,
        ['#efece0', 0],
        { both: true },
      );
    }
    for (let i = 0; i <= n; i++) {
      const p = (k: number): P3 => {
        const a = k * PI * 0.62;
        return [x0 + i * w, 0.4 + 3.5 * sin(a), z0 + 2.4 - 5 * cos(a)];
      };
      for (let k = 0; k < 8; k++) B.look('#6d7f9d', 0).tube(p(k / 8), p((k + 1) / 8), 0.14, 0.14, 6, false);
      B.tube([x0 + i * w, -0.5, z0 + 3.2], [x0 + i * w, 3.8, z0 + 3.2], 0.13, 0.13, 6, false);
    }
  } // the taxi shelter: one membrane over seven hoops
  {
    const x = m + 20,
      z = 19;
    for (let i = 0; i < 7; i++) {
      const q = (k: number): P3 => [x + (i - 3) * 0.24 * sin(k * PI) + 0.5 * sin(k * 6), k * 9, z + 0.3 * cos(k * 5 + i)];
      for (let k = 0; k < 9; k++) B.look('#c2262f', 0).tube(q(k / 9), q((k + 1) / 9), 0.09, 0.09, 5, false);
    }
  }
  B.pop();
  const p = along(e, m, 9.2),
    k = along(e, m, 14);
  ctx.name(b.n2, p[0], p[1], y + 4.6, Math.atan2(e.n[0], e.n[1]), 27, {});
  for (let s = -20; s < 16; s += 6.4) {
    const q = along(e, m + s, 17.4);
    ctx.car(q[0], q[1], e.ry, 1);
  }
  return c + R;
}
/** Chiayi: a low cream building behind an orange tiled band, a second step above it, and a square tower with a dark slot. */
function ku(B: Shape, b, P: Plot, y: number, ctx) {
  const F = facing(P, 1, 0),
    L = F.L,
    h = F.W / 2,
    T: Look = ['#d8d0bb', KIND.stone];
  B.push(F.c[0], y, F.c[1], F.ry);
  B.look(...(T as [any, any]))
    .box(L, 6.2, F.W - 5, 0, -1, -2.5)
    .look('#a9a69e', KIND.concrete)
    .box(L - 0.8, 0.1, F.W - 6, 0, 5.2, -2.5);
  curtain(B, -L / 2 + 1, L * 0.3, h - 4.9, 0, 3.6, DARK, ['#b9b3a2', 0], { su: 2.6, sy: 1.8 });
  doors(B, -L / 2 + 6, L * 0.26, h - 4.7, 14);
  const x0 = -L / 2 - 1,
    x1 = L * 0.32;
  B.look('#e08a4c', KIND.seam)
    .quad([x0, 3.7, h + 1.4], [x1, 3.7, h + 1.4], [x1, 5.7, h - 0.4], [x0, 5.7, h - 0.4], [0, 0, x1 - x0, 0, x1 - x0, 2.7, 0, 2.7])
    .look('#f3ead6', 0)
    .box(x1 - x0, 0.28, 0.2, (x0 + x1) / 2, 3.5, h + 1.4)
    .box(x1 - x0, 0.28, 0.5, (x0 + x1) / 2, 5.6, h - 0.5)
    .look('#c9c1ad', KIND.concrete)
    .box(x1 - x0, 0.3, 7, (x0 + x1) / 2, 3.4, h - 2.2)
    .box(x1 - x0, 0.2, 5, (x0 + x1) / 2, 5.4, h - 3);
  for (let x = x0 + 2; x < x1; x += 6) B.look('#cfc7b2', KIND.stone).box(0.7, 4.6, 0.7, x, -1, h + 0.5);
  kerb(B, x0, L / 2, h - 5, h + 2.2);
  B.look(...(T as [any, any]))
    .box(L * 0.52, 4.6, F.W - 12, L * 0.06, 5, -2.6)
    .look('#55707a', KIND.glass)
    .box(L * 0.2, 1.9, 0.2, -L * 0.07, 6.1, h - 8.5)
    .box(L * 0.16, 1.9, 0.2, L * 0.16, 6.1, h - 8.5);
  {
    const a = -L * 0.22,
      c = L * 0.34,
      z = h - 7;
    B.look('#b9a283', KIND.panel)
      .quad([a, 8.6, z + 0.6], [c, 8.6, z + 0.6], [c + 0.8, 10.8, z + 1.6], [a - 0.8, 10.8, z + 1.6])
      .look('#e9e2d0', 0)
      .box(c - a + 2.4, 0.5, F.W - 9, (a + c) / 2, 10.7, -2.5)
      .look('#8f8a7e', 0)
      .box(c - a, 0.3, F.W - 11, (a + c) / 2, 8.4, -2.5);
  }
  B.look('#e3ddcb', KIND.concrete).box(L * 0.2, 2.4, 9, -L * 0.33, 5.2, -4);
  for (let i = 0; i < 8; i++) B.box(0.3, 1, 0.3, -L * 0.42 + i * L * 0.026, 7.6, 0.4);
  B.box(L * 0.2, 0.2, 0.4, -L * 0.33, 8.6, 0.4);
  {
    const x = L * 0.4;
    B.look('#dcd5c2', KIND.stone)
      .box(8, 17.5, 8, x, -1, h - 5.5)
      .look('#3b444a', KIND.panel)
      .box(2.6, 12, 0.3, x + 1.8, 3.6, h - 1.5)
      .look('#b49a6e', KIND.metal)
      .box(4.4, 6.4, 0.3, x - 1.6, 3, h - 1.45)
      .look('#efe9da', 0)
      .box(8.6, 0.5, 8.6, x, 16.5, h - 5.5)
      .look('#2f4f86', 0)
      .box(1.5, 1.7, 0.2, x - 1.6, 5.6, h - 1.25);
    for (const q of [-1, 1]) B.look('#7f8a86', 0).tube([x - 6 + q, 10, h - 9], [x - 6 + q, 15.5, h - 9], 0.09, 0.09, 5, false);
    for (let k = 0; k < 4; k++) B.box(2, 0.1, 0.1, x - 6, 11 + k * 1.4, h - 9);
  }
  B.look('#c9c6bb', KIND.ramp)
    .quad(
      [L / 2, -0.2, -h - 0.05],
      [-L / 2, -0.2, -h - 0.05],
      [-L / 2, 4.2, -h - 0.05],
      [L / 2, 4.2, -h - 0.05],
      [0, 0, L, 0, L, 4.4, 0, 4.4],
    )
    .look('#e08a4c', KIND.seam)
    .box(L, 0.9, 0.5, 0, 4.2, -h - 0.2)
    .look('#cfd2cd', KIND.metal)
    .box(L * 0.5, 0.25, 6, -L * 0.1, 3.4, -h - 3);
  for (let x = -L * 0.33; x < L * 0.15; x += 7) B.look('#9aa3a4', 0).tube([x, -0.5, -h - 5.6], [x, 3.4, -h - 5.6], 0.13, 0.13, 6, false);
  B.pop();
  sign(ctx, F, '嘉義航空站|CHIAYI AIRPORT', L * 0.06, h - 5.6, y + 7.75, 20, { flat: 1, ink: '#f0b52a' });
  rank(F, ctx, -L / 2, L * 0.3, h + 5, 2, 0.5);
  return 16.5;
}

// ---------- Hualien, Taitung, Penghu ----------
/** Hualien: one low gable after another along the apron, a white grid with blue glass under them, and three great eaves on stone piers towards the town. */
function yu(B: Shape, b, P0: Plot, y: number, ctx) {
  const n0 = P0.r.length,
    P = new Plot(P0.r.filter((_, i) => P0.e[i].l > 5.5 || P0.e[(i + n0 - 1) % n0].l > 5.5)); // without the round foot of the control tower
  const F = facing(P, -0.9, -0.44),
    k = F.u[0] * P.d[0] + F.u[1] * P.d[1] > 0 ? 1 : -1,
    w = 41,
    e0 = 11.5,
    r = 4.8,
    gab = (u: number) => {
      const q = ((((u + P.L / 2) % w) + w) % w) / w;
      return r * (1 - abs(2 * q - 1));
    },
    cut = { u: [] as number[], v: [] };
  for (let a = -P.L / 2 - w; a < P.L / 2 + 14; a += w / 2) cut.u.push(a);
  const top: Look = ['#7f8a90', KIND.seam],
    white: Look = ['#dfe2e0', 0],
    stone: Look = ['#b4b7b3', KIND.stone];
  const inv = (p) => [(p[0] - F.c[0]) * F.u[0] + (p[1] - F.c[1]) * F.u[1], (p[0] - F.c[0]) * F.v[0] + (p[1] - F.c[1]) * F.v[1]],
    wide = (e) => e.l > 6;
  walls(
    B,
    P,
    y,
    gab,
    (e) =>
      wide(e)
        ? [
            [4.2, e.n[0] > 0.8 ? ['#d3d5d1', KIND.ramp] : stone],
            [[e0], ['#5f93a6', KIND.glass]],
          ]
        : [[[e0], stone]],
    { cut },
  );
  sheet(B, P, y + e0, gab, { over: 2.6, thick: 0.8, top, edge: white, under: ['#cfd2cf', KIND.panel], turn: true, cut });
  ribs(B, P, y, 0, e0 - 0.4, gab, 5.1, 0.7, 0.9, white, { ok: wide, out: 0.2 });
  for (const v of [4.2, 7.6, 10.8]) ledge(B, P, y + v, 0.5, 0.55, white, wide);
  {
    const n = Math.floor(P.L / w);
    for (let i = 0; i < n; i++) {
      const u = -P.L / 2 + w * (i + 0.5),
        [x, z] = P.at(u, 0);
      if (!P.has(x, z)) continue;
      B.push(x, y + e0 + r, z, P.ry)
        .look('#d8dcdb', 0)
        .box(3.2, 1, F.W * 0.5, 0, -0.3, 0)
        .look('#7fa3b0', KIND.glass)
        .box(2.6, 0.5, F.W * 0.48, 0, 0.6, 0, 0.6)
        .pop();
    }
  }
  const town = P.e.filter((e) => e.n[0] * F.v[0] + e.n[1] * F.v[1] > 0.9 && e.l > 20).sort((a, c) => inv(c.p)[1] - inv(a.p)[1])[0],
    m = (inv(town.p)[0] + inv(town.q)[0]) / 2,
    z1 = inv(town.p)[1];
  B.push(F.c[0], y, F.c[1], F.ry);
  const eaves = (x: number, half: number, lo: number, hi: number, z0: number, z2: number) => {
    for (const s of [1, -1]) {
      const a: P3 = [x, hi, z2],
        c: P3 = [x + s * half, lo, z2],
        d: P3 = [x + s * half, lo, z0],
        e: P3 = [x, hi, z0],
        l = hypot(half, hi - lo),
        dn = (p: P3): P3 => [p[0], p[1] - 0.9, p[2]],
        u = [0, 0, 0, l, z2 - z0, l, z2 - z0, 0];
      B.look(...(top as [any, any]));
      s > 0 ? B.quad(a, c, d, e, u) : B.quad(c, a, e, d, [0, l, 0, 0, z2 - z0, 0, z2 - z0, l]);
      B.look('#c3c5bf', KIND.panel);
      s > 0 ? B.quad(dn(c), dn(a), dn(e), dn(d)) : B.quad(dn(a), dn(c), dn(d), dn(e));
      B.look(...(white as [any, any]));
      s > 0 ? B.quad(dn(a), dn(c), c, a).quad(dn(c), dn(d), d, c) : B.quad(dn(c), dn(a), a, c).quad(dn(d), dn(c), c, d);
      s > 0 ? B.quad(dn(d), dn(e), e, d) : B.quad(dn(e), dn(d), d, e);
    }
  };
  const under_ = (x: number, half: number, lo: number, hi: number, z: number) => {
    const u = half - 4,
      line = (x0: number) => hi - ((hi - lo) * abs(x0 - x)) / half - 1;
    for (const s of [1, -1]) {
      const a = min(x, x + s * u),
        c = max(x, x + s * u);
      B.look('#5f93a6', KIND.glass).quad(
        [a, 4.2, z],
        [c, 4.2, z],
        [c, line(c), z],
        [a, line(a), z],
        [a, 0, c, 0, c, line(c) - 4, a, line(a) - 4],
      );
    }
    for (let q = -u; q <= u + 0.1; q += u / 4) {
      B.look(...(stone as [any, any])).box(1.5, line(x + q) + 1.2, 1.5, x + q, -1, z + 5.6);
      B.look(...(white as [any, any])).box(0.4, line(x + q) - 4, 0.4, x + q, 4, z + 0.2);
    }
    for (const v of [4.2, 8.2]) B.look(...(white as [any, any])).box(u * 2, 0.7, 5.6, x, v, z + 2.6);
    curtain(B, x - u, x + u, z, 0, 4.2, DARK, white, { su: 3.4, sy: 2.1 });
  };
  eaves(m, 33, 12.4, 22.5, z1 - 34, z1 + 10);
  under_(m, 33, 12.4, 22.5, z1 + 0.6);
  for (const s of [1, -1]) {
    eaves(m + s * 45, 21, 12, 17.4, z1 - 24, z1 + 3);
    under_(m + s * 45, 21, 12, 17.4, z1 - 6.4);
  }
  doors(B, m - 26, m + 26, z1 + 0.9, 14);
  kerb(B, m - 60, m + 60, z1 - 6, z1 + 11);
  for (let i = 0; i < 9; i++) {
    const x = m - 44 + i * 11,
      z = z1 + 15 + (i % 2) * 1.5,
      H = 8.5 + ((i * 7) % 4) * 0.6;
    for (let q = 0; q < 6; q++)
      B.look('#9a958a', 0).tube(
        [x + (0.12 * q * q) / 9, (H * q) / 6 - 0.3, z],
        [x + (0.12 * (q + 1) ** 2) / 9, (H * (q + 1)) / 6, z],
        0.24 - q * 0.02,
        0.22 - q * 0.02,
        7,
        false,
      );
    for (let q = 0; q < 11; q++) {
      const a = q * 0.571 * 1.0,
        p = (t: number): P3 => [x + 0.5 + cos(a) * 3.1 * t, H + 1.5 * t - 2.6 * t * t, z + sin(a) * 3.1 * t],
        o = [-sin(a) * 0.42, cos(a) * 0.42];
      for (let t = 0; t < 4; t++) {
        const A = p(t / 4),
          C = p((t + 1) / 4),
          n0 = t ? 1 : 0.3,
          n1 = t > 2 ? 0.1 : 1;
        B.look(q % 2 ? '#3f6a2c' : '#4b7a33', 0)
          .quad(
            [A[0] - o[0] * n0, A[1] - 0.2, A[2] - o[1] * n0],
            [A[0], A[1], A[2]],
            [C[0], C[1], C[2]],
            [C[0] - o[0] * n1, C[1] - 0.2, C[2] - o[1] * n1],
          )
          .quad(
            [A[0], A[1], A[2]],
            [A[0] + o[0] * n0, A[1] - 0.2, A[2] + o[1] * n0],
            [C[0] + o[0] * n1, C[1] - 0.2, C[2] + o[1] * n1],
            [C[0], C[1], C[2]],
          )
          .quad(
            [A[0], A[1] - 0.02, A[2]],
            [A[0] - o[0] * n0, A[1] - 0.22, A[2] - o[1] * n0],
            [C[0] - o[0] * n1, C[1] - 0.22, C[2] - o[1] * n1],
            [C[0], C[1] - 0.02, C[2]],
          )
          .quad(
            [A[0] + o[0] * n0, A[1] - 0.22, A[2] + o[1] * n0],
            [A[0], A[1] - 0.02, A[2]],
            [C[0], C[1] - 0.02, C[2]],
            [C[0] + o[0] * n1, C[1] - 0.22, C[2] + o[1] * n1],
          );
      }
    }
  } // the palms before the door
  B.pop();
  rank(F, ctx, m - 40, m + 40, z1 + 12.4, 3, 0.4);
  sign(ctx, F, b.n2, m, z1 + 7.5, y + 3.7, 36, { flat: 1 });
  return 22;
}
/** Taitung: a low arcade under a dark tiled skirt, a wide flat-topped arch of blue windows over it, and a two-storey concrete deck towards the apron. */
function fn(B: Shape, b, P: Plot, y: number, ctx) {
  const F = facing(P, 0.78, 0.62),
    L = F.L,
    h = F.W / 2,
    tile: Look = ['#5c6068', KIND.seam],
    white: Look = ['#edefee', 0],
    stone: Look = ['#a99c93', KIND.stone];
  B.push(F.c[0], y, F.c[1], F.ry);
  B.look('#cfc9bb', KIND.panel)
    .box(L - 1, 8, F.W - 9, 0, -1, -0.5)
    .look('#a5a49d', KIND.concrete)
    .box(L - 2, 0.12, F.W - 10, 0, 7, -0.5);
  {
    const z0 = h - 5,
      x0 = -L / 2 - 2,
      x1 = L / 2 + 2;
    curtain(B, -L / 2 + 1, L / 2 - 1, z0 + 0.1, 0, 4, DARK, ['#4b4f52', 0], { su: 3, sy: 2 });
    for (let x = -L / 2 + 0.6; x < L / 2; x += 8.6)
      B.look(...(stone as [any, any]))
        .box(1, 5, 1, x, -1, h + 0.6)
        .look('#e4e2da', KIND.stone)
        .box(1.1, 0.6, 1.1, x, 3.4, h + 0.6);
    B.look(...(tile as [any, any])).quad(
      [x0, 4.7, h + 3.2],
      [x1, 4.7, h + 3.2],
      [x1, 8.2, h - 7],
      [x0, 8.2, h - 7],
      [0, 0, L + 4, 0, L + 4, 11, 0, 11],
    );
    for (const s of [1, -1]) {
      const x = s > 0 ? x1 : x0;
      B.look('#d9dbd8', KIND.panel);
      s > 0
        ? B.quad([x, 4.2, h + 3.2], [x, 4.2, h - 7], [x, 8.2, h - 7], [x, 4.7, h + 3.2])
        : B.quad([x, 4.2, h - 7], [x, 4.2, h + 3.2], [x, 4.7, h + 3.2], [x, 8.2, h - 7]);
    }
    B.look(...(white as [any, any]))
      .box(L + 4.2, 0.65, 0.3, 0, 4.1, h + 3.2)
      .box(L + 4.2, 0.35, 0.6, 0, 8.1, h - 7)
      .look('#dcdedb', KIND.panel)
      .box(L + 4, 0.2, 8, 0, 4, h - 0.9);
    kerb(B, -L / 2, L / 2, z0, h + 4);
    doors(B, -L / 2 + 4, L / 2 - 4, z0 + 0.3, 13);
  }
  {
    const a = -L * 0.42,
      c = L * 0.16,
      w = c - a,
      V = [
        [0, 7.6],
        [0.02, 10],
        [0.2, 12.2],
        [0.4, 13.6],
        [0.6, 13.6],
        [0.8, 12.2],
        [0.98, 10],
        [1, 7.6],
      ].map(([q, v]) => [a + w * q, v]),
      zf = h - 5.6,
      zb = -h + 12;
    for (let i = 0; i < V.length - 1; i++) {
      const [p, q] = [V[i], V[i + 1]];
      B.look('#d5dad9', KIND.seam)
        .quad(
          [p[0], p[1] + 0.7, zf + 1.4],
          [q[0], q[1] + 0.7, zf + 1.4],
          [q[0], q[1] + 0.7, zb],
          [p[0], p[1] + 0.7, zb],
          [0, 0, 8, 0, 8, 30, 0, 30],
        )
        .look(...(white as [any, any]))
        .quad([p[0], p[1] - 0.3, zf + 1.4], [q[0], q[1] - 0.3, zf + 1.4], [q[0], q[1] + 0.7, zf + 1.4], [p[0], p[1] + 0.7, zf + 1.4])
        .quad([q[0], q[1] - 0.3, zf + 1.4], [p[0], p[1] - 0.3, zf + 1.4], [p[0], p[1] - 0.3, zf], [q[0], q[1] - 0.3, zf])
        .look('#4f86ad', KIND.glass)
        .quad([p[0], 7.4, zf], [q[0], 7.4, zf], [q[0], q[1], zf], [p[0], p[1], zf], [p[0], 0, q[0], 0, q[0], q[1] - 7, p[0], p[1] - 7])
        .quad(
          [q[0], 7, zb],
          [p[0], 7, zb],
          [p[0], p[1] + 0.7, zb],
          [q[0], q[1] + 0.7, zb],
          [q[0], 0, p[0], 0, p[0], p[1] - 7, q[0], q[1] - 7],
        );
      B.look(...(white as [any, any]))
        .box(0.9, p[1] - 7, 0.9, p[0], 7, zf + 0.6)
        .box(0.12, (p[1] + q[1]) / 2 - 7.4, 0.2, (p[0] + q[0]) / 2, 7.4, zf + 0.1);
    }
    B.box(0.9, 1, 0.9, c, 7, zf + 0.6)
      .box(w, 0.5, 0.8, (a + c) / 2, 7.3, zf + 0.5)
      .box(w, 0.14, 0.2, (a + c) / 2, 9.8, zf + 0.12);
  } // the clerestory
  {
    const x = L * 0.34,
      w = 8.5,
      z2 = h + 7.5,
      hi = 9.2;
    for (const s of [1, -1]) {
      const a: P3 = [x, hi, z2],
        c: P3 = [x + s * w, 4.3, z2],
        d: P3 = [x + s * w, 4.3, h - 6],
        e: P3 = [x, hi, h - 6];
      B.look(...(tile as [any, any]));
      s > 0 ? B.quad(a, c, d, e, [0, 0, 0, 10, 14, 10, 14, 0]) : B.quad(c, a, e, d, [0, 10, 0, 0, 14, 0, 14, 10]);
      B.look(...(white as [any, any])).tube([x, hi, z2 + 0.1], [x + s * w, 4.3, z2 + 0.1], 0.4, 0.4, 6, false);
      B.look(...(stone as [any, any])).box(1.1, 5.2, 1.1, x + s * (w - 1.6), -1, z2 - 0.9);
    }
    B.look('#dfe1de', KIND.panel)
      .quad([x - w, 4.3, z2 - 0.3], [x + w, 4.3, z2 - 0.3], [x, hi, z2 - 0.3], [x, hi, z2 - 0.3])
      .look('#2f7d5c', 0)
      .tube([x, 6, z2 - 0.3], [x, 6, z2 - 0.15], 0.75, 0.75, 20);
    kerb(B, x - w, x + w, h, z2 + 1);
  } // the porch
  {
    const z = -h + 4,
      H = 9,
      C: Look = ['#d9d4c5', KIND.concrete];
    B.look('#2c363b', KIND.glass)
      .box(L - 6, 3.4, 0.3, 0, 5, z - 0.1)
      .box(L - 6, 3.2, 0.3, 0, 0.3, z - 0.1)
      .look(...(C as [any, any]))
      .box(L, 0.9, 8.4, 0, 3.9, z - 1.6)
      .box(L + 1, 0.8, 9.5, 0, H - 0.6, z - 1.4)
      .look('#e4dfd0', KIND.panel)
      .box(L + 1, 1.3, 0.3, 0, H - 0.4, z - 6)
      .box(L, 1, 0.2, 0, 4.4, z - 5.7);
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + 0.6 + ((L - 1.2) * i) / n;
      B.look(...(C as [any, any]))
        .box(0.8, H, 0.8, x, -1, z - 4.6)
        .box(0.7, 1, 11, x, H - 1.5, z - 1.8)
        .box(0.6, 0.8, 9.6, x, 3.3, z - 2);
      if (i < n && i % 3 !== 1) {
        const X = x + (L - 1.2) / n,
          q = z - 4.6;
        for (const [p, r] of [
          [4.9, 8],
          [0.2, 3.6],
        ])
          B.look(...(white as [any, any]))
            .tube([x, p, q], [X, r, q], 0.14, 0.14, 5, false)
            .tube([x, r, q], [X, p, q], 0.14, 0.14, 5, false);
      }
    }
    B.look('#c3202c', 0)
      .box(5.6, 3.7, 0.2, 13, H + 0.9, z - 3)
      .look('#1c3f94', 0)
      .box(2.8, 1.86, 0.26, 14.4, H + 2.75, z - 3)
      .look('#ffffff', 0)
      .tube([14.4, H + 3.66, z - 3.2], [14.4, H + 3.66, z - 3.12], 0.42, 0.42, 14)
      .look('#f0f1ee', 0)
      .box(19, 3.4, 0.2, -1, H + 0.9, z - 3);
    for (let x = -9; x < 17; x += 4) B.look('#8f9698', 0).box(0.12, 3.6, 0.12, x, H, z - 2.8);
  }
  B.pop();
  sign(ctx, F, '臺東航空站|', -1, -h + 0.85, y + 9, 16, { back: 1, flat: 1, ink: '#c22a24' });
  rank(F, ctx, -L / 2 + 4, L * 0.14, h + 8, 6);
  {
    const q = F.at(-L * 0.38, h + 44),
      W: Look = ['#5b4636', 0];
    B.push(q[0], y, q[1], F.ry);
    for (const [x, z] of [
      [1.9, 1.9],
      [-1.9, 1.9],
      [1.9, -1.9],
      [-1.9, -1.9],
    ])
      B.look(...(W as [any, any])).tube([x, -0.5, z], [x, 14, z], 0.2, 0.18, 7, false);
    for (const v of [3.4, 6.8, 10.2]) B.look('#7a6049', 0).box(v > 10 ? 6.6 : 4.4, 0.22, v > 10 ? 6.6 : 4.4, 0, v, 0);
    for (let i = 0; i < 3; i++)
      B.look('#6b5341', 0).tube(
        [-1.4, i * 3.4, 1.2 * (i % 2 ? 1 : -1)],
        [1.4, i * 3.4 + 3.4, 1.2 * (i % 2 ? 1 : -1)],
        0.18,
        0.18,
        5,
        false,
      );
    for (const s of [1, -1])
      for (const v of [0.55, 1.1])
        B.look('#a98a66', 0)
          .box(6.6, 0.1, 0.1, 0, 10.4 + v, s * 3.2)
          .box(0.1, 0.1, 6.6, s * 3.2, 10.4 + v, 0);
    B.look('#4d4742', KIND.seam);
    for (const s of [1, -1]) {
      const a: P3 = [-4.2, 15.2, 0],
        c: P3 = [4.2, 15.2, 0],
        d: P3 = [4.2, 13.6, s * 3.8],
        e: P3 = [-4.2, 13.6, s * 3.8];
      s > 0 ? B.quad(e, d, c, a).quad(d, e, a, c) : B.quad(d, e, a, c).quad(e, d, c, a);
    }
    B.pop();
  } // the timber lookout on the square
  return 14;
}
/** Penghu: pale rose tile, two square blocks with a flat arch between them, a glass drum at each end, and white tents over the cars. */
function qc(B: Shape, b, P: Plot, y: number, ctx) {
  const F = facing(P, 0.95, 0.31),
    L = F.L,
    h = F.W / 2,
    H = 11.5,
    R: Look = ['#d9c3b4', KIND.stone],
    white: Look = ['#f0efea', 0],
    drum = (e) => e.l < 15;
  walls(B, P, y, null, (e) =>
    drum(e)
      ? [
          [1.2, R],
          [H - 1.6, ['#6b98a0', KIND.glass]],
          [H, R],
        ]
      : ctx.paved(...(along(e, e.l / 2, 14) as [any, any]))
        ? [
            [4.4, ['#c9c6bb', KIND.ramp]],
            [5.2, white],
            [H, ['#dfcdbf', KIND.ribbon]],
          ]
        : [[H, ['#dfcdbf', KIND.ribbon]]],
  );
  sheet(B, P, y + H, () => 0, { top: ['#b3aca3', KIND.concrete], step: 900, thick: 0.2, edge: white });
  parapet(B, P, y, H, 0.9, R as any, ['#efe9e2', 0]);
  for (const v of [4.6, 8.7]) ledge(B, P, y + v, 0.4, 0.4, white);
  plant(B, P, y, H, null, 13, 12, ctx);
  B.push(F.c[0], y, F.c[1], F.ry);
  const zf = h - 7,
    d = 34,
    zc = zf - d / 2,
    S = 31;
  for (const s of [1, -1]) {
    B.look(...(R as [any, any]))
      .box(13, 21, d, s * S, -1, zc)
      .look(...(white as [any, any]))
      .box(13.8, 0.7, d + 0.8, s * S, 20, zc)
      .box(13.2, 0.35, d + 0.2, s * S, 13.4, zc);
    for (const x of [-3.6, 0, 3.6])
      B.look('#4c626b', KIND.glass)
        .box(1.9, 5, 0.2, s * S + x, 14.4, zf + 0.06)
        .box(1.9, 5, 0.2, s * S + x, 14.4, zf - d - 0.06);
  }
  {
    const w = S - 6.5,
      line = curve(-w, w, 16, (x) => 15.6 + 5.6 * (1 - (x / w) ** 2));
    for (let i = 0; i < 16; i++) {
      const [a, p] = line[i],
        [c, q] = line[i + 1];
      B.look('#c7cfd2', KIND.seam)
        .quad([a, p, zf + 2], [c, q, zf + 2], [c, q, zf - d - 1], [a, p, zf - d - 1], [a, 0, c, 0, c, d, a, d])
        .look(...(white as [any, any]))
        .quad([a, p - 1, zf + 2], [c, q - 1, zf + 2], [c, q, zf + 2], [a, p, zf + 2])
        .quad([c, q - 1, zf - d - 1], [a, p - 1, zf - d - 1], [a, p, zf - d - 1], [c, q, zf - d - 1])
        .quad([c, q - 1, zf + 2], [a, p - 1, zf + 2], [a, p - 1, zf], [c, q - 1, zf])
        .look('#6b98a0', KIND.glass)
        .quad([a, H, zf], [c, H, zf], [c, q - 0.4, zf], [a, p - 0.4, zf], [a, 0, c, 0, c, q - H, a, p - H])
        .quad([c, H, zf - d], [a, H, zf - d], [a, p - 0.4, zf - d], [c, q - 0.4, zf - d], [c, 0, a, 0, a, p - H, c, q - H]);
      if (i % 2 === 0) B.look(...(white as [any, any])).box(0.35, p - H, 0.4, a, H, zf + 0.15);
    }
  }
  for (const s of [1, -1]) for (let i = 0; i < 6; i++) B.look('#8fb3b8', KIND.glass).box(4.4, 1.7, 12, s * (44 + i * 5.4), H, zc + 4, 0.55); // the rows of skylights
  B.look('#e6dcd2', KIND.panel).box(L * 0.62, 1, 9, 0, 5, h + 4);
  for (let x = -L * 0.29; x <= L * 0.3; x += L * 0.058) B.look('#d9c3b4', KIND.stone).box(1.1, 6, 1.1, x, -1, h + 7.4);
  curtain(B, -L * 0.31, L * 0.31, h + 0.1, 0, 4.9, ['#6b98a0', KIND.glass], white, { su: 3.6, sy: 2.4 });
  doors(B, -L * 0.28, L * 0.28, h + 0.4, 17);
  kerb(B, -L * 0.33, L * 0.33, h, h + 9.4);
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 2; j++) {
      const x = -62 + i * 23,
        z = h + 62 + j * 26,
        f = (s: number, t: number): P3 => {
          const u = s * 2 - 1,
            v = t * 2 - 1;
          return [x + u * 10.6, 5.2 + 2.6 * (1 - abs(v)) ** 1.5 + 1.7 * abs(u) ** 1.7 * (1 - abs(v)) - 0.9 * abs(v), z - v * 11];
        };
      surf(B, f, 6, 8, ['#f4f5f3', 0], { both: true });
      for (const u of [-1, 1]) {
        B.look('#d9dcda', 0)
          .tube([x + u * 8, -0.5, z - 4], [x + u * 10.4, 9, z], 0.2, 0.14, 7, false)
          .tube([x + u * 8, -0.5, z + 4], [x + u * 10.4, 9, z], 0.2, 0.14, 7, false);
        for (const v of [-1, 1]) B.tube([x + u * 10.6, -0.3, z + v * 13.5], [x + u * 10.6, 4.4, z + v * 11], 0.09, 0.09, 5, false);
      }
    }
  B.pop();
  rank(F, ctx, -L * 0.3, L * 0.3, h + 12, 8, 0.5);
  sign(ctx, F, b.n2, 0, h + 8.7, y + 5.4, 40, {});
  sign(ctx, F, '澎湖|PENGHU', 0, -h - 0.2, y + H - 2.6, 22, { back: 1, flat: 1, ink: '#5c5048' });
  return 21;
}

export const HALLS = { tp1, tp2, ss1, ss2, kh1, kh2, mq1, mq2, nn, ku, yu, fn, qc };

/** What else can be told from the air at an airport: Taoyuan's old round tower beside the new one, and its chequered radar station. */
export function extras(B: Shape, icao: string, y: (x: number, z: number) => number, free: (x: number, z: number) => boolean) {
  if (icao !== 'RCTP') return;
  {
    const x = 64,
      z = -184,
      H = 46;
    B.push(x, y(x, z), z);
    B.look('#cfccc2', KIND.concrete).tube([0, 0, 0], [0, H - 6, 0], 3.9, 3.6, 24);
    for (let i = 0; i < 12; i++) {
      const a = (i / 6) * PI;
      B.look('#dedbd1', KIND.concrete).tube([cos(a) * 3.8, 0, sin(a) * 3.8], [cos(a) * 3.8, H - 6, sin(a) * 3.8], 0.35, 0.35, 5, false);
    }
    B.look('#e3e1d9', KIND.panel)
      .tube([0, H - 6, 0], [0, H - 4, 0], 3.8, 6.2, 24)
      .tube([0, H - 4, 0], [0, H, 0], 6.2, 6.2, 24)
      .look('#3f565e', KIND.glass)
      .tube([0, H - 3.2, 0], [0, H - 1.6, 0], 6.26, 6.26, 24, false)
      .tube([0, H, 0], [0, H + 3.2, 0], 4.9, 5.6, 16)
      .look('#e9e8e2', 0)
      .tube([0, H + 3.2, 0], [0, H + 4, 0], 6.2, 6.2, 24)
      .tube([0, H - 0.2, 0], [0, H + 0.3, 0], 6.6, 6.6, 24);
    for (let i = 0; i < 8; i++) {
      const a = (i / 4) * PI;
      B.look('#8f9698', 0).tube([cos(a) * 3.6, H + 4, sin(a) * 3.6], [cos(a) * 3.6, H + 6 + (i % 3), sin(a) * 3.6], 0.05, 0.04, 5, false);
    }
    B.pop();
  }
  for (let i = 0; i < 500; i++) {
    const a = i * 2.4,
      r = i * 1.6,
      x = 240 + cos(a) * r,
      z = -1010 + sin(a) * r;
    if (!free(x, z)) continue;
    B.push(x, y(x, z), z, 0.86);
    const n = 12,
      H = 17,
      R = 5.2;
    for (let j = 0; j < 9; j++)
      for (let k = 0; k < n; k++) {
        const p = (q: number, v: number): P3 => [cos((q / n) * 2 * PI) * R, v, sin((q / n) * 2 * PI) * R];
        B.look((j + k) % 2 ? '#b8283a' : '#eceae4', 0).quad(
          p(k + 1, (j * H) / 9 - (j ? 0 : 1)),
          p(k, (j * H) / 9 - (j ? 0 : 1)),
          p(k, ((j + 1) * H) / 9),
          p(k + 1, ((j + 1) * H) / 9),
        );
      }
    B.look('#dcdad3', 0)
      .tube([0, H, 0], [0, H + 0.7, 0], R + 0.6, R + 0.6, 24)
      .look('#f4f5f3', 0)
      .push(0, H + 4.6, 0, 0, PI / 2)
      .lathe(
        Array.from({ length: 13 }, (_, k) => [cos((k / 12) * PI) * -4.9, max(0.02, sin((k / 12) * PI) * 4.9)]),
        24,
      )
      .pop();
    for (let k = 0; k < 6; k++)
      for (let j = 0; j < 2; j++) B.look((j + k) % 2 ? '#b8283a' : '#eceae4', 0).box(2.4, 1.7, 5, 10 + k * 2.4, j * 1.7, 0);
    B.pop();
    break;
  }
}
