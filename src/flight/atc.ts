// Radio: what can be asked for at each stage, the replies, and the taxi routes they give.
import { KT, FT, angle, windFrom } from '../core/core';
import { at } from '../world/airport';
import { dense, leadIn, Track } from '../world/traffic';
import { mainZ } from './taxi';
import type { Sim } from '../main';
import type { RunwayEnd } from '../core/domain';
import { COMMA, tr } from '../core/lang';
const hyp = Math.hypot,
  spell = { 0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'niner' };
export const digits = (t: string) =>
  String(t)
    .split('')
    .map((c) => spell[c] ?? { L: 'left', R: 'right', C: 'center' }[c] ?? c)
    .join(' ');
/** Ground, tower and approach of each airport, and the area control centre for those higher up. */
export const FREQ: any = {
  RCTP: ['121.7', '118.7', '125.1'],
  RCSS: ['121.9', '118.1', '119.7'],
  RCMQ: ['120.25', '118.75', '130.1'],
  RCKH: ['121.9', '118.7', '124.7'],
  RCYU: ['121.9', '118.1', '119.1'],
  RCFN: ['121.9', '118.1', '119.4'],
  RCNN: ['121.6', '118.4', '128.1'],
  RCQC: ['121.9', '118.3', '128.1'],
  RCKU: ['121.7', '118.6', '124.7'],
  control: '126.7',
};
const TOWERS = {
    RCTP: 'Taoyuan',
    RCSS: 'Songshan',
    RCMQ: 'Taichung',
    RCKH: 'Kaohsiung',
    RCYU: 'Hualien',
    RCFN: 'Fengnian',
    RCNN: 'Tainan',
    RCQC: 'Magong',
    RCKU: 'Chiayi',
  },
  NORTH = ['RCTP', 'RCSS', 'RCMQ', 'RCYU'];
/** What the controllers of an airport are called on the radio. */
export const unitOf = (icao: string) => ({
  twr: TOWERS[icao] ?? 'Taoyuan',
  app: !TOWERS[icao] || NORTH.includes(icao) ? 'Taipei' : 'Kaohsiung',
  zh: !TOWERS[icao] || NORTH.includes(icao) ? tr('台北近場台') : tr('高雄近場台'),
});
export const alt = (m: number) => {
  const ft = Math.round(m / FT / 100) * 100;
  return ft >= 11000 ? `flight level ${String(ft / 100).padStart(3, '0')}` : `${ft} feet`;
};

/** The controllers and the radio: what can be asked for, the clearances given, and the taxi routes. */
export class ATC {
  active: RunwayEnd;
  dial: any;
  sim: Sim;
  log: any[];
  standby: string;
  state: string;
  queue: any[];
  cleared: boolean;
  last: any;
  asked: number;
  freq: any;
  next: string = null;
  speaking: any;
  again: number;
  constructor(sim: Sim) {
    this.sim = sim;
    this.log = [];
    this.reset('parked');
    this.standby = '121.500';
  }
  reset(state: string) {
    this.state = state;
    this.queue = [];
    this.next = null;
    this.cleared = state !== 'parked';
    this.last = '';
    this.asked = 0;
    this.freq = this.f(state === 'parked' || state === 'taxi' ? 0 : state === 'lineup' ? 1 : 2);
  }
  f(i: number) {
    return (FREQ[this.sim.airport?.d.icao ?? this.sim.from] ?? FREQ.RCTP)[i];
  }
  get cs() {
    return this.sim.callsign ?? 'SKA127';
  }
  push(who: string, en: string, zh, wait = 0) {
    const q: any = { who, en, zh, t: wait };
    this.queue.push(q);
    return q;
  }
  get here() {
    return this.sim.airport?.d.icao ?? this.sim.from;
  }
  get unit() {
    return unitOf(this.here);
  }
  /** Call sign on first contact: wide-bodies say that they are heavy. */
  get full() {
    return this.cs + (this.sim.f.type.wide ? ' heavy' : '');
  }
  /** Who is listening on the frequency in use, for the subtitles. */
  get station() {
    return this.freq === FREQ.control ? tr('台北區管中心') : { gnd: tr('地面席'), twr: tr('塔台'), app: this.unit.zh }[this.desk];
  }
  /** Letter of the current airport information: a new one every hour. */
  get letter() {
    return String.fromCharCode(65 + (Math.floor(this.sim.minuteOfDay / 60 + (this.here ?? '').charCodeAt(3)) % 26));
  }
  /** Sends the aircraft to another frequency. The change is made just before the first call there. */
  hand(i: number) {
    const to = i === 3 ? FREQ.control : this.f(i);
    if (this.freq === to) return false;
    const U = this.unit,
      who = ['Ground', 'Tower', 'Approach'][i],
      name = i === 3 ? 'Taipei Control' : `${i === 2 ? U.app : U.twr} ${who}`,
      zh = i === 3 ? tr('台北區管中心') : i === 2 ? U.zh : i ? tr('塔台') : tr('地面席');
    this.queue.push({
      who: 'atc',
      en: `${this.cs}, contact ${name}, ${to}, good day.`,
      zh: tr`請聯絡${zh}，頻率 ${to}，再見。`,
      t: 0.4,
      reply: true,
    });
    this.next = to;
    return true;
  }
  /** Other aircraft on the same frequency. ask: what the pilot says first. */
  chatter(en: string, desk = /cleared (for|to)|go around|line up/.test(en) ? 'twr' : 'gnd', ask?: string) {
    if (
      desk !== this.desk ||
      (desk !== 'app' && this.sim.f.agl > 900) ||
      this.queue.length > 2 ||
      (this.sim.sound?.voice?.busy as any)?.guide
    )
      return;
    /* never talks over the spoken guide */ if (ask) this.push('pilot', ask, null, 0.3);
    this.push('other', en, null, 0.5);
  }
  update(dt: number) {
    if (this.queue.length) {
      const q = this.queue[0];
      q.t -= dt;
      if (q.t <= 0 && !(this.speaking > 0)) {
        this.queue.shift();
        this.log.push({ who: q.who, en: q.en, zh: q.zh, at: this.sim.minuteOfDay });
        if (this.log.length > 60) this.log.shift();
        if (q.who === 'atc') this.last = q.en.toUpperCase();
        this.speaking = Math.min(9, 1 + q.en.length * 0.055);
        if (q.tune) {
          this.standby = this.freq;
          this.freq = q.tune;
        }
        q.then?.();
        const said = this.log[this.log.length - 1];
        q.en = said.en;
        q.zh = said.zh;
        const t = this.sim.radio(q);
        if (t) this.speaking = t;
        if (q.who === 'atc' && q.reply) this.queue.unshift({ who: 'me', en: this.readback(q.en), zh: tr`複誦：${q.zh}`, t: 0.5 });
        if (q.who === 'other') this.queue.unshift({ who: 'pilot', en: this.readback(q.en, q.en.split(',')[0]), zh: null, t: 0.4 });
      }
    }
    this.speaking = Math.max(0, (this.speaking ?? 0) - dt);
    this.watch(dt);
  }
  /** The crew repeats a clearance and ends with its call sign. */
  readback(en, cs = this.cs) {
    const t = en
      .replace(cs + ', ', '')
      .replace(/^(Taipei|Kaohsiung) (Approach|Control), /, '')
      .replace(/wind [^,]*, (\d+ knots, )?/, '')
      .replace(/radar contact(, |\.$)/, '')
      .replace(/^roger, /, '')
      .replace(/^go around/, 'going around')
      .replace(/\.$/, '');
    return `${t || 'roger'}, ${cs}.`;
  }
  get desk() {
    return this.freq === this.f(0) ? 'gnd' : this.freq === this.f(1) ? 'twr' : 'app';
  }
  both(ask: string, askZh: string, en: string, zh: string, then?) {
    this.push('me', ask, askZh).tune = this.next;
    this.next = null;
    this.queue.push({
      who: 'atc',
      en,
      zh,
      t: 1,
      then,
      reply:
        /cleared|taxi to|climb|descend|squawk|push and|hold short|continue|maintain/.test(en) &&
        en.startsWith(this.cs) &&
        !/mayday/.test(en),
    });
  }
  get wind() {
    const f = this.sim.f,
      w = this.sim.windAt(f.p, true),
      k = Math.round(hyp(w[0], w[2]) / KT);
    return k < 2 ? 'wind calm' : `wind ${digits(String(Math.round(windFrom(w) / 10) * 10).padStart(3, '0'))} degrees, ${k} knots`;
  }

  /** Route on the ground, cut at the runway holding point. */
  routeTo(target, kind: string) {
    const sim = this.sim,
      d = sim.airport?.d,
      f = sim.f;
    if (!d) return null;
    const parked = sim.stand && hyp(sim.stand.p[0] - f.p[0], sim.stand.p[1] - f.p[2]) < Math.max(25, f.type.noseTip + 10);
    if (parked) {
      const ids = d.route(sim.stand.node, target);
      return ids && { kind, path: ids, names: d.names(ids), pts: ids.map((i: number) => [...d.nodes[i].p]) };
    }
    // out on the taxiways: on along the one it stands on, the way the nose points
    const at = this.standsOn();
    if (!at) return null;
    for (const [to, from] of [
      [at.ahead, at.behind],
      [at.behind, at.ahead],
    ]) {
      const a = d.nodes[from].p,
        b = d.nodes[to].p,
        l = hyp(b[0] - a[0], b[1] - a[1]) || 1,
        ids = d.route(to, target, [(b[0] - a[0]) / l, (b[1] - a[1]) / l]);
      if (!ids) continue;
      const first = d.names([from, to]),
        names = d.names(ids);
      return {
        kind,
        path: ids,
        names: first[0] && first[0] !== names[0] ? [...first, ...names] : names,
        pts: [[f.p[0], f.p[2]], ...(at.off > 6 ? [at.q] : []), ...ids.map((i: number) => [...d.nodes[i].p])],
      };
    }
    return null;
  }
  /** The piece of taxiway or runway under the aircraft, and which of its ends lies ahead. */
  private standsOn() {
    const f = this.sim.f,
      d = this.sim.airport.d,
      u = [Math.sin(f.heading), -Math.cos(f.heading)];
    let best: { ahead: number; behind: number; q: number[]; off: number } = null,
      m = Infinity;
    d.nodes.forEach((n, i) => {
      for (const e of n.e) {
        if (e.to < i || e.kind === 'stand') continue;
        const o = d.nodes[e.to].p,
          x = o[0] - n.p[0],
          z = o[1] - n.p[1],
          l = hyp(x, z) || 1,
          c = (x * u[0] + z * u[1]) / l,
          t = Math.min(1, Math.max(0, ((f.p[0] - n.p[0]) * x + (f.p[2] - n.p[1]) * z) / l / l)),
          q = [n.p[0] + x * t, n.p[1] + z * t],
          off = hyp(q[0] - f.p[0], q[1] - f.p[2]),
          /* at a junction, the one that runs the way the nose points */ cost = off + (1 - Math.abs(c)) * 25;
        if (cost < m) {
          m = cost;
          best = { ahead: c >= 0 ? e.to : i, behind: c >= 0 ? i : e.to, q, off };
        }
      }
    });
    return best;
  }
  /** Metres from the aircraft to the nearest point of the guidance line. */
  private strayed(pts: number[][]) {
    const f = this.sim.f;
    let m = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1],
        x = pts[i][0] - a[0],
        z = pts[i][1] - a[1],
        t = Math.min(1, Math.max(0, ((f.p[0] - a[0]) * x + (f.p[2] - a[1]) * z) / (x * x + z * z || 1)));
      m = Math.min(m, hyp(f.p[0] - a[0] - x * t, f.p[2] - a[1] - z * t));
    }
    return m;
  }
  private astray = 0;
  private looked = 0;
  /** Keeps the guidance line on the ground whenever there is somewhere to taxi to: it does not wait for the radio, and it is drawn again when the aircraft goes another way. */
  private guideLine(dt: number) {
    const s = this.sim,
      f = s.f,
      r = s.route;
    if (!f.onGround || s.ground.push || !s.airport || s.pilot.rest || f.crashed) return;
    this.looked -= dt;
    if (this.looked > 0) return;
    this.looked = 0.5;
    const in_ = this.state === 'landed' || this.state === 'taxiin';
    if (in_ && !r?.end) {
      if (f.gs < 30) {
        this.taxiIn();
        this.looked = 2;
      }
      return;
    }
    if (!in_ && !r && s.dep && ['pushed', 'parked', 'taxi'].includes(this.state) && f.gs > 1 && !this.onRunway) {
      this.taxiOut();
      this.looked = 2;
      return;
    }
    if (!r?.pts || r.kind === 'line' || f.gs < 1 || (in_ ? r.kind !== 'in' : r.kind !== 'out')) return void (this.astray = 0);
    this.astray = this.strayed(r.pts) > 35 ? this.astray + 0.5 : 0;
    if (this.astray < 1.5) return;
    this.astray = 0;
    this.looked = 3;
    if (in_ ? this.taxiIn() : this.taxiOut()) s.hint(tr('你離開了原本的路線，藍色箭頭已經重新規劃'));
  }
  /** Pushed back, the aircraft faces the way it was pushed for: it goes on along that one, and never turns round between the stands. */
  pushedTo(end: RunwayEnd) {
    const sim = this.sim,
      o = sim.ground.out,
      f = sim.f;
    if (!o || o.end !== end || sim.ground.push || (sim.stand && hyp(sim.stand.p[0] - f.p[0], sim.stand.p[1] - f.p[2]) < 25)) return null;
    const e = o.plan.push.at(o.plan.push.length),
      m = mainZ(f.type);
    if (hyp(e.x - f.p[0] - Math.sin(f.heading) * m, e.z - f.p[2] + Math.cos(f.heading) * m) > 30 || Math.abs(angle(e.h - f.heading)) > 0.8)
      return null;
    return { kind: 'out', path: o.plan.path, names: o.plan.names, pts: [[f.p[0], f.p[2]], ...o.plan.way.map((p) => [...p])] };
  }
  holdOf(track: Track, end: RunwayEnd) {
    return this.sim.traffic.holdAt(track, end);
  }
  taxiOut() {
    const sim = this.sim,
      end = sim.dep,
      d = sim.airport.d,
      r = this.pushedTo(end) ?? this.routeTo(d.start(end), 'out');
    if (!r) return false;
    const T = new Track(r.pts),
      h = this.holdOf(T, end);
    (r as any).full = dense([...r.pts, at(end.f, 260)], 5);
    (r as any).hold = T.at(h);
    let cut = T.s.findIndex((s) => s > h);
    if (cut < 0) cut = T.p.length;
    (r as any).holdIndex = cut;
    r.pts = [...T.p.slice(0, cut), (r as any).hold];
    sim.route = r;
    sim.taxi = { path: r.pts };
    sim.guide.set(r.pts);
    return true;
  }
  lineUp() {
    const sim = this.sim,
      r = sim.route;
    if (r?.full) {
      sim.taxi = { path: r.full };
      sim.guide.set(r.full.slice(Math.max(0, r.holdIndex - 4)));
      r.kind = 'line';
    }
  }
  taxiIn() {
    const sim = this.sim,
      d = sim.airport?.d;
    if (!d) return false;
    if (!sim.goalStand || !d.stands.includes(sim.goalStand) || sim.traffic.taken?.has(sim.goalStand)) sim.goalStand = this.pickStand(d);
    const T = sim.f.type,
      Q = sim.traffic,
      block = (r) => (r ? Q.blockers(r.pts) : null);
    let r = this.wayTo(sim.goalStand),
      B = block(r);
    /* between two parked aircraft there may be too little room to turn in: another stand, or else they have left by then */
    if (B?.length) {
      let n = 0;
      for (const k of d.stands) {
        if (
          k === sim.goalStand ||
          k === sim.stand ||
          Q.taken?.has(k) ||
          k.room < Math.min(T.span / 2, 30) ||
          !(T.remote ? !k.jet : k.jet || T.small)
        )
          continue;
        if (n++ > 11) break;
        const q = this.wayTo(k);
        if (q && !block(q).length) {
          sim.goalStand = k;
          r = q;
          B = null;
          break;
        }
      }
      for (const o of B ?? []) if (o?.parked && hyp(o.p[0] - sim.f.p[0], o.p[2] - sim.f.p[2]) > 300) Q.drop(o);
    }
    if (!r) return false;
    sim.route = r;
    sim.taxi = { path: r.pts };
    sim.guide.set(r.pts);
    return true;
  }
  /** The way from here to a stand. */
  wayTo(s) {
    const sim = this.sim,
      d = sim.airport.d,
      on = d.onRunway(sim.f.p[0], sim.f.p[2]);
    let r: any = null;
    if (on) {
      const e = d.ends
        .filter((q) => q.runway === on.r)
        .sort((a, b) => Math.abs(angle(a.h - sim.f.heading)) - Math.abs(angle(b.h - sim.f.heading)))[0];
      /* while still fast, only the exits that it can slow down for */ const need = Math.max(0, sim.f.gs ** 2 - 200) / 2.5 - 25,
        from = (m: number) => sim.traffic.turnOff(e, [sim.f.p[0] + e.f.dx * m, sim.f.p[2] + e.f.dz * m] as any, s),
        out = from(need) ?? from(-25);
      if (out)
        r = {
          kind: 'in',
          path: out.path,
          names: d.names(out.path),
          pts: [
            [sim.f.p[0], sim.f.p[2]],
            ...(out.s - ((sim.f.p[0] - e.x) * e.f.dx + (sim.f.p[2] - e.z) * e.f.dz) > 70 ? [at(e.f, out.s - 45)] : []),
            ...out.path.map((i: number) => d.nodes[i].p),
          ],
        };
    }
    if (on && !r) {
      /* past the last way off: turn round and go back to it along the runway */ const e = d.ends.find((q) => q.runway === on.r),
        f = sim.f,
        k = d.closest(
          f.p[0],
          f.p[2],
          (n) => Math.abs(-(n.p[0] - e.x) * e.f.dz + (n.p[1] - e.z) * e.f.dx) < e.w * 0.55 && n.e.some((q) => q.kind === 'taxi'),
        ),
        path = k < 0 ? null : d.route(k, s.node);
      if (path) r = { kind: 'in', path, names: d.names(path), pts: [[f.p[0], f.p[2]], ...path.map((i: number) => d.nodes[i].p)] };
    }
    r ??= this.routeTo(s.node, 'in');
    if (!r) return null;
    const b = sim.f.type.noseTip + 0.9;
    r.pts = dense(leadIn(r.pts, s, b), 5);
    r.end = true;
    return r;
  }
  pickStand(d) {
    const T = this.sim.f.type,
      need = T.span / 2,
      ok = d.stands.filter((s) => !this.sim.traffic.taken?.has(s) && s !== this.sim.stand);
    const s =
        ok.filter((s) => s.room >= Math.min(need, 30) && (T.remote ? !s.jet : s.jet || T.small)).sort(() => Math.random() - 0.5)[0] ??
        ok[0] ??
        d.stands.find((k) => k !== this.sim.stand && this.sim.traffic.taken?.get(k)?.parked) ??
        d.stands[0],
      q = this.sim.traffic.taken?.get(s);
    if (q?.parked) this.sim.traffic.drop(q);
    return s;
  }
  via(r) {
    return r.names.length
      ? ` via ${r.names
          .slice(0, 6)
          .map((n) => digits(n))
          .join(', ')}`
      : '';
  }

  options() {
    const sim = this.sim,
      f = sim.f,
      d = sim.airport?.d,
      o = [],
      add = (label: string, run) => o.push({ label, run }),
      en = `runway ${digits(sim.dep?.name ?? '')}`;
    if (!d && f.onGround) return o;
    if (f.onGround && !['landed', 'taxiin'].includes(this.state)) {
      add(tr('收聽機場資訊 ATIS'), () => {
        const e = this.active ?? sim.dep;
        this.push(
          'atc',
          `${d.english} airport information ${this.letter}. ${this.wind}. Runway in use ${digits(e.name)}. ${sim.skyWord()}. QNH ${Math.round(sim.qnh ?? 1013)}. Advise on initial contact you have information ${this.letter}.`,
          tr`${d.name}資訊 ${this.letter}：使用 ${e.name} 跑道，${sim.windText()}，高度表 ${sim.qnh ?? 1013}。`,
        );
      });
      if (!this.cleared) add(tr('要求放行許可'), () => this.clear());
      if (['parked'].includes(this.state) && !sim.rollsOut) add(tr('要求後推'), () => this.back());
      if (['parked', 'pushed'].includes(this.state)) add(tr`要求滑行到 ${sim.dep?.name} 跑道`, () => this.taxi());
      if (['taxi', 'hold', 'pushed', 'parked'].includes(this.state) && (this.atHold || this.onRunway))
        add(tr('準備好了，要求起飛'), () => this.takeoff());
      if (this.state === 'taxi')
        add(tr('重複滑行指示'), () =>
          this.both(
            'Say again taxi instructions?',
            tr('請重複滑行指示。'),
            `${this.cs}, taxi to holding point ${en}${this.via(sim.route)}.`,
            tr`滑行到 ${sim.dep.name} 跑道等待點${sim.route.names.length ? tr('，經由 ') + sim.route.names.slice(0, 6).join(COMMA) : ''}。`,
          ),
        );
    } else if (!f.onGround) {
      if (this.state === 'departed') add(tr('聯絡離場管制'), () => this.departure());
      if (sim.arr) {
        if (!['approach', 'cleared'].includes(this.state))
          add(tr`要求 ${sim.arr.airport} ${sim.arr.name} 跑道 ILS 進場`, () => this.approach());
        if (this.state === 'approach') add(tr('回報進場，要求落地許可'), () => this.land());
        if (this.state === 'cleared' || this.state === 'approach') add(tr('重飛'), () => this.around());
      }
      add(tr('要求更高高度'), () => this.level(610));
      add(tr('要求更低高度'), () => this.level(-610));
      add(tr('緊急狀況 MAYDAY'), () => this.mayday());
    } else add(tr('要求滑行到停機位'), () => this.inbound());
    return o;
  }
  clear() {
    const s = this.sim,
      p = s.plan;
    this.cleared = true;
    s.squawk = String(2000 + Math.floor(Math.random() * 700)).replace(/[89]/g, '4');
    this.both(
      `${s.airport.d.english} Ground, ${this.full}, information ${this.letter}, request IFR clearance${p ? ' to ' + p.to.english : ''}.`,
      tr`${s.airport.d.short}地面席，${this.cs}，要求${p ? tr('飛往') + p.to.short + tr('的') : ''}放行許可。`,
      p
        ? `${this.cs}, cleared to ${p.to.english} airport as filed, climb and maintain ${alt(p.cruise)}, squawk ${digits(s.squawk)}.`
        : `${this.cs}, local flight approved, squawk ${digits(s.squawk)}.`,
      p
        ? tr`許可飛往${p.to.name}，爬升並保持 ${Math.round(p.cruise / FT / 100) * 100} 呎，應答機 ${s.squawk}。`
        : tr`許可本場飛行，應答機 ${s.squawk}。`,
    );
  }
  back() {
    if (!this.cleared) this.clear();
    const s = this.sim;
    this.both(
      `${this.cs}, request push and start.`,
      tr('要求後推並啟動發動機。'),
      `${this.cs}, push and start approved, facing runway ${digits(s.dep.name)}.`,
      tr('許可後推並啟動。'),
      () => {
        this.taxiOut();
        s.guide.set(null);
        s.ground.startPush();
      },
    );
  }
  taxi() {
    const s = this.sim;
    this.both(
      `${this.cs}, request taxi.`,
      tr('要求滑行。'),
      `${this.cs}, taxi to holding point runway ${digits(s.dep.name)}.`,
      s.quiet ? tr`滑行到 ${s.dep.name} 跑道等待點。` : tr`滑行到 ${s.dep.name} 跑道等待點，跟著藍色箭頭。`,
      () => {
        if (this.taxiOut()) {
          this.state = 'taxi';
          const q = this.log[this.log.length - 1];
          q.en = q.en.replace(/\.$/, `${this.via(s.route)}.`);
        } else s.note(tr('找不到滑行路線'));
      },
    );
  }
  get onRunway() {
    const s = this.sim,
      d = s.airport?.d;
    return !!d?.onRunway(s.f.p[0], s.f.p[2]);
  }
  get atHold() {
    const r = this.sim.route,
      f = this.sim.f;
    return (
      !!r?.hold &&
      hyp(r.hold[0] - f.p[0], r.hold[1] - f.p[2]) < 60 + f.type.noseTip &&
      !this.sim.traffic.ahead({ heading: f.heading, p: f.p, type: f.type, gs: 0 }, 45)
    );
  }
  takeoff() {
    const s = this.sim,
      end = s.dep,
      who = s.traffic.busy(end, null),
      ask = this.hand(1) ? `${this.unit.twr} Tower, ${this.full}, ready for departure.` : `${this.cs}, ready for departure.`;
    if (who && who !== s.f) {
      this.both(
        ask,
        tr('準備好起飛。'),
        `${this.cs}, hold short, traffic on ${who.state === 'final' ? 'final' : 'the runway'}.`,
        tr`在跑道外等待，${who.state === 'final' ? tr('有飛機正在進場') : tr('跑道上有飛機')}。`,
        () => (this.again = 14),
      );
      this.state = 'hold';
      return;
    }
    const wake = s.traffic.since < 150 && !s.f.type.wide;
    this.both(
      ask,
      tr('準備好起飛。'),
      `${this.cs}, ${this.wind}, ${wake ? 'caution wake turbulence, ' : ''}runway ${digits(end.name)}, cleared for take-off.`,
      wake ? tr`注意前機尾流，${end.name} 跑道，許可起飛。` : tr`${end.name} 跑道，許可起飛。`,
      () => {
        this.state = 'lineup';
        this.lineUp();
      },
    );
  }
  departure() {
    this.state = 'enroute';
    const p = this.sim.plan,
      new_ = this.hand(2),
      A = this.unit.app;
    this.both(
      new_
        ? `${A} Approach, ${this.full}, passing ${alt(this.sim.f.altitude)}, climbing.`
        : `${this.cs}, passing ${alt(this.sim.f.altitude)}.`,
      tr`${this.unit.zh}，回報目前高度，爬升中。`,
      `${this.cs}, ${A} Approach, radar contact${p ? `, climb and maintain ${alt(p.cruise)}, proceed on course` : ', fly at your discretion'}.`,
      p ? tr`雷達識別，爬升到 ${Math.round(p.cruise / FT / 100) * 100} 呎，直飛 ${p.next.name}。` : tr('雷達識別，請自行導航。'),
    );
  }
  /** From the approach controller to the area centre on the way up, and back again on the way down. */
  change(i: number) {
    const s = this.sim,
      p = s.plan,
      y = s.f.altitude,
      up = s.f.v[1] > 1.5,
      down = s.f.v[1] < -1.5;
    this.hand(i);
    const name = i === 3 ? 'Taipei Control' : `${this.unit.app} Approach`,
      zh = i === 3 ? tr('台北區管中心') : this.unit.zh;
    this.both(
      `${name}, ${this.full}, ${up ? `passing ${alt(y)}, climbing` : down ? `passing ${alt(y)}, descending` : `maintaining ${alt(y)}`}.`,
      tr`${zh}，回報目前高度。`,
      `${this.cs}, ${name}, radar contact${i === 3 && p && up ? `, climb and maintain ${alt(p.cruise)}` : ''}.`,
      i === 3 && p && up ? tr`雷達識別，爬升並保持 ${Math.round(p.cruise / FT / 100) * 100} 呎。` : tr('雷達識別。'),
    );
  }
  approach() {
    const e = this.sim.arr,
      new_ = this.hand(2);
    this.state = 'approach';
    this.both(
      new_
        ? `${this.unit.app} Approach, ${this.full}, information ${this.letter}, request ILS runway ${digits(e.name)}.`
        : `${this.cs}, request ILS runway ${digits(e.name)}.`,
      tr`要求 ${e.name} 跑道 ILS 進場。`,
      `${this.cs}, cleared ILS runway ${digits(e.name)} approach, QNH ${Math.round(this.sim.qnh ?? 1013)}, report established.`,
      tr`許可 ${e.name} 跑道 ILS 進場，頻率 ${e.freq}，高度表 ${Math.round(this.sim.qnh ?? 1013)}，對準後回報。`,
      () => {
        this.sim.ap.ils = e;
      },
    );
  }
  land() {
    const s = this.sim,
      e = s.arr,
      who = s.airport?.d.icao === e.airport ? s.traffic.busy(e, null) : null;
    if (this.desk === 'app') this.push('me', `established ILS runway ${digits(e.name)}, ${this.cs}.`, tr`已對準 ${e.name} 跑道。`);
    const ask = this.hand(1)
      ? `${this.unit.twr} Tower, ${this.full}, ILS runway ${digits(e.name)}.`
      : `${this.cs}, ILS runway ${digits(e.name)}.`;
    if (who && who !== s.f) {
      this.both(
        ask,
        tr('塔台，正在進場。'),
        `${this.cs}, continue approach, traffic on the runway.`,
        tr('繼續進場，跑道上有飛機。'),
        () => (this.again = 10),
      );
      return;
    }
    this.state = 'cleared';
    this.both(
      ask,
      tr('塔台，正在進場。'),
      `${this.cs}, ${this.wind}, runway ${digits(e.name)}, cleared to land.`,
      tr`${e.name} 跑道，許可落地。`,
    );
  }
  around() {
    this.state = 'enroute';
    this.both(
      `${this.cs}, going around.`,
      tr('重飛。'),
      `${this.cs}, roger, climb to 4000 feet, fly runway heading.`,
      tr('收到，爬升到 4,000 呎，保持跑道航向。'),
      () => this.sim.goAround?.(),
    );
  }
  level(d: number) {
    const s = this.sim,
      a = Math.max(610, Math.round((s.ap.sel.alt + d) / 304.8) * 304.8);
    this.both(
      `${this.cs}, request ${d > 0 ? 'higher' : 'lower'}.`,
      tr`要求${d > 0 ? tr('更高') : tr('更低')}的高度。`,
      `${this.cs}, ${d > 0 ? 'climb' : 'descend'} and maintain ${alt(a)}.`,
      tr`${d > 0 ? tr('爬升') : tr('下降')}並保持 ${Math.round(a / FT)} 呎。`,
      () => {
        s.ap.sel.alt = a;
        if (s.plan) s.plan.cruise = a;
      },
    );
  }
  mayday() {
    this.sim.squawk = '7700';
    this.both(
      `Mayday, mayday, mayday, ${this.cs}.`,
      tr('MAYDAY，宣告緊急狀況。'),
      `${this.cs}, roger mayday, squawk seven seven zero zero, all runways available, emergency services standing by.`,
      tr('收到，應答機 7700，所有跑道可用，消防救護待命。'),
    );
  }
  inbound() {
    const s = this.sim;
    this.state = 'taxiin';
    this.hand(0);
    this.both(
      `${this.unit.twr} Ground, ${this.full}, runway vacated, request taxi.`,
      tr('地面席，要求滑行到停機位。'),
      `${this.cs}, taxi to stand.`,
      tr('滑行到停機位。'),
      () => {
        if (s.route?.end || this.taxiIn()) {
          const q = this.log[this.log.length - 1];
          q.en = `${this.cs}, taxi to stand ${s.goalStand.ref}${this.via(s.route)}.`;
          q.zh = tr`滑行到 ${s.goalStand.ref} 停機位，跟著藍色箭頭。`;
          if (s.quiet) q.zh = tr`滑行到 ${s.goalStand.ref} 停機位。`;
          s.hint(q.zh);
        }
      },
    );
  }
  /** Moves the conversation on with the flight, and speaks for a copilot that has the radio. */
  watch(dt = 1 / 60) {
    const s = this.sim,
      f = s.f;
    if (this.again > 0) this.again -= dt;
    if (['lineup', 'taxi', 'hold', 'parked', 'pushed'].includes(this.state) && !f.onGround && f.agl > 15) {
      this.state = 'departed';
      s.guide.set(null);
      s.taxi = null;
      s.route = null;
      s.stand = null;
    }
    if (!f.onGround && f.agl > 30 && ['landed', 'taxiin'].includes(this.state)) {
      /* off again after touching down: the way in from the next landing is another one */
      this.state = 'enroute';
      s.guide.set(null);
      s.route = s.taxi = null;
    }
    this.guideLine(dt);
    if (!f.onGround && this.state === 'taxiin' && !(f.type.heli && f.agl < 15)) this.state = 'enroute';
    if (f.onGround && ['approach', 'cleared', 'enroute', 'departed'].includes(this.state) && f.gs < 45) {
      this.state = 'landed';
    }
    if (!s.set.radio || this.queue.length || this.speaking > 0) return;
    const now = this.sim.time;
    if (now < this.asked) return;
    const wait = (n: number) => (this.asked = now + n);
    if (this.state === 'departed' && f.agl > 450) {
      this.departure();
      wait(20);
    } else if (this.state === 'enroute' && s.arr && s.plan?.phase === 'approach') {
      this.approach();
      wait(20);
    } else if (this.state === 'enroute' && this.freq !== FREQ.control && f.altitude > 6000 && f.v[1] > -2 && !f.type.light) {
      this.change(3);
      wait(25);
    } else if (this.state === 'enroute' && s.airport && this.freq !== this.f(2) && f.altitude < 5600 && f.v[1] < 2) {
      this.change(2);
      wait(25);
    } else if (this.state === 'approach' && s.ap.beam?.valid && s.ap.beam.dist < 13000 && !(this.again > 0)) {
      this.land();
      wait(12);
    } else if (this.state === 'landed' && f.gs < 22 && s.airport) {
      this.inbound();
      wait(30);
    } else if ((this.state === 'taxi' || this.state === 'hold') && this.atHold && f.gs < 1.5 && !(this.again > 0)) {
      this.takeoff();
      wait(8);
    }
  }
}
