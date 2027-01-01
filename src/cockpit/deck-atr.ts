// Flight deck of the ATR 72-600: five upright displays in a row, the guidance panel above them, two management units and
// four levers on the pedestal (power on the left, condition on the right), and an overhead laid out by system.
// Cockpit frame: x left, y up, z forward, metres, origin on the centreline at the pilot's eye height.
import { DEG, KT, FT, clamp, wrap, Shape } from '../core/core';
import * as I from './instruments';
import { round } from './cabin';
import {
  STYLE,
  CYAN,
  GREEN,
  WHITE,
  AMBER,
  RED,
  tone,
  on,
  over,
  wires,
  glareshield,
  pilot,
  range,
  warn,
  caution,
  lamp1,
  gearLever,
  mcdu,
  body,
  housing,
  chrono,
  small,
} from './deck';
import type { Sim } from '../main';
import type { Cockpit } from './cockpit';

const C = I.C,
  MONO = '"B612 Mono", ui-monospace, Menlo, monospace',
  W0 = () => ['', '', ''],
  DARK = '#15181a',
  PALE = '#c9ccc6';
export const text = (
  g,
  t: string | number | string | number,
  x: number,
  y: number | string | number,
  c: string,
  n = 18,
  a = 'center',
  w = 600,
) => {
  g.font = `${w} ${n}px ${MONO}`;
  g.textAlign = a;
  g.textBaseline = 'middle';
  g.fillStyle = c;
  g.fillText(t, x, y);
};
const line = (g, c: string, w: number, ...p) => {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
};

/** Round engine scale with a needle, red line, and the number in its box. */
export function dial(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  v: number,
  {
    max,
    red,
    amber,
    bug,
    fmt = (q: number) => q.toFixed(1),
    unit = '',
    dead = false,
    ticks = 6,
  }: { max: number; red: number; amber?: number; bug?: number; fmt?: (q: number) => string; unit?: string; dead?: boolean; ticks?: number },
) {
  const A = (q: number) => (-215 + clamp(q / max, 0, 1) * 250) * DEG,
    arc = (a: number, b: number, c: string, w: number) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.arc(x, y, r, A(a), A(b));
      g.stroke();
    };
  arc(0, amber ?? red, C.white, 3);
  if (amber) arc(amber, red, C.amber, 5);
  arc(red, max, C.red, 6);
  for (let i = 0; i <= ticks; i++) {
    const q = (red * i) / ticks,
      a = A(q);
    line(g, C.white, 2, x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9));
  }
  if (bug !== undefined) {
    const a = A(bug);
    g.save();
    g.translate(x + Math.cos(a) * (r + 3), y + Math.sin(a) * (r + 3));
    g.rotate(a);
    g.fillStyle = C.cyan;
    g.beginPath();
    g.moveTo(-3, 0);
    g.lineTo(11, -7);
    g.lineTo(11, 7);
    g.fill();
    g.restore();
  }
  const c = dead ? C.amber : v > red ? C.red : amber && v > amber ? C.amber : C.green;
  if (!dead) {
    const a = A(v);
    line(g, c, 5, x + Math.cos(a) * r * 0.18, y + Math.sin(a) * r * 0.18, x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4));
  }
  g.strokeStyle = '#6f7a82';
  g.lineWidth = 1.5;
  g.strokeRect(x - 4, y + r * 0.24, r + 6, 27);
  text(g, dead ? 'XX' : fmt(v), x + r - 3, y + r * 0.24 + 15, c, 22, 'right', 700);
  void unit;
}
/** Engine and warning display. 512 wide; a square one leaves the lower part out. */
export function ewd(g, sim, w = 512, h = 683) {
  const { f, sys } = sim,
    T = f.type,
    E = f.engines;
  g.fillStyle = C.back;
  g.fillRect(0, 0, w, h);
  const lim = { TO: 90, MCT: 90.9, CLB: 97.2, CRZ: 94.5 }[sys.pwr];
  g.strokeStyle = C.grey;
  g.lineWidth = 1.5;
  g.strokeRect(206, 12, 100, 34);
  text(g, sys.pwr, 256, 30, C.cyan, 24, 'center', 700);
  text(g, `${lim.toFixed(1)}%`, 256, 62, C.cyan, 17);
  for (const [i, e] of E.entries()) {
    const x = i ? 424 : 88;
    dial(g, x, 84, 66, (e.torque ?? 0) * 100, { max: 120, red: 106, amber: 100, bug: lim, ticks: 5 });
    dial(g, x, 216, 50, (e.np ?? 0) * 100, { max: 120, red: 101.5, ticks: 5 } as any);
    dial(g, x, 330, 50, e.egt, { max: 950, red: 800, amber: 765, fmt: (q) => q.toFixed(0), ticks: 4 } as any);
    if (e.held && e.run) text(g, 'PROP BRK', x, 268, C.green, 15);
    else if (e.run && !sys.fly[i]) text(g, 'FTR', x, 268, C.cyan, 16);
    if (e.fire) text(g, 'FIRE', x, 160, C.red, 20, 'center', 700);
    text(g, (e.n1 * 100).toFixed(1), x + 6, 392, e.run || e.n1 > 0.05 ? C.green : C.white, 21, 'center', 700);
    text(g, Math.round(e.flow * 3600), x + 6, 420, C.green, 19);
  }
  for (const [t, u, y] of [
    ['TQ', '%', 102],
    ['NP', '%', 220],
    ['ITT', '°C', 332],
    ['NH', '%', 392],
    ['FF', 'KG/H', 420],
  ]) {
    text(g, t, 256, (y as any) - ((y as any) > 380 ? 0 : 8), C.white, 19, (y as any) > 380 ? 'right' : 'center');
    if ((y as any) > 380) text(g, u, 264, y, C.cyan, 14, 'left');
    else text(g, u, 256, (y as any) + 13, C.cyan, 14);
  }
  line(g, C.grey, 1.5, 8, 440, 504, 440);
  text(g, 'FUEL', 40, 458, C.white, 16);
  for (const i of [0, 1]) text(g, Math.round(f.fuel / 2), i ? 250 : 130, 458, f.fuel < T.fuelMax * 0.08 ? C.amber : C.green, 19);
  text(g, 'KG', 190, 458, C.cyan, 14);
  text(g, 'FLAPS', 344, 458, C.white, 16);
  text(g, T.flapName[f.controls.flaps], 436, 458, Math.abs(f.flap - f.controls.flaps) < 0.05 ? C.green : C.amber, 20, 'center', 700);
  text(g, '°', 462, 454, C.white, 16);
  if (h < 600) return;
  line(g, C.grey, 1.5, 8, 476, 504, 476);
  let y = 496;
  for (const [l, t, todo] of sys.alerts.slice(0, 4)) {
    const c = l === 3 ? C.red : C.amber;
    text(g, t.replace('ENG MASTER', 'CL'), 14, y, c, 20, 'left', 700);
    y += 23;
    for (const q of todo.slice(0, 3)) {
      if (y > 668) break;
      text(g, q.replace('THR LEVER', 'PL').replace('ENG MASTER', 'CL').replace('... OFF', '... FTR/SO'), 30, y, C.cyan, 16, 'left');
      y += 20;
    }
    if (y > 660) break;
  }
  if (!sys.alerts.length)
    memo(sim)
      .slice(0, 14)
      .forEach((m, i: number) => text(g, m, i % 2 ? 270 : 14, 498 + ((i / 2) | 0) * 24, C.green, 17, 'left'));
}
const memo = (sim: Sim) => {
  const s = sim.sys,
    f = sim.f,
    m = s.memos().filter((q) => !/APU|SPLRS|AUTO BRK/.test(q));
  if (s.hotel) m.unshift('HOTEL MODE');
  if (s.propBrake) m.push('PROP BRK ON');
  if (!f.onGround && s.fly.every(Boolean) && s.pwr === 'TO') m.push('ATPCS ARM');
  return m;
};
/** Attitude display: the standard picture above, radio, course and speed data below. */
const pfd = (g: CanvasRenderingContext2D, sim: Sim, w: number, h: number) => {
  g.save();
  g.scale(w / 512, w / 512);
  I.pfdAirbus(g, sim);
  g.translate(0, 512);
  g.fillStyle = C.back;
  g.fillRect(0, 0, 512, 171);
  line(g, C.grey, 1.5, 8, 2, 504, 2);
  const { f, ap, plan } = sim,
    hd = f.heading,
    cx = 230,
    cy = 118,
    r = 104;
  g.save();
  g.beginPath();
  g.rect(110, 6, 240, 165);
  g.clip();
  g.translate(cx, cy);
  g.rotate(-hd);
  for (let a = 0; a < 360; a += 10) {
    g.save();
    g.rotate(a * DEG);
    line(g, C.white, 2, 0, -r, 0, -r + (a % 30 ? 7 : 12));
    if (!(a % 30)) text(g, a ? a / 10 : 'N', 0, -r + 24, C.white, 16);
    g.restore();
  }
  const hand = (a: number, c: string, wd: number) => {
    g.save();
    g.rotate(a);
    line(g, c, wd, 0, -r + 36, 0, r);
    line(g, c, wd, -8, -r + 46, 0, -r + 36, 8, -r + 46);
    g.restore();
  };
  if (ap.ils) hand(ap.ils.h, C.magenta, 4);
  else if (plan?.next) hand(Math.atan2(plan.next.x - f.p[0], -(plan.next.z - f.p[2])), C.magenta, 4);
  g.save();
  g.rotate(ap.sel.hdg);
  g.fillStyle = C.cyan;
  g.fillRect(-9, -r - 4, 7, 9);
  g.fillRect(2, -r - 4, 7, 9);
  g.restore();
  g.restore();
  g.fillStyle = C.yellow;
  g.beginPath();
  g.moveTo(cx, cy - 10);
  g.lineTo(cx - 9, cy + 10);
  g.lineTo(cx + 9, cy + 10);
  g.fill();
  const L = (t: string, v: number | string, y: number, c = C.green) => {
      text(g, t, 12, y, C.white, 15, 'left');
      text(g, v, 104, y, c, 17, 'right');
    },
    R = (t: string, v: string, y: number, c = C.green) => {
      text(g, t, 366, y, C.white, 15, 'left');
      text(g, v, 504, y, c, 17, 'right');
    };
  L('GS', Math.round(f.gs / KT), 24);
  L('TAS', Math.round(f.tas / KT), 48);
  L('SAT', `${Math.round(f.temp - 273.15)}°`, 72);
  L('HDG', String(Math.round(wrap(hd / DEG))).padStart(3, '0'), 96, C.white);
  const n = plan?.next,
    d = n ? Math.hypot(n.x - f.p[0], n.z - f.p[2]) / 1852 : 0;
  R('SRC', ap.ils ? 'ILS1' : 'FMS1', 24, C.magenta);
  R('TO', n?.code ?? n?.name ?? '----', 48, C.magenta);
  R('DIST', n ? d.toFixed(1) : '--', 72, C.magenta);
  R('VHF1', sim.atc?.freq ?? '118.100', 96);
  R('XPDR', sim.squawk ?? '2000', 120);
  L('BARO', sim.sys.std ? 'STD' : sim.sys.baro, 120, C.cyan);
  g.restore();
  void h;
};
/** Map above, one system page below. */
const mfd = (g: CanvasRenderingContext2D, sim: Sim, w: number) => {
  g.save();
  g.scale(w / 512, w / 512);
  I.navigation(g, sim);
  g.translate(0, 512);
  page(g, sim);
  g.restore();
};
/** The system page at the foot of the ATR engine display. */
function page(g, sim) {
  const s = sim.sys,
    f = sim.f,
    E = f.engines;
  g.fillStyle = C.back;
  g.fillRect(0, 0, 512, 171);
  line(g, C.grey, 1.5, 8, 2, 504, 2);
  const p = s.atrPage ?? 'ENG',
    T = (t: string | string | number | number, x: number, y: number | string | number, c = C.white, n = 16, a = 'center') =>
      text(g, t, x, y, c, n, a),
    ok = (v: boolean, t: number | string, x: number, y: number) => T(t, x, y, v ? C.green : C.amber, 18),
    box = (x: number, y: number, t: string, v: boolean) => {
      g.strokeStyle = v ? C.green : C.amber;
      g.lineWidth = 2;
      g.strokeRect(x - 46, y - 13, 92, 26);
      T(t, x, y + 1, v ? C.green : C.amber, 15);
    };
  ['ENG', 'ELEC', 'HYD', 'FUEL', 'AIR'].forEach((t, i) => {
    if (t === p) {
      g.fillStyle = '#26323a';
      g.fillRect(8 + i * 100, 148, 96, 21);
    }
    T(t, 56 + i * 100, 159, t === p ? C.cyan : C.grey, 15);
  });
  if (p === 'ENG') {
    for (const [i, x] of [
      [0, 120],
      [1, 392],
    ]) {
      const e = E[i],
        o = e.run ? 55 + e.n1 * 5 : e.n1 * 40;
      ok(o > 40, Math.round(o), x, 34);
      ok(true, `${Math.round(30 + (e.run ? 45 : 0) * Math.min(1, s.minutes / 3 + 0.4))}`, x, 62);
      ok(s.pumps[i], `${s.pumps[i] || e.run ? 42 : 0}`, x, 90);
      T(e.feather ? 'FTR' : 'GOVERN', x, 118, e.feather ? C.cyan : C.green, 17);
    }
    [
      ['OIL PSI', 34],
      ['OIL °C', 62],
      ['FUEL PSI', 90],
      ['PROP', 118],
    ].forEach(([t, y]) => T(t, 256, y));
  } else if (p === 'ELEC') {
    box(110, 40, 'DC GEN 1', s.gen[0] && E[0].run);
    box(402, 40, 'DC GEN 2', s.gen[1] && E[1].run);
    box(256, 40, 'BAT', s.bat);
    const wild = (i: number) => s.gen[i] && (E[i].np ?? 0) > 0.66 && !s.fail.elec;
    box(110, 84, 'ACW 1', wild(0));
    box(402, 84, 'ACW 2', wild(1));
    box(256, 84, 'EXT PWR', s.ext);
    T(`${s.dc ? (E.some((e) => e.run) || s.ext ? '28.0' : '25.6') : '0.0'} V`, 256, 122, C.green, 19);
    line(g, C.green, 2, 156, 40, 210, 40);
    line(g, C.green, 2, 302, 40, 356, 40);
  } else if (p === 'HYD') {
    const P = f.powered && !s.fail.hyd;
    box(110, 36, 'BLUE', s.hyd[1] && s.dc);
    box(402, 36, 'GREEN', s.hyd[0] && P);
    T(s.hyd[1] && s.dc ? 3000 : 0, 110, 72, s.hyd[1] ? C.green : C.amber, 20);
    T(s.hyd[0] && P ? 3000 : 0, 402, 72, P ? C.green : C.amber, 20);
    T('PSI', 256, 72, C.cyan);
    T('NW STRG · FLAPS · PROP BRK', 150, 108, C.white, 13);
    T('GEAR · BRAKES', 402, 108, C.white, 13);
    T('AUX', 256, 36, C.white);
  } else if (p === 'FUEL') {
    for (const [i, x] of [
      [0, 120],
      [1, 392],
    ]) {
      g.strokeStyle = C.white;
      g.lineWidth = 2;
      g.strokeRect(x - 66, 18, 132, 44);
      T(`${Math.round(f.fuel / 2)}`, x, 41, C.green, 24);
      box(x, 92, `PUMP ${i + 1}`, s.pumps[i]);
    }
    T('KG', 256, 41, C.cyan);
    T('X FEED', 256, 82);
    line(g, s.xfeed ? C.green : C.grey, 3, 186, 104, 326, 104);
    T(`FU ${Math.round(Math.max(0, (s.fuelAt ??= f.fuel) - f.fuel))} KG`, 256, 130, C.green);
  } else {
    box(110, 36, 'BLEED 1', s.bleed[0] && E[0].run);
    box(402, 36, 'BLEED 2', s.bleed[1] && E[1].run);
    box(110, 84, 'PACK 1', s.packs[0]);
    box(402, 84, 'PACK 2', s.packs[1]);
    T('CAB ALT', 256, 28);
    T(`${Math.round(s.cabinAlt / FT / 50) * 50} FT`, 256, 50, C.green, 18);
    T('DIFF', 256, 80);
    T(`${(s.pressure * 0.72).toFixed(1)} PSI`, 256, 102, C.green, 18);
  }
}
/** Corner instrument beside an outside view. */
export const corner = (g: CanvasRenderingContext2D, sim: Sim, main?: boolean) => {
  if (main) return pfd(g, sim, 512, 683);
  g.fillStyle = C.back;
  g.fillRect(0, 0, 512, 683);
  g.save();
  g.translate(0, 0);
  ewd(g, sim, 512, 683);
  g.restore();
};

/** Lays out the ATR 72-600 flight deck. */
export function atr(pit, X) {
  const st = STYLE.ATR72,
    sim = pit.sim,
    s = sim.sys,
    B = pit.body,
    t = 14,
    Y0 = -0.462,
    W = 1660,
    H = 262,
    zAt = (y: number) => 0.92 + (y + 0.51) * Math.tan(t * DEG) - 0.012,
    P = pit.panel(W, H, { x: 0, y: Y0 - 0.004, z: zAt(Y0 - 0.004), t }, { bg: st.main, base: '#101315', ppm: 2.6, name: '主儀表板' }),
    at = (x: number) => W / 2 - x;
  pit.eyeline = Y0;
  P.unit(
    [
      [70, 2],
      [476, 2],
      [476, 260],
      [2, 260],
      [2, 70],
    ],
    { cams: [24, 240], z: 0.003 },
  )
    .unit([478, 2, 730, 260], { cams: [24, 240], z: 0.003 })
    .unit([732, 2, 928, 260], { cams: [24, 240], z: 0.003 })
    .unit([930, 2, 1182, 260], { cams: [24, 240], z: 0.003 })
    .unit(
      [
        [1184, 2],
        [1590, 2],
        [1658, 70],
        [1658, 260],
        [1184, 260],
      ],
      { cams: [24, 240], z: 0.003 },
    );
  // Five displays of the same size, upright
  const w = 0.15,
    h = 0.2,
    scr = (x: number, draw, rate: number) => {
      const c = on(P, x, 122);
      pit.screen(c.x, c.y, c.z - 0.004, t, w, h, 512, draw, { rate, bezel: '#24282b' });
    };
  scr(at(538), pfd, 1);
  scr(at(318), mfd, 3);
  scr(
    at(0),
    (g, m, a, b) => {
      g.save();
      g.scale(a / 512, a / 512);
      ewd(g, m, 512, (512 * b) / a);
      g.restore();
    },
    3,
  );
  scr(at(-318), mfd, 7);
  scr(at(-538), pfd, 3);
  // Standby instrument and clock left of the engine display; landing gear on the right
  {
    const c = on(P, at(156), 70);
    pit.screen(c.x, c.y, c.z - 0.007, t, 0.076, 0.076, 320, (g, m) => I.standby(g, m), { rate: 4, bezel: '#1c2022' });
    P.text(at(156), 122, 'IESI', 2.6).knob(at(126), 128, 4.8, '', {
      c: PALE,
      turn: (d) => sim.do('baro', -d),
      at: () => s.baro * 0.2,
      tip: '備用儀表氣壓撥定',
    });
    const k = on(P, at(156), 186);
    pit.screen(k.x, k.y, k.z - 0.008, t, 0.05, 0.056, 224, chrono, { rate: 15, bezel: '#1c2022' });
    P.text(at(156), 232, 'CLOCK', 2.6).key(at(156), 244, '', W0, () => sim.do('chrono'), { round: true, w: 8, h: 8, tip: '計時' });
  }
  const lamp = () => {
      const q = sim.f.gear;
      return !s.dc ? ['', ''] : q > 0.95 ? ['▼', GREEN] : q < 0.05 ? ['', ''] : ['UNLK', RED];
    },
    gx = at(-168);
  P.text(gx, 14, 'LDG GEAR', 3.6);
  P.key(gx, 32, '', lamp, null, { w: 19, h: 16 })
    .key(gx - 22, 52, '', lamp, null, { w: 19, h: 16 })
    .key(gx + 22, 52, '', lamp, null, { w: 19, h: 16 });
  P.text(gx + 22, 82, 'UP', 4).text(gx + 24, 154, 'DOWN', 4);
  {
    const b = over(pit, P, gx, 118);
    round(b.look('#060707', 0), 0.016, 0.092, 0.003, 0, -0.046, 0.0045, 0.007, 2);
    b.pop();
  }
  gearLever(pit, on(P, gx, 118, 0.004), t, 0.032);
  P.text(gx, 178, 'VLO  170 KT\nVLE  185 KT\nVFE 15  185 KT\nVFE 30  150 KT', 3);
  // Power management selector: the crew sets what the engines may give in each phase
  P.box(gx - 34, 198, 68, 56, '')
    .text(gx, 203, 'PWR MGT', 3.2)
    .knob(gx, 234, 9.5, '', {
      c: PALE,
      bar: 1,
      push: () => sim.do('pwr', 0),
      turn: (d) => sim.do('pwr', d > 0 ? 1 : -1),
      at: () => ({ TO: -1.15, MCT: -0.4, CLB: 0.4, CRZ: 1.15 })[s.pwr],
      legends: [
        ['TO', -66],
        ['MCT', -23],
        ['CLB', 23],
        ['CRZ', 66],
      ],
      ls: 2.6,
      id: 'pwr',
      tip: '功率管理：起飛 TO、爬升 CLB、巡航 CRZ',
    });
  for (const k of [1, -1]) {
    const m = (x: number) => (k > 0 ? x : W - x); // outer end: lights, speaker, air outlet, message window
    P.text(m(118), 92, 'INST LT', 2.8)
      .knob(m(88), 118, 7, 'PFD', { c: PALE, at: () => 0.5, ls: 2.4 })
      .knob(m(140), 118, 7, 'MFD', { c: PALE, at: () => 0.5, ls: 2.4 })
      .knob(m(88), 158, 7, 'PANEL', { c: PALE, ...W1(pit).integ, id: undefined, ls: 2.4 })
      .knob(m(140), 158, 7, 'FLOOD', { c: PALE, ...W1(pit).flood, id: k > 0 ? 'flood' : undefined, ls: 2.4 });
    const g = over(pit, P, m(114), 214);
    g.look('#1a1d1f', 0)
      .lathe(
        [
          [0.0, 0.04],
          [0.006, 0.038],
          [0.0065, 0.031],
        ],
        26,
      )
      .look('#050606', 0)
      .tube([0, 0, 0.001], [0, 0, 0.002], 0.031, 0.031, 20);
    for (const e of [-0.018, -0.006, 0.006, 0.018]) round(g.look('#2c3134', 0), 0.054, 0.002, 0.01, 0, e, 0.005, 0.0008, 1);
    g.pop();
    [
      ['ENG', 'ENG'],
      ['ELEC', 'ELEC'],
      ['HYD', 'HYD'],
      ['FUEL', 'FUEL'],
      ['AIR', 'AIR'],
    ].forEach(([n], i) =>
      P.key(
        at(k * 318) - 56 + i * 28,
        246,
        '',
        () => [n, (s.atrPage ?? 'ENG') === n ? GREEN : WHITE],
        () => (s.atrPage = n),
        { w: 23, h: 11, face: '#1b1f22', tip: `系統頁：${n}` },
      ),
    );
    P.text(at(k * 538), 246, 'PFD', 3).text(at(0), 246, 'ENGINE & WARNING', 3);
  }
  guidance(pit, X, st);
  quadrant(pit, st);
  overhead(pit, st);
}
const W1 = (pit: Cockpit) => wires(pit);

/** Glareshield with the flight guidance panel in the middle and a display control panel for each pilot. */
function guidance(pit, X, st: { bg: string; main: string; wall: string; trim: string; seat: string; low: string }) {
  const { sim, ap, s, turn, bar, spd, hdg0, alt, vs } = pilot(pit);
  glareshield(pit, X, {
    c: '#1f2224',
    face: tone(st.main, 0.95),
    top: (a) => -0.205 - clamp((a - 0.36) / 0.6, 0, 1) ** 1.2 * 0.05,
    low: () => -0.322,
    lip: (a) => 0.8 - clamp((a - 0.62) / 0.38, 0, 1) ** 1.5 * 0.12,
  });
  for (const x of [0.46, 0.15, -0.15, -0.46]) lamp1(pit, x, -0.33, 0.85);
  const G = '#34393c',
    F = pit.panel(452, 74, { x: 0, y: -0.264, z: 0.797, t: 6 }, { bg: G, base: '#0c0d0e', ppm: 4.6, name: 'FGCP 飛航導引面板' });
  F.unit([1, 1, 451, 73], { cams: [7, 67], z: 0.003 });
  const K = (x: number, y: number, t: string, f, act, o?: { tip: string } | { id: string; tip: string }) =>
      F.key(x, y, '', () => [f() ? '▬▬' : '', GREEN, t, WHITE], act, { w: 25, h: 13, face: '#1a1d1f', ...o }),
    lcd = { c: '#e9f3ee', size: 9 };
  F.text(34, 9, 'SPD', 3)
    .lcd(34, 19, 34, 11, () => (ap.managed ? 'AUTO' : `${Math.round(ap.sel.spd / KT)}`), lcd)
    .knob(34, 48, 10, '', {
      c: PALE,
      turn: turn('selSpd'),
      push: () => sim.do('managed'),
      at: () => ap.sel.spd * 0.2,
      tip: '速度：滾輪調整，點一下切換自動選速',
    })
    .text(34, 67, 'PUSH AUTO', 2.2);
  F.text(118, 9, 'HDG', 3)
    .lcd(118, 19, 34, 11, hdg0, lcd)
    .knob(118, 48, 10, '', {
      c: PALE,
      turn: turn('selHdg'),
      push: () => sim.do('hdgMode'),
      at: () => ap.sel.hdg,
      tip: '航向：滾輪調整，點一下照航向飛',
    })
    .text(118, 67, 'PUSH SYNC', 2.2);
  K(
    76,
    20,
    'IAS',
    () => ap.vert === 'CLB' || ap.vert === 'DES',
    () => sim.do('altMode'),
    { tip: '自動駕駛 LVL CHG' },
  );
  K(
    76,
    38,
    'HDG',
    () => ap.on && ap.lat === 'HDG',
    () => sim.do('hdgMode'),
    { id: 'hdg', tip: '自動駕駛 HDG' },
  );
  K(
    76,
    56,
    'NAV',
    () => ap.lat === 'NAV' || ap.lat === 'LOC',
    () => sim.do('navMode'),
    { id: 'lnav', tip: '沿航路飛' },
  );
  K(
    170,
    20,
    'APP',
    () => ap.gs || ap.appr,
    () => sim.do('appr'),
    { id: 'appr', tip: '進場：攔截左右定位台與下滑道' },
  );
  K(
    170,
    38,
    'LOC',
    () => ap.loc || ap.lat === 'LOC',
    () => sim.do('loc'),
    { tip: 'LOC' },
  );
  K(170, 56, 'BANK', () => false, null);
  K(
    208,
    20,
    'AP',
    () => ap.on,
    () => sim.do('ap'),
    { id: 'ap', tip: '自動駕駛' },
  );
  K(208, 38, 'YD', () => sim.f.air > 0.5, null);
  K(208, 56, 'CPL', () => false, null);
  K(
    244,
    20,
    'ATHR',
    () => ap.thr,
    () => sim.do('athr'),
    { id: 'athr', tip: '自動油門：真機沒有，這裡提供方便操作' },
  );
  K(
    244,
    38,
    'FD',
    () => ap.fd,
    () => (ap.fd = !ap.fd),
    { id: 'fd', tip: '飛行導引' },
  );
  K(244, 56, 'BC', () => false, null);
  F.text(300, 9, 'ALT', 3)
    .lcd(300, 19, 44, 11, alt, lcd)
    .knob(300, 48, 10, '', {
      c: PALE,
      turn: turn('selAlt'),
      push: () => sim.do('altMode'),
      at: () => ap.sel.alt * 0.01,
      tip: '高度：滾輪調整，點一下開始爬升或下降',
    })
    .text(300, 67, 'PUSH TO GO', 2.2);
  K(
    346,
    20,
    'ALT',
    () => ap.vert === 'ALT',
    () => sim.do('level'),
    { tip: '自動駕駛 ALT' },
  );
  K(
    346,
    38,
    'VS',
    () => ap.vert === 'VS',
    () => sim.do('vsMode'),
    { tip: '自動駕駛 V/S' },
  );
  K(
    346,
    56,
    'VNAV',
    () => ap.managed && ap.lat === 'NAV',
    () => sim.do('managed'),
    { tip: 'VNAV' },
  );
  F.text(400, 9, 'VS', 3)
    .lcd(400, 19, 40, 11, vs, lcd)
    .text(400, 34, 'DN', 2.6)
    .knob(400, 50, 9, '', {
      c: '#3a3f42',
      turn: turn('selVs'),
      push: () => sim.do('level'),
      at: () => ap.sel.vs * 0.2,
      tip: '升降率：滾輪調整，點一下改平',
    })
    .text(400, 67, 'UP', 2.6);
  const wn = warn(sim),
    ct = caution(sim);
  for (const k of [1, -1]) {
    const Q = pit.panel(206, 74, { x: k * 0.336, y: -0.264, z: 0.797, t: 6 }, { bg: G, base: '#0c0d0e', ppm: 4.4, name: '顯示控制面板' }),
      m = (x: number) => (k > 0 ? x : 206 - x);
    Q.unit([1, 1, 205, 73], { cams: [7, 67], z: 0.003 });
    Q.key(m(22), 24, '', wn.state, wn.hush, { w: 27, h: 22, tip: '主警告' }).key(m(22), 52, '', ct.state, ct.hush, {
      w: 27,
      h: 22,
      tip: '主注意',
    });
    Q.text(m(64), 10, 'BARO', 3)
      .lcd(m(64), 21, 30, 10, () => (s.std ? 'STD' : `${s.baro}`), lcd)
      .knob(m(64), 48, 9, '', {
        c: PALE,
        turn: (d) => sim.do('baro', -d),
        push: () => sim.do('std'),
        at: () => s.baro * 0.2,
        id: k > 0 ? 'baro' : undefined,
        tip: '氣壓撥定：滾輪調整，點一下 STD',
      })
      .text(m(64), 66, 'PUSH STD', 2.2);
    Q.text(m(112), 10, 'FORMAT', 3)
      .knob(m(112), 42, 9, '', {
        c: PALE,
        bar: 1,
        push: () => sim.do('ndMode'),
        turn: () => sim.do('ndMode'),
        at: () => (s.ndMode === 'ROSE' ? -0.8 : 0.8),
        legends: [
          ['ROSE', -45],
          ['ARC', 45],
        ],
        ls: 2.6,
        tip: '導航顯示模式',
      })
      .text(m(158), 10, 'RANGE', 3)
      .knob(m(158), 42, 9, '', {
        c: PALE,
        turn: (d) => range(s, d),
        push: () => range(s, s.range >= 320 ? -9 : 1),
        at: () => Math.log2(s.range / 10) - 2.5,
        tip: '導航顯示範圍',
      })
      .lcd(m(158), 62, 24, 8, () => `${s.range}`, lcd);
    [
      ['WX', 'wxr', '氣象雷達'],
      ['TERR', 'terr', '在導航顯示器上顯示地形'],
      ['TFC', 'tcas', 'TCAS 顯示'],
    ].forEach(([n, q, tip], i) =>
      Q.key(
        m(191),
        18 + i * 18,
        '',
        () => [s[q] ? '▬' : '', GREEN, n, WHITE],
        () => (s[q] = !s[q]),
        { w: 20, h: 12, face: '#1a1d1f', tip },
      ),
    );
  }
}

/** Pedestal: management units in front, then the levers, then radios, trims and the parking brake. */
function quadrant(pit, st: { bg: string; main: string; wall: string; trim: string; seat: string; low: string }) {
  const sim = pit.sim,
    s = sim.sys,
    B = pit.body,
    W = wires(pit),
    k = 0.3475; // MCDU layout units
  const E = pit.panel(
    400,
    246,
    { x: 0, y: -0.708, z: 0.795, t: 50 },
    { bg: '#4a5054', base: '#0c0d0e', view: [-62, 40, k], ppm: 2.9, name: '飛行管理電腦' },
  );
  E.tilt = 50;
  E.unit([-58, 44, 398, 740], { cams: [80, 700], z: 0.002 })
    .unit([692, 44, 1086, 740], { cams: [80, 700], z: 0.002 })
    .unit([404, 44, 686, 740], { cams: [80, 700], z: 0.002 });
  mcdu(pit, E, -44);
  mcdu(pit, E, 678);
  E.text(545, 90, 'EFB / ACARS', 4);
  {
    const c = on(E, 545, 230);
    pit.screen(
      c.x,
      c.y,
      c.z - 0.004,
      50,
      0.074,
      0.074,
      288,
      (g, m, a, b) => {
        g.fillStyle = '#04070a';
        g.fillRect(0, 0, a, b);
        g.save();
        g.scale(a / 300, a / 300);
        text(g, m.callsign ?? '', 150, 30, C.cyan, 24);
        text(g, m.plan ? `${m.plan.from.icao} → ${m.plan.to.icao}` : 'NO PLAN', 150, 64, C.white, 22);
        ((m.atc?.last ?? 'NO MESSAGE').match(/.{1,22}(\s|$)/g) ?? [])
          .slice(0, 7)
          .forEach((l, i) => text(g, l, 12, 104 + i * 26, C.green, 18, 'left'));
        g.restore();
      },
      { rate: 20, bezel: '#1b1f21' },
    );
  }
  E.key(
    545,
    420,
    'T.O CONFIG\nTEST',
    () => ['', '', ''],
    () => sim.do('toConfig'),
    { w: 20, h: 14, tip: '起飛構型測試' },
  )
    .key(545, 520, 'RCL', W0, () => (s.quiet = false), { w: 18, h: 11 })
    .key(545, 600, 'CLR', W0, () => (s.quiet = true), { w: 18, h: 11 });
  B.look(st.low, 7).box(0.41, 0.42, 0.3, 0, -1.25, 0.6);
  // Lever box
  const y = -0.795,
    z = 0.5,
    P = pit.panel(400, 270, { x: 0, y, z, t: 88 }, { bg: '#4a5054', base: '#0d0f10', ppm: 2.8, name: '油門與條件桿' });
  P.unit([2, 2, 398, 268], { cams: [14, 256], z: 0.002 });
  body(pit, P, 0.198, st.low);
  const R = 0.15,
    hub = y - 0.098,
    slot = (x: number, a0: number, a1: number) => {
      for (const [h, c, e] of [
        [0.0062, '#050606', 0.0008],
        [0.0018, '#2a2e30', 0.0011],
      ]) {
        B.look(c, 0);
        for (let i = 0; i < 16; i++) {
          const f = (j: number) => a0 + ((a1 - a0) * j) / 16,
            Q = (j: number, q: string | number | number) => [
              x + (q as any),
              hub + Math.cos(f(j)) * (R + (e as any)),
              z + Math.sin(f(j)) * (R + (e as any)),
            ];
          B.quad(Q(i, h), Q(i, -h), Q(i + 1, -h), Q(i + 1, h));
        }
      }
    };
  B.look('#3a4043', 7).tube([-0.128, hub, z], [0.128, hub, z], R, R, 64);
  const mark = (x: number, a: number, t: string, c = '#f3f3ec', w = 0.012) => {
    B.look(c, 0);
    const Q = (d: number, q: number) => [x + q, hub + Math.cos(a + d) * (R + 0.0012), z + Math.sin(a + d) * (R + 0.0012)];
    B.quad(Q(0.004, w), Q(0.004, -w), Q(-0.004, -w), Q(-0.004, w));
    void t;
  };
  const PL = (v: number) => -0.44 + v * 0.98,
    CL = [-0.46, -0.16, 0.34, 0.52];
  for (const i of [0, 1]) {
    const x = 0.082 - i * 0.052;
    slot(x, -0.62, 0.66);
    for (const a of [PL(0), PL(0.22), PL(1)]) mark(x, a, '', '#f3f3ec', 0.017);
    const L = new Shape();
    round(L.look('#8f979b', 1), 0.012, 0.09, 0.026, 0, R - 0.03, 0, 0.004, 1);
    round(L.look('#121416', 0), 0.036, 0.062, 0.034, 0, R + 0.055, 0, 0.012, 3, 0.9);
    round(L.look('#1c1f21', 0), 0.04, 0.018, 0.04, 0, R + 0.104, 0, 0.008, 2);
    L.look('#e8e8e2', 0).box(0.006, 0.014, 0.0006, 0, R + 0.08, -0.0174);
    if (!i) L.look('#b3231a', 0).tube([0.019, R + 0.09, 0], [0.024, R + 0.09, 0], 0.006, 0.005, 12);
    pit.lever(
      L,
      [x, hub + R + 0.08, z],
      (m, c) => {
        const v = sim.f.engines[i].lever ?? c.throttle;
        m.makeRotationX(c.reverse ? -0.6 : PL(v)).setPosition(x, hub, z);
      },
      {
        tip: `推力桿 ${i + 1}：上下拖曳，或用 Shift／F`,
        drag: (d) => sim.do('thrust', d),
        r: 0.045,
        grab: 'thrust',
        id: i ? undefined : 'throttle',
      },
    );
    // Condition lever: fuel shut-off, feather, automatic, and full speed override
    const u = -0.036 - i * 0.052;
    slot(u, -0.56, 0.6);
    for (const a of CL) mark(u, a, '', '#f3f3ec', 0.014);
    const D = new Shape();
    round(D.look('#8f979b', 1), 0.01, 0.07, 0.022, 0, R - 0.03, 0, 0.004, 1);
    round(D.look('#d8d6cc', 0), 0.03, 0.036, 0.03, 0, R + 0.036, 0, 0.009, 3);
    D.look('#1a1c1e', 0).box(0.004, 0.012, 0.0006, i ? 0.004 : 0, R + 0.048, -0.0154);
    if (i) D.box(0.004, 0.012, 0.0006, -0.004, R + 0.048, -0.0154);
    const fire = new Shape().look('#ff2a1a', 2).tube([0, R + 0.073, 0], [0, R + 0.075, 0], 0.007, 0.006, 12);
    let q = 0;
    const goal = () => (s.master[i] ? (s.fly[i] ? 2 : 1) : 0),
      pose = (m) => {
        q += clamp(CL[goal()] - q, -0.09, 0.09);
        return m.makeRotationX(q).setPosition(u, hub, z);
      };
    pit.lever(D, [u, hub + R + 0.05, z], pose, {
      tip: `${i + 1} 號條件桿：FUEL SO、FTR、AUTO，點一下移一格`,
      act: () => sim.do('cl', i),
      id: 'master' + i,
      r: 0.036,
    });
    pit.lever(fire, [u, -9, z], (m) => (sim.f.engines[i].fire ? pose(m) : m.makeScale(0, 0, 0)), {});
  }
  P.text(144, 14, 'PWR LEVERS', 3.6).text(262, 14, 'COND LEVERS', 3.6);
  const lab = (x: number, a: number, t: string, al = 'center', n = 3.1) =>
    P.text(200 - x * 1000, 135 - Math.sin(a) * R * 1000, t, n, WHITE, al);
  lab(0.118, PL(1), 'TO', 'right');
  lab(0.118, PL(0.22), 'FI', 'right');
  lab(0.118, PL(0), 'GI', 'right');
  lab(0.118, -0.6, 'REV', 'right');
  lab(-0.114, CL[0], 'FUEL\nSO', 'left');
  lab(-0.114, CL[1], 'FTR', 'left');
  lab(-0.114, CL[2], 'AUTO', 'left');
  lab(-0.114, CL[3], '100%\nOVRD', 'left');
  // Flap lever on the right, gust lock and parking brake on the left
  const flat = (w: number, c: string) => {
      const q = new Shape();
      round(q.look('#8f979b', 1), 0.009, 0.05, 0.016, 0, 0, 0, 0.003, 1);
      round(q.look(c, 0), w, 0.018, 0.032, 0, 0.046, 0, 0.007, 2);
      return q;
    },
    nf = pit.type.flapName.length - 1,
    fx = -0.172;
  P.text(372, 40, 'FLAPS', 3.6);
  {
    const b = over(pit, P, 372, 118);
    round(b.look('#050606', 0), 0.011, 0.11, 0.002, 0, -0.055, 0.003, 0.004, 1);
    b.pop();
  }
  pit.type.flapName.forEach((n, i) => P.text(388, 72 + (i * 92) / nf, n, 3.4).rule(379, 72 + (i * 92) / nf, 383, 72 + (i * 92) / nf));
  let fl = 0;
  pit.lever(
    flat(0.034, '#e6e7e2'),
    [fx, y + 0.05, z],
    (m) => {
      fl += clamp(sim.f.controls.flaps / nf - fl, -0.05, 0.05);
      m.makeRotationX(0.25 - fl * 0.5).setPosition(fx, y + 0.002, z + 0.063 - fl * 0.092);
    },
    {
      tip: '襟翼手柄：滾輪或 X／Z 鍵，點一下放下一段',
      act: () => sim.do(sim.f.controls.flaps >= nf ? 'flapsUp' : 'flapsDown'),
      turn: (d) => sim.do(d > 0 ? 'flapsUp' : 'flapsDown'),
      id: 'flaps',
      r: 0.05,
    },
  );
  P.text(30, 40, 'PARKING\nBRAKE', 3).text(30, 158, 'EMER', 2.8).text(30, 190, 'ON', 3).text(30, 74, 'OFF', 3);
  {
    const b = over(pit, P, 30, 130);
    round(b.look('#050606', 0), 0.011, 0.1, 0.002, 0, -0.05, 0.003, 0.004, 1);
    b.pop();
  }
  let pk = 0;
  pit.lever(
    flat(0.036, '#b3231a'),
    [0.17, y + 0.05, z],
    (m, c) => {
      pk += clamp((c.park ? 1 : 0) - pk, -0.08, 0.08);
      m.makeRotationX(0.3 - pk * 0.6).setPosition(0.17, y + 0.002, z + 0.045 - pk * 0.085);
    },
    { tip: '停機煞車', act: () => sim.do('park'), id: 'park', r: 0.045 },
  );
  P.key(30, 232, 'GUST LOCK', () => (sim.f.controls.park && sim.f.gs < 1 ? ['', '', 'ON', AMBER] : ['', '', 'OFF', '#8b969c']), null, {
    w: 20,
    h: 13,
    ls: 2.8,
  });
  P.toggle(372, 226, 'IDLE GATE', () => true, null, { on: 'AUTO', off: 'PULL', dark: true, ls: 2.6 });
  // Aft part: trims, radios, radar, transponder
  const Q = pit.panel(400, 336, { x: 0, y: y - 0.006, z: 0.19, t: 88 }, { bg: '#4a5054', base: '#0d0f10', ppm: 2.7, name: '中央台後段' });
  Q.unit([2, 2, 132, 150])
    .unit([2, 152, 132, 334])
    .unit([134, 2, 266, 118])
    .unit([134, 120, 266, 226])
    .unit([134, 228, 266, 334])
    .unit([268, 2, 398, 150])
    .unit([268, 152, 398, 334]);
  body(pit, Q, 0.198, st.low);
  Q.text(200, 12, 'TRIMS', 3.8)
    .knob(162, 50, 9, 'ROLL', {
      c: PALE,
      at: () => 0,
      legends: [
        ['L', -80],
        ['R', 80],
      ],
      ls: 2.8,
    })
    .knob(238, 50, 9, 'YAW', {
      c: PALE,
      at: () => sim.f.controls.yaw * 1.2,
      legends: [
        ['L', -80],
        ['R', 80],
      ],
      ls: 2.8,
    })
    .knob(200, 88, 11, '', {
      c: PALE,
      turn: (d) => sim.do('trim', d * 0.02),
      at: () => sim.f.controls.trim * 2,
      id: 'trim',
      legends: [
        ['DN', -80],
        ['UP', 80],
      ],
      ls: 2.8,
      tip: '配平輪：滾輪或 [ ] 鍵',
    })
    .text(200, 110, 'PITCH', 3);
  for (const [x, j] of [
    [2, 1],
    [268, 0],
  ]) {
    Q.text(x + 65, 12, j ? 'VHF 1' : 'VHF 2', 3.8)
      .lcd(x + 34, 34, 48, 13, () => (j ? (sim.atc?.freq ?? '118.100') : '121.500'), { c: '#ff9a62' })
      .lcd(x + 97, 34, 48, 13, () => (j ? (sim.atc?.standby ?? '121.500') : '118.700'), { c: '#ff9a62' })
      .key(x + 34, 62, '', () => ['◄►', AMBER], j ? () => sim.do('swapFreq') : null, { w: 20, h: 12, tip: '交換主用與備用頻率' })
      .knob(x + 97, 70, 10, '', {
        c: PALE,
        turn: j ? (d) => sim.do('tune', d) : undefined,
        at: () => (sim.atc?.dial ?? 0) * 0.3,
        tip: '調整備用頻率',
      });
    ['VHF1', 'VHF2', 'HF', 'INT', 'PA', 'CAB'].forEach((t, i) =>
      Q.key(x + 20 + (i % 3) * 22, 92 + ((i / 3) | 0) * 26, t, () => [i ? '' : '▬', GREEN, '', WHITE], null, { w: 15, h: 9, ls: 2.4 }),
    );
    for (let i = 0; i < 4; i++) small(Q, x + 88 + (i % 2) * 24, 110 + ((i / 2) | 0) * 24, '');
  }
  Q.text(67, 164, 'WX RADAR', 3.8)
    .knob(36, 206, 10, 'GAIN', { c: PALE, at: () => 0.3 })
    .knob(98, 206, 10, 'TILT', { c: PALE, at: () => 0 })
    .knob(67, 276, 11, 'MODE', {
      c: PALE,
      bar: 1,
      push: () => (s.wxr = !s.wxr),
      at: () => (s.wxr ? 0.6 : -0.9),
      legends: [
        ['OFF', -52],
        ['STBY', 0],
        ['WX', 38],
        ['MAP', 74],
      ],
      ls: 2.6,
      tip: '氣象雷達',
    });
  Q.text(200, 132, 'XPDR', 3.8)
    .lcd(200, 150, 56, 15, () => sim.squawk ?? '2000', { c: GREEN })
    .key(158, 192, 'IDENT', W0, () => sim.do('ident'), { w: 16, h: 12, tip: 'IDENT 識別' })
    .knob(226, 196, 9.5, '', {
      c: PALE,
      bar: 1,
      push: () => (s.tcas = !s.tcas),
      at: () => (s.tcas ? 0.9 : -0.9),
      legends: [
        ['STBY', -60],
        ['ALT', 0],
        ['TA/RA', 56],
      ],
      ls: 2.5,
      tip: 'TCAS 模式',
    });
  Q.text(200, 240, 'CVR / DFDR', 3.4)
    .key(168, 270, 'ERASE', W0, null, { round: true, w: 11, h: 11 })
    .key(200, 270, 'TEST', W0, null, { round: true, w: 11, h: 11 })
    .key(232, 270, 'EVENT', W0, null, { round: true, w: 11, h: 11 })
    .text(200, 304, 'HANDSET', 3);
  {
    const b = over(pit, Q, 200, 318);
    round(b.look('#141618', 0), 0.1, 0.014, 0.016, 0, -0.007, 0.004, 0.005, 2);
    b.pop();
  }
  Q.text(333, 164, 'EMER AUDIO CALL', 3.2)
    .key(310, 192, 'NORM', () => ['', '', '▬', GREEN], null, { w: 16, h: 12 })
    .key(354, 192, 'EMER', W0, null, { w: 16, h: 12, face: '#4a1613' })
    .text(333, 226, 'COCKPIT DOOR', 3.2)
    .toggle(312, 262, '', () => true, null, { on: 'UNLK', off: 'LOCK', dark: true })
    .key(356, 262, 'OPEN', W0, null, { w: 16, h: 13 })
    .text(333, 304, 'B-AT7608', 4.4);
}

/** Overhead, by system: fuel and fire at the front, then start and propeller brake, hydraulics, electrics, air and ice protection. */
function overhead(pit, st: { bg: string; main: string; wall: string; trim: string; seat: string; low: string }) {
  const Z = wires(pit),
    { sim, s, L, off, lit, flip } = Z,
    f = () => sim.f,
    P = pit.panel(588, 500, { x: 0, y: 0.402, z: 0.262, t: -78 }, { bg: st.bg, base: '#0d0f10', ppm: 3, name: '頂板' });
  housing(pit, P);
  const key = (x: number, y: number, l: string, st0, act, a = {}) => P.key(x, y, l, st0, act, { w: 19, h: 17, ls: 2.9, ...a }),
    kn = (x: number, y: number, l: string, leg: (string | number)[][], a) =>
      P.knob(x, y, 10, l, { c: PALE, bar: 2, at: () => 0, legends: leg, ls: 2.7, ...a }),
    sw = (
      x: number,
      y: number,
      l: string,
      g,
      a,
      b:
        | { id: string; on: string; off: string; tip: string }
        | { id: string; tip: string }
        | { tip: string }
        | { on: string; off: string; tip: string },
    ) => P.toggle(x, y, l, g, a, { ls: 2.8, ...b }),
    pair = (o, i: number) => [() => o[i], () => (o[i] = !o[i])],
    fault = (ok, live) => () => (ok() ? (live() ? ['', '', ''] : ['FAULT', AMBER, '', '']) : ['', '', 'OFF', WHITE]);
  P.unit([2, 2, 160, 120])
    .unit([162, 2, 426, 86], { bg: tone(st.bg, 0.9) })
    .unit([428, 2, 586, 120])
    .unit([2, 122, 160, 300])
    .unit([162, 88, 426, 196])
    .unit([162, 198, 426, 372])
    .unit([428, 122, 586, 300])
    .unit([2, 302, 160, 498])
    .unit([162, 374, 426, 498])
    .unit([428, 302, 586, 498]);
  // Fire handles
  for (const [i, x] of [
    [0, 214],
    [1, 374],
  ]) {
    P.text(x, 12, `ENG ${i + 1} FIRE`, 3.8).key(
      x,
      38,
      '',
      () =>
        f().engines[i].fire ? ['FIRE', '#ffffff', 'PULL', '#ffffff'] : s.fired[i] ? ['', '', 'PULLED', AMBER] : ['', '', 'FIRE', '#e0a49c'],
      Z.pull(i),
      { id: 'fire' + i, w: 52, h: 24, face: '#8f1d14', tip: `發動機 ${i + 1} 滅火手柄` },
    );
    const b = over(pit, P, x, 38);
    round(b.look('#b3231a', 1), 0.058, 0.01, 0.018, 0, -0.018, 0.01, 0.004, 2);
    b.pop();
    P.key(x - 17, 70, 'AGENT 1', () => (s.fired[i] ? ['SQUIB', WHITE, f().engines[i].fire ? '' : '', AMBER] : ['', '', '']), Z.shoot(i), {
      w: 22,
      h: 13,
      ls: 2.4,
      tip: 'AGENT 滅火劑',
    }).key(x + 17, 70, 'AGENT 2', W0, Z.shoot(i), { w: 22, h: 13, ls: 2.4, tip: 'AGENT 滅火劑' });
  }
  P.text(294, 14, 'LOOP TEST', 2.8)
    .knob(294, 42, 8, '', {
      c: PALE,
      at: () => 0,
      legends: [
        ['FIRE', -60],
        ['FAULT', 60],
      ],
      ls: 2.4,
    })
    .key(294, 72, 'SQUIB TEST', W0, null, { round: true, w: 9, h: 9, ls: 2.4 });
  // Engine start and propeller brake
  P.text(294, 98, 'ENG START', 4.2).knob(214, 146, 13, '', {
    c: PALE,
    bar: 2,
    push: () => sim.do('mode'),
    turn: () => sim.do('mode'),
    at: () => (s.mode ? 0.85 : -0.95),
    id: 'mode',
    legends: [
      ['OFF & START\nABORT', -54],
      ['CRANK', 0],
      ['START\nA&B', 49],
      ['CONT\nRELIGHT', 100],
    ],
    ls: 2.5,
    tip: '發動機啟動模式',
  });
  for (const [i, x] of [
    [0, 284],
    [1, 326],
  ])
    key(
      x,
      150,
      `START ${i + 1}`,
      () => (s.starting[i] ? ['', '', 'ON', AMBER] : f().engines[i].run ? ['', '', ''] : ['', '', '']),
      () => sim.do('starter', i),
      { id: 'start' + i, w: 21, h: 19, tip: `${i + 1} 號起動鈕` },
    );
  P.rule(350, 96, 350, 190)
    .text(388, 98, 'PROP BRK', 3.8)
    .lamp(372, 116, 22, 8, 'UNLK', () => s.propBrake && f().engines[1].run && (f().engines[1].np ?? 0) > 0.02, AMBER)
    .lamp(404, 116, 22, 8, 'PROP BRK', () => s.propBrake, '#9fd8ff')
    .toggle(
      388,
      156,
      '',
      () => s.propBrake,
      () => sim.do('propBrake'),
      {
        id: 'propBrake',
        on: 'ON',
        off: 'OFF',
        grip: true,
        tip: '螺旋槳煞車：夾住 2 號螺旋槳，讓 2 號發動機在停機坪供電供氣（Hotel mode）',
      },
    );
  // Fuel
  P.text(81, 12, 'FUEL', 4.2);
  for (const [i, x] of [
    [0, 34],
    [1, 128],
  ]) {
    P.lcd(x, 32, 40, 12, () => (s.dc ? `${Math.round(f().fuel / 2)}` : ''), { c: GREEN }).text(x, 44, 'KG', 2.4);
    const [g, a] = pair(s.pumps, i);
    key(x, 78, `ENG ${i + 1} PUMP`, () => (g() ? ['RUN', GREEN, '', ''] : ['', '', 'OFF', WHITE]), a, { id: 'pumps', tip: '燃油泵' });
  }
  key(81, 78, 'X FEED', () => (s.xfeed ? ['', '', 'IN LINE', GREEN] : ['', '', '─┼─', WHITE]), flip(s, 'xfeed'), { tip: '燃油交輸活門' });
  P.rule(46, 78, 69, 78).rule(93, 78, 116, 78);
  // Hydraulics
  P.text(81, 134, 'HYD PWR', 4.2).text(34, 146, 'BLUE', 3, '#7fb7ff').text(128, 146, 'GREEN', 3, '#7fe0a4');
  const live = () => f().powered && !(s.fail as any).hyd,
    A = (i: number) => (f().engines[i].np ?? 0) > 0.6 || s.ext;
  key(
    34,
    172,
    'PUMP',
    fault(
      () => s.hyd[1],
      () => A(0) || A(1),
    ),
    () => (s.hyd[1] = !s.hyd[1]),
    { tip: '液壓泵' },
  );
  key(
    128,
    172,
    'PUMP',
    fault(
      () => s.hyd[0],
      () => (A(0) || A(1)) && live(),
    ),
    () => (s.hyd[0] = !s.hyd[0]),
    { tip: '液壓泵' },
  );
  key(81, 172, 'X FEED', () => (s.hydX ? ['', '', 'ON', CYAN] : ['', '', '─┼─', WHITE]), flip(s, 'hydX'), { tip: '液壓交輸' });
  key(
    34,
    212,
    'AUX PUMP',
    () => (s.hyd[2] ? ['', '', 'AUTO', GREEN] : ['', '', 'OFF', WHITE]),
    () => (s.hyd[2] = !s.hyd[2]),
    { tip: '液壓泵' },
  );
  for (const [x, t, v] of [
    [88, 'BLUE', () => s.hyd[1]],
    [132, 'GREEN', () => s.hyd[0] && live()],
  ])
    P.lcd(x, 210, 34, 11, () => (s.dc ? ((v as any)() ? '3000' : '0') : ''), { c: GREEN }).text(x, 222, `${t} PSI`, 2.3);
  P.rule(12, 236, 150, 236).text(81, 246, 'FLT CTL', 3.4);
  key(
    34,
    272,
    'SPLR',
    off(() => true),
    null,
  );
  key(81, 272, 'TLU', () => ['', '', 'AUTO', '#8fa0a8'], null);
  key(
    128,
    272,
    'STICK\nPUSHER',
    off(() => true),
    null,
  );
  // Electrics
  P.text(294, 208, 'MAIN ELEC PWR', 4.2);
  sw(188, 240, 'BAT', () => s.bat, flip(s, 'bat'), { id: 'bat', on: 'ON', off: 'OFF', tip: '電瓶' });
  P.lcd(188, 278, 36, 11, () => (s.dc ? (f().engines.some((e) => e.run) || s.ext ? '28.0' : '25.6') : '0.0'), { c: GREEN }).text(
    188,
    290,
    'VOLTS',
    2.4,
  );
  key(294, 240, 'EXT PWR', Z.ext, Z.extAct, { id: 'ext', tip: '外部電源' });
  for (const [i, x] of [
    [0, 244],
    [1, 344],
  ]) {
    const [g, a] = pair(s.gen, i);
    key(
      x,
      240,
      `DC GEN ${i + 1}`,
      () => (!g() ? ['', '', 'OFF', WHITE] : f().engines[i].run && !((s.fail as any).elec && !i) ? ['', '', ''] : ['FAULT', AMBER, '', '']),
      a,
      { id: 'gen', tip: `發電機 ${i + 1}` },
    );
  }
  key(394, 240, 'BTC', () => (f().engines.every((e) => e.run) ? ['', '', 'ISOL', '#8fa0a8'] : ['', '', '─┼─', GREEN]), null);
  key(394, 282, 'TRU', W0, null);
  P.rule(212, 300, 414, 300).text(312, 310, 'AC WILD', 3.4);
  const wild = (i: number) => s.gen[i] && (f().engines[i].np ?? 0) > 0.66 && !((s.fail as any).elec && !i);
  for (const [i, x] of [
    [0, 244],
    [1, 344],
  ])
    key(x, 336, `ACW GEN ${i + 1}`, () => (wild(i) ? ['', '', ''] : ['FAULT', AMBER, '', '']), null);
  key(294, 336, 'ACW BTC', () => ['', '', '─┼─', GREEN], null);
  key(394, 336, 'ACW EXT', () => (s.ext ? ['', '', 'ON', CYAN] : ['', '', '']), null);
  key(
    188,
    336,
    'INV 1·2',
    off(() => s.bat),
    null,
  );
  key(
    294,
    282,
    'AVIONICS',
    off(() => s.avionics),
    flip(s, 'avionics'),
    { id: 'avionics', tip: '航電' },
  );
  key(
    244,
    282,
    'DC SVCE',
    off(() => s.bat),
    null,
  );
  key(
    344,
    282,
    'BATT CHG',
    off(() => true),
    null,
  );
  // Air: bleed, packs, temperature
  P.text(507, 12, 'AIR BLEED', 4.2);
  for (const [i, x] of [
    [0, 452],
    [1, 562],
  ]) {
    const [g, a] = pair(s.bleed, i),
      [g2, a2] = pair(s.packs, i);
    key(
      x,
      38,
      `BLEED ${i + 1}`,
      fault(g, () => f().engines[i].run),
      a,
      { tip: `發動機供氣 ${i + 1}` },
    );
    key(
      x,
      92,
      `PACK ${i + 1}`,
      fault(g2, () => s.air),
      a2,
      { id: 'packs', tip: `PACK ${i + 1}` },
    );
    P.rule(x, 50, x, 78);
  }
  key(507, 38, 'X VALVE', () => (s.hotel ? ['', '', 'OPEN', GREEN] : ['', '', '─┼─', '#8fa0a8']), null);
  key(
    507,
    92,
    'RECIRC',
    off(() => true),
    null,
  );
  P.rule(464, 38, 495, 38).rule(519, 38, 550, 38);
  P.text(507, 134, 'COMPT TEMP', 3.8);
  kn(
    464,
    176,
    'FLT COMPT',
    [
      ['C', -80],
      ['H', 80],
    ],
    { bar: 1, at: () => 0.1 },
  );
  kn(
    550,
    176,
    'CABIN',
    [
      ['C', -80],
      ['H', 80],
    ],
    { bar: 1, at: () => -0.1 },
  );
  key(507, 176, 'FLOW', () => ['', '', 'NORM', '#8fa0a8'], null);
  P.rule(438, 212, 576, 212)
    .text(507, 222, 'AUTO PRESS', 3.8)
    .lcd(466, 246, 42, 12, () => `${Math.round((sim.plan?.arr?.elevation ?? 0) / FT / 10) * 10}`, { c: GREEN })
    .text(466, 260, 'LDG ELEV', 2.6);
  key(515, 254, 'DITCH', W0, null, { guard: true });
  key(556, 254, 'DUMP', W0, null, { guard: true });
  P.text(507, 290, 'DESCENT RATE  NORM', 2.6);
  // Ice protection
  P.text(507, 314, 'ANTI-ICING · DE-ICING', 3.8);
  const ice = (x: number, l: string, i: number) =>
    key(
      x,
      342,
      l,
      () => (s.engIce[i] ? ['', '', 'ON', CYAN] : ['', '', '']),
      () => (s.engIce[i] = !s.engIce[i]),
      { id: 'engIce', tip: '螺旋槳與發動機防冰' },
    );
  ice(452, 'PROP 1', 0);
  ice(562, 'PROP 2', 1);
  key(507, 342, 'HORNS', () => (s.horns ? ['', '', 'ON', CYAN] : ['', '', '']), flip(s, 'horns'), { tip: '舵面配重角防冰' });
  key(452, 392, 'ENG 1·2', () => (s.deice ? ['', '', 'ON', CYAN] : ['', '', '']), flip(s, 'deice'), { tip: '發動機除冰套' });
  key(507, 392, 'AIRFRAME', () => (s.wingIce ? ['', '', 'ON', CYAN] : ['', '', '']), flip(s, 'wingIce'), {
    id: 'wingIce',
    tip: '機翼防冰',
  });
  key(562, 392, 'MODE SEL', () => ['', '', 'AUTO', '#8fa0a8'], null);
  P.rule(438, 416, 576, 416).text(507, 426, 'PROBES · WINDSHIELD HTG', 3.2);
  ['CAPT', 'STBY', 'F/O'].forEach((n, i) =>
    key(452 + i * 55, 450, n, () => (s.probe ? ['', '', ''] : ['', '', 'OFF', WHITE]), flip(s, 'probe'), {
      id: i ? undefined : 'pitot',
      w: 18,
      h: 13,
      tip: '探頭加溫',
    }),
  );
  ['LH', 'SIDE', 'RH'].forEach((n, i) =>
    key(
      452 + i * 55,
      483,
      n,
      off(() => s.shield !== false),
      () => (s.shield = s.shield === false),
      { w: 18, h: 13, tip: '風擋加溫' },
    ),
  );
  // Lights and signs
  P.text(81, 314, 'EXT LT', 4.2);
  const lt = (x: number, y: number, l: string, k: string, a: { tip: string }) => sw(x, y, l, () => L[k], flip(L, k), { id: k, ...a });
  lt(30, 350, 'NAV', 'nav', { tip: '航行燈' });
  lt(64, 350, 'BEACON', 'beacon', { tip: '防撞燈' });
  lt(98, 350, 'STROBE', 'strobe', { tip: '頻閃燈' });
  lt(132, 350, 'LOGO', 'logo', { tip: '標誌燈' });
  sw(30, 412, 'LAND L', () => L.landing, flip(L, 'landing'), { id: 'landing', tip: '落地燈' });
  sw(64, 412, 'LAND R', () => L.landing, flip(L, 'landing'), { tip: '落地燈' });
  lt(98, 412, 'TAXI & TO', 'taxi', { tip: '滑行燈' });
  lt(132, 412, 'WING', 'wing', { tip: '機翼照明' });
  P.rule(12, 442, 150, 442);
  key(36, 474, 'SEAT BELTS', () => (s.belts ? ['', '', 'ON', CYAN] : ['', '', '']), Z.belts, { id: 'belts', tip: '安全帶指示燈' });
  key(81, 474, 'NO DEVICE', () => ['', '', 'ON', CYAN], null);
  key(126, 474, 'EMER EXIT', () => ['', '', 'ARM', '#8fa0a8'], null);
  P.text(294, 386, 'INT LT', 4).knob(196, 424, 10, 'WIPER', {
    c: PALE,
    bar: 1,
    ...Z.wiper,
    at: () => s.wipers - 1,
    legends: [
      ['OFF', -57],
      ['SLOW', 0],
      ['FAST', 57],
    ],
    ls: 2.6,
  });
  sw(244, 424, 'DOME', () => L.dome > 0, Z.dome, { on: 'ON', off: 'OFF', tip: '艙頂燈' });
  P.knob(294, 424, 10, 'OVHD PNL', { c: PALE, ...Z.integ, ls: 2.6 });
  sw(
    344,
    424,
    'STORM',
    () => L.flood > 0.8,
    () => (L.flood = L.flood > 0.8 ? 0.25 : 1),
    { on: 'ON', off: 'OFF', tip: '泛光燈' },
  );
  P.knob(396, 424, 10, 'WIPER F/O', { c: PALE, bar: 1, at: () => s.wipers - 1, ls: 2.6 });
  key(214, 474, 'CALL CABIN', W0, Z.chime, { tip: '呼叫客艙' });
  key(254, 474, 'CALL MECH', W0, Z.chime, { tip: 'GRD CALL' });
  key(294, 474, 'EMER', W0, Z.chime, { face: '#4a1613' });
  key(
    334,
    474,
    'OXY MAIN',
    off(() => true),
    null,
  );
  key(374, 474, 'OXY PAX', W0, null, { guard: true });
  // Row of breakers behind
  const Q = pit.panel(
    588,
    250,
    { x: 0, y: 0.449, z: -0.115, t: -88 },
    { bg: tone(st.bg, 0.86), base: '#0d0f10', ppm: 2.2, name: '斷路器面板' },
  );
  Q.unit([2, 2, 586, 248], { z: 0.002 });
  for (let r = 0; r < 7; r++) {
    Q.text(12, 24 + r * 33, 'ABCDEFG'[r], 4);
    for (let i = 0; i < 24; i++) {
      const x = 34 + i * 23,
        y0 = 24 + r * 33;
      Q.dot(x, y0, 4.6, '#101214')
        .dot(x, y0, 3, (i * 7 + r * 5) % 11 ? '#3a3f42' : '#4f7f5a')
        .text(x, y0 + 9, ['5', '7.5', '10', '3', '15'][(i * 3 + r) % 5], 2);
    }
  }
}
