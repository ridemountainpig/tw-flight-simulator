// Passenger cabin for the view from a window seat: walls, windows, seats, lockers, seat screens and the shade.
// Same frame as the flight deck: x left, y up, z forward, metres, origin at the passenger's eye in a left window seat.
import { THREE, V, DEG, Shape, OVER, canvas, texture, once } from '../core/core';
import { Cockpit } from '../cockpit/cockpit';
import { round } from '../cockpit/cabin';
import { tablet } from '../cockpit/tablet';
import { chart } from '../cockpit/instruments-map';
import { pad, bank, head, curtain, LEAN, BACK, SCREEN, type SeatStyle } from './seats';
import type { Sim } from '../main';
import { SANS, tr } from '../core/lang';

type Look = Partial<SeatStyle> & {
  w: number;
  h: number;
  gap: number;
  r: number;
  cy: number;
  rows: number[];
  wall: string;
  [k: string]: any;
};
/** Sizes by type: window half width and height, spacing, half width inside, centre height below the eye, seats from the window to the aisle.
 *  Airliners: roof is the shape of the ceiling and lockers, front how far the lockers reach in from the wall, top the height of the ceiling, rail the colour under the lockers, wood the partitions, glow the evening colour of the lamps. */
const PLAN: Record<string, Look> = {
  A320: {
    w: 0.115,
    h: 0.165,
    gap: 0.533,
    r: 1.84,
    cy: -0.62,
    rows: [3, 3],
    wall: '#d3d1cb',
    roof: 'panel',
    front: 1.06,
    top: 1.06,
    rail: '#b3b3b2',
    bin: '#d5d1c6',
    cloth: ['#435672', '#3d4f69'],
    kind: 13,
    head: '#c9ccca',
    back: '#626a73',
    tray: '#8b9196',
    arm: '#25292d',
    card: '#b8452f',
    tv: true,
    cover: true,
    wood: '#8d8a84',
    drape: '#5d6470',
    glow: [0.42, 0.55, 1.0],
  },
  ATR72: {
    w: 0.125,
    h: 0.18,
    gap: 0.762,
    r: 1.29,
    cy: -0.42,
    rows: [2, 2],
    wall: '#d2d1cd',
    roof: 'low',
    front: 0.8,
    top: 0.82,
    rail: '#bcbdbd',
    bin: '#cfcfcb',
    cloth: ['#33415c'],
    kind: 4,
    head: '#2b3a5c',
    back: '#6d747b',
    tray: '#7d8388',
    arm: '#1f2326',
    card: '#5f8f7c',
    tv: false,
    wood: '#a9a8a3',
    drape: '#38465f',
    glow: [1.0, 0.86, 0.68],
  },
  B350: {
    w: 0.18,
    h: 0.18,
    gap: 0.493,
    r: 0.86,
    cy: -0.38,
    rows: [1, 1],
    cloth: ['#1d1c1d'],
    stitch: '#b0713d',
    side: '#3a3836',
    wall: '#cfc6b6',
    club: true,
    oval: 1,
    wood: '#3a3531',
    carpet: '#3a322c',
    last: 4,
    roof: 0.45,
    table: 0.4,
    seat: 0.46,
    step: 2.0,
    screen: 0.3,
    glow: [1.0, 0.8, 0.56],
  },
  CJ4: {
    w: 0.125,
    h: 0.165,
    gap: 0.53,
    r: 0.87,
    cy: -0.39,
    rows: [1, 1],
    cloth: ['#b0a694'],
    stitch: '#8b8171',
    side: '#a89d8a',
    wall: '#cbc2b3',
    club: true,
    oval: 0.7,
    wood: '#3b1c12',
    carpet: '#776b5f',
    last: 5,
    roof: 0.44,
    table: 0.4,
    seat: 0.46,
    step: 2.2,
    screen: 0.3,
    glow: [1.0, 0.76, 0.46],
  },
  G650: {
    w: 0.33,
    h: 0.24,
    gap: 1.22,
    r: 1.27,
    cy: -0.42,
    rows: [1, 1],
    cloth: ['#c0b39b'],
    stitch: '#8f7c5f',
    side: '#b3a78f',
    wall: '#d6cfc1',
    club: true,
    oval: 0.92,
    wood: '#43261a',
    carpet: '#847868',
    last: 3,
    glow: [1.0, 0.8, 0.56],
  },
  B737: {
    w: 0.112,
    h: 0.165,
    gap: 0.508,
    r: 1.76,
    cy: -0.6,
    rows: [3, 3],
    wall: '#d2d2d0',
    roof: 'arch',
    front: 1.02,
    top: 1.16,
    rail: '#c0c2c3',
    bin: '#d6d6d3',
    cloth: ['#3c4254', '#434a5e'],
    kind: 4,
    head: '#3b4050',
    back: '#5a616a',
    tray: '#6e747a',
    arm: '#1c1f22',
    card: '#c79a3b',
    tv: true,
    wood: '#6b6f76',
    drape: '#39415c',
    glow: [0.22, 0.45, 1.0],
  },
  A350: {
    w: 0.13,
    h: 0.19,
    gap: 0.6,
    r: 2.8,
    cy: -0.5,
    rows: [3, 3, 3],
    wall: '#d6d3cd',
    roof: 'arch',
    front: 1.1,
    top: 1.26,
    rail: '#c4c2be',
    bin: '#d9d6d0',
    cloth: ['#574e68', '#574e68', '#6e5150'],
    kind: 13,
    head: '#a79c93',
    back: '#66626a',
    tray: '#8d8a8a',
    arm: '#29272b',
    card: '#c9688a',
    tv: true,
    wood: '#806350',
    grain: true,
    drape: '#504a5c',
    glow: [0.62, 0.4, 1.0],
  },
  B787: {
    w: 0.14,
    h: 0.235,
    gap: 0.6,
    r: 2.74,
    cy: -0.5,
    rows: [3, 3, 3],
    wall: '#d5d5d1',
    roof: 'arch',
    front: 1.1,
    top: 1.32,
    rail: '#c3c4c1',
    bin: '#d8d8d5',
    cloth: ['#56695f', '#5f6e61'],
    kind: 13,
    head: '#9a9a8b',
    back: '#727a77',
    tray: '#8f9592',
    arm: '#2a2e2c',
    card: '#2f7d5b',
    tv: true,
    wood: '#7f8a84',
    drape: '#3f5148',
    dim: true,
    glow: [0.3, 0.5, 1.0],
  },
  B777: {
    w: 0.128,
    h: 0.185,
    gap: 0.55,
    r: 2.93,
    cy: -0.5,
    rows: [3, 4, 3],
    wall: '#d5d3cc',
    roof: 'arch',
    front: 1.1,
    top: 1.3,
    rail: '#c4c3be',
    bin: '#d6d4ce',
    cloth: ['#3b5f82', '#42678a'],
    kind: 13,
    head: '#b9bfc2',
    back: '#a7acb1',
    tray: '#bfc3c6',
    arm: '#4a5157',
    card: '#d0a03f',
    tv: true,
    cover: true,
    wood: '#90887c',
    drape: '#4a5a72',
    glow: [1.0, 0.62, 0.36],
  },
  A380: {
    w: 0.135,
    h: 0.19,
    gap: 0.6,
    r: 2.62,
    cy: -1.2,
    rows: [2, 4, 2],
    wall: '#d6d1c7',
    roof: 'arch',
    front: 0.86,
    top: 1.12,
    rail: '#c6c1b7',
    bin: '#d8d3c8',
    cloth: ['#5a363d', '#523138'],
    kind: 13,
    head: '#c3b9a8',
    back: '#bcb4a5',
    tray: '#a89f90',
    arm: '#3b3430',
    card: '#b8923f',
    tv: true,
    cover: true,
    wood: '#8a6a4c',
    grain: true,
    drape: '#4b2630',
    glow: [1.0, 0.45, 0.66],
  },
};
const WALL = 0.4,
  PITCH = 0.84,
  WIN = 0.27; // window beside the seat, ahead of the eye
const SIDE = 0.1,
  STEP = 0.46,
  OWN = -0.2,
  NUMBER = 24; // the window seat: its centre and foot; width of a seat; the number of the viewer's row

/** The passenger cabin around the window seat. */
export class Salon extends Cockpit {
  p: any;
  /** Height of the floor, of the seam between the side lining and the rail above it, and how far the lining leans in there. */ floorY: number;
  seam: number;
  lean: number;
  shade: any;
  shown: number;
  flood: number;
  cx: number;
  lamp: {
    cv: HTMLCanvasElement;
    g: CanvasRenderingContext2D;
    tex: THREE.Texture;
    draw: any;
    rate: number;
    m: THREE.Matrix4;
    inv: THREE.Matrix4;
    w: number;
    h: number;
    k: number;
    mesh: any;
    off: boolean;
  };
  mid: number;
  z0: any;
  z1: any;
  tags: [string, THREE.Matrix4, number, number][];
  heads: Shape;
  build() {
    const P = (this.p = PLAN[this.type.base ?? this.type.id]),
      B = this.body;
    this.eye = P.club ? V(-0.06, 0.02, -0.06) : V(0.03, 0.03, 0.02);
    this.shade = 0;
    this.shown = 0;
    this.flood = 0.55;
    this.tags = [];
    this.solid = [];
    // The wall is part of a circle that passes through WALL at eye height.
    this.cx = WALL - Math.sqrt(P.r ** 2 - P.cy ** 2);
    const half = WALL - this.cx,
      u = this.u as any,
      slim = P.club && half < 1;
    this.floorY = slim ? -1.08 : -1.17;
    this.seam = slim ? 0.2 : 0.38;
    this.lean = Math.max(0, WALL - this.X(this.seam) - 0.085);
    // Lamps: x from the centre line and height of the strip that washes the wall, then of the strip that lights the ceiling
    const lamps = P.club
      ? [half - 0.24 - this.lean, this.seam + 0.115, half - (slim ? 0.33 : 0.49) - this.lean, this.seam + 0.125]
      : [
          half - 0.2 - this.lean,
          0.5,
          P.rows.length > 2 ? half - P.front - 0.22 : half - P.front - 0.06,
          P.roof === 'low' ? 0.74 : P.top - 0.14,
        ];
    u.uHome = { value: new THREE.Vector4(1, this.cx, 0, half) };
    u.uLamps = { value: new THREE.Vector4(...lamps) };
    u.uWash = { value: V() };
    u.uCove = { value: V() };
    u.uRoom = { value: V() };
    u.uRows = { value: new THREE.Vector2(P.club ? (P.step ?? 2.35) : PITCH, 0) };
    const x0 = this.cx - P.r - 0.1;
    this.grid = [
      [x0, -1.25, -1.35],
      [Math.ceil((WALL + 0.2 - x0) / 0.044), 62, 108],
    ];
    u.uVoxLow = { value: V(...this.grid[0]) };
    u.uVoxSize = { value: V(...this.grid[1]).multiplyScalar(0.044) };
    for (const s of [1, -1]) this.side(B, s);
    if (P.club) this.lounge(B);
    else {
      this.ceiling(B);
      this.floor(B);
      this.ends(B);
      this.rows(B);
    }
    this.lamp = P.club
      ? this.screen(
          0.02 - this.lean,
          this.seam + 0.117,
          0.3,
          90,
          0.15,
          0.06,
          256,
          (g: CanvasRenderingContext2D, s: Sim, w: number, h: number) => this.sign(g, s, w, h),
          { rate: 4, bezel: '#a9a69e' },
        )
      : this.screen(
          SIDE - (STEP * (P.rows[0] - 1)) / 2,
          this.rail - 0.0075,
          OWN + 0.715,
          90,
          0.17,
          0.062,
          256,
          (g: CanvasRenderingContext2D, s: Sim, w: number, h: number) => this.sign(g, s, w, h),
          { rate: 4, flat: true },
        );
    (this.lamp as any).always = true;
    this.blind();
    this.print();
  }
  /** Height of the underside of the lockers. */
  get rail() {
    return this.p.roof === 'low' ? 0.47 : 0.545;
  }
  /** Lamps of the cabin: bright by day and at the gate, turned down and coloured for a flight at night. */
  light(near, exposure, day, sunlit, r) {
    const S = this.sim,
      u = this.u as any,
      P = this.p,
      night = S.terrain.u.uNight.value,
      on = S.sys.dc ? 1 : 0,
      f = S.f,
      quiet = night * (f.onGround && f.gs < 12 ? 0.25 : 1),
      tint = P.glow.map((c: number) => 1 + (c - 1) * quiet),
      k = on / exposure,
      level = (1 - 0.62 * quiet) * k;
    u.uWash.value.set(...[1, 0.965, 0.9].map((c, i) => c * (1 + (tint[i] - 1) * 0.8) * level));
    u.uCove.value.set(...[1, 0.97, 0.91].map((c, i) => c * tint[i] * level * (1 + quiet * 0.5)));
    u.uRoom.value.set(0.012, 0.014, 0.018).multiplyScalar(1 / exposure);
    u.uHome.value.z = P.dim ? this.shown : 0;
    super.light(near, exposure, day, sunlit, r);
  }
  X(y: number, s = 1, out = 0) {
    const P = this.p,
      x = Math.sqrt(Math.max(0, (P.r + out) ** 2 - (y - P.cy) ** 2));
    return this.cx + s * x;
  }
  /** One side wall with real window openings. */
  side(B: Shape, s: number) {
    const P = this.p,
      first = P.club ? (s > 0 ? -4 : -6) : -5,
      last = P.last ?? (P.rows.length > 2 ? 12 : P.gap > 0.7 ? 9 : 13),
      low = -0.44,
      high = this.seam,
      R = 64,
      turn = Math.atan2(high + 0.05, P.gap / 2),
      dip = Math.atan2(-0.05 - low, P.gap / 2),
      A = [
        ...Array.from({ length: R }, (_, i) => (i / R) * Math.PI * 2),
        turn,
        Math.PI - turn,
        Math.PI + dip,
        Math.PI * 2 - dip,
        Math.PI * 2,
      ].sort((a, b) => a - b),
      N = A.length - 1,
      hoop = (w: number, h: number, i: number, e = P.oval ?? 0.55) => {
        const a = A[i],
          c = Math.cos(a),
          q = Math.sin(a);
        return [Math.sign(c) * Math.abs(c) ** e * w, Math.sign(q) * Math.abs(q) ** e * h];
      };
    const at = (z: number, y: number, out = 0) => [this.X(y, s, out), y, z],
      normal = (y: number) => {
        const x = this.X(y, s) - this.cx,
          q = y - P.cy,
          l = Math.hypot(x, q);
        return [-x / l, -q / l, 0];
      };
    const tri = (...v) => {
        for (const [p, n] of v) B.v(...(p as [any, any, any]), ...(n as [any, any, any]), p[2], p[1]);
      },
      strip = (A: number[][][], C: number[][][]) => {
        for (let i = 0; i < A.length - 1; i++) {
          tri(A[i], A[i + 1], C[i + 1]);
          tri(A[i], C[i + 1], C[i]);
        }
      },
      mid = -0.05;
    this.mid = mid;
    const seal = P.club ? '#26292b' : '#77797a';
    for (let k = first; k <= last; k++) {
      const z = WIN + k * P.gap,
        a = [],
        b = [],
        c = [],
        d = [],
        e = [],
        hw = P.gap / 2;
      for (let i = 0; i <= N; i++) {
        const t = A[i],
          C = Math.cos(t),
          Q = Math.sin(t),
          m = Math.min(hw / Math.max(1e-6, Math.abs(C)), (Q > 0 ? high - mid : mid - low) / Math.max(1e-6, Math.abs(Q))),
          y0 = mid + Q * m,
          o1 = hoop(P.w + 0.05, P.h + 0.055, i),
          o2 = hoop(P.w + 0.03, P.h + 0.034, i),
          o3 = hoop(P.w, P.h, i),
          o4 = hoop(P.w - 0.004, P.h - 0.004, i);
        const y1 = mid + o1[1],
          y2 = mid + o2[1],
          y3 = mid + o3[1],
          y4 = mid + o4[1],
          n0 = normal(y1),
          lean = [-C * 0.8, -Q * 0.8],
          g = (k0: number) => {
            const q = [n0[0] * k0, n0[1] * k0 + lean[1] * (1 - k0) * s * s, lean[0] * (1 - k0)],
              l = Math.hypot(...q);
            return q.map((v) => v / l);
          };
        a.push([at(z + C * m, y0), normal(y0)]);
        b.push([at(z + o1[0], y1), n0]);
        c.push([at(z + o2[0], y2, 0.012), g(0.6)]);
        d.push([at(z + o3[0], y3, 0.07), g(0.2)]);
        e.push([at(z + o4[0], y4, 0.076), g(0.1)]);
      }
      B.look(P.wall, 7);
      strip(a, b);
      strip(b, c);
      if (!P.club) {
        const g0 = c.map(([p, n]) => [[p[0] + s * 0.001, p[1], p[2]], n]),
          g1 = A.map((_, i) => {
            const o = hoop(P.w + 0.0268, P.h + 0.0305, i),
              y = mid + o[1];
            return [at(z + o[0], y, 0.0135), c[i][1]];
          });
        B.look('#77756f', 7);
        strip(g0, g1);
        B.look(P.wall, 7);
        strip(g1, d);
      } else strip(c, d);
      {
        // a dark liner just behind the groove, or the lights outside shine through its joints when it is seen at a slant
        const back = (q: number[][][]) => q.map(([p, n]) => [[p[0] + s * 0.004, p[1], p[2]], n]);
        B.look('#2b2b2a', 7);
        strip(back(b), back(c));
        strip(back(c), back(d));
      }
      B.look(seal, 0);
      strip(d, e);
      if (!P.club && !P.dim && k !== 0) {
        const q = [0, 0, 0.06, 0, 0.42, 0, 0, 1, 0, 0.1, 0, 0, 0.7][(k * 5 + (s > 0 ? 3 : 8) + 26) % 13],
          y1 = mid + P.h,
          y2 = y1 - 0.03 - q * (P.h * 2 - 0.03),
          w = P.w + 0.004;
        B.look('#c9c6be', 7).quad(at(z - w, y2, 0.05), at(z + w, y2, 0.05), at(z + w, y1, 0.05), at(z - w, y1, 0.05));
        round(B.look('#b3b0a8', 7), 0.01, 0.014, 0.085, ...(at(z, y2 + 0.006, 0.045) as [number, number, number]), 0.004, 1);
      }
      if (!P.club) B.look('#5d6266', 0).tube(at(z, mid - P.h + 0.034, 0.0655), at(z, mid - P.h + 0.034, 0.064), 0.0021, 0.0021, 10);
      if (P.dim) {
        round(B.look('#b9bab6', 0), 0.008, 0.05, 0.075, ...(at(z, mid - P.h - 0.115, 0.002) as [number, number, number]), 0.003, 1);
        round(B.look('#e4e6e4', 0), 0.008, 0.03, 0.03, ...(at(z, mid - P.h - 0.105, -0.002) as [number, number, number]), 0.003, 1);
      }
      const y0 = low + 0.004;
      for (const [p, q, col] of [
        [y0, -0.72, P.wall],
        [-0.72, this.floorY + 0.12, P.club ? P.side : '#a5a49f'],
        [this.floorY + 0.12, this.floorY - 0.05, P.club ? P.carpet : '#5d6165'],
      ]) {
        B.look(col, 7);
        const n = 5;
        for (let j = 0; j < n; j++) {
          const u = p + ((q - p) * j) / n,
            v = p + ((q - p) * (j + 1)) / n;
          strip(
            [
              [at(z - hw, u), normal(u)],
              [at(z + hw, u), normal(u)],
            ],
            [
              [at(z - hw, v), normal(v)],
              [at(z + hw, v), normal(v)],
            ],
          );
        }
      }
      B.look('#a9a8a2', 0);
      if (k % 2 === 0)
        for (let j = 0; j < 8; j++) {
          const y = this.floorY + 0.13 + j * 0.012;
          B.tube(at(z - 0.18, y, -0.003), at(z + 0.18, y, -0.003), 0.0022, 0.0022, 5, false);
        }
      if (k % 2 && !P.club) {
        B.look('#8e8d89', 0);
        let q = null;
        for (let j = 0; j <= 12; j++) {
          const p = at(z + hw, this.floorY + 0.1 + (j / 12) * (high - this.floorY - 0.1), -0.001);
          if (q) B.tube(q, p, 0.0022, 0.0022, 5, false);
          q = p;
        }
      }
    }
    const z0 = WIN + (first - 0.5) * P.gap,
      z1 = WIN + (last + 0.5) * P.gap;
    if (s > 0) {
      this.z0 = z0;
      this.z1 = z1;
    } else {
      this.z0 = Math.max(this.z0, z0);
      this.z1 = Math.min(this.z1, z1);
    }
    // Panes: outer glass, then the scratched inner one
    const G = new Shape().look('#ffffff', 6);
    for (let k = first; k <= last; k++) {
      const z = WIN + k * P.gap,
        y = [mid - P.h - 0.006, mid + P.h + 0.006],
        w = P.w + 0.006;
      G.quad(at(z - w, y[0], 0.08), at(z + w, y[0], 0.08), at(z + w, y[1], 0.08), at(z - w, y[1], 0.08), [
        k,
        0,
        k + w * 2,
        0,
        k + w * 2,
        P.h * 2,
        k,
        P.h * 2,
      ]);
    }
    this.glassed(G);
  }
  /** Sweeps an outline of [x, y] along the cabin with a smooth surface. */
  loft(
    B: Shape,
    pts: number[][],
    look: string,
    kind = 7,
    { curve = false, z0 = this.z0, z1 = this.z1 }: { curve?: boolean; z0?: number; z1?: number } = {},
  ) {
    if (curve)
      pts = new THREE.CatmullRomCurve3(
        pts.map(([x, y]) => V(x, y, 0)),
        false,
        'centripetal',
      )
        .getPoints((pts.length - 1) * 5)
        .map((p) => [p.x, p.y]);
    const n = pts.length,
      N = pts.map((_, i) => {
        const a = pts[Math.max(0, i - 1)],
          b = pts[Math.min(n - 1, i + 1)],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0];
      }),
      m = Math.max(1, Math.round((z1 - z0) / 2));
    B.look(look, kind);
    let along = 0;
    for (let i = 0; i < n - 1; i++) {
      const a = pts[i],
        b = pts[i + 1],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let j = 0; j < m; j++) {
        const u = z0 + ((z1 - z0) * j) / m,
          v = z0 + ((z1 - z0) * (j + 1)) / m,
          f = [
            [a, N[i], u, along],
            [b, N[i + 1], u, along + l],
            [b, N[i + 1], v, along + l],
            [a, N[i], v, along],
          ];
        for (const k of [0, 1, 2, 0, 2, 3]) {
          const [p, q, z, t] = f[k] as [number[], number[], number, number];
          B.v(p[0], p[1], z, q[0], q[1], q[2], z, t);
        }
      }
      along += l;
    }
  }
  /** Thin joint that follows an outline across the cabin at one station. */
  joint(B: Shape, pts: number[][], z: number, colour = '#4e4f4e', r = 0.0021) {
    const q = new THREE.CatmullRomCurve3(
      pts.map(([x, y]) => V(x, y, z)),
      false,
      'centripetal',
    ).getPoints((pts.length - 1) * 5);
    for (const [c, w, o] of [
      [colour, r, 0],
      ['#8d8d8a', r * 0.6, r * 1.5],
    ] as [string, number, number][]) {
      B.look(c, 0);
      for (let i = 1; i < q.length; i++) B.tube([q[i - 1].x, q[i - 1].y, z + o], [q[i].x, q[i].y, z + o], w, w, 5, false);
    }
  }
  /** Lockers over the seats, the rail with lamps and air under them, the ceiling and its light strips. */
  ceiling(B: Shape) {
    const P = this.p,
      R = this.rail,
      D = P.front,
      H = P.top,
      low = P.roof === 'low',
      wide = P.rows.length > 2,
      cx = this.cx,
      door = low ? 1.52 : wide ? 1.2 : 1.07,
      len = this.z1 - this.z0,
      h0 = R + 0.02,
      hb = low ? H - 0.06 : H - 0.17; // hb: top edge of the locker doors
    const face = (x: (d: number) => number): number[][] =>
      P.roof === 'panel'
        ? [
            [D - 0.14, R - 0.006],
            [D - 0.035, R + 0.004],
            [D + 0.005, R + 0.05],
            [D + 0.02, R + 0.13],
            [D + 0.008, R + 0.23],
            [D - 0.045, hb - 0.03],
            [D - 0.1, hb],
          ].map(([d, y]) => [x(d), y])
        : low
          ? [
              [D - 0.14, R],
              [D - 0.05, R + 0.006],
              [D - 0.012, R + 0.04],
              [D - 0.02, R + 0.13],
              [D - 0.075, R + 0.22],
              [D - 0.16, hb],
            ].map(([d, y]) => [x(d), y])
          : [
              [D - 0.14, R - 0.006],
              [D - 0.05, R + 0.008],
              [D + 0.01, R + 0.06],
              [D + 0.028, R + 0.15],
              [D + 0.0, R + 0.27],
              [D - 0.07, hb - 0.06],
              [D - 0.16, hb],
            ].map(([d, y]) => [x(d), y]);
    const doors = (x: (d: number) => number, s: number) => {
      const F = face(x);
      this.loft(B, F, P.bin, 7, { curve: true });
      for (let z = this.z0 + 0.35; z < this.z1; z += door) {
        this.joint(
          B,
          F.map(([a, b]) => [a - s * 0.0005, b]),
          z,
        );
        const c = z + door / 2,
          m = P.roof === 'panel' ? [D + 0.004, R + 0.045] : [D + (low ? -0.012 : 0.008), R + 0.05];
        if (c < this.z1 - 0.1) {
          round(B.look('#6b6e70', 0), 0.012, 0.036, 0.13, x(m[0] - 0.002), m[1] - 0.018, c, 0.005, 2);
          round(B.look('#a4a8aa', 1), 0.01, 0.018, 0.105, x(m[0] + 0.004), m[1] - 0.014, c, 0.004, 1);
        }
      }
      // seat numbers along the lower edge
      for (let k = -3; OWN + k * PITCH < this.z1 - 0.9; k++) {
        const z = OWN + k * PITCH + 0.42;
        if (z < this.z0 + 0.2) continue;
        const m = new THREE.Matrix4().makeBasis(V(0, 0, s), V(0, 0.98, 0).normalize(), V(-s, 0, 0));
        m.setPosition(x(D + (P.roof === 'panel' ? 0.012 : low ? -0.008 : 0.02)) - s * 0.001, R + 0.088, z);
        this.tags.push([`${NUMBER - k}`, m, 0.062, 0.031]);
      }
    };
    for (const s of [1, -1]) {
      const x = (d: number) => (s > 0 ? WALL - d : 2 * cx - WALL + d),
        q = this.lean,
        top = this.X(this.seam, s);
      // From the lining to the rail: the wall lamp behind its lens
      this.loft(
        B,
        [
          [top, this.seam],
          [x(q + 0.105), R - 0.105],
          [x(q + 0.15), R - 0.062],
        ],
        P.wall,
        7,
        { curve: true },
      );
      this.loft(
        B,
        [
          [x(q + 0.15), R - 0.062],
          [x(q + 0.235), R - 0.012],
        ],
        '#ffffff',
        14,
      );
      this.loft(
        B,
        [
          [x(q + 0.235), R - 0.012],
          [x(q + 0.25), R],
          [x(q + 0.28), R],
        ],
        P.rail,
      );
      if (P.roof === 'panel')
        for (let z = this.z0; z < this.z1; z += P.gap * 2) {
          round(B.look(P.wall, 7), 0.012, 0.012, 0.035, x(q + 0.19), R - 0.045, z, 0.004, 1);
          this.joint(
            B,
            [
              [x(q + 0.145), R - 0.066],
              [x(q + 0.24), R - 0.012],
            ],
            z,
            '#c5c2b9',
            0.014,
          );
        }
      this.loft(
        B,
        [
          [x(q + 0.28), R],
          [x(D - 0.14), R - (low ? 0 : 0.006)],
        ],
        P.rail,
      );
      for (let z = this.z0 + 0.35; z < this.z1; z += door)
        this.joint(
          B,
          [
            [x(q + 0.26), R - 0.0005],
            [x(D - 0.12), R - 0.0005],
          ],
          z,
          '#6d6e6f',
          0.0018,
        );
      this.joint2(B, x(q + 0.285), R - 0.0005);
      this.joint2(B, x(D - 0.13), R - 0.005);
      doors(x, s);
      const n = P.rows[0],
        mid = s > 0 ? SIDE - (STEP * (n - 1)) / 2 : 2 * cx - SIDE + (STEP * (n - 1)) / 2;
      for (let k = -3; OWN + k * PITCH < this.z1 - 0.9; k++) if (OWN + k * PITCH > this.z0) this.psu(B, mid, OWN + k * PITCH + 0.46, n);
      // Light behind the lockers and the ceiling over the aisle
      const c0 = low ? D - 0.16 : D - 0.16;
      if (P.roof === 'panel') {
        this.loft(
          B,
          [
            [x(D - 0.1), hb],
            [x(D - 0.12), hb + 0.03],
          ],
          P.bin,
        );
        this.loft(
          B,
          [
            [x(D - 0.12), hb + 0.03],
            [x(D + 0.02), hb + 0.085],
          ],
          '#ffffff',
          16,
        );
        this.loft(
          B,
          [
            [x(D + 0.02), hb + 0.085],
            [x(D + 0.05), H - 0.03],
            [x(D + 0.16), H - 0.008],
            [cx, H],
          ],
          '#cfccc4',
          7,
          { curve: true },
        );
      } else if (low) {
        this.loft(
          B,
          [
            [x(c0), hb],
            [x(c0 + 0.075), hb + 0.026],
          ],
          '#ffffff',
          16,
        );
        this.loft(
          B,
          [
            [x(c0 + 0.075), hb + 0.026],
            [x(c0 + 0.16), H - 0.008],
            [cx, H],
          ],
          '#cbcac6',
          7,
          { curve: true },
        );
      } else if (!wide) {
        this.loft(
          B,
          [
            [x(c0), hb],
            [x(c0 - 0.05), hb + 0.02],
          ],
          P.bin,
        );
        this.loft(
          B,
          [
            [x(c0 - 0.05), hb + 0.02],
            [x(c0 + 0.0), hb + 0.055],
          ],
          '#ffffff',
          16,
        );
        this.loft(
          B,
          [
            [x(c0), hb + 0.055],
            [x(c0 + 0.12), H - 0.055],
            [x(c0 + 0.28), H - 0.012],
            [cx, H],
          ],
          '#d3d3d1',
          7,
          { curve: true },
        );
      } else {
        // wide body: a vault over each aisle, then the lockers in the middle
        const inner = cx + s * 0.4,
          mx = (d: number) => cx + s * (0.62 + D - d);
        /* lockers of the middle block, seen from this aisle */ this.loft(
          B,
          [
            [x(c0), hb],
            [x(c0 - 0.05), hb + 0.02],
          ],
          P.bin,
        );
        this.loft(
          B,
          [
            [x(c0 - 0.05), hb + 0.02],
            [x(c0), hb + 0.055],
          ],
          '#ffffff',
          16,
        );
        this.loft(
          B,
          [
            [x(c0), hb + 0.055],
            [x(c0 + 0.14), H - 0.05],
            [x(c0 + 0.32), H - 0.008],
            [(x(c0 + 0.32) + inner + s * 0.32) / 2, H],
            [inner + s * 0.32, H - 0.008],
            [inner + s * 0.14, H - 0.05],
            [inner, hb + 0.055],
          ],
          '#d3d2ce',
          7,
          { curve: true },
        );
        this.loft(
          B,
          [
            [inner, hb + 0.055],
            [inner - s * 0.05, hb + 0.02],
          ],
          '#ffffff',
          16,
        );
        this.loft(
          B,
          [
            [inner - s * 0.05, hb + 0.02],
            [inner + s * 0.06, hb],
          ],
          P.bin,
        );
        const k = (F: (d: number) => number) => F;
        doors(
          k((d) => cx + s * (0.62 - (D - d))),
          -s,
        );
        this.loft(
          B,
          [
            [cx + s * 0.48, R - 0.006],
            [cx, R],
          ],
          P.rail,
        );
      }
    }
    if (wide)
      for (let k = -3; OWN + k * PITCH < this.z1 - 0.9; k++)
        if (OWN + k * PITCH > this.z0) this.psu(B, cx, OWN + k * PITCH + 0.46, P.rows[1]);
    void len;
    void h0;
  }
  /** Joint along the whole cabin. */
  joint2(B: Shape, x: number, y: number) {
    B.look('#6d6e6f', 0).tube([x, y, this.z0], [x, y, this.z1], 0.0018, 0.0018, 5, false);
  }
  /** Reading lamps, air nozzles, call button and loudspeaker above a row. */
  psu(B: Shape, x: number, z: number, n: number) {
    const y = this.rail,
      P = this.p,
      fine = Math.abs(z) < 2.6,
      k = fine ? 20 : 8,
      w = Math.min(0.46, 0.16 + n * 0.09),
      seg = fine ? 3 : 1,
      down = (key: string, a: number, c: number, q: number, h: number, o = 0.0138) =>
        this.tags.push([key, new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, 0, -1), V(0, -1, 0)).setPosition(a, y - o, c), q, h]);
    round(B.look('#55585a', 0), w + 0.007, 0.007, 0.207, x, y - 0.0055, z - 0.05, 0.003, 1);
    round(B.look('#a7a9a8', 7), w, 0.013, 0.2, x, y - 0.0125, z - 0.05, 0.006, seg); // lamps and air
    round(B.look('#55585a', 0), 0.327, 0.007, 0.137, x, y - 0.0055, z + 0.135, 0.003, 1);
    round(B.look(P.rail, 7), 0.32, 0.012, 0.13, x, y - 0.0115, z + 0.135, 0.005, seg); // hatch of the oxygen masks
    if (fine) {
      round(B.look('#7c7f80', 0), 0.03, 0.004, 0.012, x, y - 0.0145, z + 0.187, 0.0015, 1);
      down('MASK', x + 0.1, z + 0.12, 0.085, 0.034, 0.0119);
      down('SPEAKER', x - 0.09, z + 0.13, 0.085, 0.085, 0.0119);
    }
    for (let i = 0; i < n; i++) {
      const a = x + (i - (n - 1) / 2) * 0.098,
        on = i === 1 && n > 2 && fine; // the ball of the air nozzle in its ring, with its grip
      B.look('#6b6e70', 0)
        .tube([a, y - 0.012, z - 0.005], [a, y - 0.0155, z - 0.005], 0.033, 0.03, k)
        .look('#c3c6c7', 1)
        .tube([a, y - 0.013, z - 0.005], [a, y - 0.019, z - 0.005], 0.026, 0.0235, k)
        .tube([a, y - 0.019, z - 0.005], [a, y - 0.03, z - 0.003], 0.0185, 0.0125, k)
        .look('#101213', 0)
        .tube([a, y - 0.03, z - 0.003], [a, y - 0.0303, z - 0.003], 0.0082, 0.0082, fine ? 12 : 6);
      if (fine)
        for (let j = 0; j < 8; j++) {
          const t = (j / 8) * Math.PI * 2,
            c = Math.cos(t),
            q = Math.sin(t);
          B.look('#9a9ea0', 1).tube(
            [a + c * 0.0185, y - 0.019, z - 0.005 + q * 0.0185],
            [a + c * 0.0135, y - 0.029, z - 0.0035 + q * 0.0135],
            0.0016,
            0.0013,
            4,
            false,
          );
        }
      B.look('#6b6e70', 0)
        .tube([a, y - 0.012, z - 0.085], [a, y - 0.0155, z - 0.085], 0.027, 0.024, k)
        .look(on ? '#fff3da' : '#dedcd2', on ? 14 : 0)
        .tube([a, y - 0.0145, z - 0.085], [a, y - 0.0168, z - 0.085], 0.0185, 0.017, k);
      if (fine) {
        round(B.look('#d5d8d9', 0), 0.021, 0.004, 0.013, a, y - 0.0155, z - 0.128, 0.0018, 2);
        down('LAMP', a, z - 0.128, 0.01, 0.01, 0.0157);
      }
    }
    if (fine) {
      round(B.look('#d5d8d9', 0), 0.02, 0.004, 0.02, x + w / 2 - 0.022, y - 0.0155, z - 0.05, 0.003, 2);
      down('CALL', x + w / 2 - 0.022, z - 0.05, 0.013, 0.013, 0.0157);
    }
  }
  /** Partitions at both ends of this part of the cabin: panels beside the aisles, drawn curtains, exit signs. */
  ends(B: Shape) {
    const P = this.p,
      cx = this.cx,
      half = WALL - cx + 0.16,
      wide = P.rows.length > 2,
      gate = SIDE - STEP * (P.rows[0] - 0.5),
      a0 = gate - cx,
      a1 = wide ? (P.rows[1] * STEP) / 2 : 0,
      H = P.top; // the aisle runs from a1 to a0, seen from the centre line
    for (const [z, k] of [
      [this.z1 - 0.05, 1],
      [this.z0 + 0.05, -1],
    ]) {
      const wall = (x0: number, x1: number) => {
        const w = Math.abs(x1 - x0),
          c = (x0 + x1) / 2;
        B.look(P.wood, P.grain ? 15 : 13).box(w, H - this.floorY + 0.02, 0.035, c, this.floorY, z);
        B.look('#a9abaa', 1).box(w, 0.02, 0.041, c, -0.28, z).box(w, 0.09, 0.041, c, this.floorY, z);
        for (const e of [-1, 1]) round(B.look('#c3c2bd', 7), 0.028, H - this.floorY, 0.05, c + (e * w) / 2, this.floorY, z, 0.012, 2);
      };
      for (const s of [1, -1]) {
        wall(cx + s * a0, cx + s * half);
        curtain(B, cx + s * a0, cx + s * a1, this.floorY + 0.03, H - 0.2, z + k * 0.03, P.drape);
        B.look('#b9bbba', 1).tube([cx + s * a0, H - 0.2, z], [cx + s * a1, H - 0.2, z], 0.011, 0.011, 8);
        if (!wide) continue;
        const m = new THREE.Matrix4()
          .makeBasis(V(-k, 0, 0), V(0, 1, 0), V(0, 0, -k))
          .setPosition(cx + (s * (a0 + a1)) / 2, H - 0.1, z - k * 0.05);
        this.tags.push(['EXIT', m, 0.2, 0.075]);
      }
      this.loft(
        B,
        [
          [cx - half, H],
          [cx + half, H],
        ],
        '#c9c8c3',
        7,
        { z0: z - 0.02, z1: z + 0.02 },
      );
      round(B.look('#cfcec9', 7), wide ? half * 2 : a0 * 2, 0.17, 0.05, cx, H - 0.18, z, 0.01, 1);
      if (wide) wall(cx - a1, cx + a1);
      else {
        const m = new THREE.Matrix4().makeBasis(V(-k, 0, 0), V(0, 1, 0), V(0, 0, -k)).setPosition(cx, H - 0.1, z - k * 0.045);
        this.tags.push(['EXIT', m, 0.2, 0.075]);
      }
      if (k > 0)
        for (const s of wide ? [0] : [1]) {
          const x = s ? cx + (a0 + half) / 2 - 0.12 : cx;
          round(B.look('#15181a', 0), wide ? 0.62 : 0.4, wide ? 0.38 : 0.26, 0.03, x, wide ? 0.02 : 0.0, z - 0.03, 0.012, 2);
        }
    }
  }
  /** Seat numbers and exit signs, drawn once on a shared sheet. */
  print() {
    const n = this.tags.length;
    if (!n) return;
    const cols = 8,
      words = [...new Set(this.tags.map((t) => t[0]))],
      rows = Math.ceil(words.length / cols),
      W = 192,
      H = 192,
      cv = canvas(cols * W, rows * H),
      g = cv.getContext('2d'),
      S = new Shape().look('#ffffff', 3);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    words.forEach((t, i) => {
      const d = this.tags.find((q) => q[0] === t);
      g.save();
      g.beginPath();
      g.rect((i % cols) * W, Math.floor(i / cols) * H, W, H);
      g.clip();
      g.translate((i % cols) * W, Math.floor(i / cols) * H);
      const a = d[2] / d[3];
      /* drawn 100 high, as wide as the label really is */ g.scale(W / (100 * a), H / 100);
      this.label(g, t, 100 * a);
      g.restore();
    });
    for (const [t, m, w, h] of this.tags) {
      const i = words.indexOf(t),
        u0 = (i % cols) / cols + 0.004,
        u1 = u0 + 1 / cols - 0.008,
        v1 = 1 - Math.floor(i / cols) / rows - 0.003,
        v0 = v1 - 1 / rows + 0.006;
      S.push();
      S.m.copy(m);
      S.look(t === 'EXIT' ? '#ffffff' : '#000000', 3);
      S.quad([-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], [u0, v0, u1, v0, u1, v1, u0, v1]);
      S.pop();
    }
    this.sheet = once(texture(cv, { flipY: true, anisotropy: this.aniso }));
    this.mesh(S, this.sheet);
  }
  /** One label, 100 high and w wide: signs, placards on the seats, covers in the seat pockets. */
  label(g: CanvasRenderingContext2D, t: string, w: number) {
    const P = this.p,
      F = `${SANS}, Arial, sans-serif`,
      T = (s: string, x: number, y: number, z: number, c: string, b = 700) => {
        g.font = `${b} ${z}px ${F}`;
        g.fillStyle = c;
        g.fillText(s, x, y);
      },
      fill = (c: string) => {
        g.fillStyle = c;
        g.fillRect(-1, -1, w + 2, 102);
      },
      disc = (x: number, y: number, r: number, c: string) => {
        g.fillStyle = c;
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
      },
      line = (c: string, d: number, ...p: number[]) => {
        g.strokeStyle = c;
        g.lineWidth = d;
        g.lineCap = g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
        g.stroke();
      };
    if (t === 'EXIT') {
      fill('#0c7a45');
      T(tr('出口'), w * 0.29, 54, 48, '#f4fff8');
      T('EXIT', w * 0.72, 54, 42, '#f4fff8');
    } else if (t === 'MASK') {
      fill(P.rail);
      T(tr('氧氣面罩'), w / 2, 32, 30, '#4b4f52');
      T('MASK INSIDE', w / 2, 72, 24, '#4b4f52');
    } else if (t === 'SPEAKER') {
      fill(P.rail);
      for (let r = 0; r < 7; r++)
        for (let i = 0; i < Math.max(1, r * 6); i++) {
          const a = (i / Math.max(1, r * 6)) * Math.PI * 2;
          disc(50 + Math.cos(a) * r * 6.6, 50 + Math.sin(a) * r * 6.6, 1.9, '#3b3e40');
        }
    } else if (t === 'LAMP') {
      fill('#d5d8d9');
      disc(50, 38, 17, '#3f4548');
      line('#3f4548', 6, 50, 66, 50, 88);
      line('#3f4548', 6, 22, 62, 10, 78);
      line('#3f4548', 6, 78, 62, 90, 78);
    } else if (t === 'CALL') {
      fill('#d5d8d9');
      disc(50, 24, 13, '#2f6f9c');
      g.beginPath();
      g.moveTo(50, 40);
      g.lineTo(76, 90);
      g.lineTo(24, 90);
      g.fill();
    } else if (t === 'PLACARD') {
      fill(P.tray);
      const c = new THREE.Color(P.tray).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6 ? '#34393d' : '#eef0f0';
      T(tr('坐下時請繫緊安全帶'), w / 2, 16, 19, c);
      T('FASTEN SEAT BELT WHILE SEATED', w / 2, 38, 13.5, c);
      T(tr('救生衣在您座椅下方'), w / 2, 65, 19, c);
      T('LIFE VEST UNDER YOUR SEAT', w / 2, 87, 13.5, c);
    } else if (t === 'CARD') {
      // safety card: heading and four small pictures
      fill('#eef1f1');
      g.fillStyle = '#b8322c';
      g.fillRect(-1, -1, w + 2, 20);
      T(tr('安全須知'), w / 2, 8, 9.5, '#fff');
      T('SAFETY ON BOARD', w / 2, 16.2, 4.8, '#fff');
      for (let i = 0; i < 4; i++) {
        const x = 5 + (i % 2) * (w / 2 - 2.5),
          y = 24 + (i >> 1) * 35,
          a = w / 2 - 7.5;
        g.fillStyle = '#cfe0e8';
        g.fillRect(x, y, a, 31);
        g.save();
        g.translate(x + a / 2, y + 16);
        disc(-4, -8, 3.4, '#48545c');
        line('#48545c', 4, -4, -3, -3, 6, 6, 7, 7, 13);
        if (i === 0) line('#d9862a', 2, -6, 5, 5, 5);
        if (i === 1) {
          disc(0, -7, 2.6, '#e8c23a');
          line('#8aa0ac', 0.8, 0, -7, 8, -14);
        }
        if (i === 2) line('#e8a92a', 5, -4, -2, -4, 5);
        if (i === 3) {
          line('#2f8a57', 1.8, 6, -6, 13, -6);
          line('#2f8a57', 1.8, 10, -9, 13, -6, 10, -3);
        }
        g.restore();
      }
    } else if (t === 'MAGAZINE') {
      // cover of the cabin magazine: hills over the sea at dusk
      const s = g.createLinearGradient(0, 0, 0, 100);
      s.addColorStop(0, '#2d5f86');
      s.addColorStop(0.45, '#e9b48a');
      s.addColorStop(0.62, '#f3d6ae');
      g.fillStyle = s;
      g.fillRect(-1, -1, w + 2, 102);
      disc(w * 0.68, 47, 6, '#fff1cf');
      for (const [c, y, a, f, p] of [
        ['#7f92a0', 58, 7, 0.09, 1],
        ['#4f6f78', 66, 8, 0.12, 3],
        ['#26474f', 77, 7, 0.1, 5],
      ] as [string, number, number, number, number][]) {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(-1, 101);
        for (let x = -1; x <= w + 1; x += 2) g.lineTo(x, y + Math.sin(x * f + p) * a * 0.6 + Math.sin(x * f * 2.7 + p) * a * 0.3);
        g.lineTo(w + 1, 101);
        g.fill();
      }
      T(tr('島嶼'), w * 0.5, 16, 19, '#ffffff');
      T(tr('梅花鹿航空  12 月號'), w * 0.5, 30, 5, '#ffffff', 600);
      T(tr('山海之間的小鎮'), w * 0.5, 88, 6.4, '#ffffff', 600);
    } else {
      fill('#c9c8c2');
      T(t, w / 2, 54, 68, '#33373b');
    }
  }
  sheet: THREE.Texture;
  start: THREE.Texture;
  dispose() {
    super.dispose();
    this.sheet?.dispose();
    this.start?.dispose();
  }
  /** Private jet cabin: big armchairs facing each other over a table, a sofa, wood ledges along the walls and a plain ceiling with light strips. */
  lounge(B: Shape) {
    const P = this.p,
      slim0 = P.roof,
      wood = P.wood,
      len = this.z1 - this.z0,
      n = Math.max(1, Math.round(len / 0.8)),
      X = (s: number, v: number) => (s > 0 ? v : 2 * this.cx - v),
      path = (pts: number[][], col: string, kind = 7) => {
        B.look(col, kind);
        for (let i = 0; i < pts.length - 1; i++)
          for (let j = 0; j < n; j++) {
            const [a, b] = [pts[i], pts[i + 1]],
              u = this.z0 + (len * j) / n,
              v = this.z0 + (len * (j + 1)) / n;
            B.quad([a[0], a[1], u], [b[0], b[1], u], [b[0], b[1], v], [a[0], a[1], v]);
          }
      };
    this.floor(B);
    const roof = P.roof ?? 0.72,
      edge = this.seam + 0.12,
      q = this.lean;
    for (const s of [1, -1]) {
      const x = (d: number) => X(s, WALL - d),
        top = this.X(this.seam, s),
        slim = !!P.roof,
        a = slim ? 0.3 : 0.46,
        c = slim ? 0.42 : 0.62;
      // lining up to the lamp, the lamp behind its lip, the service panel, the headliner
      this.loft(
        B,
        [
          [top, this.seam],
          [x(q + 0.13), edge - 0.055],
          [x(q + 0.19), edge - 0.022],
          [x(q + 0.205), edge - 0.004],
        ],
        P.wall,
        19,
        { curve: true },
      );
      this.loft(
        B,
        [
          [x(q + 0.205), edge - 0.004],
          [x(q + 0.225), edge],
        ],
        P.wood,
        15,
      );
      this.loft(
        B,
        [
          [x(q + 0.225), edge],
          [x(q + 0.25), edge + 0.008],
        ],
        '#ffffff',
        14,
      );
      this.loft(
        B,
        [
          [x(q + 0.25), edge + 0.008],
          [x(q + 0.255), edge],
          [x(q + a), edge],
        ],
        '#b5afa4',
      );
      this.loft(
        B,
        [
          [x(q + a), edge],
          [x(q + a + 0.012), edge + 0.012],
        ],
        P.wood,
        15,
      );
      this.loft(
        B,
        [
          [x(q + a + 0.012), edge + 0.012],
          [x(q + a + 0.035), edge + 0.018],
        ],
        '#ffffff',
        16,
      );
      this.loft(
        B,
        roof < 0.55
          ? [
              [x(q + a + 0.035), edge + 0.018],
              [this.cx, edge + 0.018],
            ]
          : [
              [x(q + a + 0.035), edge + 0.018],
              [x(q + c), edge + (roof - edge) * 0.62],
              [x(q + c + (slim ? 0.1 : 0.2)), roof - 0.012],
              [this.cx, roof],
            ],
        P.wall,
        19,
        { curve: true },
      );
      for (let z = this.z0 + 0.6; z < this.z1 - 0.3; z += 0.8) {
        B.look('#b9bdbd', 1).tube(
          [x(q + (slim ? 0.275 : 0.33)), edge - 0.001, z],
          [x(q + (slim ? 0.275 : 0.33)), edge - 0.012, z],
          0.032,
          0.03,
          18,
        );
        B.look('#fff5dd', 14).tube(
          [x(q + (slim ? 0.275 : 0.33)), edge - 0.0125, z],
          [x(q + (slim ? 0.275 : 0.33)), edge - 0.014, z],
          0.022,
          0.022,
          16,
        );
        B.look('#8f9494', 1).tube(
          [x(q + (slim ? 0.275 : 0.33)), edge - 0.001, z + 0.12],
          [x(q + (slim ? 0.275 : 0.33)), edge - 0.016, z + 0.12],
          0.02,
          0.014,
          14,
        );
      }
      // Ledge: wood top with a metal edge, soft side below, cup holder, controls and a stowed table
      const lx = X(s, WALL + 0.0),
        y = -0.55;
      for (let j = 0; j < n; j++) {
        const c = this.z0 + (len * (j + 0.5)) / n,
          d = len / n;
        B.look(wood, 15).box(0.16, 0.022, d, lx, y, c);
        B.look('#c9ab74', 1).box(0.004, 0.008, d, lx - s * 0.081, y + 0.006, c);
        B.look(P.side, 4).box(0.14, y - this.floorY, d - 0.004, lx + s * 0.005, this.floorY, c);
      }
    }
    const pair = (s: number, z: number) => {
      const x = X(s, -0.07);
      this.arm(B, x, z - 0.16, 0);
      this.arm(B, x, z + 1.5, Math.PI); // table folded out of the ledge
      const w = P.table ?? 0.62;
      round(B.look(wood, 15), w, 0.026, 0.5, X(s, WALL - 0.09 - w / 2), -0.47, z + 0.67, 0.008, 2);
      B.look('#c9ab74', 1).box(w - 0.02, 0.005, 0.506, X(s, WALL - 0.09 - w / 2), -0.46, z + 0.67);
      B.look('#8b9092', 1).tube([X(s, WALL - 0.12), -0.47, z + 0.67], [X(s, WALL - 0.12), -0.56, z + 0.67], 0.02, 0.02, 12);
      for (const k of [0.25, 1.09]) {
        const cx = X(s, WALL - 0.02),
          cz = z + k;
        B.look('#c9ab74', 1).tube([cx, -0.5285, cz], [cx, -0.522, cz], 0.041, 0.041, 24);
        B.look('#1a1512', 0).tube([cx, -0.5215, cz], [cx, -0.521, cz], 0.034, 0.034, 24);
      }
      if (s > 0) {
        this.cup(B, 0.12, -0.44, z + 0.56, 0.026, 0.037, 0.07, '#f4f4f2', '#3a2010', true);
        B.look('#f4f4f2', 7).tube([0.12, -0.444, z + 0.56], [0.12, -0.44, z + 0.56], 0.062, 0.066, 26);
      } else {
        B.look('#f1efe8', 0).box(0.2, 0.003, 0.28, X(s, 0.02), -0.4435, z + 0.66);
        B.look('#3a4a5a', 0).box(0.17, 0.0034, 0.08, X(s, 0.02), -0.4435, z + 0.74);
      }
    };
    const step = P.step ?? 2.35;
    for (const s of [1, -1]) for (let z = 0; z + 1.9 < this.z1; z += step) pair(s, z);
    // Behind: a sofa on the right, a cabinet on the left
    const back = this.z0 + 0.5,
      L = Math.min(2.1, -0.75 - back);
    if (L > 0.9) {
      const c = back + L / 2 - 0.1,
        sx = X(-1, 0.05);
      round(B.look(P.side, 4), 0.62, 0.3, L, sx, this.floorY + 0.12, c, 0.05, 3);
      for (let i = 0; i < 3; i++) {
        const z = c + ((i - 1) * L) / 3;
        round(B.look(P.side, 4), 0.56, 0.12, L / 3 - 0.012, sx + 0.02, this.floorY + 0.4, z, 0.045, 3);
        B.push(X(-1, 0.3), this.floorY + 0.5, z, 0, 0, 0.16);
        round(B.look(P.side, 4), 0.13, 0.5, L / 3 - 0.012, 0, 0, 0, 0.05, 3);
        B.pop();
      }
      for (const k of [-1, 1])
        round(B.look(P.cloth[0], 13), 0.1, 0.32, 0.34, X(-1, 0.18), this.floorY + 0.53, c + k * (L / 2 - 0.25), 0.045, 3);
      B.look(wood, 15).box(0.4, 0.66, L, X(1, 0.24), this.floorY, c);
      round(B.look('#2a2523', 4), 0.42, 0.025, L + 0.02, X(1, 0.24), this.floorY + 0.66, c, 0.008, 2);
      for (let i = 0; i < 3; i++) {
        const z = c + ((i - 1) * L) / 3;
        B.look('#c9ab74', 1).box(0.008, 0.012, 0.12, X(1, 0.036), this.floorY + 0.52, z);
        B.look('#2c1a10', 0).box(0.003, 0.6, 0.004, X(1, 0.039), this.floorY + 0.03, z + L / 6);
      }
    }
    // Bulkheads with a doorway and a big screen up front
    for (const [z, k] of [
      [this.z1, 1],
      [this.z0, -1],
    ]) {
      const w = this.X(0, 1) - this.cx;
      B.look(wood, 15);
      for (const s of [1, -1]) B.box(w - 0.32, roof - this.floorY, 0.03, this.cx + s * (0.32 + (w - 0.32) / 2), this.floorY, z - k * 0.05);
      B.box(0.64, 0.12, 0.03, this.cx, roof - 0.12, z - k * 0.05);
      round(B.look(P.wall, 7), 0.62, roof - this.floorY - 0.13, 0.02, this.cx, this.floorY, z - k * 0.03, 0.006, 1);
      for (const s of [1, -1])
        B.look('#c9ab74', 1).box(0.012, roof - this.floorY - 0.12, 0.04, this.cx + s * 0.322, this.floorY, z - k * 0.05);
      round(B, 0.02, 0.14, 0.03, this.cx + 0.25, -0.1, z - k * 0.055, 0.008, 1);
    }
    const f: any = this.screen(
      -0.02,
      slim0 ? -0.02 : 0.1,
      this.z1 - 0.09,
      0,
      P.screen ?? 0.62,
      (P.screen ?? 0.62) * 0.57,
      768,
      (g: CanvasRenderingContext2D, q: Sim, w: number, h: number) => this.map(g, q, w, h),
      { rate: 4, bezel: '#101214' },
    );
    f.always = true;
    const m: any = this.screen(
      0.27,
      -0.33,
      0.93,
      -12,
      0.2,
      0.125,
      512,
      (g: CanvasRenderingContext2D, q: Sim, w: number, h: number) => this.map(g, q, w, h),
      { rate: 3, bezel: '#15181a' },
    );
    m.always = true;
    B.look('#8b9092', 1).tube([0.3, -0.4, 0.95], [0.34, -0.53, 0.95], 0.01, 0.012, 10);
  }
  /** Wide leather armchair with stitched panels, on a swivel base. */
  arm(B: Shape, x: number, z: number, turn: number) {
    const P = this.p,
      w = P.seat ?? 0.56,
      c = P.cloth[0];
    B.push(x, this.floorY, z, turn);
    round(B.look('#4a4b4c', 1), 0.3, 0.05, 0.4, 0, 0, 0.12, 0.015, 2);
    round(B.look(P.side, 4), w - 0.08, 0.16, 0.46, 0, 0.05, 0.12, 0.03, 2);
    B.push(0, 0.24, 0.42, 0, -Math.PI / 2 + 0.05);
    pad(B.look(c, 4), w, 0.56, 0.15, { R: 0.07, crown: 0.018, seg: 5 });
    pad(B, w - 0.13, 0.5, 0.075, { R: 0.05, crown: 0.012, bend: () => 0.063, seg: 4 });
    for (const k of [-1, 1]) {
      B.look(P.side, 9)
        .quad([k * w * 0.35, 0.13, 0.114], [k * w * 0.35, 0.085, 0.114], [k * 0.02, 0.1, 0.1215], [k * 0.02, 0.145, 0.1215])
        .quad([k * 0.02, 0.145, 0.1215], [k * 0.02, 0.1, 0.1215], [k * w * 0.35, 0.085, 0.114], [k * w * 0.35, 0.13, 0.114]);
    }
    round(B.look('#c9ab74', 1), 0.055, 0.045, 0.012, 0, 0.1, 0.12, 0.004, 2);
    B.look(P.stitch, 0);
    for (const k of [-1, 1]) B.tube([k * (w / 2 - 0.1), 0.05, 0.1005], [k * (w / 2 - 0.1), 0.45, 0.1005], 0.0014, 0.0014, 5, false);
    B.pop();
    for (const k of [1, -1]) {
      B.push(k * (w / 2 + 0.028), 0.2, 0.12, Math.PI / 2);
      pad(B.look(c, 4), 0.46, 0.36, 0.07, { R: 0.07, foot: 0.03, crown: 0.004, e: 0.028, seg: 5 });
      B.pop();
      round(B.look(P.wood, 15), 0.045, 0.01, 0.22, k * (w / 2 + 0.028), 0.555, 0.17, 0.004, 2);
    }
    B.push(0, 0.34, -0.12, 0, -0.17);
    const bow = (t: number) => 0.03 * Math.sin(Math.min(1, t * 1.4) * Math.PI);
    pad(B.look(c, 4), w - 0.01, 0.72, 0.14, { R: 0.12, foot: 0.05, crown: 0.014, bend: bow, taper: 0.9, seg: 6 });
    pad(B, w - 0.17, 0.52, 0.06, { R: 0.05, crown: 0.012, bend: (t) => bow(t * 0.7) + 0.058, taper: 0.94, seg: 5 });
    B.push(0, 0.6, 0.045);
    pad(B, w * 0.62, 0.2, 0.12, { R: 0.06, crown: 0.012, seg: 5 });
    B.pop();
    B.look(P.stitch, 0);
    for (const k of [-1, 1]) {
      let q = null;
      for (let i = 0; i <= 8; i++) {
        const t = i / 8,
          p = [k * (w / 2 - 0.115) * (1 - 0.05 * t), 0.06 + t * 0.4, 0.0915 + bow(((0.06 + t * 0.4) / 0.52) * 0.7)];
        if (q) B.tube(q, p, 0.0014, 0.0014, 5, false);
        q = p;
      }
    }
    B.pop();
    B.pop();
  }
  /** Cup of coffee: a thin wall, a rolled lip and the drink a little below it. */
  cup(B: Shape, x: number, y: number, z: number, r0: number, r1: number, h: number, colour: string, drink: string, handle: boolean) {
    const R = (t: number) => (handle ? r0 + (r1 - r0) * Math.sin((t * Math.PI) / 2) ** 0.8 : r0 + (r1 - r0) * t),
      n = 8,
      k = 28;
    B.look(colour, 7);
    for (let i = 0; i < n; i++) B.tube([x, y + (h * i) / n, z], [x, y + (h * (i + 1)) / n, z], R(i / n), R((i + 1) / n), k, false);
    for (let i = 5; i < n; i++) {
      const a = y + (h * i) / n,
        b = y + (h * (i + 1)) / n,
        q = R(i / n) - 0.002,
        p = R((i + 1) / n) - 0.002;
      for (let j = 0; j < k; j++) {
        const u = (j / k) * Math.PI * 2,
          v = ((j + 1) / k) * Math.PI * 2,
          f = [
            [p, b, u],
            [p, b, v],
            [q, a, v],
            [q, a, u],
          ];
        for (const e of [0, 1, 2, 0, 2, 3]) {
          const [r, yy, t] = f[e];
          B.v(x + Math.cos(t) * r, yy, z + Math.sin(t) * r, -Math.cos(t), 0.1, -Math.sin(t));
        }
      }
    }
    for (let j = 0; j < k; j++) {
      const u = (j / k) * Math.PI * 2,
        v = ((j + 1) / k) * Math.PI * 2,
        r = r1 - 0.001;
      B.tube(
        [x + Math.cos(u) * r, y + h, z + Math.sin(u) * r],
        [x + Math.cos(v) * r, y + h, z + Math.sin(v) * r],
        0.0014,
        0.0014,
        6,
        false,
      );
    }
    B.look(drink, 0).tube([x, y + h * 0.78, z], [x, y + h * 0.8, z], R(0.8) - 0.0022, R(0.8) - 0.0022, k);
    if (handle) {
      B.look(colour, 7);
      const p = (i: number) => {
        const t = -1.25 + (i / 10) * 2.5;
        return [x - R(0.55) + 0.003 - Math.cos(t) * 0.017, y + h * 0.55 + Math.sin(t) * 0.019, z];
      };
      for (let i = 0; i < 10; i++) B.tube(p(i), p(i + 1), 0.0034, 0.0034, 8);
    }
  }
  floor(B: Shape) {
    const P = this.p,
      a = this.X(this.floorY, 1),
      b = this.X(this.floorY, -1),
      len = this.z1 - this.z0,
      n = Math.round(len / 2);
    B.look(P.carpet ?? '#4b515a', 18);
    for (let i = 0; i < n; i++) {
      const u = this.z0 + (len * i) / n,
        v = this.z0 + (len * (i + 1)) / n;
      B.quad([b, this.floorY, v], [a, this.floorY, v], [a, this.floorY, u], [b, this.floorY, u]);
    }
    if (P.club) return;
    const gate = SIDE - STEP * (P.rows[0] - 0.5) - 0.03 - this.cx,
      inner = P.rows.length > 2 ? (P.rows[1] * STEP) / 2 + 0.03 : -gate;
    for (const s of P.rows.length > 2 ? [1, -1] : [1])
      for (const e of [gate, inner]) B.look('#b9c36a', 0).box(0.022, 0.003, len, this.cx + s * e, this.floorY, this.z0 + len / 2);
    if (this.type.id === 'A380')
      for (const s of [1, -1]) {
        const x = (d: number) => (s > 0 ? WALL - d : 2 * this.cx - WALL + d);
        this.loft(
          B,
          [
            [x(-0.18), -0.5],
            [x(-0.06), -0.5],
            [x(-0.03), -0.53],
            [x(-0.03), this.floorY],
          ],
          P.wall,
        );
      } // side lockers under the sloping wall upstairs
  }
  /** All the seats: full detail around the viewer, simpler ones further off, one set of shapes drawn along the cabin. */
  rows(B: Shape) {
    const P = this.p,
      S = P as SeatStyle,
      wide = P.rows.length > 2,
      n0 = P.rows[0],
      C: [number, number, number[]][] = [
        [SIDE, n0, [0, 1]],
        [2 * this.cx - SIDE + (n0 - 1) * STEP, n0, [1, 0]],
      ];
    if (wide) C.push([this.cx + ((P.rows[1] - 1) / 2) * STEP, P.rows[1], [1, 1]]);
    const G = [new Shape().look('#ffffff', 2), new Shape().look('#ffffff', 2), new Shape().look('#ffffff', 2)],
      tilt = new THREE.Matrix4().makeRotationX(LEAN),
      at = V(0, SCREEN[0], SCREEN[1] - 0.001)
        .applyMatrix4(tilt)
        .add(V(0, BACK[0], BACK[1])),
      w = 0.247,
      h = 0.155;
    let seed = 1;
    const placed = (shape: Shape) => ({ shape, at: [] as number[][] });
    C.forEach(([x, n, ends], c) => {
      const near = placed(bank(S, n, STEP, { fine: true, ends, shift: c })),
        far = placed(bank(S, n, STEP, { fine: false, ends, shift: c })),
        own = placed(c === 0 ? bank(S, n, STEP, { fine: true, mine: true, ends, shift: c }) : new Shape());
      for (let k = -3; OWN + k * PITCH < this.z1 - 0.95; k++) {
        const z = OWN + k * PITCH;
        if (z < this.z0 + 0.45) continue;
        (k === 0 && c === 0 ? own : k > (c ? -1 : -2) && k < (c ? 2 : 3) && c < 3 && !(wide && c === 1) ? near : far).at.push([
          x,
          this.floorY,
          z,
        ]);
        for (let i = 0; i < n; i++) {
          seed++;
          const sx = x - i * STEP;
          if (P.tv && !(c === 0 && k === 1 && i < 2) && seed % 5) {
            const q = G[(seed * 5 + (seed >> 2)) % 3];
            q.push(sx, this.floorY + at.y, z + at.z, 0, LEAN);
            q.quad([w / 2, -h / 2, 0], [-w / 2, -h / 2, 0], [-w / 2, h / 2, 0], [w / 2, h / 2, 0]);
            q.pop();
          }
          if (k > -2 && k < 4) {
            const on = (key: string, x0: number, y0: number, z0: number, a: number, b: number) => {
              const m = new THREE.Matrix4()
                .makeTranslation(sx, this.floorY + BACK[0], z + BACK[1])
                .multiply(tilt)
                .multiply(new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, 1, 0), V(0, 0, -1)).setPosition(x0, y0, z0));
              this.tags.push([key, m, a, b]);
            };
            on('PLACARD', 0, 0.2, -0.0925, 0.17, 0.068);
            if (!P.tv) {
              on('MAGAZINE', 0.055, 0.545, -0.0972, 0.15, 0.2);
              on('CARD', -0.075, 0.53, -0.0945, 0.145, 0.2);
            } else {
              on('CARD', 0.055, 0.045, -0.0945, 0.145, 0.15);
            }
          }
          if (k > 1 && (seed * 7) % 11 < 6) {
            B.push(sx, this.floorY, z);
            head(B, seed);
            B.pop();
          }
        }
      }
      for (const q of [near, far, own])
        if (q.at.length) {
          this.solid.push(q);
          const g = q.shape.geometry();
          for (const v of q.at) this.mesh(g as any, undefined, new THREE.Matrix4().makeTranslation(v[0], v[1], v[2]));
        }
    });
    if (P.tv)
      for (const k of [0, 1]) {
        const o: any = this.screen(
          SIDE - k * STEP,
          this.floorY + at.y,
          OWN + PITCH + at.z,
          LEAN / DEG,
          w,
          h,
          512,
          (g: CanvasRenderingContext2D, s: Sim, a: number, b: number) => (k ? this.film(g, s, a, b) : this.map(g, s, a, b)),
          { rate: k ? 5 : 3, flat: true },
        );
        o.always = true;
        this.mesh(G[k], o.tex);
        if (k) {
          const cv = canvas(512, 322),
            t = (this.start = texture(cv, { flipY: true, anisotropy: this.aniso }));
          this.menu(cv.getContext('2d'), this.sim, 512, 322);
          this.mesh(G[2], t);
        }
      }
    else {
      // no screens on this type: the table is down with the passenger's own tablet on it
      const z = OWN + PITCH - 0.3,
        y = this.floorY + 0.67;
      B.push(SIDE, y, z);
      round(B.look(P.tray, 0), 0.4, 0.016, 0.26, 0, 0, 0, 0.007, 2);
      for (const s of [1, -1]) B.look('#9aa0a4', 1).tube([s * 0.19, 0.004, 0.05], [s * 0.19, -0.1, 0.24], 0.007, 0.007, 8);
      B.look('#5b6166', 0).tube([-0.135, 0.0162, -0.06], [-0.135, 0.0166, -0.06], 0.036, 0.036, 24);
      this.cup(B, -0.135, 0.0165, -0.06, 0.026, 0.036, 0.085, '#efeeea', '#3b2114', false);
      B.pop();
      const o: any = this.screen(
        SIDE + 0.055,
        y + 0.098,
        z + 0.055,
        22,
        0.225,
        0.15,
        512,
        (g: CanvasRenderingContext2D, s: Sim, a: number, b: number) => tablet(g, s, a, b, true),
        { rate: 3, bezel: '#1b1d1f' },
      );
      o.always = true;
    }
  }
  /** Window shade. A tap moves it. */
  blind() {
    const P = this.p,
      x = this.X(this.mid, 1, 0.055),
      h = P.h * 2 + 0.03,
      B = new Shape();
    round(B.look('#cbc8c0', 7), 0.006, h, P.w * 2 + 0.02, 0, 0, 0, 0.002, 1);
    const tip = tr('遮陽板');
    if (P.dim) {
      // no shade on this type: a button under the window darkens the glass itself
      const x0 = this.X(this.mid - P.h, 1, 0.062),
        x1 = this.X(this.mid + P.h, 1, 0.062),
        G = new Shape().look('#0a1a40', 17),
        w = P.w + 0.01,
        y0 = this.mid - P.h - 0.01,
        y1 = this.mid + P.h + 0.01,
        at = V(this.X(this.mid - P.h - 0.1), this.mid - P.h - 0.09, WIN);
      G.quad([x0, y0, WIN - w], [x0, y0, WIN + w], [x1, y1, WIN + w], [x1, y1, WIN - w]);
      const m = this.mesh(G, undefined, undefined, OVER);
      m.renderOrder = 6;
      m.userData.clear = true;
      this.lever(
        new Shape().look('#dfe2e0', 0).box(0.002, 0.002, 0.002),
        at.toArray(),
        (q) => {
          this.shown += (this.shade - this.shown) * 0.05;
          q.makeTranslation(at.x, at.y, at.z);
        },
        {
          act: () => {
            this.shade = this.shade > 0.5 ? 0 : 1;
          },
          tip: tr('窗戶調光'),
          id: 'shade',
          r: 0.1,
        },
      );
      return;
    }
    const act = () => {
        this.shade = this.shade > 0.5 ? 0 : 1;
      },
      edge = () => this.mid + P.h - 0.004 - this.shown * (P.h * 2 + 0.004);
    this.lever(
      B,
      [x, 0, WIN],
      (m) => {
        this.shown += (this.shade - this.shown) * 0.16;
        const y = edge(),
          k = (this.mid + P.h + 0.012 - y) / h,
          r = this.X(y + h * k, 1, 0.045) - this.X(y, 1, 0.045);
        m.set(
          1,
          r / h,
          0,
          this.X(y, 1, 0.045),
          0,
          k,
          0,
          y,
          0,
          0,
          Math.min(1, (P.club ? 0.35 : 0.5) + this.shown * (P.club ? 6 : 4)),
          WIN,
          0,
          0,
          0,
          1,
        );
      },
      { r: 0 },
    );
    const K = new Shape();
    round(K.look('#b3b0a8', 7), 0.012, 0.018, 0.09, -0.006, 0, 0, 0.005, 1);
    this.lever(
      K,
      [x, 0, WIN],
      (m) => {
        const y = edge() - 0.006;
        m.makeTranslation(this.X(y, 1, 0.036), y, WIN);
        L.at.set(this.X(y), y, WIN);
      },
      { act, tip, id: 'shade', r: 0.1 },
    );
    const L = this.levers[this.levers.length - 1];
  }
  /** Lit signs above the row: no smoking, fasten seat belts. */
  sign(g: CanvasRenderingContext2D, s: Sim, w: number, h: number) {
    const dc = !!s.sys.dc,
      on = s.sys.belts && dc;
    g.fillStyle = '#141617';
    g.fillRect(0, 0, w, h);
    const k = h / 60,
      L = (c: string, t = 3.4) => {
        g.strokeStyle = g.fillStyle = c;
        g.lineWidth = t;
        g.lineCap = g.lineJoin = 'round';
      },
      line = (...p: number[]) => {
        g.beginPath();
        g.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
        g.stroke();
      };
    g.save();
    g.translate(w * 0.27, h / 2);
    g.scale(k, k);
    L(dc ? '#f2efe6' : '#37393a', 5);
    line(-15, 3, 8, 3);
    L(dc ? '#ffb060' : '#37393a', 5);
    line(13, 3, 15, 3);
    L(dc ? '#f2efe6' : '#37393a', 2);
    line(14, -4, 11, -8, 15, -12);
    L(dc ? '#ff4433' : '#3a3a3a', 3.6);
    g.beginPath();
    g.arc(0, 0, 22, 0, 7);
    g.stroke();
    line(-15.5, -15.5, 15.5, 15.5);
    g.restore();
    g.save();
    g.translate(w * 0.73, h / 2);
    g.scale(k, k);
    L(on ? '#ffc04a' : '#33353a', 4);
    line(-24, 9, -9, 3);
    line(24, 9, 9, 3);
    g.lineWidth = 3;
    g.strokeRect(-9, -6, 18, 15);
    line(-3, 1.5, 3, 1.5);
    line(-24, -12, -24, 16);
    line(24, -12, 24, 16);
    g.restore();
  }
  map(g: CanvasRenderingContext2D, s: Sim, w: number, h: number) {
    if (!s.sys.dc) {
      g.fillStyle = '#040506';
      g.fillRect(0, 0, w, h);
      return;
    }
    tablet(g, s, w, h, true);
  }
  /** Neighbour's screen: the moving map with height, speed and outside air. */
  film(g, s: Sim, w: number, h: number) {
    const f = s.f;
    if (!s.sys.dc) {
      g.fillStyle = '#040506';
      g.fillRect(0, 0, w, h);
      return;
    }
    const k = w / 640,
      T = (t: string, x: number, y: number, z: number, c: string, a = 'left', b = 600) => {
        g.font = `${b} ${z}px ${SANS}, Arial, sans-serif`;
        g.textAlign = a;
        g.textBaseline = 'middle';
        g.fillStyle = c;
        g.fillText(t, x, y);
      };
    chart(g, s, w, h, { radius: 42000, names: true });
    g.save();
    g.scale(k, k);
    const H = h / k;
    g.fillStyle = 'rgba(7,20,34,0.82)';
    g.fillRect(0, H - 82, 640, 82);
    g.fillRect(0, 0, 640, 40);
    T(tr('飛行地圖'), 16, 21, 21, '#bfe2fb');
    T(`${s.plan?.from?.icao ?? '----'}  →  ${s.plan?.to?.icao ?? '----'}`, 624, 21, 21, '#ffffff', 'right');
    [
      [tr('高度'), tr`${Math.round((f.altitude * 3.28084) / 100) * 100} 呎`],
      [tr('地速'), tr`${Math.round(f.gs * 3.6)} 公里/時`],
      [tr('機外溫度'), `${Math.round(27 - f.altitude * 0.0065)} °C`],
    ].forEach(([a, b], i) => {
      T(a, 24 + i * 214, H - 60, 17, '#8fb6d2');
      T(b, 24 + i * 214, H - 29, 27, '#ffffff');
    });
    g.restore();
  }
  /** Start page of the seat screen: tiles for films, music, games and the map. */
  menu(g: CanvasRenderingContext2D, s: Sim, w: number, h: number) {
    if (!s.sys.dc) {
      g.fillStyle = '#040506';
      g.fillRect(0, 0, w, h);
      return;
    }
    const k = w / 640,
      H = h / k;
    g.save();
    g.scale(k, k);
    const s0 = g.createLinearGradient(0, 0, 640, H);
    s0.addColorStop(0, '#17324a');
    s0.addColorStop(1, '#0b1520');
    g.fillStyle = s0;
    g.fillRect(0, 0, 640, H);
    g.textBaseline = 'middle';
    const T = (t: string, x: number, y: number, z: number, c = '#fff', a: CanvasTextAlign = 'left') => {
      g.font = `700 ${z}px ${SANS}, Arial, sans-serif`;
      g.textAlign = a;
      g.fillStyle = c;
      g.fillText(t, x, y);
    };
    T(tr('歡迎登機'), 26, 40, 30);
    T(tr('請選擇節目'), 26, 72, 17, '#9dbdd3');
    [
      [tr('電影'), '#a6483c', '#5e2230'],
      [tr('音樂'), '#3b6ea8', '#1f3560'],
      [tr('遊戲'), '#3f8f6d', '#1c4a45'],
      [tr('影集'), '#b98a3c', '#6b3f24'],
      [tr('兒童'), '#8a5aa6', '#432a66'],
      [tr('飛行地圖'), '#3a8ea3', '#1b4358'],
    ].forEach(([n, a, b], i) => {
      const x = 26 + (i % 3) * 200,
        y = 98 + ((i / 3) | 0) * ((H - 112) / 2),
        e = (H - 130) / 2,
        q = g.createLinearGradient(x, y, x + 188, y + e);
      q.addColorStop(0, a);
      q.addColorStop(1, b);
      g.fillStyle = q;
      g.beginPath();
      g.roundRect(x, y, 188, e, 10);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.14)';
      g.beginPath();
      g.arc(x + 150, y + 26, 44, 0, 7);
      g.fill();
      T(n, x + 16, y + e - 26, 25);
    });
    g.restore();
  }
  pick(o, d) {
    const h = super.pick(o, d);
    return h?.item?.act ? h : null;
  }
}
