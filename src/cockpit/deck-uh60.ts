// UH-60M cockpit: two seats under a wide roof, four displays, a narrow console between the seats, the engine levers and
// fire handles overhead, and a collective, a cyclic and pedals on each side. The captain sits on the right.
import { THREE, V, DEG, KT, clamp, mix, Shape } from '../core/core';
import * as P from './hawk-pages';
import { round, pipe, glazing } from './cabin';
import { on, over } from './deck';
import { sheet } from '../aircraft/airframe';
import { nose, wide, roof, patch, canopy, line, rib, smear, blade, SMEAR } from '../aircraft/hawk';
import type { Cockpit } from './cockpit';

const BG = '#3b4246',
  BLACK = '#2f3538',
  W = '#f0f2ee',
  GREEN = '#45ee7b',
  AMBER = '#ffab24',
  RED = '#ff4034',
  SEAT = 0.46,
  FLOOR = -1.17;
/** Lays out the Black Hawk cockpit. */
export function uh60(pit: Cockpit) {
  const { body: B, sim, type } = pit,
    s = sim.sys,
    LT = s.lights,
    ap = sim.ap,
    F = () => sim.f,
    flip = (o, k: string | number) => () => {
      o[k] = !o[k];
    },
    blank = () => ['', '', ''],
    EY = type.eye[1],
    EZ = type.eye[2];
  pit.bg = BG;
  pit.wide = 1;
  nose(B, type.eye, (sim.opt?.livery ?? 0) === 2 ? '#3a4030' : '#dfe2e2');

  // ---------- the shell from inside: walls with their windows, roof, posts, floor, and the cabin behind
  const dark = '#41494d',
    mid = '#4d565a',
    trim = '#15181a',
    y0 = FLOOR + EY,
    sill = () => 0.0,
    top = (z) => Math.min(0.66, roof(z, 0.6));
  B.push(0, -EY, -EZ);
  const front = [
      [3.02, 2.3, sill, line(3.02, 0.16, 2.3, 0.61)],
      [2.18, 1.72, sill, () => 0.61],
      [1.42, 1.08, () => -0.06, () => 0.56],
      [1.02, 0.68, () => -0.06, () => 0.56],
      [0.3, -0.36, () => -0.02, () => 0.58],
      [-0.56, -1.22, () => -0.02, () => 0.58],
    ],
    panes = [];
  for (const k of [1, -1]) {
    const wall = (z0, z1, lo, hi, c: string, n = 6, m = 6) => {
        if (z0 - z1 < 0.004) return;
        z0 += 0.006;
        z1 -= 0.006;
        B.look(c, 24);
        k > 0 ? patch(B, k, z1, z0, lo, hi, -0.025, n, m) : patch(B, k, z0, z1, lo, hi, -0.025, n, m);
      },
      low = () => y0 - 0.05;
    let z = 3.5;
    for (const [a, b, lo, hi] of front) {
      wall(z, a, low, z > 3.4 ? () => 0.0 : top, z > 1.5 ? dark : mid);
      wall(a, b, low, lo, (a as any) > 1.5 ? dark : mid, 8, 8);
      if ((a as any) < 3) wall(a, b, hi, top, (a as any) > 1.5 ? dark : mid, 8, 3);
      z = b as any;
      const e = (q, y) => [k * (wide(q, y) - 0.022), y, q],
        ring = [
          e(a, (lo as any)(a)),
          e(a, mix((lo as any)(a), (hi as any)(a), 0.5)),
          e(a, (hi as any)(a)),
          e(((a as any) + (b as any)) / 2, (hi as any)(((a as any) + (b as any)) / 2)),
          e(b, (hi as any)(b)),
          e(b, mix((lo as any)(b), (hi as any)(b), 0.5)),
          e(b, (lo as any)(b)),
          e(((a as any) + (b as any)) / 2, (lo as any)(((a as any) + (b as any)) / 2)),
          e(a, (lo as any)(a)),
        ];
      for (let i = 0; i < 8; i++) pipe(B.look(trim, 4), [ring[i], ring[i + 1]], 0.014, { sides: 8, steps: 1 });
      const q = (u: number, v: number) => {
        const Z = mix(a as any, b as any, u),
          y = mix((lo as any)(Z), (hi as any)(Z), v);
        return [k * (wide(Z, y) - 0.012), y - EY, Z - EZ];
      };
      if ((a as any) > 1.5)
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 3; j++)
            panes.push([q(i / 3, j / 3), q((i + 1) / 3, j / 3), q((i + 1) / 3, (j + 1) / 3), q(i / 3, (j + 1) / 3)]);
    }
    wall(z, -1.7, low, top, mid);
    // under the panel: the chin window and the skin round it
    const lo = line(4.13, -0.83, 3.35, -1.05),
      hi = line(4.13, -0.58, 3.35, -0.5);
    wall(
      4.3,
      4.13,
      () => -1.02,
      () => -0.26,
      dark,
    );
    wall(3.5, 3.35, low, () => -0.02, dark);
    wall(4.13, 3.35, (q) => lo(q) - 0.14, lo, dark);
    wall(4.13, 3.35, hi, () => -0.14, dark, 8, 5);
    const e = (q: number, y) => [k * (wide(q, y) - 0.02), y, q];
    for (const [a, b] of [
      [e(4.13, lo(4.13)), e(4.13, hi(4.13))],
      [e(4.13, hi(4.13)), e(3.74, hi(3.74))],
      [e(3.74, hi(3.74)), e(3.35, hi(3.35))],
      [e(3.35, hi(3.35)), e(3.35, lo(3.35))],
      [e(3.35, lo(3.35)), e(3.74, lo(3.74))],
      [e(3.74, lo(3.74)), e(4.13, lo(4.13))],
    ])
      pipe(B.look(trim, 4), [a, b], 0.012, { sides: 7, steps: 1 });
    // edge of the roof above the walls, windscreen post, door frame with its handles
    B.look(dark, 7);
    {
      const X = (q) => 0.86 * (1 + 0.17 * (3.5 - q) * 0.97),
        Y = (q) => (q > 3.03 ? -0.03 : Math.max(line(3.02, 0.17, 2.3, 0.62)(q), -0.03));
      rib(B, k, k > 0 ? 3.56 : 2.28, k > 0 ? 2.28 : 3.56, X, Y, -0.022, 14, 26);
    }
    sheet(B, 5, 26, (u, v) => {
      const Z = mix(2.64, -1.7, v),
        R = Math.min(wide(Z, 0.55), 1.12),
        x = mix(0.92, R, u);
      return [
        k * (Z > 2.64 ? mix(0.9, wide(Z, roof(Z, 0.9) - 0.03), u) : x),
        Z > 2.64 ? roof(Z, mix(0.9, 1.02, u)) - 0.02 : mix(Math.min(0.73, roof(Z, 0.92) - 0.02), 0.62, u * u),
        Z,
      ];
    });
    pipe(
      B.look('#111415', 4),
      [3.5, 3.25, 3.0, 2.8, 2.64].map((q) => {
        const x = 0.865 * (1 + 0.165 * (3.5 - q));
        return [k * x, roof(q, x) - 0.02, q];
      }),
      0.016,
      { sides: 10, steps: 5 },
    );
    pipe(
      B.look('#111415', 4),
      [
        [k * (wide(2.24, 0.0) - 0.03), -0.05, 2.24],
        [k * (wide(2.24, 0.35) - 0.03), 0.32, 2.24],
        [k * (wide(2.24, 0.62) - 0.03), 0.64, 2.24],
      ],
      0.034,
      { sides: 10, steps: 5 },
    );
    round(B.look('#6b7175', 1), 0.012, 0.022, 0.13, k * (wide(2.4, -0.18) - 0.04), -0.18, 2.42, 0.005, 1);
    round(B.look('#a8261c', 0), 0.012, 0.03, 0.07, k * (wide(2.7, -0.1) - 0.035), -0.1, 2.78, 0.004, 1);
    pipe(
      B.look('#22272a', 4),
      [
        [k * 0.9, 0.6, 2.62],
        [k * 0.86, 0.56, 2.52],
        [k * 0.86, 0.56, 2.36],
        [k * 0.9, 0.62, 2.26],
      ],
      0.011,
      { sides: 8, steps: 4 },
    );
    // map case and door armour
    round(B.look('#3a4144', 7), 0.05, 0.3, 0.42, k * (wide(2.5, -0.5) - 0.05), -0.8, 2.62, 0.012, 1);
  }
  // Bars between the three windscreens, the roof and the front frame
  for (const [a, b] of [
    [0.155, 0.22],
    [-0.22, -0.155],
  ]) {
    B.look(trim, 7);
    canopy(B, b, a, 3.52, 2.62, -0.02, 2, 14);
    pipe(
      B.look(trim, 4),
      [
        [(a + b) / 2, roof(3.5, a) - 0.025, 3.5],
        [(a + b) / 2, roof(3.05, a) - 0.028, 3.05],
        [(a + b) / 2, roof(2.64, a) - 0.028, 2.64],
      ],
      0.024,
      { sides: 9, steps: 5 },
    );
  }
  B.look('#7b8480', 23);
  sheet(B, 16, 26, (u, v) => {
    const x = mix(-0.93, 0.93, u),
      Z = mix(2.66, -1.7, v);
    return [x, Math.min(0.73, roof(Z, x) - 0.02), Z];
  });
  sheet(B, 18, 3, (u, v) => {
    const x = mix(0.95, -0.95, u),
      Z = mix(3.6, 3.46, v);
    return [x, roof(Z, x) - 0.012, Z];
  });
  for (const z of [2.66, 1.6, 0.5, -0.45])
    pipe(
      B.look('#33383b', 7),
      Array.from({ length: 9 }, (_, i) => {
        const x = mix(-0.95, 0.95, i / 8);
        return [x, Math.min(0.73, roof(z, x) - 0.02) - 0.015, z];
      }),
      0.028,
      { sides: 8, steps: 2 },
    );
  // Floor, front bulkhead between the chin windows, cabin floor, rear wall and the folding seats
  B.look('#5b6266', 4).box(2.42, 0.03, 5.1, 0, y0 - 0.03, 0.85);
  B.look('#1b1e20', 7).box(0.9, 0.55, 0.03, 0, y0, 3.95);
  B.look(mid, 7).box(2.3, 1.7, 0.03, 0, y0, -1.72);
  B.look('#2f3436', 7).box(1.0, 1.25, 0.02, 0, y0 + 0.05, -1.69);
  for (const x of [-0.75, -0.25, 0.25, 0.75])
    for (const [z, r] of [
      [-1.25, 0],
      [0.75, 0],
    ]) {
      round(B.look('#5a5f4a', 8), 0.42, 0.03, 0.38, x, y0 + 0.42, z, 0.01, 1);
      round(B, 0.42, 0.62, 0.03, x, y0 + 0.46, z - 0.21, 0.01, 1);
      B.look('#8d9498', 1);
      for (const q of [0.2, -0.2])
        B.tube([x + q, y0, z + 0.18], [x + q, y0 + 0.43, z + 0.18], 0.012, 0.012, 7).tube(
          [x + q, y0, z - 0.2],
          [x + q, y0 + 1.1, z - 0.21],
          0.012,
          0.012,
          7,
        );
      for (const q of [0.1, -0.1])
        B.look('#b03a22', 0).quad(
          [x + q - 0.02, y0 + 0.46, z - 0.19],
          [x + q + 0.02, y0 + 0.46, z - 0.19],
          [x + q + 0.02, y0 + 1.05, z - 0.192],
          [x + q - 0.02, y0 + 1.05, z - 0.192],
        );
      void r;
    }
  round(B.look('#a82a20', 0), 0.13, 0.36, 0.13, 0.95, y0 + 0.5, 1.55, 0.05, 3);
  round(B.look('#d9dcd8', 0), 0.26, 0.2, 0.1, -0.98, y0 + 0.75, 1.5, 0.01, 1);
  B.look('#c23023', 0)
    .box(0.09, 0.03, 0.004, -0.98, y0 + 0.84, 1.552)
    .box(0.03, 0.09, 0.004, -0.98, y0 + 0.81, 1.552);
  B.pop();
  for (const [a, b] of [
    [0.22, 0.9],
    [-0.9, -0.22],
    [-0.155, 0.155],
  ])
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 5; j++) {
        const q = (u: number, v: number) => {
          const Z = mix(3.49, 2.65, v),
            h = mix(b, a, u),
            x = h * (Math.abs(h) > 0.22 ? 1 + (0.17 * (3.5 - Z) * (Math.abs(h) - 0.22)) / 0.66 : 1);
          return [x, roof(Z, x) - 0.008 - EY, Z - EZ];
        };
        panes.push([q(i / 3, j / 5), q((i + 1) / 3, j / 5), q((i + 1) / 3, (j + 1) / 5), q(i / 3, (j + 1) / 5)]);
      }
  glazing(pit, panes);

  // ---------- seats: armoured buckets with four-point harness
  for (const k of [1, -1]) {
    const x = k * SEAT;
    B.look('#4a5256', 0);
    round(B, 0.46, 0.1, 0.46, x, -0.9, -0.02, 0.02, 1);
    round(B, 0.5, 0.82, 0.05, x, -0.9, -0.26, 0.02, 1);
    for (const q of [1, -1]) {
      round(B, 0.03, 0.3, 0.44, x + q * 0.245, -0.88, -0.04, 0.01, 1);
      round(B.look('#454c50', 0), 0.035, 0.42, 0.24, x + q * 0.262, -0.52, -0.2, 0.015, 1);
      B.look('#4c5255', 1).tube([x + q * 0.17, FLOOR, -0.28], [x + q * 0.17, -0.1, -0.31], 0.018, 0.018, 9);
      B.look('#4a5256', 0);
    }
    round(B.look('#4b5140', 8), 0.42, 0.07, 0.42, x, -0.8, -0.01, 0.03, 3);
    round(B, 0.41, 0.6, 0.07, x, -0.74, -0.21, 0.03, 3);
    round(B, 0.26, 0.17, 0.07, x, -0.13, -0.24, 0.03, 3);
    B.look('#6f7468', 9);
    for (const q of [0.09, -0.09])
      B.quad(
        [x + q - 0.022, -0.7, -0.17],
        [x + q + 0.022, -0.7, -0.17],
        [x + q * 0.8 + 0.022, -0.16, -0.172],
        [x + q * 0.8 - 0.022, -0.16, -0.172],
      );
    round(B.look('#8b9195', 1), 0.06, 0.06, 0.02, x, -0.72, -0.12, 0.012, 2);
  }

  // ---------- instrument panel, its hood, and the four displays
  const T0 = 10,
    PZ = 0.735;
  {
    const lipY = -0.19,
      n = 24,
      hood = (u: number, v: number) => {
        const x = mix(0.98, -0.98, u),
          a = Math.abs(x) / 0.98,
          Z = mix(0.635, 1.2, v);
        return [x, mix(lipY - 0.02 * a ** 3 - 0.1 * Math.max(0, a - 0.78) * 4, -0.335, v ** 1.6), Z];
      };
    B.look('#22272a', 4);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 4; j++)
        B.quad(hood(i / n, j / 4), hood((i + 1) / n, j / 4), hood((i + 1) / n, (j + 1) / 4), hood(i / n, (j + 1) / 4));
    pipe(
      B.look('#111314', 4),
      Array.from({ length: 21 }, (_, i) => {
        const p = hood(i / 20, 0);
        return [p[0], p[1] - 0.012, p[2]];
      }),
      0.021,
      { sides: 14, steps: 2 },
    );
    for (const k of [1, -1]) {
      const e = hood(0, 0);
      const P = [
        [k * e[0], e[1] - 0.012, e[2]],
        [k * (e[0] + 0.006), e[1] - 0.06, e[2] + 0.002],
        [k * (e[0] - 0.002), -0.45, e[2] + 0.012],
        [k * (e[0] - 0.05), -0.585, e[2] + 0.04],
        [k * (e[0] - 0.16), -0.625, e[2] + 0.07],
      ];
      pipe(B, P, 0.021, { sides: 14, steps: 6 });
      const q = new THREE.CatmullRomCurve3(P.map((p) => V(...(p as [number, number, number])))).getPoints(20);
      B.look('#1d2022', 4);
      for (let i = 0; i < 20; i++) {
        const a = q[i],
          b = q[i + 1],
          w = (p: THREE.Vector3) => [p.x - k * 0.03, p.y + 0.004, Math.max(p.z + 0.12, 0.86)];
        k > 0 ? B.quad(a.toArray(), b.toArray(), w(b), w(a)) : B.quad(b.toArray(), a.toArray(), w(a), w(b));
      }
    }
    B.look('#4d555a', 7).box(1.94, 0.52, 0.03, 0, -0.735, 0.8);
    for (const k of [1, -1]) {
      B.look('#4d555a', 7);
      const q = [
        [k * 0.97, -0.73, 0.79],
        [k * 0.8, -0.8, 0.74],
        [k * 0.8, -0.24, 0.7],
        [k * 0.97, -0.28, 0.79],
      ];
      k > 0 ? B.quad(...(q as [any, any, any, any, any])) : B.quad(...(q.reverse() as [any, any, any, any, any]));
    }
  }
  const Q0 = pit.panel(1600, 500, { x: 0, y: -0.475, z: PZ + 0.015, t: T0 }, { bg: '#3a4043', ppm: 1.9, name: '儀表板' });
  for (const x of [20, 1580]) for (const y of [30, 250, 470]) Q0.dot(x, y, 3);
  const DISP = [
    [0.565, 0],
    [0.325, 1],
    [-0.325, 2],
    [-0.565, 3],
  ]; // co-pilot's pair on the left, captain's on the right
  for (const [x, k] of DISP) {
    const Q = pit.panel(
        222,
        296,
        { x, y: -0.428, z: PZ, t: T0 },
        { bg: '#272c2f', ppm: 3.4, name: `${['左外', '左內', '右內', '右外'][k]}多功能螢幕` },
      ),
      key = (X: number, Y: number, i: number) =>
        Q.key(X, Y, '', blank, P.keyName ? () => P.press(sim, k, i) : null, {
          w: i < 4 ? 17 : 10,
          h: i < 4 ? 9 : 17,
          face: '#2a3033',
          tip: P.keyName(i),
        });
    for (let i = 0; i < 4; i++) key(111 + (i - 1.5) * 42, 286, i);
    key(214, 96, 4);
    key(214, 126, 5);
    for (let i = 0; i < 6; i++) {
      Q.key(8, 60 + i * 34, '', blank, null, { w: 9, h: 15, face: '#2a3033' });
      if (i > 2) Q.key(214, 60 + i * 34, '', blank, null, { w: 9, h: 15, face: '#2a3033' });
    }
    for (let i = 0; i < 6; i++) Q.key(111 + (i - 2.5) * 30, 9, '', blank, null, { w: 16, h: 9, face: '#2a3033' });
    Q.text(214, 78, 'RNG', 3.2).plate(15, 17, 192, 258, '#000');
    const p = V(0, 0.002, 0.0012).applyMatrix4(Q.m);
    pit.screen(p.x, p.y, p.z, T0, 0.189, 0.252, 600, P.mfd(k), { rate: 3, flat: true });
  }
  // Centre: standby instrument, clock and radar altimeter warning, parking brake, engine start and ignition
  {
    const Q = pit.panel(182, 296, { x: 0, y: -0.428, z: PZ, t: T0 }, { bg: BG, ppm: 3.4, name: '中央備用儀表' });
    Q.box(6, 6, 170, 136, 'STANDBY').knob(18, 128, 6, 'BARO', {
      turn: (d) => sim.do('baro', -d),
      push: () => sim.do('std'),
      at: () => s.baro * 0.2,
      id: 'baro',
      tip: '氣壓撥定',
    });
    const p = on(Q, 91, 72, 0.003);
    pit.screen(p.x, p.y, p.z, T0, 0.112, 0.112, 420, P.esis, { rate: 4, bezel: '#0f1213' });
    Q.box(6, 150, 170, 60, 'FLIGHT CONTROL')
      .key(28, 178, 'SAS 1', () => ['', '', 'ON', GREEN], null, { w: 24, h: 17 })
      .key(62, 178, 'SAS 2', () => ['', '', 'ON', GREEN], null, { w: 24, h: 17 })
      .key(96, 178, 'TRIM', () => ['', '', F().easy ? 'ON' : 'OFF', F().easy ? GREEN : AMBER], null, { w: 24, h: 17 })
      .key(130, 178, 'FPS', () => ['', '', F().easy ? 'ON' : 'OFF', F().easy ? GREEN : AMBER], null, { w: 24, h: 17 })
      .key(160, 178, 'BOOST', () => ['', '', (s.fail as any).hyd ? 'OFF' : 'ON', (s.fail as any).hyd ? AMBER : GREEN], null, {
        w: 20,
        h: 17,
      });
    Q.box(6, 218, 82, 70, 'STABILATOR')
      .toggle(30, 252, 'AUTO CONTROL', () => s.stab, flip(s, 'stab'), { on: 'AUTO', off: 'MAN', id: 'stab', tip: '平尾自動控制' })
      .lcd(65, 252, 26, 13, () => `${Math.round(clamp(38 - (F().ias / KT - 30) * 0.65, 0, 38))}°`, { c: GREEN, size: 9 })
      .text(65, 266, 'DEG DN', 2.8)
      .box(94, 218, 82, 70, 'DISPLAYS')
      .toggle(118, 252, 'MFD PWR', () => s.avionics, flip(s, 'avionics'), { id: 'avionics', tip: '航電總開關', dark: true })
      .toggle(152, 252, 'EGI', () => s.irsOn, flip(s, 'irsOn'), { on: 'NAV', off: 'OFF', id: 'irs', tip: '慣性導航' });
  }
  // Master caution lights on the hood, one set for each pilot
  for (const k of [1, -1]) {
    const Q = pit.panel(224, 24, { x: k * 0.445, y: -0.212, z: 0.65, t: 8 }, { bg: '#101314', ppm: 4.5, frame: false, name: '警告燈' }),
      light = (t, f, c) => () =>
        f() ? [t.split('\n')[0], c, t.split('\n')[1] ?? '', c] : [t.split('\n')[0], '#363d40', t.split('\n')[1] ?? '', '#363d40'],
      E = () => F().engines;
    [
      ['#1 ENG\nOUT', () => s.dc && !E()[0].run, RED],
      ['FIRE', () => E().some((e) => e.fire), RED],
      ['MASTER\nCAUTION', () => s.alerts.length > 0 && !s.quiet, AMBER, () => (s.quiet = true), '主注意：黃燈亮時按一下可取消'],
      ['LOW ROTOR\nRPM', () => s.dc && F().nr < 0.95, RED],
      ['#2 ENG\nOUT', () => s.dc && !E()[1].run, RED],
    ].forEach(([t, f, c, a, tip], i) =>
      Q.key(24 + i * 44, 12, '', light(t, f, c), a ?? null, { w: 38, h: 18, face: '#0b0d0e', tip: tip ?? '' }),
    );
  }
  // Flight director panel for the captain and the parking brake handle
  {
    const Q = pit.panel(460, 74, { x: -0.445, y: -0.618, z: PZ + 0.012 - 0.05, t: 24 }, { bg: BLACK, ppm: 3.2, name: '飛行導引面板' }),
      lit =
        (f, a = 'ON') =>
        () =>
          f() ? ['', '', a, GREEN] : ['', '', '', ''];
    Q.box(5, 6, 450, 62, 'FLIGHT DIRECTOR / DISPLAY CONTROL');
    [
      ['CPLD', () => ap.on, () => sim.do('ap'), 'ap', '自動駕駛'],
      ['IAS', () => ap.thr, () => sim.do('athr'), 'athr', '速度保持：機頭自動調整，維持選定的速度'],
      ['HDG', () => ap.lat === 'HDG' && ap.on, () => sim.do('hdgMode'), 'hdg', '自動駕駛 HDG'],
      ['NAV', () => ap.lat === 'NAV' && ap.on, () => sim.do('navMode'), 'lnav', '沿航路飛'],
      ['ALT', () => ap.vert === 'ALT' && ap.on, () => sim.do('level'), 'level', '自動駕駛 ALT'],
      ['APPR', () => ap.appr || ap.gs, () => sim.do('appr'), 'appr', '進場'],
      ['HVR', () => !!sim.hovering, () => sim.do('hover'), 'hover', '自動懸停'],
    ].forEach(([t, f, a, id, tip], i) => Q.key(20 + i * 27, 40, t as any, lit(f), a, { w: 22, h: 18, id, tip }));
    const kn = (x: number, t: string, d, v, tip: string, push?) => Q.knob(x, 46, 9, t, { turn: d, push, at: v, tip });
    kn(
      222,
      'IAS',
      (d) => sim.do('selSpd', -d),
      () => ap.sel.spd * 0.2,
      '速度設定',
    );
    kn(
      290,
      'HDG',
      (d) => sim.do('selHdg', -d),
      () => ap.sel.hdg,
      '航向設定',
    );
    kn(
      358,
      'ALT',
      (d) => sim.do('selAlt', -d),
      () => ap.sel.alt * 0.01,
      '高度設定',
      () => sim.do('altMode'),
    );
    kn(
      426,
      'V/S',
      (d) => sim.do('selVs', -d),
      () => ap.sel.vs,
      '升降率：上下捲動',
    );
    Q.lcd(252, 42, 26, 12, () => String(Math.round(ap.sel.spd / KT)), { size: 9 })
      .lcd(321, 42, 28, 12, () => String(Math.round((ap.sel.hdg / DEG + 360) % 360)).padStart(3, '0'), { size: 9 })
      .lcd(392, 42, 34, 12, () => String(Math.round(ap.sel.alt / 0.3048 / 100) * 100), { size: 9 });
    const C = pit.panel(460, 74, { x: 0.445, y: -0.618, z: PZ + 0.012 - 0.05, t: 24 }, { bg: BLACK, ppm: 2.6, name: '副駕駛導引面板' });
    C.box(5, 6, 450, 62, 'FLIGHT DIRECTOR / DISPLAY CONTROL');
    ['CPLD', 'IAS', 'HDG', 'NAV', 'ALT', 'APPR', 'HVR'].forEach((t, i) => C.key(20 + i * 27, 40, t, blank, null, { w: 22, h: 18 }));
    for (const x of [222, 290, 358, 426]) C.knob(x, 46, 9, '', { at: () => 0.4 });
  }

  // ---------- console between the seats
  {
    round(B.look('#3d4447', 7), 0.34, 0.46, 1.02, 0, FLOOR, 0.11, 0.012, 1);
    B.look('#3d4447', 7).quad([0.17, -0.72, 0.6], [-0.17, -0.72, 0.6], [-0.17, -0.6, 0.72], [0.17, -0.6, 0.72]);
    for (const k of [1, -1]) {
      const q = [
        [k * 0.17, FLOOR, 0.6],
        [k * 0.17, FLOOR, 0.8],
        [k * 0.17, -0.6, 0.8],
        [k * 0.17, -0.7, 0.6],
      ];
      B.look('#3d4447', 7);
      k < 0 ? B.quad(...(q as [any, any, any, any, any])) : B.quad(...(q.reverse() as [any, any, any, any, any]));
    }
    const con = (z: number, h: number, name: string, o = {}) =>
      pit.panel(326, h, { x: 0, y: -0.7025, z, t: 90 }, { bg: BLACK, ppm: 3.4, name, ...o });
    let Q = con(0.505, 216, '中央台前段');
    for (const [k, x] of [
      [0, 83],
      [1, 243],
    ]) {
      Q.box(x - 77, 5, 154, 206, k ? 'COMM' : 'CDU');
      const p = on(Q, x, 62, 0.003);
      pit.screen(p.x, p.y, p.z, 90, 0.128, 0.086, 420, P.cdu(k), { rate: 6, flat: true });
      for (let i = 0; i < 4; i++)
        for (const q of [-1, 1])
          Q.key(x + q * 71, 34 + i * 18, '', blank, k || q < 0 ? null : () => sim.do('lsk', i), {
            w: 8,
            h: 9,
            face: '#2a3033',
            tip: k || q < 0 ? '' : '直飛：直接飛往這一行的航路點',
          });
    }
    [
      ['FPLN', () => sim.ui.panel?.('fms'), '飛行計畫：打開飛行計畫'],
      ['MAP', () => sim.key('bigmap'), '地圖：打開大地圖'],
      ['ILS', () => sim.do('ls'), 'ILS：調到最近跑道的儀降頻率'],
      ['DIR', () => sim.do('navMode'), '直飛'],
      ['PERF', () => sim.ui.panel?.('fuel'), '重量：燃油與載重'],
      ['MSN', null],
    ].forEach(([t, a, tip], i) =>
      Q.key(28 + (i % 3) * 55, 124 + ((i / 3) | 0) * 17, '', () => [t, W], a, { w: 38, h: 12, face: '#2a3033', tip: tip ?? '' }),
    );
    for (let i = 0; i < 24; i++)
      Q.key(22 + (i % 8) * 17.4, 160 + ((i / 8) | 0) * 15, '', () => ['ABCDEFGH12345678IJKLMN90'[i], W], null, {
        w: 13,
        h: 11,
        face: '#2a3033',
      });
    Q.knob(196, 134, 9, 'VHF', { turn: (d) => sim.do('tune', d), at: () => (sim.atc?.dial ?? 0) * 0.3, tip: '調整備用頻率' })
      .key(
        243,
        132,
        '',
        () => ['SWAP', W],
        () => sim.do('swapFreq'),
        { w: 30, h: 14, face: '#2a3033', tip: '交換頻率：主用與備用頻率互換' },
      )
      .key(
        290,
        132,
        '',
        () => ['ATC', GREEN],
        () => sim.ui.panel?.('atc'),
        { w: 30, h: 14, face: '#2a3033', tip: '塔台通話：打開塔台選單' },
      );
    for (const [i, t] of ['ICS', 'VHF1', 'UHF', 'NAV'].entries()) Q.knob(190 + i * 35, 180, 7, t, { at: () => 0.4 + i * 0.3 });
    Q = con(0.275, 224, '中央台中段');
    Q.box(5, 6, 154, 104, 'FUEL')
      .toggle(
        38,
        48,
        'NO. 1 PUMP',
        () => s.pumps[0],
        () => {
          const v = !s.pumps[0];
          s.pumps.fill(v);
        },
        { on: 'ON', off: 'OFF', id: 'pumps', tip: '燃油增壓泵' },
      )
      .toggle(
        82,
        48,
        'NO. 2 PUMP',
        () => s.pumps[1],
        () => {
          const v = !s.pumps[1];
          s.pumps.fill(v);
        },
        { on: 'ON', off: 'OFF', tip: '燃油增壓泵' },
      )
      .toggle(126, 48, 'IND TEST', () => false, null, { on: 'TEST', off: '' })
      .lcd(60, 88, 60, 15, () => `${Math.round((F().fuel * 2.2046) / 10) * 10}`, { c: GREEN, size: 11 })
      .text(108, 88, 'TOTAL LB', 3.4, W, 'left');
    Q.box(167, 6, 154, 104, 'BRAKE / GEAR')
      .key(
        205,
        50,
        'PARKING BRAKE',
        () => (F().controls.park ? ['', '', 'SET', AMBER] : ['', '', 'OFF', '#7d868a']),
        () => sim.do('park'),
        { w: 36, h: 26, id: 'park', tip: '停機煞車' },
      )
      .key(270, 50, 'TAIL WHEEL', () => ['', '', F().gs > 12 ? 'LOCK' : 'UNLK', GREEN], null, { w: 36, h: 26 })
      .text(245, 92, 'TOE BRAKES: SPACE', 3.2);
    Q.box(5, 120, 316, 98, 'MISC');
    [
      ['PITOT HEAT', () => s.probe, flip(s, 'probe'), 'pitot', '空速管加溫'],
      ['ENG 1 A/ICE', () => s.engIce[0], flip(s.engIce, 0), 'engIce', '發動機防冰'],
      ['ENG 2 A/ICE', () => s.engIce[1], flip(s.engIce, 1), 'engIce2', '發動機防冰'],
      ['BLADE DEICE', () => s.wingIce, flip(s, 'wingIce'), 'wingIce', '旋翼除冰：在雲裡又冷又濕時打開'],
      ['WIPER', () => s.wipers > 0, () => (s.wipers = s.wipers ? 0 : 1), 'wiper', '雨刷'],
      ['VENT', () => true, null],
      ['HEATER', () => false, null],
      ['TAIL SERVO', () => true, null],
    ].forEach(([t, g, a, id, tip], i) => Q.toggle(30 + i * 38, 172, t as any, g, a, { id, tip }));
    Q = con(0.03, 254, '中央台後段');
    Q.box(5, 6, 316, 74, 'RESCUE HOIST')
      .toggle(
        40,
        48,
        'POWER',
        () => !!s.hook,
        () => {
          s.hook = !s.hook;
          sim.note(s.hook ? '救難絞車通電（只有外觀）' : '救難絞車關閉', false, 1800);
        },
        { tip: '救難絞車電源' },
      )
      .knob(100, 48, 11, 'SPEED', { at: () => 0.3 })
      .lcd(160, 48, 48, 15, () => '0 FT', { c: GREEN, size: 10 })
      .toggle(220, 48, 'CABLE CUT', () => false, null, { on: 'FIRE', off: 'SAFE', dark: true })
      .toggle(275, 48, 'SEARCH LT', () => LT.taxi, flip(LT, 'taxi'), { id: 'taxi', tip: '探照燈' })
      .box(5, 90, 154, 74, 'AUDIO')
      .box(167, 90, 154, 74, 'ESIS / GPS')
      .box(5, 174, 316, 74, 'LIGHTS');
    for (let i = 0; i < 5; i++) Q.knob(26 + i * 28, 128, 8, ['VHF1', 'VHF2', 'UHF', 'FM', 'NAV'][i], { at: () => i * 0.4 - 0.6 });
    for (let i = 0; i < 6; i++)
      Q.key(188 + (i % 3) * 44, 116 + ((i / 3) | 0) * 26, '', () => [['GPS', 'INU', 'BOTH', 'TEST', 'CLR', 'ENT'][i], W], null, {
        w: 34,
        h: 15,
        face: '#2a3033',
      });
    Q.knob(50, 216, 9, 'PANEL', { turn: (d) => (LT.panel = clamp(LT.panel - d * 0.1, 0, 1)), at: () => LT.panel * 4 - 2, tip: '面板亮度' })
      .knob(120, 216, 9, 'FLOOD', {
        turn: (d) => (LT.flood = clamp(LT.flood - d * 0.1, 0, 1)),
        at: () => LT.flood * 4 - 2,
        id: 'flood',
        tip: '泛光燈',
      })
      .knob(190, 216, 9, 'CONSOLE', { at: () => 0.4 })
      .knob(260, 216, 9, 'MFD', { at: () => 0.9 });
  }

  // ---------- overhead: engine levers and fire handles in front, switches behind them, breakers to the sides
  {
    round(B.look('#33383b', 7), 0.54, 0.1, 0.8, 0, 0.335, -0.1, 0.02, 1);
    const Q = pit.panel(520, 470, { x: 0, y: 0.33, z: -0.085, t: -87 }, { bg: BLACK, ppm: 3, name: '頂板' }),
      tg = (x: number, y: number, t: string, g, a, id?: string, tip?: string, o: { dark?: boolean; on?: string; off?: string } = {}) =>
        Q.toggle(x, y, t, g, a, { id, tip, ...o });
    // top of the drawing is the rear edge
    Q.box(6, 6, 166, 104, 'ELECTRICAL');
    tg(30, 40, 'BATT 1', () => s.bat, flip(s, 'bat'), 'bat', '電瓶', { dark: true });
    tg(66, 40, 'BATT 2', () => s.bat, flip(s, 'bat'), undefined, '電瓶');
    tg(102, 40, 'GEN 1', () => s.gen[0], flip(s.gen, 0), 'gen', 'GEN 1 發電機');
    tg(138, 40, 'GEN 2', () => s.gen[1], flip(s.gen, 1), 'gen', 'GEN 2 發電機');
    tg(
      30,
      84,
      'EXT PWR',
      () => s.ext,
      () => {
        if (!F().onGround) return;
        s.ext = !s.ext;
      },
      'ext',
      '外部電源',
    );
    tg(66, 84, 'APU GEN', () => s.apuGen, flip(s, 'apuGen'), 'apuGen', 'APU GEN');
    Q.lamp(120, 80, 40, 9, 'GEN OUT', () => s.bat && !s.ac, AMBER).lamp(120, 93, 40, 9, 'EXT PWR ON', () => s.ext && F().onGround, GREEN);
    Q.box(180, 6, 160, 104, 'APU');
    tg(
      214,
      46,
      'CONTR',
      () => s.apuMaster,
      () => {
        if (s.apuStart && s.apu < 0.95 && s.dc) return sim.note(`APU 正在啟動 ${Math.round(s.apu * 100)}%`, false, 1600);
        const v = !s.apuMaster;
        s.apuMaster = s.apuStart = s.apuBleed = v;
        sim.note(v ? 'APU 啟動中，大約 22 秒' : 'APU 關閉', false, 2000);
      },
      'apuStart',
      'APU 控制：打開就會自動啟動',
      { dark: true },
    );
    Q.lamp(290, 34, 62, 10, 'APU ON', () => s.apu > 0.95, GREEN)
      .lamp(290, 48, 62, 10, 'APU ACCUM LOW', () => s.apuStart && s.apu < 0.2, AMBER)
      .lcd(290, 72, 40, 14, () => `${Math.round(s.apu * 100)}%`, { c: GREEN, size: 10 })
      .text(290, 88, 'APU RPM', 3);
    tg(214, 92, 'AIR SOURCE', () => s.apuBleed, flip(s, 'apuBleed'), 'apuBleed', 'APU BLEED', { on: 'APU', off: 'ENG' });
    Q.box(348, 6, 166, 104, 'EXTERIOR LIGHTS');
    tg(376, 40, 'POSITION', () => LT.nav, flip(LT, 'nav'), 'nav', '航行燈', { on: 'STEADY' });
    tg(414, 40, 'ANTI-COLL', () => LT.beacon, flip(LT, 'beacon'), 'beacon', '防撞燈');
    tg(452, 40, 'STROBE', () => LT.strobe, flip(LT, 'strobe'), 'strobe', '頻閃燈');
    tg(490, 40, 'LANDING', () => LT.landing, flip(LT, 'landing'), 'landing', '落地燈');
    tg(376, 88, 'FORMATION', () => false, null);
    tg(
      414,
      88,
      'DOME',
      () => LT.dome > 0,
      () => (LT.dome = LT.dome ? 0 : 1),
      undefined,
      '艙頂燈',
    );
    tg(452, 88, 'CARGO HOOK', () => false, null, undefined, '', { on: 'ARMED', off: 'SAFE' });
    tg(490, 88, 'NVG', () => false, null);
    Q.box(6, 120, 166, 74, 'HEAT & WINDSHIELD');
    ['PILOT', 'CTR', 'CPLT', 'DRAIN'].forEach((t, i) => tg(30 + i * 38, 160, t, () => false, null));
    Q.box(180, 120, 160, 74, 'FIRE EXTINGUISHER');
    tg(214, 162, 'BOTTLE', () => s.fired.some(Boolean), null, undefined, '', { on: 'MAIN', off: 'RESERVE' });
    Q.lamp(290, 146, 62, 10, '#1 ENG FIRE', () => F().engines[0].fire, RED)
      .lamp(290, 160, 62, 10, 'APU FIRE', () => false, RED)
      .lamp(290, 174, 62, 10, '#2 ENG FIRE', () => F().engines[1].fire, RED);
    Q.box(348, 120, 166, 74, 'FUEL DUMP / HYD');
    ['BACKUP HYD', 'HYD LEAK', '1ST TAIL', 'FUEL'].forEach((t, i) => tg(376 + i * 38, 160, t, () => true, null));
    Q.box(6, 204, 508, 34, '');
    for (let i = 0; i < 24; i++) Q.dot(20 + i * 20.9, 221, 4.6, '#0a0c0d').dot(20 + i * 20.9, 221, 2.8, '#c9cdc8');
    // engine control quadrant
    Q.box(90, 250, 340, 212, 'ENGINE CONTROL');
    for (const [i, x] of [
      [0, 205],
      [1, 315],
    ]) {
      Q.plate(x - 5, 284, 10, 140, '#000');
      [
        ['OFF', 0],
        ['IDLE', 0.5],
        ['FLY', 1],
      ].forEach(([t, v]) =>
        Q.text(x + (i ? 24 : -24), 294 + (v as any) * 118, t as any, 5.5).rule(
          x + (i ? 9 : -9),
          294 + (v as any) * 118,
          x + (i ? 14 : -14),
          294 + (v as any) * 118,
        ),
      );
      Q.text(x, 272, `NO. ${i + 1} ENG`, 5);
      let q = 0;
      const p0 = on(Q, x, 294, 0.0),
        p1 = on(Q, x, 412, 0.0),
        H = new Shape();
      H.look('#7d8488', 1).box(0.01, 0.075, 0.016, 0, -0.075, 0);
      round(H.look('#121516', 4), 0.03, 0.034, 0.046, 0, -0.112, 0, 0.012, 3);
      H.look('#d8dbd8', 0).box(0.012, 0.012, 0.002, 0, -0.1, -0.024);
      const goal = () => (s.master[i] ? (s.fly[i] ? 1 : 0.5) : 0),
        K = p0.clone();
      pit.lever(
        H,
        [p0.x, p0.y - 0.1, mix(p0.z, p1.z, 0.6)],
        function (m) {
          q += clamp(goal() - q, -0.05, 0.05);
          K.lerpVectors(p0, p1, q);
          m.makeRotationX(0.35 - q * 0.7).setPosition(K.x, K.y, K.z);
          this.at.set(K.x, K.y - 0.095, K.z + (q - 0.5) * 0.06);
        },
        { tip: `${i + 1} 號動力桿：OFF、IDLE、FLY 輪流切換`, act: () => sim.do('pcl', i), id: 'master' + i, r: 0.034 },
      );
      Q.key(
        x + (i ? 50 : -55),
        i ? 306 : 384,
        'START',
        () => [s.starting[i] ? 'STARTER' : 'PUSH', s.starting[i] ? AMBER : W],
        () => sim.do('starter', i),
        { w: 30, h: 16, id: 'start' + i, face: '#2a3033', tip: `${i + 1} 號發動機起動鈕：要先有 APU 的壓縮空氣` },
      );
      const X = i ? 470 : 50,
        a = on(Q, X, 350, 0),
        Z = new Shape();
      Z.look('#c9291c', 0);
      round(Z, 0.074, 0.022, 0.026, 0, -0.068, 0, 0.01, 3);
      round(Z, 0.018, 0.052, 0.02, 0, -0.052, 0, 0.006, 2);
      Z.look('#f2efe6', 0).box(0.05, 0.006, 0.001, 0, -0.06, -0.0135);
      Q.box(X - 40, 296, 80, 108, `ENG ${i + 1} EMER OFF`);
      let d = 0;
      pit.lever(
        Z,
        [a.x, a.y - 0.05, a.z],
        function (m) {
          d += clamp((s.fired[i] ? 1 : 0) - d, -0.08, 0.08);
          m.makeTranslation(a.x, a.y - d * 0.028, a.z - d * 0.01);
        },
        {
          tip: `ENG ${i + 1} 滅火手柄`,
          act: () => {
            s.fired[i] = !s.fired[i];
            if (s.fired[i]) {
              s.master[i] = s.starting[i] = false;
              sim.note(`${i + 1} 號滅火手柄拉出，已切斷燃油並噴出滅火劑`, false, 2600);
            }
          },
          id: 'fire' + i,
          r: 0.038,
        },
      );
    }
    // breaker panels along the roof on both sides
    for (const k of [1, -1]) {
      const C = pit.panel(170, 420, { x: k * 0.62, y: 0.375, z: -0.3, t: -88 }, { bg: BLACK, ppm: 1.8, name: '頂板斷路器' });
      C.box(5, 6, 160, 408, 'CIRCUIT BREAKERS');
      for (let r = 0; r < 14; r++)
        for (let q = 0; q < 6; q++)
          C.dot(22 + q * 25, 30 + r * 28, 4.4, '#0a0c0d').dot(
            22 + q * 25,
            30 + r * 28,
            2.8,
            r % 5 === 2 && q === 3 ? '#caa21e' : '#c9cdc8',
          );
    }
  }
  // Compass on the centre post and a fan
  {
    const z = 0.52,
      y = 0.13;
    round(B.look('#141718', 0), 0.07, 0.06, 0.06, 0, y, z, 0.012, 2);
    B.look('#e8e6dc', 0).box(0.045, 0.018, 0.001, 0, y + 0.022, z - 0.0305);
    B.look('#141718', 0).tube([0, y + 0.06, z], [0, y + 0.1, z + 0.02], 0.007, 0.007, 7);
  }

  // ---------- flying controls, both sides
  for (const k of [1, -1]) {
    const x = k * SEAT,
      mine = k < 0,
      C = new Shape(); // cyclic: bent tube with a pistol grip
    pipe(
      C.look('#4d555a', 0),
      [
        [0, 0, 0],
        [0, 0.18, 0.02],
        [0, 0.36, 0.0],
        [0, 0.47, -0.045],
        [0, 0.53, -0.05],
      ],
      0.016,
      { sides: 12, steps: 5 },
    );
    {
      const pts = [
          [0.5, 0.021, -0.05],
          [0.54, 0.021, -0.05],
          [0.58, 0.025, -0.052],
          [0.62, 0.022, -0.056],
          [0.66, 0.027, -0.06],
          [0.69, 0.03, -0.064],
          [0.708, 0.024, -0.064],
          [0.712, 0.004, -0.064],
        ],
        n = 20;
      C.look('#111415', 4);
      for (let i = 0; i < pts.length - 1; i++)
        for (let j = 0; j < n; j++) {
          const p = (r, q) => {
              const a = (q / n) * 6.2832,
                o = pts[r];
              return [Math.cos(a) * o[1] * 0.85, o[0], o[2] + Math.sin(a) * o[1] * 1.15];
            },
            a = (q: number) => {
              const t = (q / n) * 6.2832;
              return [Math.cos(t), 0.1, Math.sin(t)];
            },
            V4 = [
              [i, j],
              [i, j + 1],
              [i + 1, j + 1],
              [i + 1, j],
            ];
          for (const q of [0, 1, 2, 0, 2, 3]) C.v(...(p(...(V4[q] as [any, any])) as [any, any, any]), ...(a(V4[q][1]) as [any, any, any]));
        }
    }
    C.look('#2d3337', 0)
      .tube([0, 0.7, -0.08], [0, 0.712, -0.094], 0.009, 0.008, 14)
      .look('#c22a1c', 0)
      .tube([-0.016, 0.706, -0.072], [-0.016, 0.716, -0.076], 0.006, 0.005, 12)
      .look('#4a5155', 0)
      .tube([0.016, 0.706, -0.072], [0.016, 0.716, -0.075], 0.006, 0.005, 12);
    round(C.look('#1c2022', 4), 0.05, 0.012, 0.055, 0, 0.495, -0.052, 0.005, 2);
    round(B.look('#17191b', 8), 0.15, 0.06, 0.17, x, FLOOR, 0.36, 0.03, 2);
    pit.lever(
      C,
      [x, -0.54, 0.31],
      (m, c) => m.makeRotationFromEuler(new THREE.Euler(-0.02 - c.pitch * 0.11, 0, c.roll * 0.12)).setPosition(x, FLOOR + 0.03, 0.36),
      {
        tip: mine ? '操縱盤：迴旋桿，往哪邊推，旋翼就往哪邊拉。用 WASD 或搖桿操作；紅鈕切斷自動駕駛' : undefined,
        act: mine ? () => sim.do('apOff') : undefined,
        r: 0.07,
      },
    );
    // collective to the left of each seat
    const cx = x + 0.262,
      J = new Shape();
    J.look('#6f767a', 1).tube([0, 0, 0], [0, 0, 0.34], 0.014, 0.014, 12);
    J.look('#121516', 4).tube([0, 0, 0.3], [0, 0, 0.45], 0.021, 0.021, 16);
    round(J.look('#1a1e20', 4), 0.062, 0.046, 0.075, 0, -0.02, 0.485, 0.012, 3);
    J.look('#c22a1c', 0)
      .tube([0.016, 0.026, 0.49], [0.016, 0.033, 0.49], 0.005, 0.005, 10)
      .look('#8f979b', 1)
      .tube([-0.014, 0.026, 0.475], [-0.014, 0.036, 0.475], 0.004, 0.003, 8)
      .tube([0, 0.026, 0.505], [0, 0.034, 0.505], 0.007, 0.006, 12);
    round(B.look('#17191b', 8), 0.06, 0.1, 0.14, cx, FLOOR + 0.28, -0.12, 0.02, 2);
    B.look('#2b3033', 0).box(0.05, 0.3, 0.08, cx, FLOOR, -0.12);
    let v = 0;
    pit.lever(
      J,
      [cx, -0.6, 0.33],
      function (m, c) {
        v += clamp((c.throttle ?? 0) - v, -0.04, 0.04);
        const a = 0.1 + v * 0.36;
        m.makeRotationX(-a).setPosition(cx, FLOOR + 0.36, -0.12);
        this.at.set(cx, FLOOR + 0.36 + Math.sin(a) * 0.46, -0.12 + Math.cos(a) * 0.46);
      },
      mine
        ? {
            tip: '集體桿：上下拖曳，或用 Shift／F。放在中間會保持高度，提起爬升，放下下降',
            drag: (d) => sim.do('thrust', d),
            id: 'throttle',
            r: 0.07,
            grab: 'thrust',
          }
        : {},
    );
    for (const q of [1, -1]) {
      const D = new Shape();
      round(D.look('#3d4447', 0), 0.1, 0.17, 0.014, 0, 0, 0, 0.006, 1);
      for (let i = 0; i < 5; i++) D.look('#6e757a', 1).box(0.085, 0.004, 0.003, 0, 0.03 + i * 0.028, -0.009);
      D.look('#5b6266', 0).tube([0, 0, 0.01], [0, -0.14, 0.05], 0.012, 0.012, 8);
      pit.lever(D, [x + q * 0.105, -1.0, 1.02], (m, c) =>
        m.makeRotationX(0.42).setPosition(x + q * 0.105, FLOOR + 0.17, 1.02 + q * (c.yaw ?? 0) * 0.055),
      );
    }
    round(B.look('#202426', 0), 0.36, 0.05, 0.1, x, FLOOR, 1.1, 0.01, 1);
  }

  // ---------- the rotor overhead, a blur of four blades, and still blades when it is stopped
  const up = [0, 2.05 - EY, -EZ],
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
          const f = sim.f,
            on_ = show(f);
          mesh.visible = on_;
          if (on_) put(m, f);
        },
      });
    };
  const disc = (m, f) =>
    m
      .makeTranslation(...up)
      .multiply(M0.makeRotationX(type.mast * DEG))
      .multiply(M1.makeRotationFromEuler(new THREE.Euler(-(f.controls.pitch ?? 0) * 0.055, 0, (f.controls.roll ?? 0) * -0.045)));
  const cone = (f) => (f.coning ?? 0) * clamp(f.nr ** 2, 0, 1) - 0.03 * (1 - clamp(f.nr * 1.6, 0, 1));
  rotor(
    smear(0.85, 8.18, 0.42, true, 0),
    SMEAR(0.12),
    (f) => f.nr > 0.34,
    (m, f) =>
      disc(m, f)
        .multiply(M0.makeRotationY(f.azimuth))
        .multiply(M1.makeScale(1, Math.max(0.02, cone(f) * 8.18), 1)),
  );
  for (let i = 0; i < 4; i++)
    rotor(
      blade((n) => Math.max(3, n >> 1)),
      {},
      (f) => f.nr <= 0.34,
      (m, f) =>
        disc(m, f)
          .multiply(M0.makeRotationY((f.azimuth ?? 0) + (i * Math.PI) / 2))
          .multiply(M1.makeTranslation(0.38, 0, 0))
          .multiply(M0.makeRotationZ(cone(f))),
    );
  void over;
  void DEG;
}
