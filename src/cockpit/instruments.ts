// Displays, drawn on canvas: primary flight, navigation, engines, system pages, flight management and the light aircraft set.
export * from './instruments-systems';
export * from './instruments-map';
export * from './instruments-g1000';
import { fmc } from './instruments-boeing';
import { DEG, KT, FT, NM, clamp, wrap, angle, windFrom } from '../core/core';
import { AIRPORTS } from '../world/airport';
import type { Sim } from '../main';
import type { Flight } from '../flight/physics';
export const C = {
  sky: '#2477c9',
  soil: '#80501f',
  white: '#f2f4f5',
  green: '#30e363',
  cyan: '#3fd6f7',
  magenta: '#ff70f0',
  amber: '#ffab24',
  red: '#ff3a30',
  yellow: '#ffe24a',
  grey: '#5a6670',
  dim: '#8b959d',
  back: '#04070a',
};
export const font = (n: number, w = 600) => `${w} ${n}px "B612 Mono", ui-monospace, Menlo, monospace`,
  near = (a: number, b: number) => ((a - b + 540) % 360) - 180,
  pad = (n: number, k = 3) => String(Math.round(n)).padStart(k, '0');
export const line = (g, ...p) => {
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
};
let grow = 1; // the flight displays print their small characters larger, so they read from the seat
export const text = (
  g: CanvasRenderingContext2D,
  t: number | string | string | number,
  x: number | string | number,
  y: number | string | number,
  c: string,
  n = 16,
  a = 'center',
  w = 600,
) => {
  g.font = font(n < 20 ? n * grow : n, w);
  g.textAlign = a as any;
  g.textBaseline = 'middle';
  g.fillStyle = c;
  g.fillText(t as any, x as any, y as any);
};
export const black = (g: CanvasRenderingContext2D, w: number, h: number) => {
  g.fillStyle = C.back;
  g.fillRect(0, 0, w, h);
};
export const altText = (sim: Sim) => sim.f.altitude / FT;

export const mode = (sim: Sim) => {
  const { ap, f } = sim,
    t = f.controls.throttle,
    T = f.type,
    b = T.maker !== 'airbus';
  return {
    thr: ap.thr
      ? ap.vert === 'FLARE'
        ? b
          ? 'IDLE'
          : 'IDLE'
        : ap.vert === 'CLB'
          ? b
            ? 'N1'
            : 'THR CLB'
          : ap.vert === 'DES'
            ? b
              ? 'IDLE'
              : 'THR IDLE'
            : b
              ? 'SPD'
              : 'SPEED'
      : t > 0.97
        ? b
          ? 'TO/GA'
          : 'MAN TOGA'
        : t < 0.03
          ? ''
          : b
            ? ''
            : 'MAN THR',
    vert: {
      ALT: 'ALT',
      VS: 'V/S',
      CLB: b ? 'LVL CHG' : ap.lat === 'NAV' ? 'CLB' : 'OP CLB',
      DES: b ? 'LVL CHG' : ap.lat === 'NAV' ? 'DES' : 'OP DES',
      GS: 'G/S',
      FLARE: 'FLARE',
      ROLL: b ? 'ROLLOUT' : 'ROLL OUT',
    }[ap.vert],
    lat: { HDG: b ? 'HDG SEL' : 'HDG', NAV: b ? 'LNAV' : 'NAV', LOC: 'LOC' }[ap.lat],
    arm1: ap.gs ? 'G/S' : '',
    arm2: ap.loc ? 'LOC' : '',
    ap: ap.on ? (b ? 'CMD' : 'AP1') : '',
    fd: ap.fd ? (b ? 'FD' : '1FD2') : '',
    at: ap.thr ? 'A/THR' : '',
  };
};

/** Attitude ball. */
export function horizon(
  g: CanvasRenderingContext2D,
  f: Flight,
  cx: number,
  cy: number,
  px: number,
  clip,
  { synthetic = false, sim, reach = 999 }: any = {},
) {
  g.save();
  clip();
  g.clip();
  g.translate(cx, cy);
  g.rotate(-f.bank);
  g.translate(0, (f.pitch / DEG) * px);
  const s = g.createLinearGradient(0, -260, 0, 0);
  s.addColorStop(0, '#0f4f9c');
  s.addColorStop(1, '#3f94df');
  g.fillStyle = s;
  g.fillRect(-900, -1400, 1800, 1400);
  const e = g.createLinearGradient(0, 0, 0, 260);
  e.addColorStop(0, '#8d5a26');
  e.addColorStop(1, '#5c3813');
  g.fillStyle = e;
  g.fillRect(-900, 0, 1800, 1400);
  if (synthetic) ridge(g, f, sim, px);
  g.strokeStyle = C.white;
  g.lineWidth = 2.4;
  line(g, -900, 0, 900, 0);
  g.lineWidth = 2;
  for (let p = -30; p <= 40; p += 2.5) {
    if (!p || Math.abs(p - f.pitch / DEG) * px > reach /* leaves room for the bank scale and the radio height */) continue;
    const w = p % 10 ? (p % 5 ? 10 : 20) : 42,
      y = -p * px;
    line(g, -w, y, w, y);
    if (!(p % 10)) {
      text(g, Math.abs(p), -62, y, C.white, 16);
      text(g, Math.abs(p), 62, y, C.white, 16);
    }
  }
  g.restore();
}
/** Terrain ahead on the horizon, from the same relief as the outside view. */
function ridge(g, f: Flight, sim: Sim, px: number) {
  const t = sim.terrain;
  for (const [far, c] of [
    [22000, '#5b6b4a'],
    [12000, '#6d7a42'],
    [6000, '#7f8038'],
    [2800, '#8c7a34'],
  ]) {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(-420, 700);
    for (let i = -14; i <= 14; i++) {
      const a = f.heading + i * 2.6 * DEG,
        h = t.ground(f.p[0] + Math.sin(a) * (far as any), f.p[2] - Math.cos(a) * (far as any));
      g.lineTo(i * 2.6 * px, (-Math.atan2(h - f.p[1], far as any) / DEG) * px);
    }
    g.lineTo(420, 700);
    g.fill();
  }
}
/** The bank angle marks and pointer above the horizon. */
export function bankScale(g: CanvasRenderingContext2D, f: Flight, cx: number, cy: number, r: number, c = C.yellow) {
  g.save();
  g.translate(cx, cy);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    g.save();
    g.rotate(a * DEG);
    line(g, 0, -r, 0, a % 30 ? -r - 8 : -r - 15);
    g.restore();
  }
  g.rotate(-f.bank);
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(0, -r + 1);
  g.lineTo(-9, -r + 16);
  g.lineTo(9, -r + 16);
  g.fill();
  g.translate(clamp(f.ny * 60, -26, 26), 0);
  g.fillRect(-10, -r + 19, 20, 4);
  g.restore();
}
/** The flight director bars. */
export function director(g: CanvasRenderingContext2D, sim: Sim, cx: number, cy: number, px: number) {
  const { ap, f } = sim;
  if (!ap.fd || (f.onGround && ap.vert !== 'ROLL')) return;
  g.strokeStyle = f.type.maker === 'boeing' ? C.magenta : C.green;
  g.lineWidth = 3.4;
  const y = cy - clamp(ap.cue.pitch / DEG, -10, 10) * px,
    x = cx + clamp(ap.cue.bank / DEG, -30, 30) * 2;
  line(g, cx - 58, y, cx + 58, y);
  line(g, x, cy - 58, x, cy + 58);
}
/** The localizer and glide slope pointers. */
export function beams(g: CanvasRenderingContext2D, sim: Sim, cx: number, cy: number, xr: number, yb: number) {
  const b = sim.ap.beam;
  if (!b) return;
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (const k of [-2, -1, 1, 2]) {
    g.beginPath();
    g.arc(cx + k * 32, yb, 4, 0, 7);
    g.stroke();
    g.beginPath();
    g.arc(xr, cy + k * 32, 4, 0, 7);
    g.stroke();
  }
  g.strokeStyle = C.yellow;
  g.lineWidth = 3;
  line(g, cx, yb - 9, cx, yb + 9);
  line(g, xr - 9, cy, xr + 9, cy);
  if (!b.valid) return;
  g.fillStyle = C.magenta;
  const d = (x: number, y: number) => {
    g.beginPath();
    g.moveTo(x - 10, y);
    g.lineTo(x, y - 7);
    g.lineTo(x + 10, y);
    g.lineTo(x, y + 7);
    g.fill();
  };
  d(cx - clamp(b.loc / 0.8, -2.4, 2.4) * 32, yb);
  if (b.along < 0) d(xr, cy + clamp(b.gs / 0.4, -2.4, 2.4) * 32);
}

/** A mode that has just changed stands in a white box for ten seconds. */
const modes = new WeakMap<Flight, { t: string; at: number }[]>();
function fresh(g: CanvasRenderingContext2D, sim: Sim, now: [string, number, number][]) {
  const was = modes.get(sim.f) ?? now.map(([t]) => ({ t, at: -99 }));
  modes.set(sim.f, was);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  now.forEach(([t, x, w], i) => {
    if (was[i].t !== t) was[i] = { t, at: sim.time };
    const age = sim.time - was[i].at;
    if (t && age >= 0 && age < 10) g.strokeRect(x - w / 2, 8, w, 24);
  });
}
/** The Airbus primary flight display. */
export function pfdAirbus(g: CanvasRenderingContext2D, sim: Sim) {
  // 512 x 512
  grow = 1.17;
  const { f, ap, sys } = sim,
    T = f.type,
    cx = 230,
    cy = 250;
  black(g, 512, 512);
  const inside = () => {
    g.beginPath();
    g.roundRect(112, 96, 236, 308, 40);
  };
  horizon(g, f, cx, cy, 6.4, inside, { reach: 112 });
  bankScale(g, f, cx, cy, 134);
  director(g, sim, cx, cy, 6.4);
  g.fillStyle = '#000';
  g.strokeStyle = C.yellow;
  g.lineWidth = 3;
  for (const d of [-1, 1]) {
    g.beginPath();
    const x = cx + d * 50;
    g.moveTo(x, cy - 5);
    g.lineTo(x + d * 54, cy - 5);
    g.lineTo(x + d * 54, cy + 4);
    g.lineTo(x + d * 9, cy + 4);
    g.lineTo(x + d * 9, cy + 18);
    g.lineTo(x, cy + 18);
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.fillRect(cx - 5, cy - 5, 10, 10);
  g.strokeRect(cx - 5, cy - 5, 10, 10);
  beams(g, sim, cx, cy, 356, 412);
  if (f.agl < 762) {
    const a = Math.max(0, f.agl / FT);
    text(
      g,
      a > 50 ? Math.round(a / 10) * 10 : a > 5 ? Math.round(a / 5) * 5 : Math.round(a),
      cx,
      384,
      a < 400 ? C.amber : C.green,
      26,
      'center',
      700,
    );
  }
  const kt = f.ias / KT,
    s = f.speeds(),
    y = (v: number) => cy - (v - kt) * 3.4;
  g.save();
  g.beginPath();
  g.rect(20, 96, 86, 308);
  g.clip();
  g.fillStyle = '#3a444e';
  g.fillRect(20, 96, 72, 308);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (let t = Math.max(30, Math.floor((kt - 50) / 10) * 10); t < kt + 50; t += 10) {
    line(g, 92, y(t), 82, y(t));
    if (!(t % 20)) text(g, pad(t), 76, y(t), C.white, 18, 'right');
  }
  const vs = f.stallSpeed() / KT,
    vmax = T.flapSpeed[Math.round(f.flap)];
  if (!f.onGround) {
    g.fillStyle = C.amber;
    g.fillRect(93, y(vs * 1.2), 5, vs * 0.14 * 3.4);
    g.fillStyle = C.red;
    g.fillRect(92, y(vs * 1.06), 9, 700);
  }
  g.fillStyle = C.red;
  for (let q = 0; q < 20; q++) g.fillRect(93, y(vmax) - 14 - q * 18, 9, 11);
  if (f.onGround || f.agl < 400) {
    if (f.v[1] > -1 && !ap.appr) {
      text(g, '1', 100, y(s.v1 / KT), C.cyan, 18, 'left');
      g.strokeStyle = C.cyan;
      g.beginPath();
      g.arc(98, y(s.vr / KT), 5, 0, 7);
      g.stroke();
    }
  } else if (f.flap < 0.5) {
    g.strokeStyle = C.green;
    g.beginPath();
    g.arc(99, y(s.clean / KT), 5, 0, 7);
    g.stroke();
  }
  g.fillStyle = ap.managed ? C.magenta : C.cyan;
  const sel = (ap.managed ? ap.speedPlan() : ap.sel.spd) / KT,
    sy = clamp(y(sel), 104, 396);
  g.beginPath();
  g.moveTo(92, sy);
  g.lineTo(106, sy - 9);
  g.lineTo(106, sy + 9);
  g.fill();
  const tr = clamp(((ap.trend ?? 0) * 10) / KT, -40, 40);
  if (Math.abs(tr) > 2) {
    g.strokeStyle = C.yellow;
    const e = cy - tr * 3.4,
      b = Math.sign(tr) * 8;
    line(g, 88, cy, 88, e);
    line(g, 83, e + b, 88, e, 93, e + b);
  }
  g.restore();
  g.strokeStyle = C.yellow;
  g.lineWidth = 3;
  line(g, 14, cy, 26, cy);
  g.fillStyle = C.yellow;
  g.beginPath();
  g.moveTo(92, cy);
  g.lineTo(106, cy - 5);
  g.lineTo(106, cy + 5);
  g.fill();
  if (f.mach > 0.5) text(g, f.mach.toFixed(3).slice(1), 58, 424, C.green, 20);
  const alt = altText(sim),
    ya = (v: number) => cy - (v - alt) * 0.3;
  g.save();
  g.beginPath();
  g.rect(366, 96, 70, 308);
  g.clip();
  g.fillStyle = '#3a444e';
  g.fillRect(366, 96, 70, 308);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (let t = Math.floor((alt - 540) / 100) * 100; t < alt + 540; t += 100) {
    line(g, 428, ya(t), 436, ya(t));
    if (!(t % 500)) text(g, pad(t / 100), 374, ya(t), C.white, 17, 'left');
  }
  g.fillStyle = C.red;
  g.fillRect(428, cy + (f.agl / FT) * 0.3, 8, 700);
  g.strokeStyle = C.cyan;
  g.lineWidth = 3;
  const sa = clamp(ya(ap.sel.alt / FT), 112, 388);
  g.strokeRect(368, sa - 18, 22, 36);
  g.restore();
  g.fillStyle = '#000';
  g.fillRect(366, cy - 18, 62, 36);
  g.fillRect(424, cy - 26, 32, 52);
  g.strokeStyle = C.yellow;
  g.lineWidth = 2;
  line(g, 366, cy - 18, 424, cy - 18, 424, cy - 26, 456, cy - 26, 456, cy + 26, 424, cy + 26, 424, cy + 18, 366, cy + 18);
  text(g, Math.floor(Math.max(0, alt) / 100), 420, cy + 1, C.green, 25, 'right', 700);
  {
    const d = ((alt % 100) + 100) % 100;
    g.save();
    g.beginPath();
    g.rect(424, cy - 25, 32, 50);
    g.clip();
    for (let k = -2; k <= 2; k++) {
      const v = Math.round(d / 20) * 20 + k * 20;
      text(g, pad(((v % 100) + 100) % 100, 2), 440, cy - (v - d) * 0.95, C.green, 17);
    }
    g.restore();
  }
  text(g, sys.std ? 'STD' : 'QNH', 392, 424, C.white, 17, sys.std ? 'center' : 'right');
  if (!sys.std) text(g, sys.baro, 398, 424, C.cyan, 18, 'left');
  text(g, pad(ap.sel.alt / FT / 100, 3) + '00', 400, 82, ap.lat === 'NAV' && ap.managed ? C.magenta : C.cyan, 18);
  const v = (f.v[1] / FT) * 60;
  g.fillStyle = '#3a444e';
  g.beginPath();
  g.moveTo(462, 118);
  g.lineTo(480, 118);
  g.lineTo(496, 160);
  g.lineTo(496, 340);
  g.lineTo(480, 382);
  g.lineTo(462, 382);
  g.fill();
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  const vy = (q: number) =>
    cy -
    Math.sign(q) *
      (Math.abs(q) < 1000
        ? Math.abs(q) * 0.055
        : Math.abs(q) < 2000
          ? 55 + (Math.abs(q) - 1000) * 0.03
          : Math.min(120, 85 + (Math.abs(q) - 2000) * 0.0088));
  for (const q of [500, 1000, 1500, 2000, 6000]) for (const k of [1, -1]) line(g, 462, vy(q * k), 469, vy(q * k));
  g.strokeStyle = Math.abs(v) > 6000 || (f.agl < 300 && v < -1200) ? C.amber : C.green;
  g.lineWidth = 4;
  line(g, 500, cy + (vy(v) - cy) * 0.45, 466, vy(v));
  if (Math.abs(v) > 200) text(g, pad(Math.abs(v) / 100, 2), 482, vy(v) + (v > 0 ? -12 : 13), C.green, 15);
  const hd = f.heading / DEG;
  g.save();
  g.beginPath();
  g.rect(112, 436, 236, 42);
  g.clip();
  g.fillStyle = '#3a444e';
  g.fillRect(112, 436, 236, 42);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (let t = Math.floor(hd / 5) * 5 - 25; t <= hd + 25; t += 5) {
    const x = cx + (t - hd) * 5.6;
    line(g, x, 436, x, t % 10 ? 442 : 448);
    if (!(t % 10)) text(g, wrap(t) / 10, x, 462, C.white, t % 30 ? 14 : 18);
  }
  g.fillStyle = C.cyan;
  if (ap.lat === 'HDG') {
    const x = cx + clamp(near(ap.sel.hdg / DEG, hd), -21, 21) * 5.6;
    g.beginPath();
    g.moveTo(x, 436);
    g.lineTo(x - 8, 450);
    g.lineTo(x + 8, 450);
    g.fill();
  }
  if (ap.ils) {
    g.strokeStyle = C.magenta;
    g.lineWidth = 4;
    const x = cx + clamp(near(ap.ils.h / DEG, hd), -40, 40) * 5.6;
    line(g, x, 437, x, 460);
  }
  g.strokeStyle = C.green;
  g.lineWidth = 3;
  const tx = cx + near(f.track / DEG, hd) * 5.6;
  line(g, tx, 437, tx - 6, 446, tx, 455, tx + 6, 446, tx, 437);
  g.restore();
  g.strokeStyle = C.yellow;
  g.lineWidth = 4;
  line(g, cx, 426, cx, 440);
  const m = mode(sim);
  g.strokeStyle = C.grey;
  g.lineWidth = 1.5;
  for (const x of [108, 206, 300, 392]) line(g, x, 6, x, 70);
  text(g, m.thr.split(' ').pop(), 56, 20, m.thr.startsWith('MAN') ? C.white : C.green, 18);
  fresh(g, sim, [
    [m.thr.split(' ').pop(), 56, 92],
    [f.onGround ? '' : m.vert, 157, 86],
    [f.onGround ? '' : m.lat, 253, 84],
    [m.ap, 452, 76],
  ]);
  if (f.onGround ? false : ap.fd || ap.on) {
    text(g, m.vert, 157, 20, C.green, 18);
    text(g, m.lat, 253, 20, C.green, 18);
  }
  text(g, m.arm1, 157, 42, C.cyan, 17);
  text(g, m.arm2, 253, 42, C.cyan, 17);
  if (ap.appr) {
    text(g, 'CAT3', 346, 20, C.white, 16);
    text(g, ap.on ? 'DUAL' : 'SINGLE', 346, 40, C.white, 16);
    text(g, `BARO ${sys.minimums}`, 346, 60, C.cyan, 13);
  }
  text(g, m.ap, 452, 20, C.white, 18);
  text(g, m.fd, 452, 40, C.white, 17);
  text(g, m.at, 452, 60, ap.thr ? C.white : C.cyan, 17);
  if (ap.ils) {
    text(g, ap.ils.airport.slice(2) + ap.ils.name, 20, 448, C.magenta, 15, 'left');
    text(g, ap.ils.freq, 20, 466, C.magenta, 15, 'left');
    if (ap.beam) text(g, (ap.beam.dist / NM).toFixed(1) + ' NM', 20, 484, C.magenta, 15, 'left');
  }
  caution(g, sim, cx, 142);
  grow = 1;
}
/** The warning text in the middle of a display. */
export function caution(g: CanvasRenderingContext2D, sim: Sim, x: number, y: number) {
  const w = sim.warn;
  if (w) {
    g.fillStyle = '#000a';
    g.font = font(30, 700);
    const q = g.measureText(w).width;
    g.fillRect(x - q / 2 - 6, y - 18, q + 12, 36);
    text(g, w, x, y, C.red, 30, 'center', 700);
  }
}

/** The Boeing primary flight display. */
export function pfdBoeing(g: CanvasRenderingContext2D, sim: Sim, k = 1) {
  // 512 x 512
  grow = 1.17;
  const { f, ap, sys } = sim,
    T = f.type,
    full = T.id === 'B787',
    TAPE = full ? 'rgba(38,46,54,.62)' : '#2f373f',
    cx = 236,
    cy = 232;
  black(g, 512, 512);
  horizon(g, f, cx, cy, 6.8, () => {
    g.beginPath();
    full ? g.rect(0, 0, 512, 402) : g.roundRect(118, 92, 236, 280, 26);
  });
  bankScale(g, f, cx, cy, 126, C.white);
  director(g, sim, cx, cy, 6.8);
  g.fillStyle = '#000';
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (const d of [-1, 1]) {
    g.beginPath();
    const x = cx + d * 44;
    g.moveTo(x, cy - 5);
    g.lineTo(x + d * 50, cy - 5);
    g.lineTo(x + d * 50, cy + 5);
    g.lineTo(x + d * 9, cy + 5);
    g.lineTo(x + d * 9, cy + 20);
    g.lineTo(x, cy + 20);
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.fillRect(cx - 5, cy - 5, 10, 10);
  g.strokeRect(cx - 5, cy - 5, 10, 10);
  beams(g, sim, cx, cy, 364, 382);
  const kt = f.ias / KT,
    y = (v: number) => cy - (v - kt) * 3.1,
    s = f.speeds();
  g.save();
  g.beginPath();
  g.rect(16, 72, 102, 320);
  g.clip();
  g.fillStyle = TAPE;
  g.fillRect(16, 72, 70, 320);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (let t = Math.max(30, Math.floor((kt - 55) / 10) * 10); t < kt + 55; t += 10) {
    line(g, 86, y(t), 76, y(t));
    if (!(t % 20)) text(g, t, 70, y(t), C.white, 18, 'right');
  }
  const vs = f.stallSpeed() / KT,
    vmax = Math.min(T.vmo, T.flapSpeed[Math.round(f.flap)]);
  if (!f.onGround) {
    g.strokeStyle = C.amber;
    g.strokeRect(87, y(vs * 1.25), 5, vs * 0.19 * 3.1);
    g.fillStyle = C.red;
    for (let q = 0; q < 20; q++) g.fillRect(87, y(vs * 1.06) + q * 14, 8, 9);
  }
  g.fillStyle = C.red;
  for (let q = 0; q < 20; q++) g.fillRect(87, y(vmax) - 12 - q * 14, 8, 9);
  g.strokeStyle = C.green;
  const flags =
    f.onGround || (f.agl < 300 && !ap.appr)
      ? [
          ['V1', s.v1],
          ['VR', s.vr],
          ['V2', s.v2],
        ]
      : ap.appr || f.flap > 2
        ? [['REF', s.ref]]
        : [['UP', s.clean]];
  for (const [n, v] of flags) {
    line(g, 80, y((v as any) / KT), 92, y((v as any) / KT));
    text(g, n, 94, y((v as any) / KT), C.green, 11, 'left');
  }
  g.strokeStyle = C.magenta;
  g.lineWidth = 2.5;
  const sy = clamp(y((ap.managed ? ap.speedPlan() : ap.sel.spd) / KT), 84, 380);
  line(g, 86, sy, 94, sy - 7, 104, sy - 7, 104, sy + 7, 94, sy + 7, 86, sy);
  g.restore();
  g.fillStyle = '#000';
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(16, cy - 22);
  g.lineTo(74, cy - 22);
  g.lineTo(74, cy - 6);
  g.lineTo(82, cy);
  g.lineTo(74, cy + 6);
  g.lineTo(74, cy + 22);
  g.lineTo(16, cy + 22);
  g.closePath();
  g.fill();
  g.stroke();
  text(g, Math.round(kt), 68, cy + 1, C.white, 25, 'right', 700);
  text(g, Math.round((ap.managed ? ap.speedPlan() : ap.sel.spd) / KT), 52, 56, C.magenta, 21);
  text(g, f.mach > 0.4 ? f.mach.toFixed(3).slice(1) : `GS ${Math.round(f.gs / KT)}`, 52, 408, C.white, 17);
  const alt = altText(sim),
    ya = (v: number) => cy - (v - alt) * 0.32;
  g.save();
  g.beginPath();
  g.rect(376, 72, 74, 320);
  g.clip();
  g.fillStyle = TAPE;
  g.fillRect(376, 72, 74, 320);
  g.strokeStyle = C.white;
  for (let t = Math.floor((alt - 540) / 100) * 100; t < alt + 540; t += 100) {
    line(g, 376, ya(t), 386, ya(t));
    if (!(t % 200)) text(g, t, 446, ya(t), C.white, 15, 'right');
  }
  g.fillStyle = C.amber;
  g.fillRect(376, cy + (f.agl / FT) * 0.32, 74, 3);
  g.strokeStyle = C.magenta;
  g.lineWidth = 3;
  const sa = clamp(ya(ap.sel.alt / FT), 90, 374);
  g.strokeRect(377, sa - 16, 12, 32);
  g.restore();
  g.fillStyle = '#000';
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  g.fillRect(388, cy - 22, 70, 44);
  g.strokeRect(388, cy - 22, 70, 44);
  text(g, Math.round(alt / 20) * 20, 454, cy + 1, C.white, 22, 'right', 700);
  text(g, Math.round(ap.sel.alt / FT / 100) * 100, 414, 56, C.magenta, 21);
  text(g, sys.std ? 'STD' : `${(sys.baro / 33.864).toFixed(2)} IN`, 414, 408, C.green, 16);
  const v = (f.v[1] / FT) * 60,
    vy = (q: number) => cy - Math.sign(q) * Math.min(120, Math.sqrt(Math.abs(q) / 6000) * 120);
  g.fillStyle = TAPE;
  g.beginPath();
  g.moveTo(464, 104);
  g.lineTo(482, 104);
  g.lineTo(500, 160);
  g.lineTo(500, 304);
  g.lineTo(482, 360);
  g.lineTo(464, 360);
  g.fill();
  g.strokeStyle = C.white;
  for (const q of [1000, 2000, 6000])
    for (const d of [1, -1]) {
      line(g, 466, vy(q * d), 474, vy(q * d));
      text(g, q / 1000, 481, vy(q * d), C.white, 12);
    }
  g.lineWidth = 4;
  line(g, 512, cy, 474, vy(v));
  if (Math.abs(v) > 400) text(g, Math.round(Math.abs(v) / 50) * 50, 484, v > 0 ? 92 : 374, C.white, 14);
  const hd = f.heading / DEG;
  g.save();
  g.beginPath();
  g.rect(90, 412, 292, 100);
  g.clip();
  g.fillStyle = TAPE;
  g.beginPath();
  g.arc(cx, 580, 160, 0, 7);
  g.fill();
  g.translate(cx, 580);
  g.rotate(-f.heading);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (let a = 0; a < 360; a += 5) {
    g.save();
    g.rotate(a * DEG);
    line(g, 0, -160, 0, a % 10 ? -152 : -146);
    if (!(a % 10)) text(g, a / 10, 0, -134, C.white, a % 30 ? 12 : 17);
    g.restore();
  }
  g.save();
  g.rotate(ap.sel.hdg);
  g.strokeStyle = C.magenta;
  g.strokeRect(-10, -168, 8, 8);
  g.strokeRect(2, -168, 8, 8);
  g.restore();
  g.rotate(f.track);
  g.strokeStyle = C.white;
  line(g, 0, -160, 0, -100);
  g.restore();
  g.fillStyle = C.white;
  g.beginPath();
  g.moveTo(cx, 420);
  g.lineTo(cx - 8, 408);
  g.lineTo(cx + 8, 408);
  g.fill();
  text(g, `${pad(ap.sel.hdg / DEG)}H`, 58, 446, C.magenta, 16);
  text(g, 'MAG', 414, 446, C.green, 15);
  const m = mode(sim);
  g.fillStyle = '#20262c';
  g.fillRect(118, 6, 236, 46);
  g.strokeStyle = C.grey;
  g.lineWidth = 1.5;
  line(g, 196, 6, 196, 52);
  line(g, 274, 6, 274, 52);
  grow = 1;
  text(g, m.thr, 157, 20, C.green, 15);
  if (!f.onGround) {
    text(g, m.lat, 235, 20, C.green, 15);
    text(g, m.vert, 314, 20, C.green, 15);
  }
  text(g, m.arm2, 235, 40, C.white, 13);
  text(g, m.arm1, 314, 40, C.white, 13);
  grow = 1.17;
  text(g, m.ap || m.fd, cx, 76, C.green, 21, 'center', 700);
  if (f.agl < 762)
    text(
      g,
      Math.max(0, Math.round(f.agl / FT / (f.agl > 150 ? 20 : 2)) * (f.agl > 150 ? 20 : 2)),
      cx,
      352,
      f.agl / FT < sys.minimums ? C.amber : C.white,
      22,
      'center',
      700,
    );
  if (ap.ils) {
    text(g, `${ap.ils.airport.slice(1)}/${pad(ap.ils.h / DEG)}°`, 122, 62, C.white, 12, 'left');
    if (ap.beam) text(g, `DME ${(ap.beam.dist / NM).toFixed(1)}`, 122, 78, C.white, 12, 'left');
  }
  caution(g, sim, cx, 142);
  grow = 1;
}

/** Terrain, weather, route, airports and traffic around the aircraft. */
const tint = (d: number) =>
  d > 600
    ? 'rgba(255,45,35,.62)'
    : d > 0
      ? 'rgba(255,170,30,.55)'
      : d > -300
        ? 'rgba(240,200,50,.36)'
        : d > -900
          ? 'rgba(50,170,60,.40)'
          : d > -1800
            ? 'rgba(30,110,45,.32)'
            : null;
/** The navigation display, as an arc or a full rose. */
export function navigation(g, sim, w = 512, h = 512, { arc = sim.sys.ndMode !== 'ROSE', boeing = sim.f.type.maker === 'boeing' } = {}) {
  grow = 1.17;
  const { f, sys, plan, ap } = sim,
    R = sys.range * NM,
    cx = w / 2,
    cy = arc ? h * 0.8 : h * 0.52,
    rad = arc ? h * 0.62 : h * 0.36,
    k = rad / R;
  black(g, w, h);
  g.save();
  g.beginPath();
  if (arc) {
    g.arc(cx, cy, rad, Math.PI * 1.02, Math.PI * 1.98);
    g.lineTo(cx + w * 0.5, h * 0.96);
    g.lineTo(cx - w * 0.5, h * 0.96);
  } else g.arc(cx, cy, rad, 0, 7);
  g.clip();
  g.translate(cx, cy);
  g.rotate(-f.heading);
  const P = (x: number, z: number) => [(x - f.p[0]) * k, (z - f.p[2]) * k];
  if (sys.terr) {
    const n = 26,
      st = (R / n) * 1.05;
    for (let j = -n; j <= n; j++)
      for (let i = -n; i <= n; i++) {
        if (i * i + j * j > n * n) continue;
        const x = Math.round(f.p[0] / st + i) * st,
          z = Math.round(f.p[2] / st + j) * st,
          q = sim.terrain.ground(x, z);
        if (q < 3) continue;
        const c = tint(q - f.p[1]);
        if (c) {
          g.fillStyle = c;
          const [a, b] = P(x, z);
          g.fillRect(a - (st * k) / 2, b - (st * k) / 2, st * k * 0.86, st * k * 0.86);
        }
      }
  }
  if (sys.wxr && sim.rainAt) {
    const n = 18,
      st = R / n;
    for (let j = -n; j <= n; j++)
      for (let i = -n; i <= n; i++) {
        const x = Math.round(f.p[0] / st + i) * st,
          z = Math.round(f.p[2] / st + j) * st,
          q = sim.rainAt(x, z);
        if (q > 0.12) {
          g.fillStyle = q > 0.6 ? 'rgba(255,40,40,.75)' : q > 0.35 ? 'rgba(255,220,40,.65)' : 'rgba(40,200,60,.55)';
          const [a, b] = P(x, z);
          g.beginPath();
          g.arc(a, b, st * k * 0.62, 0, 7);
          g.fill();
        }
      }
  }
  g.lineWidth = 2;
  const upright = (x: number, y: number, fn) => {
    g.save();
    g.translate(x, y);
    g.rotate(f.heading);
    fn();
    g.restore();
  };
  for (const a of AIRPORTS) {
    const [x, y] = P(a.x, a.z);
    if (Math.hypot(x, y) > rad * 1.2) continue;
    upright(x, y, () => {
      g.strokeStyle = C.magenta;
      if (boeing) {
        g.strokeStyle = C.cyan;
        g.beginPath();
        g.arc(0, 0, 6, 0, 7);
        g.stroke();
      } else {
        line(g, -7, 0, 7, 0);
        line(g, 0, -7, 0, 7);
        line(g, -5, -5, 5, 5);
        line(g, -5, 5, 5, -5);
      }
      text(g, a.icao, 11, -10, boeing ? C.cyan : C.magenta, 13, 'left');
    });
  }
  if (sim.airport)
    for (const r of sim.airport.d.runways) {
      const a = P(r.a[0], r.a[1]),
        b = P(r.b[0], r.b[1]);
      g.strokeStyle = C.white;
      g.lineWidth = Math.max(3, r.w * k);
      line(g, ...a, ...b);
    }
  if (plan?.active) {
    g.strokeStyle = boeing ? C.magenta : C.green;
    g.lineWidth = 2.6;
    if (ap.lat !== 'NAV' && !f.onGround) g.setLineDash([10, 7]);
    g.beginPath();
    g.moveTo(...(plan.from2 === plan.i || plan.i === 0 ? P(...(plan.origin as [any, any])) : P(...(plan.prevOf(plan.i) as [any, any]))));
    for (let i = plan.i; i < plan.points.length; i++) g.lineTo(...P(plan.points[i].x, plan.points[i].z));
    g.stroke();
    g.setLineDash([]);
    plan.points.forEach((q, i) => {
      if (i < plan.i) return;
      const [x, y] = P(q.x, q.z);
      upright(x, y, () => {
        g.strokeStyle = i === plan.i ? (boeing ? C.magenta : C.white) : boeing ? C.white : C.green;
        g.lineWidth = 2;
        g.save();
        g.rotate(Math.PI / 4);
        g.strokeRect(-4.5, -4.5, 9, 9);
        g.restore();
        text(g, q.code ?? q.name, 11, -9, g.strokeStyle, 13, 'left');
        if (sys.cstr && q.alt != null) text(g, Math.round(q.alt / FT / 10) * 10, 11, 6, C.magenta, 11, 'left');
      });
    });
  }
  if (sys.tcas)
    for (const t of sim.traffic?.list ?? []) {
      if (t.onGround) continue;
      const [x, y] = P(t.p[0], t.p[2]),
        d = Math.round((t.p[1] - f.p[1]) / FT / 100);
      if (Math.hypot(x, y) > rad || Math.abs(d) > 99) continue;
      upright(x, y, () => {
        const c = t.alert === 2 ? C.red : t.alert === 1 ? C.amber : C.white;
        g.fillStyle = g.strokeStyle = c;
        g.beginPath();
        if (t.alert === 2) g.rect(-6, -6, 12, 12);
        else if (t.alert === 1) g.arc(0, 0, 7, 0, 7);
        else {
          g.moveTo(0, -8);
          g.lineTo(7, 0);
          g.lineTo(0, 8);
          g.lineTo(-7, 0);
          g.closePath();
        }
        t.alert ? g.fill() : g.stroke();
        text(g, (d >= 0 ? '+' : '-') + pad(Math.abs(d), 2), 0, d >= 0 ? -16 : 17, c, 12);
        if (Math.abs(t.v[1]) > 2.5) text(g, t.v[1] > 0 ? '↑' : '↓', 14, 0, c, 15);
      });
    }
  g.restore();
  g.save();
  g.translate(cx, cy);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  g.beginPath();
  if (arc) g.arc(0, 0, rad, Math.PI * 1.14, Math.PI * 1.86);
  else g.arc(0, 0, rad, 0, 7);
  g.stroke();
  g.setLineDash([5, 8]);
  for (const q of [0.5]) {
    g.beginPath();
    arc ? g.arc(0, 0, rad * q, Math.PI, Math.PI * 2) : g.arc(0, 0, rad * q, 0, 7);
    g.stroke();
  }
  g.setLineDash([]);
  text(g, sys.range / 2, -rad * 0.5 * 0.9, -rad * 0.5 * 0.43, C.cyan, 14);
  const lim = arc ? 62 : 180;
  for (let a = 0; a < 360; a += 5) {
    const d = near(a, f.heading / DEG);
    if (Math.abs(d) > lim) continue;
    g.save();
    g.rotate(d * DEG);
    line(g, 0, -rad, 0, -rad - (a % 10 ? 6 : 11));
    if (!(a % (arc ? 10 : 30))) text(g, a / 10, 0, -rad - 21, C.white, a % 30 ? 13 : 18);
    g.restore();
  }
  const bug = (a, c: string, fn) => {
    const d = near(a / DEG, f.heading / DEG);
    if (Math.abs(d) > lim) return;
    g.save();
    g.rotate(d * DEG);
    g.strokeStyle = g.fillStyle = c;
    fn();
    g.restore();
  };
  bug(ap.sel.hdg, boeing ? C.magenta : C.cyan, () => {
    g.beginPath();
    g.moveTo(0, -rad);
    g.lineTo(-8, -rad - 14);
    g.lineTo(8, -rad - 14);
    g.closePath();
    ap.lat === 'HDG' ? g.fill() : g.stroke();
  });
  bug(f.track, C.green, () => {
    g.lineWidth = 2.5;
    line(g, 0, -rad, -6, -rad + 9, 0, -rad + 18, 6, -rad + 9, 0, -rad);
    g.setLineDash([2, 6]);
    line(g, 0, -rad + 18, 0, -20);
    g.setLineDash([]);
  });
  g.strokeStyle = C.yellow;
  g.lineWidth = 4;
  if (boeing) {
    g.strokeStyle = C.white;
    g.lineWidth = 2.5;
    line(g, 0, -4, -9, 18, 9, 18, 0, -4);
  } else {
    line(g, 0, -14, 0, 20);
    line(g, -17, 0, 17, 0);
    line(g, -7, 15, 7, 15);
  }
  line(g, 0, -rad, 0, -rad + 14);
  g.restore();
  const wd = f.windNow,
    ws = Math.hypot(wd[0], wd[2]) / KT;
  text(g, 'GS', 12, 18, C.white, 14, 'left');
  text(g, Math.round(f.gs / KT), 38, 18, C.green, 18, 'left');
  text(g, 'TAS', 86, 18, C.white, 14, 'left');
  text(g, Math.round(f.tas / KT), 120, 18, C.green, 18, 'left');
  if (ws > 0.7) {
    const a = Math.atan2(-wd[0], wd[2]);
    text(g, `${pad(wrap(a / DEG))}°/${Math.round(ws)}`, 12, 42, C.green, 17, 'left');
    g.save();
    g.translate(30, 72);
    g.rotate(a - f.heading + Math.PI);
    g.strokeStyle = C.green;
    g.lineWidth = 2.5;
    line(g, 0, 15, 0, -15, -5, -7);
    line(g, 0, -15, 5, -7);
    g.restore();
  }
  if (plan?.active) {
    const n = plan.next,
      d = Math.hypot(n.x - f.p[0], n.z - f.p[2]) / NM,
      b = wrap(Math.atan2(n.x - f.p[0], -(n.z - f.p[2])) / DEG);
    text(g, n.code ?? n.name, w - 12, 18, boeing ? C.magenta : C.white, 17, 'right');
    text(g, `${pad(b)}°`, w - 12, 40, C.green, 16, 'right');
    text(g, `${d.toFixed(1)} NM`, w - 12, 60, C.green, 16, 'right');
    const e = (d / Math.max(60, f.gs / KT)) * 60 + sim.minuteOfDay;
    text(g, `${pad(((e / 60) | 0) % 24, 2)}:${pad((e % 60) | 0, 2)}`, w - 12, 80, C.green, 16, 'right');
  }
  if (ap.ils && (ap.appr || ap.gs || ap.loc)) text(g, `ILS ${ap.ils.name}`, cx + 24, 18, C.green, 16);
  text(g, `${sys.range} NM`, w - 12, h - 16, C.cyan, 14, 'right');
  if (sys.terr) text(g, 'TERR ON ND', w - 12, h - 36, C.cyan, 14, 'right');
  if (sys.wxr) text(g, 'WXR', w - 12, h - 56, C.green, 14, 'right');
  if (ap.lat === 'NAV' && plan?.xt != null)
    text(g, `XTK ${Math.abs(plan.xt / NM).toFixed(1)}${plan.xt > 0 ? 'R' : 'L'}`, 12, h - 16, C.green, 14, 'left');
  grow = 1;
}

export const dial = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  v: number,
  label: string | number,
  c = C.green,
  max = 1.1,
  bug: number = null,
) => {
  const a0 = Math.PI * 0.95,
    a1 = Math.PI * 2.15,
    A = (q: number) => a0 + (a1 - a0) * clamp(q / max, 0, 1);
  g.strokeStyle = C.white;
  g.lineWidth = 3;
  g.beginPath();
  g.arc(x, y, r, a0, A(max * 0.93));
  g.stroke();
  g.strokeStyle = C.red;
  g.lineWidth = 5;
  g.beginPath();
  g.arc(x, y, r, A(max * 0.93), a1);
  g.stroke();
  g.strokeStyle = c;
  g.lineWidth = 5;
  line(g, x + Math.cos(A(v)) * r * 0.25, y + Math.sin(A(v)) * r * 0.25, x + Math.cos(A(v)) * r * 1.06, y + Math.sin(A(v)) * r * 1.06);
  if (bug != null) {
    g.strokeStyle = C.cyan;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x + Math.cos(A(bug)) * r * 1.08, y + Math.sin(A(bug)) * r * 1.08, 5, 0, 7);
    g.stroke();
  }
  text(g, label, x + r * 0.28, y + r * 0.46, c, r * 0.36, 'center', 700);
};
/** Airbus upper display: engines, fuel, flaps, messages. */
export function ewd(g, sim) {
  const { f, sys } = sim,
    n = f.n,
    T = f.type;
  black(g, 512, 512);
  const xs = n === 4 ? [66, 176, 336, 446] : [130, 382],
    r = n === 4 ? 46 : 62;
  f.engines.forEach((e, i: number) => {
    const x = xs[i],
      bad = !e.run;
    dial(g, x, 76, r, e.n1, (e.n1 * 100).toFixed(1), bad ? C.amber : C.green, 1.1, sim.f.controls.throttle * 0.8 + 0.2);
    dial(g, x, 190, r * 0.86, e.egt / 900, Math.round(e.egt), e.egt > 850 ? C.amber : C.green, 1.15);
    if (f.rev > 0.05) text(g, 'REV', x, 66, f.rev > 0.95 ? C.green : C.amber, 17);
    text(g, (e.n2 * 100).toFixed(1), x, 254, C.green, 19);
    text(g, Math.round(e.flow * 3600), x, 282, C.green, 19);
    if (bad && sys.starting[i]) text(g, 'START', x, 40, C.cyan, 14);
  });
  for (const [t, y, u] of [
    ['N1', 64, '%'],
    ['EGT', 182, '°C'],
    ['N2', 254, '%'],
    ['FF', 282, 'KG/H'],
  ]) {
    text(g, t, 256, y, C.white, 15);
    if ((y as any) < 200) text(g, u, 256, (y as any) + 18, C.cyan, 13);
  }
  const p = f.controls.throttle,
    lim = p > 0.97 ? 'TOGA' : p > 0.88 ? 'FLX' : p > 0.7 ? 'CLB' : 'IDLE';
  text(g, lim, 256, 22, C.cyan, 18);
  text(g, 'FOB:', 20, 322, C.white, 17, 'left');
  text(g, Math.round(f.fuel / 10) * 10, 142, 322, C.green, 21, 'right');
  text(g, 'KG', 150, 322, C.cyan, 15, 'left');
  g.strokeStyle = C.white;
  g.lineWidth = 3;
  line(g, 300, 312, 322, 306, 336, 316);
  const last = T.flapName.length - 1,
    q = f.flap / last;
  line(g, 336, 320, 470, 346);
  g.fillStyle = Math.abs(f.flap - f.controls.flaps) > 0.05 ? C.cyan : C.green;
  g.beginPath();
  g.arc(336 + 134 * q, 320 + 26 * q, 6, 0, 7);
  g.fill();
  text(g, T.flapName[f.controls.flaps], 326, 340, Math.abs(f.flap - f.controls.flaps) > 0.05 ? C.cyan : C.green, 20);
  text(g, 'FLAP', 400, 312, C.white, 13);
  g.strokeStyle = C.grey;
  g.lineWidth = 2;
  line(g, 10, 362, 330, 362);
  line(g, 344, 362, 502, 362);
  line(g, 337, 372, 337, 500);
  let y = 380;
  for (const [lvl, t, todo] of sys.alerts.slice(0, 2)) {
    const c = lvl === 3 ? C.red : C.amber;
    text(g, t, 14, y, c, 17, 'left', 700);
    g.strokeStyle = c;
    y += 21;
    for (const s of todo.slice(0, 4)) {
      text(g, ' ' + s, 14, y, C.cyan, 13, 'left');
      y += 18;
    }
  }
  const m = sys.memos(),
    landing = !f.onGround && f.agl < 2000 * FT && (f.controls.gear || sim.ap.appr) && f.v[1] < 2;
  if (!sys.alerts.length && (landing || (f.onGround && f.engines.every((e) => e.run) && f.gs < 40 * KT))) {
    const c = f.controls,
      full = T.flapName.length - 1;
    for (const [t, ok, todo] of (landing
      ? [
          ['LDG LDG GEAR', f.gear > 0.95, 'DN'],
          ['    SIGNS', sys.belts, 'ON'],
          ['    CABIN', true, 'READY'],
          ['    SPLRS', c.armed, 'ARM'],
          ['    FLAPS', c.flaps >= full - 1, c.flaps === full - 1 ? 'CONF 3' : 'FULL'],
        ]
      : [
          ['T.O AUTO BRK', c.auto === 3, 'MAX'],
          ['    SIGNS', sys.belts, 'ON'],
          ['    SPLRS', c.armed, 'ARM'],
          ['    FLAPS', c.flaps > 0, 'T.O'],
          ['    T.O CONFIG', true, 'NORMAL'],
        ]) as [string, boolean, string][]) {
      text(g, t, 14, y, C.green, 15, 'left');
      text(g, ok ? todo : '...' + todo, 320, y, ok ? C.green : C.cyan, 15, 'right');
      y += 21;
    }
  } else if (!sys.alerts.length)
    m.slice(0, 6).forEach((t: number) => {
      text(g, t, 14, y, C.green, 16, 'left');
      y += 21;
    });
  m.slice(sys.alerts.length ? 0 : 6)
    .slice(0, 6)
    .forEach((t: number, i: number) => text(g, t, 350, 380 + i * 21, C.green, 14, 'left'));
}
/** The screen of the flight management unit. */
export function mcdu(g, sim, page = sim.sys.mcdu ?? 'F-PLN') {
  // 400 x 340
  const { f, plan, ap } = sim,
    W = 400;
  if (f.type.maker === 'boeing' || f.type.biz) return fmc(g, sim, page);
  black(g, W, 340);
  const T = (t: string | number, x: number, y: number, c = C.white, s = 17, a = 'left') => text(g, t, x, y, c, s, a),
    row = (i: number) => 58 + i * 42,
    d = (m) => (m / NM).toFixed(0);
  if (page === 'F-PLN') {
    T(`${plan ? (plan.from?.icao ?? '') : ''}`, 200, 18, C.white, 18, 'center');
    T('TIME', 190, 40, C.white, 12);
    T('SPD/ALT', 290, 40, C.white, 12);
    if (!plan) return T('NO FLIGHT PLAN', 200, 160, C.amber, 20, 'center');
    let dist = 0;
    plan.points.slice(plan.i, plan.i + 6).forEach((p, i) => {
      dist += i ? p.leg : Math.hypot(p.x - f.p[0], p.z - f.p[2]);
      const m = sim.minuteOfDay + dist / Math.max(f.gs, 70) / 60;
      T(p.code ?? p.name, 12, row(i), i ? C.green : C.white, 20);
      T(`${pad(((m / 60) | 0) % 24, 2)}${pad((m % 60) | 0, 2)}`, 188, row(i), C.green, 18);
      T(
        p.alt != null ? `/${Math.round(p.alt / FT / 10) * 10}` : `/FL${pad(plan.cruise / FT / 100)}`,
        292,
        row(i),
        p.alt != null ? C.magenta : C.green,
        18,
      );
      T(`${d(i ? p.leg : dist)}NM`, 130, row(i) - 19, C.green, 12);
    });
    T(`DEST ${plan.to.icao}${plan.arr.name}`, 12, 326, C.white, 16);
    T(`${d(plan.left(f))}NM`, 388, 326, C.green, 16, 'right');
  }
  if (page === 'INIT') {
    T('INIT', 200, 18, C.white, 20, 'center');
    [
      ['FROM/TO', plan ? `${plan.from?.icao ?? '----'}/${plan.to.icao}` : '----/----'],
      ['FLT NBR', sim.callsign ?? ''],
      ['COST INDEX', '30'],
      ['CRZ FL/TEMP', plan ? `FL${pad(plan.cruise / FT / 100)}` : '-----'],
      ['TROPO', '36090'],
      ['ZFW', ((f.mass - f.fuel) / 1000).toFixed(1)],
    ].forEach(([a, b], i) => {
      T(a, 12, row(i) - 19, C.white, 13);
      T(b, 12, row(i), C.cyan, 20);
    });
  }
  if (page === 'PERF') {
    const s = f.speeds();
    T(f.onGround ? 'TAKE OFF' : plan?.phase === 'approach' ? 'APPR' : 'CLB', 200, 18, C.green, 20, 'center');
    [
      ['V1', s.v1],
      ['VR', s.vr],
      ['V2', s.v2],
      ['VAPP', s.ref + 2.5],
      ['O (CLEAN)', s.clean],
    ].forEach(([a, v], i) => {
      T(a, 12, row(i) - 19, C.white, 13);
      T(Math.round(v / KT), 12, row(i), C.cyan, 20);
    });
    T('FLAPS/THS', 388, row(0) - 19, C.white, 13, 'right');
    T(f.type.flapName[f.type.flapTake], 388, row(0), C.cyan, 20, 'right');
    T('FLX TO TEMP', 388, row(1) - 19, C.white, 13, 'right');
    T('54', 388, row(1), C.cyan, 20, 'right');
    T('MINIMUM', 388, row(2) - 19, C.white, 13, 'right');
    T(sim.sys.minimums, 388, row(2), C.cyan, 20, 'right');
  }
  if (page === 'PROG') {
    T('PROG', 200, 18, C.green, 20, 'center');
    [
      ['CRZ', plan ? `FL${pad(plan.cruise / FT / 100)}` : '---'],
      ['REC MAX', `FL${pad(f.type.ceiling / 100)}`],
      ['DIST TO DEST', plan ? `${d(plan.left(f))} NM` : '---'],
      ['WIND', `${pad(windFrom(f.windNow))}/${Math.round(Math.hypot(f.windNow[0], f.windNow[2]) / KT)}`],
      ['ACCUR', 'HIGH'],
      ['PHASE', plan?.phase.toUpperCase() ?? '-'],
    ].forEach(([a, b], i) => {
      T(a, 12, row(i) - 19, C.white, 13);
      T(b, 12, row(i), C.green, 20);
    });
  }
  if (page === 'FUEL') {
    const ff = f.engines.reduce((a: number, e) => a + e.flow, 0);
    T('FUEL PRED', 200, 18, C.white, 20, 'center');
    [
      ['FOB', `${Math.round(f.fuel)} KG`],
      ['FF', `${Math.round(ff * 3600)} KG/H`],
      ['ENDURANCE', ff > 0.001 ? `${pad((f.fuel / ff / 3600) | 0, 2)}:${pad((f.fuel / ff / 60) % 60, 2)}` : '--:--'],
      ['EFOB AT DEST', plan ? `${Math.max(0, Math.round(f.fuel - (ff * plan.left(f)) / Math.max(f.gs, 70)))} KG` : '---'],
      ['GW', `${Math.round(f.mass)} KG`],
      ['CG', '27.4 %'],
    ].forEach(([a, b], i) => {
      T(a, 12, row(i) - 19, C.white, 13);
      T(b, 12, row(i), C.green, 20);
    });
  }
  if (page === 'RAD') {
    T('RADIO NAV', 200, 18, C.white, 20, 'center');
    T('ILS / FREQ', 12, row(1) - 19, C.white, 13);
    T(ap.ils ? `${ap.ils.airport}${ap.ils.name}/${ap.ils.freq}` : '[    ]/[   ]', 12, row(1), C.cyan, 20);
    T('CRS', 12, row(2) - 19, C.white, 13);
    T(ap.ils ? pad(ap.ils.h / DEG) : '[  ]', 12, row(2), C.cyan, 20);
    T('COM1', 12, row(3) - 19, C.white, 13);
    T(sim.atc?.freq ?? '118.100', 12, row(3), C.cyan, 20);
  }
  if (page === 'DATA') {
    T('A/C STATUS', 200, 18, C.white, 20, 'center');
    T(f.type.short, 200, row(1), C.green, 22, 'center');
    T('ACTIVE NAV DATA BASE', 12, row(2) - 19, C.white, 13);
    T('TAIWAN 2026-12', 12, row(2), C.cyan, 20);
    T('IDLE/PERF', 12, row(3) - 19, C.white, 13);
    T('+0.0/+0.0', 12, row(3), C.green, 20);
  }
}
/** The standby instrument. */
export function standby(g: CanvasRenderingContext2D, sim: Sim) {
  const { f } = sim;
  black(g, 256, 256);
  g.save();
  g.scale(0.5, 0.5);
  horizon(g, f, 256, 236, 7, () => {
    g.beginPath();
    g.rect(110, 60, 292, 370);
  });
  g.restore();
  g.save();
  g.scale(0.5, 0.5);
  bankScale(g, f, 256, 236, 150, C.yellow);
  g.restore();
  g.fillStyle = '#2a323a';
  g.fillRect(0, 22, 55, 194);
  g.fillRect(201, 22, 55, 194);
  // the scales run past the figures in the middle
  g.save();
  g.beginPath();
  g.rect(0, 22, 55, 194);
  g.rect(201, 22, 55, 194);
  g.clip();
  g.strokeStyle = C.white;
  g.lineWidth = 1.5;
  const kt = f.ias / KT,
    ft = altText(sim);
  for (let v = Math.ceil((kt - 42) / 10) * 10; v < kt + 42; v += 10) {
    if (v < 0) continue;
    const y = 118 + (kt - v) * 2.4;
    line(g, 47, y, 55, y);
    if (!(v % 20)) text(g, v, 43, y, C.white, 13, 'right');
  }
  for (let v = Math.ceil((ft - 420) / 100) * 100; v < ft + 420; v += 100) {
    const y = 118 + (ft - v) * 0.24;
    line(g, 201, y, 208, y);
    if (!(v % 200)) text(g, v, 253, y, C.white, 12, 'right');
  }
  g.restore();
  g.fillStyle = '#000';
  g.fillRect(2, 104, 52, 28);
  g.fillRect(202, 104, 54, 28);
  g.strokeStyle = C.white;
  g.lineWidth = 1.5;
  g.strokeRect(2, 104, 52, 28);
  g.strokeRect(202, 104, 53, 28);
  text(g, Math.round(f.ias / KT), 50, 119, C.green, 20, 'right');
  text(g, Math.round(altText(sim) / 20) * 20, 253, 119, C.green, 17, 'right');
  g.strokeStyle = C.yellow;
  g.lineWidth = 3;
  line(g, 88, 118, 112, 118, 118, 126);
  line(g, 168, 118, 144, 118, 138, 126);
  text(g, sim.sys.std ? 'STD' : sim.sys.baro, 128, 236, C.cyan, 16);
  text(g, `M ${f.mach.toFixed(2).slice(1)}`, 28, 236, C.green, 14);
}

/** Head-up display symbology. */
export function hud(g: CanvasRenderingContext2D, sim: Sim, w: number, h: number) {
  const { f, ap } = sim;
  g.clearRect(0, 0, w, h);
  const c = '#43ff6b';
  g.strokeStyle = c;
  g.lineWidth = 2;
  const cx = w / 2,
    cy = h * 0.46,
    px = w / 34.8;
  g.save();
  g.translate(cx, cy);
  g.rotate(-f.bank);
  g.translate(0, (f.pitch / DEG) * px);
  line(g, -w, 0, -px * 1.4, 0);
  line(g, px * 1.4, 0, w, 0);
  for (let p = -20; p <= 30; p += 5)
    if (p) {
      line(g, -px * 3, -p * px, -px * 1.4, -p * px);
      line(g, px * 1.4, -p * px, px * 3, -p * px);
      text(g, Math.abs(p), px * 3.8, -p * px, c, 15);
    }
  const dx = (angle(f.track - f.heading) / DEG) * px,
    dy = (-f.path / DEG) * px;
  g.beginPath();
  g.arc(dx, dy, 9, 0, 7);
  g.stroke();
  line(g, dx - 26, dy, dx - 9, dy);
  line(g, dx + 9, dy, dx + 26, dy);
  g.restore();
  text(g, Math.round(f.ias / KT), w * 0.14, cy, c, 24);
  text(g, Math.round(altText(sim) / 10) * 10, w * 0.86, cy, c, 24);
  text(g, Math.round(((f.v[1] / FT) * 60) / 50) * 50, w * 0.86, cy + 28, c, 15);
  text(g, pad(f.heading / DEG), cx, h * 0.92, c, 20);
  if (f.agl < 300) text(g, Math.round(f.agl / FT), cx, h * 0.78, c, 22);
  if (ap.beam?.valid) {
    line(g, cx - clamp(ap.beam.loc, -2, 2) * 40, h * 0.86, cx - clamp(ap.beam.loc, -2, 2) * 40, h * 0.89);
  }
}
