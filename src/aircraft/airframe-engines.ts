// Engine nacelles and pylons.

import { curve, LOOK, sheet, face, on } from './airframe';
import { Shape, clamp, mix } from '../core/core';
import type { AircraftType } from '../core/domain';
import { aftPod } from './fine';

/** Nacelles, core, plug and pylon. */
export function pods(B: Shape, type: AircraftType, G, S, lite: boolean) {
  const F = G.F,
    n = S(44),
    out = [0.29, 0.35, 0.44];
  if (F.aft) return tailPods(B, type, G, S, lite);
  for (const [x, y, z, R, q0] of type.pods) {
    const r = Math.max(q0, R * 0.82);
    const w = G.station(Math.abs(x)),
      zl = z + R * 1.02,
      za = z - R * 1.95,
      flat = F.flat ?? 1,
      ring = (rad: number, zz: number, a: number, drop = 0) => {
        const sy = Math.sin(a),
          k = sy < 0 ? 1 - (1 - flat) * clamp((zz - (z - R)) / (R * 1.6), 0, 1) * Math.abs(sy) ** 0.8 : 1;
        return [x + Math.cos(a) * rad * (sy < 0 ? 1 + (1 - flat) * 0.35 * Math.abs(sy) : 1), y + sy * rad * k - drop, zz];
      };
    const cowl = [
        [0, 0.9],
        [0.018, 0.955],
        [0.05, 0.99],
        [0.12, 1.03],
        [0.24, 1.06],
        [0.42, 1.06],
        [0.62, 1.02],
        [0.8, 0.945],
        [1, 0.835],
      ],
      prof = curve(
        cowl.map(([v, q]) => [v, q * R]),
        (q) => q[0],
      ),
      Z = (v: number) => zl - (zl - za) * v;
    B.look([0, 0, 0], LOOK.chrome);
    sheet(B, n, S(8), (u, v) => ring(prof(v * 0.055)[1], Z(v * 0.055), u * Math.PI * 2)); // lip
    B.look([0.25, 0.75, 0], LOOK.hull);
    sheet(
      B,
      n,
      S(18),
      (u, v) => {
        const a = u * Math.PI * 2,
          t = 0.055 + 0.945 * v,
          saw = F.chevron && v > 0.9 ? ((v - 0.9) / 0.1) * Math.abs(((u * 18) % 1) * 2 - 1) * 0.2 * R : 0;
        return ring(prof(t)[1], Z(t) - saw + (F.chevron ? (v > 0.9 ? (0.1 * R * (v - 0.9)) / 0.1 : 0) : 0), a);
      },
      (u, v) => [Z(v), u * 6.2832 * R],
    );
    const inn = curve(
      [
        [0, 0.9 * R],
        [0.12, 0.862 * R],
        [0.45, r * 1.0],
        [1, r * 1.02],
      ],
      (q) => q[0],
    );
    B.look([0, 0, 0], LOOK.chrome);
    sheet(B, n, 3, (u, v) => ring(inn(v * 0.2)[1], zl - v * 0.2 * R * 0.75, u * Math.PI * 2));
    B.look('#8d9499', 0);
    sheet(B, n, 5, (u, v) => ring(inn(0.2 + v * 0.8)[1], zl - (0.2 + v * 0.8) * R * 0.75, u * Math.PI * 2)); // inlet barrel
    B.look('#34393d', 0);
    sheet(B, n, 3, (u, v) => ring(mix(0.8, 0.86, v) * R, za + 0.02 + v * R * 0.8, u * Math.PI * 2)); // inside of the bypass duct
    B.look('#17191b', 3);
    sheet(B, n, 1, (u, v) => ring(mix(0.5, 0.86, v) * R, za + R * 0.72, u * Math.PI * 2));
    const core = curve(
        [
          [0, 0.6 * R],
          [0.35, 0.62 * R],
          [0.7, 0.5 * R],
          [1, 0.36 * R],
        ],
        (q) => q[0],
      ),
      zc = za + R * 0.72,
      len = R * 1.55;
    B.look('#a9a49b', 1.0 * 0);
    sheet(B, n, S(10), (u, v) => ring(core(v)[1], zc - v * len, u * Math.PI * 2));
    B.look('#6b6259', 0);
    sheet(B, n, 2, (u, v) => ring(mix(0.36, 0.31, v) * R, zc - len + v * R * 0.18, u * Math.PI * 2));
    B.look('#141414', 3);
    sheet(B, n, 1, (u, v) => ring(mix(0.05, 0.33, v) * R, zc - len + R * 0.18, u * Math.PI * 2));
    B.look('#7a6f64', 0);
    sheet(B, S(24), S(8), (u, v) =>
      ring(0.24 * R * Math.cos((v * Math.PI) / 2) ** 0.9 + 0.005, zc - len + R * 0.2 - v * R * 0.72, u * Math.PI * 2),
    ); // plug

    // Pylon: from the top of the cowl back under the wing
    const d = w.le - w.te;
    B.look([0.25, 0.75, 0], LOOK.hull);
    for (const f of [1, -1])
      sheet(
        B,
        S(18),
        S(6),
        (u, v) => {
          const zz = mix(z + R * 0.35, w.le - d * 0.52, u),
            under =
              zz > w.le
                ? w.y +
                  0.02 * d +
                  face(0, w.k, -1) * d -
                  0.02 -
                  Math.max(0, (zz - w.le) / (z + R * 0.35 - w.le)) ** 1.6 * Math.max(0, w.y - y - R * 1.05)
                : on(w, clamp((w.le - zz) / d, 0, 1), -1)[1] + 0.05,
            vv = clamp((zl - zz) / (zl - za), 0, 1),
            low =
              zz > za ? y + prof(vv)[1] * 0.93 : y + R * mix(0.72, 1.05, clamp((za - zz) / (R * 2.2), 0, 1)) + Math.max(0, za - zz) * 0.05,
            th = R * 0.17 * Math.sin(Math.PI * clamp(u, 0, 1) ** 0.6) ** 0.6 * (0.6 + 0.4 * v);
          return [x + f * th, mix(Math.min(low, under), under, v), zz];
        },
        (u, v, p) => [p[2], 0],
      );
    if (!lite) {
      const s = x > 0 ? -1 : 1,
        a = Math.PI / 2 - s * 0.62;
      B.look([0.25, 0.75, 0], LOOK.hull);
      for (const f of [1, -1])
        sheet(
          B,
          12,
          2,
          (u, v) => {
            const zz = z + R * 0.4 - u * R * 0.85,
              h = R * 0.155 * v * Math.min(u / 0.72, 1) ** 0.85 * clamp((1 - u) / 0.12, 0, 1) ** 0.5,
              p = ring(prof((zl - zz) / (zl - za))[1] - 0.01 + h, zz, a);
            return [p[0] + f * 0.007 * (1 - v * 0.6), p[1], p[2]];
          },
          (u, v, p) => [p[2], 0],
        );
    }
  }
}
/** Turboprop: nacelles hung under a high wing with intake, exhaust and tail; the fairing that joins wing and cabin; and the bullet on the tailplane. */
/** Engines on short pylons at the tail: long ducts with one round nozzle, the mixer inside. */
function tailPods(B: Shape, type: AircraftType, G, S, lite: boolean) {
  for (const pod of type.pods) aftPod(B, G, S, lite, pod, curve);
}
/** Every engine of an airliner with its pylon. */
export function nacelles(B: Shape, type: AircraftType, G, S, lite: boolean) {
  const sg = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e,
    loft = (T: number[][], x: number, s: number, tone: number, n = 30, m = 40, e = 0.72) => {
      const C = curve(T, (r: number) => -r[0]),
        z0 = T[0][0],
        z1 = T[T.length - 1][0];
      B.look([s > 0 ? 1 : 0, tone, 0], LOOK.hull);
      sheet(
        B,
        S(n),
        S(m),
        (u, v) => {
          const z = mix(z0, z1, v),
            [, w, b, t] = C(-z),
            a = u * Math.PI * 2,
            c = (b + t) / 2;
          return [x + sg(Math.cos(a), e) * w, c + (sg(Math.sin(a), e) * (t - b)) / 2, z];
        },
        (u, v, p) => [p[2], u * 2.8],
      );
      return C;
    };
  const ROW = [
    [3.16, 0.29, 0.7, 1.25],
    [3.1, 0.34, 0.6, 1.29],
    [2.85, 0.41, 0.43, 1.35],
    [2.3, 0.46, 0.28, 1.41],
    [1.5, 0.49, 0.24, 1.47],
    [0.6, 0.49, 0.28, 1.5],
    [-0.6, 0.47, 0.44, 1.46],
    [-1.7, 0.38, 0.7, 1.4],
    [-2.45, 0.22, 0.96, 1.33],
    [-2.85, 0.05, 1.14, 1.24],
  ];
  for (const [x] of type.pods) {
    const s = x > 0 ? 1 : -1;
    loft(ROW, x, s, 0.25);
    B.look('#15181a', 3);
    sheet(B, S(24), 1, (u, v) => {
      const a = u * 6.2832;
      return [x + Math.cos(a) * 0.292 * v, 0.975 + Math.sin(a) * 0.278 * v, 3.155];
    });
    // Intake under the spinner, its lip, oil cooler door and the cooling slots
    B.look('#c9ced1', 13);
    sheet(B, S(24), 3, (u, v) => {
      const a = u * 6.2832,
        k = 1 + v * 0.16;
      return [x + sg(Math.cos(a), 0.7) * 0.215 * k, 0.515 + sg(Math.sin(a), 0.7) * 0.105 * k, 3.13 - v * 0.09];
    });
    B.look('#0b0d0e', 3);
    sheet(B, S(24), 1, (u, v) => {
      const a = u * 6.2832;
      return [x + sg(Math.cos(a), 0.7) * 0.215 * v, 0.515 + sg(Math.sin(a), 0.7) * 0.105 * v, 3.128 - (1 - v) * 0.05];
    });
    B.look([s > 0 ? 1 : 0, 0.25, 0], LOOK.hull);
    sheet(
      B,
      S(24),
      S(8),
      (u, v) => {
        const a = u * 6.2832,
          k = mix(1.16, 1.24, v);
        return [
          x + sg(Math.cos(a), 0.7) * 0.215 * k,
          mix(0.515, 0.44, v) + sg(Math.sin(a), 0.7) * 0.105 * mix(1.16, 1.9, v),
          mix(3.04, 2.1, v),
        ];
      },
      () => [2.5, 0.4],
    );
    if (!lite) {
      B.look('#22272a', 0);
      for (const q of [1, -1])
        for (let i = 0; i < 4; i++) B.tube([x + q * 0.487, 0.72, 1.7 - i * 0.09], [x + q * 0.487, 0.86, 1.66 - i * 0.09], 0.012, 0.012, 6);
    }
    // Exhaust on the outboard side, behind the wing's front spar
    B.look('#7c736a', 13)
      .tube([x + s * 0.4, 0.98, 0.35], [x + s * 0.62, 0.99, -0.42], 0.17, 0.155, 22, false)
      .look('#1a1614', 3)
      .tube([x + s * 0.6, 0.99, -0.33], [x + s * 0.61, 0.99, -0.36], 0.148, 0.148, 22)
      .look('#564b43', 0)
      .tube([x + s * 0.4, 0.98, 0.35], [x + s * 0.3, 0.97, 0.62], 0.17, 0.1, 22);
  }
  // Fairing over the cabin roof, from ahead of the wing to behind it
  B.look([1, 0.25, 0], LOOK.hull);
  sheet(
    B,
    S(26),
    S(34),
    (u, v) => {
      const z = mix(3.1, -4.6, v),
        k = Math.sin(Math.PI * v ** 0.86) ** 0.55,
        a = u * Math.PI,
        w = 1.12 * k + 0.02;
      return [sg(Math.cos(a), 0.8) * w, 1.26 + Math.sin(a) ** 0.62 * (0.16 + 0.4 * k), z];
    },
    (u, v, p) => [p[2], 1.4],
  );
  // Bullet where fin and tailplane meet
  B.look([1, 0.5, 0], LOOK.hull);
  sheet(
    B,
    S(20),
    S(20),
    (u, v) => {
      const r = Math.sin(Math.PI * v ** 0.75) ** 0.6,
        a = u * 6.2832;
      return [Math.cos(a) * 0.15 * r, 5.45 + Math.sin(a) * 0.19 * r, mix(-11.9, -14.75, v)];
    },
    (u, v, p) => [p[2], p[1]],
  );
}
