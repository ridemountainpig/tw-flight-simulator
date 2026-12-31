// The 777 flight deck: six square displays, a tan panel, control display units either side of the lower display.
import { clamp } from '../core/core';
import * as I from './instruments';
import * as instrumentsSystems from './instruments-systems';
import { round } from './cabin';
import { STYLE, GREEN, WHITE, AMBER, RED, on, over, wires, glareshield, gauge, gearLever, lamp1, tone } from './deck';
import { T14, W0, mcp, efis, quadrant, cdu, clockFace } from './deck-boeing';
import { aft787, overhead787 } from './deck-b787';

const zAt = (y: number) => 0.92 + (y + 0.51) * T14 - 0.012;
/** What this overhead calls the switches that stand in the same place on the later one. */
const NAMES: Record<string, string> = {
  'TOWING POWER': 'ADIRU',
  'PRIMARY FLT COMPUTERS': 'PRIMARY FLIGHT COMPUTERS',
  'APU GEN L': 'APU GEN',
  'GEN L1': 'L GEN CTRL',
  'GEN L2': 'L BUS TIE',
  'GEN R1': 'R GEN CTRL',
  'GEN R2': 'R BUS TIE',
  'EXT PWR': 'PRIMARY EXT PWR',
  TOWING: 'TOWING POWER',
  'NO CCE': 'THRUST ASYM COMP',
  'CCR RESET L': 'IFE/PASS SEATS',
  'C1 ELEC': 'C1 AIR',
  'C2 ELEC': 'C2 AIR',
  'EEC MODE L': 'EEC MODE L',
  BATTERY: 'BATTERY',
  'IND LTS': 'IND LTS',
  'EQUIP FWD': 'EQUIP COOLING',
  'OUTFLOW FWD': 'OUTFLOW VALVE FWD',
  VENT: 'ISLN C',
};

/** Lays out the 777 flight deck. */
export function b777(pit, X) {
  const st = STYLE.B777,
    sim = pit.sim,
    s = sim.sys,
    B = pit.body,
    W = wires(pit),
    y = -0.484,
    w = 1520,
    P = pit.panel(w, 286, { x: 0, y, z: zAt(y), t: 14 }, { bg: st.main, base: '#1a1613', ppm: 2.5, name: '主儀表板' }),
    at = (x: number) => w / 2 - x,
    pale = { c: st.knob };
  P.unit(
    [
      [92, 2],
      [566, 2],
      [566, 206],
      [2, 206],
      [2, 92],
    ],
    { cams: [26, 190], z: 0.003 },
  )
    .unit([568, 2, 988, 206], { cams: [14, 194], z: 0.003 })
    .unit(
      [
        [990, 2],
        [1428, 2],
        [1518, 92],
        [1518, 206],
        [990, 206],
      ],
      { cams: [26, 190], z: 0.003 },
    )
    .unit([2, 208, 566, 284], { cams: [], z: 0.003, bg: tone(st.main, 0.96) })
    .unit([568, 208, 988, 284], { cams: [], z: 0.003, bg: tone(st.main, 0.96) })
    .unit([990, 208, 1518, 284], { cams: [], z: 0.003, bg: tone(st.main, 0.96) });
  const scr = (x: number, f, rate: number, d = 0.17) => {
      const c = on(P, at(x), 104);
      pit.screen(c.x, c.y, c.z - 0.003, 14, d, d, 512, f, { rate, bezel: '#2a2623' });
    },
    nd = pit.sq((g, m) => I.navigation(g, m)),
    pf = pit.sq(I.pfdBoeing);
  for (const k of [1, -1]) {
    const m = (x: number) => at(k * x);
    scr(k * 505, pf, k > 0 ? 1 : 3);
    scr(k * 308, nd, k > 0 ? 3 : 7);
    gauge(pit, P, m(650), 122, 14, 0.074, clockFace, { rate: 15 });
    P.knob(m(520), 244, 9, 'FOOT HEATER', {
      ...pale,
      bar: 1,
      legends: [
        ['OFF', -50],
        ['LOW', 0],
        ['HIGH', 50],
      ],
      at: () => -0.8,
      ls: 2.5,
    })
      .knob(m(452), 244, 9, 'SHOULDER HEATER', {
        ...pale,
        bar: 1,
        legends: [
          ['OFF', -50],
          ['LOW', 0],
          ['HIGH', 50],
        ],
        at: () => -0.8,
        ls: 2.5,
      })
      .knob(m(366), 246, 9, 'INBD DSPL', {
        ...pale,
        bar: 1,
        legends: [
          ['ND', -50],
          ['NAV', 0],
          ['EICAS', 50],
        ],
        at: () => -0.8,
        ls: 2.5,
        tip: '內側顯示器來源',
      })
      .key(m(300), 246, 'HDG REF', () => ['NORM', WHITE], null, { w: 18, h: 13 })
      .plate(m(620) - 34, 232, 68, 24, '#171412')
      .text(m(620), 240, 'B-B77W08', 4.6)
      .text(m(620), 250, 'AK-BR', 3.4);
  }
  scr(0, pit.sq(instrumentsSystems.eicas), 4);
  {
    const c = on(P, at(154), 118);
    pit.screen(c.x, c.y, c.z - 0.006, 14, 0.078, 0.078, 300, (g, m) => I.standby(g, m), { rate: 4, bezel: '#26221f' });
    P.unit([at(154) - 52, 10, at(154) + 52, 62], { bg: tone(st.main, 0.93), cams: [], z: 0.0045 })
      .key(at(154) - 25, 36, 'EFB', W0, null, { w: 17, h: 13 })
      .key(at(154) + 25, 36, 'CTRL WHL', W0, null, { w: 17, h: 13 });
    P.knob(at(154) + 26, 178, 5, '', { at: () => s.baro * 0.2, turn: (d) => sim.do('baro', -d), tip: '備用儀表氣壓撥定' });
  }
  // Right of the engine display: ground proximity keys, gear lever, alternate gear
  const gx = at(-154);
  P.unit([gx - 52, 8, gx + 52, 200], { bg: tone(st.main, 0.93), z: 0.0045, cams: [] });
  const lamp = () => {
    const g = sim.f.gear;
    return !s.dc ? ['', ''] : g > 0.95 ? ['DOWN', GREEN] : g < 0.05 ? ['UP', WHITE] : ['▨▨', AMBER];
  };
  P.text(gx, 16, 'GND PROX', 3.2);
  [
    ['G/S\nINHIBIT', null],
    ['FLAP\nOVRD', null],
    ['GEAR\nOVRD', null],
  ].forEach(([t], i) => P.key(gx - 31 + i * 31, 32, '', () => [t, '#c7bfae'], null, { w: 24, h: 15 }));
  P.key(
    gx + 31,
    54,
    '',
    () => (s.terr ? ['TERR', GREEN] : ['TERR\nOVRD', '#c7bfae']),
    () => (s.terr = !s.terr),
    { w: 24, h: 15, tip: '在導航顯示器上顯示地形' },
  );
  {
    const b = over(pit, P, gx - 18, 124);
    round(b.look('#050606', 0), 0.015, 0.092, 0.003, 0, -0.046, 0.0052, 0.007, 2);
    b.pop();
  }
  P.text(gx - 2, 84, 'UP', 3.8)
    .text(gx - 2, 166, 'DN', 3.8)
    .tall(gx - 41, 124, 'LANDING GEAR', 3.2);
  gearLever(pit, on(P, gx - 18, 124, 0.004), 14, 0.034, true);
  P.key(gx + 29, 92, 'GEAR', lamp, null, { w: 24, h: 16 })
    .key(gx + 29, 130, 'LOCK OVRD', W0, null, { round: true, w: 11, h: 11, ls: 2.4 })
    .key(gx + 29, 166, 'ALTN GEAR', () => (sim.f.gravity ? ['DOWN', AMBER] : ['NORM', '#c7bfae']), () => sim.do('gearAlt'), { id: 'gearAlt', w: 20, h: 13, ls: 2.4 });
  // Strip below: name plate, autobrake, flap limits
  P.plate(at(0) - 66, 216, 132, 19, tone(st.main, 0.72))
    .text(at(0), 226, 'BOEING 777', 9.5, '#e9dfc9')
    .text(at(0), 262, 'FLAP LIMIT  1-265K  5-245K  15-230K  20-225K\n25-200K  30-180K     EXTEND 270K / .82M', 2.7);
  P.knob(gx - 14, 250, 11, 'AUTOBRAKE', {
    ...pale,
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
  P.knob(at(154), 250, 9, 'EICAS SOURCE', {
    ...pale,
    bar: 1,
    legends: [
      ['LWR CTR', -50],
      ['NORM', 0],
      ['R INBD', 50],
    ],
    at: () => 0,
    ls: 2.5,
  });
  // Glareshield: mode control panel, display select panel beside it, selectors at both ends
  glareshield(pit, X, {
    c: '#2b2623',
    top: (a) => -0.205 - clamp((a - 0.42) / 0.2, 0, 1) ** 1.5 * 0.045 - clamp((a - 0.62) / 0.4, 0, 1) * 0.015,
    low: () => -0.33,
    lip: (a) => 0.8 - clamp((a - 0.6) / 0.42, 0, 1) ** 1.5 * 0.13,
  });
  for (const x of [0.52, 0.18, -0.18, -0.52]) lamp1(pit, x, -0.339, 0.85);
  const G = tone(st.main, 0.98),
    base = '#14110f',
    F = pit.panel(338, 76, { x: 0.037, y: -0.27, z: 0.797, t: 6 }, { bg: G, base, ppm: 4.8, name: 'MCP 模式控制面板' });
  F.unit([1, 1, 337, 75], { cams: [6, 70], z: 0.003 });
  mcp(pit, F, true, st.knob);
  for (const k of [1, -1]) {
    const E = pit.panel(
      131,
      72,
      { x: k > 0 ? 0.274 : -0.279, y: -0.271, z: 0.797, t: 6 },
      { bg: G, base, ppm: 4.8, name: 'EFIS 顯示控制' },
    );
    E.unit([1, 1, 130, 71], { cams: [6, 66], z: 0.003 });
    efis(pit, E, k, true, st.knob);
    const S = pit.panel(76, 40, { x: k * 0.39, y: -0.279, z: 0.795, t: 6 }, { bg: '#332d29', base, ppm: 4, name: '主警告' }),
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
  {
    const D = pit.panel(74, 72, { x: -0.1735, y: -0.271, z: 0.797, t: 6 }, { bg: G, base, ppm: 4.8, name: 'DSP 顯示選擇面板' }),
      go = (p: string) => () => {
        s.auto = false;
        s.page = p;
      };
    D.unit([1, 1, 73, 71], { cams: [], z: 0.003 }).text(37, 7, 'DISPLAY SELECT', 2.7);
    ['L INBD', 'LWR CTR', 'R INBD'].forEach((t, i) =>
      D.key(14 + i * 23, 17, '', () => [i === 1 ? '▬▬' : '', GREEN, t, WHITE], null, { w: 19, h: 10 }),
    );
    [
      ['ENG', 'ENG'],
      ['STAT', 'APU'],
      ['', ''],
      ['ELEC', 'ELEC'],
      ['HYD', 'HYD'],
      ['FUEL', 'FUEL'],
      ['AIR', 'BLEED'],
      ['DOOR', 'DOOR'],
      ['GEAR', 'WHEEL'],
      ['FCTL', 'F/CTL'],
    ].forEach(
      ([t, p], i) =>
        t &&
        D.key(14 + (i % 3) * 23, 31 + ((i / 3) | 0) * 11, '', () => [s.page === p && !s.auto ? '▬' : '', GREEN, t, WHITE], go(p), {
          w: 19,
          h: 9,
          tip: `下顯示器：${t}`,
        }),
    );
    D.key(48, 66, 'CANC/RCL', W0, () => (s.auto = true), { w: 24, h: 6, ls: 2.4, tip: '回到自動換頁' });
  }
  // Forward stand: two control display units with the lower display between them
  const E = pit.panel(480, 246, { x: 0, y: -0.712, z: 0.793, t: 47 }, { bg: st.low, base, ppm: 2.9, name: '飛行管理電腦' });
  E.tilt = 47;
  E.unit([2, 2, 148, 244], { cams: [16, 230], z: 0.002 })
    .unit([332, 2, 478, 244], { cams: [16, 230], z: 0.002 })
    .unit([150, 2, 330, 244], { cams: [], z: 0.002 });
  cdu(pit, E, 2, 4);
  cdu(pit, E, 332, 4);
  {
    const c = on(E, 240, 108);
    pit.screen(c.x, c.y, c.z - 0.003, 47, 0.158, 0.158, 512, pit.sq(instrumentsSystems.systemPage), { rate: 6, bezel: '#2a2623' });
  }
  quadrant(pit, -0.782, 0.575, { wide: true, c: '#8a7660', grip: '#e9e4d4', flap: '#eeeae0', brake: '#eeeae0' });
  B.look(st.low, 7).box(0.46, 0.42, 0.34, 0, -1.25, 0.58);
  aft787(pit, W, st);
  overhead787(pit, W, st, NAMES);
}
