// Touch screen controls: a round stick, a grid of buttons that changes with the phase of flight, a row of icons,
// flight data drawn over the view, and one line that says what to press next.
import { KT, clamp } from '../core/core';
import { VIEWS, quick } from '../render/cameras';
import type { Sim } from '../main';
import { LANG, tr } from '../core/lang';
const $ = (id: string): any => document.getElementById(id);
const icon = (p: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ICONS = [
  ['clean', tr('精簡畫面'), '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M5 21 19 3"/>'],
  [
    'eye',
    tr('切換鏡頭'),
    '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  ],
  [
    'sound',
    tr('聲音'),
    '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z"/><path class="wave" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  ],
  ['pause', tr('暫停'), '<path class="a" d="M8.5 5.5v13M15.5 5.5v13"/><path class="b" d="M8 5.5v13l10.5-6.5Z"/>'],
  ['menu', tr('選單'), '<path d="M4 7h16M4 12h16M4 17h16"/>'],
];
/** Place of each button in the grid: row, column. The two thrust buttons never move. */
const CELLS = {
  top: [1, 3],
  a1: [2, 1],
  a2: [2, 2],
  thrUp: [2, 3],
  rudL: [3, 1],
  rudR: [3, 2],
  thrDown: [3, 3],
  flapUp: [4, 1],
  flapDown: [4, 2],
  act: [4, 3],
};

/** Long Japanese names may take two lines on a touch button, split between their words. */
const SPLIT = /(オート|スピード|パーキング|コンディション|コレクティブ|アフター|ローター|ガバナ|サーチ|フラップ|パワー)(?=.{3})/g;
/** The controls on a touch screen. */
export class Quadrant {
  sim: Sim;
  n: number;
  lit: any;
  now: {};
  stickAt: string;
  lever: { id: number; y: number; on?: any; from?: any };
  held: Map<any, any>;
  litAt: number;
  constructor(sim: Sim) {
    this.sim = sim;
    this.n = 0;
    this.lit = null;
    this.now = {};
    this.stickAt = '';
    const grid = $('pad');
    for (const k in CELLS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.cell = k;
      b.style.gridArea = CELLS[k].join('/');
      b.innerHTML = '<b></b><small></small>';
      grid.append(b);
    }
    grid.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      e.preventDefault();
      b.setPointerCapture?.(e.pointerId);
      this.press(b.dataset.cell, e.pointerId);
      b.classList.add('down');
      if (/^thr/.test(b.dataset.cell) && !this.sim.f.controls.reverse) this.lever = { id: e.pointerId, y: e.clientY };
    });
    grid.addEventListener('pointermove', (e) => this.slide(e));
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'])
      grid.addEventListener(n, (e) => {
        this.release(e.pointerId);
        if (this.lever?.id === e.pointerId) this.lever = null;
        e.target.closest?.('button')?.classList.remove('down');
      });
    grid.addEventListener('contextmenu', (e) => e.preventDefault());
    this.held = new Map();
    $('icons').innerHTML = ICONS.map(([k, t, p]) => `<button type="button" data-icon="${k}" aria-label="${t}">${icon(p)}</button>`).join(
      '',
    );
    $('icons').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) this.icon(b.dataset.icon);
    });
    addEventListener('blur', () => {
      for (const id of [...this.held.keys()]) this.release(id);
    });
  }
  feel() {
    this.sim.sound.click();
    navigator.vibrate?.(8);
  }
  icon(k) {
    const s = this.sim,
      B = document.body.classList;
    if (k !== 'eye') this.views(false);
    if (k === 'menu') B.toggle('nav');
    else B.remove('nav');
    if (k === 'clean') {
      B.toggle('clean');
      s.note(B.contains('clean') ? tr('精簡畫面，再按一次還原') : tr('顯示全部按鈕'), false, 1300);
    } else if (k === 'eye') this.views($('views').hidden);
    else if (k === 'sound') s.key('sound');
    else if (k === 'pause') s.key('pause');
    this.feel();
  }
  /** Every camera and every part of the flight deck, one tap away. */
  views(on: boolean) {
    const s = this.sim,
      box = $('views');
    box.hidden = !on;
    if (!on) return;
    const v = s.cams.view,
      b = (t: string | number | number[] | string, a: string, k: string, x: boolean) =>
        `<button type="button" data-a="${a}" data-k="${k}" aria-pressed="${!!x}">${t}</button>`;
    box.innerHTML = tr`<h3>駕駛艙</h3><div>${Object.entries(quick(s.f.type))
      .map(([n, q]) => b(q[0], 'look', n, v === 'cockpit' && s.cams.last === n))
      .join('')}</div><h3>機外與客艙</h3><div>${VIEWS.slice(1)
      .map(([k, n]) => b(n, 'cam', k, v === k))
      .join('')}</div>`;
    box.onclick = (e) => {
      const q = e.target.closest('button');
      if (!q) return;
      this.feel();
      this.views(false);
      if (q.dataset.a === 'cam') s.view(q.dataset.k);
      else {
        if (s.cams.view !== 'cockpit') s.view('cockpit');
        s.cams.look(+q.dataset.k);
        s.cams.last = q.dataset.k;
      }
    };
  }
  /** Sliding up or down on the thrust buttons sets the thrust like a lever: a full stroke is the height of two buttons. */
  slide(e: PointerEvent) {
    const q = this.lever;
    if (!q || q.id !== e.pointerId) return;
    const d = q.y - e.clientY;
    if (!q.on && Math.abs(d) < 14) return;
    if (!q.on) {
      q.on = true;
      this.release(e.pointerId);
      q.y = e.clientY;
      q.from = this.sim.f.controls.throttle;
      return;
    }
    const c = this.sim.f.controls,
      v = clamp(q.from + (q.y - e.clientY) / 130, 0, 1);
    if ((v === 1 || v === 0) && c.throttle !== v) navigator.vibrate?.(14);
    c.throttle = v;
    this.update(true);
  }
  /** Taking the thrust back from the automatics. */
  take() {
    const s = this.sim;
    if (s.ap.thr) {
      s.ap.thr = false;
      s.ui.sync();
    }
    if (s.pilot.full) {
      s.pilot.stop();
      s.note(tr('改由你操控'));
      s.ui.sync();
    }
  }
  /** The buttons for this moment: label, value under it, and what a press does. */
  cells() {
    const s = this.sim,
      f = s.f,
      c = f.controls,
      T = f.type,
      ap = s.ap,
      g = f.onGround,
      fl = T.flapName,
      thr = `${Math.round(c.throttle * 100)}%`,
      hold = (k: string, before?) => ({ hold: k, before });
    const R: any = {
      thrUp: { t: tr('推力 +'), v: thr, ...hold('thrUp', () => this.take()) },
      thrDown: {
        t: tr('推力 −'),
        v: c.reverse ? tr('反推中') : c.throttle < 0.01 ? tr('慢車') : '',
        ...hold('thrDown', () => this.take()),
      },
      rudL: { t: tr('左舵'), ...hold('rudL') },
      rudR: { t: tr('右舵'), ...hold('rudR') },
      flapUp: { t: tr('襟翼 −'), off: !c.flaps, do: 'flapsUp' },
      flapDown: { t: tr('襟翼 +'), v: fl[c.flaps], off: c.flaps === fl.length - 1, do: 'flapsDown' },
    };
    if (g) {
      R.top = { t: T.skids ? tr('旋翼煞車') : tr('停機煞車'), v: c.park ? tr('已拉上') : tr('放開'), on: c.park, do: 'park' };
      R.act = { t: tr('煞車'), ...hold('brake') };
    } else {
      R.top = T.fixedGear
        ? null
        : { t: tr('起落架'), v: f.gear > 0.95 ? tr('已放下') : f.gear < 0.05 ? tr('已收起') : tr('移動中'), on: c.gear, do: 'gear' };
      R.act = { t: tr('自動駕駛'), v: ap.on ? tr('開') : tr('關'), on: ap.on, do: 'ap' };
    }
    if (T.mil) {
      const w = c.throttle > 0.81;
      R.thrUp.v = w
        ? `AB ${Math.round((c.throttle - 0.8) * 500)}%`
        : c.throttle > 0.785
          ? 'MIL'
          : `${Math.round((c.throttle / 0.8) * 100)}%`;
      R.a1 = {
        t: tr('減速板'),
        v: c.spoilers ? tr('放出') : tr('收起'),
        on: c.spoilers > 0,
        tap: () => {
          c.armed = false;
          c.spoilers = c.spoilers ? 0 : 1;
        },
      };
      R.a2 = {
        t: tr('後燃器'),
        v: w ? tr('點燃') : tr('關'),
        on: w,
        tap: () => {
          this.take();
          c.throttle = w ? 0.8 : 1;
        },
      };
      R.flapUp = { t: tr('機頭 ↓'), v: tr('配平'), ...hold('trimDown') };
      R.flapDown = { t: tr('機頭 ↑'), v: tr('配平'), ...hold('trimUp') };
    } else if (T.prop) {
      R.a1 = { t: tr('配平 ↑'), v: tr('機頭上'), ...hold('trimUp') };
      R.a2 = { t: tr('配平 ↓'), v: tr('機頭下'), ...hold('trimDown') };
    } else if (T.turbo && T.light) {
      const Y = s.sys,
        P = {
          t: tr('螺旋槳'),
          v: `${{ TO: 1700, MCT: 1700, CLB: 1600, CRZ: 1500 }[Y.pwr as string]} RPM`,
          on: Y.pwr !== 'TO',
          tap: () => s.do('pwr', 0),
        };
      R.a1 = g ? P : { t: tr('自動油門'), v: ap.thr ? tr('開') : tr('關'), on: ap.thr, do: 'athr' };
      R.a2 = g ? { t: tr('反槳'), v: c.reverse ? tr('開') : '', on: c.reverse, tap: () => this.reverse() } : P;
    } else if (T.turbo) {
      const Y = s.sys;
      if (g) {
        const on = Y.fly.every(Boolean);
        R.a1 = {
          t: tr('條件桿'),
          v: on ? 'AUTO' : Y.master.some(Boolean) ? 'FTR' : tr('停車'),
          on,
          off: !f.engines.some((e) => e.run),
          tap: () => {
            if (!on && Y.propBrake) Y.propBrake = false;
            f.engines.forEach((e, i) => {
              if (e.run) Y.fly[i] = !on;
            });
            s.note(on ? tr('螺旋槳順槳') : tr('螺旋槳開始轉動'), false, 1600);
          },
        };
        R.a2 = { t: tr('反槳'), v: c.reverse ? tr('開') : '', on: c.reverse, tap: () => this.reverse() };
      } else {
        R.a1 = { t: tr('自動油門'), v: ap.thr ? tr('開') : tr('關'), on: ap.thr, do: 'athr' };
        R.a2 = { t: tr('功率'), v: Y.pwr, on: Y.pwr !== 'TO', tap: () => s.do('pwr', 0) };
      }
    } else if (g) {
      R.a1 = {
        t: tr('擾流板'),
        v: c.armed ? tr('已預位') : c.spoilers ? tr('放出') : tr('未預位'),
        on: c.armed || c.spoilers > 0,
        do: 'arm',
      };
      R.a2 = { t: tr('反推'), v: c.reverse ? tr('開') : '', on: c.reverse, tap: () => this.reverse() };
    } else {
      R.a1 = { t: tr('自動推力'), v: ap.thr ? tr('開') : tr('關'), on: ap.thr, do: 'athr' };
      R.a2 = {
        t: tr('減速板'),
        v: c.spoilers ? `${Math.round(c.spoilers * 100)}%` : tr('收起'),
        on: c.spoilers > 0,
        tap: () => {
          c.armed = false;
          c.spoilers = c.spoilers < 0.25 ? 0.5 : c.spoilers < 0.75 ? 1 : 0;
          s.note(tr`減速板${c.spoilers ? ` ${c.spoilers * 100}%` : tr('收起')}`, false, 1000);
        },
      };
    }
    if (T.heli) {
      const Y = s.sys,
        fly = Y.fly.some(Boolean),
        run = f.engines.some((e) => e.run);
      R.thrUp = { ...R.thrUp, t: tr('集體 +'), v: tr`扭力 ${Math.round(f.torque * 100)}%` };
      R.thrDown = { ...R.thrDown, t: tr('集體 −'), v: tr`旋翼 ${Math.round(f.nr * 100)}%` };
      R.flapUp = {
        t: tr('落地燈'),
        v: Y.lights.landing ? tr('開') : tr('關'),
        on: Y.lights.landing,
        tap: () => (Y.lights.landing = !Y.lights.landing),
      };
      R.flapDown = {
        t: tr('探照燈'),
        v: Y.lights.taxi ? tr('開') : tr('關'),
        on: Y.lights.taxi,
        tap: () => (Y.lights.taxi = !Y.lights.taxi),
      };
      if (g) {
        R.a1 = {
          t: T.piston ? tr('調速器') : tr('動力桿'),
          v: !run ? tr('停車') : fly ? tr('飛行') : tr('慢車'),
          on: fly,
          off: !run,
          tap: () => {
            if (!fly && T.piston) {
              Y.clutch = true;
              c.park = false;
            }
            Y.fly.fill(!fly);
            s.note(fly ? tr('旋翼降到慢車轉速') : tr('旋翼加速到飛行轉速'), false, 1600);
          },
        };
        R.a2 = null;
      } else {
        R.top = { t: tr('懸停'), v: s.hovering ? tr('開') : tr('關'), on: !!s.hovering, do: 'hover' };
        R.a1 = {
          t: tr('沿航路'),
          v: ap.on && ap.lat === 'NAV' ? tr('開') : tr('關'),
          on: ap.on && ap.lat === 'NAV',
          off: !s.plan,
          tap: () => {
            if (!ap.on) s.do('ap');
            if (ap.on) s.do('navMode');
          },
        };
        R.a2 = { t: tr('進場'), v: ap.appr || ap.gs ? tr('開') : tr('關'), on: ap.appr || ap.gs, do: 'appr' };
      }
    }
    return R;
  }
  /** Reverse thrust stays out until pressed again or until the aircraft is slow. */
  reverse(on = !this.sim.f.controls.reverse) {
    const s = this.sim,
      f = s.f;
    if (on && f.gs < 8 * KT) return s.note(tr('滑跑時才能用反推'), false, 1500);
    this.take();
    if (on) {
      f.controls.throttle = 0;
      s.held.add('lever-reverse');
    } else {
      s.held.delete('lever-reverse');
      f.controls.reverse = false;
    }
  }
  press(k, id: number) {
    const q = this.now[k];
    if (!q) return;
    if (q.off) {
      this.feel();
      return;
    }
    if (q.hold) {
      q.before?.();
      this.held.set(id, 'hold-' + q.hold);
      this.sim.held.add('hold-' + q.hold);
      this.feel();
    } else if (q.tap) {
      q.tap();
      this.feel();
    } else this.sim.do(q.do);
    this.sim.ui.sync();
    this.update(true);
  }
  release(id: number) {
    const h = this.held.get(id);
    if (!h) return;
    this.held.delete(id);
    if (![...this.held.values()].includes(h)) this.sim.held.delete(h);
  }
  /** Highlights the button for a cockpit control named in a checklist or lesson. */
  mark(id, stay?: boolean) {
    id = id?.split('#')[0];
    const mil = this.sim.f.type.mil,
      k = this.sim.f.type.heli
        ? {
            throttle: 'thrUp',
            park: 'top',
            hover: 'top',
            ap: 'act',
            master0: 'a1',
            master1: 'a1',
            lnav: 'a1',
            appr: 'a2',
            landing: 'flapUp',
            taxi: 'flapDown',
          }[id]
        : mil && id === 'trim'
          ? 'flapDown'
          : { throttle: 'thrUp', flaps: 'flapDown', gear: 'top', park: 'top', spoilers: 'a1', ap: 'act', athr: 'a1', trim: 'a1' }[id];
    if (k && this.now[k]) {
      this.lit = k;
      this.litAt = stay ? this.n + 1e9 : this.n;
    }
  }
  /** The same in a helicopter: up, forward, and gently down again. */
  rotor() {
    const s = this.sim,
      f = s.f,
      c = f.controls,
      run = f.engines.some((e) => e.run);
    if (!run) return null;
    if (f.onGround) {
      if (f.touch) return c.throttle > 0.02 ? [tr('按住「集體 −」放到底'), 'thrDown'] : null;
      if (!s.sys.fly.some(Boolean)) return [f.type.piston ? tr('按「調速器」切到飛行轉速') : tr('按「動力桿」切到飛行轉速'), 'a1'];
      if (f.nr < 0.95) return [tr`旋翼加速中，${Math.round(f.nr * 100)}%`, null];
      return [tr('按住「集體 +」慢慢離地'), 'thrUp'];
    }
    if (s.hovering || s.ap.on) return null;
    if (f.agl < 3 && !f.touch) return [tr('放開就會停在空中'), null];
    if (f.agl < 60 && f.gs < 6 && !f.touch && s.atc.state === 'departed') return [tr('搖桿往上推，往前飛'), 'stick'];
    return null;
  }
  /** One line for the take-off, the climb-out and the landing roll. */
  cue() {
    const s = this.sim,
      f = s.f,
      c = f.controls,
      T = f.type;
    if (!s.set.guide || s.teacher || s.pilot.full || s.paused || s.mode !== 'fly' || f.crashed) return null;
    if (T.heli) return this.rotor();
    const kt = f.ias / KT,
      V = f.speeds();
    if (f.onGround && !f.touch) {
      if (!s.airport?.d.onRunway(f.p[0], f.p[2], 4) || !f.engines[0].run) return null;
      const e = s.airport.d.ends.find((q) => Math.cos(q.h - f.heading) > 0.97);
      if (!e) return null;
      if (c.park) return [tr('放開停機煞車'), 'top'];
      if (c.throttle < 0.85) return [tr('按住「推力 +」推到底'), 'thrUp'];
      if (f.ias < V.vr)
        return kt < 40 ? [tr('加速中，用左右舵保持在中線上'), null] : [tr`加速中，${Math.round(V.vr / KT)} 節拉起機頭`, null];
      return [tr('搖桿往下拉，抬起機頭'), 'stick'];
    }
    if (f.onGround) {
      if (f.gs < 25 * KT) return null;
      return !T.prop && !T.noRev && !c.reverse && c.throttle < 0.1 && f.gs > 60 * KT
        ? [tr('打開反推'), 'a2']
        : f.gs > 35 * KT && !c.auto
          ? [tr('按住「煞車」減速'), 'act']
          : null;
    }
    if (f.v[1] > 1 && f.agl < 1500 && c.throttle > 0.5) {
      if (!T.fixedGear && c.gear && f.agl > 15) return [tr('收起落架'), 'top'];
      const last = c.flaps === 1;
      if (c.flaps && !T.mil && f.agl > 120 && f.ias > V.v2 + (T.prop ? 8 : last ? 45 : 18) * KT) return [tr('收一段襟翼'), 'flapUp'];
    }
    return null;
  }
  update(force?: boolean) {
    const s = this.sim,
      f = s.f;
    if ($('touch').hidden) return;
    this.n++;
    const c = f.controls,
      S = s.stick;
    if ((c.reverse && f.gs < 12 * KT) || !f.onGround) s.held.delete('lever-reverse');
    {
      const x = S.on ? S.x : c.roll,
        y = S.on ? S.y : c.pitch,
        l = Math.max(1, Math.hypot(x, y)),
        k = `translate(${((x / l) * 50).toFixed(1)}%,${((y / l) * 50).toFixed(1)}%)`;
      if (k !== this.stickAt) {
        this.stickAt = k;
        $('stick').firstElementChild.style.transform = k;
        $('stick').classList.toggle('held', S.on);
      }
    }
    if (!force && this.n % 4) return;
    const R = (this.now = this.cells()),
      cue = this.cue(),
      line = $('cue');
    if (line.textContent !== (cue?.[0] ?? '')) line.textContent = cue?.[0] ?? '';
    if ((this.lit && this.n - this.litAt > 150) || (this.litAt > this.n + 1000 && !s.teacher)) this.lit = null;
    const want = cue?.[1] ?? this.lit;
    $('stick').classList.toggle('next', want === 'stick');
    for (const b of $('pad').children) {
      const q = R[b.dataset.cell];
      if (!b.dataset.cell) continue;
      const k = q ? [q.t, q.v ?? '', !!q.on, !!q.off, want === b.dataset.cell].join('|') : '-';
      if (b.k === k) continue;
      b.k = k;
      b.hidden = !q;
      if (!q) continue;
      b.children[0].textContent = LANG === 'ja' ? q.t.replace(SPLIT, '$1\u200b') : q.t;
      b.children[1].textContent = q.v ?? '';
      b.classList.toggle('on', !!q.on);
      b.classList.toggle('off', !!q.off);
      b.classList.toggle('next', want === b.dataset.cell);
      if ('on' in q) b.setAttribute('aria-pressed', !!q.on);
      else b.removeAttribute('aria-pressed');
    }
    $('thrBar').style.setProperty('--v', c.reverse ? f.rev : c.throttle);
    $('thrBar').classList.toggle('rev', c.reverse);
    const I = $('icons').children;
    I[0].classList.toggle('on', document.body.classList.contains('clean'));
    I[2].classList.toggle('cut', !s.set.sound);
    I[3].classList.toggle('on', s.paused);
    I[4].classList.toggle('on', document.body.classList.contains('nav'));
    $('pad').hidden = $('thrBar').hidden = s.cams.view === 'walk';
  }
}
