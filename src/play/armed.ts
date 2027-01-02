// Free flight with weapons on a fighter: test shots into empty air, and a computer opponent that can be called in.
import { Combat } from './combat';
import { SKILLS, Rival } from './rival';
import { Plane } from '../world/traffic';
import { FT } from '../core/core';
import { rotate } from '../flight/physics';
import { tr } from '../core/lang';
import type { Sim } from '../main';

/** Who can be armed: a fighter on a flight of its own, outside lessons and activities. */
export const canArm = (sim: Sim) => !!sim.f.type.mil && !sim.mission && !sim.lesson && !sim.challenge && !sim.job && !sim.drill.on;

export class Armed extends Combat {
  private calling = false;
  constructor(sim: Sim) {
    const foe = sim.f.type.id === 'F16' ? 'M2000' : 'F16';
    super(sim, { id: 'armed', name: tr('武裝'), type: sim.f.type.id, foe, livery: 0, call: 'Bandit 1', level: 1 });
  }
  /** The flight goes on as it is. */
  async prepare() {}
  private get airborne() {
    return !this.sim.f.onGround;
  }
  protected get live_() {
    return this.airborne;
  }
  /** Puts the opponent beside the player and starts the fight, as in the activity. */
  private async call() {
    if (this.calling || this.foe || !this.airborne) return;
    this.calling = true;
    const { sim, e } = this,
      foe = new Plane(e.foe, e.livery, e.call);
    Object.assign(foe, { parked: false, onGround: false, state: 'duel', lights: { nav: true, beacon: false, strobe: true } });
    Object.assign(foe.f, { gear: 0, flap: 0 });
    await foe.make(sim.terrain);
    this.calling = false;
    // the player may have disarmed, or landed, while the model was loading
    if (sim.arms !== this || !this.airborne) return foe.dispose();
    const f = sim.f,
      h = f.heading;
    this.foe = foe;
    this.rival = new Rival([f.p[0] + Math.cos(h) * 90, f.p[1] + 15, f.p[2] + Math.sin(h) * 90], [...f.v], { ...SKILLS[e.level] });
    this.floor();
    this.copy();
    this.phase = 'join';
    this.hail = 0;
    super.act('start');
    sim.ui.objective();
  }
  private dismiss() {
    this.foe?.dispose();
    this.foe = null;
    this.rival = null;
    this.phase = 'join';
    this.mine = { on: false, settle: 0, lost: 0, held: 0 };
    this.theirs = { ...this.mine };
    this.shots = [];
    this.fresh();
    this.sim.ui.objective();
  }
  act(k: string) {
    if (this.sim.paused) return;
    if (k === 'call') return void this.call();
    if (this.foe) {
      if (k === 'stop') return this.dismiss();
      return super.act(k);
    }
    if (!this.airborne) return;
    if (k === 'lock') this.test();
    else if (k === 'flare') this.sparks(this.sim.f.p, this.sim.f.v);
  }
  key(code: string) {
    // Enter launches, as there is nothing to start
    if (!this.foe && code === 'Enter') {
      this.act('lock');
      return true;
    }
    if (!this.foe && code === 'KeyV') return false;
    return super.key(code);
  }
  /** A missile into empty air, straight ahead. */
  private test() {
    if (this.reload > 0) return;
    this.reload = 0.6;
    const f = this.sim.f,
      n = rotate(f.q, [0, 0, 1]),
      v = f.v,
      time = 3;
    this.shots.push({
      side: 0,
      from: [f.p[0], f.p[1] - 2, f.p[2]],
      age: 0,
      time,
      harm: 0,
      trail: [],
      away: f.p.map((q, i) => q + n[i] * 1800 + v[i] * time),
    });
    this.sim.sound.hit(1.4, 2200, 0.8);
  }
  private floor() {
    const R = this.rival,
      T = this.sim.terrain;
    let g = 0;
    for (const t of [0, 5, 10]) g = Math.max(g, T.ground(R.p[0] + R.v[0] * t, R.p[2] + R.v[2] * t));
    R.floor = Math.max(1524, g + 2000 * FT);
  }
  protected settle() {
    const won = this.down === 1;
    this.dismiss();
    this.sim.note(won ? tr('你擊落了對手') : tr('你被擊落了'), !won, 4500);
  }
  protected calm() {
    if (this.foe) super.calm();
  }
  update(dt: number) {
    if (this.foe) {
      this.floor();
      return super.update(dt);
    }
    this.time += dt;
    this.reload = Math.max(0, this.reload - dt);
    this.flash = 0;
    this.rounds = 500;
    const on = this.airborne && (this.trigger || this.sim.held.has('Space'));
    if (on) this.gun(0, dt);
    this.fly(dt);
    for (const t of this.tracers) {
      t.age += dt;
      t.p = t.p.map((q, i) => q + t.v[i] * dt);
    }
    this.tracers = this.tracers.filter((t) => t.age < 1.3);
  }
  draw(eye) {
    if (this.foe) return super.draw(eye);
    this.thumbs();
    const { sim, cv } = this,
      on = sim.mode === 'fly' && !sim.ui.replaying && !sim.ui.photoOpen && !sim.ui.sheetOpen && !['walk', 'gear'].includes(sim.cams.view);
    cv.hidden = !on;
    if (!on) return;
    const r = Math.min(2, devicePixelRatio || 1),
      w = innerWidth,
      h = innerHeight;
    if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) {
      cv.width = Math.round(w * r);
      cv.height = Math.round(h * r);
    }
    const g = cv.getContext('2d');
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, w, h);
    this.streaks(g, eye);
  }
  text() {
    const b = (t: string, k: string, main = false) => `<button data-ui="duel" data-v="${k}"${main ? ' class="main"' : ''}>${t}</button>`,
      off = `<button data-ui="arms" data-v="">${tr('收起武裝')}</button>`,
      touch = this.sim.coarse;
    if (this.foe) return super.text().replace(/<\/div>$/, `${off}</div>`);
    if (!this.airborne) return `<h2>${tr('武裝')}</h2><p>${tr('升空後就能使用。')}</p><div class="row">${off}</div>`;
    const keys = touch ? '' : `<p>${tr('空白鍵機砲，Enter 試射飛彈，X 熱焰彈。')}</p>`,
      quick = touch ? '' : `${b(tr('試射飛彈 <kbd>Enter</kbd>'), 'lock')}${b(tr('熱焰彈 <kbd>X</kbd>'), 'flare')}`;
    return `<h2>${tr('武裝')}</h2>${keys}<div class="row">${b(tr('叫對手'), 'call', true)}${quick}${off}</div>`;
  }
  protected thumbs() {
    super.thumbs();
    if (this.foe || this.pad.hidden) return;
    const [fire, flare, gun] = this.pad.children as unknown as HTMLElement[];
    for (const [el, t] of [
      [fire, tr('試射飛彈')],
      [flare, tr('熱焰彈')],
      [gun, tr('機砲（按住）')],
    ] as [HTMLElement, string][])
      if (el.textContent !== t) el.textContent = t;
  }
  dispose() {
    this.foe?.dispose();
    this.foe = null;
    this.cv.remove();
    this.pad.remove();
    document.body.classList.remove('armed');
  }
}
