// What the F-16V's glass shows: head-up display, the two multifunction displays, the big centre display and the data entry display.
import { canvas, DEG, KT, FT, NM, clamp, wrap, angle } from '../core/core';
import { AIRPORTS } from '../world/airport';
import { contacts } from '../world/traffic';
import type { Sim } from '../main';
import type { Flight } from '../flight/physics';
const G = '#46ff72',
  W = '#f2f4f5',
  C = '#3fd6f7',
  Y = '#ffe24a',
  R = '#ff4a3c',
  M = '#ff70f0',
  D = '#4d5a60',
  hyp = Math.hypot;
export const pad = (n: number, k = 3) => String(Math.round(n)).padStart(k, '0'),
  F = (n: number, w = 600) => `${w} ${n}px "B612 Mono", ui-monospace, Menlo, monospace`;
export const T = (g, t: number | string | string | number, x: number, y: number, c: string, n: number, a = 'center', w = 600) => {
  g.font = F(n, w);
  g.textAlign = a;
  g.textBaseline = 'middle';
  g.fillStyle = c;
  g.fillText(t, x, y);
};
export const L = (g: CanvasRenderingContext2D, ...p) => {
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
};
const night = (sim: Sim) => sim.terrain.u.uNight.value;
/** Best angle of attack for landing, and how far off it the aircraft is. */
export const AOA = 13,
  power = (f: Flight, i = 0) => {
    const e = f.engines[i];
    return e.run ? 70 + 30 * clamp((e.n1 - 0.18) / 0.82, 0, 1) : Math.max(e.n1 * 60, (e.start ?? 0) * 43);
  };
export const fuelPounds = (f: Flight) => Math.round((f.fuel * 2.2046) / 10) * 10;
/** Where to go next: the route's next point, or the destination runway. */
export const steer = (sim: Sim) => {
  const f = sim.f,
    q = sim.plan?.active ? sim.plan.next : sim.arr ? { x: sim.arr.x, z: sim.arr.z, name: sim.arr.name } : null;
  if (!q) return null;
  const dx = q.x - f.p[0],
    dz = q.z - f.p[2];
  return { name: (q as any).code ?? q.name, d: hyp(dx, dz), h: Math.atan2(dx, -dz) };
};

/** Drawn in true degrees, so the flight path marker sits on the place the aircraft is going to. */
export function hud(g: CanvasRenderingContext2D, sim: Sim, w: number, h: number) {
  const { f, ap } = sim,
    px = w / 15.6,
    cx = w / 2,
    cy = h * 0.275,
    c = '#5cff86',
    gear = f.gear > 0.5;
  g.clearRect(0, 0, w, h);
  if (sim.set.headUp === false) return;
  g.strokeStyle = c;
  g.lineWidth = 2.6;
  g.shadowColor = '#22ff55';
  g.shadowBlur = 4;
  const t = (s: number | string, x: number, y: number, n = 21, a = 'center') => T(g, s, x, y, c, n, a, 700);
  L(g, cx - 12, cy, cx + 12, cy);
  L(g, cx, cy - 12, cx, cy + 12);
  const dx = clamp(angle(f.track - f.heading) / DEG, -6, 6),
    dy = f.pitch / DEG - f.path / DEG,
    moving = f.gs > 15;
  let X = moving ? cx + (dx * Math.cos(f.bank) + dy * Math.sin(f.bank) * 0) * px : cx,
    Yy = moving ? cy + clamp(dy * Math.cos(f.bank), -3, 10.5) * px : cy + 60;
  X = clamp(X, 60, w - 60);
  // pitch ladder about the marker
  g.save();
  g.beginPath();
  g.rect(w * 0.17, h * 0.03, w * 0.66, h * 0.8);
  g.clip();
  g.translate(X, moving ? Yy : cy + (f.pitch / DEG) * px);
  g.rotate(-f.bank);
  const base = moving ? f.path / DEG : 0;
  for (let p = -90; p <= 90; p += 5) {
    const y = (base - p) * px;
    if (Math.abs(y) > h * 0.7) continue;
    const a = p ? 0.75 * px : 1.0 * px,
      b = p ? 2.6 * px : w;
    if (p < 0) g.setLineDash([9, 7]);
    L(g, -b, y, -a, y);
    L(g, a, y, b, y);
    g.setLineDash([]);
    if (p) {
      const k = p > 0 ? 10 : -10;
      L(g, -b, y, -b, y + k);
      L(g, b, y, b, y + k);
      t(Math.abs(p), -b - 18, y, 17);
      t(Math.abs(p), b + 18, y, 17);
    }
  }
  if (gear) {
    g.setLineDash([7, 6]);
    L(g, -1.7 * px, 2.5 * px + base * px, 1.7 * px, 2.5 * px + base * px);
    g.setLineDash([]);
  }
  g.restore();
  // flight path marker, with the landing bracket beside it
  g.beginPath();
  g.arc(X, Yy, 9, 0, 7);
  g.stroke();
  L(g, X - 26, Yy, X - 9, Yy);
  L(g, X + 9, Yy, X + 26, Yy);
  L(g, X, Yy - 9, X, Yy - 20);
  if (gear && !f.onGround) {
    const k = (f.alpha / DEG - AOA) * 15,
      x = X - 38;
    L(g, x + 9, Yy - 30 + k, x, Yy - 30 + k, x, Yy + 30 + k, x + 9, Yy + 30 + k);
    L(g, x, Yy + k, x + 8, Yy + k);
  }
  const s = steer(sim);
  if (s && moving) {
    const e = angle(s.h - f.track),
      q = clamp(e * 1.2, -1, 1);
    g.save();
    g.translate(clamp(X + clamp(e / DEG, -5.5, 5.5) * px * 0.8, 70, w - 70), Yy);
    g.rotate(q);
    g.beginPath();
    g.arc(0, 0, 5, 0, 7);
    g.stroke();
    L(g, 0, -5, 0, -26);
    g.restore();
  }
  // speed, altitude and heading scales
  const kt = f.ias / KT,
    al = f.altitude / FT,
    S = (x: number, v: number, step: number, big: number, k: number, out: number, fmt) => {
      g.save();
      g.beginPath();
      g.rect(x - 70, h * 0.17, 140, h * 0.42);
      g.clip();
      for (let q = Math.floor((v - 90 / k) / step) * step; q <= v + 90 / k; q += step) {
        if (q < 0) continue;
        const y = cy + 40 - (q - v) * k,
          m = !(Math.round(q) % big);
        L(g, x, y, x + out * (m ? 13 : 7), y);
        if (m && Math.abs(y - cy - 40) > 16) t(fmt(q), x + out * 20, y, 17, out > 0 ? 'left' : 'right');
      }
      g.restore();
    };
  S(74, kt, 10, 50, 0.95, -1, (q) => pad(q / 10, 2));
  S(w - 74, al, 100, 500, 0.095, 1, (q) => (q / 1000).toFixed(1));
  g.lineWidth = 2.6;
  L(g, 80, cy + 40, 94, cy + 40);
  L(g, w - 80, cy + 40, w - 94, cy + 40);
  const bx = (x: number, s2: number, l?: number) => {
    g.clearRect(x - 32, cy + 27, 64, 26);
    g.strokeRect(x - 32, cy + 27, 64, 26);
    t(s2, x, cy + 41, l ?? 20);
  };
  bx(36, Math.round(kt));
  bx(w - 36, Math.round(al / 10) * 10, 18);
  {
    const y = h * 0.79,
      hd = f.heading / DEG;
    g.save();
    g.beginPath();
    g.rect(cx - 112, y - 30, 224, 62);
    g.clip();
    for (let q = Math.floor(hd / 5) * 5 - 15; q <= hd + 15; q += 5) {
      const x = cx + (q - hd) * 9;
      L(g, x, y - 10, x, y - (q % 10 ? 16 : 22));
      if (!(q % 10)) t(pad(wrap(q) / 10, 2), x, y + 6, 18);
    }
    if (s) {
      const x = cx + clamp(angle(s.h - f.heading) / DEG, -12, 12) * 9;
      L(g, x, y - 30, x, y - 20);
    }
    g.restore();
    g.clearRect(cx - 24, y - 6, 48, 26);
    g.strokeRect(cx - 24, y - 6, 48, 26);
    t(pad(wrap(hd)), cx, y + 8, 20);
  }
  {
    const y = h * 0.53,
      r = h * 0.12;
    g.save();
    g.translate(cx, y);
    for (const a of [-45, -30, -20, -10, 0, 10, 20, 30, 45]) {
      const q = a * DEG,
        l = a % 30 ? 7 : 13;
      L(g, Math.sin(q) * r, Math.cos(q) * r, Math.sin(q) * (r + l), Math.cos(q) * (r + l));
    }
    const q = clamp(f.bank, -0.87, 0.87);
    g.rotate(q);
    g.beginPath();
    g.moveTo(0, r - 2);
    g.lineTo(-6, r - 13);
    g.lineTo(6, r - 13);
    g.closePath();
    g.stroke();
    g.restore();
  }
  t((f.nz >= 0 ? '' : '-') + Math.abs(f.onGround ? 1 : f.nz).toFixed(1), 62, h * 0.05, 24);
  const y0 = h * 0.63;
  t(f.mach.toFixed(2), 18, y0, 20, 'left');
  t(Math.max(1, f.maxG).toFixed(1), 18, y0 + 26, 20, 'left');
  t(ap.appr || ap.loc || ap.gs ? 'ILS' : f.gear > 0.5 ? 'LG' : 'NAV', 18, y0 + 52, 20, 'left');
  if (ap.on) t('AP', 18, y0 + 78, 20, 'left');
  if (f.engines[0].ab > 0.05) t(`AB ${Math.ceil(f.engines[0].ab * 5)}`, 18, y0 + 104, 20, 'left');
  if (f.agl < 1524) {
    g.strokeRect(w - 98, h * 0.6, 86, 24);
    t(`R ${Math.max(0, Math.round(f.agl / FT / 10) * 10)}`, w - 55, h * 0.6 + 13, 18);
  }
  if (s) {
    const m = s.d / Math.max(f.gs, 30);
    t(`${pad(m / 60, 2)}:${pad(m % 60, 2)}`, w - 14, y0 + 26, 20, 'right');
    t(`${(s.d / NM).toFixed(0)}>${String(s.name).slice(-3)}`, w - 14, y0 + 52, 20, 'right');
  }
  const b = ap.beam;
  if (b && ap.ils && b.valid && b.dist < 46000) {
    const lx = clamp(-b.loc * 24, -60, 60),
      gy = clamp(b.gs * 70, -60, 60);
    g.save();
    g.translate(X, Yy);
    g.setLineDash(Math.abs(b.loc) > 2.4 ? [6, 6] : []);
    L(g, lx, -58, lx, 58);
    g.setLineDash(Math.abs(b.gs) > 0.85 ? [6, 6] : []);
    L(g, -58, gy, 58, gy);
    g.setLineDash([]);
    for (const k of [-40, -20, 20, 40]) {
      L(g, lx - 5, k, lx + 5, k);
      L(g, k, gy - 5, k, gy + 5);
    }
    g.restore();
  }
  if (f.onGround ? false : f.ias < f.stallSpeed() * 1.05 || sim.warn === 'PULL UP') {
    g.lineWidth = 5;
    const k = 80;
    L(g, cx - k, cy + 40, cx + k, cy + 200);
    L(g, cx + k, cy + 40, cx - k, cy + 200);
  }
  g.shadowBlur = 0;
}

/** The moving map's ground: a shaded relief drawn north up a few rows at a time, then turned under the aircraft. Red and amber where the ground is close to or above it. */
type Sheet = {
  cv: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  img: ImageData;
  x: number;
  z: number;
  size: number;
  row: number;
  high: number;
};
const sheets = new Map<number, { show: Sheet | null; next: Sheet | null }>();
/** The shaded terrain behind the fighter maps, redrawn only after moving far enough. */
export function relief(g: CanvasRenderingContext2D, sim: Sim, w: number, h: number, cx: number, cy: number, k: number) {
  const f = sim.f,
    t = sim.terrain,
    n = 176,
    size = (Math.hypot(w, h * 1.4) / k) * 1.25,
    key = Math.round(size),
    S = sheets.get(key) ?? { show: null, next: null };
  if (!sheets.has(key)) {
    if (sheets.size > 5) sheets.delete(sheets.keys().next().value);
    sheets.set(key, S);
  }
  const far = (q: Sheet | null) => !q || Math.hypot(q.x - f.p[0], q.z - f.p[2]) > size * 0.05 || Math.abs(q.high - f.p[1]) > 60;
  if (!S.next && far(S.show)) {
    const cv = canvas(n);
    const c = cv.getContext('2d');
    S.next = { cv, g: c, img: c.createImageData(n, n), x: f.p[0], z: f.p[2], size, row: 0, high: f.p[1] };
  }
  const q = S.next;
  if (q) {
    const d = q.img.data,
      step = size / n,
      last = S.show ? Math.min(n, q.row + 16) : n;
    for (; q.row < last; q.row++) {
      let west = -1;
      for (let i = 0; i < n; i++) {
        const x = q.x + ((i + 0.5) / n - 0.5) * size,
          z = q.z + ((q.row + 0.5) / n - 0.5) * size,
          o = (q.row * n + i) * 4,
          wet = t.wet(x, z),
          y = wet ? 0 : t.ground(x, z),
          over = q.high - y,
          lit = west < 0 ? 0 : clamp(((y - west) / step) * 1.6, -0.5, 0.5);
        west = y;
        let c = [11, 37, 54];
        if (!wet) {
          const e = 1 + lit;
          c =
            over < 30 && !f.onGround
              ? [124 * e, 29 * e, 22 * e]
              : over < 300 && !f.onGround
                ? [122 * e, 92 * e, 20 * e]
                : [(22 + clamp(y / 36, 0, 74)) * e, (52 + clamp(y / 45, 0, 54)) * e, (26 + clamp(y / 50, 0, 50)) * e];
        }
        d[o] = c[0];
        d[o + 1] = c[1];
        d[o + 2] = c[2];
        d[o + 3] = 255;
      }
    }
    if (q.row >= n) {
      q.g.putImageData(q.img, 0, 0);
      S.show = q;
      S.next = null;
    }
  }
  const m = S.show;
  if (!m) return;
  const L = m.size * k;
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  g.translate(cx, cy);
  g.rotate(-f.heading);
  g.imageSmoothingEnabled = true;
  g.drawImage(m.cv, (m.x - f.p[0]) * k - L / 2, (m.z - f.p[2]) * k - L / 2, L, L);
  g.restore();
}
/** Top view round the aircraft: rings, route, airports and other traffic. up: where the aircraft sits, share of the height. */
export function plan(g: CanvasRenderingContext2D, sim: Sim, w: number, h: number, { up = 0.68, range = 40, map = false } = {}) {
  const f = sim.f,
    cx = w / 2,
    cy = h * up,
    k = (h * up * 0.9) / (range * NM),
    at = (x: number, z: number) => {
      const X = x - f.p[0],
        Z = z - f.p[2],
        c = Math.cos(f.heading),
        s = Math.sin(f.heading);
      return [cx + (X * c + Z * s) * k, cy - (X * s - Z * c) * k];
    };
  if (map) relief(g, sim, w, h, cx, cy, k);
  g.lineWidth = 2;
  g.strokeStyle = map ? 'rgba(255,255,255,.55)' : C;
  for (const r of [1 / 3, 2 / 3, 1]) {
    g.beginPath();
    g.arc(cx, cy, range * NM * k * r, 0, 7);
    g.stroke();
  }
  for (let a = 0; a < 360; a += 30) {
    const q = a * DEG - f.heading,
      r = range * NM * k;
    L(g, cx + Math.sin(q) * r, cy - Math.cos(q) * r, cx + Math.sin(q) * (r - 9), cy - Math.cos(q) * (r - 9));
    if (!(a % 90)) T(g, 'NESW'[a / 90], cx + Math.sin(q) * (r - 24), cy - Math.cos(q) * (r - 24), W, 19);
  }
  for (const a of AIRPORTS) {
    const [x, y] = at(a.x, a.z);
    if (x < 0 || x > w || y < 0 || y > h) continue;
    g.strokeStyle = C;
    g.beginPath();
    g.arc(x, y, 7, 0, 7);
    g.stroke();
    T(g, a.icao, x + 12, y, C, 16, 'left');
  }
  const P = sim.plan;
  if (P?.points) {
    g.strokeStyle = W;
    g.lineWidth = 2.4;
    let a = at(...(P.origin as [any, any]));
    P.points.forEach((q, i: number) => {
      const b = at(q.x, q.z);
      L(g, ...a, ...b);
      g.fillStyle = i === P.i ? M : W;
      g.beginPath();
      g.arc(b[0], b[1], i === P.i ? 6 : 4.5, 0, 7);
      g.fill();
      T(g, i + 1, b[0] - 13, b[1] - 9, i === P.i ? M : W, 16);
      a = b;
    });
  }
  for (const q of contacts(sim)) {
    if (q.onGround || !q.p) continue;
    const [x, y] = at(q.p[0], q.p[2]);
    if (x < 0 || x > w || y < 0 || y > h) continue;
    g.strokeStyle = G;
    g.strokeRect(x - 5, y - 5, 10, 10);
    T(g, pad(q.p[1] / FT / 1000, 2), x, y + 15, G, 14);
  }
  g.strokeStyle = map ? Y : C;
  g.lineWidth = 3;
  L(g, cx, cy - 14, cx, cy + 14);
  L(g, cx - 12, cy, cx + 12, cy);
  L(g, cx - 6, cy + 11, cx + 6, cy + 11);
}
/** Attitude with speed and altitude tapes, as wide as it is given. */
export function attitude(g: CanvasRenderingContext2D, sim: Sim, w: number, h: number) {
  const f = sim.f,
    cx = w / 2,
    cy = h * 0.52,
    px = h / 62;
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  g.save();
  g.translate(cx, cy);
  g.rotate(-f.bank);
  g.translate(0, (f.pitch / DEG) * px);
  g.fillStyle = '#2b7fce';
  g.fillRect(-w, -h * 3, w * 2, h * 3);
  g.fillStyle = '#7a4d22';
  g.fillRect(-w, 0, w * 2, h * 3);
  g.strokeStyle = W;
  g.lineWidth = 2.6;
  L(g, -w, 0, w, 0);
  for (let p = -85; p <= 85; p += 5)
    if (p) {
      const q = p % 10 ? 26 : 56;
      L(g, -q, -p * px, q, -p * px);
      if (!(p % 10)) {
        T(g, Math.abs(p), -q - 20, -p * px, W, 18);
        T(g, Math.abs(p), q + 20, -p * px, W, 18);
      }
    }
  g.restore();
  g.save();
  g.translate(cx, cy);
  const r = h * 0.4;
  g.strokeStyle = W;
  g.lineWidth = 2.4;
  for (const a of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) {
    const q = a * DEG;
    L(g, Math.sin(q) * r, -Math.cos(q) * r, Math.sin(q) * (r + (a % 30 ? 8 : 15)), -Math.cos(q) * (r + (a % 30 ? 8 : 15)));
  }
  g.rotate(-f.bank);
  g.fillStyle = Y;
  g.beginPath();
  g.moveTo(0, -r + 1);
  g.lineTo(-8, -r + 15);
  g.lineTo(8, -r + 15);
  g.fill();
  g.restore();
  g.strokeStyle = '#000';
  g.lineWidth = 9;
  const wing = () => {
    L(g, cx - 84, cy, cx - 34, cy, cx - 24, cy + 14);
    L(g, cx + 84, cy, cx + 34, cy, cx + 24, cy + 14);
    L(g, cx - 3, cy, cx + 3, cy);
  };
  wing();
  g.strokeStyle = Y;
  g.lineWidth = 5;
  wing();
  const tape = (x: number, W1: number, v: number, step: number, big: number, k: number, fmt, side: number) => {
    g.fillStyle = 'rgba(10,16,20,.62)';
    g.fillRect(x, 0, W1, h);
    g.save();
    g.beginPath();
    g.rect(x, 0, W1, h);
    g.clip();
    g.strokeStyle = W;
    g.lineWidth = 2;
    const ex = side > 0 ? x : x + W1;
    for (let q = Math.floor((v - h / 2 / k) / step) * step; q < v + h / 2 / k; q += step) {
      if (q < 0) continue;
      const y = cy - (q - v) * k,
        m = !(Math.round(q) % big);
      L(g, ex, y, ex + side * (m ? 13 : 7), y);
      if (m) T(g, fmt(q), x + W1 / 2 + side * 6, y, W, 19);
    }
    g.restore();
    g.fillStyle = '#000';
    g.strokeStyle = W;
    g.fillRect(x, cy - 19, W1, 38);
    g.strokeRect(x, cy - 19, W1, 38);
    T(g, Math.round(v / (big > 100 ? 10 : 1)) * (big > 100 ? 10 : 1), x + W1 / 2, cy + 1, G, 25, 'center', 700);
  };
  tape(0, 84, f.ias / KT, 10, 50, h / 210, (q) => Math.round(q), -1);
  tape(w - 96, 96, f.altitude / FT, 100, 500, h / 2100, (q) => Math.round(q), 1);
  g.restore();
  const b = sim.ap.beam;
  if (b && sim.ap.ils && b.valid) {
    g.strokeStyle = M;
    g.lineWidth = 4;
    const x = cx + clamp(-b.loc * 32, -76, 76),
      y = cy + clamp(b.gs * 90, -76, 76);
    L(g, x, cy - 76, x, cy + 76);
    L(g, cx - 76, y, cx + 76, y);
  }
}
/** Centre display: flight instruments over the moving map. */
export function centre(g: CanvasRenderingContext2D, sim: Sim, w: number, h: number) {
  const f = sim.f,
    top = h * 0.44;
  g.fillStyle = '#04070a';
  g.fillRect(0, 0, w, h);
  attitude(g, sim, w, top);
  g.save();
  g.beginPath();
  g.rect(0, top + 40, w, h - top - 40);
  g.clip();
  g.translate(0, top + 40);
  plan(g, sim, w, h - top - 40, { up: 0.7, range: sim.sys.range ?? 20, map: true });
  g.restore();
  g.fillStyle = '#0a0e11';
  g.fillRect(0, top, w, 40);
  const s = steer(sim),
    v = (f.v[1] / FT) * 60;
  T(g, `HDG ${pad(wrap(f.heading / DEG))}`, 12, top + 21, W, 21, 'left');
  T(g, `AOA ${(f.gs > 12 ? f.alpha / DEG : 0).toFixed(1)}`, w * 0.36, top + 21, G, 21);
  T(g, `VS ${v > 0 ? '+' : ''}${Math.round(v / 50) * 50}`, w * 0.62, top + 21, W, 21);
  T(g, `M ${f.mach.toFixed(2)}`, w - 12, top + 21, W, 21, 'right');
  g.fillStyle = 'rgba(4,8,10,.75)';
  g.fillRect(0, h - 34, w, 34);
  T(g, s ? `STPT ${s.name}  ${(s.d / NM).toFixed(1)} NM  ${pad(wrap(s.h / DEG))}°` : 'NO STEERPOINT', 12, h - 16, M, 20, 'left');
  T(g, `${sim.sys.range} NM`, w - 12, h - 16, C, 20, 'right');
}

const LABELS = { HSD: ['HSD', 'ENG', 'FLCS', 'TFC'] };
/** Round scale with a needle. */
function dial(g: CanvasRenderingContext2D, x: number, y: number, r: number, t: string, v: number, lo: number, hi: number, red, fmt) {
  const A = (q: number) => -2.35 + 4.7 * clamp((q - lo) / (hi - lo), 0, 1.03);
  g.lineWidth = 3;
  g.strokeStyle = W;
  g.beginPath();
  g.arc(x, y, r, A(lo) - Math.PI / 2, A(hi) - Math.PI / 2);
  g.stroke();
  if (red) {
    g.strokeStyle = R;
    g.lineWidth = 6;
    g.beginPath();
    g.arc(x, y, r - 3, A(red) - Math.PI / 2, A(hi) - Math.PI / 2);
    g.stroke();
  }
  g.strokeStyle = W;
  g.lineWidth = 2.4;
  for (let i = 0; i <= 10; i++) {
    const a = A(lo + ((hi - lo) * i) / 10);
    L(g, x + Math.sin(a) * r, y - Math.cos(a) * r, x + Math.sin(a) * (r - 9), y - Math.cos(a) * (r - 9));
  }
  const a = A(v);
  g.strokeStyle = v > (red ?? 1e9) ? R : G;
  g.lineWidth = 5;
  L(g, x, y, x + Math.sin(a) * (r - 13), y - Math.cos(a) * (r - 13));
  T(g, t, x, y + r * 0.42, C, 17);
  T(g, fmt(v), x, y + r * 0.78, W, 22, 'center', 700);
}
export const engineData = (f: Flight, i = 0) => {
  const e = f.engines[i],
    n = e.n1;
  return {
    rpm: power(f, i),
    ftit: Math.round(e.egt * (e.run ? 0.98 : 1)),
    noz: e.ab > 0.02 ? 30 + e.ab * 65 : e.run ? clamp(95 - (n - 0.18) * 135, 3, 95) : 100,
    ff: Math.round((e.flow * 7936) / 100) * 100,
    oil: e.run ? 32 + n * 26 : (e.start ?? 0) * 20,
  };
};
const PAGES = {
  HSD(g: CanvasRenderingContext2D, sim: Sim) {
    plan(g, sim, 512, 512, { up: 0.66, range: sim.sys.range });
    T(g, 'DEP', 40, 36, W, 17);
    T(g, 'RNG', 26, 216, W, 15);
    T(g, sim.sys.range, 26, 236, W, 20);
  },
  ENG(g: CanvasRenderingContext2D, sim: Sim) {
    const f = sim.f,
      q = engineData(f);
    if (f.n > 1) {
      for (const i of [0, 1]) {
        const e = f.engines[i],
          d = engineData(f, i),
          x = i ? 384 : 128;
        T(g, i ? 'ENG 2' : 'ENG 1', x, 38, C, 20);
        dial(g, x, 128, 70, 'RPM %', d.rpm, 0, 110, 104, (v: number) => v.toFixed(0));
        dial(g, x, 296, 70, 'EGT °C', d.ftit, 200, 1200, 1000, (v: number) => v);
        T(g, `NOZ ${d.noz.toFixed(0)}%   OIL ${d.oil.toFixed(0)}`, x, 392, W, 19);
        T(g, `FF ${d.ff.toLocaleString('en')}`, x, 420, W, 20);
        T(g, e.ab > 0.05 ? 'A/B ON' : e.run ? 'NORMAL' : 'OFF', x, 448, e.ab > 0.05 ? Y : e.run ? G : R, 18);
      }
      g.strokeStyle = D;
      L(g, 256, 30, 256, 460);
      return;
    }
    dial(g, 150, 118, 78, 'RPM %', q.rpm, 0, 110, 104, (v: number) => v.toFixed(0));
    dial(g, 362, 118, 78, 'FTIT °C', q.ftit, 200, 1200, 1000, (v: number) => v);
    dial(g, 150, 292, 66, 'NOZ %', q.noz, 0, 100, null, (v: number) => v.toFixed(0));
    dial(g, 362, 292, 66, 'OIL PSI', q.oil, 0, 100, null, (v: number) => v.toFixed(0));
    {
      // two hydraulic systems, the tanks and what the present flow leaves in time
      const on = !sim.sys.fail.hyd && f.powered,
        lb = fuelPounds(f),
        ff = Math.max(q.ff, 1),
        t = lb / ff,
        cell = (x: number, l: string, v: string, c = W) => {
          T(g, l, x, 394, C, 15);
          T(g, v, x, 416, c, 20, 'center', 700);
        };
      g.strokeStyle = D;
      g.lineWidth = 2;
      L(g, 20, 380, 492, 380);
      cell(56, 'FF PPH', q.ff.toLocaleString('en'));
      cell(156, 'FUEL LB', lb.toLocaleString('en'), lb < 1500 ? Y : W);
      cell(256, 'TIME', f.engines[0].run ? `${Math.floor(t)}+${pad((t % 1) * 60, 2)}` : '-+--');
      cell(356, 'HYD A', on ? '3050' : f.powered ? '3050' : '0', f.powered ? G : R);
      cell(456, 'HYD B', on ? '3050' : '0', on ? G : R);
    }
    T(
      g,
      f.engines[0].ab > 0.05 ? 'AUGMENTOR ON' : f.engines[0].run ? 'ENGINE NORMAL' : 'ENGINE OFF',
      256,
      448,
      f.engines[0].ab > 0.05 ? Y : G,
      18,
    );
  },
  FLCS(g: CanvasRenderingContext2D, sim: Sim) {
    const f = sim.f,
      c = f.controls,
      y = 250;
    T(g, 'FLCS', 256, 60, W, 22);
    g.strokeStyle = W;
    g.lineWidth = 3;
    g.beginPath();
    for (const s of [1, -1]) {
      g.moveTo(256, 90);
      g.lineTo(256 + s * 24, 180);
      g.lineTo(256 + s * 160, 270);
      g.lineTo(256 + s * 160, 300);
      g.lineTo(256 + s * 34, 300);
      g.lineTo(256 + s * 34, 350);
      g.lineTo(256 + s * 96, 392);
      g.lineTo(256 + s * 96, 412);
      g.lineTo(256 + s * 20, 412);
    }
    g.stroke();
    const bar = (x: number, y0: number, v: number, m: number) => {
      g.strokeStyle = D;
      g.strokeRect(x - 7, y0 - 34, 14, 68);
      g.fillStyle = G;
      g.fillRect(x - 6, y0, 12, -clamp(v / m, -1, 1) * 33);
      T(g, Math.round(v), x, y0 + 48, G, 18);
    };
    for (const s of [1, -1]) {
      bar(256 - s * 200, 300, -20 * f.flap - s * c.roll * 18, 21);
      bar(256 - s * 135, 400, c.pitch * 18 - s * c.roll * 6, 25);
    }
    T(g, `RUD ${Math.round((c.yaw ?? 0) * 26)}`, 256, 452, G, 18);
    T(g, `SPD BRK ${Math.round(f.spoil * 60)}°`, 400, 110, f.spoil > 0.05 ? Y : G, 18);
    T(g, `G ${f.nz.toFixed(1)} / ${f.maxG.toFixed(1)}`, 112, 110, W, 18);
    void y;
  },
  TFC(g: CanvasRenderingContext2D, sim: Sim) {
    const f = sim.f,
      X = 256,
      r = 380,
      k = r / (sim.sys.range * NM);
    g.strokeStyle = D;
    g.lineWidth = 2;
    for (const q of [0.25, 0.5, 0.75]) {
      L(g, 66, 440 - r * q, 446, 440 - r * q);
      L(g, 66 + r * q, 60, 66 + r * q, 440);
    }
    g.strokeStyle = G;
    g.strokeRect(66, 60, 380, 380);
    let n = 0;
    for (const q of contacts(sim)) {
      if (q.onGround || !q.p) continue;
      const dx = q.p[0] - f.p[0],
        dz = q.p[2] - f.p[2],
        d = hyp(dx, dz),
        a = angle(Math.atan2(dx, -dz) - f.heading) / DEG;
      if (Math.abs(a) > 60 || d * k > r) continue;
      n++;
      g.fillStyle = Y;
      const x = X + (a / 60) * 190,
        y = 440 - d * k;
      g.fillRect(x - 6, y - 6, 12, 12);
      T(g, pad(q.p[1] / FT / 1000, 2), x, y + 20, G, 17);
    }
    T(g, 'AIR TRAFFIC', 256, 42, W, 18);
    T(g, n ? `${n} CONTACT` : 'NO CONTACT', 256, 456, G, 17);
    T(g, sim.sys.range, 40, 80, W, 20);
  },
};
/** One multifunction display: k is 0 for the left one, 1 for the right one. */
export const mfd = (k: number) => (g: CanvasRenderingContext2D, sim: Sim, w: number) => {
  g.save();
  g.scale(w / 512, w / 512);
  g.fillStyle = '#030607';
  g.fillRect(0, 0, 512, 512);
  const p = page(sim, k);
  PAGES[p]?.(g, sim);
  LABELS.HSD.forEach((t, i) => {
    const x = 116 + i * 93,
      on = t === p;
    g.fillStyle = on ? W : 'rgba(3,6,7,.8)';
    g.fillRect(x - 34, 484, 68, 26);
    T(g, t, x, 498, on ? '#000' : W, 20);
  });
  g.restore();
};
export const page = (sim: Sim, k: number) => (sim.sys.mfd ??= ['HSD', 'ENG'])[k];
/** Buttons round the glass: the lower row chooses the page, the left column the range. */
export function button(sim: Sim, k: number, i: number) {
  const s = sim.sys,
    P = (s.mfd ??= ['HSD', 'ENG']),
    R = [5, 10, 20, 40, 80, 160];
  if (i >= 10 && i < 15) {
    const n = LABELS.HSD[14 - i];
    if (n) P[k] = n;
  } else if (i >= 15) s.range = R[clamp(R.indexOf(s.range) + (i >= 18 ? 1 : -1), 0, 5)];
}
export const buttonName = (i: number) =>
  i >= 11 && i < 15
    ? `螢幕頁面 ${LABELS.HSD[14 - i]}：把這個螢幕換成這一頁`
    : i >= 18
      ? '地圖範圍放大：看得更遠'
      : i >= 15
        ? '地圖範圍縮小：看得更近'
        : null;

/** Display just below the head-up display: the sky ahead, with attitude, speed and height. */
export function ahead(g: CanvasRenderingContext2D, sim: Sim, w: number, h: number) {
  const f = sim.f;
  g.save();
  g.fillStyle = '#020604';
  g.fillRect(0, 0, w, h);
  g.save();
  g.translate(w * 0.06, h * 0.02);
  g.scale((w * 0.88) / 512, (h * 0.92) / 512);
  PAGES.TFC(g, sim);
  g.translate(256, 250);
  g.rotate(-f.bank);
  g.strokeStyle = C;
  g.lineWidth = 4;
  const y = (f.pitch / DEG) * 5;
  L(g, -110, y, -34, y);
  L(g, 34, y, 110, y);
  g.restore();
  T(g, Math.round(f.ias / KT), w * 0.04, h * 0.95, W, h * 0.07, 'left');
  T(g, `M ${f.mach.toFixed(2)}`, w / 2, h * 0.95, G, h * 0.06);
  T(g, Math.round(f.altitude / FT / 10) * 10, w * 0.96, h * 0.95, W, h * 0.07, 'right');
  g.restore();
}

/** Data entry display: five green lines. */
export function ded(g: CanvasRenderingContext2D, sim: Sim, w: number, h: number) {
  const G = sim.f.type.id === 'FCK1' ? '#ffb13d' : '#46ff72';
  const f = sim.f,
    s = steer(sim),
    m = sim.minuteOfDay,
    y = sim.sys;
  g.fillStyle = '#020602';
  g.fillRect(0, 0, w, h);
  const l = [
    `UHF ${sim.atc?.freq ?? '118.100'}  STPT ${s ? String(s.name).slice(-4) : '--'}`,
    `VHF ${sim.atc?.standby ?? '121.500'}  ${pad(((m / 60) | 0) % 24, 2)}:${pad((m % 60) | 0, 2)}`,
    `IFF M3 ${sim.squawk}  ${s ? pad(wrap(s.h / DEG)) + '°' : '---°'}`,
    `ILS ${sim.ap.ils ? `${sim.ap.ils.freq} ${sim.ap.ils.name}` : 'OFF'}`,
    `ALOW 500   T${pad(f.type.id ? (sim.traffic?.list?.length ?? 0) : 0, 2)}Y`,
  ];
  void y;
  l.forEach((t, i) => T(g, t, w * 0.03, h * (0.12 + i * 0.19), G, h * 0.165, 'left', 700));
}
/** Small stand-by attitude display. */
export function standby(g: CanvasRenderingContext2D, sim: Sim, w: number) {
  g.save();
  const k = w / 300;
  g.scale(k, k);
  attitude(g, sim, 300, 300);
  g.fillStyle = 'rgba(0,0,0,.6)';
  g.fillRect(84, 272, 120, 28);
  T(g, pad(wrap(sim.f.heading / DEG)), 144, 287, W, 20);
  g.restore();
  void night;
}
