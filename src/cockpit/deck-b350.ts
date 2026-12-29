// Flight deck of the King Air 350: three upright displays, guidance panel under the glareshield with the warning lamps on top of it,
// switches along the lower edge, breakers on both side walls, six levers on a round quadrant and a small ceiling panel.
import { Shape, DEG, FT, clamp } from '../core/core';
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
  gauge,
  gearLever,
  lamp1,
  body,
  range,
  warn,
  caution,
  trimWheel,
  chrono,
} from './deck';
import { W0, cdu, curved, scale } from './deck-boeing';
import { dial, text } from './deck-atr';
import { round } from './cabin';
import * as I from './instruments';
import * as Z from './biz-pages';

const LEAN = 13,
  zAt = (y: number) => 0.92 + (y + 0.51) * Math.tan(LEAN * DEG) - 0.012,
  base = '#0b0c0d',
  C = I.C,
  IVORY = '#e2d8c2';
const RPM = { TO: 1700, MCT: 1700, CLB: 1600, CRZ: 1500 };

/** Engine strip on top of the centre display: torque, interstage temperature, propeller and gas generator speed, fuel flow, oil. */
export function twin(g: CanvasRenderingContext2D, sim, x: number, y: number, w: number, h: number) {
  const { f, sys } = sim,
    k = w / 512,
    H = h / k;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = '#05080b';
  g.fillRect(0, 0, 512, H);
  f.engines.forEach((e, i: number) => {
    const X = i ? 384 : 128,
      o = i ? 1 : -1;
    dial(g, X, 58, 44, (e.torque ?? 0) * 100, { max: 120, red: 100, ticks: 5, fmt: (q: number) => q.toFixed(0) });
    dial(g, X, 158, 44, e.egt, { max: 1000, red: 820, amber: 785, ticks: 4, fmt: (q: number) => q.toFixed(0) });
    const rows = [
      [Math.round(((e.np ?? 0) * 1700) / 10) * 10, 'PROP'],
      [(e.n1 * 100).toFixed(1), 'N1'],
      [Math.round(e.flow * 3600 * 2.2046), 'FF'],
      [Math.round(e.run ? 48 + e.n2 * 30 : sys.oat), 'OIL°'],
      [Math.round(e.n2 * 118), 'OIL P'],
    ];
    rows.forEach(([v], j) => text(g, v, 256 + o * 74, 218 + j * 24, e.run || j > 2 ? C.green : C.white, 19));
    if (e.fire) text(g, 'FIRE', X + o * 74, 60, C.red, 20, 'center', 700);
    else if (sys.starting[i]) text(g, 'IGN', X + o * 74, 60, C.green, 17);
    if (e.feather && !e.run && sys.master[i]) text(g, 'FTHR', X + o * 74, 158, C.amber, 16);
    if (f.rev > 0.05) text(g, 'REV', X + o * 74, 90, C.green, 16);
  });
  text(g, 'TORQUE', 256, 54, C.white, 17);
  text(g, '%', 256, 74, C.cyan, 14);
  text(g, 'ITT', 256, 154, C.white, 17);
  text(g, '°C', 256, 174, C.cyan, 14);
  ['PROP', 'N1', 'FF', 'OIL°', 'OIL P'].forEach((t, j) => text(g, t, 256, 218 + j * 24, C.white, 15));
  text(g, `FUEL ${Math.round((f.fuel * 2.2046) / 10) * 10} LB`, 70, 218, C.cyan, 15);
  text(g, `FLAP ${f.type.flapName[f.controls.flaps]}`, 446, 218, Math.abs(f.flap - f.controls.flaps) > 0.05 ? C.amber : C.green, 15);
  g.restore();
}

/** Power, propeller and condition levers side by side on one drum, flap lever low on the right, trim wheel on the left. */
function levers(pit, y: number, z: number, c: string) {
  const sim = pit.sim,
    s = sim.sys,
    B = pit.body,
    R = 0.128,
    hub = [y, z],
    half = 0.108,
    black = '#1d2023';
  B.look(c, 7).tube([-half, ...hub], [half, ...hub], R, R, 72);
  for (const e of [1, -1]) B.look('#101213', 7).tube([e * half, ...hub], [e * (half + 0.004), ...hub], R * 0.985, R * 0.97, 60);
  const slot = (x: number, a0: number, a1: number) => {
    B.look('#030404', 0);
    for (let i = 0; i < 18; i++) {
      const Q = (j: number, q: number) => {
        const a = a0 + ((a1 - a0) * j) / 18;
        return [q, hub[0] + Math.cos(a) * (R + 0.0007), hub[1] + Math.sin(a) * (R + 0.0007)];
      };
      B.quad(Q(i, x + 0.004), Q(i, x - 0.004), Q(i + 1, x - 0.004), Q(i + 1, x + 0.004));
    }
  };
  const stick = (h: number, cap: (L: Shape) => void) => {
    const L = new Shape();
    round(L.look('#aab0b3', 1), 0.007, h - R + 0.03, 0.016, 0, R - 0.03, 0, 0.003, 1);
    cap(L);
    return L;
  };
  for (const i of [0, 1]) {
    const o = i ? -1 : 1;
    let x = 0.074 + o * 0.0155; // power
    slot(x, -0.62, 0.62);
    pit.lever(
      stick(R + 0.085, (L) => {
        L.look(black, 0).tube([-0.0145, R + 0.092, 0], [0.0145, R + 0.092, 0], 0.0155, 0.0155, 26);
        round(L, 0.012, 0.03, 0.022, 0, R + 0.055, 0, 0.004, 1);
        L.look('#d9dad4', 0).tube([o * 0.0145, R + 0.092, 0], [o * 0.0155, R + 0.092, 0], 0.006, 0.006, 14);
      }),
      [x, hub[0] + R + 0.09, hub[1]],
      (m, q) => {
        const v = sim.f.engines[i].lever ?? q.throttle;
        m.makeRotationX(-0.34 + v * 0.88 - (q.reverse ? 0.22 : 0)).setPosition(x, hub[0], hub[1]);
      },
      { tip: `功率桿 ${i + 1}：上下拖曳，或用 Shift／F`, drag: (d) => sim.do('thrust', d), r: 0.045, grab: 'thrust' },
    );
    x = 0.004 + o * 0.0145;
    slot(x, -0.62, 0.5);
    pit.lever(
      stick(R + 0.075, (L) => {
        round(L.look('#1d3f8f', 0), 0.023, 0.026, 0.022, 0, R + 0.062, 0, 0.008, 3);
      }),
      [x, hub[0] + R + 0.075, hub[1]],
      (m) =>
        m
          .makeRotationX(
            !s.master[i] && sim.f.engines[i].feather ? -0.6 : ({ TO: 0.42, MCT: 0.42, CLB: 0.24, CRZ: 0.06 }[s.pwr as string] ?? 0.42),
          )
          .setPosition(x, hub[0], hub[1]),
      {
        tip: `螺旋槳桿 ${i + 1}：點一下切換 1,700／1,600／1,500 轉`,
        act: () => sim.do('pwr', 0),
        turn: (d) => sim.do('pwr', d > 0 ? 1 : -1),
        id: i ? undefined : 'pwr',
        r: 0.032,
      },
    );
    x = -0.06 + o * 0.0145;
    slot(x, -0.62, 0.5);
    pit.lever(
      stick(R + 0.055, (L) => round(L.look('#b3281c', 0), 0.021, 0.024, 0.02, 0, R + 0.043, 0, 0.006, 2)),
      [x, hub[0] + R + 0.055, hub[1]],
      (m) => m.makeRotationX(s.master[i] ? 0.28 : -0.6).setPosition(x, hub[0], hub[1]),
      { tip: `條件桿 ${i + 1}：推到 LOW IDLE 供油，拉到底切斷`, act: () => sim.do('master', i), id: 'master' + i, r: 0.03 },
    );
  }
  const last = pit.type.flapName.length - 1,
    fx = -0.096;
  slot(fx, 0.0, 0.62);
  pit.lever(
    stick(R + 0.03, (L) => {
      round(L.look('#e8e9e4', 0), 0.03, 0.014, 0.026, 0.004, R + 0.026, 0, 0.005, 2);
    }),
    [fx, hub[0] + Math.cos(0.3) * R, hub[1] + Math.sin(0.3) * R],
    (m) => m.makeRotationX(0.55 - (sim.f.controls.flaps / last) * 0.5).setPosition(fx, hub[0], hub[1]),
    {
      tip: '襟翼手柄：滾輪或 X／Z 鍵，點一下放下一段',
      act: () => sim.do('flapsDown'),
      turn: (d) => sim.do(d > 0 ? 'flapsUp' : 'flapsDown'),
      id: 'flaps',
      r: 0.034,
    },
  );
  const cu = (x: number, w: number, l: (string | number)[][], side: number) =>
    curved(pit, x, w, -0.68, 0.66, R + 0.0009, hub, scale(l, side));
  cu(
    0.103,
    0.017,
    [
      ['', 0.05],
      ['80', 0.24],
      ['60', 0.38],
      ['40', 0.52],
      ['IDLE', 0.7],
      ['LIFT', 0.79],
      ['REV', 0.92],
    ],
    1,
  );
  cu(
    0.039,
    0.016,
    [
      ['HIGH', 0.12],
      ['', 0.3],
      ['LOW', 0.5],
      ['FTHR', 0.93],
    ],
    1,
  );
  cu(
    -0.028,
    0.016,
    [
      ['HIGH', 0.14],
      ['LOW', 0.28],
      ['CUT', 0.93],
    ],
    1,
  );
  trimWheel(pit, half + 0.022, hub[0] + 0.004, hub[1], R + 0.014, 0.012, false);
  pit.body.look(c, 7).box(half * 2, 0.5, 0.2, 0, hub[0] - 0.5, hub[1]);
}

/** Lays out the King Air flight deck. */
export function b350(pit, X) {
  const st = STYLE.B350,
    sim = pit.sim,
    s = sim.sys,
    f = () => sim.f,
    W = wires(pit),
    { L, flip } = W,
    yM = -0.464,
    P = pit.panel(1200, 262, { x: 0, y: yM, z: zAt(yM), t: LEAN }, { bg: st.main, base, ppm: 2.7, name: '主儀表板' }),
    at = (x: number) => 600 - x,
    al = warn(sim),
    am = caution(sim),
    kn = { c: '#cfd1cc' },
    dk = { c: '#121415' },
    no = () => false,
    T1 = () => true;
  P.unit(
    [
      [70, 2],
      [1130, 2],
      [1190, 80],
      [1198, 260],
      [2, 260],
      [10, 80],
    ],
    { cams: [], z: 0.003 },
  );
  const scr = (x: number, draw, rate: number) => {
      const c = on(P, at(x), 121);
      P.plate(at(x) - 92, 6, 184, 232, '#141617');
      pit.screen(c.x, c.y, c.z - 0.003, LEAN, 0.158, 0.206, 640, draw, { rate, bezel: '#1b1e20' });
      for (let j = 0; j < 4; j++) P.key(at(x) + 97, 166 + j * 16, '', W0, null, { w: 7, h: 8, face: '#3a3f42' });
    },
    fly = (g, m, w: number, h: number) => Z.pfd(g, m, w, h, { relief: false, maker: 'COLLINS' });
  scr(384, fly, 1);
  scr(
    104,
    (g, m, w, h) => {
      twin(g, m, 0, 0, w, h * 0.5);
      Z.map(g, m, 0, h * 0.505, w, h * 0.495);
    },
    4,
  );
  scr(-374, fly, 3);
  for (const k of [1, -1]) {
    // tall display controllers, audio panels at the ends, air outlets
    const x = at(k > 0 ? 244 : -234);
    P.unit([x - 21, 34, x + 21, 250], { cams: [44, 240], z: 0.005, bg: '#0f1112' });
    P.knob(x, 62, 9, 'BARO', {
      ...kn,
      turn: (d) => sim.do('baro', -d),
      push: () => sim.do('std'),
      at: () => s.baro * 0.2,
      id: k > 0 ? 'baro' : undefined,
      ls: 2.7,
      tip: '氣壓撥定：滾輪調整，點一下 STD',
    });
    (
      [
        ['REFS', no, null],
        ['NAV/BRG', () => s.ndMode === 'ARC', () => sim.do('ndMode')],
      ] as any
    ).forEach(([t, g, a], j: number) =>
      P.key(x, 90 + j * 18, t, () => (g() ? ['▬', GREEN, '', ''] : ['', '', '', '']), a, { w: 24, h: 8, face: '#d8d9d4', ls: 2.4 }),
    );
    P.knob(x, 142, 9, 'MENU SET', { ...kn, push: () => (s.mcdu = 'DATA'), ls: 2.5 });
    P.key(
      x,
      170,
      'RADAR',
      () => (s.wxr ? ['▬', GREEN, '', ''] : ['', '', '', '']),
      () => (s.wxr = !s.wxr),
      { w: 24, h: 8, face: '#d8d9d4', ls: 2.4 },
    ).key(
      x,
      188,
      'TERR',
      () => (s.terr ? ['▬', GREEN, '', ''] : ['', '', '', '']),
      () => (s.terr = !s.terr),
      { w: 24, h: 8, face: '#d8d9d4', ls: 2.4 },
    );
    P.knob(x, 220, 9, 'RANGE', {
      ...kn,
      turn: (d) => range(s, d),
      push: () => range(s, s.range >= 320 ? -9 : 1),
      at: () => Math.log2(s.range / 10) * 0.55 - 1.3,
      ls: 2.6,
      tip: '導航顯示範圍',
    });
    const o = at(k * 532);
    P.unit(
      [
        [o - k * 34, 40],
        [o + k * 30, 40],
        [o + k * 40, 250],
        [o - k * 34, 250],
      ].map(([a, b]) => [a, b]),
      { cams: [], z: 0.004, bg: '#0f1112' },
    ).text(o, 48, 'AUDIO', 3);
    P.knob(o - 12, 68, 8, 'COMM', {
      ...dk,
      legends: [
        ['1', -40],
        ['2', 40],
      ],
      ls: 2.5,
    });
    ['COM1', 'COM2', 'NAV1', 'NAV2', 'MKR', 'DME', 'ADF', 'INPH'].forEach((t, i) =>
      P.toggle(o - 20 + (i % 4) * 14, 112 + ((i / 4) | 0) * 40, t, () => i < 3 || i === 7, null, { on: '', off: '', dark: true, ls: 2 }),
    );
    P.knob(o - 14, 206, 7, 'SPKR', { ...dk, ls: 2.4 }).knob(o + 14, 206, 7, 'VOL', { ...dk, at: () => 0.7, ls: 2.4 });
    const v = over(pit, P, at(k * 505), 20);
    v.look('#0c0d0e', 0)
      .lathe(
        [
          [-0.02, 0.026],
          [0.012, 0.025],
          [0.014, 0.018],
          [-0.01, 0.014],
        ],
        22,
      )
      .look('#1c1f21', 0);
    for (const e of [-0.008, 0, 0.008]) round(v, 0.03, 0.0022, 0.008, 0, e, 0.002, 0.0008, 1);
    v.pop();
  }
  {
    const c = on(P, at(-64), 74);
    P.plate(at(-64) - 40, 32, 80, 82, '#0c0e0f');
    pit.screen(c.x, c.y, c.z - 0.002, LEAN, 0.062, 0.064, 320, Z.backup, { rate: 3, bezel: '#0e1011' });
    P.text(at(-64), 24, 'STANDBY', 2.8).text(at(-160), 28, 'B - 35008', 7, '#e9ebe6');
    const r = on(P, at(-72), 172);
    P.plate(at(-72) - 50, 126, 104, 90, '#0c0e0f');
    pit.screen(r.x + 0.004, r.y, r.z - 0.002, LEAN, 0.066, 0.062, 320, Z.radios, { rate: 8, bezel: '#0e1011' });
    P.knob(at(-72) + 42, 196, 9, '', {
      ...kn,
      turn: (d) => sim.do('tune', -d),
      push: () => sim.do('swapFreq'),
      at: () => (sim.atc.dial ?? 0) * 0.3,
      tip: '無線電頻率：滾輪調整，點一下交換',
    });
    for (let j = 0; j < 4; j++) P.key(at(-72) + 42, 138 + j * 12, '', W0, null, { w: 10, h: 7, face: '#3a3f42' });
  }
  P.unit([at(262), 243, at(-262), 259], { cams: [], z: 0.004, bg: '#0f1112' });
  ['COM 1', 'COM 2', 'NAV', 'FMS', 'AHRS', 'ADC', 'PFD', 'MFD', 'DCP', 'XPDR'].forEach((t, i) =>
    P.key(at(232 - i * 51), 253, t, W0, t === 'XPDR' ? () => sim.do('ident') : null, { w: 16, h: 6, ls: 2.3 }),
  );

  // Glareshield, the warning lamps on it, fire handles and the guidance panel below
  glareshield(pit, X, {
    c: '#191a1b',
    top: (a) => -0.2 - clamp((a - 0.35) / 0.5, 0, 1) ** 1.7 * 0.085,
    low: () => -0.3,
    lip: (a) => 0.8 - clamp((a - 0.6) / 0.4, 0, 1) ** 1.5 * 0.13,
  });
  for (const x of [0.42, 0.3, -0.3, -0.42]) lamp1(pit, x, -0.318, 0.86);
  const A = pit.panel(240, 50, { x: 0, y: -0.181, z: 0.802, t: 8 }, { bg: '#15171a', base, ppm: 4, name: '警告燈板' });
  round(pit.body.look('#17181a', 4), 0.262, 0.062, 0.05, 0, -0.213, 0.832, 0.012, 2);
  A.unit([1, 1, 239, 49], { cams: [], z: 0.002 });
  const E = (i: number) => f().engines[i],
    has = (t: string) => s.alerts.some((a) => a[1].includes(t));
  (
    [
      ['L ENG FIRE', () => E(0).fire],
      ['CABIN ALT HI', () => s.cabinAlt > 3000],
      ['CABIN DOOR', () => s.doors > 0.05],
      ['R ENG FIRE', () => E(1).fire],
      ['L FUEL PRES', () => !s.pumps[0] && !E(0).run],
      ['L OIL PRES', () => !E(0).run],
      ['R OIL PRES', () => !E(1).run],
      ['R FUEL PRES', () => !s.pumps[0] && !E(1).run],
      ['L BL AIR FAIL', no],
      ['A/P TRIM FAIL', no],
      ['GEAR UNSAFE', () => (f().gear > 0.02 && f().gear < 0.98) || has('GEAR')],
      ['R BL AIR FAIL', no],
    ] as any
  ).forEach(([t, g], i: number) => {
    const x = 38 + (i % 4) * 45,
      y = 12 + ((i / 4) | 0) * 13;
    A.key(x, y, '', () => ['', '', t, s.dc && g() ? '#ffb4a4' : '#7a2a22'], null, {
      w: 43,
      h: 11.5,
      face: '#3a0f0c',
      tip: '紅色警告燈：' + t,
    });
  });
  A.knob(222, 25, 7, 'TEST', { ...dk, ls: 2.4 });
  const fire = (k: number, x: number) => {
    const i = k > 0 ? 0 : 1,
      Q = pit.panel(84, 34, { x: x, y: -0.238, z: 0.796, t: 4 }, { bg: '#191a1b', base, ppm: 4, name: '滅火' });
    Q.key(
      22,
      17,
      '',
      () =>
        E(i).fire
          ? [i ? 'R ENG FIRE' : 'L ENG FIRE', '#fff', 'PUSH TO EXT', '#fff']
          : [i ? 'R ENG FIRE' : 'L ENG FIRE', '#9a3c32', 'PUSH TO EXT', '#9a3c32'],
      () => {
        W.pull(i)();
        s.fail['fire' + (i + 1)] = false;
      },
      { w: 34, h: 25, face: '#e6e4de', cover: 'clear', tip: `發動機 ${i + 1} 滅火手柄` },
    ).key(62, 17, '', () => ['', '', s.fired[i] ? 'DISCH' : 'EXT READY', s.fired[i] ? AMBER : '#5d666b'], W.shoot(i), {
      w: 32,
      h: 25,
      face: '#e6e4de',
      cover: 'clear',
      tip: '滅火劑',
    });
  };
  fire(1, 0.268);
  fire(-1, -0.268);
  for (const k of [1, -1]) {
    const Q = pit.panel(84, 30, { x: k * 0.43, y: -0.243, z: 0.795, t: 4 }, { bg: '#191a1b', base, ppm: 4, name: '主警告燈' });
    Q.key(22, 15, '', () => [al.state()[0] ? 'MASTER' : '', '#fff', 'WARNING', al.state()[0] ? '#fff' : '#6a2620'], al.hush, {
      w: 34,
      h: 18,
      face: '#3a100d',
      tip: '主警告',
    }).key(62, 15, '', () => [am.state()[0] ? 'MASTER' : '', '#2a1a00', 'CAUTION', am.state()[0] ? '#2a1a00' : '#7a5418'], am.hush, {
      w: 34,
      h: 18,
      face: '#4a3208',
      tip: '主警告',
    });
  }
  const G = pit.panel(446, 72, { x: 0, y: -0.255, z: 0.792, t: 5 }, { bg: '#1a1c1e', base, ppm: 4, name: '飛行導引面板' }),
    { ap, turn } = pilot(pit),
    key = (x: number, y: number, t: string, get, act, o = {}) =>
      G.key(x, y, t, () => (get() ? ['▬', GREEN, '', ''] : ['', '', '', '']), act, { w: 20, h: 9, face: '#d8d9d4', ls: 2.7, ...o });
  G.unit([1, 1, 445, 71], { cams: [10, 62], z: 0.004 });
  key(
    24,
    16,
    'FD',
    () => ap.fd,
    () => (ap.fd = !ap.fd),
    { id: 'fd', tip: '飛行導引' },
  );
  G.knob(24, 48, 9, 'CRS 1', { ...kn, ls: 2.5 });
  key(
    62,
    16,
    'VS',
    () => ap.vert === 'VS',
    () => sim.do('selVs', 0),
  );
  key(
    62,
    42,
    'VNAV',
    () => ap.managed,
    () => sim.do('managed'),
  );
  {
    const c = on(G, 98, 38),
      R = new Shape();
    R.look('#0c0d0e', 0).tube([-0.0065, 0, 0], [0.0065, 0, 0], 0.021, 0.021, 26);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.2832;
      R.look('#3a4044', 0).box(0.012, 0.002, 0.002, 0, Math.cos(a) * 0.0213 - 0.001, Math.sin(a) * 0.0213);
    }
    pit.lever(R, [c.x, c.y, c.z - 0.01], (m) => m.makeRotationX(ap.sel.vs * 0.25).setPosition(c.x, c.y, c.z + 0.008), {
      tip: '升降率：滾輪調整',
      turn: turn('selVs'),
      act: () => sim.do('level'),
      r: 0.022,
    });
    G.text(116, 20, 'DOWN', 2.6).text(116, 56, 'UP', 2.6).rule(116, 24, 116, 51);
  }
  key(
    142,
    16,
    'FLC',
    () => ap.vert === 'CLB' || ap.vert === 'DES',
    () => sim.do('altMode'),
  );
  G.knob(142, 48, 10, 'SPEED', {
    ...kn,
    turn: turn('selSpd'),
    push: () => sim.do('managed'),
    at: () => ap.sel.spd * 0.2,
    ls: 2.6,
    tip: '速度：滾輪調整',
  });
  key(
    178,
    16,
    'NAV',
    () => ap.lat === 'NAV',
    () => sim.do('navMode'),
    { id: 'lnav' },
  );
  key(178, 42, 'B/C', no, null);
  key(
    212,
    16,
    'HDG',
    () => ap.lat === 'HDG',
    () => sim.do('hdgMode'),
  );
  G.knob(212, 48, 10, 'HDG', {
    ...kn,
    turn: turn('selHdg'),
    push: () => sim.do('hdgMode'),
    at: () => ap.sel.hdg,
    ls: 2.6,
    tip: '航向：滾輪調整，點一下使用 HDG',
  });
  key(
    246,
    16,
    'APPR',
    () => ap.gs || ap.appr,
    () => sim.do('appr'),
    { id: 'appr', tip: '進場：攔截左右定位台與下滑道' },
  );
  key(246, 42, '1/2 BANK', no, null);
  key(
    280,
    16,
    'ALT',
    () => ap.vert === 'ALT' && ap.on,
    () => sim.do('level'),
  );
  G.knob(280, 48, 10, 'ALT', {
    ...kn,
    turn: turn('selAlt'),
    push: () => sim.do('altMode'),
    at: () => ap.sel.alt * 0.01,
    ls: 2.6,
    tip: '高度：滾輪調整',
  });
  key(316, 16, 'YD', () => ap.on, null);
  key(316, 42, 'CPL', no, null);
  key(
    352,
    16,
    'AP',
    () => ap.on,
    () => sim.do('ap'),
    { id: 'ap', tip: '自動駕駛' },
  );
  G.key(
    358,
    48,
    'YD/AP DISC',
    () => ['', '', '▬▬▬', '#ff7a4a'],
    () => sim.do('apOff'),
    { w: 38, h: 13, face: '#d8d9d4', ls: 2.6, tip: '解除自動駕駛' },
  );
  key(388, 16, 'AP XFR', no, null);
  key(
    420,
    16,
    'FD',
    () => ap.fd,
    () => (ap.fd = !ap.fd),
  );
  G.knob(420, 48, 9, 'CRS 2', { ...kn, ls: 2.5 });

  // Lower panel: switches on the left, vents and small gauges in the middle, cabin air on the right
  const y2 = -0.65,
    S = pit.panel(1190, 116, { x: 0, y: y2, z: zAt(y2) - 0.006, t: LEAN + 4 }, { bg: st.main, base, ppm: 3, name: '下儀表板' }),
    x_ = (x: number) => 595 - x,
    tg = (x: number, y: number, t: string, get, act, o = {}) => S.toggle(x_(x), y, t, get, act, { ls: 2.3, on: '', off: '', ...o });
  S.unit([1, 1, 1189, 115], { cams: [], z: 0.003 });
  const box = (a: number, b: number, c: number, d: number, t: string) => {
    S.rule(x_(a), b, x_(c), b).rule(x_(c), b, x_(c), d).rule(x_(c), d, x_(a), d).rule(x_(a), d, x_(a), b);
    if (t) S.text(x_((a + c) / 2), b + 5, t, 2.8);
  };
  box(575, 6, 448, 112, 'MASTER SWITCH');
  tg(552, 36, 'BAT', () => s.bat, flip(s, 'bat'), { id: 'bat', tip: '電瓶', on: 'ON', off: 'OFF' });
  for (const i of [0, 1])
    tg(520 - i * 26, 36, i ? 'GEN 2' : 'GEN 1', () => s.gen[i], W.at(s.gen, i)[1], {
      id: i ? undefined : 'gen',
      tip: `發電機 ${i + 1}`,
      on: 'ON',
      off: 'OFF',
    });
  S.key(
    x_(466),
    36,
    'EXT PWR',
    () => (s.ext ? ['', '', 'ON', GREEN] : s.extAvail && f().onGround ? ['', '', 'AVAIL', AMBER] : ['', '', '', '']),
    W.extAct,
    { id: 'ext', w: 19, h: 13, ls: 2.3, tip: '地面電源' },
  );
  tg(552, 88, 'AVIONICS', T1, null, { on: 'ON', off: 'OFF' });
  for (const i of [0, 1])
    S.key(
      x_(520 - i * 30),
      88,
      i ? 'START R' : 'START L',
      () => (s.starting[i] ? ['', '', 'IGN ON', GREEN] : ['', '', 'OFF', '#6d767b']),
      () => {
        if (!s.dc) return sim.note?.('先打開電瓶');
        if (!E(i).run) s.starting[i] = !s.starting[i];
      },
      { id: 'start' + i, w: 24, h: 17, ls: 2.5, tip: `發動機 ${i + 1} 點火與起動 IGNITION AND ENGINE START` },
    );
  tg(462, 88, 'AUTOFEATHER', T1, null, { on: 'ARM', off: 'OFF' });
  box(442, 6, 262, 56, 'ICE PROTECTION');
  (
    [
      ['L ENG', () => s.engIce[0], W.at(s.engIce, 0)[1], 'engIce'],
      ['R ENG', () => s.engIce[1], W.at(s.engIce, 1)[1]],
      ['WSHLD L', () => s.probe, flip(s, 'probe')],
      ['WSHLD R', () => s.probe, flip(s, 'probe')],
      ['PROP', () => s.wingIce, flip(s, 'wingIce')],
      ['WING DEICE', () => s.wingIce, flip(s, 'wingIce'), 'wingIce'],
      ['PITOT L', () => s.probe, flip(s, 'probe'), 'pitot'],
      ['PITOT R', () => s.probe, flip(s, 'probe')],
    ] as any
  ).forEach(([t, g, a, id], i: number) => tg(428 - i * 22, 36, t, g, a, { id, tip: t }));
  box(442, 60, 262, 112, 'LIGHTS');
  (
    [
      ['LANDING', 'landing'],
      ['TAXI', 'taxi'],
      ['ICE', 'wing'],
      ['NAV', 'nav'],
      ['RECOG', 'logo'],
      ['BEACON', 'beacon'],
      ['STROBE', 'strobe'],
      ['TAIL FLD', 'logo'],
    ] as string[][]
  ).forEach(([t, q], i) => tg(428 - i * 22, 90, t, () => L[q], flip(L, q), { id: i < 7 ? q : undefined, tip: t }));
  {
    const g = () => f().gear,
      lamp = () => (g() > 0.95 ? GREEN : g() < 0.05 ? '#23282a' : RED),
      x = x_(214);
    S.unit([x - 42, 4, x + 40, 113], { cams: [], z: 0.005, bg: '#101213' }).text(x, 10, 'LDG GEAR CONTROL', 2.9);
    gearLever(pit, on(S, x - 18, 62, 0.006), LEAN + 4, 0.026, true);
    S.text(x - 18, 24, 'UP', 3).text(x - 18, 102, 'DN', 3);
    for (const [a, b] of [
      [20, 30],
      [10, 52],
      [30, 52],
    ])
      S.key(x + a, b, '', () => ['●', lamp()], null, { w: 9, h: 9, tip: '起落架手柄' });
    S.text(x + 20, 40, 'NOSE', 2.2)
      .text(x + 20, 62, 'L     R', 2.4)
      .key(x + 20, 90, 'HDL LT TEST', W0, null, { round: true, w: 9, h: 9, ls: 2 });
  }
  {
    const x = x_(144);
    S.text(x, 12, 'PARK BRAKE', 2.8);
    const c = on(S, x, 34),
      H = new Shape();
    H.look('#a8aeb0', 1).tube([0, 0, 0.02], [0, 0, -0.02], 0.004, 0.004, 12);
    round(H.look('#17191b', 0), 0.034, 0.012, 0.012, 0, -0.006, -0.026, 0.004, 1);
    pit.lever(
      H,
      [c.x, c.y, c.z - 0.02],
      (m, q) => m.makeRotationX((LEAN + 4) * DEG).setPosition(c.x, c.y - (q.park ? 0.006 : 0), c.z - (q.park ? 0.028 : 0)),
      { tip: '停機煞車：拉出來就是拉上', act: () => sim.do('park'), id: 'park', r: 0.024 },
    );
    for (const i of [0, 1])
      tg(154 - i * 22, 84, i ? 'PUMP R' : 'PUMP L', () => s.pumps[i ? s.pumps.length - 1 : 0], W.pumps, {
        id: i ? undefined : 'pumps',
        tip: '燃油備用泵 STANDBY PUMP',
        on: 'ON',
        off: 'OFF',
      });
  }
  {
    const b = over(pit, S, x_(16), 30);
    round(b.look('#0c0d0e', 0), 0.182, 0.05, 0.004, 0, -0.025, 0.002, 0.004, 1);
    for (let i = 0; i < 6; i++) round(b.look('#24272a', 0), 0.176, 0.0035, 0.01, 0, -0.021 + i * 0.0076, 0.004, 0.001, 1);
    for (const e of [-0.03, 0.03]) b.look('#24272a', 0).box(0.003, 0.046, 0.008, e, -0.023, 0.004);
    b.pop();
    const small = (x: number, t: string, u: string, v: () => number, max: number) => {
      gauge(
        pit,
        S,
        x_(x),
        86,
        LEAN + 4,
        0.045,
        (g) => {
          g.fillStyle = '#f2f3ee';
          g.font = '700 22px Arial';
          g.textAlign = 'center';
          g.fillText(t, 128, 92);
          g.font = '700 18px Arial';
          g.fillText(u, 128, 190);
          g.strokeStyle = '#f2f3ee';
          g.lineWidth = 4;
          for (let i = 0; i <= 8; i++) {
            const a = -2.3 + i * 0.575;
            g.beginPath();
            g.moveTo(128 + Math.sin(a) * 112, 128 - Math.cos(a) * 112);
            g.lineTo(128 + Math.sin(a) * 94, 128 - Math.cos(a) * 94);
            g.stroke();
          }
          const a = -2.3 + clamp(v() / max, 0, 1) * 4.6;
          g.lineWidth = 7;
          g.beginPath();
          g.moveTo(128 - Math.sin(a) * 20, 128 + Math.cos(a) * 20);
          g.lineTo(128 + Math.sin(a) * 90, 128 - Math.cos(a) * 90);
          g.stroke();
        },
        { rate: 9 },
      );
    };
    small(76, 'FLAPS', '%', () => f().flap / 2, 1);
    small(16, 'CABIN', '1000 FT', () => s.cabinAlt / FT / 1000, 40);
    small(-44, 'DIFF', 'PSI', () => s.pressure, 8);
  }
  box(-86, 6, -262, 112, 'ENVIRONMENTAL');
  for (const i of [0, 1]) {
    tg(-104 - i * 24, 36, i ? 'BLEED R' : 'BLEED L', () => s.bleed[i], W.at(s.bleed, i)[1], {
      tip: `${i + 1} 號發動機供氣`,
      on: 'OPEN',
      off: 'CLSD',
    });
    tg(-104 - i * 24, 88, i ? 'VENT AFT' : 'VENT FWD', () => s.packs[i], W.at(s.packs, i)[1], { id: i ? undefined : 'packs', tip: '空調' });
  }
  S.knob(x_(-172), 38, 9, 'MODE', {
    ...dk,
    bar: 1.4,
    legends: [
      ['OFF', -70],
      ['AUTO', 0],
      ['MAN', 70],
    ],
    ls: 2.4,
  })
    .knob(x_(-218), 38, 9, 'CABIN TEMP', { ...dk, sweep: [-130, 130], ls: 2.4 })
    .knob(x_(-172), 88, 9, 'CKPT TEMP', { ...dk, sweep: [-130, 130], ls: 2.4 })
    .key(x_(-214), 86, 'CABIN DUMP', W0, null, { w: 18, h: 14, cover: 'red', ls: 2.4 })
    .lcd(x_(-246), 66, 24, 11, () => String(s.air ? 22 : Math.round(s.oat)) + '°', { c: GREEN, size: 8 });
  box(-268, 6, -440, 56, 'CABIN');
  tg(-286, 36, 'SEAT BELT', () => s.belts, W.belts, { id: 'belts', tip: '安全帶指示燈' });
  tg(-312, 36, 'NO SMOKE', () => s.smoke, flip(s, 'smoke'), { tip: '禁止吸菸' });
  tg(-338, 36, 'CABIN LT', () => L.dome, W.dome);
  S.key(x_(-370), 36, 'CALL', W0, W.chime, { w: 18, h: 13, ls: 2.4, tip: '呼叫客艙' })
    .key(x_(-402), 36, 'EVAC', W0, () => (sim.sound.alarm('Evacuate, evacuate', 3), sim.note('已發出撤離指令')), {
      w: 18,
      h: 13,
      cover: 'red',
      ls: 2.4,
    })
    .key(x_(-428), 36, 'ELT', W0, null, { w: 14, h: 11, cover: 'black', ls: 2.4 });
  box(-268, 60, -440, 112, 'OXYGEN');
  S.knob(x_(-300), 88, 8, 'PASSENGER', { ...dk, bar: 1.4, ls: 2.4 })
    .key(x_(-344), 88, 'TEST', W0, null, { round: true, w: 10, h: 10, ls: 2.4 })
    .lcd(x_(-390), 88, 44, 12, () => '1,820 PSI', { c: GREEN, size: 8 });
  {
    const c = on(S, x_(-510), 58);
    S.text(x_(-510), 14, 'CLOCK', 3);
    pit.screen(c.x, c.y, c.z - 0.002, LEAN + 4, 0.052, 0.058, 224, chrono, { rate: 15, bezel: '#0e1011' });
  }
  for (const k of [1, -1]) round(pit.body.look(st.main, 7), 0.2, 0.42, 0.03, k * 0.695, -0.715, 0.97, 0.01, 1);
  // Ivory lip under the panel
  round(pit.body.look(IVORY, 7), 1.17 * 0.98, 0.016, 0.06, 0, -0.714, zAt(-0.7) + 0.012, 0.006, 2);

  // Side walls: fuel gauges above rings of breakers on the left, breakers on the right
  for (const k of [1, -1]) {
    const t = 16,
      yaw = k * 66,
      Q = pit.panel(
        330,
        276,
        { x: k * 0.8, y: -0.475, z: 0.5, t, yaw },
        { bg: '#141617', base, ppm: 2.6, name: k > 0 ? '左側面板' : '右側面板' },
      ),
      z = (B, x: number, y: number, c: string) => {
        const b = over(pit, Q, x, y);
        b.look(c, 0)
          .lathe(
            [
              [0.0, 0.0056],
              [0.005, 0.0054],
              [0.0055, 0.0036],
            ],
            14,
          )
          .look('#0b0c0d', 0)
          .lathe(
            [
              [0, 0.0036],
              [0.0075, 0.0034],
              [0.008, 0.0001],
            ],
            10,
          );
        b.pop();
      };
    round(over(pit, Q, 165, 138).look(IVORY, 7), 0.36, 0.306, 0.012, 0, -0.153, -0.012, 0.01, 1);
    pit.body.pop();
    Q.unit([1, 1, 329, k > 0 ? 112 : 24], { cams: [12], z: 0.003 }).unit([1, k > 0 ? 115 : 27, 329, 275], { cams: [], z: 0.003 });
    if (k > 0) {
      Q.text(165, 9, 'FUEL MANAGEMENT', 3.4);
      for (const i of [0, 1]) {
        gauge(
          pit,
          Q,
          70 + i * 190,
          62,
          t,
          0.07,
          (g) => {
            g.fillStyle = '#f2f3ee';
            g.font = '700 20px Arial';
            g.textAlign = 'center';
            g.fillText('FUEL', 128, 92);
            g.fillText('LBS ×100', 128, 176);
            g.fillText(i ? 'RIGHT' : 'LEFT', 128, 206);
            g.strokeStyle = '#f2f3ee';
            for (let j = 0; j <= 9; j++) {
              const a = -2.2 + j * 0.49;
              g.lineWidth = 4;
              g.beginPath();
              g.moveTo(128 + Math.sin(a) * 114, 128 - Math.cos(a) * 114);
              g.lineTo(128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96);
              g.stroke();
              g.fillText(String(j * 2), 128 + Math.sin(a) * 78, 135 - Math.cos(a) * 78);
            }
            const a = -2.2 + clamp((f().fuel * 1.1023) / 1800, 0, 1) * 4.41;
            g.lineWidth = 7;
            g.beginPath();
            g.moveTo(128, 128);
            g.lineTo(128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92);
            g.stroke();
          },
          { rate: 15, yaw },
        );
      }
      Q.knob(165, 44, 9, 'CROSSFEED', { ...dk, bar: 1.4, push: flip(s, 'xfeed'), at: () => (s.xfeed ? 0.9 : 0), ls: 2.5, tip: '燃油平衡' })
        .toggle(148, 88, 'QTY MAIN', T1, null, { on: '', off: '' })
        .toggle(184, 88, 'AUX XFER', T1, null, { on: '', off: '' });
    } else Q.text(165, 13, 'CIRCUIT BREAKERS', 3.6);
    const names = ['LIGHTS', 'FURNISHING', 'AVIONICS', 'ENGINES', 'FUEL', 'WARNINGS', 'WEATHER', 'FLIGHT'];
    for (let r = 0; r < (k > 0 ? 5 : 8); r++) {
      const y = (k > 0 ? 138 : 46) + r * 29;
      Q.text(10, y - 11, names[r], 2.6, '#cfd3d5', 'left').rule(8, y + 14, 322, y + 14);
      for (let i = 0; i < 17; i++) {
        if ((i * 7 + r * 5) % 19 === 0) continue;
        const x = 18 + i * 18.4;
        z(0, x, y, (i + r * 3) % 7 === 0 ? '#2f63b8' : r === 3 && i > 9 ? '#b8382c' : r === 2 && i > 4 && i < 10 ? '#3b8a55' : '#c99a3c');
        Q.text(x, y + 9, String([5, 7.5, 3, 10, 15, 2][(i * 5 + r) % 6]), 2.4);
      }
    }
  }

  // Quadrant, trims, keyboard
  levers(pit, -0.815, 0.5, '#2b2e31');
  const M = pit.panel(222, 118, { x: 0, y: -0.822, z: 0.32, t: 70 }, { bg: '#2b2e31', base, ppm: 3.2, name: '配平' });
  M.unit([1, 1, 221, 117], { cams: [], z: 0.003 })
    .text(60, 10, 'AILERON TRIM', 3)
    .text(60, 17, 'LEFT ◂   ▸ RIGHT', 2.5)
    .knob(60, 62, 20, '', { ...dk, bar: 2.4, at: () => f().controls.roll * 0.9 })
    .text(162, 10, 'RUDDER TRIM', 3)
    .text(162, 17, 'LEFT ◂   ▸ RIGHT', 2.5)
    .knob(162, 62, 20, '', { ...dk, bar: 2.4, at: () => f().controls.yaw * 1.2 })
    .key(111, 100, 'ELEV TRIM', () => ['', '', 'ON', GREEN], null, { w: 16, h: 9, ls: 2.4 });
  body(pit, M, 0.111, '#1b1d1f');
  const K = pit.panel(222, 246, { x: 0, y: -0.866, z: 0.145, t: 86 }, { bg: '#2b2e31', base, ppm: 3, name: '飛行管理電腦' });
  K.tilt = 86;
  K.unit([1, 1, 221, 245], { cams: [], z: 0.003 });
  cdu(pit, K, 38, 7);
  body(pit, K, 0.111, '#1b1d1f');

  // Ceiling: a padded console, dimmers above, volt and load meters below
  round(pit.body.look(st.wall, 7), 0.56, 0.12, 0.62, 0, 0.44, 0.09, 0.02, 2);
  const O = pit.panel(400, 196, { x: 0, y: 0.417, z: 0.1, t: -80 }, { bg: '#17191b', base, ppm: 3, name: '頂板' }),
    O2 = pit.panel(400, 66, { x: 0, y: 0.396, z: 0.245, t: -78 }, { bg: '#17191b', base, ppm: 3, name: '電壓與負載' });
  for (const Q of [O, O2]) {
    round(over(pit, Q, 200, Q.h / 2).look('#0d0e0f', 0), 0.412, Q.h / 1000 + 0.012, 0.01, 0, -Q.h / 2000 - 0.006, -0.008, 0.006, 1);
    pit.body.pop();
    Q.unit([1, 1, Q.w - 1, Q.h - 1], { cams: [12, Q.h - 12], z: 0.002 });
  }
  O.knob(118, 40, 8, 'WINDSHIELD\nWIPER', { ...dk, bar: 1.4, ls: 2.6, ...W.wiper, at: () => s.wipers * 0.8 - 0.8 }).text(
    210,
    14,
    'OVERHEAD LIGHTS',
    3,
  );
  (['INSTR IND', 'OVHD FLOOD', 'SIDE PNL'] as string[]).forEach((t, i) =>
    O.knob(168 + i * 38, 40, 8.6, t, { ...dk, sweep: [-130, 130], ls: 2.4, ...(i === 1 ? W.flood : W.integ) }),
  );
  O.dot(294, 40, 2, '#b8382c').dot(330, 40, 2, '#b8382c');
  O.key(58, 104, 'MASTER\nPANEL LTS', () => ['', '', 'ON', '#17191b'], null, { w: 14, h: 24, face: '#e6e7e2', ls: 2.4 });
  (['PILOT FLT', 'PILOT DSPL', '', 'COPLT DSPL', 'AVIONICS', 'COPLT FLT', 'COPLT GYRO'] as string[]).forEach((t, i) => {
    if (t) O.knob(98 + i * 38, 104, 8.6, t, { ...dk, sweep: [-130, 130], ls: 2.4, ...W.integ });
  });
  [
    'OPERATING LIMITATIONS',
    'THIS AIRPLANE MUST BE OPERATED',
    'IN THE COMMUTER CATEGORY',
    'VMO 263 KIAS   VA 184',
    'VFE APP 202  DN 158',
    'VLE 184   VLO 166/184',
  ].forEach((t, i) => O.text(28, 152 + i * 6, t, 2.5, WHITE, 'left'));
  ['WARNING', 'STALL WARNING IS INOPERATIVE', 'WITH BATTERY SWITCH OFF', 'SIMULATOR USE ONLY'].forEach((t, i) =>
    O.text(372, 156 + i * 7, t, 2.5, WHITE, 'right'),
  );
  for (const [i, t] of ['STALL', 'GEAR', 'FIRE'].entries())
    O.toggle(178 + i * 30, 166, t + ' TEST', no, null, { on: '', off: '', ls: 2.3 });
  const meter = (x: number, t: string, v: () => number, max: number, u: string) =>
    gauge(
      pit,
      O2,
      x,
      34,
      -78,
      0.048,
      (g) => {
        g.fillStyle = '#f2f3ee';
        g.textAlign = 'center';
        g.font = '700 24px Arial';
        g.fillText(t, 128, 190);
        g.fillText(u, 128, 216);
        g.strokeStyle = '#f2f3ee';
        g.lineWidth = 5;
        for (let i = 0; i <= 6; i++) {
          const a = -1.1 + i * 0.367;
          g.beginPath();
          g.moveTo(128 + Math.sin(a) * 104, 140 - Math.cos(a) * 104);
          g.lineTo(128 + Math.sin(a) * 84, 140 - Math.cos(a) * 84);
          g.stroke();
        }
        const a = -1.1 + clamp(v() / max, 0, 1) * 2.2;
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(128, 150);
        g.lineTo(128 + Math.sin(a) * 92, 140 - Math.cos(a) * 92);
        g.stroke();
      },
      { rate: 12 },
    );
  const load = (i: number) => () => (s.gen[i] && E(i).run ? 55 : 0),
    volt = () => (s.dc ? (E(0).run || E(1).run || s.ext ? 28 : 25.6) : 0);
  meter(44, 'LOAD L', load(0), 100, '%');
  meter(108, 'LOAD R', load(1), 100, '%');
  meter(172, 'VOLTS', volt, 35, 'DC');
  O2.knob(226, 34, 7, 'BUS VOLTS', { ...dk, bar: 1.2, ls: 2.3 });
  meter(280, 'PROP AMP', () => (s.wingIce ? 22 : 0), 30, 'AMPS');
  O2.key(368, 34, 'CABIN LTS', () => ['', '', L.dome ? 'BRT' : 'DIM', '#17191b'], W.dome, {
    w: 14,
    h: 26,
    face: '#e6e7e2',
    ls: 2.3,
    tip: '艙頂燈',
  });
}
