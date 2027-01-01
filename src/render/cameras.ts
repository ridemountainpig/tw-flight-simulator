// Where the picture is taken from.
import { V, DEG, clamp, angle } from '../core/core';
import { rotate } from '../flight/physics';
import type { Sim } from '../main';
import type { AircraftType } from '../core/domain';
import { tr } from '../core/lang';
export const VIEWS = [
  ['cockpit', tr('駕駛艙')],
  ['chase', tr('機外跟隨')],
  ['wing', tr('客艙窗邊')],
  ['tail', tr('垂直尾翼')],
  ['gear', tr('起落架')],
  ['tower', tr('塔台')],
  ['flyby', tr('飛越')],
  ['show', tr('自動展示')],
  ['drone', tr('無人機')],
  ['walk', tr('下機走動')],
];
const AIR = {
    1: [tr('前方'), 0, -9, 64],
    2: [tr('主儀表'), 3, -29, 42],
    3: [tr('飛控面板'), 35, -18, 33],
    4: [tr('頂板'), 36, 57, 62, [-0.24, -0.28, -0.33]],
    5: [tr('中央台'), 42, -58, 54, [0, 0.02, -0.07]],
    6: [tr('飛行管理電腦'), 28, -47, 32, [0, 0.02, -0.07]],
    7: [tr('左窗'), -78, -6, 62],
    8: [tr('右側'), 62, -12, 62],
  },
  SMALL = {
    1: [tr('前方'), 5, -7, 64],
    2: [tr('主儀表'), 0, -27, 38],
    3: [tr('多功能螢幕'), 36, -24, 38],
    4: [tr('開關與鑰匙'), 10, -43, 42],
    5: [tr('油門與混合比'), 34, -46, 42],
    6: [tr('自動駕駛'), 20, -28, 26],
    7: [tr('左窗'), -82, -8, 66],
    8: [tr('右窗'), 70, -8, 66],
  };
const FIGHT = {
  1: [tr('前方'), 0, -9, 62],
  2: [tr('抬頭顯示器'), 0, -5, 27],
  3: [tr('左右螢幕'), 0, -31, 44],
  4: [tr('中央大螢幕'), 0, -39, 28],
  5: [tr('油門與左側面板'), -52, -52, 50],
  6: [tr('側桿與右側面板'), 52, -50, 50],
  7: [tr('左後方'), -118, -8, 66],
  8: [tr('右後方'), 118, -8, 66],
};
/** The helicopter's captain sits on the right, so everything shared is to the left. */
const HELI = {
  1: [tr('前方'), -2, -10, 66],
  2: [tr('主儀表'), 0, -30, 42],
  3: [tr('中央備用儀表'), -32, -27, 36],
  4: [tr('頂板'), 0, 68, 64, [0.46, -0.3, -0.3]],
  5: [tr('中央台'), -50, -52, 52],
  6: [tr('集體桿'), -52, -66, 52],
  7: [tr('左側'), -66, -10, 64],
  8: [tr('右窗'), 78, -8, 66],
};
/** Phone held upright: the captain's two screens sit just above the thumb controls with the horizon over them. */
const TALL = {
  AIR: [tr('前方'), 1, -21, 55],
  SMALL: [tr('前方'), 2, -17, 56],
  FIGHT: [tr('前方'), 0, -11, 66],
  HELI: [tr('前方'), 0, -22, 62],
};
/** Phone on its side: the same screens, between the thumb controls. */
const WIDE = {
    AIR: [tr('前方'), 6, -14, 46],
    SMALL: [tr('前方'), 6, -11, 50],
    FIGHT: [tr('前方'), 0, -14, 50],
    HELI: [tr('前方'), -2, -15, 52],
  },
  low = () => innerHeight < 500 && innerWidth > innerHeight;
const tall = () => innerWidth < innerHeight;
const box = (id: string) => document.getElementById(id).getBoundingClientRect(),
  shown = (id: string) => !document.getElementById(id).hidden && box(id).height > 0;
/** Phone held upright: whether a card lies in the lower half of the screen, as the lesson does. */
export const under = (id: string) => {
  if (!shown(id)) return false;
  const r = box(id);
  return r.top + r.height / 2 > innerHeight / 2;
};
/** Phone held upright: top and bottom of the part of the view that no card or button covers. */
export const gap = (): [number, number] => {
  const low = under('goal'),
    pad = innerHeight - 262;
  return [
    low || !shown('goal') ? Math.max(96, shown('hud') ? box('hud').bottom : 0) : box('goal').bottom,
    low ? (shown('radio') ? box('radio').top : box('goal').top) : pad,
  ];
};
/** Just outside the window of the seat, by type. */
const SEAT = {
  ATR72: [1.38, 0.32, -3.3],
  A320: [1.93, 0.68, -4.3],
  B737: [1.93, 0.68, -4.6],
  G650: [1.34, 0.3, 4.0],
  CJ4: [0.9, 0.25, 1.4],
  R44: [0.6, 0.3, 0.1],
  AH64: [0.62, 0.95, 0.4],
  CH47: [1.0, 0.1, 1.0],
  B350: [0.86, 0.34, 0.5],
  A350: [3.12, 0.75, -7.4],
  B787: [2.98, 0.75, -7],
  B777: [3.18, 0.75, -9.6],
  A380: [2.98, 3.3, -9.2],
};
const kind = (T: AircraftType) => (T.heli ? 'HELI' : T.mil ? 'FIGHT' : T.prop ? 'SMALL' : 'AIR');
export const quick = (T: AircraftType) => ({ HELI, FIGHT, SMALL, AIR })[kind(T)];
/** All views, from the pilot seat to the free drone, and how the mouse or a finger moves them. */
export class Cameras {
  base: any;
  last: any;
  sim: Sim;
  view: string;
  drone: any;
  foot: any;
  yaw: any;
  tilt: any;
  far: any;
  fov: any;
  off: any;
  goal: any;
  near: any;
  trail: any;
  spot: any;
  shake: any;
  /** Looking around from the control tower or the runway edge: set by the first drag, cleared by "back to the aircraft". fov is what the player zoomed to; until then the picture widens as the look moves away from the aircraft. */
  free: { a: number; e: number; fov?: number } | null = null;
  aimed = { a: 0, e: 0, fov: 40 };
  mag = 1;
  /** Direction and field of view from a fixed place: on the aircraft, or wherever the player has turned to. */
  from(e: ReturnType<typeof V>, p: ReturnType<typeof V>, fov: number) {
    const d = p.clone().sub(e).normalize(),
      q = this.free,
      own = clamp(fov / this.mag, 1.2, 75),
      to = { a: Math.atan2(d.x, -d.z), e: Math.asin(d.y) };
    if (!q) {
      this.aimed = { ...to, fov: own };
      return { F: d, fov: own };
    }
    const F = V(Math.sin(q.a) * Math.cos(q.e), Math.sin(q.e), -Math.cos(q.a) * Math.cos(q.e)),
      off = F.angleTo(d) / DEG,
      k = clamp((off - own * 0.5) / 24, 0, 1),
      wide = q.fov ?? own + (Math.max(own, 46) - own) * k * k * (3 - 2 * k);
    this.aimed = { a: q.a, e: q.e, fov: wide };
    return { F, fov: wide };
  }
  constructor(sim: Sim) {
    this.sim = sim;
    this.view = 'chase';
    this.reset();
    this.drone = { p: V(), yaw: 0, tilt: 0, fov: 50 };
    this.foot = { p: V(), yaw: 0, tilt: 0 };
  }
  /** How far the outside camera stays from the aircraft. */
  /** How much of the picture's width the menu's chart covers, from the left. */
  side = 0;
  away(T: AircraftType) {
    return (T.prop ? 11 : T.mil ? 15 : T.skids ? 9.5 : T.heli ? 16 : Math.max(T.span * 1.15, T.noseTip * 2.3)) * 1.15 * this.far;
  }
  showing() {
    return this.away(this.sim.f.type) * (innerWidth < innerHeight ? (this.sim.f.type.mil ? 1.68 : 1.6) : (1 - this.side) ** -0.62);
  }
  aside = 0;
  fresh = true;
  pulled = 1;
  /** The camera comes in at once when a building is in the way and drifts back out afterwards. */
  reach(k: number, dt: number, least: number) {
    k = Math.min(1, Math.max(least, k));
    return (this.pulled = k < this.pulled ? k : this.pulled + (k - this.pulled) * Math.min(1, dt * 2.5));
  }
  /** How far to each side of the first view the start screen may turn before a building comes between the camera and the aircraft. */
  arc: { key: string; lo: number; hi: number } | null = null;
  /** Share of the way out to the camera that is free of buildings, seen from the aircraft. a is the direction, e the slope of the line; below refuses every roof on the way, however far beneath the line. */
  open(p: ReturnType<typeof V>, a: number, R: number, e: number, below = false) {
    const A = this.sim.airport,
      n = Math.ceil(R / 2.5);
    if (!A || Math.hypot(p.x - A.d.c[0], p.z - A.d.c[1]) > 6000) return 1;
    const s = Math.sin(a),
      c = Math.cos(a),
      floor = p.y + 3;
    for (let i = 3; i <= n + 2; i++) {
      const l = (i / n) * R,
        r = A.roof(p.x + s * l, p.z - c * l, p.x, p.z);
      if (
        r > floor &&
        (below || r > p.y + Math.tan(Math.min(1.4, e - 0.3)) * l) /* a roof well below the line only shows at the lower edge */
      )
        return Math.min(1, Math.max(0, l - 4) / R);
    }
    return 1;
  }
  /** Keeps the start screen's camera where the player can see the aircraft: a drag stops at the buildings. */
  within(p: ReturnType<typeof V>, a: number, R: number) {
    const key = [p.x, p.z, R, this.base].map((q) => Math.round(q * 10)).join();
    if (this.arc?.key !== key) {
      const free = (q: number) => [-0.1, 0, 0.1].every((w) => this.open(p, this.base + Math.PI + q + w, R, 0, true) === 1),
        go = (s: number) => {
          let q = 0;
          while (q < 3.15 && free(s * (q + 0.05))) q += 0.05;
          return q;
        };
      this.arc = { key, lo: -go(-1), hi: go(1) };
    }
    const { lo, hi } = this.arc;
    if (hi - lo > 6.2) return a;
    const d = a - this.base - Math.PI;
    return this.base + Math.PI + clamp(d, lo, hi);
  }
  reset() {
    this.free = null;
    this.mag = 1;
    this.pulled = 1;
    this.aside = 0;
    this.fresh = true;
    this.yaw = 0;
    this.tilt = 0;
    this.far = 1;
    this.fov = 62;
    this.off = V();
    this.goal = null;
    this.near = null;
    this.trail = null;
    this.spot = null;
    this.shake = V();
  }
  set(v: string) {
    const s = this.sim,
      f = s.f;
    if (v === 'walk' && (!f.onGround || f.gs > 1)) {
      s.note(tr('停下來才能下機'));
      return false;
    }
    this.view = v;
    this.reset();
    this.fov = v === 'cockpit' ? (innerWidth < innerHeight ? 78 : 62) : v === 'wing' ? (innerWidth < innerHeight ? 78 : 68) : 48;
    if (v === 'cockpit') this.look(1, true);
    if (v === 'wing' && innerWidth < innerHeight) this.yaw = -9;
    if (v === 'walk' || v === 'drone') {
      const T = f.type,
        k = rotate(f.q, [T.small ? 4 : T.span * 0.45, 0, T.noseTip + (T.small ? 2 : 6)]),
        o = v === 'walk' ? this.foot : this.drone;
      o.p.set(f.p[0] + k[0], f.p[1] + (v === 'drone' ? 8 : 0), f.p[2] + k[2]);
      o.yaw = Math.atan2(-k[0], k[2]);
      o.tilt = v === 'walk' ? 2 * DEG : -8 * DEG;
    }
    return true;
  }
  look(n: number, now?: boolean) {
    const T = this.sim.f.type,
      up = n === 1 && (tall() || low()) && (tall() ? TALL : WIDE)[kind(T)],
      q = up || quick(T)[n];
    if (!q) return;
    this.near = null;
    this.goal = { yaw: q[1], tilt: q[2], fov: q[3] * (tall() && !up ? 1.25 : 1), off: V(...(q[4] ?? [0, 0, 0])) };
    if (now) {
      this.yaw = q[1];
      this.tilt = q[2];
      this.fov = this.goal.fov;
      this.off.copy(this.goal.off);
      this.goal = null;
    }
    return q[0];
  }
  /** Leans in until one screen fills the picture, or back out if it already does. */
  lean(o) {
    const e = this.sim.pit.eye;
    if (this.near?.o === o) {
      this.goal = this.near.back;
      this.near = null;
      return false;
    }
    const c = V().setFromMatrixPosition(o.m).sub(e),
      D = c.length(),
      wide = o.w,
      high = o.h,
      a = innerWidth / innerHeight,
      room = tall() ? 0.72 : 0.8,
      back = this.near?.back ?? { yaw: this.yaw, tilt: this.tilt, fov: this.fov, off: this.off.clone() };
    const fov = clamp((2 * Math.atan(Math.max(high / room, wide / a / 0.96) / 2 / D)) / DEG, 7, 60),
      lift = tall() ? fov * 0.1 : 0;
    this.near = { o, back };
    this.goal = { yaw: Math.atan2(-c.x, c.z) / DEG, tilt: Math.asin(c.y / D) / DEG - lift, fov, off: V() };
    return true;
  }
  /** Turns the pilot's head to a point in the cockpit. */
  gaze(at, fov = 46) {
    const e = this.sim.pit.eye,
      d = V(at.x - e.x, at.y - e.y, at.z - e.z),
      up = d.y > 0.2;
    const off = up ? (this.sim.f.type.heli ? V(0.3, -0.24, -0.3) : V(-0.2, -0.2, -0.15)) : V();
    d.sub(off);
    this.goal = {
      yaw: Math.atan2(-d.x, d.z) / DEG,
      tilt: Math.asin(d.y / d.length()) / DEG + this.clear(fov * 1.25),
      fov: fov * (tall() ? 1.25 : 1),
      off,
    };
  }
  /** Phone held upright: the control is shown in the middle of what the cards leave free. */
  clear(fov: number) {
    const g = document.getElementById('goal');
    if (!tall() || !this.sim.coarse || !g || g.hidden) return 0;
    const [a, b] = gap(),
      y = (a + b) / 2,
      k = clamp((y / innerHeight) * 2 - 1, -0.6, 0.6);
    return Math.atan(k * Math.tan((fov / 2) * DEG)) / DEG;
  }
  get fixed() {
    return this.view === 'tower' || this.view === 'flyby';
  }
  drag(dx: number, dy: number) {
    if (this.fixed) {
      const q = (this.free ??= { a: this.aimed.a, e: this.aimed.e }),
        k = ((this.aimed.fov * DEG) / innerHeight) * 1.3;
      q.a -= (dx * k) / Math.max(0.3, Math.cos(q.e));
      q.e = clamp(q.e + dy * k, -1.2, 1.35);
      return;
    }
    if (this.view === 'drone' || this.view === 'walk') {
      const o = this.view === 'walk' ? this.foot : this.drone;
      o.yaw -= dx * 0.004;
      o.tilt = clamp(o.tilt + dy * 0.004, -1.4, 1.4);
      return;
    }
    this.goal = null;
    this.near = null;
    const k = this.view === 'cockpit' || this.view === 'wing' ? this.fov / 420 : 0.28;
    this.yaw -= dx * k * (this.view === 'cockpit' || this.view === 'wing' ? 1 : -1);
    this.tilt = clamp(this.tilt + dy * k * (this.view === 'cockpit' || this.view === 'wing' ? 1 : 0.8), -85, 85);
  }
  zoom(d: number) {
    if (this.fixed) {
      if (this.free) this.free.fov = clamp(this.aimed.fov * Math.exp(d * 0.001), 1.2, 75);
      else this.mag = clamp(this.mag * Math.exp(-d * 0.001), 0.2, 6);
      return;
    }
    if (this.view === 'chase' || this.view === 'show') this.far = clamp(this.far * Math.exp(d * 0.001), 0.35, 8);
    else if (this.view === 'drone') this.drone.fov = clamp(this.drone.fov * Math.exp(d * 0.0008), 12, 90);
    else {
      this.goal = null;
      this.fov = clamp(this.fov * Math.exp(d * 0.0008), 14, 95);
    }
  }
  move(x: number, y: number, z: number, dt: number, fast: boolean) {
    const w = this.view === 'walk',
      o = w ? this.foot : this.drone,
      v = (w ? 3.2 : 22) * (fast ? 3 : 1) * dt,
      s = Math.sin(o.yaw),
      c = Math.cos(o.yaw);
    o.p.x += (s * z + c * x) * v;
    o.p.z += (-c * z + s * x) * v;
    if (!w) o.p.y += y * v;
  }
  /** Camera for this moment. f is a Flight or a replayed one. */
  get(f, dt: number) {
    const s = this.sim,
      T = s.f.type,
      v = this.view,
      p = V(...f.p),
      u = (b) => {
        const r = rotate(f.q, b);
        return V(p.x + r[0], p.y + r[1], p.z + r[2]);
      },
      dir = (b: number[]) => V(...rotate(f.q, b));
    if (this.goal) {
      const g = this.goal,
        k = Math.min(1, dt * 6);
      this.yaw += (angle((g.yaw - this.yaw) * DEG) / DEG) * k;
      this.tilt += (g.tilt - this.tilt) * k;
      this.fov += (g.fov - this.fov) * k;
      this.off.lerp(g.off, k);
      if (Math.abs(g.tilt - this.tilt) + Math.abs(g.yaw - this.yaw) < 0.2) this.goal = null;
    }
    const jolt = (f.buffet ?? 0) * 0.012 + (f.onGround ? Math.min(1, (f.gs ?? 0) / 70) * 0.0016 : 0) + (s.bump ?? 0),
      t = s.ui.replaying ? f.time : s.time;
    this.shake.set(Math.sin(t * 41) * jolt, Math.sin(t * 53 + 1) * jolt, 0);
    const Y = this.yaw * DEG,
      X = this.tilt * DEG;
    if (v === 'cockpit') {
      const e = V(...T.eye)
        .add(this.off)
        .add(this.shake);
      const F = dir([-Math.sin(Y) * Math.cos(X), Math.sin(X), Math.cos(Y) * Math.cos(X)]),
        U = dir([Math.sin(Y) * Math.sin(X), Math.cos(X), -Math.cos(Y) * Math.sin(X)]);
      return { eye: u([e.x, e.y, e.z]), F, U, fov: this.fov, near: 1.2, cabin: true };
    }
    if (v === 'wing') {
      // from a seat: the light aircraft's own cabin, or a window row behind the wing
      const a = (T.mil ? -122 : T.prop ? -74 : T.skids ? -66 : T.heli ? 76 : -54) * DEG + Y,
        F = [-Math.sin(a) * Math.cos(X - 0.08), Math.sin(X - 0.08), Math.cos(a) * Math.cos(X - 0.08)],
        U = [Math.sin(a) * Math.sin(X - 0.08), Math.cos(X - 0.08), -Math.cos(a) * Math.sin(X - 0.08)];
      if (T.small)
        return {
          eye: u(T.skids ? [0.3, 0.38, -0.02] : T.heli ? [-0.62, 0.22, 0.05] : T.eye),
          F: dir(F),
          U: dir(U),
          fov: this.fov,
          near: 1.2,
          cabin: true,
        };
      const [x, y, z] = SEAT[T.base ?? T.id];
      return { eye: u([F[0] < -0.02 ? -x : x, y, z]), F: dir(F), U: dir(U), fov: this.fov, near: 0.4, window: true };
    }
    if (v === 'tail') {
      const h = T.heli
          ? 1.5
          : T.mil
            ? 4
            : T.prop
              ? 2.4
              : T.turbo && !T.light
                ? 8.4
                : T.biz
                  ? 5.6
                  : T.id === 'A380'
                    ? 14
                    : T.wide
                      ? 10.5
                      : 7.6,
        z = T.tailZ - (T.heli ? -3.4 : T.mil ? 1.6 : T.prop ? 0.4 : T.wide ? 6 : 4),
        a = Y;
      return {
        eye: u([0, h, z]),
        F: dir([-Math.sin(a) * Math.cos(X - 0.18), Math.sin(X - 0.18), Math.cos(a) * Math.cos(X - 0.18)]),
        U: dir([0, 1, 0]),
        fov: this.fov,
        near: 0.5,
      };
    }
    if (v === 'gear') {
      const k = T.small ? 1 : 1.6,
        e = u([T.mains[0][0] * 1.7 + k, T.groundY + (T.small ? 0.8 : 2.1), T.mains[0][1] - 5 * k]),
        F = dir([-0.32 - Math.sin(Y), -0.08 + X, Math.cos(Y)]);
      return { eye: e, F, U: dir([0, 1, 0]), fov: this.fov, near: 0.3 };
    }
    if (v === 'tower') {
      const a = s.airport?.tower ?? [p.x, p.y + 60, p.z + 400],
        e = V(...a),
        d = e.distanceTo(p),
        g = this.from(e, p, clamp((2 * Math.atan((T.span * Math.max(1.05, (0.72 * innerHeight) / innerWidth)) / d)) / DEG, 1.5, 55)),
        out = Math.hypot(g.F.x, g.F.z) || 1;
      e.x += (g.F.x / out) * 11;
      e.z += (g.F.z / out) * 11;
      /* at the rail on the side the player looks to, so the roof stays out of the picture */ return {
        eye: e,
        F: g.F,
        U: V(0, 1, 0),
        fov: g.fov,
        near: 2,
        sight: V(p.x, p.y + 1, p.z),
      };
    }
    if (v === 'flyby') {
      if (!this.spot || this.spot.distanceTo(p) > 900 + (f.gs ?? 0) * 3) {
        const g = Math.atan2(f.fwd?.[0] ?? 0, -(f.fwd?.[2] ?? -1)),
          a = (f.gs ?? 0) < 8 ? -T.span * 1.1 : 120 + (f.gs ?? 0) * 4,
          side = Math.random() < 0.5 ? 1 : -1;
        this.spot = V(p.x + Math.sin(g) * a + Math.cos(g) * 45 * side, 0, p.z - Math.cos(g) * a + Math.sin(g) * 45 * side);
        this.spot.y = Math.max(s.terrain.ground(this.spot.x, this.spot.z) + 2.5, p.y - 12);
      }
      const d = this.spot.distanceTo(p),
        g = this.from(this.spot, p, clamp((2 * Math.atan((T.span * 1.1) / d)) / DEG, 6, 60));
      return { eye: this.spot.clone(), F: g.F, U: V(0, 1, 0), fov: g.fov, near: 0.8 };
    }
    if (v === 'drone' || v === 'walk') {
      const o = v === 'walk' ? this.foot : this.drone,
        g = s.terrain.ground(o.p.x, o.p.z);
      if (v === 'walk') o.p.y = g + 1.7;
      else o.p.y = Math.max(o.p.y, g + 0.6);
      return {
        eye: o.p.clone(),
        F: V(Math.sin(o.yaw) * Math.cos(o.tilt), Math.sin(o.tilt), -Math.cos(o.yaw) * Math.cos(o.tilt)),
        U: V(0, 1, 0),
        fov: v === 'walk' ? 60 : o.fov,
        near: 0.25,
      };
    }
    const M = v === 'show' && s.mode === 'menu',
      R = M ? this.showing() : this.away(T) * (innerWidth < innerHeight ? 1.7 : 1),
      h = Math.atan2(dir([0, 0, 1]).x, -dir([0, 0, 1]).z);
    if (this.trail === null) this.trail = h;
    if (M) {
      this.base ??= this.trail;
      this.trail = this.base + Math.sin(s.time * 0.05) * 0.3;
    } else if (v === 'show') this.trail += dt * 0.07;
    else this.trail += angle(h - this.trail) * Math.min(1, dt * 1.6);
    if (v === 'chase') {
      /* a stand board between the camera and the aircraft: look past it */ let to = 0;
      if (f.onGround)
        for (const o of s.airport?.posted ?? []) {
          const X = o[0] - p.x,
            Z = o[2] - p.z,
            a = h - Y + Math.PI,
            on = X * Math.sin(a) - Z * Math.cos(a),
            off = X * Math.cos(a) + Z * Math.sin(a),
            l = Math.abs(off);
          if (on < 2 || on > R + 2 || l > 6.6) continue;
          const side = l < 1.5 && this.aside ? Math.sign(this.aside) : off > 0 ? -1 : 1; /* turn away from it */
          to = side * Math.min(0.6, (6.6 + (side * off > 0 ? l : -l)) / on);
          break;
        }
      this.aside += (to - this.aside) * Math.min(1, dt * 2 + (this.fresh ? 1 : 0));
      this.fresh = false;
    }
    let a = this.trail - Y + Math.PI + (v === 'chase' ? this.aside : 0);
    if (M) {
      const b = this.within(p, a, R);
      this.yaw += (a - b) / DEG;
      a = b;
    }
    const e = clamp((M ? 5 : v === 'show' ? 9 + Math.sin(t * 0.05) * 6 : 10) + this.tilt, -8, 85) * DEG,
      K =
        M || p.y - s.terrain.ground(p.x, p.z) < 60
          ? this.reach(this.open(p, a, R * Math.cos(e), e), M ? 1 : dt, Math.max(0.3, (T.noseTip * 1.2) / R)) * R
          : R,
      E = V(p.x + Math.sin(a) * K * Math.cos(e), p.y + Math.sin(e) * K + (T.small ? 0.5 : 1.5), p.z - Math.cos(a) * K * Math.cos(e)),
      g = s.terrain.ground(E.x, E.z) + 1.3;
    if (E.y < g) E.y = g;
    const aim = p
      .clone()
      .add(V(0, T.small ? 0.4 : 1, 0))
      .sub(E);
    if (M) {
      aim.y -= Math.hypot(aim.x, aim.z) * (innerWidth < innerHeight ? 0.17 : this.side ? 0.09 : 0.13);
      /* the chart covers the left of the picture: the aircraft stands in the middle of the rest */ if (this.side)
        aim.applyAxisAngle(V(0, 1, 0), Math.atan((this.side * Math.tan(20 * DEG) * innerWidth) / innerHeight));
    }
    return { eye: E, F: aim, U: V(0, 1, 0), fov: M ? (innerWidth < innerHeight ? 58 : 40) : 46, near: 1 };
  }
}
