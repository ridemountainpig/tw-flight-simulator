// Shared mathematics, units, the shape builder and small helpers.
import * as THREE from 'three';
export { THREE };
/** A phone or a small screen: memory is short there, and Safari closes a page that takes too much. */
export const LITE = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
export const DEG = Math.PI / 180,
  KT = 0.514444,
  FT = 0.3048,
  NM = 1852,
  G = 9.80665;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)),
  mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  wrap = (d: number) => ((d % 360) + 360) % 360;
export const V: (...p: number[]) => THREE.Vector3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Repeatable random numbers. */
export const random = (seed: number) => {
  let s = seed >>> 0 || 1;
  return () => (s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296;
};
export const hashText = (t) => {
  let h = 2166136261;
  for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};

export const material = (vertexShader: string, fragmentShader: string, uniforms, extra = {}) =>
  new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: vertexShader.trimStart(),
    fragmentShader: fragmentShader.trimStart(),
    uniforms,
    ...extra,
  });
export const texture = (source, o: any = {}) => {
  const t = source.data ? new THREE.DataTexture(source.data, source.width, source.height, o.format, o.type) : new THREE.Texture(source);
  t.flipY = false;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  Object.assign(t, o);
  t.needsUpdate = true;
  return t;
};
export const white = texture(
  { data: new Uint8Array([255, 255, 255, 255]), width: 1, height: 1 },
  { generateMipmaps: false, minFilter: THREE.LinearFilter },
);
export const clear = texture(
  { data: new Uint8Array([0, 0, 0, 0]), width: 1, height: 1 },
  { generateMipmaps: false, minFilter: THREE.LinearFilter },
);
export const ADD = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
};
export const OVER = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
};
/** For a picture that is drawn once: the canvas is given back as soon as the graphics card has its copy. */
export const once = (t: THREE.Texture) => {
  t.onUpdate = () => {
    const c = t.image as any;
    t.onUpdate = null;
    if (c?.close) c.close();
    else if (c?.getContext) c.width = c.height = 0;
  };
  return t;
};
/** On a phone, a shape that never changes keeps only the graphics card's copy. Not for one that is drawn again after dispose(). keep: lists the program still reads. */
export function lean<T extends THREE.BufferGeometry>(g: T, keep: string[] = []): T {
  if (!LITE || (g as any).isInstancedBufferGeometry) return g;
  if ((g.attributes.position as THREE.BufferAttribute)?.itemSize < 3)
    g.boundingSphere = new THREE.Sphere(undefined, Infinity); /* flat on the ground */
  else g.computeBoundingSphere();
  g.userData.ball = g.boundingSphere;
  g.userData.ballFor = 0;
  const drop = function () {
    this.array = null;
  };
  for (const k in g.attributes) if (!keep.includes(k)) (g.attributes[k] as THREE.BufferAttribute).onUpload(drop);
  return g;
}
export const canvas = (w: number, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
export const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
const hex = new Map();
export const rgb = (c: string | number | number[]) => {
  if (typeof c !== 'string') return c;
  if (!hex.has(c)) {
    const n = parseInt(c.slice(1), 16);
    hex.set(c, [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]);
  }
  return hex.get(c);
};

/** Collects plain shapes into one mesh: position, normal, uv and a colour with a surface kind. */
export const KIND = {
  paint: 0,
  glass: 1,
  concrete: 2,
  rubber: 3,
  light: 4,
  skin: 5,
  wall: 6,
  sign: 7,
  panel: 14,
  metal: 15,
  ribbon: 16,
  ramp: 17,
  seam: 18,
  stone: 19,
  pane: 22,
};
/** Builds one mesh out of simple parts. look() sets the colour and material, push() and pop() move the origin. */
export class Shape {
  isBufferGeometry: any;
  m: THREE.Matrix4;
  stack: any[];
  colour: any;
  kind: any;
  /** The lists grow in place as 32-bit numbers: plain arrays of a whole flight deck took a phone about a gigabyte while they grew. */
  private P = new Float32Array(192);
  private N = new Float32Array(192);
  private T = new Float32Array(128);
  private C = new Float32Array(256);
  private size = 0;
  private hot = false;
  private seen: { p?: Float32Array; n?: Float32Array; t?: Float32Array; c?: Float32Array } = {};
  constructor() {
    this.m = new THREE.Matrix4();
    this.stack = [];
  }
  /** What is there so far. Values may be changed in place; take the list again after adding to the shape. */
  get p() {
    return ((this.hot = true), (this.seen.p ??= this.P.subarray(0, this.size * 3)));
  }
  get n() {
    return ((this.hot = true), (this.seen.n ??= this.N.subarray(0, this.size * 3)));
  }
  get t() {
    return ((this.hot = true), (this.seen.t ??= this.T.subarray(0, this.size * 2)));
  }
  get c() {
    return ((this.hot = true), (this.seen.c ??= this.C.subarray(0, this.size * 4)));
  }
  private room(k: number) {
    const need = this.size + k;
    if (need * 3 > this.P.length) {
      const to = Math.ceil(Math.max(need, this.size * 1.6) / 64) * 64,
        grow = (a: Float32Array, w: number) => {
          const b = new Float32Array(to * w);
          b.set(a.subarray(0, this.size * w));
          return b;
        };
      this.P = grow(this.P, 3);
      this.N = grow(this.N, 3);
      this.T = grow(this.T, 2);
      this.C = grow(this.C, 4);
    }
    if (this.hot) {
      this.seen = {};
      this.hot = false;
    }
  }
  push(...at) {
    this.stack.push(this.m.clone());
    const [x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0] = at;
    this.m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z));
    return this;
  }
  pop() {
    this.m = this.stack.pop();
    return this;
  }
  /** Takes over everything another shape holds, as it stands. */
  append(q: Shape) {
    const p = q.p,
      n = q.n,
      t = q.t,
      c = q.c,
      i = this.size,
      k = p.length / 3;
    this.room(k);
    this.P.set(p, i * 3);
    this.N.set(n, i * 3);
    this.T.set(t, i * 2);
    this.C.set(c, i * 4);
    this.size += k;
    return this;
  }
  look(c: string | number[] | string | number, k = 0) {
    this.colour = rgb(c);
    this.kind = k;
    return this;
  }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = 0, v = 0) {
    this.room(1);
    const e = this.m.elements,
      i = this.size++,
      a = i * 3,
      b = i * 4,
      P = this.P,
      N = this.N,
      C = this.C,
      q = this.colour;
    P[a] = e[0] * x + e[4] * y + e[8] * z + e[12];
    P[a + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    P[a + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    N[a] = e[0] * nx + e[4] * ny + e[8] * nz;
    N[a + 1] = e[1] * nx + e[5] * ny + e[9] * nz;
    N[a + 2] = e[2] * nx + e[6] * ny + e[10] * nz;
    this.T[i * 2] = u;
    this.T[i * 2 + 1] = v;
    C[b] = q[0];
    C[b + 1] = q[1];
    C[b + 2] = q[2];
    C[b + 3] = this.kind;
  }
  quad(a, b, c, d, uv = [0, 0, 1, 0, 1, 1, 0, 1]) {
    // counter-clockwise from the front
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]],
      cr = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
      n0 = cr(u, w),
      e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      n = Math.hypot(...n0) > 1e-9 ? n0 : Math.hypot(...cr(u, e)) > 1e-9 ? cr(u, e) : cr(e, w),
      l = Math.hypot(...n) || 1;
    if (l === 1 && !n[0] && !n[1]) n[2] = 1;
    n[0] /= l;
    n[1] /= l;
    n[2] /= l;
    const q = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) this.v(...(q[i] as [any, any, any]), ...(n as [any, any, any]), uv[i * 2], uv[i * 2 + 1]);
    return this;
  }
  /** Box by size, centred on x, z and standing on y. Taper narrows the top. */
  box(w: number, h: number, d: number, x = 0, y = 0, z = 0, taper = 1, metres = true) {
    const a = w / 2,
      b = d / 2,
      A = a * taper,
      B = b * taper,
      Y = y + h,
      U = metres ? [w, h, d] : [1, 1, 1];
    const q = (p0: number[], p1: number[], p2: number[], p3: number[], s: number, t: number) =>
      this.quad(p0, p1, p2, p3, [0, 0, s, 0, s, t, 0, t]);
    q([x - a, y, z + b], [x + a, y, z + b], [x + A, Y, z + B], [x - A, Y, z + B], U[0], U[1]);
    q([x + a, y, z - b], [x - a, y, z - b], [x - A, Y, z - B], [x + A, Y, z - B], U[0], U[1]);
    q([x + a, y, z + b], [x + a, y, z - b], [x + A, Y, z - B], [x + A, Y, z + B], U[2], U[1]);
    q([x - a, y, z - b], [x - a, y, z + b], [x - A, Y, z + B], [x - A, Y, z - B], U[2], U[1]);
    q([x - A, Y, z + B], [x + A, Y, z + B], [x + A, Y, z - B], [x - A, Y, z - B], U[0], U[2]);
    q([x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b], U[0], U[2]);
    return this;
  }
  /** Tapered tube between two points. */
  tube(a, b, r0: number, r1 = r0, sides = 10, caps = true) {
    const A = V(...a),
      B = V(...b),
      d = B.clone().sub(A),
      L = d.length();
    d.normalize();
    const s = V(0, 1, 0).cross(d);
    if (s.lengthSq() < 1e-6) s.set(1, 0, 0);
    s.normalize();
    const t = d.clone().cross(s),
      slope = (r0 - r1) / (L || 1);
    const at = (i: number, P: THREE.Vector3, r: number | number | THREE.Vector3) => {
      const k = (i / sides) * Math.PI * 2,
        c = Math.cos(k),
        e = Math.sin(k),
        n = [s.x * c + t.x * e, s.y * c + t.y * e, s.z * c + t.z * e];
      return {
        p: [P.x + n[0] * (r as any), P.y + n[1] * (r as any), P.z + n[2] * (r as any)],
        n: [n[0] + d.x * slope, n[1] + d.y * slope, n[2] + d.z * slope],
        u: i / sides,
      };
    };
    for (let i = 0; i < sides; i++) {
      const q = [at(i, A, r0), at(i + 1, A, r0), at(i + 1, B, r1), at(i, B, r1)],
        vv = [0, 0, L, L];
      for (const k of [0, 1, 2, 0, 2, 3])
        this.v(...(q[k].p as [any, any, any]), ...(q[k].n as [any, any, any]), q[k].u * Math.PI * 2 * r0, vv[k]);
      if (caps) {
        for (const [P, r, g] of [
          [A, r0, -1],
          [B, r1, 1],
        ])
          if ((r as any) > 0) {
            const x = at(i, P as any, r),
              y = at(i + 1, P as any, r),
              n = [d.x * (g as any), d.y * (g as any), d.z * (g as any)];
            const tri = (g as any) > 0 ? [P, x, y] : [P, y, x];
            for (const o of tri)
              this.v(...(((o as any).p ?? [(o as any).x, (o as any).y, (o as any).z]) as [any, any, any]), ...(n as [any, any, any]), 0, 0);
          }
      }
    }
    return this;
  }
  wheel(x: number, y: number, z: number, r: number, w: number, sides = 18) {
    this.tube([x - w / 2, y, z], [x + w / 2, y, z], r, r, sides);
    return this;
  }
  /** Walls and roof over an outline of [x, z]. */
  prism(
    ring: number[][],
    y0: number,
    y1: number,
    { wall = null, roof = null, bottom = false }: { roof?: (string | number)[]; wall?: any; bottom?: any } = {},
  ) {
    let area = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length];
      area += a[0] * b[1] - b[0] * a[1];
    }
    const r = area > 0 ? [...ring].reverse() : ring;
    let along = 0;
    if (wall) this.look(...(wall as [any, any]));
    for (let i = 0; i < r.length; i++) {
      const a = r[i],
        b = r[(i + 1) % r.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.quad(
        [a[0], y0, a[1]],
        [b[0], y0, b[1]],
        [b[0], y1, b[1]],
        [a[0], y1, a[1]],
        [along, 0, along + l, 0, along + l, y1 - y0, along, y1 - y0],
      );
      along += l;
    }
    if (roof) this.look(...(roof as [any, any]));
    const c = r.map((p) => new THREE.Vector2(p[0], p[1]));
    for (const t of THREE.ShapeUtils.triangulateShape(c, [])) {
      const o = [t[0], t[1], t[2]],
        s = (c[o[1]].x - c[o[0]].x) * (c[o[2]].y - c[o[0]].y) - (c[o[2]].x - c[o[0]].x) * (c[o[1]].y - c[o[0]].y);
      if (s > 0) o.reverse();
      for (const i of o) this.v(c[i].x, y1, c[i].y, 0, 1, 0, c[i].x, c[i].y);
    }
    return this;
  }
  /** Body of revolution along z: list of [z, radius, centre height, width scale]. */
  lathe(rings: number[][], sides = 20) {
    const pt = (r: number[], i: number) => {
      const a = (i / sides) * Math.PI * 2,
        [z, R, y = 0, w = 1] = r;
      return [Math.cos(a) * R * w, y + Math.sin(a) * R, z];
    };
    for (let k = 0; k < rings.length - 1; k++)
      for (let i = 0; i < sides; i++) {
        const a = rings[k],
          b = rings[k + 1],
          P = [pt(a, i), pt(a, i + 1), pt(b, i + 1), pt(b, i)],
          s = (a[1] - b[1]) / (b[0] - a[0] || 1e-3),
          nn = (j: number) => {
            const q = (j / sides) * Math.PI * 2,
              x = Math.cos(q),
              y = Math.sin(q),
              l = Math.hypot(1, s);
            return [x / l, y / l, s / l];
          },
          N = [nn(i), nn(i + 1), nn(i + 1), nn(i)],
          U = [i / sides, (i + 1) / sides, (i + 1) / sides, i / sides];
        for (const q of [0, 1, 2, 0, 2, 3]) this.v(...(P[q] as [any, any, any]), ...(N[q] as [any, any, any]), U[q], P[q][2]);
      }
    return this;
  }
  add(o) {
    const from = this.p.length;
    for (let i = 0; i < o.p.length / 3; i++) {
      this.colour = Array.from(o.c.subarray(i * 4, i * 4 + 3));
      this.kind = o.c[i * 4 + 3];
      this.v(o.p[i * 3], o.p[i * 3 + 1], o.p[i * 3 + 2], o.n[i * 3], o.n[i * 3 + 1], o.n[i * 3 + 2], o.t[i * 2], o.t[i * 2 + 1]);
    }
    return from;
  }
  get empty() {
    return !this.size;
  }
  geometry() {
    const g = new THREE.BufferGeometry(),
      f = (a, n: number) => new THREE.BufferAttribute(a.slice(), n);
    g.setAttribute('position', f(this.p, 3));
    g.setAttribute('uv', f(this.t, 2));
    if (!LITE) {
      g.setAttribute('normal', f(this.n, 3));
      g.setAttribute('aLook', f(this.c, 4));
      return g;
    }
    // half the room on a phone: directions and colours do not need 32 bits
    const N = this.n,
      C = this.c,
      c = N.length / 3,
      n = new Int16Array(c * 4),
      look = new Uint16Array(C.length),
      half = THREE.DataUtils.toHalfFloat;
    let was = NaN,
      bits = 0;
    for (let i = 0; i < c; i++) {
      const x = N[i * 3],
        y = N[i * 3 + 1],
        z = N[i * 3 + 2],
        l = 32767 / (Math.hypot(x, y, z) || 1);
      n[i * 4] = x * l;
      n[i * 4 + 1] = y * l;
      n[i * 4 + 2] = z * l;
    }
    for (let i = 0; i < C.length; i++) {
      if (C[i] !== was) bits = half((was = C[i]));
      look[i] = bits;
    }
    g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true));
    g.setAttribute('aLook', new THREE.Float16BufferAttribute(look, 4));
    return g;
  }
}
/** Same shape many times. */
/** The ball around things set out by an iPlace list (x, y, z in every four numbers), each reaching r from its own place. */
export function placedBall(a: ArrayLike<number>, r: number) {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < a.length; i += 4)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], a[i + k]);
      hi[k] = Math.max(hi[k], a[i + k]);
    }
  const c = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
  return new THREE.Sphere(c, a.length ? Math.hypot(hi[0] - c.x, hi[1] - c.y, hi[2] - c.z) + r : -1);
}
/** The ball around a mesh in its own frame: kept with the shape, and made again when the places of an instanced one change. */
export function ballOf(m): THREE.Sphere {
  if (m.userData.ball) return m.userData.ball;
  const g = m.geometry,
    P = g.attributes.iPlace,
    v = P ? P.version + g.instanceCount * 1e4 : 0;
  if (g.userData.ball && g.userData.ballFor === v) return g.userData.ball;
  if (!P) {
    g.computeBoundingSphere();
    g.userData.ball = g.boundingSphere;
  } else {
    const p = g.attributes.position;
    let r = 0;
    for (let i = 0; i < p.count; i++) r = Math.max(r, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)));
    g.userData.ball = placedBall(P.array.subarray(0, Math.min(g.instanceCount, P.count) * 4), r);
  }
  g.userData.ballFor = v;
  return g.userData.ball;
}
/** Where the wind comes from, in degrees. Calm air has no direction: 0, as real instruments show it. */
export const windFrom = (w: ArrayLike<number>) =>
  Math.hypot(w[0], w[2]) < 0.4 ? 0 : ((Math.atan2(-w[0], w[2]) * 180) / Math.PI + 360) % 360;
/** Draws one shape at many places in a single call. */
export function many(shape, places, tints?) {
  const b = shape.isBufferGeometry ? shape : shape.geometry(),
    g = new THREE.InstancedBufferGeometry();
  for (const k in b.attributes) g.setAttribute(k, b.attributes[k]);
  g.index = b.index;
  const a = new THREE.InstancedBufferAttribute(new Float32Array(places), 4),
    t = new THREE.InstancedBufferAttribute(new Float32Array(tints ?? places.map(() => 1)), 4);
  a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iPlace', a);
  g.setAttribute('iTint', t);
  g.instanceCount = places.length / 4;
  return g;
}

/** Cloud noise: rounded cells for the lumps, smooth noise for the drift between them. */
export function noise() {
  const n = 512,
    out = new Float32Array(n * n);
  const rnd = (x: number, y: number, k: number) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  let gain = 0.5;
  for (let f = 4, k = 0; f <= 128; f *= 2, k++, gain *= 0.55)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const px = (x / n) * f,
          py = (y / n) * f,
          ix = Math.floor(px),
          iy = Math.floor(py),
          fx = px - ix,
          fy = py - iy;
        const v = (a: number, b: number) => rnd((ix + a) % f, (iy + b) % f, k * 3),
          u = fade(fx),
          w = fade(fy);
        const soft = (v(0, 0) * (1 - u) + v(1, 0) * u) * (1 - w) + (v(0, 1) * (1 - u) + v(1, 1) * u) * w;
        let near = 2;
        for (let b = -1; b <= 1; b++)
          for (let a = -1; a <= 1; a++) {
            const cx = (ix + a + f) % f,
              cy = (iy + b + f) % f,
              qx = a + rnd(cx, cy, k * 3 + 1) - fx,
              qy = b + rnd(cx, cy, k * 3 + 2) - fy;
            near = Math.min(near, qx * qx + qy * qy);
          }
        out[y * n + x] += gain * (soft * 0.55 + Math.max(0, 1 - near) * 0.45);
      }
  let lo = Infinity,
    hi = -Infinity;
  for (const v of out) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const half = new Uint16Array(n * n);
  for (let i = 0; i < out.length; i++) {
    out[i] = (out[i] - lo) / (hi - lo);
    half[i] = THREE.DataUtils.toHalfFloat(out[i]);
  }
  return { values: out, half, n };
}

/** Noise in three dimensions for the clouds, 64 cells a side, repeating. r: rounded lumps on a soft swell, g: finer curls. */
export function puffs() {
  const n = 64,
    out = new Uint8Array(n * n * n * 2),
    rnd = (i: number, k: number) => {
      let h = Math.imul(i + 1, 374761393) ^ Math.imul(k + 1, 668265263);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
  /** 1 at the middle of a cell, 0 between cells; f cells a side. */
  const lumps = (f: number, k: number) => {
    const v = new Float32Array(n * n * n),
      s = n / f,
      pts = new Float32Array(f * f * f * 3);
    for (let i = 0; i < f * f * f; i++) for (let a = 0; a < 3; a++) pts[i * 3 + a] = rnd(i, k + a);
    const near = new Float32Array(81);
    for (let cz = 0; cz < f; cz++)
      for (let cy = 0; cy < f; cy++)
        for (let cx = 0; cx < f; cx++) {
          let m = 0;
          for (let c = -1; c <= 1; c++)
            for (let b = -1; b <= 1; b++)
              for (let a = -1; a <= 1; a++) {
                const i = (((cz + c + f) % f) * f + ((cy + b + f) % f)) * f + ((cx + a + f) % f);
                near[m++] = a + pts[i * 3];
                near[m++] = b + pts[i * 3 + 1];
                near[m++] = c + pts[i * 3 + 2];
              }
          for (let z = 0; z < s; z++)
            for (let y = 0; y < s; y++)
              for (let x = 0; x < s; x++) {
                const px = (x + 0.5) / s,
                  py = (y + 0.5) / s,
                  pz = (z + 0.5) / s;
                let d = 9;
                for (let i = 0; i < 81; i += 3) {
                  const X = near[i] - px,
                    Y = near[i + 1] - py,
                    Z = near[i + 2] - pz,
                    q = X * X + Y * Y + Z * Z;
                  if (q < d) d = q;
                }
                v[((cz * s + z) * n + cy * s + y) * n + cx * s + x] = 1 - Math.min(1, Math.sqrt(d));
              }
        }
    return v;
  };
  const fade = (t: number) => t * t * (3 - 2 * t),
    swell = (f: number, k: number) => {
      const v = new Float32Array(n * n * n),
        at = (x: number, y: number, z: number) => rnd(((z % f) * f + (y % f)) * f + (x % f), k);
      for (let z = 0, i = 0; z < n; z++)
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++, i++) {
            const X = (x / n) * f,
              Y = (y / n) * f,
              Z = (z / n) * f,
              a = X | 0,
              b = Y | 0,
              c = Z | 0,
              p = fade(X - a),
              q = fade(Y - b),
              r = fade(Z - c),
              row = (B: number, C: number) => at(a, B, C) * (1 - p) + at(a + 1, B, C) * p;
            v[i] = (row(b, c) * (1 - q) + row(b + 1, c) * q) * (1 - r) + (row(b, c + 1) * (1 - q) + row(b + 1, c + 1) * q) * r;
          }
      return v;
    };
  const a = lumps(4, 1),
    b = lumps(8, 11),
    c = lumps(16, 21),
    s = swell(4, 31),
    t = swell(8, 41),
    R = new Float32Array(n * n * n),
    G = new Float32Array(n * n * n);
  for (let i = 0; i < R.length; i++) {
    R[i] = a[i] * 0.42 + b[i] * 0.24 + c[i] * 0.12 + s[i] * 0.14 + t[i] * 0.08;
    G[i] = b[i] * 0.55 + c[i] * 0.45;
  }
  [R, G].forEach((v, k) => {
    let lo = 9,
      hi = -9;
    for (const q of v) {
      if (q < lo) lo = q;
      if (q > hi) hi = q;
    }
    for (let i = 0; i < v.length; i++) out[i * 2 + k] = (255 * (v[i] - lo)) / (hi - lo);
  });
  return { values: out, n };
}
