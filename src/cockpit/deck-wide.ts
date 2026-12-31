// Flight decks of the wide Airbus types. The A350 and A380 share their family look: tall or wide displays,
// keyboards with a palm rest, two radio units, the control panel on the glareshield and one long overhead.
import { THREE, DEG, clamp, Shape } from '../core/core';
import * as I from './instruments';
import * as instrumentsMap from './instruments-map';
import * as instrumentsSystems from './instruments-systems';
import { configuration, flightData, limits, profile } from './instruments-airbus';
import { round } from './cabin';
import {
  STYLE,
  CYAN,
  GREEN,
  WHITE,
  AMBER,
  RED,
  IVORY,
  tone,
  on,
  over,
  wires,
  pilot,
  warn,
  caution,
  range,
  RANGE,
  glareshield,
  gauge,
  gearLever,
  thrust,
  lamp1,
  small,
  lid,
  slider,
  body,
  chrono,
  housing,
} from './deck';
import type { Cockpit } from './cockpit';

const T14 = Math.tan(14 * DEG),
  MZ = 0.92,
  zAt = (y: number) => MZ + (y + 0.51) * T14 - 0.012;

/** Lays out the A380 flight deck. */
export function a380(pit: Cockpit, X) {
  wide(pit, X, true);
}
/** Lays out the A350 flight deck. */
export function a350(pit: Cockpit, X) {
  wide(pit, X, false);
}

/** Pull-out table, keyboard drawer and footrests under the displays. */
export function drawer(pit: Cockpit, x: number, y: number, z: number, w: number, c = '#17191b') {
  const B = pit.body;
  B.push(x, y, z, 0, 0.12);
  round(B.look(c, 0), w, 0.02, 0.09, 0, 0, 0, 0.007, 2);
  round(B.look(tone(c, 1.5), 0), w * 0.34, 0.03, 0.05, 0, -0.038, 0.02, 0.012, 2);
  for (const s of [1, -1]) round(B, w * 0.3, 0.024, 0.04, s * w * 0.36, -0.03, 0.02, 0.01, 2);
  round(B.look('#0b0d0e', 0), w * 0.6, 0.006, 0.006, 0, 0.008, -0.046, 0.002, 1);
  B.pop();
}

/** The layout both types share. `four` is the four-engine A380. */
function wide(pit, X, four: boolean) {
  const st = STYLE[pit.type.id],
    sim = pit.sim,
    s = sim.sys,
    B = pit.body,
    W = wires(pit),
    K = 1.216,
    Y0 = -0.483,
    nd = (g, m) => I.navigation(g, m),
    n = pit.type.pods.length;
  // Upper board: layout units of 1.216 mm, 713 on the centreline, 228 the middle of the displays
  const [xl, xr] = four ? [118, 1308] : [226, 1200],
    y = Y0 + ((228 - 227) * K) / 1000,
    P = pit.panel(
      (xr - xl) * K,
      206 * K,
      { x: ((713 - (xl + xr) / 2) * K) / 1000, y, z: zAt(y), t: 14 },
      { bg: st.main, base: '#0d1012', view: [xl, 124, K], ppm: 2.6, name: '主儀表板' },
    );
  P.unit(
    four
      ? [
          [222, 126],
          [1204, 126],
          [1306, 188],
          [1306, 328],
          [120, 328],
          [120, 188],
        ]
      : [228, 126, 1198, 328],
    { plain: true, z: 0.003 },
  );
  const scr = (x: number, w: number, h: number, px: number, f, rate: number) => {
      const c = on(P, x, 228);
      pit.screen(c.x, c.y, c.z - 0.004, 14, w, h, px, f, { rate, bezel: tone(st.main, 0.9) });
    },
    mir = (k: number, x: number | string | number) => (k > 0 ? x : 1426 - (x as any)),
    tw = 0.148,
    th = 0.194;
  if (four)
    for (const k of [1, -1]) {
      scr(mir(k, 290) as any, tw, th, 512, pit.tall(I.pfdAirbus, configuration), k > 0 ? 1 : 3);
      scr(mir(k, 433) as any, tw, th, 512, pit.tall(nd, profile), k > 0 ? 3 : 7);
      [
        ['PFD', 143, 188],
        ['OIT', 192, 185],
        ['ND', 140, 215],
        ['MFD', 196, 213],
      ].forEach(([t, x, yy]) => P.knob(mir(k, x), yy, 7, t, { c: IVORY, at: () => 0.5, sweep: [-130, 130], ls: 2.6 }));
      P.key(mir(k, 168), 184, '', W.blank, null, { round: true, w: 11, h: 11 }).key(mir(k, 168), 214, 'RECONF', W.blank, null, {
        round: true,
        w: 11,
        h: 11,
        ls: 2.4,
      });
      const b = over(pit, P, mir(k, 168), 270);
      b.look(tone(st.main, 0.96), 7)
        .lathe(
          [
            [0.002, 0.043],
            [0.007, 0.041],
            [0.0075, 0.001],
          ],
          36,
        )
        .look(tone(st.main, 0.6), 0);
      for (let i = -5; i <= 5; i++)
        for (let j = -5; j <= 5; j++) if (i * i + j * j < 27) b.box(0.0036, 0.0036, 0.0006, i * 0.0072, j * 0.0072 - 0.0018, 0.0078);
      b.pop();
      const O = pit.panel(230, 60, { x: k * 0.87, y: -0.402, z: 0.79, t: 6, yaw: 38 * k }, { bg: st.main, name: '側面資訊顯示器' });
      O.unit([1, 1, 229, 59])
        .knob(70, 33, 7, 'CONSOLE LT', { c: IVORY, at: () => 0.4 })
        .knob(120, 33, 7, 'READING LT', { c: IVORY, at: () => -0.4 })
        .toggle(172, 36, 'OIT', () => true, null, { dark: true, on: 'NSS', off: 'FLT OPS' });
      pit.screen(k * 0.862, -0.535, 0.785, 10, 0.225, 0.165, 640, (g, m, w, h) => pit.brief(g, m, w, h), {
        rate: 24,
        yaw: 38 * k,
        bezel: tone(st.main, 0.7),
      });
      drawer(pit, k * 0.44, -0.625, 0.845, 0.4);
    }
  else
    for (const k of [1, -1]) {
      scr(713 - ((k * 0.415) / K) * 1000, 0.322, 0.2, 1024, pit.duo(I.pfdAirbus, nd, [configuration, profile]), k > 0 ? 1 : 5);
      const w = 0.322,
        a = 24 * k,
        cx = k * (0.415 + w / 2 + 0.02 + (Math.cos(24 * DEG) * w) / 2),
        cz = zAt(Y0) - (Math.sin(24 * DEG) * w) / 2 - 0.004;
      pit.screen(
        cx,
        Y0,
        cz,
        14,
        w * 0.96,
        0.2,
        896,
        (g, m, q, h) => {
          g.save();
          g.beginPath();
          g.rect(0, 0, q / 2, h);
          g.clip();
          pit.brief(g, m, q / 2, h);
          g.restore();
          g.save();
          g.translate(q / 2, 0);
          g.beginPath();
          g.rect(0, 0, q / 2, h);
          g.clip();
          instrumentsMap.chart(g, m, q / 2, h, { radius: m.sys.range * 926, up: m.f.heading });
          g.restore();
          g.fillStyle = '#30383d';
          g.fillRect(q / 2 - 1, 0, 2, h);
        },
        { rate: 14, yaw: a, bezel: tone(st.main, 0.9) },
      );
      drawer(pit, k * 0.47, -0.625, 0.845, 0.42);
    }
  // Centre strip: switching, standby instruments, engine display, gear and brakes
  const cx = four ? 0 : 1,
    sx = four ? 534 : 552,
    gx = four ? 0 : 38;
  if (four) {
    P.unit([516, 178, 555, 324], { cams: [] });
    [
      ['SWITCHING\nATT HDG', 214],
      ['AIR DATA', 254],
      ['FMS', 296],
    ].forEach(([t, yy]) =>
      P.knob(534, yy, 8.4, t, {
        c: IVORY,
        bar: 1,
        at: () => 0,
        legends: [
          ['CAPT', -52],
          ['F/O', 52],
        ],
        ls: 2.2,
      }),
    );
    for (const [yy, f] of [
      [172, (g, m) => I.standby(g, m)],
      [243, (g, m) => stand(g, m)],
    ]) {
      const c = on(P, 592, yy);
      pit.screen(c.x, c.y, c.z - 0.006, 14, 0.056, 0.056, 288, f, { rate: 5, bezel: '#1b1f22' });
      P.knob(612, (yy as any) + 26, 4.4, '', {
        c: IVORY,
        at: () => s.baro * 0.2,
        turn: (d) => sim.do('baro', -d),
        tip: '備用儀表氣壓撥定',
      });
    }
    gravity(pit, P, 602, 306);
    scr(707, tw, th, 512, pit.tall(I.ewd, limits), 4);
  } else {
    scr(713, 0.322, 0.2, 1024, pit.duo(I.ewd, instrumentsSystems.systemPage, [limits, flightData]), 5);
    const c = on(P, 552, 172);
    pit.screen(c.x, c.y, c.z - 0.006, 14, 0.056, 0.06, 288, (g, m) => I.standby(g, m), { rate: 5, bezel: '#1b1f22' });
    P.knob(552, 236, 7.4, 'ATT HDG', {
      c: IVORY,
      bar: 1,
      at: () => 0,
      legends: [
        ['1', -50],
        ['2', 50],
      ],
    });
    P.knob(552, 276, 7.4, 'AIR DATA', {
      c: IVORY,
      bar: 1,
      at: () => 0,
      legends: [
        ['1', -50],
        ['2', 50],
      ],
    });
    gravity(pit, P, 552, 312);
  }
  const lamp = () => {
      const g = sim.f.gear;
      return !s.dc ? ['', ''] : g > 0.95 ? ['▼', GREEN] : g < 0.05 ? ['', ''] : ['UNLK', RED];
    },
    G = four ? [784, 906] : [854, 895],
    gm = (G[0] + G[1]) / 2,
    brk = {
      push: () => sim.do('autobrake', sim.f.controls.auto >= 3 ? 0 : (sim.f.controls.auto || 0) + 1),
      turn: (d) => sim.do('autobrake', clamp((sim.f.controls.auto || 0) + (d > 0 ? 1 : -1), 0, 3)),
      at: () => (sim.f.controls.auto || 0) * 0.62 - 1.1,
      id: 'autobrake',
      tip: '自動煞車',
    };
  if (four) {
    P.unit([784, 134, 852, 192], { cams: [] })
      .unit([784, 194, 906, 242], { cams: [] })
      .unit([788, 246, 840, 322], { cams: [] })
      .unit([842, 246, 906, 322], { cams: [] });
    P.text(818, 144, 'L/G', 3.6).key(818, 158, '', W.blank, null, { w: 15, h: 13, dim: 'FAN' });
    for (let i = 0; i < 4; i++) P.key(797 + i * 14.6, 183, '', lamp, null, { w: 14, h: 13 });
    gauge(pit, P, 878, 164, 14, 0.036, brakes);
    P.text(840, 201, 'AUTO BRK', 3.2)
      .key(
        804,
        219,
        'RTO',
        () => (sim.f.controls.auto === 3 ? ['', '', 'ARM', CYAN] : ['', '', '']),
        () => sim.do('autobrake', 3),
        { w: 14, h: 13, dim: 'ARM' },
      )
      .knob(850, 223, 8.6, '', {
        c: IVORY,
        bar: 1,
        ...brk,
        legends: [
          ['DISARM', -63],
          ['LO', -27],
          ['MED', 8],
          ['HI', 44],
        ],
        ls: 2.2,
      })
      .toggle(890, 224, 'A-SKID', () => true, null, { dark: true });
    P.text(824, 256, 'UP', 3).text(824, 314, 'DOWN', 3);
    arrows(pit, P, 822, 284);
    gearLever(pit, on(P, 803, 286, 0.004), 14, 0.028);
    const c = on(P, 874, 284);
    pit.screen(c.x, c.y, c.z - 0.006, 14, 0.05, 0.062, 256, chrono, { rate: 15, bezel: '#1b1f22' });
  } else {
    P.text(874, 134, 'L/G', 3.4);
    for (let i = 0; i < 3; i++) P.key(861 + i * 13, 148, '', lamp, null, { w: 13.4, h: 13 });
    P.text(874, 165, 'AUTO BRK', 3).knob(874, 190, 8.4, '', {
      c: IVORY,
      bar: 1,
      ...brk,
      legends: [
        ['OFF', -63],
        ['LO', -27],
        ['MED', 8],
        ['MAX', 44],
      ],
      ls: 2.2,
    });
    P.toggle(864, 224, 'A-SKID', () => true, null, { dark: true }).key(886, 224, 'BRK FAN', W.blank, null, {
      w: 12,
      h: 12,
      dim: 'ON',
      ls: 2.2,
    });
    P.text(886, 246, 'UP', 3).text(886, 314, 'DOWN', 3);
    arrows(pit, P, 885, 281);
    gearLever(pit, on(P, 865, 284, 0.004), 14, 0.028);
  }
  // Lower board, leaning back towards the pedestal
  const L = pit.panel(
      four ? 545 : 420,
      214,
      { x: 0, y: -0.692, z: 0.832, t: 36 },
      { bg: st.main, base: '#0d1012', ppm: 2.4, name: '下顯示器' },
    ),
    LW = four ? 545 : 420;
  L.unit([1, 1, LW - 1, 213], { plain: true, z: 0.002 });
  const low = (x: number, w: number, h: number, px: number, f, rate: number) => {
    const c = on(L, LW / 2 + x, 106);
    pit.screen(c.x, c.y, c.z - 0.002, 36, w, h, px, f, { rate, bezel: tone(st.main, 0.92) });
  };
  if (four) {
    low(
      -178,
      0.148,
      0.186,
      512,
      pit.tall((g, m) => pit.page(g, m, m.sys.mcdu ?? 'F-PLN')),
      10,
    );
    low(0, 0.148, 0.186, 512, pit.tall(instrumentsSystems.systemPage, flightData), 6);
    low(
      178,
      0.148,
      0.186,
      512,
      pit.tall((g, m) => pit.page(g, m, 'PERF')),
      16,
    );
  } else {
    low(
      0,
      0.322,
      0.19,
      1024,
      pit.duo(
        (g, m) => pit.page(g, m, m.sys.mcdu ?? 'F-PLN'),
        (g, m) => pit.page(g, m, 'PERF'),
      ),
      10,
    );
    L.knob(24, 60, 7, 'BRT', { c: IVORY, at: () => 0.5 })
      .knob(396, 60, 7, 'BRT', { c: IVORY, at: () => 0.5 })
      .key(24, 130, 'RECONF', W.blank, null, { w: 13, h: 13 })
      .key(
        396,
        130,
        'TERR',
        () => (s.terr ? ['', '', 'ON', GREEN] : ['', '', '']),
        () => (s.terr = !s.terr),
        { w: 13, h: 13, dim: 'ON', tip: '在導航顯示器上顯示地形' },
      );
  }
  // Glareshield: raised over the control panel, stepped down towards the windows
  const step = (a) => clamp((a - 0.33) / 0.14, 0, 1) ** 1.4;
  glareshield(pit, X, {
    c: '#1d1f22',
    face: tone(st.bg, 0.95),
    top: (a) => -0.193 - step(a) * 0.05 - clamp((a - 0.5) / 0.6, 0, 1) * 0.02,
    low: (a) => -0.322,
    lip: (a) => 0.8 - clamp((a - 0.55) / 0.5, 0, 1) ** 1.4 * 0.13,
  });
  for (const x of [0.58, 0.3, 0, -0.3, -0.58]) lamp1(pit, x, -0.338, 0.85);
  const F = pit.panel(
    545 * 1.2,
    86 * 1.2,
    { x: 0, y: -0.2585, z: 0.797, t: 6 },
    { bg: tone(st.bg, 0.92), base: '#0b0d0e', view: [440.5, 21, 1.2], ppm: 3.8, name: 'AFS 自動飛行控制面板' },
  );
  F.unit([441.5, 22, 603, 106], { z: 0.003 }).unit([605, 22, 821, 106], { z: 0.003 }).unit([823, 22, 984.5, 106], { z: 0.003 });
  afs(pit, F);
  for (const k of [1, -1]) cds(pit, F, (x) => (k > 0 ? x : 1426 - x), k);
  const wn = warn(sim),
    ct = caution(sim);
  for (const k of [1, -1]) {
    const m = (x: number) => (k > 0 ? x : 340 - x),
      S = pit.panel(
        340,
        62,
        { x: k * 0.505, y: -0.28, z: 0.7915, t: 6, yaw: 6 * k },
        { bg: st.bg, base: '#1d2022', ppm: 3, name: '遮光罩側面板' },
      );
    S.unit(
      k > 0
        ? [
            [2, 26],
            [240, 14],
            [262, 2],
            [338, 2],
            [338, 60],
            [2, 56],
          ]
        : [
            [2, 2],
            [78, 2],
            [100, 14],
            [338, 26],
            [338, 56],
            [2, 60],
          ],
      { cams: [], z: 0.003 },
    );
    S.key(m(270), 17, '', wn.state, wn.hush, { w: 21, h: 19, tip: '主警告' })
      .key(m(270), 45, '', ct.state, ct.hush, { w: 21, h: 19, tip: '主注意' })
      .key(m(312), 45, 'SIDESTICK\nPRIORITY', W.blank, null, { w: 18, h: 17, ls: 2.3 })
      .key(m(312), 14, 'CHRONO', W.blank, () => sim.do('chrono'), { round: true, w: 13, h: 13, ls: 2.4, tip: '計時' })
      .key(m(180), 38, 'AUTOLAND', W.blank, null, { w: 17, h: 16 })
      .key(m(110), 42, 'ATC MSG', W.blank, null, { w: 16, h: 14 })
      .knob(m(66), 43, 7.4, 'MAP LT', { c: IVORY, at: () => 0.4 })
      .knob(m(28), 44, 6, '', { at: () => 0 });
  }
  pedestal(pit, X, four, W, st);
  overhead(pit, n, W, st);
}
const stand = (g: CanvasRenderingContext2D, m) => {
  g.fillStyle = '#04070a';
  g.fillRect(0, 0, 288, 288);
  g.save();
  const k = 288 / 512;
  g.scale(k, k);
  I.navigation(g, m);
  g.restore();
};
const brakes = (g, m) => {
  const v = m.f.controls.brake || (m.f.controls.park ? 0.7 : 0);
  g.fillStyle = '#f2f3ee';
  g.font = '700 30px Arial';
  g.textAlign = 'center';
  g.fillText('BRK', 128, 206);
  g.lineWidth = 12;
  for (const [c, a, b] of [
    ['#45ee7b', 2.6, 3.6],
    ['#ffab24', 3.6, 4.2],
    ['#ff4034', 4.2, 4.9],
  ]) {
    g.strokeStyle = c;
    g.beginPath();
    g.arc(128, 128, 92, a, b);
    g.stroke();
  }
  g.strokeStyle = '#fff';
  g.lineWidth = 9;
  for (const e of [-1, 1]) {
    const a = -1.9 + v * 2;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 + e * Math.sin(-a) * 74, 128 - Math.cos(a) * 74);
    g.stroke();
  }
};
const arrows = (pit, P, x: number, y: number) => {
  const h = over(pit, P, x, y, 0.0028);
  for (const e of [1, -1])
    h.look('#eef0ee', 0)
      .box(0.004, 0.022, 0.0005, 0, e > 0 ? 0.003 : -0.025, 0)
      .quad([-0.006, e * 0.025, 0.0004], [0.006, e * 0.025, 0.0004], [0, e * 0.034, 0.0004], [0, e * 0.034, 0.0004]);
  h.pop();
};
const gravity = (pit, P, x: number, y: number) => {
  P.text(x, y - 19, 'L/G GRVTY', 2.8).key(
    x,
    y,
    '',
    () => ['', ''],
    () => pit.sim.do('gearAlt'),
    { id: 'gearAlt', w: 50, h: 30, tip: '重力放輪' },
  );
  const b = over(pit, P, x, y);
  round(b.look('#1a1d1f', 0), 0.05, 0.03, 0.014, 0, -0.015, 0.004, 0.004, 1);
  b.look('#f0b429', 0);
  for (let i = 0; i < 6; i++)
    b.quad(
      [-0.02 + i * 0.0068, -0.01, 0.0113],
      [-0.0168 + i * 0.0068, -0.01, 0.0113],
      [-0.0128 + i * 0.0068, 0.004, 0.0113],
      [-0.016 + i * 0.0068, 0.004, 0.0113],
    );
  b.pop();
};

/** Speed, heading, altitude and vertical speed windows with their knobs. */
function afs(pit, P) {
  const { sim, ap, turn, bar, spd, hdg, alt, vs } = pilot(pit),
    L = { c: '#e9f3ff', size: 10 };
  for (const [x, w] of [
    [652, 84],
    [770, 84],
  ])
    P.lcd(x, 47, w * 1.2, 17, () => '', L);
  P.text(628, 28, 'SPD   MACH', 2.6).text(676, 28, 'HDG   TRK', 2.6).text(752, 28, 'ALT', 2.6).text(794, 28, 'V/S   FPA', 2.6);
  P.lcd(630, 47, 40, 14, () => spd() + (ap.managed ? '•' : ''), L)
    .lcd(676, 47, 40, 14, () => hdg() + (ap.lat === 'NAV' ? '•' : ''), L)
    .lcd(750, 47, 44, 14, alt, L)
    .lcd(793, 47, 42, 14, vs, L)
    .key(712, 33, 'HDG V/S', W0, null, { round: true, w: 9, h: 9, ls: 2.2 });
  const k = (
      x: number,
      y: number,
      t: string,
      st,
      act,
      o?: { id: string; tip: string } | { w: number; id: string; tip: string } | { w: number; tip: string },
    ) =>
      P.key(
        x,
        y,
        '',
        () => {
          const q = st();
          return [q[0], q[1], t, WHITE];
        },
        act,
        { w: 15.5, h: 12, ...o },
      ),
    big = { c: IVORY };
  P.knob(628, 78, 11, '', {
    ...big,
    turn: turn('selSpd'),
    collar: true,
    push: () => sim.do('managed'),
    at: () => ap.sel.spd * 0.2,
    tip: '速度：滾輪調整，點一下切換管理速度',
  })
    .knob(674, 78, 12, '', {
      ...big,
      turn: turn('selHdg'),
      collar: true,
      push: () => sim.do('navMode'),
      at: () => ap.sel.hdg,
      tip: '航向：滾輪調整，點一下切換 NAV 航路導引',
    })
    .knob(750, 77, 11, '', {
      ...big,
      turn: turn('selAlt'),
      collar: true,
      push: () => sim.do('altMode'),
      at: () => ap.sel.alt * 0.01,
      tip: '高度：滾輪調整，點一下開始爬升或下降',
    })
    .knob(796, 77, 9.4, '', {
      ...big,
      turn: turn('selVs'),
      push: () => sim.do('level'),
      at: () => ap.sel.vs * 0.2,
      tip: '升降率：滾輪調整，點一下改平',
    });
  k(
    674,
    98.5,
    'LOC',
    bar(() => ap.loc || ap.lat === 'LOC'),
    () => sim.do('loc'),
  );
  k(
    712,
    58,
    'FD',
    bar(() => ap.fd),
    () => (ap.fd = !ap.fd),
    { id: 'fd', tip: '飛行導引' },
  );
  k(
    704,
    77,
    'AP1',
    bar(() => ap.on),
    () => sim.do('ap'),
    { w: 14.5, id: 'ap', tip: '自動駕駛' },
  );
  k(
    721,
    77,
    'AP2',
    bar(() => ap.on && ap.appr),
    () => sim.do('ap'),
    { w: 14.5, tip: '自動駕駛' },
  );
  k(
    712,
    97,
    'A/THR',
    bar(() => ap.thr),
    () => sim.do('athr'),
    { id: 'athr', tip: '自動推力' },
  );
  k(
    750,
    98.5,
    'ALT',
    bar(() => ap.vert === 'ALT' && ap.on),
    () => sim.do('level'),
  );
  k(
    796,
    98.5,
    'APPR',
    bar(() => ap.gs || ap.appr),
    () => sim.do('appr'),
    { id: 'appr', tip: '進場：攔截左右定位台與下滑道' },
  );
}
const W0 = () => ['', '', ''];
/** The display controls on the glareshield. */
function cds(pit, P, m, k: number) {
  const { sim, ap, s, bar } = pilot(pit),
    key = (x: number, y: number, t: string, on, act, o?) =>
      P.key(m(x), y, '', () => [on?.() ? '▬' : '', GREEN, t, WHITE], act, { w: 16, h: 10.4, tip: `導航顯示器：${t}`, ...o });
  P.lcd(m(467), 47, 36, 15, () => (s.std ? 'STD' : `${s.baro}`), { c: '#e9f3ff', size: 9.6 })
    .knob(m(466), 76, 11, '', {
      c: IVORY,
      collar: true,
      turn: (d) => sim.do('baro', -d),
      push: () => sim.do('std'),
      at: () => s.baro * 0.2,
      id: k > 0 ? 'baro' : undefined,
      sweep: [-45, 45],
      tip: '氣壓撥定：滾輪調整，點一下 STD',
    })
    .text(m(454), 62, 'in Hg', 2.2)
    .text(m(480), 62, 'hPa', 2.2);
  key(466, 29, 'TAXI', null, null);
  key(
    458,
    99,
    'LS',
    () => !!ap.ils,
    () => sim.do('ls'),
  );
  key(476, 99, 'VV', null, null);
  P.rule(m(489), 26, m(489), 102);
  [
    ['WX', 'wxr'],
    ['TERR', 'terr'],
    ['TRAF', 'tcas'],
    ['SYS', null],
    ['TILT', null],
  ].forEach(([t, f], i) => key(501 + i * 20.4, 29, t, f && (() => s[f]), f && (() => (s[f] = !s[f]))));
  P.lcd(m(542), 48, 118, 15, () => (s.dc ? `${s.ndMode}   ${s.range} NM` : ''), { c: '#e9f3ff', size: 7 });
  [
    ['CSTR', 'cstr'],
    ['WPT', 'wpt'],
    ['VORD', 'vor'],
    ['NDB', 'ndb'],
    ['ARPT', 'arpt'],
  ].forEach(([t, f], i) =>
    key(
      501 + i * 20.4,
      65,
      t,
      () => s[f],
      () => (s[f] = !s[f]),
    ),
  );
  P.knob(m(514), 91, 9.4, '', {
    c: IVORY,
    push: () => sim.do('ndMode'),
    turn: () => sim.do('ndMode'),
    at: () => (s.ndMode === 'ROSE' ? -0.7 : 0.4),
    legends: [
      ['LS', -80],
      ['VOR', -48],
      ['NAV', -12],
      ['ARC', 34],
      ['PLAN', 80],
    ],
    ls: 2.2,
    tip: '導航顯示模式',
  }).knob(m(572), 91, 9.4, '', {
    c: IVORY,
    turn: (d) => range(s, d),
    push: () => range(s, s.range >= 320 ? -9 : 1),
    at: () => (RANGE.indexOf(s.range) * 36 - 90) * DEG,
    legends: [
      ['10', -90],
      ['20', -54],
      ['40', -18],
      ['80', 18],
      ['160', 54],
      ['320', 90],
    ],
    ls: 2.2,
    tip: '導航顯示範圍',
  });
}

/** Radio and audio unit: a screen with keys down both sides, call keys, volume knobs and number keys. */
function radio(pit: Cockpit, P, X0: number, Y0: number, id: number, W) {
  const sim = pit.sim,
    x = (v: number | string | number) => X0 + (v as any),
    y = (v: number) => Y0 + v,
    key = (
      a: number | string | number,
      b: number,
      t: string | string | number,
      act,
      o: { w?: number; h?: number; tip?: string; c?: any | string } = {},
    ) => P.key(x(a), y(b), '', () => [t, o.c ?? WHITE], act, { w: 14, h: 9.6, ...o });
  ['VHF', 'HF', 'TEL', 'SQWK', '', 'MENU', 'NAV'].forEach((t, i) =>
    key(47 + i * 34, 13, t, t === 'SQWK' ? () => sim.do('ident') : null, { w: 15.6, h: 10, tip: t === 'SQWK' ? 'IDENT 識別' : t }),
  );
  for (let i = 0; i < 3; i++) {
    P.dot(x(20), y(56 + i * 37), 3.4, i ? '#e4e7e4' : GREEN);
    key(278, 56 + i * 37, '–', id ? () => sim.do('swapFreq') : null, { w: 8.6, h: 8, tip: '交換主用與備用頻率' });
  }
  key(15, 160, 'MSG\nCLR', null, { w: 9.6, h: 9 });
  key(278, 160, 'RST', null, { w: 9, h: 8 });
  const c = on(P, x(150), y(107));
  pit.screen(
    c.x,
    c.y,
    c.z + 0.0,
    P.tilt,
    0.092,
    0.052,
    320,
    (g: CanvasRenderingContext2D, m, w: number, h: number) => {
      const k = w / 320;
      g.save();
      g.scale(k, k);
      g.fillStyle = '#05080b';
      g.fillRect(0, 0, 320, 182);
      [
        ['VHF1', m.atc?.freq ?? '118.100', m.atc?.standby ?? '121.500'],
        ['VHF2', '121.500', '118.700'],
        ['VHF3', 'DATA', '131.725'],
      ].forEach(([a, b, q], i) => {
        g.fillStyle = i ? '#0d151b' : '#12303f';
        g.fillRect(4, 5 + i * 43, 312, 39);
        g.fillStyle = '#45ee7b';
        g.font = '700 25px "B612 Mono", monospace';
        g.textAlign = 'left';
        g.fillText(b, 10, 33 + i * 43);
        g.fillStyle = '#58d6ff';
        g.textAlign = 'right';
        g.fillText(q, 312, 33 + i * 43);
        g.fillStyle = '#dfe5e8';
        g.font = '600 14px "B612 Mono", monospace';
        g.textAlign = 'center';
        g.fillText(a, 162, 30 + i * 43);
      });
      g.fillStyle = '#dfe5e8';
      g.font = '600 17px "B612 Mono", monospace';
      g.textAlign = 'left';
      g.fillText(`SQWK ${m.squawk ?? '2000'}`, 10, 160);
      g.fillStyle = '#45ee7b';
      g.textAlign = 'right';
      g.fillText(m.sys.tcas ? 'TA/RA' : 'STBY', 312, 160);
      g.restore();
    },
    { rate: 14, flat: true },
  );
  for (const [j, l] of [
    [0, ['VHF1', 'HF1', 'TEL1']],
    [1, ['VHF2', 'HF2', 'TEL2']],
  ])
    (l as any).forEach((t: number, i: number) => {
      key(39 + i * 35, 195 + (j as any) * 73, 'CALL', null, { w: 13.4, h: 9.4, c: '#d8d4ca' });
      small(P, x(33 + i * 36), y(229 + (j as any) * 73), t);
    });
  key(35, 341, 'CALL', null, { w: 13.4, h: 9.4, c: '#d8d4ca' });
  small(P, x(32), y(375), 'VHF3');
  [...'123456789.0']
    .concat('CLR')
    .forEach((t, i) => P.key(x(142 + (i % 3) * 30), y(195 + ((i / 3) | 0) * 25), '', () => ['', '', t, WHITE], null, { w: 9.6, h: 9.6 }));
  P.knob(x(244), y(207), 7, 'BRT', { at: () => 0.6 });
  key(231, 245, '↑', id ? () => sim.do('tune', 1) : null, { w: 8, h: 9, tip: '備用頻率加' });
  key(231, 270, '↓', id ? () => sim.do('tune', -1) : null, { w: 8, h: 9, tip: '備用頻率減' });
  key(268, 260, '', null, { w: 14, h: 11 });
  [
    ['MECH', 143],
    ['ATT', 177],
    ['', 213],
    ['VOICE', 258],
  ].forEach(([t, a]) => key(a, 306, t, null, { w: 14, h: 10 }));
  [
    ['INT', 140],
    ['CAB', 176],
    ['PA', 212],
    ['VOR', 254],
  ].forEach(([t, a]) => small(P, x(a), y(339), t));
  P.toggle(x(69), y(352), '', () => true, null, { on: 'INT', off: 'RAD' });
  key(105, 340, '', null, { w: 13, h: 9 });
  small(P, x(103), y(374), '');
  key(156, 376, 'STBY', null, { w: 16, h: 11 });
  P.knob(x(226), y(376), 7, '', {
    at: () => -0.6,
    legends: [
      ['ADF', -60],
      ['LS', 10],
      ['MKR', 80],
    ],
    ls: 2.2,
  });
}
/** The keyboard and cursor unit on the pedestal. */
function keyboard(pit, P, m, W) {
  const sim = pit.sim,
    s = sim.sys,
    key = (
      x: number | string | number,
      y: number | string | number,
      t: string | string | number,
      act,
      o: { w?: number; h?: number; c?: any } = {},
    ) => P.key(m(x), y, '', () => [t, WHITE], act, { w: 10.4, h: 9.4, face: '#15181a', tip: t, ...o }),
    page = (p: string) => () => (s.mcdu = p);
  key(113, 48, 'ESC', () => sim.do('scratch', null));
  key(110, 78, 'CLR\nINFO', () => (s.quiet = true));
  [
    ['↑', 0, -18],
    ['↓', 0, 18],
    ['←', -17, 0],
    ['→', 17, 0],
  ].forEach(([t, a, b]) =>
    P.key(
      m(158) + a,
      62 + (b as any),
      '',
      () => [t, WHITE],
      () => {
        const M = instrumentsSystems.MCDU;
        s.mcdu = M[(M.indexOf(s.mcdu ?? 'F-PLN') + ((a as any) + (b as any) > 0 ? 1 : M.length - 1)) % M.length];
      },
      { w: 7.6, h: 8, face: '#15181a', tip: '切換飛行管理頁面' },
    ),
  );
  [
    ['DIR', 'F-PLN'],
    ['PERF', 'PERF'],
    ['INIT', 'INIT'],
    ['NAV\nAID', 'RAD'],
    ['MAIL\nBOX', 'PROG'],
  ].forEach(([t, p], i) => key(205 + i * 38, 48, t, page(p), { w: 14.4, h: 10 }));
  [
    ['F-PLN', 'F-PLN'],
    ['DEST', 'F-PLN'],
    ['SEC\nINDEX', 'DATA'],
    ['SURV', 'FUEL'],
    ['ATC\nCOM', 'PROG'],
    ['ND', 'DATA'],
  ].forEach(([t, p], i) => key(205 + i * 38 - (i === 5 ? 6 : 0), 78, t, page(p), { w: i === 5 ? 9 : 14.4, h: 10 }));
  const row = (l: string, x: number, y: number) =>
    [...l].forEach((c, i) =>
      P.key(
        m(247) + (x + i * 30 - 247),
        y,
        '',
        () => [c, WHITE],
        () => sim.do('scratch', c),
        { w: 10.8, h: 10.6, face: '#15181a', tip: c },
      ),
    );
  row('QWERTYUIOP', 95, 108);
  row('ASDFGHJKL', 110, 138);
  row('/ZXCVBNM', 97, 167);
  P.key(
    m(247) + 151,
    108,
    '',
    () => ['←', WHITE],
    () => sim.do('scratch', null),
    { w: 14, h: 10, face: '#15181a', tip: '清除' },
  )
    .key(
      m(247) + 91,
      167,
      '',
      () => ['SP', WHITE],
      () => sim.do('scratch', ' '),
      { w: 12, h: 10, face: '#15181a' },
    )
    .key(
      m(247) + 130,
      167,
      '',
      () => ['ENT', WHITE],
      () => sim.do('lsk', 0),
      { w: 14, h: 10, face: '#15181a', tip: '確認' },
    );
  [...'123456789.0-'].forEach((c, i) =>
    P.key(
      m(360) + ((i % 3) - 1) * 30,
      203 + ((i / 3) | 0) * 28,
      '',
      () => ['', '', c, WHITE],
      () => sim.do('scratch', c),
      { round: false, w: 11, h: 10.4, face: '#15181a', tip: c },
    ),
  );
  for (let i = 0; i < 3; i++) P.key(m(360) + (i - 1) * 30, 340, '', W.blank, null, { w: 9, h: 8 });
  P.rule(m(78), 185, m(312), 185).rule(m(312), 185, m(312), 360);
  [
    ['ESC', 117, 203],
    ['KBD', 147, 203],
    ['◄◄', 117, 230],
    ['►►', 147, 230],
  ].forEach(([t, a, b]) => key(a, b, t, null, { w: 9, h: 8.4 }));
  P.toggle(m(333), 412, 'CCD', () => true, null, { dark: true }).toggle(m(383), 412, 'KBD', () => true, null, { dark: true });
  const B = over(pit, P, m(180), 352);
  round(B.look('#5f7483', 0), 0.112, 0.082, 0.062, 0, -0.04, 0.02, 0.028, 5);
  B.pop();
  const b = over(pit, P, m(208), 276);
  b.look('#0d0f10', 0)
    .lathe(
      [
        [0.001, 0.02],
        [0.006, 0.019],
        [0.007, 0.013],
      ],
      24,
    )
    .look('#23282b', 1)
    .lathe(
      [
        [0.004, 0.013],
        [0.009, 0.0105],
        [0.012, 0.006],
        [0.0128, 0.0005],
      ],
      20,
    );
  b.pop();
  const c = over(pit, P, m(252), 228);
  round(c.look('#0f1112', 0), 0.012, 0.024, 0.012, 0, -0.012, 0.004, 0.005, 2);
  c.pop();
}

/** The centre pedestal of both types. */
function pedestal(pit, X, four: boolean, W, st) {
  const sim = pit.sim,
    s = sim.sys,
    B = pit.body,
    k = 0.5,
    tilt = 86,
    mid = 585,
    P = pit.panel(
      1050 * k,
      870 * k,
      { x: 0, y: -0.795, z: 0.548, t: tilt },
      { bg: st.bg, view: [mid - 525, 15, k], ppm: 2.8, name: '中央台' },
    );
  P.tilt = tilt;
  const mir = (x: number) => 1170 - x;
  P.unit([62, 18, 428, 446], { cams: [230] })
    .unit([mir(428), 18, mir(62), 446], { cams: [230] })
    .unit([64, 450, 362, 846])
    .unit([mir(362), 450, mir(64), 846])
    .unit([366, 475, 804, 630])
    .unit([366, 634, 804, 862])
    .unit([430, 20, 740, 472], { plain: true, z: 0.001 })
    .unit([62, 850, 362, 882], { plain: true })
    .unit([mir(362), 850, mir(62), 882], { plain: true });
  keyboard(pit, P, (x) => x, W);
  keyboard(pit, P, mir, W);
  radio(pit, P, 64, 450, 1, W);
  radio(pit, P, 806, 450, 0, W);
  const xs = four ? [499, 548, 606, 655] : [540, 630],
    q = thrust(pit, P, four ? [498, 548, 606, 656] : [538, 632], 250, { R: 0.13, grip: four ? 0.0235 : 0.045, dia: 0.019 });
  for (const e of [1, -1])
    round(
      B.look(tone(st.main, 1.02), 7),
      0.02,
      0.05,
      0.215,
      q.cx + e * (q.w + 0.011),
      on(P, 585, 250).y - 0.02,
      on(P, 585, 250).z,
      0.01,
      2,
    );
  // Engine masters between guards
  const en = pit.type.pods.length,
    ex = four ? [430, 531, 636, 740] : [505, 665];
  P.text(585, 602, 'ENG', 4.4).text(585, 617, 'MASTER', 4);
  ex.forEach((x, i) =>
    P.toggle(
      x,
      566,
      String(i + 1),
      () => s.master[i],
      () => sim.do('master', i),
      { id: 'master' + i, dark: true, grip: true, ls: 4.4, tip: `發動機 ${i + 1} 燃油開關` },
    ),
  );
  for (let i = 0; i <= en; i++) {
    const x = ex[0] + (ex[1] - ex[0]) * (i - 0.5),
      b = over(pit, P, x, 545);
    round(b.look(tone(st.main, 1.05), 7), 0.006, 0.05, 0.026, 0, -0.025, 0.013, 0.003, 1);
    b.pop();
  }
  {
    const b = over(pit, P, 585, 492);
    round(b.look(tone(st.main, 1.0), 7), 0.19, 0.014, 0.02, 0, -0.007, 0.01, 0.005, 1);
    b.pop();
  }
  // System page keys
  const K = (
      x: number | string | number,
      y: number | string | number,
      t: string | string | number,
      act,
      st0?,
      o?: { face: string } | { tip: string },
    ) => P.key(x, y, '', () => [st0?.() ? '▬' : '', GREEN, t, WHITE], act, { w: 14.4, h: 9.6, ...o }),
    pg = (t: string | number) =>
      I.PAGES.find((p) => p.replace(/\W/g, '') === (t as any).replace(/\W/g, '')) ??
      { 'EL/AC': 'ELEC', 'EL/DC': 'ELEC', PRESS: 'PRESS' }[t];
  K(437, 660, 'T.O\nCONFIG', () => sim.do('toConfig'));
  K(494, 660, 'C/L', () => sim.ui?.open?.('check'));
  K(561, 660, '✓', null);
  K(605, 660, '✓', () => (s.quiet = true));
  K(671, 660, 'ABN\nPROC', null);
  K(723, 660, 'EMER\nCANC', () => (s.quiet = true), null, { face: '#7d1d16' });
  [
    ['ENG', 398, 696],
    ['BLEED', 443, 696],
    ['PRESS', 488, 696],
    ['EL/AC', 531, 696],
    ['▲', 584, 696],
    ['FUEL', 633, 696],
    ['HYD', 679, 696],
    ['C/B', 767, 696],
    ['APU', 398, 727],
    ['COND', 443, 727],
    ['DOOR', 487, 727],
    ['EL/DC', 531, 727],
    ['▼', 584, 727],
    ['WHEEL', 633, 727],
    ['F/CTL', 679, 727],
    ['ALL', 767, 726],
  ].forEach(([t, x, y]) => {
    const p = pg(t);
    K(
      x,
      y,
      t,
      p && I.PAGES.includes(p)
        ? () => {
            if (s.page === p && !s.auto) s.auto = true;
            else {
              s.auto = false;
              s.page = p;
            }
          }
        : () => {
            s.auto = false;
            s.page = I.PAGES[(I.PAGES.indexOf(s.page) + (t === '▲' ? I.PAGES.length - 1 : 1)) % I.PAGES.length];
          },
      p && (() => s.page === p && !s.auto),
      { tip: `系統頁：${t}` },
    );
  });
  K(397, 768, 'CLEAR', () => (s.quiet = true));
  K(464, 768, 'RCL\nLAST', () => (s.quiet = false));
  K(531, 758, 'VIDEO', null);
  K(584, 768, 'STS', () => (s.auto = true));
  K(636, 771, 'MORE', null);
  K(680, 768, 'RCL', () => (s.quiet = false));
  K(768, 768, 'CLEAR', () => (s.quiet = true));
  P.rule(380, 789, 790, 789)
    .rule(616, 795, 616, 855)
    .text(531, 800, 'VIDEO', 4.2)
    .knob(531, 832, 8.6, '', { c: IVORY, at: () => 0 })
    .knob(661, 830, 9, 'EWD DU', { c: IVORY, sweep: [-120, 120], at: () => 0.7 })
    .knob(743, 830, 9, 'SD DU', { c: IVORY, sweep: [-120, 120], at: () => 0.7 });
  // Aft half
  const a = 878,
    Q = pit.panel(
      966 * k,
      770 * k,
      { x: 0, y: -0.823, z: 0.14, t: 88 },
      { bg: st.bg, view: [mid - 483, a, k], ppm: 2.6, name: '中央台後段' },
    ),
    v = (y) => y,
    last = pit.type.flapName.length - 1;
  Q.unit([106, 882, 430, 1094])
    .unit([434, 882, 736, 1094])
    .unit([740, 882, 1064, 1112])
    .unit([106, 1098, 426, 1340])
    .unit([430, 1098, 738, 1340])
    .unit([740, 1116, 1064, 1340])
    .unit([106, 1344, 426, 1642])
    .unit([430, 1344, 1064, 1642]);
  Q.text(258, 984, 'SPEED', 5.6).text(258, 1003, 'BRAKE', 5.6).text(970, 1011, 'FLAPS', 5.6);
  for (const [x, e] of [
    [332, 1],
    [386, -1],
  ]) {
    Q.rule(x, 932, x, 1058);
    [
      ['RET', 932],
      ['½', 995],
      ['FULL', 1058],
    ].forEach(([t, y]) => Q.rule(x, y, x + e * 8, y).text(x - e * 6, y, t, 3, WHITE, e > 0 ? 'right' : 'left'));
  }
  for (const [x, e] of [
    [846, 1],
    [888, -1],
  ]) {
    Q.rule(x, 938, x, 1080);
    pit.type.flapName.forEach((t, i) =>
      Q.rule(x, 938 + (i * 142) / last, x + e * 6, 938 + (i * 142) / last).text(
        x - e * 7,
        938 + (i * 142) / last,
        t,
        3.4,
        WHITE,
        e > 0 ? 'right' : 'left',
      ),
    );
  }
  Q.lamp(359, 901, 42, 7, 'GND SPLRS ARMED', () => sim.f.controls.armed, '#f3f3ec');
  slider(pit, Q, [359, 936], [359, 1056], () => sim.f.controls.spoilers, lid(0.026, 0.03, 0.05), {
    tip: '減速板：點一下預位／解除，滾輪調整角度',
    act: () => sim.do('arm'),
    turn: (d) => sim.do('spoiler', -d * 0.25),
    id: 'spoilers',
    r: 0.05,
  });
  slider(pit, Q, [867, 938], [867, 1080], () => sim.f.controls.flaps / last, lid(0.036, 0.034, 0.05), {
    tip: '襟翼手柄：滾輪或 X／Z 鍵，點一下放下一段',
    act: () => sim.do('flapsDown'),
    turn: (d) => sim.do(d > 0 ? 'flapsUp' : 'flapsDown'),
    id: 'flaps',
    r: 0.05,
  });
  Q.text(584, 892, 'TCAS', 4.6).rule(518, 890, 518, 1084).rule(650, 890, 650, 1084);
  for (const x of [482, 683]) {
    Q.knob(x, 922, 7.6, 'WXR ELEVN', { c: IVORY, at: () => 0, ls: 2.4 })
      .knob(x, 982, 7.6, 'GAIN', { c: IVORY, at: () => 0.3, ls: 2.4 })
      .knob(x, 1047, 7.6, 'VD AZIM', { c: IVORY, at: () => 0, ls: 2.4 });
  }
  Q.key(544, 914, '', () => ['ABV', WHITE], null, { w: 14, h: 9 })
    .key(544, 944, '', () => ['BLW', WHITE], null, { w: 14, h: 9 })
    .key(
      623,
      924,
      'TA ONLY',
      () => (s.tcas ? ['', '', ''] : ['', '', 'ON', CYAN]),
      () => (s.tcas = !s.tcas),
      { w: 15, h: 10, tip: 'TCAS 模式' },
    )
    .key(584, 990, 'G/S MODE', () => ['OFF', WHITE], null, { w: 14, h: 9 });
  [
    ['WXR\nTAWS', 1030],
    ['XPDR\nTCAS', 1068],
  ].forEach(([t, y], i) =>
    Q.text(584, y, t, 2.8)
      .key(543, y, '', () => [i || s.wxr ? '▬' : '', GREEN, 'SYS1', WHITE], i ? null : () => (s.wxr = !s.wxr), {
        w: 14,
        h: 10,
        tip: i ? 'XPDR' : '氣象雷達',
      })
      .key(624, y, '', () => ['', '', 'SYS2', WHITE], null, { w: 14, h: 10 }),
  );
  Q.knob(174, 1152, 10, 'INTEG LT', { c: IVORY, sweep: [-130, 130], ...W.integ })
    .knob(272, 1152, 10, 'MAIN PNL FLOOD LT', { c: IVORY, sweep: [-130, 130], ...W.flood })
    .knob(370, 1186, 9.4, 'PEDESTAL FLOOD LT', { c: IVORY, sweep: [-130, 130], at: () => 0.4, ls: 2.4 })
    .knob(368, 1274, 9.4, 'AMBIENT LT', { c: IVORY, sweep: [-130, 130], at: () => 0.2, ls: 2.4 })
    .rule(120, 1194, 332, 1194)
    .rule(332, 1194, 330, 1330)
    .text(244, 1206, 'PARK BRK', 4.6)
    .text(201, 1220, 'OFF', 3)
    .text(271, 1292, 'ON', 3)
    .arc(204, 1288, 28, 0, 88)
    .key(296, 1262, 'ACCUS REINFLATE', W.blank, null, { round: true, w: 13, h: 13, ls: 2.2 });
  {
    const b = on(Q, 196, 1290, 0.004),
      H = new Shape();
    H.look('#2b2f31', 1).tube([0, 0, 0], [0, 0, 0.026], 0.008, 0.008, 14);
    round(H.look('#141618', 0), 0.015, 0.06, 0.016, -0.008, -0.03, 0.03, 0.004, 2);
    round(H, 0.036, 0.012, 0.012, 0.012, -0.006, 0.026, 0.004, 1);
    H.look('#e9ebe7', 0).box(0.0035, 0.046, 0.0004, -0.008, -0.023, 0.0385);
    const N = new THREE.Matrix4().extractRotation(Q.m);
    pit.lever(
      H,
      [b.x, b.y + 0.03, b.z],
      (m, c) => {
        m.copy(N)
          .multiply(new THREE.Matrix4().makeRotationZ(c.park ? 0 : 1.45))
          .setPosition(b);
      },
      { tip: '停機煞車', act: () => sim.do('park'), id: 'park', r: 0.036 },
    );
  }
  Q.text(584, 1110, 'PITCH TRIM', 4.6)
    .text(656, 1128, 'NOSE DN', 2.8)
    .text(656, 1186, 'NOSE UP', 2.8)
    .rule(440, 1202, 728, 1202)
    .text(584, 1214, 'RUDDER TRIM', 4.4)
    .lcd(492, 1272, 30, 13, () => `${sim.f.controls.yaw > 0 ? 'R' : 'L'} ${Math.abs(sim.f.controls.yaw * 5).toFixed(1)}`, { c: '#ff9a62' })
    .knob(588, 1276, 13, '', {
      c: IVORY,
      bar: 2,
      at: () => sim.f.controls.yaw * 1.2,
      legends: [
        ['NOSE L', -40],
        ['NOSE R', 40],
      ],
    })
    .key(672, 1272, 'RESET', W.blank, null, { round: true, w: 14, h: 14 });
  {
    const c = on(Q, 589, 1156),
      R = new Shape();
    R.look('#17191b', 0).tube([-0.013, 0, 0], [0.013, 0, 0], 0.02, 0.02, 30);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.2832;
      R.look('#30363a', 0).box(0.025, 0.0016, 0.0016, 0, Math.cos(a) * 0.0205 - 0.0008, Math.sin(a) * 0.0205);
    }
    pit.lever(
      R,
      [c.x, c.y + 0.02, c.z],
      (m, q2) => m.makeRotationX((q2.trim + (sim.f.trimAlpha ?? 0) * 3) * 10).setPosition(c.x, c.y - 0.007, c.z),
      { tip: '俯仰配平：滾輪或 [ ] 鍵', turn: (d) => sim.do('trim', d * 0.02), r: 0.035, id: 'trim' },
    );
  }
  Q.key(894, 1192, 'ACMS\nTRIGGER', W.blank, null, { round: true, w: 14, h: 14 })
    .key(979, 1192, 'DFDR\nEVENT', W.blank, null, { round: true, w: 14, h: 14 })
    .rule(854, 1223, 1042, 1223)
    .text(940, 1241, 'CKPT DOOR', 4.2)
    .key(906, 1286, '', () => ['OPEN', '#7b736c'], null, { w: 18, h: 19 })
    .toggle(968, 1288, '', () => true, null, { grip: true, dark: true, on: 'UNLOCK', off: 'LOCK' });
  for (let i = 0; i < 6; i++)
    Q.key(568 + i * 55 + (i > 2 ? 32 : 0), 1382, '', () => ['', '', ['', '', 'ABORT', 'SLEW', 'TEST', 'PRNTR'][i], '#b9b4aa'], null, {
      w: 19,
      h: 19,
    });
  {
    const b = over(pit, Q, 722, 1520);
    round(b.look(tone(st.bg, 1.03), 7), 0.25, 0.105, 0.006, 0, -0.052, 0.003, 0.004, 1);
    b.look('#131517', 0).tube([0, -0.03, 0.006], [0, -0.03, 0.008], 0.015, 0.015, 24);
    round(b.look('#1c2023', 0), 0.23, 0.007, 0.01, 0, 0.046, 0.007, 0.002, 1);
    b.pop();
  }
  const ap = on(Q, 585, 1652);
  for (const e of [1, -1]) B.look('#33393d', 4).tube([e * 0.034, ap.y - 0.012, ap.z], [e * 0.235, ap.y - 0.012, ap.z], 0.02, 0.02, 24);
  body(pit, P, 0.262, st.low);
  body(pit, Q, 0.242, st.low);
}

/** Overhead in two halves; four or two engines. */
function overhead(pit, n, W, st) {
  const { sim, s, L, off, lit, blank, flip } = W,
    four = n === 4,
    P = pit.panel(
      842 * 0.76,
      936 * 0.72,
      { x: 0, y: 0.432, z: 0.182, t: -78 },
      { bg: st.bg, view: [94, 688, 0.76], ppm: 2.7, name: '頂板' },
    ),
    sc = 0.72 / 0.76;
  housing(pit, P);
  P.Y = (y) => (y - 688) * 0.72;
  const key = (x: number | string | number, y: number, l: string | string | number, st0, act, a = {}) =>
      P.key(x, y, l, st0, act, { w: 18, h: 17, ls: 2.7, dim: 'OFF', ...a }),
    rnd = (
      x: number | string | number,
      y: number | string | number,
      l: string | string | number,
      act,
      a?: { ls: number } | { tip: string },
    ) => P.key(x, y, l, blank, act, { round: true, w: 16, h: 16, ls: 2.6, ...a }),
    sel = (
      x: number | string | number,
      y: number,
      l: string,
      leg,
      a?: { bar: number; sweep: number[] } | { bar: number; sweep: number[]; r: number; ls: number },
    ) => P.knob(x, y, 10.5, l, { c: '#dfe1dc', bar: 2, at: () => 0, legends: leg, ls: 2.5, gap: -1, ...a }),
    sw = (x: number, y: number, l: string, g, act, b) => P.toggle(x, y, l, g, act, { dark: true, ls: 2.6, ...b });
  const O = (id: string, i: number) => ({ id: i ? undefined : id });
  P.unit([95, 690, 297, 745])
    .unit([95, 747, 297, 1008], { cams: [800, 975] })
    .unit(
      [
        [95, 1012],
        [297, 1012],
        [297, 1618],
        [95, 1520],
      ],
      { cams: [1040, 1240, 1400] },
    )
    .unit([299, 690, 731, 820])
    .unit([299, 823, 731, 1115], { cams: [850, 1000, 1090] })
    .unit([299, 1118, 731, 1418], { cams: [1150, 1400] })
    .unit([299, 1421, 731, 1620])
    .unit([733, 748, 934, 1005])
    .unit(
      [
        [733, 1008],
        [934, 1008],
        [934, 1520],
        [733, 1618],
      ],
      { cams: [1040, 1240, 1400] },
    )
    .unit([733, 690, 934, 745]);
  P.text(176, 703, 'ELT', 3)
    .toggle(243, 720, '', () => true, null, { on: 'ON', off: 'TEST', dark: true })
    .text(204, 720, 'ARMED', 2.5);
  P.text(196, 758, 'APU', 5).key(196, 792, '', blank, () => (s.apuMaster = false), {
    w: 52,
    h: 28,
    cover: undefined,
    face: '#5d1712',
    tip: 'APU 滅火手柄',
  });
  frame(pit, P, 196, 792, 0.056, 0.034);
  key(264, 801, 'AGENT', blank, null, { dim: 'DISCH' });
  P.text(196, 834, 'ADIRS', 3.4);
  [
    [139, 847, 0],
    [196, 864, 1],
    [253, 847, 2],
  ].forEach(([x, y, i]) => {
    key(
      x,
      y,
      `IR ${[1, 3, 2][i]}`,
      off(() => s.irsOn),
      flip(s, 'irsOn'),
    );
    sel(
      x,
      y + 48,
      '',
      [
        ['OFF', -60],
        ['NAV', 0],
        ['ATT', 60],
      ],
      { ...W.irs, r: 9, id: i ? undefined : 'irs' },
    );
    key(
      x,
      y + 97 + (i === 1 ? 0 : -4),
      `ADR ${[1, 3, 2][i]}`,
      () => (s.irs < 1 && s.irsOn ? ['ALIGN', WHITE, '', ''] : ['', '', '']),
      null,
    );
  });
  key(
    250,
    989,
    'PROBE & WINDOW\nHEAT',
    lit(() => s.probe),
    flip(s, 'probe'),
    { id: 'pitot', dim: 'ON', ls: 2.3, tip: '探頭與風擋加溫' },
  );
  // Left column
  P.text(196, 1021, 'F/CTL', 3.4);
  [
    ['PRIM 1', 130],
    ['SEC 1', 166],
    ['PRIM 3', 212],
    ['SEC 3', 250],
  ].forEach(([t, x]) =>
    key(
      x,
      1052,
      t,
      off(() => true),
      null,
    ),
  );
  P.rule(108, 1073, 285, 1073).text(196, 1080, 'FUEL', 3.2);
  key(167, 1112, 'EMER OUTR\nTK XFR', blank, null, { dim: 'ON' });
  key(214, 1112, 'JETTISON\nARM', blank, null, { cover: 'red' });
  key(250, 1112, 'ACTIVE', blank, null, { cover: 'red' });
  P.rule(108, 1132, 285, 1132).text(131, 1140, 'RCDR', 3).text(204, 1140, 'EVAC', 3);
  key(
    130,
    1170,
    'GND CTL',
    lit(() => sim.f.onGround && s.dc),
    null,
    { dim: 'ON', ls: 2.3 },
  );
  key(167, 1167, 'COMMAND', blank, () => (sim.sound.alarm('Evacuate, evacuate', 3), sim.note('已發出撤離指令')), { cover: 'red', ls: 2.3 });
  rnd(202, 1168, 'HORN OFF', null, { ls: 2.3 });
  sw(240, 1168, '', () => true, null, { on: 'CAPT & PURS', off: 'CAPT' });
  P.rule(108, 1190, 285, 1190).text(230, 1197, 'EMER ELEC PWR', 3);
  key(216, 1236, 'EMER GEN', blank, null, { dim: '' });
  key(248, 1232, 'RAT MAN ON', blank, () => sim.note?.('已放出衝壓渦輪'), { cover: 'red', ls: 2.2 });
  P.rule(108, 1254, 285, 1254).text(168, 1261, 'ENTERTAINMENT', 3);
  key(
    127,
    1287,
    'CWS',
    off(() => true),
    null,
  );
  key(
    206,
    1285,
    'IFEC',
    off(() => true),
    null,
  );
  key(
    245,
    1284,
    'NSS MASTER',
    off(() => true),
    null,
    { ls: 2.2 },
  );
  P.rule(108, 1303, 285, 1303).text(212, 1309, 'OXYGEN', 3);
  key(
    127,
    1350,
    'CREW\nSUPPLY',
    off(() => true),
    null,
  );
  key(171, 1345, 'MASK MAN ON', blank, null, { cover: 'red', ls: 2.3 });
  key(208, 1346, 'PAX', blank, null, { dim: '' });
  P.rule(108, 1366, 285, 1366).text(206, 1372, 'CALLS', 3);
  [
    ['FWD', 136, 1400],
    ['MAIN', 166, 1400],
    ['ALL', 210, 1398],
    ['MECH', 157, 1454],
    ['UPPER', 190, 1452],
    ['PURS', 250, 1450],
  ].forEach(([t, x, y]) => rnd(x, y, t, W.chime, { tip: '呼叫客艙' }));
  key(248, 1398, 'EMER', blank, W.chime, { cover: 'red' });
  P.rule(108, 1470, 285, 1470);
  sel(
    192,
    1512,
    'WIPER',
    [
      ['OFF', 0],
      ['SLOW', 45],
      ['FAST', 90],
    ],
    { ...W.wiper, at: () => [0, 0.78, 1.57][s.wipers] },
  );
  // Fire handles
  const ex = four ? [367, 455, 573, 661] : [411, 617];
  ex.forEach((x, i) => {
    P.text(x, 700, `ENG ${i + 1}`, 5).key(x, 734, '', W.fire(i), W.pull(i), {
      w: 56,
      h: 32,
      face: '#5d1712',
      tip: `發動機 ${i + 1} 滅火手柄`,
    });
    frame(pit, P, x, 734, 0.06, 0.036);
    for (const e of [0, 1]) key(x - 20 + e * 40, 793, `AGENT ${e + 1}`, W.agent(i), W.shoot(i), { dim: 'DISCH', ls: 2.4 });
  });
  rnd(514, 789, 'TEST', () => sim.do('chime'));
  for (const x of [312, 716])
    P.tall(x, 755, 'FIRE', 5)
      .tall(x, 870, 'HYD', 5)
      .tall(x === 312 ? 309 : 721, 1000, 'FUEL', 5)
      .tall(x === 312 ? 311 : 717, 1195, 'ELEC', 5)
      .tall(x === 312 ? 311 : 717, 1345, 'AIR', 5);
  // Hydraulics: every engine drives two pumps
  ex.forEach((x, i) => {
    const h = W.hyd(i < n / 2 ? 0 : 2);
    P.flow(
      [
        [x - 1, 848],
        [x - 1, 832],
      ],
      [[x - 1, 834, 0]],
      i < n / 2 ? '#45ee7b' : '#e6d65a',
    ).text(x - 1, 846, `ENG ${i + 1}`, 2.5);
    key(x - 31, 868, 'A', off(h[0]), h[1]);
    key(x + 29, 868, 'B', off(h[0]), h[1]);
    key(x - 1, 877, 'A  B', blank, null, { cover: 'red' });
  });
  P.tag(four ? 414 : 411, 832, 'GREEN', 3)
    .tag(617, 832, 'YELLOW', 3)
    .rule(515, 832, 515, 885);
  // Fuel: feed tanks and transfer pumps
  ex.forEach((x, i) => {
    const e = i < n / 2 ? 0 : 1;
    key(x + 21, 934 - (four && (i === 1 || i === 2) ? 11 : 0), `CROSSFEED ${i + 1}`, blank, null, { dim: 'OPEN', ls: 2.3 });
    P.dot(x - 6, 917, 5, '#eef0ee')
      .text(x - 6, 917, String(i + 1), 6, '#1d2326')
      .flow(
        [
          [x - 6, 948],
          [x - 6, 926],
        ],
        [[x - 6, 928, 0]],
      )
      .text(x - 4, 952, `FEED TK ${i + 1}`, 2.5);
    key(x - 21, 982, 'MAIN', off(W.pump(e)), W.pumps, { id: i ? undefined : 'pumps', tip: '燃油泵' });
    key(x + 14, 982, 'STBY', off(W.pump(e)), W.pumps, { tip: '燃油泵' });
  });
  P.flow(
    [
      [ex[0], 941],
      [ex[n - 1], 941],
    ],
    [],
  );
  (four
    ? [
        ['L OUTR', 333],
        ['FWD', 370],
        ['AFT', 399],
        ['FWD', 435],
        ['AFT', 465],
        ['FWD', 565],
        ['AFT', 594],
        ['FWD', 630],
        ['AFT', 659],
        ['R OUTR', 696],
      ]
    : [
        ['L TK 1', 350],
        ['L TK 2', 390],
        ['CTR L', 480],
        ['CTR R', 548],
        ['R TK 1', 640],
        ['R TK 2', 680],
      ]
  ).forEach(([t, x], i) => key(x, 1031, t, off(W.pump((x as any) < 515 ? 0 : 1)), W.pumps, { tip: '燃油泵' }));
  [
    ['OUTR TK XFR', 337],
    ['MID TK XFR', 392],
    ['INR TK XFR', 447],
    ['L TRIM TK', 494],
    ['R TRIM TK', 534],
    ['TRIM TK XFR', 582],
  ].forEach(([t, x]) => key(x, 1083, t, blank, null, { dim: 'MAN', ls: 2.2 }));
  sw(626, 1080, 'FEED', () => true, null, { on: 'ISOL', off: 'OPEN', grip: true });
  P.rule(316, 1056, 700, 1056);
  // Electrics
  key(
    338,
    1160,
    'BAT 1',
    off(() => s.bat),
    flip(s, 'bat'),
    { id: 'bat', tip: '電瓶 1' },
  );
  key(
    372,
    1160,
    'ESS BAT',
    off(() => s.bat),
    flip(s, 'bat'),
  );
  key(
    408,
    1160,
    'BAT 2',
    off(() => s.bat),
    flip(s, 'bat'),
  );
  key(
    442,
    1160,
    'APU BAT',
    off(() => s.bat),
    flip(s, 'bat'),
  );
  P.lcd(478, 1160, 25, 10, W.volts, { c: '#ff9a62', size: 8 });
  key(
    516,
    1160,
    'ELMU',
    off(() => true),
    null,
  );
  key(549, 1168, 'AC ESS FEED', blank, null, { cover: 'red', ls: 2.2 });
  key(
    586,
    1160,
    'PAX SYS',
    off(() => true),
    null,
  );
  key(
    620,
    1160,
    'GALLEY',
    off(() => true),
    null,
  );
  key(
    664,
    1160,
    'COMML 1',
    off(() => true),
    null,
    { ls: 2.3 },
  );
  key(
    692,
    1160,
    '2',
    off(() => true),
    null,
  );
  const gen = (i: number) => () => (s.gen[i] ? [sim.f.engines[i].run ? '' : 'FAULT', AMBER, '', ''] : ['', '', 'OFF', WHITE]);
  P.tag(477, 1181, 'AC ESS BUS').flow(
    [
      [ex[0], 1196],
      [ex[n - 1], 1196],
    ],
    [],
  );
  ex.forEach((x, i) => {
    P.tag(x, 1196, `AC BUS ${i + 1}`).flow(
      [
        [x, 1252],
        [x, 1204],
      ],
      [[x, 1206, 0]],
    );
    if (i < 2 || four) key(x - 27, 1224, `EXT ${i + 1}`, W.ext, W.extAct, { ...O('ext', i), dim: 'ON', tip: '地面電源' });
    key(x - 16, 1265, 'DRIVE', blank, null, { cover: 'red', ls: 2.3 });
    key(x + 15, 1265, `GEN ${i + 1}`, gen(i), W.at(s.gen, i)[1], O('gen', i));
  });
  key(
    515,
    1215,
    'BUS TIE',
    off(() => true),
    null,
  );
  for (const [x, t] of [
    [496, 'A'],
    [535, 'B'],
  ])
    key(
      x,
      1258,
      `APU GEN ${t}`,
      off(() => s.apuGen),
      flip(s, 'apuGen'),
      { ls: 2.3 },
    );
  // Air
  sel(346, 1330, 'AIR FLOW', [
    ['LO', -60],
    ['NORM', 0],
    ['HI', 60],
  ]);
  key(
    394,
    1311,
    'HOT AIR 1',
    off(() => true),
    null,
    { ls: 2.4 },
  );
  sel(437, 1320, 'CKPT', [], { bar: 0, sweep: [-120, 120] });
  key(544, 1313, 'RAM AIR', blank, null, { cover: 'black' });
  sel(602, 1320, 'CABIN', [], { bar: 0, sweep: [-120, 120] });
  key(
    648,
    1310,
    'HOT AIR 2',
    off(() => true),
    null,
    { ls: 2.4 },
  );
  key(692, 1316, 'EXTRACT', blank, null, { cover: 'black', ls: 2.4 });
  key(
    394,
    1348,
    'PACK 1',
    off(() => s.packs[0]),
    W.at(s.packs, 0)[1],
    { id: 'packs' },
  );
  key(
    648,
    1348,
    'PACK 2',
    off(() => s.packs[1]),
    W.at(s.packs, 1)[1],
  );
  P.flow(
    [
      [364, 1382],
      [364, 1348],
      [378, 1348],
    ],
    [[376, 1348, 90]],
  )
    .flow(
      [
        [666, 1348],
        [680, 1348],
        [680, 1382],
      ],
      [[668, 1348, -90]],
    )
    .flow(
      [
        [424, 1366],
        [620, 1366],
      ],
      [],
    );
  ex.forEach((x, i) =>
    key(
      x,
      1396,
      `ENG ${i + 1} BLEED`,
      off(() => s.bleed[i < n / 2 ? 0 : 1]),
      W.at(s.bleed, i < n / 2 ? 0 : 1)[1],
      { ls: 2.4 },
    ),
  );
  key(
    496,
    1395,
    'APU BLEED',
    lit(() => s.apuBleed),
    flip(s, 'apuBleed'),
    { id: 'apuBleed', dim: 'ON', ls: 2.4 },
  );
  sel(554, 1392, 'XBLEED', [
    ['CLOSE', -55],
    ['AUTO', 0],
    ['OPEN', 55],
  ]);
  // Anti-ice, starting, pressurisation, lights
  P.text(410, 1428, 'ANTI ICE', 3.4).text(515, 1428, 'ENG START', 3.4).text(638, 1428, 'CABIN PRESS', 3.4);
  key(
    334,
    1480,
    'WING',
    lit(() => s.wingIce),
    flip(s, 'wingIce'),
    { dim: 'ON' },
  );
  for (let i = 0; i < n; i++)
    key(
      369 + i * 29.5,
      1477,
      `ENG ${i + 1}`,
      lit(() => s.engIce[i]),
      () => (s.engIce[i] = !s.engIce[i]),
      { ...O('engIce', i), dim: 'ON', ls: 2.4 },
    );
  P.knob(514, 1470, 13, '', {
    c: '#dfe1dc',
    bar: 2,
    push: () => sim.do('mode'),
    turn: () => sim.do('mode'),
    at: () => (s.mode ? 0.9 : 0),
    id: 'mode',
    legends: [
      ['CRANK', -58],
      ['NORM', 0],
      ['IGN\nSTART', 58],
    ],
    ls: 2.4,
    tip: '發動機啟動模式',
  });
  sel(576, 1474, 'ALT TRGT', [], { bar: 0, sweep: [-120, 120] });
  key(612, 1468, 'MODE', blank, null, { dim: 'MAN' });
  key(662, 1468, 'V/S MODE', blank, null, { dim: 'MAN', ls: 2.3 });
  sel(702, 1474, 'V/S', [], { bar: 0, sweep: [-120, 120] });
  P.rule(312, 1501, 498, 1501)
    .rule(532, 1501, 720, 1501)
    .text(402, 1508, 'EXT LT', 3.2)
    .text(514, 1508, 'APU', 3.2)
    .text(592, 1508, 'INT LT', 3.2)
    .rule(498, 1501, 498, 1606)
    .rule(532, 1501, 532, 1606);
  const light = (x: number, y: number, t: string, q: string, id: string, a?: { ls: number } | { on: string; off: string }) =>
    sw(x, y, t, () => L[q], flip(L, q), { id, tip: t, grip: true, ...a });
  light(335, 1532, 'STROBE', 'strobe', 'strobe');
  light(379, 1532, 'BEACON', 'beacon', 'beacon');
  light(422, 1532, 'NAV', 'nav', 'nav');
  light(466, 1532, 'LOGO', 'logo', 'logo');
  light(335, 1586, 'WING', 'wing', 'wing');
  light(379, 1586, 'RWY TURN OFF', 'taxi', undefined, { ls: 2.2 });
  light(422, 1586, 'LAND', 'landing', 'landing');
  light(466, 1586, 'NOSE', 'taxi', 'taxi', { on: 'T.O', off: 'OFF' });
  key(
    515,
    1530,
    'MASTER SW',
    lit(() => s.apuMaster),
    flip(s, 'apuMaster'),
    { id: 'apuMaster', dim: 'ON', tip: 'APU MASTER', ls: 2.4 },
  );
  key(515, 1584, 'START', W.apuStart, W.apuGo, { id: 'apuStart', dim: 'ON', tip: 'APU START' });
  sw(554, 1532, 'STBY COMPASS', () => true, null, { ls: 2.2 });
  sw(598, 1532, 'DOME', () => L.dome, W.dome, { on: 'BRT', grip: true, tip: '艙頂燈' });
  sw(640, 1532, 'ANN LT', () => true, null, { on: 'TEST', off: 'DIM' });
  key(690, 1524, 'DITCHING', blank, null, { cover: 'red' });
  P.rule(540, 1554, 716, 1554).text(628, 1557, 'SIGNS', 3);
  sw(562, 1588, 'SEAT BELTS', () => s.belts, W.belts, { id: 'belts', ls: 2.3, tip: '安全帶指示燈' });
  sw(608, 1588, 'NO MOBILE', () => s.smoke, flip(s, 'smoke'), { ls: 2.3 });
  key(656, 1584, 'EMER EXIT LT', blank, null, { ls: 2.2 });
  sw(694, 1588, '', () => true, null, { on: 'ON', off: 'OFF' });
  // Right column with the third radio unit
  P.text(832, 700, 'CVR', 3)
    .key(767, 720, 'TEST', blank, null, { round: true, w: 10, h: 10 })
    .key(899, 720, 'ERASE', blank, null, { round: true, w: 10, h: 10 });
  {
    const b = over(pit, P, 832, 722);
    b.look('#8d9498', 1)
      .tube([0, 0, 0.002], [0, 0, 0.008], 0.012, 0.011, 24)
      .look('#111416', 0)
      .tube([0, 0, 0.008], [0, 0, 0.0085], 0.009, 0.009, 20);
    b.pop();
    const c = on(P, 834, 812);
    pit.screen(
      c.x,
      c.y,
      c.z - 0.0,
      -78,
      0.098,
      0.055,
      288,
      (g, m, w, h) => {
        g.fillStyle = '#05080b';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#45ee7b';
        g.font = `700 ${w / 13}px "B612 Mono", monospace`;
        ['VHF1', 'VHF2', 'VHF3'].forEach((t, i) =>
          g.fillText(`${t}  ${i ? '121.500' : (m.atc?.freq ?? '118.100')}`, 12, h * (0.27 + i * 0.28)),
        );
      },
      { rate: 30, flat: true },
    );
  }
  ['VHF', 'HF', 'TEL', 'SQWK', 'MENU', 'NAV'].forEach((t, i) => P.key(763 + i * 28.6, 757, '', () => [t, WHITE], null, { w: 16, h: 9 }));
  for (let j = 0; j < 3; j++) {
    P.dot(748, 785 + j * 24, 3).key(921, 785 + j * 24, '', () => ['–', WHITE], null, { w: 9, h: 7 });
    for (let i = 0; i < 3; i++) {
      P.key(764 + i * 22, 874 + j * 46, '', () => ['', '', 'CALL', '#d8d4ca'], null, { w: 13, h: 9 });
      small(P, 764 + i * 22, 896 + j * 46, '', '#3a3f42');
    }
  }
  [...'123456789.0']
    .concat('CLR')
    .forEach((t, i) => P.key(832 + (i % 3) * 20, 873 + ((i / 3) | 0) * 17, '', () => ['', '', t, WHITE], null, { w: 10, h: 9 }));
  P.knob(904, 884, 6, 'BRT', { at: () => 0.5 }).knob(894, 988, 6, '', { at: () => 0.5 });
  [
    ['MECH', 834],
    ['ATT', 858],
    ['VOICE', 906],
  ].forEach(([t, x]) => P.key(x, 944, '', () => ['', '', t, WHITE], null, { w: 15, h: 9 }));
  P.text(830, 1016, 'F/CTL', 3.4);
  key(
    800,
    1047,
    'PRIM 2',
    off(() => true),
    null,
  );
  key(
    838,
    1047,
    'SEC 2',
    off(() => true),
    null,
  );
  P.rule(746, 1068, 926, 1068).text(834, 1075, 'CARGO AIR COND', 3.2).rule(848, 1082, 848, 1236);
  for (const [x, t] of [
    [787, 'FWD'],
    [889, 'BULK'],
  ]) {
    P.tag(x, 1086, t);
    key(
      x,
      1117,
      'ISOL VALVES',
      off(() => true),
      null,
      { ls: 2.3 },
    );
    sel(x, 1168, 'TEMP REGUL', [], { bar: 0, sweep: [-120, 120], r: 9, ls: 2.3 });
  }
  key(
    889,
    1222,
    'HEATER',
    off(() => true),
    null,
  );
  P.rule(746, 1240, 926, 1240).text(834, 1248, 'CARGO SMOKE', 3.2);
  key(783, 1278, 'AGENT FWD', blank, null, { cover: 'red', ls: 2.3 });
  key(828, 1277, '', blank, null, { dim: 'BTL' });
  key(901, 1280, 'AGENT AFT', blank, null, { cover: 'red', ls: 2.3 });
  rnd(896, 1326, 'TEST', null);
  P.rule(746, 1343, 926, 1343).text(834, 1350, 'VENT', 3.2);
  [
    ['AVNCS', 784],
    ['EXTRACT', 820],
    ['CAB FANS', 864],
    ['COOLG', 902],
  ].forEach(([t, x]) =>
    key(
      x,
      1376,
      t,
      off(() => true),
      null,
      { ls: 2.3 },
    ),
  );
  P.rule(746, 1396, 926, 1396).text(834, 1402, 'ENG MAN START', 3);
  for (let i = 0; i < n; i++) key(764 + i * 31, 1440 - (i % 3 ? 10 : 0), String(i + 1), blank, null, { cover: 'black' });
  key(900, 1430, 'ALTN MODE', blank, null, { dim: 'ON', ls: 2.3 });
  P.rule(746, 1470, 926, 1470);
  sel(
    832,
    1512,
    'WIPER',
    [
      ['OFF', 0],
      ['SLOW', 45],
      ['FAST', 90],
    ],
    { ...W.wiper, id: undefined, at: () => [0, 0.78, 1.57][s.wipers] },
  );
  // Aft half: reset switches, maintenance, loudspeaker
  const A = pit.panel(
    842 * 0.76,
    655 * 0.74,
    { x: 0, y: 0.505, z: -0.4, t: -88 },
    { bg: st.bg, view: [94, 33, 0.76], ppm: 2.2, name: '頂板後段' },
  );
  A.Y = (y) => (y - 33) * 0.74;
  housing(pit, A);
  A.unit([95, 34, 297, 222])
    .unit([95, 225, 297, 292])
    .unit([95, 295, 297, 438])
    .unit([95, 441, 297, 686], { cams: [470, 660] })
    .unit([299, 48, 731, 326], { cams: [70, 300] })
    .unit([299, 329, 731, 512], { cams: [345, 495] })
    .unit([299, 515, 731, 686])
    .unit([733, 34, 934, 217])
    .unit([733, 220, 934, 320])
    .unit([733, 323, 934, 655], { cams: [345, 540, 640] });
  {
    const lamp = (x: number, y: number, r: number) => {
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
        .look('#d9d4c4', 1)
        .tube([0, 0, 0.002], [0, 0, 0.006], r * 0.5, r * 0.45, 18);
      b.pop();
    };
    lamp(196, 135, 0.028);
    lamp(832, 152, 0.026);
    const b = over(pit, A, 357, 554);
    b.look('#c9ccc6', 0).lathe(
      [
        [0.002, 0.019],
        [0.006, 0.018],
        [0.0065, 0.001],
      ],
      28,
    );
    b.pop();
    const c = over(pit, A, 514, 604);
    c.look('#2a3035', 0)
      .lathe(
        [
          [0.002, 0.034],
          [0.014, 0.032],
          [0.015, 0.027],
          [0.004, 0.02],
        ],
        30,
      )
      .look('#5e1712', 1)
      .tube([0, 0, 0.004], [0, 0, 0.009], 0.02, 0.016, 20);
    c.pop();
  }
  A.key(417, 554, '', blank, null, { w: 17, h: 16, ring: true });
  const resets = (x0: number, y0: number, rows: string[][]) =>
    rows.forEach((r, j) =>
      r.forEach(
        (t, i) =>
          t && A.key(x0 + i * 28, y0 + j * 42, t, blank, null, { round: true, w: 14, h: 14, ls: 2.1, tip: '重置 ' + t.replace('\n', ' ') }),
      ),
    );
  A.text(195, 450, 'RESET', 3.4).text(832, 331, 'RESET', 3.4);
  resets(126, 487, [
    ['PACK 1', 'CPCS', 'AVS', 'VCS', 'TCS 1', 'TCS 2'],
    ['SCS', 'ATC', 'FMC-A', 'FMC-C', 'SLATS', 'FLAPS'],
    ['DTLNK', 'TR 1', 'ESS TR', 'AESU', 'FWS', 'GCU'],
    ['FQMS', 'LGCIS', 'BSCS', 'SDF', 'SDF 2', 'AICU'],
    ['CIDS 1', 'CIDS 3', '', '', 'EIPM', 'EIPM'],
  ]);
  resets(764, 370, [
    ['PACK 2', 'CPCS', 'AVS', 'VCS', '', ''],
    ['SCS', '', 'FMC-B', '', 'SLATS', 'FLAPS'],
    ['BBAND', 'TR 2A', 'ARPT', 'AESU', 'FWS', ''],
    ['FQMS', 'LGCIS', 'BSCS', 'DSMS', 'SDF', 'AICU'],
    ['CIDS 2', '', 'NSS', 'NSS', 'EIPM', 'EIPM'],
  ]);
  const mk = (
    x: number | string | number,
    y: number,
    t: string | string | number,
    o?: { dim: string; cover: string } | { dim: string } | { cover: string },
  ) => A.key(x, y, t, blank, null, { w: 17, h: 16, ls: 2.2, ...o });
  A.text(328, 338, 'OXYGEN', 3.2).text(526, 338, 'GND HYD', 3.2);
  mk(330, 370, 'RESET');
  mk(367, 370, 'SVCE INT');
  [410, 440, 480, 508, 552, 580, 620, 650].forEach((x, i) =>
    mk(x, 370, i % 2 ? '' : `PMP ${i % 4 ? 'B' : 'A'}`, { dim: 'ON', cover: i % 2 ? undefined : 'black' }),
  );
  A.rule(308, 390, 720, 390).text(348, 398, 'FUEL', 3.2).text(664, 398, 'BAT', 3.2);
  mk(330, 432, 'REFUEL', { dim: 'ON' });
  mk(367, 432, 'GND XFR', { dim: 'ON' });
  mk(414, 430, 'DATALINK', { cover: 'black' });
  mk(456, 430, 'CKPT DOOR', { cover: 'black' });
  A.knob(630, 422, 9, '', {
    c: IVORY,
    bar: 1,
    at: () => 0,
    legends: [
      ['APU', -70],
      ['OFF', 0],
      ['1', 70],
    ],
    ls: 2.4,
  })
    .lcd(688, 423, 28, 12, W.volts, { c: '#ff6a4a' })
    .rule(308, 452, 720, 452)
    .text(356, 460, 'ENG FADEC GND PWR', 2.8);
  for (let i = 0; i < n; i++) mk(342 + i * 30, 491, String(i + 1), { cover: 'black' });
  [
    ['GND CONN', 478],
    ['C/B CTL', 525],
    ['GATELINK', 564],
    ['CAB DATA', 602],
    ['COND', 641],
    ['GND COOLG', 679],
  ].forEach(([t, x]) => mk(x, 490, t, { dim: 'ON' }));
}
/** Red guard round a fire handle. */
const frame = (pit: Cockpit, P, x: number, y: number, w: number, h: number) => {
  const b = over(pit, P, x, y);
  for (const e of [1, -1]) round(b.look('#a8231a', 1), 0.006, h, 0.012, (e * w) / 2, -h / 2, 0.006, 0.002, 1);
  round(b, w + 0.006, 0.005, 0.012, 0, h / 2 - 0.003, 0.006, 0.002, 1);
  round(b, w + 0.006, 0.005, 0.012, 0, -h / 2 - 0.002, 0.006, 0.002, 1);
  round(b, 0.016, 0.009, 0.004, 0, -h / 2 - 0.01, 0.004, 0.002, 1);
  b.pop();
};
