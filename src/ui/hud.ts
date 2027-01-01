// Flight data over the view: speed, heading and height along the top, attitude and map at the left, and the state of the aircraft at the right.
import { wrap, clamp, DEG, KT, FT, NM, windFrom } from '../core/core';
import { chart } from '../cockpit/instruments-map';
import { strip, compact } from './outside';
import type { Sim } from '../main';
import type { Flight } from '../flight/physics';
import { SANS, tr } from '../core/lang';
const $ = (id: string): any => document.getElementById(id),
  INK = '#8dffb0',
  FONT = `"Roboto Condensed", "Arial Narrow", ${SANS}, Arial, sans-serif`;
/** Rows at the right on a computer: control, name, keys, and what it reads now: [text, bar 0..1 or null, state]. */
const ROWS = [
  [
    'throttle',
    tr('推力'),
    'Shift F',
    (s, f, c) =>
      f.type.heli
        ? [
            `${Math.round(c.throttle * 100)}%`,
            c.throttle,
            '',
            f.type.heli && f.easy && !f.onGround && Math.abs(c.throttle - 0.5) < 0.03 ? tr('保持高度') : '',
            tr('集體桿'),
          ]
        : [
            c.reverse ? tr`反推 ${Math.round(f.rev * 100)}%` : `${Math.round(c.throttle * 100)}%`,
            c.reverse ? f.rev : c.throttle,
            c.reverse ? 'warn' : '',
          ],
  ],
  [
    'master0',
    tr('旋翼'),
    '',
    (s: Sim, f: Flight) =>
      f.type.heli
        ? [
            `${Math.round(f.nr * 100)}%`,
            f.nr / 1.1,
            f.nr < 0.95 && !f.onGround ? 'warn' : f.nr > 0.95 ? 'on' : 'move',
            tr`扭力 ${Math.round(f.torque * 100)}%`,
          ]
        : null,
  ],
  ['ap', tr('懸停'), 'V', (s: Sim, f: Flight) => (f.type.heli ? [s.hovering ? tr('開') : tr('關'), null, s.hovering ? 'on' : ''] : null)],
  [
    'flaps',
    tr('襟翼'),
    'Z X',
    (s, f, c) =>
      f.type.flapName.length < 2
        ? null
        : [
            f.type.flapName[c.flaps],
            c.flaps / (f.type.flapName.length - 1),
            Math.abs(f.flap - c.flaps) > 0.05 ? 'move' : c.flaps ? 'on' : '',
          ],
  ],
  [
    'gear',
    tr('起落架'),
    'G',
    (s: Sim, f: Flight) =>
      f.type.fixedGear
        ? null
        : [
            f.gear > 0.95 ? tr('已放下') : f.gear < 0.05 ? tr('已收起') : tr('移動中'),
            null,
            f.gear > 0.95 ? 'on' : f.gear < 0.05 ? '' : 'move',
          ],
  ],
  [
    'spoilers',
    tr('減速板'),
    'B I',
    (s: Sim, f, c) =>
      f.type.prop || f.type.heli || f.type.turbo
        ? null
        : [
            f.spoil > 0.05 ? `${Math.round(f.spoil * 100)}%` : c.armed ? tr('已預位') : tr('收起'),
            f.spoil > 0.05 ? f.spoil : null,
            f.spoil > 0.05 ? 'warn' : c.armed ? 'on' : '',
          ],
  ],
  [
    'park',
    tr('煞車'),
    tr('K 空白'),
    (s, f, c) => [
      c.park ? (f.type.skids ? tr('旋翼煞車') : tr('停機煞車')) : c.brake > 0.05 || f.braking > 0.1 ? tr('煞車中') : tr('放開'),
      null,
      c.park ? 'warn' : c.brake > 0.05 || f.braking > 0.1 ? 'on' : '',
    ],
  ],
  [
    'trim',
    tr('配平'),
    '[ ]',
    (s, f, c) => (f.type.heli ? null : [`${c.trim >= 0 ? '+' : '−'}${Math.abs(c.trim * 10).toFixed(1)}`, (c.trim + 1) / 2, '']),
  ],
  ['ap', tr('自動駕駛'), 'T', (s: Sim) => [s.pilot.full ? tr('自動操作') : s.ap.on ? tr('開') : tr('關'), null, s.ap.on ? 'on' : '']],
  [
    'fuel',
    tr('燃油'),
    '',
    (s: Sim, f: Flight) => {
      const flow = f.engines.reduce((a: number, e) => a + (e.flow || 0), 0),
        h = flow > 0 ? f.fuel / flow / 3600 : 0;
      return [
        f.type.small ? `${Math.round(f.fuel)} kg` : `${(f.fuel / 1000).toFixed(1)} t`,
        f.fuel / f.type.fuelMax,
        f.fuel < f.type.fuelMax * 0.06 ? 'warn' : '',
        h > 0 && h < 30 ? tr`還能飛 ${h >= 1 ? tr`${h.toFixed(1)} 小時` : tr`${Math.round(h * 60)} 分鐘`}` : '',
      ];
    },
  ],
  [
    'wind',
    tr('風'),
    '',
    (s: Sim, f: Flight) => {
      const n = f.windNow;
      if (!n) return null;
      const v = Math.hypot(n[0], n[2]) / KT,
        from = Math.round(windFrom(n)),
        rel = (from - f.heading / DEG) * DEG,
        head = Math.round(Math.cos(rel) * v),
        side = Math.round(Math.sin(rel) * v);
      return [
        v < 0.8 ? tr('無風') : tr`${Math.round(v)} 節`,
        null,
        '',
        v < 1.5
          ? ''
          : `${Math.abs(head) >= 1 ? tr`${head > 0 ? tr('逆') : tr('順')}風 ${Math.abs(head)}` : ''}${Math.abs(side) >= 1 ? tr` ${side > 0 ? tr('右') : tr('左')}側 ${Math.abs(side)}` : ''}`,
      ];
    },
  ],
];

/** The flight data drawn over the view. */
export class Hud {
  sim: Sim;
  n: number;
  rows: {
    el: Element;
    read: string | ((s: any, f: any, c: any) => any[]);
    name: string | ((s: any, f: any, c: any) => any[]);
    key: string;
  }[];
  filled: boolean;
  mapped: boolean;
  spot = [0, 0, 0];
  constructor(sim: Sim) {
    this.sim = sim;
    this.n = 0;
    const box = $('state');
    if (sim.coarse) {
      box.remove();
      return;
    }
    box.innerHTML = ROWS.map(
      ([id, n, k]) =>
        tr`<button type="button" data-ui="gaze" data-v="${id}" title="看它在駕駛艙的位置"><span>${n}</span><b></b>${
          k
            ? `<em>${(k as any)
                .split(' ')
                .map((q) => `<kbd>${q}</kbd>`)
                .join('')}</em>`
            : '<em></em>'
        }<small></small><i></i></button>`,
    ).join('');
    this.rows = [...box.children].map((el, i) => ({ el, read: ROWS[i][3], name: ROWS[i][1], key: '' }));
  }
  update() {
    const s = this.sim,
      f = s.f,
      v = s.cams.view,
      live = s.mode === 'fly' && !s.ui.replaying && !s.ui.photoOpen && v !== 'walk' && (s.coarse || s.set.hud !== false),
      out = v !== 'cockpit' && v !== 'wing';
    this.n++;
    const show = (id: string, on: boolean) => {
      const e = $(id);
      if (e.hidden === on) e.hidden = !on;
      return on;
    };
    const top = show('hud', live && !(v === 'cockpit' && f.type.id === 'B787' && s.set.headUp !== false)),
      side = show('mini', live && v !== 'wing');
    const reading = v === 'cockpit' && (s.cams.goal?.tilt ?? s.cams.tilt) < -15 && !s.lesson && !s.drill?.on;
    /* the panel itself is in front of the eyes */ if (this.rows) show('state', live && !s.ui.open && !reading && !out);
    document.body.classList.toggle('hudded', top && (!out || s.coarse));
    document.body.classList.toggle('inside', v === 'cockpit');
    if (s.mode === 'fly') document.body.classList.toggle('out', v !== 'cockpit');
    document.body.classList.toggle('strip', top && out && !s.coarse);
    if (side && !s.coarse && out) $('mini').style.visibility = '';
    else if (side && !s.coarse && this.n % 10 === 0) {
      const g = $('goal'),
        y = g.hidden ? 64 : g.offsetTop + g.offsetHeight + 12,
        room = y + 170 < innerHeight;
      $('mini').style.setProperty('--below', `${y}px`);
      $('mini').style.visibility = room ? '' : 'hidden';
    }
    if (this.n % 2 === 0) {
      if (top) this.hud(out);
      if (side && !out) this.dial();
    }
    if (
      side &&
      (this.n % 24 === 0 ||
        !this.mapped ||
        +out !== this.spot[2] ||
        Math.abs(f.p[0] - this.spot[0]) + Math.abs(f.p[2] - this.spot[1]) > 900)
    ) {
      if (+out !== this.spot[2] || Math.abs(f.p[0] - this.spot[0]) + Math.abs(f.p[2] - this.spot[1]) > 900) this.filled = false;
      this.spot = [f.p[0], f.p[2], +out];
      this.map();
    }
    if (this.rows && live && (this.n % 8 === 0 || !this.filled) && (this.filled = true))
      for (const r of this.rows) {
        const q = (r.read as any)(s, f, f.controls),
          k = q ? q.join('|') : '-';
        if (k === r.key) continue;
        r.key = k;
        (r.el as any).hidden = !q;
        if (!q) continue;
        const [a, b, , sub, bar] = r.el.children;
        if (q[4]) a.textContent = q[4];
        else if (r.name) a.textContent = r.name as any;
        b.textContent = q[0];
        (r.el as any).dataset.s = q[2];
        sub.textContent = q[3] ?? '';
        (bar as any).hidden = q[1] === null;
        (bar as any).style.setProperty('--v', clamp(q[1] ?? 0, 0, 1));
      }
  }
  fit(cv: HTMLElement) {
    const r = Math.min(3, devicePixelRatio || 1),
      w = cv.clientWidth,
      h = cv.clientHeight,
      a = Math.round(w * r),
      b = Math.round(h * r);
    if (!w) return null;
    if ((cv as any).width !== a || (cv as any).height !== b) {
      (cv as any).width = a;
      (cv as any).height = b;
    }
    const g = (cv as any).getContext('2d');
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, w, h);
    return [g, w, h];
  }
  /** Speed, heading and height as light over the view. */
  hud(out = false) {
    const q = this.fit($('hud'));
    if (!q) return;
    if (out) return this.sim.coarse ? compact(q[0], q[1], q[2], this.sim) : strip(q[0], q[1], q[2], this.sim);
    const [g, w] = q,
      s = this.sim,
      f = s.f,
      c = f.controls,
      m = w / 2,
      k = Math.min(1.3, w / 330),
      T = (t: number | string, x: number, y: number, z: number, a = 'center') => {
        g.font = `700 ${z * k}px ${FONT}`;
        g.textAlign = a;
        {
          const ink = g.strokeStyle,
            line = g.lineWidth,
            blur = g.shadowBlur;
          g.strokeStyle = 'rgba(2,26,16,.62)';
          g.lineWidth = 3.2;
          g.lineJoin = 'round';
          g.shadowBlur = 0;
          g.strokeText(t, x, y);
          g.strokeStyle = ink;
          g.lineWidth = line;
          g.shadowBlur = blur;
        }
        g.fillText(t, x, y);
      };
    g.shadowColor = 'rgba(0,12,6,.85)';
    g.shadowBlur = 3;
    g.fillStyle = g.strokeStyle = INK;
    g.textBaseline = 'middle';
    g.lineWidth = 1.5;
    const bx = 96 * k,
      bw = 62 * k,
      box = (x: number) => {
        g.save();
        g.shadowBlur = 0;
        g.fillStyle = 'rgba(4,20,14,.42)';
        g.fillRect(x - bw / 2, 3, bw, 25 * k);
        g.restore();
        g.strokeRect(x - bw / 2, 3, bw, 25 * k);
      },
      L = m - bx - bw * 0.1,
      R = m + bx + bw * 0.1,
      y = 3 + 12.8 * k;
    box(L);
    box(R);
    const kt = f.ias / KT,
      lim = Math.min(f.type.vmo, f.type.flapSpeed[Math.round(f.flap)] ?? 999),
      bad = (f.agl > 15 && f.ias < f.stallSpeed() * 1.1) || kt > lim;
    if (bad) g.fillStyle = '#ff6a4d';
    T(f.onGround && kt < 20 ? 0 : Math.round(kt), L, y, 21);
    g.fillStyle = INK;
    if (w > 400) {
      T(tr('速度'), L - bw / 2 - 6, y, 12, 'right');
      T(tr('海拔'), R + bw / 2 + 6, y, 12, 'left');
    }
    T((Math.round(f.altitude / FT / 10) * 10).toLocaleString('en'), R, y, 21);
    const h = f.heading / DEG,
      half = bx - bw / 2 - 5 * k;
    g.save();
    g.beginPath();
    g.rect(m - half, 0, half * 2, 46 * k);
    g.clip();
    for (let a = Math.ceil((h - 22) / 5) * 5; a < h + 22; a += 5) {
      const x = m + (a - h) * 2.55 * k * 1.15;
      g.beginPath();
      g.moveTo(x, 34 * k);
      g.lineTo(x, (a % 10 ? 30 : 27) * k);
      g.stroke();
    }
    g.restore();
    T(String(Math.round(wrap(h)) % 360).padStart(3, '0'), m, y - 1, 18);
    g.beginPath();
    g.moveTo(m, 36 * k);
    g.lineTo(m - 4, 41 * k);
    g.lineTo(m + 4, 41 * k);
    g.fill();
    const row = (i: number) => (40 + i * 14) * k,
      vs = Math.round(((f.v[1] / FT) * 60) / 50) * 50;
    T(`GS ${Math.round(f.gs / KT)}`, L - bw / 2, row(0), 13, 'left');
    T(
      f.type.heli || f.type.turbo
        ? `TRQ ${Math.round((f.type.turbo ? Math.max(...f.engines.map((e) => e.torque ?? 0)) : f.torque) * 100)}%`
        : f.mach > 0.4
          ? `M ${f.mach.toFixed(2)}`
          : f.type.prop
            ? `RPM ${Math.round(f.engines[0].n1 * 270) * 10}`
            : `N1 ${Math.round(f.engines[0].n1 * 100)}%`,
      L - bw / 2,
      row(1),
      13,
      'left',
    );
    T(`VS ${vs > 0 ? '+' : ''}${vs}`, R - bw / 2, row(0), 13, 'left');
    T(
      f.agl < 760 ? tr`離地 ${Math.max(0, Math.round(f.agl / FT))}` : `FUEL ${(f.fuel / 1000).toFixed(1)}t`,
      R - bw / 2,
      row(1),
      13,
      'left',
    );
    const p = s.plan?.active && s.plan.next,
      a = s.ap;
    T(a.on ? `AP ${a.lat} ${a.vert}` : p ? `${p.name} ${(Math.hypot(p.x - f.p[0], p.z - f.p[2]) / NM).toFixed(1)}` : '', m, row(1), 13);
  }
  /** The round horizon beside the map: a solid ball in a dark bezel, so it reads over window frames, rain and night alike. */
  dial() {
    const q = this.fit($('miniAtt'));
    if (!q) return;
    const [g, w] = q,
      f = this.sim.f,
      R = w / 2 - 1,
      small = w < 90,
      r = R * (small ? 0.86 : 0.8),
      p = Math.max(-80, Math.min(80, f.pitch / DEG)),
      u = r / 26,
      line = (x: number, y: number, X: number, Y: number) => {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(X, Y);
        g.stroke();
      };
    g.save();
    g.translate(w / 2, w / 2);
    g.lineCap = 'butt';
    const rim = g.createLinearGradient(0, -R, 0, R);
    rim.addColorStop(0, '#39424a');
    rim.addColorStop(0.5, '#161c21');
    rim.addColorStop(1, '#0b0f12');
    g.fillStyle = rim;
    g.beginPath();
    g.arc(0, 0, R, 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.28)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(0, 0, R - 0.5, 0, 7);
    g.stroke();
    /* the ball: the horizon always keeps a sliver of the other colour in sight */
    const y = Math.max(-r * 0.84, Math.min(r * 0.84, p * u));
    g.save();
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.clip();
    g.rotate(-f.bank);
    const sky = g.createLinearGradient(0, y - r * 1.7, 0, y);
    sky.addColorStop(0, '#0f4f9e');
    sky.addColorStop(1, '#4fa3e6');
    g.fillStyle = sky;
    g.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 1.5 + y);
    const land = g.createLinearGradient(0, y, 0, y + r * 1.7);
    land.addColorStop(0, '#96683a');
    land.addColorStop(1, '#4a2f17');
    g.fillStyle = land;
    g.fillRect(-r * 1.5, y, r * 3, r * 3);
    g.strokeStyle = g.fillStyle = '#fff';
    g.lineWidth = small ? 1.6 : 2;
    line(-r * 1.5, y, r * 1.5, y);
    g.lineWidth = small ? 1.1 : 1.3;
    g.font = `600 ${r * 0.2}px ${FONT}`;
    g.textBaseline = 'middle';
    const st = small ? 10 : 5;
    for (let a = Math.ceil((p - 17) / st) * st; a <= p + 17; a += st) {
      if (!a || Math.abs(a) > 90) continue;
      const v = (p - a) * u,
        big = a % 10 === 0,
        x = r * (big ? 0.27 : 0.13);
      if (Math.abs(v) > r * 0.68) continue;
      line(-x, v, x, v);
      if (big && !small) {
        g.textAlign = 'left';
        g.fillText(String(Math.abs(a)), x + 4, v + 0.5);
        g.textAlign = 'right';
        g.fillText(String(Math.abs(a)), -x - 4, v + 0.5);
      }
    }
    g.restore();
    const shade = g.createRadialGradient(0, 0, r * 0.72, 0, 0, r);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,.42)');
    g.fillStyle = shade;
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.fill();
    /* bank: a fixed scale on the bezel, and a pointer that turns with the sky */
    g.strokeStyle = 'rgba(255,255,255,.9)';
    for (const a of small ? [-60, -30, 30, 60] : [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60]) {
      const t = a * DEG,
        x = Math.sin(t),
        z = -Math.cos(t),
        e = Math.abs(a) % 30 ? 0.45 : 0.85;
      g.lineWidth = Math.abs(a) % 30 ? 1 : 1.7;
      line(x * (r + 1), z * (r + 1), x * (r + (R - r) * e), z * (r + (R - r) * e));
    }
    const n = small ? 4 : 5.5;
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(0, -r - 0.5);
    g.lineTo(-n * 0.8, -r - n * 1.35);
    g.lineTo(n * 0.8, -r - n * 1.35);
    g.fill();
    g.save();
    g.rotate(-f.bank);
    g.fillStyle = Math.abs(f.bank) > 35 * DEG && !f.type.mil ? '#ff6a4d' : '#ffd21f';
    g.beginPath();
    g.moveTo(0, -r + 1);
    g.lineTo(-n, -r + n * 1.7);
    g.lineTo(n, -r + n * 1.7);
    g.fill();
    g.restore();
    /* the aircraft */
    const wing = () => {
      g.beginPath();
      g.moveTo(-r * 0.62, 0);
      g.lineTo(-r * 0.24, 0);
      g.lineTo(-r * 0.24, r * 0.13);
      g.moveTo(r * 0.62, 0);
      g.lineTo(r * 0.24, 0);
      g.lineTo(r * 0.24, r * 0.13);
      g.stroke();
    };
    g.lineJoin = 'miter';
    g.strokeStyle = 'rgba(0,0,0,.8)';
    g.lineWidth = small ? 4.4 : 5.6;
    wing();
    g.fillStyle = 'rgba(0,0,0,.8)';
    g.fillRect(-3.4, -3.4, 6.8, 6.8);
    g.strokeStyle = g.fillStyle = '#ffd21f';
    g.lineWidth = small ? 2.4 : 3;
    wing();
    g.fillRect(-2, -2, 4, 4);
    g.restore();
  }
  map() {
    const q = this.fit($('miniMap'));
    if (!q) return;
    const [g, w, h] = q,
      s = this.sim,
      out = s.cams.view !== 'cockpit',
      /* high up on the way to another map it shows all that is left of the way */ away = s.abroad && s.f.altitude > 3000 && s.abroad,
      km = s.f.onGround
        ? 1.5
        : away
          ? Math.max(40, (Math.hypot(away.x - s.f.p[0], away.z - s.f.p[2]) * 1.45) / NM)
          : out && !s.f.type.small
            ? 12
            : 7;
    this.mapped = true;
    g.save();
    chart(g, s, w, h, { radius: km * NM, up: s.f.heading, names: false });
    g.restore();
    if (out) return;
    g.fillStyle = 'rgba(6,16,14,.62)';
    g.fillRect(0, 0, w, 19);
    g.fillStyle = INK;
    g.shadowColor = '#000';
    g.shadowBlur = 3;
    g.font = `700 11px ${FONT}`;
    g.textBaseline = 'top';
    g.textAlign = 'right';
    g.fillText(`${km} NM`, w - 5, 5);
    const n = s.f.windNow;
    if (n) {
      g.textAlign = 'left';
      g.fillText(
        Math.hypot(n[0], n[2]) / KT < 0.8
          ? tr('無風')
          : `${String(Math.round(windFrom(n))).padStart(3, '0')}/${Math.round(Math.hypot(n[0], n[2]) / KT)}`,
        5,
        5,
      );
    }
    g.shadowBlur = 0;
  }
}
