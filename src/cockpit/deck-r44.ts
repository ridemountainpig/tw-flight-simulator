// Robinson R44 cockpit: one instrument cluster on a slim console, the T-shaped cyclic in the middle and a bubble of glass all
// round. The pilot sits on the right. Positions in metres from the pilot's eye; the panels are laid out in millimetres.
import { THREE, V, KT, FT, DEG, clamp, mix, Shape } from '../core/core';
import { round, pipe, glazing } from './cabin';
import { on, over, gauge, WHITE, GREEN, AMBER, RED } from './deck';
import { needle, ticks, word, attitude, altimeter } from './deck-c172';
import { SMEAR } from '../aircraft/hawk';
import { bladeOf, smearOf } from '../aircraft/rotorkit';
import { BODY, HUB, bubble, frames, hub, shell, windows } from '../aircraft/r44';
import type { Cockpit } from './cockpit';
import type { Panel } from './panel';

const BLACK = '#17191b',
  FACE = '#1d2022',
  FLOOR = -0.945;
type G2 = CanvasRenderingContext2D;
const ring = (g: G2, a: number, b: number, r: number, w: number, c: string) => {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.beginPath();
  g.arc(128, 128, r, a - 1.5708, b - 1.5708);
  g.stroke();
};
/** Airspeed: 0 to 130 knots, red line at the limit. */
function airspeed(g: G2, m) {
  const A = (v: number) => 0.25 + (clamp(v, 0, 140) / 140) * 5.75;
  ring(g, A(20), A(110), 110, 9, '#39c45c');
  ring(g, A(110), A(130), 110, 9, '#f2c230');
  ring(g, A(129.3), A(131), 106, 26, '#e23a2c');
  ticks(
    g,
    28,
    (i) => A(i * 5),
    (i: number) => i % 2 === 0,
  );
  for (let v = 20; v <= 120; v += 20) word(g, v, 128 + Math.sin(A(v)) * 78, 128 - Math.cos(A(v)) * 78, 23);
  word(g, 'AIRSPEED', 128, 94, 13);
  word(g, 'KNOTS', 128, 166, 14);
  needle(g, A(m.f.ias / KT), 104);
}
/** Engine and rotor speed on two scales facing each other; in flight the needles stand on one line. */
function tacho(g: G2, m) {
  const f = m.f,
    e = f.engines[0],
    eng = e.run ? (m.sys.clutch ? Math.max(f.nr, 0.55) : 0.58) : (e.start ?? 0) * 0.35,
    A = (q: number) => mix(0.9, -0.62, clamp((q - 50) / 65, 0, 1));
  for (const [side, v, t] of [
    [-1, eng, 'E'],
    [1, f.nr, 'R'],
  ] as any[]) {
    const cx = 128 + side * 104,
      P = (a: number, r: number) => [cx - side * Math.cos(a) * r, 128 + Math.sin(a) * r];
    for (let q = 50; q <= 110; q += 5) {
      const a = A(q),
        p = P(a, 82),
        n = P(a, q % 10 ? 74 : 68);
      g.strokeStyle = q === 90 || q === 110 ? '#e23a2c' : '#f4f5f1';
      g.lineWidth = q % 10 ? 2 : 4;
      g.beginPath();
      g.moveTo(p[0], p[1]);
      g.lineTo(n[0], n[1]);
      g.stroke();
      if (!(q % 10)) {
        const w = P(a, 97);
        word(g, String(q / 10), w[0], w[1], 15);
      }
    }
    g.strokeStyle = '#39c45c';
    g.lineWidth = 6;
    g.beginPath();
    for (let i = 0; i <= 6; i++) {
      const p = P(A(mix(90, 102, i / 6)), 79);
      i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]);
    }
    g.stroke();
    word(g, t, 128 + side * 34, 34, 24);
    const a = A(v * 102),
      p = P(a, 80),
      o = P(a, -6);
    g.strokeStyle = '#ffb53a';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(o[0], o[1]);
    g.lineTo(p[0], p[1]);
    g.stroke();
  }
  word(g, '% RPM', 128, 226, 16);
}
const climb = (g: G2, m) => {
  const A = (v: number) => -1.5708 + clamp(v / 2000, -1, 1) * 2.85;
  ticks(
    g,
    40,
    (i) => A(i * 100 - 2000),
    (i: number) => i % 5 === 0,
  );
  for (const v of [5, 10, 15, 20])
    for (const s of [1, -1]) word(g, v, 128 + Math.sin(A(s * v * 100)) * 82, 128 - Math.cos(A(s * v * 100)) * 82, 20);
  word(g, '0', 46, 128, 22);
  word(g, 'VERTICAL SPEED', 150, 108, 12);
  word(g, '100 FEET PER MINUTE', 152, 150, 9);
  needle(g, A((m.f.v[1] / FT) * 60), 102);
};
const heading = (g: G2, m) => {
  const h = m.f.heading;
  g.save();
  g.translate(128, 128);
  g.rotate(-h);
  for (let i = 0; i < 72; i++) {
    g.save();
    g.rotate(i * 5 * DEG);
    g.fillStyle = '#f4f5f1';
    g.fillRect(-1.2, -112, i % 2 ? 1.6 : 2.6, i % 2 ? 8 : 14);
    if (i % 6 === 0) {
      const t = { 0: 'N', 18: 'E', 36: 'S', 54: 'W' }[i] ?? i / 2;
      g.font = '700 25px Arial';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(t), 0, -82);
    }
    g.restore();
  }
  const b = m.ap.sel.hdg;
  g.rotate(b);
  g.fillStyle = '#ff9d2e';
  g.fillRect(-11, -118, 22, 8);
  g.restore();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(128, 6);
  g.lineTo(120, 22);
  g.lineTo(136, 22);
  g.fill();
  g.strokeStyle = '#ff9d2e';
  g.lineWidth = 5;
  g.lineJoin = 'round';
  g.beginPath();
  for (const [x, y] of [
    [0, -42],
    [0, 34],
    [-14, 44],
    [14, 44],
    [0, 34],
    [0, -8],
    [-40, 12],
    [0, -8],
    [40, 12],
  ])
    x === 0 && y === -42 ? g.moveTo(128 + x, 128 + y) : g.lineTo(128 + x, 128 + y);
  g.stroke();
};
const slip = (g: G2, m) => {
  const f = m.f,
    r = clamp((f.w?.[1] ?? 0) * -6, -1, 1);
  word(g, 'L', 58, 158, 24);
  word(g, 'R', 198, 158, 24);
  word(g, '2 MIN TURN', 128, 60, 13);
  g.fillStyle = '#f4f5f1';
  for (const s of [1, -1]) {
    g.save();
    g.translate(128, 128);
    g.rotate(s * 0.42);
    g.fillRect(s > 0 ? 78 : -100, -4, 22, 8);
    g.restore();
    g.fillRect(s > 0 ? 206 : 28, 124, 22, 8);
  }
  g.save();
  g.translate(128, 122);
  g.rotate(r * 0.42);
  g.beginPath();
  g.arc(0, 0, 10, 0, 7);
  g.fill();
  g.fillRect(-72, -4, 144, 8);
  g.fillRect(-3, -26, 6, 20);
  g.restore();
  g.strokeStyle = '#d8dad5';
  g.lineWidth = 19;
  g.beginPath();
  g.arc(128, 60, 130, 1.18, 1.96);
  g.stroke();
  const a = 1.5708 + clamp((f.ny ?? 0) * 3, -1, 1) * 0.3;
  g.fillStyle = '#0b0c0d';
  g.beginPath();
  g.arc(128 + Math.cos(a) * 130, 60 + Math.sin(a) * 130, 9, 0, 7);
  g.fill();
  g.fillRect(114, 180, 3, 20);
  g.fillRect(139, 180, 3, 20);
};
/** Manifold pressure, the measure of power on a piston engine. */
const manifold = (g: G2, m) => {
  const e = m.f.engines[0],
    v = e.run ? 12 + clamp(m.f.torque, 0, 1.2) * 13 : 29.9 - 0.3,
    A = (q: number) => -2.3 + clamp((q - 5) / 30, 0, 1) * 4.6;
  ring(g, A(15), A(23.5), 110, 9, '#39c45c');
  ring(g, A(23.5), A(26), 110, 9, '#f2c230');
  ring(g, A(25.8), A(26.3), 106, 26, '#e23a2c');
  ticks(
    g,
    30,
    (i) => A(5 + i),
    (i: number) => i % 5 === 0,
  );
  for (let q = 5; q <= 35; q += 5) word(g, q, 128 + Math.sin(A(q)) * 78, 128 - Math.cos(A(q)) * 78, 22);
  word(g, 'MANIFOLD', 128, 88, 13);
  word(g, 'PRESS', 128, 103, 13);
  word(g, 'IN HG', 128, 170, 13);
  needle(g, A(v), 100);
};
const pair = (a: [string, string, (m) => number], b: [string, string, (m) => number]) => (g: G2, m, w: number, h: number) => {
  g.save();
  g.scale(w / 256, h / 112);
  g.fillStyle = '#0a0c0d';
  g.fillRect(0, 0, 256, 112);
  [a, b].forEach(([t, u, f], i) => {
    const cx = 64 + i * 128,
      cy = 100,
      A = (q: number) => -1.05 + q * 2.1;
    g.strokeStyle = '#39c45c';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(cx, cy, 70, A(0.25) - 1.5708, A(0.85) - 1.5708);
    g.stroke();
    g.strokeStyle = '#e23a2c';
    for (const q of [0.1, 0.96]) {
      g.beginPath();
      g.arc(cx, cy, 70, A(q) - 1.5708, A(q + 0.03) - 1.5708);
      g.stroke();
    }
    g.strokeStyle = '#f4f5f1';
    g.lineWidth = 2;
    for (let k = 0; k <= 8; k++) {
      const q = A(k / 8);
      g.beginPath();
      g.moveTo(cx + Math.sin(q) * 66, cy - Math.cos(q) * 66);
      g.lineTo(cx + Math.sin(q) * 57, cy - Math.cos(q) * 57);
      g.stroke();
    }
    word(g, t, cx, 12, 14);
    word(g, u, cx, 84, 12);
    const q = A(clamp(f(m), 0, 1));
    g.strokeStyle = '#fbfcf8';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.sin(q) * 62, cy - Math.cos(q) * 62);
    g.stroke();
  });
  g.restore();
};

/** Domed warning lamp in the panel. */
function dome(pit: Cockpit, P: Panel, x: number, y: number, t: string, lit: () => boolean, c = '#ff8a1e') {
  const b = over(pit, P, x, y);
  b.look('#6c7275', 1).lathe(
    [
      [0, 0.0066],
      [0.0022, 0.0062],
      [0.0026, 0.005],
    ],
    16,
  );
  b.pop();
  P.key(x, y, '', () => (lit() ? ['●', c] : ['', '']), null, {
    w: 7,
    h: 7,
    round: false,
    face: lit ? '#4a2410' : '#2b1a10',
    tip: t.replace('\n', ' '),
  });
  P.text(x, y + 8.4, t.split('\n')[0], 2.2);
  if (t.includes('\n')) P.text(x, y + 10.9, t.split('\n')[1], 2.2);
}

/** Lays out the R44 cockpit. */
export function r44(pit: Cockpit) {
  const { body: B, sim, type } = pit,
    s = sim.sys,
    L = s.lights,
    ap = sim.ap,
    f = () => sim.f,
    flip = (o, k: string | number) => () => {
      o[k] = !o[k];
    },
    [, EY, EZ] = type.eye,
    none = () => ['', '', ''];
  pit.bg = FACE;
  pit.wide = 0.6;
  // ---------- cabin: skin with its openings, frames, glass, floor, bulkhead, seats
  B.push(0, -EY, -EZ);
  shell(
    B,
    -0.022,
    () => B.look('#3a3e40', 7),
    (n) => Math.max(4, Math.round(n * 0.7)),
  );
  frames(B, -0.026, '#101213', 4, 1.25);
  frames(B, -0.012, '#15181a', 4, 1.0);
  const panes = [],
    grid = new Shape();
  grid.look('#ffffff', 0);
  bubble(grid, -0.005, 12);
  windows(grid, -0.005, 4);
  const p = grid.p;
  for (let i = 0; i < p.length; i += 18) {
    const q = (k: number) => [p[i + k * 3], p[i + k * 3 + 1] - EY, p[i + k * 3 + 2] - EZ];
    panes.push([q(0), q(1), q(2), q(5)]);
  }
  const y0 = FLOOR + EY;
  for (let i = 0; i < 12; i++) {
    const z = (k: number) => mix(2.36, -0.5, k / 12),
      w = (k: number) => Math.max(0.1, BODY.wide(z(k), y0) - 0.02);
    B.look('#55595b', 8).quad([w(i), y0, z(i)], [-w(i), y0, z(i)], [-w(i + 1), y0, z(i + 1)], [w(i + 1), y0, z(i + 1)]);
  }
  B.look('#33373a', 7).box(1.24, 1.32, 0.03, 0, -0.6, -0.52);
  round(B.look('#4a4e50', 8), 1.02, 0.03, 0.9, 0, 0.715, 0.35, 0.012, 2);
  for (const [z, x] of [
    [0.7, 0.29],
    [0.7, -0.29],
    [-0.2, 0.29],
    [-0.2, -0.29],
  ]) {
    const front = z > 0;
    round(B.look('#2d3133', 7), 0.52, 0.22, 0.5, x, y0, z, 0.02, 2);
    round(B.look('#8d8a84', 8), 0.5, 0.11, 0.5, x, y0 + 0.215, z + 0.01, 0.04, 4);
    for (const q of [0.12, -0.12]) round(B.look('#7d7a74', 8), 0.004, 0.006, 0.46, x + q, y0 + 0.322, z + 0.01, 0.002, 1);
    B.push(x, y0 + 0.26, z - 0.23, 0, -0.14);
    round(B.look('#8d8a84', 8), 0.48, front ? 0.56 : 0.6, 0.09, 0, 0, 0, 0.04, 4);
    for (const q of [0.14, 0.3, 0.44]) round(B.look('#7d7a74', 8), 0.44, 0.006, 0.004, 0, q, 0.047, 0.002, 1);
    if (front) {
      round(B.look('#85827c', 8), 0.25, 0.17, 0.07, 0, 0.61, 0.0, 0.03, 4);
      for (const q of [0.06, -0.06]) B.look('#8f979b', 1).tube([q, 0.54, 0], [q, 0.63, 0], 0.006, 0.006, 8);
    }
    B.pop();
    if (front) {
      B.look('#1a1c1e', 9).quad(
        [x - 0.2, y0 + 0.84, z - 0.27],
        [x - 0.155, y0 + 0.84, z - 0.27],
        [x + 0.19, y0 + 0.36, z - 0.1],
        [x + 0.145, y0 + 0.36, z - 0.1],
      );
      round(B.look('#a6adb0', 1), 0.05, 0.05, 0.018, x + 0.18, y0 + 0.335, z - 0.05, 0.008, 2);
    }
  }
  // door handles, vents, fire extinguisher and the map case
  for (const k of [1, -1]) {
    const w = BODY.wide(0.86, -0.12) - 0.045;
    round(B.look('#121415', 4), 0.02, 0.03, 0.15, k * w, -0.135, 0.86, 0.008, 2);
    pipe(
      B.look('#1a1d1f', 4),
      [
        [k * (w - 0.01), -0.22, 1.32],
        [k * (w - 0.05), -0.2, 1.24],
        [k * (w - 0.05), -0.2, 1.1],
        [k * (w - 0.01), -0.22, 1.02],
      ],
      0.009,
      { sides: 8, steps: 4 },
    );
    round(B.look('#23272a', 4), 0.01, 0.022, 0.02, k * w, 0.0, 1.36, 0.004, 1);
  }
  B.look('#b0241b', 0)
    .tube([0.4, y0 + 0.02, 1.32], [0.4, y0 + 0.24, 1.32], 0.045, 0.045, 18)
    .look('#15171a', 0)
    .tube([0.4, y0 + 0.24, 1.32], [0.4, y0 + 0.29, 1.32], 0.018, 0.014, 10);
  // rotor brake lever and the light on the ceiling
  B.look('#e9e4d2', 4).tube([0, 0.692, 0.55], [0, 0.684, 0.55], 0.026, 0.022, 16);
  B.pop();
  glazing(pit, panes);
  {
    const H = new Shape();
    H.look('#8f979b', 1)
      .tube([0, 0, 0], [0, -0.02, 0.1], 0.005, 0.005, 10)
      .look('#b3261c', 4)
      .tube([0, -0.02, 0.1], [0, -0.027, 0.15], 0.011, 0.01, 14);
    round(B.look('#26292b', 7), 0.05, 0.03, 0.08, -0.12, 0.265, 0.06, 0.008, 2);
    let v = 0;
    pit.lever(
      H,
      [-0.12, 0.235, 0.17],
      (m, c) => {
        v += clamp((c.park ? 1 : 0) - v, -0.06, 0.06);
        m.makeRotationX(-0.15 + v * 0.75).setPosition(-0.12, 0.262, 0.05);
      },
      { tip: '旋翼煞車', act: () => sim.do('park'), id: 'park', r: 0.05 },
    );
  }

  // ---------- instrument cluster: a black shell with nine dials and two rows of warning lamps
  const T = 14,
    PZ = 0.8,
    PY = -0.375,
    Q = pit.panel(468, 262, { x: 0, y: PY, z: PZ, t: T }, { bg: FACE, base: '#0c0d0e', ppm: 3.6, name: '儀表柱' }),
    E = () => f().engines[0];
  Q.bare = true;
  const hex = [
    [10, 48],
    [62, 10],
    [406, 10],
    [458, 48],
    [458, 116],
    [396, 252],
    [72, 252],
    [10, 116],
  ];
  Q.unit(hex as any, { cams: [], z: 0.0015 });
  {
    const pt = (x: number, y: number, z: number) => on(Q, x, y, z).toArray(),
      c = [234, 126],
      out = (x: number, y: number, k: number) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k];
    for (let i = 0; i < 8; i++) {
      const a = hex[i],
        b = hex[(i + 1) % 8],
        a1 = out(a[0], a[1], 1.035),
        b1 = out(b[0], b[1], 1.035),
        a2 = out(a[0], a[1], 0.86),
        b2 = out(b[0], b[1], 0.86);
      B.look('#0f1112', 4)
        .quad(pt(a[0], a[1], 0.001), pt(b[0], b[1], 0.001), pt(b1[0], b1[1], 0.022), pt(a1[0], a1[1], 0.022))
        .quad(pt(a1[0], a1[1], 0.022), pt(b1[0], b1[1], 0.022), pt(b2[0], b2[1], -0.13), pt(a2[0], a2[1], -0.13));
      pipe(B, [pt(a1[0], a1[1], 0.022), pt(b1[0], b1[1], 0.022)], 0.0035, { sides: 8, steps: 1 });
    }
    const back = hex.map(([x, y]) => {
      const q = out(x, y, 0.86);
      return pt(q[0], q[1], -0.13);
    });
    for (let i = 1; i < 7; i++) B.quad(back[0], back[i], back[i + 1], back[i + 1]);
  }
  const D = 0.074;
  (
    [
      [56, slip, 3],
      [145, altimeter, 6],
      [234, attitude, 1],
      [323, airspeed, 3],
      [412, tacho, 2],
    ] as any[]
  ).forEach(([x, d, r], i) => gauge(pit, Q, x, 88, T, D, d, { rate: r, ring: '#15181a' }));
  (
    [
      [104, climb, 3],
      [190, heading, 3],
      [
        278,
        (g: G2, m) => {
          word(g, 'CLOCK', 128, 74, 16);
          const t = m.minuteOfDay,
            q = (n: number) => String(Math.floor(n)).padStart(2, '0');
          g.fillStyle = '#1f2a1c';
          g.fillRect(38, 96, 180, 66);
          word(g, `${q((t / 60) % 24)}:${q(t % 60)}`, 128, 131, 48, '#b9e08c');
          word(g, 'LOCAL TIME', 128, 186, 14);
        },
        20,
      ],
      [364, manifold, 3],
    ] as any[]
  ).forEach(([x, d, r]) => gauge(pit, Q, x, 190, T, D, d, { rate: r, ring: '#15181a' }));
  for (const [x, y] of [
    [100.5, 50],
    [189.5, 50],
    [278.5, 50],
    [367.5, 50],
    [147, 150],
    [234, 150],
    [321, 150],
  ])
    Q.dot(x, y, 2.6, '#50565a').dot(x, y, 1.2, '#1a1d1f');
  Q.knob(112, 127, 4.2, '', {
    c: '#2a2e31',
    turn: (d) => sim.do('baro', -d),
    push: () => sim.do('std'),
    at: () => s.baro * 0.2,
    id: 'baro',
    tip: '氣壓撥定',
  }).knob(157, 229, 4.2, '', {
    c: '#2a2e31',
    turn: (d) => sim.do('selHdg', -d),
    push: () => sim.do('hdgMode'),
    at: () => ap.sel.hdg,
    tip: '航向設定',
  });
  (
    [
      ['CLUTCH', () => s.dc && s.clutch && E().run && f().nr < 0.6],
      ['MR TEMP', () => false],
      ['MR CHIP', () => false],
      ['CARBON\nMONOXIDE', () => false],
      ['STARTER\nON', () => s.starting[0]],
      ['TR CHIP', () => false],
      ['LOW\nFUEL', () => s.dc && f().fuel < 12],
      ['LOW\nRPM', () => s.dc && f().nr < 0.95],
    ] as any[]
  ).forEach(([t, l], i) => dome(pit, Q, 116 + i * 33.5 + (i > 3 ? 2 : 0), 23, t, l));
  (
    [
      ['FUEL\nFILTER', () => false],
      ['AUX FUEL\nPUMP', () => false],
      ['ALT', () => s.dc && !s.ac],
      ['BRAKE', () => s.dc && f().controls.park],
      ['OIL', () => s.dc && !E().run],
      ['GOV\nOFF', () => s.dc && !s.fly[0]],
    ] as any[]
  ).forEach(([t, l], i) => dome(pit, Q, 132 + i * 41, 237, t, l, i === 4 ? RED : '#ff8a1e'));

  // ---------- console face below the cluster: small gauges, switches, ignition, mixture, radios
  const CT = 40,
    C = pit.panel(214, 252, { x: 0, y: -0.585, z: 0.7, t: CT }, { bg: FACE, base: '#0c0d0e', ppm: 4, name: '中央操縱台' });
  C.unit([1, 1, 213, 251], { cams: [], z: 0.0015 });
  gauge(
    pit,
    C,
    36,
    34,
    CT,
    0.046,
    (g, m) => {
      word(g, 'HOURS', 128, 88, 22);
      g.fillStyle = '#050606';
      g.fillRect(38, 108, 180, 48);
      word(g, (862.4 + (m.sys.minutes ?? 0) / 60).toFixed(1).padStart(6, '0'), 128, 133, 40);
      word(g, 'QUARTZ', 128, 188, 18);
    },
    { rate: 40, ring: '#15181a' },
  );
  const strip = (y: number, d, r = 8) => {
    const c = on(C, 136, y, 0.004);
    round(over(pit, C, 136, y).look('#0c0e0f', 0), 0.122, 0.044, 0.006, 0, -0.022, 0.0005, 0.003, 1);
    B.pop();
    pit.screen(c.x, c.y, c.z, CT, 0.114, 0.0375, 320, d, { rate: r, flat: true });
  };
  const run = (m) => (m.f.engines[0].run ? 1 : 0);
  strip(26, pair(['OIL PRESS', 'PSI', (m) => run(m) * 0.62], ['AMPS', '±70', (m) => 0.5 + (m.sys.ac ? 0.08 : m.sys.dc ? -0.12 : 0)]));
  C.text(136, 52.5, 'R44 RAVEN II', 5.2, WHITE);
  strip(79, pair(['OIL TEMP', '°F', (m) => run(m) * 0.5 + 0.08], ['CYL HEAD', '°F', (m) => run(m) * (0.42 + m.f.torque * 0.16) + 0.05]));
  strip(
    119,
    pair(
      ['AUX FUEL', 'U.S. GAL', (m) => clamp((m.f.fuel - 60) / 67, 0, 1) * 0.92],
      ['MAIN FUEL', 'U.S. GAL', (m) => clamp(m.f.fuel / 80, 0, 1) * 0.92],
    ),
  );
  C.text(36, 72, 'FLIGHT TIME', 2.6)
    .lcd(
      36,
      82,
      40,
      13,
      () => {
        const t = Math.floor(s.minutes ?? 0);
        return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
      },
      { c: '#b9e08c', size: 10 },
    )
    .text(36, 104, 'KIAS LIMIT', 2.6)
    .lcd(36, 114, 40, 13, () => '130', { c: '#b9e08c', size: 10 });
  C.rule(6, 145, 208, 145).knob(22, 164, 6.5, 'PANEL LTS', {
    turn: (d) => {
      L.panel = clamp(L.panel + d * 0.05, 0, 1);
      L.flood = clamp(L.flood + d * 0.05, 0, 1);
    },
    at: () => L.panel * 4,
    id: 'flood',
    tip: '儀表燈亮度',
  });
  const rocker = (x: number, y: number, t: string, get, act, id, tip: string, c = '#0e1011') => {
    const b = over(pit, C, x, y);
    round(b.look('#07080a', 0), 0.0175, 0.0275, 0.003, 0, -0.01375, 0.001, 0.0012, 1);
    b.pop();
    const S = new Shape();
    round(S.look(c, 0), 0.0135, 0.0235, 0.008, 0, -0.01175, 0.003, 0.0014, 2);
    S.look('#f1f2ee', 0).box(0.0065, 0.0013, 0.0004, 0, 0.0075, 0.0072).box(0.0065, 0.0013, 0.0004, 0, -0.0085, 0.0072);
    const base = C.m.clone().multiply(new THREE.Matrix4().makeTranslation((x - C.w / 2) / 1000, (C.h / 2 - y) / 1000, 0.002)),
      q = new THREE.Matrix4();
    let v = get() ? 1 : -1;
    pit.lever(
      S,
      on(C, x, y, 0.008).toArray(),
      (m) => {
        v += clamp((get() ? 1 : -1) - v, -0.4, 0.4);
        m.copy(base).multiply(q.makeRotationX(-v * 0.24));
      },
      { tip, act, id, r: 0.014 },
    );
    C.text(x, y - 18.5, 'ON', 2.2)
      .text(x, y + 18, 'OFF', 2.2)
      .text(x, y + 22.4, t.split('\n')[0], 2.6);
    if (t.includes('\n')) C.text(x, y + 25.2, t.split('\n')[1], 2.6);
  };
  rocker(48, 168, 'NAV LTS', () => L.nav, flip(L, 'nav'), 'nav', '航行燈');
  rocker(
    70,
    168,
    'STROBE',
    () => L.beacon,
    () => (L.beacon = L.strobe = !L.beacon),
    'beacon',
    '頻閃燈',
  );
  rocker(122, 168, 'ALT', () => s.gen[0], flip(s.gen, 0), 'gen', '發電機 ALT');
  rocker(148, 168, 'MASTER\nBATTERY', () => s.bat, flip(s, 'bat'), 'bat', '主電瓶', '#a3221a');
  {
    const x = 96,
      S = new Shape();
    round(S.look('#b8261c', 4), 0.017, 0.046, 0.017, 0, -0.004, 0, 0.004, 2);
    const base = C.m.clone().multiply(new THREE.Matrix4().makeTranslation((x - C.w / 2) / 1000, (C.h / 2 - 178) / 1000, 0.006)),
      q = new THREE.Matrix4();
    let v = s.clutch ? 0 : 1;
    const b = over(pit, C, x, 170);
    round(b.look('#07080a', 0), 0.019, 0.04, 0.003, 0, -0.02, 0.001, 0.0012, 1);
    b.pop();
    pit.lever(
      S,
      on(C, x, 164, 0.018).toArray(),
      (m) => {
        v += clamp((s.clutch ? 0 : 1) - v, -0.08, 0.08);
        m.copy(base).multiply(q.makeRotationX(-v * 0.95));
      },
      {
        tip: '離合器：發動機點著以後再接上',
        act: () => {
          if (!s.clutch && !E().run) return sim.note('先啟動發動機，再接上離合器', false, 2600);
          s.clutch = !s.clutch;
          sim.note(s.clutch ? '離合器接上，旋翼會慢慢轉起來' : '離合器放開，旋翼不再由發動機帶動', false, 2600);
        },
        id: 'clutch',
        r: 0.022,
      },
    );
    C.text(x, 143 + 6.5, 'ENGAGE', 2.2).text(x, 194, 'CLUTCH', 3);
  }
  {
    const x = 186,
      y = 166,
      b = over(pit, C, x, y);
    b.look('#a9afb1', 1).lathe(
      [
        [0, 0.0135],
        [0.004, 0.0125],
        [0.005, 0.009],
      ],
      24,
    );
    b.pop();
    C.text(x, y - 18, 'IGNITION', 2.8);
    (['OFF', 'R', 'L', 'BOTH', 'START'] as string[]).forEach((t, i) => {
      const a = (-80 + i * 40) * DEG;
      C.text(x + Math.sin(a) * 19, y + 1 - Math.cos(a) * 14, t, 2.1);
    });
    const K = new Shape();
    round(K.look('#c7cccd', 1), 0.0035, 0.012, 0.018, 0, -0.006, 0.01, 0.001, 1);
    round(K.look('#22262a', 4), 0.006, 0.026, 0.018, 0, -0.013, 0.026, 0.004, 2);
    K.look('#2456a8', 4).tube([0.002, -0.012, 0.036], [0.004, -0.045, 0.034], 0.004, 0.007, 8);
    const base = C.m.clone().multiply(new THREE.Matrix4().makeTranslation((x - C.w / 2) / 1000, (C.h / 2 - y) / 1000, 0.004)),
      q = new THREE.Matrix4();
    let v = -80;
    pit.lever(
      K,
      on(C, x, y, 0.024).toArray(),
      (m) => {
        const to = s.starting[0] ? 80 : E().run ? 40 : -80;
        v += clamp(to - v, -12, 12);
        m.copy(base).multiply(q.makeRotationZ(-v * DEG));
      },
      { tip: '點火鑰匙', act: () => sim.do('starter', 0), id: 'start0', r: 0.024 },
    );
  }
  // mixture at the lower right, pitot heat and avionics at the lower left
  rocker(30, 220, 'PITOT\nHEAT', () => s.probe, flip(s, 'probe'), 'pitot', '空速管加溫');
  rocker(56, 220, 'AVIONICS', () => s.avionics, flip(s, 'avionics'), 'avionics', '航電總開關');
  rocker(82, 220, 'LNDG LT', () => L.landing, flip(L, 'landing'), 'landing', '落地燈');
  C.text(150, 208, 'MIXTURE', 3.2).text(150, 212.5, 'PUSH FULL RICH', 2.3).text(150, 243, 'PULL TO STOP ENGINE', 2.3);
  {
    const a = on(C, 150, 227, 0),
      n = V(0, 0, 1).transformDirection(C.m),
      K = new Shape();
    K.look('#b9bfc1', 1)
      .tube([0, 0, -0.03], [0, 0, 0.022], 0.0035, 0.0035, 12)
      .look('#c0281d', 4)
      .lathe(
        [
          [0.022, 0.006],
          [0.025, 0.0125],
          [0.034, 0.0135],
          [0.04, 0.011],
          [0.0415, 0.002],
        ],
        22,
      );
    const base = new THREE.Matrix4().extractRotation(C.m);
    let v = s.master[0] ? 0 : 1;
    pit.lever(
      K,
      a.clone().addScaledVector(n, 0.035).toArray(),
      function (m) {
        v += clamp((s.master[0] ? 0 : 1) - v, -0.08, 0.08);
        const q = a.clone().addScaledVector(n, v * 0.045);
        m.copy(base).setPosition(q);
        this.at.copy(q).addScaledVector(n, 0.035);
      },
      { tip: '混合比 MIXTURE', act: () => sim.do('master', 0), id: 'master0', r: 0.02 },
    );
  }

  // ---------- radios and autopilot on the lower face
  const RT = 24,
    R = pit.panel(214, 206, { x: 0, y: -0.77, z: 0.59, t: RT }, { bg: '#121415', base: '#0c0d0e', ppm: 3.6, name: '無線電與穩定系統' });
  R.unit([1, 1, 213, 76], { cams: [], z: 0.003 })
    .unit([1, 79, 213, 122], { cams: [], z: 0.003 })
    .unit([1, 125, 213, 205], { cams: [], z: 0.003 });
  const kn = { c: '#24282b' };
  R.text(107, 8, 'COMM / NAV / GPS', 3.2, '#c9ced0')
    .lcd(66, 27, 88, 20, () => (s.dc && s.avionics ? (sim.atc?.freq ?? '') : ''), { c: '#ffb02e', size: 15 })
    .lcd(154, 27, 74, 20, () => (s.dc && s.avionics ? (sim.atc?.standby ?? '') : ''), { c: '#c97d1a', size: 13 })
    .key(
      107,
      50,
      '',
      () => ['', '', '⇄', WHITE],
      () => sim.do('swapFreq'),
      { w: 16, h: 9, tip: '交換通訊頻率' },
    )
    .knob(188, 58, 8, '', { ...kn, turn: (d) => sim.do('tune', d), push: () => sim.do('swapFreq'), at: () => 0, tip: '調整備用頻率' })
    .knob(24, 58, 8, 'VOL', { ...kn, at: () => 0.6 })
    .key(
      58,
      58,
      '',
      () => ['', '', 'ATC', GREEN],
      () => sim.ui.panel?.('atc'),
      { w: 18, h: 10, tip: '塔台通話：打開塔台選單' },
    )
    .key(
      82,
      58,
      '',
      () => ['', '', 'MAP', WHITE],
      () => sim.key('bigmap'),
      { w: 18, h: 10, tip: '地圖：打開大地圖' },
    )
    .key(
      136,
      58,
      '',
      () => ['', '', 'FPL', WHITE],
      () => sim.ui.panel?.('fms'),
      { w: 18, h: 10, tip: '飛行計畫：打開飛行計畫' },
    );
  R.text(40, 87, 'TRANSPONDER', 2.8)
    .lcd(66, 102, 60, 16, () => (s.dc && s.avionics ? (sim.squawk ?? '1200') : ''), { c: '#ffb02e', size: 12 })
    .knob(150, 101, 7, '', { ...kn, at: () => 0.8, legends: null })
    .key(186, 101, 'IDENT', none, () => sim.do('ident'), { w: 14, h: 9 });
  const lit = (t: string, g) => () => ['', '', t, g() ? GREEN : '#8b9396'];
  R.text(107, 133, 'HELICOPTER AUTOPILOT  HeliSAS', 3.2);
  (
    [
      ['AP', () => ap.on, 'ap', 'ap', '自動駕駛'],
      ['SPD', () => ap.thr, 'athr', 'athr', '速度保持'],
      ['HDG', () => ap.on && ap.lat === 'HDG', 'hdgMode', undefined, '自動駕駛 HDG'],
      ['NAV', () => ap.on && ap.lat === 'NAV', 'navMode', 'lnav', '自動駕駛 NAV'],
      ['ALT', () => ap.on && ap.vert === 'ALT', 'level', undefined, '自動駕駛 ALT'],
      ['APR', () => ap.gs || ap.appr, 'appr', 'appr', '進場'],
    ] as any[]
  ).forEach(([t, g, k, id, tip], i) => R.key(22 + i * 34, 150, '', lit(t, g), () => sim.do(k), { w: 27, h: 13, id, tip }));
  R.key(
    40,
    184,
    '',
    lit('HOVER', () => sim.hovering),
    () => sim.do('hover'),
    { w: 44, h: 13, tip: '自動懸停', id: 'hover' },
  )
    .knob(100, 184, 8, 'SPD', { ...kn, turn: (d) => sim.do('selSpd', -d), at: () => ap.sel.spd * 0.2, tip: '速度設定' })
    .knob(144, 184, 8, 'ALT', {
      ...kn,
      turn: (d) => sim.do('selAlt', -d),
      push: () => sim.do('altMode'),
      at: () => ap.sel.alt * 0.01,
      tip: '高度設定',
    })
    .lcd(184, 184, 40, 13, () => (s.dc ? String(Math.round(ap.sel.alt / FT / 100) * 100) : ''), { c: GREEN, size: 10 });
  // the console itself
  for (const k of [1, -1]) {
    const x = k * 0.112,
      a = on(C, 0, 0, -0.002),
      b = on(C, 0, 252, -0.002),
      c = on(R, 0, 206, -0.002),
      W = [
        [x, -0.47, 0.86],
        [x, a.y, a.z],
        [x, b.y, b.z],
        [x, c.y, c.z],
        [x, FLOOR, c.z - 0.01],
        [x, FLOOR, 1.12],
        [x, -0.52, 1.0],
      ];
    B.look(BLACK, 7);
    for (let i = 1; i < W.length - 1; i++) {
      const q = [W[0], W[i], W[i + 1], W[i + 1]] as any;
      k > 0 ? B.quad(q[0], q[1], q[2], q[3]) : B.quad(q[3], q[1], q[0], q[0]);
    }
    for (let i = 1; i < 5; i++) {
      const u = W[i],
        v = W[i + 1];
      for (let j = 1; j < 6; j++) {
        const t = j / 6;
        B.look('#6f767a', 1).tube(
          [x, mix(u[1], v[1], t) - 0.004, mix(u[2], v[2], t) + 0.014],
          [x + k * 0.0015, mix(u[1], v[1], t) - 0.004, mix(u[2], v[2], t) + 0.014],
          0.0028,
          0.002,
          8,
        );
      }
    }
  }
  B.look(BLACK, 7).box(0.224, 0.3, 0.03, 0, FLOOR, 1.1);

  // ---------- compass on the centre strip, placard
  pit.compass(0, 0.15, 1.0);
  pipe(
    B.look('#15181a', 4),
    [
      [0, 0.17, 1.0],
      [0, 0.2, 1.02],
    ],
    0.006,
  );
  // ---------- T-bar cyclic: post between the seats, a bar that rocks, a grip for each pilot
  {
    const post = new Shape(),
      bar = new Shape(),
      z = 0.2,
      top = -0.455;
    post.look('#1a1d1f', 0).tube([0, 0, 0], [0, 0.4, 0.055], 0.021, 0.019, 18);
    round(post, 0.052, 0.05, 0.06, 0, 0.385, 0.05, 0.01, 2);
    round(B.look('#1d2022', 8), 0.12, 0.1, 0.14, 0, FLOOR + 0.05, z + 0.0, 0.03, 3);
    const base = FLOOR + 0.09,
      tilt = (m: THREE.Matrix4, c) => m.makeRotationFromEuler(new THREE.Euler(-c.pitch * 0.16, 0, c.roll * 0.12)).setPosition(0, base, z);
    pit.lever(post, [0, -0.7, z], tilt, { r: 0.01 });
    pipe(
      bar.look('#1a1d1f', 0),
      [
        [0.33, 0.025, 0],
        [0.1, 0.015, 0],
        [0, 0, 0],
        [-0.1, -0.015, 0],
        [-0.27, -0.045, -0.005],
      ],
      0.0145,
      { sides: 12, steps: 4 },
    );
    for (const k of [1, -1]) {
      const x = k > 0 ? 0.33 : -0.27,
        y = k > 0 ? 0.02 : -0.05;
      pipe(
        bar.look('#141618', 4),
        [
          [x, y + 0.01, 0],
          [x - k * 0.0, y - 0.03, -0.006],
          [x, y - 0.075, -0.012],
          [x, y - 0.125, -0.012],
        ],
        0.0165,
        { sides: 14, steps: 4 },
      );
      round(bar.look('#1f2325', 4), 0.034, 0.03, 0.036, x, y - 0.004, -0.004, 0.008, 2);
      bar
        .look('#b3261c', 0)
        .tube([x, y + 0.012, -0.022], [x, y + 0.012, -0.027], 0.006, 0.0055, 12)
        .look('#cfd4d6', 0)
        .tube([x + 0.01, y - 0.002, -0.022], [x + 0.01, y - 0.002, -0.027], 0.004, 0.004, 10);
    }
    const M = new THREE.Matrix4(),
      N = new THREE.Matrix4();
    pit.lever(
      bar,
      [-0.27, top - 0.07, z + 0.06],
      (m, c) => {
        tilt(M, c);
        m.copy(M).multiply(N.makeTranslation(0, 0.415, 0.055));
      },
      { tip: '操縱盤：T 型迴旋桿，往哪邊推，旋翼就往哪邊拉。用 WASD 或搖桿操作；紅鈕切斷自動駕駛', act: () => sim.do('apOff'), r: 0.055 },
    );
  }
  // ---------- collective with the twist grip and the governor switch, fuel valve
  for (const k of [1, -1]) {
    const x = k > 0 ? 0.555 : -0.022,
      mine = k < 0,
      J = new Shape();
    J.look('#6f767a', 1)
      .tube([0, 0, 0], [0, 0, 0.3], 0.012, 0.012, 12)
      .look('#131517', 4)
      .tube([0, 0, 0.26], [0, 0, 0.4], 0.0195, 0.0195, 18);
    for (let i = 0; i < 9; i++) J.look('#0b0c0d', 4).tube([0, 0, 0.272 + i * 0.013], [0, 0, 0.276 + i * 0.013], 0.0205, 0.0205, 18);
    round(J.look('#1c1f21', 4), 0.036, 0.036, 0.03, 0, -0.018, 0.418, 0.008, 2);
    if (k > 0) continue;
    let v = 0;
    const at = (a: number, d: number) => [x, FLOOR + 0.24 + Math.sin(a) * d, -0.2 + Math.cos(a) * d];
    round(B.look('#202426', 7), 0.05, 0.22, 0.09, x, FLOOR, -0.2, 0.01, 2);
    const swing = (m: THREE.Matrix4, a: number) => m.makeRotationX(-a).setPosition(x, FLOOR + 0.24, -0.2);
    pit.lever(
      J,
      [x, -0.6, 0.15],
      function (m, c) {
        v += clamp((c.throttle ?? 0) - v, -0.04, 0.04);
        const a = 0.13 + v * 0.42;
        swing(m, a);
        const q = at(a, 0.32);
        this.at.set(q[0], q[1], q[2]);
      },
      mine
        ? {
            tip: '集體桿：上下拖曳，或用 Shift／F。放在中間會保持高度，提起爬升，放下下降',
            drag: (d) => sim.do('thrust', d),
            id: 'throttle',
            r: 0.06,
          }
        : { r: 0.01 },
    );
    const S = new Shape();
    S.look('#cfd4d6', 0).tube([0, 0, 0.436], [0, 0.0, 0.452], 0.0035, 0.0045, 10);
    let g = 0;
    pit.lever(
      S,
      [x, -0.6, 0.25],
      function (m, c) {
        g += clamp((s.fly[0] ? 1 : -1) - g, -0.3, 0.3);
        const a = 0.13 + v * 0.42;
        swing(m, a);
        m.multiply(new THREE.Matrix4().makeTranslation(0, g * 0.004, 0));
        const q = at(a, 0.455);
        this.at.set(q[0], q[1], q[2]);
        void c;
      },
      {
        tip: '調速器 GOVERNOR',
        id: 'gov',
        r: 0.03,
        act: () => {
          if (!E().run) return sim.note('發動機還沒啟動', false, 1800);
          s.fly[0] = !s.fly[0];
          sim.note(s.fly[0] ? '油門打開，調速器把旋翼維持在 102%' : '調速器關閉，旋翼降到慢車轉速', false, 2600);
        },
      },
    );
  }
  {
    const K = new Shape(),
      at = [0.0, -0.4, -0.265];
    round(B.look('#33373a', 7), 0.09, 0.05, 0.02, at[0], at[1] - 0.025, at[2] - 0.012, 0.004, 1);
    K.look('#b3261c', 4).tube([0, 0, 0], [0, 0, 0.02], 0.008, 0.008, 14);
    round(K, 0.05, 0.014, 0.012, 0.012, -0.007, 0.018, 0.004, 2);
    let v = 0;
    pit.lever(
      K,
      [at[0], at[1], at[2] + 0.02],
      (m) => {
        v += clamp((s.pumps[0] ? 1 : 0) - v, -0.1, 0.1);
        m.makeRotationZ((1 - v) * 1.57).setPosition(at[0], at[1], at[2]);
      },
      { tip: '燃油閥 FUEL VALVE', act: () => s.pumps.fill(!s.pumps[0]), id: 'pumps', r: 0.035 },
    );
  }
  for (const k of [1, -1])
    for (const q of [1, -1]) {
      const S = new Shape();
      round(S.look('#2a2e30', 0), 0.075, 0.095, 0.012, 0, -0.045, 0, 0.01, 2);
      for (let i = 0; i < 4; i++) S.look('#7b8286', 1).box(0.06, 0.003, 0.003, 0, -0.03 + i * 0.02, -0.008);
      S.look('#6c7275', 1).tube([0, -0.03, 0.006], [0, -0.17, 0.1], 0.008, 0.008, 8);
      const x = k * 0.29 + q * 0.085;
      pit.lever(S, [x, -0.8, 1.0], (m, c) => m.makeRotationX(0.45).setPosition(x, FLOOR + 0.16, 1.02 + q * (c.yaw ?? 0) * 0.05));
    }

  // ---------- the rotor overhead: two blades, or their blur
  const up = [0, HUB[1] - EY, HUB[2] - EZ],
    M0 = new THREE.Matrix4(),
    M1 = new THREE.Matrix4(),
    rotor = (shape: Shape, opts, show, put) => {
      const part = new THREE.Matrix4(),
        mesh = pit.mesh(shape, undefined, part, opts);
      mesh.renderOrder = 4;
      mesh.userData.clear = true;
      pit.levers.push({
        part,
        mesh,
        at: V(0, 9, 0),
        r: 0,
        drive: (m) => {
          const q = sim.f,
            yes = show(q);
          mesh.visible = yes;
          if (yes) put(m, q);
        },
      });
    };
  const disc = (m, q) =>
      m
        .makeTranslation(up[0], up[1], up[2])
        .multiply(M0.makeRotationX(type.mast * DEG))
        .multiply(M1.makeRotationFromEuler(new THREE.Euler(-(q.controls.pitch ?? 0) * 0.055, 0, (q.controls.roll ?? 0) * -0.045))),
    cone = (q) => (q.coning ?? 0) * clamp(q.nr ** 2, 0, 1) - 0.03 * (1 - clamp(q.nr * 1.6, 0, 1));
  rotor(
    smearOf(2, 0.42, 5.03, 0.5, true, { tone: '#33373a', kind: 0 }),
    SMEAR(0.1),
    (q) => q.nr > 0.34,
    (m, q) =>
      disc(m, q)
        .multiply(M0.makeRotationY(q.azimuth))
        .multiply(M1.makeScale(1, Math.max(0.02, cone(q) * 5.03), 1)),
  );
  for (let i = 0; i < 2; i++)
    rotor(
      bladeOf({ r0: 0.18, r1: 4.93, c: 0.262, twist: 6, root: 0.62, tone: '#3a3e41', tip: [4.8, '#c9a227'] }, (n) => Math.max(3, n >> 1)),
      {},
      (q) => q.nr <= 0.34,
      (m, q) =>
        disc(m, q)
          .multiply(M0.makeRotationY((q.azimuth ?? 0) + i * Math.PI))
          .multiply(M1.makeTranslation(0.1, 0, 0))
          .multiply(M0.makeRotationZ(cone(q))),
    );
  void hub;
  void AMBER;
}
