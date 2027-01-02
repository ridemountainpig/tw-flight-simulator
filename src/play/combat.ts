// Air combat on top of the practice duel: a held lock can be fired, hits take away hull, flares break a lock, and one of the two goes down.
// Nothing flies from one aircraft to the other. How long the lock was held decides at once how hard a shot hits.
import { V, DEG, clamp } from '../core/core';
import { tr } from '../core/lang';
import { Duel, type Seeker } from './duel';
import { LOCK, lacking, sight } from './rival';
import { save } from './play';
import type { Sim } from '../main';
import type { Vec } from '../core/domain';

const sea = { kind: 'combat', from: 'RCYU' };
export const COMBATS = [
  {
    ...sea,
    id: 'c1',
    name: tr('首次空戰'),
    text: tr('F-16V 對幻象 2000。對手會閃躲，但不會開火。'),
    type: 'F16',
    foe: 'M2000',
    livery: 0,
    call: 'Mirage 1',
    level: 0,
    hour: 9,
    weather: 1,
  },
  {
    ...sea,
    id: 'c2',
    name: tr('單挑'),
    text: tr('經國號對 F-16V。雙方都會鎖定、開火和放熱焰彈。'),
    type: 'FCK1',
    foe: 'F16',
    livery: 1,
    call: 'Viper 1',
    level: 1,
    hour: 15.5,
    weather: 2,
  },
  {
    ...sea,
    id: 'c3',
    name: tr('王牌對決'),
    text: tr('幻象 2000 對 F-16V。對手反應快，熱焰彈也多。'),
    type: 'M2000',
    foe: 'F16',
    livery: 0,
    call: 'Ace 1',
    level: 2,
    hour: 16.8,
    weather: 1,
  },
];
const hyp = Math.hypot,
  HIT = 40,
  /** Seconds of lock before a shot can do anything. */ SOON = 0.8,
  RELOAD = 3,
  /** Flares of the player, and of the other pilot by level. */ MINE = 6,
  THEIRS = [2, 3, 5],
  /** Missiles each side carries. */ MISSILES = 6,
  /** Rounds in the gun, rounds a second, how far it reaches and how far off the nose it still hits. */ ROUNDS = 500,
  RATE = 50,
  REACH = 1200,
  CONE = 3.5,
  /** Hull per second the player's gun takes, and the other pilot's by level. */ BURN = 14,
  THEIR_BURN = [0, 6, 10],
  /** How full the lock on the other pilot gets before they answer it, by level. */ NERVE = [2.6, 2.2, 1.7];

/** A missile is only a picture on its way: what it does was settled when it left. */
interface Shot {
  side: number;
  from: number[];
  age: number;
  time: number;
  harm: number;
  /** Where its picture has been, newest last. */
  trail: number[][];
  /** Where the flares were, if it was drawn away. */
  away?: number[];
}
export class Combat extends Duel {
  hull = [100, 100];
  flares = [MINE, 0];
  hits = 0;
  /** Thumb buttons of a touch screen. */
  protected pad: HTMLElement;
  missiles = [MISSILES, MISSILES];
  rounds = ROUNDS;
  protected shots: Shot[] = [];
  protected tracers: { p: number[]; v: number[]; rel: number[]; age: number }[] = [];
  /** The thumb is on the gun button. */
  protected trigger = false;
  protected firing = false;
  /** Damage of the guns that does not yet make up a whole percent. */
  private owed = [0, 0];
  private beat = 0;
  protected reload = 0;
  private dodge = 0;
  protected flash = 0;
  private smoke = 0;
  /** Who went down: 0 the player, 1 the other pilot. */
  protected down = -1;
  constructor(sim: Sim, e) {
    super(sim, e);
    this.flares[1] = THEIRS[e.level];
    this.pad = document.createElement('div');
    this.pad.id = 'arms';
    this.pad.hidden = true;
    for (const k of ['lock', 'flare', 'gun']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.addEventListener('pointerdown', (q) => {
        q.preventDefault();
        if (k !== 'gun') return this.act(k);
        b.setPointerCapture(q.pointerId);
        this.trigger = true;
      });
      if (k === 'gun')
        for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => (this.trigger = false));
      this.pad.append(b);
    }
    document.getElementById('touch').append(this.pad);
  }
  protected fresh() {
    super.fresh();
    this.hull = [100, 100];
    this.flares = [MINE, THEIRS[this.e.level]];
    this.hits = this.reload = this.dodge = 0;
    this.missiles = [MISSILES, MISSILES];
    this.rounds = ROUNDS;
  }
  protected calm() {
    if (this.down === 1) {
      // somebody new takes the place of the one who went down
      const f = this.sim.f;
      this.rival.p = [f.p[0] + 400, f.p[1] + 60, f.p[2] + 400];
      this.rival.v = [...f.v];
      this.rival.lift = [0, 1, 0];
    }
    this.down = -1;
    this.rival.falling = false;
    this.shots = [];
    this.owed = [0, 0];
    super.calm();
  }
  act(k: string) {
    if (this.phase === 'over' && k !== 'again') return;
    if (this.sim.paused && k !== 'again') return;
    if (k === 'start' && this.phase === 'join') this.fresh();
    if (k === 'lock' && this.phase === 'fight' && this.mine.on) return this.fire();
    if (k === 'flare') return this.flare(0);
    super.act(k);
  }
  key(code: string) {
    if (code === 'KeyX') {
      this.act('flare');
      return true;
    }
    return super.key(code);
  }
  // ---------- shooting ----------
  private fire() {
    const L = this.mine,
      sim = this.sim;
    if (this.reload > 0) return sim.note(tr`重新裝填中，還要 ${Math.ceil(this.reload)} 秒`, false, 1200);
    if (L.held < SOON) return sim.note(tr('鎖定還不夠，把對手留在圓圈裡'), false, 1800);
    if (!this.missiles[0]) return sim.note(tr('飛彈用完了，改用機砲'), true, 2000);
    this.launch(0, HIT * (L.held / LOCK.need));
    L.held = 0;
    this.reload = RELOAD;
  }
  private launch(side: number, harm: number) {
    const b = side ? this.rival : this.sim.f,
      to = side ? this.sim.f : this.rival,
      far = hyp(to.p[0] - b.p[0], to.p[1] - b.p[1], to.p[2] - b.p[2]);
    this.missiles[side]--;
    this.shots.push({ side, from: [b.p[0], b.p[1] - 2, b.p[2]], age: 0, time: clamp(far / 450, 1.2, 4), harm, trail: [] });
    this.sim.sound.hit(side ? 0.5 : 1.4, 2200, 0.8);
    if (side) this.sim.note(tr('飛彈來襲！快放熱焰彈'), true, 2200);
    this.sim.ui.objective();
  }
  /** Moves the pictures of the missiles, and settles them when they arrive. */
  protected fly(dt: number) {
    for (const m of [...this.shots]) {
      m.age += dt;
      const t = Math.min(1, m.age / m.time),
        k = t * t * 0.6 + t * 0.4,
        to = m.away ?? (m.side ? this.sim.f : this.rival).p,
        v = (m.side ? this.rival : this.sim.f).v,
        // it leaves with the speed of the aircraft that carried it
        at = m.from.map((q, i) => (q + v[i] * m.age) * (1 - k) + to[i] * k);
      // the trail is drawn in the speed of the fight, so that it stays behind the missile on the screen
      m.trail.push(at);
      if (m.trail.length > 9) m.trail.shift();
      this.sim.puffs.add(at, [0, 0, 0], 4, 5, 2.2, 0.85, 0.95, 0.3);
      this.sim.puffs.add(at, [0, 0, 0], 4, 0, 0.07, 1, 2.6, 0);
      if (t < 1) continue;
      this.shots.splice(this.shots.indexOf(m), 1);
      if (m.away) continue;
      if (!m.side) this.hits++;
      this.strike(1 - m.side, m.harm);
      if (this.phase === 'over') return;
    }
  }
  /** The gun of one side for this step: tracers, and damage while the other one is in front of the nose. */
  protected gun(side: number, dt: number) {
    const b = side ? this.rival : this.me,
      n = b.nose;
    if ((this.beat -= dt) <= 0) {
      this.beat = 0.06;
      const rel = n.map((q) => q * 950 + (Math.random() - 0.5) * 14);
      this.tracers.push({ p: b.p.map((q, i) => q + n[i] * 9 - (i === 1 ? 1 : 0)), v: b.v.map((q, i) => q + rel[i]), rel, age: 0 });
      this.sim.sound.hit(side ? 0.15 : 0.45, 1400, 0.07);
    }
    if (!this.rival) return;
    const s = side ? sight(this.rival, this.me) : sight(this.me, this.rival);
    if (s.d > REACH || s.off > CONE) return;
    this.owed[side] += (side ? THEIR_BURN[this.e.level] : BURN) * dt;
    if (this.owed[side] >= 4) {
      this.owed[side] -= 4;
      this.strike(1 - side, 4, true);
    }
  }
  /** Takes hull from one side. */
  protected strike(side: number, harm: number, shell = false) {
    const { sim } = this,
      at = side ? this.rival.p : sim.f.p,
      v = side ? this.rival.v : sim.f.v;
    this.hull[side] = Math.max(0, Math.round(this.hull[side] - harm));
    this.burst(at, v, this.hull[side] ? (shell ? 0.25 : 1) : 2.4);
    sim.sound.hit(shell ? 0.5 : side ? 1.2 : 2.6, side ? 500 : 900, shell ? 0.2 : 1);
    if (!side) this.flash = shell ? 0.25 : 0.6;
    if (!this.hull[side]) this.fall(side);
    else if (side && shell) sim.note(tr`機砲命中！對手機體剩 ${this.hull[1]}%`, false, 900);
    else if (side) sim.note(tr`命中！對手機體剩 ${this.hull[1]}%`, false, 2200);
    else sim.note(tr`被擊中！機體剩 ${this.hull[0]}%`, true, 2200);
    sim.ui.objective();
  }
  private fall(side: number) {
    this.down = side;
    this.phase = 'over';
    this.left = side ? 5 : 2.5;
    this.mine = { on: false, settle: 0, lost: 0, held: 0 };
    this.theirs = { ...this.mine };
    this.shots = [];
    if (side) {
      this.rival.falling = true;
      this.say(false, "I'm hit. Ejecting. You got me.", tr('我被擊落了，正在跳傘，這場算你贏。'));
      this.sim.note(tr('擊落對手！'), false, 4000);
    } else {
      this.say(false, 'That is a kill. Good fight.', tr('擊落你了，打得不錯。'));
      this.sim.note(tr('你被擊落了'), true, 2500);
    }
  }
  /** Lets flares go: the lock of the other side is lost and has to be built up again. */
  protected flare(side: number) {
    if (this.phase !== 'fight') return;
    if (!this.flares[side]) return side ? undefined : this.sim.note(tr('熱焰彈用完了，只能靠轉彎甩開'), true, 2000);
    const L = side ? this.mine : this.theirs,
      had = L.on && L.held > 0.05,
      b = side ? this.rival : this.sim.f;
    this.flares[side]--;
    this.sparks(b.p, b.v);
    Object.assign(L, { on: false, settle: 0, lost: 0, held: 0 });
    // missiles already on their way go for the flares instead
    const lured = this.shots.filter((m) => m.side === 1 - side && !m.away);
    for (const m of lured) m.away = [b.p[0], b.p[1] - 60, b.p[2]];
    if (lured.length) this.sim.note(side ? tr('對手用熱焰彈引開了飛彈') : tr('熱焰彈引開了飛彈'), false, 2200);
    // after a flare it takes the other pilot a moment to find the player again
    if (!side) this.blind = 4 - this.e.level;
    this.sim.sound.hit(side ? 0.3 : 0.9, 3000, 0.3);
    if (side && had && !lured.length) this.sim.note(tr('對手放出熱焰彈，鎖定中斷'), false, 2000);
    if (!side && had && !lured.length) this.sim.note(tr('熱焰彈有效，甩開鎖定了'), false, 1800);
    this.sim.ui.objective();
  }
  /** A full lock of the other pilot is a shot at the player. The player fires by hand. */
  protected track(L: Seeker, s: ReturnType<typeof sight>, dt: number) {
    return super.track(L, s, dt) && L === this.theirs;
  }
  protected point(who: number) {
    if (!who) return;
    this.theirs = { on: false, settle: 0, lost: 0, held: 0 };
    this.blind = 5 - this.e.level;
    if (this.missiles[1]) this.launch(1, HIT);
  }
  /** There is no training floor here, and no bubble. */
  protected rules() {}
  // ---------- every step ----------
  update(dt: number) {
    super.update(dt);
    this.reload = Math.max(0, this.reload - dt);
    this.flash = Math.max(0, this.flash - dt);
    if (this.phase === 'fight') {
      const k = this.e.level;
      this.dodge = Math.max(0, this.dodge - dt);
      const coming = this.shots.some((m) => !m.side && !m.away && m.age > m.time * 0.35);
      if (this.flares[1] && !this.dodge && (coming || this.mine.held > NERVE[k])) {
        this.dodge = 9 - k * 1.5;
        this.flare(1);
      }
      this.shoot(dt);
      this.fly(dt);
    } else this.firing = false;
    for (const t of this.tracers) {
      t.age += dt;
      t.p = t.p.map((q, i) => q + t.v[i] * dt);
    }
    this.tracers = this.tracers.filter((t) => t.age < 1.3);
    if ((this.smoke += dt) > 0.05) {
      this.smoke = 0;
      for (const side of [0, 1]) {
        const b = side ? this.rival : this.sim.f,
          gone = this.down === side;
        if (this.hull[side] > 60 && !gone) continue;
        const w = b.v.map((v) => v * 0.9);
        this.sim.puffs.add(b.p, w, gone ? 5 : 2.5, gone ? 6 : 4, 3.5, gone ? 0.9 : 0.5, gone ? 0.1 : 0.4, 2);
        if (gone) this.sim.puffs.add(b.p, w, 4, 1, 0.25, 1, 2.2, 0.6);
      }
    }
    if (this.phase === 'over' && (this.left -= dt) <= 0) this.settle();
  }
  protected shoot(dt: number) {
    const held = this.trigger || this.sim.held.has('Space'),
      on = held && this.rounds > 0;
    if (on) {
      this.rounds = Math.max(0, this.rounds - RATE * dt);
      this.gun(0, dt);
    } else if (this.firing) this.sim.ui.objective();
    this.firing = on;
    const s = sight(this.rival, this.me);
    if (this.phase === 'fight' && this.e.level && s.d < REACH * 0.75 && s.off < CONE) this.gun(1, dt);
  }
  protected settle() {
    const who = this.down ? 0 : 1,
      b = save.get('combats', {}),
      old = b[this.e.id],
      time = Math.round(this.fought * 10) / 10,
      left = this.hull[0];
    if (!who && (!old || time < old)) {
      b[this.e.id] = time;
      save.set('combats', b);
    }
    this.calm();
    this.hull = [100, 100];
    this.sim.ui.objective();
    this.sim.ui.combatDone(who, time, this.hits, left, old);
  }
  // ---------- picture ----------
  protected burst(p: Vec, v: Vec, k: number) {
    const P = this.sim.puffs,
      r = () => Math.random() - 0.5;
    for (let i = 0; i < 10 * k; i++) {
      const w = v.map((q) => q * 0.95 + r() * 26 * k);
      P.add(p, w, 5 * k, 5 * k, 2 + Math.random() * 2, 0.8, 0.12, 0.8);
      P.add(p, w, 4 * k, 5 * k, 0.25 + Math.random() * 0.4, 1, 2.2, 0.3);
    }
  }
  protected sparks(p: Vec, v: Vec) {
    for (let i = 0; i < 10; i++) {
      const w = v.map((q, k) => q * 0.94 + (Math.random() - 0.5) * 46 - (k === 1 ? 14 : 0));
      this.sim.puffs.add(p, w, 2.4, 0.4, 1.6 + Math.random(), 1, 9, 0.25);
      this.sim.puffs.add(p, w, 1.5, 4, 2.5, 0.35, 0.9, 0.5);
    }
  }
  /** Lines of fire. */
  protected streaks(g: CanvasRenderingContext2D, eye: { x: number; y: number; z: number }) {
    const M = this.sim.E.camera,
      h = innerHeight,
      half = Math.tan((M.fov * DEG) / 2),
      spot = (p: number[]) => {
        const v = V(p[0] - eye.x, p[1] - eye.y, p[2] - eye.z).applyMatrix4(M.matrixWorldInverse);
        return v.z > -2 ? null : [innerWidth / 2 + ((v.x / -v.z / half) * h) / 2, h / 2 - ((v.y / -v.z / half) * h) / 2];
      };
    g.lineCap = 'round';
    for (const m of this.shots) {
      const q = m.trail.map(spot);
      for (let i = 1; i < q.length; i++) {
        if (!q[i] || !q[i - 1]) continue;
        g.beginPath();
        g.moveTo(q[i - 1][0], q[i - 1][1]);
        g.lineTo(q[i][0], q[i][1]);
        g.strokeStyle = `rgba(240,244,248,${(i / q.length) * 0.85})`;
        g.lineWidth = 1 + (i / q.length) * 3;
        g.stroke();
      }
      const head = q[q.length - 1];
      if (!head) continue;
      for (const [c, r] of [
        ['rgba(255,120,30,.45)', 9],
        ['#fff1c0', 3.5],
      ] as [string, number][]) {
        g.beginPath();
        g.arc(head[0], head[1], r, 0, 6.2832);
        g.fillStyle = c;
        g.fill();
      }
    }
    for (const t of this.tracers) {
      const a = spot(t.p),
        b = spot(t.p.map((q, i) => q - t.rel[i] * Math.min(t.age, 0.03)));
      if (!a || !b) continue;
      for (const [c, w] of [
        ['rgba(255,90,20,.55)', 4.5],
        ['#ffe9a0', 1.8],
      ] as [string, number][]) {
        g.beginPath();
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0], b[1]);
        g.strokeStyle = c;
        g.lineWidth = w;
        g.stroke();
      }
    }
    g.lineCap = 'butt';
  }
  protected alarm(from: string) {
    return this.flares[0] ? tr`被鎖定！對手在${from}，快轉彎或放熱焰彈` : super.alarm(from);
  }
  /** What the circle asks for. */
  protected hint(s: ReturnType<typeof sight>) {
    const L = this.mine;
    if (this.phase !== 'fight' || !L.on || L.settle) return super.hint(s);
    const touch = this.sim.coarse;
    if (this.reload > 0) return tr`重新裝填中，還要 ${Math.ceil(this.reload)} 秒`;
    if (L.held >= LOCK.need) return touch ? tr('鎖定完成，按「飛彈」') : tr('鎖定完成，按 Enter 發射飛彈');
    if (L.held >= SOON && !lacking(s)) return tr`可以發射，威力 ${Math.round((L.held / LOCK.need) * 100)}%`;
    return super.hint(s);
  }
  draw(eye) {
    super.draw(eye);
    this.thumbs();
    const cv = this.cv,
      g = cv.getContext('2d'),
      w = innerWidth,
      h = innerHeight;
    if (cv.hidden) return;
    this.streaks(g, eye);
    if (this.flash > 0) {
      const q = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.65);
      q.addColorStop(0, 'rgba(255,60,30,0)');
      q.addColorStop(1, `rgba(255,60,30,${clamp(this.flash, 0, 0.6)})`);
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
    }
  }
  text() {
    const b = (t: string, k: string, main = false) => `<button data-ui="duel" data-v="${k}"${main ? ' class="main"' : ''}>${t}</button>`,
      touch = this.sim.coarse,
      see = b(touch ? tr('看對手') : tr('看對手 <kbd>V</kbd>'), 'watch'),
      head = `<h2>${this.e.name}</h2><p>${tr`機體：你 <b class="n">${this.hull[0]}%</b>　對手 <b class="n">${this.hull[1]}%</b>`}</p>`;
    if (this.phase === 'join')
      return `${head}<p>${tr`${this.e.call} 在你旁邊編隊。開始後先拉開距離，再互相攻擊。`}</p><div class="row">${b(touch ? tr('開始空戰') : tr('開始空戰 <kbd>Enter</kbd>'), 'start', true)}${b(tr('搖機翼'), 'wave')}${see}</div>`;
    const arms = `<p>${tr`飛彈 <b class="n">${this.missiles[0]}</b>　機砲 <b class="n">${Math.ceil(this.rounds)}</b>`}${touch ? '' : `　${tr('（按住空白鍵開機砲）')}`}</p>`;
    // on a touch screen the buttons that matter in a turn are under the thumb instead
    const quick = touch
      ? ''
      : `${b(tr('鎖定／飛彈 <kbd>Enter</kbd>'), 'lock', true)}${b(`${tr('熱焰彈 <kbd>X</kbd>')} <span class="n">${this.flares[0]}</span>`, 'flare')}`;
    return `${head}${arms}<div class="row">${quick}${see}${b(tr('停止'), 'stop')}</div>`;
  }
  /** There is something to shoot with. */
  protected get live_() {
    return this.phase !== 'join';
  }
  /** Shows the thumb buttons while there is something to shoot at. */
  protected thumbs() {
    const on = this.sim.coarse && this.sim.mode === 'fly' && this.live_ && !this.sim.ui.replaying;
    document.body.classList.toggle('armed', on);
    this.pad.hidden = !on;
    if (!on) return;
    const [fire, flare, gun] = this.pad.children as unknown as HTMLElement[],
      a = this.mine.on ? `${tr('飛彈')} ${this.missiles[0]}` : tr('鎖定'),
      c = `${tr('熱焰彈')} ${this.flares[0]}`,
      d = `${tr('機砲（按住）')} ${Math.ceil(this.rounds)}`;
    if (fire.textContent !== a) fire.textContent = a;
    if (flare.textContent !== c) flare.textContent = c;
    if (gun.textContent !== d) gun.textContent = d;
  }
  dispose() {
    super.dispose();
    this.pad.remove();
    document.body.classList.remove('armed');
  }
}
