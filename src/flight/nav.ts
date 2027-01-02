// Flight plan between two runways: a route that clears the terrain, an approach, and steering along it.
import { DEG, KT, FT, clamp, angle } from '../core/core';
import { HALF } from '../world/terrain';
import { Autopilot } from './physics';
import type { Terrain } from '../world/terrain';
import type { Flight } from './physics';
import type { AircraftType, RunwayEnd } from '../core/domain';
import type { Waypoint } from './waypoints';
import type { Sim } from '../main';
import { tr } from '../core/lang';
const hyp = Math.hypot;

/** Highest ground in 10 km cells, for routing. */
let cells;
const N = 33,
  M = 42,
  C = (HALF * 2) / N; // N across, M down to south of Lanyu
/** The highest ground in each cell of a coarse grid, made once. */
export function relief(terrain: Terrain) {
  if (cells) return cells;
  cells = new Float32Array(N * M);
  for (let j = 0; j < M * 14; j++)
    for (let i = 0; i < N * 14; i++) {
      const x = -HALF + ((i + 0.5) * C) / 14,
        z = -HALF + ((j + 0.5) * C) / 14,
        h = terrain.ground(x, z),
        k = ((j / 14) | 0) * N + ((i / 14) | 0);
      if (h > cells[k]) cells[k] = h;
    }
  return cells;
}
const cellOf = (x: number, z: number) => [clamp(Math.floor((x + HALF) / C), 0, N - 1), clamp(Math.floor((z + HALF) / C), 0, M - 1)],
  centre = (i: number, j: number) => [-HALF + (i + 0.5) * C, -HALF + (j + 0.5) * C];
/** The highest ground along a straight leg, with some room on both sides. */
export function highest(terrain: Terrain, a, b, pad = 2500) {
  const l = hyp(b[0] - a[0], b[1] - a[1]) || 1,
    nx = -(b[1] - a[1]) / l,
    nz = (b[0] - a[0]) / l;
  let m = 0;
  for (let s = 0; s <= l; s += 600)
    for (const k of [-pad, 0, pad])
      m = Math.max(m, terrain.ground(a[0] + ((b[0] - a[0]) * s) / l + nx * k, a[1] + ((b[1] - a[1]) * s) / l + nz * k));
  return m;
}
/** Finds a way from a to b over ground lower than the limit. */
function around(terrain: Terrain, a, b, limit: number) {
  // grid search that stays over ground lower than the limit
  const H = relief(terrain),
    [ai, aj] = cellOf(...(a as [any, any])),
    [bi, bj] = cellOf(...(b as [any, any])),
    cost = new Float32Array(N * M).fill(1e9),
    prev = new Int32Array(N * M).fill(-1),
    open = new Set([aj * N + ai]);
  cost[aj * N + ai] = 0;
  while (open.size) {
    let n = -1,
      c = 1e9;
    for (const k of open) {
      const h = cost[k] + hyp((k % N) - bi, ((k / N) | 0) - bj);
      if (h < c) {
        c = h;
        n = k;
      }
    }
    if (n === bj * N + bi) break;
    open.delete(n);
    const i = n % N,
      j = (n / N) | 0;
    for (let y = -1; y <= 1; y++)
      for (let x = -1; x <= 1; x++) {
        const I = i + x,
          J = j + y;
        if ((!x && !y) || I < 0 || J < 0 || I >= N || J >= M) continue;
        const k = J * N + I,
          end = k === bj * N + bi || hyp(I - ai, J - aj) < 1.5 || hyp(I - bi, J - bj) < 1.5;
        if (!end && H[k] > limit) continue;
        const q = cost[n] + hyp(x, y) * (1 + H[k] / limit);
        if (q < cost[k]) {
          cost[k] = q;
          prev[k] = n;
          open.add(k);
        }
      }
  }
  const path = [];
  for (let k = bj * N + bi; k >= 0; k = prev[k]) path.unshift(centre(k % N, (k / N) | 0));
  if (path.length < 2) return [];
  path[0] = a;
  path[path.length - 1] = b;
  const out = [a];
  let i = 0;
  while (i < path.length - 1) {
    let j = path.length - 1;
    while (j > i + 1 && highest(terrain, path[i], path[j], 1500) > limit) j--;
    out.push(path[j]);
    i = j;
  }
  return out.slice(1, -1);
}

/** How far the ground sticks up into a steady descent that ends at the last of these points, in metres. */
function clash(terrain: Terrain, chain: any[], alt: number) {
  let m = -1e9,
    d = 0;
  for (let i = chain.length - 1; i > 0; i--) {
    const a = chain[i],
      b = chain[i - 1],
      l = hyp(b[0] - a[0], b[1] - a[1]) || 1,
      n = Math.max(1, Math.ceil(l / 1500)),
      on = (k: number) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
    for (let j = 0; j < n; j++) {
      const s = d + (l * j) / n;
      if (s < 5000) continue;
      const h = highest(terrain, on(j), on(j + 1), 1200);
      if (h > 150) m = Math.max(m, h + 300 - alt - (s - 2500) * 0.05);
    }
    d += l;
  }
  return m;
}
/** A way round to the start of the approach, for when a straight descent to it would run into the mountains. Nothing when the straight way is fine. */
function clearIn(terrain: Terrain, a: any, goal: any, next: any, alt: number, limit: number) {
  if (clash(terrain, [a, goal], alt) <= 0) return null;
  const can: any[] = [],
    on = Math.atan2(next[0] - goal[0], next[1] - goal[1]);
  for (const r of [9000, 15000, 22000, 30000, 40000])
    for (let i = 0; i < 16; i++) {
      const w = (i * Math.PI) / 8,
        p = [goal[0] - Math.sin(w) * r, goal[1] - Math.cos(w) * r];
      if (Math.abs(p[0]) > 150000 || p[1] < -150000 || p[1] > 230000) continue;
      can.push([hyp(p[0] - a[0], p[1] - a[1]) + r + Math.max(0, Math.abs(angle(w - on)) - 1.2) * 14000, p]);
    }
  can.sort((x, y) => x[0] - y[0]);
  let tries = 0;
  for (const [, p] of can) {
    if (clash(terrain, [p, goal], alt) > 0) continue;
    if (highest(terrain, a, p) <= limit) {
      if (clash(terrain, [a, p, goal], alt) <= 0) return p;
    } else if (tries++ < 10) {
      const w = around(terrain, a, p, limit);
      if (w.length && clash(terrain, [a, ...w, p, goal], alt) <= 0) return p;
    }
  }
  return null;
}

/** One point of the route. `own` is the waypoint of the player it stands for; `auto` marks a bend round the mountains. */
export interface RoutePoint {
  name: any;
  x: any;
  z: any;
  alt: any;
  kind?: string;
  code?: string;
  own?: Waypoint;
  auto?: boolean;
}
/** The route being flown and its targets for heading, height and speed. */
export class Plan {
  to: any;
  active: boolean;
  terrain: Terrain;
  type: AircraftType;
  told: boolean;
  arr: any;
  from: any;
  cruise: number;
  steep: number;
  points: RoutePoint[];
  origin: any;
  length: number;
  i: any;
  from2: any;
  phase: string;
  seen: any;
  circle: boolean;
  turnTo: number;
  xt: number;
  above = 0;
  held = 1e9;
  from3 = 0;
  /* once on the way down it stays down, unless a mountain or a new level asks for more */ overAt = -99;
  topped = false;
  /* has been at its cruising level: from then on over() keeps it clear of the mountains */ peak = 0;
  /* highest ground along the way */ low = 200; /* ground at the lowest place passed so far */
  constructor(terrain: Terrain, type: AircraftType, from, dep: RunwayEnd, to, arr, via = [], here = null) {
    Object.assign(this, { terrain, type, from, dep, to, arr, i: 0, active: true, phase: 'taxi', done: false });
    const small = type.prop || type.heli,
      k = small ? 0.45 : 1,
      pt = (e: RunwayEnd, s: number, t = 0) => [e.x + Math.sin(e.h) * s + Math.cos(e.h) * t, e.z - Math.cos(e.h) * s + Math.sin(e.h) * t];
    const D = dep ? pt(dep, dep.len + 9000 * k) : null,
      IF = pt(arr, -19000 * k),
      FAF = pt(arr, -10500 * k),
      RW = pt(arr, arr.off),
      g = Math.tan(3 * DEG),
      alt = (d: number) => arr.elevation + (d + arr.aim) * g;
    // Join final from the side the aircraft arrives on.
    const start = D ?? here ?? IF,
      side = Math.sign((start[0] - arr.x) * Math.cos(arr.h) + (start[1] - arr.z) * Math.sin(arr.h)) || 1,
      behind = -((start[0] - arr.x) * Math.sin(arr.h) - (start[1] - arr.z) * Math.cos(arr.h));
    const pre = [];
    if (behind < 21000 * k) {
      let s = side;
      const wall = (v: number) =>
          Math.max(
            highest(terrain, pt(arr, -19000 * k, 9000 * v * k), IF),
            dep === arr ? highest(terrain, pt(arr, -2000 * k, 9500 * v * k), pt(arr, -17500 * k, 9000 * v * k)) : 0,
          ) /* once round from the same runway: the whole circuit goes to the side with the lower ground */,
        a = wall(s),
        b = wall(-s);
      /* 360 m: the room the base leg keeps over the ground, and the 60 m by which final begins below the slope */ if (
        a + 360 > alt(19000 * k) &&
        b < a - 150
      )
        s = -s;
      if (
        behind < 4000 * k ||
        (here && behind < 14000 * k && Math.abs((start[0] - arr.x) * Math.cos(arr.h) + (start[1] - arr.z) * Math.sin(arr.h)) < 6000 * k)
      )
        /* after a missed approach the base leg would lie right behind the tail */ pre.push(['DW', pt(arr, -2000 * k, 9500 * s * k)]);
      pre.push(['BASE', pt(arr, -17500 * k, 9000 * s * k)]);
    }
    // Too high for the way that is left: a wide leg out to the side first, where the ground allows it.
    if (here?.[2] && !via.length) {
      const lim = pre.length ? alt(19000 * k) + 120 : alt(19000 * k) - 60,
        q0 = pre[0]?.[1] ?? IF,
        l = hyp(q0[0] - start[0], q0[1] - start[1]) || 1,
        rest = l + (pre.length > 1 ? hyp(pre[1][1][0] - q0[0], pre[1][1][1] - q0[1]) : 0),
        need = (here[2] - lim) / 0.07 + 4000;
      if (need > rest) {
        const off = Math.max(4000, Math.sqrt(Math.max(0, ((l + need - rest) / 2) ** 2 - (l / 2) ** 2))),
          mx = (start[0] + q0[0]) / 2,
          mz = (start[1] + q0[1]) / 2,
          nx = -(q0[1] - start[1]) / l,
          nz = (q0[0] - start[0]) / l;
        const [sd] = [1, -1]
          .map((v) => {
            const p = [clamp(mx + nx * off * v, -148000, 148000), clamp(mz + nz * off * v, -148000, 148000)];
            return [p, Math.max(highest(terrain, start, p), highest(terrain, p, q0))];
          })
          .sort((a, b) => (a[1] as any) - (b[1] as any));
        if ((sd[1] as any) < here[2] - 300) via = [{ x: sd[0][0], z: sd[0][1], name: 'DESC' }];
      }
    }
    const goal = pre[0]?.[1] ?? IF,
      ceil = type.ceiling * FT,
      dist = hyp(goal[0] - start[0], goal[1] - start[1]),
      high = small ? 2900 : ceil,
      stops: any[] = [start, ...via.map((v) => [v.x, v.z, v.name, v.code && v]), goal],
      lowest = pre.length ? Math.max(alt(19000 * k) + 120, highest(terrain, goal, IF) + 300) : alt(19000 * k) - 60;
    {
      const out = clearIn(terrain, stops[stops.length - 2], goal, pre[1]?.[1] ?? (pre.length ? IF : FAF), lowest, high - 500);
      if (out) stops.splice(stops.length - 1, 0, [out[0], out[1], `${to.icao.slice(2)}ARR`]);
    }
    const named = stops.length - 2,
      bends = stops
        .slice(1)
        .flatMap((q, i) => [
          ...(highest(terrain, stops[i], q) > high - 500 ? around(terrain, stops[i], q, high - 500) : []),
          ...(i < named ? [q] : []),
        ]);
    let top = 0,
      way = dist;
    const chain = [start, ...bends, goal];
    if (via.some((v) => v.code)) {
      way = 0; /* a route the player drew can be much longer than the straight line */
      for (let i = 1; i < chain.length; i++) way += hyp(chain[i][0] - chain[i - 1][0], chain[i][1] - chain[i - 1][1]);
    }
    for (let i = 0; i < chain.length - 1; i++) top = Math.max(top, highest(terrain, chain[i], chain[i + 1]));
    this.peak = top;
    this.cruise =
      Math.round(
        clamp(
          Math.max(top + 450, way * (small ? 0.02 : type.turbo ? 0.025 : 0.034)),
          small ? 760 : 1520,
          Math.min(ceil * 0.9, small ? 2900 : 11300),
        ) / 304.8,
      ) * 304.8;
    if (here?.[2]) this.cruise = Math.max(this.cruise, Math.min(here[2], ceil * 0.95));
    this.steep = via.some((v) => v.name === 'DESC') ? 0.068 : 0.05;
    const p = (t) => t.icao.slice(2);
    this.points = [
      ...(D ? [{ name: `${p(from)}${dep.name.replace(/\D/g, '')}D`, x: D[0], z: D[1], alt: null }] : []),
      ...bends.map((q, n) => ({ name: q[2] ?? `WPT${n + 1}`, code: q[3]?.code, own: q[3], auto: !q[2], x: q[0], z: q[1], alt: null })),
      ...pre.map(([n, q]) => ({
        name: `${p(to)}${n}`,
        x: q[0],
        z: q[1],
        alt: Math.max(alt(19000 * k) + 120, highest(terrain, q, IF) + 300),
      })),
      { name: `CI${arr.name}`, x: IF[0], z: IF[1], alt: alt(19000 * k) - 60, kind: 'IF' },
      { name: `FI${arr.name}`, x: FAF[0], z: FAF[1], alt: alt(10500 * k), kind: 'FAF' },
      { name: `RW${arr.name}`, x: RW[0], z: RW[1], alt: arr.elevation, kind: 'RW' },
    ];
    this.origin = D && dep ? [dep.x, dep.z] : start;
    this.length = 0;
    let a = this.origin;
    for (const q of this.points) {
      (q as any).leg = hyp(q.x - a[0], q.z - a[1]);
      this.length += (q as any).leg;
      a = [q.x, q.z];
    }
  }
  get next() {
    return this.points[this.i];
  }
  /** The points chosen by the player that are still ahead. */
  get own(): Waypoint[] {
    return this.points.slice(this.i).flatMap((p) => ((p as any).own ? [(p as any).own] : []));
  }
  /** The legs, by the number of the point they end at, whose mountains are higher than this aircraft can safely cross. */
  walls(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.points.length; i++) {
      const q = this.points[i];
      if (highest(this.terrain, this.prevOf(i), [q.x, q.z], 1200) + 330 > this.cruise) out.push(i);
      if (q.alt != null) break;
    }
    return out;
  }
  prevOf(i: number) {
    return i ? [this.points[i - 1].x, this.points[i - 1].z] : this.origin;
  }
  /** Metres left along the route. */
  left(f: Flight) {
    let d = hyp(this.next.x - f.p[0], this.next.z - f.p[2]);
    for (let i = this.i + 1; i < this.points.length; i++) d += (this.points[i] as any).leg;
    return d;
  }
  direct(i: number, f: Flight) {
    this.i = i;
    this.from3 = 0;
    this.origin = [f.p[0], f.p[2]];
    this.from2 = i;
  }
  course() {
    const n = this.next,
      [ax, az] = this.from2 === this.i ? this.origin : this.prevOf(this.i);
    return n ? Math.atan2(n.x - ax, -(n.z - az)) : 0;
  }
  sequence(f: Flight) {
    const n = this.next;
    if (!n) return;
    const [ax, az] = this.from2 === this.i ? this.origin : this.prevOf(this.i),
      lx = n.x - ax,
      lz = n.z - az,
      l = hyp(lx, lz) || 1,
      rest = ((n.x - f.p[0]) * lx + (n.z - f.p[2]) * lz) / l,
      after = this.points[this.i + 1];
    if (!after) return;
    const turn = Math.abs(angle(Math.atan2(after.x - n.x, -(after.z - n.z)) - Math.atan2(lx, -lz))),
      r = f.gs ** 2 / (9.81 * 0.42),
      lead = clamp(r * Math.tan(Math.min(turn, 2) / 2), 200, 9000);
    if (rest < lead && !f.onGround) {
      this.i++;
      this.from2 = -1;
    }
    const k = (this.next as any).kind;
    if (f.onGround && this.i === 0) this.phase = 'taxi';
    else if (k === 'FAF' || k === 'RW') this.phase = 'approach';
    else if (k === 'IF' && this.left(f) < 32000) this.phase = 'approach';
    else
      this.phase =
        this.down(f) < f.altitude - 60 || (this.topped && this.held < this.cruise - 1)
          ? 'descent'
          : f.altitude < this.cruise - 150 && this.i < 2
            ? 'climb'
            : 'cruise';
  }
  /** True while the ground ahead rises faster than this aircraft climbs. It then circles where it is until it is high enough. */
  blocked(f) {
    if (f.altitude > this.cruise - 200) this.topped = true;
    if (this.phase === 'approach' || f.altitude > this.cruise - 200) return false;
    const T = this.type,
      k = (T.turbo ? 0.044 : T.mil ? 0.12 : T.heli ? 0.07 : T.prop ? 0.042 : 0.068) * (this.circle ? 0.82 : 1),
      low = (this.low = Math.min(this.low, f.altitude - f.agl));
    let a = [f.p[0], f.p[2]],
      d = 0;
    for (let i = this.i; i < this.points.length && d < 90000; i++) {
      const q = this.points[i],
        l = hyp(q.x - a[0], q.z - a[1]),
        n = Math.max(1, Math.ceil(l / 2500));
      for (let j = 1; j <= n; j++) {
        const b = [a[0] + ((q.x - a[0]) * j) / n, a[1] + ((q.z - a[1]) * j) / n],
          c = [a[0] + ((q.x - a[0]) * (j - 1)) / n, a[1] + ((q.z - a[1]) * (j - 1)) / n];
        const h = this.topped ? highest(this.terrain, c, b, 1200) : highest(this.terrain, c, b),
          up = h - low;
        if (up > 150 && h + Math.min(this.topped ? 150 : 420, 60 + up * 0.5) > f.altitude + (d + (l * (j - 1)) / n) * k)
          return true; /* low ground around the airport is no reason to circle */
      }
      d += l;
      a = [q.x, q.z];
    }
    return false;
  }
  steer(f) {
    this.sequence(f);
    if (f.agl > 300) {
      const t = f.time ?? 0;
      if (!(Math.abs(t - (this.seen ?? -9)) < 4)) {
        this.seen = t;
        const was = this.circle;
        this.circle = this.blocked(f);
        if (this.circle && !was) {
          const h = f.heading,
            side = (s: number) =>
              highest(this.terrain, [f.p[0], f.p[2]], [f.p[0] + Math.cos(h) * 9000 * s, f.p[2] + Math.sin(h) * 9000 * s], 2500);
          this.turnTo = side(1) <= side(-1) ? 1 : -1;
        }
      }
      if (this.circle) return f.heading + this.turnTo * 0.7;
    }
    const n = this.next,
      [ax, az] = this.from2 === this.i ? this.origin : this.prevOf(this.i),
      h = Math.atan2(n.x - ax, -(n.z - az)),
      xt = (f.p[0] - ax) * Math.cos(h) + (f.p[2] - az) * Math.sin(h);
    this.xt = xt;
    const w = Math.max(900, f.gs * 16);
    return h - clamp(Math.atan(xt / w) * 1.2, -45 * DEG, 45 * DEG);
  }
  /** Highest altitude from which the rest can still be flown at a 3 degree descent. */
  down(f: Flight) {
    let d = hyp(this.next.x - f.p[0], this.next.z - f.p[2]),
      lim = 1e9;
    for (let i = this.i; i < this.points.length; i++) {
      if (i > this.i) d += (this.points[i] as any).leg;
      if (this.points[i].alt != null) lim = Math.min(lim, this.points[i].alt + Math.max(0, d - 2500) * this.steep);
    }
    return lim;
  }
  /** The approach starts no lower than this, so the way there does not dip below it. */
  floor() {
    let low = 0;
    for (let i = this.i; i < this.points.length; i++)
      if (i === this.i || !(this.points[i] as any).kind) low = Math.max(low, this.points[i].alt ?? 0);
    return low;
  }
  /** Altitude the profile wants now. */
  target(f: Flight) {
    if (this.circle) return this.cruise;
    const low = this.floor();
    const over = this.over(f),
      t = Math.max(Math.min(this.cruise, Math.max(this.down(f), over)), low);
    if (this.phase === 'descent') this.topped = true;
    if (!this.topped || this.from3 !== this.cruise) {
      this.from3 = this.cruise;
      this.held = t;
      return t;
    }
    return (this.held = Math.max(Math.min(t, this.held), Math.min(over, this.cruise), low));
  }
  /** Lowest altitude that still clears the mountains along the way to the approach: the descent waits until they are behind. */
  over(f: Flight) {
    const t = f.time ?? 0;
    if (Math.abs(t - this.overAt) < 3) return this.above;
    this.overAt = t;
    let a = [f.p[0], f.p[2]],
      d = 0,
      m = 0;
    if (['FAF', 'RW'].includes((this.next as any).kind)) return (this.above = 0);
    for (let i = this.i; i < this.points.length && d < 45000; i++) {
      const q = this.points[i];
      const last = !!(q as any).kind,
        l = hyp(q.x - a[0], q.z - a[1]),
        n = Math.max(1, Math.ceil(l / 1500)),
        on = (k: number) => [a[0] + ((q.x - a[0]) * k) / n, a[1] + ((q.z - a[1]) * k) / n];
      for (let j = 0; j < n; j++) {
        if (last && l * (1 - j / n) < 6500) break;
        const h = highest(this.terrain, on(j), on(j + 1), 1200);
        if (h > 150) m = Math.max(m, h + 300);
      }
      if (last) break;
      d += l;
      a = [q.x, q.z];
    }
    return (this.above = m);
  }
}
/** Flies the plan the way a crew would: altitudes, flaps, gear and approach arming. */
export function copilot(sim: Sim, dt: number) {
  const { f, ap, plan, sys } = sim,
    T = f.type,
    c = f.controls;
  if (!plan || !ap.on || f.onGround) return;
  if (plan.circle && !plan.told) {
    plan.told = true;
    sim.hint?.(tr('前面的山比飛機高，先在原地盤旋爬升'), false, 6000);
  }
  const s = f.speeds(),
    kt = f.ias,
    last = T.flapMax.length - 1;
  ap.thr = ap.managed = true;
  if (ap.lat === 'HDG' && plan.active && !ap.loc) ap.lat = 'NAV';
  if (!T.heli && f.agl > 15 && f.v[1] > 0 && plan.phase !== 'approach') {
    if (!T.fixedGear) c.gear = false;
    c.armed = false;
    if (kt > s.clean * 0.86 && c.flaps > 1) c.flaps = 1;
    if (kt > s.clean * 0.98) c.flaps = 0;
  }
  if (!ap.appr) {
    // with a hole in the cabin nobody stays up high: down to air that can be breathed, but never into the hills
    const want = sys.fail.press && !T.small ? Math.max(Math.min(plan.target(f), 2900), plan.above ?? 0) : plan.target(f);
    ap.sel.alt = want;
    const gap = want - f.altitude,
      slope = f.gs * (plan.steep > 0.06 ? 0.062 : 0.045);
    ap.path = !plan.circle && plan.phase !== 'climb' && want < plan.cruise - 1 && gap < 60 && want > plan.floor();
    if (T.turbo && !['approach'].includes(plan.phase))
      sys.pwr = sys.pwr === 'TO' && f.agl < 460 && f.v[1] > 0 ? 'TO' : ap.vert === 'CLB' || gap > 90 ? 'CLB' : 'CRZ';
    if ((plan.steep > 0.06 || (sys.fail.press && !T.small)) && !T.prop && !T.heli && !T.turbo)
      c.spoilers = gap < -250 && c.flaps < 2 && f.agl > 600 ? 0.7 : 0;
    else if (!T.prop && !T.heli && !T.turbo && c.spoilers === 0.7) c.spoilers = 0;
    if (ap.path) {
      ap.vert = 'VS';
      ap.sel.vs = Math.min(0, clamp(gap * 0.05, -11, 9) - slope);
    } else {
      if (Math.abs(gap) > 90 && ap.vert !== 'CLB' && ap.vert !== 'DES') ap.vert = gap > 0 ? 'CLB' : 'DES';
      if (ap.vert === 'DES') ap.vert = 'VS';
      if (ap.vert === 'VS') ap.sel.vs = clamp(gap * 0.05, -11, 9) - (gap < -30 ? slope : 0);
    }
  } else ap.path = false;
  if (plan.phase === 'approach' && f.agl > 90 && !['FLARE', 'ROLL'].includes(ap.vert)) {
    const q = Autopilot.beam(f, plan.arr);
    if (
      (q.along > -900 && q.along < 60000 && Math.abs(q.side) < 6000) ||
      (q.dist < 6000 &&
        ap.vert !== 'GS' &&
        (plan.next as any).kind === 'RW' &&
        !(q.dist > (T.prop || T.heli ? 2000 : 4500) && Math.abs(q.loc) < 2.2 && q.gs < 2))
    )
      return sim.around();
  }
  if (plan.phase === 'approach') {
    ap.ils = plan.arr;
    const b = ap.beam;
    if (['IF', 'FAF', 'RW'].includes((plan.next as any).kind)) {
      if (ap.lat !== 'LOC') ap.loc = true;
      /* a heading left over from an earlier step could run beside the runway for ever: the AI pilot turns it towards the centre line */
      if (ap.lat === 'HDG' && sim.pilot.full) {
        const q = Autopilot.beam(f, plan.arr);
        ap.sel.hdg = plan.arr.h - clamp(Math.atan(q.side / clamp((330 - q.along) * 0.35, 500, 3500)) * 1.5, -40 * DEG, 40 * DEG);
      }
      if (ap.vert !== 'GS' && ap.vert !== 'FLARE' && ap.vert !== 'ROLL') ap.gs = true;
    }
    const d = b ? b.dist : 1e9,
      k = T.prop ? 0.45 : T.turbo ? 0.75 : 1;
    if (T.turbo) sys.pwr = d < 9000 ? 'TO' : 'CRZ';
    if (T.heli) {
      sys.lights.landing = true;
      return;
    }
    if (c.flaps < 1) c.flaps = 1;
    if (kt < T.flapSpeed[2] * KT * 0.95 && d < 21000 * k) c.flaps = Math.max(c.flaps, 2);
    if ((d < 12500 * k && ap.lat === 'LOC') || (f.agl < 420 && d < 21000 * k)) {
      c.gear = true;
      if (kt < T.flapSpeed[Math.min(last, c.flaps + 1)] * KT * 0.96) c.flaps = Math.min(last, c.flaps + 1);
    }
    c.armed = !T.turbo;
    if (!c.auto && !T.small && !T.turbo && !T.light) c.auto = 2;
    sys.lights.landing = true;
  }
}
