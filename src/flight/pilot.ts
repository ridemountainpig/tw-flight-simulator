// The AI pilot: flies the whole trip from a cold aircraft to the next stand, through the same controls a person uses.
import { DEG, clamp, angle } from '../core/core';
import { copilot } from './nav';
import type { Sim } from '../main';
import type { Plane } from '../world/traffic';
import type { Vec } from '../core/domain';
import { tr } from '../core/lang';
const STARTS = [tr('啟動 2 號發動機'), tr('啟動 1 號發動機')]; // a turboprop starts its engines one list at a time
const hyp = Math.hypot;
/** Works through a list of tasks, from a cold cockpit or from wherever the aircraft is, to the stand at the other end. */
export class Pilot {
  jam: number;
  sim: Sim;
  full: boolean;
  t: number;
  list: {
    name: string | { t: string; v: string; done: any; run: any; id: any }[];
    items: string | { t: string; v: string; done: any; run: any; id: any }[];
  };
  wait: number;
  todo: string[];
  path: any;
  i: any;
  tr: any;
  down: { sink: number; fpm: number; kt: number; x: any; z: any; at: number; pitch: number; bank: number; drift: number; g: number };
  stage: string;
  did: string;
  look = 0;
  rest = false;
  /* the trip is over and nobody has touched anything since */ asked: boolean;
  held: boolean;
  rolling: boolean;
  up: any;
  peek = 0;
  near: { left: number; o: Plane } = null;
  /** A helicopter that has reached the ground at the end of its approach: it stays down, even when the first contact was only a brush. */
  settled = false;
  constructor(sim: Sim) {
    this.sim = sim;
    this.full = false;
    this.t = 0;
    this.list = null;
  }
  /** Works through one checklist, an item at a time. */
  runList(name: string) {
    const l = this.sim.sys.checklists().find((c) => c.name === name);
    if (l) {
      this.list = l;
      this.wait = 0;
    }
  }
  items(dt: number) {
    const l = this.list;
    if (!l) return true;
    const it = (l.items as any).find((i) => !i.done());
    if (!it) {
      this.list = null;
      return true;
    }
    this.wait -= dt;
    if (this.wait <= 0) {
      it.run();
      this.sim.spot?.(it.id);
      this.wait = 1.1;
    }
    return false;
  }
  /** Works through every list from a dark cockpit to running engines. */
  startUp() {
    this.todo = this.sim.f.type.prop
      ? [tr('啟動發動機')]
      : this.sim.f.type.turbo && !this.sim.f.type.light
        ? [...STARTS, tr('滑行前')]
        : [tr('啟動前'), tr('啟動發動機'), tr('啟動後')];
    this.runList(tr('駕駛艙準備'));
    this.sim.note(tr('自動操作正在一項一項啟動，黃框是它正在按的開關'), false, 5000);
  }
  /** Flying the whole trip, or just done with it: nobody has to be told what to press. */
  get alone() {
    return this.full || this.rest;
  }
  stop() {
    this.rest = false;
    if (!this.full) return;
    this.full = false;
    if (this.sim.f.type.heli) this.sim.f.guide = null;
    this.list = null;
    const c = this.sim.f.controls;
    c.steer = 0;
    c.brake = 0;
    if (this.sim.mode === 'fly') this.sim.ui.objective();
  }
  /** Steers along a ground path. Returns what is left, metres. */
  follow(dt: number, pts, fast = 9) {
    const f = this.sim.f,
      c = f.controls,
      T = f.type;
    if (this.path !== pts) {
      this.path = pts;
      this.i = 0;
      let m = 1e9;
      pts.forEach((p: Vec, i: number) => {
        const d = hyp(p[0] - f.p[0], p[1] - f.p[2]);
        if (d < m) {
          m = d;
          this.i = i;
        }
      });
    }
    while (
      this.i < pts.length - 1 &&
      hyp(pts[this.i + 1][0] - f.p[0], pts[this.i + 1][1] - f.p[2]) <= hyp(pts[this.i][0] - f.p[0], pts[this.i][1] - f.p[2]) + 0.05
    )
      this.i++;
    let left = 0;
    if (this.i === pts.length - 1 && pts.length > 1) {
      const a = pts[this.i - 1],
        b = pts[this.i],
        l = hyp(b[0] - a[0], b[1] - a[1]) || 1;
      left = Math.max(0, ((b[0] - f.p[0]) * (b[0] - a[0]) + (b[1] - f.p[2]) * (b[1] - a[1])) / l);
    }
    for (let i = this.i; i < pts.length - 1; i++) left += hyp(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    const reach = Math.abs(T.wheelBase) * 0.9 + 3 + f.gs * 0.8;
    let j = this.i,
      s = 0;
    while (j < pts.length - 1 && s < reach) {
      s += hyp(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]);
      j++;
    }
    let aim = pts[j];
    if (
      j < pts.length - 1 &&
      Math.abs(angle(Math.atan2(aim[0] - f.p[0], -(aim[1] - f.p[2])) - f.heading)) > 1.3 &&
      hyp(aim[0] - f.p[0], aim[1] - f.p[2]) < 24
    )
      this.i++;
    if (j === pts.length - 1 && pts.length > 1) {
      const a = pts[pts.length - 2],
        l = hyp(aim[0] - a[0], aim[1] - a[1]) || 1,
        k = Math.max(0, reach - s) + 6;
      aim = [aim[0] + ((aim[0] - a[0]) / l) * k, aim[1] + ((aim[1] - a[1]) / l) * k];
    }
    const e = angle(Math.atan2(aim[0] - f.p[0], -(aim[1] - f.p[2])) - f.heading),
      want = Math.atan(
        (2 * T.wheelBase * (Math.abs(e) > 1.57 ? Math.sign(e) : Math.sin(e))) / Math.max(6, hyp(aim[0] - f.p[0], aim[1] - f.p[2])),
      ),
      most = T.steerMost
        ? T.steerMost - (T.steerMost - 6) * clamp(f.gs / 42, 0, 1)
        : (T.prop ? 30 : 72) - (T.prop ? 22 : 65) * clamp(f.gs / 42, 0, 1);
    const lean = T.heli && !T.skids ? clamp(1.6 / Math.max(f.gs, 0.1), 0.25, 1) : 1;
    /* a tall helicopter on its wheels tips over in a fast, tight turn */ c.steer =
      clamp(
        T.heli
          ? clamp(
              T.skids
                ? e * 2
                : (2 * Math.max(f.gs, 1.5) * (Math.abs(e) > 1.57 ? Math.sign(e) : Math.sin(e))) /
                    Math.max(6, hyp(aim[0] - f.p[0], aim[1] - f.p[2])) /
                    0.6 -
                    f.w[1] * -0.3,
              -lean,
              lean,
            )
          : want / (most * DEG),
        -1,
        1,
      ) || 0.0001;
    c.yaw = 0;
    let bend = 0,
      q = this.i,
      u = 0;
    while (q < pts.length - 2 && u < 25 + f.gs * 5) {
      const a = pts[q],
        b = pts[q + 1],
        d = pts[q + 2];
      bend = Math.max(bend, Math.abs(angle(Math.atan2(d[0] - b[0], -(d[1] - b[1])) - Math.atan2(b[0] - a[0], -(b[1] - a[1])))));
      u += hyp(b[0] - a[0], b[1] - a[1]);
      q++;
    }
    let v = Math.min(fast, bend > 0.12 || Math.abs(e) > 0.25 ? (T.heli ? 3 : 4.2) : 99, left < 0.4 ? 0 : 0.35 + left * 0.12);
    // the whole body has to pass, wings and tail included, not only what is straight ahead
    const Q = this.sim.traffic;
    if (Q && (this.peek -= dt) <= 0) {
      this.peek = 0.25;
      this.near = Q.reachOf(pts, 45 + f.gs * 8);
    }
    const free = (this.near?.left ?? Infinity) - 16;
    if (free < Infinity) v = Math.min(v, free < 1 ? 0 : 0.35 + free * 0.12);
    const o = this.near?.o;
    this.jam = o && free < 2 && f.gs < 0.3 ? (this.jam ?? 0) + dt : 0;
    /* nose to nose on one taxiway two aircraft never sort it out by themselves: the other one makes room */
    /* a queue for the runway takes its time */ const wait = o?.state === 'push' ? 150 : o?.by === 'me' ? 60 : 240;
    if (this.jam > (o?.gs < 0.2 && Math.cos(o.heading - f.heading) < -0.3 ? 20 : wait)) {
      this.jam = 0;
      this.near = null;
      Q.drop(o);
    }
    this.speed(dt, v);
    return left;
  }
  speed(dt: number, v: number) {
    const f = this.sim.f,
      c = f.controls,
      e = v - f.gs;
    if (f.type.skids) {
      c.park = false;
      c.brake = 0;
      c.throttle = v > 0.05 ? 0.5 : 0.35;
      f.guide = {
        climb: v > 0.05 ? clamp((1.7 - f.agl) * 0.8, -0.6, 0.9) : -0.7,
        spd: f.agl > 0.6 || v <= 0.05 ? v - clamp((f.gs - v) * 1.2, 0, 4) : 0,
        bank: 0,
        side: 0,
        own: true,
      };
      return;
    }
    if (f.type.heli) {
      c.park = false;
      c.throttle = v > 0.05 ? 0.12 : 0;
      c.brake = v <= 0.05 || e < -0.8 ? clamp(-e * 0.25 + (v <= 0.05 ? 0.3 : 0), 0, 1) : 0;
      f.guide = { taxi: v, climb: -1, spd: v, bank: 0, own: true };
      return;
    }
    c.park = false;
    c.reverse = false;
    c.brake = e < (v < 2 ? -0.15 : -0.6) || v <= 0.05 ? clamp(-e * (v < 2 ? 0.35 : 0.18) + (v <= 0.05 ? 0.4 : 0), 0, 1) : 0;
    const heavy = f.type.prop ? 0.22 : 0.16;
    this.tr = clamp((this.tr ?? 0) + (e > 0.2 ? 0.05 : -0.09) * dt * (Math.abs(e) > 0.2 ? 1 : 0), 0, heavy * 2.2);
    if (c.brake) this.tr = Math.max(0, this.tr - dt * 0.4);
    c.throttle = v <= 0.05 ? 0 : clamp(this.tr + Math.max(0, e) * 0.02, 0, 0.4);
  }
  update(dt: number) {
    const s = this.sim,
      f = s.f,
      c = f.controls,
      sys = s.sys,
      atc = s.atc,
      ap = s.ap;
    const low =
      f.type.skids &&
      !f.onGround &&
      f.agl < 6 &&
      (!this.rolling || ['landed', 'taxiin'].includes(atc.state)) &&
      ['parked', 'pushed', 'taxi', 'hold', 'lineup', 'landed', 'taxiin'].includes(atc.state);
    if (!f.onGround && !low) {
      c.steer = 0;
      if ((this.full || (s.set.copilot && !s.lesson && !s.drill.showing)) && s.plan) copilot(s, dt);
    }
    if (this.list && !this.full && this.items(dt) && this.todo?.length) this.runList(this.todo.shift());
    if (!this.full || f.crashed) return;
    this.t += dt;
    if (ap.on && ap.vert === 'ROLL' && f.onGround && !f.type.heli) this.stopShort(dt);
    else ap.firm = false;
    if (f.type.heli && f.onGround && f.touch) this.down = f.touch;
    if (
      !low &&
      !f.onGround &&
      f.agl < 12 &&
      f.gs < 60 &&
      (['landed', 'taxiin'].includes(atc.state) || (f.type.heli && (this.settled || (this.down && this.down === f.touch)) && f.gs < 12))
    ) {
      if (f.type.heli) {
        f.guide = { climb: -1, spd: 0, bank: 0, side: 0, hdg: f.heading, own: true };
        return;
      }
      c.throttle = 0;
      c.pitch = clamp((3 * DEG - f.pitch) * 3, -0.15, 0.15);
      c.roll = clamp(-f.bank * 3, -0.4, 0.4);
      return;
    }
    if (!f.onGround && !low) {
      if (this.list?.name === tr('起飛後') && !this.items(dt)) return;
      if (f.agl > 35 && !ap.on && s.plan) {
        ap.sel.hdg = f.heading;
        ap.lat = 'NAV';
        ap.vert = 'CLB';
        ap.engage();
        ap.thr = ap.managed = true;
        s.act?.();
      } else if (f.type.heli && !ap.on) this.lift(dt);
      else if (f.agl < 35 && !ap.on) {
        c.pitch = clamp((10 * DEG - f.pitch) * 5, -0.4, 0.6);
        c.roll = clamp(-f.bank * 3, -0.4, 0.4);
        c.yaw = 0;
      }
      this.stage = 'air';
      return;
    }
    if (ap.on && ap.appr && f.gs > 24) return;
    if (ap.on && f.gs <= 24) {
      if (f.type.heli && ap.vert === 'ROLL') this.settled = true;
      ap.off();
      ap.thr = false;
      c.throttle = 0;
      c.reverse = false;
      s.act?.();
    }
    const running =
      f.engines.every((e) => e.run) &&
      !(f.type.turbo && !f.type.light && ['parked', 'pushed'].includes(atc.state) && this.undone(STARTS)) &&
      !(['parked', 'pushed'].includes(atc.state) && this.undone([tr('啟動發動機')]));
    /* the list goes on after the last engine: the levers that bring a rotor up to speed, the generators that light the displays */ if (
      atc.state === 'landed' ||
      atc.state === 'taxiin'
    ) {
      if (this.did === 'shut') {
        c.park = true;
        c.throttle = 0;
        c.steer = 0;
        if (f.type.heli) f.guide = null;
        this.items(dt);
        this.full = this.list !== null;
        this.rest = !this.full;
        return;
      }
      c.armed = false;
      c.reverse = false;
      if (this.did !== 'after') {
        this.did = 'after';
        this.runList(tr('落地後'));
      }
      this.items(dt);
      if (!s.route?.end && f.onGround && f.gs < 24 && s.airport?.d.onRunway(f.p[0], f.p[2])) atc.taxiIn();
      /* the way off the runway is chosen while still rolling: waiting for the radio would mean standing on the runway */ if (
        !s.route?.end
      ) {
        this.speed(dt, atc.state === 'landed' && atc.onRunway && s.airport?.d.onRunway(f.p[0], f.p[2]) ? 9 : 0);
        if (f.gs > 3) {
          const r = s.airport?.d.onRunway(f.p[0], f.p[2]);
          if (r) {
            const e = Math.abs(angle(r.r.h - f.heading)) < 1.57 ? r.r.h : r.r.h + Math.PI,
              side = Math.abs(angle(r.r.h - f.heading)) < 1.57 ? r.t : -r.t;
            c.steer = clamp(angle(e - f.heading) * 1.5 - side * 0.02, -0.4, 0.4);
          }
        }
        if (!s.set.radio && atc.state === 'landed' && f.gs < 22 && !atc.queue.length) atc.inbound();
        return;
      }
      const left = this.follow(dt, s.route.pts, !f.type.skids && s.airport?.d.onRunway(f.p[0], f.p[2]) ? (f.type.heli ? 13 : 15) : 9);
      if (left < 0.7 && f.gs < 0.6 && f.onGround) {
        c.park = true;
        c.throttle = 0;
        c.steer = 0;
        if (this.did !== 'shut') {
          this.did = 'shut';
          this.runList(f.type.prop ? tr('關車') : tr('停機'));
          s.arrived?.();
        }
        this.full = this.list !== null;
        this.rest = !this.full;
      }
      return;
    }
    if (atc.state === 'parked' || atc.state === 'pushed') {
      if (s.ground.push) {
        if (c.park && s.ground.ready('tug')) c.park = false;
        c.throttle = 0;
        c.brake = 0;
        if (!running && s.ground.push.gone > 5) this.engines(dt);
        return;
      }
      if (atc.state === 'parked') {
        const need = !running && [tr('駕駛艙準備'), tr('啟動前')];
        if (need) {
          const l = need.find((n) =>
            sys
              .checklists()
              .find((q) => q.name === n)
              ?.items.some((i) => !i.done()),
          );
          if (l && this.list?.name !== l) this.runList(l);
          if (l && !this.items(dt)) return;
        }
        if (!s.rollsOut && s.stand) {
          if (!atc.queue.length && !(atc.speaking > 0) && !this.asked) {
            this.asked = true;
            atc.back();
          }
          return;
        }
      }
      if (!running) return this.engines(dt);
      this.asked = false;
      if (this.did !== 'start') {
        this.did = 'start';
        this.runList(f.type.prop || (f.type.turbo && !f.type.light) ? tr('滑行前') : tr('啟動後'));
      }
      if (!this.items(dt)) return;
      if (!atc.queue.length && !(atc.speaking > 0)) {
        sys.lights.taxi = true;
        atc.taxi();
        this.t = 0;
      }
      return;
    }
    if (atc.state === 'taxi' || atc.state === 'hold') {
      if (s.route?.kind !== 'out') return this.speed(dt, 0);
      const left = this.follow(dt, s.route.pts);
      if (left < 40 && this.did !== 'ready') {
        this.did = 'ready';
        this.runList(tr('起飛前'));
      }
      this.items(dt);
      if (left < 3 || this.held) {
        this.held = true;
        c.steer = 0;
        c.throttle = 0;
        c.brake = 1;
        if (!s.set.radio && f.gs < 0.5 && !atc.queue.length && !(atc.again > 0) && !(atc.speaking > 0)) atc.takeoff();
      }
      return;
    }
    if (atc.state === 'lineup') {
      this.held = this.settled = false;
      c.park = false;
      const e = s.dep,
        off = angle(e.h - f.heading),
        side = -(f.p[0] - e.x) * e.f.dz + (f.p[2] - e.z) * e.f.dx;
      if (!this.rolling) {
        const L = s.route?.full ? this.follow(dt, s.route.full, 6) : 0;
        if (((f.type.heli || Math.abs(off) < 3 * DEG) && Math.abs(side) < 4) || L < 1) {
          this.rolling = true;
          this.runList(null);
        }
      } else if (f.type.heli) this.lift(dt);
      else {
        c.brake = 0;
        c.reverse = false;
        c.throttle = Math.min(1, c.throttle + dt * 0.35);
        c.steer = clamp(off * 1.8 - side * 0.02 - f.w[1] * -0.6, -0.5, 0.5) || 0.0001;
        c.yaw = c.steer;
        const V = f.speeds();
        c.pitch = f.ias > V.vr ? clamp((11 * DEG - f.pitch) * 3.2, 0, 0.75) : 0;
      }
      this.list ??= null;
      return;
    }
  }
  /** Helicopter take-off: up into a hover, a look around, then nose down and away along the runway. */
  lift(dt: number) {
    const s = this.sim,
      f = s.f,
      c = f.controls,
      e = s.dep;
    this.up = f.onGround ? 0 : (this.up ?? 0) + dt;
    c.brake = 0;
    c.park = false;
    c.steer = 0;
    const go = this.up > 6 && f.agl > 3.5 && (f.gs > 8 || Math.abs(angle(e.h - f.heading)) < 0.12),
      side = -(f.p[0] - e.x) * e.f.dz + (f.p[2] - e.z) * e.f.dx;
    f.guide = {
      climb: go ? (f.gs > 12 ? 5 : 1.2) : clamp((5 - f.agl) * 0.6, -0.5, 1.6),
      spd: go ? 41 : 0,
      bank: 0,
      side: f.gs < 14 && Math.abs(side) < 40 ? clamp(-side * 0.15, -1, 1) : 0,
      hdg: e.h,
      own: true,
    };
    c.throttle = go ? 0.72 : 0.58;
  }
  /** The first of these lists that still has something to do. */
  undone(names: string[]) {
    const L = this.sim.sys.checklists();
    return names.find((n) => L.find((q) => q.name === n)?.items.some((i) => !i.done()));
  }
  engines(dt: number) {
    const l = this.sim.f.type.turbo && !this.sim.f.type.light ? (this.undone(STARTS) ?? STARTS[1]) : tr('啟動發動機');
    if (this.list?.name !== l) this.runList(l);
    this.items(dt);
  }
  /** Rolling out: brakes harder when it would otherwise roll past the last way off the runway. */
  stopShort(dt: number) {
    const s = this.sim,
      f = s.f,
      d = s.airport?.d,
      r = d?.onRunway(f.p[0], f.p[2]);
    this.look = (this.look ?? 0) - dt;
    if (!r || this.look > 0 || s.ap.firm) return;
    this.look = 1;
    const e = d.ends.filter((q) => q.runway === r.r).sort((a, b) => Math.abs(angle(a.h - f.heading)) - Math.abs(angle(b.h - f.heading)))[0],
      far = Math.max(0, f.gs * f.gs - 200) / 2.5 - 25,
      to = s.goalStand ?? d.stands[0];
    if (e && to) s.ap.firm = !s.traffic.turnOff(e, [f.p[0] + e.f.dx * far, f.p[2] + e.f.dz * far], to);
  }
  begin() {
    Object.assign(this, {
      full: true,
      rest: false,
      held: false,
      settled: false,
      rolling: false,
      asked: false,
      did: null,
      path: null,
      list: null,
      tr: 0,
    });
    const s = this.sim;
    s.circuit();
    if (s.f.onGround && s.atc.onRunway && !['landed', 'taxiin'].includes(s.atc.state)) {
      s.atc.state = 'lineup';
      this.rolling = Math.abs(angle(s.dep.h - s.f.heading)) < 0.1;
    }
    s.settled();
  }
}
