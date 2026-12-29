// F-16V cockpit: reclined seat under the bubble, head-up display with the up-front controls, two multifunction displays,
// the large centre pedestal display, throttle on the left and the force-sensing stick on the right.
import { THREE, V, DEG, KT, clamp, mix, Shape } from '../core/core';
import * as P from './viper-pages';
import { round, pipe } from './cabin';
import { on } from './deck';
import { shell } from '../aircraft/fighter';
import { outlook } from '../aircraft/jets';
import type { Cockpit } from './cockpit';

const BLACK = '#1d2124',
  W = '#f0f2ee',
  GREEN = '#45ee7b',
  AMBER = '#ffab24',
  RED = '#ff4034';
/** Mirage: a tall stick between the knees, with the warning lights where the others have their side stick. */
function stick(pit: Cockpit) {
  const { sim } = pit,
    s = sim.sys,
    H = new Shape(),
    f = () => sim.f;
  pipe(
    H.look('#4d5458', 1),
    [
      [0, -0.42, 0.02],
      [0, -0.22, 0.035],
      [0, -0.08, 0.01],
      [0, 0, 0],
    ],
    0.014,
    { sides: 12, steps: 4 },
  );
  H.look('#15181a', 4).tube([0, -0.44, 0.02], [0, -0.34, 0.028], 0.055, 0.022, 18);
  round(H.look('#161a1c', 4), 0.036, 0.125, 0.046, 0, -0.005, 0, 0.015, 4);
  round(H.look('#1d2224', 4), 0.058, 0.042, 0.062, 0, 0.112, -0.004, 0.014, 3);
  round(H.look('#1b1f21', 4), 0.056, 0.012, 0.058, 0, -0.012, 0, 0.005, 2);
  H.look('#33393d', 0)
    .tube([0, 0.138, -0.034], [0, 0.14, -0.046], 0.01, 0.009, 14)
    .tube([0.017, 0.153, 0], [0.017, 0.162, 0], 0.007, 0.006, 12)
    .look('#c22a1c', 0)
    .tube([-0.017, 0.153, 0], [-0.017, 0.161, 0], 0.0065, 0.006, 12);
  pipe(
    H.look('#33393d', 0),
    [
      [0, 0.09, 0.022],
      [0, 0.07, 0.04],
      [0, 0.05, 0.026],
    ],
    0.005,
  );
  pit.lever(
    H,
    [0, -0.6, 0.36],
    (m, c) =>
      m
        .makeRotationFromEuler(new THREE.Euler(-c.pitch * 0.16, 0, c.roll * 0.2))
        .setPosition(0 - c.roll * 0.03, -0.66, 0.36 - c.pitch * 0.03),
    { tip: '操縱桿：用鍵盤 WASD 或搖桿操作；紅鈕切斷自動駕駛', act: () => sim.do('apOff'), r: 0.06 },
  );
  const Q = pit.panel(92, 120, { x: -0.352, y: -0.5045, z: 0.3, t: 90 }, { bg: '#15181a', ppm: 4, name: '故障燈面板' }),
    has = (re) => s.bat && s.alerts.some((q) => re.test(q[1])),
    L: [string, () => boolean, string][] = [
      ['BATT', () => s.bat && !s.ac, AMBER],
      ['ALT', () => has(/ELEC|GEN/), AMBER],
      ['HYD', () => has(/HYD/), RED],
      ['OIL', () => s.bat && !f().engines[0].run, RED],
      ['FUEL', () => has(/FUEL/), RED],
      ['FIRE', () => f().engines[0].fire, RED],
      ['CDVE', () => has(/FLCS/), AMBER],
      ['PITOT', () => s.bat && !s.probe, AMBER],
      ['CANOPY', () => s.doors > 0.05, RED],
      ['SEAT', () => !s.seat, AMBER],
      ['GEAR', () => f().gear > 0.03 && f().gear < 0.97, RED],
      ['BRAKE', () => f().controls.park, AMBER],
      ['PACK', () => s.bat && !s.packs[0], AMBER],
      ['INS', () => s.bat && !s.irsOn, AMBER],
      ['AVION', () => s.bat && !s.avionics, AMBER],
      ['A/B', () => f().engines[0].ab > 0.05, GREEN],
    ];
  L.forEach(([t, on_, c], i) =>
    Q.key(13.5 + (i % 4) * 21.6, 16 + ((i / 4) | 0) * 28, '', () => [t, on_() ? c : '#4c3a22'], null, {
      w: 19.5,
      h: 24,
      face: '#0b0d0e',
      tip: '',
    }),
  );
}
/** The three fighters share one layout of side panels; each has its own colours, displays, stick and throttles. */
/** Half width, foot and crown of the canopy along its length, nose first. */
const HULL = [
  [1.4, 0.245, -0.235, -0.215],
  [1.15, 0.335, -0.215, -0.085],
  [0.85, 0.4, -0.19, 0.075],
  [0.5, 0.43, -0.18, 0.215],
  [0.1, 0.44, -0.17, 0.305],
  [-0.3, 0.44, -0.165, 0.315],
  [-0.65, 0.435, -0.16, 0.265],
  [-0.98, 0.425, -0.155, 0.185],
];
/** Point on the canopy: a runs over the top from the left sill (0) to the right (PI), z along the aircraft. */
function hull(a: number, z: number, off = 0) {
  let k = 0;
  while (k < HULL.length - 2 && z < HULL[k + 1][0]) k++;
  const A = HULL[Math.max(0, k - 1)],
    B = HULL[k],
    C = HULL[k + 1],
    E = HULL[Math.min(HULL.length - 1, k + 2)],
    h = C[0] - B[0],
    t = (z - B[0]) / h;
  const [w, foot, top] = [1, 2, 3].map((n) => {
    const m0 = ((C[n] - A[n]) / (C[0] - A[0])) * h,
      m1 = ((E[n] - B[n]) / (E[0] - B[0])) * h,
      t2 = t * t,
      t3 = t2 * t;
    return B[n] * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + C[n] * (3 * t2 - 2 * t3) + m1 * (t3 - t2);
  });
  return [Math.cos(a) * (w + off), foot + Math.max(0, Math.sin(a)) ** 0.9 * (top - foot + off), z];
}
/** The glass with its frame. It swings up about the hinge behind the seat; split: where a fixed windscreen ends, if there is one. */
function canopy(pit: Cockpit, hinge: number[], split: number | null, paint: string, tint: string) {
  const fine = !pit.sim.small,
    N = fine ? 40 : 26,
    eye = pit.type.eye,
    back = -0.98,
    front = 1.4,
    hy = hinge[0] - eye[1],
    hz = hinge[1] - eye[2],
    T = new THREE.Matrix4();
  const pane = (z0: number, z1: number) => {
    const G = new Shape().look(tint, 12),
      M = Math.max(6, Math.round((z0 - z1) * (fine ? 16 : 10))),
      P = (i: number, j: number) => [(Math.PI * i) / N, mix(z0, z1, j / M)],
      out = (a: number, z: number) => {
        const e = 0.01,
          q = clamp(a, 0.03, Math.PI - 0.03),
          y = clamp(z, back + e, front - e),
          u = V(...hull(q + e, y)).sub(V(...hull(q - e, y))),
          v = V(...hull(q, y + e)).sub(V(...hull(q, y - e)));
        return v.cross(u).normalize().negate();
      };
    for (let j = 0; j < M; j++)
      for (let i = 0; i < N; i++)
        for (const [x, y] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
          [1, 1],
          [0, 1],
        ]) {
          const [a, z] = P(i + x, j + y),
            p = hull(a, z),
            n = out(a, z);
          G.v(p[0], p[1], p[2], n.x, n.y, n.z, a / Math.PI, z);
        }
    return pit.glassed(G);
  };
  const swing = (m: THREE.Matrix4) => {
      const o = pit.sim.sys.doors ?? 0;
      m.makeTranslation(0, hy, hz);
      if (o) m.multiply(T.makeRotationX(-o * 30 * DEG));
      m.multiply(T.makeTranslation(0, -hy, -hz));
    },
    moving = (mesh: THREE.Mesh) => {
      const part = new THREE.Matrix4();
      (mesh.material as THREE.RawShaderMaterial).uniforms.uPart.value = part;
      pit.levers.push({ part, mesh, at: V(0, 9, 0), r: 0, drive: swing });
    };
  // foot of the frame: a painted strip with its fasteners, the dark sealant and the bright edge of the glass
  const rail = (B: Shape, z0: number, z1: number) => {
    const n = Math.max(3, Math.round((z0 - z1) * 9));
    for (const k of [1, -1]) {
      const at = (up: number, z: number, off = 0) => {
          const p = hull(up, z, off);
          return [k * p[0], p[1], p[2]];
        },
        run = (up: number, off: number) => Array.from({ length: n + 1 }, (_, i) => at(up, mix(z0, z1, i / n), off));
      for (let i = 0; i < n; i++) {
        const a = mix(z0, z1, i / n),
          b = mix(z0, z1, (i + 1) / n),
          q = [at(0, a, -0.006), at(0, b, -0.006), at(0.115, b, -0.006), at(0.115, a, -0.006)];
        B.look(paint, 0);
        k > 0 ? B.quad(q[0], q[1], q[2], q[3]) : B.quad(q[3], q[2], q[1], q[0]);
      }
      pipe(B.look('#0c0e0f', 4), run(0.122, -0.005), 0.0055, { sides: 7, steps: 1 });
      pipe(B.look('#a9b8bb', 1), run(0.14, -0.003), 0.0017, { sides: 5, steps: 1 });
      B.look('#8b9397', 1);
      for (let z = z0 - 0.05; z > z1 + 0.03; z -= 0.075) {
        const p = at(0.06, z, -0.006);
        B.tube(p, [p[0] - k * 0.0022, p[1], p[2]], 0.0042, 0.0034, 8);
      }
    }
  };
  const hoop = (B: Shape, z: number, r: number, c: string) =>
    pipe(
      B.look(c, 4),
      Array.from({ length: 25 }, (_, i) => hull((Math.PI * i) / 24, z, -r)),
      r,
      { sides: 8, steps: 1 },
    );
  const F = new Shape();
  rail(F, split === null ? front : split - 0.03, back);
  hoop(F, back + 0.02, 0.011, '#15181a');
  if (split === null) hoop(F, front, 0.01, paint);
  else {
    hoop(F, split - 0.045, 0.01, paint);
    rail(pit.body, front, split + 0.02);
    pane(front, split);
  }
  moving(pit.mesh(F));
  moving(pane(split === null ? front : split - 0.03, back));
}
/** Lays out the cockpit of all three fighters: F-16V, F-CK-1 and Mirage 2000-5. */
export function f16(pit: Cockpit) {
  const id = pit.type.id,
    K = id === 'FCK1',
    D = id === 'M2000',
    BG = K ? '#6b7a86' : D ? '#22262a' : '#2b2f32',
    PLATE = K ? '#262b2f' : BG,
    [WALL, TUB, CONS, SIDE, RIB] = K
      ? ['#74838e', '#5a6771', '#56636d', '#65737e', '#82909a']
      : D
        ? ['#23292e', '#1b1f23', '#1e2327', '#23282c', '#31383d']
        : ['#33393d', '#272c2f', '#292e31', '#2f3538', '#434a4e'],
    INKY = K ? '#15191b' : W,
    twin = pit.type.pods.length > 1;
  const { body: B, sim } = pit,
    s = sim.sys,
    L = s.lights,
    ap = sim.ap,
    F = () => sim.f,
    flip = (o, k: string | number) => () => {
      o[k] = !o[k];
    },
    blank = () => ['', '', ''];
  pit.bg = BG;
  pit.wide = 1;
  // ---- what is outside: nose, strakes, wings and fin, in the paint of this aircraft
  if (K || D) outlook(id, B, [pit.type.eye[0], pit.type.eye[1], pit.type.eye[2]]);
  else shell(B, [pit.type.eye[0], pit.type.eye[1], pit.type.eye[2]]);
  // the windscreen of the other two ends in a solid arch ahead of the pilot
  if (K || D) {
    const z = 0.52,
      arch = Array.from({ length: 25 }, (_, i) => {
        const a = (Math.PI * i) / 24;
        return [Math.cos(a) * 0.428, -0.18 + Math.max(0, Math.sin(a)) ** 0.9 * 0.392, z - Math.sin(a) * 0.03];
      });
    pipe(B.look(D ? '#131618' : '#2a2f32', 4), arch, D ? 0.021 : 0.014, { sides: 12, steps: 2 });
    pipe(
      B.look('#50575b', 0),
      arch.map(([x, y, q]) => [x * 0.985, y - 0.012, q - 0.018]),
      0.004,
      { sides: 6, steps: 1 },
    );
    if (D) round(B.look('#1b1f21', 0), 0.05, 0.035, 0.045, -0.15, 0.165, z - 0.05, 0.006, 1);
    for (const k of [1, -1]) round(B.look('#2d3235', 0), 0.03, 0.05, 0.05, k * 0.425, -0.2, z - 0.01, 0.008, 1);
  }

  // ---- tub: floor, side walls, sills and the bow behind the seat
  B.look('#454c50', 4).box(0.9, 0.03, 2.3, 0, -1.18, 0.1);
  for (const k of [1, -1]) {
    const q = (a: number[], b: number[], c: number[], d: number[]) => (k > 0 ? B.quad(a, b, c, d) : B.quad(b, a, d, c)),
      rail = [
        [0.3, -0.225, 1.28],
        [0.375, -0.2, 1.0],
        [0.425, -0.185, 0.6],
        [0.44, -0.175, 0.1],
        [0.44, -0.165, -0.5],
        [0.425, -0.155, -1.25],
      ];
    for (let i = 0; i < 5; i++) {
      const a = rail[i],
        b = rail[i + 1],
        m = (p: number[], y: number, o = 0) => [k * (p[0] + o), y, p[2]];
      B.look(WALL, 24);
      q(m(a, -0.52, 0.045), m(b, -0.52, 0.045), m(b, b[1], 0), m(a, a[1], 0));
      B.look(TUB, 24);
      q(m(a, -1.18, 0.045), m(b, -1.18, 0.045), m(b, -0.52, 0.045), m(a, -0.52, 0.045));
      pipe(B.look('#23272a', 4), [m(a, a[1]), m(b, b[1])], 0.019, { sides: 10, steps: 1 });
      pipe(B.look('#6c7378', 0), [m(a, a[1] + 0.004, 0.034), m(b, b[1] + 0.004, 0.034)], 0.016, { sides: 8, steps: 1 });
    }
    for (let i = 0; i < 5; i++) round(B.look('#171a1c', 0), 0.012, 0.022, 0.05, k * 0.446, -0.235, 0.35 - i * 0.26, 0.004, 1); // canopy hooks
    pipe(
      B.look('#101314', 4),
      [
        [k * 0.47, -0.36, 0.44],
        [k * 0.475, -0.33, 0.1],
        [k * 0.47, -0.36, -0.3],
        [k * 0.46, -0.45, -0.62],
      ],
      0.008,
      { sides: 7, steps: 5 },
    );
    round(B.look(CONS, 0), 0.235, 0.05, 1.3, k * 0.36, -0.556, -0.11, 0.01, 1);
    round(B.look(SIDE, 24), 0.012, 0.66, 1.25, k * 0.245, -1.18, -0.11, 0.005, 1);
    // wiring along the wall in its clamps, stiffeners under the sill, utility light on a coiled lead, map case, data plates
    for (const [y, c] of [
      [-0.455, '#1c2023'],
      [-0.472, '#5b4326'],
      [-0.486, '#1c2023'],
    ] as [number, string][])
      pipe(
        B.look(c, 4),
        [
          [k * 0.455, y, 0.72],
          [k * 0.474, y + 0.008, 0.2],
          [k * 0.474, y, -0.35],
          [k * 0.462, y - 0.01, -0.95],
        ],
        0.0062,
        { sides: 7, steps: 5 },
      );
    for (let i = 0; i < 7; i++) {
      const z = 0.6 - i * 0.24;
      round(B.look(RIB, 0), 0.012, 0.056, 0.014, k * 0.468, -0.499, z, 0.004, 1);
    }
    for (let i = 0; i < 6; i++) {
      const z = 0.5 - i * 0.29;
      round(B.look(RIB, 0), 0.012, 0.17, 0.018, k * 0.453, -0.4, z, 0.004, 1);
    }
    {
      const x = k * 0.425,
        z = -0.4;
      round(B.look('#1b1f21', 4), 0.034, 0.075, 0.036, x, -0.33, z, 0.01, 2);
      B.look('#8d9498', 1)
        .tube([x - k * 0.004, -0.262, z + 0.012], [x - k * 0.02, -0.245, z + 0.045], 0.015, 0.018, 14)
        .look('#efe9d2', 0)
        .tube([x - k * 0.02, -0.245, z + 0.045], [x - k * 0.0205, -0.2445, z + 0.046], 0.014, 0.014, 14);
      const coil = [];
      for (let i = 0; i <= 72; i++) {
        const t = i / 72,
          a = i * 1.1;
        coil.push([x + Math.cos(a) * 0.008, -0.34 - t * 0.12 + Math.sin(a) * 0.003, z - 0.02 - t * 0.16 + Math.sin(a) * 0.007]);
      }
      pipe(B.look('#15181a', 4), coil, 0.0022, { sides: 5, steps: 1 });
    }
    round(B.look('#4d5559', 8), 0.03, 0.2, 0.3, k * 0.44, -0.5, -0.78, 0.01, 2);
    B.look('#e4e4da', 0).box(0.005, 0.06, 0.24, k * 0.438, -0.33, -0.78);
    for (const [z, y] of [
      [0.16, -0.27],
      [-0.17, -0.25],
    ]) {
      const x = k * 0.4405;
      B.look('#e3e5e0', 0)
        .box(0.002, 0.034, 0.075, x, y - 0.02, z)
        .look('#1a1d1f', 0);
      for (let i = 0; i < 3; i++) B.box(0.0026, 0.003, 0.058 - i * 0.012, x - k * 0.0003, y + 0.006 - i * 0.009, z);
    }
  }
  {
    const n = 26,
      bow = (r: number, z: number) =>
        Array.from({ length: n + 1 }, (_, i) => {
          const a = (Math.PI * i) / n;
          return [Math.cos(a) * (0.425 + r), -0.16 + Math.max(0, Math.sin(a)) ** 0.85 * (0.345 + r), z];
        }),
      a = bow(0, -0.98),
      b = bow(0, -1.12),
      c = bow(-0.03, -0.99);
    for (let i = 0; i < n; i++) {
      B.look('#565d62', 0).quad(a[i], a[i + 1], b[i + 1], b[i]);
      B.look('#2f3437', 0).quad(c[i], a[i], a[i + 1], c[i + 1]);
    }
    B.look('#31363a', 4).box(0.86, 0.95, 0.03, 0, -1.12, -1.2).box(0.62, 0.05, 0.3, 0, -0.17, -1.12);
  }
  // ---- ejection seat: bucket, reclined back, head box, harness and the handle between the knees
  {
    const back = -0.52;
    B.look('#2c3135', 0);
    for (const k of [1, -1]) round(B, 0.035, 0.24, 0.62, k * 0.225, -0.92, -0.06, 0.01, 1);
    round(B.look('#454c37', 8), 0.4, 0.09, 0.46, 0, -0.9, 0.02, 0.035, 3);
    B.push(0, -0.86, -0.2, 0, back);
    round(B.look('#3d4435', 8), 0.4, 0.66, 0.1, 0, 0, -0.02, 0.04, 3);
    round(B.look('#2b3033', 0), 0.46, 0.98, 0.08, 0, -0.02, -0.12, 0.012, 1);
    round(B.look('#15181a', 4), 0.24, 0.17, 0.1, 0, 0.72, -0.04, 0.03, 3);
    round(B.look('#363c40', 0), 0.34, 0.24, 0.12, 0, 0.74, -0.15, 0.012, 1);
    for (const k of [1, -1]) {
      B.look('#6d7168', 9);
      B.quad(
        [k * 0.1 - 0.022, 0.03, 0.045],
        [k * 0.1 + 0.022, 0.03, 0.045],
        [k * 0.075 + 0.022, 0.64, 0.045],
        [k * 0.075 - 0.022, 0.64, 0.045],
      );
      B.look('#8b9195', 1).box(0.05, 0.03, 0.012, k * 0.085, 0.4, 0.045);
      round(B.look('#23272a', 0), 0.05, 0.5, 0.05, k * 0.235, 0.35, -0.1, 0.01, 1);
    }
    B.pop();
    const H = new Shape();
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * i) / 12,
        b = (Math.PI * (i + 1)) / 12,
        p = (t: number) => [Math.cos(t) * 0.042, Math.sin(t) * 0.07, 0];
      H.look(i % 2 ? '#17191a' : '#f0c51c', 0).tube(p(a), p(b), 0.0095, 0.0095, 9);
    }
    B.look('#17191a', 0).box(0.11, 0.04, 0.05, 0, -0.8, 0.23);
    pit.lever(H, [0, -0.72, 0.24], (m) => m.makeRotationX(0.12).setPosition(0, -0.765, 0.24), {
      tip: '彈射手把：這裡只有外觀，不會彈射',
      act: () => sim.note('這是彈射座椅的手把，模擬器裡不會彈射', false, 2400),
      r: 0.045,
    });
  }

  // ---- glareshield and instrument structure
  {
    const top = [
        [0.3, 1.22, -0.235],
        [0.355, 0.98, -0.198],
        [0.375, 0.74, -0.178],
      ],
      y = (x, i: number) => top[i][2] + 0.028 * Math.cos(((x / top[i][0]) * Math.PI) / 2);
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 14; j++) {
        const f = (r: number, c: number) => {
          const x = mix(top[r][0], -top[r][0], c / 14);
          return [x, y(x, r), top[r][1]];
        };
        B.look('#16191b', 4).quad(f(i, j), f(i, j + 1), f(i + 1, j + 1), f(i + 1, j));
      }
    const lip = Array.from({ length: 13 }, (_, j) => {
      const x = mix(0.375, -0.375, j / 12);
      return [x, y(x, 2) - 0.008, 0.74];
    });
    pipe(B.look('#131618', 4), lip, 0.011, { sides: 10, steps: 1 });
    B.look(BG, 0).box(0.86, 0.3, 0.02, 0, -0.485, 0.735).box(0.8, 0.02, 0.35, 0, -0.205, 0.9);
    for (const k of [1, -1]) {
      B.look('#2f3437', 0);
      const q = [
        [k * 0.105, -0.44, 0.66],
        [k * 0.12, -1.16, 0.44],
        [k * 0.12, -1.16, 0.9],
        [k * 0.105, -0.44, 0.9],
      ];
      k > 0 ? B.quad(...(q as [any, any, any, any, any])) : B.quad(...(q.reverse() as [any, any, any, any, any]));
    }
    B.look('#34393c', 0).quad([0.12, -1.16, 0.44], [-0.12, -1.16, 0.44], [-0.105, -0.59, 0.545], [0.105, -0.59, 0.545]);
    for (const k of [1, -1]) {
      B.look('#1b1e20', 0).box(0.28, 0.75, 0.02, k * 0.27, -1.18, 1.02);
      round(B.look('#23272a', 0), 0.13, 0.17, 0.02, k * 0.185, -1.02, 0.86, 0.008, 1);
      B.look('#4a5054', 1)
        .box(0.1, 0.012, 0.004, k * 0.185, -0.95, 0.847)
        .box(0.1, 0.012, 0.004, k * 0.185, -0.92, 0.847);
    }
  }

  // ---- padded cowl: from the head-up display out over the displays, down the shoulders and along both sides of the panel
  for (const k of [1, -1]) {
    const C = new THREE.CatmullRomCurve3(
        [
          [0.082, -0.15],
          [0.17, -0.153],
          [0.275, -0.166],
          [0.335, -0.198],
          [0.384, -0.268],
          [0.398, -0.36],
          [0.402, -0.475],
        ].map(([a, b]) => V(a, b, 0)),
        false,
        'catmullrom',
        0.35,
      ),
      n = 34,
      q = C.getSpacedPoints(n),
      T = 0.026,
      zf = (i: number) => mix(0.612, 0.552, clamp((i / n - 0.35) / 0.4, 0, 1)),
      R: number[][][] = [],
      prof = 9;
    for (let i = 0; i <= n; i++) {
      const d = q[Math.min(n, i + 1)]
          .clone()
          .sub(q[Math.max(0, i - 1)])
          .normalize(),
        ox = -d.y,
        oy = d.x,
        z = zf(i),
        row: number[][] = [];
      row.push([-T / 2, 0.77]);
      for (let j = 0; j < prof; j++) {
        const a = (Math.PI * j) / (prof - 1);
        row.push([(-Math.cos(a) * T) / 2, z + T / 2 - (Math.sin(a) * T) / 2]);
      }
      row.push([T / 2, 0.77]);
      R.push(row.map(([o, w]) => [k * (q[i].x + ox * o), q[i].y + oy * o, w]));
    }
    const M = R[0].length,
      N = (i: number, j: number) =>
        V(...R[Math.min(n, i + 1)][j])
          .sub(V(...R[Math.max(0, i - 1)][j]))
          .cross(V(...R[i][Math.min(M - 1, j + 1)]).sub(V(...R[i][Math.max(0, j - 1)])))
          .multiplyScalar(k)
          .normalize();
    B.look('#17191b', 4);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < M - 1; j++) {
        const f = [
          [i, j],
          [i, j + 1],
          [i + 1, j + 1],
          [i + 1, j],
        ];
        for (const e of [0, 1, 2, 0, 2, 3]) {
          const p = R[f[e][0]][f[e][1]],
            v = N(f[e][0], f[e][1]);
          B.v(p[0], p[1], p[2], v.x, v.y, v.z, p[0], p[2]);
        }
      }
    B.look('#3a4044', 0);
    for (const i of [7, 13, 19, 25]) {
      const p = R[i][5];
      B.tube([p[0], p[1], p[2] + 0.001], [p[0], p[1], p[2] - 0.0012], 0.004, 0.0035, 10);
    }
  }

  // ---- head-up display: projector, combiner glass and its frame
  {
    const x = 0.0855,
      z = 0.62,
      y0 = -0.145,
      h = 0.2;
    round(B.look('#191c1e', 0), 0.15, 0.055, 0.23, 0, -0.198, 0.715, 0.008, 2);
    B.look('#0b1012', 5 === (6 as any) ? 0 : 0).quad(
      [0.055, -0.1425, 0.64],
      [-0.055, -0.1425, 0.64],
      [-0.055, -0.1425, 0.79],
      [0.055, -0.1425, 0.79],
    );
    for (const k of [1, -1]) {
      round(
        B.look(D ? '#aeab99' : '#1a1d1f', 0),
        D ? 0.006 : 0.009,
        h + (D ? 0 : 0.012),
        0.02,
        k * (x + 0.005),
        y0 - 0.012,
        z + 0.006,
        0.003,
        2,
      );
      if (!D) round(B, 0.014, 0.03, 0.03, k * (x + 0.007), y0 - 0.02, z + 0.008, 0.004, 1);
      pipe(
        B.look('#15181a', 0),
        [
          [k * (x + 0.004), y0 + 0.02, z + 0.005],
          [k * (x + 0.002), y0 - 0.005, z + 0.08],
          [k * 0.074, y0 - 0.02, z + 0.12],
        ],
        0.005,
      );
    }
    const G = new Shape().look('#ffffff', 10).quad([x, y0, z], [-x, y0, z], [-x, y0 + h, z], [x, y0 + h, z]);
    const fine = sim.small ? 1 : 2;
    pit.hudGlass(G, 0.171, h, 560 * fine, (g, m, w: number, hh: number) => {
      g.save();
      g.scale(fine, fine);
      P.hud(g, m, w / fine, hh / fine);
      g.restore();
      const dim = 1 - (L.sym ?? 1);
      if (dim > 0) {
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'source-atop';
        g.globalAlpha = 1;
        g.fillStyle = `rgba(0,0,0,${dim})`;
        g.fillRect(0, 0, g.canvas.width, g.canvas.height);
        g.restore();
      }
    });
    const E = new Shape().look('#9fd8b8', 5).quad([x, y0, z + 0.002], [-x, y0, z + 0.002], [-x, y0 + h, z + 0.002], [x, y0 + h, z + 0.002]);
    void E;
    pipe(
      B.look(D ? '#aeab99' : '#2b4438', D ? 0 : 1),
      [
        [x, y0 + h - 0.03, z],
        [x * 0.93, y0 + h - 0.004, z],
        [x * 0.6, y0 + h, z],
        [0, y0 + h, z],
        [-x * 0.6, y0 + h, z],
        [-x * 0.93, y0 + h - 0.004, z],
        [-x, y0 + h - 0.03, z],
      ],
      D ? 0.0035 : 0.0016,
      { sides: 6, steps: 4 },
    );
    round(B.look('#101214', 0), 0.02, 0.03, 0.03, 0, y0 - 0.012, z - 0.028, 0.004, 1);
  }

  // ---- up-front controls with the data entry display and the stand-by instrument
  const U = pit.panel(136, 108, D ? { x: 0.178, y: -0.492, z: 0.598, t: 22 } : { x: 0, y: -0.236, z: 0.604, t: 9 }, {
      bg: BLACK,
      ppm: 5,
      name: '前上方控制面板 ICP',
    }),
    cap = { w: 14.5, h: 13, face: D ? '#1f5590' : K ? '#c9ced0' : '#2a2f32' },
    KEY = K ? '#15191b' : W;
  [
    ['COM 1', () => sim.atc?.freq, () => sim.ui.panel?.('atc'), '塔台通話：打開塔台選單'],
    ['COM 2', null, () => sim.do('swapFreq'), '交換頻率：主用與備用頻率互換'],
    ['LIST', null, () => sim.ui.panel?.('fms'), '飛行計畫：打開飛行計畫'],
  ].forEach(([t, , a, tip], i) => U.key(24 + i * 17, 13, '', () => [t, KEY], a, { ...cap, tip }));
  U.key(101, 13, '', () => ['A-A', '#5a6266'], null, { ...cap }).key(118, 13, '', () => ['A-G', '#5a6266'], null, { ...cap });
  [
    ['1', 'T-ILS', () => sim.do('ls'), 'ILS：調到最近跑道的儀降頻率'],
    ['2', 'ALOW', null],
    ['3', '', null],
    ['4', 'STPT', () => sim.do('navMode'), '沿航路：自動駕駛跟著航路飛'],
    ['5', 'CRUS', null],
    ['6', 'TIME', null],
    ['7', 'MARK', null],
    ['8', 'FIX', null],
    ['9', 'A-CAL', null],
  ].forEach(([n, t, a, tip], i) =>
    U.key(45 + (i % 3) * 18, 34 + ((i / 3) | 0) * 17, '', () => [n, KEY, t, K ? '#33393c' : '#c4ccd0'], a, { ...cap, tip }),
  );
  U.key(99, 34, '', () => ['RCL', KEY], null, cap)
    .key(
      99,
      51,
      '',
      () => ['0', KEY, 'M-SEL', K ? '#33393c' : '#c4ccd0'],
      () => sim.do('appr'),
      { ...cap, id: 'appr', tip: '進場：自動對準跑道並下降' },
    )
    .key(99, 68, '', () => ['ENTR', KEY], null, cap);
  U.knob(17, 44, 8, 'SYM', {
    at: () => (L.sym ?? 1) * 4 - 2,
    turn: (d) => (L.sym = clamp((L.sym ?? 1) - d * 0.1, 0.15, 1)),
    tip: '抬頭顯示器亮度',
  })
    .knob(17, 78, 8, 'BRT', { turn: (d) => (L.panel = clamp(L.panel - d * 0.1, 0, 1)), at: () => L.panel * 4 - 2, tip: '面板亮度' })
    .knob(121, 44, 8, 'RNG', {
      turn: (d) => P.button(sim, 0, d > 0 ? 18 : 15),
      at: () => Math.log2(s.range / 5) * 0.5 - 1,
      tip: '地圖範圍',
    })
    .knob(121, 78, 8, 'BARO', {
      turn: (d) => sim.do('baro', -d),
      push: () => sim.do('std'),
      at: () => s.baro * 0.2,
      id: 'baro',
      tip: '氣壓撥定',
    });
  U.key(
    50,
    92,
    '',
    () => ['WARN', W, 'RESET', W],
    () => {
      sim.warn = '';
    },
    { w: 22, h: 11, tip: '警告重置' },
  ).key(82, 92, '', () => ['DRIFT', W], null, { w: 22, h: 11 });
  pit.screen(-0.134, -0.222, 0.612, 9, 0.096, 0.047, 420, P.ded, { rate: 5, bezel: '#14171a', yaw: 0 });
  pit.screen(0.128, -0.231, 0.612, 9, 0.066, 0.066, 360, P.standby, { rate: 3, bezel: '#14171a' });
  // Warning lights along the lip of the glareshield
  const light = (t, f2, c: string) => () => {
      const a = f2();
      return [t.split('\n')[0], a ? c : '#33393c', t.split('\n')[1] ?? '', a ? c : '#33393c'];
    },
    warn = (x: number, list) => {
      const Q = pit.panel(
        list.length * 27 + 4,
        19,
        { x, y: -0.187, z: 0.617, t: 12 },
        { bg: '#15181a', ppm: 5, frame: false, name: '警告燈' },
      );
      list.forEach(([t, f2, c, a, tip], i) => Q.key(15.5 + i * 27, 9.5, '', light(t, f2, c), a, { w: 24, h: 13.5, face: '#0b0d0e', tip }));
    },
    has = (re, lv = 1) => s.alerts.some((q) => (q[0] as any) >= lv && re.test(q[1]));
  warn(0.215, [
    ['MASTER\nCAUTION', () => s.alerts.length > 0 && !s.quiet, AMBER, () => (s.quiet = true), '主注意：黃燈亮時按一下可取消'],
    ['TF\nFAIL', () => false, AMBER],
  ]);
  warn(-0.225, [
    ['ENG\nFIRE', () => F().engines.some((e) => e.fire), RED, null],
    ['ENGINE', () => F().engines.some((e) => !e.run) && s.bat, RED, null],
    ['HYD/OIL\nPRESS', () => (s.fail as any).hyd || (!F().engines[0].run && s.bat), RED, null],
    ['CANOPY', () => s.doors > 0.05, RED, null],
    ['TO/LDG\nCONFIG', () => !F().onGround && !F().controls.gear && F().agl < 3000 && F().ias < 190 * KT && F().v[1] < -1, RED, null],
  ]);

  // ---- multifunction displays with their twenty buttons, and the centre pedestal display
  const glass = (k: number, x: number, y: number, z: number, t: number, yaw: number) => {
    const Q = pit.panel(150, 156, { x, y, z, t, yaw }, { bg: '#191c1f', ppm: 4, name: k ? '右多功能螢幕' : '左多功能螢幕' });
    for (let i = 0; i < 20; i++) {
      const e = (i / 5) | 0,
        n = i % 5,
        o = (n - 2) * 20,
        [X, Y] = [
          [75 + o, 11.5],
          [139, 75 + o],
          [75 - o, 139],
          [11, 75 - o],
        ][e];
      Q.key(X, Y, '', blank, P.buttonName(i) ? () => P.button(sim, k, i) : null, {
        w: e % 2 ? 9 : 13,
        h: e % 2 ? 13 : 9,
        face: '#2c3236',
        tip: P.buttonName(i) ?? '',
      });
    }
    [
      ['GAIN', 11, 150],
      ['SYM', 139, 11],
      ['BRT', 11, 11],
      ['CON', 139, 150],
    ].forEach(([t2, X, Y]) => Q.text(X as any, Y as any, t2 as any, 3));
    Q.plate(23, 23, 104, 104, '#000');
    const c = Math.cos(t * DEG),
      sn = Math.sin(t * DEG),
      m = Q.m,
      p = V(0, 0.003, 0.0012).applyMatrix4(m);
    void c;
    void sn;
    pit.screen(p.x, p.y, p.z, t, 0.104, 0.104, 512, P.mfd(k), { rate: 3, flat: true, yaw: 0 });
    return Q;
  };
  glass(0, 0.176, -0.352, 0.632, 13, 0);
  glass(1, -0.176, -0.352, 0.632, 13, 0);
  {
    const Q = pit.panel(188, 248, { x: 0, y: -0.452, z: 0.578, t: 24 }, { bg: '#15181a', ppm: 3.4, name: '中央大螢幕' }),
      p = V(0, 0.004, 0.0014).applyMatrix4(Q.m);
    for (let i = 0; i < 5; i++)
      for (const X of [8, 180])
        Q.key(X, 50 + i * 36, '', blank, X < 90 ? null : i < 2 ? () => P.button(sim, 0, 18) : i > 2 ? () => P.button(sim, 0, 15) : null, {
          w: 8,
          h: 14,
          face: '#2c3236',
          tip: X > 90 && i !== 2 ? (i < 2 ? '地圖範圍放大：看得更遠' : '地圖範圍縮小：看得更近') : '',
        });
    pit.screen(p.x, p.y, p.z, 24, 0.152, 0.203, 640, P.centre, { rate: 2, flat: true });
  }

  // ---- left auxiliary console: landing gear, hook and speedbrake indicator
  const G = pit.panel(118, 176, { x: 0.318, y: -0.372, z: 0.572, t: 13, yaw: 24 }, { bg: PLATE, ppm: 4, name: '起落架面板' }),
    g3 = (i: number) => () => {
      const g = F().gear;
      return g > 0.95 ? ['▼', GREEN] : ['', ''];
    };
  G.box(5, 6, 108, 78, 'LANDING GEAR')
    .key(82, 25, 'NOSE', g3(0), null, { w: 13, h: 12 })
    .key(66, 50, 'LEFT', g3(1), null, { w: 13, h: 12 })
    .key(98, 50, 'RIGHT', g3(2), null, { w: 13, h: 12 })
    .text(28, 74, 'LG HANDLE', 3.2)
    .text(28, 16, 'UP', 3)
    .text(28, 64, 'DN', 3);
  G.toggle(
    22,
    112,
    'LIGHTS',
    () => L.landing || L.taxi,
    () => {
      if (L.landing) {
        L.landing = false;
        L.taxi = true;
      } else if (L.taxi) L.taxi = false;
      else L.landing = true;
    },
    { on: 'LANDING', off: 'OFF', three: true, id: 'landing', tip: '起降燈：落地、滑行、關閉輪流切換' },
  )
    .toggle(
      56,
      112,
      'PARKING\nBRAKE',
      () => F().controls.park,
      () => sim.do('park'),
      { on: 'PARK', off: 'OFF', id: 'park', tip: '停機煞車' },
    )
    .toggle(
      92,
      112,
      'HOOK',
      () => !!s.hook,
      () => {
        s.hook = !s.hook;
        sim.note(s.hook ? '攔阻鉤放下（只有外觀）' : '攔阻鉤收起', false, 1600);
      },
      { on: 'UP', off: 'DN', tip: '攔阻鉤：緊急時鉤住跑道上的攔阻索' },
    );
  G.box(5, 130, 108, 40, 'SPEED BRAKE')
    .lcd(34, 151, 44, 16, () => (F().spoil > 0.03 ? `${Math.round(F().spoil * 60)}°` : 'CLOSED'), { c: GREEN, size: 9 })
    .key(
      86,
      151,
      '',
      () => ['OPEN', W, 'CLOSE', W],
      () => sim.do('spoilers'),
      { w: 26, h: 16, id: 'spoilers', tip: '減速板' },
    );
  {
    const H = new Shape();
    round(H.look('#c9ced1', 1), 0.008, 0.008, 0.05, 0, -0.004, -0.025, 0.003, 1);
    const lit = () => F().gear > 0.03 && F().gear < 0.97;
    H.look('#d9d2c2', 0).wheel(0, 0, -0.056, 0.0135, 0.014, 26).look('#b3231a', 0).wheel(0, 0, -0.056, 0.007, 0.0155, 16);
    const p = on(G, 28, 40, 0.004);
    void lit;
    pit.lever(H, [p.x, p.y, p.z - 0.05], (m, c) => m.makeRotationX(c.gear ? -0.4 : 0.4).setPosition(p.x, p.y, p.z), {
      tip: '起落架手柄（G）',
      act: () => sim.do('gear'),
      id: 'gear',
      r: 0.04,
    });
  }

  // ---- right auxiliary console: engine gauges and the caution lights
  {
    const Q = pit.panel(118, 176, { x: -0.318, y: -0.372, z: 0.572, t: 13, yaw: -24 }, { bg: PLATE, ppm: 4, name: '發動機儀表' });
    const dial = (x: number, y: number, t: string, get, lo: number, hi: number, red, fmt) => {
      const p = on(Q, x, y, 0.002);
      pit.screen(
        p.x,
        p.y,
        p.z,
        13,
        0.048,
        0.048,
        256,
        (g, m, w) => {
          const v = get(P.engineData(m.f)),
            A = (q: number) => -2.4 + 4.8 * clamp((q - lo) / (hi - lo), 0, 1.02),
            k = w / 256;
          g.save();
          g.scale(k, k);
          g.fillStyle = '#0a0c0d';
          g.fillRect(0, 0, 256, 256);
          g.strokeStyle = '#555c60';
          g.lineWidth = 6;
          g.beginPath();
          g.arc(128, 128, 122, 0, 7);
          g.stroke();
          g.strokeStyle = W;
          for (let i = 0; i <= 20; i++) {
            const a = A(lo + ((hi - lo) * i) / 20),
              r = i % 4 ? 12 : 22;
            g.lineWidth = i % 4 ? 3 : 5;
            g.beginPath();
            g.moveTo(128 + Math.sin(a) * 112, 128 - Math.cos(a) * 112);
            g.lineTo(128 + Math.sin(a) * (112 - r), 128 - Math.cos(a) * (112 - r));
            g.stroke();
            if (!(i % 4)) {
              g.fillStyle = W;
              g.font = '700 25px Arial';
              g.textAlign = 'center';
              g.textBaseline = 'middle';
              g.fillText(fmt(lo + ((hi - lo) * i) / 20), 128 + Math.sin(a) * 72, 128 - Math.cos(a) * 72);
            }
          }
          if (red) {
            g.strokeStyle = '#e23a2c';
            g.lineWidth = 9;
            g.beginPath();
            g.arc(128, 128, 114, A(red) - 1.571, A(hi) - 1.571);
            g.stroke();
          }
          g.fillStyle = W;
          g.font = '700 21px Arial';
          g.fillText(t, 128, 196);
          const a = A(v);
          g.save();
          g.translate(128, 128);
          g.rotate(a);
          g.fillStyle = '#f7f8f4';
          g.beginPath();
          g.moveTo(-6, 18);
          g.lineTo(-3, -96);
          g.lineTo(3, -96);
          g.lineTo(6, 18);
          g.fill();
          g.restore();
          g.fillStyle = '#23272a';
          g.beginPath();
          g.arc(128, 128, 15, 0, 7);
          g.fill();
          g.restore();
        },
        { rate: 5, yaw: -24, bezel: '#15181a' },
      );
    };
    if (twin)
      for (const i of [0, 1]) {
        const E = (q) => P.engineData(F(), i);
        dial(
          31 + i * 56,
          32,
          `RPM ${i + 1}`,
          (q) => E(q).rpm,
          0,
          110,
          104,
          (v) => Math.round(v),
        );
      }
    else {
      dial(
        31,
        32,
        'OIL PSI',
        (q) => q.oil,
        0,
        100,
        null,
        (v) => v,
      );
      dial(
        87,
        32,
        'NOZ POS',
        (q) => q.noz,
        0,
        100,
        null,
        (v) => v,
      );
    }
    if (twin)
      for (const i of [0, 1])
        dial(
          31 + i * 56,
          90,
          `EGT ${i + 1}`,
          () => P.engineData(F(), i).ftit / 100,
          2,
          12,
          10,
          (v) => v,
        );
    else {
      dial(
        31,
        90,
        'RPM %',
        (q) => q.rpm,
        0,
        110,
        104,
        (v) => Math.round(v),
      );
      dial(
        87,
        90,
        'FTIT',
        (q) => q.ftit / 100,
        2,
        12,
        10,
        (v) => v,
      );
    }
    Q.box(6, 124, 106, 46, 'FUEL')
      .lcd(38, 146, 52, 18, () => P.fuelPounds(F()).toLocaleString('en'), { size: 11, c: '#f2efe2' })
      .text(38, 161, 'TOTALIZER LBS', 3)
      .lcd(
        90,
        146,
        38,
        18,
        () =>
          F()
            .engines.reduce((a, e, i) => a + P.engineData(F(), i).ff, 0)
            .toLocaleString('en'),
        { size: 10, c: '#f2efe2' },
      )
      .text(90, 161, 'FLOW PPH', 3);
  }
  {
    const Q = pit.panel(126, 82, { x: -0.352, y: -0.488, z: 0.468, t: 62, yaw: -10 }, { bg: BLACK, ppm: 4, name: '注意燈面板' }),
      C = [
        ['FLCS\nFAULT', /FLCS/],
        ['ELEC\nSYS', /ELEC/],
        ['PROBE\nHEAT', null, () => !s.probe && s.bat],
        ['C ADC', null],
        ['STORES\nCONFIG', null],
        ['ENGINE\nFAULT', /ENG/],
        ['SEC', null],
        ['FWD FUEL\nLOW', /FUEL/],
        ['AFT FUEL\nLOW', /FUEL/],
        ['BUC', null],
        ['EEC', null],
        ['OVER\nHEAT', /FIRE/],
        ['AVIONICS\nFAULT', null, () => s.bat && !s.avionics],
        ['EQUIP\nHOT', null],
        ['CABIN\nPRESS', /CAB/],
        ['SEAT NOT\nARMED', null, () => !s.seat],
        ['NWS\nFAIL', null],
        ['ANTI\nSKID', null],
        ['HOOK', null, () => !!s.hook],
        ['OXY\nLOW', null],
      ];
    C.forEach(([t, re, f2], i) => {
      const q = f2 ?? (() => (re ? has(re) : false));
      Q.key(
        15 + (i % 5) * 24,
        11 + ((i / 5) | 0) * 20,
        '',
        light(t, () => s.bat && (q as any)(), AMBER),
        null,
        { w: 22, h: 17, face: '#0b0d0e', tip: '' },
      );
    });
  }

  // ---- left console
  const con = (k: number, y: number, w: number, h: number, x: number, name: string, o = {}) => {
    const Q = pit.panel(w, h, { x: k * x, y: -0.5045, z: y, t: 90 }, { bg: BLACK, ppm: 3.8, name, ...o });
    return Q;
  };
  {
    let Q = con(1, 0.365, 104, 86, 0.305, '發動機與啟動面板');
    Q.box(4, 6, 96, 76, D ? 'ENG START' : 'ENG & JFS').toggle(
      26,
      44,
      D ? 'STARTER' : twin ? 'JFS 1' : 'JFS',
      () => s.starting[0],
      () => {
        if (!s.bat) return sim.note('先把 MAIN PWR 打開，才有電可以點火', false, 3000);
        s.startEngine(0);
        sim.note('噴射燃油起動機正在帶動發動機', false, 2500);
      },
      {
        on: twin || D ? 'START' : 'START 2',
        off: 'OFF',
        dark: true,
        id: 'jfs',
        tip: D ? '起動機：帶動發動機轉起來' : 'JFS 起動機：帶動發動機轉起來',
      },
    );
    if (twin)
      Q.toggle(
        56,
        44,
        'JFS 2',
        () => s.starting[1],
        () => {
          if (!s.bat) return sim.note('先把 MAIN PWR 打開，才有電可以點火', false, 3000);
          s.startEngine(1);
          sim.note('噴射燃油起動機正在帶動 2 號發動機', false, 2500);
        },
        { on: 'START', off: 'OFF', dark: true, id: 'start1', tip: '2 號起動機：帶動右發動機轉起來' },
      );
    else Q.toggle(56, 44, 'ENG CONT', () => true, null, { on: 'PRI', off: 'SEC' });
    Q.toggle(84, 44, 'AB RESET', () => false, null, { on: 'RESET', off: 'NORM' });
    Q.lamp(26, 72, 18, 7, D ? 'START' : 'JFS RUN', () => s.starting.some(Boolean), GREEN);
    Q = con(1, 0.268, 104, 96, 0.305, '電力面板');
    Q.box(4, 6, 96, 86, 'ELEC')
      .lamp(28, 18, 26, 7, 'FLCS PMG', () => s.bat && !s.ac, AMBER)
      .lamp(28, 28, 26, 7, 'MAIN GEN', () => s.bat && !s.ac, AMBER)
      .lamp(28, 38, 26, 7, 'STBY GEN', () => s.bat && !s.ac, AMBER)
      .lamp(70, 18, 26, 7, 'EPU GEN', () => false)
      .lamp(70, 28, 26, 7, 'TO FLCS', () => s.bat && !s.ac, AMBER)
      .toggle(
        38,
        68,
        'MAIN PWR',
        () => s.bat,
        () => {
          s.bat = !s.bat;
          s.gen.fill(true);
        },
        { on: 'MAIN PWR', off: 'OFF', dark: true, id: 'bat', tip: '主電源' },
      )
      .toggle(76, 68, 'CAUTION', () => false, null, { on: 'RESET', off: 'NORM' });
    Q = con(1, 0.176, 104, 82, 0.305, '燃油面板');
    Q.box(4, 6, 96, 72, 'FUEL')
      .toggle(24, 42, 'MASTER', () => true, null, { on: 'ON', off: 'OFF', dark: true })
      .knob(62, 44, 11, 'ENGINE FEED', {
        push: () => s.pumps.fill(!s.pumps[0]),
        at: () => (s.pumps[0] ? 0 : -1.1),
        legends: [
          ['OFF', -62],
          ['NORM', 0],
          ['AFT', 50],
          ['FWD', 90],
        ],
        bar: 1,
        id: 'pumps',
        tip: '發動機供油',
      });
    Q = con(1, 0.066, 104, 130, 0.305, '外部燈光面板');
    Q.box(4, 6, 96, 120, 'EXT LIGHTING')
      .knob(28, 34, 9, 'ANTI-COLLISION', {
        push: flip(L, 'beacon'),
        at: () => (L.beacon ? 0.7 : -0.7),
        legends: [
          ['OFF', -40],
          ['1', 40],
        ],
        bar: 1,
        id: 'beacon',
        tip: '防撞燈',
      })
      .toggle(78, 38, 'POSITION', () => L.nav, flip(L, 'nav'), { on: 'STEADY', off: 'OFF', id: 'nav', tip: '航行燈' })
      .toggle(28, 82, 'STROBE', () => L.strobe, flip(L, 'strobe'), { id: 'strobe', tip: '頻閃燈' })
      .knob(74, 82, 9, 'FORM', {
        turn: (d) => (L.form = clamp((L.form ?? 0.4) - d * 0.1, 0, 1)),
        at: () => (L.form ?? 0.4) * 4 - 2,
        tip: '編隊燈亮度',
      })
      .text(52, 116, 'EXT LTG', 3);
    Q = con(1, -0.09, 170, 150, 0.338, '左側後段面板');
    Q.box(6, 6, 76, 64, 'EPU')
      .lamp(24, 18, 18, 7, 'RUN', () => s.epu, GREEN)
      .lamp(58, 18, 24, 7, 'HYDRAZN', () => false)
      .toggle(44, 46, 'EPU', () => s.epu, flip(s, 'epu'), { on: 'ON', off: 'NORM', dark: true, id: 'epu', tip: '緊急動力裝置 EPU' })
      .box(90, 6, 74, 64, 'FLT CONTROL')
      .toggle(108, 40, 'DIGITAL', () => true, null, { on: 'NORM', off: 'BACKUP' })
      .toggle(142, 40, 'ALT FLAPS', () => false, null, { on: 'EXTEND', off: 'NORM' })
      .box(6, 80, 76, 64, 'MANUAL TRIM')
      .knob(28, 114, 10, 'ROLL', { at: () => 0 })
      .knob(60, 114, 10, 'PITCH', { turn: (d) => sim.do('trim', d * 0.04), at: () => F().controls.trim * 3, id: 'trim', tip: '俯仰配平' })
      .box(90, 80, 74, 64, 'TEST')
      .toggle(110, 114, 'PROBE HEAT', () => s.probe, flip(s, 'probe'), { on: 'PROBE', off: 'OFF', id: 'pitot', tip: '空速管加溫' })
      .toggle(144, 114, 'FIRE/OH', () => false, null, { on: 'TEST', off: '' });
    Q = con(1, -0.33, 170, 260, 0.338, '通訊面板');
    Q.box(6, 6, 158, 78, 'AUX COMM')
      .lcd(46, 34, 50, 14, () => sim.squawk, { c: GREEN })
      .text(46, 50, 'MODE 3/A', 3)
      .knob(116, 42, 12, 'CNI', {
        at: () => 0.6,
        legends: [
          ['BACKUP', -45],
          ['UFC', 45],
        ],
        bar: 1,
      })
      .box(6, 94, 158, 76, 'AUDIO');
    ['COMM 1', 'COMM 2', 'SECURE', 'MSL', 'TF', 'THREAT'].forEach((t, i) => Q.knob(24 + i * 25, 132, 8, t, { at: () => 0.5 }));
    Q.box(6, 180, 158, 74, 'UHF BACKUP')
      .lcd(85, 206, 74, 15, () => sim.atc?.freq ?? '118.100')
      .knob(40, 236, 8, '', { turn: (d) => sim.do('tune', d), at: () => (sim.atc?.dial ?? 0) * 0.3, tip: '調整備用頻率' })
      .key(130, 236, '', () => ['TONE', W], null, { w: 18, h: 11 });
  }
  // Throttle: a grip on a slide with the idle gate and the afterburner detent
  {
    const Q = pit.panel(66, 296, { x: 0.408, y: -0.503, z: 0.262, t: 90 }, { bg: BLACK, ppm: 3.4, name: '油門' }),
      z = (v: number) => 0.15 + v * 0.215;
    const mark = (v: number, t: string, c = W) => {
      const y = 148 - (z(v) - 0.262) * 1000;
      Q.rule(50, y, 58, y).text(48, y, t, 4.2, c, 'right');
    };
    Q.plate(12, 18, 9, 262, '#000');
    mark(-0.24, 'OFF');
    mark(0, 'IDLE');
    mark(0.8, 'MIL');
    mark(1, 'MAX AB', AMBER);
    const H = new Shape();
    H.look('#7b8286', 1).box(0.012, 0.06, 0.028, 0, 0, 0);
    round(H.look('#1a1d1f', 4), 0.052, 0.062, 0.1, -0.008, 0.052, 0, 0.022, 4);
    round(H.look('#1f2326', 4), 0.034, 0.05, 0.05, -0.024, 0.055, 0.046, 0.014, 3);
    H.look('#33393d', 0)
      .tube([-0.012, 0.092, 0.052], [-0.012, 0.092, 0.062], 0.009, 0.008, 14)
      .tube([-0.034, 0.078, 0.03], [-0.044, 0.078, 0.03], 0.01, 0.009, 14);
    H.look('#c22a1c', 0).tube([0.012, 0.106, 0.036], [0.012, 0.113, 0.036], 0.006, 0.005, 12);
    H.look('#4a5155', 0).tube([-0.03, 0.098, 0.0], [-0.03, 0.112, 0.0], 0.008, 0.006, 12).box(0.012, 0.008, 0.024, 0.006, 0.112, -0.01);
    let v = 0;
    const go = () => (s.master[0] ? F().controls.throttle : -0.24);
    const half = (k: number) => {
      const q = new Shape();
      q.look('#7b8286', 1).box(0.01, 0.06, 0.026, 0, 0, 0);
      round(q.look(k > 0 ? '#1a1d1f' : '#23282a', 4), 0.026, 0.06, 0.096, 0, 0.052, 0, 0.011, 3);
      round(q.look('#2c3236', 0), 0.018, 0.012, 0.03, 0, 0.11, 0.012, 0.004, 1);
      q.look('#c9ced1', 1).tube([k * 0.013, 0.085, 0.03], [k * 0.017, 0.085, 0.03], 0.008, 0.008, 12);
      return q;
    };
    if (twin)
      for (const i of [0, 1]) {
        let w = 0;
        const x = 0.424 - i * 0.03;
        pit.lever(
          half(i ? -1 : 1),
          [x, -0.42, 0.24],
          function (m) {
            const e = F().engines[i];
            w += clamp((s.master[i] ? (e?.lever ?? F().controls.throttle) : -0.24) - w, -0.05, 0.05);
            m.makeRotationX(0.06 - w * 0.12).setPosition(x, -0.5, z(w));
            this.at.set(x, -0.42, z(w));
          },
          {
            tip: i ? '' : '油門：上下拖曳，或用 Shift／F。推過 80% 點燃後燃器',
            drag: (d) => sim.do('thrust', d),
            id: i ? undefined : 'throttle',
            r: 0.045,
            grab: 'thrust',
          },
        );
      }
    else
      pit.lever(
        H,
        [0.408, -0.42, 0.24],
        function (m) {
          v += clamp(go() - v, -0.05, 0.05);
          m.makeRotationX(0.06 - v * 0.12).setPosition(0.421, -0.5, z(v));
          this.at.set(0.413, -0.42, z(v));
        },
        {
          tip: '油門：上下拖曳，或用 Shift／F。推過 80% 點燃後燃器',
          drag: (d) => sim.do('thrust', d),
          id: 'throttle',
          r: 0.055,
          grab: 'thrust',
        },
      );
    F().engines.forEach((e, i) =>
      Q.key(
        twin ? 18 + i * 30 : 33,
        288,
        '',
        () => (s.master[i] ? ['IDLE', GREEN] : ['OFF', AMBER]),
        () => sim.do('master', i),
        { w: twin ? 27 : 40, h: 12, id: 'master' + i, face: '#2a2f32', tip: twin ? `${i + 1} 號油門關斷` : '油門關斷' },
      ),
    );
  }

  // ---- right console: side stick with its arm rest, then the panels
  if (D) stick(pit);
  else {
    const x = -0.355,
      z0 = 0.3;
    round(B.look('#2f3437', 0), 0.115, 0.016, 0.17, x, -0.507, z0, 0.006, 2);
    B.look('#15181a', 0).tube([x, -0.495, z0], [x, -0.46, z0], 0.034, 0.024, 20);
    round(B.look('#1d2123', 8), 0.1, 0.05, 0.22, x - 0.005, -0.5, 0.075, 0.022, 3);
    const H = new Shape().look('#141719', 4);
    {
      const pts = [
          [0, 0.02, 0.0],
          [0.03, 0.019, 0.004],
          [0.065, 0.023, 0.002],
          [0.1, 0.021, -0.002],
          [0.135, 0.026, -0.006],
          [0.16, 0.03, -0.008],
          [0.178, 0.022, -0.008],
          [0.182, 0.004, -0.008],
        ],
        n = 22;
      for (let i = 0; i < pts.length - 1; i++)
        for (let j = 0; j < n; j++) {
          const p = (r, q) => {
              const a = (q / n) * 6.2832,
                o = pts[r],
                R = o[1];
              return [Math.cos(a) * R * 0.86, o[0], o[2] + Math.sin(a) * R * 1.12];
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
          for (const k of [0, 1, 2, 0, 2, 3]) H.v(...(p(...(V4[k] as [any, any])) as [any, any, any]), ...(a(V4[k][1]) as [any, any, any]));
        }
    }
    H.look('#2d3337', 0)
      .tube([0, 0.17, -0.028], [0, 0.18, -0.038], 0.01, 0.009, 14)
      .tube([0.016, 0.182, -0.012], [0.016, 0.192, -0.014], 0.007, 0.006, 12)
      .look('#c22a1c', 0)
      .tube([-0.016, 0.18, -0.014], [-0.016, 0.189, -0.017], 0.0065, 0.006, 12)
      .look('#4a5155', 0)
      .tube([0, 0.186, 0.006], [0, 0.196, 0.006], 0.0075, 0.007, 12);
    pipe(
      H.look('#33393d', 0),
      [
        [0, 0.13, 0.018],
        [0, 0.112, 0.034],
        [0, 0.096, 0.026],
      ],
      0.005,
    );
    round(H.look('#1c2022', 4), 0.05, 0.012, 0.055, 0, 0.012, -0.002, 0.005, 2);
    pit.lever(
      H,
      [x, -0.39, z0],
      (m, c) => m.makeRotationFromEuler(new THREE.Euler(-0.1 - c.pitch * 0.045, 0.06, -0.08 + c.roll * 0.045)).setPosition(x, -0.485, z0),
      { tip: '側桿：幾乎不會動，靠施力大小控制。用鍵盤 WASD 或搖桿操作；紅鈕切斷自動駕駛', act: () => sim.do('apOff'), r: 0.06 },
    );
  }
  {
    let Q = con(-1, 0.3, 84, 176, 0.262, '自動駕駛與感測器面板', {});
    Q.box(4, 6, 76, 78, 'AUTOPILOT')
      .toggle(
        24,
        46,
        'ROLL',
        () => ap.on && ap.lat !== 'HDG',
        () => {
          if (!ap.on) return sim.do('ap');
          sim.do(ap.lat === 'HDG' ? 'navMode' : 'hdgMode');
        },
        { on: 'STRG', off: 'HDG', tip: '自動駕駛橫向：沿航路或保持航向' },
      )
      .toggle(
        58,
        46,
        'PITCH',
        () => ap.on,
        () => sim.do('ap'),
        { on: 'ALT HLD', off: 'A/P OFF', id: 'ap', tip: '自動駕駛' },
      )
      .text(42, 76, 'ATT · HDG · ALT', 3)
      .box(4, 94, 76, 76, 'SELECT')
      .knob(22, 122, 8, 'HDG', { turn: (d) => sim.do('selHdg', -d), at: () => ap.sel.hdg, tip: '航向設定' })
      .knob(60, 122, 8, 'ALT', {
        turn: (d) => sim.do('selAlt', -d),
        at: () => ap.sel.alt * 0.01,
        push: () => sim.do('altMode'),
        tip: '高度設定',
      })
      .lcd(22, 142, 26, 10, () => String(Math.round((ap.sel.hdg / DEG + 360) % 360)).padStart(3, '0'))
      .lcd(60, 142, 32, 10, () => String(Math.round(ap.sel.alt / 0.3048 / 100) * 100))
      .key(
        42,
        160,
        '',
        () => ['A/THR', ap.thr ? GREEN : '#737c81'],
        () => sim.do('athr'),
        { w: 30, h: 10, id: 'athr', tip: '自動推力：真機沒有，這裡提供給自動操作與新手' },
      );
    Q = con(-1, -0.115, 170, 150, 0.338, '航電與空調面板');
    Q.box(6, 6, 158, 66, 'AVIONICS POWER').toggle(24, 40, 'MMC', () => s.avionics, flip(s, 'avionics'), {
      id: 'avionics',
      tip: '航電總開關',
    });
    ['ST STA', 'MFD', 'UFC', 'GPS', 'DL'].forEach((t, i) => Q.toggle(48 + i * 17, 40, t, () => s.avionics, null, {}));
    Q.knob(146, 44, 9, 'INS', {
      push: flip(s, 'irsOn'),
      at: () => (s.irsOn ? 0.8 : -0.8),
      legends: [
        ['OFF', -45],
        ['NAV', 45],
      ],
      bar: 1,
      id: 'irs',
      tip: '慣性導航',
    });
    Q.box(6, 82, 92, 62, 'AIR COND')
      .knob(30, 116, 10, 'TEMP', { at: () => 0.2 })
      .knob(74, 116, 10, 'AIR SOURCE', {
        push: () => s.packs.fill(!s.packs[0]),
        at: () => (s.packs[0] ? 0 : -1),
        legends: [
          ['OFF', -58],
          ['NORM', 0],
          ['DUMP', 58],
        ],
        bar: 1,
        id: 'packs',
        tip: '空調與加壓',
      })
      .box(106, 82, 58, 62, 'ANTI ICE')
      .toggle(135, 116, 'ENGINE', () => s.engIce[0], flip(s.engIce, 0), { id: 'engIce', tip: '發動機防冰' });
    Q = con(-1, -0.345, 170, 230, 0.338, '燈光與氧氣面板');
    Q.box(6, 6, 158, 62, 'INT LIGHTING')
      .knob(38, 40, 10, 'PRIMARY', { turn: (d) => (L.panel = clamp(L.panel - d * 0.1, 0, 1)), at: () => L.panel * 4 - 2, tip: '面板亮度' })
      .knob(85, 40, 10, 'FLOOD', {
        turn: (d) => (L.flood = clamp(L.flood - d * 0.1, 0, 1)),
        at: () => L.flood * 4 - 2,
        id: 'flood',
        tip: '泛光燈',
      })
      .knob(132, 40, 10, 'DED', { at: () => 0.6 })
      .box(6, 78, 158, 84, 'OXYGEN')
      .lcd(48, 108, 40, 20, () => '4.6 L', { size: 10, c: '#f2efe2' })
      .toggle(96, 122, 'SUPPLY', () => true, null, {})
      .toggle(122, 122, 'DILUTER', () => true, null, { on: 'NORM', off: '100%' })
      .toggle(148, 122, 'EMER', () => false, null, {})
      .box(6, 172, 158, 52, 'ZEROIZE')
      .toggle(40, 200, 'OFP', () => false, null, {})
      .toggle(120, 200, 'VOICE MSG', () => true, null, {});
  }
  // Canopy switch on the left wall, seat arming lever, and the canopy glass itself
  {
    const Q = pit.panel(60, 46, { x: 0.437, y: -0.3, z: 0.35, t: 0, yaw: 78 }, { bg: BLACK, ppm: 5, name: '座艙罩開關' });
    Q.toggle(
      30,
      26,
      'CANOPY',
      () => s.doorsWant !== 1 && s.doors < 0.5,
      () => {
        if (F().gs > 30) return sim.note('速度太快，座艙罩不能打開', false, 2200);
        const open = s.doors < 0.02;
        s.doorsWant = open ? 1 : 0;
      },
      { on: 'CLOSE', off: 'OPEN', dark: true, id: 'doors', tip: '座艙罩' },
    );
    const A = new Shape();
    round(A.look('#e0b81a', 0), 0.014, 0.014, 0.085, 0, -0.007, 0.03, 0.005, 2);
    pit.lever(A, [0.245, -0.66, 0.05], (m) => m.makeRotationX(s.seat ? 0.05 : -1.1).setPosition(0.245, -0.67, 0.02), {
      tip: '座椅保險：放下是上膛，起飛前要放下',
      act: flip(s, 'seat'),
      id: 'seat',
      r: 0.04,
    });
  }
  canopy(
    pit,
    K ? [0.86, 2.35] : D ? [1.02, 2.96] : [0.72, 2.75],
    K || D ? 0.52 : null,
    D ? '#1c2023' : K ? '#5d6a74' : '#4a5156',
    K ? '#0e1512' : D ? '#0d1318' : '#1c150a',
  );
  if (D) pit.screen(0, -0.236, 0.608, 9, 0.128, 0.104, 480, P.ahead, { rate: 5, bezel: '#2b2f31' });
}
