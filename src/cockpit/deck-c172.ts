// Cessna 172S with the G1000 suite: two display units with their bezels, audio panel, stand-by dials, rocker switches,
// circuit breakers, push-pull controls and the flap switch, laid out in millimetres from the left edge of the panel.
import { THREE, KT, FT, DEG, clamp, Shape } from '../core/core';
import * as instrumentsG1000 from './instruments-g1000';
import { round, screw } from './cabin';
import { on, over, gauge, WHITE, GREEN } from './deck';
import type { Cockpit } from './cockpit';
import type { Panel } from './panel';

const MAIN = '#2f3336',
  PLATE = '#1c1f21',
  T = 5;
export const needle = (g: CanvasRenderingContext2D, a: number, l: number, w = 6, c = '#f4f5f1') => {
  g.save();
  g.translate(128, 128);
  g.rotate(a);
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(-w / 2, 16);
  g.lineTo(-w / 2, -l + 14);
  g.lineTo(0, -l);
  g.lineTo(w / 2, -l + 14);
  g.lineTo(w / 2, 16);
  g.fill();
  g.restore();
  g.fillStyle = '#1b1e20';
  g.beginPath();
  g.arc(128, 128, 13, 0, 7);
  g.fill();
};
export const ticks = (g: CanvasRenderingContext2D, n: number, a, long, r = 120) => {
  g.strokeStyle = '#f4f5f1';
  for (let i = 0; i <= n; i++) {
    const q = a(i),
      k = long(i);
    g.lineWidth = k ? 4 : 2;
    g.beginPath();
    g.moveTo(128 + Math.sin(q) * r, 128 - Math.cos(q) * r);
    g.lineTo(128 + Math.sin(q) * (r - (k ? 18 : 10)), 128 - Math.cos(q) * (r - (k ? 18 : 10)));
    g.stroke();
  }
};
export const word = (g, t: number | string, x: number, y: number, s: number, c = '#f4f5f1') => {
  g.fillStyle = c;
  g.font = `700 ${s}px Arial`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t, x, y);
};

/** Airspeed dial with its coloured arcs, 40 to 180 knots. */
function airspeed(g: CanvasRenderingContext2D, m) {
  const A = (v: number) => 0.35 + ((clamp(v, 30, 180) - 40) / 140) * 5.35,
    arc = (a: number, b: number, r: number, w: number, c: string) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.arc(128, 128, r, A(a) - 1.5708, A(b) - 1.5708);
      g.stroke();
    };
  arc(40, 85, 100, 6, '#f4f5f1');
  arc(48, 129, 109, 9, '#39c45c');
  arc(129, 163, 109, 9, '#f2c230');
  arc(162, 164.5, 107, 26, '#e23a2c');
  ticks(
    g,
    28,
    (i) => A(40 + i * 5),
    (i: number) => i % 2 === 0,
  );
  for (let v = 40; v <= 160; v += 20) word(g, v, 128 + Math.sin(A(v)) * 78, 128 - Math.cos(A(v)) * 78, 22);
  word(g, 'AIRSPEED', 128, 92, 13);
  word(g, 'KNOTS', 128, 166, 14);
  needle(g, A(m.f.ias / KT), 104);
}
/** Vacuum attitude dial. */
export function attitude(g: CanvasRenderingContext2D, m) {
  const f = m.f,
    up = m.f.pitch ?? 0;
  g.save();
  g.beginPath();
  g.arc(128, 128, 104, 0, 7);
  g.clip();
  g.translate(128, 128);
  g.rotate(-(f.bank ?? f.roll ?? 0));
  const d = (up / DEG) * 3;
  g.fillStyle = '#2f86cf';
  g.fillRect(-150, -300 + d, 300, 300);
  g.fillStyle = '#6b4526';
  g.fillRect(-150, d, 300, 300);
  g.fillStyle = '#fff';
  g.fillRect(-150, d - 1.5, 300, 3);
  for (const p of [-20, -10, 10, 20]) g.fillRect(-p * 1.2, d - p * 3 - 1, p * 2.4, 2);
  g.restore();
  g.save();
  g.translate(128, 128);
  g.rotate(-(f.bank ?? f.roll ?? 0));
  g.strokeStyle = '#fff';
  for (const a of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) {
    g.save();
    g.rotate(a * DEG);
    g.lineWidth = a % 30 ? 2 : 4;
    g.beginPath();
    g.moveTo(0, -122);
    g.lineTo(0, -106);
    g.stroke();
    g.restore();
  }
  g.restore();
  g.fillStyle = '#ff9d2e';
  g.beginPath();
  g.moveTo(128, 30);
  g.lineTo(120, 46);
  g.lineTo(136, 46);
  g.fill();
  g.fillRect(56, 126, 44, 5);
  g.fillRect(156, 126, 44, 5);
  g.beginPath();
  g.arc(128, 128, 5, 0, 7);
  g.fill();
  g.fillStyle = '#17191b';
  g.beginPath();
  g.moveTo(84, 230);
  g.lineTo(108, 168);
  g.lineTo(148, 168);
  g.lineTo(172, 230);
  g.fill();
}
/** Three-pointer altimeter with the pressure window. */
export function altimeter(g: CanvasRenderingContext2D, m) {
  const h = m.f.altitude / FT;
  ticks(
    g,
    50,
    (i) => (i / 50) * 6.2832,
    (i: number) => i % 5 === 0,
  );
  for (let i = 0; i < 10; i++) word(g, i, 128 + Math.sin(i * 0.62832) * 84, 128 - Math.cos(i * 0.62832) * 84, 26);
  word(g, 'ALT', 128, 86, 14);
  g.fillStyle = '#000';
  g.fillRect(158, 116, 50, 24);
  word(g, (m.sys.baro / 33.864).toFixed(2), 183, 129, 17);
  needle(g, (h / 10000) * 6.2832, 56, 14);
  needle(g, (h / 1000) * 6.2832, 104, 7);
}

/** Rocker switch: a frame and a cap that tips either way. */
function rocker(
  pit: Cockpit,
  P: Panel,
  x: number,
  y: number,
  label: string,
  get,
  act,
  { id, c = '#0f1112', tip, w = 0.0125, h = 0.024 }: any = {},
) {
  const b = over(pit, P, x, y);
  round(b.look('#0a0b0c', 0), w + 0.004, h + 0.004, 0.003, 0, -h / 2 - 0.002, 0.001, 0.0012, 1);
  b.pop();
  const S = new Shape();
  round(S.look(c, 0), w, h, 0.007, 0, -h / 2, 0.003, 0.0012, 1);
  S.look('#f1f2ee', 0).box(w * 0.5, 0.0012, 0.0004, 0, h * 0.32, 0.0067);
  S.look('#8f1d14', 0).box(w * 0.5, 0.0012, 0.0004, 0, -h * 0.34, 0.0067);
  const base = P.m.clone().multiply(new THREE.Matrix4().makeTranslation((x - P.w / 2) / 1000, (P.h / 2 - y) / 1000, 0.002)),
    at = on(P, x, y, 0.006);
  let v = get() ? 1 : -1,
    q = new THREE.Matrix4();
  pit.lever(
    S,
    at.toArray(),
    (m) => {
      v += clamp((get() ? 1 : -1) - v, -0.4, 0.4);
      m.copy(base).multiply(q.makeRotationX(-v * 0.2));
    },
    { tip: tip ?? label.replace('\n', ' '), act, id, r: 0.013 },
  );
  if (label) P.text(x, y - 18.5 - (label.includes('\n') ? 1.4 : 0), label, 3);
}

/** Lays out the Cessna 172 cockpit. */
export function c172(pit: Cockpit) {
  const { body: B, sim } = pit,
    s = sim.sys,
    L = s.lights,
    ap = sim.ap,
    flip = (o, k: number | string) => () => {
      o[k] = !o[k];
    },
    W0 = () => ['', '', ''];
  const X = (mm: number) => (500 - mm) / 1000,
    wide = (w: number, h: number, X0: number, y: number, z: number, o: { bg: string; name: string; ppm: number }) =>
      pit.panel(w, h, { x: X(X0), y, z, t: T }, o);
  // Upper board behind the units
  const U = wide(1000, 206, 500, -0.285, 0.577, { bg: MAIN, name: '儀表板', ppm: 1.8 });
  U.unit([1, 1, 999, 205], { cams: [], z: 0.001 });
  for (const [x, k] of [
    [42, 1],
    [958, -1],
  ]) {
    const b = over(pit, U, x, 66);
    b.look('#101213', 0)
      .lathe(
        [
          [0, 0.033],
          [0.012, 0.031],
          [0.014, 0.024],
          [0.004, 0.02],
        ],
        30,
      )
      .look('#050606', 0)
      .tube([0, 0, 0.001], [0, 0, 0.002], 0.021, 0.021, 20)
      .look('#2a2e30', 0);
    for (const y of [-0.012, -0.004, 0.004, 0.012]) b.box(0.036, 0.002, 0.008, 0, y, 0.004);
    b.pop();
    U.text(x, 108, 'AIR', 3);
  }
  for (const x of [8, 992]) for (const y of [8, 100, 198]) (screw(over(pit, U, x, y), 0, 0, 0.002, 0.0032), B.pop());
  // Hour meter, emergency beacon, limits
  U.plate(742, 26, 96, 40, '#101213')
    .text(790, 33, 'HOBBS HOURS', 3)
    .lcd(790, 50, 56, 14, () => (1204.6 + (s.minutes ?? 0) / 60).toFixed(1).padStart(7, '0'), { c: '#f1f2ee', size: 11 });
  U.plate(852, 26, 62, 40, '#101213')
    .text(883, 33, 'ELT', 3.4)
    .toggle(883, 50, '', () => false, null, { on: '', off: '', tip: '緊急定位發報機' })
    .text(867, 50, 'ON', 2.8)
    .text(900, 50, 'ARM', 2.8);
  U.plate(742, 86, 172, 86, '#e3e2da');
  U.ink = '#17191a';
  U.text(828, 95, 'AIRSPEEDS  KIAS', 4.2).rule(748, 101, 908, 101);
  [
    ['VS0', '40', 'VX', '62'],
    ['VS1', '48', 'VY', '74'],
    ['VFE', '85', 'VA', '105'],
    ['VNO', '129', 'VNE', '163'],
    ['VR', '55', 'VREF', '65'],
  ].forEach((r, i) => r.forEach((t, j) => U.text([758, 804, 840, 896][j], 111 + i * 12, t, 5, U.ink, j % 2 ? 'right' : 'left')));
  U.ink = null;
  U.text(42, 142, 'ALT STATIC AIR', 2.8).text(42, 180, 'PULL ON', 2.6);
  {
    const b = over(pit, U, 42, 160);
    b.look('#c9ced1', 1)
      .tube([0, 0, 0], [0, 0, 0.012], 0.003, 0.003, 10)
      .look('#141617', 0)
      .tube([0, 0, 0.012], [0, 0, 0.022], 0.008, 0.0075, 20);
    b.pop();
  }
  // Display units
  const unit = (mm: number, draw, name: string, mfd: boolean) => {
    const D = wide(290, 197, mm, -0.2855, 0.562, { bg: PLATE, name, ppm: 4.4 });
    D.unit([0, 0, 290, 197], { cams: [], z: 0.0016 });
    const b = over(pit, D, 145, 98.5);
    round(b.look('#131516', 0), 0.292, 0.199, 0.018, 0, -0.0995, -0.0095, 0.004, 1);
    round(b.look('#050606', 0), 0.219, 0.157, 0.003, 0, -0.07, 0.0007, 0.002, 1);
    for (const x of [-0.139, 0.139]) for (const y of [-0.092, 0.092]) screw(b, x, y, 0.0018, 0.0026);
    b.pop();
    const c = on(D, 145, 90, 0.0032);
    pit.screen(
      c.x,
      c.y,
      c.z,
      T,
      0.212,
      0.15,
      1024,
      (g, m, w, h) => {
        g.save();
        g.scale(w / 640, h / 420);
        draw(g, m);
        g.restore();
      },
      { rate: mfd ? 5 : 1, flat: true },
    );
    const kn = (x: number, y: number, l: string, o) => D.knob(x, y, 7.4, '', { c: '#1a1d1f', ...o }).text(x, y - 11.2, l, 2.7),
      key = (x: number, y: number, t, o: any = {}) =>
        D.key(x, y, '', o.f ?? (() => ['', '', t, WHITE]), o.act ?? null, { w: 14, h: 7.4, ...o }),
      vol = { at: () => 0.6, turn: () => {} };
    D.text(145, 7.5, 'GARMIN', 4.4, '#c9ced0');
    kn(19, 19, 'VOL  ID', vol);
    key(33, 34, '⇄', { w: 9, h: 6, tip: '交換導航頻率' });
    kn(19, 50, 'NAV', vol);
    kn(19, 79, 'HDG', { turn: (d) => sim.do('selHdg', -d), push: () => sim.do('hdgMode'), at: () => ap.sel.hdg, tip: '航向設定' });
    kn(19, 163, 'ALT', { turn: (d) => sim.do('selAlt', -d), push: () => sim.do('altMode'), at: () => ap.sel.alt * 0.01, tip: '高度設定' });
    kn(271, 19, 'VOL  SQ', vol);
    key(257, 34, '⇄', { w: 9, h: 6, act: () => sim.do('swapFreq'), tip: '交換通訊頻率' });
    kn(271, 50, 'COM', { turn: (d) => sim.do('tune', d), push: () => sim.do('swapFreq'), at: () => 0, tip: '調整備用頻率，點一下交換' });
    kn(271, 79, 'CRS  BARO', {
      turn: (d) => sim.do('baro', -d),
      push: () => sim.do('std'),
      at: () => s.baro * 0.2,
      id: mfd ? undefined : 'baro',
      tip: '氣壓撥定',
    });
    kn(271, 106, 'RANGE', {
      turn: (d) => {
        const R = [5, 10, 20, 40, 80, 160];
        s.range = R[clamp(R.indexOf(s.range) + (d > 0 ? 1 : -1), 0, 5)];
      },
      tip: '地圖範圍',
    });
    [
      ['D→', 'MENU'],
      ['FPL', 'PROC'],
      ['CLR', 'ENT'],
    ].forEach((r, i) =>
      r.forEach((t, j) =>
        key(263.2 + j * 15.6, 121 + i * 9.4, t, {
          act: t === 'D→' ? () => sim.do('navMode') : null,
          tip: t === 'D→' ? '直飛：沿航路飛' : t,
          w: 13.4,
        }),
      ),
    );
    kn(271, 163, 'FMS', { at: () => 0.4 });
    if (mfd) {
      const lit = (t, f) => () => ['', '', t, f() ? GREEN : WHITE];
      [
        ['AP', 'ap', () => ap.on],
        ['FD', 'fdT', () => ap.fd],
        ['HDG', 'hdgMode', () => ap.lat === 'HDG' && ap.on],
        ['ALT', 'level', () => ap.vert === 'ALT' && ap.on],
        ['NAV', 'navMode', () => ap.lat === 'NAV'],
        ['VNV', null, () => false],
        ['APR', 'appr', () => ap.gs || ap.appr],
        ['BC', null, () => false],
        ['VS', 'vsMode', () => ap.vert === 'VS'],
        ['UP', 1, () => false],
        ['FLC', 'altMode', () => ap.vert === 'CLB' || ap.vert === 'DES'],
        ['DN', -1, () => false],
      ].forEach(([t, k, f], i) =>
        key(11.2 + (i % 2) * 15.6, 95 + ((i / 2) | 0) * 9.4, t, {
          f: lit(t, f),
          act: typeof k === 'number' ? () => sim.do('selVs', k) : k ? () => sim.do(k as any) : null,
          w: 13.4,
          id: { ap: 'ap', fdT: 'fd', appr: 'appr', navMode: 'lnav' }[k as any],
          tip: '自動駕駛 ' + t,
        }),
      );
    }
    for (let i = 0; i < 12; i++)
      D.key(46.5 + i * 18, 184, '', () => ['', '', '▲', '#8d9396'], i === 11 ? () => sim.do('chime') : null, {
        w: 12,
        h: 6.6,
        tip: '螢幕軟鍵',
      });
  };
  unit(228, instrumentsG1000.g1000pfd, 'PFD 主飛行顯示器', false);
  unit(558, instrumentsG1000.g1000mfd, 'MFD 多功能顯示器', true);
  // Audio panel between them
  {
    const A = wide(37, 197, 393, -0.2855, 0.562, { bg: PLATE, name: '音訊面板', ppm: 5 });
    A.unit([0, 0, 37, 197], { cams: [], z: 0.0016 });
    const b = over(pit, A, 18.5, 98.5);
    round(b.look('#131516', 0), 0.038, 0.199, 0.018, 0, -0.0995, -0.0095, 0.003, 1);
    b.pop();
    [
      ['COM1', 'MIC'],
      ['COM2', 'MIC'],
      ['COM3', 'MIC'],
      ['1/2', 'TEL'],
      ['PA', 'SPKR'],
      ['MKR', 'HI'],
      ['DME', 'NAV1'],
      ['ADF', 'NAV2'],
      ['AUX', 'MAN'],
      ['ICS', 'PLAY'],
    ].forEach((r, i) =>
      r.forEach((t, j) =>
        A.key(10.2 + j * 16.6, 11 + i * 11.6, '', () => ['', '', t, i === 0 || (i === 4 && j) ? GREEN : WHITE], null, {
          w: 14.6,
          h: 8,
          tip: '音訊 ' + t,
        }),
      ),
    );
    A.text(18.5, 128, 'PILOT    COPLT', 2.4)
      .knob(18.5, 141, 8.5, '', { at: () => 0.3, c: '#1a1d1f' })
      .text(18.5, 154, 'VOL / SQ', 2.4)
      .key(18.5, 178, '', () => ['DISPLAY', WHITE, 'BACKUP', WHITE], null, {
        w: 24,
        h: 14,
        cover: undefined,
        face: '#7e1d15',
        tip: '顯示器備援',
      });
  }
  // Lower board: switches, stand-by dials, breakers, engine controls, glove box
  const P = wide(1000, 178, 500, -0.4785, 0.572, { bg: MAIN, name: '開關與發動機控制', ppm: 3 });
  P.unit([1, 1, 366, 177], { cams: [], z: 0.0016 })
    .unit([368, 1, 712, 177], { cams: [], z: 0.0016 })
    .unit([714, 1, 999, 177], { cams: [], z: 0.0016 });
  P.knob(40, 36, 11, 'MAGNETOS', {
    push: () => {
      if (sim.f.engines[0].run) s.magneto = 0;
      else sim.do('starter');
    },
    at: () => (s.starting[0] ? 1.75 : s.magneto ? 0.95 : -1.2),
    legends: [
      ['OFF', -68],
      ['R', -28],
      ['L', 14],
      ['BOTH', 54],
      ['START', 100],
    ],
    id: 'start',
    bar: 1,
    c: '#8f979b',
    gap: 1,
    tip: '點火鑰匙：點一下啟動或關閉',
  });
  P.text(97, 13, 'MASTER', 3.2);
  rocker(pit, P, 90, 36, '', () => s.gen[0], flip(s.gen, 0), { c: '#a3261b', tip: 'MASTER ALT 發電機' });
  rocker(pit, P, 104, 36, '', () => s.bat, flip(s, 'bat'), { c: '#a3261b', id: 'bat', tip: 'MASTER BAT 電瓶' });
  P.text(90, 53, 'ALT', 2.8).text(104, 53, 'BAT', 2.8);
  P.text(131, 13, 'AVIONICS', 3.2);
  rocker(pit, P, 131, 36, '', () => s.avionics, flip(s, 'avionics'), { id: 'avionics', w: 0.02, tip: '航電總開關' });
  P.text(125, 53, 'BUS 1', 2.4).text(138, 53, 'BUS 2', 2.4);
  P.rule(150, 12, 150, 56);
  [
    ['BCN', L, 'beacon', '防撞燈'],
    ['LAND', L, 'landing', '落地燈'],
    ['TAXI', L, 'taxi', '滑行燈'],
    ['NAV', L, 'nav', '航行燈'],
    ['STROBE', L, 'strobe', '頻閃燈'],
    ['PITOT\nHEAT', s, 'probe', '空速管加溫', 'pitot'],
    ['FUEL\nPUMP', s.pumps, 0, '輔助燃油泵', 'pumps'],
  ].forEach(([t, o, k, tip, id], i) => rocker(pit, P, 166 + i * 20 + (i > 4 ? 6 : 0), 36, t, () => o[k], flip(o, k), { id: id ?? k, tip }));
  P.text(206, 53, 'LIGHTS', 2.8);
  P.knob(326, 30, 6, 'STBY IND', { at: () => 0.4, c: '#1a1d1f' })
    .knob(350, 30, 6, 'PEDESTAL', { at: () => 0.4, c: '#1a1d1f' })
    .knob(326, 56, 6, 'AVIONICS', {
      turn: (d) => (L.panel = clamp(L.panel - d * 0.1, 0, 1)),
      at: () => L.panel * 4 - 2,
      c: '#1a1d1f',
      tip: '面板亮度',
    })
    .knob(350, 56, 6, 'FLOOD', {
      turn: (d) => (L.flood = clamp(L.flood - d * 0.1, 0, 1)),
      at: () => L.flood * 4 - 2,
      id: 'flood',
      c: '#1a1d1f',
      tip: '泛光燈',
    });
  {
    const names = [
        'STDBY\nENCDR',
        'ALT\nFLD',
        'WARN',
        'PITOT\nHEAT',
        'NAV\nLTS',
        'TAXI',
        'BCN',
        'LAND',
        'STRB',
        'FLAP',
        'FUEL\nPUMP',
        'PFD',
        'ADC\nAHRS',
        'NAV 1',
        'COM 1',
        'MFD',
        'AUDIO',
        'XPNDR',
        'COM 2',
        'AP',
      ],
      a = [5, 5, 5, 10, 5, 10, 5, 15, 5, 10, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];
    P.box(26, 78, 318, 84, 'CIRCUIT BREAKERS');
    names.forEach((t, i) => {
      const x = 44 + (i % 10) * 31,
        y = 101 + ((i / 10) | 0) * 40,
        b = over(pit, P, x, y);
      b.look('#9aa1a4', 1)
        .tube([0, 0, 0.001], [0, 0, 0.0035], 0.0062, 0.0058, 6)
        .look('#0d0f10', 0)
        .tube([0, 0, 0.0035], [0, 0, 0.008], 0.0045, 0.0042, 16)
        .look('#eef0ec', 0)
        .box(0.0034, 0.0008, 0.0003, 0, 0, 0.0081);
      b.pop();
      P.text(x + 9, y, String(a[i]), 2.6).text(x, y + 13.5, t, 2.7);
    });
  }
  gauge(pit, P, 402, 36, T, 0.053, airspeed, { ring: '#15181a', rate: 3 });
  gauge(pit, P, 466, 36, T, 0.053, attitude, { ring: '#15181a', rate: 2 });
  gauge(pit, P, 530, 36, T, 0.053, altimeter, { ring: '#15181a', rate: 3 });
  P.knob(557, 60, 3.6, '', { turn: (d) => sim.do('baro', -d), at: () => s.baro * 0.2, c: '#1a1d1f', tip: '備用高度表撥定' });
  // Throttle and mixture on their rods, flap switch with its indicator
  const col = (mm: number, y: number) => {
      const b = over(pit, P, mm, y);
      b.look('#c3c9cc', 1)
        .lathe(
          [
            [0.001, 0.0165],
            [0.007, 0.015],
            [0.0085, 0.008],
          ],
          6,
        )
        .look('#2b2f31', 0)
        .tube([0, 0, 0.0085], [0, 0, 0.014], 0.0095, 0.009, 24);
      b.pop();
      return on(P, mm, y);
    },
    rod = (c: string, r: number, vern?: boolean) => {
      const S = new Shape().look('#cfd4d7', 1).tube([0, 0, 0.13], [0, 0, 0], 0.0052, 0.0052, 14);
      if (vern) {
        S.look('#9aa1a4', 1).tube([0, 0, 0.004], [0, 0, -0.004], 0.009, 0.009, 18).look(c, 0);
        const n = 40,
          rr = (i: number) => r * (i % 4 < 2 ? 1 : 0.9);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.2832,
            b = ((i + 1) / n) * 6.2832,
            p = (q: number, k: number, z: number) => [Math.cos(q) * rr(k), Math.sin(q) * rr(k), z];
          S.quad(p(b, i + 1, -0.004), p(a, i, -0.004), p(a, i, -0.022), p(b, i + 1, -0.022));
          S.quad(p(b, i + 1, -0.022), p(a, i, -0.022), [0, 0, -0.0245], [0, 0, -0.0245]);
        }
      } else
        S.look(c, 0)
          .tube([0, 0, 0.002], [0, 0, -0.01], r * 0.72, r, 30)
          .tube([0, 0, -0.01], [0, 0, -0.022], r, r * 0.94, 30)
          .tube([0, 0, -0.022], [0, 0, -0.026], r * 0.94, r * 0.6, 30);
      return S;
    };
  const t0 = col(440, 122),
    m0 = col(512, 122);
  P.text(440, 160, 'THROTTLE', 3.8)
    .text(440, 167, 'PUSH OPEN', 2.6)
    .text(512, 160, 'MIXTURE', 3.8, '#ff8a78')
    .text(512, 167, 'PULL LEAN', 2.6);
  pit.lever(rod('#111314', 0.0205), [t0.x, t0.y, t0.z - 0.06], (m, c) => m.makeTranslation(t0.x, t0.y, t0.z - 0.075 + c.throttle * 0.057), {
    tip: '油門：上下拖曳，或用 Shift／F',
    drag: (d) => sim.do('thrust', d),
    id: 'throttle',
    r: 0.04,
    grab: 'thrust',
  });
  pit.lever(
    rod('#b3231a', 0.0175, true),
    [m0.x, m0.y, m0.z - 0.05],
    (m) => m.makeTranslation(m0.x, m0.y, m0.z - 0.075 + s.mixture * 0.055),
    {
      tip: '混合比：點一下切換富油與切斷，滾輪微調',
      act: () => (s.mixture = s.mixture > 0.5 ? 0 : 1),
      turn: (d) => (s.mixture = clamp(s.mixture - d * 0.1, 0, 1)),
      id: 'mixture',
      r: 0.035,
    },
  );
  {
    P.box(582, 14, 78, 150, 'WING FLAPS');
    const b = over(pit, P, 612, 90);
    round(b.look('#0a0b0c', 0), 0.013, 0.124, 0.004, 0, -0.062, 0.001, 0.003, 1);
    round(b.look('#0a0b0c', 0), 0.006, 0.124, 0.004, -0.0165, -0.062, 0.001, 0.002, 1);
    b.pop();
    [
      ['UP', ''],
      ['10°', '110 KIAS'],
      ['20°', '85 KIAS'],
      ['FULL', '85 KIAS'],
    ].forEach(([t, k], i) => {
      const y = 36 + i * 36;
      P.text(638, y, t, 5, WHITE, 'left')
        .text(638, y + 6, k, 2.5, WHITE, 'left')
        .rule(622, y, 634, y);
    });
    const F = new Shape();
    round(F.look('#f0f0ea', 0), 0.026, 0.011, 0.02, 0, -0.0055, -0.012, 0.003, 2);
    F.look('#c3c9cc', 1).box(0.006, 0.004, 0.02, 0, -0.002, 0.008);
    const at = (i: number) => on(P, 612, 36 + i * 36, 0.008);
    let v = 0;
    pit.lever(
      F,
      on(P, 612, 90, 0.012).toArray(),
      (m, c) => {
        v += clamp(c.flaps - v, -0.2, 0.2);
        const p = at(v);
        m.makeTranslation(p.x, p.y, p.z - 0.008);
      },
      {
        tip: '襟翼開關：點一下放下一段，滾輪收放',
        act: () => sim.do('flapsDown'),
        turn: (d) => sim.do(d > 0 ? 'flapsUp' : 'flapsDown'),
        id: 'flaps',
        r: 0.035,
      },
    );
    const N = new Shape().look('#f4f5f1', 0).quad([0.004, 0.0022, 0], [-0.004, 0, 0], [0.004, -0.0022, 0], [0.004, -0.0022, 0]);
    pit.lever(
      N,
      [9, 9, 9],
      (m) => {
        const p = on(P, 595.5, 36 + sim.f.flap * 36, 0.006);
        m.copy(P.m).setPosition(p);
      },
      {},
    );
  }
  P.text(690, 60, 'CABIN HT', 2.8).text(690, 116, 'CABIN AIR', 2.8);
  for (const y of [44, 100]) {
    const b = over(pit, P, 690, y);
    b.look('#c9ced1', 1)
      .tube([0, 0, 0], [0, 0, 0.014], 0.003, 0.003, 10)
      .look('#141617', 0)
      .tube([0, 0, 0.014], [0, 0, 0.025], 0.0095, 0.009, 24);
    b.pop();
  }
  // Glove box, power socket, parking brake
  {
    const b = over(pit, P, 850, 80);
    round(b.look('#0b0c0d', 0), 0.232, 0.122, 0.003, 0, -0.061, 0.001, 0.008, 1);
    round(b.look('#34383b', 0), 0.228, 0.118, 0.006, 0, -0.059, 0.002, 0.007, 2);
    b.look('#b9bfc2', 1)
      .tube([0, 0.042, 0.005], [0, 0.042, 0.009], 0.009, 0.0085, 24)
      .look('#17191a', 0)
      .box(0.0016, 0.007, 0.0004, 0, 0.0385, 0.0093);
    b.pop();
    P.text(972, 150, '12V 10A', 2.8);
    const q = over(pit, P, 972, 134);
    q.look('#101213', 0).lathe(
      [
        [0, 0.013],
        [0.004, 0.0125],
        [0.005, 0.009],
        [0.001, 0.008],
      ],
      24,
    );
    q.pop();
  }
  const PB = new Shape().look('#1a1c1e', 0).tube([0, 0, 0.1], [0, 0, 0], 0.006, 0.006, 12);
  round(PB.look('#131516', 0), 0.05, 0.015, 0.014, 0, -0.0075, -0.007, 0.004, 2);
  const pb = on(P, 72, 176);
  P.text(72, 168, 'PARKING BRAKE', 2.8);
  pit.lever(
    PB,
    [pb.x, pb.y - 0.02, pb.z - 0.03],
    (m, c) => {
      m.makeRotationZ(c.park ? 1.57 : 0).setPosition(pb.x, pb.y - 0.02, pb.z - 0.02 - (c.park ? 0.04 : 0));
    },
    { tip: '停機煞車', act: () => sim.do('park'), id: 'park', r: 0.035 },
  );
  // Pedestal: trim wheel with its scale, fuel selector, shut-off
  const TW = new Shape().look('#15171a', 0).tube([-0.013, 0, 0], [0.013, 0, 0], 0.08, 0.08, 44);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * 6.2832;
    TW.look('#2f3437', 0)
      .push(0, Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0, a)
      .box(0.025, 0.004, 0.005, 0, -0.002, 0)
      .pop();
  }
  pit.lever(
    TW,
    [0.035, -0.64, 0.46],
    (m, c) => m.makeRotationX((c.trim + (sim.f.trimAlpha ?? 0) * 3) * 12).setPosition(0.035, -0.655, 0.505),
    { tip: '配平輪：滾輪或 [ ] 鍵', turn: (d) => sim.do('trim', d * 0.02), id: 'trim', r: 0.07 },
  );
  const M = pit.panel(74, 96, { x: -0.03, y: -0.655, z: 0.448, t: 8 }, { bg: MAIN, name: '配平指示', ppm: 3.4 });
  M.unit([0, 0, 74, 96], { cams: [], z: 0.001 })
    .text(30, 12, 'NOSE DN', 3.4)
    .text(30, 84, 'NOSE UP', 3.4)
    .text(32, 48, 'TAKE\nOFF', 3.6)
    .rule(8, 20, 8, 76)
    .rule(8, 48, 20, 48);
  const Q = pit.panel(150, 128, { x: 0, y: -0.8, z: 0.418, t: 38 }, { bg: '#8a2118', name: '燃油選擇', ppm: 3.4 });
  Q.unit([0, 0, 150, 128], { cams: [9, 119], z: 0.0014 }).knob(75, 66, 19, 'FUEL SELECTOR', {
    push: flip(s.master, 0),
    at: () => (s.master[0] ? 0 : 3.14),
    legends: [
      ['LEFT\n26.5 GAL', -78],
      ['BOTH\n53.0 GAL', 0],
      ['RIGHT\n26.5 GAL', 78],
      ['OFF', 180],
    ],
    id: 'fuel',
    bar: 1,
    c: '#c9ccc9',
    ls: 4,
    gap: 5,
    tip: '燃油選擇閥',
  });
}
