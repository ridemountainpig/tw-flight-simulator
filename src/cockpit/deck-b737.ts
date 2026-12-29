// The 737-800 flight deck: square displays, radios and the overhead switch panels.

import { round } from './cabin';
import type { Cockpit } from './cockpit';
import { clamp, FT } from '../core/core';
import {
  STYLE,
  wires,
  on,
  gauge,
  RED,
  AMBER,
  WHITE,
  GREEN,
  tone,
  over,
  gearLever,
  glareshield,
  lamp1,
  small,
  body,
  housing,
  CYAN,
} from './deck';
import { zAt, clockFace, W0, NEUTRAL, PALE, rmiFace, flapFace, dialFace, mcp, efis, cdu, quadrant, INK } from './deck-boeing';
import * as I from './instruments';
import * as instrumentsSystems from './instruments-systems';

// ---------------------------------------------------------------- 737

export function b737(pit, X) {
  const st = STYLE.B737,
    sim = pit.sim,
    s = sim.sys,
    B = pit.body,
    W = wires(pit),
    y = -0.482,
    P = pit.panel(1520, 290, { x: 0, y, z: zAt(y), t: 14 }, { bg: st.main, base: '#1a1c1d', ppm: 2.5, name: '主儀表板' }),
    at = (x: number) => 760 - x;
  P.unit(
    [
      [90, 2],
      [532, 2],
      [532, 288],
      [2, 288],
      [2, 90],
    ],
    { cams: [30, 262], z: 0.003 },
  )
    .unit([534, 2, 986, 288], { cams: [30, 262], z: 0.003 })
    .unit(
      [
        [988, 2],
        [1430, 2],
        [1518, 90],
        [1518, 288],
        [988, 288],
      ],
      { cams: [30, 262], z: 0.003 },
    );
  const D = 0.164,
    scr = (x: number, yy: number, f, rate: number) => {
      const c = on(P, x, yy);
      pit.screen(c.x, c.y, c.z - 0.003, 14, D, D, 512, f, { rate, bezel: '#3a3e40' });
    },
    nd = pit.sq((g, m) => I.navigation(g, m)),
    pf = pit.sq(I.pfdBoeing),
    lbl = { ls: 2.6 };
  for (const k of [1, -1]) {
    const m = (x: number) => (k > 0 ? x : 1520 - x);
    scr(m(at(500)), 184, pf, k > 0 ? 1 : 3);
    scr(m(at(303)), 184, nd, k > 0 ? 3 : 7);
    gauge(pit, P, m(105), 190, 14, 0.078, clockFace, { rate: 15 });
    P.key(m(105), 246, 'CHR', W0, () => sim.do('chrono'), { round: true, w: 10, h: 10, tip: '計時' });
    P.unit(k > 0 ? [218, 14, 352, 80] : [1168, 14, 1302, 80], { bg: NEUTRAL, z: 0.0045, cams: [] });
    P.knob(m(256), 56, 9, 'MAIN PANEL DUs', {
      c: PALE,
      bar: 1,
      at: () => 0,
      legends: [
        ['OUTBD', -58],
        ['NORM', 0],
        ['PFD', 58],
      ],
      ls: 2.5,
    }).knob(m(316), 56, 9, 'LOWER DU', {
      c: PALE,
      bar: 1,
      at: () => 0,
      legends: [
        ['ND', -50],
        ['NORM', 0],
        ['SYS', 50],
      ],
      ls: 2.5,
    });
    P.unit(
      k > 0
        ? [
            [372, 24],
            [384, 16],
            [486, 16],
            [498, 24],
            [498, 62],
            [486, 70],
            [384, 70],
            [372, 62],
          ]
        : [
            [1022, 24],
            [1034, 16],
            [1136, 16],
            [1148, 24],
            [1148, 62],
            [1136, 70],
            [1034, 70],
            [1022, 62],
          ],
      { bg: NEUTRAL, z: 0.0045, cams: [] },
    );
    [
      ['A/P', () => !sim.ap.on && s.apWarn],
      ['A/T', () => s.athrWarn],
      ['FMC', () => false],
    ].forEach(([t, f], i) =>
      P.key(
        m(394 + (k > 0 ? i : 2 - i) * 28),
        43,
        '',
        () => ((f as any)() ? [t, RED, 'P/RST', RED] : ['', '', t, '#7b8083']),
        () => (s.quiet = true),
        { w: 23, h: 17, ring: true },
      ),
    );
    P.toggle(m(480), 45, 'TEST', () => true, null, { on: '1', off: '2' });
    P.lamp(m(170), 58, 42, 9, 'STEEP APPR', () => false).lamp(
      m(170),
      72,
      42,
      9,
      'SPEED BRAKE',
      () => sim.f.controls.spoilers > 0.02 && !sim.f.onGround,
      AMBER,
    );
    P.knob(m(46), 252, 7, 'FOOT AIR', { c: PALE, at: () => 0, ls: 2.2 });
  }
  // Centre: standby horizon and RMI, engine display, gear, brakes and flaps
  scr(at(0), 184, pit.sq(instrumentsSystems.eicas), 4);
  {
    const c = on(P, at(148), 136);
    pit.screen(c.x, c.y, c.z - 0.006, 14, 0.072, 0.072, 300, (g, m) => I.standby(g, m), { rate: 4, bezel: '#26292b' });
    P.knob(at(148) + 26, 180, 4.6, '', { at: () => s.baro * 0.2, turn: (d) => sim.do('baro', -d), tip: '備用儀表氣壓撥定' });
  }
  gauge(pit, P, at(148), 230, 14, 0.074, rmiFace, { rate: 4 });
  P.knob(560, 52, 9.5, 'N1 SET', {
    c: PALE,
    bar: 1,
    at: () => 0,
    legends: [
      ['2', -90],
      ['1', -45],
      ['AUTO', 0],
      ['BOTH', 45],
    ],
    ls: 2.5,
  })
    .knob(622, 52, 9.5, 'SPD REF', {
      c: PALE,
      bar: 1,
      at: () => 0,
      legends: [
        ['SET', -90],
        ['AUTO', 0],
        ['V1', 45],
        ['VR', 90],
      ],
      ls: 2.5,
    })
    .rule(658, 14, 658, 80);
  P.knob(708, 54, 9.5, 'AUTO BRAKE', {
    c: PALE,
    bar: 1,
    push: () => sim.do('autobrake', sim.f.controls.auto >= 3 ? 0 : (sim.f.controls.auto || 0) + 1),
    turn: (d) => sim.do('autobrake', clamp((sim.f.controls.auto || 0) + (d > 0 ? 1 : -1), 0, 3)),
    at: () => [-1.57, -0.7, 0, 1.57][sim.f.controls.auto || 0],
    id: 'autobrake',
    legends: [
      ['RTO', -125],
      ['OFF', -90],
      ['1', -40],
      ['2', 0],
      ['3', 40],
      ['MAX', 90],
    ],
    ls: 2.6,
    tip: '自動煞車',
  })
    .lamp(760, 34, 32, 10, 'ANTISKID INOP', () => false)
    .lamp(760, 48, 32, 10, 'AUTO BRAKE', () => false);
  P.unit([742, 58, 780, 78], { bg: NEUTRAL, z: 0.0045, cams: [] })
    .key(
      752,
      68,
      '',
      () => ['ENG', WHITE],
      () => {
        s.auto = false;
        s.page = 'ENG';
      },
      { w: 14, h: 9 },
    )
    .key(
      770,
      68,
      '',
      () => ['SYS', WHITE],
      () => {
        s.auto = false;
        s.page = 'HYD';
      },
      { w: 14, h: 9 },
    );
  gauge(pit, P, 832, 48, 14, 0.062, flapFace);
  P.lamp(886, 34, 34, 10, 'LE FLAPS TRANSIT', () => Math.abs(sim.f.flap - sim.f.controls.flaps) > 0.05).lamp(
    886,
    47,
    34,
    10,
    'LE FLAPS EXT',
    () => sim.f.flap > 0.9,
    GREEN,
  );
  gauge(
    pit,
    P,
    946,
    48,
    14,
    0.056,
    dialFace(['0', '1', '2', '3', '4'], (m) => (m.f.controls.brake ? 0.55 : 0.74), 'BRAKE\nPRESS'),
  );
  const gx = at(-150),
    lamp = () => {
      const g = sim.f.gear;
      return !s.dc ? ['', ''] : g > 0.95 ? ['GEAR', GREEN, 'DOWN', GREEN] : g < 0.05 ? ['', ''] : ['GEAR', RED, 'UNLK', RED];
    };
  P.unit([gx - 48, 84, gx + 50, 286], { bg: tone(st.main, 0.92), z: 0.0045, cams: [] });
  P.key(gx + 6, 96, '', lamp, null, { w: 20, h: 13 })
    .key(gx - 16, 112, '', lamp, null, { w: 20, h: 13 })
    .key(gx + 28, 112, '', lamp, null, { w: 20, h: 13 });
  P.tall(gx - 40, 180, 'LANDING GEAR', 3.4)
    .text(gx + 0, 138, 'UP', 4)
    .text(gx + 0, 178, 'OFF', 4)
    .text(gx + 0, 216, 'DN', 4);
  {
    const b = over(pit, P, gx - 20, 178);
    round(b.look('#050606', 0), 0.016, 0.098, 0.003, 0, -0.049, 0.0052, 0.007, 2);
    b.pop();
  }
  gearLever(pit, on(P, gx - 20, 178, 0.004), 14, 0.036, true);
  P.text(gx + 1, 236, 'LANDING GEAR LIMIT (IAS)\nEXTEND 270K-.82M\nRETRACT 235K', 2.5);
  ['1-250K  15-200K', '2-250K  25-190K', '5-250K  30-175K', '10-210K  40-162K'].forEach((t, i) => P.text(gx + 1, 258 + i * 6, t, 2.7));
  P.text(gx + 27, 156, 'FLAPS LIMIT', 0.1);
  // Glareshield, mode control panel, warning lights
  glareshield(pit, X, {
    c: '#202122',
    top: (a) => -0.214 - clamp((a - 0.36) / 0.6, 0, 1) ** 1.2 * 0.05,
    low: (a) => -0.318,
    lip: (a) => 0.8 - clamp((a - 0.6) / 0.4, 0, 1) ** 1.5 * 0.12,
  });
  for (const x of [0.5, 0.18, -0.18, -0.5]) lamp1(pit, x, -0.328, 0.85);
  const G = '#686d70';
  mcp(
    pit,
    (() => {
      const F = pit.panel(446, 68, { x: 0, y: -0.27, z: 0.797, t: 6 }, { bg: G, base: '#0c0d0e', ppm: 4.6, name: 'MCP 模式控制面板' });
      F.unit([1, 1, 445, 67], { cams: [6, 62], z: 0.003 });
      return F;
    })(),
    false,
  );
  for (const k of [1, -1]) {
    const F = pit.panel(131, 72, { x: k * 0.292, y: -0.27, z: 0.797, t: 6 }, { bg: G, base: '#0c0d0e', ppm: 4.8, name: 'EFIS 顯示控制' });
    F.unit([1, 1, 130, 71], { cams: [], z: 0.003 });
    efis(pit, F, k, false);
  }
  for (const k of [1, -1]) {
    const S = pit.panel(116, 32, { x: k * 0.472, y: -0.277, z: 0.795, t: 6 }, { bg: '#26292b', base: '#0c0d0e', ppm: 4, name: '主警告' }),
      m = (x: number) => (k > 0 ? x : 116 - x),
      six = k > 0 ? ['FLT CONT', 'IRS', 'FUEL', 'ELEC', 'APU', 'OVHT/DET'] : ['ANTI-ICE', 'HYD', 'DOORS', 'ENG', 'OVERHEAD', 'AIR COND'],
      w = () => sim.sys.alerts;
    S.key(
      m(14),
      16,
      '',
      () => (w().some((a) => a[0] === 3) && !s.quiet ? ['FIRE', '#ffffff', 'WARN', '#ffffff'] : ['FIRE', '#7a2a22', 'WARN', '#7a2a22']),
      () => (s.quiet = true),
      { w: 23, h: 22, face: '#3a1411', tip: '主警告' },
    ).key(
      m(40),
      16,
      '',
      () =>
        w().some((a) => a[0] === 2) && !s.quiet ? ['MASTER', '#ffd27a', 'CAUTION', '#ffd27a'] : ['MASTER', '#7a5a22', 'CAUTION', '#7a5a22'],
      () => (s.quiet = true),
      { w: 23, h: 22, face: '#332610', tip: '主注意' },
    );
    six.forEach((t, i) => S.lamp(m(70 + (i % 2) * 30), 7.5 + ((i / 2) | 0) * 8.6, 28, 7.6, t, () => false));
  }
  // Forward electronic panel: two control display units with the lower display between them
  const E = pit.panel(480, 246, { x: 0, y: -0.712, z: 0.793, t: 47 }, { bg: '#5d6366', base: '#0c0d0e', ppm: 2.9, name: '飛行管理電腦' });
  E.tilt = 47;
  E.unit([2, 2, 148, 244], { cams: [16, 230], z: 0.002 })
    .unit([332, 2, 478, 244], { cams: [16, 230], z: 0.002 })
    .unit([150, 2, 330, 244], { plain: true, z: 0.002 });
  cdu(pit, E, 2, 4);
  cdu(pit, E, 332, 4);
  {
    const c = on(E, 240, 106);
    pit.screen(c.x, c.y, c.z - 0.003, 47, 0.15, 0.15, 512, pit.sq(instrumentsSystems.systemPage), { rate: 6, bezel: '#3a3e40' });
  }
  quadrant(pit, -0.782, 0.575, { c: '#8b9196' });
  B.look(st.low, 7).box(0.46, 0.42, 0.34, 0, -1.25, 0.58);
  radios(pit, W, st);
  overhead737(pit, W, st);
}
/** Radio stack behind the thrust levers: engine fire handles, then three columns of units. */
function radios(pit, W, st: { bg: string; main: string; wall: string; trim: string; seat: string; low: string }) {
  const { sim, s } = W,
    k = 0.487,
    bg = NEUTRAL,
    P = pit.panel(895 * k, 1070 * k, { x: 0, y: -0.79, z: 0.158, t: 88 }, { bg, view: [955, -115, k], ppm: 2.7, name: '電子設備中央台' });
  P.unit([957, -112, 1848, 0], { bg: '#6a6f72' });
  P.key(1010, -72, 'OVHT DET', W0, null, { w: 14, h: 9 }).toggle(1010, -28, '', () => true, null, { on: 'NORM', off: 'LOOP B' });
  [
    ['1', 1160, 0],
    ['APU', 1402, 2],
    ['2', 1644, 1],
  ].forEach(([t, x, i]) => {
    P.key(
      x,
      -52,
      '',
      (i as any) < 2
        ? () => (sim.f.engines[i].fire ? ['FIRE', '#ffffff', t, '#ffffff'] : ['', '', t, '#e9b3ae'])
        : () => ['', '', t, '#e9b3ae'],
      (i as any) < 2
        ? () => {
            W.pull(i)();
            s.fail['fire' + ((i as any) + 1)] = false;
          }
        : () => (s.apuMaster = false),
      { w: 52, h: 20, face: '#7d1d16', tip: (i as any) < 2 ? `發動機 ${(i as any) + 1} 滅火手柄` : 'APU 滅火手柄' },
    );
    const b = over(pit, P, x, -52);
    round(b.look('#a8231a', 1), 0.056, 0.012, 0.018, 0, -0.006, 0.012, 0.005, 2);
    b.look('#f3efe8', 0).box((i as any) < 2 ? 0.006 : 0.016, 0.0045, 0.0004, 0, -0.002, 0.0212);
    b.pop();
  });
  P.key(1790, -72, 'EXT TEST', W0, null, { round: true, w: 11, h: 11 }).lamp(1790, -26, 32, 9, 'L BOTTLE DISCH', () => s.fired[0]);
  for (const x of [957, 1551]) {
    const X = (v: number) => x + v,
      cap = x === 957;
    P.unit([x, 2, x + 295, 136], { bg })
      .unit([x, 138, x + 295, 271], { bg })
      .unit([x, 273, x + 295, 503], { bg })
      .unit([x, 505, x + 295, 638], { bg })
      .unit([x, 640, x + 295, 835], { bg })
      .unit([x, 837, x + 295, 952], { bg });
    const c = '#ffb27a';
    P.tall(X(17), 58, 'VHF', 3.4)
      .tall(X(280), 70, 'COMM', 3.4)
      .lcd(X(82), 43, 44, 13, () => (cap ? (sim.atc?.freq ?? '118.100') : '121.500'), { c, size: 10 })
      .lcd(X(216), 43, 44, 13, () => (cap ? (sim.atc?.standby ?? '121.500') : '118.700'), { c, size: 10 })
      .toggle(X(149), 44, 'TFR', () => true, cap ? () => sim.do('swapFreq') : null, { on: '', off: '', tip: '交換主用與備用頻率' })
      .text(X(149), 72, 'COMM TEST', 2.6)
      .key(X(149), 106, '', W0, null, { round: true, w: 9, h: 9 })
      .knob(X(56), 106, 11, '', { c: '#a9afb0', at: () => 0 })
      .knob(X(242), 106, 11, '', {
        c: '#a9afb0',
        turn: cap ? (d) => sim.do('tune', d) : undefined,
        at: () => (sim.atc?.dial ?? 0) * 0.3,
        tip: '調整備用頻率',
      });
    P.tall(X(17), 205, 'NAV', 3.4)
      .text(X(82), 152, 'ACTIVE', 3.4)
      .text(X(216), 152, 'STANDBY', 3.4)
      .lcd(X(82), 176, 44, 13, () => sim.ap.ils?.freq ?? '110.30', { c, size: 10 })
      .lcd(X(216), 176, 44, 13, () => '113.70', { c, size: 10 })
      .key(X(149), 176, 'TFR', () => ['◄►', INK], null, { w: 13, h: 8, face: '#e6e8e4' })
      .key(X(59), 238, 'TEST', W0, null, { round: true, w: 12, h: 12 })
      .knob(X(233), 236, 11, '', { c: '#a9afb0', at: () => 0 });
    P.text(X(148), 283, 'MIC SELECTOR', 2.8);
    ['VHF1', 'VHF2', 'VHF3', 'HF1', 'HF2', 'FLT', 'SVC', 'PA'].forEach((t, i) =>
      P.key(X(47 + i * 28.6), 311, '', () => [i ? '' : '▬', GREEN, '|||', '#b9b4aa'], null, { w: 12, h: 18 }).text(
        X(47 + i * 28.6),
        344,
        t,
        2.4,
      ),
    );
    for (let i = 0; i < 6; i++) small(P, X(40 + i * 43), 372, '');
    for (let i = 0; i < 5; i++) small(P, X(56 + i * 46), 412, '');
    P.toggle(X(57), 455, 'R/T', () => true, null, { on: '', off: 'I/C' })
      .toggle(X(94), 455, 'MASK', () => true, null, { on: '', off: 'BOOM' })
      .knob(X(149), 458, 9, '', {
        c: PALE,
        bar: 1,
        at: () => 0,
        legends: [
          ['V', -45],
          ['B', 0],
          ['R', 45],
        ],
      })
      .toggle(X(228), 460, 'ALT', () => true, null, { on: '', off: 'NORM' });
    P.tall(X(17), 574, 'HF', 3.4)
      .lcd(X(147), 542, 40, 14, () => '25.300', { c: '#dfe7ea', size: 10 })
      .knob(X(70), 586, 9, '', { c: '#a9afb0', at: () => 0 })
      .knob(X(224), 586, 9, 'RF SENS', { c: '#a9afb0', at: () => 0 })
      .knob(X(147), 608, 7, '', {
        c: PALE,
        bar: 1,
        at: () => -0.6,
        legends: [
          ['OFF', -60],
          ['USB', 0],
          ['AM', 60],
        ],
      });
  }
  P.knob(1059, 902, 9, 'FLOOD', { c: PALE, sweep: [-120, 120], ...W.flood }).knob(1180, 902, 9, 'PANEL', {
    c: PALE,
    sweep: [-120, 120],
    ...W.integ,
  });
  P.text(1636, 856, 'STAB TRIM', 3)
    .toggle(1636, 902, '', () => true, null, { grip: true, on: 'OVERRIDE', off: 'NORMAL' })
    .rule(1730, 845, 1730, 945)
    .key(1784, 900, 'CAB DOOR', () => ['', '', 'LOCKED', '#8b7352'], null, { w: 25, h: 18 });
  P.unit([1254, 2, 1549, 136], { bg })
    .unit([1254, 138, 1549, 271], { bg })
    .unit([1254, 273, 1549, 349], { bg })
    .unit([1254, 351, 1549, 464], { bg })
    .unit([1254, 466, 1549, 599], { bg })
    .unit([1254, 601, 1549, 758], { bg: tone(bg, 0.86) })
    .unit([1254, 760, 1549, 952], { bg });
  P.tall(1267, 70, 'CARGO', 3.2)
    .tall(1537, 65, 'FIRE', 3.2)
    .knob(1371, 44, 6, 'FWD', { c: PALE, bar: 1, at: () => 0 })
    .knob(1429, 44, 6, 'AFT', { c: PALE, bar: 1, at: () => 0 })
    .lamp(1494, 28, 26, 13, 'DETECTOR FAULT', () => false)
    .key(1371, 100, '', () => ['ARMED', '#4c5154', 'FWD', '#5c2a26'], null, { w: 19, h: 18 })
    .key(1429, 100, '', () => ['ARMED', '#4c5154', 'AFT', '#5c2a26'], null, { w: 19, h: 18 })
    .key(1494, 100, 'DISCH', () => ['DISCH', '#5a4a26'], null, { w: 23, h: 21, cover: undefined })
    .key(1312, 104, 'TEST', W0, null, { round: true, w: 11, h: 11 });
  P.text(1402, 146, 'MODE', 2.8);
  [
    ['TEST', 1318],
    ['WX', 1360],
    ['WX+T', 1445],
    ['MAP', 1487],
  ].forEach(([t, x], i) =>
    P.key(x, 159, '', () => [t, i === 1 && s.wxr ? GREEN : WHITE], i ? () => (s.wxr = !s.wxr) : null, { w: 13, h: 8, tip: '氣象雷達' }),
  );
  P.knob(1311, 207, 11, '', { c: '#a9afb0', at: () => 0.3 })
    .text(1311, 240, 'GAIN', 2.8)
    .knob(1494, 207, 11, '', { c: '#a9afb0', at: () => 0 })
    .text(1494, 240, 'TILT', 2.8)
    .key(1361, 255, '', () => ['IDNT', WHITE], null, { w: 13, h: 7 })
    .key(1445, 255, '', () => ['STAB', WHITE], null, { w: 13, h: 7 });
  P.text(1402, 285, 'SELCAL', 2.8);
  ['VHF1', 'VHF2', 'VHF3', 'HF1', 'HF2'].forEach((t, i) => P.key(1319 + i * 42, 312, '', () => ['', '', t, WHITE], null, { w: 14, h: 10 }));
  P.text(1402, 338, 'PRESS TO RESET', 2.6);
  P.tall(1265, 410, 'ATC', 3)
    .tall(1540, 410, 'TCAS', 3)
    .lcd(1402, 399, 36, 19, () => sim.squawk ?? '2000', { c: '#dfe7ea', size: 12 })
    .knob(1346, 443, 8, '', { c: '#a9afb0', at: () => 0 })
    .knob(1458, 443, 8, '', { c: '#a9afb0', at: () => 0 })
    .key(1402, 446, 'IDENT', W0, () => sim.do('ident'), { round: true, w: 8, h: 8, tip: 'IDENT 識別' })
    .knob(1498, 390, 7.4, '', {
      c: PALE,
      bar: 1,
      at: () => (s.tcas ? 0.9 : -0.9),
      push: () => (s.tcas = !s.tcas),
      legends: [
        ['STBY', -70],
        ['TA', 0],
        ['TA/RA', 60],
      ],
      ls: 2.3,
      tip: 'TCAS 模式',
    })
    .toggle(1290, 400, 'XPNDR', () => true, null, { on: '1', off: '2' });
  P.text(1334, 479, 'ADF 1', 3)
    .text(1469, 479, 'ADF 2', 3)
    .lcd(1336, 503, 42, 15, () => '350.0', { c: '#dfe7ea', size: 10 })
    .lcd(1469, 503, 42, 15, () => '388.0', { c: '#dfe7ea', size: 10 })
    .knob(1312, 565, 10, '', { c: '#a9afb0', at: () => 0 })
    .knob(1491, 565, 10, '', { c: '#a9afb0', at: () => 0 })
    .knob(1366, 565, 6, '', { c: '#a9afb0', at: () => 0 })
    .knob(1438, 565, 6, '', { c: '#a9afb0', at: () => 0 })
    .text(1402, 551, 'ADF', 2.6)
    .text(1402, 565, 'ANT', 2.6)
    .text(1402, 580, 'OFF', 2.6);
  P.plate(1318, 772, 82, 26, '#101213').text(1402, 779, 'RUDDER TRIM', 2.8).rule(1330, 800, 1474, 800);
  for (let i = -3; i <= 3; i++) P.text(1402 + i * 24, 790, String(Math.abs(i * 5)), 3).rule(1402 + i * 24, 795, 1402 + i * 24, 801);
  P.text(1350, 816, 'LEFT', 2.6)
    .text(1454, 816, 'RIGHT', 2.6)
    .knob(1462, 888, 20, '', {
      c: '#d8dad6',
      at: () => sim.f.controls.yaw * 1.2,
      legends: [
        ['NOSE\nLEFT', -50],
        ['NOSE\nRIGHT', 50],
      ],
      ls: 2.6,
    })
    .text(1312, 832, 'AILERON', 2.8)
    .toggle(1306, 896, 'LEFT WING DN', () => true, null, { grip: true, on: '', off: '' })
    .toggle(1348, 896, '', () => true, null, { grip: true, on: '', off: '' })
    .rule(1372, 832, 1372, 945);
  body(pit, P, 0.218, st.low);
}
/** Overhead of the 737: five columns of units; pale plates carry the system diagrams. */
function overhead737(pit, W, st: { bg: string; main: string; wall: string; trim: string; seat: string; low: string }) {
  const { sim, s, L, flip } = W,
    k = 0.452,
    bg = st.bg,
    P = pit.panel(1430 * k, 1450 * k, { x: 0, y: 0.43, z: 0.186, t: -78 }, { bg, view: [0, 70, k], ppm: 2.8, name: '前頂板' });
  housing(pit, P);
  const lamps = (x: number, y: number, l, o: { n?: number } = {}) =>
      l.forEach(([t, f, c], i) =>
        P.lamp(x + (i % (o.n ?? 9)) * 60, y + ((i / (o.n ?? 9)) | 0) * 32, 26, 13.4, t, f ?? (() => false), c ?? AMBER),
      ),
    sw = (x: number | string | number, y: number, l: string | string | number, g, a, o?) => P.toggle(x, y, l, g, a, { ls: 2.8, ...o }),
    kn = (x: number | string | number, y: number, r: number, l: string | string | number, o) =>
      P.knob(x, y, r, l, { c: PALE, bar: 2, at: () => 0, ls: 2.6, ...o }),
    T = () => true;
  P.unit([2, 72, 320, 512])
    .unit([2, 516, 320, 846], { bg: tone(bg, 1.06) })
    .unit([2, 850, 320, 1024], { cams: [866] })
    .unit([4, 1030, 318, 1350], { bg: PALE, z: 0.0036 });
  P.unit([324, 72, 641, 380])
    .unit([324, 384, 641, 610])
    .unit([324, 614, 641, 846])
    .unit([324, 850, 641, 922], { cams: [] })
    .unit([328, 926, 638, 1190], { bg: PALE, z: 0.0036 })
    .unit([324, 1194, 641, 1352]);
  P.unit([645, 72, 785, 1352], { cams: [84, 236, 1336] })
    .unit([789, 72, 1105, 374])
    .unit([789, 378, 1105, 554])
    .unit([789, 558, 1105, 726])
    .unit([793, 642, 1103, 724], { bg: PALE, z: 0.0036, cams: [] })
    .unit([789, 730, 1105, 864])
    .unit([789, 868, 1105, 984])
    .unit([789, 988, 1105, 1352])
    .unit([1109, 72, 1428, 444])
    .unit([1109, 448, 1428, 482], { cams: [] })
    .unit([1114, 485, 1426, 880], { bg: PALE, z: 0.0036 })
    .unit([1109, 884, 1428, 918], { cams: [] })
    .unit([1109, 922, 1428, 1300])
    .unit([1109, 1304, 1428, 1352], { cams: [] });
  P.unit(
    [
      [92, 1356],
      [1340, 1356],
      [1340, 1408],
      [1090, 1518],
      [340, 1518],
      [92, 1408],
    ],
    { cams: [1370], bg: tone(bg, 0.96) },
  );
  // Flight controls
  P.text(98, 86, 'FLT CONTROL', 3.4).text(250, 86, 'STANDBY HYD', 3.2);
  sw(70, 165, 'A', T, null, { grip: true, on: 'STBY RUD', off: 'ON' });
  sw(128, 165, 'B', T, null, { grip: true, on: 'STBY RUD', off: 'ON' });
  lamps(250, 112, [['LOW QUANTITY'], ['LOW PRESSURE'], ['STBY RUD ON']], { n: 1 });
  lamps(67, 246, [
    ['LOW PRESSURE', () => !s.hyd[0]],
    ['LOW PRESSURE', () => !s.hyd[1]],
  ]);
  P.text(98, 281, 'SPOILER', 3.2);
  sw(70, 340, 'A', T, null, { grip: true });
  sw(128, 340, 'B', T, null, { grip: true });
  P.key(202, 255, 'ALTERNATE FLAPS', W0, null, { cover: 'red', w: 14, h: 26 });
  sw(270, 266, '', T, null, { on: 'UP', off: 'DOWN' });
  lamps(240, 336, [['FEEL DIFF'], ['SPEED TRIM'], ['MACH TRIM'], ['AUTO SLAT']], { n: 1 });
  P.text(98, 410, 'YAW DAMPER', 3.2);
  lamps(98, 434, [['YAW DAMPER']]);
  sw(98, 482, '', T, null);
  P.text(160, 528, 'NAVIGATION', 3.4)
    .text(160, 708, 'DISPLAYS', 3.4)
    .rule(24, 528, 120, 528)
    .rule(200, 528, 298, 528)
    .rule(24, 708, 126, 708)
    .rule(196, 708, 298, 708);
  sw(76, 578, 'VHF NAV', T, null, { on: 'BOTH 1', off: 'NORMAL' });
  sw(242, 578, 'IRS', T, null, { on: 'BOTH L', off: 'NORMAL' });
  sw(242, 660, 'FMC', T, null, { on: 'BOTH L', off: 'NORMAL' });
  kn(78, 788, 11, 'SOURCE', {
    legends: [
      ['ALL 1', -45],
      ['AUTO', 0],
      ['ALL 2', 45],
    ],
  });
  sw(242, 784, 'CONTROL PANEL', T, null, { on: 'BOTH 1', off: 'NORMAL' });
  // Fuel
  lamps(
    60,
    874,
    [
      ['ENG VALVE\nCLOSED', () => !s.master[0], '#6fb7ff'],
      ['SPAR VALVE\nCLOSED', () => !s.master[0], '#6fb7ff'],
    ],
    { n: 1 },
  );
  lamps(
    258,
    874,
    [
      ['ENG VALVE\nCLOSED', () => !s.master[1], '#6fb7ff'],
      ['SPAR VALVE\nCLOSED', () => !s.master[1], '#6fb7ff'],
    ],
    { n: 1 },
  );
  gauge(
    pit,
    P,
    160,
    916,
    -78,
    0.054,
    dialFace(['-40', '-20', '0', '20', '40'], () => 0.62, 'FUEL\nTEMP °C'),
  );
  lamps(62, 1012, [['FILTER BYPASS']]);
  lamps(258, 1012, [['FILTER BYPASS']]);
  lamps(160, 1012, [['VALVE OPEN', null, '#6fb7ff']]);
  P.ink = INK;
  P.rule(48, 1036, 48, 1220)
    .rule(272, 1036, 272, 1220)
    .rule(48, 1070, 130, 1070, 130, 1112)
    .rule(272, 1070, 190, 1070, 190, 1112)
    .text(160, 1042, 'CROSS  FEED', 3.2)
    .knob(160, 1078, 8, '', { c: '#25292b', bar: 1, at: () => 1.57 })
    .text(160, 1170, 'FUEL PUMPS', 3.2);
  lamps(130, 1132, [
    ['LOW PRESS', () => !s.pumps[0]],
    ['LOW PRESS', () => !s.pumps[1]],
  ]);
  lamps(48, 1254, [
    ['LOW PRESS', () => !s.pumps[0]],
    ['LOW PRESS', () => !s.pumps[0]],
  ]);
  lamps(204, 1254, [
    ['LOW PRESS', () => !s.pumps[1]],
    ['LOW PRESS', () => !s.pumps[1]],
  ]);
  [
    ['AFT', 45, 0],
    ['FWD', 112, 0],
    ['FWD', 203, 1],
    ['AFT', 270, 1],
  ].forEach(([t, x, i], j) =>
    sw(x, 1312, t, () => s.pumps[i], W.pumps, { id: j ? undefined : 'pumps', on: 'OFF', off: 'ON', tip: '燃油泵 ' + t }),
  );
  sw(130, 1196, 'L CTR', () => s.pumps[0], W.pumps, { on: '', off: '', tip: '燃油泵' });
  sw(190, 1196, 'R CTR', () => s.pumps[1], W.pumps, { on: '', off: '', tip: '燃油泵' });
  P.ink = null;
  // Electrics
  P.text(394, 78, 'EVACUATION', 2.8);
  lamps(395, 98, [['EVAC']]);
  P.key(395, 138, 'HORN CUTOUT', W0, null, { round: true, w: 8, h: 8, ls: 2.4 });
  sw(472, 112, '', T, null);
  {
    const b = over(pit, P, 560, 116);
    b.look('#1a1d1f', 0).lathe(
      [
        [0.002, 0.015],
        [0.008, 0.014],
        [0.009, 0.009],
        [0.004, 0.006],
      ],
      26,
    );
    b.pop();
  }
  P.text(416, 179, 'DC AMPS', 2.8)
    .text(534, 179, 'CPS FREQ', 2.8)
    .plate(368, 192, 102, 50, '#1b1e20')
    .lcd(420, 222, 34, 13, () => (s.dc ? (s.ac ? '18' : '-6') : ''), { c: '#ffb27a' })
    .lcd(540, 222, 34, 13, () => (s.ac ? '400' : ''), { c: '#ffb27a' })
    .lcd(405, 276, 26, 13, W.volts, { c: '#ffb27a' })
    .lcd(482, 276, 26, 13, () => (s.ac ? '42' : ''), { c: '#ffb27a' })
    .lcd(556, 276, 26, 13, () => (s.ac ? '115' : ''), { c: '#ffb27a' })
    .text(406, 318, 'DC VOLTS', 2.8)
    .text(482, 318, 'AC AMPS', 2.8)
    .text(556, 318, 'AC VOLTS', 2.8);
  lamps(400, 354, [['BAT\nDISCHARGE', () => s.dc && !s.ac], ['TR UNIT'], ['ELEC']]);
  P.key(598, 346, 'MAINT', W0, null, { round: true, w: 9, h: 9 });
  P.rule(336, 390, 630, 390).rule(471, 398, 471, 596);
  kn(400, 458, 12, '', {
    legends: [
      ['TEST', -110],
      ['STBY', -74],
      ['BAT BUS', -40],
      ['BAT', -8],
      ['AUX', 24],
      ['TR1', 56],
      ['TR2', 88],
    ],
    at: () => -0.14,
  });
  kn(560, 458, 12, '', {
    legends: [
      ['STBY', -90],
      ['GRD', -58],
      ['GEN1', -26],
      ['APU', 6],
      ['GEN2', 38],
      ['INV', 70],
    ],
    at: () => 0.1,
  });
  sw(388, 546, 'BAT', () => s.bat, flip(s, 'bat'), { id: 'bat', grip: true, on: 'OFF', off: 'ON', tip: '電瓶' });
  sw(526, 538, 'GALLEY', T, null, { dark: true, on: 'OFF', off: 'ON' });
  P.text(440, 546, 'DC', 3).text(590, 546, 'AC', 3);
  lamps(388, 674, [['DRIVE', () => !sim.f.engines[0].run]]);
  lamps(482, 644, [['STANDBY\nPWR OFF', () => !s.dc]]);
  lamps(578, 674, [['DRIVE', () => !sim.f.engines[1].run]]);
  P.text(482, 684, 'STANDBY POWER', 3);
  sw(482, 720, '', T, null, { grip: true, on: '', off: 'AUTO' });
  P.key(386, 776, 'DISCONNECT', W0, null, { cover: 'red', w: 17, h: 34 }).key(578, 776, 'DISCONNECT', W0, null, {
    cover: 'red',
    w: 17,
    h: 34,
  });
  lamps(482, 866, [['GRD POWER\nAVAILABLE', () => s.extAvail && sim.f.onGround && s.dc, '#6fb7ff']]);
  sw(482, 908, 'GRD PWR', () => s.ext, W.extAct, { id: 'ext', on: '', off: 'ON', tip: '地面電源' });
  P.ink = INK;
  P.text(482, 974, 'BUS TRANS', 3);
  sw(470, 1006, '', T, null, { grip: true, on: '', off: 'AUTO' });
  P.rule(376, 1088, 376, 1116)
    .rule(588, 1088, 588, 1116)
    .rule(440, 1116, 466, 1116, 466, 1040, 404, 1040)
    .rule(526, 1116, 498, 1116, 498, 1040, 560, 1040);
  lamps(
    376,
    1006,
    [
      ['TRANSFER\nBUS OFF', () => !s.ac],
      ['SOURCE OFF', () => !s.ac],
      ['GEN OFF\nBUS', () => !sim.f.engines[0].run, '#6fb7ff'],
    ],
    { n: 1 },
  );
  lamps(
    588,
    1006,
    [
      ['TRANSFER\nBUS OFF', () => !s.ac],
      ['SOURCE OFF', () => !s.ac],
      ['GEN OFF\nBUS', () => !sim.f.engines[1].run, '#6fb7ff'],
    ],
    { n: 1 },
  );
  lamps(482, 1066, [['APU GEN\nOFF BUS', () => s.apu > 0.95 && !s.apuGen, '#6fb7ff']]);
  sw(376, 1140, 'GEN 1', () => s.gen[0], W.at(s.gen, 0)[1], { id: 'gen', on: 'OFF', off: '' });
  sw(438, 1140, 'APU GEN', () => s.apuGen, flip(s, 'apuGen'), { on: 'OFF', off: '' });
  sw(526, 1140, 'APU GEN', () => s.apuGen, flip(s, 'apuGen'), { on: 'OFF', off: '' });
  sw(588, 1140, 'GEN 2', () => s.gen[1], W.at(s.gen, 1)[1], { on: 'OFF', off: '' });
  P.ink = null;
  lamps(382, 1210, [['MAINT'], ['LOW OIL\nPRESSURE'], ['FAULT'], ['OVER SPEED']]);
  gauge(
    pit,
    P,
    412,
    1286,
    -78,
    0.05,
    dialFace(['0', '2', '4', '6', '8', '10'], (m) => m.sys.apu * 0.42, 'EGT\n°C x100'),
  );
  const wiper = {
    legends: [
      ['PARK', -20],
      ['INT', 20],
      ['LOW', 60],
      ['HIGH', 100],
    ],
    push: () => (s.wipers = (s.wipers + 1) % 3),
    turn: () => (s.wipers = (s.wipers + 1) % 3),
    at: () => [-0.35, 1.05, 1.75][s.wipers],
    tip: '雨刷',
  };
  kn(558, 1296, 13, 'L WIPER', { ...wiper, id: 'wiper' });
  kn(714, 1296, 13, 'R WIPER', wiper);
  // Third column
  {
    const b = over(pit, P, 715, 166);
    b.look('#0c0e0f', 0).quad([-0.013, -0.017, 0.0026], [0.013, -0.017, 0.0026], [0.008, 0.016, 0.0026], [-0.008, 0.016, 0.0026]);
    b.pop();
  }
  P.rule(650, 246, 780, 246);
  kn(714, 322, 12, 'CIRCUIT BREAKER', { sweep: [-120, 100], at: () => 0.6 });
  kn(714, 440, 12, 'PANEL', { sweep: [-120, 100], at: W.integ.at, turn: W.integ.turn, tip: '面板背光亮度' });
  P.rule(650, 516, 780, 516).text(714, 536, 'LAVATORY', 3);
  lamps(714, 566, [['LAV SMOKE']]);
  P.rule(650, 602, 780, 602).text(714, 620, 'EQUIP COOLING', 2.9);
  sw(680, 664, 'SUPPLY', T, null, { on: 'NORM', off: 'ALTN' });
  sw(748, 664, 'EXHAUST', T, null, { on: 'NORM', off: 'ALTN' });
  lamps(684, 712, [['OFF'], ['OFF']]);
  P.rule(650, 748, 780, 748).text(714, 764, 'EMER EXIT LIGHTS', 2.9);
  lamps(674, 840, [['NOT\nARMED']]);
  sw(730, 830, '', T, null, { grip: true, on: 'OFF', off: 'ON' });
  P.rule(650, 882, 780, 882);
  sw(680, 950, 'NO\nSMOKING', () => s.smoke, flip(s, 'smoke'), { on: 'OFF', off: 'ON' });
  sw(748, 950, 'FASTEN\nBELTS', () => s.belts, W.belts, { id: 'belts', on: 'OFF', off: 'ON', tip: '安全帶指示燈' });
  P.key(682, 1066, 'ATTEND', W0, W.chime, { round: true, w: 11, h: 11 }).key(748, 1066, 'GRD CALL', W0, W.chime, {
    round: true,
    w: 11,
    h: 11,
  });
  lamps(690, 1124, [['CALL', null, '#6fb7ff']]);
  P.rule(650, 1150, 780, 1150);
  // Heat, anti-ice and hydraulics
  lamps(852, 100, [['OVERHEAT'], ['OVERHEAT']], { n: 2 });
  lamps(982, 100, [['OVERHEAT'], ['OVERHEAT']], { n: 2 });
  lamps(852, 132, [
    ['ON', T, '#58d67a'],
    ['ON', T, '#58d67a'],
  ]);
  lamps(982, 132, [
    ['ON', T, '#58d67a'],
    ['ON', T, '#58d67a'],
  ]);
  P.text(948, 160, 'WINDOW HEAT', 3.2);
  [
    ['SIDE', 840],
    ['FWD', 893],
    ['OVHT', 948],
    ['FWD', 1008],
    ['SIDE', 1062],
  ].forEach(([t, x]) => sw(x, 192, '', T, null, { on: t, off: 'ON' }));
  sw(916, 268, 'PROBE HEAT\nA', () => s.probe, flip(s, 'probe'), { id: 'pitot', on: 'OFF', off: 'ON', tip: '探頭加溫' });
  sw(984, 268, 'PROBE HEAT\nB', () => s.probe, flip(s, 'probe'), { on: 'OFF', off: 'ON', tip: '探頭加溫' });
  const pit1 = () => !s.probe;
  lamps(
    855,
    242,
    [
      ['CAPT PITOT', pit1],
      ['L ELEV PITOT', pit1],
      ['L ALPHA\nVANE', pit1],
      ['TEMP PROBE', pit1],
    ],
    { n: 1 },
  );
  lamps(
    1042,
    242,
    [
      ['F/O PITOT', pit1],
      ['R ELEV PITOT', pit1],
      ['R ALPHA\nVANE', pit1],
      ['AUX PITOT', pit1],
    ],
    { n: 1 },
  );
  P.key(948, 354, 'TAT TEST', W0, null, { round: true, w: 10, h: 10 });
  lamps(848, 454, [
    ['VALVE OPEN', () => s.wingIce, '#6fb7ff'],
    ['VALVE OPEN', () => s.wingIce, '#6fb7ff'],
  ]);
  lamps(
    984,
    422,
    [
      ['COWL\nANTI-ICE'],
      ['COWL\nANTI-ICE'],
      ['COWL VALVE\nOPEN', () => s.engIce[0], '#6fb7ff'],
      ['COWL VALVE\nOPEN', () => s.engIce[1], '#6fb7ff'],
    ],
    { n: 2 },
  );
  sw(880, 514, 'WING ANTI ICE', () => s.wingIce, flip(s, 'wingIce'), { on: 'OFF', off: 'ON' });
  P.rule(948, 480, 948, 544);
  for (const [i, x] of [
    [0, 988],
    [1, 1048],
  ])
    sw(
      x,
      514,
      `ENG ${i + 1}`,
      () => s.engIce[i],
      () => (s.engIce[i] = !s.engIce[i]),
      { id: i ? undefined : 'engIce', on: 'OFF', off: 'ON', tip: `發動機 ${i + 1} 防冰` },
    );
  lamps(914, 592, [['OVERHEAT']]);
  lamps(987, 592, [['OVERHEAT']]);
  lamps(854, 624, [
    ['LOW PRESS', () => !sim.f.engines[0].run],
    ['LOW PRESS', () => !s.hyd[1]],
  ]);
  lamps(988, 624, [
    ['LOW PRESS', () => !sim.f.engines[1].run],
    ['LOW PRESS', () => !s.hyd[0]],
  ]);
  P.ink = INK;
  [
    ['ENG1', 850, 0],
    ['ELEC2', 909, 1],
    ['ENG2', 987, 2],
    ['ELEC1', 1046, 0],
  ].forEach(([t, x, i]) => sw(x, 690, t, W.hyd(i)[0], W.hyd(i)[1], { on: '', off: '', tip: '液壓泵 ' + t }));
  P.text(948, 716, 'HYD PUMPS', 3);
  P.ink = null;
  [
    ['FWD ENTRY', 914, 750],
    ['FWD SERVICE', 972, 750],
    ['AIRSTAIR', 914, 782],
    ['EQUIP', 972, 782],
    ['L OVERWING', 854, 814],
    ['R OVERWING', 1031, 782],
    ['FWD CARGO', 914, 814],
    ['AFT CARGO', 972, 814],
    ['AFT ENTRY', 914, 846],
    ['AFT SERVICE', 972, 846],
    ['OVERWING', 1031, 814],
  ].forEach(([t, x, y]) => P.lamp(x, y, 26, 13.4, t, () => s.doors?.some?.(Boolean) && t === 'FWD ENTRY'));
  P.text(948, 880, 'COCKPIT VOICE RECORDER', 2.7);
  for (const [x, t] of [
    [853, 'STATUS'],
    [930, 'ERASE'],
    [987, 'TEST'],
    [1044, 'HEADPHONE'],
  ])
    P.key(x, 916, t, W0, null, { round: true, w: 10, h: 10, ls: 2.5 });
  gauge(
    pit,
    P,
    910,
    1082,
    -78,
    0.076,
    dialFace(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], (m) => m.f.altitude / FT / 50000, 'CABIN ALT\nDIFF PRESS', 0, 5.65),
  );
  P.key(1052, 1080, 'ALT\nHORN\nCUTOUT', W0, null, { round: true, w: 11, h: 11 });
  gauge(
    pit,
    P,
    908,
    1266,
    -78,
    0.056,
    dialFace(['4', '2', '1', '0', '1', '2', '4'], (m) => 0.5 + clamp((m.f.v?.[1] ?? 0) / 100, -0.4, 0.4), 'CABIN\nCLIMB'),
  );
  P.plate(790, 1220, 26, 18, '#0c0e0f').text(818, 1240, 'PRESS DIFF\nLIMIT: TAKEOFF\n& LDG .125 PSI', 1.9);
  // Air
  P.text(1198, 96, 'VOICE\nRECORDER', 2.8);
  sw(1272, 100, '', T, null, { on: 'AUTO', off: 'ON' });
  gauge(
    pit,
    P,
    1188,
    200,
    -78,
    0.054,
    dialFace(['0', '20', '40', '60', '80', '100'], () => 0.22, 'TEMP °C'),
  );
  kn(1356, 226, 12, 'AIR TEMP', {
    legends: [
      ['CONT', -110],
      ['FWD', -70],
      ['AFT', -34],
      ['CAB', 0],
      ['PACK R', 40],
      ['L', 80],
    ],
  });
  sw(1262, 272, 'TRIM AIR', T, null, { on: 'OFF', off: 'ON' });
  lamps(1182, 324, [['ZONE TEMP']]);
  lamps(1270, 324, [['ZONE TEMP']]);
  lamps(1358, 324, [['ZONE TEMP']]);
  [
    ['CONT CAB', 1182],
    ['FWD CAB', 1270],
    ['AFT CAB', 1358],
  ].forEach(([t, x], i) => kn(x, 396, 11, t, { sweep: [-130, 130], at: () => i * 0.5 - 0.2 }));
  lamps(1182, 465, [
    ['DUAL BLEED', () => s.apuBleed && (sim.f.engines[0].run || sim.f.engines[1].run)],
    ['RAM DOOR', null, '#6fb7ff'],
  ]);
  lamps(1360, 465, [['RAM DOOR', null, '#6fb7ff']]);
  P.ink = INK;
  sw(1172, 520, 'L RECIRC FAN', T, null, { on: 'OFF', off: 'AUTO' });
  sw(1374, 520, 'R RECIRC FAN', T, null, { on: 'OFF', off: 'AUTO' });
  gauge(
    pit,
    P,
    1270,
    568,
    -78,
    0.056,
    dialFace(
      ['0', '20', '40', '60', '80'],
      (m) => (m.sys.apuBleed && m.sys.apu > 0.9 ? 0.45 : m.f.engines[0].run ? 0.52 : 0),
      'DUCT\nPRESS',
    ),
  );
  P.key(1382, 592, 'OVHT TEST', W0, null, { round: true, w: 10, h: 10 });
  P.rule(1160, 692, 1384, 692).rule(1160, 692, 1160, 816, 1248, 816).rule(1384, 692, 1384, 816);
  sw(1160, 670, 'L PACK', () => s.packs[0], W.at(s.packs, 0)[1], { id: 'packs', on: 'OFF', off: 'AUTO' });
  sw(1384, 670, 'R PACK', () => s.packs[1], W.at(s.packs, 1)[1], { on: 'OFF', off: 'AUTO' });
  sw(1274, 690, 'ISOLATION VALVE', T, null, { on: 'CLOSE', off: 'OPEN' });
  lamps(1204, 720, [['PACK'], ['WING-BODY\nOVERHEAT'], ['BLEED\nTRIP OFF']], { n: 1 });
  lamps(1336, 720, [['PACK'], ['WING-BODY\nOVERHEAT'], ['BLEED\nTRIP OFF']], { n: 1 });
  P.key(1272, 776, 'TRIP RESET', W0, null, { round: true, w: 10, h: 10 });
  sw(1160, 836, 'BLEED 1', () => s.bleed[0], W.at(s.bleed, 0)[1], { on: 'OFF', off: 'ON' });
  sw(1254, 836, 'APU BLEED', () => s.apuBleed, flip(s, 'apuBleed'), { id: 'apuBleed', on: 'OFF', off: 'ON' });
  sw(1384, 836, 'BLEED 2', () => s.bleed[1], W.at(s.bleed, 1)[1], { on: 'OFF', off: 'ON' });
  P.ink = null;
  lamps(1182, 901, [['AUTO FAIL'], ['OFF SCHED\nDESCENT'], ['ALTN', null, '#58d67a'], ['MANUAL', null, '#58d67a']]);
  P.text(1198, 940, 'FLT ALT', 3)
    .lcd(1198, 966, 40, 13, () => `${Math.round((sim.plan?.cruise ?? 0) / FT / 100) * 100 || 5000}`, { c: '#ffb27a' })
    .knob(1204, 1054, 11, '', { c: PALE, at: () => 0 })
    .text(1198, 1104, 'LAND ALT', 3)
    .lcd(1198, 1128, 40, 13, () => '00050', { c: '#ffb27a' })
    .knob(1204, 1210, 10, '', { c: PALE, at: () => 0 })
    .rule(1286, 930, 1286, 1250)
    .text(1354, 940, 'MANUAL', 3);
  gauge(
    pit,
    P,
    1352,
    998,
    -78,
    0.024,
    dialFace(['C', '', 'O'], () => 0.3, '', -1, 1),
  );
  sw(1356, 1092, 'VALVE', T, null, { on: 'CLOSE', off: 'OPEN' });
  P.rule(1290, 1130, 1420, 1130);
  kn(1350, 1212, 12, '', {
    legends: [
      ['AUTO', -40],
      ['ALTN', 0],
      ['MAN', 40],
    ],
    at: () => -0.7,
  });
  P.plate(1128, 1310, 126, 14, '#0c0e0f').text(1268, 1326, 'CAB ALT    LAND ALT   2000   4000   6000   8000', 2.6);
  // Bottom row: lights, APU and engine start
  P.text(242, 1374, 'LANDING', 3);
  [
    ['L', 160],
    ['R', 212],
    ['L', 264],
    ['R', 318],
  ].forEach(([t, x], i) =>
    sw(x, 1410, '', () => L.landing, flip(L, 'landing'), { on: 'OFF', off: t + ' ON', id: i ? undefined : 'landing', tip: '落地燈' }),
  );
  [
    ['RUNWAY\nTURNOFF', 386],
    ['', 438],
  ].forEach(([t, x]) => sw(x, 1414, t, () => L.taxi, flip(L, 'taxi'), { on: 'OFF', off: 'ON', tip: '跑道脫離燈' }));
  sw(492, 1414, 'TAXI', () => L.taxi, flip(L, 'taxi'), { id: 'taxi', on: 'OFF', off: 'ON', tip: '滑行燈' });
  P.rule(528, 1362, 528, 1514).rule(605, 1362, 605, 1514).rule(982, 1362, 982, 1514);
  sw(
    562,
    1440,
    'APU',
    () => s.apuMaster,
    () => {
      s.apuMaster = !s.apuMaster;
      if (s.apuMaster) s.apuStart = true;
    },
    { id: 'apuMaster', on: 'OFF', off: 'START', tip: 'APU 開關' },
  );
  P.key(
    562,
    1484,
    '',
    () => [s.apu > 0.95 ? 'AVAIL' : '', GREEN, s.apuStart && s.apu < 0.95 ? 'START' : '', CYAN],
    () => {
      s.apuMaster = s.apuStart = true;
    },
    { id: 'apuStart', w: 17, h: 10, tip: 'APU 啟動' },
  );
  P.text(790, 1374, 'ENGINE START', 3.2);
  for (const [i, x] of [
    [0, 678],
    [1, 902],
  ])
    kn(x, 1434, 14, '', {
      push: () => {
        s.mode = 1;
        if (!sim.f.engines[i].run) s.starting[i] = !s.starting[i];
      },
      at: () => (s.starting[i] ? -0.9 : -0.25),
      legends: [
        ['GRD', -52],
        ['OFF', -16],
        ['CONT', 20],
        ['FLT', 54],
      ],
      id: i ? undefined : 'mode',
      tip: `發動機 ${i + 1} 起動機`,
    });
  sw(790, 1424, 'BOTH', T, null, { on: '', off: '' });
  P.text(752, 1424, 'IGN L', 2.6).text(828, 1424, 'IGN R', 2.6);
  [
    ['LOGO', 'logo', 1052],
    ['POSITION', 'nav', 1112],
    ['STROBE', 'strobe', 1160],
    ['ANTI\nCOLLISION', 'beacon', 1208],
    ['WING', 'wing', 1254],
    ['WHEEL\nWELL', 'wing', 1300],
  ].forEach(([t, q, x], i) =>
    sw(x, 1412, t, () => L[q], flip(L, q), {
      id: i === 5 ? undefined : q,
      on: 'OFF',
      off: 'ON',
      ls: 2.5,
      tip: (t as any).replace('\n', ' '),
    }),
  );
  // Aft overhead: inertial units, leading edge lights, oxygen, dome
  const A = pit.panel(1430 * k, 400, { x: 0, y: 0.503, z: -0.37, t: -88 }, { bg, ppm: 2.6, name: '後頂板' }),
    w = 1430 * k;
  housing(pit, A);
  A.unit([1, 1, 214, 190])
    .unit([1, 193, 214, 399])
    .unit([217, 1, 430, 150])
    .unit([217, 153, 430, 399])
    .unit([433, 1, w - 1, 130])
    .unit([433, 133, w - 1, 266])
    .unit([433, 269, w - 1, 399]);
  const t2 = (
    x: number,
    y: number,
    l: string,
    g,
    a,
    o: { on: string; off: string } | { on: string; off: string; tip: string } | { grip: boolean; on: string; off: string },
  ) => A.toggle(x, y, l, g, a, { ls: 2.8, ...o });
  A.text(107, 12, 'IRS DISPLAY', 3.4)
    .lcd(107, 34, 110, 18, () => (s.irs >= 1 ? 'N25 04.7  E121 14.0' : s.irsOn ? `ALIGN  ${Math.ceil((1 - s.irs) * 7)}` : ''), {
      c: '#ffb27a',
      size: 9,
    })
    .knob(52, 84, 11, 'DSPL SEL', {
      c: PALE,
      bar: 1,
      at: () => 0,
      legends: [
        ['TEST', -80],
        ['TK/GS', -40],
        ['PPOS', 0],
        ['WIND', 40],
        ['HDG', 80],
      ],
    })
    .knob(52, 138, 9, 'SYS DSPL', {
      c: PALE,
      bar: 1,
      at: () => -0.6,
      legends: [
        ['L', -40],
        ['R', 40],
      ],
    });
  [...'123456789']
    .concat('ENT', '0', 'CLR')
    .forEach((t, i) => A.key(124 + (i % 3) * 26, 76 + ((i / 3) | 0) * 24, '', () => ['', '', t, WHITE], null, { w: 19, h: 17 }));
  for (const [x, t] of [
    [62, 'L'],
    [152, 'R'],
  ]) {
    A.lamp(x, 212, 26, 10, 'ALIGN', () => s.irsOn && s.irs < 1, '#ffffff')
      .lamp((x as any) + 30, 212, 26, 10, 'ON DC', () => s.irsOn && !s.ac)
      .lamp(x, 225, 26, 10, 'FAULT', () => false)
      .lamp((x as any) + 30, 225, 26, 10, 'DC FAIL', () => false)
      .knob((x as any) + 12, 276, 13, `IRS ${t}`, {
        c: PALE,
        bar: 2,
        ...W.irs,
        id: t === 'L' ? 'irs' : undefined,
        at: () => (s.irsOn ? 0.35 : -1),
        legends: [
          ['OFF', -58],
          ['ALIGN', -18],
          ['NAV', 20],
          ['ATT', 58],
        ],
      });
  }
  A.text(107, 330, 'PSEU', 3.2)
    .lamp(107, 345, 34, 13, 'PSEU', () => false)
    .text(107, 368, 'SERVICE INTERPHONE', 2.8);
  t2(107, 386, '', T, null, { on: '', off: '' });
  A.text(323, 12, 'LE DEVICES', 3.4);
  for (let i = 0; i < 12; i++)
    A.lamp(
      236 + (i % 6) * 35,
      40 + ((i / 6) | 0) * 40 + (i % 6 > 1 && i % 6 < 4 ? 14 : 0),
      24,
      9,
      i % 2 ? 'EXT' : 'TRANSIT',
      () => sim.f.flap > 0.9 && i % 2,
      '#58d67a',
    );
  A.key(323, 132, 'TEST', W0, null, { round: true, w: 11, h: 11 });
  {
    const lamp = (x: number, y: number, r: number) => {
      const b = over(pit, A, x, y);
      b.look('#2a2e31', 0)
        .lathe(
          [
            [0.002, r],
            [0.012, r * 0.98],
            [0.014, r * 0.86],
            [0.002, r * 0.7],
          ],
          30,
        )
        .look('#e3dcc6', 1)
        .tube([0, 0, 0.002], [0, 0, 0.008], r * 0.6, r * 0.5, 20);
      b.pop();
    };
    lamp(323, 275, 0.034);
  }
  t2(260, 360, 'DOME WHITE', () => L.dome, W.dome, { on: 'DIM', off: 'BRIGHT', tip: '艙頂燈' });
  A.key(386, 360, 'GPWS TEST', W0, null, { round: true, w: 11, h: 11 });
  A.text(540, 12, 'ENGINE', 3.4);
  for (const [i, x] of [
    [0, 490],
    [1, 590],
  ])
    A.lamp(x, 34, 30, 13, 'REVERSER', () => false).key(x, 76, `EEC ${i + 1}`, () => ['', '', 'ON', WHITE], null, { w: 20, h: 19 });
  A.text(540, 146, 'OXYGEN', 3.4);
  gaugeA(pit, A, 490, 200);
  t2(590, 196, 'PASS OXYGEN', T, null, { grip: true, on: 'NORMAL', off: 'ON' });
  A.lamp(590, 236, 34, 13, 'PASS OXY ON', () => false).text(540, 282, 'FLIGHT RECORDER', 3.2);
  t2(490, 320, '', T, null, { on: 'TEST', off: 'NORMAL' });
  A.lamp(590, 318, 30, 13, 'OFF', () => !s.ac)
    .text(540, 352, 'MACH/AIRSPEED WARNING TEST', 2.8)
    .key(490, 376, 'NO.1', W0, null, { round: true, w: 10, h: 10 })
    .key(590, 376, 'NO.2', W0, null, { round: true, w: 10, h: 10 });
}
const gaugeA = (pit: Cockpit, A, x: number, y: number) =>
  gauge(
    pit,
    A,
    x,
    y,
    A.tiltDeg ?? -88,
    0.056,
    dialFace(['0', '5', '10', '15', '20'], () => 0.78, 'CREW OXY\nPSI x100'),
  );
