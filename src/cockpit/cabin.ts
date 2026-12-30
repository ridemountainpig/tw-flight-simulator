// Light inside the flight deck, rounded shapes and the fittings around the panels.
import { THREE, V, DEG, Shape, texture, OVER } from '../core/core';
import { ceiling, inward } from './windows';
import type { Windows } from './windows';
import type { Cockpit } from './cockpit';
import { tr } from '../core/lang';

type P3 = number[];
const GRID0 = [-1.4, -1.35, -1.4],
  CELL = 0.044,
  CELLS = [64, 48, 72];
/** Which cells of the cabin are filled. Read at several sizes it tells how much sky each corner sees. */
export function filled(shapes: Shape[], placed: { shape: Shape; at: number[][] }[] = [], LOW = GRID0, N = CELLS) {
  const data = new Uint8Array(N[0] * N[1] * N[2]),
    put = (x: number, y: number, z: number) => {
      const i = Math.floor((x - LOW[0]) / CELL),
        j = Math.floor((y - LOW[1]) / CELL),
        k = Math.floor((z - LOW[2]) / CELL);
      if (i > 0 && j > 0 && k > 0 && i < N[0] - 1 && j < N[1] - 1 && k < N[2] - 1) data[i + N[0] * (j + N[1] * k)] = 255;
    };
  for (const { shape, at } of [...shapes.map((shape) => ({ shape, at: [[0, 0, 0]] })), ...placed])
    for (const [ox, oy, oz] of at) {
      const p = shape.p;
      for (let t = 0; t < p.length; t += 9) {
        const ux = p[t + 3] - p[t],
          uy = p[t + 4] - p[t + 1],
          uz = p[t + 5] - p[t + 2],
          wx = p[t + 6] - p[t],
          wy = p[t + 7] - p[t + 1],
          wz = p[t + 8] - p[t + 2],
          n = Math.min(80, Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(wx, wy, wz)) / (CELL * 0.7))));
        for (let a = 0; a <= n; a++)
          for (let b = 0; b <= n - a; b++) {
            const q = a / n,
              r = b / n;
            put(p[t] + ux * q + wx * r + ox, p[t + 1] + uy * q + wy * r + oy, p[t + 2] + uz * q + wz * r + oz);
          }
      }
    }
  const o = new THREE.Data3DTexture(data, N[0], N[1], N[2]);
  o.format = THREE.RedFormat;
  o.type = THREE.UnsignedByteType;
  o.minFilter = THREE.LinearMipmapLinearFilter;
  o.magFilter = THREE.LinearFilter;
  o.generateMipmaps = true;
  o.unpackAlignment = 1;
  o.needsUpdate = true;
  return o;
}
export const GRID = { low: V(...GRID0), size: V(...CELLS).multiplyScalar(CELL) };

/** The sun through the windows, with the true shadow of every post, seat and lever. */
export class Sunbeam {
  r: any;
  rt: THREE.WebGLRenderTarget<THREE.Texture>;
  blank: THREE.WebGLRenderTarget<THREE.Texture>;
  last: THREE.Vector3;
  age: number;
  scene: any;
  constructor(r, n = 2048) {
    this.r = r;
    const make = (k: number) => {
      const rt = new THREE.WebGLRenderTarget(k, k, { depthTexture: new THREE.DepthTexture(k, k, THREE.UnsignedIntType) });
      rt.depthTexture.compareFunction = THREE.LessEqualCompare;
      rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.LinearFilter;
      r.initRenderTarget(rt);
      return rt;
    };
    this.rt = make(n);
    this.blank = make(4);
    this.last = V();
    this.age = 99;
  }
  get map() {
    return this.rt.depthTexture;
  }
  draw(scene, u, near) {
    const s = u.uSunLocal.value;
    if (this.scene === scene && this.age++ < 12 && this.last.distanceToSquared(s) < 1e-6) return;
    this.age = 0;
    this.last.copy(s);
    this.scene = scene;
    const z = s.clone().normalize(),
      x = V(0, 1, 0).cross(z);
    if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
    x.normalize();
    const y = z.clone().cross(x),
      c = V(0, -0.35, 0.1),
      H = 1.8,
      D = 4,
      m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(c).invert();
    u.uSunM.value.makeScale(1 / H, 1 / H, -1 / D).multiply(m);
    const off = [];
    scene.traverse((o) => {
      if (o.isMesh && o.userData.clear && o.visible) {
        o.visible = false;
        off.push(o);
      }
    });
    u.uPass.value = 1;
    u.uSunMap.value = this.blank.depthTexture;
    this.r.setRenderTarget(this.rt);
    this.r.clear();
    this.r.render(scene, near);
    this.r.setRenderTarget(null);
    u.uPass.value = 0;
    u.uSunMap.value = this.map;
    for (const o of off) o.visible = true;
  }
}

/** Box with rounded edges and smooth normals, centred on x, z and standing on y. */
export function round(B: Shape, w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0.01, seg = 2, taper = 1) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const H = [w / 2, h / 2, d / 2],
    cy = y + h / 2,
    line = (a: number) => {
      const o = [];
      for (let i = 0; i <= seg; i++) o.push(-a + r * (1 - Math.tan(((1 - i / seg) * Math.PI) / 4)));
      return [...o, ...[...o].reverse().map((v) => -v)];
    };
  const at = (q: number[]) => {
    const c = q.map((v, i) => Math.max(-(H[i] - r), Math.min(H[i] - r, v))),
      n = q.map((v, i) => v - c[i]),
      l = Math.hypot(...n) || 1;
    const p = c.map((v, i) => v + (n[i] / l) * r),
      k = 1 - ((1 - taper) * (p[1] + H[1])) / (2 * H[1]);
    return [p[0] * k + x, p[1] + cy, p[2] * k + z, n[0] / l, n[1] / l, n[2] / l];
  };
  for (const [a, b, c] of [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
  ])
    for (const s of [1, -1]) {
      const U = line(H[a]),
        W = line(H[b]),
        P = U.map((u) =>
          W.map((v) => {
            const q = [0, 0, 0];
            q[a] = u;
            q[b] = v;
            q[c] = s * H[c];
            return [...at(q), u, v];
          }),
        );
      for (let i = 0; i < U.length - 1; i++)
        for (let j = 0; j < W.length - 1; j++) {
          const q = [P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1]];
          if (s < 0) q.reverse();
          for (const k of [0, 1, 2, 0, 2, 3]) B.v(...(q[k] as [any, any, any, any, any, any, any, any]));
        }
    }
  return B;
}
/** Bent rod through points. */
export function pipe(B: Shape, pts, r: number, { sides = 10, steps = 6 }: { sides?: number; steps?: number } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))),
    n = (pts.length - 1) * steps,
    q = c.getPoints(n);
  for (let i = 0; i < n; i++) B.tube(q[i].toArray(), q[i + 1].toArray(), r, r, sides, i === 0 || i === n - 1);
  return B;
}
/** Slim frame standing proud of a panel: x right, y up, z towards the pilot. */
export function rim(B: Shape, w: number, h: number, e: number, z: number, d: number, r = 0.003) {
  round(B, w + e * 2, e, d, 0, h / 2, z + d / 2, r, 1);
  round(B, w + e * 2, e, d, 0, -h / 2 - e, z + d / 2, r, 1);
  round(B, e, h, d, -w / 2 - e / 2, -h / 2, z + d / 2, r, 1);
  round(B, e, h, d, w / 2 + e / 2, -h / 2, z + d / 2, r, 1);
  return B;
}
/** One panel screw. */
export function screw(B: Shape, x: number, y: number, z: number, r = 0.0026) {
  B.look('#8d9498', 1)
    .tube([x, y, z], [x, y, z + 0.0012], r, r * 0.8, 10)
    .look('#1b1e20', 0)
    .box(r * 1.5, 0.0006, 0.0003, x, y - 0.0003, z + 0.0013);
  return B;
}

/** Window post with a rounded inner face and rubber along the glass. */
export function post(B: Shape, a: number[], b: number[], w: number, d: number, c: string, front = false, flat = 0.62) {
  const A = V(...a),
    E = V(...b),
    dir = E.clone().sub(A).normalize(),
    out = V(A.x, 0, A.z).normalize(),
    side = dir.clone().cross(out).normalize(),
    n = 12;
  B.look(c, 7);
  const prof = (i: number) => {
      const t = (i / n) * Math.PI,
        u = -Math.cos(t),
        v = Math.sin(t),
        k = flat;
      return {
        u: Math.sign(u) * Math.abs(u) ** k * w,
        v: -(v ** k) * d + 0.008,
        nu: (Math.sign(u) * Math.abs(u) ** (2 - k)) / w,
        nv: -(v ** (2 - k)) / d,
      };
    },
    P = (e: THREE.Vector3, q: { u: number; v: number; nu: number; nv: number }) => [
      e.x + side.x * q.u + out.x * q.v,
      e.y + side.y * q.u + out.y * q.v,
      e.z + side.z * q.u + out.z * q.v,
    ],
    M = (q: { u: number; v: number; nu: number; nv: number }) => {
      const m = side.clone().multiplyScalar(q.nu).addScaledVector(out, q.nv).normalize();
      return m.toArray();
    },
    L = E.distanceTo(A);
  for (let i = 0; i < n; i++) {
    const p = prof(i),
      q = prof(i + 1),
      f = [
        [P(A, p), M(p), 0, 0],
        [P(A, q), M(q), 0, 0],
        [P(E, q), M(q), 0, L],
        [P(E, p), M(p), 0, L],
      ];
    for (const k of [0, 1, 2, 0, 2, 3])
      B.v(...(f[k][0] as [any, any, any]), ...(f[k][1] as [any, any, any]), f[k][2] as any, f[k][3] as any);
  }
  B.look('#101213', 0);
  for (const s of [1, -1]) {
    if (front && side.z * s < 0) continue;
    const o = side
      .clone()
      .multiplyScalar(s * w)
      .addScaledVector(out, 0.004);
    B.tube(A.clone().add(o).toArray(), E.clone().add(o).toArray(), 0.0065, 0.0065, 8, false);
  }
}
/** Pilot's seat: sheepskin cushions, wings, armrests, five point belts and rails. */
export function seat(
  B: Shape,
  x: number,
  z: number,
  cloth = '#3a444b',
  small = false,
  o: { shell: string; fleece: boolean; head?: string } | null = null,
) {
  if (o) return crew(B, x, z, cloth, o);
  round(B.look('#2a2f33', 0), 0.44, 0.05, 0.46, x, -0.99, z + 0.2, 0.02);
  round(B.look(cloth, 8), 0.45, 0.11, 0.48, x, -0.95, z + 0.2, 0.05, 3);
  for (const s of [1, -1]) round(B, 0.09, 0.13, 0.42, x + s * 0.2, -0.935, z + 0.2, 0.04, 2);
  round(B, 0.44, 0.62, 0.11, x, -0.85, z - 0.12, 0.05, 3, 0.88);
  for (const s of [1, -1]) round(B, 0.09, 0.5, 0.15, x + s * 0.19, -0.82, z - 0.1, 0.045, 2, 0.92);
  round(B, 0.27, 0.17, 0.1, x, -0.21, z - 0.12, 0.045, 3);
  B.look('#8b9296', 1);
  for (const s of [1, -1]) B.tube([x + s * 0.06, -0.3, z - 0.13], [x + s * 0.06, -0.18, z - 0.13], 0.008, 0.008, 8, false);
  round(B.look('#33393d', 0), 0.32, 0.2, 0.34, x, -1.22, z + 0.2, 0.03);
  if (!small)
    for (const s of [1, -1]) {
      round(B.look('#1c2124', 4), 0.062, 0.05, 0.33, x + s * 0.275, -0.7, z + 0.15, 0.022, 2);
      B.look('#6f777b', 1).tube([x + s * 0.27, -0.68, z - 0.05], [x + s * 0.24, -0.85, z - 0.09], 0.012, 0.012, 8);
    }
  B.look('#6d7478', 1);
  for (const s of [1, -1]) B.box(0.03, 0.015, 0.95, x + s * 0.13, -1.235, z + 0.15);
  B.look('#59646b', 9);
  for (const s of [1, -1]) {
    B.quad(
      [x + s * 0.1 - 0.022, -0.86, z - 0.05],
      [x + s * 0.1 + 0.022, -0.86, z - 0.05],
      [x + s * 0.075 + 0.022, -0.27, z - 0.058],
      [x + s * 0.075 - 0.022, -0.27, z - 0.058],
    );
    B.quad(
      [x + s * 0.22 - 0.02, -0.832, z + 0.06],
      [x + s * 0.22 + 0.02, -0.832, z + 0.02],
      [x + s * 0.03 + 0.0, -0.834, z + 0.12],
      [x + s * 0.03, -0.834, z + 0.16],
    );
  }
  B.look('#b9bfc2', 1)
    .tube([x, -0.835, z + 0.14], [x, -0.82, z + 0.14], 0.026, 0.022, 16)
    .look('#a82a20', 0)
    .tube([x, -0.82, z + 0.14], [x, -0.816, z + 0.14], 0.012, 0.012, 12);
}
/** Airliner crew seat: a hard shell with side wings, a cushion cut out for the column, fold-up armrests, headrest on two posts, five point belts, pedestal on floor rails. */
function crew(
  B: Shape,
  x: number,
  z: number,
  cloth: string,
  { shell, fleece, head = cloth }: { shell: string; fleece: boolean; head?: string },
) {
  const soft = 8,
    dark = '#1d2023',
    side = Math.sign(x) || 1;
  // cushion: a rear block and two thigh pads with a gap between them
  round(B.look(shell, 0), 0.5, 0.06, 0.52, x, -0.99, z + 0.19, 0.025, 2);
  round(B.look(cloth, soft), 0.47, 0.12, 0.33, x, -0.95, z + 0.1, 0.05, 3);
  for (const s of [1, -1]) {
    round(B, 0.2, 0.115, 0.26, x + s * 0.135, -0.95, z + 0.36, 0.05, 3);
    round(B, 0.085, 0.15, 0.44, x + s * 0.21, -0.945, z + 0.17, 0.04, 3);
  }
  // backrest leaning back a little, bolsters, headrest, the shell behind it
  B.push(x, -0.88, z - 0.04, 0, -0.14);
  round(B.look(cloth, soft), 0.4, 0.6, 0.1, 0, 0, 0, 0.045, 3, 0.94);
  for (const s of [1, -1]) round(B, 0.1, 0.5, 0.15, s * 0.2, 0.02, 0.015, 0.045, 3, 0.95);
  round(B.look(shell, 0), 0.5, 0.68, 0.05, 0, -0.06, -0.075, 0.03, 3, 0.9);
  for (const s of [1, -1]) round(B, 0.03, 0.56, 0.14, s * 0.245, -0.06, -0.02, 0.014, 2, 0.92);
  B.look('#9aa1a4', 1);
  for (const s of [1, -1]) B.tube([s * 0.07, 0.58, -0.05], [s * 0.07, 0.72, -0.045], 0.009, 0.009, 10, false);
  round(B.look(head, fleece ? 4 : soft), 0.27, 0.19, 0.11, 0, 0.665, -0.03, 0.05, 4);
  for (const s of [1, -1]) round(B, 0.06, 0.17, 0.14, s * 0.13, 0.67, 0.0, 0.028, 3);
  // stowage pocket, placard, reel cover on the back
  round(B.look(dark, 4), 0.34, 0.24, 0.025, 0, 0.08, -0.108, 0.012, 2);
  B.look('#a82a20', 0).box(0.09, 0.03, 0.002, 0.12, 0.42, -0.102);
  B.look('#e8e8e2', 0).box(0.075, 0.003, 0.0024, 0.12, 0.441, -0.102).box(0.075, 0.003, 0.0024, 0.12, 0.433, -0.102);
  round(B.look('#2b3034', 0), 0.12, 0.09, 0.05, 0, 0.5, -0.11, 0.015, 2);
  B.look('#30363a', 9);
  for (const s of [1, -1])
    B.quad(
      [s * 0.1 - 0.023, 0.02, 0.058],
      [s * 0.1 + 0.023, 0.02, 0.058],
      [s * 0.075 + 0.023, 0.59, 0.053],
      [s * 0.075 - 0.023, 0.59, 0.053],
    );
  B.pop();
  // armrests with their pivots: the outer one down, the inner one down too
  for (const s of [1, -1]) {
    round(B.look(dark, 4), 0.058, 0.05, 0.3, x + s * 0.268, -0.7, z + 0.17, 0.022, 3);
    round(B.look(shell, 0), 0.03, 0.09, 0.09, x + s * 0.268, -0.74, z - 0.01, 0.014, 2);
    B.look('#8b9296', 1).tube([x + s * 0.283, -0.7, z - 0.01], [x + s * 0.29, -0.7, z - 0.01], 0.022, 0.022, 18);
    round(B.look(shell, 0), 0.022, 0.2, 0.16, x + s * 0.255, -0.93, z - 0.01, 0.01, 2);
  }
  // adjustment levers on the inner side, pedestal, rails
  for (const [i, q] of [0.02, 0.12, 0.22].entries()) {
    B.look('#8b9296', 1).tube([x - side * 0.25, -0.965, z + q], [x - side * 0.29, -0.955, z + q], 0.006, 0.006, 8);
    round(B.look(['#b3231a', '#15181a', '#15181a'][i], 0), 0.02, 0.018, 0.05, x - side * 0.295, -0.965, z + q, 0.007, 2);
  }
  round(B.look('#2c3135', 0), 0.3, 0.2, 0.3, x, -1.19, z + 0.16, 0.03, 2, 0.9);
  round(B, 0.42, 0.04, 0.5, x, -1.235, z + 0.16, 0.012, 1);
  B.look('#6d7478', 1);
  for (const s of [1, -1]) B.box(0.03, 0.015, 1.0, x + s * 0.17, -1.235, z + 0.1);
  // lap belts lying on the cushion with the buckle, crotch strap
  B.look('#30363a', 9);
  for (const s of [1, -1])
    B.quad(
      [x + s * 0.2 - 0.02, -0.794, z + 0.03],
      [x + s * 0.2 + 0.02, -0.794, z - 0.01],
      [x + s * 0.03, -0.824, z + 0.12],
      [x + s * 0.03, -0.824, z + 0.16],
    );
  B.look('#b9bfc2', 1)
    .tube([x, -0.829, z + 0.14], [x, -0.812, z + 0.14], 0.021, 0.018, 20)
    .look('#a82a20', 0)
    .tube([x, -0.812, z + 0.14], [x, -0.809, z + 0.14], 0.006, 0.006, 12);
}
/** Moulded side wall: the window ledge, the recessed panel under it and the console top beside the seat, lofted along the deck. */
export function sidewall(pit: Cockpit, X, sill: number[][], st) {
  const B = pit.body,
    n = 56,
    at = (z: number) => {
      for (let i = 1; i < sill.length - 1; i++)
        if (z >= sill[i + 1][2] || i === sill.length - 2) {
          const a = sill[i],
            b = sill[i + 1],
            t = (z - a[2]) / (b[2] - a[2]);
          return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        }
      return sill[1];
    },
    ease = (a: number, b: number, v: number) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
  const S: number[][][] = [];
  for (let i = 0; i <= n; i++) {
    const z = 0.93 - (i / n) * 2.15,
      [sx, s0] = at(z),
      sy = s0 - (pit.windows ? 0.03 : 0.085) * ease(0.46, 0.64, z),
      L = 0.018 + X(st.sill ?? 0.1) * (pit.windows ? ease(0.48, 0.2, z) : ease(0.9, 0.42, z)),
      c = X(0.865 - 0.055 * ease(-0.06, 0.12, z)),
      P: number[][] = [];
    P.push(
      [sx + 0.01, sy - 0.004],
      [sx - 0.012, sy - 0.006],
      [sx - L + 0.022, sy - 0.016],
      [sx - L + 0.007, sy - 0.021],
      [sx - L, sy - 0.034],
      [sx - L + 0.004, sy - 0.05],
      [sx - L + 0.018, sy - 0.06],
      [sx - 0.05, sy - 0.074],
      [sx - 0.034, sy - 0.1],
      [sx - 0.026, -0.42],
      [sx - 0.036, -0.53],
      [sx - 0.052, -0.566],
      [sx - 0.084, -0.579],
      [c + 0.03, -0.58],
      [c + 0.01, -0.586],
      [c, -0.602],
      [c + 0.004, -0.62],
      [c + 0.016, -0.8],
      [c + 0.05, -1.25],
    );
    S.push(P.map(([x, y]) => [x, y, z]));
  }
  const m = S[0].length,
    tint = (j: number) => (j < 7 ? st.ledge : j < 11 ? st.side : st.cons);
  for (const s of [1, -1]) {
    const N = (i: number, j: number) => {
      const p = V(...S[Math.min(n, i + 1)][j]).sub(V(...S[Math.max(0, i - 1)][j])),
        q = V(...S[i][Math.min(m - 1, j + 1)]).sub(V(...S[i][Math.max(0, j - 1)])),
        v = q.cross(p).normalize();
      return [v.x * s, v.y, v.z];
    };
    for (let j = 0; j < m - 1; j++) {
      B.look(tint(j), 7);
      for (let i = 0; i < n; i++) {
        const f = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ];
        for (const k of s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
          const p = S[f[k][0]][f[k][1]],
            v = N(f[k][0], f[k][1]);
          B.v(p[0] * s, p[1], p[2], -v[0], -v[1], -v[2], p[2], p[1]);
        }
      }
    }
    // joints between the mouldings
    B.look(tone(st.side, 0.55), 0);
    for (const z of [0.34, -0.3, -0.75]) {
      const [sx, sy] = at(z),
        Q = [
          [sx - 0.034, sy - 0.1],
          [sx - 0.027, -0.42],
          [sx - 0.037, -0.53],
          [sx - 0.054, -0.566],
        ];
      for (let i = 1; i < Q.length; i++) B.tube([Q[i - 1][0] * s, Q[i - 1][1], z], [Q[i][0] * s, Q[i][1], z], 0.0026, 0.0026, 6, false);
    }
    // lids on the console front, book stowage beside the seat
    for (const [z, d, c] of [
      [0.42, 0.36, 0.818],
      [-0.36, 0.42, 0.873],
      [-0.86, 0.4, 0.873],
    ]) {
      round(B.look(tone(st.cons, 1.12), 7), 0.014, 0.3, d, s * X(c), -1.0, z, 0.007, 2);
      round(B.look('#17191b', 0), 0.01, 0.024, 0.08, s * (X(c) - 0.005), -0.745, z, 0.004, 1);
    }
    for (const z of [-0.12, -0.5, -0.95])
      for (const e of [0.03, 0.12]) {
        const [sx] = at(z);
        if (sx - 0.084 - e > X(0.9)) screw(B, s * (sx - 0.09 - e), -0.5795, z, 0.004);
      }
  }
}
/** Glass in the frames: a trace of dust, a reflection of the glareshield, rain. Corners run round each pane. */
export function glazing(pit: Cockpit, panes, tint: number[][][] = []) {
  const G = new Shape();
  G.look('#ffffff', 6);
  for (const [a, b, c, d] of panes) {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]),
      o = (Math.random() * 9) | 0;
    G.quad(a, b, c, d, [o, 0, o + w, 0, o + w, h, o, h]);
  }
  G.look('#1d2a24', 5);
  for (const q of tint) G.quad(...(q as [any, any, any, any, any]));
  const m = pit.mesh(G, undefined, undefined, OVER);
  m.renderOrder = 5;
  m.userData.clear = true;
  return m;
}

const tone = (c, k: number) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * k))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
/** What is fixed to the window posts and the glass: assist handles, the balls that show where to sit, the compass card and the heater leads. */
function posts(pit: Cockpit, X: (v: number) => number, { win, sill, roof, A }: { win: Windows; sill: P3[]; roof: P3[]; A: boolean }) {
  const B = pit.body,
    N = inward(sill, roof, win.panes),
    at = (i: number, t: number, off = 0) =>
      V(...sill[i])
        .lerp(V(...roof[i]), t)
        .addScaledVector(N[i], off),
    side = win.panes[0].to,
    wires = new Shape();
  for (const s of [1, -1]) {
    // assist handle on the post beside the windscreen, turned towards its pilot
    const eye = V(X(0.5), 0, 0.05),
      ends = [0.4, 0.8].map((t) => at(side, t, 0.045)),
      out = eye.clone().sub(ends[0]).setY(0).normalize(),
      flip = (v: THREE.Vector3) => [v.x * s, v.y, v.z];
    pipe(
      B.look('#24282b', 4),
      [
        flip(ends[0]),
        flip(ends[0].clone().addScaledVector(out, 0.034).lerp(ends[1], 0.04)),
        flip(ends[0].clone().lerp(ends[1], 0.5).addScaledVector(out, 0.042)),
        flip(ends[1].clone().addScaledVector(out, 0.034).lerp(ends[0], 0.04)),
        flip(ends[1]),
      ],
      0.0125,
      { sides: 14, steps: 8 },
    );
    for (const e of ends) B.look('#33383c', 0).tube(flip(e), flip(e.clone().addScaledVector(out, 0.008)), 0.021, 0.018, 16);
    // heater leads and their terminal blocks, printed in the glass of the windscreen
    const pane = (u: number, v: number) => {
      const p = V(...sill[0])
        .lerp(V(...sill[side]), u)
        .lerp(V(...roof[0]).lerp(V(...roof[side]), u), v)
        .addScaledVector(N[side], 0.004);
      return flip(p) as [number, number, number];
    };
    wires.look('#93a3ad', 5);
    for (const v of [0.66, 0.53]) {
      const lead = (...q: [number, number][]) => {
        for (let i = 0; i < q.length - 1; i++) wires.tube(pane(...q[i]), pane(...q[i + 1]), 0.00035, 0.00035, 4, false);
      };
      lead(
        [0.92, v + 0.012],
        [0.8, v + 0.012],
        [0.8, v + 0.045],
        [0.735, v + 0.045],
        [0.735, v - 0.045],
        [0.8, v - 0.045],
        [0.8, v - 0.012],
        [0.92, v - 0.012],
      );
      for (let i = 0; i < 7; i++) lead([0.747, v + 0.03 - i * 0.01], [0.788, v + 0.03 - i * 0.01]);
    }
  }
  pit.glassed(wires);
  // Centre post: the three balls line up when the eyes are where they should be; under them the compass card
  const c = at(0, 0.47, 0.052),
    up = V(...roof[0])
      .sub(V(...sill[0]))
      .normalize(),
    lean_ = -Math.atan2(-up.z, up.y) / DEG;
  if (A) {
    B.push(c.x, c.y, c.z, 0, lean_ * DEG);
    round(B.look('#1b1e20', 0), 0.062, 0.02, 0.014, 0, -0.01, 0, 0.005, 2);
    B.pop();
    for (const [x, col] of [
      [0.02, '#c2281b'],
      [0, '#e8e6df'],
      [-0.02, '#c2281b'],
    ] as [number, string][]) {
      const p = c.clone().addScaledVector(N[0], x ? 0.012 : 0.026);
      B.push(p.x + x, p.y, p.z);
      B.look(col, 0)
        .lathe(
          Array.from({ length: 9 }, (_, i) => {
            const a = (i / 8) * Math.PI;
            return [-Math.cos(a) * 0.0062, Math.sin(a) * 0.0062];
          }),
          16,
        )
        .pop();
    }
  }
  const q = at(0, 0.3, 0.054),
    P = pit.panel(54, 36, { x: q.x, y: q.y, z: q.z, t: lean_ }, { bg: '#e9e6da', ppm: 8, frame: false, name: tr('羅盤修正卡') });
  P.text(27, 5, 'COMPASS DEVIATION', 3.3, '#1b1e20');
  ['N', '30', '60', 'E', '12', '15'].forEach((t, i) =>
    P.text(5 + i * 8.8, 13, t, 3.3, '#1b1e20').text(5 + i * 8.8, 19, String((i * 7 + 359) % 3 ? i * 30 + 1 : i * 30), 3.3, '#7a1f16'),
  );
  ['S', '21', '24', 'W', '30', '33'].forEach((t, i) =>
    P.text(5 + i * 8.8, 26, t, 3.3, '#1b1e20').text(5 + i * 8.8, 32, String(180 + i * 30 + ((i * 5) % 3) - 1), 3.3, '#7a1f16'),
  );
}
/** Rows of circuit breakers: collars, buttons and their labels. */
function breakers(pit: Cockpit, w: number, h: number, place, name: string, rows: number) {
  const P = pit.panel(w, h, place, { bg: pit.bg, ppm: 3.4, name }),
    B = pit.body,
    bus = ['AC BUS 1', 'DC ESS', 'AC BUS 2', 'BAT BUS', 'DC BUS 1', 'DC BUS 2', 'AC ESS', 'GND SVC'],
    unit = [
      'FWD PUMP',
      'ADR 1',
      'VHF 2',
      'LGCIU',
      'FQI',
      'SFCC',
      'BSCU',
      'FCDC',
      'DMC 3',
      'RMP',
      'CIDS',
      'ELAC',
      'PHC',
      'GPWS',
      'TCAS',
      'ILS 2',
    ],
    gap = (h - 14) / rows,
    m = Math.floor((w - 30) / 15);
  let n = 0;
  B.push(0, 0, 0);
  B.m.multiply(P.m);
  rim(B.look('#23282b', 0), w / 1000, h / 1000, 0.008, -0.002, 0.008, 0.002);
  for (let r = 0; r < rows; r++) {
    const y = 14 + gap * (r + 0.55);
    if (r % 3 === 0) P.bar(8, y - gap * 0.72, w - 8, y - gap * 0.72).text(w / 2, y - gap * 0.72 - 3, bus[(r / 3) % 8], 3.4);
    for (let i = 0; i < m; i++) {
      if ((i * 7 + r * 5) % 11 === 0) continue;
      const x = 22 + i * ((w - 36) / (m - 1)),
        u = (x - w / 2) / 1000,
        v = (h / 2 - y) / 1000;
      P.text(x, y + 6.6, unit[n++ % 16], 1.9, '#dfe5e8');
      B.look('#a8aeb1', 1)
        .tube([u, v, 0], [u, v, 0.003], 0.0038, 0.0034, 8)
        .look((i + r) % 13 ? '#0d0f10' : '#1d5f3a', 0)
        .tube([u, v, 0.003], [u, v, 0.008], 0.0027, 0.0025, 8);
    }
  }
  B.pop();
  return P;
}
/** The back of the flight deck: door, breaker panels, stowage, the third seat, emergency gear and the ceiling behind the pilots. */
function aft(pit: Cockpit, X, { wall, A, deck }) {
  const B = pit.body,
    z = -1.235,
    dark = '#24292c',
    bolt = '#c9ced1';
  // Armoured door in its frame
  rim(B.push(0, -0.27, z).look('#8d9498', 7), 0.66, 1.92, 0.05, 0, 0.03, 0.01);
  round(B.look(tone(wall, 0.86), 7), 0.655, 1.915, 0.02, 0, -0.96, 0.008, 0.006, 1);
  round(B.look(tone(wall, 0.94), 7), 0.52, 0.62, 0.012, 0, 0.16, 0.02, 0.012, 2);
  round(B, 0.52, 0.72, 0.012, 0, -0.84, 0.02, 0.012, 2);
  B.look(bolt, 1)
    .tube([0, 0.42, 0.02], [0, 0.42, 0.033], 0.018, 0.015, 16)
    .look('#0b0c0d', 1)
    .tube([0, 0.42, 0.033], [0, 0.42, 0.034], 0.011, 0.011, 16);
  round(B.look('#30363a', 0), 0.07, 0.2, 0.03, 0.26, -0.12, 0.025, 0.01, 2);
  pipe(
    B.look('#d7dbdc', 1),
    [
      [0.26, -0.03, 0.04],
      [0.26, -0.03, 0.075],
      [0.2, -0.032, 0.08],
      [0.15, -0.034, 0.078],
    ],
    0.0085,
  );
  for (const y of [0.6, -0.1, -0.75]) B.look('#6f777b', 1).tube([-0.335, y, 0.03], [-0.335, y + 0.09, 0.03], 0.011, 0.011, 10);
  for (let i = 0; i < 7; i++) round(B.look(dark, 0), 0.34, 0.006, 0.006, 0, -0.78 + i * 0.016, 0.026, 0.002, 1);
  B.pop();
  // Breakers behind the first officer, stowage behind the captain
  const bw = Math.round(X(0.56) * 1000);
  round(B.look(tone(wall, 0.9), 7), bw / 1000 + 0.05, 0.63, 0.04, X(-0.72), -0.285, z + 0.004, 0.01, 1);
  breakers(pit, bw, 560, { x: X(-0.72), y: 0.03, z: z + 0.027, t: 0, yaw: 180 }, tr('後方斷路器面板'), 13);
  round(B.look(tone(wall, 0.92), 7), X(0.58), 1.42, 0.34, X(0.76), -1.02, z + 0.12, 0.025, 2);
  for (const [y, h] of [
    [-0.98, 0.4],
    [-0.55, 0.42],
    [-0.1, 0.44],
  ]) {
    const x = X(0.76);
    round(B.look(wall, 7), X(0.5), h, 0.014, x, y, z + 0.294, 0.012, 2);
    round(B.look(dark, 0), 0.075, 0.026, 0.01, x - 0.17, y + h * 0.5, z + 0.304, 0.004, 1);
    B.look(bolt, 1).tube([x + 0.18, y + h * 0.5, z + 0.3], [x + 0.18, y + h * 0.5, z + 0.309], 0.011, 0.011, 14);
  }
  // Third seat folded against the wall, its belts
  const sx = X(-0.72);
  round(B.look(A ? '#34506a' : '#4d4a45', 8), 0.42, 0.44, 0.09, sx, -0.86, z + 0.09, 0.035, 3);
  round(B, 0.42, 0.1, 0.36, sx, -0.95, z + 0.24, 0.035, 3);
  round(B.look('#33393d', 0), 0.36, 0.26, 0.28, sx, -1.24, z + 0.2, 0.02, 1);
  B.look('#59646b', 9);
  for (const s of [1, -1])
    B.quad(
      [sx + s * 0.1 - 0.02, -0.84, z + 0.139],
      [sx + s * 0.1 + 0.02, -0.84, z + 0.139],
      [sx + s * 0.08 + 0.02, -0.45, z + 0.139],
      [sx + s * 0.08 - 0.02, -0.45, z + 0.139],
    );
  for (const s of [1, -1]) {
    // Lining behind the last window: raised panels, coat hook, placard
    const W = (t: number) => [X(1.12) - t * X(0.17) + Math.sin(t * Math.PI) * 0.045 - 0.012, -0.25 + t * 0.63];
    for (const [z0, z1] of [
      [-0.4, -0.66],
      [-0.69, -1.18],
    ])
      for (let i = 0; i < 6; i++) {
        const [a, p] = W(i / 6),
          [b, q] = W((i + 1) / 6),
          P = [
            [s * a, p, z0],
            [s * a, p, z1],
            [s * b, q, z1],
            [s * b, q, z0],
          ];
        if (s < 0) P.reverse();
        B.look(tone(wall, 1.05), 7).quad(...(P as [any, any, any, any, any]));
      }
    B.look('#23282b', 0)
      .tube([s * X(1.09), 0.12, -0.82], [s * X(1.0), 0.12, -0.82], 0.008, 0.008, 10)
      .tube([s * X(1.0), 0.115, -0.82], [s * X(1.0), 0.15, -0.82], 0.008, 0.007, 10);
    // Loudspeaker grille and lamp in the ceiling
    B.push(s * X(0.55), 0.478, -0.62, 0, Math.PI / 2);
    round(B.look(tone(wall, 0.9), 7), 0.2, 0.2, 0.016, 0, -0.1, 0, 0.008, 1);
    for (let i = 0; i < 8; i++) round(B.look(dark, 0), 0.15, 0.006, 0.004, 0, -0.075 + i * 0.02, 0.01, 0.001, 1);
    B.pop();
    round(B.look('#efe9d2', 0), 0.05, 0.016, 0.34, s * X(0.42), 0.482, -0.85, 0.006, 1);
  }
  // Aft overhead panel, escape hatch handle, extinguisher
  if (!deck) {
    round(B.look('#1d2123', 7), 0.66, 0.06, 0.38, 0, 0.466, -0.52, 0.01, 1);
    breakers(pit, 600, 330, { x: 0, y: 0.462, z: -0.52, t: -90 }, tr('頂板後段斷路器'), 7);
  }
  round(B.look(tone(wall, 0.9), 7), X(0.5), 0.02, 0.34, 0, 0.488, -0.96, 0.01, 1);
  round(B.look('#a82a20', 0), 0.14, 0.014, 0.034, 0, 0.476, -0.96, 0.006, 1);
  const ex = X(-1.0),
    ez = -1.0;
  B.look('#b3231a', 1)
    .tube([ex, -1.18, ez], [ex, -0.86, ez], 0.055, 0.055, 24)
    .tube([ex, -0.86, ez], [ex, -0.83, ez], 0.055, 0.025, 24)
    .look('#1a1c1e', 0)
    .tube([ex, -0.83, ez], [ex, -0.78, ez], 0.02, 0.018, 12);
  round(B, 0.02, 0.018, 0.09, ex, -0.78, ez + 0.03, 0.005, 1);
}

/** Joints and fasteners of the ceiling lining, air outlets, dome lights, mats and heel rests on the floor, map pockets and placards on the walls. */
function lining(pit: Cockpit, X, { win, brow, wall, id }) {
  const roof = brow,
    strips = win ? 12 : 6;
  const B = pit.body,
    zc = (z: number) => (z > 0 ? z * 0.45 - 0.1 : Math.min(z, -0.17)),
    at = (p: number[], k: number) =>
      win
        ? V(...ceiling(p, k))
        : V(p[0] * (1 - k), p[1] + 0.13 * Math.sin((Math.min(1, k * 1.5) * Math.PI) / 2), p[2] + (zc(p[2]) - p[2]) * Math.min(1, k * 1.6));
  // the lining is six flat strips wide: follow them so that nothing sinks in
  const top = (s: number, i: number, u: number, k: number) => {
      const a = Math.min(strips - 1, Math.floor(k * strips)),
        g = k * strips - a,
        e = (j: number) => at(roof[j], a / strips).lerp(at(roof[j], (a + 1) / strips), g),
        p = e(i).lerp(e(i + 1), u);
      return [p.x * s, p.y, p.z];
    },
    seam = tone(wall, 0.62),
    low = (p: number[], d: number) => [p[0], p[1] - d, p[2]];
  for (const s of [1, -1]) {
    B.look(seam, 0);
    const joint = (P: number[][]) => {
        for (let a = 1; a < P.length; a++) B.tube(P[a - 1], P[a], 0.0034, 0.0034, 6, false);
      },
      many = (n: number, f: (v: number) => number[]) => joint(Array.from({ length: n + 1 }, (_, v) => f(v / n)));
    for (const i of [1, 2, 3]) many(12, (v) => top(s, i, 0.5, v * (id === 'CJ4' ? 0.995 : 0.66)));
    for (const i of [0, 1, 2, 3, 4]) many(6, (v) => top(s, i, v, 0.3));
    B.look('#7f8689', 1);
    for (const i of [1, 2, 3])
      for (const k of [0.06, 0.16, 0.25, 0.36, 0.46])
        for (const e of [0.47, 0.53]) {
          const p = top(s, i, e, k);
          B.tube(p, low(p, 0.002), 0.0035, 0.003, 8);
        }
    // eyeball air outlet, dome light, loudspeaker behind its round grille
    {
      const p = top(s, 2, 0.12, 0.14);
      B.look('#2a2f32', 0)
        .tube(p, low(p, 0.01), 0.03, 0.027, 20)
        .look('#8d9498', 1)
        .tube(low(p, 0.008), low(p, 0.02), 0.019, 0.012, 16)
        .look('#0a0b0c', 0)
        .tube(low(p, 0.02), low(p, 0.0205), 0.008, 0.008, 12);
    }
    {
      const p = top(s, 1, 0.75, 0.42);
      B.look('#c3c8ca', 1).tube(p, low(p, 0.012), 0.04, 0.037, 24).look('#efe9d2', 0).tube(low(p, 0.012), low(p, 0.02), 0.031, 0.022, 20);
    }
    {
      const p = top(s, 3, 0.02, 0.17);
      B.look(tone(wall, 0.8), 7).tube(p, low(p, 0.008), 0.066, 0.063, 28);
      B.look('#14171a', 0);
      for (let r = 0; r < 4; r++)
        for (let j = 0; j < Math.max(1, r * 7); j++) {
          const a = (j / Math.max(1, r * 7)) * Math.PI * 2,
            q = [p[0] + Math.cos(a) * r * 0.016, p[1], p[2] + Math.sin(a) * r * 0.016];
          B.tube(low(q, 0.008), low(q, 0.0087), 0.0045, 0.0045, 6);
        }
    }
    // floor: ribbed mat, kick plate, heel rests
    const mx = s * X(0.53);
    B.look('#454c50', 4).box(0.5, 0.012, 0.62, mx, -1.24, 0.62);
    B.look('#5c6468', 4);
    for (let i = 0; i < 9; i++) B.box(0.46, 0.006, 0.014, mx, -1.228, 0.36 + i * 0.062);
    B.look('#9aa1a4', 1);
    for (const z of [0.3, 0.94]) B.box(0.52, 0.016, 0.018, mx, -1.24, z);
    for (const k of [-0.1, 0.1]) {
      B.look('#8b9296', 1)
        .push(mx + k, -1.232, 0.8, 0, -0.32)
        .box(0.12, 0.01, 0.2, 0, 0, 0);
      B.look('#23282b', 4);
      for (let i = 0; i < 4; i++) B.box(0.1, 0.004, 0.012, 0, 0.01, -0.07 + i * 0.045);
      B.pop();
    }
    // wall below the window: chart pocket with its papers, placard, ash cover
    const wx = s * X(1.045);
    round(B.look(tone(wall, 0.82), 7), 0.035, 0.13, 0.3, wx, -0.5, -0.36, 0.01, 2);
    B.look('#e8e8e0', 0)
      .box(0.004, 0.11, 0.21, wx - s * 0.002, -0.43, -0.36)
      .look('#d6c98a', 0)
      .box(0.004, 0.09, 0.2, wx + s * 0.008, -0.42, -0.34);
    if (!win) {
      const x = s * (X(1.1) - 0.05),
        y = -0.4,
        z = 0.12;
      B.look('#101214', 0).box(0.003, 0.05, 0.12, x, y, z);
      B.look('#e9ebe6', 0);
      for (let i = 0; i < 3; i++) B.box(0.0036, 0.0035, 0.09 - i * 0.02, x, y + 0.036 - i * 0.013, z);
    }
  }
  // seat tracks between the pilots' feet and the step up behind the pedestal
  B.look('#525a5e', 8).box(X(2.3), 0.012, 0.9, 0, -1.238, -0.75);
  B.look('#c9a227', 0);
  B.box(X(1.0), 0.004, 0.022, 0, -1.224, -0.3);
}
/** Everything in an airliner's cockpit that is not a panel. */
export function fittings(pit: Cockpit, X, o) {
  const B = pit.body,
    { sill, roof, wall, A, id, PANES } = o,
    P = (l, i: number, t: number) => {
      const a = l[i],
        b = l[i + 1];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    };
  sidewall(pit, X, sill, o.st);
  for (const s of [1, -1]) {
    const f = (p, dx = 0, dy = 0, dz = 0) => [(p[0] + dx) * s, p[1] + dy, p[2] + dz];
    // Rubber and trim round the windows
    if (!o.win)
      for (let i = 0; i < PANES; i++) {
        B.look('#101213', 0)
          .tube(f(sill[i], 0, 0.004), f(sill[i + 1], 0, 0.004), 0.009, 0.009, 8)
          .tube(f(roof[i], 0, -0.004), f(roof[i + 1], 0, -0.004), 0.009, 0.009, 8);
        B.look(wall, 7).tube(f(roof[i], -0.025, 0.012), f(roof[i + 1], -0.025, 0.012), 0.024, 0.024, 10);
      }
    // Sliding window: rail, latch handle, crank and the red release
    if (!o.win)
      B.look('#4b5257', 1)
        .tube(f(P(sill, 1, 0.1), -0.045, -0.035), f(sill[2], -0.045, -0.035), 0.007, 0.007, 8)
        .tube(f(sill[2], -0.045, -0.035), f(P(sill, 2, 0.95), -0.045, -0.035), 0.007, 0.007, 8);
    const L = f(P(sill, 1, 0.8), -0.055, -0.02);
    if (!o.win) round(B.look('#2b2f32', 0), 0.03, 0.045, 0.1, L[0], L[1] - 0.05, L[2], 0.008, 1);
    if (!o.win)
      pipe(
        B.look('#8a9195', 1),
        [
          [L[0] - s * 0.015, L[1] - 0.03, L[2] + 0.035],
          [L[0] - s * 0.045, L[1] - 0.02, L[2] + 0.02],
          [L[0] - s * 0.045, L[1] - 0.02, L[2] - 0.05],
          [L[0] - s * 0.015, L[1] - 0.03, L[2] - 0.065],
        ],
        0.006,
      );
    // Grab handles on the posts and over the door
    const a = V(...f(sill[1])).lerp(V(...f(roof[1])), 0.62),
      b = V(...f(sill[1])).lerp(V(...f(roof[1])), 0.95),
      n = V(-a.x, 0, -a.z).normalize();
    if (o.win) B.look('#23272a', 4);
    else
      pipe(
        B.look('#23272a', 4),
        [a, a.clone().addScaledVector(n, 0.075), b.clone().addScaledVector(n, 0.075), b].map((v) =>
          v.clone().addScaledVector(n, 0.03).toArray(),
        ),
        0.0095,
      );
    pipe(
      B,
      [
        [s * X(0.7), 0.44, 0.0],
        [s * X(0.7), 0.39, -0.02],
        [s * X(0.7), 0.39, -0.24],
        [s * X(0.7), 0.44, -0.26],
      ],
      0.01,
    );
    // Side console: padded armrest, oxygen mask, cup, torch
    round(B.look('#22272a', 4), 0.13, 0.04, 0.4, s * X(0.945), -0.59, -0.42, 0.018, 3);
    B.look('#14171a', 0)
      .tube([s * X(0.955), -0.585, -0.13], [s * X(0.955), -0.572, -0.13], 0.045, 0.043, 28)
      .look('#050607', 0)
      .tube([s * X(0.955), -0.5725, -0.13], [s * X(0.955), -0.5715, -0.13], 0.037, 0.037, 28);
    const Q = pit.panel(
      200,
      200,
      { x: s * X(0.915), y: -0.572, z: 0.56, t: 84 },
      { bg: pit.bg, ppm: 3.2, name: tr('側台：氧氣面罩與音訊') },
    );
    Q.box(12, 14, 112, 96, 'OXYGEN MASK')
      .plate(20, 24, 96, 78, '#3c4448')
      .text(68, 48, 'PULL', 8)
      .text(68, 66, 'MASK STOWAGE', 4.4)
      .plate(30, 84, 30, 12, '#8e211a')
      .text(45, 90, 'PRESS TO TEST', 3.2);
    Q.box(134, 14, 54, 96, 'AUDIO')
      .knob(150, 42, 7, 'LOUD SPKR', { at: () => 0.6 })
      .knob(174, 42, 7, 'BOOM', { at: () => -0.4 })
      .lamp(161, 72, 24, 9, 'FLOW', () => pit.sim.sys.dc > 0, '#d8e6c8');
    for (const x of [150, 172]) Q.plate(x - 5, 88, 10, 10, '#0c0e0f');
    Q.box(12, 126, 176, 60, A ? 'STEERING / MAP LT' : 'TILLER / MAP LT')
      .knob(38, 160, 8, 'MAP LT', { at: () => 0.3 })
      .knob(160, 160, 8, 'CONSOLE LT', { at: () => -0.6 });
    // Steering tiller
    const tx = s * X(0.9),
      tz = 0.36;
    B.look('#1b1e20', 0).tube([tx, -0.575, tz], [tx, -0.555, tz], 0.052, 0.046, 24);
    round(B.look('#2a2e31', 0), 0.034, 0.03, 0.1, tx, -0.556, tz, 0.012, 2);
    B.look('#1a1c1e', 4).tube([tx, -0.53, tz + 0.034], [tx, -0.495, tz + 0.034], 0.013, 0.016, 12);
    // Air outlets, hand microphone with its curled lead, headset
    for (const [x, y, z] of o.win
      ? []
      : [
          [s * X(0.9), -0.305, 0.86],
          [s * X(1.04), -0.33, 0.44],
        ]) {
      B.push(x, y, z, s * (z > 0.8 ? 0.15 : 0.7), 0.1);
      B.lathe(
        [
          [0, 0.03],
          [-0.012, 0.03],
          [-0.018, 0.026],
          [-0.01, 0.02],
          [0.004, 0.018],
        ],
        18,
      )
        .look('#0a0b0c', 0)
        .tube([0, 0, 0.002], [0, 0, 0], 0.02, 0.02, 16)
        .look('#2d3235', 0);
      for (const q of [-0.009, 0, 0.009]) B.box(0.036, 0.002, 0.008, 0, q, -0.006);
      B.pop();
      B.look('#23272a', 0);
    }
    const mx = s * X(0.99),
      mz = 0.2;
    round(B.look('#17191b', 4), 0.05, 0.075, 0.034, mx, -0.54, mz, 0.014, 2);
    const coil = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60,
        q = i * 1.05;
      coil.push([mx + Math.cos(q) * 0.008, -0.545 - t * 0.0 + Math.sin(q) * 0.008 + 0.01 * Math.sin(t * 3.1), mz - 0.03 - t * 0.17]);
    }
    pipe(B, coil, 0.0022, { sides: 5, steps: 1 });
    const hx = s * X(1.03),
      hz = -0.52,
      hy = -0.1;
    pipe(
      B.look('#1c1f21', 4),
      [
        [hx, hy, hz - 0.085],
        [hx - s * 0.01, hy + 0.08, hz - 0.06],
        [hx - s * 0.012, hy + 0.105, hz],
        [hx - s * 0.01, hy + 0.08, hz + 0.06],
        [hx, hy, hz + 0.085],
      ],
      0.007,
    );
    for (const q of [1, -1]) round(B, 0.05, 0.085, 0.035, hx, hy - 0.06, hz + q * 0.085, 0.017, 2);
    pipe(
      B,
      [
        [hx, hy - 0.03, hz + 0.1],
        [hx - s * 0.03, hy - 0.08, hz + 0.13],
        [hx - s * 0.05, hy - 0.12, hz + 0.11],
      ],
      0.003,
      { sides: 6 },
    );
    // Reading light on a stalk, loudspeaker, map pocket
    pipe(
      B.look('#1c1f21', 0),
      [
        [s * X(0.86), 0.36, -0.2],
        [s * X(0.83), 0.31, -0.17],
        [s * X(0.79), 0.3, -0.12],
      ],
      0.006,
    );
    B.tube([s * X(0.79), 0.302, -0.12], [s * X(0.765), 0.275, -0.1], 0.012, 0.02, 14)
      .look('#efe9d2', 1)
      .tube([s * X(0.765), 0.275, -0.1], [s * X(0.764), 0.2745, -0.0995], 0.017, 0.017, 14);
    // Tablet on its arm by the window
    if (id === 'B787' || id === 'B777') {
      const x = s * X(0.865),
        y = -0.47,
        z = 0.66;
      const E = pit.screen(x, y, z, 14, 0.17, 0.224, 720, (g, m, w, h) => tablet(g, m, w, h), {
        rate: s > 0 ? 18 : 40,
        yaw: 52 * s,
        bezel: id === 'B777' ? '#a08c74' : '#8b8f90',
      });
      B.push();
      B.m.multiply(E.m);
      round(B.look(o.st.side, 7), 0.25, 0.29, 0.16, -s * 0.008, -0.148, -0.092, 0.03, 4);
      pit.body.pop();
    }
    if (!['B787', 'B777', 'A350', 'A380', 'B350'].includes(id)) {
      /* those have theirs built into the panel */ const w = !!o.win,
        x = s * X(w ? 0.905 : 0.872),
        y = w ? -0.4 : -0.43,
        z = w ? 0.4 : 0.65;
      pipe(
        B.look('#3b4043', 1),
        w
          ? [
              [s * X(1.04), -0.4, 0.44],
              [s * X(0.99), -0.4, 0.44],
              [x + s * 0.02, y, z + 0.012],
            ]
          : [
              [s * X(1.05), -0.47, 0.6],
              [s * X(1.0), -0.45, 0.66],
              [x + s * 0.02, y, z + 0.02],
            ],
        0.009,
      );
      pit.screen(x, y, z, 10, 0.188, 0.141, 640, (g, m, w, h) => tablet(g, m, w, h), {
        rate: s > 0 ? 18 : 40,
        yaw: (w ? 62 : 38) * s,
        bezel: '#0d0e10',
      });
    }
  }
  if (o.win) posts(pit, X, o);
  // Glareshield: padded roll, stitching, de-mist slots
  if (!o.deck) {
    const lip = [
      [0.92, -0.245, 0.69],
      [0.76, -0.24, 0.79],
      [0, -0.24, 0.797],
      [-0.76, -0.24, 0.79],
      [-0.92, -0.245, 0.69],
    ].map(([x, y, z]) => [X(x), y, z]);
    for (let i = 0; i < 4; i++) B.look('#17191a', 4).tube(lip[i], lip[i + 1], 0.019, 0.019, 14);
    B.look('#6b7074', 9);
    for (let i = 0; i < 4; i++) {
      const a = V(...lip[i]),
        b = V(...lip[i + 1]),
        n = Math.floor(a.distanceTo(b) / 0.014),
        d = b.clone().sub(a).normalize();
      for (let j = 0; j < n; j++) {
        const p = a.clone().lerp(b, (j + 0.2) / n),
          q = p.clone().addScaledVector(d, 0.008),
          y = 0.0185;
        for (const z of [0.02])
          B.quad([p.x, p.y + y, p.z + z], [q.x, q.y + y, q.z + z], [q.x, q.y + y, q.z + z + 0.0014], [p.x, p.y + y, p.z + z + 0.0014]);
      }
    }
    for (const s of [1, -1])
      for (let i = 0; i < 10; i++) {
        const t = i / 10,
          x = s * X(0.08 + t * 0.52);
        B.look('#050606', 0).box(X(0.04), 0.001, 0.012, x, -0.239, 1.23 - t * 0.12);
      }
  }
  // Ceiling lining: joints, hatch, escape rope, coat hook; the wall behind with its door
  aft(pit, X, o);
  lining(pit, X, o);
  // Rails round the overhead panel and its fluorescent strips
  if (!o.deck) {
    const T = -78 * DEG;
    B.push(0, 0.4, 0.14, 0, 0);
    const c = Math.cos(T),
      q = Math.sin(T),
      m = new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, c, q), V(0, q, -c));
    B.m.multiply(m);
    B.look('#1d2123', 7).box(0.71, 0.81, 0.02, 0, -0.405, -0.014);
    B.look(wall, 7).box(0.79, 0.88, 0.2, 0, -0.44, -0.116);
    rim(B.look('#1d2123', 7), 0.662, 0.762, 0.022, -0.02, 0.032, 0.008);
    for (const s of [1, -1]) round(B.look('#d9d6c8', 7), 0.012, 0.6, 0.012, s * 0.375, -0.3, 0.0, 0.005, 1);
    B.pop();
  }
  // Wipers outside
  pit.pivot = X(0.1);
  if (id !== 'G650' && id !== 'CJ4')
    /* these two clear the rain with hot air */ for (const s of [1, -1]) {
      const W = new Shape().look('#0c0d0e', 0).tube([0, 0, 0], [0, 0.5, -0.27], 0.006, 0.004, 8);
      W.box(0.012, 0.012, 0.02, 0, 0.2, -0.1);
      W.tube([0.0, 0.16, -0.08], [0, 0.56, -0.3], 0.0045, 0.0045, 6);
      pit.lever(
        W,
        [0, -9, 0],
        (M) => {
          const w = pit.sim.sys.wipers,
            t = pit.sim.time * (w === 2 ? 6.4 : 3.6),
            k = w && pit.sim.sys.ac !== false ? 0.5 - 0.5 * Math.cos(t) : 0;
          M.makeRotationAxis(V(0, 0.47, 0.88).normalize(), s * (1.42 - k * 1.25)).setPosition(s * X(0.1), o.win ? -0.345 : -0.245, 1.4);
        },
        { r: 0 },
      );
    }
}

/** The electronic flight bag beside the pilot. */
export function tablet(g, m, w, h, seat?: boolean) {
  const { f, plan } = m,
    k = w / 640;
  g.save();
  g.scale(k, k);
  const W = 640,
    H = h / k,
    F = '"B612", Arial, sans-serif',
    T = (t: string, x: number, y: number, s: number, c = '#e9eef2', a = 'left', b = 600) => {
      g.font = `${b} ${s}px ${F}`;
      g.textAlign = a;
      g.textBaseline = 'middle';
      g.fillStyle = c;
      g.fillText(t, x, y);
    };
  g.fillStyle = '#0e1620';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#16344f';
  g.fillRect(0, 0, W, 50);
  T(seat ? tr('航程') : 'EFB', 16, 26, 22, '#7fd0ff', 'left', 700);
  T(m.callsign ?? '', 90, 26, 22);
  T(clockText(m), W - 16, 26, 22, '#cfe9ff', 'right');
  const from = plan?.from?.icao ?? '----',
    to = plan?.to?.icao ?? '----';
  T(from, 22, 92, 44, '#ffffff', 'left', 700);
  T(to, W - 22, 92, 44, '#ffffff', 'right', 700);
  const left = plan ? plan.left(f) : 0,
    all = Math.max(1, plan?.length ?? 1),
    t = Math.min(1, Math.max(0, 1 - left / all));
  g.strokeStyle = '#365a78';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(170, 92);
  g.lineTo(W - 170, 92);
  g.stroke();
  g.strokeStyle = '#4fc3ff';
  g.beginPath();
  g.moveTo(170, 92);
  g.lineTo(170 + (W - 340) * t, 92);
  g.stroke();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(170 + (W - 340) * t, 92, 9, 0, 7);
  g.fill();
  const cell = (x: number, y: number, n: string, v: string) => {
    g.fillStyle = '#152230';
    g.beginPath();
    g.roundRect(x, y, 190, 66, 8);
    g.fill();
    T(n, x + 12, y + 17, 15, '#8fa9bd');
    T(v, x + 12, y + 45, 25);
  };
  const gs = Math.max(f.gs, 60),
    min = left / gs / 60;
  cell(22, 130, tr('剩餘距離'), `${(left / 1852).toFixed(0)} NM`);
  cell(224, 130, tr('預計剩餘'), `${Math.floor(min / 60)}:${String(Math.floor(min % 60)).padStart(2, '0')}`);
  cell(426, 130, tr('油量'), `${Math.round(f.fuel).toLocaleString()} kg`);
  const wx = m.weather;
  cell(22, 206, tr('風'), `${String(Math.round(wx.from)).padStart(3, '0')}° / ${Math.round(wx.wind)} kt`);
  cell(224, 206, tr('氣壓'), `${m.sys.baro} hPa`);
  cell(426, 206, tr('目的地跑道'), m.arr?.name ?? '--');
  g.save();
  g.beginPath();
  g.roundRect(22, 284, 594, H - 300, 8);
  g.clip();
  g.fillStyle = '#0a1a26';
  g.fillRect(22, 284, 594, H - 300);
  if (plan?.points?.length) {
    const q = [plan.origin, ...plan.points.map((p) => [p.x, p.z]), [f.p[0], f.p[2]]],
      xs = q.map((p) => p[0]),
      zs = q.map((p) => p[1]),
      x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      z0 = Math.min(...zs),
      z1 = Math.max(...zs),
      s = Math.min(540 / Math.max(1, x1 - x0), (H - 344) / Math.max(1, z1 - z0)),
      X = (x: number) => 319 + (x - (x0 + x1) / 2) * s,
      Y = (z: number) => 284 + (H - 300) / 2 + (z - (z0 + z1) / 2) * s;
    g.strokeStyle = '#ff70f0';
    g.lineWidth = 3;
    g.beginPath();
    q.slice(0, -1).forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, X(p[0]), Y(p[1])));
    g.stroke();
    for (const p of plan.points) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(X(p.x), Y(p.z), 3.5, 0, 7);
      g.fill();
    }
    g.save();
    g.translate(X(f.p[0]), Y(f.p[2]));
    g.rotate(f.heading);
    g.fillStyle = '#ffd23a';
    g.beginPath();
    g.moveTo(0, -13);
    g.lineTo(9, 10);
    g.lineTo(0, 5);
    g.lineTo(-9, 10);
    g.fill();
    g.restore();
  }
  g.restore();
  g.restore();
}
const clockText = (m) => `${String(((m.minuteOfDay / 60) | 0) % 24).padStart(2, '0')}:${String((m.minuteOfDay % 60) | 0).padStart(2, '0')}`;
export { Shape, texture };
