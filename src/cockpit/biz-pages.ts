// Displays of the business jets: flight instruments across a whole screen, map with engine column, messages with a system drawing.
import { DEG, KT, FT, NM, clamp, wrap } from '../core/core';
import * as I from './instruments';
import { lower } from './instruments-boeing';
import type { Sim } from '../main';

type G = CanvasRenderingContext2D;
const C = I.C,
  F = (n: number, w = 600) => `${w} ${n}px "B612 Mono", ui-monospace, Menlo, monospace`,
  near = (a: number, b: number) => ((a - b + 540) % 360) - 180,
  pad = (n: number, k = 3) => String(Math.round(n)).padStart(k, '0');
const T = (g: G, t, x: number, y: number, c = C.white, n = 20, a: CanvasTextAlign = 'center', w = 600) => {
  g.font = F(n, w);
  g.textAlign = a;
  g.textBaseline = 'middle';
  g.fillStyle = c;
  g.fillText(String(t), x, y);
};
const line = (g: G, ...p: number[]) => {
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
};
const inside = (g: G, x: number, y: number, w: number, h: number, draw: () => void) => {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  draw();
  g.restore();
};
/** Mode line shared by these flight decks: thrust, sideways, up and down. */
const modes = (sim: Sim) => {
  const { ap } = sim,
    lat = { HDG: 'HDG', NAV: 'LNAV', LOC: 'LOC' }[ap.lat] ?? 'ROLL',
    vert = { ALT: 'ALT', VS: 'VS', CLB: 'FLCH', DES: 'FLCH', GS: 'GS', FLARE: 'FLARE', ROLL: 'ROLL' }[ap.vert] ?? 'PITCH';
  return {
    lat,
    vert,
    thr: ap.thr ? (ap.vert === 'FLARE' ? 'RETD' : 'SPD') : sim.f.controls.throttle > 0.96 ? 'T/O' : '',
    arm: [ap.loc ? 'LOC' : '', ap.gs ? 'GS' : ''].filter(Boolean).join(' '),
  };
};

/** Horizon over the full screen with the ground ahead drawn on it. */
function world(g: G, sim: Sim, cx: number, cy: number, px: number, w: number, h: number, relief: boolean) {
  const f = sim.f;
  inside(g, 0, 0, w, h, () => {
    g.translate(cx, cy);
    g.rotate(-f.bank);
    g.translate(0, (f.pitch / DEG) * px);
    const R = Math.hypot(w, h),
      s = g.createLinearGradient(0, -px * 30, 0, 0);
    s.addColorStop(0, '#0b3f8e');
    s.addColorStop(1, '#4a9be4');
    g.fillStyle = s;
    g.fillRect(-R, -R * 3, R * 2, R * 3);
    const e = g.createLinearGradient(0, 0, 0, px * 30);
    e.addColorStop(0, relief ? '#8a7d4f' : '#8d5a26');
    e.addColorStop(1, relief ? '#5b5a30' : '#5c3813');
    g.fillStyle = e;
    g.fillRect(-R, 0, R * 2, R * 3);
    if (relief) {
      const t = sim.terrain;
      for (const [far, c] of [
        [24000, '#66704f'],
        [13000, '#767a46'],
        [6500, '#87803f'],
        [2800, '#94783a'],
      ] as [number, string][]) {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(-R, R * 3);
        for (let i = -16; i <= 16; i++) {
          const a = f.heading + i * 2.4 * DEG,
            H = t.ground(f.p[0] + Math.sin(a) * far, f.p[2] - Math.cos(a) * far);
          g.lineTo(i * 2.4 * px, (-Math.atan2(H - f.p[1], far) / DEG) * px);
        }
        g.lineTo(R, R * 3);
        g.fill();
      }
    }
    g.strokeStyle = C.white;
    g.lineWidth = 2.5;
    line(g, -R, 0, R, 0);
    g.lineWidth = 2;
    for (let p = -30; p <= 40; p += 2.5) {
      if (!p) continue;
      const q = p % 10 ? (p % 5 ? 12 : 26) : 52,
        y = -p * px;
      line(g, -q, y, q, y);
      if (!(p % 10)) {
        T(g, Math.abs(p), -78, y, C.white, 20);
        T(g, Math.abs(p), 78, y, C.white, 20);
      }
    }
  });
}
/** Flight instruments. relief: terrain picture behind; needle: compass rose size. Drawn for any screen shape. */
export function pfd(g: G, sim: Sim, w: number, h: number, { relief = true, maker = 'GULF' }: { relief?: boolean; maker?: string } = {}) {
  const { f, ap, sys } = sim,
    ty = f.type,
    tall = h > w,
    cx = w * 0.5,
    cy = tall ? h * 0.29 : h * 0.36,
    px = h * (tall ? 0.0105 : 0.0135),
    S = Math.min(w, h) / 560;
  world(g, sim, cx, cy, px, w, h, relief);
  if (!relief || tall) {
    g.fillStyle = '#05080b';
    g.fillRect(0, h * 0.585, w, h);
  }
  // Bank scale, slip mark and aircraft symbol
  g.save();
  g.translate(cx, cy);
  const r = h * (tall ? 0.17 : 0.24);
  g.strokeStyle = C.white;
  g.lineWidth = 2.5;
  for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    g.save();
    g.rotate(a * DEG);
    line(g, 0, -r, 0, a % 30 ? -r - 9 : -r - 17);
    g.restore();
  }
  g.rotate(-f.bank);
  g.fillStyle = C.white;
  g.beginPath();
  g.moveTo(0, -r + 1);
  g.lineTo(-10, -r + 17);
  g.lineTo(10, -r + 17);
  g.fill();
  g.fillRect(-11 + clamp(f.ny * 60, -26, 26), -r + 20, 22, 5);
  g.restore();
  if (ap.fd && !(f.onGround && ap.vert !== 'ROLL')) {
    const y = cy - clamp(ap.cue.pitch / DEG, -10, 10) * px,
      b = clamp(ap.cue.bank / DEG - f.bank / DEG, -30, 30) * DEG;
    g.save();
    g.translate(cx, y);
    g.rotate(b);
    g.fillStyle = C.magenta;
    for (const s of [1, -1]) {
      g.beginPath();
      g.moveTo(0, -3);
      g.lineTo(s * 84 * S, 24 * S);
      g.lineTo(s * 84 * S, 33 * S);
      g.lineTo(0, 7);
      g.fill();
    }
    g.restore();
  }
  g.fillStyle = '#0a0a0a';
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (const s of [1, -1]) {
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + s * 88 * S, cy + 34 * S);
    g.lineTo(cx + s * 62 * S, cy + 34 * S);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillRect(cx + s * 128 * S - 18, cy - 4, 36, 8);
    g.strokeRect(cx + s * 128 * S - 18, cy - 4, 36, 8);
  }
  // Tapes
  const top = h * (tall ? 0.09 : 0.1),
    low = h * (tall ? 0.52 : 0.66),
    hw = low - top,
    sx = w * 0.035,
    sw = w * (tall ? 0.15 : 0.115),
    tape = (x: number, wd: number) => {
      g.fillStyle = 'rgba(18,24,30,.62)';
      g.fillRect(x, top, wd, hw);
      g.strokeStyle = 'rgba(255,255,255,.55)';
      g.lineWidth = 1.5;
      g.strokeRect(x, top, wd, hw);
    },
    n = 23 * S;
  const kt = f.ias / KT,
    ys = (v: number) => cy - ((v - kt) * hw) / 110,
    sp = f.speeds();
  tape(sx, sw);
  inside(g, sx, top, sw + 34 * S, hw, () => {
    g.strokeStyle = C.white;
    g.lineWidth = 2;
    for (let t = Math.max(30, Math.floor((kt - 70) / 10) * 10); t < kt + 70; t += 10) {
      line(g, sx + sw, ys(t), sx + sw - 11, ys(t));
      if (!(t % 20)) T(g, t, sx + sw - 16, ys(t), C.white, n, 'right');
    }
    const vs = f.stallSpeed() / KT,
      vm = Math.min(ty.vmo, ty.flapSpeed[Math.round(f.flap)]);
    if (!f.onGround) {
      g.fillStyle = C.red;
      g.fillRect(sx + sw - 7, ys(vs * 1.06), 7, h);
      g.fillStyle = C.amber;
      g.fillRect(sx + sw - 7, ys(vs * 1.2), 7, ys(vs * 1.06) - ys(vs * 1.2));
    }
    g.fillStyle = C.red;
    g.fillRect(sx + sw - 7, 0, 7, ys(vm));
    const flags: [string, number][] =
      f.onGround || (f.agl < 300 && !ap.appr)
        ? [
            ['1', sp.v1],
            ['R', sp.vr],
            ['2', sp.v2],
          ]
        : f.flap > 1.5
          ? [['RF', sp.ref]]
          : [['F', sp.clean]];
    flags.forEach(([t, v]) => {
      const y = ys(v / KT);
      g.strokeStyle = C.cyan;
      line(g, sx + sw, y, sx + sw + 10, y);
      T(g, t, sx + sw + 12, y, C.cyan, 18 * S, 'left');
    });
    g.fillStyle = C.magenta;
    const y = clamp(ys((ap.managed ? ap.speedPlan() : ap.sel.spd) / KT), top + 8, low - 8);
    g.fillRect(sx + sw - 4, y - 12, 9, 24);
  });
  const box = (x: number, wd: number, t: string, k = 1) => {
    g.fillStyle = '#04070a';
    g.strokeStyle = C.white;
    g.lineWidth = 2;
    g.fillRect(x, cy - 21 * S, wd, 42 * S);
    g.strokeRect(x, cy - 21 * S, wd, 42 * S);
    T(g, t, x + wd - 7, cy + 1, C.white, 29 * S * k, 'right', 700);
  };
  box(sx - w * 0.012, sw * 0.86 + w * 0.012, String(Math.round(kt)));
  T(g, Math.round((ap.managed ? ap.speedPlan() : ap.sel.spd) / KT), sx + sw / 2, top - 15 * S, C.magenta, 24 * S);
  T(g, f.mach > 0.4 ? 'M ' + f.mach.toFixed(3).slice(1) : `GS ${Math.round(f.gs / KT)}`, sx + sw / 2, low + 17 * S, C.white, 20 * S);
  const aw = w * (tall ? 0.18 : 0.135),
    ax = w * (tall ? 0.735 : 0.79),
    alt = f.altitude / FT,
    ya = (v: number) => cy - ((v - alt) * hw) / 1100;
  tape(ax, aw);
  inside(g, ax, top, aw, hw, () => {
    g.strokeStyle = C.white;
    g.lineWidth = 2;
    for (let t = Math.floor((alt - 700) / 100) * 100; t < alt + 700; t += 100) {
      line(g, ax, ya(t), ax + (t % 500 ? 8 : 14), ya(t));
      if (!(t % 200)) T(g, t, ax + aw - 6, ya(t), C.white, n * 0.9, 'right');
    }
    g.fillStyle = 'rgba(176,120,40,.75)';
    g.fillRect(ax, ya(alt - f.agl / FT), aw, h);
    g.fillStyle = C.magenta;
    g.fillRect(ax, clamp(ya(ap.sel.alt / FT), top + 8, low - 8) - 13, 9, 26);
  });
  box(ax + 10, aw * 1.0, String(Math.round(alt / 20) * 20), aw < 105 * S ? 0.88 : 1);
  T(g, Math.round(ap.sel.alt / FT / 100) * 100, ax + aw / 2, top - 15 * S, C.magenta, 24 * S);
  T(g, sys.std ? 'STD' : (sys.baro / 33.864).toFixed(2) + ' IN', ax + aw / 2, low + 17 * S, C.cyan, 20 * S);
  const vx = ax + aw + 8,
    v = (f.v[1] / FT) * 60,
    vy = (q: number) => cy - Math.sign(q) * Math.min(1, Math.sqrt(Math.abs(q) / 6000)) * hw * 0.42;
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (const q of [500, 1000, 2000, 4000]) for (const s of [1, -1]) line(g, vx, vy(q * s), vx + (q < 1000 ? 6 : 11), vy(q * s));
  g.strokeStyle = C.green;
  g.lineWidth = 5;
  line(g, vx + 3, cy, vx + 3, vy(v));
  if (Math.abs(v) > 150) {
    g.fillStyle = '#04070a';
    g.fillRect(w - 58 * S, vy(v) - 13, 58 * S, 26);
    T(g, Math.round(v / 50) * 50, w - 3, vy(v), C.green, 18 * S, 'right');
  }
  // Mode line
  const m = modes(sim);
  g.fillStyle = 'rgba(6,9,12,.72)';
  g.fillRect(w * 0.23, 0, w * 0.48, h * (tall ? 0.05 : 0.075));
  const my = h * (tall ? 0.025 : 0.037);
  T(g, m.thr, w * 0.29, my, C.green, 22 * S);
  T(g, m.lat, w * 0.41, my, C.green, 22 * S);
  T(g, ap.on ? 'AP' : ap.fd ? 'FD' : '', w * 0.5, my, C.white, 20 * S);
  T(g, m.vert, w * 0.6, my, C.green, 22 * S);
  if (m.arm) T(g, m.arm, cx, my + 27 * S, C.white, 18 * S);
  if (f.agl < 762) {
    g.fillStyle = '#04070aaa';
    g.fillRect(cx - 46 * S, cy + hw * 0.3 - 17 * S, 92 * S, 34 * S);
    T(
      g,
      Math.max(0, Math.round(f.agl / FT / (f.agl > 150 ? 20 : 2)) * (f.agl > 150 ? 20 : 2)),
      cx,
      cy + hw * 0.3,
      C.green,
      27 * S,
      'center',
      700,
    );
  }
  // Compass: a rose under the attitude picture
  const R = tall ? w * 0.29 : h * 0.215,
    ry = tall ? h * 0.775 : h * 0.825,
    hd = f.heading;
  g.save();
  g.fillStyle = relief && !tall ? 'rgba(8,12,16,.88)' : 'rgba(0,0,0,0)';
  g.beginPath();
  g.arc(cx, ry, R + 5, 0, 7);
  g.fill();
  g.translate(cx, ry);
  g.rotate(-hd);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (let a = 0; a < 360; a += 5) {
    g.save();
    g.rotate(a * DEG);
    line(g, 0, -R, 0, a % 10 ? -R + 7 : -R + 13);
    if (!(a % 30)) T(g, { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a] ?? a / 10, 0, -R + 28 * S, C.white, 21 * S);
    g.restore();
  }
  g.save();
  g.rotate(ap.sel.hdg);
  g.fillStyle = C.cyan;
  g.fillRect(-12, -R - 5, 10, 11);
  g.fillRect(2, -R - 5, 10, 11);
  g.restore();
  const B = ap.beam,
    course = ap.ils ? ap.ils.h : sim.plan?.active ? sim.plan.course() : f.track;
  g.save();
  g.rotate(course);
  g.strokeStyle = g.fillStyle = ap.ils ? C.green : C.magenta;
  g.lineWidth = 4;
  line(g, 0, -R + 40 * S, 0, -R * 0.42);
  line(g, 0, R * 0.42, 0, R - 40 * S);
  g.beginPath();
  g.moveTo(0, -R + 34 * S);
  g.lineTo(-9, -R + 52 * S);
  g.lineTo(9, -R + 52 * S);
  g.fill();
  const o = ap.ils && B?.valid ? -clamp(B.loc / 0.8, -2.4, 2.4) * R * 0.17 : 0;
  line(g, o, -R * 0.36, o, R * 0.36);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (const k of [-2, -1, 1, 2]) {
    g.beginPath();
    g.arc(k * R * 0.17, 0, 4, 0, 7);
    g.stroke();
  }
  g.restore();
  g.restore();
  g.fillStyle = C.white;
  g.beginPath();
  g.moveTo(cx, ry - R + 2);
  g.lineTo(cx - 8, ry - R - 13);
  g.lineTo(cx + 8, ry - R - 13);
  g.fill();
  g.strokeStyle = C.white;
  g.lineWidth = 3;
  line(g, cx, ry - 15, cx, ry + 16);
  line(g, cx - 15, ry - 2, cx + 15, ry - 2);
  line(g, cx - 7, ry + 13, cx + 7, ry + 13);
  T(g, pad(wrap(hd / DEG) || 360) + '°', cx + R * 0.93, ry - R * 0.93, C.white, 22 * S, 'left');
  T(g, 'HDG ' + pad(wrap(ap.sel.hdg / DEG)), sx, ry - R * 0.45, C.cyan, 20 * S, 'left');
  T(g, ap.ils ? `ILS ${ap.ils.name}` : 'FMS1', sx, ry - R * 0.1, ap.ils ? C.green : C.magenta, 20 * S, 'left');
  T(g, `CRS ${pad(wrap(course / DEG))}`, sx, ry + R * 0.25, ap.ils ? C.green : C.magenta, 20 * S, 'left');
  if (B && ap.ils) T(g, (B.dist / NM).toFixed(1) + ' NM', sx, ry + R * 0.6, C.green, 20 * S, 'left');
  const W = sim.windAt ? sim.windAt(f.p, true) : [0, 0, 0],
    ws = Math.hypot(W[0], W[2]) / KT;
  T(g, `${pad(wrap(Math.atan2(-W[0], W[2]) / DEG))}°/${Math.round(ws)}`, w - 8, ry - R * 0.45, C.white, 20 * S, 'right');
  T(g, `TAS ${Math.round(f.tas / KT)}`, w - 8, ry - R * 0.1, C.white, 20 * S, 'right');
  T(g, `GS ${Math.round(f.gs / KT)}`, w - 8, ry + R * 0.25, C.white, 20 * S, 'right');
  T(g, `SAT ${Math.round(sys.oat)}°`, w - 8, ry + R * 0.6, C.white, 20 * S, 'right');
  // Glide slope and localizer deviation beside the attitude picture
  if (B && ap.ils) {
    const gx = ax - 17,
      k = hw * 0.1;
    g.strokeStyle = C.white;
    g.lineWidth = 2;
    for (const q of [-2, -1, 1, 2]) {
      g.beginPath();
      g.arc(gx, cy + q * k, 4, 0, 7);
      g.stroke();
    }
    if (B.valid && B.along < 0) {
      g.fillStyle = C.green;
      const y = cy + clamp(B.gs / 0.4, -2.4, 2.4) * k;
      g.beginPath();
      g.moveTo(gx - 8, y);
      g.lineTo(gx, y - 10);
      g.lineTo(gx + 8, y);
      g.lineTo(gx, y + 10);
      g.fill();
    }
  }
  if (sim.warn) {
    g.fillStyle = '#000b';
    g.fillRect(cx - 130 * S, cy - hw * 0.3 - 22 * S, 260 * S, 44 * S);
    T(g, sim.warn, cx, cy - hw * 0.3, C.red, 32 * S, 'center', 700);
  }
}
/** Round gauge with its figure in the middle. */
function dial(g: G, x: number, y: number, r: number, v: number, t: string, c = C.green, red = 1) {
  const A = (q: number) => (-210 + clamp(q, 0, 1.08) * 215) * DEG;
  g.lineWidth = r * 0.1;
  g.strokeStyle = '#59636b';
  g.beginPath();
  g.arc(x, y, r, A(0), A(1.05));
  g.stroke();
  g.strokeStyle = C.red;
  g.beginPath();
  g.arc(x, y, r, A(red), A(red + 0.03));
  g.stroke();
  g.strokeStyle = c;
  g.lineWidth = r * 0.13;
  g.beginPath();
  g.arc(x, y, r * 0.86, A(0), A(Math.max(0.002, v)));
  g.stroke();
  g.strokeStyle = C.white;
  g.lineWidth = 3;
  line(g, x + Math.cos(A(v)) * r * 0.45, y + Math.sin(A(v)) * r * 0.45, x + Math.cos(A(v)) * r * 1.02, y + Math.sin(A(v)) * r * 1.02);
  T(g, t, x + r * 0.32, y + r * 0.42, c, r * 0.46, 'center', 700);
}
/** Engine column for one or two engines. first: what the first gauge is called and reads. */
export function engines(
  g: G,
  sim: Sim,
  x: number,
  y: number,
  w: number,
  h: number,
  { first = 'EPR', epr = true, itt = 'TGT' }: { first?: string; epr?: boolean; itt?: string } = {},
) {
  const f = sim.f,
    sys = sim.sys;
  g.fillStyle = '#05080b';
  g.fillRect(x, y, w, h);
  const X = [x + w * 0.27, x + w * 0.73],
    r = Math.min(w * 0.19, h * 0.082),
    s = Math.min(w / 220, h / 520),
    row = (i: number) => y + h * [0.105, 0.3, 0.445, 0.545, 0.645, 0.735, 0.825, 0.905][i];
  f.engines.forEach((e, i: number) => {
    const c = e.run ? C.green : C.amber;
    dial(
      g,
      X[i],
      row(0),
      r,
      epr ? clamp((e.n1 - 0.15) / 0.85, 0, 1) : e.n1,
      epr ? (1 + e.n1 ** 2 * 0.72).toFixed(2) : (e.n1 * 100).toFixed(1),
      c,
      1,
    );
    dial(g, X[i], row(1), r, e.egt / 900, String(Math.round(e.egt)), e.egt > 850 ? C.amber : C.green, 0.97);
    [
      [(e.n1 * 100).toFixed(1), c],
      [(e.n2 * 100).toFixed(1), c],
      [Math.round((e.flow * 3600 * 2.2046) / 10) * 10, C.green],
      [Math.round(e.run ? 45 + e.n2 * 38 : sys.oat), C.green],
      [Math.round(e.n2 * 62), C.green],
      [f.rev > 0.05 ? 'REV' : '', C.green],
    ].forEach(([t, q], k) => T(g, t, X[i], row(k + 2), q as string, 23 * s));
    if (!e.run && sys.starting[i]) T(g, 'START', X[i], row(0) - r * 0.35, C.cyan, 17 * s);
  });
  [
    [first, 0],
    [itt, 1],
  ].forEach(([t, k]) => T(g, t, x + w / 2, row(k as number) - r * 0.95, C.white, 17 * s));
  [epr ? 'LP' : 'N1', epr ? 'HP' : 'N2', 'FF', 'OIL°', 'OIL P'].forEach((t, k) => T(g, t, x + w / 2, row(k + 2), C.white, 16 * s));
  T(g, `FUEL ${Math.round((f.fuel * 2.2046) / 100) * 100}`, x + w / 2, y + h * 0.965, C.cyan, 21 * s);
}
/** Gear, flaps and speed brake as a strip. */
function config(g: G, sim: Sim, x: number, y: number, w: number) {
  const f = sim.f,
    ty = f.type,
    s = Math.max(1, w / 330);
  for (const [k, q] of [
    [0.2, 1],
    [0.5, 0],
    [0.8, 2],
  ]) {
    const c = f.gear > 0.95 ? C.green : f.gear < 0.05 ? C.grey : C.amber;
    g.strokeStyle = c;
    g.lineWidth = 2;
    g.strokeRect(x + w * k - 23 * s, y - 14 * s, 46 * s, 28 * s);
    T(g, f.gear > 0.95 ? 'DN' : f.gear < 0.05 ? 'UP' : '▨', x + w * k, y, c, 18 * s);
    if (q === 0) T(g, 'GEAR', x + w * k, y - 27 * s, C.white, 15 * s);
  }
  T(
    g,
    `FLAPS ${ty.flapName[f.controls.flaps]}`,
    x + w * 0.27,
    y + 40 * s,
    Math.abs(f.flap - f.controls.flaps) > 0.05 ? C.cyan : C.green,
    19 * s,
  );
  T(
    g,
    f.spoil > 0.05 ? `SPD BRK ${Math.round(f.spoil * 100)}` : f.controls.armed ? 'SPLR ARM' : 'SPLR 0',
    x + w * 0.76,
    y + 40 * s,
    f.spoil > 0.05 ? C.amber : C.green,
    17 * s,
  );
}
/** Messages: warnings red, cautions amber, the rest cyan. */
export function messages(g: G, sim: Sim, x: number, y: number, w: number, h: number, n = 21) {
  g.fillStyle = '#05080b';
  g.fillRect(x, y, w, h);
  g.strokeStyle = C.grey;
  g.lineWidth = 2;
  g.strokeRect(x + 2, y + 2, w - 4, h - 4);
  inside(g, x, y, w, h, () => {
    let q = y + n;
    const put = (t: string, c: string) => {
      if (q < y + h - 6) T(g, t, x + 10, q, c, n * 0.86, 'left');
      q += n * 1.12;
    };
    for (const [l, t] of sim.sys.alerts) put(t as string, l === 3 ? C.red : C.amber);
    for (const t of sim.sys.memos()) put(t, C.cyan);
    if (q === y + n) put('NO MESSAGES', C.dim);
  });
}
/** Height of the ground ahead along the way flown. */
export function profile(g: G, sim: Sim, x: number, y: number, w: number, h: number) {
  const f = sim.f,
    t = sim.terrain,
    L = 37040,
    top = Math.max(f.altitude * 1.35, 1800),
    Y = (a: number) => y + h - 8 - clamp(a / top, 0, 1) * (h - 24);
  inside(g, x, y, w, h, () => {
    g.fillStyle = '#04070a';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#6b5a2c';
    g.beginPath();
    g.moveTo(x, y + h);
    for (let i = 0; i <= 40; i++) {
      const d = (i / 40) * L;
      g.lineTo(x + 46 + ((w - 46) * i) / 40, Y(t.ground(f.p[0] + Math.sin(f.track) * d, f.p[2] - Math.cos(f.track) * d)));
    }
    g.lineTo(x + w, y + h);
    g.fill();
    g.strokeStyle = C.magenta;
    g.lineWidth = 3;
    const slope = f.gs > 20 ? f.v[1] / f.gs : 0;
    line(g, x + 46, Y(f.altitude), x + w, Y(f.altitude + slope * L));
    g.strokeStyle = C.cyan;
    g.lineWidth = 2;
    g.setLineDash([8, 6]);
    line(g, x + 46, Y(sim.ap.sel.alt), x + w, Y(sim.ap.sel.alt));
    g.setLineDash([]);
    g.fillStyle = C.white;
    g.beginPath();
    g.moveTo(x + 60, Y(f.altitude));
    g.lineTo(x + 44, Y(f.altitude) - 7);
    g.lineTo(x + 44, Y(f.altitude) + 7);
    g.fill();
    for (const k of [0, 0.5]) T(g, Math.round((top * k) / FT / 1000) + 'K', x + 38, Y(top * k), C.dim, 15, 'right');
    for (const k of [5, 10, 15]) T(g, k, x + 46 + ((w - 46) * k) / 20, y + 11, C.dim, 14);
  });
  g.strokeStyle = C.grey;
  g.lineWidth = 2;
  g.strokeRect(x, y, w, h);
}
/** Map filling a window of any shape. */
export function map(g: G, sim: Sim, x: number, y: number, w: number, h: number) {
  inside(g, x, y, w, h, () => {
    const k = Math.min(w, h) / 470;
    g.fillStyle = C.back;
    g.fillRect(x, y, w, h);
    g.translate(x, y);
    g.scale(k, k);
    I.navigation(g, sim, w / k, h / k, { boeing: true });
  });
}
/** System drawing in a window. */
export function synoptic(g: G, sim: Sim, x: number, y: number, w: number, h: number) {
  inside(g, x, y, w, h, () => {
    const k = Math.min(w, h) / 512;
    g.fillStyle = C.back;
    g.fillRect(x, y, w, h);
    g.translate(x + (w - 512 * k) / 2, y + (h - 512 * k) / 2);
    g.scale(k, k);
    lower(g, sim);
  });
}

/** Large screens of the G650: map with engines, and messages with a system drawing. */
export function mapScreen(g: G, sim: Sim, w: number, h: number) {
  const e = w * 0.31;
  map(g, sim, 0, 0, w - e, h * 0.76);
  profile(g, sim, 0, h * 0.765, w - e, h * 0.235);
  engines(g, sim, w - e, 0, e, h * 0.82);
  g.fillStyle = '#05080b';
  g.fillRect(w - e, h * 0.82, e, h * 0.18);
  config(g, sim, w - e, h * 0.885, e);
  g.strokeStyle = C.grey;
  g.lineWidth = 3;
  line(g, w - e, 0, w - e, h);
}
/** The business jet screen with crew messages, weight and configuration. */
export function systemScreen(g: G, sim: Sim, w: number, h: number) {
  const e = w * 0.33;
  messages(g, sim, 0, 0, e, h * 0.52, Math.max(21, w * 0.021));
  g.fillStyle = '#05080b';
  g.fillRect(0, h * 0.52, e, h * 0.48);
  config(g, sim, 0, h * 0.6, e);
  T(g, `GWT ${Math.round((sim.f.mass * 2.2046) / 100) * 100} LB`, e / 2, h * 0.76, C.white, w * 0.019);
  T(g, `CABIN ${Math.round(sim.sys.cabinAlt / FT / 100) * 100} FT`, e / 2, h * 0.82, C.white, w * 0.019);
  T(g, `ΔP ${sim.sys.pressure.toFixed(1)} PSI`, e / 2, h * 0.88, C.white, w * 0.019);
  T(g, `TAT ${Math.round(sim.sys.oat + sim.f.mach ** 2 * 45)}°C`, e / 2, h * 0.94, C.white, w * 0.019);
  synoptic(g, sim, e, 0, w - e, h);
  g.strokeStyle = C.grey;
  g.lineWidth = 3;
  line(g, e, 0, e, h);
}
/** Small standby screen in the glareshield: attitude, speed, altitude, heading. */
export function backup(g: G, sim: Sim, w: number, h: number) {
  const f = sim.f,
    cx = w / 2,
    cy = h * 0.46;
  world(g, sim, cx, cy, h * 0.018, w, h, false);
  g.fillStyle = 'rgba(0,0,0,.62)';
  g.fillRect(0, 0, w * 0.22, h);
  g.fillRect(w * 0.74, 0, w * 0.26, h);
  g.fillRect(0, h * 0.86, w, h * 0.14);
  g.strokeStyle = C.yellow;
  g.lineWidth = 5;
  line(g, cx - 48, cy, cx - 16, cy);
  line(g, cx + 16, cy, cx + 48, cy);
  T(g, Math.round(f.ias / KT), w * 0.11, cy, C.white, w * 0.085, 'center', 700);
  T(g, Math.round(f.altitude / FT / 20) * 20, w * 0.87, cy, C.white, w * 0.075, 'center', 700);
  T(g, pad(wrap(f.heading / DEG) || 360) + '°', cx, h * 0.93, C.white, w * 0.075);
  T(g, 'M ' + f.mach.toFixed(2).slice(1), w * 0.11, h * 0.93, C.green, w * 0.055);
  T(g, sim.sys.std ? 'STD' : (sim.sys.baro / 33.864).toFixed(2), w * 0.87, h * 0.93, C.cyan, w * 0.06);
}
/** Radio page of the small screens. */
export function radios(g: G, sim: Sim, w: number, h: number) {
  g.fillStyle = '#05080b';
  g.fillRect(0, 0, w, h);
  const n = w * 0.066;
  [
    ['COM1', sim.atc?.freq ?? '118.100', sim.atc?.standby ?? '121.500'],
    ['COM2', '121.500', '122.800'],
    ['NAV1', sim.ap.ils?.freq ?? '109.90', '113.50'],
    ['ATC', sim.squawk ?? '2000', sim.sys.tcas ? 'TA/RA' : 'STBY'],
  ].forEach(([a, b, c], i) => {
    const y = h * (0.16 + i * 0.225);
    T(g, a, w * 0.03, y, C.dim, n, 'left');
    T(g, b, w * 0.57, y, C.green, n * 1.15, 'right');
    T(g, c, w * 0.97, y, C.white, n, 'right');
    g.strokeStyle = '#303a42';
    g.lineWidth = 2;
    line(g, 0, y + h * 0.11, w, y + h * 0.11);
  });
}
