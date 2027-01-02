// The 787 flight deck: four wide displays, aft pedestal and overhead.

import { eicas, engineFoot, lower, reference } from './instruments-boeing';
import { flightData, profile } from './instruments-airbus';
import { round } from './cabin';
import { clamp, Shape } from '../core/core';
import { STYLE, wires, on, over, gearLever, GREEN, AMBER, glareshield, lamp1, RED, WHITE, body, small, housing, CYAN } from './deck';
import { zAt, mcp, efis, W0, quadrant } from './deck-boeing';
import * as I from './instruments';
import * as instrumentsSystems from './instruments-systems';

// ---------------------------------------------------------------- 787

export function b787(pit, X) {
  const st = STYLE.B787,
    sim = pit.sim,
    s = sim.sys,
    B = pit.body,
    W = wires(pit),
    y = -0.487,
    P = pit.panel(1500, 262, { x: 0, y, z: zAt(y), t: 14 }, { bg: st.main, base: '#0c0d0e', ppm: 2.4, name: '主儀表板' }),
    at = (x: number) => 750 - x,
    nd = (g, m) => I.navigation(g, m);
  P.unit(
    [
      [70, 2],
      [694, 2],
      [694, 260],
      [2, 260],
      [2, 60],
    ],
    { plain: true, z: 0.003 },
  )
    .unit([696, 2, 804, 260], { cams: [12, 250], z: 0.003 })
    .unit(
      [
        [806, 2],
        [1430, 2],
        [1498, 60],
        [1498, 260],
        [806, 260],
      ],
      { plain: true, z: 0.003 },
    );
  const scr = (x: number, f, rate: number) => {
    const c = on(P, at(x), 131);
    pit.screen(c.x, c.y, c.z - 0.003, 14, 0.306, 0.214, 1024, f, { rate, bezel: '#23272a' });
  };
  for (const k of [1, -1]) {
    scr(
      k * 565,
      pit.duo((g, m) => pit.clockPage(g, m), I.pfdBoeing, [flightData, reference]),
      k > 0 ? 1 : 5,
    );
    scr(k * 224, k > 0 ? pit.duo(nd, eicas, [profile, engineFoot]) : pit.duo(lower, nd, [flightData, profile]), k > 0 ? 3 : 7);
  }
  // Centre strip: standby display, gear lever, autobrake, ground proximity keys
  {
    const c = on(P, 750, 40);
    pit.screen(c.x, c.y, c.z - 0.006, 14, 0.066, 0.066, 288, (g, m) => I.standby(g, m), { rate: 4, bezel: '#1a1d1f' });
  }
  P.text(718, 92, 'UP', 3.2).text(718, 164, 'DN', 3.2);
  {
    const b = over(pit, P, 718, 128);
    round(b.look('#050606', 0), 0.012, 0.06, 0.003, 0, -0.03, 0.0052, 0.005, 2);
    b.pop();
  }
  gearLever(pit, on(P, 718, 128, 0.004), 14, 0.024, true);
  const lamp = () => {
    const g = sim.f.gear;
    return !s.dc ? ['', ''] : g > 0.95 ? ['DOWN', GREEN] : g < 0.05 ? ['', ''] : ['▨▨', AMBER];
  };
  P.key(785, 98, 'GEAR', lamp, null, { w: 20, h: 13 })
    .key(
      785,
      124,
      'ALTN GEAR',
      () => (sim.f.gravity ? ['DOWN', AMBER] : ['', '', 'NORM', '#8b8f92']),
      () => sim.do('gearAlt'),
      { id: 'gearAlt', w: 17, h: 13, cover: undefined },
    )
    .key(
      785,
      150,
      'GND PROX',
      () => (s.terr ? ['', '', 'TERR', GREEN] : ['', '', 'TERR', '#8b8f92']),
      () => (s.terr = !s.terr),
      { w: 17, h: 13, tip: '在導航顯示器上顯示地形' },
    );
  P.knob(750, 206, 11, 'AUTOBRAKE', {
    c: '#7b8184',
    bar: 2,
    push: () => sim.do('autobrake', sim.f.controls.auto >= 3 ? 0 : (sim.f.controls.auto || 0) + 1),
    turn: (d) => sim.do('autobrake', clamp((sim.f.controls.auto || 0) + (d > 0 ? 1 : -1), 0, 3)),
    at: () => [-1.57, -0.5, 0.2, 1.57][sim.f.controls.auto || 0],
    id: 'autobrake',
    legends: [
      ['RTO', -130],
      ['OFF', -90],
      ['DISARM', -58],
      ['1', -28],
      ['2', 0],
      ['3', 28],
      ['4', 58],
      ['MAX', 90],
    ],
    ls: 2.5,
    tip: '自動煞車',
  });
  P.text(750, 238, 'FLAP LIMIT  1-240K  5-220K\n15-200K  25-180K  30-170K', 2.5);
  // Glareshield with its raised centre, mode control panel, warnings
  glareshield(pit, X, {
    c: '#1a1c1e',
    top: (a) => -0.2 - clamp((a - 0.4) / 0.2, 0, 1) ** 1.5 * 0.045 - clamp((a - 0.6) / 0.4, 0, 1) * 0.015,
    low: () => -0.324,
    lip: (a) => 0.8 - clamp((a - 0.6) / 0.42, 0, 1) ** 1.5 * 0.13,
  });
  for (const x of [0.52, 0.18, -0.18, -0.52]) lamp1(pit, x, -0.333, 0.85);
  const F = pit.panel(338, 76, { x: 0, y: -0.268, z: 0.797, t: 6 }, { bg: '#7a7e80', base: '#0b0c0d', ppm: 4.8, name: 'MCP 模式控制面板' });
  F.unit([1, 1, 337, 75], { cams: [], z: 0.003 });
  mcp(pit, F, true);
  for (const k of [1, -1]) {
    const E = pit.panel(
      131,
      72,
      { x: k * 0.238, y: -0.27, z: 0.797, t: 6 },
      { bg: '#7a7e80', base: '#0b0c0d', ppm: 4.8, name: 'EFIS 顯示控制' },
    );
    E.unit([1, 1, 130, 71], { cams: [], z: 0.003 });
    efis(pit, E, k, true);
    const S = pit.panel(76, 40, { x: k * 0.36, y: -0.277, z: 0.795, t: 6 }, { bg: '#26292b', base: '#0b0c0d', ppm: 4, name: '主警告' }),
      al = () => sim.sys.alerts;
    S.unit([1, 1, 75, 39], { cams: [], z: 0.002 });
    S.key(
      k > 0 ? 24 : 52,
      20,
      '',
      () =>
        al().some((a) => a[0] === 3) && !s.quiet
          ? ['WARNING', RED, 'CAUTION', '#5a4a26']
          : al().some((a) => a[0] === 2) && !s.quiet
            ? ['WARNING', '#5c2a26', 'CAUTION', AMBER]
            : ['WARNING', '#5c2a26', 'CAUTION', '#5a4a26'],
      () => (s.quiet = true),
      { w: 28, h: 24, tip: '主警告' },
    ).key(k > 0 ? 57 : 19, 20, 'CLOCK', W0, () => sim.do('chrono'), { round: true, w: 13, h: 13, tip: '計時' });
  }
  // Lower display and the stand behind it
  const L = pit.panel(440, 232, { x: 0, y: -0.704, z: 0.822, t: 38 }, { bg: '#4b5054', base: '#0b0c0d', ppm: 2.2, name: '下顯示器' });
  L.unit([1, 1, 439, 231], { z: 0.002, cams: [14, 218] });
  {
    const c = on(L, 220, 112);
    pit.screen(
      c.x,
      c.y,
      c.z - 0.002,
      38,
      0.306,
      0.2,
      1024,
      pit.duo((g, m) => pit.page(g, m, m.sys.mcdu ?? 'F-PLN'), lower, [reference, flightData]),
      { rate: 10, bezel: '#23272a' },
    );
  }
  L.key(
    34,
    70,
    'SYS',
    W0,
    () => {
      s.auto = false;
      s.page = I.PAGES[(I.PAGES.indexOf(s.page) + 1) % I.PAGES.length];
    },
    { w: 16, h: 14, tip: '下一頁系統頁' },
  )
    .key(
      34,
      110,
      'CDU',
      W0,
      () => (s.mcdu = instrumentsSystems.MCDU[(instrumentsSystems.MCDU.indexOf(s.mcdu ?? 'F-PLN') + 1) % instrumentsSystems.MCDU.length]),
      { w: 16, h: 14 },
    )
    .key(34, 150, 'CHKL', W0, null, { w: 16, h: 14 })
    .key(406, 70, 'INFO', W0, null, { w: 16, h: 14 })
    .key(406, 110, 'COMM', W0, null, { w: 16, h: 14 })
    .key(406, 150, 'ND', W0, null, { w: 16, h: 14 });
  const Q = pit.panel(470, 250, { x: 0, y: -0.794, z: 0.606, t: 86 }, { bg: st.bg, base: '#0b0c0d', ppm: 2.8, name: '多功能鍵盤' });
  Q.unit([1, 1, 122, 249], { cams: [14, 236] })
    .unit([348, 1, 469, 249], { cams: [14, 236] })
    .unit([124, 1, 346, 249], { plain: true, z: 0.001 });
  for (const x of [1, 348]) {
    const key = (
      a: number,
      b: number,
      t: string,
      act,
      o?: { w: number; h: number; c?: any } | { w: number } | { w: number; tip: string },
    ) => Q.key(x + a, b, '', () => [t, WHITE], act, { w: 14.5, h: 9.6, face: '#17191b', tip: t.replace('\n', ' '), ...o });
    [
      ['INIT\nREF', 'INIT'],
      ['RTE', 'F-PLN'],
      ['DEP\nARR', 'F-PLN'],
      ['ALTN', 'DATA'],
      ['VNAV', 'PERF'],
      ['FIX', 'RAD'],
      ['LEGS', 'F-PLN'],
      ['HOLD', 'RAD'],
      ['FMC\nCOMM', 'DATA'],
      ['PROG', 'PROG'],
      ['FUEL', 'FUEL'],
      ['NAV\nRAD', 'RAD'],
    ].forEach(([t, p], i) => key(13 + (i % 6) * 19, 14 + ((i / 6) | 0) * 13, t, () => (s.mcdu = p)));
    [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].forEach((t, i) =>
      key(56 + (i % 5) * 14, 46 + ((i / 5) | 0) * 13.4, t, () => sim.do('scratch', t), { w: 11, h: 10 }),
    );
    [...'123456789.0-'].forEach((t, i) =>
      key(11 + (i % 3) * 13.6, 46 + ((i / 3) | 0) * 13.4, t, () => sim.do('scratch', t), { w: 10.4, h: 10 }),
    );
    key(84, 113, 'DEL', () => sim.do('scratch', null), { w: 12 });
    key(98, 113, 'CLR', () => sim.do('scratch', null), { w: 12, tip: '清除' });
    key(112, 113, 'EXEC', () => sim.do('lsk', 0), { w: 12 });
    const b = over(pit, Q, x + 60, 178);
    round(b.look('#33383b', 0), 0.1, 0.074, 0.012, 0, -0.036, 0.004, 0.012, 3);
    round(b.look('#101213', 0), 0.066, 0.042, 0.003, 0, -0.01, 0.0105, 0.006, 2);
    round(b.look('#1c1f21', 4), 0.092, 0.03, 0.026, 0, -0.056, 0.012, 0.012, 3);
    b.pop();
    Q.text(x + 60, 236, 'CURSOR CONTROL', 2.6);
  }
  quadrant(pit, -0.786, 0.59, { wide: true, c: '#3f4448', grip: '#1b1e20', R: 0.13 });
  aft787(pit, W, st);
  body(pit, Q, 0.235, '#2a2e31');
  overhead787(pit, W, st);
}
/** The aft part of the 787 centre pedestal. */
export function aft787(pit, W, st: any) {
  const { sim, s } = W,
    P = pit.panel(470, 430, { x: 0, y: -0.806, z: 0.262, t: 88 }, { bg: st.bg, base: '#0b0c0d', ppm: 2.8, name: '中央台後段' }),
    k = { c: '#c9ccca' };
  P.unit([1, 1, 469, 78], { cams: [] })
    .unit([1, 81, 152, 236], { cams: [92, 226] })
    .unit([155, 81, 315, 236], { cams: [92, 226] })
    .unit([318, 81, 469, 236], { cams: [92, 226] })
    .unit([1, 239, 152, 344])
    .unit([155, 239, 315, 344])
    .unit([318, 239, 469, 344])
    .unit([1, 347, 469, 429]);
  P.text(235, 9, 'ENGINE FIRE', 3.4);
  for (const [i, x] of [
    [0, 170],
    [1, 300],
  ]) {
    P.key(
      x,
      42,
      '',
      () => (sim.f.engines[i].fire ? ['FIRE', '#ffffff'] : ['', '', i ? 'R' : 'L', '#e9b3ae']),
      () => {
        W.pull(i)();
        s.fail['fire' + (i + 1)] = false;
      },
      { w: 46, h: 24, face: '#7d1d16', tip: `發動機 ${i + 1} 滅火手柄` },
    );
    const b = over(pit, P, x, 42);
    round(b.look('#a8231a', 1), 0.05, 0.013, 0.018, 0, -0.0065, 0.012, 0.005, 2);
    b.pop();
  }
  P.text(70, 14, 'STAB', 3)
    .toggle(48, 46, 'L', () => true, null, { grip: true, on: 'NORM', off: 'CUTOUT' })
    .toggle(92, 46, 'R', () => true, null, { grip: true, on: 'NORM', off: 'CUTOUT' })
    .toggle(400, 46, 'ALTN FLAPS', () => true, null, { on: 'RET', off: 'EXT' })
    .key(370, 46, 'ARM', W0, null, { w: 16, h: 14 })
    .key(438, 46, 'PITCH TRIM', W0, null, { w: 16, h: 20, id: undefined });
  {
    const c = on(P, 438, 46),
      R = new Shape();
    R.look('#17191b', 0).tube([-0.007, 0, 0], [0.007, 0, 0], 0.017, 0.017, 26);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.2832;
      R.look('#3a4044', 0).box(0.013, 0.0016, 0.0016, 0, Math.cos(a) * 0.0175 - 0.0008, Math.sin(a) * 0.0175);
    }
    pit.lever(R, [c.x, c.y + 0.02, c.z], (m, q) => m.makeRotationX((q.trim + (sim.f.trimAlpha ?? 0) * 3) * 10).setPosition(c.x, c.y, c.z), {
      tip: '俯仰配平：滾輪或 [ ] 鍵',
      turn: (d) => sim.do('trim', d * 0.02),
      r: 0.03,
      id: 'trim',
    });
  }
  for (const [x, j] of [
    [1, 1],
    [318, 0],
  ]) {
    const c = on(P, x + 75, 122);
    pit.screen(c.x, c.y, c.z - 0.003, 88, 0.094, 0.058, 320, (g: CanvasRenderingContext2D, m, w: number, h: number) => tcp(g, m, w, h), {
      rate: 14,
      bezel: '#1a1d1f',
    });
    for (let i = 0; i < 4; i++)
      for (const e of [11, 140])
        P.key(x + e, 100 + i * 14, '', () => ['–', WHITE], j ? () => sim.do('swapFreq') : null, { w: 9, h: 7, tip: '交換主用與備用頻率' });
    ['VHF', 'HF', 'CAB', 'XPDR', 'TCAS', 'WXR'].forEach((t, i) =>
      P.key(
        x + 15 + i * 24,
        166,
        '',
        () => [t, WHITE],
        t === 'TCAS' ? () => (s.tcas = !s.tcas) : t === 'WXR' ? () => (s.wxr = !s.wxr) : t === 'XPDR' ? () => sim.do('ident') : null,
        { w: 18, h: 9, tip: { TCAS: 'TCAS 模式', WXR: '氣象雷達', XPDR: 'IDENT 識別' }[t] ?? t },
      ),
    );
    [...'123456789.0']
      .concat('CLR')
      .forEach((t, i) => P.key(x + 24 + (i % 3) * 19, 182 + ((i / 3) | 0) * 13.4, '', () => ['', '', t, WHITE], null, { w: 12, h: 10 }));
    P.knob(x + 110, 204, 11, '', {
      ...k,
      turn: j ? (d) => sim.do('tune', d) : undefined,
      at: () => (sim.atc?.dial ?? 0) * 0.3,
      tip: '調整備用頻率',
    }).text(x + 110, 226, 'BRT', 2.6);
    for (let i = 0; i < 6; i++) {
      P.key(x + 16 + i * 24, 256, '', () => ['', '', ['VHF L', 'VHF C', 'VHF R', 'FLT', 'CAB', 'PA'][i], '#cfd2cf'], null, {
        w: 18,
        h: 11,
      });
      small(P, x + 16 + i * 24, 278, '', '#a9afb0');
    }
    for (let i = 0; i < 4; i++) {
      P.key(x + 40 + i * 24, 298, '', () => ['', '', ['HF L', 'HF R', 'SAT 1', 'SAT 2'][i], '#cfd2cf'], null, { w: 18, h: 11 });
      small(P, x + 40 + i * 24, 318, '', '#a9afb0');
    }
    P.toggle(x + 16, 314, 'MIC', () => true, null, { on: '', off: 'INT' }).knob(x + 136, 312, 6, 'SPKR', { ...k, at: () => 0.6 });
  }
  P.text(235, 92, 'STANDBY RADIO', 3);
  {
    const c = on(P, 235, 122);
    pit.screen(c.x, c.y, c.z - 0.003, 88, 0.094, 0.05, 288, (g: CanvasRenderingContext2D, m, w: number, h: number) => tcp(g, m, w, h), {
      rate: 40,
      bezel: '#1a1d1f',
    });
  }
  P.text(235, 160, 'RUDDER TRIM', 3)
    .lcd(188, 180, 30, 12, () => `${Math.abs(sim.f.controls.yaw * 5).toFixed(1)}${sim.f.controls.yaw > 0 ? 'R' : 'L'}`, { c: '#f4f4ee' })
    .knob(240, 202, 15, '', {
      ...k,
      bar: 2,
      at: () => sim.f.controls.yaw * 1.2,
      legends: [
        ['NOSE L', -50],
        ['NOSE R', 50],
      ],
    })
    .key(292, 202, 'CANCEL', W0, null, { round: true, w: 12, h: 12 });
  P.text(235, 252, 'EVAC', 3);
  P.key(204, 276, 'COMMAND', W0, () => (sim.sound.alarm('Evacuate, evacuate', 3), sim.note('已發出撤離指令')), {
    cover: 'red',
    w: 17,
    h: 17,
  })
    .key(266, 276, 'HORN OFF', W0, null, { round: true, w: 12, h: 12 })
    .text(235, 306, 'FLT DECK DOOR', 3)
    .knob(235, 326, 8, '', {
      ...k,
      bar: 1,
      at: () => 0,
      legends: [
        ['UNLKD', -60],
        ['AUTO', 0],
        ['DENY', 60],
      ],
    });
  P.knob(60, 390, 10, 'FLOOD', { ...k, sweep: [-130, 130], ...W.flood }).knob(120, 390, 10, 'PANEL', {
    ...k,
    sweep: [-130, 130],
    ...W.integ,
  });
  {
    const b = over(pit, P, 320, 388);
    round(b.look('#24282a', 0), 0.23, 0.06, 0.008, 0, -0.03, 0.003, 0.004, 1);
    round(b.look('#0c0d0e', 0), 0.2, 0.006, 0.006, 0, 0.012, 0.008, 0.002, 1);
    b.pop();
  }
  body(pit, P, 0.235, st.dark ?? '#2a2e31');
}
const tcp = (g: CanvasRenderingContext2D, m, w: number, h: number) => {
  const k = w / 320;
  g.save();
  g.scale(k, k);
  g.fillStyle = '#04070a';
  g.fillRect(0, 0, 320, 200);
  g.font = '700 22px "B612 Mono", monospace';
  [
    ['VHF L', m.atc?.freq ?? '118.100', m.atc?.standby ?? '121.500'],
    ['VHF C', 'DATA', '131.725'],
    ['VHF R', '121.500', '118.700'],
    ['XPDR', m.squawk ?? '2000', m.sys.tcas ? 'TA/RA' : 'STBY'],
  ].forEach(([a, b, c], i) => {
    const y = 32 + i * 44;
    g.fillStyle = '#8fa3ad';
    g.textAlign = 'left';
    g.font = '600 14px "B612 Mono", monospace';
    g.fillText(a, 10, y - 14);
    g.font = '700 23px "B612 Mono", monospace';
    g.fillStyle = '#45ee7b';
    g.fillText(b, 10, y + 8);
    g.fillStyle = '#f3f3ec';
    g.textAlign = 'right';
    g.fillText(c, 310, y + 8);
  });
  g.restore();
};
/** Overhead of the 787: four columns, square keys with bars of light. */

export function overhead787(pit, W, st: any, names: Record<string, string> = {}) {
  const { sim, s, L, flip } = W,
    k = 0.672,
    P = pit.panel(
      955 * k,
      900 * k,
      { x: 0, y: 0.425, z: 0.215, t: -78 },
      { bg: st.bg, base: '#0b0c0d', view: [5, 20, k], ppm: 2.8, name: '頂板' },
    );
  for (const m of ['text', 'key', 'toggle', 'knob']) {
    const old = P[m].bind(P);
    P[m] = (x: number, y: number, t: string, ...r: any[]) => old(x, y, names[t] ?? t, ...r);
  }
  housing(pit, P, st.dark ?? '#141617');
  const key = (x: number | string | number, y: number | string | number, l: string | string | number, get, act, o: any = {}) =>
      P.key(x, y, l, () => (get ? (get() ? ['', '', o.t ?? 'ON', WHITE] : ['', '', 'OFF', AMBER]) : ['', '', '']), act, {
        w: 21,
        h: 21,
        ring: true,
        ls: 2.9,
        ...o,
      }),
    kn = (x: number | string | number, y: number, r: number, l: string | string | number, o) =>
      P.knob(x, y, r, l, { c: st.knob ?? '#c9ccca', bar: 2, at: () => 0, ls: 2.8, ...o }),
    sw = (x: number | string | number, y: number, l: string | string | number, g, a, o) =>
      P.toggle(x, y, l, g, a, { dark: true, ls: 2.8, ...o }),
    T = () => true,
    on2 = (g) => () => (g() ? ['', '', 'ON', WHITE] : ['', '', 'OFF', AMBER]);
  P.unit([8, 90, 245, 305])
    .unit([8, 308, 245, 610])
    .unit(
      [
        [8, 613],
        [245, 613],
        [245, 885],
        [120, 830],
        [8, 790],
      ],
      { cams: [640, 780] },
    )
    .unit([249, 22, 483, 108])
    .unit([249, 111, 483, 242])
    .unit([249, 245, 483, 402])
    .unit([249, 405, 483, 698])
    .unit([249, 701, 483, 905], { cams: [720, 890] })
    .unit([487, 22, 721, 402], { cams: [40, 270, 385] })
    .unit([487, 405, 721, 698])
    .unit([487, 701, 721, 905], { cams: [720, 890] })
    .unit([725, 22, 957, 402], { cams: [40, 270, 385] })
    .unit([725, 405, 957, 716])
    .unit(
      [
        [725, 719],
        [957, 719],
        [957, 790],
        [840, 830],
        [725, 885],
      ],
      { cams: [740, 780] },
    )
    .unit([8, 22, 245, 87], { cams: [] });
  P.text(127, 32, 'FLIGHT CONTROL SURFACES', 3.2);
  key(93, 62, 'TAIL', T, null, { h: 17 });
  key(197, 62, 'WINGS', T, null, { h: 17 });
  P.text(127, 112, 'IRS', 3.6);
  kn(74, 150, 11, 'L', {
    ...W.irs,
    id: 'irs',
    at: () => (s.irsOn ? 0.5 : -0.5),
    legends: [
      ['OFF', -40],
      ['ON', 40],
    ],
  });
  kn(180, 150, 11, 'R', {
    ...W.irs,
    id: undefined,
    at: () => (s.irsOn ? 0.5 : -0.5),
    legends: [
      ['OFF', -40],
      ['ON', 40],
    ],
  });
  P.lcd(127, 192, 60, 12, () => (s.irs >= 1 ? 'ALIGNED' : s.irsOn ? `${Math.ceil((1 - s.irs) * 7)} MIN` : ''), {
    c: '#f4f4ee',
    size: 8,
  }).text(127, 224, 'TOWING POWER', 2.8);
  key(127, 262, 'PRIMARY FLT COMPUTERS', T, null, { t: 'AUTO' });
  P.text(127, 320, 'ELECTRICAL', 3.8);
  key(130, 358, 'BATTERY', () => s.bat, flip(s, 'bat'), { id: 'bat', tip: '電瓶' });
  kn(194, 366, 11, 'APU', {
    push: () => {
      s.apuMaster = !s.apuMaster;
      if (s.apuMaster) s.apuStart = true;
    },
    turn: () => {
      s.apuMaster = !s.apuMaster;
      if (s.apuMaster) s.apuStart = true;
    },
    at: () => (s.apuStart && s.apu < 0.95 ? 0.9 : s.apuMaster ? 0 : -0.9),
    id: 'apuMaster',
    legends: [
      ['OFF', -55],
      ['ON', 0],
      ['START', 55],
    ],
    tip: 'APU 開關',
  });
  P.key(
    58,
    358,
    'APU START',
    () => [s.apu > 0.95 ? 'RUN' : '', GREEN, s.apuStart && s.apu < 0.95 ? 'START' : '', CYAN],
    () => {
      s.apuMaster = s.apuStart = true;
    },
    { id: 'apuStart', w: 21, h: 19, ring: true, tip: 'APU 啟動' },
  );
  P.flow(
    [
      [108, 440],
      [108, 478],
    ],
    [],
    '#dfe3e2',
  )
    .flow(
      [
        [150, 440],
        [150, 478],
      ],
      [],
      '#dfe3e2',
    )
    .flow(
      [
        [36, 505],
        [36, 478],
        [222, 478],
        [222, 505],
      ],
      [],
      '#dfe3e2',
    );
  key(110, 424, 'APU GEN L', () => s.apuGen, flip(s, 'apuGen'));
  key(148, 424, 'R', () => s.apuGen, flip(s, 'apuGen'));
  P.key(44, 452, 'EXT PWR', W.ext, W.extAct, { id: 'ext', w: 21, h: 19, ring: true, dim: 'ON', tip: '地面電源' }).key(
    82,
    452,
    '',
    W.ext,
    W.extAct,
    { w: 21, h: 19, ring: true, dim: 'ON', tip: '地面電源' },
  );
  [
    ['L1', 38, 0],
    ['L2', 96, 0],
    ['R1', 166, 1],
    ['R2', 214, 1],
  ].forEach(([t, x, i], j) => key(x, 520, 'GEN ' + t, W.at(s.gen, i)[0], W.at(s.gen, i)[1], { id: j ? undefined : 'gen' }));
  for (const x of [38, 96, 166, 214]) key(x, 572, '', null, null, { cover: 'red', w: 15, h: 13 });
  P.text(127, 600, 'DRIVE DISC', 2.8);
  const wiper = {
    legends: [
      ['OFF', 0],
      ['TIMER', 36],
      ['LOW', 72],
      ['HIGH', 108],
    ],
    push: () => (s.wipers = (s.wipers + 1) % 3),
    turn: () => (s.wipers = (s.wipers + 1) % 3),
    at: () => [0, 1.26, 1.88][s.wipers],
    tip: '雨刷',
  };
  key(64, 662, 'WASHER', null, null, { round: true, w: 14, h: 14 });
  kn(182, 680, 12, 'L WIPER', { ...wiper, id: 'wiper' });
  key(182, 768, 'L WXR', null, null, { round: true, w: 13, h: 13 });
  P.text(366, 32, 'BATTERY', 3);
  key(296, 66, 'TEST', null, null, { round: true, w: 12, h: 12 });
  key(416, 66, 'TOWING', null, null, { h: 17 });
  key(308, 148, 'NO CCE', null, null, { h: 17 });
  key(386, 148, 'CCR RESET L', null, null, { h: 17, ls: 2.5 });
  key(430, 148, 'R', null, null, { h: 17 });
  sw(308, 212, 'EMER LIGHTS', T, null, { grip: true, on: 'OFF', off: 'ON' });
  key(416, 210, 'PASS\nOXYGEN', null, null, { cover: 'black' });
  P.text(366, 256, 'WINDOW HEAT', 3.4);
  key(344, 292, 'BACKUP L', T, null, { h: 17 });
  key(388, 292, 'R', T, null, { h: 17 });
  P.text(366, 326, 'PRIMARY', 2.8);
  ['L SIDE', 'L FWD', 'R FWD', 'R SIDE'].forEach((t, i) =>
    key(300 + i * 44, 366, t, () => s.probe, flip(s, 'probe'), { id: i ? undefined : 'pitot', tip: '風擋與探頭加溫' }),
  );
  key(366, 442, 'RAM AIR\nTURBINE', null, () => sim.note?.('已放出衝壓渦輪'), { cover: 'black' });
  P.text(366, 498, 'HYDRAULIC', 3.8);
  key(280, 538, 'L ENG', W.hyd(0)[0], W.hyd(0)[1]);
  key(448, 538, 'R ENG', W.hyd(2)[0], W.hyd(2)[1]);
  [
    ['C1 ELEC', 336, 1],
    ['C2 ELEC', 398, 1],
    ['L ELEC', 336, 0],
    ['R ELEC', 398, 2],
  ].forEach(([t, x, i], j) =>
    kn(x, 548 + (j > 1 ? 66 : 0), 9, t, {
      at: () => (W.hyd(i)[0]() ? 0 : -0.9),
      push: W.hyd(i)[1],
      legends: [
        ['OFF', -52],
        ['AUTO', 0],
        ['ON', 52],
      ],
      tip: '液壓泵 ' + t,
      ls: 2.5,
    }),
  );
  P.text(366, 664, 'DEMAND PUMPS', 2.8);
  P.text(366, 712, 'PASS SIGNS', 3.2);
  key(292, 738, 'CABIN COMM', null, W.chime, { round: true, w: 13, h: 13, ls: 2.5 });
  kn(366, 742, 9, 'SEAT BELTS', {
    push: W.belts,
    turn: W.belts,
    at: () => (s.belts ? 0.9 : -0.9),
    id: 'belts',
    legends: [
      ['OFF', -52],
      ['AUTO', 0],
      ['ON', 52],
    ],
    ls: 2.5,
    tip: '安全帶指示燈',
  });
  key(440, 738, 'NO SMOKE', () => s.smoke, flip(s, 'smoke'), { h: 15, ls: 2.5 });
  P.rule(256, 766, 476, 766);
  kn(282, 808, 9, 'OVHD PANEL', { sweep: [-130, 130], bar: 0, at: W.integ.at, turn: W.integ.turn, ls: 2.5 });
  kn(338, 808, 9, 'DOME', { sweep: [-130, 130], bar: 0, push: W.dome, turn: W.dome, at: () => (L.dome ? 1.4 : -1.8), tip: '艙頂燈' });
  key(392, 806, 'STORM', null, null, { h: 15, w: 19 });
  kn(446, 808, 9, 'BRIGHT', { sweep: [-130, 130], bar: 0, ...W.flood, id: undefined });
  P.text(382, 836, 'LANDING', 3).rule(300, 836, 350, 836).rule(414, 836, 466, 836);
  [
    ['LEFT', 330],
    ['NOSE', 382],
    ['RIGHT', 434],
  ].forEach(([t, x], i) =>
    sw(x, 874, t, () => L.landing, flip(L, 'landing'), { id: i ? undefined : 'landing', on: 'OFF', off: 'ON', tip: '落地燈' }),
  );
  P.text(560, 36, 'CVR', 3);
  key(536, 62, 'TEST', null, null, { round: true, w: 12, h: 12 });
  key(590, 62, 'ERASE', null, null, { round: true, w: 12, h: 12 });
  P.text(652, 118, 'CARGO FIRE', 3.4);
  key(628, 156, 'ARM FWD', null, null, { h: 17, ls: 2.6 });
  key(676, 156, 'AFT', null, null, { h: 17 });
  key(664, 214, 'DISCH', null, null, { cover: 'black' });
  key(604, 214, 'TEST', null, null, { round: true, w: 12, h: 12 });
  P.rule(496, 246, 714, 246).text(604, 256, 'ENGINE', 3.4);
  key(556, 290, 'EEC MODE L', T, null, { t: 'NORM', h: 17 });
  key(652, 290, 'R', T, null, { t: 'NORM', h: 17 });
  for (const [i, x] of [
    [0, 556],
    [1, 652],
  ])
    kn(x, 356, 12, `START ${i ? 'R' : 'L'}`, {
      push: () => {
        s.mode = 1;
        if (!sim.f.engines[i].run) s.starting[i] = !s.starting[i];
      },
      at: () => (s.starting[i] ? -0.7 : 0.4),
      legends: [
        ['START', -44],
        ['NORM', 30],
      ],
      id: i ? undefined : 'mode',
      tip: `發動機 ${i + 1} 起動`,
    });
  P.text(604, 414, 'FUEL JETTISON', 3.4);
  key(530, 446, 'NOZZLE L', null, null, { h: 17, cover: 'red' });
  key(570, 446, 'R', null, null, { h: 17, cover: 'red' });
  kn(626, 448, 7, 'TO REMAIN', { bar: 0, ls: 2.4 });
  key(680, 446, 'ARM', null, null, { h: 17 });
  P.rule(496, 476, 714, 476).text(604, 484, 'FUEL', 3.8);
  P.flow(
    [
      [552, 604],
      [552, 490],
    ],
    [[552, 492, 0]],
    '#dfe3e2',
  )
    .flow(
      [
        [656, 604],
        [656, 490],
      ],
      [[656, 492, 0]],
      '#dfe3e2',
    )
    .flow(
      [
        [552, 514],
        [656, 514],
      ],
      [],
      '#dfe3e2',
    );
  key(603, 520, 'CROSSFEED', null, null, { h: 17, dim: 'OPEN', ls: 2.5 });
  [
    ['L FWD', 522, 520, 0],
    ['L AFT', 522, 566, 0],
    ['R FWD', 686, 520, 1],
    ['R AFT', 686, 566, 1],
    ['CTR L', 582, 598, 0],
    ['CTR R', 626, 598, 1],
  ].forEach(([t, x, y, i], j) => key(x, y, t, W.pump(i), W.pumps, { id: j ? undefined : 'pumps', h: 17, ls: 2.5, tip: '燃油泵 ' + t }));
  key(603, 658, 'BALANCE', null, null, { h: 17 });
  P.text(604, 712, 'ANTI-ICE', 3.4);
  const three = {
    legends: [
      ['OFF', -52],
      ['AUTO', 0],
      ['ON', 52],
    ],
    ls: 2.5,
  };
  kn(534, 744, 9, 'WING', { ...three, push: flip(s, 'wingIce'), at: () => (s.wingIce ? 0.9 : 0), tip: '機翼防冰' });
  for (const [i, x] of [
    [0, 604],
    [1, 672],
  ])
    kn(x, 744, 9, `ENG ${i ? 'R' : 'L'}`, {
      ...three,
      push: () => (s.engIce[i] = !s.engIce[i]),
      at: () => (s.engIce[i] ? 0.9 : 0),
      id: i ? undefined : 'engIce',
      tip: '發動機防冰',
    });
  P.rule(494, 764, 714, 764);
  [
    ['BEACON', 'beacon', 524],
    ['NAV', 'nav', 558],
    ['LOGO', 'logo', 592],
    ['WING', 'wing', 626],
  ].forEach(([t, q, x]) =>
    P.key(
      x,
      802,
      t,
      on2(() => L[q]),
      flip(L, q),
      { id: q, w: 19, h: 17, ring: true, ls: 2.5 },
    ),
  );
  sw(680, 804, 'IND LTS', T, null, { on: 'TEST', off: 'DIM' });
  [
    ['RWY\nTURNOFF', 'taxi', 536],
    ['TAXI', 'taxi', 626],
    ['STROBE', 'strobe', 672],
  ].forEach(([t, q, x], i) =>
    sw(x, 870, t, () => L[q], flip(L, q), { id: i ? q : undefined, on: 'OFF', off: 'ON', tip: (t as any).replace('\n', ' ') }),
  );
  sw(574, 870, '', () => L.taxi, flip(L, 'taxi'), { on: 'OFF', off: 'ON' });
  P.text(838, 36, 'SERVICE INTERPHONE', 2.8);
  key(838, 66, '', null, null, { h: 17, dim: 'ON' });
  sw(838, 150, 'ELT', T, null, { grip: true, on: 'ARMED', off: 'ON' });
  key(910, 148, 'ARM', null, null, { h: 17 });
  P.rule(734, 184, 948, 184).text(836, 192, 'CARGO TEMP', 3.2);
  kn(838, 228, 10, '', { sweep: [-130, 130] });
  key(912, 226, 'BULK', T, null, { h: 17 });
  P.text(836, 300, 'AIR CONDITIONING', 3.6);
  [
    ['EQUIP FWD', 766],
    ['AFT', 802],
    ['GASPER', 874],
    ['LWR', 912],
  ].forEach(([t, x]) => key(x, 344, t, T, null, { h: 17, w: 19, t: 'AUTO', ls: 2.5 }));
  kn(782, 434, 11, 'FLT DECK TEMP', { sweep: [-130, 130], ls: 2.5 });
  kn(895, 434, 11, 'CABIN TEMP', { sweep: [-130, 130], ls: 2.5 });
  key(838, 424, 'RESET', null, null, { round: true, w: 12, h: 12 });
  key(768, 484, 'L PACK', () => s.packs[0], W.at(s.packs, 0)[1], { id: 'packs', t: 'AUTO' });
  key(910, 484, 'R PACK', () => s.packs[1], W.at(s.packs, 1)[1], { t: 'AUTO' });
  key(822, 488, 'TRIM L', T, null, { h: 17, w: 17, ls: 2.5 });
  key(856, 488, 'R', T, null, { h: 17, w: 17 });
  key(796, 540, 'APU BLEED', () => s.apuBleed, flip(s, 'apuBleed'), { id: 'apuBleed', h: 17, ls: 2.5 });
  key(878, 540, 'VENT', T, null, { h: 17, t: 'NORM' });
  P.text(836, 584, 'PRESSURIZATION', 3.4);
  key(778, 632, 'OUTFLOW FWD', T, null, { h: 17, t: 'AUTO', ls: 2.4 });
  key(838, 632, 'AFT', T, null, { h: 17, t: 'AUTO' });
  kn(896, 650, 9, 'LDG ALT', { bar: 0, ls: 2.5 });
  sw(778, 684, '', T, null, { on: 'OPEN', off: 'CLOSE' });
  sw(838, 684, '', T, null, { on: 'OPEN', off: 'CLOSE' });
  kn(778, 756, 12, 'R WIPER', wiper);
  key(904, 754, 'WASHER', null, null, { round: true, w: 14, h: 14 });
  key(770, 810, 'R WXR', null, null, { round: true, w: 13, h: 13 });
  const A = pit.panel(640, 330, { x: 0, y: 0.5, z: -0.26, t: -88 }, { bg: st.bg, base: '#0b0c0d', ppm: 2, name: '頂板後段' });
  housing(pit, A, st.dark ?? '#141617');
  A.unit([1, 1, 200, 329]).unit([203, 1, 437, 329]).unit([440, 1, 639, 329]);
  for (const x of [100, 540]) {
    const b = over(pit, A, x, 90);
    b.look('#24282a', 0)
      .lathe(
        [
          [0.002, 0.034],
          [0.012, 0.033],
          [0.014, 0.029],
          [0.002, 0.022],
        ],
        30,
      )
      .look('#e3dcc6', 1)
      .tube([0, 0, 0.002], [0, 0, 0.007], 0.02, 0.016, 20);
    b.pop();
  }
  A.text(320, 14, 'MAINTENANCE', 3.4);
  for (let i = 0; i < 12; i++)
    A.key(
      240 + (i % 4) * 54,
      50 + ((i / 4) | 0) * 60,
      ['APU FIRE', 'FDR', 'EEC L', 'EEC R', 'CBIC', 'GND TEST', 'BKUP GEN', 'FUEL', 'NAV DB', 'DATA LOAD', 'LIGHTS', 'SPARE'][i],
      W0,
      null,
      { w: 20, h: 18, ring: true, cover: i % 5 ? undefined : 'black' },
    );
  A.key(
    320,
    260,
    'APU FIRE HANDLE',
    () => ['', '', 'APU', '#e9b3ae'],
    () => (s.apuMaster = false),
    { w: 46, h: 22, face: '#7d1d16', tip: 'APU 滅火手柄' },
  );
  for (const x of [100, 540])
    for (let i = 0; i < 4; i++)
      A.knob(x - 48 + i * 32, 210, 8, ['MAP', 'CHART', 'READ', 'FOOT'][i], { c: '#c9ccca', at: () => i * 0.5 - 0.7 });
}
