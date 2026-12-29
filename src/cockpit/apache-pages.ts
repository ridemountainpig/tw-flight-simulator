// What the AH-64E's displays show: flight page, map, engine page and systems page, and the amber up-front display.
import { DEG, KT, FT, NM, clamp, wrap, windFrom } from '../core/core';
import { attitude, plan, steer, T, L, pad } from './viper-pages';
import { figures } from './hawk-pages';
import type { Sim } from '../main';
const G = '#4dff74',
  W = '#f2f5f2',
  C = '#46dcff',
  Y = '#ffd83a',
  R = '#ff4a3c',
  M = '#ff7af0',
  D = '#3f5247',
  PAGES = ['FLT', 'TSD', 'ENG', 'SYS'],
  NAME = { FLT: '飛行', TSD: '地圖', ENG: '發動機', SYS: '系統' };
export const pages = (sim: Sim) => (sim.sys.mpd ??= ['ENG', sim.f.type.twin ? 'TSD' : 'FLT']);
/** Upright tape as on the engine page: a frame with a filled column and the figure above. */
function tape(g, x: number, y: number, h: number, v: number, hi: number, amber: number, red: number, fmt = Math.round) {
  const at = (q: number) => y + h - clamp(q / hi, 0, 1) * h,
    c = v > red ? R : v > amber ? Y : G;
  g.strokeStyle = D;
  g.lineWidth = 2;
  g.strokeRect(x - 11, y, 22, h);
  g.fillStyle = c;
  g.fillRect(x - 9, at(v), 18, y + h - at(v));
  g.strokeStyle = R;
  g.lineWidth = 4;
  L(g, x - 15, at(red), x + 15, at(red));
  g.strokeStyle = Y;
  g.lineWidth = 3;
  L(g, x - 13, at(amber), x + 13, at(amber));
  T(g, fmt(v), x, y - 15, c, 20, 'center', 700);
}
const box = (g, x: number, y: number, w: number, h: number, t: string) => {
  g.strokeStyle = G;
  g.lineWidth = 2;
  g.strokeRect(x, y, w, h);
  g.font = '700 17px "B612 Mono", monospace';
  const q = g.measureText(t).width + 12;
  g.fillStyle = '#020604';
  g.fillRect(x + w / 2 - q / 2, y - 9, q, 18);
  T(g, t, x + w / 2, y, G, 17, 'center', 700);
};
const DRAW = {
  FLT(g: CanvasRenderingContext2D, sim: Sim) {
    const f = sim.f,
      q = figures(f),
      ap = sim.ap,
      s = steer(sim);
    attitude(g, sim, 480, 440); // speed, height and heading come with the horizon
    T(g, `${Math.round(Math.max(...q.trq))}%`, 40, 88, Math.max(...q.trq) > 100 ? R : G, 26, 'center', 700);
    T(g, 'TRQ', 40, 64, G, 15);
    if (f.agl < 435) T(g, String(Math.max(0, Math.round(f.agl / FT))), 436, 330, f.agl < 15 && !f.onGround ? Y : G, 28, 'center', 700);
    const v = clamp(((f.v[1] / FT) * 60) / 1000, -1, 1) * 80;
    g.strokeStyle = G;
    g.lineWidth = 2;
    for (const k of [-1, -0.5, 0, 0.5, 1]) L(g, 468, 220 - k * 80, 478, 220 - k * 80);
    g.fillStyle = G;
    g.beginPath();
    g.moveTo(466, 220 - v);
    g.lineTo(454, 213 - v);
    g.lineTo(454, 227 - v);
    g.fill();
    if (f.gs < 25 && !f.onGround) {
      const a = f.v[0] * Math.sin(f.heading) - f.v[2] * Math.cos(f.heading),
        b = f.v[0] * Math.cos(f.heading) + f.v[2] * Math.sin(f.heading),
        k = 110 / (f.gs < 3.2 ? 3.1 : 30);
      g.strokeStyle = W;
      g.lineWidth = 4;
      L(g, 240, 220, 240 + clamp(b * k, -150, 150), 220 - clamp(a * k, -120, 120));
    }
    g.fillStyle = '#020604';
    g.fillRect(0, 402, 480, 46);
    if (s) {
      T(g, `${s.name}  ${pad(wrap(s.h / DEG))}°  ${(s.d / NM).toFixed(1)} NM`, 12, 416, M, 18, 'left');
    }
    T(g, `GS ${Math.round(f.gs / KT)}`, 468, 416, W, 18, 'right');
    T(
      g,
      sim.hovering ? 'ATT  ALT  HOVER' : ap.on ? `${ap.lat}  ${ap.vert}  ${Math.round(ap.sel.spd / KT)} KT` : f.easy ? 'ATT  SAS' : 'SAS',
      12,
      438,
      ap.on || sim.hovering ? C : G,
      17,
      'left',
    );
    if (f.nr < 0.95 && !f.onGround) T(g, 'LOW ROTOR', 240, 372, R, 26, 'center', 700);
  },
  TSD(g: CanvasRenderingContext2D, sim: Sim) {
    const f = sim.f,
      s = steer(sim),
      w = f.windNow ?? [0, 0, 0];
    g.save();
    g.translate(0, 32);
    g.beginPath();
    g.rect(0, 0, 480, 416);
    g.clip();
    plan(g, sim, 480, 416, { up: 0.68, range: sim.sys.range ?? 20, map: true });
    g.restore();
    g.strokeStyle = G;
    g.lineWidth = 3;
    g.strokeRect(24, 36, 432, 380);
    g.fillStyle = 'rgba(2,6,4,.82)';
    g.fillRect(28, 356, 176, 56);
    g.fillRect(300, 356, 152, 56);
    T(g, s ? String(s.name) : 'NO WPT', 36, 372, M, 18, 'left');
    T(
      g,
      s ? `${(s.d / NM).toFixed(1)}NM ${f.gs > 12 ? `${Math.floor(s.d / f.gs / 60)}:${pad((s.d / f.gs) % 60, 2)}` : ''}` : '',
      36,
      397,
      M,
      18,
      'left',
    );
    T(g, `GS ${Math.round(f.gs / KT)}`, 444, 372, G, 18, 'right');
    T(g, `W ${pad(windFrom(w))}/${Math.round(Math.hypot(w[0], w[2]) / KT)}`, 444, 397, C, 18, 'right');
    T(g, `RNG ${sim.sys.range ?? 20}`, 40, 54, C, 18, 'left');
  },
  ENG(g, sim) {
    const f = sim.f,
      q = figures(f),
      s = sim.sys,
      y = 88,
      h = 178,
      t = (n: string, x: number) => T(g, n, x, 48, G, 17, 'center', 700);
    t('TORQUE %', 70);
    tape(g, 44, y, h, q.trq[0], 130, 100, 115);
    tape(g, 96, y, h, q.trq[1], 130, 100, 115);
    t('TGT °C', 196);
    tape(g, 170, y, h, q.tgt[0], 1000, 810, 867);
    tape(g, 222, y, h, q.tgt[1], 1000, 810, 867);
    t('NP  NR  NP %', 350);
    tape(g, 300, y, h, q.np[0], 130, 106, 115);
    tape(g, 350, y, h, q.nr, 130, 106, 111);
    tape(g, 400, y, h, q.np[1], 130, 106, 115);
    [
      [44, '1'],
      [96, '2'],
      [170, '1'],
      [222, '2'],
      [300, '1'],
      [350, 'R'],
      [400, '2'],
    ].forEach(([x, n]: any) => T(g, n, x, y + h + 14, W, 16));
    T(g, 'NG %', 452, 292, G, 16);
    T(g, q.ng[0].toFixed(1), 438, 312, W, 16);
    T(g, q.ng[1].toFixed(1), 438, 332, W, 16);
    box(g, 14, 312, 126, 86, 'ENGINE OIL');
    T(g, 'PSI', 32, 338, G, 15, 'left');
    T(g, q.oil.map(Math.round).join('  '), 130, 338, W, 17, 'right');
    T(g, '°C', 32, 372, G, 15, 'left');
    T(g, q.oilT.map(Math.round).join('  '), 130, 372, W, 17, 'right');
    const p = Math.round((clamp(f.nr * 1.2, 0, 1) * 3000) / 10) * 10;
    box(g, 154, 312, 118, 86, 'HYD PSI');
    [
      ['PRI', (s.fail as any).hyd ? 40 : p, (s.fail as any).hyd ? R : W],
      ['UTIL', p, W],
      ['ACC', 2980, W],
    ].forEach(([n, v, c]: any, i) => {
      T(g, n, 164, 334 + i * 24, G, 15, 'left');
      T(g, v, 264, 334 + i * 24, c, 16, 'right');
    });
    box(g, 286, 312, 116, 86, 'FUEL LB');
    [
      ['FWD', q.fuel * 0.42 * 2],
      ['AFT', q.fuel * 0.58 * 2],
      ['TOT', q.fuel * 2],
    ].forEach(([n, v]: any, i) => {
      T(g, n, 296, 334 + i * 24, G, 15, 'left');
      T(g, Math.round(v / 10) * 10, 394, 334 + i * 24, f.fuel < 130 ? Y : W, 16, 'right');
    });
    sim.sys.alerts.slice(0, 2).forEach((a, i) => T(g, a[1], 14, 416 + i * 20, a[0] > 2 ? R : a[0] > 1 ? Y : W, 17, 'left', 700));
  },
  SYS(g, sim) {
    const f = sim.f,
      s = sim.sys,
      on = (v: boolean, a = 'ON', b = 'OFF') => [v ? a : b, v ? G : D];
    box(g, 14, 52, 452, 226, 'SYSTEMS');
    [
      ['BATTERY', ...on(s.bat)],
      ['GEN 1', ...on(s.gen[0] && f.nr > 0.85 && !s.fail.elec)],
      ['GEN 2', ...on(s.gen[1] && f.nr > 0.85 && !s.fail.elec)],
      ['APU', s.apu > 0.95 ? 'ON' : s.apuStart ? `${Math.round(s.apu * 100)}%` : 'OFF', s.apu > 0.95 ? G : s.apuStart ? Y : D],
      ['FUEL BOOST', ...on(s.pumps[0])],
      ['STABILATOR', s.stab ? 'AUTO' : 'MAN', s.stab ? G : Y],
      ['PITOT', ...on(s.probe)],
      ['ANTI-ICE', ...on(s.engIce.some(Boolean))],
    ].forEach((r: any, i) => {
      T(g, r[0], 30, 80 + i * 26, W, 18, 'left');
      T(g, r[1], 450, 80 + i * 26, r[2], 18, 'right', 700);
    });
    box(g, 14, 304, 452, 134, 'WARNING / CAUTION');
    const A = s.alerts;
    if (!A.length) T(g, 'NONE', 30, 330, G, 18, 'left');
    A.slice(0, 4).forEach((a, i) => T(g, a[1], 30, 330 + i * 26, a[0] > 2 ? R : a[0] > 1 ? Y : W, 18, 'left', 700));
  },
};
/** One display, 0 left and 1 right, with the page names under the top row of keys. */
export const mpd = (k: number) => (g: CanvasRenderingContext2D, sim: Sim, w: number) => {
  const z = w / 480,
    p = pages(sim)[k];
  g.save();
  g.scale(z, z);
  g.fillStyle = '#020604';
  g.fillRect(0, 0, 480, 480);
  g.save();
  g.translate(0, p === 'FLT' ? 26 : 4);
  DRAW[p]?.(g, sim);
  g.restore();
  g.fillStyle = '#020604';
  g.fillRect(0, 0, 480, 26);
  PAGES.forEach((t, i) => {
    const x = 78 + i * 108,
      on = t === p;
    if (on) {
      g.strokeStyle = G;
      g.lineWidth = 2;
      g.strokeRect(x - 28, 2, 56, 22);
    }
    T(g, t, x, 14, G, 18, 'center', 700);
  });
  g.restore();
};
export const press = (sim: Sim, k: number, i: number) => {
  const s = sim.sys,
    S = [5, 10, 20, 40, 80, 160];
  if (i < 4) {
    pages(sim)[k] = PAGES[i];
    return;
  }
  s.range = S[clamp(S.indexOf(s.range) + (i === 4 ? 1 : -1), 0, 5)];
};
export const keyName = (i: number) =>
  i < 4 ? `螢幕頁面 ${PAGES[i]}：把這個螢幕換成${NAME[PAGES[i]]}` : i === 4 ? '地圖範圍放大：看得更遠' : '地圖範圍縮小：看得更近';
/** Up-front display: warnings on the left, radios and fuel on the right, in amber. */
export function upfront(g: CanvasRenderingContext2D, sim: Sim, w: number, h: number) {
  const c = '#ffb52e',
    z = w / 560,
    H = h / z,
    A: any[] = sim.sys.alerts,
    m = sim.minuteOfDay;
  g.save();
  g.scale(z, z);
  g.fillStyle = '#0b0700';
  g.fillRect(0, 0, 560, H);
  const t = (s: string | number, x: number, i: number, a = 'left') => T(g, s, x, 20 + i * 27, c, 21, a, 700);
  if (A.length) A.slice(0, 5).forEach((a, i) => t(String(a[1]).slice(0, 18), 12, i));
  else t('NO MESSAGES', 12, 0);
  g.strokeStyle = c;
  g.lineWidth = 2;
  L(g, 262, 6, 262, H - 6);
  t('VHF', 276, 0);
  t(sim.atc?.freq ?? '118.100', 440, 0, 'right');
  t('STBY', 276, 1);
  t(sim.atc?.standby ?? '121.500', 440, 1, 'right');
  t('XP', 276, 2);
  t(sim.squawk ?? '2000', 440, 2, 'right');
  t('FUEL', 276, 3);
  t(Math.round((sim.f.fuel * 2.2046) / 10) * 10, 440, 3, 'right');
  t(`${pad(((m / 60) | 0) % 24, 2)}:${pad((m % 60) | 0, 2)}`, 550, 0, 'right');
  g.restore();
}
