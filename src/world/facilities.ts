// What stands on an airport besides aircraft, built over the mapped outline of every real building: terminals, piers, hangars, shelters, cargo sheds, towers.
import { THREE, KIND, clamp, random } from '../core/core';
import { HALLS } from './halls';
import type { Vec } from '../core/domain';
import type { Shape } from '../core/core';
const hyp = Math.hypot,
  V2 = (p: Vec) => new THREE.Vector2(p[0], p[1]);
const area2 = (r) => {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i],
      q = r[(i + 1) % r.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};
/** Corners in the order that makes [-dz, dx] point out of the building. */
const outward = (r) => (area2(r) > 0 ? [...r].reverse() : r);
const edges = (r) =>
  r.map((p: Vec, i) => {
    const q = r[(i + 1) % r.length],
      l = hyp(q[0] - p[0], q[1] - p[1]) || 1e-6,
      d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    return { p, q, l, d, n: [-d[1], d[0]], ry: Math.atan2(-d[1], d[0]) };
  });
export const along = (e, s: number, out = 0) => [e.p[0] + e.d[0] * s + e.n[0] * out, e.p[1] + e.d[1] * s + e.n[1] * out];
/** The same outline pushed outwards. */
export function grow(r, m: number) {
  if (!m) return r;
  const E = edges(r),
    n = r.length;
  return r.map((p, i) => {
    const a = E[(i + n - 1) % n].n,
      b = E[i].n,
      k = 1 + a[0] * b[0] + a[1] * b[1],
      c = Math.min(m / Math.max(k, 0.25), m * 2.2);
    return [p[0] + (a[0] + b[0]) * c, p[1] + (a[1] + b[1]) * c];
  });
}

/** A building's outline with its own axes: u along the long side, v across. */
export class Plot {
  r: any;
  e: any;
  area: number;
  c: number[];
  L: number;
  W: number;
  d: any;
  n: any[];
  ry: number;
  constructor(ring) {
    this.r = outward(ring);
    this.e = edges(this.r);
    this.area = Math.abs(area2(ring));
    let best = null;
    for (const e of this.e) {
      if (e.l < 2) continue;
      let a = 1e9,
        b = -1e9,
        c = 1e9,
        f = -1e9;
      for (const p of this.r) {
        const u = p[0] * e.d[0] + p[1] * e.d[1],
          v = p[0] * e.n[0] + p[1] * e.n[1];
        a = Math.min(a, u);
        b = Math.max(b, u);
        c = Math.min(c, v);
        f = Math.max(f, v);
      }
      const s = (b - a) * (f - c);
      if (!best || s < best.s - 0.5) best = { s, d: e.d, a, b, c, f };
    }
    let { d, a, b, c, f } = best,
      n = [-d[1], d[0]];
    const mid = [(a + b) / 2, (c + f) / 2];
    this.c = [d[0] * mid[0] + n[0] * mid[1], d[1] * mid[0] + n[1] * mid[1]];
    this.L = b - a;
    this.W = f - c;
    if (this.W > this.L) {
      [this.L, this.W] = [this.W, this.L];
      d = n;
      n = [-d[1], d[0]];
    }
    this.d = d;
    this.n = n;
    this.ry = Math.atan2(-d[1], d[0]);
  }
  uv(x: number, z: number) {
    const a = x - this.c[0],
      b = z - this.c[1];
    return [a * this.d[0] + b * this.d[1], a * this.n[0] + b * this.n[1]];
  }
  at(u: number, v: number) {
    return [this.c[0] + this.d[0] * u + this.n[0] * v, this.c[1] + this.d[1] * u + this.n[1] * v];
  }
  has(x: number, z: number) {
    let c = false;
    const r = this.r;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    return c;
  }
  /** Long sides by how much pavement lies in front of them: most first. */
  sides(paved) {
    return this.e
      .filter((e) => e.l > 6)
      .map((e) => {
        let k = 0;
        for (const o of [8, 18, 30, 45]) for (const s of [0.2, 0.5, 0.8]) k += paved(...along(e, e.l * s, o)) ? 1 : 0;
        return { ...e, k };
      })
      .sort((a, b) => b.k - a.k || b.l - a.l);
  }
}

// ---------- roof shapes: height above the eaves at u, v ----------
export const ROOF = {
  flat: () => () => 0,
  barrel: (P, r: number) => (u: number, v: number) => r * Math.max(0, 1 - ((2 * v) / P.W) ** 2),
  sag: (P, r: number) => (u: number, v: number) => r * ((2 * v) / P.W) ** 2,
  sagU: (P, r: number) => (u: number) => r * ((2 * u) / P.L) ** 2,
  wave:
    (P, r: number, w = 60) =>
    (u: number) =>
      r * (0.5 - 0.5 * Math.cos((u / w) * 2 * Math.PI)),
  arcs:
    (P, r: number, w = 24) =>
    (u: number) => {
      const k = ((((u + P.L / 2) % w) + w) % w) / w;
      return r * Math.sqrt(Math.max(0, 1 - (2 * k - 1) ** 2));
    },
  gable: (P, r: number) => (u: number, v: number) => r * Math.max(0, 1 - Math.abs((2 * v) / P.W)),
  gables:
    (P, r: number, w = 30) =>
    (u: number) => {
      const k = ((((u + P.L / 2) % w) + w) % w) / w;
      return r * (1 - Math.abs(2 * k - 1));
    },
  hip: (P, r: number) => (u: number, v: number) =>
    Math.max(0, Math.min(r, (P.W / 2 - Math.abs(v)) * ((2 * r) / P.W), (P.L / 2 - Math.abs(u)) * ((2 * r) / P.W))),
  lean: (P, r: number) => (u: number, v: number) => r * (0.5 + v / P.W),
  cloud:
    (P, r: number, w = 70) =>
    (u: number, v: number) =>
      r * (0.5 + 0.25 * Math.cos((u / w) * 6.283) + 0.25 * Math.cos((v / w) * 6.283 + 1)),
};

/** Where a roof shape bends: lines of equal u and of equal v that its sheet and the walls under it must be cut along. */
function bends(P, kind: string, w = 24) {
  const u = [],
    v = [],
    L = P.L / 2 + 14,
    W = P.W / 2 + 14,
    run = (a: number, b: number, n: number, o) => {
      for (let i = 0; i <= n; i++) o.push(a + ((b - a) * i) / n);
    },
    from = -P.L / 2;
  if (kind === 'arcs')
    for (let a = from - w; a < L; a += w) for (const k of [0, 0.03, 0.09, 0.2, 0.35, 0.5, 0.65, 0.8, 0.91, 0.97]) u.push(a + w * k);
  else if (kind === 'gables') for (let a = from - w; a < L; a += w / 2) u.push(a);
  else if (kind === 'wave') run(-L, L, Math.ceil((2 * L) / (w / 9)), u);
  else if (kind === 'barrel' || kind === 'sag') run(-W, W, 12, v);
  else if (kind === 'gable') v.push(0);
  else if (kind === 'gableU') u.push(0);
  else if (kind === 'barrelU') run(-L, L, 14, u);
  return { u, v };
}
const slice = (poly, axis, c: number, uv) => {
  const A = [],
    B = [],
    n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i],
      q = poly[(i + 1) % n],
      a = uv(p)[axis] - c,
      b = uv(q)[axis] - c;
    (a <= 0 ? A : B).push(p);
    if ((a < -1e-4 && b > 1e-4) || (a > 1e-4 && b < -1e-4)) {
      const t = a / (a - b),
        m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      A.push(m);
      B.push(m);
    }
  }
  return [A, B];
};
/** Points along an edge at every bend it crosses. */
const stops = (e, P: Plot, cut) => {
  const s = [0, e.l],
    a = P.uv(...(e.p as [any, any])),
    b = P.uv(...(e.q as [any, any]));
  for (const [k, list] of [
    [0, cut.u],
    [1, cut.v],
  ])
    for (const c of list) {
      const t = (c - a[k]) / (b[k] - a[k]);
      if (t > 0.002 && t < 0.998) s.push(t * e.l);
    }
  return s.sort((x, y) => x - y);
};

/** Roof sheet over an outline, following a height function, with an edge and an underside. */
export function sheet(
  B,
  P: Plot,
  y,
  H,
  {
    over = 0,
    thick = 0.5,
    top = ['#c9ccce', KIND.seam],
    edge = ['#e6e8e8', 0],
    under = ['#b9bcbc', KIND.panel],
    step = 7,
    turn = false,
    cut = null,
  } = {},
) {
  const ring = grow(P.r, over),
    T = THREE.ShapeUtils.triangulateShape(ring.map(V2), []),
    h = (x: number, z: number) => H(...P.uv(x, z)),
    g = (x, z) => {
      const e = 0.4,
        a = (h(x + e, z) - h(x - e, z)) / (2 * e),
        b = (h(x, z + e) - h(x, z - e)) / (2 * e),
        l = hyp(a, 1, b);
      return [-a / l, 1 / l, -b / l];
    };
  const tris = [],
    split = (a: number[], b: number[], c, n: number) => {
      const l = [hyp(a[0] - b[0], a[1] - b[1]), hyp(b[0] - c[0], b[1] - c[1]), hyp(c[0] - a[0], c[1] - a[1])],
        m = Math.max(...l);
      if (m <= step || n > 14) return tris.push([a, b, c]);
      const i = l.indexOf(m),
        [p, q, o] = [
          [a, b, c],
          [b, c, a],
          [c, a, b],
        ][i],
        k = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      split(p, k, o, n + 1);
      split(k, q, o, n + 1);
    };
  if (cut)
    for (const t of T) {
      let parts = [t.map((i) => ring[i])];
      for (const [k, list] of [
        [0, cut.u],
        [1, cut.v],
      ])
        for (const c of list) parts = parts.flatMap((q) => slice(q, k, c, (p) => P.uv(...(p as [any, any])))).filter((q) => q.length > 2);
      for (const q of parts)
        for (let i = 1; i < q.length - 1; i++) if (Math.abs(area2([q[0], q[i], q[i + 1]])) > 0.01) tris.push([q[0], q[i], q[i + 1]]);
    }
  else for (const t of T) split(ring[t[0]], ring[t[1]], ring[t[2]], step > 500 ? 99 : 0);
  B.look(...top);
  for (const t of tris) {
    const m = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3];
    for (const [x, z] of t) {
      const [u, v] = P.uv(x, z),
        N = g(x + (m[0] - x) * 0.12, z + (m[1] - z) * 0.12);
      B.v(x, y + h(x, z), z, ...N, turn ? v : u, turn ? u : v);
    }
  }
  if (over > 0.2) {
    B.look(...under);
    for (const t of tris)
      for (const [x, z] of t) {
        const n = g(x, z),
          [u, v] = P.uv(x, z);
        B.v(x, y + h(x, z) - thick, z, -n[0], -n[1], -n[2], u, v);
      }
  }
  B.look(...edge);
  for (const e of edges(ring)) {
    const S = cut ? stops(e, P, cut) : null,
      n = S ? S.length - 1 : Math.max(1, Math.ceil(e.l / Math.min(step, 60)));
    for (let i = 0; i < n; i++) {
      const a = along(e, S ? S[i] : (e.l * i) / n),
        b = along(e, S ? S[i + 1] : (e.l * (i + 1)) / n),
        A = y + h(...(a as [any, any])),
        C = y + h(...(b as [any, any]));
      B.quad([a[0], A - thick, a[1]], [b[0], C - thick, b[1]], [b[0], C + 0.05, b[1]], [a[0], A + 0.05, a[1]], [0, 0, 1, 0, 1, 1, 0, 1]);
    }
  }
}
/** Walls in bands, the last one reaching up to the roof. bands: [top or null, look] */
export function walls(B, P: Plot, y, H, bands, { step = 8, ground = 0, skip, cut }: any = {}) {
  let s0 = 0;
  for (const e of P.e) {
    const S = H && cut ? stops(e, P, cut) : null,
      n = S ? S.length - 1 : H ? Math.max(1, Math.ceil(e.l / step)) : 1,
      base = bands(e);
    let lo = -1.5 + ground;
    if (!skip?.(e))
      for (const [hi, look] of base) {
        B.look(...look);
        for (let i = 0; i < n; i++) {
          const s1 = S ? S[i] : (e.l * i) / n,
            s2 = S ? S[i + 1] : (e.l * (i + 1)) / n,
            a = along(e, s1),
            b = along(e, s2),
            t = (p: Vec) => (typeof hi === 'number' ? hi : hi[0] + (H ? H(...P.uv(...(p as [any, any]))) : 0)),
            A = t(a),
            C = t(b),
            u0 = s0 + s1,
            u1 = s0 + s2;
          B.quad(
            [a[0], y + lo, a[1]],
            [b[0], y + lo, b[1]],
            [b[0], y + C, b[1]],
            [a[0], y + A, a[1]],
            [u0, Math.max(0, lo), u1, Math.max(0, lo), u1, C, u0, A],
          );
        }
        lo = typeof hi === 'number' ? hi : H ? lo : hi[0]; // under a flat roof every band has its own height
      }
    s0 += e.l;
  }
}
/** A strip along every wall. */
export function ledge(B, P, y: number, h: number, out: number, look, ok?) {
  B.look(...look);
  for (const e of P.e) {
    if (ok && !ok(e)) continue;
    const [x, z] = along(e, e.l / 2, out / 2 - 0.05);
    B.push(x, y, z, e.ry)
      .box(e.l + out * 1.6, h, out + 0.1)
      .pop();
  }
}
/** Uprights along the walls, up to the roof. */
export function ribs(B, P, y, y0: number, eave: number, H, step: number, w: number, d: number, look, { ok, out = 0, lean = 0 }: any = {}) {
  B.look(...look);
  for (const e of P.e) {
    if (e.l < step * 0.8 || (ok && !ok(e))) continue;
    const n = Math.max(1, Math.round(e.l / step));
    for (let i = 0; i <= n; i++) {
      const s = clamp((e.l * i) / n, w / 2, e.l - w / 2),
        [x, z] = along(e, s, out),
        t = y + eave + (H ? H(...P.uv(...along(e, s))) : 0);
      if (lean || w === d) {
        const [X, Z] = along(e, s, out + lean);
        B.tube([x, y + y0, z], [X, t, Z], w / 2, w * 0.42, 8, false);
      } else
        B.push(x, y + y0, z, e.ry)
          .box(w, t - y - y0, d)
          .pop();
    }
  }
}
const roofLow = (P, H, x: number, z: number) => (H ? H(...P.uv(x, z)) : 0);
/** Air handling units, ducts, vents and a stair head, scattered but kept off the edge. */
export function plant(B, P, y, eave, H, seed: number, n: number, ctx) {
  if (ctx?.far(...P.c)) return;
  if (ctx?.lite) n = Math.min(n, 5);
  const rnd = random(seed);
  for (let i = 0, k = 0; i < n * 5 && k < n; i++) {
    const u = (rnd() - 0.5) * (P.L - 8),
      v = (rnd() - 0.5) * (P.W - 8),
      [x, z] = P.at(u, v);
    if (
      ![
        [3, 3],
        [-3, 3],
        [3, -3],
        [-3, -3],
      ].every(([a, b]) => P.has(x + a, z + b))
    )
      continue;
    k++;
    const t = y + eave + roofLow(P, H, x, z) - 0.2,
      m = i % 4;
    B.push(x, t, z, P.ry);
    if (m === 0) {
      B.look('#b9bebf', KIND.metal).box(4.6, 2.2, 2.4, 0, 0.3, 0).look('#6d7375', 0).box(4.8, 0.3, 2.6, 0, 0, 0);
      for (const q of [-1.2, 1.2])
        B.look('#3a3f42', 0)
          .tube([q, 2.5, 0], [q, 2.75, 0], 0.85, 0.85, 9)
          .look('#8d9395', 0)
          .tube([q, 2.75, 0], [q, 2.82, 0], 0.9, 0.9, 9, false);
    } else if (m === 1)
      B.look('#c9cdcd', KIND.metal)
        .box(9, 0.8, 1, 0, 0.5, 0)
        .box(1, 1.6, 1, 4.4, 0, 0)
        .look('#8d9395', 0)
        .box(0.15, 0.5, 1.2, -3, 0, 0)
        .box(0.15, 0.5, 1.2, 1, 0, 0);
    else if (m === 2) {
      for (let q = 0; q < 3; q++)
        B.look('#a4aaac', 0)
          .tube([q * 1.6 - 1.6, 0, 0], [q * 1.6 - 1.6, 1.1, 0], 0.35, 0.35, 10)
          .tube([q * 1.6 - 1.6, 1.1, 0], [q * 1.6 - 1.6, 1.4, 0], 0.55, 0.3, 10);
    } else
      B.look('#d5d7d5', KIND.panel)
        .box(3.4, 2.7, 3, 0, 0, 0)
        .look('#4a5256', 0)
        .box(1, 2, 0.08, 0, 0, 1.52)
        .look('#c3c6c6', 0)
        .box(3.8, 0.2, 3.4, 0, 2.7, 0);
    B.pop();
  }
}
/** Low wall round a flat roof with a metal cap. */
export function parapet(B, P, y, eave: number, h: number, look: (string | number)[], cap = ['#d9dcdc', 0]) {
  for (const e of P.e) {
    const [x, z] = along(e, e.l / 2, -0.15);
    B.push(x, y + eave - 0.4, z, e.ry)
      .look(...look)
      .box(e.l + 0.1, h + 0.4, 0.3)
      .look(...cap)
      .box(e.l + 0.3, 0.12, 0.5, 0, h + 0.4, 0)
      .pop();
  }
}

// ---------- terminals ----------
const CLEAR = ['#7b8a92', KIND.glass],
  RAMP = (c: string) => [c, KIND.ramp];
/** How each real terminal is put together. e: eaves, roof: shape and rise, wall on the air side, wall on the town side. */
export const LOOKS = {
  tp1: {
    e: 17,
    roof: ['sag', 7],
    over: 9,
    top: ['#b9ab8f', KIND.seam],
    edge: ['#d8cfb9', KIND.panel],
    under: ['#8b6f49', KIND.panel],
    wall: ['#cfc6b2', KIND.panel],
    lean: 5,
    pillar: ['#d6cdb8', KIND.concrete],
    col: 9,
    mast: 0,
  },
  tp1p: {
    e: 12.5,
    roof: ['flat', 0],
    wall: ['#b8a98f', KIND.stone],
    band: 1,
    top: ['#a7a69f', KIND.concrete],
    cap: ['#d8cfb9', 0],
    rib: ['#cdbfa4', 0, 6],
  },
  tp2: {
    e: 21,
    roof: ['arcs', 5, 30],
    over: 3,
    top: ['#bfc6ca', KIND.seam],
    edge: ['#e3e6e7', 0],
    wall: ['#d7dadb', KIND.panel],
    rib: ['#e8eaea', 0, 7.5],
    turn: 1,
  },
  tp2p: {
    e: 14.5,
    roof: ['flat', 0],
    wall: ['#f1f1ea', KIND.ribbon],
    air: ['#f1f1ea', KIND.ribbon],
    top: ['#b4b5b0', KIND.concrete],
    cap: ['#f0f0ea', 0],
    rib: ['#efefe8', 0, 15],
  },
  tp2h: { e: 17, roof: ['flat', 0], wall: ['#d7dadb', KIND.panel], top: ['#a5a9aa', KIND.concrete], cap: ['#e3e6e7', 0] },
  tp3: {
    e: 27,
    roof: ['cloud', 11, 92],
    over: 7,
    top: ['#e4e6e4', KIND.seam],
    edge: ['#f0f1ef', 0],
    under: ['#d9cfbb', KIND.panel],
    site: 1,
    col: 18,
    pillar: ['#dfe1df', 0],
    wall: ['#c6c9c8', KIND.panel],
  },
  tp3p: {
    e: 15,
    roof: ['wave', 3.2, 64],
    over: 3.5,
    top: ['#e2e5e4', KIND.seam],
    edge: ['#f0f1ef', 0],
    under: ['#d9cfbb', KIND.panel],
    wall: ['#d9dcdb', KIND.panel],
    rib: ['#eceeec', 0, 8],
  },
  ss1: {
    e: 16,
    roof: ['flat', 0],
    wall: ['#7d4336', KIND.panel],
    air: ['#d8d2c4', KIND.ribbon],
    top: ['#a9aaa6', KIND.concrete],
    cap: ['#d8952a', KIND.seam],
    rib: ['#8f857a', KIND.concrete, 10.2],
    front: 1,
    brim: 1.7,
  },
  ss2: {
    e: 15,
    roof: ['flat', 0],
    wall: ['#dfe0dc', KIND.panel],
    top: ['#a3a5a2', KIND.concrete],
    cap: ['#c9cccb', 0],
    rib: ['#eceeec', 0, 9],
  },
  mq1: {
    e: 16,
    roof: ['wave', 4.6, 63],
    over: 5,
    top: ['#8d9498', KIND.seam],
    edge: ['#a5abae', 0],
    under: ['#6f757a', KIND.panel],
    wall: ['#83898d', KIND.panel],
    rib: ['#6b7175', 0, 9],
    col: 10.5,
    pillar: ['#777d81', 0],
  },
  mq2: {
    e: 12,
    roof: ['barrel', 3],
    over: 2,
    top: ['#8ea6b4', KIND.seam],
    edge: ['#e9ebea', 0],
    wall: ['#e2e2dc', KIND.ribbon],
    rib: ['#eeefec', 0, 9],
    turn: 1,
  },
  kh1: {
    e: 18,
    roof: ['arcs', 5.5, 38],
    over: 3.5,
    top: ['#b9c3c8', KIND.seam],
    edge: ['#e8ebec', 0],
    under: ['#c4c9ca', KIND.panel],
    wall: ['#d3d9da', KIND.panel],
    rib: ['#e8ebec', 0, 8],
    turn: 1,
  },
  kh2: {
    e: 12,
    roof: ['flat', 0],
    wall: ['#d9cfbd', KIND.ribbon],
    top: ['#a9a69e', KIND.concrete],
    cap: ['#efe8da', 0],
    rib: ['#efe8da', 0, 9],
  },
  yu: {
    e: 13,
    roof: ['gables', 6.5, 44],
    over: 3,
    top: ['#8f9a9f', KIND.seam],
    edge: ['#e6e8e7', 0],
    under: ['#c9ccca', KIND.panel],
    wall: ['#e0e2e0', KIND.stone],
    rib: ['#eceeed', KIND.stone, 5.5],
    turn: 1,
  },
  fn: {
    e: 9,
    roof: ['hip', 5.5],
    over: 3.4,
    top: ['#686f76', KIND.seam],
    edge: ['#e9ebea', 0],
    under: ['#cfd1cd', KIND.panel],
    wall: ['#a2948c', KIND.stone],
    rib: ['#e4e4de', 0, 8.5],
    col: 8.5,
    pillar: ['#8a7c78', 0],
  },
  qc: {
    e: 14,
    roof: ['barrel', 6.5],
    over: 3,
    top: ['#dfe5e7', KIND.seam],
    edge: ['#f3f5f5', 0],
    under: ['#d5dadb', KIND.panel],
    wall: ['#d8dcdc', KIND.panel],
    rib: ['#f0f3f3', 0, 9],
    turn: 1,
  },
  nn: {
    e: 9.4,
    roof: ['flat', 0],
    wall: ['#b67a64', KIND.ribbon],
    top: ['#a9a69e', KIND.concrete],
    cap: ['#dde2df', 0],
    rib: ['#c98d76', KIND.stone, 8],
    wheel: 1,
  },
  ku: {
    e: 8.4,
    roof: ['hip', 3.6],
    over: 1.6,
    top: ['#b7ab8f', KIND.seam],
    edge: ['#d98645', 0],
    wall: ['#dbd2bb', KIND.ribbon],
    rib: ['#cabf9f', 0, 7.5],
    block: 1,
  },
};
/** Haneda and Narita: each terminal has halls (one look, and a lower one with s behind it for the small halls and satellites) and glazed piers (p). */
const WHITE_PIER = {
    e: 12.5,
    roof: ['flat', 0],
    wall: ['#e4e6e4', KIND.panel],
    top: ['#b9bcba', KIND.concrete],
    cap: ['#f0f1ef', 0],
    rib: ['#eef0ee', 0, 9],
    full: 1,
  },
  JAPAN = {
    tt1: {
      e: 21,
      roof: ['barrel', 5],
      over: 3,
      top: ['#c4cacc', KIND.seam],
      edge: ['#eceeed', 0],
      wall: ['#dcdfde', KIND.panel],
      rib: ['#f0f1f0', 0, 9],
      full: 1,
    },
    tt2: {
      e: 22,
      roof: ['barrel', 7],
      over: 5,
      top: ['#aebbc2', KIND.seam],
      edge: ['#e3e8ea', 0],
      under: ['#cfd4d5', KIND.panel],
      wall: ['#d3dadd', KIND.panel],
      glass: ['#6d8ea3', KIND.glass],
      rib: ['#e6ebed', 0, 7.5],
      full: 1,
    },
    tt3: {
      e: 21,
      roof: ['barrel', 9],
      over: 8,
      top: ['#e9ebea', KIND.seam],
      edge: ['#f5f6f5', 0],
      under: ['#d8c9ae', KIND.panel],
      wall: ['#e3e4e1', KIND.panel],
      rib: ['#f2f3f1', 0, 12],
      col: 14,
      pillar: ['#eceeec', 0],
      full: 1,
    },
    aa1: {
      e: 22,
      roof: ['flat', 0],
      wall: ['#cfc9bb', KIND.panel],
      top: ['#aaa89f', KIND.concrete],
      cap: ['#e2ddd1', 0],
      rib: ['#dcd6c8', KIND.concrete, 9],
      full: 1,
    },
    aa2: {
      e: 23,
      roof: ['barrel', 6],
      over: 4,
      top: ['#b4bdc1', KIND.seam],
      edge: ['#e8ebeb', 0],
      wall: ['#d5dad9', KIND.panel],
      glass: ['#6f8d99', KIND.glass],
      rib: ['#e9ecec', 0, 8],
      full: 1,
    },
    aa3: {
      e: 12,
      roof: ['flat', 0],
      wall: ['#eceeec', KIND.ribbon],
      air: ['#eceeec', KIND.ribbon],
      top: ['#b9bcba', KIND.concrete],
      cap: ['#3b7fae', 0],
      rib: ['#f4f5f4', 0, 12],
      full: 1,
    },
  };
Object.assign(LOOKS, JAPAN, {
  tt1p: WHITE_PIER,
  tt1s: { ...JAPAN.tt1, e: 16, roof: ['barrel', 4] },
  tt2p: { ...WHITE_PIER, glass: JAPAN.tt2.glass, rib: ['#e6ebed', 0, 7.5] },
  tt2s: { ...JAPAN.tt2, e: 17, roof: ['barrel', 4] },
  tt3p: { ...WHITE_PIER, e: 13.5, top: ['#d3d6d4', KIND.seam] },
  tt3s: { ...JAPAN.tt3, e: 17, roof: ['barrel', 5], over: 5, col: 0 },
  aa1p: { ...JAPAN.aa1, e: 12.5 },
  aa1s: { ...JAPAN.aa1, e: 15 },
  aa2p: { ...WHITE_PIER, glass: JAPAN.aa2.glass },
  aa2s: { ...JAPAN.aa2, e: 16, roof: ['barrel', 4] },
  aa3p: { ...JAPAN.aa3, e: 9.5 },
  aa3s: { ...JAPAN.aa3, e: 9.5 },
});
/** A passenger terminal, by its own builder if it has one, otherwise from its outline and style. */
export function terminal(B, b, P, y, ctx) {
  if (HALLS[b.s]) return HALLS[b.s](B, b, P, y, ctx);
  const K: any = LOOKS[b.s] ?? LOOKS.ss2,
    G = K.glass ?? CLEAR,
    H = K.roof[0] === 'flat' ? null : ROOF[K.roof[0]](P, K.roof[1], K.roof[2]),
    cut =
      H && !['cloud', 'hip'].includes(K.roof[0]) ? bends(P, K.roof[0], K.roof[2] ?? { wave: 60, arcs: 24, gables: 30 }[K.roof[0]]) : null,
    e0 = b.h2 ?? K.e,
    step = H ? 6 : 800,
    rnd = random(Math.round(P.area)),
    air = new Map(P.e.map((e) => [e, [6, 14, 24].filter((o) => ctx.paved(...along(e, e.l / 2, o))).length >= 2]));
  const slim = P.W < 34,
    glazed = K.wall[1] === KIND.ribbon ? K.wall : G;
  if (K.site) {
    // still being built: the roof is up, the halls below are open to the wind
    for (let u = -P.L / 2 + 14; u < P.L / 2 - 6; u += 30)
      for (let v = -P.W / 2 + 14; v < P.W / 2 - 6; v += 30) {
        const [x, z] = P.at(u, v);
        if (!P.has(x, z)) continue;
        const t = y + e0 + H(u, v) - 1.6;
        B.look(...K.pillar).tube([x, y, z], [x, t - 7, z], 1, 0.75, 12, false);
        for (let k = 0; k < 4; k++) {
          const a = k * 1.571 + 0.785;
          B.tube(
            [x, t - 7, z],
            [x + Math.cos(a) * 9, y + e0 + H(...P.uv(x + Math.cos(a) * 9, z + Math.sin(a) * 9)) - 0.9, z + Math.sin(a) * 9],
            0.4,
            0.28,
            7,
            false,
          );
        }
      }
    const floor = (h: number, m: number) => {
      const Q = new Plot(
        P.r.map((p) => {
          const [u, v] = P.uv(...p);
          return P.at(u * m, v * m);
        }),
      );
      sheet(B, Q, y + h, () => 0, {
        over: 0.3,
        thick: 0.7,
        top: ['#9b9d9b', KIND.concrete],
        edge: ['#aeb1af', KIND.concrete],
        under: ['#7f8381', KIND.concrete],
        step: 900,
      });
      return Q;
    };
    floor(7.5, 0.95);
    const Q = floor(14.5, 0.9);
    walls(B, Q, y, null, () => [[7.4, ['#8f9492', KIND.ramp]]], {});
    walls(B, Q, y, null, (e) => [[14.2, e.l > 60 ? G : ['#c1c4c2', KIND.panel]]], { ground: 9 });
    sheet(B, P, y + e0, H, { over: K.over, thick: 1.5, top: K.top, edge: K.edge, under: K.under, step: 9 });
    // skylights in rows and the gutters between the roof panels
    const lay = (u0: number, u1: number, v0: number, v1: number, up: number) => {
      const q = [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ].map(([u, v]) => {
        const [x, z] = P.at(u, v);
        return P.has(x, z) ? [x, y + e0 + H(u, v) + up, z] : null;
      });
      if (q.some((p) => !p)) return;
      const [a, b, , d] = q,
        s = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]);
      B.quad(...((s > 0 ? q : [q[1], q[0], q[3], q[2]]) as [any, any, any, any]));
    };
    for (let u = -P.L / 2 + 9; u < P.L / 2 - 9; u += 18)
      for (let v = -P.W / 2 + 6; v < P.W / 2 - 6; v += 9) {
        B.look('#a9b1b3', 0);
        lay(u - 0.35, u + 0.35, v - 4.5, v + 4.5, 0.32);
        if (Math.round((v + P.W / 2 - 6) / 9) % 3 === 1) {
          B.look('#f2f4f3', 0);
          lay(u + 4.2, u + 13.8, v - 2.1, v + 2.1, 0.36);
          B.look('#6f8794', KIND.glass);
          lay(u + 4.8, u + 13.2, v - 1.5, v + 1.5, 0.5);
        }
      }
    for (const [u, v] of [
      [-P.L * 0.56, P.W * 0.2],
      [P.L * 0.56, -P.W * 0.25],
      [P.L * 0.1, P.W * 0.6],
    ])
      crane(B, ...(P.at(u, v) as [any, any]), y, 62 + rnd() * 14, rnd() * 6);
    return e0 + K.roof[1];
  }
  walls(
    B,
    P,
    y,
    H,
    (e) => {
      const A = air.get(e);
      if (A)
        return [
          [4.4, RAMP(K.air ? '#c9c6bb' : '#a9adac')],
          [5.1, K.edge ?? K.cap ?? K.wall],
          ...(K.band
            ? [
                [7, K.wall],
                [10.6, G],
                [[e0], K.wall],
              ]
            : [[[e0 - (H ? 0 : 1)], e.l > (K.full ? 2.5 : 9) ? (K.air ?? G) : K.wall], ...(H ? [] : [[[e0], K.wall]])]),
        ];
      const show = K.full ? e.l > 5 : e.l > 26 && !slim;
      if (K.front && show)
        return [
          [5.2, G],
          [5.9, K.cap],
          [9.4, K.wall],
          [12, G],
          [[e0], K.wall],
        ];
      return K.wall[1] === KIND.ribbon
        ? [
            [4.6, show ? G : K.wall],
            [[e0], K.wall],
          ]
        : K.band
          ? [
              [6.6, K.wall],
              [10.4, G],
              [[e0], K.wall],
            ]
          : show
            ? [
                [5.2, G],
                [5.9, K.edge ?? K.cap ?? K.wall],
                [[e0], G],
              ]
            : [[[e0], K.wall]];
    },
    { step, cut },
  );
  if (!K.over || K.band) ledge(B, P, y + 4.5, 0.35, 0.7, K.edge ?? K.cap ?? K.wall);
  if (K.rib) ribs(B, P, y, 5, e0 - 0.2, H, K.rib[2], 0.34, 0.75, [K.rib[0], K.rib[1]], { out: 0.25 });
  ribs(B, P, y, 0, 4.5, null, 12, 0.7, 0.7001, ['#c3c6c5', KIND.concrete], { ok: (e) => air.get(e), out: 0.35 });
  if (K.col)
    ribs(B, P, y, 0, e0 - 0.6, H, K.col, 0.8, 0.8, K.pillar, {
      ok: (e) => e.l > 24 && !air.get(e),
      out: (K.over ?? 3) - (K.lean ? K.lean + 1.5 : 1),
      lean: K.lean ?? 0,
    });
  if (H)
    sheet(B, P, y + e0, H, {
      over: K.over,
      thick: 0.9,
      top: K.top,
      edge: K.edge,
      under: K.under,
      turn: !!K.turn,
      cut,
      step: K.roof[0] === 'arcs' || K.roof[0] === 'gables' ? 4.5 : 7,
    });
  else {
    sheet(B, P, y + e0, () => 0, { top: K.top, step: 900, thick: 0.2, edge: K.cap });
    parapet(B, P, y, e0, 1.2, K.wall[1] === KIND.ribbon ? [K.wall[0], KIND.panel] : K.wall, K.cap);
  }
  if (!H || ['barrel', 'flat'].includes(K.roof[0])) plant(B, P, y, e0, H, Math.round(P.area), Math.min(26, P.area / (H ? 1500 : 620)), ctx);
  const rows = K.full ? Math.max(1, Math.floor(P.W / 46)) : 1;
  if (!H && P.area > (K.full ? 1500 : 5000))
    for (let i = 0; i < rows * Math.ceil((P.L - 40) / 26); i++) {
      const [x, z] = P.at(-P.L / 2 + 20 + Math.floor(i / rows) * 26, (((i % rows) + 0.5) / rows - 0.5) * P.W);
      if (
        ![
          [7, 3],
          [-7, 3],
          [7, -3],
          [-7, -3],
        ].every(([a, c]) => P.has(x + a, z + c))
      )
        continue;
      B.push(x, y + e0, z, P.ry)
        .look('#d9dcdb', 0)
        .box(13, 0.8, 5)
        .look('#7b8a92', KIND.glass)
        .box(12.4, 1.5, 4, 0, 0.7, 0, 0.72)
        .pop();
    }
  // the front door side: canopy, kerb, taxi rank
  const land = P.sides(ctx.paved)
    .filter((e) => !air.get(e) && e.l > 28 && e.k < 3)
    .sort((a, c) => c.l - a.l)[0];
  if (land && !slim) {
    const d = 11,
      n = Math.max(2, Math.round(land.l / 13)),
      [x, z] = along(land, land.l / 2, d / 2);
    B.push(x, y + 5.4, z, land.ry)
      .look(...(K.edge ?? K.cap))
      .box(land.l * 0.94, 0.5, d)
      .look('#7b8a92', KIND.glass)
      .box(land.l * 0.9, 0.06, d * 0.7, 0, 0.5, 0)
      .pop();
    B.look('#d3d6d5', 0);
    for (let i = 0; i <= n; i++) {
      const p = along(land, land.l * (0.05 + (0.9 * i) / n), d - 1.2);
      B.tube([p[0], y - 1, p[1]], [p[0], y + 5.4, p[1]], 0.22, 0.22, 10, false);
    }
    const [kx, kz] = along(land, land.l / 2, d * 0.45);
    B.push(kx, y - 0.6, kz, land.ry)
      .look('#b7b5ad', KIND.concrete)
      .box(land.l * 0.96, 0.78, d * 0.9)
      .pop();
    for (let s = 14; s < land.l - 14; s += 6.6)
      if (rnd() > 0.34) {
        const p = along(land, s, d + 1.6);
        ctx.car(...p, land.ry, rnd() > 0.45 ? 1 : 0);
      }
    for (let s = 10; s < land.l - 10; s += 22) {
      const p = along(land, s, 0.12);
      B.push(p[0], y + 0.2, p[1], land.ry)
        .look('#30383d', 0)
        .box(5, 3.2, 0.12)
        .look('#91a3ac', KIND.glass)
        .box(2.2, 2.9, 0.1, -1.15, 0, 0.06)
        .box(2.2, 2.9, 0.1, 1.15, 0, 0.06)
        .pop();
    }
  }
  if (K.brim)
    for (const e of P.e) {
      const [x, z] = along(e, e.l / 2, K.brim / 2);
      B.push(x, y + e0 - 2.3, z, e.ry)
        .look(...K.cap)
        .box(e.l + K.brim * 2, 2.6, K.brim)
        .pop();
    }
  if (land && K.wheel) {
    const [x, z] = along(land, land.l / 2, 0.9),
      w = Math.min(46, land.l * 0.5),
      R = 7.6;
    B.push(x, y, z, land.ry);
    B.look('#cbd1cd', KIND.panel)
      .box(R * 2.2, e0 + 4, 2.4, 0, 0, -0.6)
      .look('#7b8a92', KIND.glass);
    for (const s of [1, -1])
      B.quad(
        [s > 0 ? R * 1.1 : -w / 2, e0, 0.4],
        [s > 0 ? w / 2 : -R * 1.1, e0, 0.4],
        [s > 0 ? w / 2 : -R * 1.1, e0 + (s > 0 ? 6 : 2), 0.4],
        [s > 0 ? R * 1.1 : -w / 2, e0 + (s > 0 ? 2 : 6), 0.4],
        [0, 0, 8, 0, 8, 5, 0, 5],
      );
    const c = e0 + 3.2;
    B.look('#d5dad7', KIND.panel).tube([0, c, -1.6], [0, c, 1.1], R, R, 40).look('#aab2b0', 0);
    for (const q of [R * 0.96, R * 0.62, R * 0.2])
      for (let i = 0; i < 40; i++) {
        const p = (k: number) => [Math.cos((k / 40) * 6.28319) * q, c + Math.sin((k / 40) * 6.28319) * q, 1.15];
        B.tube(p(i), p(i + 1), 0.13, 0.13, 5, false);
      }
    for (let i = 0; i < 8; i++) {
      const a = i * 0.7854;
      B.tube(
        [Math.cos(a) * R * 0.2, c + Math.sin(a) * R * 0.2, 1.15],
        [Math.cos(a) * R * 0.96, c + Math.sin(a) * R * 0.96, 1.15],
        0.13,
        0.13,
        5,
        false,
      );
    }
    B.pop();
  }
  if (land && K.block) {
    const [x, z] = along(land, land.l * 0.84, -1.5);
    B.push(x, y, z, land.ry)
      .look('#d3cbb6', KIND.stone)
      .box(6.5, e0 + 9, 6, 0, 0, 0)
      .look('#46545a', KIND.glass)
      .box(2.6, 5, 6.1, 0.6, e0 + 3, 0)
      .pop();
  }
  if (b.n2) {
    const main = land ?? P.sides(ctx.paved).slice(-1)[0],
      w = Math.min(main.l * 0.62, 58);
    ctx.name(
      b.n2,
      ...along(main, main.l / 2, K.wheel ? 9.5 : land && !H ? 0.5 : (K.over ?? 0) + 0.4),
      y + (K.wheel ? 5 : e0) + (H ? H(...P.uv(...along(main, main.l / 2))) + 0.4 : 0.4),
      Math.atan2(main.n[0], main.n[1]),
      w,
    );
    const a = P.sides(ctx.paved)[0];
    if (air.get(a) && a !== main && a.l > 40)
      ctx.name(
        b.n2,
        ...along(a, a.l / 2, (K.over ?? 0) + 0.4),
        y + e0 + (H ? H(...P.uv(...along(a, a.l / 2))) + 0.4 : 0.4),
        Math.atan2(a.n[0], a.n[1]),
        Math.min(a.l * 0.5, 58),
      );
  }
  return e0 + (H ? K.roof[1] : 1);
}
/** A tower crane. */
function crane(B, x, z, y, h, a) {
  B.push(x, y, z, a).look('#e2b21a', 0);
  for (const [i, k] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ])
    B.box(0.22, h, 0.22, i * 0.95, 0, k * 0.95);
  for (let s = 0; s < h; s += 3) {
    B.box(1.9, 0.12, 0.12, 0, s, 0.95)
      .box(1.9, 0.12, 0.12, 0, s, -0.95)
      .box(0.12, 0.12, 1.9, 0.95, s, 0)
      .box(0.12, 0.12, 1.9, -0.95, s, 0)
      .tube([-0.95, s, 0.95], [0.95, Math.min(h, s + 3), 0.95], 0.07, 0.07, 4, false)
      .tube([0.95, s, -0.95], [-0.95, Math.min(h, s + 3), -0.95], 0.07, 0.07, 4, false);
  }
  B.box(1.5, 2, 2, 1.3, h - 1, 0)
    .box(56, 0.2, 0.2, 21, h + 1.4, 0.7)
    .box(56, 0.2, 0.2, 21, h + 1.4, -0.7)
    .box(50, 0.2, 0.2, 21, h + 3, 0);
  for (let s = -4; s < 46; s += 3)
    B.tube([s, h + 1.5, 0.7], [s + 1.5, h + 3, 0], 0.06, 0.06, 4, false).tube(
      [s + 3, h + 1.5, -0.7],
      [s + 1.5, h + 3, 0],
      0.06,
      0.06,
      4,
      false,
    );
  B.tube([0, h + 1, 0], [0, h + 9, 0], 0.5, 0.15, 6)
    .tube([0, h + 9, 0], [34, h + 3, 0], 0.06, 0.06, 4)
    .tube([0, h + 9, 0], [-6, h + 2, 0], 0.06, 0.06, 4)
    .look('#8d9090', KIND.concrete)
    .box(3, 2.6, 2, -5, h - 0.8, 0)
    .look('#30343a', 0)
    .tube([28, h + 1.4, 0], [28, h * 0.45, 0], 0.05, 0.05, 4)
    .look('#ff3a1a', KIND.light)
    .box(0.4, 0.4, 0.4, 0, h + 9, 0)
    .pop();
}

// ---------- sheds of every sort ----------
export function hangar(B: Shape, b, P, y: number, ctx) {
  const S = P.sides(ctx.paved),
    top = S[0],
    front = S.filter((e) => e.k >= top.k - 2 && e.l > Math.min(24, P.W * 0.7)).sort((a, c) => c.l - a.l)[0] ?? top,
    H = b.h ?? clamp(Math.min(P.W, front.l) * 0.3, 9, 33),
    across = Math.abs(front.d[0] * P.d[0] + front.d[1] * P.d[1]) < 0.7,
    rise = clamp((across ? P.W : P.L) * 0.045, 1.2, 6),
    R = across
      ? ROOF[P.area > 6000 ? 'barrel' : 'gable'](P, rise)
      : (u: number) => rise * (P.area > 6000 ? Math.max(0, 1 - ((2 * u) / P.L) ** 2) : 1 - Math.abs((2 * u) / P.L)),
    col = ['#c9d2d6', '#d8d5ca', '#b9c6cc', '#cfd2cc'][Math.round(P.area) % 4],
    trim = ['#2f5f86', '#7c8a90', '#3f6f63', '#a4503a'][Math.round(P.area / 3) % 4];
  const cut = bends(P, (P.area > 6000 ? 'barrel' : 'gable') + (across ? '' : 'U'));
  walls(
    B,
    P,
    y,
    R,
    () => [
      [1.2, ['#a5a6a1', KIND.concrete]],
      [[H], [col, KIND.metal]],
    ],
    { cut },
  );
  sheet(B, P, y + H, R, { over: 0.7, thick: 0.6, top: ['#aab3b6', KIND.seam], edge: [trim, 0], turn: !across, cut });
  const dw = front.l * 0.88,
    dh = H * 0.8,
    n = Math.max(2, Math.round(dw / 9.5)),
    lw = dw / n;
  const [fx, fz] = along(front, front.l / 2, 0);
  B.push(fx, y, fz, front.ry)
    .look(trim, KIND.panel)
    .box(front.l * 0.98, H * 0.13, 1, 0, dh, 0.35)
    .look('#5b6266', 0)
    .box(dw + 1, 0.3, 1.6, 0, dh - 0.25, 0.7)
    .box(dw + 1, 0.06, 1.6, 0, 0, 0.8)
    .look('#4c5357', 0)
    .box(0.7, dh, 0.8, -dw / 2 - 0.4, 0, 0.5)
    .box(0.7, dh, 0.8, dw / 2 + 0.4, 0, 0.5);
  for (let i = 0; i < n; i++) {
    const x = -dw / 2 + lw * (i + 0.5),
      o = i % 2 ? 0.45 : 0.85;
    B.look('#dfe3e4', KIND.metal)
      .box(lw + 0.25, dh - 0.4, 0.22, x, 0.1, o)
      .look('#8d979b', 0)
      .box(0.18, dh - 0.4, 0.3, x - lw / 2, 0.1, o)
      .look('#7b8a92', KIND.glass)
      .box(lw * 0.8, 1.5, 0.26, x, dh * 0.62, o)
      .look('#e8b21c', 0)
      .box(lw * 0.96, 0.3, 0.25, x, 0.12, o);
  }
  B.look('#2a3034', 0).box(1.1, 2.1, 0.3, -dw / 2 + lw * 0.5, 0.1, 1);
  for (let i = 0; i < 5; i++)
    B.look('#30363a', 0)
      .box(0.7, 0.3, 0.9, (i - 2) * front.l * 0.2, H * 0.95, 1.1)
      .look('#fff2cf', KIND.light)
      .box(0.6, 0.05, 0.5, (i - 2) * front.l * 0.2, H * 0.945, 1.2);
  B.pop();
  for (const e of P.e) {
    if (e.l < 14 || (e.p === front.p && e.q === front.q)) continue;
    const [x, z] = along(e, e.l / 2, 0.1);
    B.push(x, y, z, e.ry)
      .look('#9fb3bb', KIND.glass)
      .box(e.l * 0.86, 1.4, 0.16, 0, H * 0.66, 0);
    for (let s = -e.l / 2 + 7; s < e.l / 2; s += 12) B.look('#e3e6e6', 0).box(0.22, H, 0.3, s, 0, 0.05);
    B.look('#3e4a52', 0)
      .box(1.1, 2.1, 0.14, -e.l * 0.3, 0, 0.05)
      .look('#808a8e', KIND.metal)
      .box(4, 4.2, 0.2, e.l * 0.24, 0, 0)
      .pop();
  }
  const [ax, az] = [across ? P.d : P.n, 0];
  void az;
  for (let i = -2; i <= 2; i++) {
    const [x, z] = across ? P.at(i * P.L * 0.19, 0) : P.at(0, i * P.W * 0.19);
    if (
      ![
        [2, 2],
        [-2, 2],
        [2, -2],
        [-2, -2],
      ].every(([a, b]) => P.has(x + a, z + b))
    )
      continue;
    /* an L-shaped hall has no roof there */ B.push(x, y + H + rise - 0.2, z, Math.atan2(-ax[1], ax[0]))
      .look('#8f989b', KIND.metal)
      .box(3.4, 1.2, 1.8)
      .look('#c3c9cb', 0)
      .box(3.8, 0.16, 2.6, 0, 1.2, 0)
      .pop();
  }
  const back = P.e.filter((e) => e.d[0] * front.d[0] + e.d[1] * front.d[1] < -0.8).sort((a, c) => c.l - a.l)[0];
  if (back && P.area > 2500) {
    const [x, z] = along(back, back.l / 2, 4);
    if (!ctx.paved(x, z))
      B.push(x, y - 1, z, back.ry)
        .look('#d3d1c6', KIND.wall)
        .box(back.l * 0.8, 9.4, 8)
        .look('#a5a6a1', KIND.concrete)
        .box(back.l * 0.82, 0.4, 8.5, 0, 9.4, 0)
        .pop();
  }
  return H + rise;
}
/** Hardened aircraft shelter: a thick concrete arch, open at the front behind sliding doors. */
export function shelter(B, b, P, y, ctx) {
  const S = P.sides(ctx.paved),
    end = S.filter((e) => Math.abs(e.d[0] * P.d[0] + e.d[1] * P.d[1]) < 0.7).sort((a, c) => c.k - a.k)[0],
    s = end ? Math.sign(end.n[0] * P.d[0] + end.n[1] * P.d[1]) || 1 : 1,
    L = P.L / 2,
    W = P.W / 2,
    h = clamp(W * 0.78, 4.5, 9),
    n = 14,
    tone = ['#8c9082', '#868c80', '#93937f'][Math.round(P.area) % 3],
    pt = (i: number, w: number, H: number) => {
      const a = (i / n) * Math.PI;
      return [Math.cos(a) * w, Math.sin(a) ** 0.8 * H];
    };
  B.push(P.c[0], y - 0.6, P.c[1], P.ry);
  B.look(tone, KIND.concrete);
  for (let i = 0; i < n; i++) {
    const a = pt(i, W, h + 0.6),
      c = pt(i + 1, W, h + 0.6);
    B.quad([-L, a[1], a[0]], [-L, c[1], c[0]], [L, c[1], c[0]], [L, a[1], a[0]], [0, i, P.L, i, P.L, i + 1, 0, i + 1]);
    for (const [k, m] of [
      [s, 0.8],
      [-s, 1],
    ]) {
      const p = pt(i, W * m, (h + 0.6) * m),
        q = pt(i + 1, W * m, (h + 0.6) * m);
      if (m === 1) B.quad([k * L, 0, p[0]], [k * L, 0, q[0]], [k * L, q[1], q[0]], [k * L, p[1], p[0]]);
      else {
        B.quad([k * L, p[1], p[0]], [k * L, q[1], q[0]], [k * L, c[1], c[0]], [k * L, a[1], a[0]]);
      }
    }
  }
  B.look('#6d746c', KIND.metal);
  for (const k of [-1, 1]) B.box(0.4, h * 0.72, W * 0.78, s * (L - 0.9), 0.6, k * W * 0.395);
  B.look('#e8b21c', 0)
    .box(0.44, 0.35, W * 1.5, s * (L - 0.88), 0.7, 0)
    .look('#5d625a', KIND.concrete)
    .box(1.4, 1.5, 2.2, -s * (L + 0.5), 0.6, 0);
  for (let i = 1; i < 4; i++) B.look(tone, KIND.concrete).box(0.35, 0.2, W * 0.5, -L + (P.L * i) / 4, h + 0.55, 0);
  B.pop();
  return h;
}
/** A cargo shed. */
export function cargo(B: Shape, b, P, y: number, ctx) {
  const H = b.h ?? clamp(P.W * 0.16, 9, 15),
    S = P.sides(ctx.paved);
  walls(
    B,
    P,
    y,
    null,
    () => [
      [1.3, ['#9c9d98', KIND.concrete]],
      [H, ['#d3d7d7', KIND.metal]],
    ],
    {},
  );
  sheet(B, P, y + H, () => 0, { top: ['#b0b6b7', KIND.seam], step: 900, thick: 0.2 });
  parapet(B, P, y, H, 1, ['#3e6b8c', KIND.panel]);
  plant(B, P, y, H, null, Math.round(P.area), Math.min(16, P.area / 900), ctx);
  for (const e of P.e) {
    if (e.l < 18) continue;
    const n = Math.floor((e.l - 4) / 6.5);
    const [cx, cz] = along(e, e.l / 2, 2.2);
    B.push(cx, y + 5.6, cz, e.ry)
      .look('#dfe2e2', 0)
      .box(e.l * 0.94, 0.3, 4.6)
      .pop();
    for (let i = 0; i < n; i++) {
      const [x, z] = along(e, 2 + ((e.l - 4) * (i + 0.5)) / n, 0.08);
      B.push(x, y, z, e.ry)
        .look(i % 5 === 3 ? '#15181a' : '#7f8a8f', i % 5 === 3 ? 0 : KIND.metal)
        .box(4, 4.4, 0.16, 0, 1.1, 0)
        .look('#e8b21c', 0)
        .box(0.2, 1.2, 0.3, -2.3, 0, 0.1)
        .box(0.2, 1.2, 0.3, 2.3, 0, 0.1)
        .look('#1c1e20', KIND.rubber)
        .box(0.4, 0.5, 0.4, -1.5, 0.7, 0.15)
        .box(0.4, 0.5, 0.4, 1.5, 0.7, 0.15)
        .pop();
    }
  }
  void S;
  return H + 1;
}
/** The fire station. */
export function firehouse(B, b: number, P, y, ctx) {
  const H = 7.6,
    f = P.sides(ctx.paved).filter((e) => e.l > P.W * 0.8)[0] ?? P.e[0];
  walls(B, P, y, null, () => [[H, ['#e3e0d6', KIND.wall]]], {});
  sheet(B, P, y + H, () => 0, { top: ['#a6a49c', KIND.concrete], step: 900, thick: 0.2 });
  parapet(B, P, y, H, 1, ['#b3291f', KIND.panel]);
  const n = Math.max(2, Math.floor(f.l / 6.4));
  for (let i = 0; i < n; i++) {
    const [x, z] = along(f, (f.l * (i + 0.5)) / n, 0.12);
    B.push(x, y, z, f.ry)
      .look('#c22a1c', KIND.metal)
      .box(4.7, 5, 0.2)
      .look('#d7dcdd', KIND.glass)
      .box(4.2, 0.7, 0.24, 0, 3.1, 0)
      .look('#f1efe8', 0)
      .box(0.7, 5.6, 0.5, -f.l / n / 2, 0, 0)
      .pop();
  }
  for (let i = 0; i < Math.min(3, n); i++) {
    const [x, z] = along(f, (f.l * (((i * 2) % n) + 0.5)) / n, 9.5);
    ctx.engine(x, z, Math.atan2(f.n[0], -f.n[1]));
  }
  const [tx, tz] = P.at(P.L / 2 - 3, 0);
  B.push(tx, y, tz, P.ry)
    .look('#d6d2c6', KIND.wall)
    .box(4.4, 17, 4.4)
    .look('#b3291f', 0)
    .box(4.8, 0.7, 4.8, 0, 17, 0)
    .look('#4a5256', 0)
    .tube([0, 17.7, 0], [0, 22, 0], 0.1, 0.05, 6)
    .pop();
  return 17;
}
/** Offices, workshops, plant rooms: plain blocks with the clutter that Taiwanese roofs have. */
export function block(B, b, P, y, ctx) {
  const rnd = random(Math.round(P.area * 7 + P.c[0])),
    a = P.area,
    H =
      b.h ??
      (b.k === 'office'
        ? clamp(8 + a / 260, 11, 27)
        : b.k === 'hotel'
          ? 30
          : b.k === 'works'
            ? 9
            : a < 90
              ? 3.4
              : a < 260
                ? 4.6 + rnd() * 3
                : a < 900
                  ? 7 + rnd() * 4
                  : 9.5 + rnd() * 5),
    tone = ['#d9d6cb', '#cfcabd', '#c9ccca', '#d8cdbb', '#bfc3c0', '#dcdcd6'][Math.floor(rnd() * 6)],
    tall = b.k === 'hotel' || (b.k === 'office' && a > 1200);
  if (P.W < 1.5) return 0;
  const low = !ctx.flat && !tall && a > 320 && b.k !== 'office' && rnd() > 0.45;
  if (low) {
    const R = ROOF.gable(P, clamp(P.W * 0.12, 1, 4));
    walls(B, P, y, R, () => [[[H * 0.8], [tone, KIND.wall]]], { cut: bends(P, 'gable') });
    sheet(B, P, y + H * 0.8, R, {
      over: 0.6,
      thick: 0.3,
      top: [['#7c8f88', '#8a5546', '#8f9698', '#6f8794'][Math.floor(rnd() * 4)], KIND.seam],
      cut: bends(P, 'gable'),
    });
    return H;
  }
  walls(B, P, y, null, () => [[H, [tone, tall ? KIND.ribbon : KIND.wall]]], {});
  sheet(B, P, y + H, () => 0, { top: ['#a8a69e', KIND.concrete], step: 900, thick: 0.2 });
  if (a > 60) parapet(B, P, y, H, 0.9, [tone, 0], ['#c8c6bd', 0]);
  if (a > 140 && !ctx.far(...P.c)) {
    const [x, z] = P.at(P.L * (rnd() - 0.5) * 0.5, P.W * (rnd() - 0.5) * 0.4);
    if (P.has(x, z)) {
      B.push(x, y + H, z, P.ry)
        .look(tone, 0)
        .box(3.4, 2.8, 3);
      for (const k of [-1, 1])
        B.look('#c5cbcd', 0)
          .tube([k * 1.1 + 3.4, 0.8, 0], [k * 1.1 + 3.4, 2.6, 0], 0.75, 0.75, 9)
          .tube([k * 1.1 + 3.4, 2.6, 0], [k * 1.1 + 3.4, 2.9, 0], 0.75, 0.2, 9);
      B.look('#70777a', 0).box(4.4, 0.8, 1.7, 3.4, 0, 0).pop();
    }
  }
  if (a > 700) plant(B, P, y, H, null, Math.round(a), Math.min(8, a / 500), ctx);
  return H;
}
/** A car park with open decks: a wall to lean on at each level, dark gaps between them, columns, stair towers and cars on the roof. */
export function garage(B, b, P: Plot, y, ctx) {
  const n = clamp(Math.round((b.h ?? 15) / 3.4), 2, 9),
    H = n * 3.4,
    tone = P.area % 2 > 1 ? '#d6d4cb' : '#cdd0ce',
    Q = new Plot(grow(P.r, -1.1));
  walls(B, Q, y, null, () => [[H, ['#34383a', KIND.concrete]]]);
  for (let i = 0; i <= n; i++) ledge(B, Q, y + i * 3.4 - (i ? 0.45 : 0.6), i ? 1.5 : 0.75, 1.1, [tone, KIND.concrete]);
  ribs(B, P, y, 0, H, null, 9.6, 0.7, 0.9, [tone, KIND.concrete], { out: -0.35 });
  sheet(B, P, y + H, () => 0, { top: ['#8b8c89', KIND.concrete], step: 900, thick: 0.2, edge: [tone, 0] });
  for (const k of [-1, 1]) {
    const [x, z] = P.at(k * (P.L / 2 - 9), k * (P.W / 2 - 6));
    if (!P.has(x, z)) continue;
    B.push(x, y, z, P.ry)
      .look('#e3e2db', KIND.panel)
      .box(8, H + 4.2, 6)
      .look('#4c5a60', KIND.glass)
      .box(3, H + 2, 6.1, 0, 1, 0)
      .pop();
  }
  const rnd = random(Math.round(P.area));
  for (let v = -P.W / 2 + 5; v < P.W / 2 - 4; v += 5.4)
    for (let u = -P.L / 2 + 16; u < P.L / 2 - 16; u += 2.7) {
      if (Math.round((v + P.W / 2 - 5) / 5.4) % 3 === 1 || rnd() > 0.55) continue;
      const [x, z] = P.at(u, v);
      if (P.has(x + 3, z + 3) && P.has(x - 3, z - 3)) ctx.park(x, y + H, z, P.ry);
    }
  return H;
}
/** An open roof on posts. */
export function canopy(B: Shape, b: number, P, y: number) {
  const H = 4.4;
  sheet(B, P, y + H, () => 0, { over: 0.2, thick: 0.35, top: ['#aab4b8', KIND.seam], under: ['#d5d8d7', KIND.panel], step: 900 });
  ribs(B, P, y, 0, H - 0.3, null, 7, 0.26, 0.26, ['#d9dcdb', 0], { out: -0.6 });
  return H;
}
/** A storage tank. */
export function tank(B, x, z, r, y) {
  const h = r < 3 ? 5 : clamp(r * 1.3, 7, 14);
  B.push(x, y, z)
    .look('#e7e8e4', KIND.panel)
    .tube([0, -1, 0], [0, h, 0], r, r, 28)
    .tube([0, h, 0], [0, h + r * 0.16, 0], r, 0.4, 28)
    .look('#9aa1a3', 0)
    .tube([0, h - 0.1, 0], [0, h + 0.05, 0], r + 0.12, r + 0.12, 28, false);
  const n = Math.round(h / 0.32);
  for (let i = 0; i < n; i++) {
    const a = ((i * 0.32) / (r + 0.5)) * 1.25;
    B.push(Math.cos(a) * (r + 0.45), i * 0.32, Math.sin(a) * (r + 0.45), -a)
      .box(0.9, 0.06, 0.3)
      .box(0.04, 1, 0.04, 0.42, 0, 0)
      .pop();
  }
  B.look('#c22a1c', 0)
    .box(0.5, 0.5, 0.05, 0, h * 0.7, r + 0.02)
    .pop();
}

// ---------- control towers ----------
/** Glass room at the top: leaning panes between posts, consoles, a walkway and the aerials. */
function top(
  B,
  h: number,
  r: number,
  n: number,
  { roof = '#e7e8e6', lean = 0.16, tall = 3.9, stripe }: { tall?: number; roof?: string; stripe?: string; lean?: any } = {},
) {
  const ang = (i: number) => (i / n) * 6.28319,
    R = r * (1 + lean);
  B.look('#30373b', 0).tube([0, h - 0.1, 0], [0, h, 0], r * 0.98, r * 0.98, n);
  for (let i = 0; i < n; i++) {
    const a = ang(i),
      b = ang(i + 1),
      p = (q: number, w: number, y: number) => [Math.cos(q) * w, y, Math.sin(q) * w];
    B.look('#5f7f88', KIND.glass)
      .quad(p(b, r, h + 0.7), p(a, r, h + 0.7), p(a, R, h + tall), p(b, R, h + tall), [0.12, 0.7, 1.4, 0.7, 1.4, 3.4, 0.12, 3.4])
      .look('#dfe2e1', 0)
      .tube(p(a, r, h), p(a, R, h + tall), 0.09, 0.09, 6, false)
      .quad(p(b, r, h), p(a, r, h), p(a, r, h + 0.72), p(b, r, h + 0.72));
    B.look('#c9cdcc', 0)
      .tube(p(a, r + 1.5, h - 0.2), p(a, r + 1.5, h + 0.9), 0.035, 0.035, 5, false)
      .tube(p(a, r + 1.5, h + 0.9), p(b, r + 1.5, h + 0.9), 0.035, 0.035, 5, false)
      .tube(p(a, r + 1.5, h + 0.4), p(b, r + 1.5, h + 0.4), 0.025, 0.025, 5, false);
  }
  B.look('#c3c7c6', KIND.concrete)
    .tube([0, h - 0.5, 0], [0, h - 0.2, 0], r + 1.6, r + 1.6, n)
    .look(roof, 0)
    .tube([0, h + tall, 0], [0, h + tall + 0.35, 0], R + 0.9, R + 1.1, n)
    .tube([0, h + tall + 0.35, 0], [0, h + tall + 0.95, 0], R + 0.8, R * 0.5, n);
  if (stripe) B.look(stripe, 0).tube([0, h + tall + 0.05, 0], [0, h + tall + 0.3, 0], R + 1.13, R + 1.13, n, false);
  const t = h + tall + 0.9;
  B.look('#d9dcdc', 0)
    .tube([0, t, 0], [0, t + 6.5, 0], 0.16, 0.06, 7)
    .look('#f1f2ef', 0)
    .push(R * 0.4, t + 1.5, 0)
    .lathe(
      [
        [-0.9, 0.05],
        [-0.65, 0.65],
        [0, 0.95],
        [0.65, 0.65],
        [0.9, 0.05],
      ],
      14,
    )
    .pop()
    .look('#8f9698', 0)
    .tube([R * 0.4, t - 0.3, 0], [R * 0.4, t + 0.7, 0], 0.25, 0.25, 8);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.4;
    B.tube(
      [Math.cos(a) * R * 0.7, t - 0.5, Math.sin(a) * R * 0.7],
      [Math.cos(a) * R * 0.7, t + 2 + (i % 3), Math.sin(a) * R * 0.7],
      0.035,
      0.02,
      5,
    );
  }
  B.look('#ff2a14', KIND.light).tube([0, t + 6.5, 0], [0, t + 6.9, 0], 0.16, 0.16, 8);
  return t + 6.9;
}
/** Handrail round a deck of n sides, r from the middle. */
const rail = (B, h: number, r: number, n: number, c = '#c9cdcc', turn = 0) => {
  B.look(c, 0);
  for (let i = 0; i < n; i++) {
    const p = (k: number, y: number) => [Math.cos((k / n) * 6.28319 + turn) * r, y, Math.sin((k / n) * 6.28319 + turn) * r],
      m = Math.max(2, Math.round((r * 6.28) / n / 1.6));
    for (const y of [0.55, 1.1]) B.tube(p(i, h + y), p(i + 1, h + y), 0.035, 0.035, 5, false);
    for (let k = 0; k < m; k++) {
      const a = p(i, h),
        b = p(i + 1, h),
        t = k / m,
        x = a[0] + (b[0] - a[0]) * t,
        z = a[2] + (b[2] - a[2]) * t;
      B.tube([x, h, z], [x, h + 1.1, z], 0.03, 0.03, 5, false);
    }
  }
};
/** Aerials on a tower roof. */
const aerials = (B, h, r: number, n = 9) => {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4,
      q = r * (0.5 + 0.45 * (i % 2)),
      l = 1.6 + ((i * 7) % 5) * 0.7;
    B.look(i % 4 ? '#8f9698' : '#d8dada', 0).tube(
      [Math.cos(a) * q, h, Math.sin(a) * q],
      [Math.cos(a) * q, h + l, Math.sin(a) * q],
      0.05,
      0.025,
      5,
    );
  }
  B.look('#c9cccc', 0)
    .tube([0, h, 0], [0, h + 6, 0], 0.09, 0.04, 6)
    .look('#ff2a14', KIND.light)
    .tube([0, h + 6, 0], [0, h + 6.35, 0], 0.15, 0.15, 8);
  return h + 6.35;
};
/** The room at the top of the smaller towers: leaning dark panes, thick posts, a flat roof with a rail and aerials. */
function cab(
  B,
  h,
  r: number,
  n: number,
  { post = '#d9dad5', sill = '#c9c8c2', roof = '#cfcfc9', tall = 3.3, lean = 0.14, over = 0.5, rails = '#a9adac', turn = Math.PI / n } = {},
) {
  const R = r * (1 + lean),
    p = (i: number, w: number, y) => {
      const a = (i / n) * 6.28319 + turn;
      return [Math.cos(a) * w, y, Math.sin(a) * w];
    },
    slab = (y, t: number, w: number, c: string) => {
      B.look(c, KIND.concrete);
      for (let i = 0; i < n; i++)
        B.quad(p(i + 1, w, y), p(i, w, y), p(i, w, y + t), p(i + 1, w, y + t))
          .quad([0, y + t, 0], p(i + 1, w, y + t), p(i, w, y + t), [0, y + t, 0])
          .quad([0, y, 0], p(i, w, y), p(i + 1, w, y), [0, y, 0]);
    };
  for (let i = 0; i < n; i++) {
    B.look(sill, KIND.panel)
      .quad(p(i + 1, r, h), p(i, r, h), p(i, r * 1.02, h + 0.9), p(i + 1, r * 1.02, h + 0.9))
      .look('#33464c', KIND.glass)
      .quad(
        p(i + 1, r * 1.02, h + 0.9),
        p(i, r * 1.02, h + 0.9),
        p(i, R, h + tall),
        p(i + 1, R, h + tall),
        [0.12, 0.9, 1.4, 0.9, 1.4, 3.3, 0.12, 3.3],
      )
      .look(post, 0)
      .tube(p(i, r * 1.02, h), p(i, R * 1.01, h + tall), 0.13, 0.13, 6, false);
    const m = (y, w: number) => {
      const a = p(i, w, y),
        b = p(i + 1, w, y);
      return [(a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2];
    };
    B.tube(m(h + 0.9, r * 1.025), m(h + tall, R * 1.005), 0.06, 0.06, 5, false);
  }
  slab(h + tall, 0.55, R + over, roof);
  rail(B, h + tall + 0.55, R + over - 0.15, n, rails, turn);
  return aerials(B, h + tall + 0.55, R);
}
/** Square deck with a rail, h its top. */
const deck = (B: Shape, h: number, w: number, c = '#c9c8c2', t = 0.6) => {
  B.look(c, KIND.concrete).box(w, t, w, 0, h - t, 0);
  rail(B, h, w * 0.69, 4, '#b4b8b7', Math.PI / 4);
};
/** The towers of the smaller airports, each after photographs of the real one. */
const TOWERS = {
  /** Haneda's: a slender white shaft between three fins that open out like petals under two rings of windows. */
  rjtt(B: Shape, H) {
    B.look('#eceeec', KIND.panel).tube([0, -1, 0], [0, H - 7, 0], 3.9, 3.3, 24);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.0944 + 0.5,
        c = Math.cos(a),
        s = Math.sin(a);
      B.look('#f6f7f6', KIND.panel);
      for (const [r0, y0, r1, y1, w] of [
        [6.6, -1, 4.6, 22, 1.3],
        [4.6, 22, 4.2, H - 24, 1.1],
        [4.2, H - 24, 5, H - 15, 1.1],
        [5, H - 15, 8.2, H - 7, 1.1],
      ])
        B.tube([c * r0, y0, s * r0], [c * r1, y1, s * r1], w, w, 10, false);
      for (let y = 6; y < H - 20; y += 4.6)
        B.push(Math.cos(a + 1.047) * 3.72, y, Math.sin(a + 1.047) * 3.72, -a - 1.047)
          .look('#5f7f88', KIND.glass)
          .box(0.5, 2.9, 1.5)
          .pop();
    }
    B.look('#f3f4f3', KIND.panel)
      .tube([0, H - 11, 0], [0, H - 6.6, 0], 3.4, 8.6, 32)
      .tube([0, H - 6.6, 0], [0, H - 5.4, 0], 8.6, 9, 32)
      .look('#4c6a74', KIND.glass)
      .tube([0, H - 5.4, 0], [0, H - 2.9, 0], 8.5, 8.7, 32, false)
      .look('#f3f4f3', KIND.panel)
      .tube([0, H - 2.9, 0], [0, H - 1.6, 0], 9.2, 9, 32)
      .tube([0, H - 1.6, 0], [0, H - 0.2, 0], 7, 6.8, 32);
    rail(B, H - 1.6, 8.7, 24);
    const t = top(B, H, 6.2, 16, { tall: 4.3, roof: '#f4f5f4', lean: 0.2 });
    B.look('#dfe1df', KIND.wall).box(30, 11, 22, 4, -1, 3).look('#a5a8a7', KIND.concrete).box(30.6, 0.5, 22.6, 4, 10, 3);
    return t;
  },
  /** Narita's: an eight-sided concrete shaft with long slit windows and a broad two-storey head. */
  rjaa(B: Shape, H) {
    B.look('#d8d3c6', KIND.concrete).tube([0, -1, 0], [0, H - 9, 0], 5.1, 4.5, 8);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 8;
      B.push(Math.cos(a) * 4.45, 3, Math.sin(a) * 4.45, -a)
        .look('#4c5a60', KIND.glass)
        .box(0.9, H - 16, 1.3)
        .pop();
    }
    B.look('#e6e3da', KIND.panel)
      .tube([0, H - 12, 0], [0, H - 8, 0], 4.5, 8, 8)
      .tube([0, H - 8, 0], [0, H - 6.8, 0], 8, 8, 8)
      .look('#4c6a74', KIND.glass)
      .tube([0, H - 6.8, 0], [0, H - 4.8, 0], 7.7, 7.7, 8, false)
      .look('#e6e3da', KIND.panel)
      .tube([0, H - 4.8, 0], [0, H - 3.4, 0], 8.1, 8.1, 8)
      .tube([0, H - 3.4, 0], [0, H - 0.2, 0], 6.2, 6, 8);
    rail(B, H - 3.4, 7.8, 8);
    const t = top(B, H, 5.8, 8, { tall: 4.1, roof: '#eceae3', stripe: '#b8432f' });
    B.look('#d8d5cb', KIND.wall).box(34, 9, 20, 5, -1, 0).look('#a5a8a7', KIND.concrete).box(34.6, 0.5, 20.6, 5, 8, 0);
    return t;
  },
  fn(B: Shape, H) {
    B.look('#8a7c78', KIND.stone).box(6.6, H - 1, 6.6, 0, -1, 0);
    for (const s of [1, -1])
      B.look('#33464c', KIND.glass)
        .box(4.4, 1.9, 6.72, s * 0.6, H - 5.6, 0)
        .box(6.72, 1.9, 4.4, 0, H - 5.6, s * 0.6);
    deck(B, H - 6.4, 9.4);
    deck(B, H, 8.9);
    return cab(B, H, 3.9, 8, { roof: '#d5d5cf' });
  },
  kh(B, H) {
    const n = H - 9;
    B.look('#77675f', KIND.panel).box(11.4, n + 1, 11.4, 0, -1, 0, 0.7);
    for (let f = 0; f < 4; f++) {
      B.push(0, 0, 0, (f * Math.PI) / 2);
      const F = (y: number) => 5.7 - (1.71 * (y + 1)) / (n + 1) + 0.06;
      for (const s of [-1, 1])
        for (let y = 2; y < n - 2; y += 1.5) {
          const k = F(y) / 5.7,
            x = s * 1.7 * k;
          B.look(Math.round(y / 1.5) % 4 ? '#3d6650' : '#c6d2c6', Math.round(y / 1.5) % 4 ? KIND.glass : 0).quad(
            [x - 0.55 * k, y, F(y)],
            [x + 0.55 * k, y, F(y)],
            [x + 0.55 * k, y + 1.42, F(y + 1.42)],
            [x - 0.55 * k, y + 1.42, F(y + 1.42)],
            [0.12, 0.4, 1.4, 0.4, 1.4, 1.8, 0.12, 1.8],
          );
        }
      B.look('#6f594f', 0)
        .box(0.5, n, 0.5, 0, 0, F(n / 2) - 0.1)
        .pop();
    }
    B.look('#a89672', KIND.concrete)
      .box(8, 2, 8, 0, n - 1.6, 0)
      .look('#b3a07c', KIND.concrete)
      .box(11.6, 1.1, 11.6, 0, n + 0.4, 0);
    rail(B, n + 1.5, 7.9, 4, '#b4b8b7', Math.PI / 4);
    B.look('#77675f', KIND.panel)
      .box(9.2, 5, 9.2, 0, n + 1.5, 0)
      .look('#3d6650', KIND.glass)
      .box(7, 2.6, 9.32, 0, n + 2.6, 0)
      .box(9.32, 2.6, 7, 0, n + 2.6, 0)
      .look('#b3a07c', KIND.concrete)
      .box(11.2, 1, 11.2, 0, n + 6.4, 0);
    rail(B, n + 7.4, 7.7, 4, '#b4b8b7', Math.PI / 4);
    B.look('#77675f', KIND.panel).box(7.6, 1.8, 7.6, 0, n + 7.3, 0);
    return cab(B, H, 4.4, 8, { sill: '#77675f', roof: '#8b7468', post: '#5e4d46' });
  },
  ku(B: Shape, H) {
    B.look('#e3e1da', KIND.ribbon)
      .box(36, 11, 15, 8, -1, 0)
      .look('#cfcdc5', KIND.concrete)
      .box(37, 0.8, 16, 8, 10, 0)
      .look('#e3e1da', KIND.panel)
      .box(7, 6, 7, 22, 10, 0)
      .look('#cfcdc5', 0)
      .box(8.4, 0.7, 8.4, 22, 16, 0)
      .look('#6d6661', KIND.panel)
      .box(5.8, H - 9, 5.8, 0, 9, 0)
      .look('#dfe2e1', 0)
      .box(1.7, 1.7, 5.9, 0, H - 4.5, 0);
    deck(B, H, 8.8, '#5b5552', 0.4);
    return cab(B, H, 3.5, 8, { post: '#4b4643', sill: '#6d6661', roof: '#6d6661', rails: '#6a4a40' });
  },
  mq(B, H) {
    const w = 7.6,
      C = ['#2f6a35', '#6d3b33', '#c7b06a', '#23512c', '#2f6a35'],
      rnd = random(77);
    B.look('#9fae46', KIND.concrete).box(w, H - 1, w, 0, -1, 0);
    for (let f = 0; f < 4; f++) {
      B.push(0, 0, 0, (f * Math.PI) / 2);
      for (let i = 0; i < 150; i++) {
        const r = 0.35 + rnd() * 0.65,
          x = (rnd() - 0.5) * (w + 0.4),
          y = 1.4 + rnd() * (H - 4.4),
          a = rnd() * 6,
          z = w / 2 + 0.05 + (i % 5) * 0.025,
          l = 1.2 + rnd() * 0.9,
          P = Array.from({ length: 9 }, (_, k) => {
            const q = (-k / 9) * 6.28319,
              e = r * (0.72 + 0.5 * rnd());
            return [
              clamp(x + (Math.cos(q) * Math.cos(a) * l - Math.sin(q) * Math.sin(a)) * e, -w / 2, w / 2),
              y + (Math.cos(q) * Math.sin(a) * l + Math.sin(q) * Math.cos(a)) * e,
              z,
            ];
          });
        B.look(C[i % 5], KIND.concrete);
        for (let k = 1; k < 8; k++) B.quad([P[0][0], P[0][1], z], P[k + 1], P[k], [P[0][0], P[0][1], z]);
      }
      B.pop();
    }
    B.look('#7f8f3f', 0)
      .box(8.6, 0.8, 8.6, 0, H - 2, 0)
      .look('#4c6b3c', KIND.panel)
      .box(8.2, 1.4, 8.2, 0, H - 1.4, 0);
    deck(B, H, 9.8, '#55703f');
    return cab(B, H, 4.1, 8, { post: '#8aa04e', sill: '#3f5f38', roof: '#49693f', rails: '#6d7b52' });
  },
  nn(B: Shape, H) {
    B.look('#dddcd5', KIND.stone).box(7.2, H, 7.2, 0, -1, 0);
    for (let y = 3; y < H - 5; y += 4.6) B.look('#46545a', KIND.glass).box(0.9, 1.3, 7.3, -2, y, 0).box(7.3, 1.3, 0.9, 0, y, -2);
    B.look('#cfcec7', KIND.concrete).box(8.4, 0.5, 8.4, 0, H - 1.6, 0);
    deck(B, H, 10);
    return cab(B, H, 4, 8, { roof: '#e4e4de', post: '#e4e4de', sill: '#dddcd5' });
  },
  ss(B, H) {
    const Y = '#d8952a',
      n = 8,
      t = Math.PI / 8,
      h = H + 3.4,
      p = (i: number, w: number, y: number) => {
        const a = (i / n) * 6.28319 + t;
        return [Math.cos(a) * w, y, Math.sin(a) * w];
      };
    B.look('#b3aea6', KIND.concrete)
      .box(7.6, H, 7.6, 0, -1, 0)
      .look('#6b5a52', 0)
      .box(1.1, H * 0.6, 1.2, 4.2, H * 0.3, 0)
      .look('#8f8a83', KIND.concrete)
      .box(8.4, 1, 8.4, 0, H - 2.6, 0);
    const top = cab(B, H, 5.4, n, { post: '#efefe9', sill: '#efefe9', roof: Y, over: 0.8 });
    for (let i = 0; i < n; i++) {
      const Q = (r0: number, y0: number, r1: number, y1: number) =>
        B.look(Y, KIND.seam).quad(p(i + 1, r0, y0), p(i, r0, y0), p(i, r1, y1), p(i + 1, r1, y1), [0, 0, 5, 0, 5, 2, 0, 2]);
      Q(7.3, H - 1.7, 7.3, H - 0.1);
      Q(7.3, H - 0.1, 6, H - 0.1);
      Q(5.6, H - 1.7, 7.3, H - 1.7);
      Q(7.3, h - 0.5, 7.3, h + 1.1);
      Q(7.3, h + 1.1, 5.7, h + 2.2);
      Q(5.7, h + 2.2, 5, h + 3.7);
      Q(5, h + 3.7, 0, h + 3.8);
    }
    rail(B, H - 0.1, 7.2, n, '#d9dcdb', t);
    return top;
  },
  yu(B, H) {
    B.look('#d3d5d3', KIND.stone).box(22, 9, 15, 5, -1, 0).look('#b9bdbc', KIND.concrete).box(22.6, 0.6, 15.6, 5, 8, 0);
    for (let i = 0; i < 9; i++)
      B.look('#9da2a3', 0)
        .box(0.35, 3.2, 0.35, -5 + i * 2.5, 8.6, 7.2)
        .box(0.35, 3.2, 0.35, -5 + i * 2.5, 8.6, -7.2);
    B.look('#9da2a3', 0)
      .box(20.6, 0.35, 0.35, 5, 11.6, 7.2)
      .box(20.6, 0.35, 0.35, 5, 11.6, -7.2)
      .look('#c6c9c8', KIND.panel)
      .tube([0, 0, 0], [0, 10, 0], 5, 5, 24);
    const n = 3,
      l = (H - 10) / n;
    for (let k = 0; k < n; k++) {
      const y = 10 + k * l,
        r = 4.7 + k * 0.45;
      B.look('#cbcecd', KIND.panel)
        .tube([0, y, 0], [0, y + l - 0.5, 0], r, r + 1.15, 24)
        .look('#8e9495', 0)
        .tube([0, y + l - 0.5, 0], [0, y + l, 0], r + 0.7, r + 0.7, 24);
      for (let i = 0; i < 8; i++) {
        const a = i * 0.7854 + 0.3;
        B.push(Math.cos(a) * (r + 0.6), y + l * 0.5, Math.sin(a) * (r + 0.6), -a + Math.PI / 2)
          .look('#33464c', 0)
          .tube([0, 0, 0], [0, 0, 0.16], 0.36, 0.36, 12)
          .pop();
      }
    }
    return cab(B, H, 5.4, 16, { post: '#dfe2e1', sill: '#cbcecd', roof: '#c6c9c8', tall: 3.6, lean: 0.12, over: 0.8 });
  },
};
/** A control tower, by its own builder if it has one. */
export function tower(B, kind, x, y, z, H, ry = 0) {
  if (TOWERS[kind]) {
    B.push(x, y, z, ry);
    const t = TOWERS[kind](B, H);
    B.pop();
    return y + t;
  }
  B.push(x, y, z, ry);
  let t;
  if (kind === 'queen') {
    // Taoyuan's new tower, after the Queen's Head rock: a slender neck and a white head that sweeps back on one side
    const n = 22,
      ring = (h: number, a: number, b: number, off) =>
        Array.from({ length: n }, (_, i) => {
          const q = (i / n) * 6.28319;
          return [off + Math.cos(q) * a, h, Math.sin(q) * b];
        }),
      S = [
        [0, 8.6, 7.6, 0],
        [5, 7.2, 6.4, 0],
        [14, 5.6, 5, 0.2],
        [26, 4.7, 4.3, 0.5],
        [H * 0.62, 4.5, 4.2, 0.8],
        [H * 0.7, 5.2, 4.8, 0.4],
        [H * 0.78, 7.4, 6.5, -0.8],
        [H * 0.835, 8.8, 7.6, -1.4],
      ],
      skin = (list: number[][], look: (string | number)[]) => {
        B.look(...look);
        for (let k = 0; k < list.length - 1; k++) {
          const a = ring(...(list[k] as [any, any, any, any])),
            b = ring(...(list[k + 1] as [any, any, any, any]));
          for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            B.quad(a[j], a[i], b[i], b[j], [
              (i + 1) * 1.4,
              list[k][0],
              i * 1.4,
              list[k][0],
              i * 1.4,
              list[k + 1][0],
              (i + 1) * 1.4,
              list[k + 1][0],
            ]);
          }
        }
      };
    skin(S, ['#eceeec', KIND.panel]);
    for (let k = 0; k < 9; k++)
      B.look('#5f7f88', KIND.glass).box(0.12, 2.2, 1.5, 5.4 - k * 0.09 + (k < 3 ? 1.4 - k * 0.5 : 0), 5 + k * 4, 0);
    t = top(B, H * 0.835, 7.2, 16, { tall: 4.4, roof: '#f1f2f0' });
    const h = H * 0.835 + 4.4;
    skin(
      [
        [h, 9.2, 8.2, -0.9],
        [h + 1.6, 10.6, 8.6, -2.4],
        [h + 3.6, 9.8, 7.2, -4],
        [h + 5.4, 6.2, 4.6, -5.4],
        [h + 6.3, 1.2, 1, -6],
      ],
      ['#f3f4f2', KIND.panel],
    );
    B.look('#8f979b', KIND.panel)
      .box(0.5, H * 0.55, 3.4, -5.2, 6, 0)
      .look('#d8dbda', KIND.wall)
      .box(30, 9, 22, 6, -1, 0)
      .look('#a5a8a7', KIND.concrete)
      .box(30.6, 0.5, 22.6, 6, 8, 0);
  } else if (kind === 'square') {
    B.look('#d9d5c9', KIND.panel)
      .box(8, H, 8)
      .look('#a34a35', KIND.panel)
      .box(8.3, H * 0.9, 2.2, 0, 0, 0)
      .look('#5f7f88', KIND.glass)
      .box(1.8, H * 0.86, 8.12, 0, 2, 0)
      .look('#e3e0d6', KIND.panel)
      .box(11.5, 3.2, 11.5, 0, H - 6.2, 0)
      .box(9.5, 3, 9.5, 0, H - 3, 0);
    t = top(B, H, 5.4, 8, { stripe: '#a34a35' });
  } else {
    const r = kind === 'slim' ? 2.9 : 3.5;
    B.look('#dcdad2', KIND.panel).tube([0, -1, 0], [0, H - 5, 0], r * 1.08, r, 20);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.0472;
      B.push(Math.cos(a) * r * 1.05, 0, Math.sin(a) * r * 1.05, -a)
        .look('#eceae3', 0)
        .box(0.7, H - 4.6, 0.8)
        .pop();
    }
    for (let k = 0; k * 4.2 < H - 12; k++)
      B.look('#5f7f88', KIND.glass)
        .box(0.2, 1.5, 0.9, 0, 3 + k * 4.2, r * 1.03)
        .box(0.9, 1.5, 0.2, 0, 3 + k * 4.2, r * 1.03);
    B.look('#cfd1ce', KIND.panel)
      .tube([0, H - 7.5, 0], [0, H - 5, 0], r, 6.4, 20)
      .tube([0, H - 5, 0], [0, H - 2.6, 0], 6.4, 6.4, 20)
      .look('#5f7f88', KIND.glass)
      .tube([0, H - 4.6, 0], [0, H - 3.4, 0], 6.45, 6.45, 20, false)
      .look('#cfd1ce', KIND.panel)
      .tube([0, H - 2.6, 0], [0, H - 0.4, 0], 5.2, 5.4, 20);
    t = top(B, H, 5.2, 12, { stripe: kind === 'slim' ? '#2f6fae' : '#b8432f' });
    B.look('#d8d5cb', KIND.wall).box(17, 5, 13, 6, -1, 0).look('#a5a8a7', KIND.concrete).box(17.5, 0.4, 13.5, 6, 4, 0);
  }
  B.pop();
  return y + t;
}
export const MAKE = {
  term: terminal,
  hangar,
  shelter,
  cargo,
  fire: firehouse,
  canopy,
  office: block,
  works: block,
  hotel: block,
  misc: block,
  park: garage,
};
