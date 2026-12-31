// New Year's Eve at Taipei 101. Every star knows its launch place, speed and moment, so the picture at any second follows from the clock alone.
import { THREE, V, material, ADD, OVER, random, clamp } from '../core/core';
import * as S from '../render/shaders';
import type { Terrain } from './terrain';
import { tower101, FIRST, RISE, TIERS, HIGH } from './taipei101';
import { Prop } from './traffic';
import { SCORE } from './score101';

export type RGB = [number, number, number];
/** drag 1/s, fall m/s2, trail seconds, style 0 comet, 1 glitter, 2 strobe, 3 willow */
export type Star = { size?: number; life?: number; drag?: number; fall?: number; trail?: number; style?: number };
/** The launch frames stand on the setback over every tier; 8 is the terrace over the tiers, 9 the foot of the spire. */
export const frameY = (tier: number) => (tier < TIERS ? FIRST + (tier + 1) * RISE + 1 : tier === 8 ? 397 : 444);
const frameR = (tier: number) => (tier < TIERS ? HIGH + 1.5 : tier === 8 ? 17 : 8);

/** Collects the stars, the smoke and the light of the whole show. */
export class Stage {
  stars: number[][] = [];
  smoke: number[][] = [];
  flash: { t: number; tier: number; c: RGB; k: number; fade: number }[] = [];
  rnd = random(101);
  jig = (a: number) => (this.rnd() * 2 - 1) * a;
  add(t: number, p: number[], v: number[], c: RGB, o: Star) {
    this.stars.push([...p, t, ...v, o.life ?? 1.8, ...c, (o.size ?? 0.55) * 1.15, o.drag ?? 0.9, o.fall ?? 5, o.trail ?? 0.55, (o.style ?? 0) + this.rnd() * 0.98]);
  }
  /** A comet from the rim of a tier. az: degrees round the tower, el: degrees above the horizon, v: m/s. */
  comet(t: number, tier: number, az: number, el: number, v: number, c: RGB, o: Star = {}) {
    v *= 2.0;
    const a = (az * Math.PI) / 180,
      e = (el * Math.PI) / 180,
      sx = Math.sin(a),
      sz = Math.cos(a),
      r = frameR(tier) / Math.max(Math.abs(sx), Math.abs(sz)) / (Math.abs(Math.abs(sx) - Math.abs(sz)) < 0.18 ? 1.09 : 1);
    this.add(t, [sx * r, frameY(tier), sz * r], [sx * Math.cos(e) * v, Math.sin(e) * v, sz * Math.cos(e) * v], c, o);
  }
  light(t: number, tier: number, c: RGB, k: number, fade = 0.5) {
    this.flash.push({ t, tier, c, k, fade });
  }
  puff(t: number, tier: number, az: number, out: number, size: number, life = 11, thick = 0.1) {
    const a = (az * Math.PI) / 180;
    this.smoke.push([Math.sin(a) * out, frameY(tier) + this.jig(12), Math.cos(a) * out, t, size, 2.6 + this.rnd() * 2.2, life, thick * (0.7 + 0.6 * this.rnd()), this.rnd(), 0, 0, 0]);
  }
  /** A ring of comets round a tier. */
  crown(t: number, tier: number, n: number, el: number, v: number, c: RGB, o: Star = {}, turn = 0, k = 1) {
    for (let i = 0; i < n; i++)
      this.comet(t + this.rnd() * 0.05, tier, turn + (i * 360) / n + this.jig(1.2), el + this.jig(2.5), v * (1 + this.jig(0.06)), c, { ...o, life: (o.life ?? 1.8) * (1 + this.jig(0.12)) });
    this.light(t, tier, c, k, 0.45);
    for (let i = 0; i < 3; i++) this.puff(t + 0.35, tier, turn + i * 120 + this.jig(40), 40 + this.rnd() * 26, 20);
  }
  /** Fans spread in the plane of each face, from its middle or from the corners. */
  fans(t: number, tier: number, at: number[], n: number, spread: number, v: number, c: RGB, o: Star = {}, k = 1) {
    for (const az of at)
      for (let i = 0; i < n; i++) {
        const u = n > 1 ? i / (n - 1) - 0.5 : 0;
        this.comet(t + Math.abs(u) * 0.08, tier, az + u * spread * 0.55 + this.jig(1), 58 - Math.abs(u) * 62 + this.jig(2), v * (1 + this.jig(0.05)), c, o);
      }
    this.light(t, tier, c, k, 0.45);
    this.puff(t + 0.3, tier, at[0] + this.jig(30), 48, 20);
  }
  /** A shell: a rising spark, then a ball of stars. */
  shell(t: number, tier: number, az: number, el: number, v: number, n: number, burst: number, c: RGB, o: Star = {}, c2?: RGB) {
    const a = (az * Math.PI) / 180,
      e = (el * Math.PI) / 180,
      up = 0.85,
      k = 0.9,
      r = frameR(tier),
      f = (1 - Math.exp(-k * up)) / k,
      p = [
        Math.sin(a) * (r + Math.cos(e) * v * 2.0 * f),
        frameY(tier) + Math.sin(e) * v * 2.0 * f - (5 * (up - f)) / k,
        Math.cos(a) * (r + Math.cos(e) * v * 2.0 * f),
      ];
    this.comet(t, tier, az, el, v, [1, 0.72, 0.4], { life: up, size: 0.3, trail: 0.3, style: 1 });
    for (let i = 0; i < n; i++) {
      const z = 1 - (2 * (i + 0.5)) / n,
        w = i * 2.39996 + this.jig(0.08),
        q = Math.sqrt(1 - z * z),
        s = burst * 1.7 * (1 + this.jig(0.07)),
        core = c2 && i % 3 === 0;
      this.add(t + up, p, [Math.cos(w) * q * s * (core ? 0.55 : 1), z * s * (core ? 0.55 : 1) + 1.5, Math.sin(w) * q * s * (core ? 0.55 : 1)], core ? c2 : c, {
        drag: 1.5,
        fall: 4,
        life: 1.7 * (1 + this.jig(0.15)),
        trail: 0.5,
        size: 0.5,
        ...o,
      });
    }
    this.light(t + up, tier, c, 0.8, 0.55);
    this.smoke.push([p[0], p[1], p[2], t + up, burst * 0.7, 2.4, 10, 0.08, this.rnd(), 0, 0, 0]);
  }
  /** Sparks that pour from the rim. */
  fall(t: number, dur: number, tier: number, c: RGB, per = 60, o: Star = {}) {
    for (let i = 0; i < dur * per; i++)
      this.comet(t + (i / per) * 1, tier, this.rnd() * 360, 8 + this.jig(14), 9 + this.rnd() * 5, c, { life: 2.3, drag: 0.8, fall: 9, trail: 0.7, size: 0.34, style: 1, ...o });
    for (let q = 0; q < dur; q += 0.25) this.light(t + q, tier, c, 0.22, 0.35);
    for (let q = 0; q < dur; q += 0.8) this.puff(t + q + 0.4, tier, this.rnd() * 360, 32, 12);
  }
}

const TAIL = 9;
/** One star: a strip from the head back along its path, and a round glow on the head. */
function strand() {
  const p: number[] = [],
    x: number[] = [];
  for (let i = 0; i <= TAIL; i++) p.push((i / TAIL) ** 1.25, -1, 0, (i / TAIL) ** 1.25, 1, 0);
  for (let i = 0; i < TAIL; i++) x.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const n = p.length / 3;
  p.push(-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1);
  x.push(n, n + 1, n + 2, n, n + 2, n + 3);
  return { p, x };
}
export class Fireworks {
  tower: Prop;
  /** Seconds since midnight; null when there is no show. */
  clock: number | null = null;
  wind = V(-3.2, 0.5, 2.4);
  heading = 0.4;
  private made = false;
  private sheets: { mesh: THREE.Mesh; from: number; to: number }[] = [];
  private stage: Stage;
  private u: any;
  tone = V();
  constructor(
    private t: Terrain,
    private x: number,
    private z: number,
  ) {
    this.tower = new Prop(t, tower101());
    this.tower.mesh.material.defines = { TOWER: '' };
    this.tower.mesh.material.needsUpdate = true;
  }
  private build() {
    this.made = true;
    const T = this.t,
      G = (this.stage = new Stage());
    SCORE(G);
    this.u = { ...T.u, uOrigin: this.tower.u.uOrigin, uShow: { value: 0 }, uShowWind: { value: this.wind } };
    const s = Math.sin(this.heading),
      c = Math.cos(this.heading),
      turn = (a: number[], i: number) => {
        const x = a[i],
          z = a[i + 2];
        a[i] = c * x - s * z;
        a[i + 2] = s * x + c * z;
      };
    for (const a of G.stars) {
      turn(a, 0);
      turn(a, 4);
    }
    for (const a of G.smoke) turn(a, 0);
    const sheet = (list: number[][], base: { p: number[]; x: number[] }, names: string[], mat: THREE.Material, order: number, life: (a: number[]) => number) => {
      list.sort((a, b) => a[3] - b[3]);
      for (let i = 0; i < list.length; ) {
        let j = i;
        const from = list[i][3];
        while (j < list.length && list[j][3] < from + 0.6) j++;
        const part = list.slice(i, j),
          g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(base.p), 3));
        g.setIndex(base.x);
        names.forEach((n, k) =>
          g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(part.flatMap((a) => a.slice(k * 4, k * 4 + 4))), 4)),
        );
        g.instanceCount = part.length;
        const mesh = new THREE.Mesh(g, mat);
        mesh.frustumCulled = false;
        mesh.renderOrder = order;
        mesh.visible = false;
        mesh.userData.free = true;
        T.scene.add(mesh);
        this.sheets.push({ mesh, from, to: Math.max(...part.map((a) => a[3] + life(a))) });
        i = j;
      }
    };
    sheet(G.stars, strand(), ['iFrom', 'iGo', 'iTone', 'iWay'], material(S.starVertex, S.starFragment, this.u, { ...ADD, side: THREE.DoubleSide }), 9.6e5, (a) => a[7] + a[14]);
    sheet(
      G.smoke,
      { p: [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], x: [0, 1, 2, 0, 2, 3] },
      ['iFrom', 'iGrow', 'iMore'],
      material(S.smokeVertex, S.smokeFragment, this.u, OVER),
      9.5e5,
      (a) => a[6],
    );
    G.flash.sort((a, b) => a.t - b.t);
  }
  /** Colours of the tower's own lamps: tiers 0 (belt) to 10 (spire). */
  lamps(T: number | null): RGB[] {
    const day = new Date().getDay(),
      week: RGB[] = [
        [0.55, 0.12, 0.8],
        [0.9, 0.1, 0.08],
        [0.95, 0.4, 0.06],
        [0.9, 0.72, 0.12],
        [0.12, 0.75, 0.35],
        [0.1, 0.35, 0.95],
        [0.22, 0.18, 0.85],
      ];
    return Array.from({ length: 11 }, (_, i) => (T === null ? (week[day].map((v) => v * 0.5) as RGB) : SCORE.lamps(T, i)));
  }
  update(eye: THREE.Vector3) {
    const T = this.t,
      u = T.u,
      show = this.clock,
      foot = T.ground(this.x, this.z);
    const near = Math.hypot(this.x - eye.x, this.z - eye.z) < 45000;
    this.tower.show(near);
    this.tower.put(eye, this.x, foot, this.z, this.heading);
    const lamps = this.lamps(show),
      dark = u.uNight.value;
    u.uTier.value.forEach((v: THREE.Vector3, i: number) => v.set(...lamps[i]).multiplyScalar(dark));
    const pop = Array.from({ length: 11 }, () => [0, 0, 0]);
    u.uSpark.value.forEach((v: THREE.Vector4) => (v.w = 0));
    this.tone.set(0, 0, 0);
    if (show !== null) {
      if (!this.made) this.build();
      this.u.uShow.value = show;
      for (const q of this.sheets) q.mesh.visible = near && show >= q.from && show < q.to;
      for (const f of this.stage.flash) {
        const a = show - f.t;
        if (a < 0 || a > f.fade * 7) continue;
        const k = f.k * Math.exp(-a / f.fade) * clamp(a / 0.04, 0.3, 1),
          tier = Math.min(f.tier + 1, 10);
        for (let i = 0; i < 3; i++) {
          pop[tier][i] += f.c[i] * k;
          if (tier < 10) pop[tier + 1][i] += f.c[i] * k * 0.55;
          if (tier > 0) pop[tier - 1][i] += f.c[i] * k * 0.2;
        }
      }
      const at = [
        [0, 1, 2],
        [3, 4],
        [5, 6, 7],
        [8, 9, 10],
      ];
      at.forEach((list, j) => {
        const c = V();
        for (const i of list) c.add(V(...pop[i]));
        c.multiplyScalar(0.42);
        c.multiplyScalar(1 / (1 + 0.3 * Math.max(c.x, c.y, c.z))); // the eye closes a little for the big salvos
        this.tone.add(c);
        u.uSparkTone.value[j].copy(c);
        const o = this.tower.u.uOrigin.value;
        u.uSpark.value[j].set(o.x, o.y + [150, 235, 330, 430][j], o.z, 1);
      });
    }
    // the year on the wall once the last salvo is over: tiers 7 to 4 read 2 0 2 7
    const year = show === null ? 0 : clamp((show - 43.6) / 1.6, 0, 1);
    u.uGlyphOn.value = year * dark;
    u.uGlyph.value.splice(0, 11, -1, -1, -1, -1, ...(year > 0 ? [7, 2, 0, 2] : [-1, -1, -1, -1]), -1, -1, -1);
    u.uBloom.value = show !== null ? dark : 0;
    u.uPop.value.forEach((v: THREE.Vector3, i: number) => v.set(...(pop[i].map((q) => q / (1 + q * 0.3)) as RGB)));
  }
}
