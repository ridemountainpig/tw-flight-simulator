// The instructor's voice: tells what to do next, and makes the cabin announcements.
import { FT, KT } from '../core/core';
import type { FlightOptions } from '../core/domain';
import type { Sim } from '../main';
import type { Flight } from '../flight/physics';
import { GUIDE, LANG, tr } from '../core/lang';
/** Chooses what the spoken guide says at each stage of the flight. */
export class Coach {
  sim: Sim;
  said: Set<any>;
  wait: number;
  pend: any[];
  t: number;
  top: any;
  pa: number;
  constructor(sim: Sim) {
    this.sim = sim;
    this.said = new Set();
    this.wait = 0;
    this.pend = [];
  }
  /** The voice speaks Chinese, so in another language it is silent until it is asked for. */
  get on() {
    return LANG === 'zh' ? this.sim.set.guideVoice !== false : this.sim.set[GUIDE] === true;
  }
  get words() {
    return this.sim.sound.voice.index?.text ?? {};
  }
  /** keys: recorded lines. show: also write the line on the screen. */
  tell(keys, { now = false, pri = 0, show = false }: { pri?: number; show?: boolean; now?: boolean } = {}) {
    keys = [].concat(keys);
    if (show && this.words[keys[0]]) this.sim.note(tr(this.words[keys[0]]), false, 5200);
    if (!this.on) return;
    const S = this.sim.sound;
    if (!S.cx || S.off) return;
    const go = () => {
      const I = S.voice.index,
        set = I?.tutor?.[keys[0]] ? 'tutor' : 'guide';
      S.voice.later(
        set,
        keys.filter((k: number) => I?.[set]?.[k]),
        'guide',
        { now, pri },
      );
    };
    if (S.voice.index) go();
    else S.voice.ready.then(go);
  }
  hush() {
    this.sim.sound.voice.stop('guide');
  }
  cabin(key: string) {
    const s = this.sim;
    if (s.f.type.small || !this.on || !s.sound.cx) return;
    s.sound.voice.later(s.sound.voice.index?.cap?.[key] ? 'cap' : 'crew', [key], 'cabin', { pri: 1 });
  }
  reset(o: FlightOptions) {
    this.said = new Set();
    this.wait = 0;
    this.t = 0;
    this.top = 0;
    this.hush();
    const s = this.sim,
      T = s.f.type,
      V = s.sound.voice;
    if (s.sound.cx)
      for (const k of [s.lesson?.l.id[0] === 't' ? 'tutor' : 'guide', 'me', 'twr', 'gnd', 'box'])
        V.ready.then(() => V.index && V.pack(k).catch(() => {}));
    if (s.lesson) return this.tell(s.lesson.l.id[0] === 't' ? `${s.lesson.l.id}.0` : [s.lesson.l.id, `${s.lesson.l.id}.0`], { pri: 1 });
    if (s.challenge) return this.tell(s.challenge.id, { pri: 1 });
    if (s.mission) return this.tell(s.mission.e.kind === 'photo' ? 'photo' : s.mission.e.id, { pri: 1 });
    if (s.job) this.tell('j.' + s.job.kind, { pri: 1 });
    if (o.auto) return;
    if (T.heli) return void (o.start === 'stand' && o.state === 'cold' && this.once('g.cold'));
    if (o.start === 'stand') {
      this.once(o.state === 'cold' ? 'g.cold' : this.sim.rollsOut ? 'g.apron' : 'g.push');
      if (o.state !== 'cold') this.pa = 6;
    } else if (o.start === 'runway') this.once('g.runway');
    else if (o.start === 'final') this.once('g.final');
  }
  once(k: string, cond = true) {
    if (!cond || this.said.has(k)) return false;
    this.said.add(k);
    this.tell(k, { pri: 1, show: k.startsWith('g.') && this.t > 3 });
    return true;
  }
  update(dt: number) {
    this.t += dt;
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.4;
    const s = this.sim,
      f = s.f,
      c = f.controls,
      T = f.type,
      jet = !T.prop,
      a = s.atc.state,
      kt = f.ias / KT,
      agl = f.agl / FT;
    if (s.rate > 2 || f.crashed) return;
    this.announce(f, a, !T.small);
    if (T.heli) {
      if (!s.lesson && !s.mission && !s.pilot.alone) this.rotor(f, a, agl);
      return;
    }
    if (s.lesson || s.mission || s.pilot.alone) return;
    if (kt > 20 && f.agl > 20) {
      if (s.warn === 'STALL') return this.repeat('g.slow', 9);
      if (s.warn === 'GEAR') return this.repeat('g.nogear', 9);
    }
    const last = T.flapName.length - 1,
      plan = s.plan,
      final = s.landEndAhead?.() ?? null;
    this.top = Math.max(this.top, f.altitude);
    if (f.onGround && !f.touch) {
      if (a === 'taxi') {
        this.once('g.taxi');
        if (s.atc.atHold && f.gs < 4) this.once('g.hold');
      }
      if (a === 'lineup') this.once('g.lineup', !this.said.has('g.runway'));
      if (a === 'lineup' && f.gs < 3 && s.atc.onRunway && this.said.has('g.lineup') && Math.abs(Math.sin((s.dep.h - f.heading) / 2)) < 0.05)
        this.once('g.runway');
      return;
    }
    if (f.onGround) {
      if (f.gs > 25) this.once(jet && !T.noRev ? 'g.roll' : 'g.rollp');
      else if (f.gs > 4 && s.atc.onRunway) this.once('g.vacate', !s.challenge);
      if (s.goalStand && f.gs < 1.2 && Math.hypot(s.goalStand.p[0] - f.p[0], s.goalStand.p[1] - f.p[2]) < T.noseTip + 6)
        this.once('g.stand');
      return;
    }
    if (this.said.has('g.runway') || a === 'departed' || a === 'enroute') {
      if (jet && c.gear && f.v[1] > 2 && agl > 60 && agl < 2500) this.once('g.gear');
      if (c.flaps && !T.mil && f.v[1] > 0 && agl > 900 && kt > f.speeds().clean * 0.92 && jet) this.once('g.clean');
      if (agl > 1300 && !s.ap.on && plan) this.once('g.auto');
      if (jet && f.altitude / FT > 10000 && f.v[1] > 1) this.once('g.ten');
      if (plan && plan.phase === 'cruise' && f.altitude > plan.cruise - 120) this.once('g.cruise');
      if (plan?.phase === 'descent' && this.top > f.altitude + 150) this.once('g.descent');
    }
    const e = final;
    if (e && e.dist < (jet ? 24000 : 8000) && (plan?.phase === 'approach' || s.challenge || s.ap.appr || e.dist < 9000)) {
      if (!c.flaps && !T.mil && e.dist > 9000) this.once('g.flap');
      if (jet && !c.gear && e.dist < 13000) this.once('g.down');
      else if (c.flaps < last && !T.mil && e.dist < 9500 && e.dist > 2500) this.once('g.full');
      if (e.dist < 5200 && e.dist > 1500 && !s.ap.on) {
        if (e.slope > 3.9) this.once('g.high');
        else if (e.slope < 2.2) this.once('g.low');
        else this.once('g.final');
      }
      if (agl < (jet ? 32 : 18) && !s.ap.on) this.once('g.flare');
    }
  }
  /** What the instructor says in a helicopter. */
  rotor(f: Flight, a: string, agl: number) {
    const s = this.sim,
      p = s.plan;
    if (f.onGround && !f.touch) {
      this.once('gh.lift', f.nr > 0.97);
      return;
    }
    if (f.onGround) {
      if (f.gs < 2) this.once('gh.down');
      return;
    }
    if (agl > 6 && agl < 90 && f.gs < 8 && !f.touch) this.once('gh.go');
    if (agl > 700 && !s.ap.on && p) this.once('g.auto');
    if (p?.phase === 'cruise' && f.altitude > p.cruise - 120) this.once('g.cruise');
    if (p?.phase === 'descent' && this.top > f.altitude + 150) this.once('g.descent');
    const e = s.landEndAhead?.();
    this.top = Math.max(this.top, f.altitude);
    if (e && e.dist < 4500 && e.dist > 900 && !s.ap.on) this.once('gh.final');
  }
  repeat(k: string, gap: number) {
    if (this.t - (this[k] ?? -99) < gap) return;
    this[k] = this.t;
    this.tell(k, { now: true, pri: 1 });
  }
  announce(f: Flight, a: string, jet: boolean) {
    if (!jet) return;
    const s = this.sim,
      pa = (k: string) => {
        if (!this.said.has(k)) {
          this.said.add(k);
          this.cabin(k);
        }
      };
    if (this.pa && this.t > this.pa && f.onGround && f.engines.some((e) => e.run) && s.sys.belts) {
      pa('a.hello');
      pa('a.safe');
      this.pa = 0;
    }
    if (a === 'lineup' && f.gs < 12 && f.onGround) pa('a.go');
    if (!f.onGround) {
      if (s.weather.i === 5 && f.agl > 900) pa('a.rough');
      else if (f.altitude > 3100 && f.v[1] > 0 && !s.sys.belts) pa('a.free');
      if (s.plan?.phase === 'descent' && this.top > f.altitude + 250) pa('a.down');
      if (s.plan?.phase === 'approach' && f.gear > 0.9) pa('a.land');
    } else if (f.touch && f.gs < 14 && s.airport && !s.challenge) pa('a.at.' + s.airport.d.icao);
  }
  step(id: string, i: number, done: boolean) {
    if (id[0] === 't') return this.tell(done ? 'pass' : `${id}.${i}`, { now: true, pri: 1 });
    this.tell([...(i ? [i % 2 ? 'next' : 'good'] : []), done ? 'pass' : `${id}.${i}`], { now: true, pri: 1 });
  }
  help() {
    this.tell(
      Array.from({ length: 6 }, (_, i) => 'h.' + i),
      { now: true, pri: 1 },
    );
  }
}
