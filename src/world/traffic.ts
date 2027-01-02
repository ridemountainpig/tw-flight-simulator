// Everything else that moves: other aircraft, ships, ground crews, their vehicles, smoke and the taxi guidance ribbon.
import { airlineOf, flightFor } from './airlines';
import { Sky } from './sky';
import { THREE, V, DEG, clamp, angle, random, hashText, material, white, OVER, Shape } from '../core/core';
import * as S from '../render/shaders';
import { VEHICLES } from './vehicles';
import { Aircraft, model } from '../aircraft/aircraft';
import { TYPES, LIVERIES } from '../flight/types';
import { attitude } from '../flight/physics';
import { DockingDisplay } from './docking';
import { at } from './airport';
import { highest } from '../flight/nav';
import { Drive, Line, gap, lineUp, mainZ, outline, pushes, wayIn, type Plan } from '../flight/taxi';
import { unitOf } from '../flight/atc';
import type { Terrain } from './terrain';
import type { AircraftType, RunwayEnd, Stand, Vec } from '../core/domain';
import type { Sim } from '../main';
import { tr } from '../core/lang';
const hyp = Math.hypot,
  toward = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

type P2 = number[];
/** An aircraft's outline at one place along a way, `d` metres from now. */
type Spot = { A: P2[][]; x: number; z: number; h: number; d: number };

/** One vehicle or person that can be put anywhere. */
export class Prop {
  t: Terrain;
  u: any;
  mesh: THREE.Mesh<any, THREE.RawShaderMaterial, THREE.Object3DEventMap>;
  cast: THREE.Mesh<any, THREE.RawShaderMaterial, THREE.Object3DEventMap>;
  constructor(terrain: Terrain, key: Shape | string, cast = true) {
    this.t = terrain;
    const geo = (typeof key === 'string' ? VEHICLES[key]() : key).geometry();
    this.u = {
      ...terrain.u,
      uOrigin: { value: V() },
      uModel: { value: new THREE.Matrix4() },
      uSkin: { value: white },
      uGloss: { value: 0.5 },
      uCabin: { value: 0 },
    };
    this.mesh = new THREE.Mesh(geo, material(S.objectVertex, S.objectFragment, this.u, { side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 0.6;
    this.mesh.userData.cull = true;
    terrain.scene.add(this.mesh);
    if (cast) {
      this.cast = new THREE.Mesh(geo, material(S.depthVertex.object, S.depthFragment, this.u, { side: THREE.DoubleSide }));
      this.cast.frustumCulled = false;
      terrain.casters.add(this.cast);
    }
  }
  put(eye: THREE.Vector3, x: number, y: number, z: number, heading: number, extra?: THREE.Matrix4) {
    this.u.uOrigin.value.set(x - eye.x, y - eye.y, z - eye.z);
    this.u.uModel.value.makeRotationY(-heading);
    if (extra) this.u.uModel.value.multiply(extra);
  }
  show(on: boolean) {
    this.mesh.visible = on;
    if (this.cast) this.cast.visible = on;
  }
  dispose() {
    this.t.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    if (this.cast) {
      this.t.casters.remove(this.cast);
      this.cast.material.dispose();
    }
  }
}

/** Smoke, spray and vapour, kept as world positions. */
export class Puffs {
  max: number;
  list: any[];
  t: Terrain;
  pos: Float32Array<ArrayBuffer>;
  a: Float32Array<ArrayBuffer>;
  g: THREE.BufferGeometry<THREE.NormalBufferAttributes>;
  tone: { value: THREE.Vector3 };
  mesh: THREE.Points<THREE.BufferGeometry<THREE.NormalBufferAttributes>, THREE.RawShaderMaterial, THREE.Object3DEventMap>;
  constructor(terrain: Terrain, small: boolean) {
    this.max = small ? 260 : 700;
    this.list = [];
    this.t = terrain;
    this.pos = new Float32Array(this.max * 3);
    this.a = new Float32Array(this.max * 4);
    const g = (this.g = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aPuff', new THREE.BufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage));
    this.tone = { value: V(0.8, 0.8, 0.8) };
    this.mesh = new THREE.Points(
      g,
      material(S.puffVertex, S.puffFragment, { ...terrain.u, uOrigin: { value: V() }, uPuff: this.tone }, OVER),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9e5;
    terrain.scene.add(this.mesh);
  }
  add(p: Vec, v: number[], size: number, grow: number, life: number, dark: number, tone = 1) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ p: [...p], base: Math.min(p[1], this.t.ground(p[0], p[2])), v, size, grow, life, age: 0, dark, tone });
  }
  update(eye: THREE.Vector3, dt: number, wind: number[], day: { light: number[]; sky: number[]; below: number[] }) {
    this.list = this.list.filter((o) => (o.age += dt) < o.life);
    this.list.forEach((o, i) => {
      for (let k = 0; k < 3; k++) {
        o.v[k] += (wind[k] - o.v[k]) * Math.min(1, dt * 1.5);
        o.p[k] += o.v[k] * dt;
      }
      this.pos.set([o.p[0] - eye.x, o.p[1] - eye.y, o.p[2] - eye.z], i * 3);
      const t = o.age / o.life,
        size = o.size + o.grow * o.age;
      o.p[1] = Math.max(o.p[1], o.base + size * 0.22);
      this.a.set([size, o.dark * Math.min(1, o.age * 8) * (1 - t) ** 1.3, o.tone, o.p[1] - o.base], i * 4);
    });
    this.g.setDrawRange(0, this.list.length);
    this.g.attributes.position.needsUpdate = this.g.attributes.aPuff.needsUpdate = true;
    if (day) {
      const c = day.sky.map((s, i) => s * 0.9 + day.light[i] * 0.45),
        grey = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15,
        k = 0.85 - 0.6 * clamp(grey / 0.5, 0, 1);
      /* smoke is grey: at night it does not take on the blue of the sky */ this.tone.value.set(
        ...(c.map((q) => q + (grey - q) * k) as [any, any, any]),
      );
    }
  }
}

/** Moving blue arrows along the taxi route. */
export class Guide {
  t: Terrain;
  o: { value: THREE.Vector3 };
  mat: THREE.RawShaderMaterial;
  mesh: THREE.Mesh<THREE.BufferGeometry<THREE.NormalBufferAttributes>, THREE.RawShaderMaterial, THREE.Object3DEventMap>;
  at: any;
  constructor(terrain: Terrain) {
    this.t = terrain;
    this.o = { value: V() };
    this.mat = material(S.guideVertex, S.guideFragment, { ...terrain.u, uOrigin: this.o }, { ...OVER, side: THREE.DoubleSide });
    this.mesh = null;
  }
  set(points) {
    if (this.mesh) {
      this.t.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
    if (!points || points.length < 2) return;
    const P = dense(points, 6),
      pos = [],
      uv = [],
      idx = [];
    this.at = P[0];
    let s = 0;
    P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)],
        b = P[Math.min(P.length - 1, i + 1)],
        l = hyp(b[0] - a[0], b[1] - a[1]) || 1,
        nx = (-(b[1] - a[1]) / l) * 1.1,
        nz = ((b[0] - a[0]) / l) * 1.1;
      if (i) s += hyp(p[0] - P[i - 1][0], p[1] - P[i - 1][1]);
      for (const k of [1, -1]) {
        const x = p[0] + nx * k,
          z = p[1] + nz * k;
        pos.push(x - this.at[0], this.t.ground(x, z) + 0.16, z - this.at[1]);
        uv.push(s, k);
      }
      if (i) {
        const n = i * 2;
        idx.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8e5;
    this.t.scene.add(this.mesh);
  }
  update(eye: THREE.Vector3, on: boolean) {
    if (!this.mesh) return;
    this.mesh.visible = on;
    this.o.value.set(this.at[0] - eye.x, -eye.y, this.at[1] - eye.z);
  }
}
/** Takes out the little hooks where a turn line for the other direction was followed into a junction. */
function unhook(pts) {
  const P = pts.slice(),
    turn = (a: number, b: number, c: number) =>
      Math.abs(angle(Math.atan2(c[0] - b[0], b[1] - c[1]) - Math.atan2(b[0] - a[0], a[1] - b[1])));
  const worst = (q, from: number, to: number) => {
    let m = 0;
    for (let i = Math.max(1, from); i <= Math.min(q.length - 2, to); i++) m = Math.max(m, turn(q[i - 1], q[i], q[i + 1]));
    return m;
  };
  for (let i = 1, tries = 0; i < P.length - 3 && tries < 40; i++) {
    const now = turn(P[i - 1], P[i], P[i + 1]);
    if (now < 1.2) continue;
    tries++;
    let best = null;
    for (let a = 0; a < 7; a++)
      for (let b = 0; b < 7; b++) {
        const u = i - a,
          v = i + b;
        if (u < 1 || v > P.length - 3) continue;
        let l = 0;
        for (let k = u; k < v; k++) l += hyp(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]);
        if (l > 55) continue;
        const A = P[u - 1],
          B = P[v + 1],
          L = hyp(B[0] - A[0], B[1] - A[1]) || 1;
        let far = 0;
        for (let k = u; k <= v; k++) {
          const t = clamp(((P[k][0] - A[0]) * (B[0] - A[0]) + (P[k][1] - A[1]) * (B[1] - A[1])) / L / L, 0, 1);
          far = Math.max(far, hyp(P[k][0] - A[0] - (B[0] - A[0]) * t, P[k][1] - A[1] - (B[1] - A[1]) * t));
        }
        if (far > 22) continue;
        const Q = [...P.slice(Math.max(0, u - 3), u), ...P.slice(v + 1, v + 4)],
          w = worst(Q, 1, Q.length - 2);
        if (!best || w < best.w - 0.05) best = { w, u, n: v - u + 1 };
      }
    if (best && best.w < worst(P, i - 6, i + 6) * 0.75) {
      P.splice(best.u, best.n);
      i = Math.max(0, best.u - 3);
    }
  }
  return P;
}
/** Points at most `step` apart with the corners rounded. */
export function dense(pts, step = 5) {
  if (pts.length > 4) pts = unhook(pts);
  const R = [];
  pts.forEach((p: Vec, i: number) => {
    if (!i || i === pts.length - 1) return R.push(p);
    const a = pts[i - 1],
      b = pts[i + 1],
      la = hyp(p[0] - a[0], p[1] - a[1]),
      lb = hyp(p[0] - b[0], p[1] - b[1]);
    if (la < 0.5 || lb < 0.5) return;
    const r = Math.min(26, la * 0.48, lb * 0.48),
      A = [p[0] + ((a[0] - p[0]) / la) * r, p[1] + ((a[1] - p[1]) / la) * r],
      B = [p[0] + ((b[0] - p[0]) / lb) * r, p[1] + ((b[1] - p[1]) / lb) * r];
    const n = Math.max(1, Math.ceil(r / 5));
    for (let k = 0; k <= n; k++) {
      const t = k / n,
        u = 1 - t;
      R.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]);
    }
  });
  const out = [R[0]];
  for (let i = 1; i < R.length; i++) {
    const a = R[i - 1],
      b = R[i],
      n = Math.max(1, Math.ceil(hyp(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}
/** The end of a way to a stand: drops drawn lines that wander off the stand's centreline, then runs straight in. */
export function leadIn(pts, s, b: number) {
  const out = pts.filter((p) => {
    const x = p[0] - s.p[0],
      z = p[1] - s.p[1],
      a = -(x * s.f.dx + z * s.f.dz),
      t = Math.abs(-x * s.f.dz + z * s.f.dx);
    return hyp(x, z) > b + 45 || (t < 2.5 && a > b + 6);
  });
  out.push(at(s.f, -b - 7), at(s.f, -b));
  return out;
}
/** A path made of points, measured by distance along it. */
export class Track {
  p: any[];
  s: number[];
  length: number;
  i: number;
  constructor(pts) {
    this.p = dense(pts, 5);
    this.s = [0];
    for (let i = 1; i < this.p.length; i++)
      this.s.push(this.s[i - 1] + hyp(this.p[i][0] - this.p[i - 1][0], this.p[i][1] - this.p[i - 1][1]));
    this.length = this.s[this.s.length - 1];
  }
  at(d: number) {
    d = clamp(d, 0, this.length);
    let i = this.i ?? 1;
    i = clamp(i, 1, this.p.length - 1);
    while (i < this.p.length - 1 && this.s[i] < d) i++;
    while (i > 1 && this.s[i - 1] > d) i--;
    this.i = i;
    const a = this.p[i - 1],
      b = this.p[i],
      t = (d - this.s[i - 1]) / (this.s[i] - this.s[i - 1] || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
}

/** One other aircraft: where it is, how it moves and how it is drawn. */
export class Plane {
  type: AircraftType;
  livery: number;
  parked: boolean;
  pitch: number;
  bank: number;
  onGround: boolean;
  gs: number;
  power: number;
  lights: { nav: boolean; beacon: boolean; strobe: boolean; landing: boolean; taxi: boolean };
  state: string;
  end: any;
  dist: number;
  goal: any;
  life: number;
  f: {
    q: number[];
    gear: number;
    flap: number;
    spoil: number;
    spin: number;
    controls: {};
    engines: any[];
    press: any;
    onGround: boolean;
    air: number;
    nz: number;
    time: number;
    powered: boolean;
    steerAngle?: number;
  };
  callsign: string;
  v: number[];
  body: Aircraft;
  p: number[];
  heading: any;
  at: any;
  gone: boolean;
  tug: Tug;
  drive: Drive;
  s: number;
  [more: string]: any;
  constructor(id: string, livery: number, flight: string) {
    Object.assign(this, {
      type: TYPES[id],
      livery,
      callsign: flight,
      p: [0, 0, 0],
      v: [0, 0, 0],
      heading: 0,
      pitch: 0,
      bank: 0,
      gs: 0,
      state: 'parked',
      parked: true,
      onGround: true,
      lights: { nav: true, beacon: false, strobe: false, landing: false, taxi: false },
    });
    this.f = {
      q: [0, 0, 0, 1],
      gear: 1,
      flap: 0,
      spoil: 0,
      spin: 0,
      controls: {},
      engines: [],
      press: this.type.wheels.map(() => this.type.give),
      onGround: true,
      air: 0,
      nz: 1,
      time: 0,
      powered: true,
    };
    this.f.engines = Array.from({ length: this.type.prop ? 1 : this.type.pods.length }, () => ({ spin: 0, n1: 0 }));
  }
  async make(t: Terrain) {
    const m = await model(this.type, true);
    if (this.gone) return;
    this.body = new Aircraft(t, this.type, m, this.livery, airlineOf(this.callsign)?.tone);
    if (this.body.shared.uWear) this.body.shared.uWear.value = 0.25 + (0.75 * (hashText(this.callsign ?? '') % 97)) / 96;
  }
  stand(s, t: Terrain) {
    const b = this.type.noseTip + 0.9;
    this.p = [s.p[0] - s.f.dx * b, 0, s.p[1] - s.f.dz * b];
    this.p[1] = t.ground(this.p[0], this.p[2]) - this.type.groundY - this.type.give;
    this.heading = s.f.h;
    this.at = s;
  }
  /** On the start screen an aircraft between the camera and the chosen one is left out. */
  inWay(eye, p: Vec, own = 8) {
    const dx = eye.x - p[0],
      dz = eye.z - p[2],
      l = dx * dx + dz * dz || 1,
      k = ((this.p[0] - p[0]) * dx + (this.p[2] - p[2]) * dz) / l;
    return k > (own > 20 ? 0.06 : 0.2) && k < 1.5 && hyp(this.p[0] - p[0] - dx * k, this.p[2] - p[2] - dz * k) < this.type.span * 0.5 + own;
  }
  draw(eye, dt, live) {
    if (!this.body) return;
    const d = hyp(this.p[0] - eye.x, this.p[1] - eye.y, this.p[2] - eye.z),
      on = d < (this.parked ? 3800 : 26000);
    this.body.show(on, on && d < 900);
    if (!on) return;
    if (d > 5000) for (const p of this.body.parts) if (p !== this.body.hull) p.mesh.visible = false;
    /* flaps, wheels and fans cannot be made out from here */ const f = this.f;
    f.q = attitude(this.heading, this.pitch, this.bank);
    f.onGround = this.onGround;
    f.air = this.onGround ? 0 : 1;
    f.time += dt;
    f.spin = (f.spin + (this.gs / 0.55) * dt * (this.onGround ? 1 : 0)) % 6.283;
    for (const e of f.engines) {
      e.n1 = live ? (this.power ?? 0.25) : 0;
      e.spin = (e.spin + e.n1 * dt * 50) % 628;
    }
    for (let i = 0; i < f.press.length; i++) f.press[i] = this.onGround ? this.type.give : 0;
    this.body.pose(eye, this.p, f, this.lights);
  }
  dispose() {
    this.gone = true;
    this.body?.dispose();
    this.tug?.dispose();
  }
  /** Puts it where its wheels are along a way. */
  roll(D: Drive, s: number, t: Terrain) {
    const q = D.at(s),
      m = mainZ(this.type),
      x = q.x - Math.sin(q.h) * m,
      z = q.z + Math.cos(q.h) * m;
    this.p[0] = x;
    this.p[2] = z;
    this.p[1] = t.ground(x, z) - this.type.groundY - this.type.give;
    this.heading = q.h;
    this.f.steerAngle = q.steer;
    this.pitch = this.bank = 0;
  }
  /** Middle of the main wheels and heading. */
  get pose() {
    const m = mainZ(this.type);
    return { x: this.p[0] + Math.sin(this.heading) * m, z: this.p[2] - Math.cos(this.heading) * m, h: this.heading, steer: 0 };
  }
  get shape() {
    return outline(this.type, this.p[0], this.p[2], this.heading);
  }
}

/** One of the other aircraft at a moment: place, heading, pitch, bank, speed, gear, flaps, spoilers, on the ground, nose wheel. */
export type Seen = number[];
export const seen = (q: Plane): Seen => [
  ...q.p,
  q.heading,
  q.pitch,
  q.bank,
  q.gs,
  q.f.gear,
  q.f.flap,
  q.f.spoil,
  +q.onGround,
  q.f.steerAngle ?? 0,
];

/** The tractor that pushes an aircraft off its stand: it drives in between the stands, takes the nose wheel, pushes, lets go and drives home. */
export class Tug {
  q: Plane;
  t: Terrain;
  s: Stand;
  bar: boolean;
  props: Prop[];
  legs: { line: Line; back: boolean }[] = [];
  d = 0;
  state = 'come';
  x = 0;
  z = 0;
  h = 0;
  side: number;
  wait = 0;
  v = 0;
  constructor(q: Plane, s: Stand, t: Terrain, side: number) {
    this.q = q;
    this.s = s;
    this.t = t;
    this.side = side;
    const T = q.type;
    this.bar = !!(T.light || T.turbo || T.biz);
    this.props = this.bar ? [new Prop(t, 'tractor'), new Prop(t, 'towbar')] : [new Prop(t, 'tug')];
    const w = s.room * side,
      n = -(T.noseTip + 0.9) + T.noseZ,
      k = side * (T.wide ? 9 : 7),
      hook = n + this.reach,
      P = (a: number, b: number) => at(s.f, a, b);
    this.legs = [
      { line: new Line([P(-66, w), P(-15, w), P(-5, k), P(3, side * 2.5), P(hook + 5.5, 0), P(hook + 9, 0)], 9, 1), back: false },
      { line: new Line([P(hook + 9, 0), P(hook, 0)], 1, 1), back: true },
    ];
    this.step(0);
  }
  /** From the nose wheel to the middle of the tractor. */
  get reach() {
    return this.bar ? 5.35 : 3.35;
  }
  step(dt: number) {
    if (this.state === 'hooked') {
      const q = this.q,
        T = q.type,
        h = q.heading + (q.f as any).steerAngle,
        x = q.p[0] + Math.sin(q.heading) * T.noseZ,
        z = q.p[2] - Math.cos(q.heading) * T.noseZ;
      this.x = x + Math.sin(h) * this.reach;
      this.z = z - Math.cos(h) * this.reach;
      this.h = h;
      return;
    }
    const l = this.legs[0];
    if (!l) return;
    const left = l.line.length - this.d,
      most = l.back ? 1.6 : this.state === 'come' || this.state === 'home' ? 6 : 5;
    this.v = toward(this.v, Math.min(most, 0.25 + left * 0.45), dt * 1.4);
    this.d = Math.min(l.line.length, this.d + this.v * dt);
    const p = l.line.at(this.d),
      a = l.line.at(this.d - 1.4),
      b = l.line.at(this.d + 1.4);
    this.x = p[0];
    this.z = p[1];
    if (hyp(b[0] - a[0], b[1] - a[1]) > 0.5) this.h = Math.atan2(b[0] - a[0], -(b[1] - a[1])) + (l.back ? Math.PI : 0);
    if (left < 0.03) {
      this.legs.shift();
      this.d = 0;
      this.v = 0;
      if (!this.legs.length) {
        if (this.state === 'come') this.state = 'ready';
        else this.state = 'gone';
      }
    }
  }
  hook() {
    this.state = 'hooked';
  }
  /** Lets go of the nose wheel, turns off to the side of the stand and drives back between the stands. */
  release() {
    const h = this.h,
      u = [Math.sin(h), -Math.cos(h)],
      S = this.s,
      to = at(S.f, -58, S.room * this.side),
      k = Math.sign((to[0] - this.x) * -u[1] + (to[1] - this.z) * u[0]) || 1,
      n = [-u[1] * k, u[0] * k],
      P = (a: number, b: number) => [this.x + u[0] * a + n[0] * b, this.z + u[1] * a + n[1] * b];
    this.legs = [
      {
        line: new Line(
          [P(0, 0), P(13, 0), P(19, 9), P(14, 22), to, at(S.f, -20, S.room * this.side), at(S.f, -14, S.room * this.side)],
          9,
          1,
        ),
        back: false,
      },
    ];
    this.d = this.v = 0;
    this.state = 'home';
  }
  /** Out of the way of the aircraft it has pushed. */
  get clear() {
    const q = this.q;
    return (
      this.state === 'gone' ||
      (this.state === 'home' &&
        this.d > 34 &&
        gap(
          [
            [
              [this.x, this.z],
              [this.x + 1, this.z],
            ],
          ],
          q.shape,
        ) > 5)
    );
  }
  update(eye: THREE.Vector3, dt: number, on: boolean) {
    this.step(dt);
    on &&= hyp(this.x - eye.x, this.z - eye.z) < 3000 && this.state !== 'gone';
    for (const p of this.props) p.show(on);
    if (!on) return;
    const g = this.t.ground(this.x, this.z);
    this.props[0].put(eye, this.x, g, this.z, this.h);
    if (this.bar) {
      const a = this.x - Math.sin(this.h) * 1.7,
        b = this.z + Math.cos(this.h) * 1.7;
      this.props[1].put(eye, a, this.t.ground(a, b), b, this.h);
    }
  }
  dispose() {
    for (const p of this.props) p.dispose();
  }
}

/** Moves the other aircraft, ships and vehicles around the airport and keeps aircraft clear of each other. */
export class Traffic {
  sky: Sky;
  begun = 0;
  heavy = -1e9;
  job: Generator<any, any> = null;
  sim: Sim;
  list: any[];
  ships: any[];
  wait: number;
  level: number;
  n: any;
  d: any;
  taken: Map<any, any>;
  fleet: { prop: Prop; i: number; p: any; h?: any; v?: any }[];
  due: any;
  sailed: boolean;
  threat: string;
  alert: number;
  constructor(sim: Sim) {
    this.sim = sim;
    this.list = [];
    this.ships = [];
    this.wait = 0;
    this.level = 1;
    this.sky = new Sky(this);
  }
  /** all: a new flight. Otherwise those already on their way through the air stay. */
  clear(all = true) {
    const stay = (q: Plane) => !all && (q.sky ? q.state === 'cruise' : q.state === 'climb');
    for (const p of this.list) if (!stay(p)) p.dispose();
    this.list = this.list.filter(stay);
    for (const q of this.list) {
      if (!q.sky) this.sky.leave(q);
      q.port = null;
    }
    this.job = null;
    this.due = [];
    this.begun = 0;
  }
  /** Someone who flies this type to this airport. */
  number(id: string) {
    let c = '';
    for (let i = 0; i < 8; i++) {
      c = flightFor(id, this.d?.icao).callsign;
      if (!this.list.some((q) => q.callsign === c)) break;
    }
    return c;
  }
  pick(d, s, rnd) {
    const wide =
      d.icao === 'RCTP'
        ? ['A350', 'B787', 'A320', 'B777', 'A321', 'B737', 'A380', 'A350', 'B777']
        : d.icao === 'RCKH'
          ? ['B737', 'A321', 'B787', 'A320']
          : ['A320', 'B737'];
    // the wings have to end before the next stand begins
    const fits = wide.filter((t) => TYPES[t].span / 2 <= s.room + 1.5),
      k = s.room < 21 || !fits.length ? ['A320', 'A321', 'B737'] : fits;
    if (!s.jet && s.room > 16 && ['RCSS', 'RCTP', 'RCKH'].includes(d.icao) && rnd() < 0.28)
      return ['G650', 'CJ4', 'B350'][Math.floor(rnd() * 3)];
    if (!s.jet && d.icao !== 'RCTP') {
      const q = rnd();
      if (q < 0.22) return 'C172';
      if (s.room > 13.5 && q < (d.icao === 'RCKH' ? 0.5 : 0.85)) return 'ATR72';
    }
    return k[Math.floor(rnd() * k.length)];
  }
  /** Fills the stands of an airport, leaving the player's free. */
  open(airport, keep, fresh = true) {
    this.clear(fresh);
    this.d = airport.d;
    for (const b of airport.bridges ?? [])
      if (b.s !== keep) {
        b.dock = b.want = 0;
        b.pose();
      }
    const rnd = random(hashText(this.d.icao) + 77),
      free = this.d.stands.filter((s: Sim) => s !== keep),
      most = Math.round((this.sim.small ? 4 : 11) * this.level),
      start = this.sim.small ? 1 : 2;
    free.sort(() => rnd() - 0.5);
    if (keep) free.sort((a, b) => hyp(a.p[0] - keep.p[0], a.p[1] - keep.p[1]) - hyp(b.p[0] - keep.p[0], b.p[1] - keep.p[1]));
    this.taken = new Map();
    const way =
      keep && keep === this.sim.stand
        ? this.sim.ground.ways()[0]?.push
        : null; /* nobody parks where the person's own aircraft is going to be pushed */
    const spots = free.filter((s: Sim, i: number) => i < 5 || rnd() < 0.4).slice(0, most);
    for (const s of spots) {
      const id = this.pick(this.d, s, rnd);
      if (way) {
        const T = TYPES[id],
          [x, z] = at(s.f, -(T.noseTip + 0.9)),
          A = outline(T, x, z, s.f.h);
        let hit = false;
        for (let n = 0; n <= way.length + 8 && !hit; n += 4) hit = gap(way.shape(Math.min(n, way.length)), A) < 4;
        if (hit) continue;
      }
      const q = new Plane(id, Math.floor(rnd() * LIVERIES[id].length), this.number(id));
      q.stand(s, this.sim.terrain);
      this.add(q);
      this.taken.set(s, q);
      this.gate(q, s, 1, true);
    }
    if (this.level) for (let i = 0; i < start; i++) this.next(i * 40 + 8);
  }
  /** Seconds since a heavy aircraft last took off. */
  get since() {
    return (this.sim.time ?? 0) - this.heavy;
  }
  add(q: Plane) {
    this.list.push(q);
    q.make(this.sim.terrain).catch((e) => console.warn('traffic', q.type.id, e.message));
    return q;
  }
  /** Working out ways is done in small pieces, a few milliseconds a frame. */
  work() {
    const t = performance.now();
    while (this.job && performance.now() - t < 4) {
      const k = this.job.next();
      if (k.done) {
        this.job = null;
        this.next(k.value === 'soon' ? 20 + Math.random() * 15 : 70 + Math.random() * 60);
      }
    }
  }
  next(delay: number) {
    (this.due ??= []).push(delay);
  }
  busy(end, me) {
    // someone on this runway or about to land on it
    const r = end.runway,
      f = this.sim.f;
    const on = (p: Vec) => {
      const s = (p[0] - r.f.x) * r.f.dx + (p[2] - r.f.z) * r.f.dz,
        t = -(p[0] - r.f.x) * r.f.dz + (p[2] - r.f.z) * r.f.dx;
      return s > -80 && s < r.len + 80 && Math.abs(t) < r.w / 2 + 25;
    };
    const near = (p: Vec) => {
      const x = p[0] - end.x,
        z = p[2] - end.z,
        a = -(x * end.f.dx + z * end.f.dz),
        b = Math.abs(-x * end.f.dz + z * end.f.dx);
      return a > 0 && a < 4800 && b < 700;
    };
    if (this.sim.live && ((on(f.p) && f.agl < 200) || (!f.onGround && near(f.p) && f.v[1] < 0))) return f;
    return this.list.find(
      (o) =>
        o !== me &&
        !o.parked &&
        (o.end === end || o.end?.runway === r) &&
        (o.state === 'line' || (on(o.p) && (o.onGround || o.p[1] - end.elevation < 200)) || (o.state === 'final' && near(o.p))),
    );
  }
  /** Jet bridge of a stand: made to fit this aircraft, and moved to its door or away from it. */
  gate(q: Plane, s: Stand, want: number, now = false) {
    const A = this.sim.airport;
    if (!s?.jet || !A) return;
    if (want || now) A.fit?.(s, q.type);
    const b = A.bridges.find((k) => k.s === s);
    if (b) {
      b.want = want;
      if (now) {
        b.dock = want;
        b.pose();
      }
    }
  }
  docked(s: Stand) {
    return this.sim.airport?.bridges.find((k) => k.s === s)?.dock ?? 0;
  }
  *spawn(): Generator<any, any> {
    if (this.sim.live && ['hold', 'lineup', 'approach', 'cleared'].includes(this.sim.atc.state)) return;
    const d = this.d,
      rnd = Math.random,
      end = this.sim.atc.active?.airport === d.icao ? this.sim.atc.active : d.ends[0],
      out = this.list.filter((o) => ['push', 'taxi', 'hold', 'line'].includes(o.state)).length,
      in_ = this.list.filter((o) => ['final', 'rollout', 'in'].includes(o.state)).length,
      far = this.list.filter((o) => o.state === 'inbound').length;
    if (rnd() < 0.55 && out < (this.sim.small ? 2 : 4)) {
      const can = this.list
        .filter(
          (o) =>
            o.parked &&
            o.type.id !== 'C172' &&
            !(this.sim.live && this.sim.f.onGround && hyp(o.p[0] - this.sim.f.p[0], o.p[2] - this.sim.f.p[2]) < 90),
        )
        .sort(() => rnd() - 0.5);
      for (const o of can.slice(0, 5)) if (yield* this.leave(o, end)) return;
    }
    const f = this.sim.f,
      soon = this.begun < 2 && !(this.sim.live && !f.onGround);
    /* the first ones are already on the final approach, later ones come in from afar */ if (
      (in_ > 2 && soon) ||
      far > (this.sim.small ? 1 : 2)
    )
      return;
    if (
      this.list.some(
        (o) =>
          (o.state === 'final' && o.dist > (soon ? 7600 : 13000)) ||
          (o.state === 'line' && o.drive.length - o.s > 500) ||
          (o.state === 'hold' && o.timer > 80),
      )
    )
      return 'soon';
    const s = d.stands.filter((k) => this.open_(k));
    if (s.length < (this.sim.goalStand ? 1 : 2)) return;
    /* always leaves one for the person */ const st = s[Math.floor(rnd() * s.length)],
      id = this.pick(d, st, rnd),
      q = new Plane(id, Math.floor(rnd() * LIVERIES[id].length), this.number(id));
    q.parked = false;
    q.onGround = false;
    q.state = 'final';
    q.end = end;
    q.dist = 14000;
    q.goal = st;
    q.gs = 74;
    {
      /* what it will probably do after landing, so that nobody is sent out against it */ const p = at(end.f, end.off + 1300);
      q.p = [p[0], 0, p[1]];
      q.heading = end.h;
      q.dist = -end.off - 1300;
      q.gs = 40;
      q.expect = yield* this.leaveRunway(q, end, 230);
      q.dist = 14000;
      q.gs = 74;
      if (!q.expect || this.taken.has(st) || this.d !== d) return 'soon';
    }
    this.taken.set(st, q);
    Object.assign(q.lights, { landing: true, strobe: true, beacon: true });
    if (!soon && !this.sky.bring(q, end, this.sim.E?.eye ?? { x: 0, z: 0 })) {
      if (this.sim.live && !f.onGround) {
        this.taken.delete(st);
        return 'soon';
      }
      if (this.list.some((o) => o.state === 'final' && o.dist > 7600)) {
        this.taken.delete(st);
        return 'soon';
      }
    }
    this.begun++;
    this.gate(q, st, 0);
    this.sim.airport?.fit?.(st, q.type);
    this.add(q);
  }
  /** A stand that nobody has, wants or is being pushed past. */
  open_(k: Stand) {
    return !this.taken.has(k) && k !== this.sim.stand && k !== this.sim.goalStand;
  }
  /** Seconds the person's own aircraft has been standing still. */
  idle = 0;
  private scan = 0;
  private lane: { pts: P2[]; F: Spot[] } = null;
  private own: { at: number; L: Spot[]; to?: Stand; end?: RunwayEnd; pts?: P2[] } = { at: -1, L: [] };
  /** The person's own aircraft along a way over the ground: the main wheels trail behind, so the tail cuts the corners. */
  private sweep(pts: P2[]): Spot[] {
    if (this.lane?.pts === pts) return this.lane.F;
    const T = this.sim.f.type,
      L = Math.abs(T.wheelBase || 3) * 0.8,
      W = new Line(pts, 1),
      F: Spot[] = [];
    let [x, z] = W.at(0);
    const q = W.at(4),
      u = hyp(q[0] - x, q[1] - z) || 1;
    let tx = x - ((q[0] - x) / u) * L,
      tz = z - ((q[1] - z) / u) * L;
    for (let s = 0; s <= W.length; s++) {
      [x, z] = W.at(s);
      const l = hyp(x - tx, z - tz) || 1;
      tx = x - ((x - tx) / l) * L;
      tz = z - ((z - tz) / l) * L;
      if (s % 5) continue;
      const h = Math.atan2(x - tx, tz - z);
      F.push({ A: outline(T, x, z, h), x, z, h, d: s });
    }
    this.lane = { pts, F };
    return F;
  }
  /** Where the person's own aircraft is still going to be: along its taxi route, or, on the approach, along the one it will most likely get. */
  person(): Spot[] {
    const sim = this.sim,
      f = sim.f,
      now = sim.time ?? 0,
      O = this.own;
    if (!sim.live || sim.mode !== 'fly' || !this.d || this.d !== sim.airport?.d) return [];
    if (now - O.at < 0.4 && now >= O.at) return O.L;
    O.at = now;
    O.L = [];
    if (f.onGround) {
      const r = sim.route,
        pts = r?.kind === 'line' ? r.full : r?.pts;
      if (!pts || pts.length < 2 || sim.ground.push) return O.L;
      const F = this.sweep(pts);
      let k = 0,
        m = Infinity;
      F.forEach((q, i) => {
        const l = hyp(q.x - f.p[0], q.z - f.p[2]);
        if (l < m) {
          m = l;
          k = i;
        }
      });
      if (m > 50) return O.L;
      const from = F[k]?.d ?? 0,
        far = this.idle > 25 ? 60 : Infinity;
      /* someone who has stopped for a longer time does not keep everybody else waiting */ O.L = F.slice(k)
        .map((q) => ({ ...q, d: q.d - from }))
        .filter((q) => q.d < far);
    } else {
      const e = sim.arr;
      if (!e || e.airport !== this.d.icao || !['approach', 'cleared'].includes(sim.atc.state) || f.type.skids) return O.L;
      const far = hyp(e.x - f.p[0], e.z - f.p[2]);
      if (far > 16000) return O.L;
      if (!sim.goalStand || !this.d.stands.includes(sim.goalStand)) sim.goalStand = sim.atc.pickStand(this.d);
      if (O.to !== sim.goalStand || O.end !== e) {
        O.to = sim.goalStand;
        O.end = e;
        O.pts = this.turnOff(e, at(e.f, e.off + Math.min(1000, (e.len - e.off) * 0.5)) as any, O.to)?.track.p ?? null;
      }
      if (O.pts) O.L = this.sweep(O.pts).map((q) => ({ ...q, d: q.d + 300 + far / 11 }));
    }
    return O.L;
  }
  /** How far the person's aircraft can follow this way before it comes too close to another one that is moving about, and which one that is. */
  reachOf(pts: P2[], reach: number): { left: number; o: Plane } {
    const f = this.sim.f,
      F = this.sweep(pts),
      now = outline(f.type, f.p[0], f.p[2], f.heading),
      who = this.list
        .filter((o) => o.onGround && !o.parked && hyp(o.p[0] - f.p[0], o.p[2] - f.p[2]) < reach + 130)
        .flatMap((o) => {
          const L = [{ o, A: o.shape, x: o.p[0], z: o.p[2] }];
          /* the tail of someone who is being pushed is about to swing out */
          if (o.state === 'push' && o.phase === 2) for (const q of this.future(o)) if (q.d < 1) L.push({ o, A: q.A, x: q.x, z: q.z });
          return L;
        })
        .map((w) => ({ ...w, g: gap(now, w.A) }));
    if (!who.length) return { left: Infinity, o: null };
    let k = 0,
      m = Infinity;
    F.forEach((q, i) => {
      const l = hyp(q.x - f.p[0], q.z - f.p[2]);
      if (l < m) {
        m = l;
        k = i;
      }
    });
    for (let i = k; i < F.length && F[i].d - F[k].d < reach; i++)
      for (const w of who)
        if (hyp(w.x - F[i].x, w.z - F[i].z) < 130) {
          const g = gap(F[i].A, w.A);
          if (g < 4 && g < w.g - 0.02) return { left: F[i].d - F[k].d, o: w.o };
        }
    return { left: Infinity, o: null };
  }
  /** Someone far away who is already coming the other way along the person's route is taken off it before the two can meet. */
  private oncoming() {
    const L = this.person(),
      e = this.sim.E?.eye ?? { x: 0, z: 0 };
    if (!L.length || !this.sim.f.onGround) return;
    const meets = (x: number, z: number, h: number) =>
      L.some((q) => Math.abs(q.x - x) < 25 && Math.abs(q.z - z) < 25 && Math.cos(q.h - h) < -0.5);
    for (const q of [...this.list]) {
      if (q.parked || !q.onGround || !q.drive || !['taxi', 'in', 'hold'].includes(q.state)) continue;
      if (hyp(q.p[0] - e.x, q.p[2] - e.z) < 700 || !meets(q.p[0], q.p[2], q.heading)) continue;
      const on = q.drive.at(Math.min(q.drive.length, q.s + 170));
      if (q.state === 'hold' || meets(on.x, on.z, on.h)) this.drop(q);
    }
  }
  /** Aircraft that stand still, the person's own included. */
  still(me: Plane) {
    const f = this.sim.f,
      L = this.list.filter((o) => o !== me && o.parked).map((o) => ({ x: o.p[0], z: o.p[2], a: o.shape }));
    for (const [s, o] of this.taken)
      if (o !== me && !o.parked && o.goal === s) {
        const b = o.type.noseTip + 0.9,
          [x, z] = at(s.f, -b);
        L.push({ x, z, a: outline(o.type, x, z, s.f.h) });
      }
    if (f.onGround && f.p[1] < 5000 && (me as any) !== f) L.push({ x: f.p[0], z: f.p[2], a: outline(f.type, f.p[0], f.p[2], f.heading) });
    return L;
  }
  /** Whether a way is free of parked aircraft from start to end. */
  /** The aircraft on their stands that the person's own would touch on the last part of this way in; null stands for a building. */
  blockers(pts): (Plane | null)[] {
    const T = this.sim.f.type,
      L = Math.abs(T.wheelBase || 3) * 0.8,
      B = this.list
        .filter((o) => o.parked || (o.goal && this.taken.get(o.goal) === o))
        .map((o) => {
          if (o.parked) return { o, a: o.shape, x: o.p[0], z: o.p[2] };
          const [x, z] = at(o.goal.f, -(o.type.noseTip + 0.9));
          return { o, a: outline(o.type, x, z, o.goal.f.h), x, z };
        });
    let i = pts.length - 1,
      far = 0;
    while (i > 1 && far < 420) ((far += hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])), i--);
    const out = new Set<Plane | null>(),
      W = new Line(pts.slice(Math.max(0, i - 1)), 1);
    let [x, z] = W.at(0);
    const q = W.at(4),
      u = hyp(q[0] - x, q[1] - z) || 1;
    const g = pts[pts.length - 1],
      walls = ((this.d as any)?.solid ?? this.d?.terminals ?? []).filter((t) => t.some((p) => hyp(p[0] - g[0], p[1] - g[1]) < 400));
    let tx = x - ((q[0] - x) / u) * L,
      tz = z - ((q[1] - z) / u) * L;
    for (let s = 0; s <= W.length; s++) {
      [x, z] = W.at(s);
      const l = hyp(x - tx, z - tz) || 1;
      tx = x - ((x - tx) / l) * L;
      tz = z - ((z - tz) / l) * L;
      if (s % 3 && s < W.length - 2) continue;
      const A = outline(T, x, z, Math.atan2(x - tx, tz - z));
      if (!out.has(null) && s < W.length - 12)
        for (const t of walls)
          for (let i = 0, j = t.length - 1; i < t.length; j = i++)
            if (gap(A, [[t[j], t[i]]] as any) < 1.8) {
              out.add(null);
              break;
            }
      for (const b of B) if (!out.has(b.o) && hyp(b.x - x, b.z - z) < 110 && gap(A, b.a) < 2.5) out.add(b.o);
    }
    return [...out];
  }
  passes(D: Drive, me: Plane, from = 0, to = D.length) {
    const L = this.still(me);
    for (let s = from; ; s = Math.min(to, s + 9)) {
      const A = D.shape(s),
        q = A[0][0];
      for (const o of L) if (hyp(o.x - q[0], o.z - q[1]) < 130 && gap(A, o.a) < 1.5) return false;
      if (s >= to) return true;
    }
  }
  /** Whether standing at the end of this way would block someone who is already going somewhere. */
  inWayOf(D: Drive, me: Plane) {
    const A = D.shape(D.length),
      q = A[0][0];
    for (const o of this.list)
      if (o !== me && !o.parked)
        for (const E of [
          o.state === 'in' || o.state === 'taxi' || o.state === 'hold' || o.state === 'push' ? o.drive : null,
          o.next,
          o.state === 'final' ? o.expect : null,
        ])
          if (E)
            for (let s = E === o.drive ? o.s : 0; s < E.length; s += 9) {
              const p = E.at(s);
              if (hyp(p.x - q[0], p.z - q[1]) < 110 && gap(E.shape(s), A) < 1.5) return true;
            }
    return false;
  }
  /** Whether someone would come the other way along the same taxiway before this aircraft is through. */
  opposed(D: Drive, me: Plane, wait: number) {
    const mine: number[][] = [];
    for (let s = 0; s < D.length; s += 14) {
      const q = D.at(s);
      mine.push([q.x, q.z, q.h, wait + s / 6]);
    }
    for (const o of this.list) {
      if (o === me || o.parked || !(o.drive || o.expect) || ['roll', 'climb'].includes(o.state)) continue;
      let a = 1e9,
        b = -1,
        c = 1e9,
        e = -1;
      const go = (E: Drive, from: number, t: number) => {
        for (let s = from; s < E.length; s += 14) {
          const q = E.at(s),
            u = t + (s - from) / 6;
          for (const m of mine)
            if (Math.abs(m[0] - q.x) < 32 && Math.abs(m[1] - q.z) < 32 && Math.cos(m[2] - q.h) < -0.4) {
              a = Math.min(a, m[3]);
              b = Math.max(b, m[3]);
              c = Math.min(c, u);
              e = Math.max(e, u + (s > E.hold ? 150 : 0));
            }
        }
      };
      if (o.state === 'push') go(o.next, 0, 110);
      else if (!o.drive) go(o.expect, 0, Math.max(0, o.dist) / 70 + 20);
      else go(o.drive, o.s, 0);
      if (b >= 0 && !(e + 30 < a || b + 30 < c)) return true;
    }
    // the person's own way: nobody knows how fast they are going to be, so there is more time to spare
    let a = 1e9,
      b = -1,
      c = 1e9,
      e = -1;
    for (const q of this.person())
      for (const m of mine)
        if (Math.abs(m[0] - q.x) < 32 && Math.abs(m[1] - q.z) < 32 && Math.cos(m[2] - q.h) < -0.4) {
          a = Math.min(a, m[3]);
          b = Math.max(b, m[3]);
          c = Math.min(c, q.d / 9);
          e = Math.max(e, q.d / 4 + 60);
        }
    return b >= 0 && !(e + 30 < a || b + 30 < c);
  }
  /** Starts a departure: beacon on, the bridge pulls back, the tug comes. The whole way to the runway is worked out first. */
  *leave(q: Plane, end: RunwayEnd): Generator<any, boolean> {
    const d = this.d,
      s: Stand = q.at,
      T = q.type;
    let found: Plan = null,
      next: Drive = null;
    const all = yield* pushes(d, s, T, end);
    for (const p of all.slice(0, 4)) {
      yield;
      if (!this.passes(p.push, q)) continue;
      const e = p.push.at(p.push.length),
        D = Drive.taxi(T, { ...e, steer: 0 }, lineUp(d, p.way, end, T));
      yield;
      if (D.worst > 80 * DEG || !this.passes(D, q) || this.opposed(D, q, 110)) continue;
      found = p;
      next = D;
      break;
    }
    if (!found || !q.parked || q.gone) return false;
    const L = this.list,
      near = (k: number) => {
        const [x, z] = at(s.f, -30, s.room * 2 * k);
        return L.some((o) => o !== q && o.parked && hyp(o.p[0] - x, o.p[2] - z) < 30) ? 1 : 0;
      };
    q.drive = found.push;
    q.next = next;
    next.names = found.names;
    next.hold = this.stopAt(next, end);
    next.slow(next.length, 3.2);
    q.parked = false;
    q.state = 'push';
    q.phase = 0;
    q.end = end;
    q.s = 0;
    q.gs = 0;
    q.power = 0;
    q.timer = 0;
    q.lights.beacon = true;
    q.tug = new Tug(q, s, this.sim.terrain, near(1) < near(-1) || (near(1) === near(-1) && !!s.jet) ? 1 : -1);
    return true;
  }
  /** How far the nose wheel may roll before the nose reaches the runway holding point. */
  stopAt(D: Drive, end: RunwayEnd) {
    const r = end.runway,
      reach = D.T.wheelBase + D.T.noseTip - D.T.noseZ + 3,
      n = D.s.length,
      side = D.s.map((_, i) => {
        const x = D.x[i] + Math.sin(D.h[i]) * reach,
          z = D.z[i] - Math.cos(D.h[i]) * reach,
          s = (x - r.f.x) * r.f.dx + (z - r.f.z) * r.f.dz;
        return s > -150 && s < r.len + 150 ? Math.abs(-(x - r.f.x) * r.f.dz + (z - r.f.z) * r.f.dx) : 1e4;
      });
    let enter = n - 1;
    while (enter > 0 && side[enter - 1] < r.w / 2 + 6) enter--;
    for (const w of [r.hold ?? 75, 60, 48, 0]) {
      let i = enter;
      while (i > 0 && side[i - 1] < w) i--;
      if (D.s[enter] - D.s[i] < 180 || !w) return D.s[i];
    }
    return D.length; // a taxiway close beside the runway is not the holding point
  }
  /** The places on a way where it goes over or along a runway: where to stop before it, where it is clear again. */
  crossings(D: Drive): { r: any; stop: number; out: number }[] {
    if ((D as any).cross) return (D as any).cross;
    const L: { r: any; stop: number; out: number }[] = [],
      T = D.T,
      reach = T.wheelBase + T.noseTip - T.noseZ + 3,
      n = D.s.length;
    for (const r of (this.d as any).runways) {
      const side = D.s.map((_, i) => {
          const x = D.x[i] + Math.sin(D.h[i]) * reach,
            z = D.z[i] - Math.cos(D.h[i]) * reach,
            s = (x - r.f.x) * r.f.dx + (z - r.f.z) * r.f.dz;
          return s > -60 && s < r.len + 60 ? Math.abs(-(x - r.f.x) * r.f.dz + (z - r.f.z) * r.f.dx) : 1e4;
        }),
        near = r.w / 2 + 6;
      for (let i = 0; i < n; i++) {
        if (side[i] >= near) continue;
        const a = i;
        while (i < n - 1 && side[i + 1] < near) i++;
        if (!a || D.s[a] >= D.hold) continue;
        let b = a;
        for (const w of [r.hold ?? 75, 60, 48, near + 3]) {
          b = a;
          while (b > 0 && side[b - 1] < w) b--;
          if (D.s[a] - D.s[b] < 120 && b > 0) break;
        }
        L.push({ r, stop: D.s[b], out: D.s[i] + T.noseTip * 2 + 25 });
      }
    }
    return ((D as any).cross = L.sort((p, q) => p.stop - q.stop));
  }
  /** Seconds until the person needs this runway: 0 while they are on it, a large number if they are not coming. */
  mine(r) {
    const f = this.sim.f;
    if (!this.sim.live) return 1e9;
    const s = (f.p[0] - r.f.x) * r.f.dx + (f.p[2] - r.f.z) * r.f.dz,
      t = -(f.p[0] - r.f.x) * r.f.dz + (f.p[2] - r.f.z) * r.f.dx;
    if (s > -80 && s < r.len + 80 && Math.abs(t) < r.w / 2 + 25 && f.agl < 200) return 0;
    if (f.onGround || f.v[1] > 3) return 1e9;
    const along = f.v[0] * r.f.dx + f.v[2] * r.f.dz,
      far = along > 0 ? -s : s - r.len;
    if (far < 0 || Math.abs(t) > 500 + far * 0.12 || f.agl > 250 + far * 0.09 || Math.abs(along) < f.gs * 0.75) return 1e9;
    return far / Math.max(20, f.gs);
  }
  /** Whether nobody may go on to this runway for so many seconds. */
  shut(r, me: Plane, need: number) {
    return (
      this.mine(r) < need ||
      this.list.some(
        (o) =>
          o !== me &&
          !o.parked &&
          o.end?.runway === r &&
          (o.state === 'line' || o.state === 'roll' || o.state === 'rollout' || (o.state === 'final' && o.dist < 76 * need)),
      )
    );
  }
  /** How far a taxiing aircraft may go before the next runway on its way that is in use. */
  before(q: Plane) {
    const D = q.drive;
    for (const c of this.crossings(D))
      if (q.s <= c.stop + 0.6) {
        if (c.stop - q.s > 150) break;
        if (this.shut(c.r, q, (c.out - q.s) / 6 + 15)) return c.stop;
      }
    return Infinity;
  }
  /** Distance along a track where the runway holding point is. */
  holdAt(track: Track, end: RunwayEnd) {
    const r = end.runway,
      gap = r.hold ?? 75;
    for (let i = 0; i < track.p.length; i++) {
      const [x, z] = track.p[i],
        s = (x - r.f.x) * r.f.dx + (z - r.f.z) * r.f.dz,
        t = Math.abs(-(x - r.f.x) * r.f.dz + (z - r.f.z) * r.f.dx);
      if (s > -150 && s < r.len + 150 && t < gap) return Math.max(0, track.s[i] - 22);
    }
    return track.length;
  }
  /** Clears the stand that the person's own aircraft has just been put on, and whoever would touch it there. */
  vacate(s: Stand) {
    const f = this.sim.f,
      A = outline(f.type, f.p[0], f.p[2], f.heading);
    for (const q of [...this.list])
      if (this.taken.get(s) === q || (q.parked && gap(q.shape, A) < 2)) {
        if (q.parked && q.at && q.at !== s) this.gate(q, q.at, 0, true);
        this.drop(q);
      }
  }
  drop(q) {
    q.dispose();
    const i = this.list.indexOf(q);
    if (i >= 0) this.list.splice(i, 1);
    for (const [s, o] of this.taken) if (o === q) this.taken.delete(s);
  }
  ahead(q, reach: number) {
    const sx = Math.sin(q.heading),
      cz = -Math.cos(q.heading),
      test = (p: Vec, extra) => {
        const x = p[0] - q.p[0],
          z = p[2] - q.p[2],
          a = x * sx + z * cz,
          b = Math.abs(x * cz - z * sx);
        return a > 5 && a < reach + extra && b < 34;
      };
    const me = q.type.noseTip;
    if (this.sim.live && q.p !== this.sim.f.p && this.sim.f.onGround && test(this.sim.f.p, me + 45)) return 'me';
    return this.list.some((o) => o !== q && o.onGround && !o.parked && test(o.p, me + 45) && !(o.waitFor === q));
  }
  /** Where an aircraft is going to be: outlines along the next part of its way, with how far off they are. */
  future(o: Plane) {
    const now = this.sim.time ?? 0;
    if (o.fut && now - o.futAt < 0.45 && now >= o.futAt) return o.fut;
    const F = [];
    if (o.drive && !o.parked && o.onGround && o.state !== 'roll' && !(o.state === 'push' && o.phase < 2)) {
      const add = (D: Drive, from: number, to: number, off: number) => {
        for (let s = from; ; s = Math.min(to, s + 9)) {
          const A = D.shape(s);
          F.push({ A, d: off + s - from, x: (A[0][0][0] + A[0][1][0]) / 2, z: (A[0][0][1] + A[0][1][1]) / 2 });
          if (s >= to) break;
        }
      };
      if (o.state === 'push') {
        add(o.drive, o.s, o.drive.length, 0);
        for (const k of F) k.d = 0.01;
        /* whoever is being pushed goes first */ add(o.next, 0, Math.min(40, o.next.hold), 60);
      } else
        add(
          o.drive,
          o.s,
          Math.min(o.drive.length, o.s + 170, o.state === 'taxi' || o.state === 'hold' ? Math.max(o.s, o.drive.hold) : 1e9),
          0,
        );
    }
    o.futAt = now;
    return (o.fut = F);
  }
  /** How far it can go before it comes too close to someone, or to a place where someone else goes first. The person's own aircraft always goes first. */
  room(q: Plane, reach: number, first = false) {
    const D = q.drive,
      f = this.sim.f,
      who: any[] = this.list
        .filter((o) => o !== q && o.onGround && !o.parked && hyp(o.p[0] - q.p[0], o.p[2] - q.p[2]) < reach + 190)
        .map((o) => ({ o, x: o.p[0], z: o.p[2], a: o.shape, F: q.bold > 0 ? [] : this.future(o) }));
    if (f.onGround && this.sim.mode !== 'load' && hyp(f.p[0] - q.p[0], f.p[2] - q.p[2]) < reach + 90)
      who.push({ o: 'me', x: f.p[0], z: f.p[2], a: outline(f.type, f.p[0], f.p[2], f.heading), F: [] });
    q.by = null;
    q.hard = false;
    const mine = q.shape,
      near = D.back ? 2 : 5;
    let P = f.onGround ? this.person().filter((k) => k.d < 450 && hyp(k.x - q.p[0], k.z - q.p[2]) < reach + 130) : [];
    /* already in the way: standing still there would not help */
    if (P.some((k) => gap(mine, k.A) < near + 1)) P = [];
    if (!who.length && !P.length) return 1e9;
    for (const w of who) w.g = gap(mine, w.a);
    for (let s = q.s + 1.5; s < Math.min(D.length, q.s + reach); s += 5) {
      const A = D.shape(s),
        x = (A[0][0][0] + A[0][1][0]) / 2,
        z = (A[0][0][1] + A[0][1][1]) / 2,
        far = s - q.s;
      if (P.length) {
        const h = D.at(s).h;
        for (const k of P) {
          if (hyp(k.x - x, k.z - z) > 95) continue;
          const c = Math.cos(k.h - h);
          if ((c > 0.3 ? k.d > 0 && k.d < far : k.d < (c < -0.3 ? 450 : 160)) || (first && k.d < 200))
            if (gap(A, k.A) < near + 1) {
              q.by = 'me';
              return far - 7 - near;
            }
        }
      }
      for (const w of who) {
        if (hyp(w.x - x, w.z - z) < 95) {
          const g = gap(A, w.a);
          if (g < near && g < w.g - 0.02) {
            q.by = w.o;
            q.hard = true;
            return far - 5 - near;
          }
        }
        for (const F of w.F)
          if (
            F.d > 0 &&
            hyp(F.x - x, F.z - z) < 95 &&
            (F.d < far || (first && F.d < 75) || (F.d === far && w.o.callsign < q.callsign)) &&
            gap(A, F.A) < near + 1
          ) {
            q.by = w.o;
            return far - 7 - near;
          }
      }
    }
    return 1e9;
  }
  /** Rolls along its way: never faster than the turn allows, and stopping for others. */
  go(q: Plane, dt: number, until = Infinity) {
    const D = q.drive;
    q.bold = Math.max(0, (q.bold ?? 0) - dt);
    if ((q.look = (q.look ?? 0) - dt) <= 0) {
      q.look = 0.3;
      q.free = q.s + this.room(q, 34 + q.gs * q.gs * 0.9);
    }
    const stop = Math.min(until, q.free ?? 1e9),
      left = stop - q.s,
      most = Math.min(
        D.speed(q.s + q.gs * 0.4),
        left > 200 ? 99 : left < 0.15 ? 0 : D.back ? 0.1 + Math.sqrt(0.2 * left) : 0.12 + Math.sqrt(0.9 * Math.max(0, left - 0.1)),
      );
    q.gs =
      most > q.gs
        ? Math.min(most, q.gs + dt * (D.back ? 0.22 : 0.45))
        : Math.max(most, q.gs - dt * (q.gs > 14 || q.gs - most > 0.6 ? 2 : 0.8));
    q.s = Math.min(D.length, q.s + q.gs * dt);
    q.roll(D, q.s, this.sim.terrain);
    // nobody moves: find out whether two wait for each other
    q.stuck = q.by && q.gs < 0.12 ? (q.stuck ?? 0) + dt : 0;
    if (q.stuck > 25 && q.by === 'me' && q.hard && !D.back && Math.abs(angle(q.heading - this.sim.f.heading)) > 2) q.state = 'gone';
    if (q.stuck > 8 && q.by !== 'me') {
      let o = q.by,
        n = 0;
      const ring = [q];
      while (o && o !== 'me' && o !== q && n++ < 8) {
        ring.push(o);
        o = o.gs < 0.12 ? o.by : null;
      }
      if (o === q) {
        const soft = ring.find((k) => !k.hard);
        if (soft) {
          soft.bold = 14;
          soft.look = 0;
        } else if (q.stuck > 40) {
          const e = this.sim.E?.eye ?? { x: 0, z: 0 },
            off = (k: Plane) => hyp(k.p[0] - e.x, k.p[2] - e.z),
            k = ring.filter((k) => k.state !== 'push').sort((a, b) => off(b) - off(a))[0];
          if (k && (off(k) > 700 || q.stuck > 180)) k.state = 'gone';
        }
      }
    }
  }
  move(q, dt: number) {
    const d = this.d,
      T = q.type,
      e = q.end,
      floor = -T.groundY - T.give,
      k = q.state;
    q.f.gear = 1;
    if (k === 'push') {
      const tug: Tug = q.tug,
        D: Drive = q.drive;
      q.timer += dt;
      if (q.phase === 0) {
        if (q.timer > 3) this.gate(q, q.at, 0);
        if (tug.state === 'ready' && this.docked(q.at) < 0.02 && q.timer > 18) {
          tug.hook();
          q.phase = 1;
          q.timer = 0;
        }
      } else if (q.phase === 1) {
        if (q.timer > 4 && (q.look = (q.look ?? 0) - dt) <= 0) {
          q.look = 1;
          if (this.room(q, D.length + 5, true) > 1e8) {
            q.phase = 2;
            q.free = 1e9;
            this.sim.atc.chatter?.(`${q.callsign}, push and start approved, runway ${e.name}.`);
          }
        }
      } else if (q.phase === 2) {
        this.go(q, dt);
        q.power = toward(q.power, 0.22, dt * 0.008);
        if (q.s > D.length - 0.05) {
          q.phase = 3;
          q.timer = 0;
          q.gs = 0;
          this.taken.delete(q.at);
        }
      } else {
        q.gs = 0;
        q.power = toward(q.power, 0.22, dt * 0.02);
        q.f.flap = toward(q.f.flap, 2, dt * 0.2);
        q.f.steerAngle = toward(q.f.steerAngle, 0, dt * 0.3);
        if (q.timer > 7 && tug.state === 'hooked') tug.release();
        if (q.timer > 14 && tug.clear) {
          q.drive = q.next;
          q.next = null;
          q.at = null;
          q.s = 0;
          q.state = 'taxi';
          q.look = 0;
          q.free = null;
          q.lights.taxi = true;
          q.f.flap = 2;
          this.sim.atc.chatter?.(
            `${q.callsign}, taxi to holding point runway ${e.name}${q.drive.names.length ? ' via ' + q.drive.names.slice(0, 5).join(', ') : ''}.`,
          );
        }
      }
    } else if (k === 'taxi') {
      q.power = q.gs < 2 && !q.by ? 0.3 : 0.24;
      this.go(q, dt, Math.min(q.drive.hold, this.before(q)));
      if (q.drive.hold - q.s < 0.4 && q.state === 'taxi') {
        q.state = 'hold';
        q.timer = 0;
      }
    } else if (k === 'hold') {
      q.gs = toward(q.gs, 0, dt);
      q.timer += dt;
      q.stuck = this.ahead(q, 40) === 'me' && Math.abs(angle(q.heading - this.sim.f.heading)) > 2 ? (q.stuck ?? 0) + dt : 0;
      q.by = null;
      if (q.stuck > 12) q.state = 'gone';
      else if (
        q.timer > 6 &&
        !this.list.some(
          (o) => o.state === 'final' && o.end?.runway === e.runway && o.dist < Math.min(15000, 76 * ((q.drive.length - q.s) / 6.5 + 55)),
        ) &&
        !(
          this.sim.live &&
          ['hold', 'lineup'].includes(this.sim.atc.state) &&
          this.sim.dep === e &&
          !this.ahead({ heading: this.sim.f.heading, p: this.sim.f.p, type: this.sim.f.type, gs: 0 }, 60)
        ) &&
        !this.busy(e, q)
      ) {
        q.state = 'line';
        q.look = 0;
        Object.assign(q.lights, { strobe: true, landing: true });
        this.sim.atc.chatter?.(`${q.callsign}, runway ${e.name}, line up and wait.`);
      }
    } else if (k === 'line') {
      this.go(q, dt);
      if (q.s >= q.drive.length - 0.05 && q.state === 'line') {
        q.state = 'roll';
        q.f.steerAngle = 0;
        this.sim.atc.chatter?.(
          `${q.callsign}, ${this.sim.atc.wind}, ${this.since < 150 && !q.type.wide ? 'caution wake turbulence, ' : ''}runway ${e.name}, cleared for take-off.`,
        );
        if (q.type.wide) this.heavy = this.sim.time ?? 0;
      }
    } else if (k === 'roll') {
      q.power = Math.min(0.95, (q.power ?? 0.2) + dt * 0.2);
      q.gs += dt * (T.wide ? 1.75 : 2.1) * Math.min(1, q.power);
      const vr = T.prop ? 28 : T.wide ? 78 : 72;
      {
        const t = (-(q.p[0] - e.x) * e.f.dz + (q.p[2] - e.z) * e.f.dx) * Math.min(1, dt * 0.25);
        q.p[0] += e.f.dz * t;
        q.p[2] -= e.f.dx * t;
        q.heading += angle(e.h - q.heading) * Math.min(1, dt * 0.5);
      }
      q.p[0] += e.f.dx * q.gs * dt;
      q.p[2] += e.f.dz * q.gs * dt;
      if (q.gs < vr) {
        q.p[1] = this.sim.terrain.ground(q.p[0], q.p[2]) + floor;
      } else {
        q.pitch = toward(q.pitch, 13 * DEG, dt * 0.05);
        if (q.pitch > 0.12) {
          q.onGround = false;
          q.vy = toward(q.vy ?? 0, 13, dt * 3);
          q.p[1] += q.vy * dt;
          q.gs = Math.min(q.gs, 95);
        }
        q.p[1] = Math.max(q.p[1], this.sim.terrain.ground(q.p[0], q.p[2]) + floor);
        if (q.p[1] - e.elevation > 120) {
          q.state = 'climb';
        }
      }
    } else if (k === 'climb') {
      q.f.gear = Math.max(0, 1 - (q.ct = (q.ct ?? 0) + dt) / 8);
      q.f.flap = Math.max(0, 2 - q.ct / 12);
      q.gs = toward(q.gs, 125, dt * 1.2);
      const want = q.ct > 25 ? e.h + (q.turn ??= this.away(e)) : e.h;
      const E = angle(want - q.heading);
      q.bank = toward(q.bank, clamp(E * 1.2, -0.4, 0.4), dt * 0.08);
      q.heading += ((Math.tan(q.bank) * 9.8) / Math.max(q.gs, 50)) * dt;
      q.vy = toward(q.vy, 11, dt);
      q.pitch = toward(q.pitch, 9 * DEG, dt * 0.02);
      q.p[0] += Math.sin(q.heading) * q.gs * dt;
      q.p[2] -= Math.cos(q.heading) * q.gs * dt;
      q.p[1] += q.vy * dt;
      if (hyp(q.p[0] - e.x, q.p[2] - e.z) > 15000) {
        this.sky.leave(q);
        return;
      }
      if (!q.gave && q.p[1] - e.elevation > 450) {
        q.gave = true;
        if (!q.around)
          this.sim.atc.chatter?.(`${q.callsign}, contact ${unitOf(d.icao).app} Approach, ${this.sim.atc.f(2)}, good day.`, 'twr');
      }
    } else if (k === 'final') {
      q.power = 0.45;
      q.f.gear = clamp((8800 - q.dist) / 900, 0, 1);
      q.f.flap = Math.min(T.flapName.length - 1, q.dist > 10500 ? 1 : q.dist > 7800 ? 2 : 99);
      if (!q.landing && q.dist < 6500) {
        q.landing = true;
        this.sim.atc.chatter?.(`${q.callsign}, ${this.sim.atc.wind}, runway ${e.name}, cleared to land.`);
      }
      if (
        !q.around &&
        q.dist < 900 &&
        q.dist > 300 &&
        (this.busy(e, q) || (!q.asked && (q.asked = true) && q.expect && this.opposed(q.expect, q, q.dist / 70 + 20)))
      ) {
        q.around = true;
        q.state = 'climb';
        q.vy = 0;
        q.ct = 0;
        this.taken.delete(q.goal);
        this.sim.atc.chatter?.(`${q.callsign}, go around.`);
        return;
      }
      q.gs = toward(q.gs, q.dist > 9500 ? 88 : T.wide ? 72 : 68, dt * 0.3);
      q.side = toward(q.side ?? 0, 0, dt * 2.5);
      q.high = toward(q.high ?? 0, 0, dt * 2.5);
      q.dist -= q.gs * dt;
      const along = -q.dist,
        x = at(e.f, along, q.side),
        h = q.high + Math.max(0, e.aim - along) * Math.tan(3 * DEG);
      q.heading = e.h;
      q.bank = toward(q.bank, 0, dt * 0.08);
      q.pitch = 3 * DEG;
      q.p = [x[0], e.elevation + floor + h, x[1]];
      const g = this.sim.terrain.ground(...(x as [any, any])) + floor;
      if (h < 12) {
        const fl = clamp((e.aim - along) / 230, -0.4, 1);
        q.p[1] = g + Math.max(0, 12 * Math.max(0, fl) ** 1.8);
        q.pitch = (3 + 3 * (1 - Math.max(0, fl))) * DEG;
        if (fl <= 0) {
          q.state = 'rollout';
          q.onGround = true;
          this.sim.fx?.touch(q);
        }
      }
    } else if (k === 'rollout') {
      q.pitch = toward(q.pitch, 0, dt * 0.05);
      q.f.spoil = q.gs > 20 ? 1 : toward(q.f.spoil, 0, dt);
      q.power = 0.35;
      q.gs = toward(q.gs, 16, dt * 2.1);
      q.dist -= q.gs * dt;
      const x = at(e.f, -q.dist);
      q.p = [x[0], this.sim.terrain.ground(...(x as [any, any])) + floor, x[1]];
      if (q.gs < 42 && q.pitch < 0.01 && (q.look = (q.look ?? 0) - dt) <= 0) {
        q.look = 0;
        q.find ??= this.leaveRunway(q, e);
        const t = performance.now();
        let n = null;
        while (q.find && performance.now() - t < 4) {
          const g = q.find.next();
          if (g.done) {
            q.find = null;
            n = g.value;
            if (!n) q.look = 0.8;
          }
        }
        if (n) {
          q.drive = n;
          q.s = Math.max(0, -q.dist - n.start);
          q.state = 'in';
          q.look = 0;
          q.free = null;
          q.pitch = 0;
        }
      }
      if (-q.dist > e.len - 60) {
        q.state = 'gone';
      }
    } else if (k === 'in') {
      q.f.flap = toward(q.f.flap, 0, dt * 0.2);
      q.f.spoil = q.gs > 18 ? 1 : toward(q.f.spoil, 0, dt);
      q.power = 0.22;
      if (!q.off) {
        if (!d.onRunway(q.p[0], q.p[2], 12)) {
          q.off = true;
          q.lights.landing = q.lights.strobe = false;
          q.lights.taxi = true;
          this.sim.atc.chatter?.(`${q.callsign}, taxi to stand ${q.goal.ref}.`);
        }
      }
      this.go(q, dt, this.before(q));
      if (q.s >= q.drive.length - 0.03 && q.state === 'in') {
        q.state = 'parked';
        q.parked = true;
        q.gs = 0;
        q.power = 0;
        q.at = q.goal;
        q.f.steerAngle = 0;
        q.drive = null;
        q.fut = null;
        q.timer = 0;
        q.stand(q.goal, this.sim.terrain);
        Object.assign(q.lights, { beacon: false, taxi: false, strobe: false, landing: false });
      }
    }
    if (q.state === 'gone') {
      q.dispose();
      this.list.splice(this.list.indexOf(q), 1);
      for (const [s, o] of this.taken) if (o === q) this.taken.delete(s);
    }
  }
  /** Which way to turn after take-off: to the side with the lower ground. */
  away(e: RunwayEnd) {
    const top = (k: number) => {
      const h = e.h + k,
        m = (r: number): [number, number] => [e.x + e.f.dx * 4000 + Math.sin(h) * r, e.z + e.f.dz * 4000 - Math.cos(h) * r];
      return highest(this.sim.terrain, m(1000), m(26000), 3000);
    };
    return [-0.7, 0.7, 0.9, -0.9].map((k) => [k, Math.max(300, top(k))]).sort((a, b) => a[1] - b[1])[0][0];
  }
  /** Where a landing aircraft can turn off at its speed, and its whole way to a free stand. */
  *leaveRunway(q: Plane, end: RunwayEnd, wait = 0): Generator<any, Drive> {
    const d = this.d,
      me = -q.dist,
      need = me + q.type.noseZ + Math.max(35, (q.gs * q.gs - 60) / 3.2 + 25),
      can = [];
    d.nodes.forEach((n, i) => {
      const x = n.p[0] - end.x,
        z = n.p[1] - end.z,
        s = x * end.f.dx + z * end.f.dz,
        t = Math.abs(-x * end.f.dz + z * end.f.dx);
      if (t > end.w * 0.55 || s < need || s > end.len + 10 || !n.e.some((k) => k.kind === 'taxi')) return;
      const held = this.list.some((o) => (o.state === 'hold' || o.state === 'taxi') && hyp(o.p[0] - n.p[0], o.p[2] - n.p[1]) < 160);
      can.push({ s, i, cost: s + (held ? 900 : 0) });
    });
    can.sort((a, b) => a.cost - b.cost);
    if (!can.length) return null;
    const others = wait
      ? []
      : d.stands
          .filter((k: Stand) => this.open_(k) && !!k.jet === !!q.goal.jet && k.room >= Math.min(q.goal.room, q.type.span / 2))
          .sort((a: Stand, b: Stand) => hyp(a.p[0] - q.goal.p[0], a.p[1] - q.goal.p[1]) - hyp(b.p[0] - q.goal.p[0], b.p[1] - q.goal.p[1]))
          .slice(0, this.sim.goalStand ? 0 : 2);
    let spare: any = null;
    for (const s of [q.goal, ...others]) {
      let ways: any[] =
        s === q.goal && !wait && q.expect && q.expect.exit > need ? [{ cost: -1e4, way: q.expect.way, s: q.expect.exit }] : [];
      for (const c of can.slice(0, 16)) {
        if (ways.length > 2 && c.cost >= ways[2].cost) break;
        const w = wayIn(d, c.i, [end.f.dx, end.f.dz], s);
        yield;
        if (w) ways.push({ cost: c.cost + w.cost, way: w.way, s: c.s });
        ways.sort((a, b) => a.cost - b.cost);
      }
      for (const w of ways.slice(0, 3)) {
        if (w.cost > ways[ways[0].cost < 0 ? 1 : 0]?.cost + 2500) break;
        yield;
        const from = -q.dist,
          D = Drive.taxi(q.type, q.pose, [at(end.f, Math.max(from + q.type.noseZ + 5, w.s - 45)), ...w.way], s),
          odd = D.worst > 80 * DEG || Math.abs(D.off) > 0.9 || Math.abs(D.bent) > 0.05;
        D.brake(0.5, w.s - from - q.type.noseZ - 50);
        D.way = w.way;
        D.exit = w.s;
        const clear = this.passes(D, q) && !this.inWayOf(D, q),
          free = !odd && clear && !this.opposed(D, q, wait),
          rank = (odd ? 2 : 0) + (clear ? 0 : 1);
        const use = () => {
          if (s !== q.goal) {
            this.taken.delete(q.goal);
            q.goal = s;
            this.taken.set(s, q);
            this.sim.airport?.fit?.(s, q.type);
          }
          return D;
        };
        D.start = from;
        if (free) return use();
        if (!spare || rank < spare.rank) spare = { use, rank };
      }
    }
    return wait ? null : (spare?.use() ?? null);
  }
  /** The same for the person's own aircraft: the way only. */
  turnOff(end, x: Vec, stand) {
    const d = this.d;
    let best = null;
    const can = [];
    d.nodes.forEach((n, i) => {
      const s = (n.p[0] - end.x) * end.f.dx + (n.p[1] - end.z) * end.f.dz,
        t = Math.abs(-(n.p[0] - end.x) * end.f.dz + (n.p[1] - end.z) * end.f.dx),
        me = (x[0] - end.x) * end.f.dx + (x[1] - end.z) * end.f.dz;
      if (t > end.w * 0.55 || s < me + 45 || s > end.len + 10 || !n.e.some((k) => k.kind === 'taxi')) return;
      const wait = this.list.some((o) => (o.state === 'hold' || o.state === 'taxi') && hyp(o.p[0] - n.p[0], o.p[2] - n.p[1]) < 160),
        cost = s + (wait ? 900 : 0);
      can.push({ s, i, cost });
    });
    can.sort((a, b) => a.cost - b.cost);
    for (const q of can) {
      if (best && q.cost >= best.cost) break;
      const path = d.route(q.i, stand.node, [end.f.dx, end.f.dz]);
      if (path && (!best || q.cost + (path.cost ?? 0) < best.cost)) best = { ...q, cost: q.cost + (path.cost ?? 0), path };
    }
    if (!best) return null;
    const path = best.path;
    const b = 1.0;
    best.path = path;
    best.track = new Track(
      leadIn(
        path.map((i: number) => d.nodes[i].p),
        stand,
        18 + b,
      ),
    );
    return best;
  }
  /** Ships on the coastal lanes. */
  sail(eye: THREE.Vector3, dt: number) {
    const T = this.sim.terrain;
    if (!this.fleet) {
      this.fleet = [0, 1, 2, 3].map((i) => ({ prop: new Prop(T, 'ship', false), i, p: null }));
    }
    this.fleet.forEach((s) => {
      if (!s.p || hyp(s.p[0] - eye.x, s.p[1] - eye.z) > 26000) {
        s.prop.show(false);
        s.p = null;
        if (Math.random() > 0.05) return;
        const a = Math.random() * 6.28,
          r = (this.sailed ? 14000 : 3000) + Math.random() * 9000,
          x = eye.x + Math.cos(a) * r,
          z = eye.z + Math.sin(a) * r;
        if (!T.wet(x, z) || T.ground(x, z) > 1) return;
        for (let k = 0; k < 8; k++) if (!T.wet(x + Math.cos(k * 0.785) * 1500, z + Math.sin(k * 0.785) * 1500)) return;
        s.p = [x, z];
        s.h = Math.random() * 6.28;
        s.v = 5 + Math.random() * 5;
      }
      s.p[0] += Math.sin(s.h) * s.v * dt;
      s.p[1] -= Math.cos(s.h) * s.v * dt;
      const ax = s.p[0] + Math.sin(s.h) * 900,
        az = s.p[1] - Math.cos(s.h) * 900;
      if (!T.wet(ax, az)) s.h += dt * 0.05;
      s.prop.show(true);
      s.prop.put(eye, s.p[0], 0.5, s.p[1], s.h);
    });
  }
  update(eye: THREE.Vector3, dt: number) {
    this.work();
    const sim = this.sim,
      f = sim.f;
    this.idle = f.gs < 0.3 ? this.idle + dt : 0;
    if ((this.scan -= dt) < 0) {
      this.scan = 1;
      this.oncoming();
    }
    if (this.due)
      this.due = this.due
        .filter((t: number, i: number, a: number) => {
          a[i] = t - dt;
          return true;
        })
        .map((t: number) => t - dt);
    if (this.due?.some((t: number) => t <= 0)) {
      this.due = this.due.filter((t: number) => t > 0);
      if (this.level && this.d) this.job ??= this.spawn();
    }
    if (this.d && sim.live && !f.onGround)
      for (const r of (this.d as any).runways)
        if (this.mine(r) < 24)
          for (const q of [...this.list])
            if (q.onGround && !q.parked && q.gs < 30) {
              const x = q.p[0] - r.f.x,
                z = q.p[2] - r.f.z,
                s = x * r.f.dx + z * r.f.dz;
              if (s > -40 && s < r.len + 40 && Math.abs(-x * r.f.dz + z * r.f.dx) < r.w / 2 + q.type.noseTip + 4) this.drop(q);
            } /* whoever could not clear the runway in time is taken away: the person is about to land */
    if (this.d)
      for (const q of [...this.list])
        if (!q.parked && !q.sky) {
          const o = [...q.p];
          this.move(q, dt);
          if (dt) for (let i = 0; i < 3; i++) q.v[i] = (q.p[i] - o[i]) / dt;
        }
    this.sky.update(eye, dt);
    for (const q of this.list) {
      q.draw(eye, dt, !q.parked && !(q.state === 'push' && q.phase < 2));
      if (q.tug) {
        q.tug.update(eye, dt, sim.mode !== 'menu' || !q.inWay(eye, f.p, Math.max(8, f.type.noseTip)));
        if (q.tug.state === 'gone') {
          q.tug.dispose();
          q.tug = null;
        }
      }
      if (q.parked && q.timer !== undefined && q.timer < 9 && (q.timer += dt) >= 9) this.gate(q, q.at, 1);
      if (sim.mode === 'menu' && q.inWay(eye, f.p, Math.max(8, f.type.noseTip))) q.body?.show(false);
    }
    this.sail(eye, dt);
    this.sailed = true;
    // Traffic alert: closest point in the next 40 seconds
    let worst = 0;
    for (const q of this.list) {
      q.alert = 0;
      if (q.onGround || f.onGround) continue;
      const r = [0, 1, 2].map((i) => q.p[i] - f.p[i]),
        v = [0, 1, 2].map((i) => q.v[i] - f.v[i]),
        vv = v[0] ** 2 + v[2] ** 2 || 1,
        t = clamp(-(r[0] * v[0] + r[2] * v[2]) / vv, 0, 45),
        miss = hyp(r[0] + v[0] * t, r[2] + v[2] * t),
        dh = Math.abs(r[1] + v[1] * t);
      if (miss < 900 && dh < 260 && hyp(...r) < 12000) q.alert = t < 25 && miss < 600 ? 2 : 1;
      if (q.alert > worst) {
        worst = q.alert;
        this.threat = r[1] + v[1] * t > 0 ? 'DESCEND' : 'CLIMB';
      }
    }
    this.alert = worst;
  }
  /** A replay: everyone where they were at that moment. Their own affairs stand still meanwhile. */
  rerun(eye: THREE.Vector3, dt: number, t: number) {
    const put = (q: Plane, s: Seen, parked: boolean) => {
        q.p = s.slice(0, 3);
        [q.heading, q.pitch, q.bank, q.gs, q.f.gear, q.f.flap, q.f.spoil] = s.slice(3, 10);
        q.onGround = s[10] > 0;
        q.f.steerAngle = s[11];
        q.parked = parked;
      },
      was: [Plane, Seen, boolean][] = [],
      all = this.list;
    this.list = all.filter((q: Plane) => {
      const s = this.sim.replay.seen(q, t);
      q.tug?.update(eye, 0, false);
      if (!s) {
        q.body?.show(false);
        return false;
      }
      was.push([q, seen(q), q.parked]);
      put(q, s, q.parked && s[0] === q.p[0] && s[2] === q.p[2]);
      return true;
    });
    for (const q of this.list) q.draw(eye, dt, !q.parked);
    this.sky.draw(eye);
    for (const q of was) put(...q);
    this.list = all;
    this.sail(eye, dt);
  }
}

/** The player's turnaround: tug, bridge, fuel, catering, bags, power and the marshaller. */
export class Ground {
  sim: Sim;
  units: {};
  out: { plan: Plan; end: any };
  push: { path?: Drive; s?: number; from: any[]; h0: number; h: number; gone: number; wait: number; straight: number; stop?: any };
  crew: Prop[];
  docking: DockingDisplay;
  follow: any;
  signal: string;
  clock: any;
  left: number;
  side: number;
  slew?: number;
  constructor(sim: Sim) {
    this.sim = sim;
    this.units = {};
    this.push = null;
  }
  clear() {
    this.slew = 0;
    this.out = null;
    for (const k in this.units) this.units[k].prop.dispose();
    this.units = {};
    this.push = null;
    this.crew?.forEach((p) => p.dispose());
    this.crew = null;
    this.docking?.dispose();
    this.docking = null;
    this.follow?.dispose();
    this.follow = null;
  }
  /** Where each unit stops, in the aircraft's own frame: right, ahead, heading. */
  spot(k: string) {
    const T = this.sim.f.type,
      w = T.prop ? 1.5 : 1,
      door = T.door ?? [1, 0, 1],
      side = T.prop ? 2.4 : 4.6;
    return {
      fuel: [T.prop ? 4 : T.span * 0.2 + 2, T.prop ? 0.5 : -1, 0],
      catering: [door[0] + side + 1.5, door[2] - 1, -Math.PI / 2],
      loader: [door[0] + side + 2.6, T.prop ? -2 : -T.noseZ * 0.42, -Math.PI / 2],
      gpu: [-3.4 * w, T.noseZ + (T.prop ? 2 : 1.5), 0.2],
      stairs: [-(door[0] + side + 0.6), door[2], Math.PI / 2],
      bus: [-(door[0] + 17), door[2] + 4, 0],
    }[k];
  }
  place(s) {
    const f = this.sim.f,
      sx = Math.sin(f.heading),
      cz = -Math.cos(f.heading);
    return [f.p[0] + sx * s[1] - cz * s[0], f.p[2] + cz * s[1] + sx * s[0], f.heading + s[2]];
  }
  /** The same tractor the other aircraft are pushed with. It comes in past the wing tip and reverses to the nose wheel. */
  tow() {
    const G = this,
      f = this.sim.f,
      T = f.type,
      dx = Math.sin(f.heading),
      dz = -Math.cos(f.heading),
      n = T.noseTip + 0.9,
      q = {
        type: T,
        f: {
          get steerAngle() {
            return G.slew ?? 0;
          },
        },
        get heading() {
          return G.sim.f.heading;
        },
        get p() {
          return G.sim.f.p;
        },
      };
    return new Tug(
      q as any,
      { f: { x: f.p[0] + dx * n, z: f.p[2] + dz * n, dx, dz, h: f.heading }, room: this.sim.stand?.room ?? T.span / 2 + 6 } as any,
      this.sim.terrain,
      1,
    );
  }
  call(k: string) {
    const u = this.units[k];
    if (u && k === 'tug') {
      if (!u.leaving) {
        u.leaving = true;
        return false;
      }
      u.prop.dispose();
      delete this.units[k];
    } else if (u) {
      u.leaving = !u.leaving;
      return !u.leaving;
    }
    if (k === 'tug') {
      this.units[k] = { prop: this.tow(), t: 0, k };
      return true;
    }
    this.units[k] = { prop: new Prop(this.sim.terrain, k), t: 0, k };
    return true;
  }
  has(k: string) {
    const u = this.units[k];
    return !!u && !u.leaving;
  }
  ready(k: string) {
    return this.has(k) && this.units[k].t >= 1;
  }
  startPush(side = 0) {
    const f = this.sim.f,
      sim = this.sim;
    if (!f.onGround || f.gs > 0.5) return sim.note(tr('停妥後才能後推'));
    if (this.push) return this.stopPush();
    for (const k of ['fuel', 'catering', 'loader', 'gpu', 'stairs', 'bus']) if (this.has(k)) this.units[k].leaving = true;
    sim.sys.ext = false;
    this.bridge(false);
    if (!this.has('tug')) this.call('tug');
    let h = null;
    const d = sim.airport?.d;
    if (!side && sim.stand && d) {
      const n = d.nodes[sim.stand.join ?? sim.stand.node],
        path = sim.route?.path;
      if (path?.length > 2) {
        const i = path.findIndex((k: number) => d.nodes[k].kind !== 'stand' && k !== sim.stand.node),
          a = d.nodes[path[Math.max(1, i)]].p,
          b = d.nodes[path[Math.max(1, i) + 1]]?.p;
        if (b) h = Math.atan2(b[0] - a[0], -(b[1] - a[1]));
      } else if (n) {
        const e = n.e.find((q) => q.kind === 'taxi');
        if (e) {
          const o = d.nodes[e.to].p;
          h = Math.atan2(o[0] - n.p[0], -(o[1] - n.p[1]));
        }
      }
    } else if (side) h = f.heading + (side * Math.PI) / 2;
    const gap = sim.stand?.gap ?? 20,
      path = side ? null : this.plot();
    this.push = {
      path,
      s: 0,
      from: [...f.p],
      h0: f.heading,
      h,
      gone: 0,
      wait: 0,
      straight: Math.max(18, 34 + gap - f.type.noseTip - 0.8 - (h === null ? 0 : f.type.wheelBase * 0.75)),
    };
    sim.say('ground', 'Ground crew connected, release parking brake.', tr('地勤已連接，請放開停機煞車。'));
  }
  /** The way back from the stand on to the taxiway, the same as for the other aircraft: clear of the neighbours and facing the runway in use. */
  plot(): Drive {
    this.out = null;
    const sim = this.sim,
      f = sim.f,
      s = sim.stand,
      d = sim.airport?.d,
      T = f.type,
      end = sim.dep;
    if (!s || !d || !end || sim.rollsOut) return null;
    const [x, z] = at(s.f, -(T.noseTip + 0.9));
    if (hyp(f.p[0] - x, f.p[2] - z) > 4 || Math.abs(angle(f.heading - s.f.h)) > 0.08) return null;
    const all = this.ways(),
      Q = sim.traffic,
      free = all.find((p) => Q.passes(p.push, f as any));
    if (free) {
      this.out = { plan: free, end };
      return free.push;
    }
    // someone stands in every one of them: as far as there is room for
    let best: Drive = null,
      plan: Plan = null,
      far = 0;
    for (const p of all) {
      const push = p.push;
      let n = 0;
      while (n < push.length && Q.passes(push, f as any, n, Math.min(push.length, n + 3))) n += 3;
      if (n > far) {
        far = n;
        best = push;
        plan = p;
      }
    }
    if (!best || far < 30) return null;
    best.length = Math.min(best.length, far - 4);
    this.out = { plan, end };
    return best;
  }
  /** All ways back from the stand, the best first. */
  ways(): Plan[] {
    const sim = this.sim,
      s = sim.stand,
      d = sim.airport?.d;
    if (!s || !d || !sim.dep || sim.rollsOut) return [];
    const g = pushes(d, s, sim.f.type, sim.dep);
    let k = g.next();
    while (!k.done) k = g.next();
    return k.value as Plan[];
  }
  stopPush() {
    const f = this.sim.f;
    if (!this.push) return;
    this.push = null;
    f.push = null;
    f.v = [0, 0, 0];
    f.controls.park = true;
    if ((this.units as any).tug) (this.units as any).tug.leaving = true;
    this.sim.say('ground', 'Pushback complete, set parking brake. Tug disconnected.', tr('後推完成，請設停機煞車，拖車已脫離。'));
    this.sim.onPushed?.();
  }
  bridge(on: boolean, now = false) {
    const s = this.sim.stand,
      b = this.sim.airport?.bridges.find((q) => q.s === s);
    if (b) {
      b.want = on ? 1 : 0;
      if (now) {
        b.dock = b.want;
        b.pose();
      }
    }
    return !!b;
  }
  get docked() {
    const b = this.sim.airport?.bridges.find((q) => q.s === this.sim.stand);
    return b ? b.dock : 0;
  }
  update(eye: THREE.Vector3, dt: number) {
    const sim = this.sim,
      f = sim.f,
      T = sim.terrain;
    for (const k in this.units) {
      const u = this.units[k];
      if (k === 'tug') {
        const g: Tug = u.prop;
        if (g.state === 'ready') g.hook();
        if (u.leaving && g.state !== 'home' && g.state !== 'gone') g.release();
        u.t = g.state === 'hooked' ? 1 : 0;
        g.update(eye, dt, true);
        if (g.state === 'gone') {
          g.dispose();
          delete this.units[k];
        }
        continue;
      }
      u.t = clamp(u.t + (u.leaving ? -dt : dt) / 14, 0, 1);
      if (u.leaving && u.t <= 0) {
        u.prop.dispose();
        delete this.units[k];
        continue;
      }
      const s = this.spot(k),
        a = u.t * u.t * (3 - 2 * u.t);
      if (a >= 1 || !u.last) {
        u.last = this.place(s);
      }
      const away = 1 - a,
        [x, z, h] = f.gs > 1.5 ? u.last : this.place(s),
        bx = Math.sin(h),
        bz = -Math.cos(h);
      const X = x - bx * away * 55,
        Z = z - bz * away * 55;
      u.prop.put(eye, X, T.ground(X, Z), Z, h);
    }
    if (f.gs > 2 && !this.push) for (const k in this.units) if (k !== 'tug') this.units[k].leaving = true;
    {
      const m = f.push,
        v = Math.abs(m?.v ?? 0);
      this.slew = toward(this.slew ?? 0, m && v > 0.1 ? clamp(-Math.atan(((m.rate ?? 0) * f.type.wheelBase) / v), -1, 1) : 0, dt * 0.25);
    }
    const p = this.push;
    if (p) {
      const c = f.controls;
      if (this.ready('tug') && !c.park) {
        const done = hyp(f.p[0] - p.from[0], f.p[2] - p.from[2]);
        p.gone += Math.abs(f.push?.v ?? 0) * dt;
        const D = p.path;
        if (D) {
          // backwards along the planned line: the main wheels follow it and the nose swings
          const m = mainZ(f.type),
            x = f.p[0] + Math.sin(f.heading) * m,
            z = f.p[2] - Math.cos(f.heading) * m,
            v = f.push?.v ?? 0;
          for (let i = 0; i < 4; i++) {
            const q = D.at(p.s);
            p.s = clamp(p.s - ((x - q.x) * Math.sin(q.h) - (z - q.z) * Math.cos(q.h)), 0, D.length);
          }
          const q = D.at(p.s),
            a = D.at(Math.min(D.length, p.s + 1)),
            b = D.at(Math.max(0, p.s - 1)),
            off = (x - q.x) * Math.cos(q.h) + (z - q.z) * Math.sin(q.h),
            bend = angle(a.h - b.h) / Math.max(0.5, Math.min(D.length, p.s + 1) - Math.max(0, p.s - 1)),
            left = D.length - p.s;
          if (left < 0.4) {
            f.push = { ...(f.push ?? {}), speed: 0, rate: 0 } as any;
            p.stop = (p.stop ?? 0) + dt;
            if (p.stop > 3) this.stopPush();
          } else
            f.push = {
              v,
              speed: -Math.min(1.7, 0.25 + Math.sqrt(0.5 * left)),
              rate: Math.abs(v) * (bend + 0.35 * (clamp(off * 0.12, -0.3, 0.3) - angle(f.heading - q.h))),
            };
        } else {
          const e = p.h === null ? 0 : angle(p.h - f.heading),
            turning = p.h !== null && p.gone > p.straight;
          if (p.gone > p.straight + (p.h === null ? 12 : 90) || (turning && Math.abs(e) < 0.03)) {
            f.push = { ...(f.push ?? {}), speed: 0, rate: 0 } as any;
            p.stop = (p.stop ?? 0) + dt;
            if (p.stop > 3) this.stopPush();
          } else {
            const v = f.push?.v ?? 0;
            f.push = { v, speed: -1.7, rate: turning ? (clamp(e * 2, -1, 1) * Math.abs(v)) / (f.type.wheelBase * 1.15) : 0 };
          }
        }
        void done;
      } else if (f.push) f.push = { ...f.push, speed: 0, rate: 0 };
    }
    this.marshal(eye, dt);
  }
  /** Marshaller with two wands in front of the stand the player is heading for. */
  marshal(eye: THREE.Vector3, dt: number) {
    const sim = this.sim,
      f = sim.f,
      s = sim.goalStand,
      d = s ? hyp(s.p[0] - f.p[0], s.p[1] - f.p[2]) : 1e9,
      on = !!s && f.onGround && d < 260 && !this.push;
    if (!on) {
      this.crew?.forEach((c) => c.show(false));
      this.docking?.hide();
      this.signal = '';
      return;
    }
    if (!this.crew) this.crew = [new Prop(sim.terrain, 'person'), new Prop(sim.terrain, 'arm'), new Prop(sim.terrain, 'arm')];
    const [x, z] = at(s.f, 9, 0),
      y = sim.terrain.ground(x, z),
      left = (s.p[0] - f.p[0]) * s.f.dx + (s.p[1] - f.p[2]) * s.f.dz - f.type.noseTip - 0.9,
      side = -(f.p[0] - s.p[0]) * s.f.dz + (f.p[2] - s.p[1]) * s.f.dx,
      t = (this.clock = (this.clock ?? 0) + dt);
    this.left = left;
    this.side = side;
    if (!f.type.small && !f.type.mil && !f.type.heli)
      (this.docking ??= new DockingDisplay(sim.terrain)).show(eye, sim.terrain, s, {
        type: f.type.id,
        left,
        side,
        speed: f.gs,
        parked: left < 0.9 && f.gs < 1 && !!f.controls.park,
      });
    const stop = left < 0.6,
      slow = left < 12,
      go = stop ? 'stop' : side > 2.2 ? 'left' : side < -2.2 ? 'right' : slow ? 'slow' : 'ahead';
    this.signal = go;
    const h = s.f.h + Math.PI,
      wave = Math.sin(t * 4) * 0.5 + 0.5,
      arms = {
        stop: [2.75, -2.75, 0],
        ahead: [1.2 + wave * 1.3, -1.2 - wave * 1.3, 0],
        slow: [1.2 + wave * 0.5, -1.2 - wave * 0.5, 0],
        left: [1.57, -1.0 - wave * 1.6, 0],
        right: [1.0 + wave * 1.6, -1.57, 0],
      }[go];
    this.crew.forEach((c) => c.show(true));
    this.crew[0].put(eye, x, y, z, h);
    const M = (a: number, k: number) =>
      new THREE.Matrix4()
        .makeTranslation(0.24 * k, 1.42, 0)
        .multiply(new THREE.Matrix4().makeRotationZ(Math.PI - a + (k > 0 ? Math.PI : Math.PI)));
    this.crew[1].put(eye, x, y, z, h, M(arms[0] + Math.PI, 1));
    this.crew[2].put(eye, x, y, z, h, M(arms[1] + Math.PI, -1));
  }
}
