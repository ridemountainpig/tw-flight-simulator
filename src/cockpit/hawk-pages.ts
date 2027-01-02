// What the UH-60M's four displays show: primary flight display, navigation map, engine page and systems page, plus the standby instrument and the radio units.
import { DEG, KT, FT, NM, clamp, wrap, angle, windFrom } from '../core/core';
import { attitude, plan, steer, T, L, pad } from './viper-pages';
import type { Sim } from '../main';
const G = '#46ff72',
  W = '#f2f4f5',
  C = '#3fd6f7',
  Y = '#ffe24a',
  R = '#ff4a3c',
  M = '#ff70f0',
  D = '#4d5a60',
  PAGES = ['PFD', 'ND', 'EICAS', 'SYS'],
  NAME = { PFD: '主飛行顯示', ND: '導航圖', EICAS: '發動機', SYS: '系統' };
export const pages = (sim: Sim) => (sim.sys.hawk ??= ['PFD', 'EICAS', 'ND', 'PFD']);
/** Engine and rotor figures as the crew reads them. */
export const figures = (f) => {
  const e = f.engines,
    tgt = (q) => Math.round(q.run || q.egt > 60 ? q.egt : 30),
    hot = clamp(f.nr, 0, 1);
  return {
    nr: f.nr * 100,
    trq: e.map((q) => (q.torque ?? 0) * 100 * (e.filter((k) => k.run).length > 1 ? 1 : 1)),
    np: e.map((q) => (q.run ? Math.max(f.nr * 100, (q.n1 - 0.2) * 90) : f.nr * 0)),
    tgt: e.map(tgt),
    ng: e.map((q) => (q.run ? 63 + ((q.n1 - 0.63) / 0.37) * 37 : Math.max(q.n1, (q.start ?? 0) * 0.6) * 100)),
    oil: e.map((q) => (q.run ? 34 + q.n1 * 28 : 0)),
    oilT: e.map((q) => (q.run ? 62 + q.n1 * 30 : 20)),
    xP: hot * 52,
    xT: 25 + hot * 55,
    fuel: (f.fuel * 2.2046) / 2,
  };
};
/** Upright scale: green, yellow and red bands, a filled bar and the figure on top. */
function bar(g, x: number, y: number, h: number, v: number, hi: number, amber: number, red: number, t: string, fmt = Math.round) {
  const at = (q: string | number | number) => y + h - clamp((q as any) / hi, 0, 1.04) * h,
    c = v > red ? R : v > amber ? Y : G;
  g.fillStyle = '#10171a';
  g.fillRect(x - 13, y, 26, h);
  g.fillStyle = c;
  g.fillRect(x - 12, at(v), 24, y + h - at(v));
  g.lineWidth = 5;
  for (const [a, b, q] of [
    [0, amber, G],
    [amber, red, Y],
  ]) {
    g.strokeStyle = q;
    L(g, x + 17, at(a), x + 17, at(b));
  }
  g.strokeStyle = R;
  g.lineWidth = 4;
  L(g, x - 15, at(red), x + 21, at(red));
  T(g, fmt(v), x, y - 16, c, fmt(v) > 99 ? 19 : 22, 'center', 700);
  if (t) T(g, t, x, y + h + 17, W, 18);
}
const alerts = (g, sim, x: number, y: number, n: number, w?) => {
  const A = sim.sys.alerts;
  A.slice(0, n).forEach((a, i) => T(g, a[1], x, y + i * 25, a[0] > 2 ? R : a[0] > 1 ? Y : W, 20, 'left', 700));
  if (!A.length) T(g, 'NO CAUTIONS', x, y, G, 19, 'left');
  void w;
};
const DRAW = {
  PFD(g: CanvasRenderingContext2D, sim: Sim) {
    const f = sim.f,
      q = figures(f),
      kt = f.ias / KT;
    g.save();
    g.beginPath();
    g.rect(0, 0, 480, 352);
    g.clip();
    attitude(g, sim, 480, 352);
    g.restore();
    // vertical speed on the right edge, radar altitude, torque and rotor speed under the horizon
    const v = (f.v[1] / FT) * 60;
    g.fillStyle = 'rgba(8,12,14,.7)';
    g.fillRect(362, 96, 20, 176);
    g.fillStyle = Math.abs(v) > 1000 ? Y : G;
    const h = clamp(v / 2000, -1, 1) * 84;
    g.fillRect(364, 184 - Math.max(0, h), 16, Math.abs(h));
    g.strokeStyle = W;
    g.lineWidth = 2;
    for (const k of [-1, -0.5, 0, 0.5, 1]) L(g, 358, 184 - k * 84, 366, 184 - k * 84);
    if (f.agl < 460) {
      g.fillStyle = '#04070a';
      g.fillRect(250, 300, 100, 34);
      g.strokeStyle = G;
      g.strokeRect(250, 300, 100, 34);
      T(
        g,
        `${Math.max(0, Math.round(f.agl / FT / (f.agl > 60 ? 10 : 1)) * (f.agl > 60 ? 10 : 1))} R`,
        300,
        318,
        f.agl < 30 && !f.onGround ? Y : G,
        24,
        'center',
        700,
      );
    }
    g.fillStyle = '#04070a';
    g.fillRect(0, 352, 480, 288);
    g.strokeStyle = D;
    g.lineWidth = 2;
    L(g, 0, 352, 480, 352);
    const lab = (x: number, t: string, s: string | number, c: string) => {
      T(g, t, x, 372, C, 16);
      T(g, s, x, 396, c, 26, 'center', 700);
    };
    lab(48, 'TRQ', `${Math.round(q.trq[0])}|${Math.round(q.trq[1])}`, Math.max(...q.trq) > 100 ? R : G);
    lab(432, 'RPM R', Math.round(q.nr), q.nr < 95 || q.nr > 105 ? R : G);
    // hover display below 20 knots, compass rose otherwise
    const cx = 240,
      cy = 516,
      r = 112;
    if (f.gs < 10.3 && !f.onGround) {
      const a = f.v[0] * Math.sin(f.heading) - f.v[2] * Math.cos(f.heading),
        b = f.v[0] * Math.cos(f.heading) + f.v[2] * Math.sin(f.heading),
        k = r / 10.3;
      g.strokeStyle = D;
      for (const m of [0.5, 1]) {
        g.beginPath();
        g.arc(cx, cy, r * m, 0, 7);
        g.stroke();
      }
      L(g, cx - r, cy, cx + r, cy);
      L(g, cx, cy - r, cx, cy + r);
      g.strokeStyle = G;
      g.lineWidth = 5;
      L(g, cx, cy, cx + b * k, cy - a * k);
      g.beginPath();
      g.arc(cx + b * k, cy - a * k, 8, 0, 7);
      g.stroke();
      T(g, 'HOVER', cx, 380, Y, 20);
      T(g, '10', cx + r * 0.5 + 12, cy + 14, W, 15);
      T(g, '20 KT', cx + r - 6, cy + 14, W, 15);
    } else {
      g.save();
      g.translate(cx, cy);
      g.strokeStyle = W;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.stroke();
      for (let a = 0; a < 360; a += 10) {
        const e = a * DEG - f.heading,
          l = a % 30 ? 8 : 14;
        L(g, Math.sin(e) * r, -Math.cos(e) * r, Math.sin(e) * (r - l), -Math.cos(e) * (r - l));
        if (!(a % 30))
          T(g, a % 90 ? a / 10 : 'NESW'[a / 90], Math.sin(e) * (r - 28), -Math.cos(e) * (r - 28), a % 90 ? W : C, 18, 'center', 700);
      }
      const s = steer(sim);
      if (s) {
        const e = s.h - f.heading;
        g.strokeStyle = M;
        g.lineWidth = 4;
        L(g, Math.sin(e) * r, -Math.cos(e) * r, Math.sin(e) * r * 0.5, -Math.cos(e) * r * 0.5);
        L(g, -Math.sin(e) * r * 0.5, Math.cos(e) * r * 0.5, -Math.sin(e) * r, Math.cos(e) * r);
      }
      const hs = sim.ap.sel.hdg - f.heading;
      g.fillStyle = C;
      g.save();
      g.rotate(hs);
      g.fillRect(-10, -r - 9, 20, 9);
      g.restore();
      const b = sim.ap.beam;
      if (b?.valid && sim.ap.ils) {
        const e = sim.ap.ils.h - f.heading;
        g.save();
        g.rotate(e);
        g.strokeStyle = G;
        g.lineWidth = 4;
        const o = clamp(-b.loc * 18, -50, 50);
        L(g, o, -48, o, 48);
        L(g, 0, -r + 6, 0, -56);
        L(g, 0, 56, 0, r - 6);
        g.restore();
      }
      g.strokeStyle = Y;
      g.lineWidth = 3;
      L(g, 0, -10, 0, 12);
      L(g, -9, 0, 9, 0);
      L(g, -5, 10, 5, 10);
      g.restore();
      g.fillStyle = '#000';
      g.fillRect(cx - 32, 366, 64, 30);
      g.strokeStyle = W;
      g.lineWidth = 2;
      g.strokeRect(cx - 32, 366, 64, 30);
      T(g, pad(wrap(f.heading / DEG)), cx, 382, W, 23, 'center', 700);
    }
    const s = steer(sim);
    T(g, `GS ${Math.round(f.gs / KT)}`, 14, 440, W, 19, 'left');
    T(g, `TAS ${Math.round(f.tas / KT)}`, 14, 464, W, 19, 'left');
    const w = f.windNow ?? [0, 0, 0];
    T(g, `W ${pad(windFrom(w))}/${Math.round(Math.hypot(w[0], w[2]) / KT)}`, 14, 488, C, 19, 'left');
    if (s) {
      T(g, String(s.name), 466, 440, M, 19, 'right');
      T(g, `${(s.d / NM).toFixed(1)} NM`, 466, 464, M, 19, 'right');
      T(g, `${pad(wrap(s.h / DEG))}°`, 466, 488, M, 19, 'right');
    }
    const ap = sim.ap;
    T(g, ap.on ? `FD ${ap.lat} ${ap.vert}` : f.easy ? 'FPS  TRIM  SAS' : 'SAS', 14, 596, ap.on ? G : W, 18, 'left');
    if (ap.on) T(g, `IAS ${Math.round(ap.sel.spd / KT)}  ALT ${Math.round(ap.sel.alt / FT)}`, 466, 596, C, 17, 'right');
    if (f.nr < 0.95 && !f.onGround) T(g, 'LOW ROTOR RPM', 240, 330, R, 24, 'center', 700);
    void kt;
  },
  ND(g: CanvasRenderingContext2D, sim: Sim) {
    const s = steer(sim),
      f = sim.f;
    plan(g, sim, 480, 612, { up: 0.7, range: sim.sys.range ?? 20, map: true });
    g.fillStyle = 'rgba(4,8,10,.78)';
    g.fillRect(0, 0, 480, 36);
    T(g, `HDG ${pad(wrap(f.heading / DEG))}`, 12, 19, W, 20, 'left');
    T(g, `GS ${Math.round(f.gs / KT)}`, 240, 19, W, 20);
    T(g, `RNG ${sim.sys.range ?? 20}`, 468, 19, C, 20, 'right');
    g.fillStyle = 'rgba(4,8,10,.78)';
    g.fillRect(0, 574, 480, 32);
    T(
      g,
      s
        ? `${s.name}  ${(s.d / NM).toFixed(1)} NM  ${pad(wrap(s.h / DEG))}°  ${f.gs > 15 ? `${Math.floor(s.d / f.gs / 60)}:${pad((s.d / f.gs) % 60, 2)}` : ''}`
        : 'NO WAYPOINT',
      12,
      591,
      M,
      19,
      'left',
    );
  },
  EICAS(g: CanvasRenderingContext2D, sim: Sim) {
    const f = sim.f,
      q = figures(f),
      t = (s: string, x: number) => T(g, s, x, 30, C, 19, 'center', 700);
    t('TRQ %', 57);
    bar(g, 34, 76, 190, q.trq[0], 120, 100, 110, '1');
    bar(g, 80, 76, 190, q.trq[1], 120, 100, 110, '2');
    t('% RPM', 188);
    q.np.forEach((v: number, i: number) => bar(g, i ? 234 : 142, 76, 190, v, 120, 101, 105, `${i + 1}`));
    bar(g, 188, 76, 190, q.nr, 120, 101, 110, 'R');
    t('TGT °C', 320);
    q.tgt.forEach((v: number, i: number) => bar(g, i ? 344 : 296, 76, 190, v, 1000, 810, 878, `${i + 1}`));
    t('NG %', 432);
    q.ng.forEach((v: number, i: number) => bar(g, i ? 454 : 408, 76, 190, v, 110, 99, 102, `${i + 1}`));
    g.strokeStyle = D;
    g.lineWidth = 2;
    L(g, 0, 306, 480, 306);
    L(g, 240, 306, 240, 470);
    const row = (x: number, y: number, l: string, v: number | string, c = G) => {
      T(g, l, x, y, W, 18, 'left');
      T(g, v, x + 208, y, c, 20, 'right', 700);
    };
    row(14, 332, 'FUEL 1  LB', Math.round(q.fuel / 10) * 10, f.fuel < 130 ? Y : G);
    row(14, 360, 'FUEL 2  LB', Math.round(q.fuel / 10) * 10, f.fuel < 130 ? Y : G);
    row(14, 388, 'TOTAL', Math.round((q.fuel * 2) / 10) * 10);
    const ff = f.engines.reduce((a: number, e) => a + (e.flow || 0), 0);
    row(14, 416, 'FLOW  PPH', Math.round((ff * 7936) / 10) * 10);
    row(14, 444, 'ENDURANCE', ff > 0.01 ? `${Math.floor(f.fuel / ff / 3600)}+${pad((f.fuel / ff / 60) % 60, 2)}` : '--');
    row(254, 332, 'ENG OIL P', q.oil.map(Math.round).join(' '));
    row(254, 360, 'ENG OIL °C', q.oilT.map(Math.round).join(' '));
    row(254, 388, 'XMSN P', Math.round(q.xP), q.xP < 30 ? Y : G);
    row(254, 416, 'XMSN °C', Math.round(q.xT));
    row(254, 444, 'STAB', `${Math.round(clamp(38 - (f.ias / KT - 30) * 0.65, 0, 38))}° DN`);
    L(g, 0, 470, 480, 470);
    alerts(g, sim, 14, 494, 4);
  },
  SYS(g, sim) {
    const f = sim.f,
      s = sim.sys,
      q = figures(f),
      row = (y: number, l, v: number, c) => {
        T(g, l, 20, y, W, 20, 'left');
        T(g, v, 460, y, c, 20, 'right', 700);
      },
      on = (v: boolean, a = 'ON', b = 'OFF') => [v ? a : b, v ? G : D];
    T(g, 'SYSTEMS', 240, 26, C, 22, 'center', 700);
    [
      ['BATT', ...on(s.bat)],
      ['GEN 1', ...on(s.gen[0] && f.nr > 0.85 && !s.fail.elec)],
      ['GEN 2', ...on(s.gen[1] && f.nr > 0.85 && !s.fail.elec)],
      ['APU', s.apu > 0.95 ? 'ON' : s.apuStart ? `${Math.round(s.apu * 100)}%` : 'OFF', s.apu > 0.95 ? G : s.apuStart ? Y : D],
      ['HYD 1', ...(s.fail.hyd ? ['LOW', R] : [Math.round(clamp(f.nr * 1.2, 0, 1) * 3050), f.nr > 0.6 ? G : Y])],
      ['HYD 2', Math.round(clamp(f.nr * 1.2, 0, 1) * 3050), f.nr > 0.6 ? G : Y],
      ['HYD BOOST', ...on(!s.fail.hyd && f.nr > 0.6)],
      ['FUEL BOOST 1 2', ...on(s.pumps[0])],
      ['STABILATOR', s.stab ? 'AUTO' : 'MAN', s.stab ? G : Y],
      ['PITOT HEAT', ...on(s.probe)],
      ['ENG ANTI-ICE', ...on(s.engIce.some(Boolean))],
    ].forEach((r, i) => row(64 + i * 33, ...(r as [any, any, any])));
    g.strokeStyle = D;
    L(g, 0, 440, 480, 440);
    alerts(g, sim, 14, 466, 5);
    void q;
  },
};
/** One display: k counts from the co-pilot's side. */
export const mfd = (k: number) => (g: CanvasRenderingContext2D, sim: Sim, w: number) => {
  const z = w / 480,
    p = pages(sim)[k];
  g.save();
  g.scale(z, z);
  g.fillStyle = '#04070a';
  g.fillRect(0, 0, 480, 640);
  DRAW[p]?.(g, sim);
  PAGES.forEach((t, i) => {
    const x = 72 + i * 112,
      on = t === p;
    g.fillStyle = on ? W : 'rgba(3,6,7,.85)';
    g.fillRect(x - 42, 612, 84, 26);
    T(g, t, x, 626, on ? '#000' : W, 19, 'center', 700);
  });
  g.restore();
};
/** One page for the corner of an outside view. */
export const corner = (p: string, g: CanvasRenderingContext2D, sim: Sim) => {
  g.fillStyle = '#04070a';
  g.fillRect(0, 0, 512, 512);
  g.save();
  g.translate(44, -8);
  g.scale(0.885, 0.885);
  g.beginPath();
  g.rect(0, 0, 480, 600);
  g.clip();
  DRAW[p](g, sim);
  g.restore();
};
/** Keys below the glass choose the page, keys on the side the range. */
export const press = (sim: Sim, k: number, i: number) => {
  const s = sim.sys,
    R_ = [5, 10, 20, 40, 80, 160];
  if (i < 4) {
    pages(sim)[k] = PAGES[i];
    return;
  }
  s.range = R_[clamp(R_.indexOf(s.range) + (i === 4 ? 1 : -1), 0, 5)];
};
export const keyName = (i: number) =>
  i < 4 ? `螢幕頁面 ${PAGES[i]}：把這個螢幕換成${NAME[PAGES[i]]}` : i === 4 ? '地圖範圍放大：看得更遠' : '地圖範圍縮小：看得更近';
/** Standby instrument between the displays. */
export function esis(g: CanvasRenderingContext2D, sim: Sim, w: number) {
  g.save();
  g.scale(w / 300, w / 300);
  attitude(g, sim, 300, 260);
  g.fillStyle = '#04070a';
  g.fillRect(0, 260, 300, 40);
  T(g, pad(wrap(sim.f.heading / DEG)), 150, 281, W, 24, 'center', 700);
  T(g, sim.sys.std ? 'STD' : sim.sys.baro, 292, 281, C, 18, 'right');
  g.restore();
  void angle;
}
/** Flight management page on the lower console. */
export const cdu = (k: number) => (g: CanvasRenderingContext2D, sim: Sim, w: number, h: number) => {
  const f = sim.f,
    s = steer(sim),
    P = sim.plan,
    z = w / 300;
  g.save();
  g.scale(z, z);
  g.fillStyle = '#020503';
  g.fillRect(0, 0, 300, h / z);
  const l = (t: string, y: number, c = G, x = 10, a = 'left', n = 17) => T(g, t, x, y, c, n, a, 700);
  if (k) {
    l('COMM', 18, W, 150, 'center');
    l('VHF 1', 50);
    l(sim.atc?.freq ?? '118.100', 50, C, 290, 'right', 21);
    l('STANDBY', 80);
    l(sim.atc?.standby ?? '121.500', 80, G, 290, 'right', 21);
    l('IFF M3', 112);
    l(sim.squawk ?? '2000', 112, C, 290, 'right', 21);
    l('ILS', 144);
    l(sim.ap.ils ? `${sim.ap.ils.name} ${sim.ap.ils.freq ?? ''}` : 'OFF', 144, C, 290, 'right', 21);
    l('UTC', 176);
    const m = sim.minuteOfDay - 480 + 1440;
    l(`${pad(((m / 60) | 0) % 24, 2)}:${pad((m % 60) | 0, 2)}`, 176, W, 290, 'right', 19);
  } else {
    l('FLIGHT PLAN', 18, W, 150, 'center');
    (P?.points ?? []).slice(Math.max(0, (P?.i ?? 0) - 0), (P?.i ?? 0) + 4).forEach((q, i: number) => {
      l((q as any).code ?? q.name, 50 + i * 30, i ? G : M);
      l(`${(Math.hypot(q.x - f.p[0], q.z - f.p[2]) / NM).toFixed(1)}`, 50 + i * 30, i ? G : M, 290, 'right');
    });
    if (!P) l('NO ROUTE', 60, Y);
    l(s ? `NEXT ${pad(wrap(s.h / DEG))}° ${(s.d / NM).toFixed(1)}NM` : 'NO WAYPOINT', 182, C);
  }
  g.restore();
};
