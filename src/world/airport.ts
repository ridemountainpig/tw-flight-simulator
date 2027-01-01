// An airport from its mapped outlines: painted ground, terminals, jet bridges, signs, lights and the taxi network.
import { extras } from './halls';
import { Plot, MAKE, tank, tower as makeTower } from './facilities';
import {
  THREE,
  V,
  DEG,
  clamp,
  angle,
  material,
  texture,
  canvas,
  clear,
  white,
  lean,
  once,
  ADD,
  Shape,
  KIND,
  many,
  random,
  hashText,
  ballOf,
} from '../core/core';
import * as S from '../render/shaders';
import { getJson } from '../core/net';
import { TREE_TOP } from './terrain';
import { VEHICLES } from './vehicles';
import { BOARD } from './docking';
import { FRAMES } from '../aircraft/airframe-data';
import type { AircraftType, AirportData, AirportInfo, Frame, Stand, Vec } from '../core/domain';
import type { Sim } from '../main';
import { tr } from '../core/lang';
import { OVERSEAS, REGION, overseas } from '../core/region';

const YELLOW = '#e3b21c',
  WHITE = '#e8e8e2',
  RED = '#c22a1c',
  ASPHALT = [0.27, 0.272, 0.275],
  DARK = [0.215, 0.217, 0.222],
  SLAB = [0.56, 0.555, 0.53],
  ROAD = [0.235, 0.235, 0.238];
const unit = (a, b) => {
  const x = b[0] - a[0],
    z = b[1] - a[1],
    l = Math.hypot(x, z) || 1;
  return [x / l, z / l, l];
};
const inside = (p: Vec, ring) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
const nearest = (p: Vec, a: number, b: number) => {
  const x = b[0] - a[0],
    z = b[1] - a[1],
    t = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z || 1), 0, 1),
    q = [a[0] + x * t, a[1] + z * t];
  return { q, t, d: Math.hypot(p[0] - q[0], p[1] - q[1]) };
};

// ---------- letters ----------
const GLYPHS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-/';
let letters;
const letterMap = () => {
  if (letters) return letters;
  const c = canvas(1024, 1024),
    g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 1024);
  g.fillStyle = '#fff';
  g.font = '700 150px "Arial Narrow", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...GLYPHS].forEach((ch, i) => g.fillText(ch, (i % 8) * 128 + 64, ((i / 8) | 0) * 192 + 100, 104));
  return (letters = texture(c, { anisotropy: 8 }));
};

/** Flat paint, drawn in order. */
export class Paint {
  p: any[];
  u: any[];
  c: any[];
  now: any[];
  constructor() {
    this.p = [];
    this.u = [];
    this.c = [];
  }
  v(x: number, z: number, u: number, w: number, s: number) {
    this.p.push(x, z);
    this.u.push(u, w, s);
    this.c.push(...this.now);
  }
  use(c, kind = 0) {
    if (typeof c === 'string') {
      const n = parseInt(c.slice(1), 16);
      c = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    }
    this.now = [...c, kind / 10];
    return this;
  }
  poly(ring, holes = []) {
    const R = ring.map((q) => new THREE.Vector2(...q));
    if (THREE.ShapeUtils.area(R) < 0) R.reverse();
    const H = holes.map((h) => {
        const k = h.map((q) => new THREE.Vector2(...q));
        if (THREE.ShapeUtils.area(k) > 0) k.reverse();
        return k;
      }),
      all = R.concat(...H);
    for (const f of THREE.ShapeUtils.triangulateShape(R, H)) for (const i of f) this.v(all[i].x, all[i].y, all[i].x, all[i].y, 0);
    return this;
  }
  strip(a, b, w, s0 = 0, tag = w) {
    const [dx, dz, l] = unit(a, b),
      h = w / 2,
      nx = -dz * h,
      nz = dx * h;
    const q = [
      [a[0] + nx, a[1] + nz, s0, h],
      [b[0] + nx, b[1] + nz, s0 + l, h],
      [b[0] - nx, b[1] - nz, s0 + l, -h],
      [a[0] - nx, a[1] - nz, s0, -h],
    ];
    for (const i of [0, 1, 2, 0, 2, 3]) this.v(q[i][0], q[i][1], q[i][2], q[i][3], tag);
    return l;
  }
  line(pts, w, { round = w > 3, dash = 0, gap = dash } = {}) {
    let s = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [dx, dz, l] = unit(pts[i], pts[i + 1]);
      if (l < 0.01) continue;
      if (dash)
        for (let t = 0; t < l; t += dash + gap) {
          const e = Math.min(l, t + dash);
          this.strip([pts[i][0] + dx * t, pts[i][1] + dz * t], [pts[i][0] + dx * e, pts[i][1] + dz * e], w, s);
        }
      else this.strip(pts[i], pts[i + 1], w, s, w);
      s += l;
      if (round || i < pts.length - 2) this.disc(pts[i + 1], w / 2, round ? 14 : 6);
    }
    if (round) this.disc(pts[0], w / 2, 14);
    return this;
  }
  disc([x, z], r: number, n = 16) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832,
        b = ((i + 1) / n) * 6.2832;
      this.v(x, z, 0, 0, r * 2);
      this.v(x + Math.cos(a) * r, z + Math.sin(a) * r, 0, 0, r * 2);
      this.v(x + Math.cos(b) * r, z + Math.sin(b) * r, 0, 0, r * 2);
    }
    return this;
  }
  /** Rectangle in a frame: origin, forward heading; s along, t to the right. */
  rect(f, s, t, l, w) {
    const P = (a, b) => [f.x + f.dx * a - f.dz * b, f.z + f.dz * a + f.dx * b],
      q = [P(s, t), P(s + l, t), P(s + l, t + w), P(s, t + w)];
    for (const i of [0, 1, 2, 0, 2, 3]) this.v(...(q[i] as [any, any]), 0, 0, 0);
    return this;
  }
  text(f, s, t, str, h, w = h * 0.62, gap = w * 1.12) {
    [...String(str)].forEach((ch, i, a) => {
      const k = GLYPHS.indexOf(ch);
      if (k < 0) return;
      const c = t + (i - (a.length - 1) / 2) * gap,
        u = (k % 8) / 8,
        v = ((k / 8) | 0) * 0.1875,
        P = (q, r: number) => [f.x + f.dx * q - f.dz * r, f.z + f.dz * q + f.dx * r];
      const q = [
        [...P(s, c - w / 2), u, v + 0.185],
        [...P(s, c + w / 2), u + 0.125, v + 0.185],
        [...P(s + h, c + w / 2), u + 0.125, v + 0.01],
        [...P(s + h, c - w / 2), u, v + 0.01],
      ];
      for (const j of [0, 1, 2, 0, 2, 3]) this.v(q[j][0], q[j][1], q[j][2], q[j][3], 0);
    });
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 2));
    g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(this.u), 3));
    g.setAttribute('aLook', new THREE.BufferAttribute(new Float32Array(this.c), 4));
    g.boundingSphere = new THREE.Sphere();
    return g;
  }
}
const frame = (x: number, z: number, h: number): Frame => ({ x, z, h, dx: Math.sin(h), dz: -Math.cos(h) });
export const at = (f: Frame, s: number, t = 0): Vec => [f.x + f.dx * s - f.dz * t, f.z + f.dz * s + f.dx * t];

export const AIRPORTS: AirportInfo[] = REGION.ports.map(({ icao, iata, short, name, x, z }) => ({
  icao,
  iata,
  code: `${iata} / ${icao}`,
  short,
  name,
  x,
  z,
}));
/** Both codes of an airport, such as "TPE / RCTP". */
export const codes = (icao: string): string => {
  const p = [...AIRPORTS, ...OVERSEAS].find((a) => a.icao === icao);
  return p ? `${p.iata} / ${icao}` : icao;
};
const files = new Map<string, Promise<AirportData>>();
export const airportData = (icao: string): Promise<AirportData> => {
  if (!files.has(icao))
    files.set(
      icao,
      getJson(`${overseas(icao)?.region.files ?? REGION.files}${icao}.json`)
        .then(prepare)
        .then(moved)
        .catch((e) => {
          files.delete(icao);
          throw e;
        }),
    );
  return files.get(icao);
};

/** An airport on another map is only flown towards: its runway ends are put where they are seen from here, and the rest stays. */
function moved(d: AirportData): AirportData {
  const p = overseas(d.icao);
  if (!p) return d;
  const [x, z] = p.shift;
  d.c = [d.c[0] + x, d.c[1] + z];
  for (const e of d.ends) Object.assign(e, { x: e.x + x, z: e.z + z, f: { ...e.f, x: e.f.x + x, z: e.f.z + z } });
  return d;
}
/** Runway ends, stands and the taxi graph, in world metres. */
function prepare(d: AirportData): AirportData {
  const port = [...REGION.ports, ...OVERSEAS].find((p) => p.icao === d.icao);
  d.english = port.radio;
  d.short = port.short;
  d.ends = [];
  const rnd = random(hashText(d.icao));
  for (const r of d.runways) {
    const [dx, dz, len] = unit(r.a, r.b),
      h = (Math.atan2(dx, -dz) + 2 * Math.PI) % (2 * Math.PI);
    r.len = len;
    r.h = h;
    r.f = frame(r.a[0], r.a[1], h);
    r.hold = r.w >= 55 ? 90 : 75;
    [
      [r.a, r.b, r.names[0], h],
      [r.b, r.a, r.names[1], (h + Math.PI) % (2 * Math.PI)],
    ].forEach(([p, q, name, k]) => {
      const e = {
        airport: d.icao,
        runway: r,
        name,
        x: p[0],
        z: p[1],
        elevation: p[2],
        far: q[2],
        h: k,
        len,
        w: r.w,
        f: frame(p[0], p[1], k as any),
        freq: (108.1 + 0.2 * Math.floor(rnd() * 19)).toFixed(1),
      };
      d.ends.push(e as any);
    });
  }
  const nodes = [],
    key = new Map(),
    node = (p: Vec) => {
      const k = `${Math.round(p[0] / 2)},${Math.round(p[1] / 2)}`;
      if (!key.has(k)) {
        key.set(k, nodes.length);
        nodes.push({ p: [p[0], p[1]], e: [] });
      }
      return key.get(k);
    };
  const link = (a: number, b: number, ref, w: number, kind) => {
    if (a === b) return;
    const l = Math.hypot(nodes[a].p[0] - nodes[b].p[0], nodes[a].p[1] - nodes[b].p[1]);
    nodes[a].e.push({ to: b, l, ref, w, kind });
    nodes[b].e.push({ to: a, l, ref, w, kind });
  };
  for (const t of d.taxiways) {
    t.w = clamp(t.w || 23, 15, 30);
    if (/closed/.test(t.ref ?? '')) t.closed = true;
    const ids = t.p.map(node);
    if (!t.closed) for (let i = 0; i < ids.length - 1; i++) link(ids[i], ids[i + 1], t.ref || '', t.w, 'taxi');
  }
  // Join loose ends that stop at or just short of the middle of another taxiway: that one is cut there, so that the way goes on from the junction itself.
  const segs = [];
  nodes.forEach((n, i) => n.e.forEach((e) => e.to > i && segs.push([i, e.to, e])));
  const cut = (s, m: number) => {
    const [a, b, e] = s;
    nodes[a].e = nodes[a].e.filter((q) => q.to !== b);
    nodes[b].e = nodes[b].e.filter((q) => q.to !== a);
    link(a, m, e.ref, e.w, 'taxi');
    link(m, b, e.ref, e.w, 'taxi');
    s[1] = m;
    segs.push([m, b, e]);
  };
  for (let i = 0, count = nodes.length; i < count; i++) {
    const n = nodes[i];
    if (n.e.length !== 1) continue;
    let best = null;
    for (const s of segs) {
      if (s[0] === i || s[1] === i) continue;
      const k = nearest(n.p, nodes[s[0]].p, nodes[s[1]].p);
      if (k.d < 30 && (!best || k.d < best.d)) best = { ...k, s };
    }
    if (!best) continue;
    const { ref, w } = n.e[0],
      off = (k: number) => Math.hypot(nodes[k].p[0] - best.q[0], nodes[k].p[1] - best.q[1]),
      end = off(best.s[0]) < off(best.s[1]) ? best.s[0] : best.s[1];
    if (off(end) < 3) link(i, end, ref, w, 'taxi');
    else if (best.d < 2) cut(best.s, i);
    else {
      const m = nodes.length;
      nodes.push({ p: best.q, e: [] });
      cut(best.s, m);
      link(i, m, ref, w, 'taxi');
    }
  }
  // Runway centrelines are part of the network, for entering, backtracking and leaving.
  const onway = new Set<number>();
  for (const r of d.runways) {
    const on = [];
    nodes.forEach((n, i) => {
      const s = (n.p[0] - r.f.x) * r.f.dx + (n.p[1] - r.f.z) * r.f.dz,
        t = -(n.p[0] - r.f.x) * r.f.dz + (n.p[1] - r.f.z) * r.f.dx;
      if (s > -40 && s < r.len + 40 && Math.abs(t) < r.w * 0.55) on.push([s, i]);
    });
    for (const [s] of [[45], [r.len - 45]]) {
      const i = nodes.length;
      nodes.push({ p: at(r.f, s), e: [] });
      on.push([s, i]);
      if (s < 100) r.endA = i;
      else r.endB = i;
    }
    for (const [, i] of on) onway.add(i);
    on.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < on.length - 1; i++) link(on[i][1], on[i + 1][1], '', r.w, 'runway');
  }
  d.stands.forEach((s, i) => {
    s.f = frame(s.p[0], s.p[1], s.h * DEG);
    s.id = i;
    const from = at(s.f, -34);
    let best = null;
    const live = nodes.length;
    for (let n = 0; n < live; n++)
      for (const e of nodes[n].e) {
        if (e.to < n || e.kind !== 'taxi') continue;
        const k = nearest(from, nodes[n].p, nodes[e.to].p),
          back = -((k.q[0] - from[0]) * s.f.dx + (k.q[1] - from[1]) * s.f.dz),
          side = Math.abs(-(k.q[0] - from[0]) * s.f.dz + (k.q[1] - from[1]) * s.f.dx),
          cost = k.d + (back < 0 ? 150 : 0) + side * 0.6;
        if (!best || cost < best.cost) best = { ...k, cost, n, to: e.to, ref: e.ref, w: e.w };
      }
    s.node = nodes.length;
    nodes.push({ p: from, e: [] });
    s.back = s.node;
    if (best) {
      const m = nodes.length;
      nodes.push({ p: best.q, e: [] });
      link(m, best.n, best.ref, best.w, 'taxi');
      link(m, best.to, best.ref, best.w, 'taxi');
      link(s.node, m, '', 23, 'stand');
      s.join = m;
      s.gap = best.d;
    }
  });
  // How far each stand may reach sideways before the next one.
  for (const s of d.stands) {
    s.room = 32;
    for (const o of d.stands)
      if (o !== s) {
        const x = o.p[0] - s.p[0],
          z = o.p[1] - s.p[1],
          side = Math.abs(-x * s.f.dz + z * s.f.dx),
          along = Math.abs(x * s.f.dx + z * s.f.dz);
        if (along < 45) s.room = Math.min(s.room, Math.max(16, side / 2));
      }
  }
  d.nodes = nodes;
  /** Shortest way as a list of node numbers; runways are expensive to use. */
  /** Shortest way that an aircraft can really turn along: searched edge by edge, so sharp corners count, also when a short curve is drawn in many small steps. `dir` is the way it is already pointing. */
  let edges = null;
  const trees = new Map<string, any>();
  d.route = (from, to, dir = null) => {
    if (from === to) return [from];
    const key = `${from} ${dir ? dir.map((v: number) => v.toFixed(2)) : ''}`,
      known = trees.get(key);
    const way = (t) => {
      let end = -1;
      const n = nodes[to];
      for (const e of n.e)
        for (let k = nodes[e.to].first; k < nodes[e.to].first + nodes[e.to].e.length; k++)
          if (edges[k].to === to && t.cost[k] < (end < 0 ? Infinity : t.cost[end])) end = k;
      if (end < 0) return null;
      const out: any = [to];
      for (let k = end; k >= 0; k = t.prev[k]) out.unshift(edges[k].from);
      out.cost = t.cost[end];
      return out;
    };
    if (known) return way(known);
    if (!edges) {
      edges = [];
      nodes.forEach((n, i) => {
        n.first = edges.length;
        for (const e of n.e) {
          const q = nodes[e.to].p,
            l = Math.hypot(q[0] - n.p[0], q[1] - n.p[1]) || 1;
          edges.push({
            from: i,
            to: e.to,
            l,
            x: (q[0] - n.p[0]) / l,
            z: (q[1] - n.p[1]) / l,
            w: e.l * (e.kind === 'runway' ? 7 : e.kind === 'stand' ? 3 : 1),
            taxi: e.kind === 'taxi',
          });
        }
      });
    }
    const bend = (x: number, z: number, e) => {
      if (e.l < 3.5) return 0; // drawn a step apart, not a corner
      const c = x * e.x + z * e.z;
      return c > 0.2 ? 0 : c > -0.35 ? 25 : c > -0.8 ? 500 : 4000;
    };
    const cost = new Float64Array(edges.length).fill(Infinity),
      dx = new Float64Array(edges.length),
      dz = new Float64Array(edges.length),
      prev = new Int32Array(edges.length).fill(-1),
      H: number[][] = [];
    const push = (c: number, k: number) => {
      let i = H.length;
      H.push([c, k]);
      while (i) {
        const p = (i - 1) >> 1;
        if (H[p][0] <= H[i][0]) break;
        [H[p], H[i]] = [H[i], H[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = H[0],
        end = H.pop();
      if (H.length) {
        H[0] = end;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1,
            r = l + 1;
          let m = i;
          if (l < H.length && H[l][0] < H[m][0]) m = l;
          if (r < H.length && H[r][0] < H[m][0]) m = r;
          if (m === i) break;
          [H[m], H[i]] = [H[i], H[m]];
          i = m;
        }
      }
      return top;
    };
    const relax = (n: number, c: number, by: number, x: number, z: number, any: boolean) => {
      for (let k = nodes[n].first; k < nodes[n].first + nodes[n].e.length; k++) {
        const e = edges[k],
          /* going straight over a runway needs a very good reason */ over = !any && e.taxi && edges[by]?.taxi && onway.has(n) ? 900 : 0,
          v = c + e.w + (any ? 0 : bend(x, z, e)) + over;
        if (v < cost[k]) {
          const u = any ? 1 : Math.min(1, (Math.hypot(e.x, e.z) * e.l) / 20),
            a = x + (e.x - x) * u,
            b = z + (e.z - z) * u,
            m = Math.hypot(a, b) || 1;
          cost[k] = v;
          dx[k] = a / m;
          dz[k] = b / m;
          prev[k] = by;
          push(v, k);
        }
      }
    };
    relax(from, 0, -1, dir?.[0] ?? 0, dir?.[1] ?? 0, !dir);
    while (H.length) {
      const [c, k] = pop();
      if (c > cost[k]) continue;
      relax(edges[k].to, c, k, dx[k], dz[k], false);
    }
    const t = { cost: Float32Array.from(cost), prev };
    if (trees.size > 160) trees.delete(trees.keys().next().value);
    trees.set(key, t);
    return way(t);
  };
  d.closest = (x, z, ok = () => true) => {
    let best = -1,
      m = Infinity;
    nodes.forEach((n, i) => {
      const q = Math.hypot(n.p[0] - x, n.p[1] - z);
      if (q < m && n.e.length && ok(n, i)) {
        m = q;
        best = i;
      }
    });
    return best;
  };
  d.names = (path) => {
    const out = [];
    for (let i = 0; i < path.length - 1; i++) {
      const e = nodes[path[i]].e.find((k) => k.to === path[i + 1]);
      if (e?.ref && out[out.length - 1] !== e.ref) out.push(e.ref);
    }
    return out;
  };
  d.end = (name) => d.ends.find((e) => e.name === name);
  d.start = (end) => (end.runway.names[0] === end.name ? end.runway.endA : end.runway.endB);
  d.onRunway = (x, z, pad = 0) => {
    for (const r of d.runways) {
      const s = (x - r.f.x) * r.f.dx + (z - r.f.z) * r.f.dz,
        t = -(x - r.f.x) * r.f.dz + (z - r.f.z) * r.f.dx;
      if (s > -60 - pad && s < r.len + 60 + pad && Math.abs(t) < r.w / 2 + pad) return { r, s, t };
    }
    return null;
  };
  return d;
}

/** One airport, built from its data file. */
export class Airport {
  short: any;
  d: any;
  t: any;
  small: any;
  u: any;
  group: any[];
  casts: any[];
  holds: any[];
  g: (x: any, z: any) => any;
  n: number;
  own: Uint8Array<ArrayBuffer>;
  hard: Uint8Array<ArrayBuffer>;
  roadsBy: any;
  blocked: (x: any, z: any) => any;
  bays: any[];
  paintGeo: THREE.BufferGeometry<THREE.NormalBufferAttributes>;
  fires: any[];
  tower: any[];
  cells: { m: THREE.Mesh<any, THREE.RawShaderMaterial, THREE.Object3DEventMap>; c: any; r: any }[];
  posts: any[];
  posted: number[][] = []; // the stand boards, for the camera to look past
  lots: { m: THREE.Mesh; g: THREE.InstancedBufferGeometry[]; ball: THREE.Sphere }[] = [];
  floods: any[];
  standSkin: THREE.Texture;
  socks: any[];
  body: THREE.Mesh<any, THREE.RawShaderMaterial, THREE.Object3DEventMap>;
  bridges: any;
  near_: any;
  clear: boolean;
  nameSkin: THREE.Texture;
  signSkin: THREE.Texture;
  fleet: {};
  constructor(d, terrain, small) {
    this.d = d;
    this.t = terrain;
    this.small = small;
    this.u = {
      ...terrain.u,
      uOrigin: { value: V() },
      uModel: { value: new THREE.Matrix4() },
      uSkin: { value: white },
      uGloss: { value: 0.5 },
      uCabin: { value: 0 },
    };
    this.group = [];
    this.casts = [];
    this.holds = [];
    this.g = (x, z) => terrain.ground(x, z);
    this.maps();
    this.paint();
    this.buildings();
    this.signs();
    this.lights();
    this.services();
  }
  rel(p) {
    return [p[0] - this.d.c[0], p[1] - this.d.c[1]];
  }
  y(x: number, z: number) {
    return this.g(x + this.d.c[0], z + this.d.c[1]);
  }
  roofs: { x: number; z: number; h: Float32Array } | null = null;
  /** Height of the highest roof over a point (world), or -1e9 with nothing there. A 2.5 m map drawn from the buildings themselves around the place asked about; it is redrawn when that place moves away. */
  roof(x: number, z: number, cx: number, cz: number) {
    const N = 260,
      S = 2.5,
      c = this.d.c;
    if (!this.roofs || Math.hypot(this.roofs.x - cx, this.roofs.z - cz) > 150) {
      const h = new Float32Array(N * N).fill(-1e9),
        ox = cx - c[0] - (N * S) / 2,
        oz = cz - c[1] - (N * S) / 2,
        half = ((N * S) / 2) * 1.42;
      this.roofs = { x: cx, z: cz, h };
      for (const q of this.cells) {
        if (Math.hypot(q.c.x + c[0] - cx, q.c.z + c[1] - cz) > q.r + half) continue;
        const P = q.m.geometry.attributes.position,
          I = q.m.geometry.index,
          n = I ? I.count : P.count;
        for (let i = 0; i < n; i += 3) {
          const a = I ? I.getX(i) : i,
            b = I ? I.getX(i + 1) : i + 1,
            e = I ? I.getX(i + 2) : i + 2,
            x0 = (P.getX(a) - ox) / S,
            z0 = (P.getZ(a) - oz) / S,
            x1 = (P.getX(b) - ox) / S,
            z1 = (P.getZ(b) - oz) / S,
            x2 = (P.getX(e) - ox) / S,
            z2 = (P.getZ(e) - oz) / S;
          const u0 = Math.max(0, Math.floor(Math.min(x0, x1, x2))),
            u1 = Math.min(N - 1, Math.floor(Math.max(x0, x1, x2))),
            v0 = Math.max(0, Math.floor(Math.min(z0, z1, z2))),
            v1 = Math.min(N - 1, Math.floor(Math.max(z0, z1, z2)));
          if (u1 < u0 || v1 < v0) continue;
          const y = Math.max(P.getY(a), P.getY(b), P.getY(e)),
            D = (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0) /* nothing for a wall, which is a line from above */,
            x3 = u1 - u0,
            z3 = v1 - v0;
          for (let v = v0; v <= v1; v++)
            for (let u = u0; u <= u1; u++) {
              const k = v * N + u;
              if (h[k] >= y) continue;
              if (u1 - u0 > 1 && v1 - v0 > 1) {
                const px = u + 0.5,
                  pz = v + 0.5,
                  flat = Math.abs(D) < 0.02 * (x3 + z3),
                  s = Math.sign(D),
                  f = (ax: number, az: number, bx: number, bz: number) =>
                    (flat
                      ? -Math.abs((bx - ax) * (pz - az) - (bz - az) * (px - ax))
                      : s * ((bx - ax) * (pz - az) - (bz - az) * (px - ax))) +
                    (Math.abs(bx - ax) + Math.abs(bz - az)) / 2;
                if (Math.min(f(x0, z0, x1, z1), f(x1, z1, x2, z2), f(x2, z2, x0, z0)) < 0) continue;
              }
              h[k] = y;
            }
        }
      }
    }
    const u = Math.floor((x - this.roofs.x) / S + N / 2),
      v = Math.floor((z - this.roofs.z) / S + N / 2);
    return u < 0 || v < 0 || u >= N || v >= N ? -1e9 : this.roofs.h[v * N + u];
  }
  /** Rough maps of what is paved and what belongs to the airport, 4 m cells. */
  maps() {
    const d = this.d,
      // 7.2 km across, or more for an airport whose runways reach further
      far = Math.max(...d.runways.flatMap((r) => [r.a, r.b].flatMap((p) => [Math.abs(p[0] - d.c[0]), Math.abs(p[1] - d.c[1])]))),
      n = (this.n = Math.max(1800, Math.ceil((far + 200) / 20) * 10)),
      c = canvas(n),
      g = c.getContext('2d', { willReadFrequently: true }),
      P = ([x, z]) => [(x - d.c[0]) / 4 + n / 2, (z - d.c[1]) / 4 + n / 2],
      ring = (r) => {
        g.beginPath();
        r.forEach((p, i: number) => g[i ? 'lineTo' : 'moveTo'](...(P(p) as [any, any])));
        g.closePath();
      };
    g.lineCap = g.lineJoin = 'round';
    const outer = (a) => (typeof a[0][0] === 'number' ? [a] : a);
    g.fillStyle = g.strokeStyle = '#f00';
    for (const r of outer(d.area ?? [])) {
      ring(r);
      g.fill();
    }
    for (const r of d.runways) {
      g.lineWidth = 75;
      g.beginPath();
      g.moveTo(...(P(r.a) as [any, any]));
      g.lineTo(...(P(r.b) as [any, any]));
      g.stroke();
    }
    for (const t of d.taxiways) {
      g.lineWidth = 16;
      g.beginPath();
      t.p.forEach((p, i: number) => g[i ? 'lineTo' : 'moveTo'](...(P(p) as [any, any])));
      g.stroke();
    }
    for (const s of d.stands) {
      ring([at(s.f, 14, -30), at(s.f, 14, 30), at(s.f, -85, 30), at(s.f, -85, -30)]);
      g.fill();
    }
    for (const t of d.terminals) {
      ring(t);
      g.lineWidth = 30;
      g.fill();
      g.stroke();
    }
    for (const b of d.b ?? []) {
      const r = [];
      for (let i = 0; i < b.p.length; i += 2) r.push([b.p[i] + d.c[0], b.p[i + 1] + d.c[1]]);
      ring(r);
      g.lineWidth = 2;
      g.fill();
      g.stroke();
    }
    const a = g.getImageData(0, 0, n, n).data;
    this.own = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) this.own[i] = a[i * 4] > 100 ? 1 : 0;
    g.clearRect(0, 0, n, n);
    for (const q of d.aprons) {
      ring(q.p);
      g.fill();
      if (q.h?.length) {
        g.globalCompositeOperation = 'destination-out';
        for (const h of q.h) {
          ring(h);
          g.fill();
        }
        g.globalCompositeOperation = 'source-over';
      }
    }
    for (const t of d.taxiways) {
      g.lineWidth = t.w / 4;
      g.beginPath();
      t.p.forEach((p, i: number) => g[i ? 'lineTo' : 'moveTo'](...(P(p) as [any, any])));
      g.stroke();
    }
    for (const s of d.stands) {
      ring([at(s.f, 12, -s.room), at(s.f, 12, s.room), at(s.f, -60, s.room), at(s.f, -60, -s.room)]);
      g.fill();
    }
    g.lineCap = 'butt';
    for (const r of d.runways) {
      g.lineWidth = r.w / 4;
      const e = 60;
      g.beginPath();
      g.moveTo(...(P(at(r.f, -e) as any) as [any, any]));
      g.lineTo(...(P(at(r.f, r.len + e) as any) as [any, any]));
      g.stroke();
    }
    const b = g.getImageData(0, 0, n, n).data;
    this.hard = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) this.hard[i] = b[i * 4 + 3] > 100 ? 1 : 0;
  }
  look(map, x: number, z: number) {
    const i = Math.floor((x - this.d.c[0]) / 4 + this.n / 2),
      j = Math.floor((z - this.d.c[1]) / 4 + this.n / 2);
    return i >= 0 && j >= 0 && i < this.n && j < this.n && map[j * this.n + i] === 1;
  }
  paved(x: number, z: number) {
    return this.look(this.hard, x, z);
  }
  mine(x: number, z: number) {
    return this.look(this.own, x, z);
  }

  /**
   * How tall a tree may stand on ground that is y high. The runway strip stays clear, and beyond each end trees stay under the approach surface:
   * from 60 m out it rises 1:50 and widens 15 % to each side, for 3 km. A hill that reaches the surface by itself keeps low bushes.
   */
  headroom(x: number, z: number, y: number) {
    let room = Infinity;
    for (const e of this.d.ends) {
      const dx = x - e.x,
        dz = z - e.z,
        out = -(dx * e.f.dx + dz * e.f.dz) - 60,
        side = Math.abs(dz * e.f.dx - dx * e.f.dz);
      if (out < -60 - e.len / 2 || out > 3000 || side > 140 + Math.max(0, out) * 0.15) continue;
      const h = out < 0 ? 0 : e.elevation + out / 50 - y;
      room = Math.min(room, h >= 3 ? h : out < 1000 ? 0 : 3);
    }
    return room;
  }

  /** Roads that lie side by side a car park's width apart, on the town side: the lanes of a car park. */
  aisles() {
    const d = this.d,
      seg = [],
      grid = new Map(),
      key = (x: number, z: number) => Math.floor(x / 40) + ',' + Math.floor(z / 40),
      out = [];
    for (const flat of d.roads ?? []) {
      const w = flat[0];
      if (w < 0) continue;
      let x = flat[1] / 2,
        z = flat[2] / 2;
      for (let i = 3; i < flat.length; i += 2) {
        const X = x + flat[i] / 2,
          Z = z + flat[i + 1] / 2,
          l = Math.hypot(X - x, Z - z);
        if (Math.abs(x) < 3400 && Math.abs(z) < 3400 && l > 1) {
          const s = { a: [x, z], b: [X, Z], l, w, d: [(X - x) / l, (Z - z) / l] };
          seg.push(s);
          for (let t = 0; t <= l; t += 20) {
            const k = key(x + s.d[0] * t, z + s.d[1] * t);
            (grid.get(k) ?? grid.set(k, new Set()).get(k)).add(s);
          }
        }
        x = X;
        z = Z;
      }
    }
    const by = (x: number, z: number) => {
      const s = new Set();
      for (const i of [-40, 0, 40]) for (const j of [-40, 0, 40]) for (const q of grid.get(key(x + i, z + j)) ?? []) s.add(q);
      return s;
    };
    this.roadsBy = by;
    const widest = d.icao.startsWith('RJ') ? 5 : 10; // in Japan the map tells car park lanes from the narrow carriageways beside them
    for (const s of seg) {
      if (s.l < 16 || s.w > widest) continue;
      const m = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
      let ok = false;
      for (const q of by(...(m as [any, any])))
        if (
          q !== s &&
          (q as any).l > 14 &&
          (q as any).w <= widest &&
          Math.abs((q as any).d[0] * s.d[0] + (q as any).d[1] * s.d[1]) > 0.985
        ) {
          const n = nearest(m, (q as any).a, (q as any).b);
          if (n.d > 9 && n.d < 42 && n.t > 0.02 && n.t < 0.98) {
            ok = true;
            break;
          }
        }
      if (
        ok &&
        this.mine(m[0] + d.c[0], m[1] + d.c[1]) &&
        [
          [0, 0],
          [22, 0],
          [-22, 0],
          [0, 22],
          [0, -22],
        ].every(([x, z]) => !this.paved(m[0] + x + d.c[0], m[1] + z + d.c[1]))
      ) {
        s.k = Math.min(
          ...d.terminals.map((t: number) => {
            const q = this.rel(t[0]);
            return Math.hypot(q[0] - m[0], q[1] - m[1]);
          }),
        );
        out.push(s);
      }
    }
    out.sort((a, b) => a.k - b.k);
    const inB = (d.b ?? []).map((b) => {
        const r = [];
        for (let i = 0; i < b.p.length; i += 2) r.push([b.p[i], b.p[i + 1]]);
        return r;
      }),
      box = inB.map((r) => [
        Math.min(...r.map((p: Vec) => p[0])) - 3,
        Math.min(...r.map((p) => p[1])) - 3,
        Math.max(...r.map((p) => p[0])) + 3,
        Math.max(...r.map((p) => p[1])) + 3,
      ]),
      hit = (x: number, z: number) =>
        box.some(
          (q, i: number) =>
            x > q[0] &&
            x < q[2] &&
            z > q[1] &&
            z < q[3] &&
            (inside([x, z], inB[i]) || inB[i].some((p, j) => nearest([x, z], p, inB[i][(j + 1) % inB[i].length]).d < 3)),
        );
    this.blocked = hit;
    const bays = [];
    for (const s of out)
      for (const k of [1, -1])
        for (let t = 5; t < s.l - 5; t += 2.6) {
          const o = s.w / 2 + 2.7,
            x = s.a[0] + s.d[0] * t - s.d[1] * o * k,
            z = s.a[1] + s.d[1] * t + s.d[0] * o * k;
          if (bays.length > (this.small ? 1200 : 5200)) break;
          let ok = !hit(x, z);
          if (ok)
            for (const q of by(x, z))
              if (nearest([x, z], (q as any).a, (q as any).b).d < (q as any).w / 2 + 2.3) {
                ok = false;
                break;
              }
          if (ok && !bays.some((b) => b[4] !== s && Math.abs(b[0] - x) < 2.4 && Math.abs(b[1] - z) < 2.4))
            bays.push([x, z, Math.atan2(-s.d[1] * k, -s.d[0] * k), k, s]);
        }
    this.bays = bays;
    return bays;
  }
  // ---------- ground paint ----------
  paint() {
    const d = this.d,
      P = new Paint(),
      rel = (p) => this.rel(p),
      lines = d.taxiways.map((t) => ({ ...t, p: t.p.map(rel) })),
      L = 3500;
    P.use([0, 0, 0], 7);
    for (const r of !d.area?.length ? [] : typeof d.area[0][0] === 'number' ? [d.area] : d.area) P.poly(r.map(rel));
    for (const q of d.aprons) P.line([...q.p.map(rel), rel(q.p[0])], 60, { round: false });
    for (const r of d.runways) P.line([rel(r.a), rel(r.b)], 300, { round: false });
    for (const flat of d.roads) {
      const w = flat[0];
      let x = flat[1] / 2,
        z = flat[2] / 2,
        near = Math.abs(x) < L && Math.abs(z) < L;
      const pts = [[x, z]];
      for (let i = 3; i < flat.length; i += 2) {
        x += flat[i] / 2;
        z += flat[i + 1] / 2;
        pts.push([x, z]);
        near ||= Math.abs(x) < L && Math.abs(z) < L;
      }
      if (!near) continue;
      if (w < 0) P.use([0.34, 0.32, 0.3]).line(pts, 4, { round: false });
      else P.use(ROAD, 6).line(pts, w, { round: w > 7 });
    }
    {
      const bays = this.aisles(),
        f = (b) => {
          const n = [-b[4].d[1] * b[3], b[4].d[0] * b[3]];
          return [n, b[4].d];
        };
      P.use([0.3, 0.3, 0.302], 6);
      for (const b of bays) {
        const [n] = f(b);
        P.line(
          [
            [b[0] - n[0] * 2.8, b[1] - n[1] * 2.8],
            [b[0] + n[0] * 2.5, b[1] + n[1] * 2.5],
          ],
          2.75,
          { round: false },
        );
      }
      P.use(WHITE, 4);
      if (!this.small)
        for (const b of bays) {
          const [n, t] = f(b);
          P.line(
            [
              [b[0] - n[0] * 2.5 - t[0] * 1.3, b[1] - n[1] * 2.5 - t[1] * 1.3],
              [b[0] + n[0] * 2.4 - t[0] * 1.3, b[1] + n[1] * 2.4 - t[1] * 1.3],
            ],
            0.12,
            { round: false },
          );
        }
    }
    const all = (c, w, k) => {
      P.use(c, k);
      for (const t of lines) if (!t.closed) P.line(t.p, w(t), { round: true });
    };
    for (const r of d.runways) {
      const f = frame(...(rel([r.f.x, r.f.z]) as [any, any]), r.h);
      P.use(DARK, 1).rect(f, -120, -r.w / 2 - 7.5, r.len + 240, r.w + 15);
    }
    all(DARK, (t) => t.w + 14, 1);
    for (const q of d.aprons) {
      P.use(DARK, 1);
      const e = [...q.p.map(rel), rel(q.p[0])];
      P.line(e, 12);
    }
    all(YELLOW, (t) => t.w - 0.4, 4);
    all(ASPHALT, (t) => t.w - 1.0, 1);
    all(YELLOW, (t) => t.w - 1.4, 4);
    all(ASPHALT, (t) => t.w - 2.0, 1);
    for (const s of d.stands) {
      const f = frame(...(rel(s.p) as [any, any]), s.f.h);
      P.use(SLAB, 2).rect(f, -58, -s.room, 68, s.room * 2);
    }
    for (const q of d.aprons)
      P.use(SLAB, 2).poly(
        q.p.map(rel),
        (q.h ?? []).map((h) => h.map(rel)),
      );
    // The mapped aprons of Haneda and Narita stop short of the terminals: concrete up to the walls and a pavement on the town side.
    if (d.icao.startsWith('RJ')) {
      P.use(SLAB, 2);
      for (const t of d.terminals) {
        const r = t.slice(1).map(rel);
        P.poly(r);
        for (let i = 0; i < r.length; i++) {
          const a = r[i],
            b = r[(i + 1) % r.length],
            [dx, dz, l] = unit(a, b),
            n = [-dz * 34, dx * 34];
          if (l < 0.1) continue;
          P.poly([
            [a[0] + n[0], a[1] + n[1]],
            [b[0] + n[0], b[1] + n[1]],
            [b[0] - n[0], b[1] - n[1]],
            [a[0] - n[0], a[1] - n[1]],
          ]).poly(Array.from({ length: 14 }, (_, k) => [a[0] + Math.cos((k / 7) * Math.PI) * 34, a[1] + Math.sin((k / 7) * Math.PI) * 34]));
        }
      }
    }
    // Service road along the head of the stands
    const heads = d.stands.filter((s) => s.jet);
    for (const s of heads) {
      const f = frame(...(rel(s.p) as [any, any]), s.f.h);
      P.use([0.45, 0.45, 0.44], 1).rect(f, 4, -s.room, 7, s.room * 2);
      P.use(WHITE, 4)
        .rect(f, 4, -s.room, 0.15, s.room * 2)
        .rect(f, 10.85, -s.room, 0.15, s.room * 2);
      for (let t = -s.room; t < s.room; t += 6) P.rect(f, 7.4, t, 0.12, 3);
    }
    // Taxi centrelines, with dark borders on the pale concrete
    for (const t of lines)
      if (!t.closed) {
        P.use([0.07, 0.07, 0.07], 4).line(t.p, 0.75, { round: false });
        P.use(YELLOW, 4).line(t.p, 0.32, { round: false });
      }
    for (const t of lines)
      if (t.closed) {
        P.use(ASPHALT, 1).line(t.p, t.w);
        for (let i = 0; i < t.p.length - 1; i++) {
          const [dx, dz, l] = unit(t.p[i], t.p[i + 1]);
          for (let s = 20; s < l; s += 60) {
            const c = [t.p[i][0] + dx * s, t.p[i][1] + dz * s];
            P.use(YELLOW, 4);
            for (const k of [1, -1])
              P.strip([c[0] - (dx + dz * k) * 6, c[1] - (dz - dx * k) * 6], [c[0] + (dx + dz * k) * 6, c[1] + (dz - dx * k) * 6], 1.5);
          }
        }
      }
    for (const s of d.stands) this.stand(P, s);
    for (const r of d.runways) this.runway(P, r);
    this.holding(P);
    for (const h of d.helipads ?? []) {
      const p = h.p ?? h;
      if (typeof p?.[0] !== 'number') continue;
      const f = frame(...(rel(p) as [any, any]), 0);
      P.use(SLAB, 2).rect(f, -11, -11, 22, 22);
      P.use(WHITE, 4).rect(f, -11, -11, 0.5, 22).rect(f, 10.5, -11, 0.5, 22).rect(f, -11, -11, 22, 0.5).rect(f, -11, 10.5, 22, 0.5);
      P.use(WHITE, 5).text(f, -4, 0, 'H', 8, 5);
    }
    this.paintGeo = P.geometry();
  }
  stand(P, s) {
    const f = frame(...(this.rel(s.p) as [any, any]), s.f.h),
      j = s.join != null ? this.rel(this.d.nodes[s.join].p) : null,
      w = s.room;
    P.use([0.07, 0.07, 0.07], 4).rect(f, -52, -0.4, 47, 0.8);
    P.use(YELLOW, 4).rect(f, -52, -0.17, 47, 0.34);
    if (j) {
      const a = [f.x - f.dx * 52, f.z - f.dz * 52],
        e = [f.x - f.dx * 66, f.z - f.dz * 66],
        pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12,
          q = 1 - t;
        pts.push([a[0] * q * q + e[0] * 2 * q * t + j[0] * t * t, a[1] * q * q + e[1] * 2 * q * t + j[1] * t * t]);
      }
      P.use([0.07, 0.07, 0.07], 4).line(pts, 0.75);
      P.use(YELLOW, 4).line(pts, 0.34);
    }
    P.use(YELLOW, 4);
    [
      [-5.1, 'A320'],
      [-6.4, 'B737'],
      [-7.3, 'B777'],
      [-8.2, 'A350'],
      [-9.4, 'B787'],
      [-11.2, 'A380'],
    ].forEach(([k, n]) => {
      P.use(YELLOW, 4).rect(f, k, -2.2, 0.22, 4.4);
      P.use(YELLOW, 5).text(f, (k as any) + 0.28, 3.6, n, 0.62, 0.42);
    });
    P.use('#1c1c1c', 4).rect(f, -40.5, 2, 5, 6.6);
    P.use(YELLOW, 5).text(f, -40, 5.3, s.ref, 4, 2.2);
    P.use('#1c1c1c', 4).rect(f, 0.2, -2.6, 2.9, 5.2);
    P.use(YELLOW, 5).text(f, 0.5, 0, s.ref, 2.3, 1.5);
    // Red and white clearance line around the parked aircraft
    const e = w - 1.2,
      box = [
        [1.5, -e * 0.3],
        [-9, -e],
        [-47, -e],
      ];
    for (const k of [1, -1]) {
      const q = box.map(([a, b]) => at(f, a, b * k));
      P.use(WHITE, 4).line(q, 0.3);
      P.use(RED, 4).line(q, 0.3, { dash: 1.2, gap: 1.2 });
    }
    P.use(RED, 4).strip(at(f, 1.5, -e * 0.3), at(f, 1.5, e * 0.3), 0.3);
    P.use(WHITE, 4);
    for (const k of [1, -1])
      for (let i = 0; i < 6; i++) P.strip(at(f, 1.8, k * (e * 0.45 + i * 1.5)), at(f, 3.7, k * (e * 0.45 + i * 1.5 + 1.4)), 0.18);
    if (s.jet)
      P.use(RED, 4).line(
        [...Array(17)].map((_, i) => {
          const a = (i / 16) * Math.PI * 2;
          return at(f, -3 + Math.cos(a) * 2.6, -13 + Math.sin(a) * 2.6);
        }),
        0.2,
      );
  }
  runway(P, r) {
    const f = frame(...(this.rel([r.f.x, r.f.z]) as [any, any]), r.h),
      w = r.w,
      L = r.len,
      h = w / 2,
      e = 60;
    const a = at(f, -e),
      b = at(f, L + e);
    P.use([0.245, 0.247, 0.25], 3).strip(a, b, w, -e, L);
    for (const [g, name] of [
      [f, r.names[0]],
      [frame(...(at(f, L) as [any, any]), r.h + Math.PI), r.names[1]],
    ]) {
      P.use(WHITE, 4);
      const n = w >= 58 ? 8 : 6,
        gap = (h - 3) / n;
      for (let i = 0; i < n; i++) for (const k of [1, -1]) P.rect(g, 6, k > 0 ? 1.5 + i * gap : -1.5 - i * gap - 1.8, 30, 1.8);
      P.rect(g, 0, -h + 1, 1.8, w - 2);
      for (let s = -55; s < -4; s += 16)
        for (const k of [1, -1]) {
          P.use(YELLOW, 4).strip(at(g, s + 14, 0), at(g, s, k * (h - 4)), 0.9);
        } // stopway chevrons
      const num = name.replace(/\D/g, ''),
        side = name.replace(/\d/g, '');
      P.use(WHITE, 5);
      if (side) {
        P.text(g, 48, 0, side, 9, 5);
        P.text(g, 66, 0, num, 9, 5.4, 6.6);
      } else P.text(g, 50, 0, num, 9, 5.4, 6.6);
      P.use(WHITE, 4);
      for (const k of [1, -1]) P.rect(g, 400, k > 0 ? 9 : -18, 50, 9);
      [
        [150, 3],
        [300, 3],
        [600, 2],
        [750, 2],
        [900, 1],
      ].forEach(([s, m]) => {
        if (s < L / 2 - 60) for (let i = 0; i < m; i++) for (const k of [1, -1]) P.rect(g, s, k * (9 + 1.5 + i * 3.3) - 0.9, 22.5, 1.8);
      });
    }
    P.use(WHITE, 4);
    for (let s = 84; s < L - 96; s += 50) P.rect(f, s, -0.45, 30, 0.9);
    for (const k of [1, -1]) P.rect(f, 0, k > 0 ? h - 1.6 : -h + 0.7, L, 0.9);
    // Lead-on lines run onto the runway
    for (const t of this.d.taxiways)
      for (let i = 0; i < t.p.length - 1; i++) {
        const m = [(t.p[i][0] + t.p[i + 1][0]) / 2, (t.p[i][1] + t.p[i + 1][1]) / 2],
          q = -(m[0] - r.f.x) * r.f.dz + (m[1] - r.f.z) * r.f.dx,
          s = (m[0] - r.f.x) * r.f.dx + (m[1] - r.f.z) * r.f.dz;
        if (Math.abs(q) < h && Math.abs(q) > 1.5 && s > 0 && s < L) P.use(YELLOW, 4).strip(this.rel(t.p[i]), this.rel(t.p[i + 1]), 0.32);
      }
  }
  /** Runway-holding positions where taxiways come within reach of a runway. */
  holding(P) {
    const d = this.d;
    for (const t of d.taxiways) {
      if (t.closed) continue;
      for (const r of d.runways)
        for (let i = 0; i < t.p.length - 1; i++) {
          const q = (p: Vec) => -(p[0] - r.f.x) * r.f.dz + (p[1] - r.f.z) * r.f.dx,
            a = q(t.p[i]),
            b = q(t.p[i + 1]);
          for (const k of [r.hold, -r.hold]) {
            if ((a - k) * (b - k) >= 0) continue;
            const m = (k - a) / (b - a),
              p = [t.p[i][0] + (t.p[i + 1][0] - t.p[i][0]) * m, t.p[i][1] + (t.p[i + 1][1] - t.p[i][1]) * m],
              s = (p[0] - r.f.x) * r.f.dx + (p[1] - r.f.z) * r.f.dz;
            if (s < -80 || s > r.len + 80) continue;
            const [dx, dz] = unit(t.p[i], t.p[i + 1]),
              sgn = Math.abs(b) < Math.abs(a) ? 1 : -1,
              h = Math.atan2(dx * sgn, -dz * sgn);
            if (this.holds.some((o) => Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) < 25)) continue;
            const hold = { p, h, r, ref: t.ref || '', w: t.w, f: frame(p[0], p[1], h), near: s < r.len / 2 ? r.names[0] : r.names[1] };
            this.holds.push(hold);
            const f = frame(...(this.rel(p) as [any, any]), h),
              w = t.w;
            P.use([0.09, 0.09, 0.09], 4).rect(f, -2.1, -w / 2, 2.4, w);
            P.use(YELLOW, 4)
              .rect(f, -1.9, -w / 2, 0.3, w)
              .rect(f, -1.3, -w / 2, 0.3, w);
            for (let k2 = -w / 2; k2 < w / 2; k2 += 1.8) P.rect(f, -0.7, k2, 0.3, 0.9).rect(f, -0.1, k2, 0.3, 0.9);
            P.use(RED, 4).rect(f, -9.5, 1.5, 4.8, 8.4);
            P.use(WHITE, 5).text(f, -8.9, 5.7, `${r.names[0]}-${r.names[1]}`.slice(0, 7), 3.6, 1.3, 1.25);
          }
        }
    }
    for (const h of this.holds) h.node = d.closest(h.p[0], h.p[1]);
  }

  // ---------- things that stand up ----------
  mesh(
    geo,
    { cast = true, u = this.u, instanced = !!geo.isInstancedBufferGeometry, scene = this.t.scene, dim = false, keep = [] as string[] } = {},
  ) {
    lean(geo, keep);
    const def = (dim ? '#define DIM\n' : '') + (instanced ? '#define INSTANCED\n' : ''),
      m = new THREE.Mesh(geo, material(def + S.objectVertex, S.objectFragment, u, { side: THREE.DoubleSide }));
    m.frustumCulled = false;
    m.renderOrder = 1;
    m.userData.cull = true;
    scene.add(m);
    this.group.push(m);
    if (cast) {
      const c = new THREE.Mesh(geo, material(def + S.depthVertex.object, S.depthFragment, u, { side: THREE.DoubleSide }));
      c.frustumCulled = false;
      this.t.casters.add(c);
      this.casts.push(c);
      (m as any).cast = c;
    }
    return m;
  }
  buildings() {
    const d = this.d,
      B = new Shape(),
      paved = (x: number, z: number) => this.paved(x + d.c[0], z + d.c[1]),
      low = (r) => r.reduce((y: number, [x, z]) => Math.min(y, this.y(x, z)), 1e9),
      cars = [],
      tints = [],
      names = [],
      cells = new Map(),
      halls = [],
      big = d.terminals.map((t: number) => ({ t })),
      solid = [],
      decks: number[][] = [];
    let tower = d.tower?.p;
    const lots = d.stands.map((q) => this.rel(q.p)),
      ctx = {
        paved,
        lite: this.small,
        engine: (x: number, z: number, h: number) => (this.fires ??= []).push([x, this.y(x, z), z, h]),
        far: (x: number, z: number) => !lots.some((q) => Math.hypot(q[0] - x, q[1] - z) < (this.small ? 260 : 750)),
        car: (x: number, z: number, ry, taxi) => {
          cars.push(x, this.y(x, z) + 0.18, z, Math.PI / 2 - ry);
          tints.push(
            ...(taxi
              ? [1, 0.72, 0.05, 1]
              : [
                  [0.9, 0.9, 0.9, 1],
                  [0.25, 0.27, 0.3, 1],
                  [0.6, 0.62, 0.64, 1],
                ][cars.length % 3]),
          );
        },
        flat: d.icao.startsWith('RJ'),
        park: (...a: number[]) => decks.push(a),
        name: (...a) => names.push(a),
      };
    for (const b of d.b ?? []) {
      const r = [];
      for (let i = 0; i < b.p.length; i += 2) r.push([b.p[i], b.p[i + 1]]);
      const P = new Plot(r);
      if (P.area < 40) continue;
      const key = Math.floor(P.c[0] / 520) + ',' + Math.floor(P.c[1] / 520),
        own = b.k === 'term' && !ctx.flat,
        C = own ? new Shape() : (cells.get(key) ?? cells.set(key, new Shape()).get(key));
      (MAKE[b.k] ?? MAKE.misc)(C, b, P, low(r), ctx);
      if (own) halls.push(C);
      if (b.k !== 'canopy') solid.push(r.map(([x, z]) => [x + d.c[0], z + d.c[1]]));
    }
    d.solid = solid;
    {
      const open = d.stands.filter(
        (q) =>
          !solid.some((t: Vec[]) => {
            let hit = false;
            for (let i = 0, j = t.length - 1; i < t.length; j = i++)
              if (
                t[i][1] > q.p[1] !== t[j][1] > q.p[1] &&
                q.p[0] < ((t[j][0] - t[i][0]) * (q.p[1] - t[i][1])) / (t[j][1] - t[i][1]) + t[i][0]
              )
                hit = !hit;
            return hit;
          }),
      );
      if (open.length) d.stands = open;
    } // a stand mapped inside a building cannot be used
    for (const [x, z, r] of d.tanks ?? []) tank(B, x, z, r, this.y(x, z));
    // The control tower: where it really stands, or else clear of pavement and buildings near the terminal.
    if (!tower) {
      const t = d.terminals[0],
        c = this.rel(t.reduce((a: number, p: Vec) => [a[0] + p[0] / t.length, a[1] + p[1] / t.length], [0, 0]));
      tower = c;
      for (let i = 18; i < 260; i++) {
        const a = i * 2.4,
          r = i * 5,
          p = [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r],
          w = [p[0] + d.c[0], p[1] + d.c[1]];
        let ok = !this.t.wet(...w);
        for (const [x, z] of [
          [0, 0],
          [16, 0],
          [-16, 0],
          [0, 16],
          [0, -16],
        ])
          ok &&= !this.paved(w[0] + x, w[1] + z) && !solid.some((q) => inside([w[0] + x, w[1] + z], q));
        for (const r2 of d.runways) ok &&= Math.abs(-(w[0] - r2.f.x) * r2.f.dz + (w[1] - r2.f.z) * r2.f.dx) > 160;
        if (ok) {
          tower = p;
          break;
        }
      }
    }
    const ty = this.y(...(tower as [any, any])),
      H = d.tower?.h ?? 34;
    makeTower(
      B,
      { RCFN: 'fn', RCKH: 'kh', RCKU: 'ku', RCMQ: 'mq', RCNN: 'nn', RCSS: 'ss', RCYU: 'yu' }[d.icao] ?? d.tower?.k ?? 'round',
      tower[0],
      ty,
      tower[1],
      H,
      d.icao === 'RCTP' ? 0.7 : d.icao === 'RCYU' ? Math.atan2(0.44, -0.9) : 0,
    );
    extras(
      B,
      d.icao,
      (x, z) => this.y(x, z),
      (x, z) =>
        [
          [0, 0],
          [26, 0],
          [-26, 0],
          [0, 26],
          [0, -26],
        ].every(([p, q]) => !paved(x + p, z + q)) &&
        !this.blocked(x, z) &&
        d.runways.every((r2) => Math.abs(-(x + d.c[0] - r2.f.x) * r2.f.dz + (z + d.c[1] - r2.f.z) * r2.f.dx) > 130),
    );
    this.tower = [tower[0] + d.c[0], ty + H + 9, tower[1] + d.c[1]];
    this.cells = [...cells.values(), ...halls]
      .filter((q) => !q.empty)
      .map((q) => {
        const m = this.mesh(q.geometry(), { dim: true, keep: ['position'] });
        m.geometry.computeBoundingSphere();
        return { m, c: m.geometry.boundingSphere.center, r: m.geometry.boundingSphere.radius };
      });
    if (cars.length) this.mesh(many(VEHICLES.car(), cars, tints));
    {
      const rnd = random(77),
        at_ = [],
        ink = [],
        max = this.small ? 260 : 2600,
        k = Math.min(0.62, max / Math.max(1, this.bays.length));
      const slots = this.bays.map((b) => [b[0], this.y(b[0], b[1]), b[1], Math.atan2(-b[4].d[1] * b[3], -b[4].d[0] * b[3])]);
      for (const b of this.small ? slots : slots.concat(decks))
        if (rnd() < k) {
          at_.push(b[0], b[1], b[2], b[3] + (rnd() > 0.7 ? Math.PI : 0));
          ink.push(
            ...[
              [0.86, 0.86, 0.85, 1],
              [0.72, 0.73, 0.74, 1],
              [0.13, 0.14, 0.15, 1],
              [0.38, 0.4, 0.42, 1],
              [0.34, 0.05, 0.04, 1],
              [0.06, 0.12, 0.26, 1],
              [0.86, 0.86, 0.85, 1],
            ][(rnd() * 7) | 0],
          );
        }
      for (let i = 0, last = []; i < this.bays.length; i++) {
        const b = this.bays[i];
        if (last.some((q) => Math.hypot(q[0] - b[0], q[1] - b[1]) < 46)) continue;
        last.push(b);
        const e = Math.atan2(-b[4].d[1] * b[3], -b[4].d[0] * b[3]),
          x = b[0] - b[4].d[0] * 1.3,
          z = b[1] - b[4].d[1] * 1.3,
          y = this.y(x, z);
        B.push(x, y, z, e)
          .look('#7f8689', 0)
          .tube([0, 0, 0], [0, 8, 0], 0.1, 0.06, 6, false)
          .box(0.08, 0.08, 1.6, 0, 7.9, -0.8)
          .look('#ffe9c0', KIND.light)
          .box(0.22, 0.06, 0.6, 0, 7.84, -1.5)
          .pop();
        (this.posts ??= []).push([x, y + 7.8, z]);
      }
      this.lots = [];
      const near = (this.small ? VEHICLES.parked() : VEHICLES.parkedNear()).geometry(),
        away = VEHICLES.parkedFar().geometry(),
        S0 = 90,
        blocks = new Map<string, number[]>();
      for (let i = 0; i < at_.length / 4; i++) {
        const k = Math.floor(at_[i * 4] / S0) + ',' + Math.floor(at_[i * 4 + 2] / S0);
        (blocks.get(k) ?? blocks.set(k, []).get(k)).push(i);
      }
      for (const ids of blocks.values()) {
        const A = ids.flatMap((i) => at_.slice(i * 4, i * 4 + 4)),
          I = ids.flatMap((i) => ink.slice(i * 4, i * 4 + 4)),
          g = [many(near, A, I), many(away, A, I)],
          m = this.mesh(g[1], { dim: true });
        this.lots.push({ m, g, ball: ballOf(m) });
      }
    }
    {
      const rnd = random(5),
        at_ = [];
      const R = d.terminals
        .slice(0, 9)
        .map((t) => t.reduce((a, p) => [a[0] + p[0] / t.length, a[1] + p[1] / t.length], [0, 0]))
        .map((p: Vec) => this.rel(p));
      for (let i = 0; i < 5000 && at_.length < this.t.extra; i++) {
        const c = R[i % R.length],
          a = rnd() * 6.283,
          r = 60 + rnd() * 520,
          x = c[0] + Math.cos(a) * r,
          z = c[1] + Math.sin(a) * r;
        if (
          [
            [0, 0],
            [38, 0],
            [-38, 0],
            [0, 38],
            [0, -38],
          ].some(([p, q]) => this.paved(x + p + d.c[0], z + q + d.c[1])) ||
          this.t.wet(x + d.c[0], z + d.c[1]) ||
          this.blocked(x, z)
        )
          continue;
        let ok = true,
          near = false;
        for (const q of this.roadsBy(x, z)) {
          const n = nearest([x, z], q.a, q.b).d;
          if (n < q.w / 2 + 2.6) {
            ok = false;
            break;
          }
          near ||= n < q.w / 2 + 9;
        }
        if (!ok || !near || this.bays.some((b) => Math.abs(b[0] - x) < 3.6 && Math.abs(b[1] - z) < 3.6)) continue;
        const k = 0.75 + rnd() * 0.5,
          warm = rnd(),
          y = this.y(x, z) - 0.1,
          size = Math.min(5.2 + rnd() * 3.4, this.headroom(x + d.c[0], z + d.c[1], y) / TREE_TOP);
        if (!size) continue;
        at_.push([x + d.c[0], y, z + d.c[1], size, (0.032 + 0.022 * warm) * k, (0.062 + 0.012 * warm) * k, 0.016 * k, rnd()]);
      }
      this.t.setGrove(at_);
    }
    if (names.length) this.boards(names);
    // Floodlight masts and stand number boards
    this.floods = [];
    const boards = [];
    d.stands.forEach((s, i) => {
      const f = frame(...(this.rel(s.p) as [any, any]), s.f.h);
      if (i % 2 === 0) {
        const [x, z] = at(f, s.jet ? 13 : 9, s.room - 0.5),
          y = this.y(x, z);
        B.look('#b7b5ad', KIND.concrete)
          .box(1.6, 1.1, 1.6, x, y, z)
          .look('#9aa0a3', 0)
          .tube([x, y, z], [x, y + 25, z], 0.42, 0.2, 10);
        for (let k = 0; k < 22; k++) B.look('#7c8386', 0).box(0.36, 0.04, 0.04, x, y + 1.6 + k, z + 0.42 - k * 0.009);
        B.push(x, y + 24, z, Math.PI - s.f.h)
          .look('#8b9296', 0)
          .box(6, 0.2, 0.9, 0, 0, 0)
          .box(6, 0.05, 0.05, 0, 1.1, 0.45)
          .box(6, 0.05, 0.05, 0, 1.1, -0.45);
        for (const [k, e] of [
          [-2.5, 0],
          [-1.5, 0],
          [-0.5, 0],
          [0.5, 0],
          [1.5, 0],
          [2.5, 0],
          [-1.5, 1],
          [-0.5, 1],
          [0.5, 1],
          [1.5, 1],
        ]) {
          B.push(k, 0.35 + e * 0.75, 0.5, 0, 0.5)
            .look('#3a3f42', 0)
            .box(0.8, 0.58, 0.28)
            .look('#fff4d8', KIND.light)
            .box(0.7, 0.48, 0.03, 0, 0.05, 0.15)
            .pop();
        }
        B.look('#ff2a14', KIND.light).box(0.16, 0.22, 0.16, 0, 1.6, 0).pop();
        this.floods.push([x, y + 24.8, z, s.f.h + Math.PI]);
      }
      const [x, z] = at(f, s.jet ? 12.5 : 11.5, 0),
        y = this.y(x, z);
      B.look('#7d8487', 0).box(0.24, 7.4, 0.24, x, y, z);
      B.push(x, y, z, -s.f.h)
        .look('#b7b5ad', KIND.concrete)
        .box(0.9, 0.35, 0.9)
        .look('#16191b', 0)
        .box(1.9, 1.25, 0.24, 0, 6.15, 0.05)
        .box(BOARD.w + 0.16, BOARD.h + 0.16, 0.42, 0, BOARD.y - 0.08, 0.1)
        .box(1.7, 0.08, 0.7, 0, 5.85, 0.2)
        .look('#e8b21c', 0)
        .box(2, 0.06, 0.28, 0, 7.4, 0.05)
        .box(2, 0.06, 0.28, 0, 6.1, 0.05)
        .pop();
      boards.push([s, x, y, z]);
      this.posted.push([x + d.c[0], y, z + d.c[1]]);
    });
    {
      const c = canvas(1024, 1024),
        g = c.getContext('2d'),
        Q = new Shape();
      g.fillStyle = '#0b0d0e';
      g.fillRect(0, 0, 1024, 1024);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      boards.slice(0, 64).forEach(([s, x, y, z], i) => {
        const X = (i % 8) * 128,
          Y = ((i / 8) | 0) * 128;
        g.fillStyle = '#f6c81d';
        g.fillRect(X + 2, Y + 2, 124, 72);
        g.fillStyle = '#111';
        g.font = '700 62px Arial, sans-serif';
        g.fillText(s.ref ?? String(i + 1), X + 64, Y + 41, 112);
        g.fillStyle = '#ffa51c';
        g.font = '700 26px "Courier New", monospace';
        g.fillText('A320', X + 38, Y + 101, 62);
        g.beginPath();
        for (const [px, py] of [
          [92, 84],
          [112, 116],
          [101, 116],
          [101, 124],
          [83, 124],
          [83, 116],
          [72, 116],
        ])
          g.lineTo(X + px, Y + py);
        g.fill();
        const u = (px, py) => [px / 1024, py / 1024],
          a = u(X + 3, Y + 73),
          b = u(X + 125, Y + 3),
          e = u(X + 3, Y + 126),
          h = u(X + 125, Y + 78);
        Q.look('#ffffff', KIND.sign)
          .push(x, y, z, -s.f.h)
          .quad(
            [-0.9, 6.2, 0.18],
            [0.9, 6.2, 0.18],
            [0.9, 7.36, 0.18],
            [-0.9, 7.36, 0.18],
            [a[0], a[1], b[0], a[1], b[0], b[1], a[0], b[1]],
          )
          .quad(
            [-BOARD.w / 2, BOARD.y, 0.32],
            [BOARD.w / 2, BOARD.y, 0.32],
            [BOARD.w / 2, BOARD.y + BOARD.h, 0.32],
            [-BOARD.w / 2, BOARD.y + BOARD.h, 0.32],
            [e[0], e[1], h[0], e[1], h[0], h[1], e[0], h[1]],
          )
          .pop();
      });
      if (!Q.empty) {
        this.standSkin = once(texture(c, { anisotropy: 8 }));
        this.mesh(Q.geometry(), { cast: false, u: { ...this.u, uSkin: { value: this.standSkin } } });
      }
    }
    // Perimeter bits every airfield has: windsocks, glideslope masts, localizer rows
    for (const r of d.runways) {
      const f = frame(...(this.rel([r.f.x, r.f.z]) as [any, any]), r.h);
      for (const [s, side] of [
        [330, 1],
        [r.len - 330, -1],
      ]) {
        let [x, z] = at(f, s, side * 120),
          y = this.y(x, z);
        B.look('#d8452c', 0)
          .tube([x, y, z], [x, y + 13, z], 0.22, 0.14, 6)
          .look('#e9e9e4', 0);
        for (const k of [4, 8, 12])
          B.push(x, y + k, z, -r.h)
            .box(2.4, 0.7, 0.4)
            .pop();
        B.push(x + 5, y, z, -r.h)
          .look('#e2e2dc', KIND.concrete)
          .box(3.4, 2.6, 2.6)
          .pop();
        [x, z] = at(f, s, -side * 95);
        y = this.y(x, z);
        B.look('#e9e9e4', 0).tube([x, y, z], [x, y + 6, z], 0.1, 0.08, 6);
        (this.socks ??= []).push([x + d.c[0], y + 6, z + d.c[1]]);
      }
      for (const e of d.ends.filter((q) => q.runway === r)) {
        const q = frame(...(this.rel([e.f.x, e.f.z]) as [any, any]), e.h);
        for (let i = 0; i < 4; i++) {
          const [x, z] = at(q, 420, -(r.w / 2 + 15 + 9 * i)),
            y = this.y(x, z);
          B.push(x, y, z, -e.h)
            .look('#d9dbd8', KIND.concrete)
            .box(2, 0.12, 2)
            .look('#e2571e', 0)
            .box(1.2, 0.5, 1.3, 0, 0.35, 0)
            .look('#9aa0a3', 0)
            .box(0.08, 0.36, 0.08, 0.5, 0, 0.5)
            .box(0.08, 0.36, 0.08, -0.5, 0, 0.5)
            .box(0.08, 0.36, 0.08, 0, 0, -0.5)
            .look('#15181a', 0)
            .box(1, 0.2, 0.05, 0, 0.48, 0.66)
            .pop();
        }
        for (let i = 1; i <= 30; i++) {
          const [x, z] = at(q, -30 * i),
            y = this.y(x, z),
            up = Math.max(0.5, e.elevation - y + 0.5);
          if (this.t.wet(x + d.c[0], z + d.c[1]) && up < 1) continue;
          if (this.hard && this.paved(x + d.c[0], z + d.c[1])) continue;
          const w = i === 10 ? 30 : 5;
          B.push(x, y, z, -e.h)
            .look('#d86a24', 0)
            .box(w, 0.1, 0.1, 0, up - 0.12, 0);
          for (let k = -1; k <= 1; k += 2) {
            B.box(0.12, up + 1, 0.12, k * (w / 2 - 0.4), -1, 0);
            if (w > 9) B.box(0.12, up + 1, 0.12, k * 5, -1, 0);
            if (up > 2.5) B.tube([k * (w / 2 - 0.4), 0, 0], [-k * (w / 2 - 0.4), up - 0.2, 0], 0.03, 0.03, 4, false);
          }
          B.pop();
        }
      }
      for (const [s] of [[-300], [r.len + 300]]) {
        const [x, z] = at(f, s),
          y = this.y(x, z);
        if (this.t.wet(x + d.c[0], z + d.c[1])) continue;
        B.push(x, y, z, -r.h).look('#e0762b', 0);
        for (let k = -10; k <= 10; k++) B.box(0.12, 2.4, 1.6, k * 2.1, 0, 0);
        B.box(44, 0.12, 0.12, 0, 1.6, 0).pop();
      }
    }
    this.body = this.mesh(B.geometry());
    this.near_ = big;
    this.bridges = d.stands.filter((s) => s.jet).map((s: Sim) => this.bridge(s, big));
    // Fence around the mapped boundary
    const F = new Shape().look('#8f9a94', 0),
      outer = !d.area?.length ? [] : typeof d.area[0][0] === 'number' ? [d.area] : d.area;
    for (const r of outer)
      for (let i = 0; i < r.length; i++) {
        const a = this.rel(r[i]),
          b = this.rel(r[(i + 1) % r.length]),
          [dx, dz, l] = unit(a, b);
        if (l > 1500) continue;
        for (let s = 0; s < l; s += 20) {
          const x = a[0] + dx * s,
            z = a[1] + dz * s;
          F.push(x, this.y(x, z), z, Math.atan2(-dz, dx)).box(0.09, 2.5, 0.09);
          const m = Math.min(20, l - s);
          F.box(m, 0.05, 0.05, m / 2, 2.4, 0)
            .box(m, 0.05, 0.05, m / 2, 1.2, 0)
            .pop();
        }
      }
    if (!F.empty) this.mesh(F.geometry(), { cast: false });
  }
  /** The airport's name in big letters along the roof of its terminals. */
  boards(list) {
    // Standing letters on a lattice, the way the real ones are, in each airport's own colour
    const INK =
        { RCSS: '#2f55a4', RCMQ: '#1d2c49', RCNN: '#3b5ca6', RCFN: '#b3362c', RCKU: '#e3ab2c', RCTP: '#2a4591' }[this.d.icao] ?? '#25476f',
      texts = [...new Set<string>(list.map((n) => n[0] + '~' + (n[6]?.ink ?? '')))],
      n = texts.length,
      H = 192,
      c = canvas(3072, H * n),
      g = c.getContext('2d'),
      B = new Shape(),
      wide = [];
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = INK;
    texts.forEach((t, i) => {
      const [text, ink] = t.split('~'),
        [zh, en] = text.split('|');
      g.fillStyle = ink || INK;
      const a = [...zh].join('\u2009'),
        F = '700 150px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif',
        E = '700 112px Arial, sans-serif';
      g.font = F;
      const p = g.measureText(a).width;
      g.font = E;
      const q = g.measureText(en ?? '').width,
        k = Math.min(1, 3040 / (p + q + 110));
      g.save();
      g.translate(16, H * i + H / 2);
      g.scale(k, 1);
      g.fillText(en ?? '', p + 110, 8);
      g.font = F;
      g.fillText(a, 0, 4);
      g.restore();
      wide[i] = (p + q + 110) * k + 32;
    });
    for (const [t, x, z, y, a, w0, o] of list) {
      const i = texts.indexOf(t + '~' + (o?.ink ?? '')),
        f = wide[i] / 3072,
        w = Math.min(w0 * 1.15, 62),
        h = (w / wide[i]) * H,
        m = Math.round(w / 2.2);
      B.push(x, y, z, a).look('#b9c0c2', 0);
      if (o?.board)
        B.look('#aeb9c4', KIND.metal)
          .box(w + 3, h + 1.6, 0.06, 0, 0.3, -0.3)
          .look('#b9c0c2', 0);
      if (!o?.flat) {
        for (const q of [0.9, 1 + h * 0.5, 1.05 + h]) B.box(w + 0.8, 0.09, 0.09, 0, q, -0.25);
        for (let k = 0; k <= m; k++) {
          B.box(0.08, h + 1.2, 0.08, (k / m - 0.5) * (w + 0.7), 0, -0.25);
          if (k % 3 === 0) B.tube([(k / m - 0.5) * (w + 0.7), h + 0.9, -0.25], [(k / m - 0.5) * (w + 0.7), 0, -1.9], 0.05, 0.05, 5, false);
        }
      }
      B.look('#ffffff', KIND.sign)
        .quad([-w / 2, 1, 0], [w / 2, 1, 0], [w / 2, 1 + h, 0], [-w / 2, 1 + h, 0], [0, (i + 1) / n, f, (i + 1) / n, f, i / n, 0, i / n])
        .pop();
    }
    this.nameSkin = once(texture(c, { anisotropy: 8 }));
    this.mesh(B.geometry(), { u: { ...this.u, uSkin: { value: this.nameSkin } } });
  }
  /** Rebuilds the bridge of one stand to reach the door of this aircraft. */
  fit(s: Stand, T: AircraftType) {
    const i = this.bridges.findIndex((b) => b.s === s),
      b = this.bridges[i];
    if (!b || b.fits === T.id || !FRAMES[T.id]) return;
    for (const q of [...b.arms.map((k) => k.m), b.fixed.m])
      for (const m of [q, q.cast])
        if (m) {
          m.parent?.remove(m);
          m.geometry.dispose();
          m.material.dispose();
          this.group = this.group.filter((k) => k !== m);
          this.casts = this.casts.filter((k) => k !== m);
        }
    this.bridges[i] = this.bridge(s, this.near_, T);
    this.bridges[i].fits = T.id;
  }
  /** Jet bridge on its rotunda. Without an aircraft it is drawn in, with its wheels in the red circle on the ground. */
  bridge(s, big, T?: AircraftType) {
    // the cab stops in front of the door of the aircraft that is parked here, square to its side
    const Q = T && FRAMES[T.id],
      z = Q ? Q.doors[0][0] - T.noseTip - 0.9 : -5.6,
      sill = Q ? clamp(Q.doors[0][1] - Q.doors[0][3] - T.groundY - 0.1, 2.5, 5) : 3.4,
      pivot = at(s.f, 9, -15.5),
      py = this.g(...(pivot as [any, any])),
      door = at(s.f, z, -(T?.door[0] ?? 2) - 2.5),
      [dx, dz, len] = unit(pivot, door),
      out = Math.atan2(dx, -dz);
    let best = null;
    for (const { t } of big)
      for (let i = 0; i < t.length; i++) {
        const k = nearest(pivot, t[i], t[(i + 1) % t.length]);
        if (!best || k.d < best.d) best = k;
      }
    const F = new Shape(),
      W = '#dfe3e4',
      TRIM = '#8f999d',
      DARK = '#3a4043',
      YEL = '#e8b21c',
      top = sill + 2.7;
    // fixed part: the walkway from the building on its own legs, and the round room on its column that the arm turns on
    F.look('#b9bebd', KIND.concrete)
      .box(3.4, 0.45, 3.4, 0, -0.2, 0)
      .box(2.1, 0.3, 2.1, 0, 0.25, 0)
      .look('#cfd3d5', 0)
      .tube([0, 0.5, 0], [0, sill - 0.9, 0], 0.58, 0.58, 18)
      .look(TRIM, 0)
      .tube([0, 0.5, 0], [0, 0.62, 0], 0.85, 0.85, 18)
      .tube([0, sill - 1.35, 0], [0, sill - 0.7, 0], 0.6, 1.9, 18)
      .look(W, KIND.metal)
      .tube([0, sill - 0.55, 0], [0, top + 0.1, 0], 2.12, 2.12, 28);
    for (let k = 0; k < 8; k++) {
      const e = (k * Math.PI) / 4;
      F.look('#b9bebd', 0).box(0.18, 0.34, 0.18, Math.cos(e) * 0.72, 0.5, Math.sin(e) * 0.72);
    }
    F.look(TRIM, 0)
      .tube([0, sill - 0.75, 0], [0, sill - 0.5, 0], 2.26, 2.26, 28)
      .tube([0, top + 0.05, 0], [0, top + 0.2, 0], 2.3, 2.3, 28)
      .look('#cbd0d1', 0)
      .tube([0, top + 0.2, 0], [0, top + 0.5, 0], 2.24, 0.5, 28)
      .look(TRIM, 0)
      .tube([0, top + 0.45, 0], [0, top + 0.72, 0], 0.4, 0.34, 14);
    if (best && best.d < 60 && best.d > 1.5) {
      const x = best.q[0] - pivot[0],
        z = best.q[1] - pivot[1],
        l = Math.hypot(x, z);
      F.push(x / 2, sill, z / 2, Math.atan2(x, z));
      corridor(F, 2.7, 2.75, l + 0.8, W, TRIM);
      for (let k = l / 2 - 9; k > -l / 2 + 3; k -= 13)
        F.look('#c3c6c5', KIND.concrete).box(0.6, sill, 0.6, -1, -sill, k).box(0.6, sill, 0.6, 1, -sill, k).box(3, 0.45, 0.7, 0, -0.65, k);
      F.pop();
    }
    // the arm: three tunnels that slide into each other, each wider than the one before, so that they always overlap and always start inside the round room
    const parts = [0, 1, 2, 3, 4, 5].map(() => new Shape()),
      [, , C, D, E, R] = parts,
      r0 = 1.55,
      lap = 1.3,
      span = len - 1.3 - r0,
      l1 = (span + 2 * lap) / 3,
      most = l1 - lap - 0.25,
      size = [
        [2.3, 2.42],
        [2.58, 2.62],
        [2.86, 2.82],
      ];
    size.forEach(([w, h], n) => {
      const B = parts[n],
        from = r0 + n * (l1 - lap),
        mid = -from - l1 / 2;
      B.push(0, sill - (h - 2.42) / 2, mid);
      corridor(B, w, h, l1, W, TRIM);
      if (n) {
        /* rubber seal and rollers where the narrower tunnel goes in */ B.look('#22272a', KIND.rubber)
          .box(w + 0.16, 0.12, 0.3, 0, h - 0.02, l1 / 2)
          .box(0.12, h, 0.3, w / 2 + 0.03, 0, l1 / 2)
          .box(0.12, h, 0.3, -w / 2 - 0.03, 0, l1 / 2);
        for (const k of [1, -1]) B.look(YEL, 0).box(0.26, 0.24, 0.5, k * (w / 2 - 0.1), -0.32, l1 / 2 - 0.15);
      }
      if (n < 2) {
        /* rail the next tunnel runs on, and the folded cable beside it */ for (const k of [1, -1])
          B.look('#6d767a', 0).box(0.1, 0.16, l1 - 0.3, k * (w / 2 - 0.12), -0.2, -0.05);
        for (let k = 0; k < l1 / 0.42 - 1; k++)
          B.look('#1b1e20', 0).tube(
            [w / 2 + 0.05, 0.32, l1 / 2 - 0.3 - k * 0.42],
            [w / 2 + 0.05, 0.1 + (k % 2) * 0.1, l1 / 2 - 0.5 - k * 0.42],
            0.035,
            0.035,
            5,
            false,
          );
      }
      B.pop();
    });
    // lifting columns either side of the widest tunnel, on a cross beam with two driven pairs of wheels
    const g = -(len - 3.5),
      lift = sill + 2.95;
    for (const k of [1, -1]) {
      const x = k * 1.78;
      C.look('#d5d9da', 0)
        .box(0.4, lift - 1.2, 0.46, x, 1.2, g)
        .look('#b4bbbe', KIND.metal)
        .tube([x, 0.75, g], [x, 1.5, g], 0.17, 0.17, 12, false)
        .look(DARK, 0)
        .box(0.46, 0.1, 0.52, x, 1.15, g)
        .look('#c3c8ca', 0)
        .box(0.34, 0.42, 0.4, x, lift, g)
        .look(DARK, 0)
        .tube([x, lift + 0.42, g], [x, lift + 0.62, g], 0.13, 0.13, 10)
        .look('#8b9296', 0)
        .box(0.1, lift - 1.7, 0.08, x + k * 0.22, 1.4, g + 0.1)
        .look('#5f686c', 0)
        .box(0.5, 0.36, 0.62, x * 0.86, sill - 0.62, g);
    }
    C.look('#5f686c', 0)
      .box(4, 0.3, 0.5, 0, sill - 0.72, g)
      .box(3.96, 0.24, 0.42, 0, lift + 0.06, g)
      .look('#7a8387', 0)
      .box(4.1, 0.42, 0.62, 0, 0.62, g)
      .look(DARK, 0)
      .box(0.9, 0.5, 0.8, 0, 0.3, g)
      .tube([0, 0.62, g - 0.35], [0, 0.62, g - 0.75], 0.2, 0.2, 12);
    for (const k of [1, -1])
      for (const o of [0.98, 1.5])
        C.look('#17181a', KIND.rubber)
          .wheel(k * o, 0.56, g, 0.56, 0.38, 20)
          .look(YEL, 0)
          .tube([k * (o + 0.19), 0.56, g], [k * (o + 0.21), 0.56, g], 0.3, 0.28, 14)
          .tube([k * (o - 0.19), 0.56, g], [k * (o - 0.21), 0.56, g], 0.3, 0.28, 14);
    for (const k of [1, -1]) {
      C.look(YEL, 0).box(4.5, 0.08, 0.08, 0, 0.34, g + k * 1.02);
      for (const x of [-2.2, 2.2]) C.box(0.08, 0.08, 2.1, x, 0.34, g);
      for (let e = 0; e < 9; e++) C.look(e % 2 ? '#f0c419' : '#1d1f20', 0).box(0.46, 0.22, 0.03, -1.84 + e * 0.46, 0.72, g + k * 0.33);
    }
    C.look('#ff8a12', KIND.light)
      .tube([2.05, 1.3, g], [2.05, 1.5, g], 0.1, 0.08, 8)
      .look('#fff2cf', KIND.light)
      .box(0.3, 0.12, 0.05, 1.2, sill - 0.46, g - 0.28)
      .box(0.3, 0.12, 0.05, -1.2, sill - 0.46, g - 0.28);
    // hanging under the floor: cooled air unit with its yellow hose, and the drum of the ground power cable
    {
      const y = sill - 1.05,
        q = g + 2.6;
      C.look('#c9cecf', KIND.panel)
        .box(1.5, 0.62, 1.7, -0.25, y, q)
        .look(DARK, 0)
        .box(0.02, 0.36, 1.2, -1.01, y + 0.13, q)
        .look('#d9a51a', KIND.rubber)
        .tube([0.95, y + 0.3, q - 0.5], [0.95, y + 0.3, q + 0.5], 0.36, 0.36, 14)
        .look(DARK, 0)
        .tube([0.95, y + 0.3, q - 0.56], [0.95, y + 0.3, q - 0.5], 0.44, 0.44, 14)
        .tube([0.95, y + 0.3, q + 0.5], [0.95, y + 0.3, q + 0.56], 0.44, 0.44, 14);
    }
    // service stair from the last tunnel to the apron
    {
      const n = 14,
        x = 2.35,
        z0 = -len + 5.2;
      C.look('#8b9296', 0)
        .box(1.1, 0.08, 1.3, x - 0.25, sill - 0.05, z0)
        .look('#aab1b4', KIND.panel)
        .box(0.06, 2.05, 0.9, 1.46, sill, z0)
        .look('#22343c', KIND.glass)
        .box(0.07, 0.6, 0.5, 1.47, sill + 1.2, z0);
      for (let k = 0; k < n; k++) C.look('#9aa1a4', 0).box(0.85, 0.05, 0.27, x, sill - (k + 1) * (sill / (n + 0.4)), z0 + 0.7 + k * 0.25);
      for (const q of [-0.44, 0.44]) {
        C.look(YEL, 0)
          .tube([x + q, sill + 1, z0 + 0.6], [x + q, 1.1, z0 + 0.6 + n * 0.25], 0.03, 0.03, 5, false)
          .tube([x + q, sill + 0.5, z0 + 0.6], [x + q, 0.6, z0 + 0.6 + n * 0.25], 0.025, 0.025, 5, false)
          .look('#7b8388', 0)
          .tube([x + q, sill - 0.2, z0 + 0.6], [x + q, 0, z0 + 0.6 + n * 0.25], 0.07, 0.07, 5, false);
        for (let k = 0; k <= 4; k++)
          C.look(YEL, 0).tube(
            [x + q, sill * (1 - k / 4) - 0.1, z0 + 0.6 + k * n * 0.0625],
            [x + q, sill * (1 - k / 4) + 1, z0 + 0.6 + k * n * 0.0625],
            0.025,
            0.025,
            5,
            false,
          );
      }
      C.look(YEL, 0)
        .tube([x + 0.44, sill + 1, z0 - 0.6], [x + 0.44, sill + 1, z0 + 0.6], 0.03, 0.03, 5, false)
        .tube([x + 0.44, sill, z0 - 0.6], [x + 0.44, sill + 1, z0 - 0.6], 0.03, 0.03, 5, false)
        .tube([1.5, sill + 1, z0 - 0.62], [x + 0.44, sill + 1, z0 - 0.62], 0.03, 0.03, 5, false);
    }
    // round end of the arm, and the cab that turns on it: open at the front, with a lit inside, a driver's window and a folding hood
    C.look(W, KIND.metal)
      .tube([0, sill - 0.3, -len + 1.15], [0, top + 0.12, -len + 1.15], 1.62, 1.62, 26)
      .look(TRIM, 0)
      .tube([0, sill - 0.52, -len + 1.15], [0, sill - 0.3, -len + 1.15], 1.7, 1.7, 26)
      .tube([0, top + 0.12, -len + 1.15], [0, top + 0.26, -len + 1.15], 1.72, 1.6, 26);
    {
      const w = 3.5,
        h = 2.95,
        y = sill - 0.2,
        d = 2.3,
        f = -d / 2;
      D.look(TRIM, 0)
        .box(w + 0.1, 0.24, d + 0.1, 0, y - 0.24, 0)
        .look(YEL, 0)
        .box(w + 0.14, 0.12, 0.06, 0, y - 0.2, f - 0.05)
        .look('#5d6468', KIND.rubber)
        .box(w - 0.2, 0.03, d + 0.9, 0, y, -0.4);
      for (const k of [1, -1]) {
        const x = k * (w / 2 - 0.06);
        D.look(W, KIND.metal)
          .box(0.12, 0.95, d, x, y, 0)
          .box(0.12, 0.42, d, x, y + h - 0.42, 0)
          .box(0.12, h, 0.5, x, y, d / 2 - 0.25)
          .look('#22343c', KIND.glass)
          .box(0.09, h - 1.37, d - 0.6, x, y + 0.95, -0.25)
          .look(TRIM, 0)
          .box(0.14, h - 1.37, 0.07, x, y + 0.95, -0.35)
          .box(0.15, h, 0.1, x, y, f + 0.05);
      }
      D.look('#cbd0d1', 0)
        .box(w + 0.16, 0.16, d + 0.3, 0, y + h, -0.05)
        .look(TRIM, 0)
        .box(w + 0.2, 0.08, 0.1, 0, y + h + 0.14, f - 0.15)
        .look('#8f979b', 0)
        .box(w - 0.24, h, 0.06, 0, y, d / 2 - 0.05)
        .look('#e9ecec', KIND.panel)
        .box(1.5, 2.1, 0.05, -0.2, y, d / 2 - 0.1)
        .look('#22343c', KIND.glass)
        .box(0.45, 0.9, 0.03, -0.55, y + 0.95, d / 2 - 0.14)
        .box(0.45, 0.9, 0.03, 0.15, y + 0.95, d / 2 - 0.14)
        .look('#fff2cf', KIND.light)
        .box(1.7, 0.05, 0.22, 0, y + h - 0.06, 0.1);
      D.look(W, 0)
        .box(0.9, 0.95, 0.08, 1.24, y, f + 0.06)
        .look('#22343c', KIND.glass)
        .box(0.86, 1.25, 0.05, 1.24, y + 0.95, f + 0.06)
        .look(W, 0)
        .box(0.9, h - 2.2, 0.08, 1.24, y + 2.2, f + 0.06)
        .look(DARK, 0)
        .box(0.55, 0.4, 0.35, 1.3, y + 0.75, f + 0.4);
      // folding hood that is pushed out against the fuselage, on its own so that it can fold back; its roof slopes down to the front
      for (let k = 0; k < 9; k++) {
        const o = 0.05 + k * 0.13,
          W1 = 3.02 - (k % 2) * 0.12,
          H1 = h - 0.2 - k * 0.045,
          m = f - 0.04 - o;
        E.look(k === 8 ? '#1d2022' : k % 2 ? '#4a5157' : '#393f44', KIND.rubber)
          .box(W1, 0.1, 0.13, 0, y + H1 - 0.1, m)
          .box(0.1, H1, 0.13, W1 / 2 - 0.05, y, m)
          .box(0.1, H1, 0.13, 0.05 - W1 / 2, y, m);
      }
      E.look('#1a1c1e', KIND.rubber).box(2.9, 0.22, 0.2, 0, y - 0.18, f - 1.14);
      // roller shutter that closes the front when no aircraft is at the bridge
      for (let k = 0; k < 14; k++)
        R.look(k % 2 ? '#b9c0c3' : '#c9cfd1', KIND.panel).box(w - 0.24, h / 14, 0.05 + (k % 2) * 0.02, 0, y + (k * h) / 14, f + 0.0);
      R.look(YEL, 0).box(w - 0.24, 0.1, 0.09, 0, y, f);
      D.look('#30363a', 0)
        .box(0.3, 0.24, 0.24, 1.45, y + h + 0.16, f)
        .box(0.24, 0.2, 0.3, -1.4, y + h + 0.16, f)
        .look('#fff2cf', KIND.light)
        .box(0.24, 0.18, 0.04, 1.45, y + h + 0.19, f - 0.14)
        .look('#ff8a12', KIND.light)
        .tube([0, y + h + 0.16, 0.5], [0, y + h + 0.36, 0.5], 0.1, 0.08, 8);
    }
    const home = at(s.f, -3, -13),
      [hx, hz, hl] = unit(pivot, home),
      swing = angle(Math.atan2(hx, -hz) - out),
      pull = clamp(len - 3.5 - hl, 0, 2 * most),
      turn = s.f.h + Math.PI / 2 - out;
    const ease = (x: number) => {
        x = clamp(x, 0, 1);
        return x * x * (3 - 2 * x);
      },
      mk = (geo) => {
        const u = { ...this.u, uOrigin: { value: V() }, uModel: { value: new THREE.Matrix4() } };
        return { m: this.mesh(geo, { u }), u };
      },
      fixed = mk(F.geometry()),
      arms = parts.map((q) => mk(q.geometry()));
    // leaving a door it first draws back a little, then turns away; coming in it does the same the other way round
    const o = {
      s,
      pivot,
      py,
      out,
      dock: 0,
      want: 0,
      arms,
      fixed,
      pose: () => {
        const k = 1 - o.dock,
          a = swing * ease((k - 0.12) / 0.88),
          b = Math.max(pull, 0) * ease((k - 0.1) / 0.9) + 1.3 * ease(k / 0.18) * (1 - ease((k - 0.5) / 0.5)),
          back = Math.min(b, 2 * most);
        arms.forEach((q, i) => {
          const M = q.u.uModel.value.makeRotationY(-(out + a));
          if (i < 3) M.multiply(new THREE.Matrix4().makeTranslation(0, 0, (back * i) / 2));
          else
            M.multiply(new THREE.Matrix4().makeTranslation(0, 0, back - len)).multiply(
              new THREE.Matrix4().makeRotationY(-turn * (1 - ease((k - 0.15) / 0.85) * 0.75)),
            );
          if (i === 4)
            M.multiply(new THREE.Matrix4().makeTranslation(0, 0, -1.15))
              .multiply(new THREE.Matrix4().makeScale(1, 1, 1 - 0.74 * ease(k / 0.12)))
              .multiply(new THREE.Matrix4().makeTranslation(0, 0, 1.15));
          if (i === 5)
            M.multiply(new THREE.Matrix4().makeTranslation(0, sill + 2.75, 0))
              .multiply(new THREE.Matrix4().makeScale(1, 0.05 + 0.95 * ease((k - 0.1) / 0.25), 1))
              .multiply(new THREE.Matrix4().makeTranslation(0, -sill - 2.75, 0));
        });
      },
    };
    o.pose();
    return o;
  }
  signs() {
    const d = this.d,
      list = [],
      used = [];
    const put = (x: number, z: number, h: number, parts) => {
      if (list.length >= 240 || this.paved(x, z) || used.some((u) => Math.hypot(u[0] - x, u[1] - z) < 9)) return;
      used.push([x, z]);
      list.push({ x, z, h, parts });
    };
    for (const h of this.holds)
      for (const k of [1, -1]) {
        const [x, z] = at(h.f, -0.8, k * (h.w / 2 + 8));
        put(x, z, h.h, [...(h.ref ? [['y', h.ref]] : []), ['r', `${h.r.names[0]}-${h.r.names[1]}`]]);
      }
    d.nodes.forEach((n) => {
      const e = n.e.filter((q) => q.kind === 'taxi' && q.ref),
        refs = [...new Set(e.map((q) => q.ref))];
      if (refs.length < 2) return;
      for (const q of e) {
        const o = d.nodes[q.to].p,
          [dx, dz, l] = unit(o, n.p);
        if (l < 1) continue;
        const h = Math.atan2(dx, -dz),
          f = frame(n.p[0], n.p[1], h),
          back = Math.min(48, Math.max(30, q.w + 14)),
          [x, z] = at(f, -back, -(q.w / 2 + 8));
        const dirs = e
          .filter((k) => k.ref !== q.ref)
          .slice(0, 2)
          .map((k) => {
            const v = d.nodes[k.to].p,
              a = angle(Math.atan2(v[0] - n.p[0], -(v[1] - n.p[1])) - h) / DEG;
            return [
              'd',
              `${k.ref} ${a < -120 ? '↙' : a < -55 ? '←' : a < -20 ? '↖' : a <= 20 ? '↑' : a <= 55 ? '↗' : a <= 120 ? '→' : '↘'}`,
            ];
          });
        put(x, z, h, [['y', q.ref], ...dirs]);
      }
    });
    if (!list.length) return;
    const W = 512,
      Hh = 48,
      rows = 42,
      c = canvas(2048, 2048),
      g = c.getContext('2d'),
      key = new Map(),
      B = new Shape();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const s of list) {
      const id = s.parts.map((p: Vec) => p.join(':')).join('|');
      if (!key.has(id)) {
        const n = key.size;
        if (n >= rows * 4) continue;
        const x0 = (n % 4) * W,
          y0 = ((n / 4) | 0) * Hh;
        g.font = '700 38px Arial, sans-serif';
        let x = x0;
        for (const [k, t] of s.parts) {
          const w = Math.min(g.measureText(t).width + 22, x0 + W - x);
          g.fillStyle = k === 'r' ? '#b5160f' : k === 'y' ? '#111' : '#f3c316';
          g.fillRect(x, y0, w, Hh);
          g.fillStyle = k === 'r' ? '#fff' : k === 'y' ? '#f3c316' : '#111';
          if (k === 'y') {
            g.strokeStyle = '#f3c316';
            g.lineWidth = 2;
            g.strokeRect(x + 3, y0 + 3, w - 6, Hh - 6);
          }
          g.fillText(t, x + w / 2, y0 + Hh / 2 + 2, w - 10);
          x += w;
        }
        key.set(id, { x: x0, y: y0, w: x - x0 });
      }
      const k = key.get(id),
        h = 1.05,
        w = (k.w / Hh) * h,
        [x, z] = this.rel([s.x, s.z]),
        y = this.y(x, z);
      B.push(x, y, z, -s.h)
        .look('#c9a21a', 0)
        .box(0.09, 0.5, 0.09, -w / 2 + 0.2)
        .box(0.09, 0.5, 0.09, w / 2 - 0.2)
        .look('#2a2c2e', 0)
        .box(w + 0.1, h + 0.1, 0.22, 0, 0.45, 0)
        .look('#ffffff', KIND.sign);
      const u = [k.x / 2048, k.y / 2048, (k.x + k.w) / 2048, (k.y + Hh) / 2048];
      B.quad(
        [-w / 2, 0.5, 0.13],
        [w / 2, 0.5, 0.13],
        [w / 2, 0.5 + h, 0.13],
        [-w / 2, 0.5 + h, 0.13],
        [u[0], u[3], u[2], u[3], u[2], u[1], u[0], u[1]],
      ).pop();
    }
    this.signSkin = once(texture(c, { anisotropy: 8 }));
    this.mesh(B.geometry(), { cast: false, u: { ...this.u, uSkin: { value: this.signSkin } } });
  }
  lights() {
    const pos = [],
      tint = [],
      aim = [],
      d = this.d,
      add = (x, z, c, kind = 0, a = [0, 0, 0], up = 0.35) => {
        const [X, Z] = this.rel([x, z]);
        pos.push(X, this.g(x, z) + up, Z);
        tint.push(...c, kind);
        aim.push(...a);
      },
      W = [1, 0.93, 0.78],
      GREEN = [0.08, 1, 0.35],
      REDL = [1, 0.05, 0.02],
      BLUE = [0.08, 0.26, 1];
    for (const r of d.runways) {
      const L = r.len;
      for (const e of d.ends.filter((k) => k.runway === r)) {
        const f = e.f,
          back = [-f.dx, -f.dz],
          h = r.w / 2,
          P = (s, t, c, k, a, up?) => add(...(at(f, s, t) as [any, any]), c, k, a, up);
        for (let s = 0; s <= L; s += 60) for (const k of [1, -1]) P(s, k * (h + 1.5), L - s < 600 ? [1, 0.72, 0.2] : W, 1, [...back, 0]);
        for (let s = 15; s < L; s += 15) P(s, 0.6, L - s < 300 ? REDL : L - s < 900 && (s / 15) % 2 ? REDL : W, 1, [...back, 0], 0.08);
        for (let t = -h; t <= h + 0.1; t += 3) {
          P(-1.5, t, GREEN, 1, [...back, 0]);
          P(L + 2.5, t, REDL, 1, [...back, 0]);
        }
        for (let s = 30; s < 900; s += 30)
          for (const k of [1, -1]) for (let i = 0; i < 3; i++) P(s, k * (9 + i * 1.5), W, 1, [...back, 0], 0.08);
        for (let i = 1; i <= 30; i++) {
          const s = -30 * i,
            [x, z] = at(f, s),
            over = Math.max(0.6, e.elevation - this.g(x, z) + 0.6);
          for (let k = -2; k <= 2; k++) P(s, k * 1.1, W, 1, [...back, 0], over);
          if (i === 10) for (let k = -14; k <= 14; k++) P(s, k * 1.05, W, 1, [...back, 0], over);
          if (i <= 9) for (const k of [1, -1]) for (let j = 0; j < 3; j++) P(s, k * (9 + j * 1.5), REDL, 1, [...back, 0], over);
          if (i > 9) P(s, 0, [1, 1, 1], 5, [...back, 30 - i], over + 0.2);
        }
        [2.5, 2.83, 3.17, 3.5].forEach((a, i) => P(420, -(h + 15 + 9 * (3 - i)), W, a + 10, [...back, 0], 0.8));
      }
    }
    // Blue edges where nothing else is paved, green centrelines, yellow guard lights at the holds
    for (const t of d.taxiways) {
      if (t.closed) continue;
      let run = 0;
      for (let i = 0; i < t.p.length - 1; i++) {
        const [dx, dz, l] = unit(t.p[i], t.p[i + 1]);
        for (let s = (30 - run) % 30; s < l; s += 30) {
          const x = t.p[i][0] + dx * s,
            z = t.p[i][1] + dz * s;
          add(x, z, GREEN, 0, [0, 0, 1], 0.06);
          for (const k of [1, -1]) {
            const q = [x - dz * k * (t.w / 2 + 1.5), z + dx * k * (t.w / 2 + 1.5)],
              o = [x - dz * k * (t.w / 2 + 6), z + dx * k * (t.w / 2 + 6)];
            if (!this.paved(...(o as [any, any])) && !this.paved(...(q as [any, any])))
              add(...(q as [any, any, any]), BLUE as any, 0 as any, [0, 0, 0] as any);
          }
        }
        run = (run + l) % 30;
      }
    }
    for (const h of this.holds) {
      for (const k of [1, -1]) add(...(at(h.f, -1, k * (h.w / 2 + 2.5)) as [any, any]), [1, 0.75, 0.1], 0, [0, 0, 0], 0.7);
      for (let t = -h.w / 2 + 1; t < h.w / 2; t += 3) add(...(at(h.f, 0.6, t) as [any, any]), REDL, 1, [-h.f.dx, -h.f.dz, 0], 0.08);
    }
    for (const [x, y, z, h] of this.floods)
      for (const k of [-1.4, 0, 1.4]) {
        pos.push(x + Math.cos(h) * k, y, z + Math.sin(h) * k);
        tint.push(1.6, 1.35, 0.95, 0);
        aim.push(0, 0, 0);
      }
    for (const [x, y, z] of this.posts ?? []) {
      pos.push(x, y, z);
      tint.push(1, 0.82, 0.5, 0);
      aim.push(0, 0, 0);
    }
    {
      const [x, y, z] = this.tower;
      pos.push(...((q) => [q[0], y + 8, q[1]])(this.rel([x, z])));
      tint.push(1.5, 0.1, 0.05, 0);
      aim.push(0, 0, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('iTint', new THREE.Float32BufferAttribute(tint, 4));
    g.setAttribute('iAim', new THREE.Float32BufferAttribute(aim, 3));
    const m = new THREE.Points(g, material(S.lightVertex, S.lightFragment, this.u, ADD));
    m.frustumCulled = false;
    m.renderOrder = 1e6;
    this.t.scene.add(m);
    this.group.push(m);
  }
  /** Parked ground equipment around the stands. Moving vehicles are driven by traffic.js. */
  services() {
    const d = this.d,
      rnd = random(hashText(d.icao) + 9),
      at_: any = {};
    const put = (k, s, a, t, h) => {
      const [x, z] = at(s.f, a, t),
        y = this.g(x, z),
        q = this.rel([x, z]);
      (at_[k] ??= []).push(q[0], y, q[1], s.f.h + h);
    };
    for (const s of d.stands) {
      const w = s.room;
      put('cart', s, 8.5 + (s.jet ? 3 : 0), w * 0.5, 1.5 + rnd() * 0.3);
      put('cart', s, 8.5 + (s.jet ? 3 : 0), w * 0.5 + 4.2, 1.6);
      if (rnd() > 0.35) put('loader', s, 2.8, w * 0.72, 1.57);
      if (w > 26) {
        for (let i = 0; i < 4; i++) put('dolly', s, 9.4, w * 0.62 + i * 2.9, 1.57);
        if (rnd() > 0.4) put('lift', s, 1.5, w * 0.55, 1.57);
      }
      if (rnd() > 0.5) put('gpu', s, 2.6, -w * 0.62, 1.57);
      if (rnd() > 0.55) put('tractor', s, 7.5, w * 0.8, 1.2);
      if (!s.jet && rnd() > 0.3) put('stairs', s, 4, -w * 0.75, 0.3);
      for (const [a, t] of [
        [-8, w - 2],
        [-44, w - 2],
        [-8, 2 - w],
        [-44, 2 - w],
        [1, 5],
        [1, -5],
      ])
        put('cone', s, a, t, 0);
      for (const t of [0.35, 0.6, 0.85]) put('chock', s, 3.4, w * t, 0);
    }
    for (const q of this.fires ?? []) (at_.fire ??= []).push(...q);
    this.fleet = {};
    for (const k in at_) this.fleet[k] = this.mesh(many(VEHICLES[k](), at_[k]), { cast: k !== 'cone' && k !== 'chock' });
  }
  update(eye, dt: number, F?) {
    const c = this.d.c;
    this.u.uOrigin.value.set(c[0] - eye.x, -eye.y, c[1] - eye.z);
    const far = Math.hypot(c[0] - eye.x, c[1] - eye.z),
      close = far < 9000;
    for (const m of this.group) if (m.isMesh) m.visible = far < 22000;
    for (const k in this.fleet) this.fleet[k].visible = far < 5000 && !(this.clear && /cart|loader|dolly|lift|gpu|tractor/.test(k));
    for (const m of this.casts) m.visible = close;
    for (const q of this.lots) {
      const o = q.ball.center,
        l = Math.hypot(o.x + c[0] - eye.x, o.y - eye.y, o.z + c[1] - eye.z) - q.ball.radius;
      q.m.visible = l < 4500;
      (q.m as any).cast.visible = eye.y < this.d.elev + 400;
      q.m.geometry = q.g[l < 60 ? 0 : 1];
    }
    const ex = eye.x - c[0],
      ez = eye.z - c[1];
    for (const q of this.cells) {
      const x = q.c.x - ex,
        y = q.c.y - eye.y,
        z = q.c.z - ez,
        l = Math.hypot(x, y, z);
      (q.m as any).cast.visible = l < q.r + 900;
      if (F && l > q.r && x * F.x + y * F.y + z * F.z < -q.r) q.m.visible = false;
    }
    for (const b of this.bridges) {
      const o = b.fixed.u.uOrigin.value.set(b.pivot[0] - eye.x, b.py - eye.y, b.pivot[1] - eye.z);
      b.fixed.m.visible = o.length() < 6000;
      for (const q of b.arms) {
        q.u.uOrigin.value.copy(o);
        q.m.visible = b.fixed.m.visible;
      }
      if (b.dock !== b.want) {
        b.dock = b.want > b.dock ? Math.min(b.want, b.dock + dt / 14) : Math.max(b.want, b.dock - dt / 14);
        b.pose();
      }
    }
  }
  dispose() {
    this.t.setGrove([]);
    for (const q of this.lots) for (const g of q.g) g.dispose();
    for (const m of this.group) {
      m.parent?.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    for (const m of this.casts) {
      m.parent?.remove(m);
      m.material.dispose();
    }
    this.paintGeo.dispose();
    this.signSkin?.dispose();
    this.nameSkin?.dispose();
    this.standSkin?.dispose();
  }
}

/** A length of boarding bridge along z, standing on y = 0: ribbed sides, a long window, pipes under the floor and cable trays on top. */
function corridor(B, w, h, l, wall, trim) {
  B.look(wall, KIND.metal)
    .box(w, h * 0.4, l, 0, 0, 0)
    .box(w, h * 0.22, l, 0, h * 0.78, 0)
    .look('#22343c', KIND.glass)
    .box(w - 0.08, h * 0.4, l - 0.1, 0, h * 0.39, 0)
    .look(trim, 0)
    .box(w + 0.1, 0.13, l, 0, -0.12, 0)
    .box(w + 0.1, 0.1, l, 0, h, 0)
    .look('#cbd0d1', 0)
    .box(w * 0.86, 0.07, l - 0.1, 0, h + 0.1, 0)
    .look(trim, 0)
    .box(w + 0.05, 0.05, l, 0, h * 0.4 - 0.02, 0)
    .box(w + 0.05, 0.05, l, 0, h * 0.78, 0);
  const n = Math.max(1, Math.round(l / 1.7));
  for (let i = 0; i <= n; i++)
    B.box(
      w + 0.07,
      i && i < n ? h * 0.4 : h,
      i && i < n ? 0.07 : 0.16,
      0,
      i && i < n ? h * 0.39 : 0,
      -l / 2 + (i === 0 ? 0.08 : i === n ? -0.08 : 0) + (l * i) / n,
    );
  const m = Math.max(1, Math.round(l / 2.6));
  for (const k of [1, -1]) {
    for (let i = 0; i <= m; i++) B.look('#9aa3a7', 0).box(0.04, 0.42, 0.04, k * w * 0.4, h + 0.1, -l / 2 + 0.2 + ((l - 0.4) * i) / m);
    B.tube([k * w * 0.4, h + 0.52, -l / 2 + 0.2], [k * w * 0.4, h + 0.52, l / 2 - 0.2], 0.022, 0.022, 5, false);
  }
  for (let i = 0; i <= m; i++) B.look('#6d767a', 0).box(w, 0.14, 0.1, 0, -0.25, -l / 2 + 0.2 + ((l - 0.4) * i) / m);
  return B.box(0.3, 0.1, l, w * 0.22, h + 0.17, 0)
    .tube([-w * 0.25, -0.3, -l / 2], [-w * 0.25, -0.3, l / 2], 0.08, 0.08, 6, false)
    .tube([w * 0.1, -0.29, -l / 2], [w * 0.1, -0.29, l / 2], 0.05, 0.05, 6, false);
}

/** Draws the airport paint into three textures around the camera, sharp close by. */
export class GroundPaint {
  r: any;
  t: any;
  levels: { size: number; px: number; rt: THREE.WebGLRenderTarget<THREE.Texture>; at: any }[];
  u: { uNoise: any; uLetters: { value: any }; uTexel: { value: number }; uBox: { value: THREE.Vector4 } };
  scene: THREE.Scene;
  camera: THREE.Camera;
  mat: THREE.RawShaderMaterial;
  a: any;
  mesh: THREE.Mesh<any, any, THREE.Object3DEventMap>;
  constructor(renderer, terrain, small) {
    this.r = renderer;
    this.t = terrain;
    const n = small ? 1024 : 2048,
      big = small ? 2048 : Math.min(4096, renderer.capabilities.maxTextureSize),
      an = renderer.capabilities.getMaxAnisotropy();
    this.levels = [
      [130, n],
      [420, n],
      [1500, n],
      [6800, big],
    ].map(([size, px]) => {
      const rt = new THREE.WebGLRenderTarget(px, px, {
        depthBuffer: false,
        samples: small ? 0 : 4,
        /* four samples of all four would take 110 MB of a phone */ generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        anisotropy: an,
      });
      return { size, px, rt, at: null };
    });
    this.u = { uNoise: terrain.u.uNoise, uLetters: { value: letterMap() }, uTexel: { value: 1 }, uBox: { value: new THREE.Vector4() } };
    this.scene = new THREE.Scene();
    this.camera = new THREE.Camera();
    this.mat = material(S.paintVertex, S.paintFragment, this.u, {
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.none();
  }
  none() {
    const u = this.t.u;
    for (const k of ['uPaint0', 'uPaint1', 'uPaint2', 'uPaint3']) u[k].value = clear;
    for (const k of ['uPaintAt0', 'uPaintAt1', 'uPaintAt2', 'uPaintAt3']) u[k].value.set(1e7, 1e7, 1);
  }
  set(airport) {
    this.a = airport;
    if (this.mesh) this.scene.remove(this.mesh);
    this.mesh = null;
    for (const l of this.levels) l.at = null;
    if (!airport) return this.none();
    this.mesh = new THREE.Mesh(lean(airport.paintGeo), this.mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.levels.forEach((l, i) => (this.t.u['uPaint' + i].value = l.rt.texture));
  }
  update(eye, forward, height) {
    this.t.u.uFine.value.set(((eye.x % 310) + 310) % 310, 0, ((eye.z % 310) + 310) % 310);
    if (!this.a) return;
    const c = this.a.d.c,
      ex = eye.x - c[0],
      ez = eye.z - c[1],
      h = Math.hypot(forward.x, forward.z) || 1;
    this.levels.forEach((l, i) => {
      const last = i === 3,
        lead = i === 0 ? Math.min(46, 26 + height * 0.5) : i === 1 ? 150 : i === 2 ? 520 : 0,
        x = last ? 0 : ex + (forward.x / h) * lead,
        z = last ? 0 : ez + (forward.z / h) * lead,
        step = (l.size / l.px) * 16,
        A = this.t.u['uPaintAt' + i].value;
      if ((!last && height > l.size * 1.4) || Math.max(Math.abs(x), Math.abs(z)) > 9000) {
        A.set(1e7, 1e7, 1);
        if (!last) return;
      }
      if (!l.at || Math.hypot(x - l.at[0], z - l.at[1]) > l.size * 0.07) {
        l.at = [Math.round(x / step) * step, Math.round(z / step) * step];
        this.u.uBox.value.set(l.at[0], l.at[1], l.size / 2, 0);
        this.u.uTexel.value = l.size / l.px;
        const k = this.r.getRenderTarget();
        this.r.setRenderTarget(l.rt);
        this.r.clear();
        this.r.render(this.scene, this.camera);
        this.r.setRenderTarget(k);
      }
      A.set(l.at[0] - ex, l.at[1] - ez, l.size);
    });
  }
}
