// Practice duels between two fighters. Nothing is ever fired: whoever holds a steady lock from behind for three seconds takes the round.
// The two pilots also talk and fly together: greetings, formation, a fight, and another one.
import { V, DEG, FT, KT, NM, clamp, angle } from '../core/core';
import { rotate } from '../flight/physics';
import { Plane } from '../world/traffic';
import { AIRPORTS } from '../world/airport';
import { SANS, tr } from '../core/lang';
import { Mission } from './events';
import { BUBBLE, FLOOR, LOCK, Rival, SKILLS, lacking, len, sight, sub, type Body } from './rival';
import { save } from './play';
import type { Sim } from '../main';
import type { Vec } from '../core/domain';

export const DUELS = [
  {
    id: 'd1',
    kind: 'duel',
    name: tr('追上僚機'),
    text: tr('F-16V 對經國號。對手只轉彎，不會鎖定你，適合第一次練。'),
    type: 'F16',
    foe: 'FCK1',
    livery: 0,
    call: 'Cobra 2',
    level: 0,
    from: 'RCYU',
    hour: 9,
    weather: 1,
  },
  {
    id: 'd2',
    kind: 'duel',
    name: tr('互相纏鬥'),
    text: tr('經國號對幻象 2000。對手會閃躲，也會繞到你後面鎖定你。'),
    type: 'FCK1',
    foe: 'M2000',
    livery: 0,
    call: 'Mirage 2',
    level: 1,
    from: 'RCYU',
    hour: 15.5,
    weather: 2,
  },
  {
    id: 'd3',
    kind: 'duel',
    name: tr('挑戰教官'),
    text: tr('F-16V 對 F-16V。教官反應快，轉得也急。'),
    type: 'F16',
    foe: 'F16',
    livery: 1,
    call: 'Viper 2',
    level: 2,
    from: 'RCYU',
    hour: 16.8,
    weather: 1,
  },
];
/** Rounds needed to win. */
const ROUNDS = 3,
  GREEN = '#7dffa6',
  AMBER = '#ffd24a',
  RED = '#ff5b49',
  hyp = Math.hypot;
type Phase = 'join' | 'split' | 'fight' | 'rest' | 'over';
/** One side's seeker: a lock, and how long it has counted. */
export interface Seeker {
  on: boolean;
  /** Seconds until the lock has settled. */ settle: number;
  /** Seconds outside the limits. */ lost: number;
  held: number;
}
const seeker = (): Seeker => ({ on: false, settle: 0, lost: 0, held: 0 });

export class Duel extends Mission {
  foe: Plane;
  rival: Rival;
  phase: Phase = 'join';
  mine = seeker();
  theirs = seeker();
  score = [0, 0];
  watching = false;
  protected left = 0;
  protected fought = 0;
  /** Seconds before the other pilot can look for a lock again. */
  protected blind = 0;
  protected deep = 0;
  protected fouls = 0;
  protected close = false;
  protected told = 0;
  protected beeped = 0;
  protected hail = 1.5;
  protected banks: { at: number; side: number }[] = [];
  protected greeted = -99;
  protected look: [number, number] | null = null;
  protected cv: HTMLCanvasElement;
  /** Where the other aircraft was, for the replay: time, place, attitude and power. */
  protected tape: number[][] = [];
  protected live: number[] = [];
  constructor(sim: Sim, e) {
    super(sim, e);
    this.cv = document.createElement('canvas');
    this.cv.id = 'aim';
    this.cv.setAttribute('aria-hidden', 'true');
    document.body.append(this.cv);
  }
  async prepare(loading) {
    const { sim, e } = this,
      f = sim.f,
      a = AIRPORTS.find((q) => q.icao === e.from),
      // over the sea off Hualien, along the coast
      x = a.x + 34000,
      z = a.z + 9000,
      y = 15000 * FT,
      h = 15 * DEG;
    await sim.terrain.settle(x, y, z, loading);
    f.place([x, y, z], h, 225, 0, { throttle: 0.72, gear: false });
    f.gear = 0;
    this.foe = new Plane(e.foe, e.livery, e.call);
    Object.assign(this.foe, { parked: false, onGround: false, state: 'duel', lights: { nav: true, beacon: false, strobe: true } });
    Object.assign(this.foe.f, { gear: 0, flap: 0 });
    await this.foe.make(sim.terrain);
    const s = Math.sin(h),
      c = Math.cos(h);
    this.rival = new Rival([x + c * 90 - s * 120, y + 15, z + s * 90 + c * 120], f.v, { ...SKILLS[e.level] });
    this.copy();
  }
  // ---------- talking ----------
  protected say(me: boolean, en: string, zh: string) {
    const q = this.sim.atc.push(me ? 'me' : 'pilot', en, zh);
    if (!me) q.name = this.e.call;
  }
  protected ask(en: string, zh: string, en2: string, zh2: string) {
    this.say(true, en, zh);
    this.say(false, en2, zh2);
  }
  /** What the buttons and keys do. */
  act(k: string) {
    const R = this.rival;
    if (this.sim.paused && k !== 'again') return;
    if (k === 'start' && this.phase === 'join') {
      if (Math.max(...this.score) >= ROUNDS) this.fresh();
      this.phase = 'split';
      this.left = 11;
      R.tell('split');
      this.ask(
        `${this.e.call}, turn out for the setup.`,
        tr('先拉開距離，準備開始。'),
        'Turning out. Good luck.',
        tr('拉開中，祝你好運。'),
      );
      this.sim.note(tr('保持直飛，對手會先拉開距離'), false, 4500);
    } else if (k === 'lock') this.lock();
    else if (k === 'watch') {
      this.watching = !this.watching;
      this.look = null;
      if (!this.watching) this.sim.cams.look(1);
      if (!this.watching && this.sim.cams.view !== 'cockpit') this.sim.cams.yaw = this.sim.cams.tilt = 0;
    } else if (k === 'wave') this.wave();
    else if (k === 'side') {
      R.side *= -1;
      this.ask(
        `${this.e.call}, cross to the other side.`,
        tr('請換到另一邊。'),
        R.side > 0 ? 'Moving to your right side.' : 'Moving to your left side.',
        R.side > 0 ? tr('換到你的右邊。') : tr('換到你的左邊。'),
      );
    } else if (k === 'stop' && this.phase !== 'join') {
      this.ask('Knock it off, knock it off.', tr('停止對戰。'), 'Knock it off. Rejoining on your wing.', tr('停止對戰，回到你旁邊編隊。'));
      this.calm();
    } else if (k === 'again') {
      this.sim.ui.closeSheet();
      this.sim.pause(false);
      this.fresh();
      this.calm();
      this.say(false, 'On your wing. Ready when you are.', tr('我在你旁邊，準備好就開始。'));
    }
    this.sim.ui.objective();
  }
  /** Keys that only a duel uses. */
  key(code: string) {
    const k = { Enter: this.phase === 'join' ? 'start' : 'lock', KeyV: 'watch' }[code];
    if (!k) return false;
    this.act(k);
    return true;
  }
  protected fresh() {
    this.score = [0, 0];
    this.fought = this.fouls = 0;
  }
  /** Back to formation, with the score as it is. */
  protected calm() {
    this.phase = 'join';
    this.mine = seeker();
    this.theirs = seeker();
    this.rival.tell('join');
  }
  /** Rocks the wings of the player's aircraft for them. */
  protected wave() {
    const sim = this.sim;
    if (sim.show) return;
    if (sim.ap.on) sim.do('apOff');
    const end = sim.time + 2.6;
    sim.show = (s: Sim) => {
      const t = end - s.time;
      if (t <= 0 && Math.abs(s.f.bank) < 4 * DEG) s.show = null;
      if (t < -2) s.show = null;
      const want = t > 0.5 ? Math.sin((2.6 - t) * 5.2) * 42 * DEG : 0;
      return [clamp((want - s.f.bank) * 1.6, -0.8, 0.8), 0];
    };
  }
  /** Notices wing rocking, however it was flown: three banks to alternate sides within five seconds. */
  protected rocking() {
    const b = this.sim.f.bank / DEG,
      side = b > 14 ? 1 : b < -14 ? -1 : 0,
      L = this.banks,
      t = this.time;
    if (side && L[L.length - 1]?.side !== side) L.push({ at: t, side });
    while (L.length && t - L[0].at > 5) L.shift();
    if (L.length < 3 || Math.abs(b) > 75 || this.phase !== 'join' || t - this.greeted < 7) return;
    L.length = 0;
    this.greeted = t;
    this.rival.rock = 2.4;
    this.say(false, 'I see your wing rock. Hello to you too.', tr('看到你搖機翼了，你好！'));
  }
  // ---------- locking ----------
  get me(): Body {
    const f = this.sim.f;
    return { p: f.p, v: f.v, nose: rotate(f.q, [0, 0, 1]) };
  }
  protected lock() {
    const L = this.mine;
    if (L.on) {
      this.mine = seeker();
      this.sim.note(tr('解除鎖定'), false, 1000);
      return;
    }
    const s = sight(this.me, this.rival);
    if (s.off > LOCK.find || s.d > LOCK.far) return this.sim.note(tr('對手不在雷達範圍內，先把機頭轉向對手'), false, 2200);
    L.on = true;
    L.settle = 0.7;
    L.lost = L.held = 0;
  }
  /** Runs one seeker. Returns true when it has held long enough. */
  protected track(L: Seeker, s: ReturnType<typeof sight>, dt: number) {
    if (!L.on) return false;
    L.settle = Math.max(0, L.settle - dt);
    L.lost = s.off > LOCK.keep || s.d > LOCK.far ? L.lost + dt : 0;
    if (L.lost > 1) {
      Object.assign(L, seeker());
      return false;
    }
    const good = !L.settle && !lacking(s);
    L.held = clamp(L.held + (good ? dt : -dt * 1.2), 0, LOCK.need);
    return this.phase === 'fight' && L.held >= LOCK.need;
  }
  /** A round is over. who: 0 the player, 1 the other pilot. */
  protected point(who: number, floor = false) {
    this.score[who]++;
    this.mine = seeker();
    this.theirs = seeker();
    this.deep = 0;
    const S = this.sim.sound;
    S.beep(who ? 300 : 1180, 0.35, 0.09);
    if (!who) setTimeout(() => S.beep(1480, 0.4, 0.09), 170);
    if (floor) this.say(false, 'Below the floor. That round is mine.', tr('你低於訓練高度，這回合算我的。'));
    else if (who) this.say(false, 'Good lock on you. That round is mine.', tr('鎖定你了，這回合是我的。'));
    else this.say(false, 'Good lock. Nice flying, that round is yours.', tr('被你鎖定了，飛得漂亮，這回合是你的。'));
    if (this.score[who] >= ROUNDS) return this.end(who);
    this.phase = 'rest';
    this.left = 9;
    this.rival.tell('leave', this.me);
    this.sim.note(who ? tr('對手鎖定成功，對手得一分') : tr('鎖定成功，你得一分'), !!who, 3200);
    this.sim.ui.objective();
  }
  protected end(who: number) {
    const b = save.get('duels', {}),
      old = b[this.e.id],
      time = Math.round(this.fought * 10) / 10;
    if (!who && (!old || time < old)) {
      b[this.e.id] = time;
      save.set('duels', b);
    }
    this.calm();
    this.sim.ui.objective();
    this.sim.ui.duelDone(this, who, time, this.fouls, old);
  }
  // ---------- every step ----------
  update(dt: number) {
    const sim = this.sim,
      R = this.rival,
      me = this.me;
    this.time += dt;
    if (this.phase === 'join' && hyp(R.p[0] - me.p[0], R.p[2] - me.p[2]) > 15000) {
      // the player skipped to another place
      R.p = [me.p[0] + 300, Math.max(me.p[1], FLOOR + 300), me.p[2] + 300];
      R.v = [...me.v];
    }
    for (let t = dt; t > 1e-6; t -= 0.02) R.step(Math.min(t, 0.02), me);
    this.copy();
    this.record();
    this.rocking();
    if (this.hail > 0 && (this.hail -= dt) <= 0)
      this.say(false, 'Hello. On your wing, ready when you are.', tr('你好，我在你旁邊，準備好就開始。'));
    const a = sight(me, R),
      b = sight(R, me),
      was = this.phase;
    if (this.phase === 'split' || this.phase === 'rest') {
      if ((this.left -= dt) <= 0) {
        this.phase = 'fight';
        R.tell('fight');
        this.say(false, "Fight's on.", tr('開始對戰！'));
        sim.note(tr('開始！轉向對手，繞到後方再鎖定'), false, 3000);
      }
    }
    if (this.phase === 'fight') {
      this.fought += dt;
      // the other pilot locks on when the nose comes round
      const L = this.theirs;
      this.blind = Math.max(0, this.blind - dt);
      if (R.skill.fights && !this.blind && !L.on && b.off < LOCK.find * 0.8 && b.behind > 0.1 && b.d < 6500) {
        L.on = true;
        L.settle = 0.7 + R.skill.slow;
        L.held = L.lost = 0;
      }
      if (this.track(L, b, dt)) return this.point(1);
      this.rules(a.d, dt);
      if (this.phase !== 'fight') return;
    }
    if (this.track(this.mine, a, dt)) return this.point(0);
    this.tones(a);
    if (was !== this.phase) sim.ui.objective();
    if (this.watching) this.follow();
  }
  /** The two rules of the practice area: not below 5,000 feet, and not within 500 feet of each other. */
  protected rules(d: number, dt: number) {
    const sim = this.sim;
    this.deep = sim.f.altitude < FLOOR ? this.deep + dt : 0;
    if (this.deep > 0 && this.time - this.told > 3) {
      this.told = this.time;
      sim.note(tr('低於 5,000 呎訓練高度，馬上爬升'), true, 2600);
    }
    if (this.deep > 6) return this.point(1, true);
    if (d < BUBBLE && !this.close) {
      this.close = true;
      this.fouls++;
      sim.note(tr('太近了！彼此至少保持 500 呎'), true, 2600);
    } else if (d > BUBBLE * 2) this.close = false;
  }
  /** Seeker tone: slow beeps while the lock settles or does not count, faster as it fills. The warning receiver sounds lower. */
  protected tones(a: ReturnType<typeof sight>) {
    const S = this.sim.sound,
      t = this.time,
      L = this.mine,
      W = this.theirs;
    if (W.on && !W.settle && W.held > 0.05) {
      if (t - this.beeped > 0.24) {
        this.beeped = t;
        S.beep(W.held > 1.5 ? 620 : 520, 0.09, 0.07, 'square');
      }
    } else if (L.on && t - this.beeped > (L.settle ? 0.16 : lacking(a) ? 0.9 : 0.32 - L.held * 0.07)) {
      this.beeped = t;
      S.beep(L.settle ? 900 : 1040 + L.held * 90, 0.07, 0.045);
    }
  }
  /** Keeps the eyes, or the camera behind the aircraft, on the other one. A drag or another view ends it. */
  protected follow() {
    const C = this.sim.cams,
      r = sub(this.rival.p, this.sim.f.p),
      l = len(r),
      last = this.look;
    if (!['cockpit', 'chase'].includes(C.view)) return void (this.watching = false);
    if (last && !C.goal && Math.abs(C.yaw - last[0]) + Math.abs(C.tilt - last[1]) > 1.5) {
      this.watching = false;
      this.look = null;
      return;
    }
    C.goal = C.near = null;
    if (C.view === 'cockpit') {
      const q = this.sim.f.q,
        b = rotate([-q[0], -q[1], -q[2], q[3]], r);
      C.yaw = clamp(Math.atan2(-b[0], b[2]) / DEG, -150, 150);
      C.tilt = clamp(Math.asin(clamp(b[1] / l, -1, 1)) / DEG, -32, 84);
    } else {
      C.yaw = angle((C.trail ?? 0) - Math.atan2(r[0], -r[2])) / DEG;
      C.tilt = clamp(-Math.asin(r[1] / l) / DEG - 5, -60, 75);
    }
    this.look = [C.yaw, C.tilt];
  }
  protected copy() {
    const R = this.rival,
      q = this.foe;
    Object.assign(q, { heading: R.heading, pitch: R.pitch, bank: R.bank, gs: hyp(R.v[0], R.v[2]), power: 0.75 + R.burn * 0.25 });
    q.p = [...R.p];
    q.v = [...R.v];
    q.f.nz = R.n;
    for (const e of q.f.engines) e.ab = R.burn > 0.06 ? R.burn : 0;
    this.live = [...R.p, R.heading, R.pitch, R.bank, R.burn];
  }
  protected record() {
    const t = this.sim.replay.t,
      T = this.tape;
    if (T.length && t - T[T.length - 1][0] < 0.1) return;
    T.push([t, ...this.live]);
    if (T.length > 9000) T.splice(0, 600);
  }
  /** Puts the other aircraft where it was at this moment of the replay. */
  protected replayed(t: number) {
    const T = this.tape;
    if (T.length < 2) return;
    let a = 0,
      b = T.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (T[m][0] <= t) a = m;
      else b = m;
    }
    const A = T[a],
      B = T[b],
      k = clamp((t - A[0]) / (B[0] - A[0] || 1), 0, 1);
    this.pose(A.map((v, i) => (i === 4 || i === 6 ? v + angle(B[i] - v) * k : v + (B[i] - v) * k)).slice(1));
  }
  protected pose(s: number[]) {
    const q = this.foe;
    q.p = s.slice(0, 3);
    [q.heading, q.pitch, q.bank] = s.slice(3, 6);
    for (const e of q.f.engines) e.ab = s[6] > 0.06 ? s[6] : 0;
  }
  // ---------- picture ----------
  draw(eye) {
    if (!this.foe) return;
    const ui = this.sim.ui;
    if (this.sim.mode === 'menu') {
      this.cv.hidden = true;
      return this.foe.body?.show(false);
    }
    if (ui.replaying) this.replayed(ui.replayAt);
    else this.pose(this.live);
    this.foe.draw(eye, this.sim.delta, true);
    this.marks(eye);
  }
  /** What the circle asks for. */
  protected hint(s: ReturnType<typeof sight>) {
    const L = this.mine;
    if (this.phase !== 'fight') return tr`${Math.ceil(this.left)} 秒後開始`;
    if (!L.on) return s.off >= LOCK.find ? '' : this.sim.coarse ? tr('按「鎖定」') : tr('按 Enter 鎖定');
    if (L.settle) return tr('鎖定中');
    return (
      {
        far: tr('再靠近一點'),
        near: tr('太近了，拉開一點'),
        rear: tr('繞到對手後方'),
        aim: tr('把對手放進圓圈'),
      }[lacking(s)] ?? tr`保持住，還要 ${Math.max(0, LOCK.need - L.held).toFixed(1)} 秒`
    );
  }
  /** The warning while the other pilot holds a lock. */
  protected alarm(from: string) {
    return tr`被鎖定！對手在${from}，快轉彎`;
  }
  /** Everything drawn over the view: the box round the other aircraft, the circle to hold it in, and the warning. */
  protected marks(eye: { x: number; y: number; z: number }) {
    const { sim, cv } = this,
      ui = sim.ui,
      w = innerWidth,
      h = innerHeight,
      on = sim.mode === 'fly' && !ui.replaying && !ui.photoOpen && !ui.sheetOpen && !['walk', 'gear'].includes(sim.cams.view);
    cv.hidden = !on;
    if (!on) return;
    const r = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) {
      cv.width = Math.round(w * r);
      cv.height = Math.round(h * r);
    }
    const g = cv.getContext('2d'),
      me = this.me,
      s = sight(me, this.rival),
      L = this.mine,
      W = this.theirs,
      why = lacking(s),
      fighting = this.phase === 'fight',
      M = sim.E.camera,
      half = Math.tan((M.fov * DEG) / 2),
      cam = (p: Vec) => V(p[0], p[1], p[2]).applyMatrix4(M.matrixWorldInverse),
      spot = (v): [number, number] => [w / 2 + ((v.x / -v.z / half) * h) / 2, h / 2 - ((v.y / -v.z / half) * h) / 2],
      text = (t: string, x: number, y: number, c: string, n = 14, a: CanvasTextAlign = 'center') => {
        g.font = `700 ${n}px "Roboto Condensed","Arial Narrow",${SANS},Arial,sans-serif`;
        g.textAlign = a;
        g.textBaseline = 'middle';
        g.lineJoin = 'round';
        g.lineWidth = 3.5;
        g.strokeStyle = 'rgba(4,16,12,.7)';
        g.strokeText(t, x, y);
        g.fillStyle = c;
        g.fillText(t, x, y);
      },
      line = (c: string, n: number, path: () => void) => {
        for (const [q, k] of [
          ['rgba(4,16,12,.5)', n + 2.4],
          [c, n],
        ] as [string, number][]) {
          g.beginPath();
          path();
          g.strokeStyle = q;
          g.lineWidth = k;
          g.stroke();
        }
      };
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, w, h);
    const colour = L.on ? (L.settle || why ? AMBER : RED) : GREEN,
      e = sub(this.foe.p, [eye.x, eye.y, eye.z]);
    e[1] -= (len(e) * len(e)) / 12742000;
    const c = cam(e),
      at = c.z < -1 ? spot(c) : null,
      inset = Math.min(w, h) * 0.07,
      seen = at && at[0] > inset && at[0] < w - inset && at[1] > inset && at[1] < h - inset,
      range = s.d < 600 ? tr`${Math.round(s.d / FT / 50) * 50} 呎` : tr`${(s.d / NM).toFixed(s.d < 5 * NM ? 1 : 0)} 浬`;
    if (seen) {
      const [x, y] = at,
        b = clamp((9 / -c.z / half) * h * 0.5 + 10, 15, 90);
      line(colour, 2, () => {
        for (const i of [-1, 1])
          for (const j of [-1, 1]) {
            g.moveTo(x + i * b, y + j * b * 0.45);
            g.lineTo(x + i * b, y + j * b);
            g.lineTo(x + i * b * 0.45, y + j * b);
          }
      });
      if (L.on && !L.settle) {
        line(colour, 2, () => g.arc(x, y, b * 1.5, 0, 6.2832));
        if (L.held > 0) line(RED, 5, () => g.arc(x, y, b * 1.5, -1.5708, -1.5708 + (L.held / LOCK.need) * 6.2832));
      }
      const under = y + b * (L.on ? 1.5 : 1) + 15;
      text(`${this.e.call}　${range}`, x, under, colour);
      text(
        `${Math.round(hyp(...this.rival.v) / KT)} kt　${(Math.round(this.rival.p[1] / FT / 100) * 100).toLocaleString('en')} ft`,
        x,
        under + 17,
        colour,
        12.5,
      );
    } else {
      // an arrow on the way to where it is, outside the picture
      const a = Math.atan2(-c.y, c.x),
        R = Math.min(w, h) * 0.3,
        x = w / 2 + Math.cos(a) * R,
        y = h / 2 + Math.sin(a) * R;
      line(colour, 3, () => {
        for (const k of [0, 9]) {
          const q = (n: number, m: number): [number, number] => [
            x + Math.cos(a) * n - Math.sin(a) * m,
            y + Math.sin(a) * n + Math.cos(a) * m,
          ];
          g.moveTo(...q(-k - 8, -9));
          g.lineTo(...q(-k, 0));
          g.lineTo(...q(-k - 8, 9));
        }
      });
      text(range, x - Math.cos(a) * 38, y - Math.sin(a) * 30, colour);
    }
    if (this.phase !== 'join' && this.phase !== 'over') {
      // the circle the other aircraft has to stay in, round the nose
      const q = cam(me.nose);
      if (q.z < -0.1) {
        const [x, y] = spot(q),
          R = ((Math.tan(LOCK.aim * DEG) / half) * h) / 2;
        g.setLineDash([3, 9]);
        line(L.on && !why ? RED : 'rgba(125,255,166,.75)', 1.6, () => g.arc(x, y, R, 0, 6.2832));
        g.setLineDash([]);
        const t = this.hint(s);
        if (t) text(t, x, Math.min(y + R + 16, h - 120), L.on ? colour : GREEN, 16);
      }
    }
    if (fighting && W.on && !W.settle && W.held > 0.05) {
      const v = sub(this.rival.p, sim.f.p),
        a = angle(Math.atan2(v[0], -v[2]) - sim.f.heading) / DEG,
        from = Math.abs(a) > 150 ? tr('正後方') : a > 0 ? (a > 90 ? tr('右後方') : tr('右前方')) : a < -90 ? tr('左後方') : tr('左前方'),
        y = h * (w < h ? 0.42 : h < 500 ? 0.4 : 0.3);
      text(this.alarm(from), w / 2, y, RED, 19);
      line('rgba(255,91,73,.35)', 5, () => {
        g.moveTo(w / 2 - 70, y + 18);
        g.lineTo(w / 2 + 70, y + 18);
      });
      line(RED, 5, () => {
        g.moveTo(w / 2 - 70, y + 18);
        g.lineTo(w / 2 - 70 + (140 * W.held) / LOCK.need, y + 18);
      });
    }
  }
  /** The card. It only changes with the phase and the score, so that a button is never replaced under a finger. */
  text() {
    const b = (t: string, k: string, main = false) => `<button data-ui="duel" data-v="${k}"${main ? ' class="main"' : ''}>${t}</button>`,
      [a, c] = this.score,
      touch = this.sim.coarse,
      head = `<h2>${this.e.name}　<span class="n">${a} : ${c}</span></h2>`,
      see = b(touch ? tr('看對手') : tr('看對手 <kbd>V</kbd>'), 'watch');
    if (this.phase === 'join')
      return `${head}<p>${tr`${this.e.call} 在你旁邊編隊。可以搖機翼打招呼，準備好就開始。`}</p><div class="row">${b(touch ? tr('開始對戰') : tr('開始對戰 <kbd>Enter</kbd>'), 'start', true)}${b(tr('搖機翼'), 'wave')}${b(tr('換邊'), 'side')}${see}</div>`;
    return `${head}<p>${tr('繞到對手後方，鎖定並保持 3 秒得一分，先得 3 分獲勝。')}</p><div class="row">${b(touch ? tr('鎖定') : tr('鎖定 <kbd>Enter</kbd>'), 'lock', true)}${see}${b(tr('停止'), 'stop')}</div>`;
  }
  dispose() {
    super.dispose();
    this.foe?.dispose();
    this.cv.remove();
    this.sim.show = null;
  }
}
