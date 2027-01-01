// Flight deck layouts, one per type: every plate, switch and lever stands where the real aircraft has it.
// Layout drawings use their own units; Panel's view turns them into millimetres.
import { THREE, V, DEG, KT, FT, clamp, wrap, Shape } from '../core/core';
import * as I from './instruments';
import * as instrumentsSystems from './instruments-systems';
import { round } from './cabin';
import { foot } from './windows';
import type { Cockpit } from './cockpit';
import type { Sim } from '../main';

export const CYAN = '#58d6ff',
  GREEN = '#45ee7b',
  WHITE = '#f3f3ec',
  AMBER = '#ffab24',
  RED = '#ff4034',
  IVORY = '#d9dbd6';
export const tone = (c: string, k: number) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * k))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

/** Colours of each flight deck: panels, main board, lining, dark trim, seats. */
export const STYLE: Record<string, any> = {
  B777: {
    bg: '#84715b',
    main: '#938069',
    wall: '#a5937b',
    trim: '#2a2523',
    seat: '#8f8778',
    low: '#8f7c66',
    dark: '#4a3e33',
    knob: '#e6e1d2',
    ledge: '#7f6c59',
    side: '#a28f78',
    cons: '#8d7a65',
    shell: '#4a4038',
    fleece: true,
    head: '#2a2522',
    yoke: { column: '#453a32', horn: '#5d5249', hub: '#4c4139', grip: '#4f453d', metal: true, mark: true },
  },
  B350: {
    sill: 0.035,
    bg: '#17191b',
    main: '#26282a',
    wall: '#d9ceb6',
    trim: '#1b1c1e',
    seat: '#ddd2ba',
    low: '#2a2c2e',
    dark: '#b3a588',
    ledge: '#cdc1a8',
    side: '#cbbfa6',
    cons: '#b9ab90',
    shell: '#b5a88d',
    head: '#cdbfa3',
    cheek: '#1b1c1e',
    yoke: { horn: '#5c6266', hub: '#50565a', metal: true, mark: true },
  },
  CJ4: {
    bg: '#565f67',
    main: '#616b73',
    wall: '#d6ccb9',
    trim: '#1a1c1e',
    seat: '#cbbfa8',
    low: '#2a2d30',
    dark: '#1b1d1f',
    ledge: '#c9bda6',
    side: '#c9bda6',
    cons: '#b3a68f',
    shell: '#2a2b2d',
    head: '#1d1e20',
    cheek: '#1b1c1e',
    yoke: { column: '#1c1d1f', mark: true },
  },
  G650: {
    bg: '#4e555b',
    main: '#596168',
    wall: '#8d8f90',
    trim: '#1a1c1e',
    seat: '#3b3a38',
    low: '#565e64',
    dark: '#2b2f32',
    ledge: '#2d3134',
    side: '#6d7378',
    cons: '#3d4246',
    shell: '#2a2d30',
    head: '#353433',
    yoke: { column: '#23272a', mark: true },
  },
  A320: {
    bg: '#627484',
    main: '#75889a',
    wall: '#98a1a5',
    trim: '#1d2022',
    seat: '#4b6479',
    low: '#5b6a73',
    ledge: '#78858c',
    side: '#8f9a9f',
    cons: '#56626a',
    shell: '#4a5259',
    head: '#55707f',
  },
  A350: {
    bg: '#526877',
    main: '#64798a',
    wall: '#8f999f',
    trim: '#1a1d1f',
    seat: '#46525d',
    low: '#3d464c',
    ledge: '#66747e',
    side: '#74828b',
    cons: '#566570',
    shell: '#3a4249',
    head: '#2c3843',
  },
  A380: {
    bg: '#5b6e7e',
    main: '#6b8295',
    wall: '#8996a0',
    trim: '#1a1c1f',
    seat: '#46586b',
    low: '#3a434a',
    ledge: '#647380',
    side: '#6b7a87',
    cons: '#526270',
    shell: '#39434c',
    head: '#41627a',
  },
  ATR72: {
    bg: '#535d6a',
    main: '#586371',
    wall: '#76828c',
    trim: '#1b1d1f',
    seat: '#7b8084',
    low: '#5e6975',
    ledge: '#4c5f6d',
    side: '#6c7f8b',
    cons: '#566a77',
    shell: '#4b545c',
    head: '#6b7075',
    yoke: { column: '#4f5c69' },
  },
  B737: {
    bg: '#5c6266',
    main: '#6a6f72',
    wall: '#87908f',
    trim: '#1c1d1e',
    seat: '#8a93a6',
    low: '#74777a',
    ledge: '#7f8788',
    side: '#a3a8a3',
    cons: '#7f888b',
    shell: '#56605f',
    fleece: true,
    head: '#5d5247',
    yoke: { column: '#5c6970', card: true },
  },
  B787: {
    bg: '#686c6e',
    main: '#6e7274',
    wall: '#7d7a75',
    trim: '#17191a',
    seat: '#85827b',
    low: '#75797b',
    ledge: '#5a5a59',
    side: '#8b8a86',
    cons: '#74736f',
    corner: '#7c7d7b',
    shell: '#2f2f30',
    fleece: true,
    head: '#232324',
    yoke: { column: '#1b1c1e', mark: true },
  },
};

/** Place on a panel, in cockpit metres, z above its face. */
export const on = (P, x: number, y, z = 0) => V((P.X(x) - P.w / 2) / 1000, (P.h / 2 - P.Y(y)) / 1000, z).applyMatrix4(P.m);
/** Draws into the body with x right, y up, z off the panel, from a point on it. */
export const over = (pit: Cockpit, P, x: number | string | number, y: number | string | number, z = 0) => {
  const B = pit.body;
  B.push();
  B.m.multiply(P.m).multiply(new THREE.Matrix4().makeTranslation((P.X(x) - P.w / 2) / 1000, (P.h / 2 - P.Y(y)) / 1000, z));
  return B;
};

/** What the switches read and do, shared by all overhead panels. */
export function wires(pit: Cockpit) {
  const sim = pit.sim,
    s = sim.sys,
    L = s.lights,
    f = () => sim.f,
    flip = (o, k: string) => () => {
      o[k] = !o[k];
    };
  return {
    sim,
    s,
    L,
    flip,
    chime: () => sim.do('chime'),
    off: (get) => () => (get() ? ['', '', ''] : ['', '', 'OFF', WHITE]),
    lit:
      (get, t = 'ON', c = CYAN) =>
      () =>
        get() ? ['', '', t, c] : ['', '', ''],
    blank: () => ['', '', ''],
    irs: { push: flip(s, 'irsOn'), at: () => (s.irsOn ? 0 : -0.9), tip: '慣性導航' },
    wiper: { push: () => (s.wipers = (s.wipers + 1) % 3), turn: () => (s.wipers = (s.wipers + 1) % 3), id: 'wiper', tip: '雨刷' },
    ext: () => (s.ext ? ['', '', 'ON', CYAN] : s.extAvail && f().onGround ? ['AVAIL', GREEN] : ['', '', '']),
    extAct: () => {
      if (f().onGround) s.ext = !s.ext;
    },
    pumps: () => s.pumps.fill(!s.pumps[0]),
    pump: (i: string | number) => () => s.pumps[i ? s.pumps.length - 1 : 0],
    volts: () => (s.dc ? (s.ac ? '28.0' : '25.6') : ''),
    apuStart: () => [s.apu > 0.95 ? 'AVAIL' : '', GREEN, s.apuStart && s.apu < 0.95 ? 'ON' : '', CYAN],
    apuGo: () => {
      if (s.apuMaster) s.apuStart = true;
      else sim.note?.('先打開 APU MASTER');
    },
    fire: (i: string | number) => () => (f().engines[i]?.fire ? ['FIRE', '#ffffff'] : ['', '', '']),
    pull: (i: number | string | number) => () => {
      s.fired[i] = true;
      s.master[i] = false;
      sim.note?.(`發動機 ${(i as any) + 1} 滅火手柄已按下`);
    },
    agent: (i: number) => () => ['', '', s.fired[i] ? 'DISCH' : '', AMBER],
    shoot: (i: number) => () => {
      if (!s.fired[i]) return sim.note?.(`先按 ${i + 1} 號發動機的滅火手柄，滅火瓶才會接通`, false, 2800);
      s.fail['fire' + (i + 1)] = false;
      sim.note?.(`${i + 1} 號發動機滅火劑已噴出`, false, 2200);
    },
    belts: () => {
      s.belts = !s.belts;
      sim.do('chime');
    },
    dome: () => (L.dome = L.dome ? 0 : 1),
    hyd: (i: number) => [() => s.hyd[i % 3], () => (s.hyd[i % 3] = !s.hyd[i % 3])],
    at: (o, i: number) => [() => o[i], () => (o[i] = !o[i])],
    flood: { turn: (d) => (L.flood = clamp(L.flood - d * 0.1, 0, 1)), at: () => L.flood * 4 - 2, id: 'flood', tip: '泛光燈亮度' },
    integ: { turn: (d) => (L.panel = clamp(L.panel - d * 0.1, 0, 1)), at: () => L.panel * 4 - 2, tip: '面板背光亮度' },
  };
}

/** Glareshield: a padded cover lofted across the deck, with a lip, a face for the panels and the hollow underneath. */
export function glareshield(
  pit,
  X,
  {
    top,
    low,
    lip,
    half = 1.045,
    c = '#1b1d1e',
    deep = 0.93,
    face = '',
  }: { top: any; low: any; lip: any; half?: number; c?: string; deep?: number; face?: string },
) {
  if (pit.windows) half = Math.min(half, 0.985);
  const B = pit.body,
    n = 60,
    S = [];
  for (let i = 0; i <= n; i++) {
    const x = ((i / n) * 2 - 1) * half,
      a = Math.abs(x),
      z = lip(a),
      [fy, fz] = pit.windows ? foot(pit.windows, a) : [-0.25, 1.352 - a * 0.37 - Math.max(0, a - 0.92) * 3.7],
      front = Math.max(z + 0.06, fz + (pit.windows ? 0.02 : 0)),
      end = pit.windows ? clamp((a - 0.84) / 0.2, 0, 1) ** 2 : 0 /* sinks into the window ledge */,
      t = top(a) + (fy + 0.045 - top(a)) * end,
      b = Math.min(low(a), t - 0.036),
      P = [
        [fy, front],
        [
          pit.windows ? t - 0.02 - (t - fy) * clamp(0.1 / Math.max(0.1, front - z), 0, 0.5) : t - 0.012,
          Math.min(z + 0.13, (z + front) / 2),
        ],
        [t, z + 0.05],
        [t, z + 0.022],
        [t - 0.005, z + 0.006],
        [t - 0.016, z - 0.002],
        [t - 0.03, z + 0.003],
        [b, z + 0.006],
        [b - 0.007, z + 0.013],
        [b - 0.02, deep],
        [b - 0.075, deep + 0.03],
      ];
    S.push(P.map(([y, q]) => [X(x), y, q]));
  }
  const m = S[0].length,
    N = (i: number, j) => {
      const p = V(...S[Math.min(n, i + 1)][j]).sub(V(...S[Math.max(0, i - 1)][j])),
        q = V(...S[i][Math.min(m - 1, j + 1)]).sub(V(...S[i][Math.max(0, j - 1)]));
      return p.cross(q).normalize().toArray();
    };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m - 1; j++) {
      if (face && j === 6) B.look(face, 7);
      else B.look(c, 4);
      const f = [
        [i, j],
        [i, j + 1],
        [i + 1, j + 1],
        [i + 1, j],
      ];
      for (const k of [0, 2, 1, 0, 3, 2]) {
        const v = N(...(f[k] as [any, any]));
        B.v(...S[f[k][0]][f[k][1]], -v[0], -v[1], -v[2]);
      }
    }
}

/** Autopilot actions and what the windows read. */
export function pilot(pit) {
  const sim = pit.sim,
    ap = sim.ap;
  return {
    sim,
    ap,
    s: sim.sys,
    turn:
      (k: string, m = 1) =>
      (d) =>
        sim.do(k, -d * m),
    bar: (f) => () => (f() ? ['▬▬', GREEN, '', ''] : ['', '', '', '']),
    spd: () =>
      ap.managed
        ? '---'
        : Math.round(ap.sel.spd / KT)
            .toString()
            .padStart(3, '0'),
    hdg: () =>
      ap.lat === 'HDG' || ap.heldHdg
        ? Math.round(wrap(ap.sel.hdg / DEG))
            .toString()
            .padStart(3, '0')
        : '---',
    hdg0: () =>
      Math.round(wrap(ap.sel.hdg / DEG))
        .toString()
        .padStart(3, '0'),
    alt: () => (Math.round(ap.sel.alt / FT / 100) * 100).toString().padStart(5, '0'),
    vs: () =>
      ap.vert === 'VS'
        ? `${ap.sel.vs < 0 ? '-' : '+'}${Math.abs(Math.round(((ap.sel.vs / FT) * 60) / 100) * 100)
            .toString()
            .padStart(4, '0')}`
        : '-----',
  };
}
export const RANGE = [10, 20, 40, 80, 160, 320];
export const range = (s, d: number) => (s.range = RANGE[clamp((RANGE.indexOf(s.range) + 1 || 2) - 1 + (d > 0 ? 1 : -1), 0, 5)]);
export const warn = (sim: Sim) => ({
    state: () => (sim.sys.alerts.some((a) => a[0] === 3) && !sim.sys.quiet ? ['MASTER', RED, 'WARN', RED] : ['', '', '', '']),
    hush: () => (sim.sys.quiet = true),
  }),
  caution = (sim: Sim) => ({
    state: () => (sim.sys.alerts.some((a) => a[0] === 2) && !sim.sys.quiet ? ['MASTER', AMBER, 'CAUT', AMBER] : ['', '', '', '']),
    hush: () => (sim.sys.quiet = true),
  });

export const chrono = (g: CanvasRenderingContext2D, m, w: number, h: number) => {
  g.save();
  g.scale(w / 200, h / 224);
  g.fillStyle = '#0a0d0f';
  g.fillRect(0, 0, 200, 224);
  g.fillStyle = '#e8e9e2';
  g.font = '700 17px Arial';
  g.textAlign = 'center';
  ['CHR', 'UTC', 'ET'].forEach((t, i) => g.fillText(t, 100, 22 + i * 74));
  g.fillStyle = '#010202';
  for (let i = 0; i < 3; i++) g.fillRect(26, 28 + i * 74, 148, 42);
  const c = m.minuteOfDay,
    p = (n: number) => String(n | 0).padStart(2, '0'),
    e = m.sys.minutes ?? 0;
  g.fillStyle = '#ffc37a';
  g.font = '700 34px "B612 Mono", monospace';
  if (m.sys.dc) {
    g.fillText(m.elapsed?.() ?? '00:00', 100, 61);
    g.fillText(`${p((c / 60) % 24)}:${p(c % 60)}`, 100, 135);
    g.fillText(`${p(e / 60)}:${p(e % 60)}`, 100, 209);
  }
  g.restore();
};
/** Message display for the controllers' texts. */
export const message = (g: CanvasRenderingContext2D, m, w: number, h: number, i: number) => {
  g.fillStyle = '#04070a';
  g.fillRect(0, 0, w, h);
  const k = w / 300;
  g.save();
  g.scale(k, k);
  g.fillStyle = '#45ee7b';
  g.font = '600 15px "B612 Mono", monospace';
  g.textAlign = 'left';
  const t = i ? `${m.callsign ?? ''}  ${m.plan ? m.plan.from.icao + '/' + m.plan.to.icao : ''}` : (m.atc?.last ?? 'NO MESSAGE');
  (t.match(/.{1,30}(\s|$)/g) ?? []).slice(0, 5).forEach((l, j) => g.fillText(l, 12, 28 + j * 20));
  g.strokeStyle = '#cfd4d6';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(8, 150);
  g.lineTo(292, 150);
  g.moveTo(100, 150);
  g.lineTo(100, 206);
  g.moveTo(200, 150);
  g.lineTo(200, 206);
  g.stroke();
  g.fillStyle = '#58d6ff';
  g.font = '600 13px "B612 Mono", monospace';
  g.fillText(m.atc?.freq ?? '118.100', 14, 182);
  g.restore();
};
/** Small lamp under the glareshield. */
export function lamp1(pit, x: number, y: number, z: number) {
  const B = pit.body;
  B.look('#1a1d1f', 0)
    .tube([x, y + 0.012, z], [x, y - 0.006, z - 0.004], 0.017, 0.02, 18)
    .look('#efe9d6', 1)
    .tube([x, y - 0.006, z - 0.004], [x, y - 0.0075, z - 0.0045], 0.016, 0.014, 16);
}
/** Round instrument with a ring. */
export function gauge(
  pit: Cockpit,
  P,
  x: number,
  y: number,
  t: number,
  d: number,
  draw,
  o: { rate?: number; ring?: any | string; yaw?: number } = {},
) {
  const b = over(pit, P, x, y);
  b.look(o.ring ?? '#23282b', 0).lathe(
    [
      [0, d / 2 + 0.006],
      [0.007, d / 2 + 0.005],
      [0.0075, d / 2],
      [0.003, d / 2 - 0.001],
    ],
    32,
  );
  b.pop();
  const c = on(P, x, y);
  pit.screen(
    c.x,
    c.y,
    c.z - 0.002,
    t,
    d * 0.98,
    d * 0.98,
    256,
    (g: CanvasRenderingContext2D, m, w: number, h: number) => {
      g.save();
      g.scale(w / 256, h / 256);
      g.clearRect(0, 0, 256, 256);
      g.fillStyle = '#090b0c';
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = o.ring ?? '#23282b';
      g.beginPath();
      g.rect(0, 0, 256, 256);
      g.arc(128, 128, 126, 0, 7, true);
      g.fill();
      draw(g, m);
      g.restore();
    },
    { rate: o.rate ?? 8, flat: true, yaw: o.yaw ?? 0 },
  );
}
/** Landing gear lever with its wheel, swinging in a slot. */
export function gearLever(pit, at: THREE.Vector3, t: number, travel = 0.03, boeing = false) {
  const L = new Shape();
  round(L.look('#b7bdc0', 1), 0.009, 0.012, 0.058, 0, -0.006, -0.03, 0.003, 1);
  if (boeing) {
    L.look('#e9e8e0', 0).wheel(0, 0, -0.07, 0.021, 0.019, 30).look('#b9b8b0', 0).wheel(0, 0, -0.07, 0.013, 0.0205, 20);
  } else
    L.look('#15171a', 0)
      .wheel(0, 0, -0.066, 0.019, 0.016, 30)
      .look('#33383b', 0)
      .wheel(0, 0, -0.066, 0.012, 0.0175, 20)
      .look('#8d9498', 1)
      .wheel(0, 0, -0.066, 0.004, 0.0185, 12);
  const c = Math.cos(t * DEG),
    q = Math.sin(t * DEG);
  pit.lever(
    L,
    [at.x, at.y, at.z - 0.06],
    (m) => {
      const v = (pit.gearAt ??= pit.sim.f.controls.gear ? -1 : 1);
      pit.gearAt = v + clamp((pit.sim.f.controls.gear ? -1 : 1) - v, -0.25, 0.25);
      m.makeRotationX(t * DEG).setPosition(at.x, at.y + pit.gearAt * travel * c, at.z + pit.gearAt * travel * q);
    },
    { tip: '起落架手柄（G）', act: () => pit.sim.do('gear'), id: 'gear', r: 0.045 },
  );
}
/** Airbus autopilot panel. x() maps the layout. */
export function fcu(pit: Cockpit, P: any) {
  const { sim, ap, turn, bar, spd, hdg, alt, vs } = pilot(pit),
    lcd = { c: '#ffd9ae', size: 8.6 };
  P.plate(568, 82, 205, 15.6, '#040505');
  P.text(596, 91, 'SPD', 2.4, '#ffd9ae')
    .text(706, 91, 'HDG', 2.4, '#ffd9ae')
    .text(758, 91, 'LAT', 2.4, '#ffd9ae')
    .text(817, 104, 'HDG', 2.6, '#ffd9ae')
    .text(866, 104, 'V/S', 2.6, '#ffd9ae')
    .text(960, 91, 'ALT', 2.4, '#ffd9ae')
    .text(1010, 91, 'LVL/CH', 2.4, '#ffd9ae')
    .text(1062, 91, 'V/S', 2.4, '#ffd9ae');
  P.lcd(616, 111, 27, 9, () => spd() + (ap.managed ? '•' : ' '), lcd)
    .lcd(722, 111, 27, 9, () => hdg() + (ap.lat === 'NAV' ? '•' : ' '), lcd)
    .lcd(956, 111, 34, 9, alt, lcd)
    .lcd(1064, 111, 30, 9, vs, lcd);
  P.rule(773, 140, 773, 280).rule(908, 140, 908, 280);
  const big = { c: IVORY };
  P.key(543, 162, '', () => ['', '', ''], null, { round: true, w: 11, h: 11 }).text(543, 197, 'SPD\nMACH', 2.5);
  P.knob(610, 195, 10.4, '', {
    ...big,
    turn: turn('selSpd'),
    push: () => sim.do('managed'),
    at: () => ap.sel.spd * 0.2,
    tip: '速度：滾輪調整，點一下切換管理速度',
  })
    .knob(716, 195, 10.4, '', {
      ...big,
      turn: turn('selHdg'),
      push: () => sim.do('navMode'),
      at: () => ap.sel.hdg,
      tip: '航向：滾輪調整，點一下切換 NAV 航路導引',
    })
    .key(
      726,
      268,
      'LOC',
      bar(() => ap.loc || ap.lat === 'LOC'),
      () => sim.do('loc'),
      { w: 13, h: 9 },
    );
  P.text(806, 160, 'HDG\nTRK', 2.4)
    .key(842, 162, '', () => ['', '', ''], null, { round: true, w: 11, h: 11 })
    .text(880, 160, 'V/S\nFPA', 2.4)
    .key(
      814,
      202,
      '',
      () => [ap.on ? '▬▬' : '', GREEN, 'AP 1', WHITE],
      () => sim.do('ap'),
      { w: 13, h: 12, id: 'ap', tip: '自動駕駛' },
    )
    .key(
      872,
      202,
      '',
      () => [ap.on && ap.appr ? '▬▬' : '', GREEN, 'AP 2', WHITE],
      () => sim.do('ap'),
      { w: 13, h: 12, tip: '自動駕駛' },
    )
    .key(
      843,
      258,
      '',
      () => [ap.thr ? '▬▬' : '', GREEN, 'A/THR', WHITE],
      () => sim.do('athr'),
      { w: 14, h: 12, id: 'athr', tip: '自動推力' },
    );
  P.knob(961, 194, 10.4, '', {
    ...big,
    turn: turn('selAlt'),
    collar: true,
    push: () => sim.do('altMode'),
    at: () => ap.sel.alt * 0.01,
    tip: '高度：滾輪調整，點一下開始爬升或下降',
  })
    .text(938, 160, '100', 2.2)
    .text(988, 160, '1000', 2.2)
    .key(
      958,
      266,
      'EXPED',
      () => ['', '', ''],
      () => sim.do('altMode'),
      { w: 13, h: 9 },
    )
    .key(1027, 162, '', () => ['', '', ''], null, { round: true, w: 11, h: 11 })
    .text(1027, 196, 'METRIC\nALT', 2.2)
    .knob(1094, 195, 10.4, '', {
      ...big,
      turn: turn('selVs'),
      push: () => sim.do('level'),
      at: () => ap.sel.vs * 0.2,
      sweep: [195, 345],
      tip: '升降率：滾輪調整，點一下改平',
    })
    .text(1094, 158, 'UP', 2.3)
    .text(1094, 238, 'DN', 2.3)
    .text(1144, 196, 'PUSH\nTO\nLEVEL\nOFF', 2)
    .key(
      1090,
      268,
      'APPR',
      bar(() => ap.gs || ap.appr),
      () => sim.do('appr'),
      { w: 13, h: 9, id: 'appr', tip: '進場：攔截左右定位台與下滑道' },
    );
}
/** Airbus display control: baro, mode, range, filter keys. */
export function efisAirbus(pit, P, m, k: number) {
  const { sim, ap, s, bar } = pilot(pit);
  P.plate(k > 0 ? 160 : 1448, 116, 28.6, 14.6, '#040505')
    .text(m(212), 124, s.std ? '' : 'QNH', 2.2, '#ffd9ae')
    .lcd(m(198), 142, 25, 8.4, () => (s.std ? 'Std' : `${s.baro}`), { c: '#ffd9ae', size: 8.4 })
    .knob(m(195), 204, 10, '', {
      collar: true,
      turn: (d) => sim.do('baro', -d),
      push: () => sim.do('std'),
      at: () => s.baro * 0.2,
      sweep: [-40, 40],
      c: IVORY,
      id: k > 0 ? 'baro' : undefined,
      tip: '氣壓撥定：滾輪調整，點一下 STD',
    })
    .text(m(165), 172, 'in Hg', 2)
    .text(m(232), 172, 'hPa', 2);
  P.key(
    m(176),
    266,
    'FD',
    bar(() => ap.fd),
    () => (ap.fd = !ap.fd),
    { w: 12.5, h: 8.4, id: k > 0 ? 'fd' : undefined, tip: '飛行導引' },
  )
    .key(
      m(224),
      266,
      'LS',
      bar(() => !!ap.ils),
      () => sim.do('ls'),
      { w: 12.5, h: 8.4 },
    )
    .rule(m(248), 140, m(248), 280);
  [
    ['CSTR', 'cstr'],
    ['WPT', 'wpt'],
    ['VOR D', 'vor'],
    ['NDB', 'ndb'],
    ['ARPT', 'arpt'],
  ].forEach(([t, f], i) =>
    P.key(
      m(280 + i * 49.5),
      116,
      '',
      () => [s[f] ? '▬' : '', GREEN, t, WHITE],
      () => (s[f] = !s[f]),
      { w: 14.4, h: 9.6, tip: `導航顯示器：${t}` },
    ),
  );
  P.knob(m(315), 196, 11.4, '', {
    c: IVORY,
    bar: 1,
    push: () => sim.do('ndMode'),
    turn: () => sim.do('ndMode'),
    at: () => (s.ndMode === 'ROSE' ? 0 : 0.7),
    legends: [
      ['LS', -80],
      ['VOR', -40],
      ['NAV', 0],
      ['ARC', 40],
      ['PLAN', 80],
    ],
    ls: 2.2,
    tip: '導航顯示模式',
  }).knob(m(449), 196, 11.4, '', {
    c: IVORY,
    bar: 1,
    turn: (d) => range(s, d),
    push: () => range(s, s.range >= 320 ? -9 : 1),
    at: () => (RANGE.indexOf(s.range) * 40 - 80) * DEG,
    legends: [
      ['10', -80],
      ['20', -40],
      ['40', 0],
      ['80', 40],
      ['160', 80],
      ['320', 120],
    ],
    ls: 2.2,
    tip: '導航顯示範圍',
  });
  for (const x of [313, 448])
    P.toggle(m(x), 256, '', () => true, null, { dark: true, on: '', off: '' })
      .text(m(x) - 30, 254, 'ADF', 2.1)
      .text(m(x) + 30, 254, 'VOR', 2.1);
}

/** Black Airbus thrust levers with cylindrical grips, detents and trim scales. PD places a point of the layout. */
export function thrust(
  pit,
  P,
  xs: number[],
  y0: number,
  { R = 0.135, grip = 0.05, scale = true, dia = 0.0215 }: { R?: number; grip?: number; dia?: number; scale?: any } = {},
) {
  const sim = pit.sim,
    B = pit.body,
    c0 = on(P, 757, y0),
    w = (Math.abs(on(P, xs[0], y0).x - on(P, xs[xs.length - 1], y0).x) + grip) / 2 + 0.012,
    hub = [c0.y - R + 0.03, c0.z];
  const arc = (x: number, h: number, a0: number, a1: number, r: number, c: string, k = 0) => {
    B.look(c, k);
    for (let i = 0; i < 18; i++) {
      const f = (j: number) => a0 + ((a1 - a0) * j) / 18,
        Q = (j: number, q: number) => [q, hub[0] + Math.cos(f(j)) * r, hub[1] + Math.sin(f(j)) * r];
      B.quad(Q(i, x + h), Q(i, x - h), Q(i + 1, x - h), Q(i + 1, x + h));
    }
  };
  const cx = (on(P, xs[0], y0).x + on(P, xs[xs.length - 1], y0).x) / 2;
  B.look(tone(pit.bg, 0.72), 7).tube([cx - w, ...hub], [cx + w, ...hub], R, R, 72);
  xs.forEach((x, i) => {
    const px = on(P, x, y0).x,
      L = new Shape();
    arc(px, 0.0085, -0.75, 0.95, R + 0.0006, '#030404');
    round(L.look('#191c1e', 0), 0.02, 0.07, 0.034, 0, R - 0.05, 0, 0.006, 2);
    round(L.look('#131517', 0), grip * 0.86, 0.034, 0.05, 0, R + 0.002, 0.004, 0.01, 2, 0.92);
    L.look('#101214', 0).tube([-grip / 2, R + 0.038, -0.006], [grip / 2, R + 0.038, -0.006], dia, dia, 28);
    for (const e of [1, -1])
      L.look('#2b2f32', 0).tube([e * grip * 0.36, R + 0.038, -0.006], [e * grip * 0.4, R + 0.038, -0.006], dia * 1.03, dia * 1.03, 28);
    const out = xs.length > 2 ? (i < xs.length / 2 ? 1 : -1) : i ? -1 : 1;
    L.look('#c2281b', 0).tube([(out * grip) / 2, R + 0.038, -0.006], [out * (grip / 2 + 0.005), R + 0.038, -0.006], 0.0075, 0.0065, 16);
    if (xs.length > 2) L.look('#dfe3e4', 0).box(0.0016, 0.012, 0.0005, 0, R + 0.012, -0.0225);
    pit.lever(
      L,
      [px, hub[0] + R + 0.05, hub[1]],
      (m, c) => {
        const v = sim.f.engines[i].lever ?? c.throttle;
        m.makeRotationX(-0.5 + v * 1.12 - (c.reverse ? 0.24 : 0)).setPosition(px, hub[0], hub[1]);
      },
      { tip: `推力桿 ${i + 1}：上下拖曳，或用 Shift／F`, drag: (d) => sim.do('thrust', d), r: 0.05, grab: 'thrust' },
    );
  });
  // Detent marks on the cheeks beside the levers
  for (const e of [1, -1]) {
    arc(cx + e * (w - 0.004), 0.0007, -0.5, 0.62, R + 0.0009, '#e9ece8');
    for (const v of [-0.5, 0.2, 0.4, 0.62]) arc(cx + e * (w - 0.007), 0.0035, v - 0.006, v + 0.006, R + 0.001, '#e9ece8');
  }
  return { hub, w, cx, arc };
}
/** A pitch trim wheel. */
export function trimWheel(pit, x: number, y: number, z: number, r: number, w = 0.017, white = true) {
  const K = new Shape(),
    ring = (q: number) =>
      [
        [-w, r * 0.8],
        [-w * 1.02, r * 0.95],
        [-w * 0.62, r],
        [w * 0.62, r],
        [w * 1.02, r * 0.95],
        [w, r * 0.8],
      ].map(([a, b]) => [a * q, b]);
  K.push(0, 0, 0, Math.PI / 2)
    .look('#131517', 0)
    .lathe(ring(1), 60)
    .pop();
  K.look('#1d2022', 0).tube([-w * 0.72, 0, 0], [w * 0.72, 0, 0], r * 0.84, r * 0.84, 40);
  K.look(white ? '#e6e8e4' : '#cfd2ce', 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.2832,
      P = (b: number, h: number, u: number) => [u, Math.cos(a + b) * h, Math.sin(a + b) * h];
    K.quad(P(-0.018, r + 0.0006, w * 0.6), P(-0.018, r + 0.0006, -w * 0.6), P(0.018, r + 0.0006, -w * 0.6), P(0.018, r + 0.0006, w * 0.6));
  }
  pit.lever(K, [x, y + r * 0.7, z], (m, c) => m.makeRotationX((c.trim + (pit.sim.f.trimAlpha ?? 0) * 3) * 14).setPosition(x, y, z), {
    tip: '配平輪：滾輪或 [ ] 鍵',
    turn: (d) => pit.sim.do('trim', d * 0.02),
    r: 0.05,
    id: 'trim',
  });
}
/** Handle on a shaft that slides along a slot from a to b (cockpit points); get() is its share of the way. */
export function slider(pit: Cockpit, P, a: number[], b: number[], get, shape: Shape, o) {
  const A = on(P, ...(a as [any, any, any])),
    E = on(P, ...(b as [any, any, any])),
    N = new THREE.Matrix4().extractRotation(P.m);
  const q = over(pit, P, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2),
    l = A.distanceTo(E);
  round(q.look('#040505', 0), 0.013, l + 0.022, 0.0012, 0, -l / 2 - 0.011, 0.0026, 0.0005, 1);
  q.pop();
  pit.lever(
    shape,
    [(A.x + E.x) / 2, (A.y + E.y) / 2 + 0.05, (A.z + E.z) / 2],
    (m) => {
      const k = clamp(get(), 0, 1),
        p = A.clone().lerp(E, k);
      m.copy(N)
        .multiply(new THREE.Matrix4().makeRotationX((k - 0.5) * -0.5))
        .setPosition(p);
    },
    o,
  );
}
export const lid = (w: number, d: number, h: number, c = '#17191b') => {
  const H = new Shape();
  round(H.look('#8f979b', 1), 0.008, 0.009, h, 0, -0.0045, h / 2, 0.002, 1);
  H.push(0, 0, h, 0, Math.PI / 2);
  round(H.look(c, 0), w, 0.026, d, 0, -0.006, 0, 0.0105, 3, 0.88);
  H.pop();
  return H;
};

/** An Airbus radio management panel. */
export function rmp(P, pit: Cockpit, x: number, y: number, id: number) {
  const sim = pit.sim;
  P.text(x + 88, y - 26, 'ACTIVE', 2.8)
    .text(x + 338, y - 26, 'STBY/CRS', 2.8)
    .lcd(x + 88, y + 2, 44, 13, () => sim.atc?.freq ?? '118.100', { c: '#ff9a62', size: 10.4 })
    .key(x + 212, y + 2, '', () => ['◄►', AMBER], id ? () => sim.do('swapFreq') : null, { w: 16, h: 10, tip: '交換主用與備用頻率' })
    .lcd(x + 338, y + 2, 44, 13, () => sim.atc?.standby ?? '121.500', { c: '#ff9a62', size: 10.4 })
    .knob(x + 344, y + 84, 10.5, '', {
      c: IVORY,
      turn: id ? (d) => sim.do('tune', d) : undefined,
      at: () => (sim.atc?.dial ?? 0) * 0.3,
      tip: '調整備用頻率',
    });
}
export const small = (P, x: number, y: number, t: string | string | number, c = '#b9b4aa') =>
  P.knob(x, y, 4.2, '', { at: () => 0, c }).text(x, y - 27, t, 2.3);

/** MCDU: angled screen hood, line keys, letter keys. */
export function mcdu(pit, P, x: number) {
  const sim = pit.sim,
    s = sim.sys,
    K = (a: number, b: number, t: string, act, o?: { w: number; h: number; tip: string; c?: any } | { w: number; h: number }) =>
      P.key(x + a, b, '', () => [t, WHITE], act, { w: 15, h: 8.4, face: '#15181a', tip: `飛行管理電腦：${t}`, ...o }),
    c = on(P, x + 213, 194);
  {
    const b = over(pit, P, x + 213, 190);
    round(b.look(tone(pit.bg, 0.94), 0), 0.146, 0.116, 0.014, 0, -0.058, 0.004, 0.006, 2);
    b.pop();
  }
  pit.screen(
    c.x,
    c.y + 0.0118,
    c.z,
    P.tilt,
    0.101,
    0.084,
    448,
    (g: CanvasRenderingContext2D, m, w: number, h: number) => {
      g.save();
      g.scale(w / 400, h / 340);
      I.mcdu(g, m);
      if (m.scratch) {
        g.fillStyle = '#fff';
        g.font = '600 18px "B612 Mono", monospace';
        g.textAlign = 'left';
        g.fillText(m.scratch, 12, 330);
      }
      g.restore();
    },
    { rate: 10, bezel: '#14171a' },
  );
  for (let i = 0; i < 6; i++)
    for (const a of [22, 402]) {
      const y = 112 + i * 33,
        b = over(pit, P, x + a, y, 0.011);
      round(b.look('#15181a', 0), 0.0092, 0.005, 0.004, 0, -0.0025, 0.002, 0.001, 1);
      b.pop();
      P.key(
        x + a,
        y,
        '',
        () => ['–', WHITE],
        () => sim.do('lsk', i),
        { w: 9, h: 5, face: '#15181a', tip: s.mcdu === 'F-PLN' ? '直飛這個航點' : '選擇' },
      );
    }
  const page = { DIR: 'F-PLN', 'F-PLN': 'F-PLN', PROG: 'PROG', PERF: 'PERF', INIT: 'INIT' };
  [
    ['DIR', 'PROG', 'PERF', 'INIT', 'DATA', ''],
    ['F-PLN', 'RAD\nNAV', 'FUEL\nPRED', 'SEC\nF-PLN', 'ATC\nCOMM', 'MCDU\nMENU'],
  ].forEach((q, j) =>
    q.forEach((t, i) =>
      K(
        66 + i * 50,
        344 + j * 33,
        t,
        page[t] && instrumentsSystems.MCDU.includes(page[t])
          ? () => (s.mcdu = page[t])
          : t
            ? () => (s.mcdu = instrumentsSystems.MCDU[(i + j) % instrumentsSystems.MCDU.length])
            : null,
      ),
    ),
  );
  K(66, 410, 'AIR\nPORT', null);
  K(116, 410, '', null);
  K(
    66,
    442,
    '←',
    () =>
      (s.mcdu =
        instrumentsSystems.MCDU[
          (instrumentsSystems.MCDU.indexOf(s.mcdu ?? 'F-PLN') + instrumentsSystems.MCDU.length - 1) % instrumentsSystems.MCDU.length
        ]),
  );
  K(116, 442, '↑', null);
  K(
    66,
    476,
    '→',
    () => (s.mcdu = instrumentsSystems.MCDU[(instrumentsSystems.MCDU.indexOf(s.mcdu ?? 'F-PLN') + 1) % instrumentsSystems.MCDU.length]),
  );
  K(116, 476, '↓', null);
  [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ/'].forEach((q, i) =>
    K(190 + (i % 5) * 42, 428 + ((i / 5) | 0) * 39.6, q, () => sim.do('scratch', q), { w: 11, h: 11, tip: q }),
  );
  K(274, 628, 'SP', () => sim.do('scratch', ' '), { w: 11, h: 11 });
  K(316, 628, 'OVFY', null, { w: 11, h: 11 });
  K(358, 628, 'CLR', () => sim.do('scratch', null), { w: 11, h: 11, tip: '清除' });
  [...'123456789.0/'].forEach((q, i) =>
    P.key(
      x + 66 + (i % 3) * 41,
      521 + ((i / 3) | 0) * 36,
      '',
      () => ['', '', q, WHITE],
      () => sim.do('scratch', q),
      { round: false, w: 10, h: 10, face: '#15181a', tip: q },
    ),
  );
}

/** Sides under a sloping console panel, down to the floor. */
export function body(pit, P, w: number, c: string, base = -1.25) {
  const B = pit.body,
    a = V(0, P.h / 2000, -0.003).applyMatrix4(P.m),
    b = V(0, -P.h / 2000, -0.003).applyMatrix4(P.m),
    W = w + 0.004,
    L = (p: THREE.Vector3) => [
      [p.x + W, p.y, p.z],
      [p.x - W, p.y, p.z],
      [p.x - W * 0.94, base, p.z],
      [p.x + W * 0.94, base, p.z],
    ],
    F = L(a),
    R = L(b);
  B.look(c, 7)
    .quad(F[0], R[0], R[1], F[1])
    .quad(R[0], F[0], F[3], R[3])
    .quad(F[1], R[1], R[2], F[2])
    .quad(R[1], R[0], R[3], R[2])
    .quad(F[0], F[1], F[2], F[3]);
}

/** Box and frame that carry an overhead panel. */
export function housing(pit: Cockpit, P, c = '#1d2123', deep = 0.09) {
  const B = pit.body,
    w = P.w / 1000,
    h = P.h / 1000;
  B.push();
  B.m.multiply(P.m);
  B.look(c, 7).box(w + 0.03, h + 0.004, deep, 0, -h / 2 - 0.002, -deep / 2 - 0.002);
  for (const s of [1, -1]) round(B, 0.014, h + 0.004, 0.02, s * (w / 2 + 0.009), -h / 2 - 0.002, 0.002, 0.005, 1);
  round(B, w + 0.03, 0.012, 0.02, 0, -h / 2 - 0.012, 0.002, 0.005, 1);
  B.pop();
}
