// The picture: shadows, the world in linear light with distance, then air, clouds and sea over it.
import { THREE, V, DEG, smooth, material, ballOf, mix } from '../core/core';
import * as S from './shaders';
import type { Terrain } from '../world/terrain';
import { tr } from '../core/lang';

export const WEATHER = [
  // name, share of sky covered, base km, top km, haze, rain, fog, 0 sheet to 1 heaps, ice cloud above, height of storm towers (0: none)
  [tr('晴朗'), 0.05, 1.5, 2.1, 0.8, 0, 0, 1, 0.45, 0],
  [tr('少雲'), 0.2, 1.3, 2.5, 0.95, 0, 0, 1, 0.55, 0],
  [tr('多雲'), 0.48, 1.2, 3.0, 1.2, 0, 0, 0.9, 0.4, 0],
  [tr('陰天'), 0.95, 1.5, 2.6, 2.2, 0, 0, 0.25, 0.3, 0],
  [tr('下雨'), 0.97, 0.75, 3.4, 3.4, 0.55, 0.05, 0.35, 0.2, 0],
  [tr('雷雨'), 0.93, 0.6, 4.4, 4.5, 1, 0.08, 0.85, 0.6, 10.5],
  [tr('濃霧'), 0.75, 0.9, 1.6, 4, 0, 0.9, 0.2, 0.2, 0],
  [tr('陣雨'), 0.42, 1.0, 3.2, 1.7, 0.85, 0.01, 1, 0.7, 7.5],
];
/** Wind and gusts, in knots, that each kind of weather adds when the weather changes by itself. */
export const BREEZE = [
  [-2, 0],
  [0, 0],
  [1, 0],
  [2, 0],
  [4, 5],
  [8, 12],
  [-5, 0],
  [4, 9],
];

/** Where the sun stands at a date and place. */
export function sunFor(date: number, lon: number, lat: number) {
  const days = date / 864e5 + 2440587.5 - 2451545,
    w = (v: number) => ((v % 360) + 360) % 360,
    mean = w(280.46 + 0.9856474 * days),
    an = w(357.528 + 0.9856003 * days) * DEG,
    ec = (mean + 1.915 * Math.sin(an) + 0.02 * Math.sin(2 * an)) * DEG,
    ob = 23.439 * DEG;
  const ra = Math.atan2(Math.cos(ob) * Math.sin(ec), Math.cos(ec)) / DEG,
    dec = Math.asin(Math.sin(ob) * Math.sin(ec)),
    ha = (w(280.46061837 + 360.98564736629 * days) + lon - ra) * DEG,
    l = lat * DEG;
  return [
    -Math.cos(dec) * Math.sin(ha),
    Math.sin(l) * Math.sin(dec) + Math.cos(l) * Math.cos(dec) * Math.cos(ha),
    -(Math.cos(l) * Math.sin(dec) - Math.sin(l) * Math.cos(dec) * Math.cos(ha)),
  ];
}
/** Order on the buttons, and what each kind of weather can turn into. */
export const SKIES = [0, 1, 2, 3, 7, 4, 5, 6],
  NEXT = [[1], [0, 2], [1, 3, 7], [2, 4], [3, 7, 5], [4, 7], [1, 3], [2, 1, 4]];
/** How patchy the rain of each kind is. */
export const PATCHY = [1, 1, 1, 0.5, 0.45, 0.35, 0.5, 1];
/** The light that aircraft are drawn with. */
export function daylight(mu: number, cover) {
  const up = smooth(-0.075, 0.02, mu),
    thick = 1 / (Math.max(mu, 0) + 0.085),
    light = [0.012, 0.034, 0.075].map((k) => Math.exp(-k * thick) * up),
    sky = smooth(-0.2, 0.4, mu),
    bounce = Math.max(mu, 0) * (0.1 + cover * 0.5);
  return {
    light,
    sky: [0.022 + 0.14 * sky, 0.029 + 0.23 * sky, 0.046 + 0.42 * sky],
    below: [0, 1, 2].map((i) => [0.004, 0.005, 0.008][i] + [0.08, 0.1, 0.1][i] * sky + light[i] * bounce),
  };
}

/** Owns the render targets and draws a frame pass by pass. */
export class Engine {
  reach: number;
  R: THREE.Vector3;
  U: THREE.Vector3;
  F: THREE.Vector3;
  small: boolean;
  r: THREE.WebGLRenderer;
  eye: THREE.Vector3;
  camera: THREE.PerspectiveCamera;
  near: THREE.PerspectiveCamera;
  scale: number;
  crisp: number;
  dirty: boolean;
  shadeSkip: number;
  t: Terrain;
  target: THREE.WebGLRenderTarget<THREE.Texture>;
  fu: any;
  final: THREE.Scene;
  mid: THREE.WebGLRenderTarget<THREE.Texture>;
  cu: { uPic: { value: THREE.Texture }; uStep: { value: THREE.Vector2 } };
  copy: THREE.Scene;
  rings: {
    half: number;
    rt: THREE.WebGLRenderTarget<THREE.Texture>;
    cam: THREE.OrthographicCamera;
    m: any;
    n: number;
    held?: { turn: number; at: THREE.Vector3; sun: THREE.Vector3 };
  }[];
  fov: any;
  day: { light: number[]; sky: number[]; below: number[] };
  exposure: number;
  /** The aircraft being flown. Its lamps and flame are drawn apart, because they are nearer than the haze that the sky behind them gets. */
  own: any;
  mine: any;
  fire: THREE.WebGLRenderTarget<THREE.Texture>;
  /** The cloud picture: drawn small into raw, then gathered in turn into the two of past. */
  raw: THREE.WebGLRenderTarget;
  past: THREE.WebGLRenderTarget[];
  vu: any;
  gu: any;
  sky: THREE.Scene;
  gather: THREE.Scene;
  frame = 0;
  kept = 0;
  lastEye = V();
  lastF = V();
  storm = 0;
  lost = false;
  onLost?: () => void;
  /** Sharpest the screen is drawn, in pixels for each point. */ dense = 0;
  constructor(canvas: HTMLElement, small: boolean) {
    this.small = small;
    const r = (this.r = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    }));
    r.autoClear = false;
    r.setClearColor(0, 0);
    if (!r.extensions.has('EXT_color_buffer_float') && !r.extensions.has('EXT_color_buffer_half_float'))
      throw new Error(tr('這個瀏覽器的 WebGL2 不支援浮點畫面'));
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.onLost?.();
    });
    this.eye = V();
    this.camera = new THREE.PerspectiveCamera(50, 1, 1, 400000);
    this.near = new THREE.PerspectiveCamera(50, 1, 0.02, 60);
    this.scale = 1;
    this.crisp = 1;
    this.dirty = true;
    this.shadeSkip = 0;
  }
  attach(terrain: Terrain) {
    this.t = terrain;
    const u = terrain.u;
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      samples: this.small ? 2 : 4,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.fire = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      samples: this.small ? 2 : 4,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.fu = {
      ...u,
      uFire: { value: this.fire.texture },
      uFireAt: { value: -1 },
      uScene: { value: this.target.texture },
      uRight: { value: V() },
      uUpward: { value: V() },
      uForward: { value: V() },
      uExposure: { value: 1 },
      uRain: { value: 0 },
      uFall: { value: new THREE.Vector4(0, 1, 0, 8) },
      uFallAt: { value: new THREE.Vector4(0, 1, 2, 0) },
      uBeam: { value: new THREE.Vector4() },
      uBeamDir: { value: V(0, 0, 1) },
      uFog: { value: 0 },
      uHeat: { value: new THREE.Vector4() },
      uShim: { value: new THREE.Vector4() },
      uCloud: { value: null },
      uCloudAt: { value: null },
      uBolt: { value: new THREE.Vector4(0, 0, 2.5, 0) },
      uBoltAlt: { value: 3 },
      uBoltSeed: { value: 0 },
      uVeil: { value: new THREE.Vector2() },
      uJit: { value: new THREE.Vector4() },
    };
    const pair = () =>
        new THREE.WebGLRenderTarget(4, 4, {
          count: 2,
          type: THREE.HalfFloatType,
          depthBuffer: false,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        }),
      page = (fragment: string, uniforms) => {
        const s = new THREE.Scene(),
          m = new THREE.Mesh(
            new THREE.PlaneGeometry(2, 2),
            material(S.copyVertex, fragment, uniforms, { depthTest: false, depthWrite: false }),
          );
        m.frustumCulled = false;
        s.add(m);
        return s;
      };
    this.raw = pair();
    this.past = [pair(), pair()];
    this.vu = this.fu;
    this.sky = page(S.cloudFragment(this.small), this.vu);
    this.gu = {
      uRaw: { value: this.raw.textures[0] },
      uRawAt: { value: this.raw.textures[1] },
      uPast: { value: null },
      uPastAt: { value: null },
      uWas: { value: new THREE.Matrix4() },
      uMoved: { value: V() },
      uKeep: { value: 0 },
      uRight: this.fu.uRight,
      uUpward: this.fu.uUpward,
      uForward: this.fu.uForward,
    };
    this.gather = page(S.gatherFragment, this.gu);
    this.final = new THREE.Scene();
    const q = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      material(S.finalVertex, S.finalFragment(this.small), this.fu, { depthTest: false, depthWrite: false }),
    );
    q.frustumCulled = false;
    this.final.add(q);
    this.mid = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.cu = { uPic: { value: this.mid.texture }, uStep: { value: new THREE.Vector2() } };
    this.copy = new THREE.Scene();
    const cq = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      material(S.copyVertex, S.copyFragment, this.cu, { depthTest: false, depthWrite: false }),
    );
    cq.frustumCulled = false;
    this.copy.add(cq);
    const n = this.small ? 1024 : 2048;
    this.rings = [
      [42, 0],
      [650, 1],
    ].map(([half, i]) => {
      const rt = new THREE.WebGLRenderTarget(n, n, { depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType) });
      rt.depthTexture.compareFunction = THREE.LessEqualCompare;
      rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.LinearFilter;
      this.r.initRenderTarget(rt);
      u['uShade' + i].value = rt.depthTexture;
      return { half, rt, cam: new THREE.OrthographicCamera(-half, half, half, -half, 1, half * 8), m: u['uShadeM' + i].value, n };
    });
  }
  aim(eye: THREE.Vector3, forward: THREE.Vector3, up: THREE.Vector3, fov, near = 1) {
    this.eye.copy(eye);
    this.fov = fov;
    const F = forward.clone().normalize(),
      R = V().crossVectors(F, up).normalize(),
      U = V().crossVectors(R, F),
      m = new THREE.Matrix4().makeBasis(R, U, F.clone().negate());
    Object.assign(this, { F, R, U });
    for (const c of [this.camera, this.near]) {
      c.fov = fov;
      c.aspect = innerWidth / innerHeight;
      c.quaternion.setFromRotationMatrix(m);
      c.updateMatrixWorld(true);
    }
    this.camera.near = near;
    this.camera.updateProjectionMatrix();
    this.near.updateProjectionMatrix();
  }
  /** The cockpit is drawn at the screen's own sharpness; the world behind it has a size of its own that follows the frame rate. */
  resize() {
    const dpr = devicePixelRatio || 1,
      full = Math.max(1, Math.min(dpr, this.dense || (this.small ? 2.5 : 2)) * this.crisp),
      world = Math.min(dpr, this.small ? 1.6 : 1.75) * this.scale;
    this.r.setPixelRatio(full);
    this.r.setSize(innerWidth, innerHeight, false);
    const x = Math.round(innerWidth * world),
      y = Math.round(innerHeight * world);
    this.target.setSize(x, y);
    this.mid.setSize(x, y);
    {
      const k = this.small ? 0.42 : 0.5;
      for (const t of [this.raw, ...this.past]) t.setSize(Math.max(8, Math.round(x * k)), Math.max(8, Math.round(y * k)));
      this.kept = 0;
    }
    {
      const k = this.small ? 0.7 : 1;
      this.fire.setSize(Math.round(x * k), Math.round(y * k));
    }
    this.cu.uStep.value.set(1 / x, 1 / y);
    this.dirty = false;
  }
  /** Leaves out what cannot be seen by a camera or throw a shadow into a ring: everything that knows where it stands. */
  cull(list, view: THREE.Matrix4, hidden: any[]) {
    const f = new THREE.Frustum().setFromProjectionMatrix(view),
      b = new THREE.Sphere();
    for (const m of list) {
      if (!m.visible || m.userData.free) continue;
      if (m.isGroup) {
        this.cull(m.children, view, hidden);
        continue;
      }
      const u = m.material.uniforms,
        o = u?.uOrigin?.value;
      if (!o) continue;
      const s = ballOf(m);
      if (s.radius < 0) continue;
      b.center.copy(s.center);
      if (u.uModel) b.center.applyMatrix4(u.uModel.value);
      b.center.add(o);
      b.radius = s.radius * 1.02 + 0.5 + b.center.lengthSq() / 12742000;
      if (!f.intersectsSphere(b)) {
        m.visible = false;
        hidden.push(m);
      }
    }
  }
  turn = 0;
  shadows(centre, on: boolean) {
    // centre: world position the rings follow
    const u = this.t.u,
      sun = u.uSun.value;
    u.uShadeOn.value = on && sun.y > 0.03 ? 1 : 0;
    if (!u.uShadeOn.value) {
      this.rings[1].held = null;
      return;
    }
    const hide = this.t.scene.visible;
    {
      const g = this.rings[0],
        h = this.reach ?? 42;
      if (g.half !== h) {
        g.half = h;
        Object.assign(g.cam, { left: -h, right: h, top: h, bottom: -h, far: h * 8 });
      }
    }
    this.turn++;
    for (const g of this.rings) {
      // The wide ring is drawn every second frame, or every fourth on a slow device; in between it stays where it was in the world.
      const wide = g === this.rings[1],
        old = g.held,
        keep =
          wide &&
          old &&
          this.turn - old.turn < (this.small || this.t.tier ? 4 : 2) &&
          this.turn > old.turn &&
          old.at.distanceTo(centre) < 40 &&
          old.sun.dot(sun) > 0.99999;
      if (!keep) g.held = { turn: this.turn, at: V(centre.x, centre.y, centre.z), sun: sun.clone() };
      if (keep) centre = old.at;
      const c = V(centre.x - this.eye.x, centre.y - this.eye.y, centre.z - this.eye.z),
        z = g.held.sun.clone(),
        x = V(0, 1, 0).cross(z).normalize(),
        y = z.clone().cross(x),
        texel = (g.half * 2) / g.n;
      // Keep the texels still in the world so that edges do not crawl.
      const w = V(centre.x, centre.y, centre.z),
        a = w.dot(x),
        b = w.dot(y);
      c.addScaledVector(x, Math.round(a / texel) * texel - a).addScaledVector(y, Math.round(b / texel) * texel - b);
      const m = new THREE.Matrix4().makeBasis(x, y, z);
      g.cam.quaternion.setFromRotationMatrix(m);
      g.cam.position.copy(c).addScaledVector(z, g.half * 4);
      g.cam.updateMatrixWorld(true);
      g.cam.updateProjectionMatrix();
      g.m.multiplyMatrices(g.cam.projectionMatrix, g.cam.matrixWorldInverse);
      u.uLight.value.copy(g.m);
      if (keep) continue;
      this.t.shade(wide ? 1 : 0, c, x, y, z, g.half);
      const hidden = [];
      this.cull(this.t.casters.children, g.m, hidden);
      this.r.setRenderTarget(g.rt);
      this.r.clear();
      this.r.render(this.t.casters, g.cam);
      for (const q of hidden) q.visible = true;
    }
    this.r.setRenderTarget(null);
    this.t.scene.visible = hide;
  }
  flames() {
    const p = this.own,
      f = this.fu,
      cam = this.camera,
      u = this.t.u;
    f.uFireAt.value = -1;
    if (!p) return;
    const lights = [p.lampMesh, ...(p.rig?.jets ?? []).map((j) => j.fire)];
    if (this.mine !== p) {
      this.mine = p;
      for (const m of lights) m.layers.set(1);
      for (const q of p.parts) if (q.mesh.material.depthWrite) q.mesh.layers.enable(2);
    }
    if (!lights.some((m) => m.visible)) return;
    const solid = p.parts.filter((q) => q.mesh.material.depthWrite),
      k = u.uScale.value;
    for (const q of solid) q.mesh.material.colorWrite = false;
    cam.layers.set(1);
    cam.layers.enable(2);
    u.uScale.value = (k * this.fire.height) / this.target.height;
    this.r.setRenderTarget(this.fire);
    this.r.clear();
    this.r.render(this.t.scene, cam);
    cam.layers.set(0);
    u.uScale.value = k;
    for (const q of solid) q.mesh.material.colorWrite = true;
    f.uFireAt.value = Math.max(0, p.origin.value.length() - 40) / 1000;
  }
  /** Draws the clouds small, one ray in a new place each frame, and lays them over the frames before. */
  clouds() {
    const f = this.fu,
      g = this.gu,
      u = this.t.u,
      w = this.raw.width,
      h = this.raw.height,
      radical = (n: number, b: number) => {
        let r = 0,
          k = 1 / b;
        for (; n; n = Math.floor(n / b), k /= b) r += k * (n % b);
        return r;
      },
      i = this.frame++ % 16,
      step = this.eye.distanceTo(this.lastEye);
    f.uJit.value.set((radical(i + 1, 2) - 0.5) / w, (radical(i + 1, 3) - 0.5) / h, this.frame % 64, 0);
    this.r.setRenderTarget(this.raw);
    this.r.render(this.sky, this.camera);
    if (step > 400 || this.F.dot(this.lastF) < 0.9) this.kept = 0;
    const into = this.past[this.frame & 1],
      from = this.past[(this.frame + 1) & 1];
    g.uPast.value = from.textures[0];
    g.uPastAt.value = from.textures[1];
    g.uMoved.value.copy(this.eye).sub(this.lastEye).multiplyScalar(0.001);
    g.uKeep.value = this.kept ? Math.min(0.9, this.kept / (this.kept + 1)) : 0;
    this.kept++;
    this.r.setRenderTarget(into);
    this.r.render(this.gather, this.camera);
    f.uCloud.value = into.textures[0];
    f.uCloudAt.value = into.textures[1];
    g.uWas.value.copy(u.uView.value);
    this.lastEye.copy(this.eye);
    this.lastF.copy(this.F);
  }
  draw({ shadow, over }) {
    if (this.dirty) this.resize();
    const u = this.t.u,
      h = this.target.height,
      tan = Math.tan((this.fov * DEG) / 2),
      e = this.eye,
      mu = u.uSun.value.y;
    u.uEyeM.value.copy(e);
    u.uEye.value.copy(e).multiplyScalar(0.001);
    u.uView.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    u.uPixel.value = (2 * tan) / h;
    u.uScale.value = h / (2 * tan);
    const day = daylight(mu, u.uCover.value),
      gloom = u.uShower.value.z,
      grey = u.uCover.value > 0.85 ? 0.55 : 0;
    u.uSkyTone.value.set(...day.sky.map((v) => v * 1.25 * (1 + grey)));
    u.uBelow.value.set(...day.below);
    this.day = day;
    /* a closed sky is grey, not blue */ if (gloom > 0) {
      const g = day.sky[0] * 0.24 + day.sky[1] * 0.5 + day.sky[2] * 0.26;
      day.sky = [0.93, 1, 1.09].map((v, i) => mix(day.sky[i], g * v * (1 - 0.42 * gloom), Math.min(gloom * 1.6, 0.92)));
      u.uSkyTone.value.set(...day.sky.map((v) => v * 1.25 * (1 + grey)));
    }
    this.exposure =
      (1.02 + smooth(0.06, -0.14, mu) * 1.9) *
      (u.uCover.value > 0.85 && e.y < u.uBase.value * 1000 ? 1.45 - 0.42 * Math.min(1, this.storm) : 1);
    if (shadow) this.shadows(shadow, true);
    else u.uShadeOn.value = 0;
    const hidden = [];
    this.cull(
      this.t.scene.children.filter((m) => m.userData.cull),
      u.uView.value,
      hidden,
    );
    this.r.setRenderTarget(this.target);
    this.r.clear();
    this.r.render(this.t.scene, this.camera);
    for (const q of hidden) q.visible = true;
    this.flames();
    this.r.setRenderTarget(null);
    const f = this.fu;
    f.uRight.value.copy(this.R).multiplyScalar((tan * innerWidth) / innerHeight);
    f.uUpward.value.copy(this.U).multiplyScalar(tan);
    f.uForward.value.copy(this.F);
    f.uExposure.value = this.exposure;
    this.clouds();
    this.r.setRenderTarget(this.mid);
    this.r.clear();
    this.r.render(this.final, this.camera);
    this.r.setRenderTarget(null);
    this.r.clear();
    this.r.render(this.copy, this.camera);
    if (over) {
      this.r.clearDepth();
      over(this.near, this.exposure, day);
    }
  }
}
