// The small map, made large with one tap. Flying goes on underneath, and one more tap puts it away.
import { KT, NM, DEG, clamp, wrap } from '../core/core';
import { AIRPORTS } from '../world/airport';
import { TRAFFIC, chart, diamond } from '../cockpit/instruments-map';
import type { Sim } from '../main';
import { SANS, tr } from '../core/lang';
import { REGION } from '../core/region';
const $ = (id: string): any => document.getElementById(id),
  hyp = Math.hypot;
const FONT = `${SANS}, Arial, sans-serif`;

/** The enlarged map: drag, zoom and tap. */
export class BigMap {
  sim: Sim;
  r: number;
  x: any;
  z: any;
  up: boolean;
  pick: number | { n: string; x: any; z: any } | { n: any; q: any; x: any; z: any };
  t: number;
  box: HTMLElement;
  cv: HTMLCanvasElement;
  constructor(sim: Sim) {
    this.sim = sim;
    this.r = 9000;
    this.x = this.z = null;
    this.up = false;
    this.pick = null;
    this.t = 0;
    const box = (this.box = $('bigMap')),
      cv = (this.cv = box.querySelector('canvas')),
      D = new Map();
    let moved = 0;
    $('mini').addEventListener('click', () => this.toggle());
    $('mini').addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        this.toggle();
      }
    });
    cv.addEventListener('pointerdown', (e) => {
      if (!D.size) moved = 0;
      D.set(e.pointerId, [e.clientX, e.clientY]);
      cv.setPointerCapture(e.pointerId);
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
      } else {
        const [x, z] = this.at();
        this.up = false;
        const k = this.scale();
        this.x = x - dx / k;
        this.z = z - dy / k;
      }
      D.set(e.pointerId, [e.clientX, e.clientY]);
      this.draw();
    });
    cv.addEventListener('pointerup', (e) => {
      D.delete(e.pointerId);
      if (moved < 8) this.tap(e);
    });
    cv.addEventListener('pointercancel', (e) => D.delete(e.pointerId));
    cv.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(Math.exp(e.deltaY * 0.0014));
        this.draw();
      },
      { passive: false },
    );
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) this.act(b.dataset.m);
    });
  }
  get open() {
    return !this.box.hidden;
  }
  toggle(on = !this.open) {
    this.box.hidden = !on;
    document.body.classList.toggle('mapped', on);
    this.sim.sound.click();
    if (on) {
      $('mapPlan').hidden = !!this.sim.fixedRoute;
      this.x = this.z = null;
      this.pick = null;
      this.r = this.sim.f.onGround ? 2600 : 16000;
      this.up = !this.sim.f.onGround;
      if (this.sim.coarse && innerWidth > innerHeight && innerWidth < 700) this.box.classList.add('full');
      this.draw();
    } else {
      this.box.classList.remove('full');
      (this.sim.view as any)?.focus?.({ preventScroll: true });
    }
  }
  at() {
    const p = this.sim.f.p;
    return [this.x ?? p[0], this.z ?? p[2]];
  }
  scale() {
    return Math.min(this.cv.clientWidth, this.cv.clientHeight) / 2 / this.r;
  }
  zoom(k: number) {
    this.r = clamp(this.r * k, 400, this.sim.abroad ? 1500000 : 330000);
  }
  act(m) {
    if (m === 'in') this.zoom(0.6);
    if (m === 'out') this.zoom(1.67);
    if (m === 'close') return this.toggle(false);
    if (m === 'plan') return this.sim.planner.fly();
    if (m === 'full') this.box.classList.toggle('full');
    if (m === 'me') {
      this.x = this.z = null;
      this.up = !this.up;
    }
    if (m === 'route') {
      const s = this.sim,
        P = [[s.f.p[0], s.f.p[2]], ...(s.plan?.points ?? []).map((p) => [p.x, p.z]), ...(s.arr?.x ? [[s.arr.x, s.arr.z]] : [])],
        X = P.map((p) => p[0]),
        Z = P.map((p) => p[1]),
        a = Math.min(...X),
        b = Math.max(...X),
        c = Math.min(...Z),
        d = Math.max(...Z);
      this.up = false;
      this.x = (a + b) / 2;
      this.z = (c + d) / 2;
      const w = this.cv.clientWidth,
        h = this.cv.clientHeight,
        m2 = Math.min(w, h);
      /* room at the edges for the words, and more at the bottom for the scale */ this.r = clamp(
        Math.max((((b - a) / 2) * m2) / (w - 64), (((d - c) / 2) * m2) / (h - 82)),
        3000,
        s.abroad ? 1500000 : 240000,
      );
      this.z += 13 / this.scale();
    }
    this.sim.sound.click();
    this.draw();
  }
  /** What is under the finger: an airport, a point of the route or another aircraft. An empty spot closes the map. */
  tap(e: PointerEvent) {
    const s = this.sim,
      r = this.cv.getBoundingClientRect(),
      [x, z] = this.at(),
      k = this.scale(),
      a = this.up ? s.f.heading : 0,
      dx = e.clientX - r.left - r.width / 2,
      dy = e.clientY - r.top - r.height / 2,
      X = x + (dx * Math.cos(a) - dy * Math.sin(a)) / k,
      Z = z + (dx * Math.sin(a) + dy * Math.cos(a)) / k;
    const L = [
      ...AIRPORTS.map((q) => ({ n: `${q.name} ${q.code}`, x: q.x, z: q.z })),
      ...(s.abroad ? [{ n: s.abroad.name, x: s.abroad.x, z: s.abroad.z }] : []),
      ...(s.plan?.points ?? []).map((q) => ({ n: tr`航點 ${q.name}`, x: q.x, z: q.z })),
      ...(s.traffic?.list ?? []).filter((q) => !q.parked).map((q) => ({ n: tr`其他航機 ${q.callsign ?? ''}`, q, x: q.p[0], z: q.p[2] })),
    ]
      .map((q) => [hyp(q.x - X, q.z - Z) * k, q])
      .sort((p, q) => (p[0] as any) - (q[0] as any))[0];
    if (L && (L[0] as any) < 30) {
      this.pick = L[1];
      s.sound.click();
      this.draw();
    } else if (this.pick) {
      this.pick = null;
      this.draw();
    } else this.toggle(false);
  }
  draw() {
    const c = this.cv,
      s = this.sim,
      f = s.f,
      r = Math.min(2, devicePixelRatio || 1),
      w = c.clientWidth,
      h = c.clientHeight;
    if (!w || !h) return;
    const W = Math.round(w * r),
      H = Math.round(h * r);
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
    }
    const g = c.getContext('2d');
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, w, h);
    const [x, z] = this.at(),
      k = this.scale(),
      up = this.up ? f.heading : 0;
    const step = [0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find((n) => n * NM * k > 46) ?? 500,
      L = step * NM * k;
    const put = (X, Z: number) => {
      const a = (X - x) * k,
        b = (Z - z) * k;
      return [w / 2 + a * Math.cos(up) + b * Math.sin(up), h / 2 - a * Math.sin(up) + b * Math.cos(up)];
    };
    const plan = $('mapPlan') as HTMLElement,
      low = plan.hidden ? 0 : plan.offsetHeight + 12; /* the button in the bottom right-hand corner */
    // the key to the diamonds, only while one is in sight, in the right-hand corner that the player's aircraft is not in
    const see = (s.traffic?.list ?? []).some((q) => {
        if (q.parked) return false;
        const [a, b] = put(q.p[0], q.p[2]);
        return a > 0 && b > 0 && a < w && b < h;
      }),
      [mx, my] = put(f.p[0], f.p[2]),
      ky = mx > w - 110 && my < 50 ? h - 29 - low : 8;
    chart(g, s, w, h, {
      radius: this.r,
      x,
      z,
      up,
      calls: true,
      keep: [
        ...(low ? [[w - plan.offsetWidth - 14, h - low, w, h]] : []),
        [8, 6, 44, 52],
        [6, h - 36, 18 + L, h],
        ...(see ? [[w - 92, ky - 2, w, ky + 23]] : []),
      ],
    });
    if (!f.onGround) {
      const V = 60,
        t = f.track,
        [ax, ay] = put(f.p[0], f.p[2]),
        [bx, by] = put(f.p[0] + Math.sin(t) * f.gs * V, f.p[2] - Math.cos(t) * f.gs * V);
      g.strokeStyle = '#8dffb0';
      g.lineWidth = 2;
      g.setLineDash([6, 5]);
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();
      g.setLineDash([]);
    }
    if (this.pick) {
      const q = (this.pick as any).q ? { x: (this.pick as any).q.p[0], z: (this.pick as any).q.p[2] } : this.pick,
        [a, b] = put((q as any).x, (q as any).z);
      g.strokeStyle = '#ffcf1a';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(a, b, 15, 0, 7);
      g.stroke();
    }
    // scale bar and north
    g.fillStyle = g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.shadowColor = '#000';
    g.shadowBlur = 4;
    g.beginPath();
    g.moveTo(12, h - 16);
    g.lineTo(12, h - 11);
    g.lineTo(12 + L, h - 11);
    g.lineTo(12 + L, h - 16);
    g.stroke();
    g.font = `700 12px ${FONT}`;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillText(tr`${step} 浬`, 12, h - 20);
    g.save();
    g.translate(26, 28);
    g.rotate(-up);
    g.beginPath();
    g.moveTo(0, -15);
    g.lineTo(6, 5);
    g.lineTo(0, 1);
    g.lineTo(-6, 5);
    g.fill();
    g.restore();
    g.textAlign = 'center';
    g.fillText('N', 26, 46);
    g.shadowBlur = 0;
    if (see) {
      g.fillStyle = 'rgba(8,16,24,.72)';
      g.fillRect(w - 88, ky, 80, 21);
      diamond(g, w - 76, ky + 10.5, 5);
      g.fillStyle = TRAFFIC;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = `700 12px ${FONT}`;
      g.fillText(tr('其他航機'), w - 65, ky + 11);
    }
    const P = this.pick,
      q = P ? ((P as any).q ? { x: (P as any).q.p[0], z: (P as any).q.p[2] } : P) : s.plan?.active ? s.plan.next : null,
      far = q ? hyp((q as any).x - f.p[0], (q as any).z - f.p[2]) : 0,
      bear = q ? Math.round(wrap(Math.atan2((q as any).x - f.p[0], -((q as any).z - f.p[2])) / DEG)) % 360 : 0,
      mins = f.gs > 20 ? Math.round(far / f.gs / 60) : null,
      line = q
        ? tr`<b>${P ? (P as any).n : tr`下一點 ${(q as any).name}`}</b> ${(far / NM).toFixed(far < 18520 ? 1 : 0)} 浬　方位 ${String(bear).padStart(3, '0')}°${mins !== null ? tr`　約 ${Math.max(1, mins)} 分鐘` : ''}${(P as any)?.q ? tr`　高度 ${(Math.round((P as any).q.p[1] / 0.3048 / 100) * 100).toLocaleString('en')} 呎` : ''}`
        : tr`<b>${s.airport?.short ?? REGION.name}</b> 對地 ${Math.round(f.gs / KT)} 節　點機場可看距離`;
    const i = $('mapInfo');
    if (i.html !== line) i.innerHTML = i.html = line;
    plan.style.bottom = `${this.box.clientHeight - c.offsetTop - c.clientHeight + 8}px`;
    $('mapMe').textContent = this.x !== null ? tr('回到飛機') : this.up ? tr('北方朝上') : tr('機頭朝上');
  }
  update(dt: number) {
    if (!this.open) return;
    if (this.sim.mode !== 'fly' || this.sim.ui.replaying || this.sim.ui.photoOpen) return this.toggle(false);
    if ((this.t += dt) > 0.2) {
      this.t = 0;
      this.draw();
    }
  }
}
