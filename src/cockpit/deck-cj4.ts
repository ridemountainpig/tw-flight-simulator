// The Citation CJ4 flight deck: four upright screens, guidance strip and controllers under the glareshield, everything else on the sloping shelf below, two keyboards and a slim stand. No overhead panel.
import { Shape, DEG, FT, clamp } from '../core/core';
import {
  STYLE,
  GREEN,
  WHITE,
  AMBER,
  RED,
  on,
  wires,
  pilot,
  glareshield,
  gearLever,
  lamp1,
  body,
  range,
  warn,
  caution,
  trimWheel,
} from './deck';
import { W0, quadrant, cdu } from './deck-boeing';
import * as Z from './biz-pages';

const LEAN = 14,
  zAt = (y: number) => 0.92 + (y + 0.51) * Math.tan(LEAN * DEG) - 0.012,
  base = '#0e1012',
  BLUE = '#6fd0ff',
  N1 = { first: 'N1', epr: false, itt: 'ITT' };

/** Lays out the Citation CJ4 flight deck. */
export function cj4(pit, X) {
  const st = STYLE.CJ4,
    sim = pit.sim,
    s = sim.sys,
    f = () => sim.f,
    W = wires(pit),
    { L, flip } = W,
    y = -0.484,
    P = pit.panel(1270, 272, { x: 0, y, z: zAt(y), t: LEAN }, { bg: st.main, base, ppm: 2.7, name: '主儀表板' }),
    at = (x: number) => 635 - x,
    al = warn(sim),
    am = caution(sim),
    kn = { c: '#1c1f22' };
  P.unit(
    [
      [60, 2],
      [1210, 2],
      [1268, 90],
      [1268, 270],
      [2, 270],
      [2, 90],
    ],
    { cams: [], z: 0.003 },
  );
  const scr = (x: number, draw, rate: number) => {
      const c = on(P, at(x), 132);
      P.plate(at(x) - 90, 24, 180, 218, '#4a5359');
      pit.screen(c.x, c.y, c.z - 0.003, LEAN, 0.156, 0.19, 640, draw, { rate, bezel: '#6a747b' });
    },
    fly = (g, m, w: number, h: number) => Z.pfd(g, m, w, h, { relief: false, maker: 'COLLINS' });
  scr(318, fly, 1);
  scr(
    137,
    (g, m, w, h) => {
      Z.engines(g, m, 0, 0, w, h * 0.34, N1);
      Z.map(g, m, 0, h * 0.345, w, h * 0.655);
    },
    4,
  );
  scr(
    -137,
    (g, m, w, h) => {
      Z.messages(g, m, 0, 0, w, h * 0.34, 20);
      Z.synoptic(g, m, 0, h * 0.345, w, h * 0.655);
    },
    5,
  );
  scr(-318, fly, 3);
  {
    const c = on(P, at(0), 76);
    P.plate(at(0) - 42, 40, 84, 78, '#2b3034');
    pit.screen(c.x, c.y, c.z - 0.002, LEAN, 0.06, 0.062, 320, Z.backup, { rate: 3, bezel: '#1d2022' });
    P.key(at(0) - 13, 22, '', () => ['', '', 'EVENT', '#6d767b'], null, { w: 17, h: 12 }).key(
      at(0) + 13,
      22,
      '',
      () => ['', '', 'STBY', '#6d767b'],
      null,
      { w: 17, h: 12 },
    );
  }
  {
    const g = () => f().gear,
      lamp = () => (g() > 0.95 ? GREEN : g() < 0.05 ? '#23282a' : RED),
      x = at(0);
    P.unit([x - 43, 130, x + 43, 244], { cams: [], z: 0.005, bg: st.bg }).text(x, 138, 'LANDING GEAR', 3.6);
    gearLever(pit, on(P, x - 20, 190, 0.006), LEAN, 0.026, true);
    P.text(x - 20, 154, 'UP', 3).text(x - 20, 226, 'DOWN', 3);
    for (const [a, b] of [
      [20, 160],
      [10, 188],
      [30, 188],
    ])
      P.key(x + a, b, '', () => ['●', lamp()], null, { w: 9, h: 9, tip: '起落架手柄' });
    P.rule(x + 20, 166, x + 20, 206)
      .rule(x + 10, 194, x + 30, 194)
      .key(x + 20, 226, 'HORN', W0, null, { round: true, w: 10, h: 10, ls: 2.4 });
  }
  for (const k of [1, -1]) {
    // audio panel and placards at the ends
    const o = at(k * 505);
    P.unit([o - 56, 124, o + 56, 240], { cams: [], z: 0.004, bg: st.bg }).text(o, 131, 'AUDIO', 3.4);
    ['COM1', 'COM2', 'COM3', 'HF', 'SAT', 'PA', 'NAV1', 'NAV2', 'ADF', 'DME', 'MKR', 'INPH'].forEach((t, i) => {
      const x = o - 42 + (i % 6) * 17,
        b = 150 + ((i / 6) | 0) * 30;
      P.key(x, b, t, () => (i ? W0() : ['▬', GREEN, '', '']), null, { w: 11, h: 7, ls: 2.3 }).knob(x, b + 13, 4, '', {
        ...kn,
        at: () => i * 0.4 - 2,
      });
    });
    P.knob(o - 30, 220, 7, 'SPKR', { ...kn, at: () => 0.6, ls: 2.4 })
      .knob(o + 2, 220, 7, 'HDPH', { ...kn, at: () => 0.9, ls: 2.4 })
      .key(o + 34, 218, 'IDENT', W0, () => sim.do('ident'), { w: 15, h: 9, ls: 2.4, tip: 'IDENT 識別' });
    P.plate(o - 46, 84, 60, 24, '#101213').text(o - 16, 96, 'B - 65108', 8.4, '#e9ebe6');
    if (k > 0) {
      P.plate(o - 30, 26, 76, 46, '#1a1412');
      ['OPERATING LIMITATIONS', 'VMO 305 KIAS  MMO .77', 'VFE 15°-200  35°-161', 'VLO 250  VLE 260', 'MAX ALTITUDE 45,000 FT'].forEach(
        (t, i) => P.text(o + 8, 32 + i * 8, t, 3),
      );
    } else
      P.lcd(
        o + 30,
        50,
        34,
        14,
        () => {
          const t = Math.floor(sim.minuteOfDay ?? 0);
          return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
        },
        { c: '#e8eae4', size: 10 },
      ).text(o + 30, 38, 'QUARTZ', 2.8);
  }
  // Glareshield and the strip under it
  glareshield(pit, X, {
    c: '#1a1b1c',
    top: (a) => -0.186 - clamp((a - 0.45) / 0.32, 0, 1) ** 1.6 * 0.075 - clamp((a - 0.75) / 0.3, 0, 1) * 0.03,
    low: () => -0.326,
    lip: (a) => 0.8 - clamp((a - 0.66) / 0.4, 0, 1) ** 1.5 * 0.13,
  });
  for (const x of [0.35, -0.35]) lamp1(pit, x, -0.332, 0.86);
  const G = pit.panel(1040, 104, { x: 0, y: -0.268, z: 0.797, t: 6 }, { bg: st.main, base, ppm: 3, name: '飛行導引面板' }),
    { ap, turn } = pilot(pit),
    key = (x: number, yy: number, t: string, get, act, o = {}) =>
      G.key(x, yy, t, () => (get() ? ['▬', GREEN, '', ''] : ['', '', '', '']), act, { w: 14, h: 8.4, ls: 2.7, ...o }),
    no = () => false;
  G.unit(
    [
      [40, 8],
      [320, 1],
      [720, 1],
      [1000, 8],
      [1038, 60],
      [1038, 103],
      [2, 103],
      [2, 60],
    ],
    { cams: [], z: 0.002 },
  );
  G.unit([330, 5, 710, 34], { cams: [], z: 0.004, bg: st.bg });
  G.text(420, 9, 'PILOT REVERSION', 2.6).text(620, 9, 'COPILOT REVERSION', 2.6);
  ['SLEW', 'L', 'R', 'AHS', 'ADC', 'DSP', 'PFD', 'MFD', '', 'PFD', 'MFD', 'DSP', 'ADC', 'AHS', 'L', 'R', 'SLEW'].forEach((t, i) => {
    if (t) G.key(352 + i * 21, 24, t, W0, null, { w: 13, h: 7, ls: 2.4 });
  });
  G.unit([322, 40, 718, 98], { cams: [], z: 0.005, bg: st.bg });
  G.text(520, 45, 'FLIGHT GUIDANCE', 2.6);
  key(
    340,
    58,
    'FD',
    () => ap.fd,
    () => (ap.fd = !ap.fd),
    { id: 'fd', tip: '飛行導引' },
  );
  G.knob(340, 82, 7, 'CRS 1', { ...kn, ls: 2.4 });
  key(
    366,
    58,
    'VS',
    () => ap.vert === 'VS',
    () => sim.do('selVs', 0),
  );
  key(
    366,
    80,
    'VNAV',
    () => ap.managed,
    () => sim.do('managed'),
  );
  {
    const c = on(G, 398, 71),
      R = new Shape();
    R.look('#141618', 0).tube([-0.006, 0, 0], [0.006, 0, 0], 0.02, 0.02, 26);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.2832;
      R.look('#3a4044', 0).box(0.011, 0.0018, 0.0018, 0, Math.cos(a) * 0.0203 - 0.0009, Math.sin(a) * 0.0203);
    }
    pit.lever(R, [c.x, c.y, c.z - 0.01], (m) => m.makeRotationX(ap.sel.vs * 0.25).setPosition(c.x, c.y, c.z + 0.008), {
      tip: '升降率：滾輪調整',
      turn: turn('selVs'),
      act: () => sim.do('level'),
      r: 0.022,
    });
    G.text(414, 56, 'DN', 2.6).text(414, 88, 'UP', 2.6).rule(414, 61, 414, 83);
  }
  G.text(440, 53, 'SPEED', 2.6).knob(440, 74, 8.6, '', {
    ...kn,
    turn: turn('selSpd'),
    push: () => sim.do('managed'),
    at: () => ap.sel.spd * 0.2,
    tip: '速度：滾輪調整',
  });
  key(
    468,
    58,
    'FLC',
    () => ap.vert === 'CLB' || ap.vert === 'DES',
    () => sim.do('altMode'),
  );
  key(
    468,
    80,
    'NAV',
    () => ap.lat === 'NAV',
    () => sim.do('navMode'),
    { id: 'lnav' },
  );
  G.text(496, 53, 'HDG', 2.6).knob(496, 74, 8.6, '', {
    ...kn,
    turn: turn('selHdg'),
    push: () => sim.do('hdgMode'),
    at: () => ap.sel.hdg,
    tip: '航向：滾輪調整，點一下使用 HDG',
  });
  key(
    524,
    58,
    'HDG',
    () => ap.lat === 'HDG',
    () => sim.do('hdgMode'),
  );
  key(
    524,
    80,
    'APPR',
    () => ap.gs || ap.appr,
    () => sim.do('appr'),
    { id: 'appr', tip: '進場：攔截左右定位台與下滑道' },
  );
  key(550, 58, 'B/C', no, null);
  key(550, 80, '1/2 BANK', no, null);
  G.text(580, 53, 'ALT', 2.6).knob(580, 74, 8.6, '', {
    ...kn,
    turn: turn('selAlt'),
    push: () => sim.do('altMode'),
    at: () => ap.sel.alt * 0.01,
    tip: '高度：滾輪調整',
  });
  key(
    610,
    58,
    'ALT',
    () => ap.vert === 'ALT' && ap.on,
    () => sim.do('level'),
  );
  key(610, 80, 'YD', () => ap.on, null);
  key(
    638,
    58,
    'AP',
    () => ap.on,
    () => sim.do('ap'),
    { id: 'ap', tip: '自動駕駛', w: 17 },
  );
  key(638, 80, 'AP XFR', no, null);
  G.key(
    668,
    80,
    'YD/AP DISC',
    () => ['', '', '▬▬', '#ff7a4a'],
    () => sim.do('apOff'),
    { w: 26, h: 9, ls: 2.7, tip: '解除自動駕駛' },
  );
  key(668, 58, 'CPL', no, null);
  G.knob(700, 72, 7, 'CRS 2', { ...kn, ls: 2.4 });
  for (const k of [1, -1]) {
    const i = k > 0 ? 0 : 1,
      x0 = 520 - k * 224,
      c0 = 520 - k * 322;
    G.key(
      x0,
      54,
      '',
      () =>
        f().engines[i].fire ? [i ? 'R ENG' : 'L ENG', '#ffffff', 'FIRE', '#ffffff'] : [i ? 'R ENG' : 'L ENG', '#8f3a32', 'FIRE', '#8f3a32'],
      () => {
        W.pull(i)();
        s.fail['fire' + (i + 1)] = false;
      },
      { w: 25, h: 21, face: '#e6e4de', cover: 'clear', tip: `發動機 ${i + 1} 滅火手柄` },
    ).key(x0, 82, '', () => ['', '', s.fired[i] ? 'DISCH' : 'BOTTLE', s.fired[i] ? AMBER : '#5d666b'], W.shoot(i), {
      w: 25,
      h: 20,
      tip: '滅火劑',
    });
    G.unit([c0 - 78, 46, c0 + 78, 98], { cams: [], z: 0.005, bg: st.bg });
    [
      ['PFD MENU', no, null],
      ['HSI/ARC', () => s.ndMode === 'ARC', () => sim.do('ndMode')],
      ['ET', no, () => sim.do('chrono')],
      ['WX', () => s.wxr, () => (s.wxr = !s.wxr)],
      ['TERR', () => s.terr, () => (s.terr = !s.terr)],
      ['TFC', () => s.tcas, () => (s.tcas = !s.tcas)],
      ['WPT', () => s.wpt, () => (s.wpt = !s.wpt)],
      ['APT', () => s.arpt, () => (s.arpt = !s.arpt)],
    ].forEach(([t, g, a], j) => key(c0 - 66 + j * 18.8, 57, t as string, g, a, { w: 12, ls: 2.2, tip: `導航顯示器：${t}` }));
    G.knob(c0 - 56, 83, 7.4, 'BARO', {
      ...kn,
      turn: (d) => sim.do('baro', -d),
      push: () => sim.do('std'),
      at: () => s.baro * 0.2,
      id: k > 0 ? 'baro' : undefined,
      ls: 2.6,
      tip: '氣壓撥定：滾輪調整，點一下 STD',
    })
      .knob(c0 - 16, 83, 7.4, 'MENU DATA', { ...kn, ls: 2.6, push: () => (s.mcdu = 'DATA') })
      .knob(c0 + 24, 83, 7.4, 'TILT', { ...kn, ls: 2.6 })
      .knob(c0 + 60, 83, 7.4, 'RANGE', {
        ...kn,
        turn: (d) => range(s, d),
        push: () => range(s, s.range >= 320 ? -9 : 1),
        at: () => Math.log2(s.range / 10) * 0.55 - 1.3,
        ls: 2.6,
        tip: '導航顯示範圍',
      });
    G.key(520 - k * 424, 72, '', () => [al.state()[0] ? 'MASTER' : '', '#fff', 'WARN', al.state()[0] ? '#fff' : '#4d2320'], al.hush, {
      w: 26,
      h: 22,
      face: '#3a1512',
      tip: '主警告',
    }).key(
      520 - k * 458,
      72,
      '',
      () => [am.state()[0] ? 'MASTER' : '', '#2a1a00', 'CAUTION', am.state()[0] ? '#2a1a00' : '#8a4a1c'],
      am.hush,
      { w: 26, h: 22, face: '#d8662c', tip: '主警告' },
    );
  }
  // The shelf below: electrics, fuel and ice protection on the left, cabin air on the right
  const lit = (P, x: number, yy: number, t: string, get, act, o: any = {}) =>
      P.key(x, yy, t, () => (get() ? ['▬▬', GREEN, '', ''] : ['', '', '', '']), act, { w: 17, h: 11, ls: 2.7, ...o }),
    off = (P, x: number, yy: number, t: string, get, act, o: any = {}) =>
      P.key(x, yy, t, () => (get() ? ['', '', '', ''] : ['', '', 'OFF', AMBER]), act, { w: 17, h: 12, ls: 2.7, ...o }),
    shelf = (k: number, name: string) => {
      const Q = pit.panel(470, 132, { x: k * 0.392, y: -0.665, z: 0.79, t: 38 }, { bg: st.main, base, ppm: 3.4, name });
      Q.unit([1, 1, 469, 131], { cams: [8, 124], z: 0.003 });
      return Q;
    };
  const S = shelf(1, '左下面板'),
    R = shelf(-1, '右下面板');
  S.text(40, 9, 'OXYGEN', 3.2)
    .knob(22, 32, 7, 'SUPPLY', {
      ...kn,
      bar: 1.4,
      ls: 2.4,
      legends: [
        ['OFF', -45],
        ['NORM', 0],
        ['PASS', 45],
      ],
    })
    .knob(56, 32, 7, 'MIC', { ...kn, bar: 1.4, ls: 2.4 })
    .text(38, 62, 'EMER LIGHTS', 3)
    .toggle(38, 82, '', () => true, null, { on: 'ARM', off: 'OFF' })
    .rule(76, 10, 76, 122);
  S.text(140, 9, 'ELECTRICAL', 3.4);
  S.toggle(98, 40, 'BATTERY', () => s.bat, flip(s, 'bat'), { id: 'bat', tip: '電瓶' });
  for (const i of [0, 1])
    S.toggle(134 + i * 34, 40, i ? 'R GEN' : 'L GEN', () => s.gen[i], W.at(s.gen, i)[1], {
      id: i ? undefined : 'gen',
      tip: `發電機 ${i + 1}`,
    });
  lit(S, 98, 80, 'EXT PWR', () => s.ext, W.extAct, { id: 'ext', tip: '地面電源' }).lamp(
    98,
    94,
    17,
    6,
    'AVAIL',
    () => s.extAvail && f().onGround && !s.ext,
    GREEN,
  );
  S.lcd(134, 84, 28, 11, W.volts, { c: GREEN, size: 8 })
    .text(134, 74, 'BATT V', 2.5)
    .lcd(170, 84, 28, 11, () => (s.ac && f().engines.some((e) => e.run) ? '142' : '0'), { c: GREEN, size: 8 })
    .text(170, 74, 'GEN AMP', 2.5)
    .toggle(98, 114, '', () => true, null, { on: '', off: 'AVIONICS' })
    .rule(192, 10, 192, 122);
  S.text(232, 9, 'FUEL BOOST', 3.4);
  for (const i of [0, 1])
    S.key(
      216 + i * 32,
      34,
      i ? 'R' : 'L',
      () => (s.pumps[i ? s.pumps.length - 1 : 0] ? ['', '', 'ON', '#ffd23a'] : ['', '', 'NORM', '#5d666b']),
      W.pumps,
      { id: i ? undefined : 'pumps', w: 22, h: 18, face: '#2a2413', tip: '燃油泵' },
    );
  S.text(232, 62, 'FUEL TRANSFER', 3)
    .knob(232, 88, 10, '', {
      ...kn,
      bar: 1.6,
      push: flip(s, 'xfeed'),
      at: () => (s.xfeed ? 0.9 : 0),
      legends: [
        ['L TANK', -55],
        ['OFF', 0],
        ['R TANK', 55],
      ],
      ls: 2.4,
      tip: '燃油平衡',
    })
    .rule(272, 10, 272, 122);
  S.text(366, 9, 'ICE PROTECTION', 3.4).text(366, 18, 'WING / ENGINE ANTI-ICE', 2.7);
  for (const i of [0, 1])
    lit(S, 296 + i * 26, 36, i ? 'R ENG' : 'L ENG', () => s.engIce[i], W.at(s.engIce, i)[1], {
      id: i ? undefined : 'engIce',
      tip: '發動機防冰',
    });
  lit(S, 356, 36, 'L WING', () => s.wingIce, flip(s, 'wingIce'), { id: 'wingIce', tip: '機翼防冰' });
  lit(S, 382, 36, 'R WING', () => s.wingIce, flip(s, 'wingIce'), { tip: '機翼防冰' });
  lit(S, 414, 36, 'TAIL', () => s.wingIce, flip(s, 'wingIce'), { tip: '尾翼防冰' });
  lit(S, 444, 36, 'INSP', () => L.wing, flip(L, 'wing'), { id: 'wing', tip: '機翼檢查燈' });
  S.text(330, 62, 'PITOT / STATIC HEAT', 2.7).text(418, 62, 'WINDSHIELD', 2.7);
  for (const [i, t] of ['L', 'R', 'STBY'].entries())
    lit(S, 296 + i * 26, 82, t, () => s.probe, flip(s, 'probe'), { id: i ? undefined : 'pitot', tip: '空速管加溫' });
  for (const [i, t] of ['L', 'R'].entries()) lit(S, 404 + i * 28, 82, t, () => s.probe, flip(s, 'probe'), { tip: '風擋加溫' });
  S.text(366, 112, 'CAUTION: PULL TO SET BRAKE', 2.6);
  {
    const c = on(S, 296, 112),
      H = new Shape();
    H.look('#a8aeb0', 1)
      .tube([0, 0, 0.02], [0, 0, -0.02], 0.004, 0.004, 12)
      .look('#c22a1c', 0)
      .tube([0, 0, -0.018], [0, 0, -0.032], 0.012, 0.012, 20);
    pit.lever(
      H,
      [c.x, c.y, c.z - 0.02],
      (m, q) => m.makeRotationX(38 * DEG).setPosition(c.x, c.y - (q.park ? 0.012 : 0), c.z - (q.park ? 0.026 : 0)),
      { tip: '停機煞車：拉出來就是拉上', act: () => sim.do('park'), id: 'park', r: 0.024 },
    );
    S.text(322, 104, 'PARK BRAKE', 2.8);
  }
  R.text(86, 9, 'CABIN PRESSURE', 3.4)
    .lcd(46, 34, 40, 12, () => `${Math.round(s.cabinAlt / FT / 50) * 50}`, { c: GREEN, size: 9 })
    .text(46, 23, 'CABIN ALT FT', 2.5)
    .lcd(100, 34, 34, 12, () => s.pressure.toFixed(1), { c: GREEN, size: 9 })
    .text(100, 23, 'DIFF PSI', 2.5);
  R.knob(38, 84, 10, 'LDG ELEV', { ...kn, sweep: [-130, 130], ls: 2.6 })
    .key(80, 80, 'CABIN DUMP', W0, null, { w: 18, h: 14, cover: 'red', ls: 2.6 })
    .key(116, 80, 'AUTO', () => ['▬▬', GREEN, '', ''], null, { w: 17, h: 11, ls: 2.6 })
    .rule(144, 10, 144, 122);
  R.text(222, 9, 'AIR SOURCE', 3.4);
  for (const i of [0, 1]) {
    off(R, 172 + i * 36, 34, i ? 'R BLEED' : 'L BLEED', () => s.bleed[i], W.at(s.bleed, i)[1], { tip: `${i + 1} 號發動機供氣` });
    off(R, 172 + i * 36, 74, i ? 'R PACK' : 'L PACK', () => s.packs[i], W.at(s.packs, i)[1], { id: i ? undefined : 'packs' });
  }
  R.key(250, 34, 'FRESH AIR', W0, null, { w: 17, h: 12, ls: 2.6 })
    .knob(256, 80, 9, 'FAN', {
      ...kn,
      legends: [
        ['OFF', -50],
        ['LOW', 0],
        ['HI', 50],
      ],
      ls: 2.4,
    })
    .rule(286, 10, 286, 122);
  R.text(356, 9, 'TEMPERATURE', 3.4)
    .knob(316, 42, 9, 'COCKPIT', { ...kn, sweep: [-130, 130], ls: 2.6 })
    .knob(360, 42, 9, 'CABIN', { ...kn, sweep: [-130, 130], ls: 2.6 })
    .lcd(402, 40, 30, 12, () => String(s.air ? 22 : Math.round(s.oat)) + '°', { c: GREEN, size: 9 })
    .key(320, 92, 'DEFOG', W0, null, { w: 17, h: 11, ls: 2.6 })
    .key(352, 92, 'A/C', W0, null, { w: 17, h: 11, ls: 2.6 })
    .text(430, 66, 'COCKPIT VOICE RECORDER', 2.6)
    .dot(404, 84, 3, GREEN)
    .key(424, 84, 'TEST', W0, null, { round: true, w: 9, h: 9, ls: 2.4 })
    .key(448, 84, 'ERASE', W0, null, { round: true, w: 9, h: 9, ls: 2.4 })
    .key(404, 112, 'ELT', W0, null, { w: 17, h: 11, cover: 'black', ls: 2.6 })
    .key(446, 112, 'EVAC', W0, () => (sim.sound.alarm('Evacuate, evacuate', 3), sim.note('已發出撤離指令')), {
      w: 17,
      h: 11,
      cover: 'red',
      ls: 2.6,
    });
  // Two keyboards side by side
  const E = pit.panel(312, 246, { x: 0, y: -0.692, z: 0.775, t: 42 }, { bg: st.dark, base, ppm: 3.2, name: '飛行管理電腦' });
  E.tilt = 42;
  E.unit([1, 1, 311, 245], { cams: [], z: 0.004 });
  cdu(pit, E, 6, 6);
  cdu(pit, E, 160, 6);
  // Slim stand: dimmers and lights, engine buttons, levers, trims
  const C = pit.panel(216, 148, { x: 0, y: -0.8, z: 0.62, t: 72 }, { bg: st.bg, base, ppm: 3.4, name: '燈光與發動機' });
  C.unit([1, 1, 215, 90], { cams: [], z: 0.003 }).unit([1, 93, 215, 147], { cams: [], z: 0.003 });
  C.knob(44, 18, 8, 'PANEL', { ...kn, sweep: [-130, 130], ls: 2.6, ...W.integ })
    .knob(108, 18, 10, 'DAY / NIGHT', {
      ...kn,
      bar: 1.6,
      ls: 2.6,
      push: W.dome,
      turn: W.dome,
      at: () => (L.dome ? 0.7 : -0.7),
      tip: '艙頂燈',
    })
    .knob(172, 18, 8, 'FLOOD', { ...kn, sweep: [-130, 130], ls: 2.6, ...W.flood });
  C.text(78, 42, 'EXTERIOR LIGHTS', 3).text(176, 42, 'PASS LIGHTS', 3);
  [
    ['BEACON', 'beacon', L],
    ['NAV', 'nav', L],
    ['STROBE', 'strobe', L],
    ['LOGO', 'logo', L],
    ['TAXI', 'taxi', L],
    ['LANDING', 'landing', L],
    ['RECOG', 'landing', L],
    ['PULSE', 'strobe', L],
  ].forEach(([t, q, o], i) =>
    lit(C, 24 + (i % 4) * 32, 56 + ((i / 4) | 0) * 22, t as string, () => o[q as string], flip(o, q as string), {
      id: i < 6 ? q : undefined,
      tip: t,
    }),
  );
  lit(C, 162, 56, 'BELT', () => s.belts, W.belts, { id: 'belts', tip: '安全帶指示燈' });
  lit(C, 192, 56, 'SAFETY', () => s.smoke, flip(s, 'smoke'), { tip: '禁止吸菸' });
  lit(C, 162, 78, 'COURTESY', () => L.dome, W.dome);
  lit(C, 192, 78, 'CALL', no, W.chime, { tip: '呼叫客艙' });
  C.text(108, 99, 'ENGINE', 3.4);
  for (const i of [0, 1]) {
    const x = i ? 166 : 50,
      e = () => f().engines[i];
    C.key(
      x,
      122,
      i ? 'R RUN / STOP' : 'L RUN / STOP',
      () => (s.master[i] ? ['RUN', GREEN, '', ''] : ['', '', 'STOP', WHITE]),
      () => sim.do('master', i),
      { id: 'master' + i, w: 26, h: 20, cover: 'clear', ls: 2.7, tip: `發動機 ${i + 1} 供油` },
    ).key(
      i ? 126 : 90,
      122,
      i ? 'START R' : 'START L',
      () => (s.starting[i] ? ['', '', 'ON', BLUE] : ['', '', '', '']),
      () => {
        if (!s.dc) return sim.note?.('先打開電瓶');
        if (!e().run) s.starting[i] = !s.starting[i];
      },
      { id: 'start' + i, w: 19, h: 14, ls: 2.7, tip: `發動機 ${i + 1} 起動` },
    );
  }
  body(pit, C, 0.108, st.dark);
  quadrant(pit, -0.835, 0.41, { c: '#4a5359', grip: '#1c1f22', flap: '#1c1f22', brake: '#1c1f22', cut: false });
  const A = pit.panel(216, 230, { x: 0, y: -0.862, z: 0.15, t: 88 }, { bg: st.bg, base, ppm: 3, name: '配平' }),
    c9 = { c: '#1c1f22' };
  A.unit([1, 1, 215, 229], { cams: [10, 220] })
    .text(150, 12, 'RUDDER TRIM', 3.2)
    .knob(150, 44, 13, '', {
      ...c9,
      bar: 2,
      at: () => f().controls.yaw * 1.2,
      legends: [
        ['NOSE L', -50],
        ['NOSE R', 50],
      ],
    })
    .text(150, 84, 'AILERON TRIM', 3.2)
    .toggle(150, 108, '', () => true, null, { on: 'L WING DN', off: 'R WING DN', grip: true })
    .text(60, 12, 'ELEVATOR TRIM', 3.2)
    .text(60, 26, 'NOSE DN', 2.8)
    .text(60, 116, 'NOSE UP', 2.8)
    .key(60, 150, 'SEC TRIM', W0, null, { w: 18, h: 13, cover: 'black', ls: 2.6 })
    .key(150, 150, 'STALL TEST', W0, null, { w: 18, h: 13, ls: 2.6 })
    .text(108, 190, 'SMOKE GOGGLES INSIDE', 3);
  {
    const c = on(A, 60, 72);
    trimWheel(pit, c.x, c.y - 0.022, c.z, 0.05, 0.018, false);
  }
  body(pit, A, 0.108, st.dark);
  pit.body.look(st.dark, 7).box(0.216, 0.42, 0.3, 0, -1.25, 0.41);
}
