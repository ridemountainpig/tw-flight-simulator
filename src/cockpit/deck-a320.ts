// The A320 flight deck: main panel, pedestal and overhead.

import { THREE } from '../core/core';
import { pipe, round, screw } from './cabin';
import { DEG, Shape, clamp } from '../core/core';
import {
  STYLE,
  on,
  tone,
  over,
  WHITE,
  GREEN,
  message,
  RED,
  CYAN,
  chrono,
  gearLever,
  gauge,
  glareshield,
  lamp1,
  fcu,
  efisAirbus,
  warn,
  caution,
  wires,
  trimWheel,
  thrust,
  small,
  slider,
  rmp,
  mcdu,
  lid,
  IVORY,
  body,
  AMBER,
  housing,
} from './deck';
import * as I from './instruments';
import * as instrumentsSystems from './instruments-systems';

// ---------------------------------------------------------------- A320

export function a320(pit, X) {
  const st = STYLE.A320,
    sim = pit.sim,
    s = sim.sys,
    B = pit.body,
    t = 14,
    K = 1.275 / 2.7,
    Y0 = -0.464,
    mz = 0.92,
    tan = Math.tan(t * DEG);
  // Layout units: the centre board drawing, 2.7 per step; x 845 is the centreline, y 618 the middle of the upper displays
  const board = (x0: number, y0: number, x1: number, y1: number, name: string) => {
    const w = (x1 - x0) * K,
      h = (y1 - y0) * K,
      up = ((618 - (y0 + y1) / 2) * K) / 1000,
      y = Y0 + up * Math.cos(t * DEG);
    return pit.panel(
      w,
      h,
      { x: ((845 - (x0 + x1) / 2) * K) / 1000, y, z: mz + (y + 0.51) * tan - 0.012, t },
      { bg: st.main, base: '#0d1012', view: [x0, y0, K], ppm: 2.9, name },
    );
  };
  const tray = (P, x: number, y: number, w: number, px: number, draw, o: { rate: number; ring?: any }) => {
    const c = on(P, x, y);
    pit.screen(c.x, c.y, c.z - 0.004, t, w, w, px, draw, { bezel: tone(st.main, 0.92), ...o });
    const b = over(pit, P, x, y);
    round(b.look(st.main, 0), w + 0.05, 0.016, 0.03, 0, w / 2 + 0.013, 0.012, 0.004, 2);
    round(b.look(tone(st.main, 1.08), 0), w * 0.62, 0.009, 0.012, 0, -w / 2 - 0.026, 0.008, 0.003, 1);
    b.pop();
  };
  const pf = pit.sq(I.pfdAirbus),
    nd = pit.sq((g, m) => I.navigation(g, m)),
    D = 0.166;
  for (const k of [1, -1]) {
    const m = (x: number) => (k > 0 ? x : 1690 - x),
      P = board(
        ...((k > 0 ? [-826, 370, 258, 912] : [1432, 370, 2516, 912]) as [any, any, any, any]),
        k > 0 ? '機長儀表板' : '副駕駛儀表板',
      );
    P.unit(k > 0 ? [-824, 372, 256, 905] : [1434, 372, 2514, 905], { plain: true, z: 0.003 });
    // Lighting and loudspeaker panel outboard of the displays
    const a = m(-690),
      kn = (x: number, y: number, l: string, at: number) =>
        P.knob(m(x), y, 6.6, '', { at: () => at, c: '#a9a8a2', sweep: [-125, 125] }).text(m(x), y - 40, l, 2.6);
    P.rule(m(-770), 508, m(-545), 508).rule(m(-770), 594, m(-545), 594).rule(m(-770), 672, m(-545), 672);
    kn(-727, 556, 'PFD', 0.4);
    kn(-583, 556, 'ND', 0.5);
    kn(-727, 640, 'LOUD SPKR', 0.7);
    P.key(m(-655), 560, 'PFD/ND XFR', () => ['', '', ''], null, { round: true, w: 10, h: 10, ls: 2.3 })
      .toggle(m(-650), 640, '', () => true, null, { dark: true, on: 'BRT', off: 'OFF' })
      .key(m(-568), 476, '', () => ['', '', ''], null, { w: 13, h: 13, ring: true, tip: '儀表燈' });
    tray(P, m(-338), 618, D, 512, pf, { rate: k > 0 ? 1 : 3 });
    tray(P, m(80), 618, D, 512, nd, { rate: k > 0 ? 3 : 7 });
    for (const [x, y] of [
      [-650, 842],
      [80, 846],
    ]) {
      screw(over(pit, P, m(x), y), 0, 0, 0.003, 0.0058);
      B.pop();
    }
    // Pull-out table with its two handles, the footrest box between
    const q = over(pit, P, m(-280), 898);
    round(q.look('#0e1011', 0), 0.375, 0.026, 0.02, 0, -0.002, 0.002, 0.005, 1);
    q.look('#2a2f32', 1).tube([-0.16, 0.012, 0.012], [0.16, 0.012, 0.012], 0.006, 0.006, 12);
    for (const e of [-0.172, 0.172]) round(q.look('#c4cacc', 1), 0.007, 0.012, 0.01, e, 0.005, 0.012, 0.002, 1);
    for (const e of [-0.19, 0.19]) {
      round(q.look(tone(st.main, 0.86), 0), 0.145, 0.05, 0.06, e, -0.066, 0.0, 0.01, 2);
      round(q.look('#d3dbdf', 1), 0.122, 0.011, 0.004, e, -0.04, 0.031, 0.002, 1);
    }
    round(q.look(tone(st.main, 0.72), 0), 0.155, 0.062, 0.055, 0, -0.078, -0.004, 0.008, 2);
    q.pop();
  }
  // Centre board
  const C = board(260, 370, 1430, 1192, '中央儀表板');
  C.unit([262, 372, 1428, 1190], { plain: true, z: 0.003 });
  C.text(474, 420, `B-${pit.type.icao}08`, 9.2)
    .rule(499, 392, 499, 436)
    .text(546, 420, 'AF-BK', 9.2)
    .text(474, 396, 'REGISTRATION', 1.9)
    .text(546, 396, 'SELCAL', 1.9);
  C.plate(486, 456, 50, 50, tone(st.main, 0.9));
  [
    ['VLE', '280/.67'],
    ['VLO', '250/220'],
    ['VFE  1', '230'],
    ['1+F', '215'],
    ['2', '200'],
    ['3', '185'],
    ['FULL', '177'],
  ].forEach(([a, b], i) => C.text(492, 472 + i * 13, a, 3, WHITE, 'left').text(588, 472 + i * 13, b, 3, WHITE, 'right'));
  tray(C, 868, 618, D, 512, pit.sq(I.ewd), { rate: 4 });
  tray(C, 868, 1000, D, 512, pit.sq(instrumentsSystems.systemPage), { rate: 6 });
  {
    const b = over(pit, C, 541, 660);
    round(b.look('#15181a', 0), 0.094, 0.098, 0.018, 0, -0.052, 0.004, 0.012, 2);
    b.pop();
    const c = on(C, 541, 656);
    pit.screen(c.x, c.y, c.z - 0.016, t, 0.066, 0.066, 320, (g, m) => I.standby(g, m), { rate: 4, bezel: '#15181a' });
    C.knob(604, 732, 5.4, '', { turn: (d) => sim.do('baro', -d), at: () => s.baro * 0.2, c: '#c9c8c2', tip: '備用儀表氣壓撥定' });
  }
  // Recess under the standby instrument, terrain key, message displays
  {
    const b = over(pit, C, 530, 870);
    round(b.look(tone(st.main, 0.7), 0), 0.088, 0.108, 0.004, 0, -0.054, 0.002, 0.012, 2);
    round(b.look(tone(st.main, 0.94), 0), 0.08, 0.1, 0.004, 0, -0.05, 0.0035, 0.012, 2);
    b.pop();
  }
  for (const x of [368, 1330])
    C.key(
      x,
      x < 900 ? 748 : 652,
      'TERR ON ND',
      () => (s.terr ? ['', '', 'ON', GREEN] : ['', '', '']),
      () => (s.terr = !s.terr),
      { w: 15, h: 15, ring: true, dim: 'ON', ls: 2.3, tip: '在導航顯示器上顯示地形' },
    );
  for (const [x, i] of [
    [456, 0],
    [1247, 1],
  ]) {
    const b = over(pit, C, x, 1086);
    round(b.look(tone(st.main, 1.05), 0), 0.148, 0.09, 0.012, 0, -0.045, 0.004, 0.005, 1);
    for (const e of [-1, 1]) for (const j of [-1, 1]) screw(b, e * 0.068, j * 0.039, 0.0105, 0.0032);
    for (const e of [-1, 1])
      for (let j = 0; j < 5; j++) round(b.look('#24282b', 0), 0.014, 0.0085, 0.006, e * 0.059, 0.017 - j * 0.0125, 0.011, 0.003, 1);
    b.pop();
    const c = on(C, x, 1080);
    pit.screen(c.x, c.y, c.z - 0.0145, t, 0.088, 0.062, 288, (g, m, w, h) => message(g, m, w, h, i), { rate: 20, bezel: '#111416' });
  }
  // Gear lights, autobrake, clock, gear lever, brake pressure
  const lamp = () => {
    const g = sim.f.gear;
    return !s.dc ? ['', ''] : g > 0.95 ? ['▼', GREEN] : g < 0.05 ? ['', ''] : ['UNLK', RED];
  };
  C.text(1204, 418, 'LDG GEAR', 3.4).rule(1288, 422, 1288, 480).rule(1130, 486, 1356, 486).text(1195, 494, 'AUTO BRK', 2.8);
  [1160, 1206, 1252].forEach((x) => C.key(x, 450, '', lamp, null, { w: 20, h: 18 }));
  C.key(1325, 448, 'BRK FAN', () => ['', '', ''], null, { w: 15, h: 16, dim: 'ON', ls: 2.3 });
  [
    ['LO', 1],
    ['MED', 2],
    ['MAX', 3],
  ].forEach(([n, v], i) =>
    C.key(
      [1156, 1204, 1257][i],
      532,
      n,
      () => (sim.f.controls.auto === v ? ['', '', 'ON', CYAN] : ['', '', '']),
      () => sim.do('autobrake', v),
      { w: 19, h: 17, dim: 'ON', ring: true, ls: 2.4, id: 'autobrake', tip: '自動煞車 ' + n },
    ),
  );
  C.toggle(1326, 532, 'A/SKID &\nN/W STRG', () => true, null, { dark: true });
  {
    const b = over(pit, C, 1190, 672);
    round(b.look('#1b1f22', 0), 0.074, 0.076, 0.012, 0, -0.038, 0.004, 0.012, 2);
    b.pop();
    const c = on(C, 1190, 672);
    pit.screen(c.x, c.y, c.z - 0.0125, t, 0.05, 0.056, 224, chrono, { rate: 15, bezel: '#1b1f22' });
  }
  {
    const b = over(pit, C, 1178, 870);
    round(b.look(tone(st.main, 1.06), 0), 0.056, 0.1, 0.006, 0, -0.05, 0.003, 0.007, 1);
    round(b.look('#050606', 0), 0.011, 0.078, 0.003, -0.012, -0.04, 0.0055, 0.004, 1);
    b.pop();
    C.text(1202, 800, 'UP', 3.4);
    const h = over(pit, C, 1202, 868);
    for (const e of [1, -1]) {
      h.look('#eef0ee', 0)
        .box(0.0045, 0.026, 0.0005, 0, e > 0 ? 0.004 : -0.03, 0.0066)
        .quad([-0.006, e * 0.03, 0.0068], [0.006, e * 0.03, 0.0068], [0, e * 0.04, 0.0068], [0, e * 0.04, 0.0068]);
    }
    h.pop();
    gearLever(pit, on(C, 1154, 872, 0.004), t, 0.031);
  }
  gauge(pit, C, 1312, 920, t, 0.056, (g, m) => {
    g.fillStyle = '#f2f3ee';
    g.font = '700 15px Arial';
    g.textAlign = 'center';
    g.fillText('ACCU PRESS', 128, 60);
    g.fillText('BRAKES', 128, 212);
    for (const [x, a0, v] of [
      [128, 0, 0.75],
      [92, -0.6, m.f.controls.brake || (m.f.controls.park ? 0.7 : 0)],
      [164, 0.6, m.f.controls.brake || (m.f.controls.park ? 0.7 : 0)],
    ]) {
      g.strokeStyle = '#45ee7b';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(x, x === 128 ? 108 : 150, 34, a0 - 2.4, a0 - 1.4);
      g.stroke();
      g.strokeStyle = '#fff';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(x, x === 128 ? 108 : 150);
      g.lineTo(x + Math.sin(a0 - 1.2 + v * 1.8) * 30, (x === 128 ? 108 : 150) - Math.cos(a0 - 1.2 + v * 1.8) * 30);
      g.stroke();
    }
  });
  // Glareshield and what sits in its face
  glareshield(pit, X, {
    c: '#24272a',
    face: tone(st.bg, 0.98),
    top: (a) => -0.214 - clamp((a - 0.3) / 0.62, 0, 1) ** 1.15 * 0.05,
    low: (a) => -0.327 + clamp((a - 0.6) / 0.35, 0, 1) * 0.012,
    lip: (a) => 0.8 - clamp((a - 0.62) / 0.36, 0, 1) ** 1.5 * 0.12,
  });
  for (const x of [0.52, 0.06, -0.06, -0.52]) lamp1(pit, x, -0.336, 0.85);
  const F = pit.panel(
    545,
    84,
    { x: 0, y: -0.2715, z: 0.797, t: 6 },
    { bg: tone(st.bg, 0.86), base: '#0b0d0e', view: [110, 62, 0.3735], ppm: 4.2, name: 'FCU 飛航控制面板' },
  );
  F.unit([112, 64, 512, 285], { cams: [], z: 0.003 })
    .unit([514, 64, 1170, 285], { cams: [], z: 0.003 })
    .unit([1172, 64, 1568, 285], { cams: [], z: 0.003 });
  (fcu as any)(pit, F, (x: number) => x);
  for (const k of [1, -1]) efisAirbus(pit, F, (x) => (k > 0 ? x : 1684 - x), k);
  const wn = warn(sim),
    ct = caution(sim);
  for (const k of [1, -1]) {
    const m = (x: number) => (k > 0 ? x : 860 - x),
      P = pit.panel(
        322,
        72,
        { x: k * 0.436, y: -0.2815, z: 0.7965, t: 6 },
        { bg: tone(st.bg, 1.02), base: '#1d2022', view: [0, 0, 0.3744], ppm: 3.4, name: '遮光罩側面板' },
      );
    P.unit(
      k > 0
        ? [
            [0, 82],
            [856, 4],
            [856, 176],
            [0, 188],
          ]
        : [
            [4, 4],
            [860, 82],
            [860, 188],
            [4, 176],
          ],
      { cams: [], z: 0.003 },
    );
    P.key(m(80), 138, '', wn.state, wn.hush, { w: 19, h: 17, tip: '主警告' })
      .key(m(152), 131, '', ct.state, ct.hush, { w: 19, h: 17, tip: '主注意' })
      .key(m(558), 118, 'AUTO\nLAND', () => ['', '', ''], null, { w: 18, h: 17, ls: 2.4 })
      .key(m(700), 118, 'SIDE STICK\nPRIORITY', () => ['', '', ''], null, { w: 17, h: 17, ls: 2.4 })
      .key(
        m(800),
        92,
        'CHRONO',
        () => ['', '', ''],
        () => sim.do('chrono'),
        { round: true, w: 14, h: 14, tip: '計時' },
      )
      .knob(m(272), 128, 7.4, 'CONSOLE FLOOR', { at: () => -0.4 })
      .knob(m(414), 118, 7.4, 'MAP LT', { at: () => 0.6 });
  }
  pedestal320(pit);
  overhead320(pit);
  pit.eyeline = Y0;
}
/** The A320 centre pedestal. */
export function pedestal320(pit) {
  const st = STYLE.A320,
    sim = pit.sim,
    s = sim.sys,
    B = pit.body,
    W = wires(pit),
    k = 0.834 / 2.4,
    tilt = 86;
  // Fore part: 1515 x 1500 units, aft part narrower
  const P = pit.panel(
    1480 * k,
    1490 * k,
    { x: 0, y: -0.754, z: 0.592, t: tilt },
    { bg: st.bg, view: [17, 8, k], ppm: 2.7, name: '中央台' },
  );
  P.tilt = tilt;
  const L = 17,
    R = 1068;
  P.unit([19, 14, 440, 652], { cams: [32, 340, 632] })
    .unit([19, 658, 437, 902])
    .unit([19, 906, 437, 1168])
    .unit([19, 1172, 437, 1306])
    .unit([19, 1310, 437, 1492])
    .unit([446, 28, 1064, 206])
    .unit([446, 208, 1064, 426])
    .unit([446, 430, 1064, 498])
    .unit([446, 502, 596, 1490], { plain: true })
    .unit([914, 502, 1064, 1490], { plain: true })
    .unit([598, 502, 912, 1278], { plain: true, z: 0.001 })
    .unit([598, 1284, 912, 1494])
    .unit([1070, 14, 1492, 652], { cams: [32, 340, 632] })
    .unit([1070, 658, 1492, 902])
    .unit([1070, 906, 1492, 1168])
    .unit([1070, 1172, 1492, 1306])
    .unit([1070, 1310, 1492, 1492]);
  mcdu(pit, P, L);
  mcdu(pit, P, R - 8);
  P.text(754, 52, 'SWITCHING', 5);
  [
    ['ATT HDG', 562],
    ['AIR DATA', 688],
    ['EIS DMC', 818],
    ['ECAM/ND XFR', 944],
  ].forEach(([t, x]) =>
    P.knob(x, 156, 11, t + '\nNORM', {
      c: IVORY,
      bar: 2,
      at: () => 0,
      legends: [
        ['CAPT', -52],
        ['F/O', 52],
      ],
      ls: 2.7,
      gap: -2,
    }),
  );
  P.text(520, 222, 'ECAM', 4.6);
  [
    ['UPPER DISPLAY', 276],
    ['LOWER DISPLAY', 380],
  ].forEach(([t, y]) =>
    P.knob(520, y, 10.6, '', { c: '#a9a8a2', at: () => 0.8, sweep: [-130, 130] })
      .text(524, (y as any) - 39, t, 2.5)
      .text(484, (y as any) + 34, 'OFF', 2.4)
      .text(552, (y as any) + 34, 'BRT', 2.4),
  );
  P.key(
    677,
    246,
    '',
    () => ['T.O\nCONFIG', WHITE],
    () => sim.do('toConfig'),
    { w: 14, h: 9.5 },
  ).key(
    859,
    247,
    '',
    () => ['EMER\nCANC', WHITE],
    () => (s.quiet = true),
    { w: 17, h: 13, face: '#a5221a' },
  );
  const names = ['ENG', 'BLEED', 'PRESS', 'ELEC', 'HYD', 'FUEL', 'APU', 'COND', 'DOOR', 'WHEEL', 'F/CTL'];
  names.forEach((n, i) => {
    const p = I.PAGES.find((q) => q.replace('/', '') === n.replace('/', '')) ?? I.PAGES[i % I.PAGES.length];
    P.key(
      614 + (i % 6) * 61.4,
      300 + ((i / 6) | 0) * 42,
      '',
      () => [s.page === p && !s.auto ? '▬' : '', GREEN, n, WHITE],
      () => {
        if (s.page === p && !s.auto) s.auto = true;
        else {
          s.auto = false;
          s.page = p;
        }
      },
      { w: 14, h: 9, tip: `系統頁：${n}` },
    );
  });
  [
    ['ALL', 921, 342],
    ['CLR', 614, 384],
    ['STS', 737, 384],
    ['RCL', 798, 384],
    ['CLR', 921, 384],
  ].forEach(([t, x, y]) =>
    P.key(
      x,
      y,
      '',
      () => [t, WHITE],
      t === 'ALL'
        ? () => {
            s.auto = false;
            s.page = I.PAGES[(I.PAGES.indexOf(s.page) + 1) % I.PAGES.length];
          }
        : t === 'STS'
          ? () => (s.auto = true)
          : () => (s.quiet = t === 'CLR'),
      { w: 14, h: 9 },
    ),
  );
  for (const [x, j] of [
    [L, 1],
    [R - 8, 0],
  ]) {
    rmp(P, pit, x, 708, j);
    [
      ['VHF1', 60, 762],
      ['VHF2', 116, 762],
      ['VHF3', 172, 762],
      ['HF1', 60, 814],
      ['SEL', 116, 814],
      ['HF2', 172, 814],
      ['AM', 228, 814],
      ['NAV', 54, 880],
      ['VOR', 107, 880],
      ['ILS', 157, 880],
      ['MLS', 207, 880],
      ['ADF', 257, 880],
      ['BFO', 306, 880],
    ].forEach(([t, a, y]) => P.key(x + (a as any), y, '', () => [t, t === 'VHF1' ? GREEN : '#e2ded4'], null, { w: 14.5, h: 8.4 }));
    P.toggle(x + 368, 872, '', () => true, null, { dark: true });
    ['VHF1', 'VHF2', 'VHF3', 'HF1', 'HF2', 'INT', 'CAB'].forEach((t, i) => {
      P.key(x + 59 + i * 49, 946, '', () => [i ? '' : '▬', GREEN, i < 5 ? 'CALL' : i < 6 ? 'MECH' : 'ATT', '#d8d4ca'], null, {
        w: 13.5,
        h: 9,
      });
      small(P, x + 50 + i * 50, 1002, t);
    });
    ['VOR1', 'VOR2', 'MKR', 'ILS', 'MLS', 'ADF1', 'ADF2'].forEach((t, i) => small(P, x + 50 + i * 50, 1137, t));
    P.toggle(x + 78, 1058, '', () => true, null, { on: 'INT', off: 'RAD' })
      .key(x + 158, 1060, '', () => ['VOICE', '#e2ded4'], null, { w: 14.5, h: 9 })
      .key(x + 208, 1060, '', () => ['RESET', '#e2ded4'], null, { w: 14.5, h: 9 })
      .knob(x + 270, 1058, 4.6, '', { at: () => 0, c: '#b9b4aa' })
      .key(x + 356, 1058, '', () => ['', '', ''], null, { w: 14, h: 9.5, ring: true, face: '#3a3330' });
  }
  const dim = (x: number, t: string, o) =>
    P.knob(x, 1248, 10.4, '', { c: '#b2b0a8', sweep: [-130, 130], ...o })
      .text(x - 2, 1190, t, 4)
      .text(x - 36, 1276, 'OFF', 2.4)
      .text(x + 36, 1276, 'BRT', 2.4);
  dim(112, 'FLOOD LT', W.flood);
  dim(232, 'INTEG LT', W.integ);
  dim(1165, 'FLOOD LT', { at: () => 0.4 });
  P.rule(1228, 1186, 1228, 1296)
    .rule(1342, 1186, 1342, 1296)
    .key(1281, 1248, 'AIDS\nPRINT', W.blank, null, { round: true, w: 15, h: 15 })
    .key(1392, 1248, 'DFDR\nEVENT', W.blank, null, { round: true, w: 15, h: 15 });
  P.knob(106, 1386, 9.4, 'GAIN', { at: () => 0.3 })
    .knob(228, 1432, 9.4, 'MODE', {
      push: () => (s.wxr = !s.wxr),
      at: () => (s.wxr ? 0.7 : -0.9),
      legends: [
        ['WX', -80],
        ['WX+T', -40],
        ['TURB', 0],
        ['MAP', 40],
      ],
      tip: '氣象雷達',
    })
    .knob(340, 1386, 9.4, 'TILT', { at: () => 0 })
    .toggle(
      143,
      1462,
      '',
      () => s.wxr,
      () => (s.wxr = !s.wxr),
      { dark: true, on: '1', off: '2', tip: '氣象雷達' },
    )
    .text(184, 1326, 'MULTISCAN', 2.5)
    .text(275, 1326, 'GCS', 2.5)
    .text(300, 1476, 'PWS', 2.5);
  P.plate(1294, 1322, 54, 20.6, tone(st.bg, 0.8)).lcd(1372, 1352, 43, 14, () => sim.squawk ?? '2000', { c: '#ff9a62', size: 11 });
  [...'1234567']
    .concat('0', 'CLR')
    .forEach((t, i) =>
      P.key(1188 + (i % 3) * 44, 1361 + ((i / 3) | 0) * 44, '', () => [t, WHITE], null, { w: 11, h: 10, face: '#4a3a33' }),
    );
  P.knob(1137, 1354, 7, '', { c: IVORY, bar: 1, at: () => 0.5 })
    .knob(1137, 1402, 7, '', { c: IVORY, bar: 1, at: () => 0.5 })
    .knob(1137, 1450, 7, '', { c: IVORY, bar: 1, at: () => 0.9 })
    .key(1350, 1406, '', W.blank, () => sim.do('ident'), { round: true, w: 6, h: 6, tip: 'IDENT 識別' })
    .text(1384, 1406, 'IDENT', 3)
    .knob(1330, 1450, 6.4, '', { c: IVORY, bar: 1, at: () => 0 })
    .knob(1430, 1450, 6.4, '', {
      c: IVORY,
      bar: 1,
      at: () => (s.tcas ? 0.8 : -0.8),
      push: () => (s.tcas = !s.tcas),
      tip: 'TCAS 模式',
      legends: [
        ['STBY', -60],
        ['TA/RA', 60],
      ],
      ls: 2,
    });
  // Engine masters: lift and move, with the fire light below each
  P.text(758, 1296, 'ENG', 4.6);
  for (const [i, x] of [
    [0, 684],
    [1, 826],
  ]) {
    P.toggle(
      x,
      1356,
      `MASTER ${i + 1}`,
      () => s.master[i],
      () => sim.do('master', i),
      { id: 'master' + i, dark: true, grip: true, ls: 2.4, tip: `發動機 ${i + 1} 燃油開關` },
    ).key(i ? 844 : 664, 1436, '', () => (sim.f.engines[i].fire ? ['FIRE', RED, 'FAULT', AMBER] : ['', '', `ENG ${i + 1}`, WHITE]), null, {
      w: 19,
      h: 18,
    });
  }
  P.knob(754, 1438, 11.4, 'MODE\nNORM', {
    c: IVORY,
    bar: 2,
    push: () => sim.do('mode'),
    turn: () => sim.do('mode'),
    at: () => (s.mode ? 0.9 : 0),
    id: 'mode',
    legends: [
      ['CRANK', -58],
      ['IGN\nSTART', 58],
    ],
    ls: 2.4,
    gap: -2,
    tip: '發動機啟動模式',
  });
  thrust(pit, P, [676, 842], 1010);
  const wl = on(P, 480, 950),
    wr = on(P, 1028, 950);
  trimWheel(pit, wl.x, wl.y - 0.055, wl.z, 0.122);
  trimWheel(pit, wr.x, wr.y - 0.055, wr.z, 0.122);
  // Trim scale: the green band beside each wheel
  for (const e of [1, -1]) {
    const c = on(P, e > 0 ? 576 : 934, 950);
    B.look('#101314', 0);
    for (const [o, w, c2, r] of [
      [0, 0.0155, '#101314', 0.129],
      [-0.0125, 0.0022, '#24d765', 0.1295],
    ]) {
      B.look(c2, 0);
      for (let i = 0; i < 16; i++) {
        const f = (j: number) => -0.82 + (1.64 * j) / 16,
          Q = (j: number, q: number) => [
            c.x + e * (o as any) + q,
            c.y - 0.075 + Math.cos(f(j)) * (r as any),
            c.z + Math.sin(f(j)) * (r as any),
          ];
        B.quad(Q(i, (w as any) / 1), Q(i, -w / 1), Q(i + 1, -w / 1), Q(i + 1, (w as any) / 1));
      }
    }
    B.look('#e9ece8', 0);
    for (let i = 0; i < 15; i++) {
      const a = -0.76 + i * 0.108,
        q = (d: number, u: number) => [c.x + e * 0.004 + u, c.y - 0.075 + Math.cos(a + d) * 0.1298, c.z + Math.sin(a + d) * 0.1298];
      B.quad(q(-0.003, i % 3 ? 0.003 : 0.0065), q(-0.003, -0.003), q(0.003, -0.003), q(0.003, i % 3 ? 0.003 : 0.0065));
    }
  }
  // Aft part
  const o = 1476,
    Q = pit.panel(
      1130 * k,
      760 * k,
      { x: 0, y: -0.7745, z: 0.196, t: tilt },
      { bg: st.bg, view: [192, 1500, k], ppm: 2.6, name: '中央台後段' },
    );
  Q.unit([198, o + 27, 618, o + 280])
    .unit([198, o + 286, 618, o + 448])
    .unit([198, o + 454, 618, o + 610])
    .unit([198, o + 616, 618, o + 774])
    .unit([626, o + 27, 888, o + 594])
    .unit([626, o + 602, 888, o + 774], { cams: [] })
    .unit([894, o + 27, 1314, o + 278])
    .unit([894, o + 284, 1314, o + 422])
    .unit([894, o + 424, 1314, o + 774]);
  Q.text(350, o + 150, 'SPEED', 5.4)
    .text(350, o + 178, 'BRAKE', 5.4)
    .text(1118, o + 152, 'FLAPS', 5.4);
  for (const [x, side] of [
    [482, 1],
    [570, -1],
  ]) {
    Q.rule(x, o + 96, x, o + 230);
    [
      ['RET', 96],
      ['', 128],
      ['½', 162],
      ['', 196],
      ['FULL', 230],
    ].forEach(([t, y]) =>
      Q.rule(x, o + (y as any), x + side * 10, o + (y as any)).text(
        x - side * 8,
        o + (y as any),
        t,
        2.7,
        WHITE,
        side > 0 ? 'right' : 'left',
      ),
    );
  }
  const nf = pit.type.flapName.length - 1;
  for (const [x, side] of [
    [958, 1],
    [1016, -1],
  ]) {
    Q.rule(x, o + 104, x, o + 234);
    pit.type.flapName.forEach((t, i) =>
      Q.rule(x, o + 104 + (i * 130) / nf, x + side * 9, o + 104 + (i * 130) / nf).text(
        x - side * 8,
        o + 104 + (i * 130) / nf,
        t,
        2.9,
        WHITE,
        side > 0 ? 'right' : 'left',
      ),
    );
  }
  slider(pit, Q, [526, o + 88], [526, o + 236], () => sim.f.controls.spoilers, lid(0.03, 0.03, 0.045), {
    tip: '減速板：點一下預位／解除，滾輪調整角度',
    act: () => sim.do('arm'),
    turn: (d) => sim.do('spoiler', -d * 0.25),
    id: 'spoilers',
    r: 0.05,
  });
  slider(pit, Q, [986, o + 104], [986, o + 234], () => sim.f.controls.flaps / nf, lid(0.05, 0.038, 0.045), {
    tip: '襟翼手柄：滾輪或 X／Z 鍵，點一下放下一段',
    act: () => sim.do('flapsDown'),
    turn: (d) => sim.do(d > 0 ? 'flapsUp' : 'flapsDown'),
    id: 'flaps',
    r: 0.05,
  });
  Q.lamp(524, o + 40, 40, 6.5, 'GND SPLRS ARMED', () => sim.f.controls.armed, '#f3f3ec');
  Q.text(332, o + 312, 'COCKPIT DOOR', 4.6)
    .key(258, o + 388, '', () => ['OPEN', '#7b736c'], null, { w: 17, h: 20, face: '#1b1817' })
    .toggle(322, o + 388, '', () => true, null, { on: '', off: '' })
    .text(374, o + 358, 'UNLOCK', 2.7, WHITE, 'left')
    .text(374, o + 390, 'NORM', 2.7, WHITE, 'left')
    .text(374, o + 424, 'LOCK', 2.7, WHITE, 'left')
    .key(466, o + 384, 'VIDEO', W.blank, null, { round: true, w: 15, h: 15 });
  Q.text(808, o + 168, 'RUD TRIM', 4.6)
    .lcd(698, o + 210, 30, 12, () => `${sim.f.controls.yaw > 0 ? 'R' : 'L'} ${Math.abs(sim.f.controls.yaw * 5).toFixed(1)}`, {
      c: '#ff9a62',
    })
    .knob(806, o + 266, 14, '', {
      c: IVORY,
      bar: 2,
      at: () => sim.f.controls.yaw * 1.2,
      legends: [
        ['NOSE L', -40],
        ['NOSE R', 40],
      ],
    })
    .key(699, o + 292, 'RESET', W.blank, null, { round: true, w: 15, h: 15 })
    .rule(638, o + 328, 870, o + 328)
    .rule(638, o + 404, 870, o + 404)
    .text(690, o + 434, 'PARKING BRK', 3.8)
    .text(690, o + 450, 'PULL & TURN', 2.4)
    .arc(806, o + 520, 24, 10, 86)
    .text(776, o + 448, 'OFF', 2.8)
    .text(876, o + 540, 'ON', 2.8);
  {
    const b = on(Q, 804, o + 516, 0.004),
      H = new Shape();
    H.look('#2b2f31', 1).tube([0, 0, 0], [0, 0, 0.026], 0.008, 0.008, 14);
    round(H.look('#141618', 0), 0.013, 0.056, 0.016, 0, -0.028, 0.03, 0.004, 2);
    H.look('#e9ebe7', 0).box(0.0035, 0.044, 0.0004, 0, -0.022, 0.0385);
    const N = new THREE.Matrix4().extractRotation(Q.m);
    pit.lever(
      H,
      [b.x, b.y + 0.03, b.z],
      (m, c) => {
        m.copy(N)
          .multiply(new THREE.Matrix4().makeRotationZ(c.park ? -1.5 : 0))
          .setPosition(b);
      },
      { tip: '停機煞車', act: () => sim.do('park'), id: 'park', r: 0.036 },
    );
  }
  {
    const b = over(pit, Q, 756, o + 688);
    b.look('#1c1f21', 0).lathe(
      [
        [0.002, 0.027],
        [0.009, 0.026],
        [0.0095, 0.004],
      ],
      34,
    );
    round(b.look('#b3221a', 0), 0.025, 0.052, 0.01, 0, -0.034, 0.012, 0.003, 1);
    b.look('#f3f3ec', 0);
    for (const [y, w] of [
      [0.008, 0.017],
      [0.0, 0.012],
      [-0.006, 0.014],
      [-0.022, 0.012],
    ])
      b.box(w, 0.0022, 0.0004, 0, y, 0.0172);
    b.pop();
  }
  {
    const b = over(pit, Q, 1104, o + 345);
    round(b.look('#0c0e0f', 0), 0.125, 0.026, 0.006, 0, -0.016, 0.003, 0.002, 1);
    round(b.look('#22272a', 0), 0.13, 0.007, 0.012, 0, -0.022, 0.006, 0.002, 1);
    b.look('#e8e4d6', 0).box(0.1, 0.0015, 0.006, 0, -0.011, 0.008);
    b.pop();
    const h = over(pit, Q, 1112, o + 660);
    pipe(
      h.look('#131517', 0),
      [
        [-0.054, -0.01, 0.002],
        [-0.052, 0.008, 0.016],
        [-0.038, 0.01, 0.018],
        [0.038, 0.01, 0.018],
        [0.052, 0.008, 0.016],
        [0.054, -0.01, 0.002],
      ],
      0.0045,
    );
    h.pop();
    Q.key(1004, o + 750, '', W.blank, null, { w: 17, h: 11, face: '#30231f' }).dot(1128, o + 737, 6, '#3b2c26');
  }
  // Body of the pedestal, soft roller at the aft end
  const ap = on(Q, 757, o + 806);
  for (const e of [1, -1])
    B.look(tone(st.main, 1.02), 7).tube([ap.x + e * 0.034, ap.y - 0.004, ap.z], [ap.x + e * 0.2, ap.y - 0.004, ap.z], 0.018, 0.018, 24);
  B.look('#1d2022', 0).tube([ap.x - 0.034, ap.y - 0.004, ap.z], [ap.x + 0.034, ap.y - 0.004, ap.z], 0.013, 0.013, 16);
  body(pit, P, 0.257, st.low);
  body(pit, Q, 0.198, st.low);
}
const FRONT = { x: 0, y: 0.405, z: 0.27, t: -78 },
  BACK = { x: 0, y: 0.452, z: -0.232, t: -88 };
/** The A320 overhead panel. */
export function overhead320(pit) {
  const st = STYLE.A320,
    W = wires(pit),
    { sim, s, L, off, lit, blank, flip } = W,
    k = 1 / 3,
    o = 624,
    P = pit.panel(637, 488, FRONT, { bg: st.bg, view: [0, 0, k], ppm: 3, name: '頂板' });
  const key = (x: number | string | number, y: number, l: string | string | number, st0, act, a = {}) =>
      P.key(x, y, l, st0, act, { w: 17, h: 17, ring: true, ls: 2.9, dim: 'OFF', ...a }),
    rnd = (x: number | string | number, y: number, l: string | string | number, act, a?: { tip: string }) =>
      P.key(x, y, l, blank, act, { round: true, w: 17, h: 17, ls: 2.9, ...a }),
    sel = (x: number | string | number, y: number, l: string, leg, a?) =>
      P.knob(x, y, 11, l, { c: '#e3e5e2', bar: 2, at: () => 0, legends: leg, ls: 2.8, gap: -1, ...a }),
    sw = (
      x: number,
      y: number,
      l: string,
      g,
      a,
      b?: { on: string; off: string } | { on: string; grip: boolean; tip: string } | { id: string; tip: string } | { off: string },
    ) => P.toggle(x, y, l, g, a, { dark: true, ls: 2.8, ...b });
  housing(pit, P);
  // Left column
  P.unit([5, 14, 436, 48])
    .unit([5, 52, 436, 150])
    .unit([5, 154, 436, 448])
    .unit([5, 452, 436, 534])
    .unit([5, 538, 436, 640])
    .unit(
      [
        [5, o + 20],
        [436, o + 20],
        [436, o + 800],
        [5, o + 650],
      ],
      { cams: [o + 48, o + 425, o + 610] },
    );
  key(182, 112, 'PA', blank, null, { dim: '' });
  P.rule(306, 56, 306, 140);
  key(348, 112, 'COCKPIT\nDOOR VIDEO', blank, null);
  P.text(224, 166, 'ADIRS', 4.4).lamp(222, 192, 21, 9, 'ON BAT', () => s.irsOn && !s.ac, AMBER);
  [
    [100, 1],
    [222, 3],
    [346, 2],
  ].forEach(([x, n], i) => {
    key(
      x,
      258,
      `IR${n}`,
      off(() => s.irsOn),
      flip(s, 'irsOn'),
    );
    sel(
      x - 6,
      338,
      '',
      [
        ['OFF', -56],
        ['NAV', 0],
        ['ATT', 56],
      ],
      { ...W.irs, id: i ? undefined : 'irs' },
    );
    key(x, 410, `ADR${n}`, () => (s.irs < 1 && s.irsOn ? ['ALIGN', WHITE, '', ''] : ['', '', '']), null);
  });
  P.text(232, 550, 'FLT CTL', 4.4);
  [
    ['ELAC 1', 190],
    ['SEC 1', 271],
    ['FAC 1', 348],
  ].forEach(([t, x]) =>
    key(
      x,
      602,
      t,
      off(() => true),
      null,
    ),
  );
  P.text(232, o + 32, 'EVAC', 4.4);
  key(175, o + 76, 'COMMAND', blank, () => (sim.sound.alarm('Evacuate, evacuate', 3), sim.note('已發出撤離指令')), { cover: 'black' });
  rnd(270, o + 78, 'HORN SHUT OFF', null);
  sw(362, o + 78, 'CAPT & PURS', () => true, null, { on: '', off: 'CAPT' });
  P.rule(45, o + 126, 382, o + 120).text(230, o + 132, 'EMER ELEC PWR', 4.2);
  key(88, o + 186, 'EMER GEN TEST', blank, null, { cover: 'black' });
  P.rule(130, o + 145, 130, o + 210);
  key(
    176,
    o + 190,
    'GEN 1 LINE',
    off(() => true),
    null,
  );
  key(266, o + 190, 'RAT & EMER GEN', blank, null);
  key(328, o + 186, 'MAN ON', blank, () => sim.note?.('已放出衝壓渦輪'), { cover: 'red' });
  P.tall(372, o + 178, 'AUTO', 2.4);
  P.rule(45, o + 234, 394, o + 227).text(192, o + 242, 'GPWS', 4.2);
  [
    ['TERR', 74],
    ['SYS', 153],
    ['G/S\nMODE', 233],
    ['FLAP\nMODE', 301],
    ['LDG\nFLAP 3', 370],
  ].forEach(([t, x], i) => key(x, o + 298 - i, t, i < 4 ? off(() => true) : blank, null));
  P.rule(45, o + 338, 394, o + 328).text(266, o + 340, 'RCDR', 4.2);
  key(
    172,
    o + 382,
    'GND CTL',
    lit(() => (!sim.f.onGround ? false : s.dc)),
    null,
    { dim: 'ON' },
  );
  rnd(266, o + 380, 'CVR ERASE', null);
  rnd(360, o + 376, 'CVR TEST', null);
  P.rule(45, o + 418, 394, o + 410).text(250, o + 424, 'OXYGEN', 4.2);
  key(170, o + 478, 'MASK MAN ON', blank, null, { cover: 'red' });
  key(268, o + 480, 'PASSENGER', blank, null, { dim: '' });
  P.rule(310, o + 418, 310, o + 500);
  key(
    366,
    o + 478,
    'CREW\nSUPPLY',
    off(() => true),
    null,
  );
  P.rule(45, o + 518, 394, o + 512).text(226, o + 524, 'CALLS', 4.2);
  [
    ['MECH', 77],
    ['ALL', 151],
    ['FWD', 224],
    ['AFT', 299],
  ].forEach(([t, x]) => rnd(x, o + 575, t, W.chime, { tip: '呼叫客艙' }));
  key(366, o + 572, 'EMER', blank, W.chime, { cover: 'black' });
  P.rule(45, o + 612, 394, o + 604).text(190, o + 620, 'RAIN RPLNT', 4.2);
  rnd(176, o + 660, '', null);
  sel(
    332,
    o + 676,
    'WIPER',
    [
      ['OFF', 0],
      ['SLOW', 45],
      ['FAST', 90],
    ],
    { ...W.wiper, at: () => [0, 0.78, 1.57][s.wipers] },
  );
  // Centre: fire, hydraulics, fuel, electrics, air, anti-ice, lights
  P.unit([440, 14, 1463, 168])
    .unit([440, 172, 1463, 340])
    .unit([440, 344, 1463, 640], { cams: [372, 610] })
    .unit([440, 644, 1463, 878])
    .unit([440, 882, 1463, 1130])
    .unit([440, 1134, 1463, 1424]);
  for (const x of [460, 1442])
    P.tall(x, 258, 'FIRE', 4.4)
      .tall(x + (x < 900 ? 8 : -8), 448, 'HYD', 4.4)
      .tall(x + (x < 900 ? 8 : -8), 548, 'FUEL', 4.4)
      .tall(x + (x < 900 ? 12 : -12), o + 132, 'ELEC', 4.4)
      .tall(x + (x < 900 ? 10 : -12), o + 344, 'AIR', 4.2)
      .tall(x + (x < 900 ? 10 : -12), o + 418, 'COND', 4.2);
  for (const [i, x, y, t] of [
    [0, 654, 268, 'ENG 1'],
    [2, 950, 244, 'APU'],
    [1, 1246, 268, 'ENG 2'],
  ]) {
    P.text(x, (y as any) - 66, t, 6);
    P.key(x, y, '', (i as any) < 2 ? W.fire(i) : blank, (i as any) < 2 ? W.pull(i) : () => (s.apuMaster = false), {
      w: 42,
      h: 21,
      face: '#3a2421',
      cover: undefined,
      tip: `${t} 滅火手柄`,
    });
    const b = over(pit, P, x, y);
    for (const e of [1, -1]) round(b.look('#b3221a', 1), 0.006, 0.03, 0.012, e * 0.026, -0.015, 0.006, 0.002, 1);
    round(b.look('#b3221a', 1), 0.058, 0.005, 0.012, 0, 0.012, 0.006, 0.002, 1);
    round(b, 0.058, 0.006, 0.012, 0, -0.018, 0.006, 0.002, 1);
    round(b, 0.016, 0.009, 0.004, 0, -0.026, 0.004, 0.002, 1);
    b.pop();
  }
  [
    [516, 0],
    [797, 0],
    [1106, 1],
    [1389, 1],
  ].forEach(([x, i], j) => key(x, 232, `AGENT ${(j % 2) + 1}`, W.agent(i), W.shoot(i), { dim: 'DISCH' }));
  key(878, 316, 'AGENT', blank, null, { w: 16, h: 15, dim: 'DISCH' });
  for (const x of [516, 1022, 1389]) P.dot(x, x === 1022 ? 314 : 290, 4.4).text(x, x === 1022 ? 294 : 268, 'TEST', 2.3);
  P.rule(836, 184, 836, 314).rule(1056, 184, 1056, 314).rule(470, 330, 1424, 330);
  P.tag(654, 356, 'GREEN')
    .tag(952, 356, 'BLUE')
    .tag(1250, 356, 'YELLOW')
    .tag(1103, 377, 'PTU')
    .flow(
      [
        [654, 366],
        [654, 412],
        [612, 412],
        [696, 412],
      ],
      [[654, 366, 0]],
    )
    .flow(
      [
        [654, 377],
        [1078, 377],
      ],
      [
        [742, 377, -90],
        [1022, 377, -90],
      ],
    )
    .flow(
      [
        [1128, 377],
        [1250, 377],
      ],
      [[1172, 377, 90]],
    )
    .flow(
      [
        [952, 366],
        [952, 400],
        [914, 400],
        [992, 400],
      ],
      [[952, 366, 0]],
    )
    .flow(
      [
        [1250, 366],
        [1250, 412],
        [1216, 412],
        [1292, 412],
      ],
      [[1250, 366, 0]],
    )
    .flow(
      [
        [1250, 392],
        [1354, 392],
        [1354, 406],
      ],
      [[1296, 392, -90]],
    )
    .flow(
      [
        [848, 392],
        [935, 392],
      ],
      [[894, 392, 90]],
    );
  key(650, 456, 'ENG 1 PUMP', off(W.hyd(0)[0]), W.hyd(0)[1]);
  key(797, 450, 'RAT MAN ON', blank, () => sim.note?.('已放出衝壓渦輪'), { cover: 'red' });
  key(950, 452, 'ELEC PUMP', off(W.hyd(1)[0]), W.hyd(1)[1]);
  P.tall(992, 458, 'AUTO', 2.4);
  key(
    1104,
    416,
    '',
    off(() => true),
    null,
  );
  P.tall(1144, 416, 'AUTO', 2.4);
  key(1252, 456, 'ENG 2 PUMP', off(W.hyd(2)[0]), W.hyd(2)[1]);
  key(1357, 448, 'ELEC PUMP', blank, null, { dim: 'ON' });
  P.rule(472, 496, 1424, 496);
  P.tag(657, 511, 'ENG 1')
    .tag(854, 511, 'APU')
    .tag(1246, 511, 'ENG 2')
    .flow(
      [
        [654, 522],
        [654, 534],
        [920, 534],
      ],
      [[654, 522, 0]],
    )
    .flow(
      [
        [984, 534],
        [1246, 534],
        [1246, 522],
      ],
      [[1246, 522, 0]],
    )
    .flow(
      [
        [854, 534],
        [854, 522],
      ],
      [[854, 522, 0]],
    )
    .flow([
      [570, 554],
      [570, 549],
      [732, 549],
      [732, 554],
    ])
    .flow([
      [1172, 554],
      [1172, 549],
      [1336, 549],
      [1336, 554],
    ])
    .flow([
      [866, 534],
      [866, 554],
    ])
    .flow([
      [1038, 534],
      [1038, 554],
    ]);
  key(950, 534, 'X FEED', blank, null, { dim: 'ON' });
  key(950, 596, 'MODE SEL', blank, null, { dim: 'MAN' });
  [
    ['L TK 1', 609, 0],
    ['L TK 2', 691, 0],
    ['CTR 1', 864, 0],
    ['CTR 2', 1042, 1],
    ['R TK 1', 1209, 1],
    ['R TK 2', 1295, 1],
  ].forEach(([t, x, i], j) => key(x, 598, t, off(W.pump(i)), W.pumps, { id: j ? undefined : 'pumps', tip: '燃油泵 ' + t }));
  P.rule(472, 632, 1424, 632);
  P.tag(651, o + 42, 'DC BUS 1')
    .tag(1254, o + 42, 'DC BUS 2')
    .tag(651, o + 110, 'AC BUS 1')
    .tag(956, o + 110, 'AC ESS BUS')
    .tag(1254, o + 110, 'AC BUS 2')
    .flow(
      [
        [651, o + 100],
        [651, o + 54],
      ],
      [
        [651, o + 54, 0],
        [651, o + 76, 0],
      ],
    )
    .flow(
      [
        [1254, o + 100],
        [1254, o + 54],
      ],
      [
        [1254, o + 54, 0],
        [1254, o + 76, 0],
      ],
    )
    .flow(
      [
        [692, o + 110],
        [906, o + 110],
      ],
      [[904, o + 110, 90]],
    )
    .flow(
      [
        [1130, o + 110],
        [1006, o + 110],
      ],
      [[1008, o + 110, -90]],
    )
    .flow([
      [651, o + 122],
      [651, o + 152],
      [922, o + 152],
    ])
    .flow([
      [980, o + 152],
      [1254, o + 152],
      [1254, o + 122],
    ])
    .flow([
      [613, o + 170],
      [613, o + 165],
      [697, o + 165],
      [697, o + 170],
    ])
    .flow([
      [1206, o + 170],
      [1206, o + 165],
      [1290, o + 165],
      [1290, o + 170],
    ])
    .flow([
      [866, o + 218],
      [940, o + 218],
      [940, o + 206],
    ])
    .flow([
      [1040, o + 218],
      [968, o + 218],
      [968, o + 206],
    ])
    .flow([
      [590, o + 212],
      [628, o + 212],
    ])
    .flow([
      [1278, o + 212],
      [1318, o + 212],
    ]);
  key(
    555,
    o + 60,
    'COMMERCIAL',
    off(() => true),
    null,
  );
  key(
    555,
    o + 124,
    'GALY & CAB',
    off(() => true),
    null,
  );
  for (const [x, t] of [
    [793, 'BAT 1'],
    [1056, 'BAT 2'],
  ])
    P.plate((x as any) - 52, o + 45, 34.6, 14.4, tone(st.bg, 0.8))
      .text(x, o + 36, t, 2.6)
      .lcd(x, o + 67, 26, 8.6, W.volts, { c: '#ff9a62', size: 7.4 });
  P.text(920, o + 33, 'BAT', 2.8);
  key(
    899,
    o + 68,
    '1',
    off(() => s.bat),
    flip(s, 'bat'),
    { id: 'bat', tip: '電瓶 1' },
  );
  key(
    953,
    o + 68,
    '2',
    off(() => s.bat),
    flip(s, 'bat'),
    { tip: '電瓶 2' },
  );
  key(1158, o + 92, 'AC ESS FEED', blank, null, { dim: 'ALTN' });
  key(
    950,
    o + 174,
    'BUS TIE',
    off(() => true),
    null,
  );
  P.tall(992, o + 180, 'AUTO', 2.4);
  key(555, o + 202, 'IDG 1', blank, null, { cover: 'red' });
  key(1347, o + 202, 'IDG 2', blank, null, { cover: 'red' });
  const gen = (i: number) => () => (s.gen[i] ? [sim.f.engines[i].run ? '' : 'FAULT', AMBER, '', ''] : ['', '', 'OFF', WHITE]);
  key(657, o + 208, 'GEN 1', gen(0), W.at(s.gen, 0)[1], { id: 'gen' });
  key(1246, o + 208, 'GEN 2', gen(1), W.at(s.gen, 1)[1]);
  key(
    825,
    o + 208,
    'APU GEN',
    off(() => s.apuGen),
    flip(s, 'apuGen'),
  );
  key(1076, o + 208, 'EXT PWR', W.ext, W.extAct, { id: 'ext', dim: 'ON', tip: '地面電源' });
  P.rule(474, o + 248, 1420, o + 248);
  sel(
    568,
    o + 320,
    'PACK FLOW\nNORM',
    [
      ['LO', -50],
      ['HI', 50],
    ],
    {},
  );
  for (const [x, t] of [
    [797, 'COCKPIT'],
    [952, 'FWD CABIN'],
    [1104, 'AFT CABIN'],
  ])
    (sel(x, o + 320, '', [], { sweep: [-140, 140] }),
      P.tag(x, o + 270, t)
        .text((x as any) - 52, o + 356, 'COLD', 2.3)
        .text((x as any) + 50, o + 356, 'HOT', 2.3));
  key(
    1326,
    o + 324,
    'HOT AIR',
    off(() => true),
    null,
  );
  key(
    544,
    o + 398,
    'PACK 1',
    off(() => s.packs[0]),
    W.at(s.packs, 0)[1],
    { id: 'packs' },
  );
  key(
    1363,
    o + 398,
    'PACK 2',
    off(() => s.packs[1]),
    W.at(s.packs, 1)[1],
  );
  P.tag(664, o + 381, 'PACK 1')
    .tag(1256, o + 381, 'PACK 2')
    .flow([
      [664, o + 370],
      [664, o + 363],
      [1258, o + 363],
      [1258, o + 370],
    ])
    .flow(
      [
        [664, o + 410],
        [664, o + 394],
        [1088, o + 394],
      ],
      [[664, o + 396, 0]],
    )
    .flow([
      [1118, o + 394],
      [1258, o + 394],
      [1258, o + 410],
    ])
    .flow(
      [
        [818, o + 408],
        [818, o + 366],
      ],
      [[818, o + 368, 0]],
    )
    .flow(
      [
        [960, o + 412],
        [960, o + 396],
      ],
      [[960, o + 398, 0]],
    )
    .flow([
      [620, o + 418],
      [620, o + 413],
      [704, o + 413],
      [704, o + 418],
    ])
    .flow([
      [1206, o + 418],
      [1206, o + 413],
      [1290, o + 413],
      [1290, o + 418],
    ]);
  key(
    660,
    o + 460,
    'ENG 1 BLEED',
    off(() => s.bleed[0]),
    W.at(s.bleed, 0)[1],
  );
  key(812, o + 456, 'RAM AIR', blank, null, { cover: 'black' });
  key(
    952,
    o + 460,
    'APU BLEED',
    lit(() => s.apuBleed),
    flip(s, 'apuBleed'),
    { id: 'apuBleed', dim: 'ON' },
  );
  sel(1103, o + 462, 'X BLEED\nAUTO', [
    ['SHUT', -50],
    ['OPEN', 50],
  ]);
  key(
    1245,
    o + 460,
    'ENG 2 BLEED',
    off(() => s.bleed[1]),
    W.at(s.bleed, 1)[1],
  );
  P.rule(478, o + 498, 1416, o + 498);
  P.text(680, o + 522, 'ANTI ICE', 4)
    .text(954, o + 522, 'PROBE/WINDOW\nHEAT', 3.4)
    .text(1165, o + 520, 'CABIN PRESS', 4);
  key(
    523,
    o + 572,
    'WING',
    lit(() => s.wingIce),
    flip(s, 'wingIce'),
    { dim: 'ON' },
  );
  P.rule(562, o + 530, 562, o + 602)
    .rule(682, o + 530, 682, o + 602)
    .rule(854, o + 530, 854, o + 602)
    .rule(1022, o + 530, 1022, o + 602);
  for (const [i, x] of [
    [0, 725],
    [1, 819],
  ])
    key(
      x,
      o + 572,
      `ENG ${i + 1}`,
      lit(() => s.engIce[i]),
      () => (s.engIce[i] = !s.engIce[i]),
      { id: 'engIce', dim: 'ON' },
    );
  key(
    952,
    o + 572,
    '',
    lit(() => s.probe),
    flip(s, 'probe'),
    { id: 'pitot', dim: 'ON', tip: '探頭與風擋加溫' },
  );
  P.tall(988, o + 574, 'AUTO', 2.4);
  sw(1076, o + 574, 'MAN V/S CTL', () => true, null, { on: 'UP', off: 'DN' });
  key(1164, o + 572, 'MODE SEL', blank, null, { dim: 'MAN' });
  sel(1274, o + 572, 'LDG ELEV AUTO', [], { r: 9, sweep: [20, 340] });
  key(1378, o + 566, 'DITCHING', blank, null, { cover: 'black' });
  P.rule(478, o + 620, 1436, o + 620)
    .text(666, o + 632, 'EXT LT', 3.8)
    .text(950, o + 632, 'APU', 4.2)
    .text(1228, o + 628, 'INT LT', 3.8)
    .rule(890, o + 628, 890, o + 792)
    .rule(998, o + 628, 998, o + 792)
    .rule(1014, o + 712, 1416, o + 712);
  const light = (
    x: number,
    y: number,
    t: string,
    q: string,
    id?: string,
    a?: { grip: boolean } | { on: string } | { on: string; off: string },
  ) => sw(x, y, t, () => L[q], flip(L, q), { id, tip: t.replace('\n', ' '), ...a });
  light(518, o + 674, 'STROBE', 'strobe', 'strobe', { grip: true });
  P.tall(556, o + 676, 'AUTO', 2.2);
  light(612, o + 674, 'BEACON', 'beacon', 'beacon', { grip: true });
  light(713, o + 674, 'WING', 'wing', 'wing');
  light(827, o + 674, 'NAV & LOGO', 'nav', 'nav', { on: '2' });
  light(526, o + 760, 'RWY TURN OFF', 'taxi');
  light(624, o + 760, 'LAND  L', 'landing', 'landing', { grip: true });
  light(727, o + 760, 'LAND  R', 'landing', undefined, { grip: true });
  light(827, o + 760, 'NOSE', 'taxi', 'taxi', { on: 'T.O', off: 'OFF' });
  key(
    950,
    o + 686,
    'MASTER SW',
    lit(() => s.apuMaster),
    flip(s, 'apuMaster'),
    { id: 'apuMaster', dim: 'ON', tip: 'APU MASTER' },
  );
  key(950, o + 758, 'START', W.apuStart, W.apuGo, { id: 'apuStart', dim: 'ON', tip: 'APU START' });
  P.knob(1066, o + 670, 10, 'OVHD INTEG LT', { c: '#c9cac6', sweep: [-130, 130], ls: 2.4, ...W.integ });
  sw(1160, o + 674, 'ICE IND &\nSTBY COMPASS', () => true, null);
  sw(1249, o + 674, 'DOME', () => L.dome, W.dome, { on: 'BRT', grip: true, tip: '艙頂燈' });
  sw(1355, o + 674, 'ANN LT', () => true, null, { on: 'TEST', off: 'DIM' });
  sw(1062, o + 760, 'SEAT BELTS', () => s.belts, W.belts, { id: 'belts', tip: '安全帶指示燈' });
  sw(1148, o + 760, 'NO SMOKING', () => s.smoke, flip(s, 'smoke'));
  P.rule(1213, o + 730, 1213, o + 790);
  key(1250, o + 756, 'EMER EXIT LT', blank, null, {});
  sw(1336, o + 760, '', () => true, null, { off: 'OFF' });
  // Right column: third radio panel, computers, cargo, ventilation, manual start
  P.unit([1467, 14, 1896, 212])
    .unit([1467, 216, 1896, 404])
    .unit([1467, 408, 1896, 652])
    .unit([1467, 656, 1896, 756])
    .unit(
      [
        [1467, 760],
        [1896, 760],
        [1896, o + 645],
        [1467, o + 798],
      ],
      { cams: [790, o + 480, o + 600] },
    );
  ['VHF1', 'VHF2', 'VHF3', 'HF1', 'HF2', 'INT', 'CAB'].forEach((t, i) => {
    P.key(1537 + i * 47.5, 46, '', () => ['', '', i < 5 ? 'CALL' : i < 6 ? 'MECH' : 'ATT', '#d8d4ca'], null, { w: 13, h: 9 });
    small(P, 1537 + i * 48.5, 82, t, '#4a4f52');
    small(P, 1537 + i * 48.5, 174, ['VOR1', 'VOR2', 'MKR', 'ILS', 'MLS', 'ADF1', 'ADF2'][i], '#4a4f52');
  });
  P.key(1632, 138, '', () => ['VOICE', '#e2ded4'], null, { w: 13, h: 8 })
    .key(1679, 136, '', () => ['RESET', '#e2ded4'], null, { w: 13, h: 8 })
    .key(1818, 134, '', blank, null, { w: 13, h: 9, ring: true });
  P.text(1680, 668, 'FLT CTL', 3.6);
  [
    ['ELAC 2', 1558],
    ['SEC 2', 1640],
    ['SEC 3', 1720],
    ['FAC 2', 1801],
  ].forEach(([t, x]) =>
    key(
      x,
      716,
      t,
      off(() => true),
      null,
    ),
  );
  P.text(1675, o + 148, 'CARGO VENT', 3.4).rule(1673, o + 160, 1673, o + 284);
  key(
    1819,
    o + 194,
    'AFT ISOL VALVE',
    off(() => true),
    null,
  );
  P.rule(1470, o + 290, 1874, o + 300).text(1670, o + 308, 'CARGO SMOKE', 3.4);
  for (const [x, y] of [
    [1536, 358],
    [1823, 362],
  ])
    key(x, o + y, 'DISCH', blank, null, { cover: 'red' });
  key(1590, o + 370, 'FWD', blank, null, { dim: '' });
  key(1761, o + 372, 'AFT', blank, null, { dim: '' });
  rnd(1671, o + 370, 'TEST', null);
  P.rule(1470, o + 400, 1874, o + 410).text(1670, o + 416, 'VENTILATION', 3.4);
  key(1533, o + 472, 'BLOWER', blank, null, { dim: 'OVRD' });
  key(1619, o + 473, 'EXTRACT', blank, null, { dim: 'OVRD' });
  P.rule(1773, o + 424, 1773, o + 500);
  key(
    1818,
    o + 475,
    'CAB FANS',
    off(() => true),
    null,
  );
  P.rule(1470, o + 505, 1874, o + 516)
    .text(1582, o + 520, 'ENG MAN START', 3.2)
    .text(1774, o + 524, 'ENG N1 MODE', 3.2);
  [1534, 1627, 1731, 1822].forEach((x, i) => key(x, o + 576 + i * 2, String((i % 2) + 1), blank, null, { cover: 'black' }));
  P.rule(1470, o + 612, 1874, o + 626);
  sel(
    1590,
    o + 686,
    'WIPER',
    [
      ['OFF', 0],
      ['SLOW', 45],
      ['FAST', 90],
    ],
    { ...W.wiper, id: undefined, at: () => [0, 0.78, 1.57][s.wipers] },
  );
  rnd(1718, o + 666, 'RAIN RPLNT', null);
  // Aft: circuit breakers in nine rows, reading lights, loudspeaker
  const A = pit.panel(637, 488, BACK, { bg: st.bg, view: [0, 0, 0.7215], ppm: 2.6, name: '頂板後段斷路器' });
  housing(pit, A);
  A.unit([2, 2, 157, 146])
    .unit([2, 148, 157, 268])
    .unit([2, 270, 157, 362])
    .unit([2, 364, 157, 522])
    .unit([2, 524, 157, 674])
    .unit([160, 2, 542, 480], { cams: [40, 160, 300, 440] })
    .unit([160, 484, 542, 674])
    .unit([545, 2, 880, 190])
    .unit([545, 192, 880, 366])
    .unit([545, 368, 880, 544])
    .unit([545, 546, 880, 674]);
  const units = ['VHF', 'SDAC', 'DMC', 'FWC', 'ADIRU', 'FCDC', 'LGCIU', 'BSCU', 'ELAC', 'SFCC', 'FQI', 'PHC', 'TCAS', 'ILS', 'RMP', 'CIDS'];
  'HGFEDCBA'.split('').forEach((r, j) => {
    const y = 42 + j * 53;
    A.text(172, y, r, 4)
      .text(531, y, r, 4)
      .text(
        351,
        y - 26,
        ['OXYGEN   COM', 'LIGHTING   ELEC', 'NAV & PROBES', 'EIS', 'ANTI ICE   AIR COND', 'AUTO FLT', 'FLIGHT CONTROLS', 'ENGINE   FUEL'][
          j
        ],
        3,
      )
      .rule(186, y - 21, 516, y - 21);
    for (let i = 0; i < 14; i++) {
      if ((i * 5 + j * 3) % 13 === 4) continue;
      const x = 194 + i * 24.2,
        g = (i * 7 + j) % 5 < 2;
      A.dot(x, y, 6.2, g ? '#1d5a45' : '#161a1c')
        .dot(x, y, 4.6, '#0a0c0d')
        .text(x, y, ['3', '5', '7½', '10'][(i + j * 3) % 4], 3.4)
        .text(x, y - 13, units[(i * 3 + j) % 16], 2);
    }
  });
  const reader = (x: number, y: number, r = 0.03) => {
    const b = over(pit, A, x, y);
    b.look('#2a3035', 0)
      .lathe(
        [
          [0.002, r],
          [0.01, r * 0.98],
          [0.012, r * 0.86],
          [0.0, r * 0.72],
        ],
        28,
      )
      .look('#070808', 0)
      .tube([0, 0, 0.001], [0, 0, 0.002], r * 0.72, r * 0.72, 20)
      .look('#d9d4c4', 1)
      .tube([0, 0, 0.002], [0, 0, 0.006], r * 0.34, r * 0.3, 16);
    b.pop();
  };
  reader(58, 318);
  reader(95, 416, 0.024);
  reader(95, 486, 0.024);
  reader(642, 456);
  reader(352, 590, 0.036);
  A.knob(122, 318, 8, 'READING LT', { c: IVORY, bar: 1, at: () => 0 })
    .knob(712, 456, 8, 'READING LT', { c: IVORY, bar: 1, at: () => 0 })
    .knob(480, 600, 8, 'AUDIO SWITCHING\nNORM', {
      c: IVORY,
      bar: 1,
      at: () => 0,
      legends: [
        ['CAPT 3', -60],
        ['F/O 3', 60],
      ],
      ls: 2.6,
    })
    .text(80, 84, 'ELT', 3.6)
    .key(42, 104, '', blank, null, { cover: 'red', w: 13, h: 15 })
    .dot(100, 104, 4)
    .dot(138, 104, 5)
    .text(100, 128, 'CKPT DOOR CONT', 3.2)
    .text(712, 30, 'CVR HEAD SET', 2.8)
    .dot(630, 40, 7)
    .dot(208, 580, 14, '#cfcabc')
    .text(260, 560, 'TEST', 2.6)
    .key(262, 584, '', blank, null, { w: 12, h: 12 })
    .text(700, 588, 'DATA LOADING SELECTOR', 3)
    .lcd(700, 610, 60, 11, () => (s.dc ? 'FMS' : ''), { c: '#ffb066' });
  for (let i = 0; i < 8; i++)
    A.key(
      600 + (i % 4) * 66,
      104 + ((i / 4) | 0) * 58,
      ['HYD', 'LEAK', 'MEAS', 'VALVES', 'APU', 'BLUE', 'ENG 1', 'ENG 2'][i],
      blank,
      null,
      { w: 15, h: 15, cover: i % 3 ? undefined : 'black', ls: 2.3 },
    );
}
