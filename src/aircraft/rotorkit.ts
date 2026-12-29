// Parts shared by the helicopters other than the Black Hawk: blades, the blur of a turning rotor, a body skinned through
// sections, and everything that moves on one aircraft. Body frame: x left, y up, z nose, metres, origin at the centre of gravity.
import { THREE, DEG, clamp, mix, smooth, Shape } from '../core/core';
import { LOOK, curve, sheet, foil } from './airframe';
import { SMEAR } from './hawk';
import type { Vec } from '../core/domain';
const PI = Math.PI,
  sg = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
export const PAINT = LOOK.hawk;
export const side = (u: number, v: number, p: Vec) => [p[2], p[1]],
  plan = (u: number, v: number, p: Vec) => [p[0], p[2]];
/** Paint for what comes next: 1 left, 0 right; tone 0 body, 0.5 tail; seen from above. */
export const paint = (B: Shape, s: number, tone = 0, above = 0) => B.look([s > 0 ? 1 : 0, tone, above], PAINT);

/** Body through sections: distance forward, half width, bottom, top, height of the widest point, squareness (1 round, small square). */
export class Skin {
  at: any;
  constructor(rows: number[][]) {
    this.at = curve(rows, (r: number) => -r[0]);
  }
  point(z: number, a: number, off = 0): number[] {
    const [, w, b, t, c, e] = this.at(-z),
      s = Math.sin(a),
      k = Math.cos(a);
    return [sg(k, e) * (w + off), c + sg(s, e) * ((s > 0 ? t - c : c - b) + off), z];
  }
  /** Angle round the section at which the skin reaches a height. */
  angle(z: number, y: number) {
    const [, , b, t, c, e] = this.at(-z),
      q = clamp((y - c) / (y > c ? t - c : c - b), -1, 1);
    return Math.asin(sg(q, 1 / e));
  }
  wide(z: number, y: number) {
    return this.point(z, this.angle(z, y))[0];
  }
  top(z: number) {
    return this.at(-z)[3];
  }
  belly(z: number) {
    return this.at(-z)[2];
  }
  roof(z: number, x: number) {
    const [, w, , t, c, e] = this.at(-z),
      k = Math.acos(clamp(Math.abs(x) / w, 0, 1) ** (1 / e));
    return c + (t - c) * Math.sin(k) ** e;
  }
}

/** One blade along +x from its hinge, leading edge toward −z. band: a coloured stripe near the tip [from, to, colour]. */
export function bladeOf(
  o: {
    r0: number;
    r1: number;
    c: number;
    twist: number;
    root?: number;
    sweep?: number;
    tone?: string;
    tip?: [number, string];
    edge?: number;
    square?: boolean;
  },
  N = (n: number) => n,
) {
  const B = new Shape(),
    { r0, r1, c, twist, root = 0.45, sweep = 0, tone = '#25282b', tip, edge = 0.06 } = o,
    L = r1 - r0,
    neck = r0 + L * 0.09;
  const at = (r: number, q: number, f: number) => {
    const t = (r - r0) / L,
      C = c * (r < neck ? mix(root, 1, smooth(r0, neck, r)) : 1) * (1 - (sweep ? 0.35 : 0.04) * smooth(r1 - c * 0.7, r1, r)),
      a = twist * (0.75 - t) * DEG,
      z = (q - 0.27) * C + sweep * smooth(r1 - c * 0.9, r1, r) ** 1.4,
      y = f * foil(clamp(q, 0, 1), 0.105) * C;
    return [r, y * Math.cos(a) - z * Math.sin(a) - 0.0085 * L * t * t, z * Math.cos(a) + y * Math.sin(a)];
  };
  const parts: any[] = tip
    ? [
        [r0, tip[0], tone],
        [tip[0], r1, tip[1]],
      ]
    : [[r0, r1, tone]];
  for (const f of [1, -1])
    for (const [a, b, l] of parts) {
      const n = Math.max(3, Math.round((b - a) * 4));
      B.look(l, 0);
      sheet(B, N(12), n, (u, v) => at(mix(a, b, v), edge + (1 - edge) * u, f));
      B.look('#8a9093', 13);
      sheet(B, 4, n, (u, v) => at(mix(a, b, v), edge * u * u, f));
    }
  B.look(parts[parts.length - 1][2], 0);
  sheet(B, N(8), 1, (u, v) => at(r1, u, v * 2 - 1));
  return B;
}
/** What the eye sees of a turning rotor of n blades: a fan behind each blade, in layers. flat: around y with one metre of cone, otherwise around x. */
export function smearOf(
  n: number,
  r0: number,
  r1: number,
  w: number,
  flat: boolean,
  { tone = '#1d2022', tip = null as string | null, bands = null as null | [number, string][], kind = 3 } = {},
) {
  const B = new Shape(),
    rings: any[] = [];
  if (bands) {
    let a = r0;
    for (const [b, l] of bands) {
      rings.push([a, b, l]);
      a = b;
    }
  } else rings.push([r0, r1 * (tip ? 0.95 : 1), tone], ...(tip ? [[r1 * 0.95, r1, tip]] : []));
  for (let i = 0; i < n; i++)
    for (const q of [1, -1])
      for (const [k, o] of [
        [PI / n / w, -0.004],
        [1, 0],
        [0.62, 0.004],
        [0.3, 0.008],
      ])
        for (const [a, b, l] of rings) {
          B.look(l, kind);
          sheet(B, Math.max(3, Math.round(w * k * 14)), flat ? 4 : 2, (u, v) => {
            const t = (i * 2 * PI) / n + (u - 0.5) * q * w * k,
              r = mix(a, b, v);
            return flat ? [Math.cos(t) * r, r / r1 + o, -Math.sin(t) * r] : [o, Math.cos(t) * r, Math.sin(t) * r];
          });
        }
  return B;
}
/** Tail rotor blade set in the plane across x. angles: where each blade stands. */
export function tailOf(angles: number[], r: number, c: number, r0: number, bands: [number, string][], N = (n: number) => n) {
  const B = new Shape();
  for (const g of angles) {
    B.push(0, 0, 0, 0, g);
    let a = r0;
    for (const [b, l] of bands) {
      const a0 = a;
      B.look(l, 0);
      for (const f of [1, -1])
        sheet(B, N(8), 4, (u, v) => {
          const q = mix(a0, b, v),
            C = c * smooth(r0 - 0.04, r0 + 0.12, q),
            t = (9 - (q / r) * 7) * DEG,
            z = (u - 0.3) * C,
            x = f * foil(u, 0.1) * C;
          return [x * Math.cos(t) + z * Math.sin(t), q, z * Math.cos(t)];
        });
      a = b;
    }
    B.pop();
  }
  return B;
}
/** Tyre with its hub, turning about x. */
export function tyreOf(R: number, w: number, hub = '#d4d8d8') {
  const S = new Shape(),
    Q = [
      [-0.5, 0.6],
      [-0.5, 0.8],
      [-0.42, 0.93],
      [-0.25, 0.99],
      [0, 1],
      [0.25, 0.99],
      [0.42, 0.93],
      [0.5, 0.8],
      [0.5, 0.6],
    ],
    M = [
      [0.45, 0.61],
      [0.36, 0.5],
      [0.2, 0.3],
      [0.28, 0.02],
    ];
  for (const [q, l, k] of [
    [Q, '#1c1d1f', 3],
    [M, hub, 0],
    [M.map(([a, b]) => [-a, b]), hub, 0],
  ] as any[]) {
    S.look(l, k);
    sheet(S, 26, q.length - 1, (u, v) => {
      const t = Math.min(q.length - 1.0001, v * (q.length - 1)),
        i = Math.floor(t),
        j = t - i,
        a = u * PI * 2;
      return [
        mix(q[i][0], q[i + 1][0], j) * w,
        Math.cos(a) * mix(q[i][1], q[i + 1][1], j) * R,
        Math.sin(a) * mix(q[i][1], q[i + 1][1], j) * R,
      ];
    });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    for (const e of [1, -1])
      S.look('#54595c', 0).tube(
        [e * w * 0.2, Math.cos(a) * R * 0.38, Math.sin(a) * R * 0.38],
        [e * w * 0.34, Math.cos(a) * R * 0.38, Math.sin(a) * R * 0.38],
        R * 0.05,
        R * 0.05,
        6,
      );
  }
  return S;
}
/** A fin or tailplane through [height or distance out, leading edge, trailing edge] stations. */
export function finOf(
  B: Shape,
  rows: number[][],
  k: number,
  put: (d: number, off: number, z: number) => number[],
  faces: (f: number) => any,
  uv: any,
  N: (n: number) => number,
  cut = 1,
) {
  const S = curve(rows, (r: number) => r[0]),
    a0 = rows[0][0],
    a1 = rows[rows.length - 1][0];
  for (const f of [1, -1]) {
    faces(f);
    sheet(
      B,
      N(16),
      N(18),
      (u, v) => {
        const d = mix(a0, a1, v),
          [, le, te] = S(d),
          c = le - te,
          q = u * u * cut;
        return put(d, f * foil(q, k) * c * Math.sqrt(1 - clamp((v - 0.965) / 0.035, 0, 1) ** 2 * 0.95), le - q * c);
      },
      uv,
    );
  }
}

export type Turning = {
  at: number[];
  tilt: number;
  n: number;
  hinge: number;
  r: number;
  blade: any;
  hub: any;
  smear: any;
  dir?: number;
  phase?: number;
  level?: number;
};
/** Everything that moves on one aircraft: rotors, wheels, tail rotor, panes of glass. */
export class Rig {
  a: any;
  rotors: any[];
  tail: any;
  tailSmear: any;
  legs: any[];
  glass: any;
  extra: any[];
  constructor(a) {
    this.a = a;
    const m = a.m,
      blur = (g, k: number) => {
        const p = a.part(g, { cast: false, blend: SMEAR(k) });
        p.mesh.renderOrder = 9;
        return p;
      };
    this.rotors = m.rotors.map((q: Turning) => ({
      ...q,
      hub: a.part(q.hub),
      blades: Array.from({ length: q.n }, () => a.part(q.blade)),
      smear: blur(q.smear, 0.15),
    }));
    if (m.tail) {
      this.tail = a.part(m.tail.geo);
      this.tailSmear = blur(m.tail.smear, 0.12);
    }
    this.legs = (m.legs ?? []).map((l) => ({ ...l, leg: l.geo && a.part(l.geo), wheel: a.part(l.wheel) }));
    this.extra = (m.extra ?? []).map((q) => ({ ...q, part: a.part(q.geo) }));
    if (m.glass) {
      this.glass = a.part(m.glass, {
        cast: false,
        blend: {
          transparent: true,
          forceSinglePass: false,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendEquation: THREE.AddEquation,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.ConstantAlphaFactor,
          blendAlpha: 0.66,
          blendSrcAlpha: THREE.ZeroFactor,
          blendDstAlpha: THREE.OneFactor,
        },
      });
      this.glass.mesh.renderOrder = 8;
    }
  }
  show() {}
  pose(B, f) {
    const M = new THREE.Matrix4(),
      R = new THREE.Matrix4(),
      a = this.a,
      T = a.type,
      m = a.m,
      put = (p, q: THREE.Matrix4) => p.model.multiplyMatrices(B, q),
      nr = f.nr ?? (f.engines?.[0]?.n1 > 0.3 ? 1 : 0),
      az = f.azimuth ?? (f.time ?? 0) * 27 * nr,
      c = f.controls ?? {},
      set = (p, on: boolean, keep?: boolean) => {
        p.off = !on && !keep;
        p.mesh.visible = a.visible && on;
        if (p.cast) p.cast.visible = a.visible && (on || keep);
      };
    this.glass?.model.copy(B);
    const spin = -(f.spin ?? 0),
      fast = nr > 0.34,
      lift = (f.coning ?? 0) * clamp(nr * nr, 0, 1);
    for (const L of this.legs) {
      const press = (L.nose ? f.press?.[2] : f.press?.[L.i ?? 0]) ?? (f.onGround ? T.give : 0);
      M.makeTranslation(L.x, T.groundY + L.R + Math.min(press, 0.3) * (L.nose ? 0.5 : 1), L.z);
      if (L.steer) M.multiply(R.makeRotationY(f.onGround ? clamp((c.yaw ?? 0) * -0.6, -0.6, 0.6) : 0));
      if (L.leg) put(L.leg, M);
      M.multiply(R.makeTranslation(L.dx ?? 0, 0, 0)).multiply(R.makeRotationX((spin * (T.tyre?.[0] ?? L.R)) / L.R));
      put(L.wheel, M);
    }
    for (const q of this.rotors) {
      const d = q.dir ?? 1,
        cone = lift * (q.lift ?? 1) - (q.sag ?? 0.03) * (1 - clamp(nr * 1.6, 0, 1)),
        H = new THREE.Matrix4().makeTranslation(q.at[0], q.at[1], q.at[2]).multiply(R.makeRotationX(q.tilt * DEG)),
        disc = H.clone().multiply(
          R.makeRotationFromEuler(new THREE.Euler(-(c.pitch ?? 0) * 0.055 * (q.own ?? 1), 0, (c.roll ?? 0) * -0.045)),
        ),
        t = d * az + (q.phase ?? 0);
      if (d < 0) {
        disc.multiply(R.makeScale(1, 1, 1));
      }
      M.copy(q.teeter ? disc : H).multiply(R.makeRotationY(t));
      put(q.hub, M);
      q.blades.forEach((b, i: number) => {
        M.copy(disc)
          .multiply(R.makeRotationY(t + (i * 2 * PI) / q.n))
          .multiply(R.makeTranslation(q.hinge, 0, 0))
          .multiply(R.makeRotationZ(cone));
        if (d < 0) M.multiply(R.makeScale(1, 1, -1));
        put(b, M);
        set(b, !fast, true);
      });
      M.copy(disc)
        .multiply(R.makeRotationY(t))
        .multiply(R.makeScale(1, Math.max(0.02, cone * q.r), 1));
      put(q.smear, M);
      set(q.smear, fast);
    }
    if (this.tail) {
      const q = m.tail;
      M.makeTranslation(q.at[0], q.at[1], q.at[2])
        .multiply(R.makeRotationZ((q.cant ?? 0) * DEG))
        .multiply(R.makeRotationX(az * q.ratio));
      put(this.tail, M);
      set(this.tail, nr < 0.12);
      put(this.tailSmear, M);
      set(this.tailSmear, nr >= 0.12);
    }
    for (const e of this.extra) {
      M.identity();
      e.pose?.(M, f, T);
      put(e.part, M);
    }
  }
  dispose() {}
}
/** Lettering for the sides, one word over another. */
export { texture } from '../core/core';
/** Two lines of lettering for the side of a helicopter, as a texture. */
export function letters(top: string, low: string) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#f00';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 118px "Helvetica Neue", Arial, sans-serif';
  g.letterSpacing = '14px';
  g.fillText(top, 512, 68, 980);
  g.fillText(low, 512, 196, 980);
  return c;
}
