// The G1000 suite of the Cessna 172.

import { KT, clamp, FT, DEG, NM, windFrom } from '../core/core';
import { black, horizon, bankScale, C, director, line, text, altText, beams, pad, mode, caution, dial } from './instruments';
import { chart } from './instruments-map';
import { clock } from './instruments-systems';
import type { Sim } from '../main';

/** Light aircraft: primary display with synthetic terrain, 640 x 420. */

export function g1000pfd(g, sim: Sim) {
  const { f, ap, sys, plan } = sim,
    W = 640,
    H = 420,
    cx = 300,
    cy = 170;
  black(g, W, H);
  horizon(
    g,
    f,
    cx,
    cy,
    6.6,
    () => {
      g.beginPath();
      g.rect(0, 0, W, H);
    },
    { synthetic: true, sim },
  );
  bankScale(g, f, cx, cy, 110, C.white);
  director(g, sim, cx, cy, 6.6);
  g.fillStyle = C.yellow;
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx - 60, cy + 22);
  g.lineTo(cx - 36, cy + 22);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + 60, cy + 22);
  g.lineTo(cx + 36, cy + 22);
  g.closePath();
  g.fill();
  const kt = f.ias / KT,
    y = (v: string | number | number) => cy - ((v as any) - kt) * 4;
  g.save();
  g.beginPath();
  g.rect(110, 50, 60, 240);
  g.clip();
  g.fillStyle = 'rgba(30,36,42,.72)';
  g.fillRect(110, 50, 60, 240);
  for (const [a, b, c] of [
    [40, 85, C.white],
    [48, 129, C.green],
    [129, 163, C.yellow],
  ]) {
    g.fillStyle = c;
    g.fillRect(c === C.white ? 160 : 164, y(b), c === C.white ? 4 : 6, ((b as any) - (a as any)) * 4);
  }
  g.fillStyle = C.red;
  g.fillRect(163, y(163) - 300, 7, 300);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (let t = Math.max(0, Math.floor((kt - 35) / 10) * 10); t < kt + 35; t += 10) {
    line(g, 170, y(t), 160, y(t));
    text(g, t, 154, y(t), C.white, 16, 'right');
  }
  g.restore();
  g.fillStyle = '#000';
  g.fillRect(104, cy - 18, 54, 36);
  text(g, Math.round(kt), 152, cy + 1, C.white, 23, 'right', 700);
  text(g, `TAS ${Math.round(f.tas / KT)}KT`, 140, 304, C.white, 13);
  const alt = altText(sim),
    ya = (v: number) => cy - (v - alt) * 0.4;
  g.save();
  g.beginPath();
  g.rect(430, 50, 72, 240);
  g.clip();
  g.fillStyle = 'rgba(30,36,42,.72)';
  g.fillRect(430, 50, 72, 240);
  g.strokeStyle = C.white;
  for (let t = Math.floor((alt - 340) / 100) * 100; t < alt + 340; t += 100) {
    line(g, 430, ya(t), 440, ya(t));
    text(g, t, 446, ya(t), C.white, 15, 'left');
  }
  g.strokeStyle = C.cyan;
  g.lineWidth = 3;
  g.strokeRect(431, clamp(ya(ap.sel.alt / FT), 58, 280) - 9, 8, 18);
  g.restore();
  g.fillStyle = '#000';
  g.fillRect(440, cy - 18, 66, 36);
  text(g, Math.round(alt / 10) * 10, 502, cy + 1, C.white, 21, 'right', 700);
  text(g, Math.round(ap.sel.alt / FT / 100) * 100, 466, 38, C.cyan, 17);
  text(g, `${(sys.baro / 33.864).toFixed(2)}IN`, 466, 304, C.cyan, 14);
  const v = (f.v[1] / FT) * 60,
    vy = cy - clamp(v / 2000, -1, 1) * 100;
  g.fillStyle = 'rgba(30,36,42,.72)';
  g.fillRect(506, 60, 40, 220);
  g.fillStyle = '#000';
  g.beginPath();
  g.moveTo(506, vy);
  g.lineTo(516, vy - 10);
  g.lineTo(552, vy - 10);
  g.lineTo(552, vy + 10);
  g.lineTo(516, vy + 10);
  g.fill();
  if (Math.abs(v) > 50) text(g, Math.round(v / 50) * 50, 534, vy, C.white, 13);
  beams(g, sim, cx, cy, 418, 276);
  g.save();
  g.translate(cx, 372);
  g.fillStyle = 'rgba(20,26,32,.75)';
  g.beginPath();
  g.arc(0, 0, 88, 0, 7);
  g.fill();
  g.rotate(-f.heading);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  for (let a = 0; a < 360; a += 10) {
    g.save();
    g.rotate(a * DEG);
    line(g, 0, -86, 0, a % 30 ? -80 : -76);
    if (!(a % 30)) text(g, { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a] ?? a / 10, 0, -64, C.white, 14);
    g.restore();
  }
  if (plan?.active) {
    const n = plan.next,
      [ax, az] = plan.prevOf(plan.i),
      h = Math.atan2(n.x - ax, -(n.z - az));
    g.rotate(h);
    g.strokeStyle = C.magenta;
    g.lineWidth = 4;
    line(g, 0, -56, 0, -30);
    line(g, 0, 56, 0, 30);
    const off = clamp(-(plan.xt ?? 0) / 1852, -1, 1) * 34;
    line(g, off, -26, off, 26);
  }
  g.restore();
  g.fillStyle = '#000';
  g.fillRect(cx - 26, 270, 52, 22);
  text(g, `${pad(f.heading / DEG)}°`, cx, 282, C.white, 17);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  line(g, cx, 352, cx, 392);
  line(g, cx - 14, 368, cx + 14, 368);
  line(g, cx - 7, 388, cx + 7, 388);
  g.fillStyle = '#0c1116';
  g.fillRect(0, 0, W, 26);
  const m = mode(sim);
  text(g, `NAV1 ${ap.ils?.freq ?? '110.30'}`, 8, 14, C.white, 13, 'left');
  text(
    g,
    plan?.active
      ? `→ ${plan.next.code ?? plan.next.name}  ${(Math.hypot(plan.next.x - f.p[0], plan.next.z - f.p[2]) / NM).toFixed(1)}NM`
      : '',
    300,
    14,
    C.magenta,
    13,
  );
  text(g, `${sim.atc?.freq ?? '118.100'} COM1`, W - 8, 14, C.green, 13, 'right');
  if (ap.on || ap.fd) {
    g.fillStyle = 'rgba(12,17,22,.86)';
    g.fillRect(cx - 110, 26, 220, 19);
    text(g, `${m.lat}   ${ap.on ? 'AP' : ''}   ${m.vert}`, cx, 36, C.green, 14);
  }
  const wd = Math.hypot(f.windNow[0], f.windNow[2]) / KT;
  text(g, `WIND ${pad(windFrom(f.windNow))}°/${Math.round(wd)}`, 60, 330, C.white, 12);
  text(g, `OAT ${Math.round(sys.oat)}°C`, 50, 394, C.white, 12);
  caution(g, sim, cx, 92);
  g.fillStyle = 'rgba(12,17,22,.86)';
  g.fillRect(430, 386, 210, 17);
  text(g, `XPDR ${sim.squawk ?? '1200'} ALT`, 438, 395, C.green, 12, 'left');
  text(g, `LCL ${clock(sim)}`, 634, 395, C.white, 12, 'right');
  softkeys(g, ['', 'INSET', '', 'PFD', '', 'CDI', '', 'XPDR', 'IDENT', 'TMR/REF', 'NRST', 'ALERTS']);
}
/** The labels above the twelve keys along the lower edge. */
function softkeys(g: CanvasRenderingContext2D, l: string[]) {
  g.fillStyle = '#0c1116';
  g.fillRect(0, 403, 640, 17);
  l.forEach((t, i) => {
    g.strokeStyle = '#4b5660';
    g.lineWidth = 1;
    line(g, (i * 640) / 12, 404, (i * 640) / 12, 420);
    if (t) text(g, t, ((i + 0.5) * 640) / 12, 412, C.white, 10);
  });
}
/** The G1000 multifunction display: map with the engine strip. */
export function g1000mfd(g: CanvasRenderingContext2D, sim: Sim) {
  const { f, sys } = sim,
    e = f.engines[0],
    W = 640,
    H = 420;
  black(g, W, H);
  g.save();
  g.translate(132, 26);
  g.beginPath();
  g.rect(0, 0, 508, 394);
  g.clip();
  chart(g, sim, 508, 394, { radius: sys.range * NM * 0.5, up: f.heading });
  text(g, `${sys.range / 2} NM`, 496, 364, C.cyan, 14, 'right');
  g.restore();
  g.fillStyle = '#0c1116';
  g.fillRect(0, 0, W, 26);
  text(
    g,
    `GS ${Math.round(f.gs / KT)}KT   TRK ${pad(f.track / DEG)}°   MSA ${Math.round((sim.terrain.ground(f.p[0], f.p[2]) + 300) / FT / 100) * 100}`,
    380,
    14,
    C.magenta,
    13,
  );
  const bar = (y: number, t: string, v: number, l: string | number, lo = 0.25, hi = 0.85) => {
    text(g, t, 10, y, C.white, 12, 'left');
    text(g, l, 122, y, C.white, 13, 'right');
    g.fillStyle = '#4b5660';
    g.fillRect(10, y + 11, 112, 5);
    g.fillStyle = C.green;
    g.fillRect(10 + 112 * lo, y + 11, 112 * (hi - lo), 5);
    g.fillStyle = C.white;
    g.beginPath();
    const x = 10 + 112 * clamp(v, 0, 1);
    g.moveTo(x, y + 12);
    g.lineTo(x - 5, y + 22);
    g.lineTo(x + 5, y + 22);
    g.fill();
  };
  const rpm = Math.round(e.n1 * 2700);
  {
    // tachometer: green from 2100 to 2700, red above
    const A = (v: number) => Math.PI * (0.95 + 1.2 * clamp(v / 3000, 0, 1)),
      arc = (a: number, b: number, c: string, w: number) => {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        g.arc(66, 80, 42, A(a), A(b));
        g.stroke();
      };
    arc(0, 3000, C.white, 2);
    arc(2100, 2700, C.green, 6);
    arc(2700, 2760, C.red, 9);
    g.strokeStyle = C.white;
    g.lineWidth = 1.5;
    for (let v = 0; v <= 3000; v += 500)
      line(g, 66 + Math.cos(A(v)) * 36, 80 + Math.sin(A(v)) * 36, 66 + Math.cos(A(v)) * 42, 80 + Math.sin(A(v)) * 42);
    g.fillStyle = rpm > 2710 ? C.red : C.white;
    g.save();
    g.translate(66, 80);
    g.rotate(A(rpm));
    g.beginPath();
    g.moveTo(40, 0);
    g.lineTo(14, -4);
    g.lineTo(14, 4);
    g.fill();
    g.restore();
    text(g, 'RPM', 66, 80, C.white, 11);
    text(g, rpm, 66, 98, rpm > 2710 ? C.red : C.white, 19, 'center', 700);
  }
  const on = e.run ? 1 : 0;
  bar(130, 'FFLOW GPH', e.flow / 0.0105, (e.flow * 1320).toFixed(1));
  bar(166, 'OIL PRES', on * 0.6, on ? 'OK' : '0');
  bar(202, 'OIL TEMP', 0.2 + on * 0.35, on ? 'OK' : 'LO');
  bar(238, 'EGT', e.egt / 950, Math.round(e.egt));
  bar(274, 'VAC', on * 0.55, on ? '5.2' : '0');
  bar(310, 'FUEL L GAL', f.fuel / 144, (f.fuel / 5.44).toFixed(0), 0.12, 1);
  bar(346, 'FUEL R GAL', f.fuel / 144, (f.fuel / 5.44).toFixed(0), 0.12, 1);
  text(g, `VOLTS ${sys.bat ? (on ? 28.0 : 24.4) : 0}`, 10, 384, C.white, 12, 'left');
  softkeys(g, ['ENGINE', '', '', 'MAP', '', '', '', '', '', 'DCLTR', '', 'CHKLIST']);
}
