// Taiwan as a quadtree of tiles: real relief, satellite colour, land cover and buildings, loaded around the aircraft.
import { THREE, V, clamp, smooth, material, texture, once, lean, noise, puffs, random, placedBall } from '../core/core';
import * as S from '../render/shaders';
import { get, getJson } from '../core/net';
import type { Prop } from './traffic';

export const HALF = 163840,
  SPAN = 327680,
  sizeOf = (l: number) => SPAN / 2 ** l;
/** Where there is a map, in metres: the first square with southern Taiwan below it, then the sea and coast around Kinmen, Matsu and Pengjia. Tile numbers start at the corner of the first square, so they go below 0 to the north and west. */
export const MAPPED = [
  [-HALF, -HALF, HALF, HALF * 1.5],
  [-HALF * 2, -HALF, -HALF, 0],
  [-HALF, -HALF * 2, 0, -HALF],
  [0, -HALF * 1.5, HALF, -HALF],
];
/** Whether a place has at least this much map around it. */
export const mapped = (x: number, z: number, pad = 0) =>
  [
    [0, 0],
    [pad, 0],
    [-pad, 0],
    [0, pad],
    [0, -pad],
  ].every(([a, b]) => MAPPED.some((q) => x + a >= q[0] && x + a <= q[2] && z + b >= q[1] && z + b <= q[3]));
const inflate = async (buf) => {
  const d = new DecompressionStream('deflate'),
    w = d.writable.getWriter();
  w.write(new Uint8Array(buf)).catch(() => {});
  w.close().catch(() => {});
  const r = d.readable.getReader(),
    parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    parts.push(value);
    n += value.length;
  }
  const all = new Uint8Array(n);
  n = 0;
  for (const q of parts) {
    all.set(q, n);
    n += q.length;
  }
  return all;
};
const bitmap = (buf, type: string, size?: number) =>
  createImageBitmap(new Blob([buf], { type }), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
    ...(size ? { resizeWidth: size, resizeHeight: size, resizeQuality: 'medium' } : {}),
  });
const scratch = document.createElement('canvas'),
  pen = scratch.getContext('2d', { willReadFrequently: true });
const pixels = (im: ImageBitmap, w = im.width, h = im.height) => {
  if (scratch.width < w) scratch.width = w;
  if (scratch.height < h) scratch.height = h;
  pen.drawImage(im, 0, 0, w, h);
  return pen.getImageData(0, 0, w, h).data;
};

/** The tallest a drawn tree gets for its size: the top of its crown times the most the vertex shader stretches it. */
export const TREE_TOP = 1.15;

/** Loads, builds and draws the tiles, and answers how high the ground is. */
export class Terrain {
  small: boolean;
  renderer: THREE.WebGLRenderer;
  aniso: number;
  noise: { values: Float32Array<ArrayBuffer>; half: Uint16Array<ArrayBuffer>; n: number };
  u: any;
  scene: THREE.Scene;
  casters: THREE.Scene;
  tier: number;
  tiles: Map<any, any>;
  packs: Map<any, any>;
  jobs: number;
  frame: number;
  queue: any[];
  keepOut: (x: number, z: number) => boolean;
  /** How tall a tree may be on ground that is y high, 0 for none at all. */
  headroom: (x: number, z: number, y: number) => number;
  grids: {
    256: THREE.BufferGeometry<THREE.NormalBufferAttributes>;
    128: THREE.BufferGeometry<THREE.NormalBufferAttributes>;
    64: THREE.BufferGeometry<THREE.NormalBufferAttributes>;
  };
  list: Set<any>;
  near_: any;
  reach: number;
  wanted: any[];
  shown: number;
  building: boolean;
  busy: number;
  total: any;
  cube: THREE.BufferGeometry;
  cell: number;
  R: number;
  per: number;
  slots: number;
  treeAt: THREE.Vector3;
  treeU: any;
  trees: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial, THREE.Object3DEventMap>;
  treeTiers: any[];
  treeCasts: any[];
  casting: boolean;
  poolA: Float32Array;
  poolB: Float32Array;
  count: Uint16Array;
  balls: THREE.Sphere[];
  groves: [number, number, THREE.Sphere][];
  woods = 0;
  thinned = NaN;
  shadeAt: any[];
  held: Map<any, any>;
  free: number[];
  closeMax: number;
  closeTrees: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial, THREE.Object3DEventMap>;
  lawn: number;
  lawnKeys: Int32Array<ArrayBuffer>;
  bladeU: any;
  blades: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial, THREE.Object3DEventMap>;
  closeFor: number;
  lawnAt: THREE.Vector3;
  last: number;
  grove: number[][];
  extra: number;
  spread: { mean: number; sd: number };
  puff: { values: Uint8Array<ArrayBuffer>; n: number };
  pending: boolean;
  roots: number[][];
  constructor(renderer: THREE.WebGLRenderer, small: boolean) {
    this.small = small;
    this.renderer = renderer;
    this.aniso = Math.min(small ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
    this.noise = noise();
    {
      const v = this.noise.values;
      let m = 0,
        q = 0;
      for (const a of v) {
        m += a;
        q += a * a;
      }
      m /= v.length;
      this.spread = { mean: m, sd: Math.sqrt(q / v.length - m * m) };
    }
    const M4 = () => ({ value: new THREE.Matrix4() }),
      num = (v: number) => ({ value: v }),
      vec = (...a) => ({ value: V(...a) });
    this.u = {
      uEye: vec(),
      uEyeM: vec(),
      uView: M4(),
      uSun: vec(0, 1, 0),
      uDrift: { value: new THREE.Vector2() },
      uCover: num(0.4),
      uBase: num(1.3),
      uTop: num(2.6),
      uHaze: num(1),
      uOld: { value: new THREE.Vector4(1, 1.3, 2.6, 1) },
      uNew: { value: new THREE.Vector4(1, 1.3, 2.6, 1) },
      uFront: { value: new THREE.Vector4(1, 0, 0, 0) },
      uTower: { value: new THREE.Vector4() },
      uBoil: num(0),
      uPuff: { value: this.solid() },
      uPixel: num(0.001),
      uNight: num(0),
      uFlashSky: num(0),
      uShower: vec(),
      uWaves: num(1),
      uWet: num(0),
      uTime: num(0),
      uDim: num(1),
      uScale: num(1000),
      uNoise: {
        value: texture(
          { data: this.noise.half, width: 512, height: 512 },
          { format: THREE.RedFormat, type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping },
        ),
      },
      uLampPos: vec(),
      uLampDir: vec(0, 0, 1),
      uLamp: num(0),
      uFire: { value: new THREE.Vector4() },
      uFlood: { value: Array.from({ length: 12 }, () => new THREE.Vector4()) },
      uFloodAim: { value: Array.from({ length: 12 }, () => new THREE.Vector2()) },
      uShade0: num(null),
      uShade1: num(null),
      uShadeM0: M4(),
      uShadeM1: M4(),
      uShadeOn: num(0),
      uLight: M4(),
      uPaint0: num(null),
      uPaint1: num(null),
      uPaint2: num(null),
      uPaint3: num(null),
      uFine: vec(),
      uPaintAt3: vec(0, 0, 1),
      uPaintAt0: vec(0, 0, 1),
      uPaintAt1: vec(0, 0, 1),
      uPaintAt2: vec(0, 0, 1),
      uSkyTone: vec(),
      uBelow: vec(),
      uSnow: { value: new THREE.Vector2(9e3, 0) },
      uFadeTree: num(small ? 1600 : 3000),
      uFadeHouse: num(small ? 4500 : 9000),
    };
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.casters = new THREE.Scene();
    this.casters.matrixWorldAutoUpdate = false;
    this.tier = 0;
    this.tiles = new Map();
    this.packs = new Map();
    this.jobs = 0;
    this.frame = 0;
    this.queue = [];
    this.keepOut = () => false;
    this.headroom = () => Infinity;
    this.grids = { 256: this.grid(256), 128: this.grid(128), 64: this.grid(64) };
    this.buildTrees();
  }
  async start() {
    this.list = new Set(await getJson('data/packs/list.json'));
    this.roots = [[0, 0, 0]];
    await this.coarse('base');
    this.coarse('far').catch(() => setTimeout(() => this.coarse('far').catch(() => {}), 20000)); // the outer islands, once Taiwan is there
  }
  /** Loads a pack of coarse tiles that stay. Those outside the first square are starting points of their own. */
  async coarse(name: string) {
    await this.pack(name);
    const K = [...this.packs.get(name).index.keys()] as string[];
    await Promise.all(K.map((k) => this.make(k, name)));
    for (const k of K) {
      const [l, x, y] = k.split('/').map(Number);
      if (l === 2 && (x < 0 || y < 0 || x > 3 || y > 3)) this.roots.push([l, x, y]);
    }
  }
  // ---------- files ----------
  packOf(l: number, x: number, y: number) {
    const n = (v: number) => (v < 0 ? `n${-v}` : v);
    return l < 3 ? (x < 0 || y < 0 ? 'far' : 'base') : `${n(x >> (l - 3))}-${n(y >> (l - 3))}`;
  }
  pack(name: string) {
    let p = this.packs.get(name);
    if (!p) {
      p = { index: null, used: this.frame };
      this.packs.set(name, p);
      p.wait = get(`data/packs/${name}.bin`, (data) => {
        const len = new DataView(data).getUint32(0, true);
        p.index = new Map(Object.entries(JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, len)))));
        p.data = data;
        p.from = 4 + len;
      }).catch((e) => {
        this.packs.delete(name);
        throw e;
      });
    }
    p.used = this.frame;
    return p.wait;
  }
  part(p, at) {
    return p.data.slice(p.from + at[0], p.from + at[0] + at[1]);
  }
  async make(key, from?: string) {
    if (this.tiles.has(key)) return this.tiles.get(key).wait;
    const [l, x, y] = key.split('/').map(Number),
      size = sizeOf(l),
      t: any = { key, l, x, y, size, x0: -HALF + x * size, z0: -HALF + y * size, ready: false, used: this.frame };
    this.tiles.set(key, t);
    t.wait = (async () => {
      const name = from ?? this.packOf(l, x, y);
      await this.pack(name);
      const p = this.packs.get(name),
        at = p.index.get(key);
      if (!at) {
        t.sea = t.ready = true;
        return;
      }
      const [cIm, photo, hIm, kIm] = await Promise.all([
        bitmap(this.part(p, at.c), 'image/webp', this.small ? (l === 2 ? 640 : 512) : 0),
        this.small ? bitmap(this.part(p, at.c), 'image/webp', l > 2 ? 384 : 512) : null,
        bitmap(this.part(p, at.h), 'image/png'),
        bitmap(this.part(p, at.k), 'image/png'),
      ]);
      const raw = pixels(hIm),
        n = 257,
        H = (t.h = new Float32Array(n * n));
      let low = 1e9,
        top = -1e9;
      for (let i = 0; i < n * n; i++) {
        const v = (raw[i * 4] * 256 + raw[i * 4 + 1]) / 16 - 10;
        H[i] = v;
        if (v < low) low = v;
        if (v > top) top = v;
      }
      t.low = low;
      t.top = top;
      const slope = new Uint8Array(n * n * 2),
        cell = size / 256;
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++) {
          const e = (H[r * n + Math.min(256, c + 1)] - H[r * n + Math.max(0, c - 1)]) / (Math.min(256, c + 1) - Math.max(0, c - 1)),
            s = (H[Math.min(256, r + 1) * n + c] - H[Math.max(0, r - 1) * n + c]) / (Math.min(256, r + 1) - Math.max(0, r - 1)),
            i = (r * n + c) * 2;
          slope[i] = clamp((e / cell / 6 + 0.5) * 255, 0, 255);
          slope[i + 1] = clamp((s / cell / 6 + 0.5) * 255, 0, 255);
        }
      const kraw = pixels(kIm);
      t.wet = new Uint8Array(65536);
      t.kind = l === 5 ? new Uint8Array(65536) : null;
      for (let i = 0; i < 65536; i++) {
        t.wet[i] = kraw[i * 4];
        if (t.kind) t.kind[i] = Math.round(kraw[i * 4 + 2] / 30);
      }
      if (l === 5) t.tone = new Uint8ClampedArray(pixels(cIm, 128, 128));
      t.photo = photo ?? cIm;
      /* what the maps on screen draw */ t.map = texture(cIm, { anisotropy: this.aniso });
      t.mask = texture(kIm);
      hIm.close();
      if (photo) for (const q of [t.map, t.mask]) this.renderer.initTexture(once(q));
      /* on a phone the large pictures live only on the graphics card from here on */ t.height = texture(
        { data: H, width: n, height: n },
        {
          format: THREE.RedFormat,
          type: THREE.FloatType,
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
          generateMipmaps: false,
        },
      );
      t.slope = texture({ data: slope, width: n, height: n }, { format: THREE.RGFormat, type: THREE.UnsignedByteType, unpackAlignment: 1 });
      t.u = {
        ...this.u,
        uMap: { value: t.map },
        uMask: { value: t.mask },
        uHeight: { value: t.height },
        uSlope: { value: t.slope },
        uOrigin: { value: V() },
        uTile: { value: new THREE.Vector4(t.x0 / 1000, t.z0 / 1000, size / 1000, 256) },
        uOpen: { value: new THREE.Vector4() },
        uFade: this.u.uFadeHouse,
      };
      t.mesh = new THREE.Mesh(
        this.grids[l === 5 && !this.small ? 256 : 128],
        material(S.terrainVertex, S.terrainFragment, t.u, { side: THREE.DoubleSide }),
      );
      t.mesh.frustumCulled = false;
      t.mesh.visible = false;
      this.scene.add(t.mesh);
      t.dispose = [
        () => {
          this.scene.remove(t.mesh);
          t.mesh.material.dispose();
          t.map.dispose();
          t.mask.dispose();
          t.height.dispose();
          t.slope.dispose();
          cIm.close?.();
          photo?.close?.();
          kIm.close?.();
        },
      ];
      if (l === 5) t.town = { b: at.b && this.part(p, at.b), p: at.p && this.part(p, at.p) };
      t.sphere = new THREE.Sphere(V(size / 2, (low + top) / 2, size / 2), Math.hypot(size / 2, size / 2, (top - low) / 2 + 200));
      t.ready = true;
    })();
    t.wait.catch((e) => {
      console.warn('tile', key, e.message);
      this.tiles.delete(key);
    });
    return t.wait;
  }
  async build(t) {
    // houses
    const { b, p } = t.town;
    t.deed = t.town;
    t.town = null;
    if (!b) return;
    let raw, polys;
    try {
      raw = await inflate(b);
      polys = p ? JSON.parse(new TextDecoder().decode(await inflate(p))) : [];
    } catch (e) {
      if ((t.tries = (t.tries ?? 0) + 1) < 4) t.town = { b, p };
      throw e;
    }
    const n = raw.length / 9,
      at = new Float32Array(n * 4),
      sz = new Float32Array(n * 4);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const x = (((raw[i] << 8) | raw[n + i]) / 65535) * 10240,
        z = (((raw[2 * n + i] << 8) | raw[3 * n + i]) / 65535) * 10240;
      if (this.keepOut(t.x0 + x, t.z0 + z)) continue;
      const h = raw[7 * n + i];
      at.set([x, this.inTile(t, x, z), z, (raw[6 * n + i] / 255) * Math.PI], k * 4);
      sz.set([raw[4 * n + i] / 2, h + 2, raw[5 * n + i] / 2, (raw[8 * n + i] / 256) * 0.98], k * 4);
      k++;
    }
    // Houses are drawn in blocks of about 1.3 km, so that the ones behind you and far from the shadow cost nothing.
    const skin = material(S.houseVertex, S.houseFragment, t.u),
      dark = material(S.depthVertex.house, S.depthFragment, t.u, { side: THREE.DoubleSide }),
      blocks = new Map<number, number[]>();
    t.houses = new THREE.Group();
    t.houseCast = new THREE.Group();
    for (let i = 0; i < k; i++) {
      const b = ((at[i * 4 + 2] / 1280) | 0) * 9 + ((at[i * 4] / 1280) | 0);
      (blocks.get(b) ?? blocks.set(b, []).get(b)).push(i);
    }
    for (const ids of blocks.values()) {
      const g = new THREE.InstancedBufferGeometry(),
        A = new Float32Array(ids.length * 4),
        Z = new Float32Array(ids.length * 4);
      ids.forEach((i, j) => {
        for (let q = 0; q < 4; q++) {
          A[j * 4 + q] = at[i * 4 + q];
          Z[j * 4 + q] = sz[i * 4 + q];
        }
      });
      if (this.cube.index) g.index = this.cube.index;
      g.setAttribute('position', this.cube.attributes.position);
      g.setAttribute('normal', this.cube.attributes.normal);
      g.setAttribute('iPlace', new THREE.InstancedBufferAttribute(A, 4));
      g.setAttribute('iSize', new THREE.InstancedBufferAttribute(Z, 4));
      g.instanceCount = ids.length;
      const top = Z.reduce((m, v, j) => (j % 4 === 1 ? Math.max(m, v) : m), 0),
        m = new THREE.Mesh(g, skin),
        c = new THREE.Mesh(g, dark);
      m.frustumCulled = c.frustumCulled = false;
      m.renderOrder = -1;
      const s = placedBall(A, 25 + top);
      m.userData.ball = c.userData.ball = s;
      t.houses.add(m);
      t.houseCast.add(c);
    }
    this.scene.add(t.houses);
    this.casters.add(t.houseCast);
    const P = [],
      N = [],
      W = [];
    for (const q of polys) {
      const ring = [];
      let x = 0,
        z = 0;
      for (let i = 2; i < q.length; i += 2) {
        x += q[i];
        z += q[i + 1];
        ring.push(new THREE.Vector2(x / 10, z / 10));
      }
      if (this.keepOut(t.x0 + ring[0].x, t.z0 + ring[0].y)) continue;
      if (
        q[0] > 60 &&
        [
          [92299, -125899],
          [-35957, 142632],
        ].some((k) => Math.hypot(t.x0 + ring[0].x - k[0], t.z0 + ring[0].y - k[1]) < 110)
      )
        continue;
      if (THREE.ShapeUtils.area(ring) > 0) ring.reverse();
      let g0 = 1e9;
      for (const v of ring) g0 = Math.min(g0, this.inTile(t, v.x, v.y));
      const h = Math.max(4, q[0]),
        top = g0 + h,
        seed = (q[1] / 256) * 0.98;
      let s = 0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i],
          c = ring[(i + 1) % ring.length],
          l = a.distanceTo(c),
          nx = -(c.y - a.y) / l,
          nz = (c.x - a.x) / l;
        if (l < 0.05) continue;
        for (const [v, u, y] of [
          [a, s, -2],
          [c, s + l, -2],
          [c, s + l, h],
          [a, s, -2],
          [c, s + l, h],
          [a, s, h],
        ]) {
          P.push(v.x, g0 + y, v.y);
          N.push(nx, 0, nz);
          W.push(u, y, h, seed);
        }
        s += l;
      }
      for (const f of THREE.ShapeUtils.triangulateShape(ring, []))
        for (const i of f) {
          P.push(ring[i].x, top, ring[i].y);
          N.push(0, 1, 0);
          W.push(0, h, h, seed);
        }
    }
    if (P.length) {
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
      g2.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3));
      g2.setAttribute('aWall', new THREE.BufferAttribute(new Float32Array(W), 4));
      t.blocks = new THREE.Mesh(lean(g2), material(S.blockVertex, S.houseFragment, t.u, { side: THREE.DoubleSide }));
      t.blocks.frustumCulled = false;
      t.blocks.renderOrder = -1;
      this.scene.add(t.blocks);
    }
    t.raze = () => {
      for (const m of t.houses.children) m.geometry.dispose();
      skin.dispose();
      dark.dispose();
      this.scene.remove(t.houses);
      if (t.blocks) {
        this.scene.remove(t.blocks);
        t.blocks.geometry.dispose();
        t.blocks.material.dispose();
      }
      this.casters.remove(t.houseCast);
      t.houses = t.blocks = t.houseCast = t.raze = null;
    };
    if (!t.razed) t.dispose.push(() => t.raze?.());
    t.razed = true;
  }
  /** Clear and rebuild the town round an airport that has just been laid out, so no house stands in it. */
  resettle(x: number, z: number, r = 5000) {
    for (const t of this.tiles.values())
      if (t.raze && t.deed && x > t.x0 - r && x < t.x0 + t.size + r && z > t.z0 - r && z < t.z0 + t.size + r) {
        t.raze();
        t.town = t.deed;
      }
  }
  // ---------- the ground as numbers ----------
  inTile(t, x: number, z: number) {
    const n = 257,
      k = 256 / t.size,
      u = clamp(x * k, 0, 255.9999),
      v = clamp(z * k, 0, 255.9999),
      c = u | 0,
      r = v | 0,
      a = u - c,
      b = v - r,
      H = t.h,
      i = r * n + c;
    return (H[i] * (1 - a) + H[i + 1] * a) * (1 - b) + (H[i + n] * (1 - a) + H[i + n + 1] * a) * b;
  }
  tileAt(x: number, z: number) {
    const c = this.near_;
    if (c && c.ready && !c.gone && x >= c.x0 && z >= c.z0 && x < c.x0 + c.size && z < c.z0 + c.size) return c;
    for (let l = 5; l >= 0; l--) {
      const s = sizeOf(l),
        t = this.tiles.get(`${l}/${Math.floor((x + HALF) / s)}/${Math.floor((z + HALF) / s)}`);
      if (t?.ready) {
        if (l === 5 && !t.sea) this.near_ = t;
        return t;
      }
    }
    return null;
  }
  ground(x: number | number | Prop, z: number | number | Prop) {
    const t = this.tileAt(x as any, z as any);
    return t && !t.sea ? Math.max(0, this.inTile(t, (x as any) - t.x0, (z as any) - t.z0)) : 0;
  }
  wet(x: number, z: number) {
    const t = this.tileAt(x, z);
    if (!t || t.sea) return true;
    const k = 256 / t.size;
    return t.wet[(((z - t.z0) * k) | 0) * 256 + (((x - t.x0) * k) | 0)] > 127;
  }
  kindAt(x: number, z: number) {
    const s = 10240,
      t = this.tiles.get(`5/${Math.floor((x + HALF) / s)}/${Math.floor((z + HALF) / s)}`);
    return t?.kind ? t.kind[(((z - t.z0) / 40) | 0) * 256 + (((x - t.x0) / 40) | 0)] : t?.sea ? 0 : -1;
  }
  toneAt(x: number, z: number) {
    const t = this.tileAt(x, z);
    if (!t?.tone) return [0.02, 0.04, 0.012];
    const i = ((((z - t.z0) / 80) | 0) * 128 + (((x - t.x0) / 80) | 0)) * 4;
    return [0, 1, 2].map((k) => (t.tone[i + k] / 255) ** 2.2);
  }
  solid() {
    this.puff = puffs();
    const { values, n } = this.puff,
      t = new THREE.Data3DTexture(values, n, n, n);
    Object.assign(t, {
      format: THREE.RGFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      wrapR: THREE.RepeatWrapping,
      generateMipmaps: true,
      unpackAlignment: 1,
      needsUpdate: true,
    });
    return t;
  }
  /** The shader's 2D noise. */
  noiseAt(a: number, b: number) {
    const { values, n } = this.noise;
    a = (a - Math.floor(a)) * n - 0.5;
    b = (b - Math.floor(b)) * n - 0.5;
    const i = Math.floor(a),
      j = Math.floor(b),
      f = a - i,
      g = b - j,
      v = (p: number, q: number) => values[((j + q + n) % n) * n + ((i + p + n) % n)];
    return (v(0, 0) * (1 - f) + v(1, 0) * f) * (1 - g) + (v(0, 1) * (1 - f) + v(1, 1) * f) * g;
  }
  /** 0 ahead of the weather front, 1 behind it. x and z in km. */
  behind(x: number, z: number) {
    const f = this.u.uFront.value;
    return f.w <= 0 ? 1 : smooth(-f.w, f.w, f.z - x * f.x - z * f.y);
  }
  cells(x: number, z: number) {
    return this.noiseAt(z / 74 + 0.31, x / 74 + 0.31) * 0.68 + this.noiseAt(x / 23 + 0.17, z / 23 + 0.17) * 0.32;
  }
  /** The cloud over a place in km: how solid, base, top, heaps. Mirrors the shader. */
  column(x: number, z: number) {
    const u = this.u,
      k = this.behind(x, z),
      a = u.uOld.value,
      b = u.uNew.value,
      m = (p: number, q: number) => p + (q - p) * k,
      w = m(a.w, b.w),
      base = m(a.y, b.y),
      high = m(a.z, b.z),
      X = x - u.uDrift.value.x,
      Z = z - u.uDrift.value.y,
      tall = m(u.uTower.value.x, u.uTower.value.y);
    const n =
      this.noiseAt(X / 160, Z / 160) * (0.5 - 0.2 * w) +
      this.noiseAt(Z / 24, X / 24) * 0.36 +
      this.noiseAt(X / 5.5, Z / 5.5) * (0.14 + 0.2 * w);
    let c = clamp((n - m(a.x, b.x)) / 0.115, 0, 1),
      top = base + (high - base) * ((0.72 + 0.28 * c) * (1 - w) + (0.12 + 0.88 * c ** 0.8) * w);
    if (tall > high + 0.05) {
      const t = smooth(0.47, 0.72, this.cells(X, Z));
      c = Math.max(c, smooth(0, 0.5, t));
      top += (tall * (0.62 + 0.8 * this.noiseAt(Z / 48 + 0.6, X / 48 + 0.6)) - top) * t * (2 - t);
    }
    return [c, base - (this.noiseAt(Z / 11, X / 11) - 0.47) * 0.405 * (1 - w) * base, top, w];
  }
  /** How deep a point is inside cloud, 0 to 1. Mirrors the shader without its small curls. */
  cloudAt(x: number, y: number, z: number) {
    const km = y / 1000,
      [c, base, top, w] = this.column(x / 1000, z / 1000);
    if (c <= 0 || km <= base || km >= top) return 0;
    const u = this.u,
      up = (km - base) / Math.max(top - base, 0.05),
      tall = smooth(3, 6, top - base),
      L = 2.6 + 2.6 * tall,
      { values, n } = this.puff,
      g = (v: number) => {
        const q = Math.floor((v / L - Math.floor(v / L)) * n);
        return Math.min(n - 1, q);
      },
      s = values[((g(z / 1000 - u.uDrift.value.y) * n + g(km - u.uBoil.value)) * n + g(x / 1000 - u.uDrift.value.x)) * 2] / 255;
    const body =
      smooth(0, 0.8 + 0.2 * tall, c) * smooth(0, 0.09, (km - base) * (0.35 + 0.65 * w)) * (1 - smooth(0.45 + 0.15 * tall, 1, up));
    return clamp((body - (1 - s) * (0.55 + 0.5 * w) * (1 - 0.25 * smooth(0.7, 1, u.uCover.value))) * 3.6, 0, 1);
  }
  /** Sunlight that gets through the clouds to a point, 0 to 1. */
  sunThrough(p: number[]) {
    const s = this.u.uSun.value;
    if (s.y < 0.02) return 1;
    let d = 0;
    for (const t of [60, 180, 400, 800, 1500, 2600, 4200]) d += this.cloudAt(p[0] + s.x * t, p[1] + s.y * t, p[2] + s.z * t) * t * 0.45;
    return Math.exp(-d / 160);
  }
  // ---------- choosing what to draw ----------
  grid(n: number) {
    const pos = [],
      idx = [],
      id = (i: number, j: number) => j * (n + 1) + i;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push(i / n, 0, j / n);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) idx.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1));
    const rim = [];
    for (let i = 0; i < n; i++) rim.push([i, 0]);
    for (let j = 0; j < n; j++) rim.push([n, j]);
    for (let i = n; i > 0; i--) rim.push([i, n]);
    for (let j = n; j > 0; j--) rim.push([0, j]);
    const base = pos.length / 3;
    rim.forEach(([i, j]) => pos.push(i / n, 1, j / n));
    rim.forEach(([i, j], k) => {
      const m = (k + 1) % rim.length,
        a = id(i, j),
        b = id(...(rim[m] as [any, any]));
      idx.push(a, b, base + k, b, base + m, base + k);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }
  gap(l: number, x: number, y: number, e: THREE.Vector3) {
    const s = sizeOf(l),
      x0 = -HALF + x * s,
      z0 = -HALF + y * s;
    return Math.hypot(Math.max(x0 - e.x, 0, e.x - x0 - s), Math.max(z0 - e.z, 0, e.z - z0 - s), Math.max(0, e.y - 1500) * 0.8);
  }
  exists(l: number, x: number, y: number) {
    if (l < 3) return !!this.packs.get(this.packOf(l, x, y))?.index?.has(`${l}/${x}/${y}`);
    const n = this.packOf(l, x, y);
    if (!this.list.has(n)) return false;
    const p = this.packs.get(n);
    return !p?.index || p.index.has(`${l}/${x}/${y}`);
  }
  /** Land drawn at this place, by a tile of this size or a coarser one that is not cut up any further. */
  covered(l: number, x: number, y: number) {
    const kids = [0, 1, 2, 3];
    while (!this.exists(l, x, y)) {
      if (l < 3) return l < 2 && kids.some((k) => this.covered(l + 1, x * 2 + (k & 1), y * 2 + (k >> 1)));
      x >>= 1;
      y >>= 1;
      if (kids.some((k) => this.exists(l, x * 2 + (k & 1), y * 2 + (k >> 1)))) return false;
      l--;
    }
    return true;
  }
  walk(l: number, x: number, y: number, e: THREE.Vector3, out) {
    const key = `${l}/${x}/${y}`,
      t = this.tiles.get(key),
      d = this.gap(l, x, y, e),
      s = sizeOf(l);
    if (t) t.used = this.frame;
    if (l < 5 && d < s * this.reach) {
      const kids = [],
        b = 2;
      let all = true;
      for (let j = 0; j < b; j++)
        for (let i = 0; i < b; i++) {
          const X = x * 2 + i,
            Y = y * 2 + j;
          if (!this.exists(l + 1, X, Y)) continue;
          const k = this.tiles.get(`${l + 1}/${X}/${Y}`);
          if (!k) this.wanted.push([this.gap(l + 1, X, Y, e) + (l + 1) * 1500, `${l + 1}/${X}/${Y}`]);
          else k.used = this.frame;
          if (!k?.ready) all = false;
          else kids.push([X, Y]);
        }
      if (all && kids.length) {
        for (const [X, Y] of kids) this.walk(l + 1, X, Y, e, out);
        return;
      }
    }
    if (t?.ready && !t.sea) out.push([d, t]);
  }
  select(e: THREE.Vector3, view: THREE.Matrix4, far = 260000) {
    this.frame++;
    this.reach = this.small ? 0.5 : 0.85;
    this.wanted = [];
    const out = [];
    for (const [l, x, y] of this.roots) this.walk(l, x, y, e, out);
    this.wanted.sort((a, b) => a[0] - b[0]);
    if (this.jobs < 3 && this.wanted.length) {
      const k = this.wanted[0][1];
      this.jobs++;
      this.make(k)
        .catch(() => {})
        .finally(() => this.jobs--);
    }
    const f = new THREE.Frustum().setFromProjectionMatrix(view),
      ball = new THREE.Sphere();
    for (const t of this.tiles.values())
      if (t.mesh) {
        t.mesh.visible = false;
        for (const m of [t.houses, t.blocks]) if (m) m.visible = false;
        if (t.houseCast) t.houseCast.visible = false;
      }
    this.shown = 0;
    let building = false;
    for (const [d, t] of out) {
      t.u.uOrigin.value.set(t.x0 - e.x, -e.y, t.z0 - e.z);
      if (d > far) continue;
      ball.center.copy(t.sphere.center).add(t.u.uOrigin.value);
      ball.center.y -= Math.min(4000, (d * d) / 12742000);
      ball.radius = t.sphere.radius + (t.size > 5e4 ? 3000 : 100);
      const seen = f.intersectsSphere(ball);
      if (seen && t.l) {
        const sea = (x: number, y: number) => (this.covered(t.l, x, y) ? 0 : 1);
        t.u.uOpen.value.set(sea(t.x - 1, t.y), sea(t.x, t.y - 1), sea(t.x + 1, t.y), sea(t.x, t.y + 1));
      }
      t.mesh.visible = seen;
      t.mesh.renderOrder = d + 10;
      if (seen) this.shown++;
      const town = t.l === 5 && d < this.u.uFadeHouse.value && e.y - t.low < 9000;
      if (t.town && town && !building && !this.building) {
        building = this.building = true;
        this.build(t)
          .catch((x) => {
            console.warn('town', x);
          })
          .finally(() => (this.building = false));
      }
      if (t.houses) {
        t.houses.visible = seen && town;
        if (t.houses.visible)
          for (const m of t.houses.children) {
            const s = m.userData.ball;
            ball.center.copy(s.center).add(t.u.uOrigin.value);
            ball.radius = s.radius;
            m.visible = ball.center.length() - s.radius < this.u.uFadeHouse.value && f.intersectsSphere(ball);
          }
        if (t.blocks) t.blocks.visible = seen && town;
        t.houseCast.visible = town && d < 800;
      }
    }
    if (this.frame % 60 === 0) this.tidy();
    this.busy = this.wanted.length;
  }
  /** now: a new place has just been loaded, so everything the walk did not touch since that frame goes at once. */
  tidy(now?: number) {
    if (now !== undefined) {
      for (const t of [...this.tiles.values()])
        if (t.ready && t.l > 2 && t.used < now) {
          for (const d of t.dispose ?? []) d();
          t.gone = true;
          this.tiles.delete(t.key);
        }
      for (const [k, v] of [...this.packs]) if (k !== 'base' && k !== 'far' && v.index && v.used < now) this.packs.delete(k);
      return;
    }
    const cap = this.small ? 34 : 72,
      l = [...this.tiles.values()]
        .filter((t) => t.ready && t.l > 2 && this.frame - t.used > (this.small ? 120 : 240))
        .sort((a, b) => a.used - b.used);
    let n = this.tiles.size;
    for (const t of l) {
      if (n <= cap) break;
      for (const d of t.dispose ?? []) d();
      t.gone = true;
      this.tiles.delete(t.key);
      n--;
    }
    const p = [...this.packs.entries()]
      .filter(([k, v]) => k !== 'base' && k !== 'far' && v.index && this.frame - v.used > (this.small ? 200 : 600))
      .sort((a, b) => a[1].used - b[1].used);
    while (this.packs.size > (this.small ? 5 : 16) && p.length) this.packs.delete(p.shift()[0]);
  }
  /** Only the ground close around an airport, from one small pack: enough for the airport and the aircraft in front of the menu. The rest follows while they are on show. */
  async nearby(icao: string) {
    const name = `show-${icao}`;
    await this.pack(name);
    await Promise.all([...this.packs.get(name).index.keys()].map((k: string) => this.make(k, name)));
    this.packs.delete(name);
  }
  /** Loads everything a camera at this place needs, for starts. */
  async settle(x: number, y: number, z: number, onStep?) {
    const e = V(x, y, z),
      from = this.frame + 1;
    this.reach = this.small ? 0.5 : 0.85;
    let bad = null;
    for (let round = 0; round < 9; round++) {
      this.frame++;
      this.wanted = [];
      for (const [l, x, y] of this.roots) this.walk(l, x, y, e, []);
      if (!this.wanted.length) break;
      const need = this.wanted.sort((a, b) => a[0] - b[0]).map((w) => w[1]);
      this.total = Math.max(this.total ?? 0, need.length);
      let done = 0;
      for (let i = 0; i < need.length; i += 4) {
        await Promise.all(
          need.slice(i, i + 4).map((k) =>
            this.make(k).catch((e) => {
              bad = e;
            }),
          ),
        );
        done += 4;
        onStep?.(round, Math.min(1, done / need.length));
        if (bad) break;
      }
      if (bad) break;
    }
    const t = this.tileAt(x, z);
    if (bad && t?.l !== 5) {
      this.total = 0;
      throw bad;
    }
    if (t?.town) {
      this.building = true;
      await this.build(t).catch(() => {});
      this.building = false;
    }
    this.total = 0;
    if (this.small && !bad) this.tidy(from);
  }
  // ---------- trees ----------
  buildTrees() {
    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    this.cube = box;
    if (!this.small) {
      const P: number[] = [],
        N: number[] = [],
        add = (n: number[], ...q: number[][]) => {
          for (const i of [0, 1, 2, 0, 2, 3]) {
            P.push(...q[i]);
            N.push(...n);
          }
        },
        f = box.toNonIndexed();
      P.push(...f.attributes.position.array);
      N.push(...f.attributes.normal.array); // the shed on the roof: x is 9 or 11 for its two sides, y 1.2 below and 2 above
      const c = (x: number, y: number, z: number) => [x > 0 ? 11 : 9, y ? 2 : 1.2, z];
      add([1, 0, 0], c(1, 0, 1), c(1, 0, -1), c(1, 1, -1), c(1, 1, 1));
      add([-1, 0, 0], c(-1, 0, -1), c(-1, 0, 1), c(-1, 1, 1), c(-1, 1, -1));
      add([0, 0, 1], c(-1, 0, 1), c(1, 0, 1), c(1, 1, 1), c(-1, 1, 1));
      add([0, 0, -1], c(1, 0, -1), c(-1, 0, -1), c(-1, 1, -1), c(1, 1, -1));
      add([0, 1, 0], c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1), c(-1, 1, -1));
      this.cube = new THREE.BufferGeometry();
      this.cube.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      this.cube.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    }
    // A crown of two rounded lumps on a trunk.
    const lumps = [];
    for (const [x, y, z, r] of this.small
      ? [[0, 0.62, 0, 0.42]]
      : [
          [0.05, 0.68, 0, 0.34],
          [-0.2, 0.52, 0.12, 0.27],
          [0.16, 0.48, -0.16, 0.27],
        ]) {
      const g = new THREE.IcosahedronGeometry(1, 0),
        P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const n = [P.getX(i), P.getY(i), P.getZ(i)];
        lumps.push([x + n[0] * r, y + n[1] * r, z + n[2] * r, ...n]);
      }
    }
    const trunk = new THREE.CylinderGeometry(0.02, 0.03, 0.5, 4, 1, true).toNonIndexed();
    for (let i = 0; i < trunk.attributes.position.count; i++)
      lumps.push([
        trunk.attributes.position.getX(i),
        trunk.attributes.position.getY(i) + 0.25,
        trunk.attributes.position.getZ(i),
        trunk.attributes.normal.getX(i),
        0,
        trunk.attributes.normal.getZ(i),
      ]);
    this.cell = 320;
    this.R = this.small ? 5 : 9;
    this.per = this.small ? 100 : 200;
    this.slots = Math.ceil(Math.PI * (this.R + 1.3) ** 2);
    this.extra = this.small ? 320 : 1400;
    const count = this.slots * this.per + this.extra,
      g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        lumps.flatMap((v) => v.slice(0, 3)),
        3,
      ),
    );
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        lumps.flatMap((v) => v.slice(3)),
        3,
      ),
    );
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(lumps.length * 2), 2));
    for (const n of ['iPlace', 'iTone']) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(n, a);
    }
    g.instanceCount = 0;
    this.poolA = new Float32Array(count * 4);
    this.poolB = new Float32Array(count * 4);
    this.count = new Uint16Array(this.slots);
    this.balls = Array.from({ length: this.slots }, () => new THREE.Sphere());
    this.groves = [];
    // Further away a tree is one or two lumps without a trunk; nobody can tell.
    const less = (n: number) => {
      const q = new THREE.InstancedBufferGeometry();
      for (const [k, w] of [
        ['position', 3],
        ['normal', 3],
        ['uv', 2],
      ] as [string, number][])
        q.setAttribute(k, new THREE.Float32BufferAttribute((g.attributes[k].array as Float32Array).slice(0, n * 3 * w), w));
      for (const k of ['iPlace', 'iTone'])
        q.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage));
      q.instanceCount = 0;
      return q;
    };
    this.treeAt = V();
    const u = {
      ...this.u,
      uOrigin: { value: V() },
      uFade: this.u.uFadeTree,
      uNear: { value: V(0, 0, 0) },
      uSight: { value: new THREE.Vector4() },
      uSightWide: { value: 0 },
    };
    this.treeU = u;
    this.trees = new THREE.Mesh(g, material(S.treeVertex, S.treeFragment, u));
    this.trees.frustumCulled = false;
    this.trees.renderOrder = 5;
    this.scene.add(this.trees);
    this.treeTiers = [
      this.trees,
      ...(this.small ? [20] : [40, 20]).map((n) => {
        const m = new THREE.Mesh(less(n), this.trees.material);
        m.frustumCulled = false;
        m.renderOrder = 5;
        this.scene.add(m);
        return m;
      }),
    ];
    const dark = material(S.depthVertex.tree, S.depthFragment, u, { side: THREE.DoubleSide });
    this.treeCasts = [less(this.small ? 28 : 68), less(this.small ? 20 : 40)].map((q) => {
      const m = new THREE.Mesh(q, dark);
      m.frustumCulled = false;
      m.userData.free = true;
      this.casters.add(m);
      return m;
    });
    this.held = new Map();
    this.free = Array.from({ length: this.slots }, (_, i) => i);
  }
  /** Trees with leaves you can see, for the ones closest to the camera. */
  buildClose() {
    const P = [],
      N = [],
      T = [],
      rnd = random(77),
      face = (a, b, c, n, t) => {
        for (const [v, m, q] of [
          [a, n[0], t[0]],
          [b, n[1], t[1]],
          [c, n[2], t[2]],
        ]) {
          P.push(...v);
          N.push(...m);
          T.push(...q);
        }
      },
      limb = (a: number[], b: number[], r0: number, r1: number) => {
        const A = V(...a),
          B = V(...b),
          d = B.clone().sub(A).normalize(),
          x = V(1, 0, 0.2).cross(d).normalize(),
          z = d.clone().cross(x);
        for (let i = 0; i < 6; i++) {
          const q = (k: number, C: THREE.Vector3, r: number) => {
              const o = x
                .clone()
                .multiplyScalar(Math.cos(k * 1.0472))
                .addScaledVector(z, Math.sin(k * 1.0472));
              return [C.clone().addScaledVector(o, r).toArray(), o.toArray(), [-1, k]];
            },
            s = [q(i, A, r0), q(i + 1, A, r0), q(i + 1, B, r1), q(i, B, r1)];
          for (const t of [
            [0, 2, 1],
            [0, 3, 2],
          ])
            face(
              ...(t.map((k) => s[k][0]) as [any, any, any]),
              t.map((k) => s[k][1]),
              t.map((k) => s[k][2]),
            );
        }
      };
    limb([0, 0, 0], [0.01, 0.3, 0], 0.032, 0.022);
    const heads = [
      [0.06, 0.74, 0.02, 0.25],
      [-0.2, 0.58, 0.12, 0.22],
      [0.2, 0.56, -0.15, 0.22],
      [-0.04, 0.55, -0.2, 0.2],
      [0.05, 0.56, 0.22, 0.2],
    ];
    for (const h of heads) limb([0.01, 0.27, 0], [h[0] * 0.8, h[1] - 0.04, h[2] * 0.8], 0.016, 0.005);
    for (const [x, y, z, r] of heads)
      for (let i = 0; i < 46; i++) {
        const u = rnd() * 2 - 1,
          a = rnd() * 6.283,
          k = Math.sqrt(1 - u * u),
          d = V(Math.cos(a) * k, u, Math.sin(a) * k),
          c = V(x, y, z).addScaledVector(d, r * (0.62 + 0.42 * rnd())),
          o = d
            .clone()
            .add(V(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5).multiplyScalar(1.3))
            .normalize(),
          t = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)
            .cross(o)
            .normalize(),
          b = o.clone().cross(t),
          s = 0.07 + rnd() * 0.05,
          q = [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([m, n]) =>
            c
              .clone()
              .addScaledVector(t, m * s)
              .addScaledVector(b, n * s)
              .toArray(),
          ),
          n = d
            .clone()
            .multiplyScalar(0.8)
            .add(
              c
                .clone()
                .sub(V(0, 0.55, 0))
                .normalize(),
            )
            .normalize()
            .toArray(),
          w = [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ];
        for (const f of [
          [0, 1, 2],
          [0, 2, 3],
        ])
          face(
            ...(f.map((k) => q[k]) as [any, any, any]),
            [n, n, n],
            f.map((k) => w[k]),
          );
      }
    const g = new THREE.InstancedBufferGeometry(),
      n = (this.closeMax = this.small ? 160 : 700);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
    for (const k of ['iPlace', 'iTone'])
      g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    this.closeTrees = new THREE.Mesh(
      g,
      material(S.treeVertex, S.treeFragment, this.treeU, { side: THREE.DoubleSide, defines: { CLOSE: 1 } }),
    );
    this.closeTrees.frustumCulled = false;
    this.closeTrees.renderOrder = 5;
    this.scene.add(this.closeTrees);
    // Grass
    const Q = [],
      r2 = random(5);
    for (let i = 0; i < 11; i++) {
      const a = r2() * 6.283,
        d = r2() * 0.3,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d,
        h = 0.07 + r2() * 0.13,
        l = (r2() - 0.5) * 0.12,
        m = (r2() - 0.5) * 0.12,
        t = r2() * 3.14,
        w = 0.007 + r2() * 0.006,
        c = Math.cos(t) * w,
        s = Math.sin(t) * w;
      Q.push(
        x - c,
        0,
        z - s,
        x + c,
        0,
        z + s,
        x + l * 0.4 + c * 0.7,
        h * 0.55,
        z + m * 0.4 + s * 0.7,
        x - c,
        0,
        z - s,
        x + l * 0.4 + c * 0.7,
        h * 0.55,
        z + m * 0.4 + s * 0.7,
        x + l,
        h,
        z + m,
      );
    }
    const b = new THREE.InstancedBufferGeometry(),
      side = (this.lawn = this.small ? 56 : 144);
    b.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3));
    b.setAttribute('iPlace', new THREE.InstancedBufferAttribute(new Float32Array(side * side * 4), 4).setUsage(THREE.DynamicDrawUsage));
    b.instanceCount = side * side;
    this.lawnKeys = new Int32Array(side * side * 2).fill(1e9);
    const u = { ...this.u, uOrigin: { value: V() }, uGust: { value: new THREE.Vector2(0.4, 0.2) } };
    this.bladeU = u;
    this.blades = new THREE.Mesh(b, material(S.bladeVertex, S.bladeFragment, u, { side: THREE.DoubleSide }));
    this.blades.frustumCulled = false;
    this.blades.renderOrder = 4;
    this.blades.visible = false;
    this.scene.add(this.blades);
  }
  near(e: THREE.Vector3) {
    if (!this.closeTrees) this.buildClose();
    const at = this.treeU.uNear.value,
      x = e.x - this.treeAt.x,
      z = e.z - this.treeAt.z,
      agl = e.y - this.ground(e.x, e.z),
      G = this.closeTrees.geometry,
      max = this.tier ? Math.min(150, this.closeMax) : this.closeMax;
    this.u.uFadeTree.value = this.small ? 1600 : this.tier > 1 ? 1700 : 3000;
    this.closeTrees.visible = this.trees.visible && agl < 260;
    if (!this.closeTrees.visible) {
      at.z = 0;
      this.closeFor = null;
    } else if (this.closeFor !== this.held.size + this.last * 1e3 || Math.hypot(at.x - x, at.y - z) > 45) {
      this.closeFor = this.held.size + this.last * 1e3;
      const A = this.poolA,
        B = this.poolB,
        near = [],
        R = this.small ? 220 : 420;
      for (const [t0, n, s] of this.lots())
        if (Math.hypot(s.center.x - x, s.center.z - z) < R + s.radius)
          for (let t = t0; t < t0 + n; t++) {
            const d = Math.hypot(A[t * 4] - x, A[t * 4 + 2] - z);
            if (d < R) near.push([d, t]);
          }
      near.sort((a, b) => a[0] - b[0]);
      const n = Math.min(max, near.length);
      at.set(x, z, near.length > max ? near[max][0] : R);
      const a = G.attributes.iPlace,
        b = G.attributes.iTone;
      for (let i = 0; i < n; i++) {
        const t = near[i][1] * 4;
        for (let k = 0; k < 4; k++) {
          a.array[i * 4 + k] = A[t + k];
          b.array[i * 4 + k] = B[t + k];
        }
      }
      a.needsUpdate = b.needsUpdate = true;
      G.instanceCount = n;
    }
    const n = this.lawn,
      D = this.small ? 0.7 : 0.44,
      on = agl < 14 && this.tier < 1;
    this.blades.visible = on;
    if (!on) return;
    if (!this.lawnAt || Math.hypot(e.x - this.lawnAt.x, e.z - this.lawnAt.z) > 4000) {
      this.lawnAt = V(Math.round(e.x), 0, Math.round(e.z));
      this.lawnKeys.fill(1e9);
    }
    this.bladeU.uOrigin.value.set(this.lawnAt.x - e.x, -e.y, this.lawnAt.z - e.z);
    const P = this.blades.geometry.attributes.iPlace,
      K = this.lawnKeys,
      ci = Math.floor((e.x - this.lawnAt.x) / D),
      cj = Math.floor((e.z - this.lawnAt.z) / D);
    let made = 0;
    for (let j = 0; j < n; j++) {
      const w = cj - (n >> 1) + j,
        b = ((w % n) + n) % n;
      for (let i = 0; i < n; i++) {
        const v = ci - (n >> 1) + i,
          a = ((v % n) + n) % n,
          k = b * n + a;
        if (K[k * 2] === v && K[k * 2 + 1] === w) continue;
        if (made > 6000) continue;
        made++;
        K[k * 2] = v;
        K[k * 2 + 1] = w;
        let h = Math.imul(v, 374761393) ^ Math.imul(w, 668265263);
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        const r = ((h ^ (h >>> 16)) >>> 0) / 4294967296,
          q = (r * 97) % 1,
          gx = (v + q) * D,
          gz = (w + r) * D;
        P.setXYZW(k, gx, this.ground(gx + this.lawnAt.x, gz + this.lawnAt.z) - 0.015, gz, r);
      }
    }
    if (made) P.needsUpdate = true;
  }
  clearTrees() {
    this.held.clear();
    this.free = Array.from({ length: this.slots }, (_, i) => i);
    this.poolA.fill(0);
    this.count.fill(0);
    this.last = null;
    this.placeGrove();
  }
  /** Planted trees around an airport's buildings: x, y, z, size, colour and turn of each one. They live in the same list as the wild ones, so they get leaves close by. */
  setGrove(list: number[][]) {
    this.grove = list;
    this.placeGrove();
  }
  placeGrove() {
    const t0 = this.slots * this.per,
      S0 = this.cell,
      at = this.treeAt,
      cells = new Map<string, number[][]>();
    for (const q of (this.grove ?? []).slice(0, this.extra))
      if (Math.hypot(q[0] - at.x, q[2] - at.z) < 60000) {
        const k = Math.floor(q[0] / S0) + ',' + Math.floor(q[2] / S0);
        (cells.get(k) ?? cells.set(k, []).get(k)).push(q);
      }
    let t = t0;
    this.groves = [];
    for (const l of cells.values()) {
      const a = t;
      for (const q of l) {
        this.poolA.set([q[0] - at.x, q[1], q[2] - at.z, q[3]], t * 4);
        this.poolB.set(q.slice(4, 8), t++ * 4);
      }
      this.groves.push([a, l.length, placedBall(this.poolA.subarray(a * 4, t * 4), 16)]);
    }
    this.woods++;
    this.closeFor = null;
  }
  /** Every group of trees there is: where it starts in the lists, how many, and the ball around it. */
  *lots(): Generator<[number, number, THREE.Sphere]> {
    for (const s of this.held.values()) if (this.count[s]) yield [s * this.per, this.count[s], this.balls[s]];
    yield* this.groves;
  }
  pour(m, list: [number, number][]) {
    const a = m.geometry.attributes.iPlace,
      b = m.geometry.attributes.iTone;
    let n = 0;
    for (const [t, k] of list) {
      a.array.set(this.poolA.subarray(t * 4, (t + k) * 4), n * 4);
      b.array.set(this.poolB.subarray(t * 4, (t + k) * 4), n * 4);
      n += k;
    }
    for (const q of [a, b]) {
      q.clearUpdateRanges();
      q.addUpdateRange(0, n * 4);
      if (n) q.needsUpdate = true;
    }
    m.geometry.instanceCount = n;
  }
  /** Hands the graphics card only the trees in view, the far ones as simpler shapes. */
  thin(view: THREE.Matrix4) {
    if (!this.trees.visible) return;
    const f = new THREE.Frustum().setFromProjectionMatrix(view),
      b = new THREE.Sphere(),
      o = this.treeU.uOrigin.value,
      fade = this.u.uFadeTree.value,
      L: [number, number][][] = this.treeTiers.map(() => []);
    let key = this.woods;
    for (const [t, n, s] of this.lots()) {
      b.center.copy(s.center).add(o);
      b.radius = s.radius + 30;
      const d = b.center.length() - s.radius;
      if (d > fade || !f.intersectsSphere(b)) continue;
      const k = this.small ? (d < 500 ? 0 : 1) : d < 600 ? 0 : d < 1500 ? 1 : 2;
      L[k].push([t, n]);
      key = (Math.imul(key, 31) + t * 3 + k) | 0;
    }
    if (key === this.thinned) return;
    this.thinned = key;
    L.forEach((l, k) => this.pour(this.treeTiers[k], l));
  }
  /** The trees that can throw a shadow into ring i, which is a box `half` wide around c (from the eye), seen along the sun. */
  shade(i: number, c: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, half: number) {
    this.treeCasts.forEach((m, k) => (m.visible = k === i && this.casting));
    if (!this.casting) return;
    const o = this.treeU.uOrigin.value,
      at = V().subVectors(c, o),
      K = (this.shadeAt ??= [])[i],
      step = i ? 60 : 12;
    if (K && K.n === this.woods && K.half === half && K.at.distanceTo(at) < step && K.z.dot(z) > 0.99996) return;
    this.shadeAt[i] = { n: this.woods, half, at, z: z.clone() };
    const A = this.poolA,
      d = V(),
      L: [number, number][] = [],
      out = (p, r: number) => {
        d.subVectors(p, at);
        return Math.abs(d.dot(x)) > half + r || Math.abs(d.dot(y)) > half + r || Math.abs(d.dot(z)) > half * 4 + r;
      },
      q = V();
    for (const [t, n, s] of this.lots()) {
      if (out(s.center, s.radius + step + 10)) continue;
      if (i) L.push([t, n]);
      else for (let k = t; k < t + n; k++) if (!out(q.fromArray(A, k * 4), A[k * 4 + 3] + step + 10)) L.push([k, 1]);
    }
    this.pour(this.treeCasts[i], L);
  }
  plant(e: THREE.Vector3, budget: number) {
    const S0 = this.cell,
      agl = e.y - this.ground(e.x, e.z),
      on = agl < 3500;
    for (const m of this.treeTiers) m.visible = on;
    this.casting = agl < 600;
    if (!on) return;
    if (Math.hypot(e.x - this.treeAt.x, e.z - this.treeAt.z) > 20000) {
      this.treeAt.set(Math.round(e.x / S0) * S0, 0, Math.round(e.z / S0) * S0);
      this.clearTrees();
    }
    this.treeU.uOrigin.value.set(this.treeAt.x - e.x, -e.y, this.treeAt.z - e.z);
    const ci = Math.floor(e.x / S0),
      cj = Math.floor(e.z / S0);
    if (this.last === ci * 1e5 + cj && !this.pending) return;
    this.last = ci * 1e5 + cj;
    this.pending = false;
    const R = this.R,
      want = [];
    for (let j = -R; j <= R; j++)
      for (let i = -R; i <= R; i++) if (i * i + j * j <= (R + 0.3) ** 2) want.push([i * i + j * j, `${ci + i},${cj + j}`]);
    const keep = new Set(want.map((w) => w[1]));
    for (const [k, s] of this.held)
      if (!keep.has(k)) {
        this.held.delete(k);
        this.free.push(s);
      }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, k] of want)
      if (!this.held.has(k)) {
        if (budget-- <= 0) {
          this.pending = true;
          break;
        }
        const [i, j] = k.split(',').map(Number);
        if (this.kindAt((i + 0.5) * S0, (j + 0.5) * S0) < 0) {
          this.pending = true;
          continue;
        }
        const s = this.free.pop();
        if (s === undefined) break;
        this.held.set(k, s);
        this.fill(s, i, j);
      }
  }
  fill(slot: number, ci, cj) {
    const S0 = this.cell,
      A = this.poolA,
      B = this.poolB,
      rnd = random(Math.imul(ci, 73856093) ^ Math.imul(cj, 19349663));
    let t = slot * this.per;
    const t0 = t,
      t1 = t + this.per;
    for (let i = 0; i < this.per * 1.2 && t < t1; i++) {
      const x = (ci + rnd()) * S0,
        z = (cj + rnd()) * S0,
        k = this.kindAt(x, z),
        f = rnd(),
        size = 0.7 + rnd() * 0.7,
        turn = rnd();
      if (!(k === 1 || (k === 2 && f < 0.1) || (k === 4 && f < 0.09) || (k === 5 && f < 0.025)) || this.keepOut(x, z)) continue;
      const c = this.toneAt(x, z);
      c[0] = Math.min(c[0], c[1] * 0.92);
      c[2] = Math.min(c[2], c[1] * 0.7);
      const top = Math.max(c[0], c[1], c[2]),
        g = (0.75 + rnd() * 0.5) * Math.min(1, 0.11 / Math.max(top, 0.001)),
        y = this.ground(x, z) - 0.3,
        tall = Math.min((k === 1 ? 19 : 8) * size, this.headroom(x, z, y) / TREE_TOP);
      if (!tall) continue;
      A.set([x - this.treeAt.x, y, z - this.treeAt.z, tall], t * 4);
      B.set([c[0] * 0.8 * g + 0.012, c[1] * 0.8 * g + 0.016, c[2] * 0.6 * g + 0.005, turn], t++ * 4);
    }
    this.count[slot] = t - t0;
    if (t > t0) this.balls[slot] = placedBall(A.subarray(t0 * 4, t * 4), 16);
    this.woods++;
  }
}
