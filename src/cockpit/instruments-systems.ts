// System pages, the engine display of the Boeings and the page names of the management unit.

import { clamp, FT } from '../core/core';
import { black, C, text, line, dial, pad } from './instruments';
import type { Sim } from '../main';

const PAGES = ['ENG', 'BLEED', 'PRESS', 'ELEC', 'HYD', 'FUEL', 'APU', 'COND', 'DOOR', 'WHEEL', 'F/CTL', 'CRUISE'];
export { PAGES };
/** Airbus lower display: the system pages. */
export function systemPage(g, sim) {
  const { f, sys } = sim,
    T = f.type,
    n = f.n;
  black(g, 512, 512);
  const P = sys.page,
    W = (
      t: number | string | string | number,
      x: number | string | number,
      y: number | string | number,
      c = C.white,
      s = 16,
      a = 'center',
    ) => text(g, t, x, y, c, s, a),
    ok = (b: boolean) => (b ? C.green : C.amber),
    box = (x: number, y: number, w: number, h: number, t: string, c = C.white) => {
      g.strokeStyle = c;
      g.lineWidth = 2;
      g.strokeRect(x - w / 2, y - h / 2, w, h);
      W(t, x, y, c, 15);
    },
    wire = (a: boolean, ...p) => {
      g.strokeStyle = a ? C.green : C.grey;
      g.lineWidth = 3;
      line(g, ...p);
    },
    valve = (x: number | string | number, y: number, open: boolean, v = true) => {
      g.strokeStyle = open ? C.green : C.amber;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(x, y, 13, 0, 7);
      g.stroke();
      (open ? v : !v) ? line(g, x, y - 13, x, y + 13) : line(g, (x as any) - 13, y, (x as any) + 13, y);
    };
  W({ DOOR: 'DOOR/OXY', ENG: 'ENGINE' }[P] ?? P, 60, 20, C.white, 20);
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  line(g, 14, 33, 106, 33);
  const run = f.engines.map((e) => e.run),
    X = n === 4 ? [80, 190, 322, 432] : [140, 372];
  if (P === 'ENG') {
    f.engines.forEach((e, i: number) => {
      W(Math.round(sys.minutes * e.flow * 20), X[i], 70, C.green, 20);
      W((e.run ? 14 + e.n2 * 4 : 14).toFixed(1), X[i], 130, C.green, 20);
      W(Math.round(e.n2 * 62), X[i], 190, ok(!e.run || e.n2 > 0.3), 20);
      W(Math.round(30 + e.n2 * 65), X[i], 240, C.green, 20);
      W((e.n1 * 0.6).toFixed(1), X[i], 300, C.green, 20);
      W((e.n2 * 0.7).toFixed(1), X[i], 340, C.green, 20);
      if (sys.starting[i]) {
        W('IGN A', X[i], 380, C.green);
        valve(X[i], 412, true);
        W(Math.round(sys.air ? 34 : 0) + ' PSI', X[i], 444, C.green);
      }
    });
    [
      ['F.USED', 70],
      ['OIL QT', 130],
      ['PSI', 190],
      ['°C', 240],
      ['VIB N1', 300],
      ['VIB N2', 340],
    ].forEach(([t, y]) => W(t, 256, y, C.white, 14));
  }
  if (P === 'BLEED') {
    [140, 372].forEach((x, i) => {
      const on = sys.packs[i] && sys.air;
      valve(x, 110, on);
      W('PACK ' + (i + 1), x, 80, C.white, 14);
      W(Math.round(on ? 12 : f.temp - 273) + '°C', x, 146, C.green, 16);
      valve(x, 300, run[i] && sys.bleed[i]);
      wire(run[i], x, 313, x, 380);
      wire(sys.air, x, 160, x, 286);
      W(run[i] ? '42 PSI' : '0 PSI', x, 230, ok(sys.air), 15);
      W(String(i + 1), x, 398, ok(run[i]), 20);
    });
    wire(sys.air, 140, 200, 372, 200);
    valve(256, 200, sys.apuBleed, false);
    valve(256, 330, sys.apu > 0.9 && sys.apuBleed);
    wire(sys.apuBleed && sys.apu > 0.9, 256, 317, 256, 200);
    W('APU', 256, 372, C.white, 16);
    wire(sys.air, 140, 60, 372, 60);
    W('RAM AIR', 256, 46, C.white, 13);
  }
  if (P === 'PRESS') {
    dial(g, 100, 190, 60, sys.pressure / 9, sys.pressure.toFixed(1), C.green, 1.1);
    W('ΔP PSI', 100, 110);
    dial(g, 256, 190, 60, 0.5 + clamp(f.v[1] * 0.02, -0.4, 0.4), String(Math.round((f.v[1] * 20) / 50) * 50), C.green, 1.1);
    W('V/S FT/MIN', 256, 110);
    dial(g, 410, 190, 60, sys.cabinAlt / 3048 / 1.1, Math.round(sys.cabinAlt / FT / 50) * 50, ok(sys.cabinAlt < 2900), 1.1);
    W('CAB ALT FT', 410, 110);
    W('LDG ELEV AUTO', 256, 60, C.green);
    valve(410, 340, true);
    W('OUTFLOW', 410, 370, C.white, 13);
    W('PACK 1', 120, 340, ok(sys.packs[0]));
    W('PACK 2', 220, 340, ok(sys.packs[1]));
  }
  if (P === 'ELEC') {
    box(120, 60, 90, 44, `BAT 1 ${sys.bat ? 28 : 25}V`, ok(sys.bat));
    box(392, 60, 90, 44, `BAT 2 ${sys.bat ? 28 : 25}V`, ok(sys.bat));
    box(120, 130, 110, 28, 'DC BUS 1', ok(sys.ac));
    box(392, 130, 110, 28, 'DC BUS 2', ok(sys.ac));
    box(256, 100, 90, 28, 'DC BAT', ok(sys.dc));
    box(120, 240, 130, 30, 'AC BUS 1', ok(sys.ac));
    box(392, 240, 130, 30, 'AC BUS 2', ok(sys.ac));
    box(256, 200, 100, 28, 'AC ESS', ok(sys.ac));
    wire(sys.ac, 185, 240, 327, 240);
    X.forEach((x, i) => {
      const on = sys.gen[i] && run[i];
      wire(on, x, 256, x, 330);
      box(x, 366, 92, 66, `GEN ${i + 1}`, ok(on));
      W(on ? '26% 115V' : 'OFF', x, 420, ok(on), 13);
    });
    box(256, 366, 66, 50, 'APU', sys.apu > 0.95 ? C.green : C.grey);
    if (sys.ext && f.onGround) box(256, 440, 90, 30, 'EXT PWR', C.green);
  }
  if (P === 'HYD')
    (['GREEN', 'BLUE', 'YELLOW'].forEach as any)((t: number, i) => {
      const x = [100, 256, 412][i],
        on = f.powered && !(sys.fail.hyd && i === 0);
      W(t, x, 70, ok(on), 17);
      W(on ? '3000' : '0', x, 100, ok(on), 22);
      wire(on, x, 118, x, 300);
      valve(x, 230, on);
      g.strokeStyle = C.white;
      g.strokeRect(x - 13, 310, 26, 110);
      g.fillStyle = C.green;
      g.fillRect(x - 11, 340, 22, 78);
      W(i === 1 ? 'ELEC' : `ENG ${i ? 2 : 1}`, x, 190, C.white, 14);
      if (i === 2 && sys.hyd[0]) W('ELEC ◄', x + 45, 160, C.green, 13);
    }) || W('PSI', 178, 100, C.cyan, 14);
  if (P === 'FUEL') {
    W('F.USED', 256, 70);
    W(Math.round(sys.used ?? 0), 256, 94, C.green, 18);
    g.strokeStyle = C.white;
    g.lineWidth = 2;
    g.strokeRect(40, 230, 130, 90);
    g.strokeRect(190, 230, 132, 90);
    g.strokeRect(342, 230, 130, 90);
    const w = Math.min(f.fuel, T.fuelMax * 0.65) / 2,
      ctr = Math.max(0, f.fuel - w * 2);
    W(Math.round(w / 10) * 10, 105, 276, C.green, 20);
    W(Math.round(ctr / 10) * 10, 256, 276, C.green, 20);
    W(Math.round(w / 10) * 10, 407, 276, C.green, 20);
    X.forEach((x, i) => {
      wire(run[i], x, 130, x, 214);
      valve(x, 146, sys.master[i]);
      box(x, 220, 26, 22, sys.pumps[i] ? '▮' : '−', ok(sys.pumps[i]));
      W(String(i + 1), x, 112, ok(run[i]), 18);
    });
    W(`FOB ${Math.round(f.fuel / 10) * 10} KG`, 120, 380, C.green, 18);
    W(`FF ${Math.round(f.engines.reduce((a: number, e) => a + e.flow, 0) * 60)} KG/MIN`, 380, 380, C.green, 18);
    W(`${Math.round(20 + sys.oat * 0.2)}°C`, 105, 345, C.green, 14);
  }
  if (P === 'APU') {
    const on = sys.apu > 0.95;
    box(130, 90, 100, 60, 'APU GEN', ok(on && sys.apuGen));
    W(on ? '115V 400HZ' : '', 130, 136, C.green, 14);
    box(382, 90, 100, 60, 'BLEED', ok(on && sys.apuBleed));
    W(on ? '38 PSI' : '', 382, 136, C.green, 14);
    W(on ? 'AVAIL' : '', 256, 60, C.green, 18);
    dial(g, 180, 260, 58, sys.apu, Math.round(sys.apu * 100), C.green, 1.1);
    W('N %', 280, 240);
    dial(g, 180, 390, 58, sys.apu * 0.55, Math.round(20 + sys.apu * 380), C.green, 1.1);
    W('EGT °C', 290, 370);
  }
  if (P === 'COND') {
    [
      ['CKPT', 90],
      ['FWD', 256],
      ['AFT', 420],
    ].forEach(([t, x]) => {
      W(t, x, 110);
      W(Math.round(sys.air ? 23 : sys.oat), x, 140, C.green, 20);
      W('16', x, 170, C.green, 16);
      valve(x, 220, sys.air);
      wire(sys.air, x, 233, x, 290);
    });
    wire(sys.air, 60, 290, 450, 290);
    W('HOT AIR', 256, 320);
    W('TEMP °C', 256, 70, C.cyan, 14);
  }
  if (P === 'DOOR') {
    g.strokeStyle = C.white;
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(256, 270, 62, 200, 0, 0, 7);
    g.stroke();
    const open = sys.doors > 0.05;
    for (const y of [130, 230, 310, 410])
      for (const s of [1, -1]) {
        const o = open && s < 0 && y === 130;
        g.strokeStyle = o ? C.amber : C.green;
        g.strokeRect(256 + s * 50 - 7, y - 12, 14, 24);
        if (o) {
          g.setLineDash([4, 4]);
          line(g, 200, y, 130, y);
          g.setLineDash([]);
          W('CABIN', 90, y, C.amber, 16);
        }
      }
    if (open) {
      W('CARGO', 370, 340, C.amber, 16);
      g.strokeStyle = C.amber;
      g.strokeRect(290, 328, 14, 24);
    }
    W('OXY 1850 PSI', 410, 60, C.green, 15);
  }
  if (P === 'WHEEL') {
    // each main leg with its own brakes: one, two or three axles
    const rows = { A350: 2, A380: 2, B787: 2, B777: 3 }[(T.base ?? T.id) as string] ?? 1,
      down = f.gear > 0.95,
      moving = !down && f.gear > 0.05,
      leg = (x: number, y: number) => {
        g.lineWidth = 2;
        for (const e of [-9, 9]) {
          g.fillStyle = g.strokeStyle = down ? C.green : moving ? C.red : C.grey;
          g.beginPath();
          g.moveTo(x + e - 8, y);
          g.lineTo(x + e + 8, y);
          g.lineTo(x + e, y + 16);
          g.closePath();
          down || moving ? g.fill() : g.stroke();
        }
        // doors, open while the leg travels
        g.strokeStyle = moving ? C.amber : C.green;
        g.lineWidth = 3;
        moving ? line(g, x - 26, y - 5, x - 26, y + 14) : line(g, x - 34, y - 5, x - 20, y - 5);
        moving ? line(g, x + 26, y - 5, x + 26, y + 14) : line(g, x + 20, y - 5, x + 34, y - 5);
      },
      legs = T.id === 'A380' ? [62, 178, 334, 450] : [92, 420];
    leg(256, 62);
    W('NW STEER', 256, 100, f.powered ? C.green : C.amber, 13);
    W('°C', 256, 172, C.cyan, 14);
    W('REL', 256, 192, C.white, 13);
    const hot = sys.brakeTemp;
    legs.forEach((x, i) => {
      leg(x, 116);
      for (let r = 0; r < rows; r++)
        for (const e of [-1, 1]) {
          const bx = x + e * 27,
            by = 160 + r * (rows > 2 ? 44 : 54),
            // no two brakes are ever at quite the same temperature
            t = Math.max(0, Math.round((hot * (1 + 0.05 * Math.sin(i * 2.1 + r * 1.7 + e))) / 5) * 5),
            c = t > 300 ? C.amber : C.green;
          g.strokeStyle = hot > 300 && t >= hot ? C.amber : hot > 100 && t >= hot ? C.green : C.white;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(bx, by + 6, 21, Math.PI * 1.18, Math.PI * 1.82);
          g.stroke();
          g.beginPath();
          g.arc(bx, by + 4, 21, Math.PI * 0.18, Math.PI * 0.82);
          g.stroke();
          W(t, bx, by, c, 16);
          W(String(i * rows * 2 + r * 2 + (e > 0 ? 2 : 1)), bx, by + 16, C.white, 11);
        }
      g.strokeStyle = C.grey;
      g.lineWidth = 2;
      line(g, x, 146, x, 160 + (rows - 1) * (rows > 2 ? 44 : 54) + 14);
    });
    const c = f.controls,
      ok_ = f.powered;
    W('A/SKID', 256, 124, C.green, 13);
    if (c.auto) W(`AUTO BRK ${['', 'LO', 'MED', 'MAX'][c.auto]}`, 256, 324, C.green, 15);
    // pressure at the brakes and in the accumulator
    for (const [x, v, t] of [
      [215, c.park ? 0.7 : c.brake, 'BRAKES'],
      [297, ok_ || c.park ? 0.92 : 0.6, 'ACCU'],
    ] as [number, number, string][]) {
      const A = (q: number) => Math.PI * (1.08 + 0.84 * q),
        y = 272;
      g.lineWidth = 3;
      g.strokeStyle = C.white;
      g.beginPath();
      g.arc(x, y, 26, A(0), A(0.78));
      g.stroke();
      g.strokeStyle = C.amber;
      g.beginPath();
      g.arc(x, y, 26, A(0.8), A(1));
      g.stroke();
      g.strokeStyle = C.green;
      line(g, x, y, x + Math.cos(A(v * 0.8)) * 25, y + Math.sin(A(v * 0.8)) * 25);
      W(t, x, y + 14, C.white, 12);
      W(Math.round(v * 33) * 100, x, y + 30, C.green, 13);
    }
    W('PSI', 256, 246, C.cyan, 12);
    W('SPLRS', 256, 352);
    g.lineWidth = 3;
    for (let i = 0; i < 10; i++) {
      const x = i < 5 ? 34 + i * 38 : 326 + (i - 5) * 38,
        up = f.spoil > 0.05;
      g.strokeStyle = f.powered ? C.green : C.amber;
      up ? line(g, x, 398, x, 374, x - 6, 381, x, 374, x + 6, 381) : line(g, x - 9, 398, x + 9, 398);
      W(String(i < 5 ? 5 - i : i - 4), x, 414, up ? C.green : C.white, 13);
    }
  }
  if (P === 'F/CTL') {
    const bar = (x: number, y: number, v: number, t: string) => {
        g.strokeStyle = C.white;
        line(g, x, y - 34, x, y + 34);
        g.fillStyle = f.powered ? C.green : C.amber;
        g.beginPath();
        g.moveTo(x, y - v * 34);
        g.lineTo(x + 12, y - v * 34 - 6);
        g.lineTo(x + 12, y - v * 34 + 6);
        g.fill();
        W(t, x, y + 52, C.white, 13);
      },
      c = f.controls;
    bar(60, 190, -c.roll, 'L AIL');
    bar(450, 190, c.roll, 'R AIL');
    bar(140, 370, c.pitch, 'L ELEV');
    bar(370, 370, c.pitch, 'R ELEV');
    g.strokeStyle = C.white;
    g.beginPath();
    g.arc(256, 300, 90, Math.PI * 0.3, Math.PI * 0.7);
    g.stroke();
    g.fillStyle = C.green;
    g.beginPath();
    g.arc(256 - c.yaw * 60, 388, 8, 0, 7);
    g.fill();
    W('RUD', 256, 420, C.white, 13);
    W('PITCH TRIM', 256, 260);
    W(`${Math.abs((f.trimAlpha ?? 0) * 40 + c.trim * 10).toFixed(1)}° UP`, 256, 286, C.green, 18);
    W('SPD BRK', 256, 70);
    for (let i = 0; i < 10; i++) {
      const x = 56 + i * 44;
      g.strokeStyle = C.green;
      f.spoil > 0.05 ? line(g, x, 122, x, 100, x - 5, 106) : line(g, x - 7, 122, x + 7, 122);
    }
  }
  if (P === 'CRUISE') {
    W('F.USED', 256, 70);
    W('OIL', 256, 130);
    W('VIB', 256, 180);
    X.forEach((x, i) => {
      const e = f.engines[i];
      W(Math.round((sys.used ?? 0) / n), x, 70, C.green, 20);
      W('14.2', x, 130, C.green, 20);
      W((e.n1 * 0.6).toFixed(1), x, 180, C.green, 20);
    });
    g.strokeStyle = C.grey;
    line(g, 20, 220, 492, 220);
    W('AIR', 60, 240);
    W(`LDG ELEV AUTO`, 256, 250, C.green);
    W(`ΔP ${sys.pressure.toFixed(1)} PSI`, 120, 300, C.green, 18);
    W(`CAB ALT ${Math.round(sys.cabinAlt / FT / 50) * 50} FT`, 370, 300, C.green, 18);
    W('CKPT 23   FWD 23   AFT 23 °C', 256, 370, C.green, 18);
  }
  g.strokeStyle = C.white;
  g.lineWidth = 2;
  line(g, 10, 462, 502, 462);
  W(`TAT ${f.temp - 273 + f.tas ** 2 / 2010 > 0 ? '+' : ''}${Math.round(f.temp - 273 + f.tas ** 2 / 2010)} °C`, 90, 476, C.green, 14);
  W(`SAT ${sys.oat > 0 ? '+' : ''}${Math.round(sys.oat)} °C`, 90, 496, C.green, 14);
  W(clock(sim), 256, 486, C.green, 18);
  W(`GW ${Math.round(f.mass / 100) * 100} KG`, 412, 486, C.green, 16);
}
export const clock = (sim: Sim) => `${pad(((sim.minuteOfDay / 60) | 0) % 24, 2)} H ${pad((sim.minuteOfDay % 60) | 0, 2)}`;
/** Boeing engine display with crew alerts. */
export function eicas(g, sim) {
  const { f, sys } = sim,
    T = f.type;
  black(g, 512, 512);
  text(g, `TAT ${Math.round(f.temp - 273 + f.tas ** 2 / 2010)}c`, 20, 18, C.white, 15, 'left');
  text(g, f.controls.throttle > 0.95 ? 'TO' : f.controls.throttle > 0.6 ? 'CLB' : 'CRZ', 190, 18, C.green, 17);
  const xs = [96, 256];
  f.engines.forEach((e, i) => {
    const x = xs[i];
    for (const [y, v, l] of [
      [88, e.n1, (e.n1 * 100).toFixed(1)],
      [196, e.egt / 900, Math.round(e.egt)],
    ]) {
      const a = Math.PI * 1.17 * clamp(v, 0, 1.1);
      g.fillStyle = '#3b444c';
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y, 50, 0, a);
      g.fill();
      g.strokeStyle = C.white;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(x, y, 50, 0, Math.PI * 1.17);
      g.stroke();
      line(g, x, y, x + Math.cos(a) * 50, y + Math.sin(a) * 50);
      g.strokeRect(x + 2, y - 38, 74, 28);
      text(g, l, x + 72, y - 23, C.white, 20, 'right', 700);
    }
    text(g, (e.n2 * 100).toFixed(1), x, 276, C.white, 19);
    text(g, (e.flow * 3.6).toFixed(2), x, 304, C.white, 19);
    if (f.rev > 0.1) text(g, 'REV', x + 30, 42, f.rev > 0.9 ? C.green : C.amber, 16);
  });
  for (const [t, y] of [
    ['N1', 120],
    ['EGT', 226],
    ['N2', 276],
    ['FF', 304],
  ])
    text(g, t, 176, y, C.cyan, 14);
  const tot = f.fuel / 1000,
    w = Math.min(f.fuel, T.fuelMax * 0.6) / 2000;
  text(g, 'FUEL QTY  KG X1000', 180, 340, C.cyan, 14);
  text(g, w.toFixed(2), 80, 366, C.white, 20);
  text(g, Math.max(0, tot - 2 * w).toFixed(2), 180, 366, C.white, 20);
  text(g, w.toFixed(2), 280, 366, C.white, 20);
  text(g, 'TOTAL', 130, 396, C.cyan, 14);
  text(g, tot.toFixed(2), 210, 396, C.white, 20);
  g.strokeStyle = C.grey;
  g.lineWidth = 2;
  line(g, 344, 8, 344, 504);
  let y = 26;
  for (const [l, t] of sys.alerts) {
    text(g, t.slice(0, 16), 352, y, l === 3 ? C.red : C.amber, 15, 'left', 700);
    y += 22;
  }
  for (const t of sys.memos()) {
    text(g, t.slice(0, 16), 352, y, C.white, 14, 'left');
    y += 20;
  }
  const G = f.gear,
    last = T.flapName.length - 1;
  if (G > 0.02 || !f.onGround) {
    const c = G > 0.95 ? C.green : C.amber;
    for (const [x, yy] of [
      [400, 330],
      [456, 330],
      [428, 300],
    ])
      if (G > 0.02) {
        g.strokeStyle = c;
        g.lineWidth = 2;
        g.strokeRect(x - 24, yy - 13, 48, 26);
        text(g, G > 0.95 ? 'DOWN' : '////', x, yy, c, 13);
      }
    text(g, 'GEAR', 428, 358, C.cyan, 13);
  }
  g.strokeStyle = C.white;
  g.strokeRect(400, 380, 22, 90);
  g.fillStyle = C.white;
  g.fillRect(400, 380, 22, (90 * f.flap) / last);
  g.strokeStyle = Math.abs(f.flap - f.controls.flaps) > 0.05 ? C.magenta : C.green;
  g.lineWidth = 3;
  line(g, 394, 380 + (90 * f.controls.flaps) / last, 428, 380 + (90 * f.controls.flaps) / last);
  text(g, T.flapName[f.controls.flaps], 446, 380 + (90 * f.controls.flaps) / last, g.strokeStyle, 18);
  text(g, 'FLAPS', 412, 488, C.cyan, 13);
  text(g, 'HYD', 40, 440, C.cyan, 14, 'left');
  text(g, f.powered ? 'A 3000   B 3000' : 'A 0   B 0', 90, 440, C.white, 16, 'left');
  text(g, 'OIL P', 40, 466, C.cyan, 14, 'left');
  f.engines.forEach((e, i: number) => text(g, Math.round(e.n2 * 55), 130 + i * 70, 466, C.white, 16));
  text(g, 'VIB', 40, 492, C.cyan, 14, 'left');
  f.engines.forEach((e, i: number) => text(g, (e.n1 * 0.6).toFixed(1), 130 + i * 70, 492, C.white, 16));
}
/** Flight management display unit. */
export const MCDU = ['F-PLN', 'INIT', 'PERF', 'PROG', 'FUEL', 'RAD', 'DATA'];
