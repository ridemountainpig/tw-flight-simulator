// The other aircraft in the air: airliners crossing the island, arrivals and departures, island hoppers, and those that pass close to the person's own aircraft.
import { THREE, V, DEG, FT, NM, clamp, angle, material, OVER } from '../core/core';
import * as S from '../render/shaders';
import { AIRPORTS, at } from './airport';
import { TYPES } from '../flight/types';
import { highest } from '../flight/nav';
import { KINDS } from '../audio/words';
import { airlineOf, flightFor } from './airlines';
import { CONTROL, CONTROL_ON, alt, unitOf } from '../flight/atc';
import { Plane, type Traffic } from './traffic';
import type { Sim } from '../main';
import type { AircraftType, RunwayEnd, Vec } from '../core/domain';
import { tr } from '../core/lang';
import { REGION } from '../core/region';
const hyp = Math.hypot,
  any = <T>(l: T[]): T => l[Math.floor(Math.random() * l.length)],
  toward = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by)),
  ahead = (h: number): [number, number] => [Math.sin(h), -Math.cos(h)];
/** Which way flights leave for, degrees. In Japan JP is the west of the country and NJ the north. */
const WAY =
    REGION.id === 'jp'
      ? { JP: 255, NJ: 10, KR: 280, HK: 245, SE: 225, PH: 215, CN: 275, TW: 240, US: 55, EU: 330, HOME: 0 }
      : { JP: 45, KR: 18, HK: 245, SE: 212, PH: 178, CN: 318, US: 62, EU: 268, HOME: 0 },
  /** Airports with jets coming and going all day, and those that turboprops link. */
  MAJOR = REGION.id === 'jp' ? ['RJTT', 'RJAA'] : ['RCTP', 'RCTP', 'RCSS', 'RCKH', 'RCMQ'],
  LOCAL = REGION.id === 'jp' ? [] : ['RCSS', 'RCQC', 'RCFN', 'RCYU', 'RCKH', 'RCMQ', 'RCNN', 'RCKU'],
  GLIDE = Math.tan(3 * DEG),
  STEP = 1000 * FT,
  POINTS = 44,
  GAP = 520;
const jet = (T: AircraftType) => !T.turbo && !T.prop,
  level = (y: number) => Math.round(y / STEP) * STEP;
/** True airspeed it flies at a height, m/s. */
export const pace = (T: AircraftType, y: number) =>
  T.light
    ? 55
    : T.turbo
      ? y < 1500
        ? 98
        : 136
      : y < 1500
        ? 108
        : y < 3000
          ? 108 + (y - 1500) * 0.021
          : y < 9000
            ? 140 + (y - 3000) * 0.0153
            : 232;
const cruiseOf = (T: AircraftType) => (T.turbo ? 3960 + Math.floor(Math.random() * 4) * 610 : 9450 + Math.floor(Math.random() * 7) * 305);
const typeFor = (y: number) =>
  y < 2600
    ? any(['ATR72', 'ATR72', 'B350', 'CJ4'])
    : y < 5800
      ? any(['ATR72', 'ATR72', 'A320', 'A321', 'B737', 'CJ4'])
      : any(['A321', 'A321', 'B737', 'A320', 'A350', 'A350', 'B777', 'B787', 'B777', 'A321', 'G650', 'A380']);

/** Keeps the other aircraft in the air around the person: adds, moves, draws and removes them. */
export class Sky {
  sim: Sim;
  T: Traffic;
  wait = 0;
  talk = 14;
  look = 0;
  trails: { mesh: THREE.Mesh; g: THREE.BufferGeometry; pos: Float32Array; dir: Float32Array; look: Float32Array }[] = [];
  dots: { mesh: THREE.Points; g: THREE.BufferGeometry; pos: Float32Array; a: Float32Array };
  tone = { value: V(0.8, 0.8, 0.8) };
  dark = { value: V(0.2, 0.2, 0.2) };
  constructor(T: Traffic) {
    this.T = T;
    this.sim = T.sim;
  }
  get list(): Plane[] {
    return this.T.list.filter((q) => q.sky);
  }
  get most() {
    return this.sim.small ? 5 : 9;
  }
  /** Puts a new one in the air. */
  put(id: string, callsign: string, p: Vec, h: number, want: number, more: any = {}) {
    const q = new Plane(id, 0, callsign);
    Object.assign(
      q,
      {
        p: [...p],
        heading: h,
        hdg: h,
        want,
        gs: pace(q.type, p[1]),
        vy: 0,
        state: 'cruise',
        sky: true,
        parked: false,
        onGround: false,
        power: 0.7,
        life: 0,
        seed: Math.random() * 1.2,
      },
      more,
    );
    q.f.gear = 0;
    Object.assign(q.lights, { strobe: true, beacon: true });
    q.v = [Math.sin(h) * q.gs, 0, -Math.cos(h) * q.gs];
    this.T.add(q);
    return q;
  }
  /** Takes over an aircraft that has climbed away from an airport and sends it on to where it is going. */
  leave(q: Plane) {
    const via = any((airlineOf(q.callsign)?.via ?? 'JP HK').split(' ')),
      home = this.T.d?.icao,
      to = via === 'HOME' ? any(AIRPORTS.filter((a) => a.icao !== home)) : null,
      [x, z] = ahead(WAY[via] * DEG);
    Object.assign(q, {
      sky: true,
      state: 'cruise',
      end: null,
      around: false,
      want: q.type.light ? 1500 : cruiseOf(q.type),
      hdg: q.heading,
      to: to ? [to.x, to.z] : [q.p[0] + x * 4e5, q.p[2] + z * 4e5],
      life: 0,
      seed: Math.random() * 1.2,
      out: true,
    });
    q.f.gear = q.f.flap = 0;
  }
  /** Starts an arrival out of sight and lets it fly to the final approach of a runway. False when no way in is clear of the mountains. */
  bring(q: Plane, end: RunwayEnd, eye: { x: number; z: number }) {
    const T = q.type,
      D = 17000,
      J = at(end.f, -D),
      others = this.T.list.filter((o) => o.state === 'inbound' || o.state === 'final').map((o) => o.dist);
    let best = null;
    for (let i = 0; i < 14; i++) {
      const R = 26000 + Math.random() * 34000,
        h = end.h + (Math.random() - 0.5) * 150 * DEG,
        [dx, dz] = ahead(h),
        p = [J[0] - dx * R, J[1] - dz * R],
        far = hyp(p[0] - eye.x, p[1] - eye.z),
        rem = R + D,
        y = end.elevation + Math.min(T.turbo ? 3000 : 4300, rem * GLIDE * 0.93);
      if (far < 25000 || others.some((d) => Math.abs(d - rem) < 15000)) continue;
      if (highest(this.sim.terrain, p, J, 2000) + 300 > end.elevation + D * GLIDE) {
        const mid = [(p[0] + J[0]) / 2, (p[1] + J[1]) / 2];
        if (
          highest(this.sim.terrain, p, mid, 2000) + 350 > end.elevation + (D + R / 2) * GLIDE ||
          highest(this.sim.terrain, mid, J, 2000) + 300 > end.elevation + D * GLIDE
        )
          continue;
      }
      if (!best || far < best.far) best = { p, h, y, rem, far };
    }
    if (!best) return false;
    Object.assign(q, {
      sky: true,
      state: 'inbound',
      end,
      p: [best.p[0], best.y, best.p[1]],
      heading: best.h,
      hdg: best.h,
      want: best.y,
      dist: best.rem,
      gs: pace(T, best.y),
      vy: 0,
      life: 0,
      power: 0.4,
      seed: Math.random() * 1.2,
      off: false,
    });
    q.f.gear = 0;
    q.f.flap = 0;
    return true;
  }
  /** Someone new, chosen by where the person is. */
  spawn(eye: { x: number; z: number }) {
    const sim = this.sim,
      f = sim.f,
      own = sim.live && !f.onGround,
      P = own ? f.p : [eye.x, 0, eye.z],
      T = sim.terrain,
      L = this.list,
      n = (k: string) => L.filter((q) => q.kind === k).length,
      high = own && f.p[1] > 1100;
    const r = Math.random(),
      kind = high
        ? n('meet') < 1 && r < 0.45
          ? 'meet'
          : n('same') < 1 && r < 0.6
            ? 'same'
            : n('cross') < 1 && r < 0.72
              ? 'cross'
              : r < 0.86
                ? 'over'
                : r < 0.93
                  ? 'line'
                  : 'local'
        : r < 0.45
          ? 'over'
          : r < 0.75
            ? 'line'
            : 'local';
    const clear = (p: number[], h: number, y: number) =>
        highest(T, p, [p[0] + Math.sin(h) * 6e4, p[1] - Math.cos(h) * 6e4], 1200) + 450 < y,
      apart = (y: number) =>
        !L.some((q) => Math.abs(q.p[1] - y) < 200 && Math.abs((q.want ?? 0) - y) < 200 && hyp(q.p[0] - P[0], q.p[2] - P[2]) < 45000);
    const course = (h: number, y: number, tau: number, side: number, on: number, v: number) => {
      const [dx, dz] = ahead(h),
        c = own ? [P[0] + f.v[0] * tau, P[2] + f.v[2] * tau] : [P[0], P[2]],
        [ox, oz] = own ? ahead(f.heading) : [0, 0];
      return [c[0] + ox * on - dx * v * tau - dz * side, c[1] + oz * on - dz * v * tau + dx * side];
    };
    if (kind === 'over') {
      const id = typeFor(9e3),
        F = flightFor(id),
        h = (any([22, 205, 58, 240, 200, 25, 330, 95, 270]) + Math.random() * 14 - 7) * DEG,
        v = 235;
      let y = 0;
      for (let i = 0; i < 8; i++) {
        y = (29 + Math.floor(Math.random() * 11)) * STEP;
        if (apart(y) && !(own && Math.abs(f.p[1] - y) < 550)) break;
        y = 0;
      }
      if (!y) return;
      const tau = (34000 + Math.random() * 12000) / (v + (own ? hyp(f.v[0], f.v[2]) * 0.3 : 0)),
        p = course(h, y, tau, (Math.random() - 0.5) * 22000, 0, v);
      if (hyp(p[0] - P[0], p[1] - P[2]) < 26000) return;
      return this.put(id, F.callsign, [p[0], y, p[1]], h, y, { kind });
    }
    if (kind === 'meet' || kind === 'cross' || kind === 'same') {
      const sg = Math.random() < 0.55 ? 1 : -1;
      let y = level(f.p[1] + f.v[1] * 60) + sg * STEP * (kind === 'cross' ? 2 : any([1, 1, 2]));
      if (y < 900) y = level(f.p[1]) + STEP;
      const id = typeFor(y),
        ty = TYPES[id];
      if (y > (ty.turbo ? 7600 : 12200) || !apart(y)) return;
      let v = pace(ty, y);
      const g = hyp(f.v[0], f.v[2]),
        F = flightFor(id);
      if (g < 25) return;
      if (kind === 'same') {
        const w = Math.random() < 0.5 ? 1 : -1,
          quick = v - g > 9 || (Math.abs(v - g) <= 9 && Math.random() < 0.6);
        v = clamp(v, quick ? g + 16 : g - 45, quick ? g + 34 : g - 14);
        const p = course(f.heading, y, 0, w * (1300 + Math.random() * 2300), quick ? -7500 : 21000, v);
        if (!clear(p, f.heading, y)) return;
        return this.put(id, F.callsign, [p[0], y, p[1]], f.heading, y, { kind, gs: v, keep: v });
      }
      const h =
          f.heading +
          (kind === 'meet' ? Math.PI + (Math.random() - 0.5) * 0.24 : (Math.random() < 0.5 ? 1 : -1) * (65 + Math.random() * 50) * DEG),
        tau = kind === 'meet' ? 31000 / (v + g) : 140,
        p = course(
          h,
          y,
          tau,
          kind === 'meet' ? (Math.random() < 0.5 ? 1 : -1) * (1100 + Math.random() * 2600) : 0,
          kind === 'cross' ? 3000 + Math.random() * 5000 : 0,
          v,
        );
      if (hyp(p[0] - P[0], p[1] - P[2]) < 18000 || !clear(p, h, y)) return;
      return this.put(id, F.callsign, [p[0], y, p[1]], h, y, { kind });
    }
    if (kind === 'line') {
      // on the way to or from one of the larger airports that the person is not at
      const a = any(AIRPORTS.filter((q) => MAJOR.includes(q.icao) && hyp(q.x - P[0], q.z - P[2]) > 34000));
      if (!a) return;
      const id = any(['A321', 'A321', 'B737', 'A320', 'A350', 'B787', 'B777']),
        F = flightFor(id, a.icao),
        via = any((F.line?.via ?? 'JP').split(' ')),
        [dx, dz] = ahead((WAY[via] + Math.random() * 16 - 8) * DEG),
        arr = Math.random() < 0.55,
        cr = cruiseOf(TYPES[id]);
      const spots = [];
      for (let d = 14000; d < 170000; d += 6000) {
        const x = a.x + dx * d,
          z = a.z + dz * d,
          l = hyp(x - P[0], z - P[2]);
        if (l > 24000 && l < 46000) spots.push(d);
      }
      if (!spots.length) return;
      const d = any(spots),
        y = Math.min(cr, arr ? 500 + d * GLIDE * 0.95 : 300 + d * 0.085),
        h = Math.atan2(dx, -dz) + (arr ? Math.PI : 0),
        p = [a.x + dx * d, a.z + dz * d];
      if (highest(T, p, [p[0] + Math.sin(h) * 2e4, p[1] - Math.cos(h) * 2e4], 1200) + 500 > y) return;
      return this.put(id, F.callsign, [p[0], y, p[1]], h, arr ? 900 : cr, {
        kind,
        to: arr ? [a.x, a.z] : [a.x + dx * 4e5, a.z + dz * 4e5],
        port: arr ? a.icao : null,
        out: !arr,
      });
    }
    const L2 = AIRPORTS.filter((q) => LOCAL.includes(q.icao)),
      a = any(L2),
      b = any(L2);
    if (!a || !b) return;
    const l = hyp(b.x - a.x, b.z - a.z);
    if (l < 60000) return;
    const spots = [];
    for (let s = 15000; s < l - 30000; s += 5000) {
      const k = hyp(a.x + ((b.x - a.x) * s) / l - P[0], a.z + ((b.z - a.z) * s) / l - P[2]);
      if (k > 24000 && k < 45000) spots.push(s);
    }
    if (!spots.length) return;
    const s = any(spots),
      h = Math.atan2(b.x - a.x, -(b.z - a.z)),
      p = [a.x + ((b.x - a.x) * s) / l, a.z + ((b.z - a.z) * s) / l],
      y = level(Math.min(5180, Math.max(3350, highest(T, p, [b.x, b.z], 2000) + 700)));
    if (highest(T, p, [b.x, b.z], 1500) + 400 > y || !apart(y)) return;
    const F = flightFor('ATR72', b.icao);
    return this.put('ATR72', F.callsign, [p[0], y, p[1]], h, y, { kind, to: [b.x, b.z], port: b.icao });
  }
  /** One step of an aircraft in the air. */
  step(q: Plane, dt: number) {
    const T = q.type,
      sim = this.sim,
      f = sim.f,
      end = q.end;
    let to = q.hdg,
      want = q.want,
      sink = T.turbo ? 7 : 11;
    q.life += dt;
    if (q.state === 'inbound') {
      const x = q.p[0] - end.x,
        z = q.p[2] - end.z,
        a = -(x * end.f.dx + z * end.f.dz),
        b = -x * end.f.dz + z * end.f.dx,
        off = Math.abs(angle(q.heading - end.h)),
        J = at(end.f, -(17000 + Math.min(5000, Math.abs(b) * 0.3))),
        l = hyp(J[0] - q.p[0], J[1] - q.p[2]);
      q.join ||= Math.abs(b) < 3400 || l < 3000;
      q.dist = q.join ? Math.max(a, 100) + Math.abs(b) * 0.3 : l + 17000;
      to = q.join ? end.h - clamp(b / 2600, -1, 1) * 48 * DEG : Math.atan2(J[0] - q.p[0], -(J[1] - q.p[2]));
      const floor = -T.groundY - T.give;
      want = Math.min(q.want, end.elevation + floor + (q.dist + 330) * GLIDE);
      sink = 14;
      if (q.join && Math.abs(b) < 60 && off < 2.5 * DEG && a > 4000) {
        q.sky = false;
        q.state = 'final';
        q.dist = a;
        q.side = b;
        q.high = q.p[1] - (end.elevation + floor + (a + 330) * GLIDE);
        q.lights.landing = true;
        return;
      }
      const near = sim.live && !f.onGround && hyp(q.p[0] - f.p[0], q.p[2] - f.p[2]) < 5500 && Math.abs(q.p[1] - f.p[1]) < 330;
      if (near || (q.join && a < 7000)) {
        this.T.taken?.delete(q.goal);
        this.leave(q);
        q.want = Math.max(1830, f.p[1] + 700);
        if (near) sim.atc.chatter?.(`${q.callsign}, climb and maintain ${alt(level(q.want))}.`, 'app');
        return;
      }
    } else if (q.to) {
      const x = q.to[0] - q.p[0],
        z = q.to[1] - q.p[2],
        l = hyp(x, z);
      if (l < 1500) {
        q.hdg = q.heading;
        q.to = null;
      } else to = q.vector > 0 ? q.hdg : Math.atan2(x, -z);
      if (q.port) {
        want = q.told ? Math.min(q.want, Math.max(q.cap ?? 0, 500 + l * GLIDE * 0.95)) : Math.min(q.want, q.p[1], 500 + l * GLIDE * 0.95);
        if (l < 9000 && !(q.vector > 0)) {
          const e = sim.E?.eye;
          if (!e || hyp(q.p[0] - e.x, q.p[2] - e.z) > 23000) {
            q.state = 'gone';
            return;
          }
          q.port = null;
          q.to = null;
          q.hdg = q.heading;
          q.want = Math.max(2440, q.p[1]);
        }
      }
    }
    if (q.vector > 0) q.vector -= dt;
    // high ground ahead: climb, or go round it
    if (q.state !== 'inbound' && q.p[1] < 5200 && (q.eyes = (q.eyes ?? 0) - dt) <= 0) {
      q.eyes = 2.5;
      const top = (h: number) => {
        const [dx, dz] = ahead(h);
        let m = 0;
        for (const s of [0, 2500, 5000, 8000, 11500, 15000])
          m = Math.max(m, this.sim.terrain.ground(q.p[0] + dx * s, q.p[2] + dz * s) + 450 - ((Math.max(0, q.vy) * s) / q.gs) * 0.6);
        return m;
      };
      q.over = top(to);
      q.dodge = 0;
      q.lift = this.sim.terrain.ground(q.p[0] + Math.sin(q.heading) * q.gs * 3, q.p[2] - Math.cos(q.heading) * q.gs * 3) + 260 > q.p[1];
      if (q.over > q.p[1] + 60) {
        let least = q.over;
        for (const k of [0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.4, -2.4]) {
          const m = top(to + k);
          if (m < least) {
            least = m;
            q.dodge = k;
          }
          if (m < q.p[1]) break;
        }
      }
    }
    if (q.state !== 'inbound') {
      to += q.dodge ?? 0;
      if (q.p[1] < 5200) want = Math.max(want, q.dodge ? 0 : (q.over ?? 0), q.floor ?? 0);
    }
    // keeps clear of the person's own aircraft
    if (sim.live && !f.onGround && q.state !== 'inbound' && (q.watch = (q.watch ?? 0) - dt) <= 0) {
      q.watch = 0.6;
      const r = [0, 1, 2].map((i) => q.p[i] - f.p[i]),
        v = [0, 1, 2].map((i) => q.v[i] - f.v[i]),
        t = clamp(-(r[0] * v[0] + r[2] * v[2]) / (v[0] ** 2 + v[2] ** 2 || 1), 0, 80),
        dh = r[1] + v[1] * t;
      q.shy =
        hyp(r[0], r[2]) < 16000 && hyp(r[0] + v[0] * t, r[2] + v[2] * t) < 1500 && Math.abs(dh) < 290
          ? r[1] >= 0 || f.agl < 900
            ? 1
            : -1
          : 0;
      if (q.shy) q.shyTo = f.p[1] + f.v[1] * t + q.shy * 330;
    }
    if (q.shy) want = q.shyTo;
    const E = angle(to - q.heading);
    q.bank = toward(q.bank, clamp(E * 1.3, -0.44, 0.44), dt * 0.09);
    q.heading = angle(q.heading + ((Math.tan(q.bank) * 9.8) / Math.max(q.gs, 50)) * dt);
    const rise = T.light ? 3.5 : T.turbo ? 7 : 13 * clamp(1.25 - q.p[1] / 13000, 0.35, 1);
    q.vy = toward(q.vy, clamp((want - q.p[1]) * 0.09, -sink, rise), dt * (q.shy ? 2 : 0.7));
    if (q.lift && q.state !== 'inbound') q.vy = toward(q.vy, 16, dt * 2);
    q.gs = toward(
      q.gs,
      Math.min(
        q.keep ?? pace(T, q.p[1]),
        q.slow ?? 999,
        q.state === 'inbound'
          ? this.T.list.some(
              (o) =>
                o !== q && (o.state === 'final' || o.state === 'inbound') && o.end === end && o.dist < q.dist && q.dist - o.dist < 13500,
            )
            ? T.turbo
              ? 72
              : 80
            : q.dist < 21000
              ? 98
              : 999
          : 999,
      ),
      dt * 0.7,
    );
    q.pitch = Math.atan2(q.vy, q.gs) + (T.turbo ? 1 : q.gs < 130 ? 4 : 2.2) * DEG;
    q.power = toward(q.power, q.vy > 2 ? 0.9 : q.vy < -3 ? 0.35 : 0.72, dt * 0.1);
    const o = [...q.p];
    q.p[0] += Math.sin(q.heading) * q.gs * dt;
    q.p[2] -= Math.cos(q.heading) * q.gs * dt;
    q.p[1] += q.vy * dt;
    if (dt) for (let i = 0; i < 3; i++) q.v[i] = (q.p[i] - o[i]) / dt;
    q.f.gear = Math.max(0, q.f.gear - dt / 8);
    q.f.flap = Math.max(0, q.f.flap - dt / 12);
    q.lights.landing = q.p[1] < 3050;
  }
  update(eye: THREE.Vector3, dt: number) {
    const sim = this.sim,
      f = sim.f,
      T = this.T,
      me = sim.live ? f.p : [eye.x, 0, eye.z];
    for (const q of this.list) {
      this.step(q, Math.min(dt, 0.5));
      const d = hyp(q.p[0] - me[0], q.p[2] - me[2]),
        gone = (q.p[0] - me[0]) * (q.v[0] - (sim.live ? f.v[0] : 0)) + (q.p[2] - me[2]) * (q.v[2] - (sim.live ? f.v[2] : 0)) > 0;
      if (q.state === 'gone' || (q.state === 'cruise' && ((d > 52000 && gone) || d > 90000 || q.life > 2400))) T.drop(q);
    }
    if (T.level && dt && (this.wait -= dt) <= 0) {
      const n = this.list.filter((q) => q.state === 'cruise').length;
      this.wait = n < 3 ? 0.6 : n < this.most - 2 ? 5 : 16;
      if (n < this.most) this.spawn(eye);
    }
    if (sim.live && dt) {
      this.advise(dt);
      this.speak(dt);
    }
    this.draw(eye);
  }
  /** Fills the air at the start of a flight, so that nobody has to wait for the first one. */
  fill(eye: { x: number; z: number }) {
    if (!this.T.level) return;
    for (let i = 0; i < 40 && this.list.length < this.most - 2; i++) {
      const q = this.spawn(eye);
      if (q && q.kind !== 'meet' && q.kind !== 'same') for (let t = Math.random() * 90; t > 0; t -= 1) this.step(q, 1);
    }
  }

  // ---------- radio ----------
  /** The controller points out someone who comes close. */
  advise(dt: number) {
    const sim = this.sim,
      f = sim.f,
      A = sim.atc;
    if ((this.look -= dt) > 0) return;
    this.look = 1;
    if (
      f.onGround ||
      f.agl < 500 ||
      sim.teacher ||
      !['departed', 'enroute', 'approach'].includes(A.state) ||
      A.desk !== 'app' ||
      A.queue.length ||
      A.speaking > 0
    )
      return;
    const near = this.T.list
      .filter((q) => !q.onGround && !q.told2 && Math.abs(q.p[1] - f.p[1]) < 760)
      .map((q) => {
        const x = q.p[0] - f.p[0],
          z = q.p[2] - f.p[2],
          d = hyp(x, z),
          u = q.v[0] - f.v[0],
          w = q.v[2] - f.v[2],
          v = -(x * u + z * w) / (d || 1),
          t = clamp(-(x * u + z * w) / (u * u + w * w || 1), 0, 90);
        return { q, x, z, d, v, miss: hyp(x + u * t, z + w * t) };
      })
      .filter((k) => k.d < 6000 || (k.d < 15500 && k.v > 25 && k.miss < 5500))
      .sort((a, b) => a.d - b.d)[0];
    if (!near) return;
    const { q, x, z, d } = near,
      rel = angle(Math.atan2(x, -z) - f.heading),
      clock = ((Math.round(rel / (30 * DEG)) + 11) % 12) + 1,
      mi = Math.max(1, Math.round(d / NM)),
      turn = angle(q.heading - f.heading),
      way = Math.abs(turn) > 2.3 ? 0 : Math.abs(turn) < 0.8 ? 1 : turn > 0 ? 2 : 3,
      dh = Math.round((q.p[1] - f.p[1]) / STEP),
      kind = KINDS[q.type.id] ?? 'aircraft',
      cs = A.cs;
    q.told2 = true;
    const seen = Math.abs(rel) < 1.7 && !(sim.inCloud > 0.3) && d < 15000 && !(sim.rain > 0.3),
      high = dh ? `${Math.abs(dh) * 1000} feet ${dh > 0 ? 'above' : 'below'}` : 'same altitude',
      zhHigh = dh > 0 ? tr`比你高 ${Math.abs(dh) * 1000} 呎` : dh < 0 ? tr`比你低 ${Math.abs(dh) * 1000} 呎` : tr('高度相同');
    A.push(
      'atc',
      `${cs}, traffic, ${clock} o'clock, ${mi} ${mi === 1 ? 'mile' : 'miles'}, ${['opposite direction', 'same direction', 'crossing left to right', 'crossing right to left'][way]}, ${kind}, ${high}.`,
      tr`附近有飛機：${clock} 點鐘方向 ${mi} 浬，${[tr('對向'), tr('同向'), tr('由左向右穿越'), tr('由右向左穿越')][way]}，${q.type.name}，${zhHigh}。`,
    );
    A.push('me', `${seen ? 'traffic in sight' : 'looking for traffic'}, ${cs}.`, seen ? tr('看到了。') : tr('正在找。'), 0.6);
    this.talk = Math.max(this.talk, 20);
    this.look = 30;
  }
  /** What the approach controller says to the others. They do what they are told. */
  speak(dt: number) {
    const sim = this.sim,
      f = sim.f,
      A = sim.atc;
    if ((this.talk -= dt) > 0) return;
    this.talk = 4;
    if (f.onGround || A.desk !== 'app' || A.queue.length || A.speaking > 0 || sim.teacher || (!sim.set.speech && sim.ui?.open !== 'atc'))
      return;
    const ctl = A.freq === CONTROL_ON,
      U = unitOf(sim.airport?.d.icao ?? sim.from),
      me = ctl ? CONTROL : `${U.app} Approach`,
      L = this.T.list
        .filter(
          (q) =>
            !q.onGround &&
            (q.sky || q.state === 'final') &&
            (ctl ? q.p[1] > 5800 : q.p[1] < 7000) &&
            !(q.quiet > sim.time) &&
            hyp(q.p[0] - f.p[0], q.p[2] - f.p[2]) < 60000,
        )
        .sort((a, b) => hyp(a.p[0] - f.p[0], a.p[2] - f.p[2]) - hyp(b.p[0] - f.p[0], b.p[2] - f.p[2]));
    const q = L[Math.floor(Math.random() ** 2 * L.length)];
    if (!q) return;
    const c = q.callsign,
      y = level(q.p[1]);
    q.quiet = sim.time + 80;
    this.talk = 16 + Math.random() * 22;
    const down = q.vy < -2,
      up = q.vy > 2;
    if (!q.contact && q.state !== 'final') {
      q.contact = true;
      const wide = q.type.wide ? ' heavy' : '';
      const ask = `${me}, ${c}${wide}, ${up ? `passing ${alt(y)}, climbing` : down ? `passing ${alt(y)}, descending` : `maintaining ${alt(y)}`}.`;
      if (q.state === 'inbound') return A.chatter(`${c}, ${me}, radar contact, expect ILS runway ${q.end.name}.`, 'app', ask);
      if (up) {
        const to = level(Math.min(q.want, ctl ? 12000 : 7000));
        return A.chatter(`${c}, ${me}, radar contact, climb and maintain ${alt(to)}.`, 'app', ask);
      }
      return A.chatter(`${c}, ${me}, radar contact${down ? '' : `, maintain ${alt(y)}`}.`, 'app', ask);
    }
    if (q.state === 'final' || (q.state === 'inbound' && q.join)) {
      if (q.gave) return;
      q.gave = true;
      q.quiet = sim.time + 900;
      return A.chatter(`${c}, contact ${U.twr} Tower, ${A.f(1)}, good day.`, 'app');
    }
    if (q.state === 'inbound') {
      if (q.dist < 32000 && !q.ils) {
        q.ils = true;
        return A.chatter(`${c}, cleared ILS runway ${q.end.name} approach.`, 'app');
      }
      q.want = Math.max(1220, level(q.p[1] - STEP));
      return A.chatter(`${c}, descend and maintain ${alt(q.want)}.`, 'app');
    }
    if (up && !ctl && y > 4800) {
      q.quiet = sim.time + 900;
      return A.chatter(`${c}, contact ${CONTROL}, ${CONTROL_ON}, good day.`, 'app');
    }
    if (down && q.port) {
      q.told = true;
      q.cap = q.want = Math.max(1830, level(q.p[1] - 2 * STEP));
      return A.chatter(`${c}, descend and maintain ${alt(q.want)}.`, 'app');
    }
    if (!ctl && Math.random() < 0.35 && q.p[1] > 1500 && jet(q.type)) {
      const k = any([210, 220, 230, 250]);
      q.slow = Math.max(105, k * 0.5144 * (1 + q.p[1] / 17000));
      return A.chatter(`${c}, reduce speed ${k} knots.`, 'app');
    }
    if (q.p[1] > 4500 || !q.sky || q.type.light) {
      if (Math.random() < 0.6 && !q.shy) {
        const s = Math.random() < 0.5 ? 1 : -1,
          h = Math.round((q.heading / DEG + s * (15 + Math.random() * 15)) / 10) * 10,
          n = ((h + 359) % 360) + 1;
        q.hdg = n * DEG;
        q.vector = 75;
        return A.chatter(`${c}, turn ${angle(q.hdg - q.heading) > 0 ? 'right' : 'left'} heading ${String(n).padStart(3, '0')}.`, 'app');
      }
    }
    if (q.kind === 'over' && Math.random() < 0.6) {
      q.want = level(q.want + (q.want > 11200 ? -2 : 2) * STEP);
      if (Math.abs(q.want - f.p[1]) < 500) q.want = level(q.p[1]);
      else return A.chatter(`${c}, ${q.want > q.p[1] ? 'climb' : 'descend'} and maintain ${alt(q.want)}.`, 'app');
    }
  }

  // ---------- to be seen ----------
  build() {
    const t = this.sim.terrain,
      n = 40,
      g = new THREE.BufferGeometry(),
      pos = new Float32Array(n * 3),
      a = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aDot', new THREE.BufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.Points(g, material(S.dotVertex, S.dotFragment, { ...t.u, uOrigin: { value: V() }, uTone: this.dark }, OVER));
    mesh.frustumCulled = false;
    mesh.renderOrder = 8.8e5;
    t.scene.add(mesh);
    this.dots = { mesh, g, pos, a };
    for (let i = 0; i < (this.sim.small ? 3 : 6); i++) {
      const N = POINTS,
        g = new THREE.BufferGeometry(),
        pos = new Float32Array(N * 6),
        dir = new Float32Array(N * 6),
        look = new Float32Array(N * 6),
        idx = [];
      for (let k = 0; k < N; k++) for (const s of [0, 1]) look[(k * 2 + s) * 3] = s * 2 - 1;
      for (let k = 1; k < N; k++) {
        const n = k * 2;
        idx.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
      g.setIndex(idx);
      for (const [name, b] of [
        ['position', pos],
        ['aDir', dir],
        ['aLook', look],
      ] as [string, Float32Array][])
        g.setAttribute(name, new THREE.BufferAttribute(b, 3).setUsage(THREE.DynamicDrawUsage));
      const mesh = new THREE.Mesh(
        g,
        material(
          S.trailVertex,
          S.trailFragment,
          { ...t.u, uOrigin: { value: V() }, uPuff: this.tone },
          { ...OVER, side: THREE.DoubleSide },
        ),
      );
      mesh.frustumCulled = false;
      mesh.renderOrder = 8.7e5;
      mesh.visible = false;
      t.scene.add(mesh);
      this.trails.push({ mesh, g, pos, dir, look });
    }
  }
  /** Vapour trails, and a dot for those too far away to make out. */
  draw(eye: THREE.Vector3) {
    if (!this.sim.E) return;
    if (!this.dots) this.build();
    const day = this.sim.E.day,
      D = this.dots,
      P = (this.sim.terrain.u as any).uScale?.value ?? 900;
    if (day) {
      this.tone.value.set(...(day.sky.map((s: number, i: number) => s * 0.7 + day.light[i] * 0.95) as [number, number, number]));
      this.dark.value.set(...(day.sky.map((s: number, i: number) => s * 0.3 + day.light[i] * 0.05) as [number, number, number]));
    }
    let n = 0;
    const far = this.T.list
      .filter((q) => !q.onGround)
      .map((q) => ({ q, d: hyp(q.p[0] - eye.x, q.p[1] - eye.y, q.p[2] - eye.z) }))
      .sort((a, b) => a.d - b.d);
    for (const { q, d } of far) {
      if (n >= 40 || d > 62000 || (this.sim.mode === 'menu' && d < 4000)) continue;
      const px = (q.type.span * P) / d,
        k = clamp((14 - px) / 6, 0, 1);
      if (!k) continue;
      D.pos.set([q.p[0] - eye.x, q.p[1] - eye.y, q.p[2] - eye.z], n * 3);
      D.a.set(
        [
          q.type.span * 0.8,
          k * clamp((62000 - d) / 15000, 0, 1) * Math.min(1, (q.life ?? 9) / 3 + (q.sky ? 0 : 1)),
          q.seed ?? 0,
          q.lights.landing ? 1 : 0,
        ],
        n * 4,
      );
      n++;
    }
    D.g.setDrawRange(0, n);
    D.g.attributes.position.needsUpdate = D.g.attributes.aDot.needsUpdate = true;
    const L = far.filter(({ q, d }) => (q.sky || q.past) && q.p[1] > 8000 && jet(q.type) && d < 70000).map((k) => k.q);
    for (let i = 0; i < this.trails.length; i++) this.trail(this.trails[i], L[i], eye);
  }
  trail(t: Sky['trails'][0], q: Plane, eye: THREE.Vector3) {
    t.mesh.visible = !!q;
    if (!q) return;
    const [dx, dz] = ahead(q.heading);
    q.past ??= Array.from({ length: POINTS - 1 }, (_, i) => [q.p[0] - dx * GAP * (i + 1), q.p[1], q.p[2] - dz * GAP * (i + 1)]);
    const last = q.past[0];
    if (hyp(q.p[0] - last[0], q.p[2] - last[2]) > GAP) {
      q.past.unshift([...q.p]);
      q.past.length = POINTS - 1;
    }
    let s = 0;
    for (let k = 0; k < POINTS; k++) {
      const p = k ? q.past[k - 1] : q.p,
        a = k > 1 ? q.past[k - 2] : q.p,
        b = q.past[Math.min(k, POINTS - 2)];
      if (k) s += hyp(p[0] - a[0], p[2] - a[2]);
      const x = p[0] - eye.x,
        y = p[1] - eye.y - q.type.span * 0.02,
        z = p[2] - eye.z,
        l = hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1;
      for (const e of [0, 1]) {
        const i = (k * 2 + e) * 3;
        t.pos[i] = x;
        t.pos[i + 1] = y;
        t.pos[i + 2] = z;
        t.dir[i] = (a[0] - b[0]) / l;
        t.dir[i + 1] = (a[1] - b[1]) / l;
        t.dir[i + 2] = (a[2] - b[2]) / l;
        t.look[i + 1] = s;
        t.look[i + 2] = clamp((q.p[1] - 8000) / 800, 0, 1) * (0.8 + 0.2 * Math.sin((q.seed ?? 0) * 9 + 1.2));
      }
    }
    for (const k in t.g.attributes) t.g.attributes[k].needsUpdate = true;
  }
}
