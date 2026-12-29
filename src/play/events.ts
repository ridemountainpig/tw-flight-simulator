// Things to do in the air: races through gates and photo assignments.
import { V, Shape, KIND, clamp, angle, DEG } from '../core/core';
import { Prop } from '../world/traffic';
import { PLACES } from '../core/places';
import { save } from './play';
import type { Sim } from '../main';
import { tr } from '../core/lang';
const hyp = Math.hypot,
  at = (n: number) => PLACES.find((p) => p.name === n);

export const RACES = [
  {
    id: 'r1',
    kind: 'race',
    name: tr('高雄港灣賽'),
    text: tr('賽斯納 172，貼著港口繞過 85 大樓。'),
    type: 'C172',
    from: 'RCKH',
    alt: 190,
    gap: 1050,
    par: 400,
    hour: 16.6,
    path: [
      [-41500, 150500],
      [-37900, 147400],
      [-35700, 144600],
      [-34300, 142700],
      [-35600, 141000],
      [-37300, 141300],
      [-39000, 143300],
      [-41300, 145200],
      [-43500, 147500],
    ],
  },
  {
    id: 'r2',
    kind: 'race',
    name: tr('清水斷崖賽'),
    text: tr('賽斯納 172，左邊是兩千公尺的山壁，右邊是太平洋。'),
    type: 'C172',
    from: 'RCYU',
    alt: 130,
    gap: 1300,
    par: 395,
    hour: 7.4,
    path: [
      [102800, -20500],
      [104900, -26500],
      [107800, -32500],
      [109900, -37000],
      [112600, -41000],
    ],
  },
  {
    id: 'r3',
    kind: 'race',
    name: tr('日月潭山谷賽'),
    text: tr('賽斯納 172，沿著山谷飛進湖面。'),
    type: 'C172',
    from: 'RCMQ',
    alt: 230,
    gap: 1100,
    par: 315,
    hour: 9,
    path: [
      [19500, 11500],
      [22500, 8800],
      [25500, 6200],
      [27400, 4400],
      [29800, 2500],
      [31500, -500],
    ],
  },
  {
    id: 'r4',
    kind: 'race',
    name: tr('台北大彎'),
    text: tr('B737，繞著台北 101 飛一圈。坡度帶夠，別掉高度。'),
    type: 'B737',
    from: 'RCSS',
    alt: 620,
    gap: 2700,
    par: 265,
    hour: 17,
    path: Array.from({ length: 9 }, (_, i) => {
      const a = (200 + i * 40) * DEG;
      return [92299 + Math.sin(a) * 4600, -125899 - Math.cos(a) * 4600];
    }),
  },
];
export const PHOTOS = [
  {
    id: 'p1',
    kind: 'photo',
    place: tr('台北 101'),
    high: 300,
    from: 'RCSS',
    side: 250,
    alt: 520,
    hour: 16.8,
    text: tr('黃昏前拍下 508 公尺高的台北 101。'),
  },
  {
    id: 'p2',
    kind: 'photo',
    place: tr('高雄 85 大樓'),
    high: 220,
    from: 'RCKH',
    side: 230,
    alt: 420,
    hour: 17,
    text: tr('從海的方向拍港口和 85 大樓。'),
  },
  { id: 'p3', kind: 'photo', place: tr('龜山島'), high: 150, from: 'RCSS', side: 285, alt: 620, hour: 7, text: tr('清晨，海上的火山島。') },
  {
    id: 'p4',
    kind: 'photo',
    place: tr('清水斷崖'),
    high: 420,
    from: 'RCYU',
    side: 110,
    alt: 700,
    hour: 7.6,
    text: tr('太陽剛出來時，陽光會直射山壁。'),
  },
  { id: 'p5', kind: 'photo', place: tr('日月潭'), high: 0, from: 'RCMQ', side: 200, alt: 1500, hour: 9, text: tr('拍下整個湖面。') },
  {
    id: 'p6',
    kind: 'photo',
    place: tr('玉山'),
    high: 0,
    from: 'RCYU',
    side: 280,
    alt: 3750,
    hour: 16,
    text: tr('台灣最高峰，冬天山頂有雪。'),
  },
].map((p) => ({ ...p, name: tr`拍攝${p.place}`, type: 'C172' }));

const ring = (c: number[], k: number) => {
  const B = new Shape();
  B.look(c, k);
  const n = 40;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28319,
      b = ((i + 1) / n) * 6.28319;
    B.tube([Math.cos(a), Math.sin(a), 0], [Math.cos(b), Math.sin(b), 0], 0.045, 0.045, 8, false);
  }
  return B;
};

/** One race or photo assignment while it is being flown. */
export class Mission {
  sim: Sim;
  e: any;
  i: number;
  time: number;
  late: number;
  done: boolean;
  missed: number;
  p: { name: string | number; x: string | number; z: string | number };
  R: number;
  gates: any;
  props: Prop[];
  tick: number;
  was: number;
  constructor(sim: Sim, e) {
    this.sim = sim;
    this.e = e;
    this.i = 0;
    this.time = 0;
    this.late = 0;
    this.done = false;
    this.missed = 0;
  }
  /** Works out the route and puts the aircraft at its start. */
  async prepare(loading) {
    const { sim, e } = this,
      T = sim.terrain,
      f = sim.f,
      jet = !f.type.prop;
    if (e.kind === 'photo') {
      const p = at(e.place),
        a = e.side * DEG,
        x = (p.x as any) + Math.sin(a) * 7500,
        z = (p.z as any) - Math.cos(a) * 7500;
      await T.settle(x, e.alt, z, loading);
      const y = Math.max(e.alt, T.ground(x, z) + 300) + f.floor;
      f.place([x, y, z], Math.atan2((p.x as any) - x, z - (p.z as any)), 56, 0, { throttle: 0.66 });
      this.p = p;
      return;
    }
    const P = [],
      n = e.path.length,
      q = (t: number) => {
        const i = Math.min(n - 2, Math.floor(t)),
          u = t - i,
          g = (k: number) => e.path[clamp(k, 0, n - 1)],
          [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
        return [0, 1].map(
          (k) =>
            0.5 *
            (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3),
        );
      };
    let last = q(0),
      run = 0;
    P.push(last);
    for (let t = 0; t <= n - 1; t += 0.01) {
      const c = q(t);
      run += hyp(c[0] - last[0], c[1] - last[1]);
      last = c;
      if (run >= e.gap) {
        P.push(c);
        run = 0;
      }
    }
    await T.settle(P[0][0], e.alt, P[0][1], loading);
    const R = (this.R = jet ? 120 : 58),
      high = P.map(([x, z]) => {
        let g = 0;
        for (let a = 0; a < 8; a++) for (const r of [0, 250]) g = Math.max(g, T.ground(x + Math.cos(a) * r, z + Math.sin(a) * r));
        return g + e.alt;
      }),
      slope = e.gap * (jet ? 0.045 : 0.036);
    for (let i = P.length - 2; i >= 0; i--) high[i] = Math.max(high[i], high[i + 1] - slope);
    for (let i = 1; i < P.length; i++) high[i] = Math.max(high[i], high[i - 1] - slope);
    this.gates = P.map((p, i) => {
      const a = P[Math.max(0, i - 1)],
        b = P[Math.min(P.length - 1, i + 1)];
      return { p: V(p[0], high[i], p[1]), h: Math.atan2(b[0] - a[0], a[1] - b[1]) };
    });
    const g = this.gates[0],
      back = jet ? 4200 : 1700,
      v = jet ? 98 : 57;
    f.place(
      [
        g.p.x - Math.sin(g.h) * back,
        Math.max(g.p.y, T.ground(g.p.x - Math.sin(g.h) * back, g.p.z + Math.cos(g.h) * back) + 120),
        g.p.z + Math.cos(g.h) * back,
      ],
      g.h,
      v,
      0,
      { throttle: jet ? 0.55 : 0.7, flaps: jet ? 1 : 0 },
    );
    if (jet) {
      f.controls.gear = false;
      f.gear = 0;
    }
    this.props = [
      [2.6, 1.05, 0.12],
      [1.5, 1.5, 1.6],
    ].map((c) => {
      const p = new Prop(T, ring(c, KIND.light), false);
      p.show(false);
      return p;
    });
  }
  update(dt: number) {
    if (this.done) return;
    const f = this.sim.f;
    this.time += dt;
    if (this.e.kind === 'photo') {
      if (Math.floor(this.time) !== this.tick) {
        this.tick = Math.floor(this.time);
        if (!this.sim.ui.photoOpen) this.sim.ui.objective();
      }
      return;
    }
    const g = this.gates[this.i],
      along = (f.p[0] - g.p.x) * Math.sin(g.h) - (f.p[2] - g.p.z) * Math.cos(g.h),
      side = hyp((f.p[0] - g.p.x) * Math.cos(g.h) + (f.p[2] - g.p.z) * Math.sin(g.h), f.p[1] - g.p.y);
    if (this.was !== undefined && this.was < 0 && along >= 0) {
      if (side < this.R + 6) {
        this.sim.sound.beep(980, 0.16, 0.09);
      } else {
        this.missed++;
        this.late += 8;
        this.sim.sound.beep(240, 0.4, 0.1);
        this.sim.coach.tell('r.miss', { now: true });
        this.sim.note(tr`錯過第 ${this.i + 1} 個圈，加 8 秒`, true, 2200);
      }
      this.i++;
      this.was = undefined;
      if (this.i >= this.gates.length) return this.finish();
      this.sim.ui.objective();
      return;
    }
    this.was = along;
    if (Math.floor(this.time * 2) !== this.tick) {
      this.tick = Math.floor(this.time * 2);
      this.sim.ui.objective();
    }
  }
  finish() {
    this.done = true;
    this.sim.coach.tell('r.end', { now: true, pri: 1 });
    const t = this.time + this.late,
      b = save.get('races', {}),
      old = b[this.e.id];
    if (!old || t < old) {
      b[this.e.id] = Math.round(t * 10) / 10;
      save.set('races', b);
    }
    const k = t / this.e.par;
    this.sim.ui.raceDone(this, t, old, k < 1 ? 'S' : k < 1.12 ? 'A' : k < 1.3 ? 'B' : 'C');
  }
  draw(eye) {
    if (!this.props) return;
    this.props.forEach((p, k) => {
      const g = !this.done && this.gates[this.i + k];
      p.show(!!g);
      if (!g) return;
      const m = p.u.uModel.value.clone().makeScale(this.R, this.R, this.R);
      p.put(eye, g.p.x, g.p.y, g.p.z, g.h, m);
    });
  }
  /** Puts the camera beside the aircraft, looking at the place, with the aircraft at the edge of the picture. */
  compose(D) {
    const f = this.sim.f,
      T = this.sim.terrain,
      y = T.ground(this.p.x as any, this.p.z as any) + this.e.high * 0.75,
      h = Math.atan2((this.p.x as any) - f.p[0], f.p[2] - (this.p.z as any)),
      k = Math.max(16, f.type.span * 1.5),
      a = h + 0.2;
    D.p.set(f.p[0] - Math.sin(a) * k, f.p[1] + k * 0.16, f.p[2] + Math.cos(a) * k);
    const g = T.ground(D.p.x, D.p.z) + 3;
    if (D.p.y < g) D.p.y = g;
    const dx = (this.p.x as any) - D.p.x,
      dz = (this.p.z as any) - D.p.z;
    D.yaw = Math.atan2(dx, -dz) - 0.03;
    D.tilt = Math.atan2(y - D.p.y, hyp(dx, dz)) - 0.01;
    D.fov = clamp(46 - hyp(dx, dz) / 400, 28, 46);
  }
  /** Where the place is, seen from the seat. */
  where() {
    const f = this.sim.f,
      a = angle(Math.atan2((this.p.x as any) - f.p[0], f.p[2] - (this.p.z as any)) - f.heading) / DEG,
      b = Math.abs(a);
    return b < 12
      ? tr('正前方')
      : a > 0
        ? b < 60
          ? tr('右前方')
          : b < 120
            ? tr('右邊')
            : tr('右後方')
        : b < 60
          ? tr('左前方')
          : b < 120
            ? tr('左邊')
            : tr('左後方');
  }
  /** Marks a photo from what the camera sees. */
  judge() {
    const { sim, e } = this,
      T = sim.terrain,
      E = sim.E,
      y = T.ground(this.p.x as any, this.p.z as any) + e.high,
      r = V(this.p.x as any, y, this.p.z as any).sub(E.eye),
      d = r.length(),
      n = r.clone().applyMatrix4(E.camera.matrixWorldInverse).applyMatrix4(E.camera.projectionMatrix),
      front = r.dot(E.F) > 0,
      off = front ? hyp(n.x, n.y) : 9,
      plane = hyp(sim.f.p[0] - E.eye.x, sim.f.p[1] - E.eye.y, sim.f.p[2] - E.eye.z);
    let clear = true;
    for (let i = 1; i < 60; i++) {
      const t = (i / 60) * 0.94,
        p = E.eye.clone().addScaledVector(r, t);
      if (T.ground(p.x, p.z) > p.y + 8) clear = false;
    }
    if (plane > 400) return { ok: false, why: tr('鏡頭離飛機太遠。請在飛機附近 400 公尺內取景。') };
    if (!front || off > 1) return { ok: false, why: tr`${e.place}不在畫面裡。` };
    if (!clear) return { ok: false, why: tr`${e.place}被山擋住了。` };
    const sun = Math.asin(T.u.uSun.value.y) / DEG,
      rows = [
        [tr('構圖'), clamp(1.15 - Math.abs(off - 0.18) * 1.2, 0, 1), 40, off < 0.4 ? tr('主體在畫面中') : tr('主體太靠邊')],
        [tr('距離'), clamp(d < 1200 ? d / 1200 : 1 - (d - 3200) / 6000, 0, 1), 30, tr`${(d / 1000).toFixed(1)} 公里`],
        [
          tr('光線'),
          sun < 0 ? 0.25 : sun < 28 ? 1 : 0.6,
          20,
          sun < 0 ? tr('太陽已下山') : sun < 28 ? tr('柔和的斜陽') : tr('正午的光較平'),
        ],
        [tr('能見度'), clamp(1.3 - T.u.uHaze.value * 0.3, 0, 1), 10, T.u.uHaze.value < 1.4 ? tr('很清楚') : tr('有霧氣')],
      ],
      score = Math.round(rows.reduce((a, q) => a + (q[1] as any) * (q[2] as any), 0)),
      b = save.get('photos', {}),
      old = b[e.id] ?? 0;
    if (score > old) {
      b[e.id] = score;
      save.set('photos', b);
    }
    return { ok: true, score, rows, old };
  }
  text() {
    if (this.done && this.gates)
      return tr`<h2>${this.e.name}　<span class="n">${clock(this.time + this.late)}</span></h2><p>已經飛完全部的圈，可以自由飛行。想再比一次，就回主選單重新選這一場。</p>`;
    const e = this.e,
      d = this.p ? hyp((this.p.x as any) - this.sim.f.p[0], (this.p.z as any) - this.sim.f.p[2]) / 1000 : 0;
    if (e.kind === 'photo')
      return `<h2>${e.name}</h2><p>${d > 3.4 ? tr`${e.place}在你的${this.where()}，距離 <span class="n">${d.toFixed(1)}</span> 公里。飛到 3 公里以內再拍。` : tr`距離 <span class="n">${d.toFixed(1)}</span> 公里，可以拍了。${this.sim.ui.say('{photo}')}鏡頭會自動對準，再按「拍照」。`}</p>`;
    return tr`<h2>${e.name}　<span class="n">${clock(this.time + this.late)}</span></h2><p>穿過橘色的圈，第 ${Math.min(this.i + 1, this.gates.length)}／${this.gates.length} 個。目標 <span class="n">${clock(e.par)}</span>${this.missed ? tr`，漏掉 ${this.missed} 個` : ''}。</p>`;
  }
  dispose() {
    this.done = true;
    for (const p of this.props ?? []) p.dispose();
    this.props = null;
  }
}
export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
