// The chart for choosing waypoints: over the menu before a flight, and over the cockpit during one. Changes made in flight are only flown once they are applied.
import { NM, FT, clamp } from '../core/core';
import { AIRPORTS, airportData } from '../world/airport';
import { TYPES } from '../flight/types';
import { Plan } from '../flight/nav';
import { MOST, SPOTS, fuelFor, inside, marks, named, readMarks, type Mark, type Waypoint } from '../flight/waypoints';
import { photoMap, round, tagsOut, type Tag } from '../cockpit/instruments-map';
import type { AircraftType } from '../core/domain';
import type { Sim } from '../main';
import { tr } from '../core/lang';
import { REGION } from '../core/region';
const $ = (id: string): any => document.getElementById(id),
  hyp = Math.hypot,
  OWN = '#ffcf1a',
  BAD = '#ff5a4f',
  svg = (p: string) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`,
  UP = svg('<path d="m6 14 6-6 6 6"/>'),
  DOWN = svg('<path d="m6 10 6 6 6-6"/>'),
  CUT = svg('<path d="m7 7 10 10M17 7 7 17"/>');

export class Planner {
  sim: Sim;
  box: HTMLElement;
  cv: HTMLCanvasElement;
  list: Waypoint[] = [];
  /** Earlier versions of the list, for undo. */ past: Waypoint[][] = [];
  picked: Waypoint | null = null;
  shown: Waypoint | null = null;
  flying = false;
  /** Starts the flight at once when the kept waypoints are still good. */ go: (() => void) | null = null;
  plan: Plan | null = null;
  walls: number[] = [];
  told = '';
  busy = false;
  dirty = false;
  turn = 0;
  x = 0;
  z = 0;
  r = 150000;
  timer: any = 0;
  back: HTMLElement | null = null;
  /** The waypoint under the finger while it is being moved. */ drag: { i: number; from: Waypoint[]; moved: boolean } | null = null;
  constructor(sim: Sim) {
    this.sim = sim;
    this.box = $('planner');
    const cv = (this.cv = this.box.querySelector('canvas')),
      D = new Map<number, number[]>();
    let moved = 0;
    const local = (e: PointerEvent): [number, number] => {
      const r = cv.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    cv.addEventListener('pointerdown', (e) => {
      if (!D.size) moved = 0;
      D.set(e.pointerId, [e.clientX, e.clientY]);
      cv.setPointerCapture(e.pointerId);
      if (D.size > 1) return this.drop();
      const i = this.hit(...local(e), e.pointerType === 'mouse' ? 14 : 24);
      if (i >= 0) this.drag = { i, from: this.list, moved: false };
    });
    cv.addEventListener('pointermove', (e) => {
      const d = D.get(e.pointerId);
      if (!d) return;
      const dx = e.clientX - d[0],
        dy = e.clientY - d[1];
      moved += hyp(dx, dy);
      if (moved < 8 && D.size < 2) return;
      if (D.size > 1) {
        moved = 99;
        const o = [...D].find(([id]) => id !== e.pointerId)[1],
          a = hyp(d[0] - o[0], d[1] - o[1]),
          b = hyp(e.clientX - o[0], e.clientY - o[1]);
        this.zoom(a / Math.max(b, 10));
      } else if (this.drag) {
        const g = this.drag,
          p = this.place(...local(e));
        if (inside(p.x, p.z)) {
          const n = g.from[g.i].n,
            rest = this.list.filter((_, i) => i !== g.i);
          this.list = named([...rest.slice(0, g.i), { ...p, n }, ...rest.slice(g.i)]);
          this.picked = this.list[g.i];
          g.moved = true;
        }
      } else {
        const k = this.scale();
        this.x = clamp(this.x - dx / k, -160000, 160000);
        this.z = clamp(this.z - dy / k, -160000, 240000);
      }
      D.set(e.pointerId, [e.clientX, e.clientY]);
      this.draw();
    });
    cv.addEventListener('pointerup', (e) => {
      D.delete(e.pointerId);
      const g = this.drag;
      this.drag = null;
      if (g?.moved) {
        const was = this.list;
        this.list = g.from;
        this.change(was);
      } else if (moved < 8) this.tap(...local(e), e.pointerType === 'mouse' ? 14 : 24);
    });
    cv.addEventListener('pointercancel', (e) => {
      D.delete(e.pointerId);
      this.drop();
    });
    cv.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(Math.exp(e.deltaY * 0.0014));
        this.draw();
      },
      { passive: false },
    );
    this.box.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button'),
        row = (e.target as HTMLElement).closest('li');
      if (b?.dataset.p) this.act(b.dataset.p, +b.dataset.i);
      else if (row?.dataset.i) {
        this.picked = this.list[+row.dataset.i] ?? null;
        this.draw();
      }
    });
    this.box.addEventListener('keydown', (e) => {
      const key =
        { Escape: 'close', Delete: 'cut', Backspace: 'cut' }[e.code] ?? (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey) ? 'undo' : '');
      if (key) {
        e.preventDefault();
        this.act(key, this.list.indexOf(this.picked));
      }
      /* in flight the other keys still fly the aircraft */ if (key || !this.flying) e.stopPropagation();
    });
    new ResizeObserver(() => this.open && this.draw()).observe(cv);
  }
  get open() {
    return !this.box.hidden;
  }
  get type(): AircraftType {
    return this.flying ? this.sim.f.type : TYPES[this.sim.ui.o.type];
  }
  /** Before a flight. With `go`, kept waypoints are only checked, and the chart opens when this aircraft cannot fly them. */
  async menu(go: (() => void) | null = null) {
    if (this.open || this.go) return;
    this.flying = false;
    this.go = go;
    this.start(named(readMarks(this.sim.ui.o.via)));
    const ok = await this.work();
    this.go = null;
    if (go && ok) return go();
    this.show();
  }
  /** During a flight. */
  async fly() {
    const s = this.sim,
      no = s.fixedRoute;
    if (this.open) return;
    if (no) return s.note(no, false, 3000);
    this.flying = true;
    this.start(s.plan?.own ?? []);
    s.bigMap.open && s.bigMap.toggle(false);
    s.ui.closePanel();
    await this.work();
    if (s.mode === 'fly') this.show();
  }
  start(list: Waypoint[]) {
    this.list = list;
    this.past = [];
    this.picked = null;
    this.dirty = false;
    this.told = '';
    this.plan = null;
  }
  show() {
    this.back = document.activeElement as HTMLElement;
    this.box.hidden = false;
    this.box.classList.toggle('flying', this.flying);
    document.body.classList.add('planning');
    this.box.querySelector('[data-p=done]').textContent = this.flying ? tr('套用') : tr('完成');
    this.box.focus({ preventScroll: true });
    this.fit();
    this.paint();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 400);
  }
  close() {
    this.box.hidden = true;
    document.body.classList.remove('planning');
    clearInterval(this.timer);
    this.turn++;
    this.drag = null;
    (this.flying ? $('view') : this.back?.isConnected ? this.back : null)?.focus?.({ preventScroll: true });
  }
  /** Keeps the chart moving in flight, and draws satellite pictures that arrive later. */
  tick() {
    const s = this.sim;
    if (this.flying) {
      if (s.mode !== 'fly' || s.f.crashed) return this.close();
      const no = s.fixedRoute;
      if (no) {
        this.close();
        return s.note(no, false, 3500);
      }
      this.passed();
    } else if (s.mode !== 'menu') return this.close();
    this.draw();
  }
  /** Points that were flown over while the chart was open are done with. */
  passed() {
    const P = this.sim.plan,
      gone = new Set((P?.points ?? []).slice(0, P?.i ?? 0).map((p) => (p as any).own));
    if (this.drag || !this.list.some((p) => gone.has(p))) return;
    const keep = (l: Waypoint[]) => l.filter((p) => !gone.has(p));
    this.list = keep(this.list);
    this.past = this.past.map(keep);
    this.work();
  }
  drop() {
    if (this.drag?.moved) this.list = this.drag.from;
    this.drag = null;
    this.draw();
  }
  change(to: Waypoint[]) {
    this.past.push(this.list);
    this.list = to;
    this.dirty = true;
    this.told = '';
    if (!to.includes(this.picked)) this.picked = null;
    this.work();
  }
  /** Works out the route through the points and whether this aircraft can fly it. */
  async work(): Promise<boolean> {
    const s = this.sim,
      n = ++this.turn,
      o = s.ui.o;
    this.busy = true;
    this.paint();
    let P: Plan | null = null,
      bad = '';
    try {
      if (this.flying) P = await s.draft(this.list);
      else {
        const d = await airportData(o.from),
          e = o.to ? await airportData(o.to) : d,
          dep = d.ends.find((q) => q.name === o.runway) ?? s.active(d),
          arr = (o.to ? e.ends.find((q) => q.name === o.arrive) : dep) ?? s.active(e);
        if (this.list.length || o.to) P = new Plan(s.terrain, this.type, d, dep, e, arr, this.list as any);
      }
    } catch (e) {
      console.error(e);
      bad = tr('沒有載入成功，請再試一次');
    }
    if (n !== this.turn) return false;
    this.plan = P;
    this.walls = P && this.list.length ? P.walls() : [];
    if (bad) this.told = bad;
    this.busy = false;
    this.paint();
    return !bad && !this.walls.length;
  }
  /** The chosen point that makes the route run into mountains. */
  culprit(): Waypoint | null {
    if (!this.walls.length) return null;
    const P = this.plan.points as any[],
      i = this.walls[0];
    return P.slice(i).find((p) => p.own)?.own ?? [...P.slice(0, i)].reverse().find((p) => p.own)?.own ?? null;
  }
  act(m: string, i = -1) {
    const l = this.list;
    if (m === 'close') return this.close();
    if (m === 'done') return this.done();
    this.sim.sound.click();
    if (m === 'in') this.zoom(0.6);
    if (m === 'out') this.zoom(1.67);
    if (m === 'fit') this.fit();
    if (m === 'undo' && this.past.length) {
      this.list = this.past.pop();
      this.dirty = this.flying ? this.past.length > 0 : true;
      this.picked = null;
      this.told = '';
      this.work();
    }
    if (m === 'clear' && l.length) this.change([]);
    if (m === 'cut' && l[i]) this.change(l.filter((_, k) => k !== i));
    if (m === 'up' && i > 0) this.change([...l.slice(0, i - 1), l[i], l[i - 1], ...l.slice(i + 1)]);
    if (m === 'down' && l[i + 1]) this.change([...l.slice(0, i), l[i + 1], l[i], ...l.slice(i + 2)]);
    this.draw();
  }
  async done() {
    const s = this.sim;
    if (this.busy || this.walls.length) return;
    if (!this.flying) {
      s.ui.o.via = marks(this.list);
      this.close();
      s.ui.free($('page'));
      return;
    }
    if (!this.dirty) return this.close();
    if (!s.f.onGround && s.f.agl < 300) {
      this.told = tr('離地 1,000 呎以上才能套用');
      return this.paint();
    }
    /* once more from where the aircraft is now */ if (!(await this.work()) || !this.open) return;
    s.reroute(this.plan);
    this.close();
    s.note(this.list.length ? tr`航路已更新，下一點 ${s.plan?.next.name ?? ''}` : tr('航點已清除'), false, 3500);
  }

  // ---------- the chart ----------
  scale() {
    return Math.min(this.cv.clientWidth, this.cv.clientHeight) / 2 / this.r;
  }
  zoom(k: number) {
    this.r = clamp(this.r * k, 2500, 220000);
  }
  put(x: number, z: number): [number, number] {
    const k = this.scale();
    return [this.cv.clientWidth / 2 + (x - this.x) * k, this.cv.clientHeight / 2 + (z - this.z) * k];
  }
  /** Where a tap lands on the ground: the named place next to it, if there is one. */
  place(a: number, b: number, reach = 20): Mark {
    const k = this.scale(),
      x = this.x + (a - this.cv.clientWidth / 2) / k,
      z = this.z + (b - this.cv.clientHeight / 2) / k;
    let best = null,
      m = reach / k;
    for (const q of SPOTS) {
      const d = hyp(q.x - x, q.z - z);
      if (d < m) {
        m = d;
        best = q;
      }
    }
    return best ? { x: best.x, z: best.z } : { x: Math.round(x), z: Math.round(z) };
  }
  hit(a: number, b: number, reach: number) {
    let best = -1,
      m = reach;
    this.list.forEach((p, i) => {
      const [x, y] = this.put(p.x, p.z),
        d = hyp(x - a, y - b);
      if (d < m) {
        m = d;
        best = i;
      }
    });
    return best;
  }
  tap(a: number, b: number, reach: number) {
    const i = this.hit(a, b, reach);
    if (i >= 0) {
      this.picked = this.list[i] === this.picked ? null : this.list[i];
      return this.paint();
    }
    const p = this.place(a, b, reach);
    this.sim.sound.click();
    this.told = !inside(p.x, p.z) ? tr('這裡沒有地形資料，不能設航點') : this.list.length >= MOST ? tr`最多 ${MOST} 個航點` : '';
    if (this.told) return this.paint();
    const at = this.gap(p),
      l = named([...this.list.slice(0, at), p, ...this.list.slice(at)]);
    this.picked = l[at];
    this.change(l);
  }
  /** Both ends of the route: the aircraft or the airport it leaves from, and where it lands. */
  ends(): [{ x: number; z: number; name: string }, { x: number; z: number; name: string }] {
    const s = this.sim,
      o = s.ui.o,
      air = this.flying && !s.f.onGround,
      port = (i: string) => AIRPORTS.find((a) => a.icao === i),
      A = port(this.flying ? s.opt.from : o.from),
      B = this.flying ? (port((s.dest as any)?.icao) ?? A) : (port(o.to) ?? A);
    return [
      air ? { x: s.f.p[0], z: s.f.p[2], name: tr('目前位置') } : { x: A.x, z: A.z, name: A.short },
      { x: B.x, z: B.z, name: B.short },
    ];
  }
  /** Where a new point adds the least distance. */
  gap(p: Mark) {
    const [a, b] = this.ends(),
      L = [a, ...this.list, b];
    let best = this.list.length,
      m = Infinity;
    for (let i = this.list.length; i >= 0; i--) {
      const q = L[i],
        r = L[i + 1],
        d = hyp(p.x - q.x, p.z - q.z) + hyp(p.x - r.x, p.z - r.z) - hyp(q.x - r.x, q.z - r.z);
      if (d < m - 1) {
        m = d;
        best = i;
      }
    }
    return best;
  }
  /** Shows the whole route, or all of Taiwan when there is none yet. */
  fit() {
    const w = this.cv.clientWidth,
      h = this.cv.clientHeight,
      P = [...this.ends(), ...this.list, ...((this.plan?.points ?? []) as any[])],
      X = P.map((p) => p.x),
      Z = P.map((p) => p.z),
      all = !this.list.length,
      a = Math.min(...X, all ? REGION.frame[0] : 1e9),
      b = Math.max(...X, all ? REGION.frame[1] : -1e9),
      c = Math.min(...Z, all ? REGION.frame[2] : 1e9),
      d = Math.max(...Z, all ? REGION.frame[3] : -1e9),
      m = Math.min(w, h);
    this.x = (a + b) / 2;
    this.z = (c + d) / 2;
    this.r = clamp(Math.max(((b - a) * m) / 2 / Math.max(w - 90, 60), ((d - c) * m) / 2 / Math.max(h - 90, 60)), 12000, 220000);
  }
  /** The words beside the chart. */
  paint() {
    if (!this.open) return;
    const P = this.plan,
      s = this.sim,
      l = this.list,
      T = this.type,
      [from, to] = this.ends(),
      bad = this.culprit(),
      way = P ? (this.flying && !s.f.onGround ? P.left(s.f) : P.length) : 0;
    /* the distance from one chosen point to the next, with the bends in between */ const legs: number[] = [];
    let d = 0;
    for (const q of (P?.points ?? []) as any[]) {
      d += q.leg;
      if (q.own) {
        legs.push(d);
        d = 0;
      }
    }
    const far = (m: number) => (this.busy || !P ? '' : tr`${Math.round(m / NM)} 浬`),
      b = (p: string, i: number, icon: string, name: string, off = false) =>
        `<button data-p="${p}" data-i="${i}" aria-label="${name}" title="${name}" ${off ? 'disabled' : ''}>${icon}</button>`;
    $('planSum').textContent = this.busy
      ? tr('計算中')
      : P
        ? tr`${T.short}　全程 ${Math.round(way / NM)} 浬　巡航 ${(Math.round(P.cruise / FT / 100) * 100).toLocaleString('en-US')} 呎`
        : T.short;
    const act = document.activeElement as HTMLElement,
      held = $('planList').contains(act) ? [act.dataset.p, act.dataset.i] : null;
    $('planList').innerHTML =
      `<li class="end"><span>${from.name}</span></li>` +
      l
        .map(
          (p, i) =>
            `<li data-i="${i}" class="${p === this.picked ? 'on' : ''}${p === bad ? ' bad' : ''}"><i>${i + 1}</i><span>${p.name}</span><small>${far(legs[i] ?? 0)}</small>${b('up', i, UP, tr('往前移'), !i)}${b('down', i, DOWN, tr('往後移'), i === l.length - 1)}${b('cut', i, CUT, tr('刪除'))}</li>`,
        )
        .join('') +
      `<li class="end"><span>${to.name}</span><small>${P ? far(d) : ''}</small></li>`;
    if (this.shown !== this.picked) $('planList').querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    this.shown = this.picked;
    if (held) ((this.box.querySelector(`#planList [data-p="${held[0]}"][data-i="${held[1]}"]:enabled`) as HTMLElement) ?? this.box).focus();
    const fuel = P && l.length ? fuelFor(T, way) : 0,
      say =
        this.told ||
        (bad
          ? tr`${bad.name}前後的山太高，${T.short}飛不過去。請移動或刪除這個航點。`
          : fuel > (this.flying ? s.f.fuel : T.fuelMax) * 0.95
            ? tr('這條航路很長，燃油可能不夠')
            : this.flying && !s.f.onGround && !s.ap.on
              ? tr('飛機還在飛，建議先打開自動駕駛')
              : !l.length
                ? tr('點地圖加上航點，拖曳可以移動')
                : '');
    $('planSay').textContent = say;
    $('planSay').classList.toggle('bad', !!(this.told || bad));
    const q = (p: string) => this.box.querySelector(`.row [data-p=${p}]`) as HTMLButtonElement;
    q('undo').disabled = !this.past.length;
    q('clear').disabled = !l.length;
    q('done').disabled = this.busy || !!this.walls.length || (this.flying && !this.dirty);
    this.draw();
  }
  draw() {
    const c = this.cv,
      s = this.sim,
      w = c.clientWidth,
      h = c.clientHeight,
      r = Math.min(2, devicePixelRatio || 1);
    if (!this.open || !w || !h) return;
    const W = Math.round(w * r),
      H = Math.round(h * r);
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
    }
    const g = c.getContext('2d');
    g.setTransform(r, 0, 0, r, 0, 0);
    photoMap(g, s, this.x, this.z, this.r, w, h).end();
    g.fillStyle = 'rgba(8,16,24,.16)';
    g.fillRect(0, 0, w, h);
    const [from, to] = this.ends(),
      air = this.flying && !s.f.onGround,
      line = (L: { x: number; z: number }[], colour: string, n: number, dash: number[] = []) => {
        g.beginPath();
        L.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...this.put(p.x, p.z)));
        g.setLineDash(dash);
        g.lineCap = g.lineJoin = 'round';
        g.strokeStyle = 'rgba(0,0,0,.55)';
        g.lineWidth = n + 2.5;
        g.stroke();
        g.strokeStyle = colour;
        g.lineWidth = n;
        g.stroke();
        g.setLineDash([]);
      },
      ring = (x: number, z: number, n: number, fill: string, edge = '#0b2f3a') => {
        const [a, b] = this.put(x, z);
        g.beginPath();
        g.arc(a, b, n, 0, 7);
        g.fillStyle = fill;
        g.fill();
        g.strokeStyle = edge;
        g.lineWidth = 2;
        g.stroke();
      };
    /* what is being flown now stays in sight under the changes */ const now = this.flying && s.plan;
    if (now && this.dirty) line([air ? from : { x: now.origin[0], z: now.origin[1] }, ...now.points.slice(now.i)], '#e85be0', 3);
    const P = this.plan;
    if (this.drag?.moved || this.busy || !P) {
      if (this.list.length || P) line([from, ...this.list, to], '#fff', 2.5, [3, 7]);
    } else {
      const dash = this.flying && this.dirty ? [9, 7] : [],
        L = [air ? from : { x: P.origin[0], z: P.origin[1] }, ...P.points];
      line(L, '#fff', 3, dash);
      for (const i of this.walls) line([L[i], L[i + 1]], BAD, 4);
      for (const p of P.points as any[]) if (p.auto || p.kind || (!p.own && p.alt != null)) ring(p.x, p.z, 2.5, '#fff');
    }
    for (const q of SPOTS.slice(AIRPORTS.length)) ring(q.x, q.z, 3, '#cfe6d8');
    for (const a of AIRPORTS) if (inside(a.x, a.z)) ring(a.x, a.z, 5, '#fff');
    if (air) {
      const [a, b] = this.put(from.x, from.z);
      g.save();
      g.translate(a, b);
      g.rotate(s.f.heading);
      g.beginPath();
      g.moveTo(0, -13);
      g.lineTo(9, 10);
      g.lineTo(0, 5);
      g.lineTo(-9, 10);
      g.closePath();
      g.fillStyle = '#fff';
      g.fill();
      g.strokeStyle = '#000';
      g.lineWidth = 1.5;
      g.stroke();
      g.restore();
    }
    const bad = this.culprit(),
      used: [number, number, number, number][] = [];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    this.list.forEach((p, i) => {
      const [a, b] = this.put(p.x, p.z);
      ring(p.x, p.z, p === this.picked ? 14 : 11, p === bad ? BAD : OWN, p === this.picked ? '#fff' : '#15110a');
      g.fillStyle = '#15110a';
      g.font = '800 13px Arial, sans-serif';
      g.fillText(`${i + 1}`, a, b + 0.5);
      used.push([a - 12, b - 12, a + 12, b + 12]);
    });
    const tag = (p: { x: number; z: number }, t: string, colour: string, n: number, d: number): Tag => {
        const [x, y] = this.put(p.x, p.z);
        return { x, y, t, c: colour, n, at: round(d) };
      },
      on = (x: number, z: number) => this.list.some((p) => p.x === x && p.z === z);
    tagsOut(
      g,
      w,
      h,
      [
        ...this.list.map((p) => tag(p, p.name, OWN, 14, 15)),
        ...AIRPORTS.filter((a) => !on(a.x, a.z)).map((a) => tag(a, a.short, '#fff', 13, 8)),
        ...SPOTS.slice(AIRPORTS.length)
          .filter((q) => !on(q.x, q.z))
          .map((q) => tag(q, q.name, '#cfe6d8', 12, 6)),
      ],
      used,
    );
  }
}
