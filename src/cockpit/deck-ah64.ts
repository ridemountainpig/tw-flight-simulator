// AH-64E cockpit seen from the rear seat, where the pilot flies: two square displays under a stepped hood, an amber up-front
// display, power levers and keypad on the left, radios on the right, and the front seat ahead below the windscreen.
import { THREE, V, KT, DEG, FT, clamp, mix, Shape } from '../core/core';
import * as P from './apache-pages';
import { esis } from './hawk-pages';
import { round, pipe, glazing } from './cabin';
import { sheet } from '../aircraft/airframe';
import { on, over, gauge, chrono, WHITE, GREEN, AMBER, RED } from './deck';
import { needle, ticks, word, altimeter } from './deck-c172';
import { SMEAR } from '../aircraft/hawk';
import { bladeOf, smearOf } from '../aircraft/rotorkit';
import { BODY, FACE, BACK, HUB, eave, flat, glazed, lid, posts, sill } from '../aircraft/ah64';
import type { Cockpit } from './cockpit';

const FACE_ = '#2b2e30',
  FLOOR = -1.1,
  HALF = Math.PI / 2,
  KEY = '#33383b';
/** Lays out the Apache cockpit. */
export function ah64(pit: Cockpit) {
  const { body: B, sim, type } = pit,
    s = sim.sys,
    LT = s.lights,
    ap = sim.ap,
    F = () => sim.f,
    flip = (o, k: string | number) => () => {
      o[k] = !o[k];
    },
    blank = () => ['', '', ''],
    [, EY, EZ] = type.eye;
  pit.bg = FACE_;
  pit.wide = 0.55;
  // ---------- tub and canopy from inside, in the aircraft's own coordinates
  B.push(0, -EY, -EZ);
  const y0 = EY + FLOOR;
  for (const k of [1, -1]) {
    B.look('#363b3d', 7);
    sheet(B, 10, 24, (u, v) => {
      const z = mix(FACE, BACK, v),
        p = BODY.point(z, mix(-HALF, BODY.angle(z, sill(z)), k > 0 ? 1 - u : u), -0.03);
      return [p[0] * k, p[1], z];
    });
    pipe(
      B.look('#17191b', 4),
      [3.7, 3.0, 2.3, 2.12, 1.5, 0.95].map((z) => {
        const p = flat(k, z, 0.0, -0.03);
        return [p[0], p[1] + 0.005, p[2]];
      }),
      0.017,
      { sides: 9, steps: 5 },
    );
  }
  B.look('#24272a', 4);
  posts(B, -0.016, 20, 1.35);
  B.look('#1a1d1f', 7);
  posts(B, -0.04, 14, 0.75);
  for (const [a, w] of [
    [3.375, 0.03],
    [2.19, 0.045],
    [1.0, 0.05],
  ])
    pipe(
      B.look('#1d2022', 4),
      [-1, -0.6, 0, 0.6, 1].map((x) => {
        const p = lid(x * 0.97, a, -0.035);
        return p;
      }),
      w * 0.55,
      { sides: 9, steps: 4 },
    );
  for (const k of [1, -1]) {
    pipe(B.look('#1b1e20', 4), [flat(k, 2.12, 0.02, -0.05), flat(k, 2.14, 0.5, -0.05), flat(k, 2.17, 0.98, -0.05)], 0.03, {
      sides: 10,
      steps: 4,
    });
    pipe(B, [flat(k, 1.22, 0.02, -0.04), flat(k, 0.98, 0.98, -0.04)], 0.024, { sides: 8, steps: 3 });
    pipe(
      B.look('#111315', 0),
      [flat(k, 1.95, 0.96, -0.035), flat(k, 1.93, 0.9, -0.085), flat(k, 1.66, 0.9, -0.085), flat(k, 1.64, 0.96, -0.035)],
      0.01,
      { sides: 8, steps: 3 },
    );
    for (let i = 0; i < 12; i++) {
      const p = flat(k, mix(2.0, 1.05, i / 11), 0.985, -0.043),
        q = flat(k, mix(2.0, 1.05, i / 11), 0.985, -0.047);
      B.look('#777e81', 1).tube(p, q, 0.005, 0.004, 7);
    }
  } // frame, door edge, grab handles, fasteners
  B.look('#2c3032', 7)
    .box(1.1, 0.03, 2.8, 0, y0 - 0.03, 2.2)
    .box(1.06, 1.25, 0.03, 0, y0, 0.9);
  B.look('#2c3032', 7).quad([0.5, 0.3, 0.93], [-0.5, 0.3, 0.93], [-0.38, 1.33, 0.93], [0.38, 1.33, 0.93]);
  // the front station below: its bulkhead, hood, seat back and head rest
  B.look('#2f3335', 7).box(1.04, 1.02, 0.05, 0, -0.36, 2.4);
  {
    round(B.look('#3a3e3a', 8), 0.5, 0.66, 0.1, 0, 0.0, 2.52, 0.03, 3);
    round(B.look('#4a4f45', 8), 0.27, 0.2, 0.09, 0, 0.62, 2.55, 0.03, 3);
    for (const x of [0.17, -0.17]) round(B.look('#24282a', 0), 0.05, 0.62, 0.07, x * 1.7, 0.08, 2.5, 0.012, 2);
    round(B.look('#1a1d1f', 8), 0.86, 0.16, 0.42, 0, 0.18, 3.42, 0.05, 3);
    round(B.look('#17191b', 0), 0.2, 0.09, 0.12, 0.0, 0.32, 3.44, 0.02, 2);
  }
  B.pop();
  {
    const S = new Shape();
    S.look('#ffffff', 0);
    glazed(S, -0.004, 4);
    const p = S.p,
      panes = [];
    for (let i = 0; i < p.length; i += 18) {
      const q = (k: number) => [p[i + k * 3], p[i + k * 3 + 1] - EY, p[i + k * 3 + 2] - EZ];
      panes.push([q(0), q(1), q(2), q(5)]);
    }
    glazing(pit, panes);
  }

  // ---------- main panel: one stepped plate, hood raised in the middle
  const T0 = 13,
    W = 880,
    H = 420,
    Q = pit.panel(W, H, { x: 0, y: -0.47, z: 0.665, t: T0 }, { bg: FACE_, base: '#0c0d0e', ppm: 2.7, name: '主儀表板' });
  Q.bare = true;
  const rim = [
    [6, 118],
    [36, 84],
    [180, 62],
    [226, 10],
    [654, 10],
    [700, 62],
    [844, 84],
    [874, 118],
    [868, 414],
    [12, 414],
  ];
  Q.unit(rim as any, { cams: [], z: 0.0014 });
  const pt = (x: number, y: number, z: number) => on(Q, x, y, z).toArray();
  {
    const E = rim.slice(0, 8),
      n = E.length;
    B.look('#1a1c1e', 8);
    for (let i = 0; i < n - 1; i++) {
      const a = E[i],
        b = E[i + 1],
        up = 14;
      B.quad(pt(a[0], a[1] - 2, 0.16), pt(b[0], b[1] - 2, 0.16), pt(b[0], b[1] - up, 0.0), pt(a[0], a[1] - up, 0.0))
        .quad(pt(a[0], a[1] - 2, 0.16), pt(b[0], b[1] - 2, 0.16), pt(b[0], b[1] + 2, 0.0), pt(a[0], a[1] + 2, 0.0))
        .quad(pt(a[0], a[1] - up, 0), pt(b[0], b[1] - up, 0), pt(b[0], b[1] + 6, -0.2), pt(a[0], a[1] + 6, -0.2));
    }
    pipe(
      B.look('#121415', 8),
      E.map(([x, y]) => pt(x, y - 2, 0.16)),
      0.009,
      { sides: 9, steps: 3 },
    );
    for (const k of [0, n - 1]) {
      const [x, y] = E[k],
        d = k ? 1 : -1;
      B.look('#1a1c1e', 8).quad(pt(x, y, 0.16), pt(x, y, 0), pt(x + d * 2, 230, 0), pt(x + d * 2, 170, 0.09));
    }
  }
  // displays, each with six keys on every side and three knobs
  for (const k of [0, 1]) {
    const X = k ? 548 : 332,
      Y = 232;
    Q.box(X - 101, Y - 112, 202, 216, '');
    round(over(pit, Q, X, Y).look('#16181a', 0), 0.2, 0.212, 0.012, 0, -0.104, 0.004, 0.006, 2);
    B.pop();
    const R = pit.panel(200, 212, { x: 0, y: 0, z: 0, t: T0 }, { bg: '#1d2022', ppm: 4, name: k ? '右多功能螢幕' : '左多功能螢幕' });
    R.m.copy(Q.m).multiply(new THREE.Matrix4().makeTranslation((X - W / 2) / 1000, (H / 2 - Y) / 1000 + 0.002, 0.0113));
    R.inv.copy(R.m).invert();
    R.unit([1, 1, 199, 211], { cams: [], z: 0.0006 });
    const key = (x: number, y: number, i: number, tall = false) =>
      R.key(x, y, '', blank, i >= 0 ? () => P.press(sim, k, i) : null, {
        w: tall ? 9 : 14,
        h: tall ? 14 : 9,
        face: KEY,
        tip: i >= 0 ? P.keyName(i) : '',
      });
    const xs = [41.5, 78, 115, 152];
    for (let i = 0; i < 4; i++) key(xs[i] + 0.5, 15, i);
    for (let i = 0; i < 6; i++) {
      key(100 + (i - 2.5) * 25, 199, -1);
      key(8, 107 + (i - 2.5) * 25, -1, true);
      key(192, 107 + (i - 2.5) * 25, i === 0 ? 4 : i === 1 ? 5 : -1, true);
    }
    for (const [x, t] of [
      [10, 'BRT'],
      [190, 'VID'],
    ] as any[])
      R.knob(x, 14, 6, '', { at: () => 0.4, c: '#2b2f31' }).text(x, 26, t, 2.6);
    R.plate(17, 24, 166, 166, '#000');
    const c = on(R, 100, 107, 0.0012);
    pit.screen(c.x, c.y, c.z, T0, 0.16, 0.16, 620, P.mpd(k), { rate: 3, flat: true });
  }
  // up-front display and the fire panel
  Q.box(446, 22, 204, 86, '');
  {
    const c = on(Q, 536, 64, 0.003);
    pit.screen(c.x, c.y, c.z, T0, 0.15, 0.046, 460, P.upfront, { rate: 6, bezel: '#0f1213' });
  }
  Q.knob(632, 48, 6, 'BRT', { at: () => 0.5 })
    .key(
      632,
      84,
      '',
      () => ['WCA', GREEN],
      () => (s.quiet = true),
      { w: 17, h: 11, face: KEY, tip: '主注意：黃燈亮時按一下可取消' },
    )
    .key(
      456,
      48,
      '',
      () => ['ATC', GREEN],
      () => sim.ui.panel?.('atc'),
      { w: 12, h: 12, face: KEY, tip: '塔台通話：打開塔台選單' },
    )
    .key(
      456,
      76,
      '',
      () => ['⇄', WHITE],
      () => sim.do('swapFreq'),
      { w: 12, h: 12, face: KEY, tip: '交換頻率：主用與備用頻率互換' },
    );
  Q.box(234, 22, 204, 86, 'FIRE DET / EXTG');
  for (let i = 0; i < 20; i++) Q.rule(240 + i * 9.8, 34, 245 + i * 9.8, 29);
  const fire = (x: number, i: number, t: string) =>
    Q.key(
      x,
      58,
      t,
      () =>
        i < 0
          ? ['FIRE', '#4b2a22', 'RDY', s.apu > 0.95 ? GREEN : '#33403a']
          : [
              F().engines[i].fire ? 'FIRE' : s.fired[i] ? 'DISCH' : 'FIRE',
              F().engines[i].fire ? RED : s.fired[i] ? AMBER : '#4b2a22',
              'RDY',
              s.fired[i] ? GREEN : '#33403a',
            ],
      i < 0
        ? null
        : () => {
            s.fired[i] = !s.fired[i];
            if (s.fired[i]) {
              s.master[i] = s.starting[i] = false;
              sim.note(`${i + 1} 號滅火按鈕按下，已切斷燃油並噴出滅火劑`, false, 2600);
            }
          },
      { w: 34, h: 24, id: i < 0 ? undefined : 'fire' + i, guard: i >= 0, tip: i < 0 ? '' : `ENG ${i + 1} 滅火按鈕` },
    );
  fire(272, 0, 'ENG 1');
  fire(336, -1, 'APU');
  fire(400, 1, 'ENG 2');
  Q.key(290, 93, '', () => ['PRI', s.fired.some(Boolean) ? AMBER : WHITE], null, { w: 34, h: 11, face: KEY })
    .key(382, 93, '', () => ['RES', WHITE], null, { w: 34, h: 11, face: KEY })
    .text(336, 93, 'BOTTLE', 3.4);
  // left of the displays: warning lights, video knobs, canopy handle
  const light = (t: string, f: () => boolean, c: string) => () => {
    const [a, b] = t.split('\n'),
      q = f() ? c : '#4a5053';
    return [a, q, b ?? '', q];
  };
  Q.key(
    70,
    142,
    '',
    light('MASTER\nWARN', () => s.alerts.some((a: any) => a[0] > 2) && !s.quiet, RED),
    () => (s.quiet = true),
    { w: 40, h: 22, tip: '主警告：紅燈亮時按一下可取消' },
  )
    .key(
      122,
      142,
      '',
      light('MASTER\nCAUT', () => s.alerts.some((a) => a[0] === 2) && !s.quiet, AMBER),
      () => (s.quiet = true),
      { w: 40, h: 22, tip: '主注意' },
    )
    .key(
      174,
      142,
      '',
      light('LOW\nROTOR', () => s.dc && F().nr < 0.95, RED),
      null,
      { w: 40, h: 22 },
    );
  Q.box(30, 176, 184, 60, 'VIDEO / DISPLAY');
  [
    ['DAY\nNT', 0],
    ['SYM', 1],
    ['BRT', 2],
    ['CON', 3],
  ].forEach(([t, i]: any) => Q.knob(58 + i * 43, 206, 8, String(t).split('\n')[0], { at: () => i * 0.5 - 0.6, c: '#2b2f31' }));
  Q.box(30, 254, 184, 70, 'EXTERIOR / INTERIOR LIGHTS');
  [
    ['NAV', () => LT.nav, flip(LT, 'nav'), 'nav', '航行燈'],
    ['ANTI-COL', () => LT.beacon, flip(LT, 'beacon'), 'beacon', '防撞燈'],
    ['STROBE', () => LT.strobe, flip(LT, 'strobe'), 'strobe', '頻閃燈'],
    ['LAND LT', () => LT.landing, flip(LT, 'landing'), 'landing', '落地燈'],
    ['SEARCH LT', () => LT.taxi, flip(LT, 'taxi'), 'taxi', '探照燈'],
  ].forEach(([t, g, a, id, tip]: any, i) => Q.toggle(50 + i * 36, 292, t, g, a, { id, tip }));
  Q.box(30, 340, 184, 62, 'CANOPY JETT');
  for (let i = 0; i < 12; i++) Q.rule(40 + i * 7, 392, 50 + i * 7, 350);
  round(over(pit, Q, 82, 371).look('#d9a617', 0), 0.05, 0.018, 0.02, 0, -0.009, 0.012, 0.005, 2);
  B.pop();
  Q.text(166, 364, 'PULL TO', 4).text(166, 374, 'RELEASE', 4);
  // right of the displays: standby horizon, airspeed, altimeter, clock
  {
    const c = on(Q, 690, 166, 0.003);
    pit.screen(c.x, c.y, c.z, T0, 0.074, 0.074, 300, esis, { rate: 4, bezel: '#0f1213' });
  }
  const kias = (v: number) => -2.6 + (clamp(v, 0, 250) / 250) * 5.2;
  gauge(
    pit,
    Q,
    776,
    166,
    T0,
    0.078,
    (g, m) => {
      ticks(
        g,
        26,
        (i) => kias(i * 10),
        (i: number) => i % 5 === 0,
      );
      for (let v = 0; v <= 250; v += 50) word(g, v, 128 + Math.sin(kias(v)) * 76, 128 - Math.cos(kias(v)) * 76, 25);
      word(g, 'AIRSPEED', 128, 92, 14);
      word(g, 'KNOTS', 128, 164, 14);
      needle(g, kias(m.f.ias / KT), 104);
    },
    { rate: 4, ring: '#111415' },
  );
  gauge(pit, Q, 690, 262, T0, 0.078, altimeter, { rate: 5, ring: '#111415' });
  {
    const c = on(Q, 776, 262, 0.003);
    pit.screen(c.x, c.y, c.z, T0, 0.064, 0.07, 200, chrono, { rate: 15, bezel: '#0f1213' });
  }
  Q.knob(730, 300, 5, '', {
    turn: (d) => sim.do('baro', -d),
    push: () => sim.do('std'),
    at: () => s.baro * 0.2,
    id: 'baro',
    tip: '氣壓撥定',
  }).text(690, 312, 'BARO: TURN KNOB', 3);
  {
    const lit = (t: string, f: () => boolean) => () => [t, f() ? GREEN : '#8d9598'],
      X = [686, 724, 762, 800, 838];
    Q.box(664, 322, 194, 84, 'FLIGHT CONTROL HOLD');
    (
      [
        ['AP', () => ap.on, 'ap', 'ap', '自動駕駛'],
        ['SPD', () => ap.thr, 'athr', 'athr', '速度保持：機頭自動調整，維持選定的速度'],
        ['HDG', () => ap.on && ap.lat === 'HDG', 'hdgMode', 'hdg', '自動駕駛 HDG'],
        ['NAV', () => ap.on && ap.lat === 'NAV', 'navMode', 'lnav', '沿航路飛'],
        ['ALT', () => ap.on && ap.vert === 'ALT', 'level', 'level', '自動駕駛 ALT'],
      ] as any[]
    ).forEach(([t, g, k, id, tip], i) => Q.key(X[i], 340, '', lit(t, g), () => sim.do(k), { w: 31, h: 14, face: KEY, id, tip }));
    Q.key(
      686,
      384,
      '',
      lit('APPR', () => ap.appr || ap.gs),
      () => sim.do('appr'),
      { w: 31, h: 14, face: KEY, id: 'appr', tip: '進場' },
    ).key(
      724,
      384,
      '',
      lit('HOVER', () => !!sim.hovering),
      () => sim.do('hover'),
      { w: 31, h: 14, face: KEY, id: 'hover', tip: '自動懸停' },
    );
    const kn = (x: number, t: string, turn, at, tip: string, read) =>
      Q.knob(x, 390, 6, '', { turn, at, tip, c: '#2b2f31' }).lcd(x, 368, 32, 10, read, { c: GREEN, size: 8 }).text(x, 401, t, 2.8);
    kn(
      764,
      'SPD',
      (d) => sim.do('selSpd', -d),
      () => ap.sel.spd * 0.2,
      '速度設定',
      () => String(Math.round(ap.sel.spd / KT)),
    );
    kn(
      801,
      'HDG',
      (d) => sim.do('selHdg', -d),
      () => ap.sel.hdg,
      '航向設定',
      () => String(Math.round((ap.sel.hdg / DEG + 360) % 360)).padStart(3, '0'),
    );
    kn(
      838,
      'ALT',
      (d) => sim.do('selAlt', -d),
      () => ap.sel.alt * 0.01,
      '高度設定',
      () => String(Math.round(ap.sel.alt / FT / 100) * 100),
    );
  }
  Q.key(
    440,
    160,
    '',
    () => ['MAP', GREEN],
    () => sim.key('bigmap'),
    { w: 12, h: 14, face: KEY, tip: '地圖：打開大地圖' },
  ).key(
    440,
    184,
    '',
    () => ['FPL', GREEN],
    () => sim.ui.panel?.('fms'),
    { w: 12, h: 14, face: KEY, tip: '飛行計畫：打開飛行計畫' },
  );
  Q.box(236, 348, 408, 56, 'POWER / ICE');
  [
    ['BATTERY', () => s.bat, flip(s, 'bat'), 'bat', '電瓶'],
    [
      'EXT PWR',
      () => s.ext,
      () => {
        if (F().onGround) s.ext = !s.ext;
      },
      'ext',
      '外部電源',
    ],
    ['MPD PWR', () => s.avionics, flip(s, 'avionics'), 'avionics', '航電總開關'],
    ['EGI', () => s.irsOn, flip(s, 'irsOn'), 'irs', '慣性導航'],
    ['GEN 1', () => s.gen[0], flip(s.gen, 0), 'gen', 'GEN 1 發電機'],
    ['GEN 2', () => s.gen[1], flip(s.gen, 1), 'gen', 'GEN 2 發電機'],
    ['PITOT', () => s.probe, flip(s, 'probe'), 'pitot', '空速管加溫'],
    ['INLET', () => s.engIce[0], () => s.engIce.fill(!s.engIce[0]), 'engIce', '發動機防冰'],
    ['BLADE', () => s.wingIce, flip(s, 'wingIce'), 'wingIce', '旋翼除冰：在雲裡又冷又濕時打開'],
    ['WIPER', () => s.wipers > 0, () => (s.wipers = s.wipers ? 0 : 1), 'wiper', '雨刷'],
    ['STAB', () => s.stab, flip(s, 'stab'), 'stab', '平尾自動控制'],
  ].forEach(([t, g, a, id, tip]: any, i) => Q.toggle(258 + i * 36.5, 382, t, g, a, { id, tip }));

  // ---------- left console: power levers, start switches, keypad; right console: radios
  const side = (k: number) => {
    B.look('#33393b', 24).box(0.235, 0.36, 1.12, k * 0.385, FLOOR, 0.02);
    for (let i = 0; i < 6; i++)
      B.look('#767d80', 1).tube([k * 0.267, FLOOR + 0.3, -0.46 + i * 0.19], [k * 0.264, FLOOR + 0.3, -0.46 + i * 0.19], 0.004, 0.003, 7);
  };
  side(1);
  side(-1);
  const CY = FLOOR + 0.364;
  const K = pit.panel(200, 210, { x: 0.375, y: -0.69, z: 0.475, t: 52 }, { bg: '#24282a', ppm: 3.6, name: '鍵盤' });
  K.lcd(100, 20, 168, 16, () => (s.dc && s.avionics ? `SQK ${sim.squawk ?? '2000'}   ${sim.atc?.standby ?? '121.500'}` : ''), {
    c: GREEN,
    size: 11,
  });
  'ABCDEF123GHIJKL456MNOPQR789STUVWX.0±YZ/*◂▸'
    .split('')
    .forEach(
      (t, i) =>
        i < 42 && K.key(22 + (i % 9) * 19.5, 46 + ((i / 9) | 0) * 19, '', () => [t, WHITE], null, { w: 15, h: 14, face: '#121517' }),
    );
  K.key(40, 150, '', () => ['CLR', WHITE], null, { w: 34, h: 13, face: '#121517' })
    .key(
      100,
      150,
      '',
      () => ['ATC', GREEN],
      () => sim.ui.panel?.('atc'),
      { w: 44, h: 13, face: '#121517', tip: '塔台選單' },
    )
    .key(
      160,
      150,
      '',
      () => ['ENTER', WHITE],
      () => sim.do('swapFreq'),
      { w: 40, h: 13, face: '#121517', tip: '交換頻率' },
    )
    .knob(60, 184, 9, '', { turn: (d) => sim.do('tune', d), at: () => (sim.atc?.dial ?? 0) * 0.3, tip: '調整備用頻率' })
    .text(60, 200, 'TUNE', 3)
    .knob(140, 184, 9, '', { at: () => 0.3 })
    .text(140, 200, 'BRT', 3);
  round(B.look('#24282a', 7), 0.215, 0.2, 0.04, 0.375, -0.82, 0.56, 0.01, 1);
  {
    const A = pit.panel(210, 330, { x: 0.385, y: CY, z: 0.17, t: 90 }, { bg: FACE_, ppm: 3.4, name: '動力桿面板' });
    A.box(6, 8, 198, 206, 'POWER');
    A.text(56, 24, 'ENGINE POWER LEVERS', 4.4);
    for (const i of [0, 1]) {
      const x = i ? 74 : 32;
      A.plate(x - 4, 38, 8, 148, '#000');
      (
        [
          ['OFF', 0],
          ['IDLE', 0.5],
          ['FLY', 1],
        ] as any[]
      ).forEach(([t, v]) => {
        const y = 182 - v * 140;
        if (i) A.text(100, y, t, 5).rule(80, y, 88, y);
        else A.rule(18, y, 26, y);
      });
      let q = 0;
      const L = new Shape();
      L.look('#8b9396', 1).box(0.009, 0.075, 0.014, 0, 0, 0);
      round(L.look('#111415', 4), 0.03, 0.034, 0.04, 0, 0.07, 0, 0.01, 3);
      L.look('#dfe2df', 0).box(0.01, 0.001, 0.012, 0, 0.1035, 0);
      const goal = () => (s.master[i] ? (s.fly[i] ? 1 : 0.5) : 0),
        a = on(A, x, 182, 0),
        b = on(A, x, 42, 0),
        C = a.clone();
      pit.lever(
        L,
        [a.x, a.y + 0.09, a.z],
        function (m) {
          q += clamp(goal() - q, -0.05, 0.05);
          C.lerpVectors(a, b, q);
          m.makeRotationX(-0.3 + q * 0.6).setPosition(C.x, C.y, C.z);
          this.at.set(C.x, C.y + 0.09, C.z);
        },
        { tip: `${i + 1} 號動力桿：OFF、IDLE、FLY 輪流切換`, act: () => sim.do('pcl', i), id: 'master' + i, r: 0.032 },
      );
      A.key(
        i ? 182 : 140,
        70,
        `START ${i + 1}`,
        () => [s.starting[i] ? 'ON' : 'PUSH', s.starting[i] ? AMBER : WHITE],
        () => sim.do('starter', i),
        { w: 28, h: 18, id: 'start' + i, face: '#121517', tip: `${i + 1} 號發動機起動鈕：要先有 APU 的壓縮空氣` },
      );
    }
    A.key(
      140,
      118,
      'APU',
      () => [s.apu > 0.95 ? 'ON' : s.apuStart ? `${Math.round(s.apu * 100)}%` : 'START', s.apu > 0.95 ? GREEN : s.apuStart ? AMBER : WHITE],
      () => {
        if (s.apuStart && s.apu < 0.95 && s.dc) return sim.note(`APU 正在啟動 ${Math.round(s.apu * 100)}%`, false, 1600);
        const v = !s.apuMaster;
        s.apuMaster = s.apuStart = s.apuBleed = v;
        sim.note(v ? 'APU 啟動中，大約 22 秒' : 'APU 關閉', false, 2000);
      },
      { w: 28, h: 18, id: 'apuStart', face: '#121517', guard: true, tip: 'APU 控制：打開就會自動啟動' },
    );
    A.toggle(182, 122, 'APU GEN', () => s.apuGen, flip(s, 'apuGen'), { id: 'apuGen', tip: 'APU GEN' })
      .toggle(140, 170, 'APU AIR', () => s.apuBleed, flip(s, 'apuBleed'), { id: 'apuBleed', tip: 'APU BLEED' })
      .key(
        182,
        172,
        'RTR / PARK BRK',
        () => (F().controls.park ? ['SET', AMBER] : ['OFF', '#8b9396']),
        () => sim.do('park'),
        { w: 30, h: 20, id: 'park', face: '#121517', tip: '停機煞車' },
      );
    A.box(6, 226, 94, 96, 'FUEL')
      .toggle(
        30,
        266,
        'BOOST',
        () => s.pumps[0],
        () => s.pumps.fill(!s.pumps[0]),
        { id: 'pumps', tip: '燃油增壓泵' },
      )
      .toggle(74, 266, 'XFEED', () => false, null)
      .lcd(53, 304, 60, 14, () => `${Math.round((F().fuel * 2.2046) / 10) * 10} LB`, { c: GREEN, size: 9 })
      .box(110, 226, 94, 96, 'INT LIGHTS')
      .knob(134, 262, 7, 'PRIMARY', {
        turn: (d) => (LT.panel = clamp(LT.panel - d * 0.1, 0, 1)),
        at: () => LT.panel * 4 - 2,
        tip: '面板亮度',
      })
      .knob(180, 262, 7, 'FLOOD', {
        turn: (d) => (LT.flood = clamp(LT.flood - d * 0.1, 0, 1)),
        at: () => LT.flood * 4 - 2,
        id: 'flood',
        tip: '泛光燈',
      })
      .toggle(157, 304, 'NVG', () => false, null);
  }
  {
    const C = pit.panel(210, 330, { x: -0.385, y: CY, z: 0.17, t: 90 }, { bg: FACE_, ppm: 3, name: '通訊面板' });
    C.box(6, 8, 198, 128, 'COMM');
    ['VHF', 'UHF', 'FM1', 'FM2', 'HF', 'ICS', 'ADF', 'IFF', 'RLWR', 'ATA', 'VCR', 'MSTR'].forEach((t, i) =>
      C.knob(32 + (i % 4) * 49, 34 + ((i / 4) | 0) * 38, 7, t, { at: () => Math.sin(i * 2.3), c: '#2b2f31' }),
    );
    C.box(6, 148, 198, 70, 'EMERGENCY')
      .key(40, 184, 'GUARD', () => ['PUSH', WHITE], null, { w: 34, h: 16, face: '#121517' })
      .key(
        105,
        184,
        'XPNDR',
        () => ['IDENT', GREEN],
        () => sim.do('ident'),
        { w: 34, h: 16, face: '#121517', tip: '應答機識別' },
      )
      .key(170, 184, 'HYD', () => [(s.fail as any).hyd ? 'LOW' : 'NORM', (s.fail as any).hyd ? RED : GREEN], null, {
        w: 34,
        h: 16,
        face: '#121517',
      })
      .box(6, 230, 198, 92, 'ECS');
    [
      ['VENT', 0.4],
      ['TEMP', -0.6],
      ['AIR', 1.1],
    ].forEach(([t, v]: any, i) => C.knob(42 + i * 62, 276, 9, t, { at: () => v, c: '#2b2f31' }));
    const N = pit.panel(180, 150, { x: -0.375, y: -0.715, z: 0.52, t: 42 }, { bg: '#24282a', ppm: 2.6, name: '備用面板' });
    N.box(6, 8, 168, 60, 'BACKUP CTRL');
    ['BUCS', 'SAS P', 'SAS R', 'SAS Y'].forEach((t, i) => N.toggle(30 + i * 40, 42, t, () => true, null));
    N.box(6, 80, 168, 62, 'CHECKLIST').text(90, 104, 'NR 101%  TGT 867  TRQ 100', 5).text(90, 122, 'VNE 197 KT', 5);
    round(B.look('#24282a', 7), 0.2, 0.16, 0.03, -0.375, -0.82, 0.58, 0.01, 1);
  }
  // centre pedestal below the displays, between the pilot's legs
  {
    round(B.look('#2c3032', 7), 0.21, 0.42, 0.1, 0, FLOOR, 0.7, 0.01, 1);
    const C = pit.panel(190, 150, { x: 0, y: -0.785, z: 0.64, t: 8 }, { bg: FACE_, ppm: 2.8, name: '中央下方' });
    C.box(6, 8, 178, 62, 'TAIL WHEEL / NVS')
      .toggle(36, 42, 'T WHEEL', () => F().gs > 12, null, { on: 'LOCK', off: 'UNLK' })
      .toggle(95, 42, 'NVS', () => false, null, { on: 'NORM' })
      .toggle(154, 42, 'ACQ', () => false, null)
      .box(6, 82, 178, 60, 'STABILATOR')
      .lcd(95, 112, 60, 16, () => `${Math.round(clamp(35 - (F().ias / KT - 30) * 0.6, -5, 35))}°`, { c: GREEN, size: 12 });
    for (const k of [1, -1]) round(B.look('#1c1f21', 7), 0.012, 0.5, 0.3, k * 0.255, FLOOR, 0.72, 0.004, 1);
  }

  // ---------- seat edges in view, cyclic, collective, pedals
  round(B.look('#3b4038', 8), 0.44, 0.1, 0.46, 0, -0.8, 0.05, 0.04, 3);
  round(B, 0.42, 0.62, 0.08, 0, -0.72, -0.22, 0.03, 3);
  round(B.look('#2b2f31', 0), 0.5, 0.1, 0.5, 0, -0.88, 0.02, 0.015, 1);
  {
    const SHORT = V(1, 0.8, 1),
      C = new Shape();
    pipe(
      C.look('#2a2e30', 0),
      [
        [0, 0, 0],
        [0, 0.16, 0.05],
        [0, 0.34, 0.04],
        [0, 0.46, -0.02],
        [0, 0.5, -0.03],
      ],
      0.017,
      { sides: 12, steps: 5 },
    );
    pipe(
      C.look('#131618', 4),
      [
        [0, 0.48, -0.03],
        [0, 0.55, -0.028],
        [0, 0.62, -0.04],
        [0, 0.67, -0.052],
      ],
      0.024,
      { sides: 16, steps: 5 },
    );
    round(C, 0.056, 0.05, 0.052, 0, 0.665, -0.056, 0.014, 3);
    round(C, 0.052, 0.012, 0.058, 0, 0.475, -0.03, 0.005, 2);
    for (const [x, y, c] of [
      [-0.015, 0.706, '#4a5053'],
      [0.015, 0.702, '#8b9396'],
      [0, 0.69, '#4a5053'],
    ] as any[])
      C.look(c, 0).tube([x, y, -0.08], [x, y + 0.004, -0.093], 0.007, 0.006, 12);
    C.look('#c22a1c', 0).tube([0.018, 0.655, -0.08], [0.02, 0.655, -0.09], 0.006, 0.005, 12);
    round(B.look('#17191b', 8), 0.16, 0.06, 0.18, 0, FLOOR, 0.42, 0.03, 2);
    pit.lever(
      C,
      [0, -0.55, 0.38],
      (m, c) =>
        m
          .makeRotationFromEuler(new THREE.Euler(-0.02 - c.pitch * 0.1, 0, c.roll * 0.11))
          .scale(SHORT)
          .setPosition(0, FLOOR + 0.03, 0.42),
      { tip: '操縱盤：迴旋桿，往哪邊推，旋翼就往哪邊拉。用 WASD 或搖桿操作；紅鈕切斷自動駕駛', act: () => sim.do('apOff'), r: 0.06 },
    );
    const J = new Shape(),
      x = 0.235,
      y = FLOOR + 0.34;
    J.look('#6f767a', 1)
      .tube([0, 0, 0], [0, 0, 0.3], 0.013, 0.013, 12)
      .look('#131618', 4)
      .tube([0, 0, 0.26], [0, 0, 0.4], 0.021, 0.021, 16);
    round(J, 0.06, 0.048, 0.078, 0, -0.022, 0.43, 0.012, 3);
    J.look('#c22a1c', 0)
      .tube([0.016, 0.026, 0.44], [0.016, 0.033, 0.44], 0.005, 0.005, 10)
      .look('#8f979b', 1)
      .tube([-0.014, 0.026, 0.42], [-0.014, 0.036, 0.42], 0.004, 0.003, 8)
      .tube([0, 0.026, 0.455], [0, 0.034, 0.455], 0.007, 0.006, 12);
    let v = 0;
    pit.lever(
      J,
      [x, -0.6, 0.2],
      function (m, c) {
        v += clamp((c.throttle ?? 0) - v, -0.04, 0.04);
        const a = 0.08 + v * 0.36;
        m.makeRotationX(-a).setPosition(x, y, -0.18);
        this.at.set(x, y + Math.sin(a) * 0.42, -0.18 + Math.cos(a) * 0.42);
      },
      {
        tip: '集體桿：上下拖曳，或用 Shift／F。放在中間會保持高度，提起爬升，放下下降',
        drag: (d) => sim.do('thrust', d),
        id: 'throttle',
        r: 0.06,
        grab: 'thrust',
      },
    );
    for (const q of [1, -1]) {
      const D = new Shape();
      round(D.look('#3d4447', 0), 0.1, 0.15, 0.014, 0, 0, 0, 0.006, 1);
      for (let i = 0; i < 5; i++) D.look('#6e757a', 1).box(0.085, 0.004, 0.003, 0, 0.02 + i * 0.026, -0.009);
      D.look('#5b6266', 0).tube([0, 0, 0.01], [0, -0.12, 0.05], 0.012, 0.012, 8);
      pit.lever(D, [q * 0.175, -0.95, 0.85], (m, c) =>
        m.makeRotationX(0.42).setPosition(q * 0.175, FLOOR + 0.15, 0.86 + q * (c.yaw ?? 0) * 0.05),
      );
    }
  }
  // helmet sight sensors on the frame and a mirror
  for (const k of [1, -1]) {
    round(B.look('#1a1d1f', 7), 0.07, 0.05, 0.09, k * 0.33, 0.1, -0.1, 0.01, 2);
    round(B.look('#17191b', 0), 0.1, 0.045, 0.012, k * 0.27, eave(2.1) - EY - 0.05, 0.62, 0.006, 2);
  }
  round(B.look('#9fb0b8', 1), 0.088, 0.035, 0.002, 0.27, eave(2.1) - EY - 0.045, 0.612, 0.004, 1);

  // ---------- the rotor overhead
  const up = [0, HUB[1] - EY, HUB[2] - EZ],
    M0 = new THREE.Matrix4(),
    M1 = new THREE.Matrix4(),
    rotor = (shape: Shape, opts, show, put) => {
      const part = new THREE.Matrix4(),
        mesh = pit.mesh(shape, undefined, part, opts);
      mesh.renderOrder = 4;
      mesh.userData.clear = true;
      pit.levers.push({
        part,
        mesh,
        at: V(0, 9, 0),
        r: 0,
        drive: (m) => {
          const q = sim.f,
            yes = show(q);
          mesh.visible = yes;
          if (yes) put(m, q);
        },
      });
    },
    disc = (m, q) =>
      m
        .makeTranslation(up[0], up[1], up[2])
        .multiply(M0.makeRotationX(type.mast * DEG))
        .multiply(M1.makeRotationFromEuler(new THREE.Euler(-(q.controls.pitch ?? 0) * 0.055, 0, (q.controls.roll ?? 0) * -0.045))),
    cone = (q) => (q.coning ?? 0) * clamp(q.nr ** 2, 0, 1) - 0.028 * (1 - clamp(q.nr * 1.6, 0, 1));
  rotor(
    smearOf(4, 0.75, 7.315, 0.42, true, { tone: '#1d2022', kind: 0 }),
    SMEAR(0.12),
    (q) => q.nr > 0.34,
    (m, q) =>
      disc(m, q)
        .multiply(M0.makeRotationY(q.azimuth))
        .multiply(M1.makeScale(1, Math.max(0.02, cone(q) * 7.315), 1)),
  );
  for (let i = 0; i < 4; i++)
    rotor(
      bladeOf({ r0: 0.42, r1: 6.98, c: 0.533, twist: 9, sweep: 0.2, tone: '#26292a' }, (n) => Math.max(3, n >> 1)),
      {},
      (q) => q.nr <= 0.34,
      (m, q) =>
        disc(m, q)
          .multiply(M0.makeRotationY((q.azimuth ?? 0) + i * HALF))
          .multiply(M1.makeTranslation(0.335, 0, 0))
          .multiply(M0.makeRotationZ(cone(q))),
    );
}
