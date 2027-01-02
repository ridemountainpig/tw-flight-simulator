// How aircraft and tugs move on the ground: every way is worked out as wheels rolling, so nothing slides sideways, turns on the spot or backs up by itself.
// The nose wheel follows the yellow line and the main wheels trail behind it; when a tug pushes, the main wheels lead and the nose swings.
import { clamp, angle, DEG } from '../core/core';
import { FRAMES } from '../aircraft/airframe-data';
import type { AircraftType, AirportData, RunwayEnd, Stand } from '../core/domain';
const hyp = Math.hypot,
  STEP = 0.5;
type P2 = number[];
export type Pose = { x: number; z: number; h: number; steer: number };
const dirOf = (a: P2, b: P2) => {
  const x = b[0] - a[0],
    z = b[1] - a[1],
    l = hyp(x, z) || 1;
  return [x / l, z / l, l];
};
const on = (f, s: number, t = 0): P2 => [f.x + f.dx * s - f.dz * t, f.z + f.dz * s + f.dx * t];

/** Leaves out repeated points, stubs and the little hooks where a drawn turn line for the other direction was followed. */
function tidy(pts: P2[]) {
  const P: P2[] = [];
  for (const p of pts) if (!P.length || hyp(p[0] - P[P.length - 1][0], p[1] - P[P.length - 1][1]) > 1.5) P.push(p);
  const bend = (a: P2, b: P2, c: P2) => {
    const u = dirOf(a, b),
      v = dirOf(b, c);
    return Math.acos(clamp(u[0] * v[0] + u[1] * v[1], -1, 1));
  };
  for (let n = 0; n < 60; n++) {
    // a short piece between two sharp opposite corners is a hook
    let hit = false;
    for (let i = 1; i < P.length - 2 && !hit; i++) {
      const l = hyp(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
      if (l > 32) continue;
      const a = bend(P[i - 1], P[i], P[i + 1]),
        b = bend(P[i], P[i + 1], P[i + 2]);
      if (Math.max(a, b) < (l < 20 ? 0.9 : 1.75)) continue;
      const A = bend(P[i - 1], P[i], P[i + 2]),
        B = bend(P[i - 1], P[i + 1], P[i + 2]);
      if (Math.min(A, B) < Math.max(a, b) - 0.3) {
        P.splice(A < B ? i + 1 : i, 1);
        hit = true;
      }
    }
    if (!hit) break;
  }
  // going out and coming back over the same crossing is left out: it turns there instead, across the corner
  for (let i = 1; i < P.length - 3; i++)
    for (let j = P.length - 2, l; j > i + 2; j--) {
      if (hyp(P[j][0] - P[i][0], P[j][1] - P[i][1]) > 14) continue;
      l = 0;
      for (let k = i; k < j; k++) l += hyp(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]);
      if (l < 80 || l > 1100) continue;
      const c = P[i];
      let a = i,
        b = j;
      while (a > 0 && hyp(P[a][0] - c[0], P[a][1] - c[1]) < 45) a--;
      while (b < P.length - 1 && hyp(P[b][0] - c[0], P[b][1] - c[1]) < 45) b++;
      const u = dirOf(P[a], c),
        v = dirOf(c, P[b]);
      P.splice(
        a + 1,
        b - a - 1,
        [c[0] - u[0] * Math.min(45, u[2] * 0.9), c[1] - u[1] * Math.min(45, u[2] * 0.9)],
        [c[0] + v[0] * Math.min(45, v[2] * 0.9), c[1] + v[1] * Math.min(45, v[2] * 0.9)],
      );
      break;
    }
  return P;
}
/** Where the way doubles back, a real aircraft moves over to one side and swings round in a loop. */
function loops(pts: P2[], r: number) {
  for (let i = 1; i < pts.length - 1; i++) {
    const u = dirOf(pts[i - 1], pts[i]),
      v = dirOf(pts[i], pts[i + 1]);
    if (u[0] * v[0] + u[1] * v[1] > -0.8) continue;
    const p = pts[i],
      n = [-u[1], u[0]],
      q = (a: number, b: number) => [p[0] + u[0] * a + n[0] * b, p[1] + u[1] * a + n[1] * b],
      arc = [];
    for (let k = 0; k <= 8; k++) arc.push(q(-r * 0.6 + Math.sin((k / 8) * Math.PI) * r, Math.cos((k / 8) * Math.PI) * r));
    let a = i - 1,
      b = i + 1;
    const far = r * 4;
    while (a > 0 && hyp(pts[a][0] - p[0], pts[a][1] - p[1]) < far) a--;
    while (b < pts.length - 1 && hyp(pts[b][0] - p[0], pts[b][1] - p[1]) < far) b++;
    const l = hyp(pts[a][0] - p[0], pts[a][1] - p[1]),
      m = hyp(pts[b][0] - p[0], pts[b][1] - p[1]);
    const mid = [...(l > far ? [q(-far, 0)] : []), q(-r * 2, r), ...arc, q(-r * 2, -r), ...(m > far ? [q(-far, 0)] : [])];
    pts = [...pts.slice(0, a + 1), ...mid, ...pts.slice(b)];
    i = a + mid.length;
  }
  return pts;
}
/** A line of points close together with rounded corners. */
export class Line {
  p: P2[] = [];
  s: number[] = [0];
  length: number;
  constructor(pts: P2[], round: number, step = 2) {
    const R: P2[] = [];
    pts.forEach((p, i) => {
      if (!i || i === pts.length - 1) {
        R.push(p);
        return;
      }
      const a = dirOf(p, pts[i - 1]),
        b = dirOf(p, pts[i + 1]),
        r = Math.min(round, a[2] * (i === 1 ? 0.96 : 0.49), b[2] * (i === pts.length - 2 ? 0.96 : 0.49)),
        A = [p[0] + a[0] * r, p[1] + a[1] * r],
        B = [p[0] + b[0] * r, p[1] + b[1] * r],
        n = Math.max(2, Math.ceil(r / 1.5));
      for (let k = 0; k <= n; k++) {
        const t = k / n,
          u = 1 - t;
        R.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]);
      }
    });
    for (const b of R) {
      const a = this.p[this.p.length - 1];
      if (!a) {
        this.p.push(b);
        continue;
      }
      const l = hyp(b[0] - a[0], b[1] - a[1]);
      if (l < 0.05) continue;
      const n = Math.ceil(l / step);
      for (let k = 1; k <= n; k++) {
        this.p.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
        this.s.push(this.s[this.s.length - 1] + l / n);
      }
    }
    this.length = this.s[this.s.length - 1];
  }
  i = 1;
  /** The place at a distance along it; beyond the ends the line goes straight on. */
  at(d: number): P2 {
    const S = this.s;
    let i = clamp(this.i, 1, this.p.length - 1);
    while (i < this.p.length - 1 && S[i] < d) i++;
    while (i > 1 && S[i - 1] > d) i--;
    this.i = i;
    const a = this.p[i - 1],
      b = this.p[i],
      t = (d - S[i - 1]) / (S[i] - S[i - 1] || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
}

/** Middle of the main wheels, seen from the aircraft's origin along its nose. */
export const mainZ = (T: AircraftType) => T.noseZ - T.wheelBase;
/** How far the tail reaches behind the origin. */
export const rear = (T: AircraftType): number => {
  const F = FRAMES[T.id];
  let m = T.tailZ - 3;
  for (const r of F?.tail ?? []) m = Math.min(m, r[2]);
  for (const r of F?.fin ?? []) m = Math.min(m, r[2]);
  return m;
};
/** Body and wings of an aircraft on the ground as three lines. */
export function outline(T: AircraftType, x: number, z: number, h: number): P2[][] {
  const s = Math.sin(h),
    c = -Math.cos(h),
    P = (a: number, t: number) => [x + s * a - c * t, z + c * a + s * t],
    w = T.span / 2 - 0.4,
    r = P(T.span * 0.09, 0),
    k = T.tip?.[2] ?? 0;
  return [
    [P(T.noseTip - 1, 0), P(rear(T) + 1, 0)],
    [r, P(k, w)],
    [r, P(k, -w)],
  ];
}
const cross = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const near = (q: P2, u: P2, v: P2) => {
  const x = v[0] - u[0],
    z = v[1] - u[1],
    t = clamp(((q[0] - u[0]) * x + (q[1] - u[1]) * z) / (x * x + z * z || 1), 0, 1);
  return hyp(q[0] - u[0] - x * t, q[1] - u[1] - z * t);
};
const apart = (a: P2[], b: P2[]) =>
  cross(a[0], a[1], b[0]) * cross(a[0], a[1], b[1]) < 0 && cross(b[0], b[1], a[0]) * cross(b[0], b[1], a[1]) < 0
    ? 0
    : Math.min(near(a[0], b[0], b[1]), near(a[1], b[0], b[1]), near(b[0], a[0], a[1]), near(b[1], a[0], a[1]));
/** Smallest distance between two outlines. */
export const gap = (A: P2[][], B: P2[][]) => {
  let m = Infinity;
  for (const a of A) for (const b of B) m = Math.min(m, apart(a, b));
  return m;
};

/** A way driven by one aircraft, as poses along the distance its nose wheel (or, pushed back, its main wheels) rolls. */
export class Drive {
  T: AircraftType;
  s: number[] = [0];
  x: number[];
  z: number[];
  h: number[];
  steer: number[] = [0];
  v: number[];
  length: number;
  back = false;
  i = 1;
  names: string[] = [];
  hold = Infinity;
  way: P2[];
  exit = 0;
  start = 0;
  off = 0;
  bent = 0;
  worst = 0;
  astray = 0;
  /** from: main wheels and heading at the start. */
  constructor(T: AircraftType, from: Pose) {
    this.T = T;
    this.x = [from.x];
    this.z = [from.z];
    this.h = [from.h];
  }
  private put(d: number, x: number, z: number, h: number, a: number) {
    this.s.push(this.s[this.s.length - 1] + d);
    this.x.push(x);
    this.z.push(z);
    this.h.push(h);
    this.steer.push(a);
    this.worst = Math.max(this.worst, Math.abs(a));
  }
  /** Forwards along a line for the nose wheel. With a stand, the last turn is taken wide, so that the main wheels end up on its centreline too. */
  static taxi(T: AircraftType, from: Pose, pts: P2[], stand?: Stand) {
    if (!stand) return Drive.along(T, from, pts);
    let best: Drive = null;
    const bad = (D: Drive) => Math.abs(D.off) + Math.abs(D.bent) * 12;
    for (const k of [0.95, 0.75, 0.6, 0.48]) {
      const D = Drive.along(T, from, pts, stand, k);
      if (!best || bad(D) < bad(best)) best = D;
      if (bad(best) < 0.35) break;
    }
    return best;
  }
  private static along(T: AircraftType, from: Pose, pts: P2[], stand?: Stand, keen = 1) {
    const D = new Drive(T, from),
      L = T.wheelBase;
    let x = from.x,
      z = from.z,
      h = from.h;
    const n0 = [x + Math.sin(h) * L, z - Math.cos(h) * L];
    const end = stand && on(stand.f, -(T.noseTip + 0.9) + T.noseZ);
    let way = tidy([n0, ...pts]);
    if (end) {
      way = way.filter(
        (p, i) =>
          !i ||
          (p[0] - stand.p[0]) * stand.f.dx + (p[1] - stand.p[1]) * stand.f.dz < -60 ||
          Math.abs((p[1] - stand.p[1]) * stand.f.dx - (p[0] - stand.p[0]) * stand.f.dz) > 3,
      );
      way.push(end);
    }
    way = loops(way, clamp(L * 1.2, 11, 34));
    const line = new Line(way, T.wheelBase > 18 ? 38 : T.wheelBase > 9 ? 27 : 16);
    let d = 0;
    const last = stand ? line.length - T.noseZ + (T.noseTip + 0.9) : 0;
    // where the aircraft starts to steer for its main wheels: before the last corner
    let sw = line.length;
    if (stand) {
      let k = line.p.length - 1;
      const f = stand.f;
      while (
        k > 1 &&
        (line.p[k][0] - line.p[k - 1][0]) * f.dx + (line.p[k][1] - line.p[k - 1][1]) * f.dz > 0.999 * (line.s[k] - line.s[k - 1])
      )
        k--;
      while (
        k > 1 &&
        (line.p[k][0] - line.p[k - 1][0]) * f.dx + (line.p[k][1] - line.p[k - 1][1]) * f.dz > 0.12 * (line.s[k] - line.s[k - 1])
      )
        k--;
      sw = Math.max(0, line.s[k] - L * 0.25);
    }
    let nx = n0[0],
      nz = n0[1],
      turn = 0;
    for (let n = 0; n < 40000 && d < sw - 0.3; n++) {
      let best = Infinity,
        on = d;
      for (let q = d; q < d + 3; q += 0.25) {
        const p = line.at(q),
          c = hyp(p[0] - nx, p[1] - nz);
        if (c < best) {
          best = c;
          on = q;
        }
      }
      d = Math.max(d + 0.02, on);
      const t = line.at(d + 2.5),
        want = clamp(angle(Math.atan2(t[0] - nx, -(t[1] - nz)) - h), -72 * DEG, 72 * DEG);
      turn += clamp(want - turn, -0.14, 0.14);
      nx += Math.sin(h + turn) * STEP;
      nz -= Math.cos(h + turn) * STEP;
      h += Math.asin(clamp((STEP * Math.sin(turn)) / L, -1, 1));
      x = nx - Math.sin(h) * L;
      z = nz + Math.cos(h) * L;
      D.put(STEP, x, z, h, turn);
      D.astray = Math.max(D.astray, Math.min(best, 99));
    }
    if (stand) {
      const f = stand.f,
        stop = -(T.noseTip + 0.9) + mainZ(T),
        Ld = Math.max(5, L * keen);
      let m = Math.max(0, sw - L),
        a = D.steer[D.steer.length - 1];
      for (let n = 0; n < 4000; n++) {
        const left = stop - ((x - f.x) * f.dx + (z - f.z) * f.dz);
        if (left < 0.02 && Math.abs(angle(f.h - h)) < 1.2) break;
        let best = Infinity,
          at = m;
        for (let q = m; q < Math.min(m + 6, last + L); q += 0.5) {
          const p = line.at(q),
            c = hyp(p[0] - x, p[1] - z);
          if (c < best) {
            best = c;
            at = q;
          }
        }
        m = at;
        const t = line.at(m + Ld),
          e = angle(Math.atan2(t[0] - x, -(t[1] - z)) - h),
          want = clamp(Math.atan((2 * L * Math.sin(clamp(e, -1.5, 1.5))) / Ld), -68 * DEG, 68 * DEG);
        a += clamp(want - a, -0.05, 0.05);
        const roll = Math.min(STEP * Math.cos(a), Math.max(0.01, Math.abs(angle(f.h - h)) < 1.2 ? left : 9));
        h += (roll * Math.tan(a)) / L;
        x += Math.sin(h) * roll;
        z -= Math.cos(h) * roll;
        D.put(roll / Math.cos(a), x, z, h, a);
      }
      // the last centimetres are spread over the whole straight
      const o = -(x - f.x) * f.dz + (z - f.z) * f.dx,
        w = angle(f.h - h),
        N = D.s.length,
        all = D.s[N - 1];
      D.off = o;
      D.bent = w;
      for (let k = 0; k < N; k++) {
        const q = clamp(1 - (all - D.s[k]) / 45, 0, 1),
          y = q * q * (3 - 2 * q);
        D.x[k] += f.dz * o * y;
        D.z[k] -= f.dx * o * y;
        D.h[k] += w * y;
      }
    }
    return D.speeds();
  }
  /** Backwards along a line for the main wheels, held by a tug. */
  static push(T: AircraftType, from: Pose, line: Line) {
    const D = new Drive(T, from),
      L = T.wheelBase;
    D.back = true;
    let h = from.h;
    for (let d = 0; d < line.length - 1e-6;) {
      const e = Math.min(STEP, line.length - d);
      d += e;
      const p = line.at(d),
        a = line.at(d - 1),
        b = line.at(d + 1),
        g = Math.atan2(a[0] - b[0], -(a[1] - b[1])),
        w = angle(g - h);
      h += w;
      D.put(e, p[0], p[1], h, -Math.atan((w * L) / e));
    }
    const S = D.steer,
      N = S.length;
    for (let r = 0; r < 3; r++)
      for (let k = 1, was = S[0]; k < N - 1; k++) {
        const v = (was + S[k] * 2 + S[k + 1]) / 4;
        was = S[k];
        S[k] = v;
      }
    D.speeds();
    for (let k = 0; k < N; k++)
      D.v[k] = Math.min(D.v[k], 1.7, 0.15 + Math.sqrt(0.16 * (D.length - D.s[k])), Math.abs(D.steer[k]) > 0.25 ? 1.25 : 9);
    return D;
  }
  /** Fastest speeds: slow in tight turns, and braking in time for them. */
  speeds() {
    this.length = this.s[this.s.length - 1];
    const L = this.T.wheelBase,
      V = (this.v = this.steer.map((a) => {
        const k = Math.abs(Math.sin(a)) / L;
        return Math.min(10, Math.max(1.6, Math.min(Math.sqrt(0.55 / (k + 1e-6)), 0.14 / (k + 1e-6))));
      }));
    this.brake(0.5);
    return this;
  }
  /** Caps the speed from some distance on and brakes for it. */
  slow(from: number, v: number) {
    for (let i = 0; i < this.s.length; i++) if (this.s[i] >= from) this.v[i] = Math.min(this.v[i], v);
    return this.brake(0.5);
  }
  brake(by: number, until = -1) {
    for (let i = this.v.length - 2; i >= 0; i--) {
      const b = this.s[i] < until ? 1.7 : by;
      this.v[i] = Math.min(this.s[i] < until ? 90 : this.v[i], Math.sqrt(this.v[i + 1] ** 2 + 2 * b * (this.s[i + 1] - this.s[i])));
    }
    return this;
  }
  find(d: number) {
    let i = clamp(this.i, 1, this.s.length - 1);
    while (i < this.s.length - 1 && this.s[i] < d) i++;
    while (i > 1 && this.s[i - 1] > d) i--;
    return (this.i = i);
  }
  speed(d: number) {
    return this.v[this.find(clamp(d, 0, this.length))];
  }
  at(d: number): Pose {
    d = clamp(d, 0, this.length);
    const i = this.find(d),
      t = (d - this.s[i - 1]) / (this.s[i] - this.s[i - 1] || 1),
      a = i - 1;
    return {
      x: this.x[a] + (this.x[i] - this.x[a]) * t,
      z: this.z[a] + (this.z[i] - this.z[a]) * t,
      h: this.h[a] + angle(this.h[i] - this.h[a]) * t,
      steer: this.steer[a] + (this.steer[i] - this.steer[a]) * t,
    };
  }
  /** Body and wings when it has come this far. */
  shape(d: number) {
    const q = this.at(d),
      m = mainZ(this.T);
    return outline(this.T, q.x - Math.sin(q.h) * m, q.z + Math.cos(q.h) * m, q.h);
  }
  nose(d: number): P2 {
    const q = this.at(d),
      L = this.T.wheelBase;
    return [q.x + Math.sin(q.h) * L, q.z - Math.cos(q.h) * L];
  }
}

type Cross = { p: P2; a: number; b: number; far: number };
/** Taxiways that the centreline of a stand meets when it is drawn on backwards, nearest first. */
export function behind(d: AirportData, s: Stand): Cross[] {
  if ((s as any).cross) return (s as any).cross;
  const out: Cross[] = [],
    u = [-s.f.dx, -s.f.dz];
  d.nodes.forEach((n, i) => {
    for (const e of n.e) {
      if (e.to < i || e.kind !== 'taxi') continue;
      const o = d.nodes[e.to].p,
        vx = o[0] - n.p[0],
        vz = o[1] - n.p[1],
        det = u[0] * vz - u[1] * vx,
        l = hyp(vx, vz);
      if (Math.abs(det) < 0.45 * l) continue;
      const wx = n.p[0] - s.p[0],
        wz = n.p[1] - s.p[1],
        far = (wx * vz - wz * vx) / det,
        t = (wx * u[1] - wz * u[0]) / det;
      if (t < -0.001 || t > 1.001 || far < 30 || far > 260) continue;
      const p = [s.p[0] + u[0] * far, s.p[1] + u[1] * far];
      if (!out.some((q) => Math.abs(q.far - far) < 1)) out.push({ p, a: i, b: e.to, far });
    }
  });
  return ((s as any).cross = out.sort((a, b) => a.far - b.far));
}
/** The taxiway going on from node b, arriving from point p, as straight as it can for this many metres. */
function onward(d: AirportData, p: P2, b: number, far: number) {
  const out = [d.nodes[b].p as P2];
  let u = dirOf(p, out[0]),
    left = far - u[2],
    was = -1,
    now = b;
  for (let n = 0; n < 40 && left > 0; n++) {
    let best = null,
      m = 0.7;
    for (const e of d.nodes[now].e) {
      if (e.to === was || e.kind === 'stand') continue;
      const v = dirOf(d.nodes[now].p, d.nodes[e.to].p);
      if (v[2] < 0.5) continue;
      const c = u[0] * v[0] + u[1] * v[1];
      if (c > m) {
        m = c;
        best = { e, v };
      }
    }
    if (!best) {
      const q = out[out.length - 1];
      out.push([q[0] + u[0] * left, q[1] + u[1] * left]);
      break;
    }
    was = now;
    now = best.e.to;
    u = best.v;
    left -= u[2];
    out.push(d.nodes[now].p);
  }
  return out;
}

/** How far it can be pushed before any part of it comes too close to a building. Walls that are already near on the stand do not count. */
function clearTo(D: Drive, walls: P2[][]) {
  for (let s = 20; s < D.length + 3; s += 3) {
    const at = Math.min(s, D.length);
    if (gap(D.shape(at), walls) < 4) return at - 3;
  }
  return D.length;
}

export type Plan = { push: Drive; way: P2[]; path: number[]; cost: number; names: string[] };
/** Every sensible way to be pushed off a stand and face the taxi route: straight back, then the tail swings along the taxiway, away from where the aircraft is going. */
export function* pushes(d: AirportData, s: Stand, T: AircraftType, end: RunwayEnd): Generator<any, Plan[]> {
  const L = T.wheelBase,
    m = -(T.noseTip + 0.9) + mainZ(T),
    M = on(s.f, m),
    from: Pose = { x: M[0], z: M[1], h: s.f.h, steer: 0 },
    to = d.start(end),
    out: Plan[] = [],
    want = clamp(L * 1.45, 16, 46),
    walls = (d.solid ?? [])
      .filter((t) => t.some((p) => hyp(p[0] - s.p[0], p[1] - s.p[1]) < 250))
      .flatMap((t) => t.map((p, i) => [p, t[(i + 1) % t.length]]));
  let X = behind(d, s)
    .slice(0, 5)
    .map((q) => ({ ...q, via: null as P2 }));
  if (!X.length && s.join !== undefined) {
    const n = d.nodes[s.join],
      e = n.e.filter((k) => k.kind === 'taxi').slice(0, 1);
    for (const k of e) X.push({ p: n.p, a: s.join, b: k.to, far: 34 + (s.gap ?? 0), via: on(s.f, Math.min(-34, m - 14)) });
  }
  for (const q of X) {
    if (out.length > 1 && q.far > out[0].push.length + 60) break;
    for (const [ahead, tail] of [
      [q.a, q.b],
      [q.b, q.a],
    ]) {
      const u = dirOf(q.p, d.nodes[ahead].p);
      let g = u;
      if (u[2] < 1) {
        const v = dirOf(d.nodes[tail].p, q.p);
        if (v[2] < 1) continue;
        g = v;
      }
      const path = d.route(ahead, to, [g[0], g[1]]);
      yield;
      if (!path || path.length < 2) continue;
      const back = onward(d, q.p, tail, want + L + 30),
        lead = q.via ? 99 : q.far + m,
        r = Math.min(want, lead * 0.96);
      if (r < L * 0.8) continue;
      let push: Drive = null,
        cut: Line = null;
      // points of the taxiway inside the turn make it tighter: they are left out when it gets too sharp for the nose wheel
      for (const line of [back, back.filter((p, i) => i === back.length - 1 || hyp(p[0] - q.p[0], p[1] - q.p[1]) > want)]) {
        const full = new Line(tidy([M, ...(q.via ? [q.via] : []), q.p, ...line]), r),
          stop = lead + r * 0.62 + 7;
        cut = new Line([M], 1);
        cut.p = [];
        cut.s = [];
        for (let i = 0; i < full.p.length && full.s[i] <= Math.min(full.length, stop + (q.via ? 20 : 0)); i++) {
          cut.p.push(full.p[i]);
          cut.s.push(full.s[i]);
        }
        cut.length = cut.s[cut.s.length - 1];
        if (cut.p.length < 6) continue;
        push = Drive.push(T, from, cut);
        if (push.worst <= 68 * DEG) break;
      }
      if (!push || push.worst > 68 * DEG) continue;
      const room = clearTo(push, walls);
      if (room < push.length) {
        // the tail would reach a building: the tug stops earlier, as long as most of the turn is done
        const n = cut.s.findIndex((v) => v > room);
        if (n < 6) continue;
        cut.p.length = cut.s.length = n;
        cut.length = cut.s[n - 1];
        push = Drive.push(T, from, cut);
        if (Math.abs(angle(Math.atan2(g[0], -g[1]) - push.at(push.length).h)) > 60 * DEG) continue;
      }
      const e = push.at(push.length),
        N = push.nose(push.length),
        h = [Math.sin(e.h), -Math.cos(e.h)],
        line = path.map((i: number) => d.nodes[i].p as P2),
        way = [q.p, ...line].filter((p, i) => i > 6 || (p[0] - N[0]) * h[0] + (p[1] - N[1]) * h[1] > 4);
      // a way that begins behind the aircraft cannot be taken from here
      if (way.length < 2 || (way[0][0] - N[0]) * h[0] + (way[0][1] - N[1]) * h[1] < 0) continue;
      out.push({ push, way, path, cost: (path as any).cost + q.far * 4, names: d.names(path) });
    }
  }
  return out.sort((a, b) => a.cost - b.cost);
}
/** Adds the turn on to the runway. A short run back to its very end is left out; a long one ends in a loop. */
export function lineUp(d: AirportData, way: P2[], end: RunwayEnd, T: AircraftType) {
  const f = end.f,
    S = (p: P2) => (p[0] - f.x) * f.dx + (p[1] - f.z) * f.dz,
    t = (p: P2) => Math.abs(-(p[0] - f.x) * f.dz + (p[1] - f.z) * f.dx);
  let i = way.length;
  while (i > 1 && t(way[i - 1]) < end.w * 0.55 && S(way[i - 1]) > -40) i--;
  const enter = Math.max(0, S(way[Math.min(i, way.length - 1)])),
    run = Math.max(60, T.wheelBase * 4.6),
    out = way.slice(0, i);
  if (enter < 230 || enter < end.len * 0.09) out.push(on(f, enter), on(f, enter + run));
  else out.push(on(f, enter), on(f, 45), on(f, 45 + T.wheelBase * 5 + run));
  return out;
}
/** The way from the runway to a stand, and what it costs. */
export function wayIn(d: AirportData, from: number, dir: P2, s: Stand): { way: P2[]; cost: number } | null {
  const q = behind(d, s).find((k) => k.far > 48);
  let best = null;
  if (q)
    for (const [a, b] of [
      [q.a, q.b],
      [q.b, q.a],
    ]) {
      const r: any = a === from ? [from] : d.route(from, a, dir as any);
      if (!r || (r.includes(b) && r.indexOf(b) === r.length - 2)) continue;
      const cost = (r.cost ?? 0) + hyp(d.nodes[a].p[0] - q.p[0], d.nodes[a].p[1] - q.p[1]);
      if (!best || cost < best.cost) best = { cost, way: [...r.map((i: number) => d.nodes[i].p), q.p] };
    }
  if (best) return best;
  const r: any = d.route(from, s.node, dir as any);
  return r ? { cost: r.cost ?? 0, way: r.map((i: number) => d.nodes[i].p) } : null;
}
