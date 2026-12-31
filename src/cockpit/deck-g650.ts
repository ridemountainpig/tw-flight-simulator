// The G650 flight deck: four wide screens, small screens and controllers in the glareshield, two keyboards either side of the thrust levers, a single overhead with a breaker panel behind it.
import { Shape, DEG, FT, clamp } from '../core/core';
import { round } from './cabin';
import {
  STYLE,
  GREEN,
  WHITE,
  AMBER,
  RED,
  on,
  over,
  wires,
  pilot,
  glareshield,
  gearLever,
  lamp1,
  body,
  housing,
  tone,
  range,
  warn,
  caution,
} from './deck';
import { W0, quadrant, cdu } from './deck-boeing';
import * as Z from './biz-pages';

const LEAN = 14,
  zAt = (y: number) => 0.92 + (y + 0.51) * Math.tan(LEAN * DEG) - 0.012,
  base = '#0e1012',
  BLUE = '#6fb4ff';

/** Lays out the G650 flight deck. */
export function g650(pit, X) {
  const st = STYLE.G650,
    sim = pit.sim,
    s = sim.sys,
    B = pit.body,
    W = wires(pit),
    y = -0.484,
    P = pit.panel(1500, 286, { x: 0, y, z: zAt(y), t: LEAN }, { bg: st.main, base, ppm: 2.5, name: '主儀表板' }),
    at = (x: number) => 750 - x,
    al = warn(sim),
    am = caution(sim);
  P.unit(
    [
      [70, 2],
      [1430, 2],
      [1498, 70],
      [1498, 284],
      [2, 284],
      [2, 70],
    ],
    { cams: [], z: 0.003 },
  );
  const scr = (x: number, f, rate: number) => {
      const c = on(P, at(x), 126);
      P.plate(at(x) - 153, 126 - 114, 306, 228, '#15181a');
      pit.screen(c.x, c.y, c.z - 0.003, LEAN, 0.292, 0.212, 880, f, { rate, bezel: '#1b1e20' });
    },
    fly = (g, m, w: number, h: number) => Z.pfd(g, m, w, h);
  scr(465, fly, 1);
  scr(155, Z.mapScreen, 4);
  scr(-155, Z.systemScreen, 5);
  scr(-465, fly, 3);
  for (const k of [1, -1]) {
    const m = (x: number) => at(k * x);
    P.lcd(
      m(662),
      96,
      34,
      14,
      () => {
        if (sim.lap) return sim.elapsed();
        const t = Math.floor(sim.minuteOfDay ?? 0);
        return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
      },
      { c: '#ff8a3a', size: 10 },
    )
      .text(m(662), 82, 'CLOCK', 3)
      .key(m(662), 118, 'CHRONO', W0, () => sim.do('chrono'), { w: 15, h: 10, tip: '計時' })
      .knob(m(662), 160, 8, 'PFD DIM', { bar: 1, at: () => 0.7 })
      .knob(m(662), 200, 8, 'MFD DIM', { bar: 1, at: () => 0.7 });
  }
  P.plate(at(465) - 34, 251, 68, 16, '#2a0f0f')
    .text(at(465), 259, 'EMERGENCY EXIT', 4.4, '#ff6a5a')
    .text(at(0), 262, 'B - 65008', 9, '#c9d0d4')
    .text(at(-465), 259, 'VMO 340 KT  MMO .925   VFE 10°-250  20°-220  39°-180   VLO 225  VLE 250', 3);
  // Glareshield, full width
  glareshield(pit, X, {
    c: '#24272a',
    top: (a) => -0.198 - clamp((a - 0.55) / 0.2, 0, 1) ** 1.5 * 0.05 - clamp((a - 0.75) / 0.3, 0, 1) * 0.01,
    low: () => -0.324,
    lip: (a) => 0.8 - clamp((a - 0.66) / 0.4, 0, 1) ** 1.5 * 0.13,
  });
  for (const x of [0.46, 0.15, -0.15, -0.46]) lamp1(pit, x, -0.331, 0.85);
  const { ap, turn, spd, hdg0, alt, vs } = pilot(pit),
    G = pit.panel(372, 96, { x: 0, y: -0.271, z: 0.797, t: 6 }, { bg: st.bg, base, ppm: 4.6, name: 'MCP 模式控制面板' }),
    num = { c: '#ffb36b', size: 10 },
    key = (x: number, yy: number, t: string, f, act, o = {}) =>
      G.key(x, yy, t, () => (f() ? ['▬▬', GREEN, '', ''] : ['', '', '', '']), act, { w: 17, h: 10, ls: 2.7, ...o }),
    kn = { c: '#2c3033' };
  G.unit([1, 1, 371, 95], { cams: [10, 86], z: 0.003 }).text(186, 6, 'FLIGHT GUIDANCE', 2.8);
  key(
    24,
    26,
    'FD',
    () => ap.fd,
    () => (ap.fd = !ap.fd),
    { id: 'fd', tip: '飛行導引' },
  );
  key(
    24,
    52,
    'VNAV',
    () => ap.managed,
    () => sim.do('managed'),
  );
  key(
    24,
    78,
    'LNAV',
    () => ap.lat === 'NAV',
    () => sim.do('navMode'),
    { id: 'lnav' },
  );
  G.text(68, 15, 'SPEED', 3)
    .lcd(68, 26, 36, 13, spd, num)
    .knob(68, 50, 10, '', {
      ...kn,
      turn: turn('selSpd'),
      push: () => sim.do('managed'),
      at: () => ap.sel.spd * 0.2,
      tip: '速度：滾輪調整，點一下切換 VNAV 速度',
    });
  key(
    68,
    78,
    'A/T',
    () => ap.thr || ap.armedThr,
    () => sim.do('athr'),
    { id: 'athr', tip: '自動推力' },
  );
  G.text(120, 15, 'HEADING', 3)
    .lcd(120, 26, 34, 13, hdg0, num)
    .knob(120, 50, 10, '', {
      ...kn,
      turn: turn('selHdg'),
      push: () => sim.do('hdgMode'),
      at: () => ap.sel.hdg,
      tip: '航向：滾輪調整，點一下使用 HDG',
    });
  key(
    120,
    78,
    'HDG',
    () => ap.lat === 'HDG',
    () => sim.do('hdgMode'),
  );
  key(
    166,
    26,
    'APPR',
    () => ap.gs || ap.appr,
    () => sim.do('appr'),
    { id: 'appr', tip: '進場：攔截左右定位台與下滑道' },
  );
  key(
    166,
    52,
    'LOC',
    () => ap.loc || ap.lat === 'LOC',
    () => sim.do('loc'),
  );
  key(166, 78, 'BANK', () => false, null);
  G.key(
    204,
    32,
    'AP',
    () => (ap.on ? ['▬▬', GREEN, '', ''] : ['', '', '', '']),
    () => sim.do('ap'),
    { id: 'ap', w: 24, h: 13, tip: '自動駕駛' },
  ).key(
    204,
    72,
    '',
    () => ['', '', 'DISENGAGE', '#ff8f7a'],
    () => sim.do('apOff'),
    { w: 26, h: 11, tip: '解除自動駕駛' },
  );
  G.text(250, 15, 'VS / FPA', 3)
    .lcd(250, 26, 40, 13, vs, num)
    .knob(250, 50, 9, '', {
      ...kn,
      dark: true,
      turn: turn('selVs'),
      push: () => sim.do('level'),
      at: () => ap.sel.vs * 0.2,
      tip: '升降率：滾輪調整，點一下改平',
    });
  key(
    250,
    78,
    'VS',
    () => ap.vert === 'VS',
    () => sim.do('selVs', 0),
  );
  key(
    290,
    38,
    'FLCH',
    () => ap.vert === 'CLB' || ap.vert === 'DES',
    () => sim.do('altMode'),
  );
  key(
    290,
    78,
    'ALT',
    () => ap.vert === 'ALT' && ap.on,
    () => sim.do('level'),
    { tip: '保持目前高度' },
  );
  G.text(336, 15, 'ALTITUDE', 3)
    .lcd(336, 26, 44, 13, alt, num)
    .knob(336, 54, 11, '', {
      ...kn,
      turn: turn('selAlt'),
      push: () => sim.do('altMode'),
      at: () => ap.sel.alt * 0.01,
      tip: '高度：滾輪調整',
    })
    .key(336, 82, 'MAN / 1000', W0, null, { w: 14, h: 7, ls: 2.3 });
  for (const k of [1, -1]) {
    const S = pit.panel(142, 96, { x: k * 0.262, y: -0.271, z: 0.797, t: 6 }, { bg: st.bg, base, ppm: 4.4, name: '備用顯示與無線電' });
    S.unit([1, 1, 141, 95], { cams: [], z: 0.003 });
    const c = on(S, 71, 46);
    pit.screen(c.x, c.y, c.z - 0.002, 6, 0.1, 0.076, 420, k > 0 ? Z.backup : Z.radios, { rate: k > 0 ? 3 : 14, bezel: '#17191b' });
    for (let i = 0; i < 5; i++)
      for (const x of [10, 132])
        S.key(x, 16 + i * 15, '', () => ['–', WHITE], k < 0 && i === 0 ? () => sim.do('swapFreq') : null, {
          w: 9,
          h: 7,
          tip: k < 0 && i === 0 ? '交換主用與備用頻率' : '選擇',
        });
    S.knob(k < 0 ? 26 : 116, 90, 4.6, '', {
      ...kn,
      turn: k < 0 ? (d) => sim.do('tune', d) : (d) => sim.do('baro', -d),
      at: () => (k < 0 ? (sim.atc?.dial ?? 0) * 0.3 : s.baro * 0.2),
      tip: k < 0 ? '調整備用頻率' : '備用儀表氣壓撥定',
    });
    // Display controller beside it
    const D = pit.panel(126, 90, { x: k * 0.4, y: -0.277, z: 0.795, t: 6 }, { bg: st.bg, base, ppm: 4.4, name: 'EFIS 顯示控制' }),
      lit = (f) => () => (f() ? ['▬', GREEN, '', ''] : ['', '', '', '']);
    D.unit([1, 1, 125, 89], { cams: [], z: 0.003 });
    [
      ['HSI/ARC', () => s.ndMode === 'ARC', () => sim.do('ndMode')],
      ['WX', () => s.wxr, () => (s.wxr = !s.wxr)],
      ['TERR', () => s.terr, () => (s.terr = !s.terr)],
      ['TCAS', () => s.tcas, () => (s.tcas = !s.tcas)],
      ['WPT', () => s.wpt, () => (s.wpt = !s.wpt)],
      ['APT', () => s.arpt, () => (s.arpt = !s.arpt)],
      ['NAV', () => s.vor, () => (s.vor = !s.vor)],
      ['VNAV', () => s.cstr, () => (s.cstr = !s.cstr)],
    ].forEach(([t, f, a], i) =>
      D.key(15 + (i % 4) * 21, 14 + ((i / 4) | 0) * 21, t as string, lit(f), a, { w: 15, h: 9, ls: 2.4, tip: `導航顯示器：${t}` }),
    );
    D.text(24, 52, 'RANGE', 2.7)
      .knob(24, 68, 8, '', {
        ...kn,
        turn: (d) => range(s, d),
        push: () => range(s, s.range >= 320 ? -9 : 1),
        at: () => Math.log2(s.range / 10) * 0.55 - 1.3,
        tip: '導航顯示範圍',
      })
      .text(62, 52, 'BARO SET', 2.7)
      .knob(62, 68, 8, '', {
        ...kn,
        turn: (d) => sim.do('baro', -d),
        push: () => sim.do('std'),
        at: () => s.baro * 0.2,
        id: k > 0 ? 'baro' : undefined,
        tip: '氣壓撥定：滾輪調整，點一下 STD',
      });
    D.key(
      106,
      18,
      '',
      () => [al.state()[0] ? 'MASTER' : '', RED, al.state()[0] ? 'WARN' : 'WARN', al.state()[0] ? RED : '#5a2a26'],
      al.hush,
      { w: 26, h: 18, tip: '主警告' },
    )
      .key(106, 44, '', () => [am.state()[0] ? 'MASTER' : '', AMBER, 'CAUT', am.state()[0] ? AMBER : '#5a4a26'], am.hush, {
        w: 26,
        h: 18,
        tip: '主警告',
      })
      .key(106, 70, 'EVENT', W0, null, { w: 14, h: 9, ls: 2.4 });
  }
  // Centre stand: gear, autobrake and engine start across the top, a keyboard and screen on each side of the thrust levers
  const E = pit.panel(424, 322, { x: 0, y: -0.733, z: 0.808, t: 48 }, { bg: st.low, base, ppm: 2.9, name: '中央台' });
  E.tilt = 48;
  E.unit([1, 1, 423, 80], { cams: [12, 70], z: 0.002 })
    .unit([1, 82, 149, 321], { cams: [], z: 0.002 })
    .unit([275, 82, 423, 321], { cams: [], z: 0.002 })
    .unit([151, 82, 273, 321], { cams: [], z: 0.002, bg: tone(st.low, 0.72) });
  cdu(pit, E, 1, 80);
  cdu(pit, E, 275, 80);
  for (const [i, x, t] of [
    [0, 32, 'L'],
    [1, 392, 'R'],
  ] as [number, number, string][]) {
    E.text(x, 7, `${t} FIRE`, 3.4).key(
      x,
      40,
      '',
      () => (sim.f.engines[i].fire ? ['FIRE', '#ffffff', t, '#ffffff'] : ['', '', t, '#ffd8d2']),
      () => {
        W.pull(i)();
        s.fail['fire' + (i + 1)] = false;
      },
      { w: 22, h: 46, face: '#8d1f17', tip: `發動機 ${i + 1} 滅火手柄` },
    );
    const b = over(pit, E, x, 40);
    round(b.look('#a8231a', 1), 0.026, 0.012, 0.024, 0, -0.026, 0.004, 0.005, 2);
    b.pop();
  }
  E.text(92, 8, 'AUTOBRAKE', 3.4).knob(92, 42, 11, '', {
    c: '#d6dadb',
    bar: 2,
    push: () => sim.do('autobrake', sim.f.controls.auto >= 3 ? 0 : (sim.f.controls.auto || 0) + 1),
    turn: (d) => sim.do('autobrake', clamp((sim.f.controls.auto || 0) + (d > 0 ? 1 : -1), 0, 3)),
    at: () => [-0.9, -0.2, 0.45, 1.1][sim.f.controls.auto || 0],
    id: 'autobrake',
    legends: [
      ['OFF', -52],
      ['LOW', -12],
      ['MED', 26],
      ['MAX/RTO', 63],
    ],
    ls: 2.7,
    tip: '自動煞車',
  });
  E.text(172, 8, 'ENGINE START', 3.4).key(
    150,
    32,
    'START MASTER',
    () => (s.mode ? ['', '', 'ON', BLUE] : ['', '', 'OFF', WHITE]),
    () => sim.do('mode'),
    { id: 'mode', w: 20, h: 14, ls: 2.4, tip: '發動機啟動模式' },
  );
  for (const i of [0, 1])
    E.key(
      180 + i * 24,
      32,
      i ? 'R START' : 'L START',
      () => (s.starting[i] ? ['', '', 'ON', BLUE] : ['', '', '', '']),
      () => {
        if (!s.mode) return sim.note?.('先打開 START MASTER');
        if (!sim.f.engines[i].run) s.starting[i] = !s.starting[i];
      },
      { w: 17, h: 14, ls: 2.4, tip: `發動機 ${i + 1} 起動` },
    );
  for (const i of [0, 1])
    E.key(
      180 + i * 24,
      62,
      i ? 'R IGN' : 'L IGN',
      () => (sim.f.engines[i].run || s.starting[i] ? ['AUTO', GREEN, '', ''] : ['AUTO', '#5e6568', '', '']),
      null,
      { w: 17, h: 11, ls: 2.4 },
    );
  E.key(150, 62, 'CRANK', W0, null, { w: 17, h: 11, ls: 2.4 });
  {
    const g = () => sim.f.gear,
      lamp = () => (g() > 0.95 ? GREEN : g() < 0.05 ? '#23282a' : RED);
    E.text(290, 8, 'LANDING GEAR', 3.4);
    for (const [x, yy] of [
      [262, 38],
      [251, 58],
      [273, 58],
    ])
      E.key(x, yy, '', () => ['●', lamp()], null, { w: 9, h: 9, tip: '起落架手柄' });
    gearLever(pit, on(E, 312, 42, 0.004), 48, 0.024, true);
    E.text(334, 20, 'UP', 3)
      .text(334, 66, 'DN', 3)
      .key(356, 62, 'HORN', W0, null, { round: true, w: 11, h: 11, ls: 2.4 })
      .key(356, 30, 'EMER GEAR', W0, () => sim.do('gearAlt'), { id: 'gearAlt', w: 14, h: 13, cover: 'red', ls: 2.4 });
  }
  quadrant(pit, -0.775, 0.56, { wide: true, c: '#4d5458', grip: '#c8ccce', flap: '#e9ebea', brake: '#2a2e31' });
  B.look(st.low, 7).box(0.42, 0.42, 0.34, 0, -1.25, 0.58);
  // Flat part behind the levers: trims, audio, cursor and the printer
  const A = pit.panel(424, 380, { x: 0, y: -0.806, z: 0.215, t: 88 }, { bg: st.low, base, ppm: 2.8, name: '中央台後段' }),
    k9 = { c: '#c9ccca' };
  A.unit([1, 1, 423, 96], { cams: [12, 84] })
    .unit([1, 99, 140, 260])
    .unit([143, 99, 281, 260])
    .unit([284, 99, 423, 260])
    .unit([1, 263, 423, 379]);
  A.text(60, 10, 'PITCH TRIM', 3.4)
    .text(212, 10, 'YAW TRIM', 3.4)
    .knob(212, 46, 14, '', {
      ...k9,
      bar: 2,
      at: () => sim.f.controls.yaw * 1.2,
      legends: [
        ['NOSE L', -50],
        ['NOSE R', 50],
      ],
    })
    .text(330, 10, 'ROLL TRIM', 3.4)
    .toggle(330, 46, '', () => true, null, { on: 'L WING DN', off: 'R WING DN', grip: true })
    .key(140, 46, 'STAB BACKUP', W0, null, { w: 17, h: 14, cover: 'black', ls: 2.5 })
    .key(388, 46, 'FLAP OVRD', W0, null, { w: 17, h: 14, cover: 'black', ls: 2.5 });
  {
    const c = on(A, 60, 50),
      R = new Shape();
    R.look('#17191b', 0).tube([-0.008, 0, 0], [0.008, 0, 0], 0.024, 0.024, 30);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.2832;
      R.look(i % 6 ? '#3a4044' : '#e8eae8', 0).box(0.015, 0.0018, 0.0018, 0, Math.cos(a) * 0.0245 - 0.0009, Math.sin(a) * 0.0245);
    }
    pit.lever(R, [c.x, c.y + 0.02, c.z], (m, q) => m.makeRotationX((q.trim + (sim.f.trimAlpha ?? 0) * 3) * 10).setPosition(c.x, c.y, c.z), {
      tip: '俯仰配平：滾輪或 [ ] 鍵',
      turn: (d) => sim.do('trim', d * 0.02),
      r: 0.03,
      id: 'trim',
    });
  }
  for (const x of [1, 284]) {
    A.text(x + 70, 108, 'AUDIO', 3.2);
    ['VHF1', 'VHF2', 'VHF3', 'HF1', 'HF2', 'SAT', 'INPH', 'CABIN', 'PA'].forEach((t, i) => {
      const a = x + 28 + (i % 3) * 42,
        b = 128 + ((i / 3) | 0) * 32;
      A.key(a, b, '', () => ['', '', t, i ? '#cfd2cf' : GREEN], null, { w: 24, h: 11 }).knob(a, b + 15, 5, '', {
        ...k9,
        at: () => i * 0.3 - 1,
      });
    });
    A.key(x + 44, 242, 'IDENT', W0, () => sim.do('ident'), { w: 22, h: 11, tip: 'IDENT 識別' }).key(x + 98, 242, 'EMER VHF', W0, null, {
      w: 22,
      h: 11,
    });
  }
  A.text(212, 108, 'HUD / EVS', 3.2)
    .key(180, 128, 'EVS', W0, null, { w: 20, h: 12 })
    .key(212, 128, 'CAL', W0, null, { w: 20, h: 12 })
    .key(244, 128, 'CLEAR', W0, null, { w: 20, h: 12 })
    .text(212, 158, 'CABIN DOOR', 3.2)
    .toggle(190, 188, '', () => true, null, { on: 'UNLOCK', off: 'LOCK', grip: true })
    .key(234, 186, 'CALL', W0, W.chime, { w: 20, h: 13, tip: '呼叫客艙' })
    .text(212, 222, 'FLIGHT RECORDER', 3)
    .key(196, 242, 'TEST', W0, null, { round: true, w: 11, h: 11 })
    .key(228, 242, 'ERASE', W0, null, { round: true, w: 11, h: 11 });
  {
    const b = over(pit, A, 212, 322);
    round(b.look('#24282a', 0), 0.23, 0.08, 0.008, 0, -0.04, 0.003, 0.004, 1);
    round(b.look('#0c0d0e', 0), 0.2, 0.006, 0.006, 0, 0.016, 0.008, 0.002, 1);
    b.pop();
  }
  A.text(212, 272, 'PRINTER', 3.4)
    .knob(50, 320, 10, 'FLOOD', { ...k9, sweep: [-130, 130], ...W.flood })
    .knob(374, 320, 10, 'PANEL', { ...k9, sweep: [-130, 130], ...W.integ });
  body(pit, A, 0.212, st.dark);
  overhead(pit, W, st);
}

/** The G650 overhead panel. */
function overhead(pit, W: ReturnType<typeof wires>, st) {
  const { sim, s, L, flip } = W,
    P = pit.panel(560, 590, { x: 0, y: 0.425, z: 0.215, t: -78 }, { bg: st.bg, base, ppm: 2.9, name: '頂板' });
  housing(pit, P, st.dark);
  const N = '#ffb23a',
    F = () => sim.f,
    T = () => true;
  // Keys show amber OFF when something that should run does not, blue ON when an extra is on
  const run = (x: number, y: number, t: string, get, act, o = {}) =>
      P.key(x, y, t, () => (get() ? ['', '', '', ''] : ['', '', 'OFF', N]), act, { w: 18, h: 15, ring: true, ls: 2.7, ...o }),
    add = (x: number, y: number, t: string, get, act, o = {}) =>
      P.key(x, y, t, () => (get() ? ['', '', 'ON', BLUE] : ['', '', '', '']), act, { w: 18, h: 15, ring: true, ls: 2.7, ...o }),
    dead = (x: number, y: number, t: string, o = {}) => P.key(x, y, t, W0, null, { w: 18, h: 15, ring: true, ls: 2.7, ...o }),
    kn = (x: number, y: number, r: number, t: string, o = {}) => P.knob(x, y, r, t, { c: '#23272a', bar: 1.6, at: () => 0, ls: 2.7, ...o }),
    head = (x: number, y: number, t: string) => P.text(x, y, t, 3.5),
    dash = (...p: number[]) => {
      const [a, b, c, d] = p,
        n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 6));
      for (let i = 0; i < n; i++)
        P.rule(a + ((c - a) * i) / n, b + ((d - b) * i) / n, a + ((c - a) * (i + 0.55)) / n, b + ((d - b) * (i + 0.55)) / n);
    };
  P.unit([1, 1, 559, 470], { cams: [12, 160, 300, 456], z: 0.003 }).unit([1, 473, 559, 589], { cams: [484, 578], z: 0.003 });
  // Tests, display switching
  head(84, 10, 'SYSTEM TEST');
  ['ANN', 'FUEL', 'ICE DET', 'SMOKE', 'BRAKES', 'PASS OXY', 'APU BITE', 'FLT CTL', 'SHAKER', 'ENG VIB'].forEach((t, i) =>
    dead(22 + (i % 5) * 31, 30 + ((i / 5) | 0) * 32, t),
  );
  dash(164, 6, 164, 118);
  head(236, 10, 'DISPLAY SWITCHING');
  [
    ['PILOT', 200, 38],
    ['COPILOT', 272, 38],
    ['DU 1', 192, 88],
    ['DU 2', 236, 88],
    ['DU 3', 280, 88],
  ].forEach(([t, x, y]) =>
    kn(x as number, y as number, 9, t as string, {
      legends: [
        ['NORM', 0],
        ['ALT', 50],
      ],
    }),
  );
  dash(306, 6, 306, 118);
  P.plate(322, 12, 88, 96, '#dcd8c8').text(366, 22, 'NORMAL CHECKLIST', 4.4, '#222');
  for (let i = 0; i < 9; i++)
    P.text(
      330,
      32 + i * 8,
      ['BEFORE START', 'ENGINE START', 'AFTER START', 'TAXI', 'BEFORE TAKEOFF', 'AFTER TAKEOFF', 'APPROACH', 'LANDING', 'SHUTDOWN'][i],
      3.6,
      '#333',
      'left',
    );
  dash(424, 6, 424, 340);
  head(490, 10, 'BLEED AIR');
  run(448, 34, 'L ENG', () => s.bleed[0], W.at(s.bleed, 0)[1], { tip: '1 號發動機供氣' });
  add(490, 34, 'APU', () => s.apuBleed, flip(s, 'apuBleed'), { id: 'apuBleed', tip: 'APU 供氣' });
  run(532, 34, 'R ENG', () => s.bleed[1], W.at(s.bleed, 1)[1], { tip: '2 號發動機供氣' });
  dead(490, 72, 'ISOLATION');
  P.flow(
    [
      [448, 46],
      [448, 72],
      [476, 72],
    ],
    [],
    '#cfd6da',
  )
    .flow(
      [
        [532, 46],
        [532, 72],
        [504, 72],
      ],
      [],
      '#cfd6da',
    )
    .flow(
      [
        [490, 46],
        [490, 58],
      ],
      [],
      '#cfd6da',
    );
  dash(430, 92, 552, 92);
  head(490, 100, 'TEMP CONTROL');
  run(448, 124, 'L PACK', () => s.packs[0], W.at(s.packs, 0)[1], { id: 'packs' });
  dead(490, 124, 'RAM AIR');
  run(532, 124, 'R PACK', () => s.packs[1], W.at(s.packs, 1)[1]);
  [
    ['COCKPIT', 448, 21],
    ['FWD CABIN', 490, 22],
    ['AFT CABIN', 532, 23],
  ].forEach(([t, x, v]) => {
    P.lcd(x as number, 152, 26, 10, () => String(s.air ? v : Math.round(s.oat)), { c: '#ff9a3a', size: 8 });
    add(x as number, 172, '', T, null);
    kn(x as number, 200, 9, t as string, { sweep: [-130, 130] });
  });
  dash(430, 222, 552, 222);
  head(490, 230, 'CABIN PRESSURE');
  kn(456, 262, 12, 'LANDING ALT', { sweep: [-130, 130] });
  P.lcd(522, 252, 48, 12, () => `${Math.round(s.cabinAlt / FT / 50) * 50}`, { c: '#ff9a3a', size: 9 })
    .text(522, 241, 'CABIN ALT FT', 2.5)
    .lcd(522, 272, 48, 12, () => s.pressure.toFixed(1), { c: '#ff9a3a', size: 9 })
    .text(522, 284, 'DIFF PSI', 2.5);
  kn(456, 316, 12, 'OUTFLOW', {
    legends: [
      ['CLOSE', -45],
      ['OPEN', 45],
    ],
  });
  dead(504, 312, 'AUTO', {});
  dead(536, 312, 'DUMP', { cover: 'red' });
  // Fire test and the electrics
  dash(6, 88, 160, 88);
  head(84, 96, 'FIRE DETECTION');
  ['L LOOP A', 'L LOOP B', 'APU', 'R LOOP A', 'R LOOP B'].forEach((t, i) => run(22 + i * 31, 116, t, T, null));
  dash(6, 134, 302, 134);
  head(84, 142, 'EMERGENCY POWER');
  dead(26, 164, 'EMER LTS');
  run(62, 164, 'E BATT L', () => s.bat, null);
  run(98, 164, 'E BATT R', () => s.bat, null);
  dead(136, 164, 'RAT GEN', { cover: 'black' });
  dash(6, 184, 180, 184);
  head(92, 192, 'ELECTRICAL POWER CONTROL');
  add(92, 216, 'EXT PWR', () => s.ext, W.extAct, { id: 'ext', tip: '地面電源' });
  P.lamp(92, 230, 18, 6, 'AVAIL', () => s.extAvail && F().onGround && !s.ext, GREEN);
  const gen = (i: number) => () => (s.gen[i] ? [F().engines[i].run ? '' : 'FAULT', N, '', ''] : ['', '', 'OFF', N]);
  P.key(28, 248, 'L GEN', gen(0), W.at(s.gen, 0)[1], { id: 'gen', w: 18, h: 15, ring: true, ls: 2.7 }).key(
    156,
    248,
    'R GEN',
    gen(1),
    W.at(s.gen, 1)[1],
    { w: 18, h: 15, ring: true, ls: 2.7 },
  );
  run(92, 260, 'APU GEN', () => s.apuGen, flip(s, 'apuGen'), { id: 'apuGen' });
  dead(60, 248, 'BUS TIE');
  dead(124, 248, 'BUS TIE');
  P.flow(
    [
      [38, 248],
      [50, 248],
    ],
    [],
    '#cfd6da',
  )
    .flow(
      [
        [70, 248],
        [114, 248],
      ],
      [],
      '#cfd6da',
    )
    .flow(
      [
        [134, 248],
        [146, 248],
      ],
      [],
      '#cfd6da',
    );
  dash(6, 276, 180, 276);
  head(92, 284, 'MAIN BATTERIES');
  P.lcd(30, 304, 32, 11, W.volts, { c: '#ff8a2a', size: 8.4 });
  run(70, 304, 'L BATT', () => s.bat, flip(s, 'bat'), { id: 'bat', tip: '電瓶 1' });
  run(108, 304, 'R BATT', () => s.bat, flip(s, 'bat'), { tip: '電瓶 2' });
  P.lcd(154, 304, 32, 11, W.volts, { c: '#ff8a2a', size: 8.4 });
  dash(6, 322, 180, 322);
  head(92, 330, 'HYDRAULIC CONTROL');
  run(30, 354, 'L SYS', W.hyd(0)[0], W.hyd(0)[1]);
  run(70, 354, 'AUX PUMP', W.hyd(1)[0], W.hyd(1)[1]);
  dead(110, 354, 'PTU');
  run(150, 354, 'R SYS', W.hyd(2)[0], W.hyd(2)[1]);
  dash(6, 374, 180, 374);
  head(92, 382, 'INERTIAL REFERENCE');
  [0, 1, 2].forEach((i) =>
    kn(34 + i * 58, 412, 9, `IRU ${i + 1}`, {
      ...W.irs,
      id: i ? undefined : 'irs',
      at: () => (s.irsOn ? 0.6 : -0.6),
      legends: [
        ['OFF', -36],
        ['NAV', 36],
      ],
    }),
  );
  P.lcd(92, 446, 70, 11, () => (s.irs >= 1 ? 'ALIGNED' : s.irsOn ? `ALIGN ${Math.ceil((1 - s.irs) * 7)} MIN` : 'OFF'), {
    c: '#ff9a3a',
    size: 8,
  });
  // Masters, APU, fuel, engine anti-ice
  dash(184, 138, 184, 466);
  head(218, 142, 'MASTERS');
  add(204, 164, 'L AVNCS', () => s.dc, null);
  add(234, 164, 'R AVNCS', () => s.dc, null);
  dash(254, 138, 254, 200);
  head(340, 142, 'APU CONTROL');
  P.key(274, 176, 'FIRE EXT', W0, () => (s.apuMaster = false), { w: 21, h: 22, face: '#8d1f17', ls: 2.7, tip: 'APU 滅火手柄' });
  add(316, 170, 'MASTER', () => s.apuMaster, flip(s, 'apuMaster'), { id: 'apuMaster', tip: 'APU 開關' });
  P.key(
    348,
    170,
    'START',
    () => [s.apu > 0.95 ? 'READY' : '', GREEN, s.apuStart && s.apu < 0.95 ? 'ON' : '', BLUE],
    () => {
      if (s.apuMaster) s.apuStart = true;
      else sim.note?.('先打開 APU MASTER');
    },
    { id: 'apuStart', w: 18, h: 15, ring: true, ls: 2.7, tip: 'APU 啟動' },
  );
  dead(380, 170, 'STOP');
  P.lcd(348, 192, 40, 10, () => `${Math.round(s.apu * 100)}%`, { c: '#ff9a3a', size: 8 });
  dash(188, 206, 420, 206);
  head(304, 214, 'FUEL SYSTEM');
  P.flow(
    [
      [218, 262],
      [218, 238],
      [390, 238],
      [390, 262],
    ],
    [],
    '#cfd6da',
  )
    .flow(
      [
        [262, 262],
        [262, 238],
      ],
      [],
      '#cfd6da',
    )
    .flow(
      [
        [346, 262],
        [346, 238],
      ],
      [],
      '#cfd6da',
    );
  add(304, 238, 'CROSSFLOW', () => s.xfeed, flip(s, 'xfeed'));
  [
    ['L MAIN', 218, 0],
    ['L ALT', 262, 0],
    ['R ALT', 346, 1],
    ['R MAIN', 390, 1],
  ].forEach(([t, x, i], j) =>
    run(x as number, 274, t as string, W.pump(i as number), W.pumps, { id: j ? undefined : 'pumps', tip: '燃油泵 ' + t }),
  );
  dead(304, 282, 'INTERTANK');
  dash(188, 300, 420, 300);
  head(304, 308, 'COWL AND WING ANTI-ICE');
  [
    ['L COWL', 222, 0],
    ['R COWL', 278, 1],
  ].forEach(([t, x, i]) =>
    kn(x as number, 340, 9, t as string, {
      push: () => (s.engIce[i as number] = !s.engIce[i as number]),
      turn: () => (s.engIce[i as number] = !s.engIce[i as number]),
      at: () => (s.engIce[i as number] ? 0.9 : 0),
      id: i ? undefined : 'engIce',
      legends: [
        ['OFF', -50],
        ['AUTO', 0],
        ['ON', 50],
      ],
      tip: '發動機防冰',
    }),
  );
  [
    ['L WING', 334],
    ['R WING', 390],
  ].forEach(([t, x], j) =>
    kn(x as number, 340, 9, t as string, {
      push: flip(s, 'wingIce'),
      turn: flip(s, 'wingIce'),
      at: () => (s.wingIce ? 0.9 : 0),
      id: j ? undefined : 'wingIce',
      legends: [
        ['OFF', -50],
        ['AUTO', 0],
        ['ON', 50],
      ],
      tip: '機翼防冰',
    }),
  );
  dash(188, 362, 552, 362);
  head(262, 370, 'FLIGHT CONTROL RESET');
  dead(224, 394, 'FCC');
  dead(262, 394, 'BFCU');
  dead(300, 394, 'STAB');
  head(262, 418, 'EMERGENCY STOW');
  dead(262, 442, '', { cover: 'red' });
  dash(330, 366, 330, 466);
  head(440, 370, 'OXYGEN AND EVACUATION');
  dead(362, 396, 'PASS OXY', { cover: 'red' });
  dead(400, 396, 'CREW OXY');
  dead(438, 396, 'CVR');
  P.key(484, 396, 'EVACUATE', W0, () => (sim.sound.alarm('Evacuate, evacuate', 3), sim.note('已發出撤離指令')), {
    w: 20,
    h: 16,
    cover: 'black',
    ls: 2.7,
  });
  dead(528, 396, 'ELT', { cover: 'black' });
  dead(362, 440, 'COWL TEST');
  dead(400, 440, 'HOT BATT');
  kn(462, 440, 9, 'WIPER', {
    ...W.wiper,
    at: () => [-0.8, 0, 0.8][s.wipers],
    legends: [
      ['OFF', -45],
      ['SLOW', 0],
      ['FAST', 45],
    ],
  });
  dead(520, 440, 'RAIN', {});
  // Front strip: lights, cabin signs, cockpit lights, heat
  head(82, 482, 'EXTERIOR LIGHTS');
  [
    ['BEACON', 'beacon'],
    ['NAV', 'nav'],
    ['STROBE', 'strobe'],
    ['LOGO', 'logo'],
    ['WING INSP', 'wing'],
    ['L LANDING', 'landing'],
    ['R LANDING', 'landing'],
    ['TAXI', 'taxi'],
    ['L TURN', 'taxi'],
    ['R TURN', 'taxi'],
  ].forEach(([t, q], i) =>
    P.key(20 + (i % 5) * 31, 508 + ((i / 5) | 0) * 42, t, () => (L[q] ? ['', '', 'ON', BLUE] : ['', '', '', '']), flip(L, q), {
      id: [0, 1, 2, 3, 4, 5, 7].includes(i) ? q : undefined,
      w: 20,
      h: 19,
      ring: true,
      ls: 2.7,
      tip: t,
    }),
  );
  dash(168, 478, 168, 584);
  head(200, 482, 'PASS WARN');
  add(200, 508, 'SEAT BELT', () => s.belts, W.belts, { id: 'belts', w: 20, h: 19, tip: '安全帶指示燈' });
  add(200, 550, 'NO SMOKE', () => s.smoke, flip(s, 'smoke'), { w: 20, h: 19 });
  dash(230, 478, 230, 584);
  head(312, 482, 'COCKPIT LIGHTS');
  kn(256, 510, 10, 'OVHD', { sweep: [-130, 130], turn: W.integ.turn, at: W.integ.at, tip: '面板背光亮度' });
  kn(312, 526, 11, 'FLOOD', { sweep: [-130, 130], ...W.flood });
  kn(368, 510, 10, 'PEDESTAL', { sweep: [-130, 130] });
  kn(256, 564, 9, 'DOME', {
    push: W.dome,
    turn: W.dome,
    at: () => (L.dome ? 0.9 : -0.9),
    legends: [
      ['OFF', -52],
      ['ON', 52],
    ],
    tip: '艙頂燈',
  });
  kn(368, 564, 9, 'MAP', { sweep: [-130, 130] });
  dash(394, 478, 394, 584);
  head(474, 482, 'ANTI-ICE HEAT AND WINDSHIELD');
  [
    ['L PITOT', 414],
    ['R PITOT', 446],
    ['STBY', 478],
  ].forEach(([t, x], i) =>
    run(x as number, 508, t as string, () => s.probe, flip(s, 'probe'), { id: i ? undefined : 'pitot', w: 20, h: 19, tip: '空速管加溫' }),
  );
  [
    ['L FRONT', 414],
    ['R FRONT', 446],
    ['L SIDE', 478],
    ['R SIDE', 510],
  ].forEach(([t, x]) => run(x as number, 550, t as string, () => s.probe, flip(s, 'probe'), { w: 20, h: 19, tip: '風擋加溫' }));
  dead(530, 508, 'TAT', { w: 20, h: 19 });
  // Breaker panel in two leaves behind the overhead
  const A = pit.panel(560, 330, { x: 0, y: 0.496, z: -0.25, t: -88 }, { bg: tone(st.bg, 1.12), base, ppm: 2.2, name: '頂板後段' });
  housing(pit, A, st.dark);
  A.unit([1, 1, 278, 329], { cams: [14, 316] }).unit([282, 1, 559, 329], { cams: [14, 316] });
  for (const o of [0, 281]) {
    for (let j = 0; j < 9; j++) A.text(o + 34 + j * 27, 16, String(o ? 9 - j : j + 1), 4.2);
    for (let r = 0; r < 7; r++) {
      const y = 34 + r * 42;
      A.text(o + 14, y, 'ABCDEFG'[r], 4.6);
      if (r) A.rule(o + 22, y - 21, o + 262, y - 21);
      for (let j = 0; j < 9; j++) {
        if ((r * 9 + j * 5 + o) % 11 === 0) continue;
        const x = o + 34 + j * 27;
        A.dot(x, y, 6.2, '#15181a')
          .dot(x, y, 4.0, '#2d3235')
          .dot(x, y, 2.6, (r + j + o) % 4 ? '#a53a30' : '#3a4044')
          .text(
            x,
            y + 11,
            ['CLOCK', 'MAU', 'DU', 'ADS', 'FMS', 'FCC', 'GEN', 'PUMP', 'IRU', 'VHF', 'HUD', 'BFCU', 'TRU', 'WOW'][
              (r * 5 + j * 3 + (o ? 4 : 0)) % 14
            ],
            2.7,
          );
      }
    }
  }
}
