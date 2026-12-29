// Finer parts of the small aircraft (business jets, King Air, Cessna): belly and fin fairings, glazing, nacelles, probes, lenses and grilles.
import { clamp, mix, Shape } from '../core/core';
import { sheet, LOOK } from './airframe';
import type { AircraftType } from '../core/domain';

type P3 = number[];
type Count = (n: number) => number;
const TAU = Math.PI * 2,
  soft = (a: number, b: number, v: number) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
const across = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (a: P3): P3 => {
    const l = Math.hypot(...a) || 1;
    return a.map((v) => v / l);
  };

/** Belly fairing that grows out of the skin at every edge instead of ending in a step. */
export function belly(B: Shape, G, S: Count) {
  const [a, b, w, y] = G.F.fair,
    L = a - b,
    z0 = a + L * 0.2,
    z1 = b - L * 0.26,
    R = Math.max(...G.F.body.map((r: number[]) => r[1])),
    top = -R * 0.3;
  for (const s of [1, -1]) {
    B.look([s > 0 ? 1 : 0, 0.25, 0], LOOK.hull);
    sheet(
      B,
      S(20),
      S(40),
      (u, v) => {
        const z = mix(z0, z1, v),
          t0 = G.atY(z, top),
          p = G.skin(z, mix(t0, Math.PI, u), -0.012),
          q = (u * Math.PI) / 2,
          k = soft(0, 0.34, v) * soft(1, 0.58, v) * soft(0, 0.42, u);
        const X = w * Math.cos(q) ** 0.62,
          Y = top - (top - y) * Math.sin(q) ** 0.62;
        return [s * mix(p[0], X, k), mix(p[1], Math.min(Y, p[1] + 0.2), k), z];
      },
      (u, v, p) => [p[2], p[1]],
    );
  }
}
/** Foot of the fin: carries the section down into the tail cone, widening where it meets the skin, with a long ridge running forward along the spine. */
export function finFoot(B: Shape, G, fin: (y: number) => number[], foil: (u: number, k: number) => number, S: Count) {
  const F = G.F,
    y0 = F.fin[0][0],
    up = y0 + 0.26,
    [, le, te] = fin(up),
    top = (z: number) => G.skin(Math.max(z, G.end + 0.02), 0)[1],
    R = Math.max(...F.body.map((r: number[]) => r[1]));
  for (const f of [1, -1]) {
    B.look([f > 0 ? 1 : 0, 0.5, 0], LOOK.hull);
    sheet(
      B,
      S(20),
      S(8),
      (u, v) => {
        const q = u * u,
          z = mix(le, te, q),
          foot = top(z) - 0.05,
          y = mix(up, foot, v),
          c = le - te,
          flare = 0.1 * R * v ** 3 * Math.sin(Math.PI * clamp(q * 0.86 + 0.14, 0, 1)) ** 0.5;
        return [f * (foil(q, 0.1) * c * mix(0.98, 1.05, v) + flare), y, z + 0.004];
      },
      (u, v, p) => [p[2], p[1]],
    );
  }
  const [len] = F.ridge,
    high = Math.max(0.05, up - top(le) - 0.01),
    z0 = le + len,
    z1 = le - (le - te) * 0.5,
    h = (z: number) => high * Math.max(0, (z0 - z) / len) ** 1.9,
    edge = (z: number) => {
      let a = up - 0.3,
        b = F.fin[F.fin.length - 1][0];
      if (fin(up)[1] < z) return 1e3;
      for (let i = 0; i < 24; i++) {
        const m = (a + b) / 2;
        if (m < up || fin(m)[1] > z) a = m;
        else b = m;
      }
      return a;
    };
  for (const f of [1, -1]) {
    B.look([f > 0 ? 1 : 0, 0.5, 0], LOOK.hull);
    sheet(
      B,
      S(8),
      S(22),
      (u, v) => {
        const z = mix(z0, z1, v),
          t = clamp((z0 - z) / len, 0, 1),
          a = (u * Math.PI) / 2,
          wide = (0.03 + 0.1 * t) * R;
        return [
          f * wide * Math.cos(a) ** 1.7 + 0.008 * R,
          top(z) - 0.03 + (Math.max(0.0, Math.min(h(z), edge(z) - top(z) + 0.015)) + 0.03) * Math.sin(a) ** 0.8,
          z,
        ];
      },
      (u, v, p) => [p[2], p[1]],
    );
  }
}
/** Closes the end of the tail cone, with the white lamp in it. */
export function tailEnd(B: Shape, G, S: Count, lite: boolean) {
  const e = G.end;
  B.look([1, 0.5, 0], LOOK.hull);
  sheet(
    B,
    S(28),
    S(5),
    (u, v) => {
      const p = G.skin(e + 0.002, u * TAU),
        [, , b, t] = G.rib(Math.sqrt(G.F.tip - e)),
        c = (b + t) / 2,
        k = Math.cos((v * Math.PI) / 2);
      return [p[0] * k, c + (p[1] - c) * k, e - Math.sin((v * Math.PI) / 2) * (t - b) * 0.28];
    },
    (u, v, p) => [p[2], p[1]],
  );
  if (!lite) {
    const [, , b, t] = G.rib(Math.sqrt(G.F.tip - e)),
      c = (b + t) / 2;
    B.look('#e9e7de', LOOK.pane)
      .push(0, c, e - (t - b) * 0.27, Math.PI)
      .lathe(
        [
          [0.035, 0.002],
          [0.025, 0.022],
          [0, 0.03],
        ],
        14,
      )
      .pop();
  }
}
/** One pane of the windscreen: painted surround with its screws, a dark seal and the glass, all with round corners. at(u, v, grow, off) lies on the skin. */
export function pane(
  B: Shape,
  at: (u: number, v: number, g: number, off: number) => P3,
  n: number,
  frame: string,
  k: number,
  lite: boolean,
  power = 8,
  side = 1,
) {
  const bend = (u: number, v: number) => {
      const x = u * 2 - 1,
        y = v * 2 - 1,
        m = Math.max(Math.abs(x), Math.abs(y));
      if (m < 1e-6) return [u, v];
      const s = m / (Math.abs(x) ** power + Math.abs(y) ** power) ** (1 / power);
      return [(x * s + 1) / 2, (y * s + 1) / 2];
    },
    on = (g: number, off: number) => (u: number, v: number) => {
      const [a, b] = bend(u, v);
      return at(a, b, g, off);
    };
  B.look(frame, 0);
  sheet(B, n, n, on(0.055, 0.007));
  B.look('#101213', 0);
  sheet(B, n, n, on(0.016, 0.011));
  const from = B.p.length;
  B.look('#0e1417', LOOK.pane);
  sheet(B, n, n, on(0, 0.016));
  {
    let lo = 1e9,
      hi = -1e9;
    for (let i = from + 1; i < B.p.length; i += 3) {
      lo = Math.min(lo, B.p[i]);
      hi = Math.max(hi, B.p[i]);
    } // the top of the panel and the seats show low in the glass, the pale lining above
    for (let i = from, j = (from / 3) * 4; i < B.p.length; i += 3, j += 4) {
      const t = (B.p[i + 1] - lo) / (hi - lo),
        v = 0.045 + 0.2 * soft(0.3, 0.52, t) - 0.1 * soft(0.62, 1.0, t);
      B.c[j] = v * 0.93;
      B.c[j + 1] = v;
      B.c[j + 2] = v * 1.04;
    }
  }
  if (lite) return;
  B.look('#5b6166', 0);
  const N = 44,
    d = 0.0042 * Math.max(1, k);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 4,
      e = Math.floor(a),
      t = a - e,
      q = [
        [t, 0],
        [1, t],
        [1 - t, 1],
        [0, 1 - t],
      ][e],
      [u, v] = bend(q[0], q[1]),
      c = at(u, v, 0.036, 0.0085),
      b = at(u + 0.01, v, 0.036, 0.0085),
      f = at(u, v + 0.01, 0.036, 0.0085),
      X = unit([b[0] - c[0], b[1] - c[1], b[2] - c[2]]),
      Y0 = [f[0] - c[0], f[1] - c[1], f[2] - c[2]],
      Z = unit(across(X, Y0)),
      Y = across(Z, X),
      p = (m: number, w: number) => [0, 1, 2].map((j) => c[j] + X[j] * m * d + Y[j] * w * d);
    B.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1));
  }
}
/** Pods at the tail: a deep polished lip, the long cowl, a plain dark nozzle with its thin edge, and a pylon that sweeps back past it. */
export function aftPod(
  B: Shape,
  G,
  S: Count,
  lite: boolean,
  pod: number[],
  section: (rows: number[][], key: (r: number[]) => number) => (at: number) => number[],
) {
  const F = G.F,
    n = S(48),
    [x, y, z, R, q0] = pod,
    s = x > 0 ? 1 : -1,
    r = Math.max(q0, R * 0.82),
    zl = z + R * 1.02,
    L = R * (F.long + 1.02),
    za = zl - L,
    ring = (rad: number, zz: number, a: number) => [x + Math.cos(a) * rad, y + Math.sin(a) * rad, zz],
    Z = (v: number) => zl - L * v,
    v0 = (0.1 * R) / L,
    v1 = (0.34 * R) / L;
  const prof = section(
    [
      [0, 0.985],
      [0.05, 1.025],
      [0.13, 1.058],
      [0.25, 1.075],
      [0.4, 1.065],
      [0.58, 1.015],
      [0.75, 0.925],
      [0.9, 0.8],
      [1, 0.7],
    ].map(([v, q]) => [v, q * R]),
    (q) => q[0],
  );
  // Lip: rolled round from the outside into the duct
  B.look([0, 0, 0], LOOK.chrome);
  sheet(B, n, S(10), (u, v) => {
    const b = v * Math.PI,
      m = 0.93,
      h = 0.055;
    return ring((m + Math.cos(b) * h) * R, zl - 0.1 * R + Math.sin(b) * 0.1 * R, u * TAU);
  });
  sheet(B, n, 2, (u, v) => ring(prof(mix(v0, v1, v))[1] + (0.985 * R - prof(v0)[1]) * (1 - v), Z(mix(v0, v1, v)), u * TAU));
  B.look([s > 0 ? 0.3 : 0.2, 0.75, 0], LOOK.hull);
  sheet(
    B,
    n,
    S(26),
    (u, v) => {
      const t = mix(v1, 1, v);
      return ring(prof(t)[1], Z(t), u * TAU);
    },
    (u, v) => [Z(mix(v1, 1, v)), u * TAU * R],
  );
  const inn = section(
    [
      [0, 0.875 * R],
      [0.15, 0.85 * R],
      [0.5, r * 1.0],
      [1, r * 1.02],
    ],
    (q) => q[0],
  );
  B.look('#a9afb3', 0);
  sheet(B, n, 6, (u, v) => ring(inn(v)[1], zl - 0.1 * R - v * R * 0.66, u * TAU));
  // Nozzle: thin bright edge, sooty duct that opens inwards, folded mixer far inside, tail cone
  B.look('#8f8d88', LOOK.chrome);
  sheet(B, n, 1, (u, v) => ring(mix(0.7, 0.68, v) * R, za - 0.004, u * TAU));
  B.look('#33302d', 3);
  sheet(B, n, 4, (u, v) => ring(mix(0.68, 0.76, v) * R, za + v * R * 1.5, u * TAU));
  B.look('#0c0c0d', 3);
  sheet(B, n, 1, (u, v) => ring(mix(0.02, 0.78, v) * R, za + R * 1.5, u * TAU));
  if (!lite) {
    B.look('#2a2724', 3);
    sheet(B, 108, 5, (u, v) => {
      const a = u * TAU,
        q = mix(0.02, 0.09, v) * Math.sin(a * 12);
      return ring((0.48 - 0.03 * v + q) * R, za + R * (1.5 - v * 0.55), a);
    });
  }
  B.look('#34302c', 3);
  sheet(B, S(20), S(8), (u, v) => ring(0.24 * R * Math.cos((v * Math.PI) / 2) ** 0.9 + 0.004, za + R * 1.45 - v * R * 1.0, u * TAU));
  // Pylon: a broad flat stub whose trailing edge slants back towards the fuselage
  const p0 = zl - R * 1.0,
    pe = za + R * 0.1,
    pf = za - R * 0.95,
    skin = (zz: number) => Math.abs(G.skin(zz, G.atY(zz, y))[0]) - 0.05,
    h0 = R * 0.17;
  const at = (u: number, v: number, f: number) => {
    const e = mix(pf, pe, v),
      zz = mix(p0 + (1 - v) * R * 0.35, e, u),
      h =
        h0 * (f > 0 ? 1.1 : 0.9) * Math.min(1, u / 0.16) ** 0.5 * (1 - soft(0.45, 1, u) * 0.93) +
        (1 - v) ** 4 * R * 0.1 * (1 - u) * Math.min(1, u / 0.1),
      a = skin(zz),
      out = Math.max(a, Math.abs(x) - prof(clamp((zl - Math.max(zz, za)) / L, 0, 1))[1] * 0.93);
    return [s * mix(a, out, v), y + 0.02 * R + f * h, zz];
  };
  B.look([s > 0 ? 1 : 0, 0.25, 0], LOOK.hull);
  for (const f of [1, -1])
    sheet(
      B,
      S(26),
      S(8),
      (u, v) => at(u * u * 0.5 + u * 0.5, v, f),
      (u, v, p) => [p[2], 0.9 * R + 0.3 * R * v],
    );
  B.look('#c3c8cb', 0);
  sheet(B, 2, S(8), (u, v) => {
    const a = at(1, v, 1),
      b = at(1, v, -1);
    return [mix(a[0], b[0], u), mix(a[1], b[1], u), a[2]];
  });
  if (lite) return;
  // Louvre under the pylon, drain mast, bleed outlets and strakes
  B.look('#3a3e41', 0);
  for (let i = 0; i < 6; i++) {
    const p = at(0.8, 0.42, -1),
      g = at(0.8, 0.58, -1),
      dz = (-i * 0.035 * R) / 0.5;
    B.tube([p[0], p[1] - 0.003, p[2] + dz], [g[0], g[1] - 0.003, g[2] + dz], 0.007 * R, 0.007 * R, 5);
  }
  B.look('#d5d9db', 0);
  {
    const zz = zl - L * 0.62,
      b = prof(0.62)[1];
    for (const f of [1, -1])
      sheet(B, 6, 2, (u, v) => [
        x + f * 0.012 * Math.sin(Math.PI * u) * (1 - v * 0.5),
        y - b + 0.01 - v * 0.13 * R,
        zz - u * 0.16 * R - v * 0.1 * R,
      ]);
  }
  B.look('#23272a', 3);
  for (const [t, a] of [
    [0.2, -1.15],
    [0.2, -1.95],
    [0.66, -0.6],
  ]) {
    const p = ring(prof(t)[1] + 0.002, Z(t), a),
      q = ring(prof(t)[1] + 0.004, Z(t) - 0.09 * R, a);
    B.tube(p, q, 0.028 * R, 0.022 * R, 10);
  }
}
/** Sheet laid on the hull round a place on its side: half length, half height, distance off the skin. */
function patch(B: Shape, G, s: number, z: number, y: number, l: number, h: number, off: number, n = 14, dome = 0) {
  const t = G.atY(z, y),
    dt = 0.01,
    e = Math.hypot(...((a: P3, b: P3) => [a[0] - b[0], a[1] - b[1], 0])(G.skin(z, t + dt), G.skin(z, t - dt))) / (2 * dt);
  sheet(B, n * 2, 3, (u, v) => {
    const a = u * TAU,
      p = G.skin(z + Math.cos(a) * l * v, t - (Math.sin(a) * h * v) / e, off + dome * (1 - v * v));
    return [p[0] * s, p[1], p[2]];
  });
}
/** Row of dark slots in the side of the hull. */
function slots(B: Shape, G, s: number, z: number, y: number, n: number, step: number, h: number, w: number) {
  B.look('#16191b', 3);
  for (let i = 0; i < n; i++)
    sheet(B, 1, 6, (u, v) => {
      const zz = z - i * step - u * w,
        p = G.skin(zz, G.atY(zz, y + (0.5 - v) * h), 0.003);
      return [p[0] * s, p[1], p[2]];
    });
}
/** Pitot head: a swept fin on a round plate that carries the tube into the wind. */
function probe(B: Shape, G, s: number, z: number, y: number, k: number) {
  const t = G.atY(z, y),
    a = G.skin(z, t),
    b = G.skin(z, t, 0.075 * k),
    m = (p: P3) => [p[0] * s, p[1], p[2]];
  B.look('#9fa6aa', LOOK.chrome);
  patch(B, G, s, z - 0.01, y, 0.05 * k, 0.03 * k, 0.004, 8);
  for (const f of [1, -1])
    sheet(B, 5, 3, (u, v) => {
      const c = mix(0.07, 0.04, v) * k,
        p = [mix(a[0], b[0], v), mix(a[1], b[1], v), mix(a[2], b[2], v) + 0.03 * k * v + c * (0.5 - u)];
      return m([p[0], p[1] + f * 0.008 * k * Math.sin(Math.PI * u), p[2]]);
    });
  B.tube(m([b[0], b[1], b[2] - 0.01 * k]), m([b[0], b[1], b[2] + 0.14 * k]), 0.01 * k, 0.0085 * k, 9).tube(
    m([b[0], b[1], b[2] + 0.14 * k]),
    m([b[0], b[1], b[2] + 0.17 * k]),
    0.0085 * k,
    0.004 * k,
    9,
  );
}
/** Lamp behind a clear cover that follows the leading edge. on(x, chord share, side) is a point of the wing. */
export function lens(B: Shape, on: (x: number, u: number, f: number) => P3, x: number, w: number, s: number) {
  const go = (g: number, deep: number, c: string, kind: number) => {
    B.look(c, kind);
    sheet(B, 6, 12, (u, v) => {
      const t = v * 2 - 1,
        p = on(x + (u - 0.5) * w * g, Math.abs(t) ** 2 * deep, t > 0 ? 1 : -1);
      return [p[0] * s, p[1] + (t > 0 ? 0.003 : -0.003), p[2] + 0.004 * (g > 1 ? 0.5 : 1)];
    });
  };
  go(1.1, 0.04, '#6d7378', 0);
  go(1, 0.032, '#c9cdca', LOOK.pane);
  for (const d of [-0.22, 0.22]) {
    const p = on(x + d * w, 0, 1);
    B.look('#fffaf0', 4).tube([p[0] * s, p[1], p[2] - 0.02], [p[0] * s, p[1], p[2] + 0.0065], w * 0.15, w * 0.15, 14);
  }
}
/** What each type carries on its skin. */
export function skinWork(B: Shape, type: AircraftType, G) {
  const F = G.F,
    id = type.id;
  if (id === 'G650') {
    for (const s of [1, -1]) {
      probe(B, G, s, 12.35, -0.3, 1.4);
      probe(B, G, s, 12.15, -0.62, 1.4);
      B.look('#8b9195', LOOK.chrome);
      patch(B, G, s, 11.55, -0.55, 0.055, 0.055, 0.004, 8, 0.012);
      B.look('#c5cacd', 0);
      patch(B, G, s, 8.9, -0.72, 0.13, 0.09, 0.003);
      B.look('#2a2d30', 3);
      for (const o of [0.05, -0.05]) patch(B, G, s, 8.9 + o, -0.72, 0.012, 0.012, 0.005, 6);
    }
    // Polished heat exchanger outlets below the engines, louvres beside them, and the exhaust of the auxiliary power unit
    for (const s of [1, -1]) {
      B.look('#d2d6d8', LOOK.chrome);
      patch(B, G, s, -4.7, -0.52, 0.36, 0.115, 0.012, 18, 0.05);
      B.look('#0b0c0d', 3);
      patch(B, G, s, -4.82, -0.52, 0.12, 0.06, 0.068, 12);
      slots(B, G, s, -6.15, -0.4, 7, 0.045, 0.09, 0.02);
      B.look('#1a1d1f', 3);
      patch(B, G, s, -7.1, -0.28, 0.12, 0.1, 0.003, 12);
    }
    B.look('#6e6a64', LOOK.chrome);
    patch(B, G, -1, -10.35, 0.62, 0.13, 0.1, 0.006, 14, 0.02);
    B.look('#0d0d0e', 3);
    patch(B, G, -1, -10.37, 0.62, 0.1, 0.075, 0.028, 12);
  } else if (id === 'CJ4') {
    for (const s of [1, -1]) {
      probe(B, G, s, 5.75, -0.3, 1.2);
      B.look('#8b9195', LOOK.chrome);
      patch(B, G, s, 4.9, -0.42, 0.035, 0.035, 0.003, 8, 0.008);
      slots(B, G, s, -4.45, 0.02, 7, 0.032, 0.075, 0.015);
      B.look('#c5cacd', 0);
      patch(B, G, s, 3.75, -0.52, 0.08, 0.05, 0.003);
    }
    B.look('#d2d6d8', LOOK.chrome);
    patch(B, G, -1, -3.55, -0.12, 0.13, 0.05, 0.008, 12, 0.03);
    B.look('#0b0c0d', 3);
    patch(B, G, -1, -3.6, -0.12, 0.05, 0.028, 0.04, 8);
  } else {
    for (const s of [1, -1]) {
      slots(B, G, s, 3.55, -0.26, 6, 0.048, 0.3, 0.022);
      probe(B, G, s, 4.45, -0.5, 1.1);
      B.look('#8b9195', LOOK.chrome);
      patch(B, G, s, 2.95, -0.55, 0.03, 0.03, 0.003, 8, 0.008);
      B.look('#c5cacd', 0);
      patch(B, G, s, -4.4, -0.05, 0.07, 0.05, 0.003);
      B.look('#2a2d30', 3);
      patch(B, G, s, -4.4, -0.05, 0.01, 0.01, 0.005, 6);
    }
  }
}

const sup = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
/** Padded block with soft edges. */
export function cushion(B: Shape, x: number, y: number, z: number, w: number, h: number, d: number, lean = 0, n = 12) {
  const c = Math.cos(lean),
    q = Math.sin(lean);
  sheet(B, n * 2, n, (u, v) => {
    const a = u * TAU,
      b = (v - 0.5) * Math.PI,
      k = sup(Math.cos(b), 0.35),
      X = (sup(Math.cos(a), 0.35) * k * w) / 2,
      Z = (sup(Math.sin(a), 0.35) * k * d) / 2,
      Y = (sup(Math.sin(b), 0.45) * h) / 2 + h / 2;
    return [x + X, y + Y * c - Z * q, z + Z * c + Y * q];
  });
}
/** Nose of the light aircraft: the face behind the propeller with two real openings, cylinders showing inside, and the filter below. */
export function cowlFace(B: Shape, G, white: string, lite: boolean) {
  const Zf = 2.029,
    cy = -0.134,
    IN = [0.214, -0.1, 0.088, 0.064],
    inside = (x: number, y: number, g = 0) =>
      Math.abs((Math.abs(x) - IN[0]) / (IN[2] + g)) ** 3 + Math.abs((y - IN[1]) / (IN[3] + g)) ** 3 < 1;
  B.look([1, 0, 0], LOOK.hull);
  sheet(
    B,
    lite ? 26 : 96,
    lite ? 3 : 22,
    (u, v) => {
      const p = G.skin(Zf, u * TAU);
      return [p[0] * v, cy + (p[1] - cy) * v, Zf];
    },
    (u, v, p) => [2.03, p[1]],
    lite ? null : (p: P3) => inside(p[0], p[1], 0.006),
  );
  for (const s of [1, -1]) {
    const at = (a: number, k: number, z: number) => [
      s * IN[0] + sup(Math.cos(a), 0.667) * (IN[2] + k),
      IN[1] + sup(Math.sin(a), 0.667) * (IN[3] + k),
      z,
    ];
    if (lite) {
      B.look('#15171a', 3);
      sheet(B, 16, 1, (u, v) => {
        const p = at(u * TAU, 0, Zf + 0.004);
        return [mix(s * IN[0], p[0], v), mix(IN[1], p[1], v), p[2]];
      });
      continue;
    }
    B.look(white, 0);
    sheet(B, 36, 7, (u, v) => {
      const b = v * Math.PI;
      return at(u * TAU, 0.006 + Math.cos(b) * 0.016, Zf - 0.004 + Math.sin(b) * 0.014);
    });
    B.look('#4b4f52', 3);
    sheet(B, 36, 2, (u, v) => at(u * TAU, -0.01 - 0.004 * v, Zf - 0.004 - v * 0.17));
    B.look('#0b0c0d', 3);
    sheet(B, 24, 1, (u, v) => {
      const p = at(u * TAU, -0.012, Zf - 0.17);
      return [mix(s * IN[0], p[0], v), mix(IN[1], p[1], v), p[2]];
    });
    for (let i = 0; i < 8; i++)
      B.look(i % 2 ? '#5d6164' : '#42464a', 3).box(0.13, 0.004, 0.05, s * (IN[0] + 0.008), IN[1] - 0.05 + i * 0.0135, Zf - 0.115);
  }
  if (lite) {
    B.look('#15171a', 3).box(0.2, 0.09, 0.02, 0, -0.35, 2.03);
    return;
  }
  B.look('#0d0e0f', 3).box(0.19, 0.075, 0.012, 0, -0.345, Zf - 0.004);
  B.look('#c9cdcf', 0);
  for (const [w, h, y] of [
    [0.21, 0.01, -0.35],
    [0.21, 0.01, -0.27],
  ])
    B.box(w, h, 0.022, 0, y, Zf - 0.002);
  for (const s of [1, -1]) B.box(0.01, 0.09, 0.022, s * 0.1, -0.35, Zf - 0.002);
  B.look('#5b5f62', 3);
  for (let i = 1; i < 9; i++) B.box(0.003, 0.075, 0.014, -0.1 + i * 0.0222, -0.345, Zf - 0.001);
}
