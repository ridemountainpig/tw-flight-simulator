// Displays of the Boeings: engines and crew alerts, the second engine page, reference data under the tall screens, and the pages of the management computer.
import { FT, KT, NM, clamp, windFrom } from '../core/core';
import { black, C, line, pad, text } from './instruments';
import { systemPage } from './instruments-systems';
import type { Foot } from './instruments-airbus';
import type { Sim } from '../main';

type G = CanvasRenderingContext2D;
const SWEEP = Math.PI * 1.17,
  MOVING = (sim: Sim) => Math.abs(sim.f.flap - sim.f.controls.flaps) > 0.05;

/** Round gauge that opens at three o'clock: shaded up to the needle, amber and red marks at the limits, the commanded value outside. */
function gauge(
  g: G,
  x: number,
  y: number,
  r: number,
  v: number,
  label: string,
  o: { max: number; amber?: number; red: number; want?: number },
) {
  const A = (q: number) => SWEEP * clamp(q / o.max, 0, 1.02),
    a = A(v),
    c = v > o.red ? C.red : o.amber && v > o.amber ? C.amber : C.white,
    arc = (from: number, to: number, col: string, w: number, q = r) => {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.arc(x, y, q, from, to);
      g.stroke();
    },
    tick = (q: number, col: string, w: number, out: number) => {
      g.strokeStyle = col;
      g.lineWidth = w;
      line(g, x + Math.cos(A(q)) * (r - 2), y + Math.sin(A(q)) * (r - 2), x + Math.cos(A(q)) * (r + out), y + Math.sin(A(q)) * (r + out));
    };
  g.fillStyle = c === C.white ? '#3b444c' : c === C.red ? '#5a1d18' : '#5a4312';
  g.beginPath();
  g.moveTo(x, y);
  g.arc(x, y, r - 1, 0, a);
  g.fill();
  arc(0, A(o.max), C.white, 2.5);
  for (let i = 0; i <= 10; i += 2) {
    const q = (o.max * i) / 10;
    g.strokeStyle = C.white;
    g.lineWidth = 2;
    line(g, x + Math.cos(A(q)) * (r - 7), y + Math.sin(A(q)) * (r - 7), x + Math.cos(A(q)) * r, y + Math.sin(A(q)) * r);
  }
  if (o.want != null) {
    // what the thrust levers ask for, while the engine is still on its way there
    if (Math.abs(o.want - v) > 0.012 * o.max) arc(Math.min(A(o.want), a), Math.max(A(o.want), a), C.white, 2, r - 11);
    tick(o.want, C.green, 3, 9);
  }
  if (o.amber) tick(o.amber, C.amber, 3, 8);
  tick(o.red, C.red, 4, 11);
  g.strokeStyle = c;
  g.lineWidth = 3;
  line(g, x, y, x + Math.cos(a) * r, y + Math.sin(a) * r);
  g.fillStyle = C.back;
  g.fillRect(x + 2, y - 38, 74, 28);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  g.strokeRect(x + 2, y - 38, 74, 28);
  text(g, label, x + 72, y - 23, c, 20, 'right', 700);
}
/** The rating the engines are working to. */
const rating = (sim: Sim) => {
  const { f, ap } = sim;
  if (f.onGround || (f.agl < 460 && f.v[1] > 1.5)) return 'TO';
  if (ap.appr || (f.controls.flaps > 2 && f.v[1] < 0)) return 'G/A';
  return ap.vert === 'CLB' || f.controls.throttle > 0.8 ? 'CLB' : 'CRZ';
};
const hydraulics = (sim: Sim): [string, number][] => {
  const on = sim.f.powered,
    full = sim.f.type.id === 'B787' ? 5000 : 3000,
    names = sim.f.type.id === 'B737' ? ['A', 'B'] : ['L', 'C', 'R'];
  return names.map((n, i) => [n, on ? Math.round((full * (1 - 0.006 * ((i * 7 + 3) % 4))) / 10) * 10 : 0]);
};
/** Engine display with crew alerts, fuel, landing gear and flaps. */
export function eicas(g: G, sim: Sim) {
  const { f, sys } = sim,
    T = f.type,
    small = T.id === 'B737';
  black(g, 512, 512);
  text(g, 'TAT', 20, 18, C.cyan, 14, 'left');
  text(
    g,
    `${Math.round(f.temp - 273 + f.tas ** 2 / 2010) >= 0 ? '+' : ''}${Math.round(f.temp - 273 + f.tas ** 2 / 2010)}c`,
    54,
    18,
    C.white,
    16,
    'left',
  );
  text(g, rating(sim), 176, 18, C.green, 18, 'center', 700);
  const xs = [84, 250];
  f.engines.forEach((e, i) => {
    const x = xs[i],
      want = e.run ? T.idle + (1 - T.idle) * clamp(e.lever ?? f.controls.throttle, 0, 1) : null;
    gauge(g, x, 90, 50, e.n1, (e.n1 * 100).toFixed(1), { max: 1.1, red: 1.04, want: f.rev > 0.1 ? null : want });
    gauge(g, x, 200, 50, e.egt, String(Math.round(e.egt)), { max: 1050, amber: 915, red: 960 });
    if (f.rev > 0.1) text(g, 'REV', x + 34, 40, f.rev > 0.9 ? C.green : C.amber, 16);
    if (e.fire) text(g, 'FIRE', x - 26, 66, C.red, 16, 'center', 700);
    else if (!e.run && !f.onGround) text(g, 'ENG FAIL', x - 6, 66, C.amber, 14, 'center', 700);
    if (sys.starting[i]) text(g, 'START', x - 26, 176, C.white, 13);
  });
  text(g, 'N1', 167, 122, C.cyan, 14);
  text(g, 'EGT', 167, 230, C.cyan, 14);
  if (small) {
    f.engines.forEach((e, i) => {
      text(g, (e.n2 * 100).toFixed(1), xs[i] + 8, 278, C.white, 19);
      text(g, (e.flow * 3.6).toFixed(2), xs[i] + 8, 304, C.white, 19);
    });
    text(g, 'N2', 175, 278, C.cyan, 14);
    text(g, 'FF', 175, 304, C.cyan, 14);
  }
  // Fuel: centre tank first, the wings are what is left when it is empty
  const wing = Math.min(f.fuel, T.fuelMax * 0.6) / 2,
    mid = Math.max(0, f.fuel - 2 * wing),
    y0 = small ? 332 : 284,
    low = f.fuel < T.fuelMax * 0.05;
  text(g, 'FUEL QTY', 30, y0, C.cyan, 14, 'left');
  text(g, 'KGS X 1000', 312, y0, C.cyan, 13, 'right');
  for (const [x, n, v] of [
    [70, small ? '1' : 'L', wing],
    [175, small ? 'CTR' : 'C', mid],
    [280, small ? '2' : 'R', wing],
  ] as [number, string, number][]) {
    const full = n === 'CTR' || n === 'C' ? T.fuelMax * 0.4 : T.fuelMax * 0.3;
    text(g, (v / 1000).toFixed(2), x, y0 + 26, low ? C.amber : C.white, 20);
    text(g, n, x, y0 + 46, C.cyan, 12);
    g.strokeStyle = C.grey;
    g.lineWidth = 2;
    g.strokeRect(x - 34, y0 + 56, 68, 7);
    g.fillStyle = low ? C.amber : C.white;
    g.fillRect(x - 34, y0 + 56, 68 * clamp(v / full, 0, 1), 7);
  }
  text(g, 'TOTAL', 126, y0 + 82, C.cyan, 14, 'right');
  text(g, (f.fuel / 1000).toFixed(1), 220, y0 + 82, low ? C.amber : C.white, 21, 'right', 700);
  if (small) {
    text(g, 'HYD', 30, 446, C.cyan, 14, 'left');
    text(g, 'PRESS', 66, 446, C.cyan, 12, 'left');
    hydraulics(sim).forEach(([n, v], i) => {
      text(g, n, 142 + i * 94, 446, C.cyan, 14);
      text(g, v, 208 + i * 94, 446, v < 1500 ? C.amber : C.white, 18, 'right');
    });
    text(g, 'OIL P', 30, 470, C.cyan, 14, 'left');
    text(g, 'VIB', 30, 494, C.cyan, 14, 'left');
    f.engines.forEach((e, i) => {
      text(g, Math.round(e.n2 * 55), 190 + i * 94, 470, e.run && e.n2 < 0.3 ? C.amber : C.white, 17);
      text(g, (e.n1 * 0.6).toFixed(1), 190 + i * 94, 494, C.white, 17);
    });
  } else {
    // Air: ducts, cabin and landing height
    g.strokeStyle = C.grey;
    g.lineWidth = 2;
    line(g, 16, 388, 330, 388);
    const cab = sys.cabinAlt / FT,
      row = (x: number, y: number, t: string, v: string | number, c = C.white) => {
        text(g, t, x, y, C.cyan, 13, 'left');
        text(g, v, x + 142, y, c, 18, 'right');
      };
    row(24, 412, 'DUCT L', f.engines[0].run ? Math.round(22 + f.engines[0].n2 * 18) : 0);
    row(24, 440, 'DUCT R', f.engines[1].run ? Math.round(22 + f.engines[1].n2 * 18) : 0);
    row(24, 468, 'HYD', hydraulics(sim)[1][1], f.powered ? C.white : C.amber);
    row(186, 412, 'CAB ALT', Math.round(cab / 50) * 50, cab > 10000 ? C.red : cab > 8500 ? C.amber : C.white);
    row(186, 440, 'ΔP', sys.pressure.toFixed(1));
    row(186, 468, 'LDG ALT', sim.arr ? Math.round(sim.arr.elevation / FT) : '---');
    text(g, 'AUTO', 328, 492, C.green, 12, 'right');
  }
  g.strokeStyle = C.grey;
  g.lineWidth = 2;
  line(g, 344, 8, 344, 504);
  let y = 26;
  for (const [l, t] of sys.alerts) {
    text(g, String(t).slice(0, 16), 352, y, l === 3 ? C.red : C.amber, 15, 'left', 700);
    y += 22;
  }
  for (const t of sys.memos()) {
    text(g, t.slice(0, 16), 352, y, C.white, 14, 'left');
    y += 20;
  }
  const G = f.gear,
    last = T.flapName.length - 1;
  if (G > 0.02 || f.flap > 0.05 || sys.fail.gear) {
    const c = G > 0.95 ? C.green : C.amber,
      down = G > 0.95;
    for (const [x, yy] of [
      [394, 330],
      [462, 330],
      [428, 298],
    ]) {
      if (G < 0.02) continue;
      g.strokeStyle = c;
      g.lineWidth = 2.5;
      g.strokeRect(x - 26, yy - 13, 52, 26);
      if (down) text(g, 'DOWN', x, yy, c, 14, 'center', 700);
      else for (let k = -2; k < 3; k++) line(g, x + k * 10 - 5, yy + 12, x + k * 10 + 5, yy - 12);
    }
    text(g, G < 0.02 ? 'GEAR UP' : 'GEAR', 428, 358, C.cyan, 13);
  }
  if (f.flap > 0.05 || f.controls.flaps || f.onGround) {
    const c = MOVING(sim) ? C.magenta : C.green,
      at = (q: number) => 380 + (90 * q) / last;
    g.strokeStyle = C.white;
    g.lineWidth = 2;
    g.strokeRect(400, 380, 22, 90);
    g.fillStyle = C.white;
    g.fillRect(400, 380, 22, (90 * f.flap) / last);
    for (let i = 0; i <= last; i++) line(g, 394, at(i), 400, at(i));
    g.strokeStyle = c;
    g.lineWidth = 3;
    line(g, 392, at(f.controls.flaps), 430, at(f.controls.flaps));
    text(g, T.flapName[f.controls.flaps], 450, at(f.controls.flaps), c, 19, 'center', 700);
    text(g, 'FLAPS', 412, 490, C.cyan, 13);
  }
}
/** Upright scale with a pointer on the side that faces the middle of the display. */
function upright(
  g: G,
  x: number,
  y: number,
  h: number,
  side: number,
  v: number,
  lo: number,
  amber: number,
  red: number,
  max: number,
  label: string | number,
) {
  const Y = (q: number) => y + h - (h * clamp(q, 0, max)) / max,
    c = v > red || v < lo ? C.red : v > amber ? C.amber : C.white;
  g.lineWidth = 3;
  g.strokeStyle = C.white;
  line(g, x, Y(lo), x, Y(amber));
  g.strokeStyle = C.amber;
  line(g, x, Y(amber), x, Y(red));
  g.strokeStyle = C.red;
  g.lineWidth = 4;
  line(g, x - 7, Y(red), x + 7, Y(red));
  if (lo > 0) line(g, x - 7, Y(lo), x + 7, Y(lo));
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(x + side * 3, Y(v));
  g.lineTo(x + side * 16, Y(v) - 7);
  g.lineTo(x + side * 16, Y(v) + 7);
  g.fill();
  text(g, label, x - side * 34, y + h / 2, c, 19);
}
const oil = (e, sys) => ({
  p: e.n2 * 62,
  t: e.run ? 30 + e.n2 * 65 : Math.max(15, sys.oat),
  q: e.run ? 14 + e.n2 * 4 : 19,
  v: e.n1 * 0.6,
});
/** The second engine page: core speed, fuel flow, oil and vibration. */
export function secondary(g: G, sim: Sim) {
  const { f, sys } = sim;
  black(g, 512, 512);
  const xs = [150, 362];
  f.engines.forEach((e, i) => {
    const o = oil(e, sys),
      x = xs[i],
      s = i ? -1 : 1;
    gauge(g, x - 8, 62, 46, e.n2, (e.n2 * 100).toFixed(1), { max: 1.1, red: 1.05 });
    text(g, (e.flow * 3.6).toFixed(1), x, 146, C.white, 21);
    upright(g, x, 178, 78, s, o.p, e.run ? 13 : 0, 88, 96, 100, Math.round(o.p));
    upright(g, x, 280, 78, s, o.t, 0, 132, 155, 165, Math.round(o.t));
    text(g, o.q.toFixed(0), x, 388, C.white, 21);
    upright(g, x, 416, 78, s, o.v, 0, 3.9, 4.6, 5, o.v.toFixed(1));
    if (!e.run) text(g, sys.starting[i] ? 'START' : 'OFF', x + s * -84, 62, sys.starting[i] ? C.green : C.amber, 14);
  });
  for (const [t, y] of [
    ['N2', 92],
    ['FF', 146],
    ['OIL PRESS', 217],
    ['OIL TEMP', 319],
    ['OIL QTY', 388],
    ['VIB', 455],
  ] as [string, number][])
    text(g, t, 256, y, C.cyan, 15);
}
/** The same figures as a strip, under the engine display of the tall screens. */
export const engineFoot: Foot = (g, sim, h) => {
  const { f, sys } = sim,
    row = (h - 16) / 6;
  g.strokeStyle = C.grey;
  g.lineWidth = 2;
  line(g, 12, 2, 500, 2);
  ['N2', 'FF', 'OIL PRESS', 'OIL TEMP', 'OIL QTY', 'VIB'].forEach((t, k) => text(g, t, 167, 18 + k * row, C.cyan, 13));
  f.engines.forEach((e, i) => {
    const o = oil(e, sys);
    [(e.n2 * 100).toFixed(1), (e.flow * 3.6).toFixed(1), Math.round(o.p), Math.round(o.t), o.q.toFixed(0), o.v.toFixed(1)].forEach((t, k) =>
      text(g, t, i ? 262 : 72, 18 + k * row, e.run || k === 3 || k === 4 ? C.white : C.amber, 18),
    );
  });
  g.strokeStyle = C.grey;
  line(g, 344, 12, 344, h - 10);
  text(g, 'HYD PRESS', 428, 18, C.cyan, 13);
  hydraulics(sim).forEach(([n, v], i) => {
    text(g, n, 382, 18 + (i + 1) * row, C.cyan, 14);
    text(g, v, 476, 18 + (i + 1) * row, v < 1500 ? C.amber : C.white, 18, 'right');
  });
  text(g, 'APU', 382, 18 + 5 * row, C.cyan, 13);
  text(
    g,
    sys.apu > 0.95 ? 'RUNNING' : sys.apuStart ? `${Math.round(sys.apu * 100)}%` : 'OFF',
    488,
    18 + 5 * row,
    sys.apu > 0.95 ? C.green : C.white,
    15,
    'right',
  );
};
/** Under the flight display: reference speeds, minimums and where the aircraft lands. */
export const reference: Foot = (g, sim, h) => {
  const { f, ap, sys } = sim,
    s = f.speeds(),
    kt = (v: number) => (v ? `${Math.round(v / KT)}` : '---'),
    up = f.onGround || (f.agl < 900 && f.v[1] > 1),
    row = h / 4.2,
    put = (x: number, i: number, t: string, v: string | number, c = C.white) => {
      text(g, t, x, 20 + i * row, C.cyan, 14, 'left');
      text(g, v, x + 216, 20 + i * row, c, 18, 'right');
    };
  g.strokeStyle = C.grey;
  g.lineWidth = 2;
  line(g, 12, 2, 500, 2);
  line(g, 256, 12, 256, h - 10);
  (up
    ? [
        ['V1', kt(s.v1), C.green],
        ['VR', kt(s.vr), C.green],
        ['V2', kt(s.v2), C.green],
        ['FLAPS UP', kt(s.clean), C.white],
      ]
    : [
        [`VREF ${f.type.flapName.at(-1)}`, kt(s.ref), C.green],
        ['VAPP', kt(s.ref + 5 * KT), C.magenta],
        ['FLAPS UP', kt(s.clean), C.white],
        ['MAX FLAP', `${f.type.flapSpeed[Math.round(f.controls.flaps)] ?? f.type.vmo}`, C.white],
      ]
  ).forEach(([t, v, c], i) => put(18, i, t, v, c));
  put(274, 0, 'RWY', ap.ils ? `${ap.ils.airport} ${ap.ils.name}` : (sim.dep?.name ?? '---'));
  put(274, 1, 'ILS', ap.ils ? ap.ils.freq : '---', C.magenta);
  put(274, 2, 'MINS', `${sys.minimums} FT`, C.green);
  put(274, 3, 'GR WT', `${(f.mass / 1000).toFixed(1)} T`);
};
const NAMES = {
  WHEEL: 'GEAR',
  'F/CTL': 'FLIGHT CONTROLS',
  PRESS: 'AIR',
  BLEED: 'BLEED AIR',
  COND: 'AIR COND',
  DOOR: 'DOORS',
  FUEL: 'FUEL',
  HYD: 'HYDRAULIC',
  ELEC: 'ELECTRICAL',
  APU: 'APU',
};
/** Lower display: engines unless one of the system drawings is called up. */
export function lower(g: G, sim: Sim) {
  const p = sim.sys.page;
  if (p === 'ENG' || p === 'CRUISE') return secondary(g, sim);
  systemPage(g, sim, NAMES[p] ?? p);
}

/** Pages of the flight management computer, on the same 400 by 340 as the Airbus one. */
export function fmc(g: G, sim: Sim, page: string) {
  const { f, plan, ap, sys } = sim,
    row = (i: number) => 58 + i * 42,
    T = (t: string | number, x: number, y: number, c = C.white, s = 17, a = 'left') => text(g, t, x, y, c, s, a),
    d = (m: number) => (m < 18520 ? (m / NM).toFixed(1) : (m / NM).toFixed(0)),
    title = (t: string, n = '1/1') => {
      T(t, 200, 18, C.white, 18, 'center');
      T(n, 388, 18, C.white, 12, 'right');
    },
    left = (i: number, t: string, v: string | number, c = C.white) => {
      T(t, 14, row(i) - 19, C.cyan, 12);
      T(v, 12, row(i), c, 19);
    },
    right = (i: number, t: string, v: string | number, c = C.white) => {
      T(t, 386, row(i) - 19, C.cyan, 12, 'right');
      T(v, 388, row(i), c, 19, 'right');
    },
    dashes = (y: number) => T('-'.repeat(38), 200, y, C.white, 13, 'center'),
    level = (m: number) => (m / FT > 13000 ? `FL${pad(m / FT / 100)}` : `${Math.round(m / FT / 10) * 10}`);
  black(g, 400, 340);
  if (page === 'F-PLN') {
    if (!plan) {
      title('RTE 1 LEGS');
      return T('NO ACTIVE ROUTE', 200, 160, C.white, 18, 'center');
    }
    title('ACT RTE 1 LEGS', `1/${Math.max(1, Math.ceil((plan.points.length - plan.i) / 6))}`);
    let at = [f.p[0], f.p[2]];
    plan.points.slice(plan.i, plan.i + 6).forEach((p, i) => {
      const leg = Math.hypot(p.x - at[0], p.z - at[1]),
        crs = (Math.atan2(p.x - at[0], -(p.z - at[1])) * 180) / Math.PI;
      at = [p.x, p.z];
      T(`${pad((crs + 360) % 360)}°`, 14, row(i) - 19, C.white, 12);
      T(`${d(leg)}NM`, 190, row(i) - 19, C.white, 12, 'right');
      T(p.code ?? p.name, 12, row(i), i ? C.white : C.magenta, 20);
      T(`${p.alt != null && p.alt < 3050 ? 180 : 250}/`, 312, row(i), C.white, 17, 'right');
      T(level(p.alt ?? plan.cruise), 388, row(i), C.white, 17, 'right');
    });
    dashes(308);
    T('<RTE 2 LEGS', 12, 326, C.white, 14);
    T('RTE DATA>', 388, 326, C.white, 14, 'right');
  }
  if (page === 'INIT') {
    title('PERF INIT');
    left(0, 'GR WT', (f.mass / 1000).toFixed(1));
    left(1, 'FUEL', `${(f.fuel / 1000).toFixed(1)} CALC`);
    left(2, 'ZFW', ((f.mass - f.fuel) / 1000).toFixed(1));
    left(3, 'RESERVES', (f.type.fuelMax * 0.00008).toFixed(1));
    left(4, 'FLT NO', sim.callsign ?? '----');
    right(0, 'CRZ ALT', plan ? level(plan.cruise) : '-----');
    right(1, 'COST INDEX', '30');
    right(2, 'ORIGIN/DEST', plan ? `${plan.from?.icao ?? '----'}/${plan.to.icao}` : '----/----');
    right(3, 'CRZ CG', '27.4%');
    dashes(286);
    T('<INDEX', 12, 316, C.white, 16);
    T('THRUST LIM>', 388, 316, C.white, 16, 'right');
  }
  if (page === 'PERF') {
    const s = f.speeds(),
      kt = (v: number) => `${Math.round(v / KT)}KT`;
    if (f.onGround) {
      title('TAKEOFF REF');
      left(0, 'FLAPS', f.type.flapName[f.type.flapTake]);
      left(1, 'RUNWAY', sim.dep ? `RW${sim.dep.name}` : '----');
      left(2, 'RWY LENGTH', sim.dep ? `${Math.round(sim.dep.len)}M` : '----');
      left(3, 'CG', '27.4%');
      right(0, 'V1', kt(s.v1), C.green);
      right(1, 'VR', kt(s.vr), C.green);
      right(2, 'V2', kt(s.v2), C.green);
      right(3, 'GR WT', (f.mass / 1000).toFixed(1));
    } else {
      title(plan?.phase === 'approach' || ap.appr ? 'APPROACH REF' : 'ACT ECON CLB');
      left(0, 'GROSS WT', (f.mass / 1000).toFixed(1));
      left(1, 'MINIMUMS', `${sys.minimums}FT`);
      left(2, ap.ils ? `${ap.ils.airport}${ap.ils.name}` : 'RUNWAY', ap.ils ? `${Math.round(ap.ils.len)}M` : '----');
      left(3, 'ILS/CRS', ap.ils ? `${ap.ils.freq}/${pad((ap.ils.h * 180) / Math.PI)}°` : '-----', C.green);
      f.type.flapName.slice(-3).forEach((n, i, a) => {
        const v = f.stallSpeed(f.type.flapMax.length - a.length + i) * 1.23;
        right(i, 'FLAPS   VREF', `${n}   ${kt(v)}`, i === a.length - 1 ? C.green : C.white);
      });
      right(3, 'WIND CORR', '+05KT');
    }
    dashes(286);
    T('<INDEX', 12, 316, C.white, 16);
    T('THRUST LIM>', 388, 316, C.white, 16, 'right');
  }
  if (page === 'PROG') {
    title(`${sim.callsign ?? ''} PROGRESS`, '1/2');
    if (!plan) return T('NO ACTIVE ROUTE', 200, 160, C.white, 18, 'center');
    T('TO', 14, row(0) - 19, C.cyan, 12);
    T('DTG', 200, row(0) - 19, C.cyan, 12, 'right');
    T('ETA', 290, row(0) - 19, C.cyan, 12, 'right');
    T('FUEL', 386, row(0) - 19, C.cyan, 12, 'right');
    const ff = f.engines.reduce((a: number, e) => a + e.flow, 0);
    let at = [f.p[0], f.p[2]],
      sum = 0;
    plan.points.slice(plan.i, plan.i + 4).forEach((p, i) => {
      sum += Math.hypot(p.x - at[0], p.z - at[1]);
      at = [p.x, p.z];
      const s = sum / Math.max(f.gs, 70),
        m = sim.minuteOfDay + s / 60;
      T(p.code ?? p.name, 12, row(i), i ? C.white : C.magenta, 19);
      T(d(sum), 200, row(i), C.white, 18, 'right');
      T(`${pad(((m / 60) | 0) % 24, 2)}${pad((m % 60) | 0, 2)}Z`, 290, row(i), C.white, 18, 'right');
      T((Math.max(0, f.fuel - ff * s) / 1000).toFixed(1), 388, row(i), C.white, 18, 'right');
    });
    left(4, 'WIND', `${pad(windFrom(f.windNow))}°/${Math.round(Math.hypot(f.windNow[0], f.windNow[2]) / KT)}KT`);
    right(4, 'DEST DTG', `${d(plan.left(f))}NM`);
    T(`XTK ERROR ${Math.abs((plan.xt ?? 0) / NM).toFixed(1)}NM`, 12, 316, C.white, 14);
  }
  if (page === 'FUEL') {
    const ff = f.engines.reduce((a: number, e) => a + e.flow, 0);
    title('FUEL PROGRESS', '2/2');
    f.engines.forEach((e, i) => (i ? right : left)(0, `FUEL FLOW ${i ? 'R' : 'L'}`, `${(e.flow * 3.6).toFixed(2)}`));
    left(1, 'TOTALIZER', `${(f.fuel / 1000).toFixed(1)}`);
    right(1, 'CALCULATED', `${(f.fuel / 1000).toFixed(1)}`);
    left(2, 'ENDURANCE', ff > 0.001 ? `${pad((f.fuel / ff / 3600) | 0, 2)}+${pad((f.fuel / ff / 60) % 60, 2)}` : '--+--');
    right(2, 'AT DEST', plan ? `${(Math.max(0, f.fuel - (ff * plan.left(f)) / Math.max(f.gs, 70)) / 1000).toFixed(1)}` : '---');
    left(3, 'GR WT', (f.mass / 1000).toFixed(1));
  }
  if (page === 'RAD') {
    title('NAV RADIO');
    left(0, 'VOR L', '116.10');
    right(0, 'VOR R', '113.50');
    left(1, 'ILS', ap.ils ? `${ap.ils.freq}/${pad((ap.ils.h * 180) / Math.PI)}°` : 'PARK', C.green);
    right(1, 'RUNWAY', ap.ils ? `${ap.ils.airport}${ap.ils.name}` : '-----');
    left(2, 'VHF', sim.atc?.freq ?? '118.100');
    right(2, 'XPDR', sim.squawk ?? '2000');
  }
  if (page === 'DATA') {
    title('IDENT');
    left(0, 'MODEL', f.type.short);
    left(1, 'NAV DATA', 'TAIWAN');
    right(1, 'ACTIVE', 'DEC03DEC31/26');
    left(2, 'DRAG/FF', '+0.0/+0.0');
    dashes(286);
    T('<INDEX', 12, 316, C.white, 16);
    T('POS INIT>', 388, 316, C.white, 16, 'right');
  }
}
