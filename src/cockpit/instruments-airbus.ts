// What the taller Airbus displays show under the square picture: configuration, vertical profile, limits and flight data.
import { DEG, KT, FT, NM, clamp } from '../core/core';
import type { Sim } from '../main';
import { C, text, line, pad } from './instruments';

type G = CanvasRenderingContext2D;
/** Every foot is drawn 512 units wide; the caller scales. */
export type Foot = (g: G, sim: Sim, h: number) => void;

/** Slats and flaps on a wing section, with the position the lever asks for. */
export function wing(g: G, sim: Sim, x: number, y: number, k = 1) {
  const { f } = sim,
    T = f.type,
    last = T.flapName.length - 1,
    v = f.flap / last,
    want = f.controls.flaps / last,
    moving = Math.abs(f.flap - f.controls.flaps) > 0.05,
    c = moving ? C.cyan : C.green;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.strokeStyle = C.white;
  g.fillStyle = '#2b333a';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-26, 4);
  g.quadraticCurveTo(-24, -10, 4, -8);
  g.lineTo(34, -1);
  g.lineTo(30, 6);
  g.closePath();
  g.fill();
  g.stroke();
  const mark = (side: number, q: number, col: string, solid: boolean) => {
    const n = side < 0 ? 38 : 82,
      px = side < 0 ? -36 - n * q : 44 + n * q,
      py = side < 0 ? 6 + 16 * q : 8 + 30 * q;
    g.fillStyle = g.strokeStyle = col;
    g.beginPath();
    g.moveTo(px - 6, py - 5);
    g.lineTo(px + 6, py - 5 + (side > 0 ? 3 : -3));
    g.lineTo(px + 4, py + 5);
    g.lineTo(px - 5, py + 5);
    g.closePath();
    solid ? g.fill() : g.stroke();
  };
  g.fillStyle = C.white;
  for (let i = 0; i <= last; i++) {
    const q = i / last;
    g.fillRect(-37 - 38 * q, 17 + 16 * q, 3, 3);
    g.fillRect(43 + 82 * q, 19 + 30 * q, 3, 3);
  }
  for (const s of [-1, 1]) {
    if (moving) mark(s, want, C.cyan, false);
    mark(s, v, C.green, true);
  }
  text(g, 'S', -58, -8, C.white, 13);
  text(g, 'F', 88, -8, C.white, 13);
  if (f.controls.flaps || f.flap > 0.05) text(g, T.flapName[f.controls.flaps], 6, 30, c, 19, 'center', 700);
  g.restore();
}

/** Under the flight display: slats, flaps, speed brakes, trim and landing gear. */
export const configuration: Foot = (g, sim, h) => {
  const { f, sys } = sim,
    c = f.controls,
    m = h / 2;
  g.strokeStyle = C.grey;
  g.lineWidth = 2;
  line(g, 12, 3, 500, 3);
  line(g, 256, 12, 256, h - 10);
  wing(g, sim, 104, m - 8, 1.05);
  // pitch trim: a scale with the take-off band
  const trim = (f.trimAlpha ?? 0) * 40 + c.trim * 10,
    x = 296,
    y = (v: number) => m - clamp(v / 14, -0.35, 1) * (h * 0.36) + h * 0.12;
  text(g, 'TRIM', x + 6, 18, C.white, 13);
  g.strokeStyle = C.white;
  line(g, x, y(-4), x, y(13));
  for (const v of [-4, 0, 4, 8, 12]) line(g, x, y(v), x + 7, y(v));
  g.fillStyle = 'rgba(48,227,99,.45)';
  g.fillRect(x + 1, y(6), 5, y(0) - y(6));
  g.fillStyle = C.green;
  g.beginPath();
  g.moveTo(x - 2, y(trim));
  g.lineTo(x - 13, y(trim) - 6);
  g.lineTo(x - 13, y(trim) + 6);
  g.fill();
  text(g, `${Math.abs(trim).toFixed(1)}°`, x + 16, m + 4, C.green, 16, 'left');
  // speed brakes
  text(g, 'SPD BRK', 392, 18, C.white, 13);
  const out = f.spoil ?? 0;
  g.strokeStyle = out > 0.05 ? (f.controls.throttle > 0.6 && !f.onGround ? C.amber : C.green) : C.white;
  g.lineWidth = 3;
  line(g, 366, m + 14, 418, m + 14);
  if (out > 0.05) line(g, 376, m + 12, 376 + 34 * Math.cos(out * 0.9), m + 12 - 34 * Math.sin(out * 0.9));
  if (c.armed) text(g, 'ARM', 392, h - 18, C.green, 14);
  // landing gear
  text(g, 'L/G', 466, 18, C.white, 13);
  if (sys.dc)
    for (const [a, b] of [
      [466, m - 8],
      [446, m + 16],
      [486, m + 16],
    ]) {
      g.fillStyle = g.strokeStyle = f.gear > 0.95 ? C.green : f.gear < 0.05 ? C.grey : C.red;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(a - 8, b - 6);
      g.lineTo(a + 8, b - 6);
      g.lineTo(a, b + 7);
      g.closePath();
      f.gear < 0.05 ? g.stroke() : g.fill();
    }
};

/** Vertical profile along the track: terrain, the flight path, the selected altitude and the points of the route. */
export const profile: Foot = (g, sim, h) => {
  const { f, plan, ap, sys } = sim,
    R = sys.range * NM,
    x0 = 58,
    x1 = 496,
    y0 = h - 20,
    y1 = 10,
    top = [1500, 3000, 6000, 12000, 24000, 45000].find((v) => v > Math.max(f.altitude, ap.sel.alt) / FT + 300) ?? 45000,
    X = (d: number) => x0 + (d / R) * (x1 - x0),
    Y = (m: number) => y0 - (m / FT / top) * (y0 - y1);
  g.strokeStyle = C.grey;
  g.lineWidth = 2;
  line(g, 12, 2, 500, 2);
  g.save();
  g.beginPath();
  g.rect(x0, y1 - 4, x1 - x0, y0 - y1 + 5);
  g.clip();
  g.fillStyle = '#0a1a2c';
  g.fillRect(x0, y1 - 4, x1 - x0, y0 - y1 + 5);
  g.fillStyle = '#8a5a24';
  g.beginPath();
  g.moveTo(x0, y0 + 2);
  for (let i = 0; i <= 64; i++) {
    const d = (i / 64) * R;
    g.lineTo(X(d), Y(Math.max(0, sim.terrain.ground(f.p[0] + Math.sin(f.track) * d, f.p[2] - Math.cos(f.track) * d))));
  }
  g.lineTo(x1, y0 + 2);
  g.fill();
  g.setLineDash([9, 7]);
  g.strokeStyle = C.cyan;
  line(g, x0, Y(ap.sel.alt), x1, Y(ap.sel.alt));
  g.setLineDash([]);
  if (plan?.active) {
    let d = 0,
      at: number[] = [f.p[0], f.p[2]];
    g.strokeStyle = C.green;
    g.beginPath();
    g.moveTo(X(0), Y(f.altitude));
    const marks: [number, number, string][] = [];
    for (const p of plan.points.slice(plan.i)) {
      d += Math.hypot(p.x - at[0], p.z - at[1]);
      at = [p.x, p.z];
      if (p.alt != null) {
        g.lineTo(X(d), Y(p.alt));
        marks.push([X(d), Y(p.alt), p.code ?? p.name]);
      }
      if (d > R) break;
    }
    g.stroke();
    for (const [x, y, name] of marks) {
      g.strokeStyle = C.magenta;
      g.beginPath();
      g.moveTo(x - 5, y - 9);
      g.lineTo(x + 5, y - 9);
      g.lineTo(x, y - 2);
      g.closePath();
      g.stroke();
      text(g, name, Math.min(x, x1 - 30), Math.max(y - 18, y1 + 5), C.white, 12);
    }
  }
  // where the present path leads
  g.strokeStyle = C.yellow;
  g.lineWidth = 2.5;
  const reach = R * 0.22;
  if (!f.onGround) line(g, x0 + 8, Y(f.altitude), X(reach), Y(f.altitude + Math.tan(f.path) * reach));
  g.restore();
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  line(g, x0, y1 - 4, x0, y0, x1, y0);
  for (const q of [0, 0.5, 1]) {
    line(g, x0 - 6, Y(top * q * FT), x0, Y(top * q * FT));
    text(
      g,
      top * q >= 18000 ? 'FL' + Math.round((top * q) / 100) : Math.round(top * q),
      x0 - 9,
      Y(top * q * FT) + (q === 1 ? 4 : 0),
      C.white,
      12,
      'right',
    );
  }
  for (const q of [0.25, 0.5, 0.75, 1]) {
    line(g, X(R * q), y0, X(R * q), y0 + 4);
    text(g, sys.range * q, X(R * q) - (q === 1 ? 6 : 0), y0 + 12, C.white, 12);
  }
  g.fillStyle = C.yellow;
  const y = clamp(Y(f.altitude), y1, y0);
  g.beginPath();
  g.moveTo(x0 + 12, y);
  g.lineTo(x0 - 3, y - 6);
  g.lineTo(x0 - 3, y + 6);
  g.fill();
};

/** Under the engine display: the speeds that must not be passed, and what the approach is set to. */
export const limits: Foot = (g, sim, h) => {
  const { f, sys, ap } = sim,
    T = f.type,
    now = Math.round(f.controls.flaps),
    row = h / 4,
    put = (t: string, v: string | number, x: number, w: number, i: number, c = C.green) => {
      text(g, t, x, 14 + row * i, C.white, 14, 'left');
      text(g, v, x + w, 14 + row * i, c, 16, 'right');
    };
  g.strokeStyle = C.grey;
  g.lineWidth = 2;
  line(g, 12, 2, 500, 2);
  line(g, 256, 12, 256, h - 10);
  put('MAX SPEED', `${Math.min(T.vmo, T.flapSpeed[now] ?? 999)} KT`, 16, 224, 0);
  put('VFE NEXT', now < T.flapName.length - 1 ? `${T.flapSpeed[now + 1]} KT` : '---', 16, 224, 1);
  put('VLS', f.onGround ? '---' : `${Math.round((f.stallSpeed() * 1.23) / KT)} KT`, 16, 224, 2);
  put('QNH', sys.std ? 'STD' : sys.baro, 16, 224, 3, C.cyan);
  put('LDG RWY', ap.ils ? `${ap.ils.airport} ${ap.ils.name}` : '---', 272, 224, 0);
  put('LS', ap.ils ? `${ap.ils.freq}/${pad(ap.ils.h / DEG)}°` : '---', 272, 224, 1, C.magenta);
  put('BARO', `${sys.minimums} FT`, 272, 224, 2, C.cyan);
  put('LDG ELEV', ap.ils ? `${Math.round(ap.ils.elevation / FT)} FT` : 'AUTO', 272, 224, 3);
};

/** Under the system page: the flight, the time and the fuel. */
export const flightData: Foot = (g, sim, h) => {
  const { f, plan } = sim,
    m = sim.minuteOfDay,
    left = plan?.active ? plan.left(f) : 0,
    eta = m + left / Math.max(60, f.gs) / 60,
    clock = (v: number) => `${pad(((v / 60) | 0) % 24, 2)}:${pad((v % 60) | 0, 2)}`,
    cell = (t: string, v: string | number, x: number, y: number, c = C.green) => {
      text(g, t, x, y, C.white, 13, 'left');
      text(g, v, x, y + h * 0.19, c, 18, 'left');
    };
  g.strokeStyle = C.grey;
  g.lineWidth = 2;
  line(g, 12, 2, 500, 2);
  for (const x of [172, 340]) line(g, x, 12, x, h - 10);
  const a = h * 0.17,
    b = h * 0.62;
  cell('FLT', sim.callsign ?? '---', 18, a);
  cell('FROM / TO', plan ? `${plan.from.icao}/${plan.to.icao}` : '----/----', 18, b);
  cell('UTC', clock(m), 188, a);
  cell('ETA', left ? clock(eta) : '--:--', 188, b);
  cell('FOB', `${Math.round(f.fuel / 100) * 100} KG`, 356, a);
  cell('DIST', left ? `${Math.round(left / NM)} NM` : '---', 356, b);
};
