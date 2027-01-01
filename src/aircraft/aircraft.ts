// The aircraft as seen from outside: hull, moving surfaces, landing gear, fans and lamps.
import { THREE, V, DEG, clamp, mix, material, texture, lean, once, LITE, white, ADD, Shape, KIND } from '../core/core';
import * as S from '../render/shaders';
import { LIVERIES } from '../flight/types';
import { hull, surfaces, leg, fan, spat, paddle, spinner, sideLeg } from './airframe';
import { FRAMES } from './airframe-data';
import { viper } from './fighter';
import { king, mirage } from './jets';
import { hawk } from './hawk';
import { r44 } from './r44';
import { ah64 } from './ah64';
import { ch47 } from './ch47';
import type { Terrain } from '../world/terrain';
import type { AircraftType, Vec } from '../core/domain';
import type { Flight } from '../flight/physics';
/** Aircraft that are not built like a transport bring their own shapes and moving parts. */
const OWN = { F16: viper, FCK1: king, M2000: mirage, UH60: hawk, R44: r44, AH64: ah64, CH47: ch47 },
  TONES = {
    FCK1: [
      [0.3, 0.345, 0.4],
      [0.475, 0.515, 0.55],
    ],
    M2000: [
      [0.48, 0.515, 0.54],
      [0.655, 0.68, 0.69],
    ],
    F16: [
      [0.355, 0.375, 0.395],
      [0.525, 0.55, 0.575],
    ],
    UH60: [
      [0.74, 0.1, 0.09],
      [0.9, 0.91, 0.91],
    ],
    R44: [
      [0.045, 0.13, 0.34],
      [0.93, 0.92, 0.88],
    ],
    AH64: [
      [0.365, 0.372, 0.318],
      [0.315, 0.322, 0.282],
    ],
    CH47: [
      [0.325, 0.345, 0.3],
      [0.28, 0.3, 0.268],
    ],
  };

const models = new Map(),
  coats = new Map();
/** Drawn paint of a fighter, kept for every colour scheme in use. */
const coat = (m, id: string, i: number, tone) => {
  const key = id + i;
  if (!coats.has(key)) coats.set(key, m.paint(tone).map());
  return coats.get(key);
};
/** Meshes of a type, shared by every aircraft of it. Lite ones, with fewer facets and no slats, are for traffic. */
export async function model(type: AircraftType, lite = false) {
  const key = type.id + (lite ? '-' : '');
  if (!models.has(key)) models.set(key, build(type, lite));
  return models.get(key);
}
/** Builds the shape of one type: its own builder if it has one, otherwise the shared airliner hull. */
function build(type: AircraftType, lite: boolean) {
  if (OWN[type.id]) return OWN[type.id](type, lite);
  const { shape, frame, glass }: any = hull(type, lite),
    F = frame.F,
    half = F.wing[F.wing.length - 1][0],
    low = type.prop ? 0 : frame.skin(type.noseZ, Math.PI)[1];
  return {
    geo: lean(shape.geometry()),
    glass: glass?.geometry(),
    skin: white,
    wing: !type.prop,
    frame,
    half,
    lite,
    decal: decal(F.reg, !lite),
    moving: surfaces(frame, half)
      .filter((p) => !lite || !['slat', 'spoiler'].includes(p.kind))
      .map((p) => ({ ...p, geo: p.shape.geometry() })),
    legs: type.prop
      ? []
      : [...type.mains.map(([x, z]) => [x, z, false]), [0, type.noseZ, true]].map(([x, z, front]) => {
          const l =
            type.turbo && !type.light && !front
              ? sideLeg(type, x)
              : leg(type.turbo && !type.light ? { ...type, legTop: -1.12 } : type, x, z as any, front as any, low, !lite);
          return {
            x,
            z,
            front,
            R: l.R,
            len: l.len,
            top: l.top,
            axles: l.axles,
            strut: l.S.geometry(),
            wheel: l.W.geometry(),
            door: l.D.geometry(),
          };
        }),
    fan: type.turbo ? null : type.pods ? fan(type, Math.max(type.pods[0][4], type.pods[0][3] * 0.82)).geometry() : null,
  };
}
/** Lettering: name in red, registration in green. */
function decal(reg, name = true) {
  const c = document.createElement('canvas');
  const k = LITE ? 1 : 2;
  c.width = 1024 * k;
  c.height = 256 * k;
  const g = c.getContext('2d');
  g.scale(k, k);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 256);
  g.globalCompositeOperation = 'lighter';
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.fillStyle = '#f00';
  g.font = 'italic 700 104px "Helvetica Neue", Arial, sans-serif';
  if (name) {
    g.fillText('SIKA AIR', 236, 68, 460);
    g.font = '700 92px "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", "Noto Sans CJK TC", sans-serif';
    g.fillText('梅花鹿航空', 742, 68, 520);
  }
  g.fillStyle = '#0f0';
  g.font = '700 104px "Helvetica Neue", Arial, sans-serif';
  g.fillText('B-' + reg + '08', 512, 196, 1000);
  return once(texture(c, { anisotropy: 8, flipY: true }));
}

/** One rigid piece of an aircraft, with the copy of it that casts the shadow. */
export interface Part {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
  model: THREE.Matrix4;
  rest: THREE.Matrix4;
  move: THREE.Matrix4;
  own: boolean;
  cast?: THREE.Mesh;
  off?: boolean;
  at?: Vec;
  /** Moving surfaces: what it is, which side, and the line it turns about. */
  kind?: string;
  side?: number;
  hinge?: any;
  axis?: any;
  chord?: number;
}
/** One aircraft in the scene: body, moving parts, landing gear, lamps and paint. */
export class Aircraft {
  still: any;
  t: Terrain;
  type: AircraftType;
  m: any;
  parts: Part[];
  origin: { value: THREE.Vector3 };
  body: THREE.Matrix4;
  livery: { value: THREE.Vector4 };
  flex: { value: THREE.Vector2 };
  cabin: { value: number };
  visible: boolean;
  shared: any;
  hull: Part;
  rig: any;
  moving: any;
  legs: any[];
  spinners: { at: number[]; i: number; blades: Part[]; nose: Part; disc: Part }[];
  fans: Part[];
  glass: Part;
  prop: Part;
  cone: Part;
  disc: Part;
  lit: { value: THREE.Vector4 };
  lampU: any;
  lampMesh: THREE.Points<THREE.BufferGeometry<THREE.NormalBufferAttributes>, THREE.RawShaderMaterial, THREE.Object3DEventMap>;
  constructor(terrain: Terrain, type: AircraftType, m, livery = 0, tone?: Vec) {
    this.t = terrain;
    this.type = type;
    this.m = m;
    this.parts = [];
    this.origin = { value: V() };
    this.body = new THREE.Matrix4();
    this.livery = { value: new THREE.Vector4() };
    this.flex = { value: new THREE.Vector2(0, m.half ?? 6) };
    this.cabin = { value: 0 };
    this.visible = true;
    const F = FRAMES[type.id];
    this.shared = {
      ...terrain.u,
      uOrigin: this.origin,
      uSkin: { value: m.skin },
      uGloss: { value: 1 },
      uCabin: this.cabin,
      uLivery: this.livery,
      uFlex: this.flex,
      ...(F
        ? {
            uRow: { value: [0, 1].map((i) => new THREE.Vector4(...(F.rows[i] ?? [-999, -999, 0, 1]))) },
            uDoor: { value: Array.from({ length: 8 }, (_, i) => new THREE.Vector4(...(F.doors[i] ?? [-999, 0, 0.1, 0.1]))) },
            uCargo: { value: F.cargo.map((q) => new THREE.Vector4(...q)) },
            uMain: { value: V() },
            uSecond: { value: V() },
            uFrame: { value: new THREE.Vector4(F.tip, m.frame.end, F.style, Math.max(...F.body.map((r: number) => r[1]))) },
            uNace: { value: V(...((F.name ?? [0, 1, 1]) as [number, number, number])) },
            uDecal: { value: m.decal },
            uSpots: { value: m.lite ? 0 : 1 },
            uWear: { value: 0.6 },
          }
        : {}),
    };
    if (m.rig)
      Object.assign(this.shared, {
        uRow: { value: [0, 1].map(() => new THREE.Vector4(-999, -999, 0, 1)) },
        uDoor: { value: Array.from({ length: 8 }, () => new THREE.Vector4(-999, 0, 0.1, 0.1)) },
        uCargo: { value: [0, 1].map(() => new THREE.Vector4(-999, 0, 0.1, 0.1)) },
        uMain: { value: V() },
        uSecond: { value: V() },
        uFrame: { value: new THREE.Vector4(...(m.sheet ?? [8.42, -6]), m.style, 0.7) },
        uNace: { value: V(0, 1, 1) },
        uDecal: { value: m.decal },
      });
    this.hull = this.part(m.geo, { flex: true });
    this.paint(livery, tone);
    if (m.rig) this.rig = m.rig(this);
    else if (m.wing) {
      this.surfaces();
      this.gear();
      this.engines();
    } else {
      this.surfaces();
      this.light();
    }
    this.lamps();
  }
  /** tone: the colour of an airline, in place of one of the schemes of the type. */
  paint(i: number, tone?: Vec) {
    const T = this.type,
      l = tone ? (['', tone] as any) : LIVERIES[T.id][i % LIVERIES[T.id].length],
      F = FRAMES[T.id] ?? (TONES[T.id] && { tones: TONES[T.id] });
    this.livery.value.set(...((l[1] ?? [0, 0, 0]) as [any, any, any]), l[1] ? 1 : 0);
    if (this.m.paint) this.shared.uSkin.value = coat(this.m, T.id, i % LIVERIES[T.id].length, l[1]);
    if (!F) return;
    this.shared.uMain.value.set(...(l[1] ?? F.tones[0]));
    this.shared.uSecond.value.set(...(l[1] && !T.skids ? l[1].map((v) => 0.12 + v * 0.36) : F.tones[1]));
  }
  part(
    geo: THREE.BufferGeometry<THREE.NormalBufferAttributes> | Shape,
    { flex = false, cast = true, blend = null }: { flex?: boolean; cast?: boolean; blend?: any } = {},
  ): Part {
    const own = geo instanceof Shape;
    if (own) geo = (geo as any).geometry();
    const model = { value: new THREE.Matrix4() },
      def = flex && this.m.wing ? '#define FLEX\n' : '',
      paint = this.m.frame || this.m.rig ? '#define HULL\n' : '',
      u = { ...this.shared, uModel: model };
    const mesh = new THREE.Mesh(
      geo as any,
      material(def + S.objectVertex, paint + S.objectFragment, u, { side: THREE.DoubleSide, ...(blend ?? {}) }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 0.5;
    this.t.scene.add(mesh);
    const p: any = { mesh, model: model.value, rest: new THREE.Matrix4(), move: new THREE.Matrix4(), own };
    if (cast) {
      p.cast = new THREE.Mesh(geo as any, material(S.depthVertex.object, S.depthFragment, u, { side: THREE.DoubleSide }));
      p.cast.frustumCulled = false;
      this.t.casters.add(p.cast);
    }
    this.parts.push(p);
    return p;
  }
  surfaces() {
    this.moving = this.m.moving.map((q) =>
      Object.assign(this.part(q.geo, { flex: q.kind !== 'rudder' && q.kind !== 'elevator' }), {
        kind: q.kind,
        side: q.side,
        hinge: q.hinge,
        axis: q.axis,
        chord: q.chord,
      }),
    );
  }
  gear() {
    this.legs = this.m.legs.map((l) => ({
      ...l,
      strut: this.part(l.strut),
      door: this.part(l.door),
      wheels: l.axles.map(() => this.part(l.wheel)),
    }));
  }
  /** Propellers: blades that turn about their own axis, the spinner, and the disc they blur into. */
  props() {
    const T = this.type,
      r = T.propR,
      blades = T.blades ?? 6,
      lite = this.m.lite,
      star = () => {
        const B = new Shape();
        for (let k = 0; k < blades; k++) {
          const q = paddle(r, true, T.light),
            a = (k * Math.PI * 2) / blades,
            c = Math.cos(a),
            s = Math.sin(a),
            C = Math.cos(0.9),
            Q = Math.sin(0.9),
            go = (l) => {
              for (let i = 0; i < l.length; i += 3) {
                const x = l[i],
                  y = l[i + 1] * C - l[i + 2] * Q,
                  z = l[i + 1] * Q + l[i + 2] * C;
                l[i] = x * c - y * s;
                l[i + 1] = x * s + y * c;
                l[i + 2] = z;
              }
            };
          go(q.p);
          go(q.n);
          B.append(q);
        }
        return B;
      },
      blade = (lite ? star() : paddle(r, false, T.light)).geometry(),
      nose = spinner(T.light).geometry(),
      D = new Shape(),
      N = 72,
      ring = (a: number, b: number, tone: string, z: number) => {
        D.look(tone, KIND.rubber);
        for (let i = 0; i < N; i++) {
          const p = (k: number, q: number) => [Math.cos((k / N) * 6.2832) * q, Math.sin((k / N) * 6.2832) * q, z];
          D.quad(p(i, a), p(i + 1, a), p(i + 1, b), p(i, b));
        }
      };
    ring(0.27, r * 0.93, '#2b2e31', 0);
    ring(r * 0.93, r, '#c9c9c2', 0);
    ring(0.27, r * 0.45, '#202325', 0.01);
    const disc = D.geometry();
    this.spinners = T.pods.map(([x, y, z], i) => {
      const see = {
          cast: false,
          blend: {
            transparent: true,
            forceSinglePass: false,
            depthWrite: false,
            blending: THREE.CustomBlending,
            blendEquation: THREE.AddEquation,
            blendSrc: THREE.ConstantAlphaFactor,
            blendDst: THREE.OneMinusConstantAlphaFactor,
            blendAlpha: 0.13,
            blendSrcAlpha: THREE.ZeroFactor,
            blendDstAlpha: THREE.OneFactor,
          },
        },
        d = this.part(disc, see);
      d.mesh.renderOrder = 9;
      return {
        at: [x, y, z + 0.05],
        i,
        blades: Array.from({ length: lite ? 1 : blades }, () => this.part(blade)),
        nose: this.part(nose),
        disc: d,
      };
    });
  }
  /** Blade angle runs from flat on the ground through coarse in the cruise to edge-on when feathered. */
  turn(B: THREE.Matrix4, f) {
    const M = new THREE.Matrix4(),
      R = new THREE.Matrix4();
    for (const p of this.spinners) {
      const e = f.engines?.[p.i] ?? {},
        np = e.np ?? (e.n1 ? 0.8 : 0),
        spin = e.spin ?? (f.time ?? 0) * 95 + p.i,
        pitch = mix(clamp(((f.tas ?? 0) - 30) / 110, 0, 1) * 0.55 + (e.p ?? 0.3) * 0.12, 1.32, e.pitchAt ?? 0),
        fast = np > 0.3;
      M.makeTranslation(...(p.at as [any])).premultiply(B);
      p.nose.model.copy(M).multiply(R.makeRotationZ(spin));
      p.disc.model.copy(M);
      p.disc.off = !fast;
      p.disc.mesh.visible = this.visible && fast;
      p.blades.forEach((b, k) => {
        b.off = np > 0.62 && !this.still;
        b.mesh.visible = this.visible && !b.off;
        if (b.cast) b.cast.visible = b.mesh.visible;
        if (b.off) return;
        if (this.m.lite) {
          b.model.copy(M).multiply(R.makeRotationZ(spin));
          return;
        }
        b.model
          .copy(M)
          .multiply(R.makeRotationZ(spin + (k * Math.PI * 2) / (this.type.blades ?? 6)))
          .multiply(R.makeRotationX(pitch));
      });
    }
  }
  engines() {
    if (this.type.turbo) return this.props();
    this.fans = this.type.pods.map(([x, y, z, R]) => {
      const f = this.part(this.m.fan, { cast: false });
      f.at = [x, y, z + R * 0.3];
      return f;
    });
  }
  light() {
    // Cessna: moving parts
    if (this.m.glass) {
      this.glass = this.part(this.m.glass, {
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
    const T = this.type,
      s1 = (k?) => {
        const B = new Shape().look('#1b1c1e', KIND.rubber);
        B.wheel(0, 0, 0, 0.2, 0.15, 20).look('#d9dcdd', 0).wheel(0, 0, 0, 0.09, 0.16, 12);
        return this.part(B);
      };
    this.legs = [
      ...T.mains.map(([x, z]) => ({ x, z, R: 0.2, light: true, wheels: [s1()], fix: this.part(spat(false)) })),
      { x: 0, z: T.noseZ, R: 0.18, light: true, front: true, wheels: [s1()], fix: this.part(spat(true)) },
    ];
    const P = paddle(0.95, false, true),
      half = paddle(0.95, false, true);
    for (const l of [half.p, half.n])
      for (let i = 0; i < l.length; i += 3) {
        l[i] = -l[i];
        l[i + 1] = -l[i + 1];
      }
    P.append(half);
    const C = new Shape().look('#f1f1ec', 0).lathe(
      Array.from({ length: 14 }, (_, i) => {
        const t = i / 13;
        return [0.31 - 0.37 * t, 0.004 + 0.158 * Math.sin((t * Math.PI) / 2) ** 0.86];
      }),
      36,
    );
    C.look('#9da2a5', 0).lathe(
      [
        [-0.055, 0.166],
        [-0.068, 0.166],
        [-0.07, 0.02],
      ],
      36,
    );
    this.prop = this.part(P);
    this.prop.at = [0, -0.1, 2.08];
    this.cone = this.part(C);
    const D = new Shape().look('#0b0c0d', KIND.rubber),
      fan = (a: number, b: number, z: number, r = 0.95) => {
        D.v(0, 0, z, 0, 0, 1);
        D.v(Math.cos(a) * r, Math.sin(a) * r, z, 0, 0, 1);
        D.v(Math.cos(b) * r, Math.sin(b) * r, z, 0, 0, 1);
      };
    for (let i = 0; i < 48; i++) fan((i / 48) * 6.2832, ((i + 1) / 48) * 6.2832, 0);
    // The two blades smear into wedges that fade towards their edges; the painted tips draw a pale ring
    for (const k of [0, Math.PI])
      for (let l = 0; l < 6; l++) {
        const w = 0.62 - l * 0.1;
        for (let i = 0; i < 6; i++) fan(k - w + (i / 3) * w, k - w + ((i + 1) / 3) * w, 0.003 + l * 0.003, 0.93 - l * 0.075);
      }
    D.look('#f1f1ec', KIND.rubber);
    for (let i = 0; i < 48; i++) {
      const p = (q: number, r: number) => [Math.cos((q / 48) * 6.2832) * r, Math.sin((q / 48) * 6.2832) * r, 0.024],
        a = p(i, 0.905),
        b = p(i + 1, 0.905),
        c = p(i + 1, 0.95),
        d = p(i, 0.95);
      for (const v of [a, b, c, a, c, d]) D.v(v[0], v[1], v[2], 0, 0, 1);
    }
    this.disc = this.part(D, {
      cast: false,
      blend: {
        transparent: true,
        forceSinglePass: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.ConstantAlphaFactor,
        blendDst: THREE.OneMinusConstantAlphaFactor,
        blendAlpha: 0.095,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
      },
    });
    this.disc.mesh.renderOrder = 9;
    this.disc.at = [0, -0.1, 2.08];
  }
  lamps() {
    const T = this.type,
      own = this.m.lamps;
    if (own) return this.bulbs(own);
    const Q = this.m.frame,
      w1 = Q?.station(this.m.half),
      end = Q?.skin(Q.end, 0),
      [tx, ty, tz] = T.prop ? T.tip : [this.m.half + 0.12, w1.y + 0.1, w1.le - 0.75],
      tail = T.prop ? [0, 0.3, -5.5] : [0, end[1] - 0.2, Q.end - 0.4],
      L = [],
      a = (p: Vec, s: number, c: number[], k: number) => L.push([...p, s, ...c, k]),
      z = T.prop ? 0.5 : 1,
      R = [1, 0.05, 0.03],
      W = [1, 1, 1];
    a([tx, ty, tz + 0.8 * z], 1.1 * z, R, 0);
    a([-tx, ty, tz + 0.8 * z], 1.1 * z, [0.05, 1, 0.3], 0);
    a(tail, 0.55 * z, [0.8, 0.77, 0.72], 0);
    a([tx, ty, tz - 0.6 * z], 3.4 * z, W, 1);
    a([-tx, ty, tz - 0.6 * z], 3.4 * z, W, 1);
    a([tail[0], tail[1], tail[2] - 0.1], 2.6 * z, W, 1);
    if (T.prop) {
      a([0, 1.55, -4.95], 1.5, R, 2);
      a([2.55, 1.0, 0.5], 2, [1, 0.95, 0.85], 3);
    } else {
      const top = T.biz ? Q.F.body[8][3] : T.id === 'A380' ? 4.7 : T.wide ? 3.2 : 2.1;
      a([0, top + 0.1, 1], 2.2, R, 2);
      a([0, T.belly - 0.15, 1], 2.2, R, 2);
      const w0 = Q.station(Q.F.wing[0][0] + (T.wide ? 1.3 : 0.9));
      for (const s of [1, -1]) {
        a(Q.beam ? [s * Q.beam[0], Q.beam[1], Q.beam[2]] : [s * w0.x, w0.y + 0.2, w0.le + 0.15], 3.4, [1, 0.96, 0.88], 3);
        {
          const l = T.biz && this.m.legs.find((q) => q.front);
          a(
            l
              ? [s * l.R * 0.42, l.top - l.len * (T.light ? 0.4 : 0.44), T.noseZ + 0.22]
              : [s * 0.3, T.groundY + (T.light ? 0.9 : 2.1), T.noseZ + 0.3],
            2.4,
            [1, 0.96, 0.88],
            3,
          );
        }
      }
    }
    this.bulbs(L);
  }
  /** Lamps from a list: place, size, colour and which switch lights them. */
  bulbs(L) {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        L.flatMap((l) => l.slice(0, 3)),
        3,
      ),
    );
    g.setAttribute(
      'aSize',
      new THREE.Float32BufferAttribute(
        L.map((l) => l[3]),
        1,
      ),
    );
    g.setAttribute(
      'aTint',
      new THREE.Float32BufferAttribute(
        L.flatMap((l) => l.slice(4)),
        4,
      ),
    );
    this.lit = { value: new THREE.Vector4(1, 0, 1, 0) };
    this.lampU = { ...this.shared, uModel: { value: this.body }, uLit: this.lit };
    this.lampMesh = new THREE.Points(g, material(S.lampVertex, S.lampFragment, this.lampU, ADD));
    this.lampMesh.frustumCulled = false;
    this.lampMesh.renderOrder = 1e6 + 1;
    this.t.scene.add(this.lampMesh);
  }
  show(on: boolean, shadow = on) {
    for (const p of this.parts) {
      p.mesh.visible = on && !p.off;
      if (p.cast) p.cast.visible = shadow && !p.off;
    }
    this.lampMesh.visible = on;
    this.visible = on;
    this.rig?.show(on);
  }
  /** state: q, gear, flap, spoil, controls, spin, engines, press … a Flight, or something shaped like one. */
  pose(eye: THREE.Vector3, p: number[], f, lights) {
    this.origin.value.set(p[0] - eye.x, p[1] - eye.y, p[2] - eye.z);
    const B = this.body.makeRotationFromQuaternion(new THREE.Quaternion(...f.q)),
      T = this.type,
      M = new THREE.Matrix4(),
      c = f.controls ?? {};
    this.hull.model.copy(B);
    this.glass?.model.copy(B);
    const flying = clamp((f.nz ?? 1) * (f.air ?? 0), -0.5, 2.5);
    this.flex.value.x =
      (T.id === 'B787' ? 2.2 : T.id === 'A350' ? 1.9 : T.id === 'B777' ? 1.7 : T.id === 'A380' ? 1.8 : 0.7) * flying * 0.55;
    if (lights)
      this.lit.value.set(lights.nav ? 1 : 0, lights.strobe ? 1 : 0, lights.beacon ? 1 : 0, lights.landing ? 1 : lights.taxi ? 0.45 : 0);
    const angle = ((n) => {
      const l = T.flapAngle,
        i = Math.floor(n),
        t = n - i;
      return l[i] + ((l[i + 1] ?? l[i]) - l[i]) * t;
    })(f.flap ?? 0);
    if (this.rig) return this.rig.pose(B, f);
    const roll = c.roll ?? 0,
      pitch = (c.pitch ?? 0) + (c.trim ?? 0) * 0.3,
      sag = (f.powered ?? true) ? 0 : 0.12,
      rot = new THREE.Matrix4();
    for (const m of this.moving ?? []) {
      let a = 0,
        back = 0,
        low = 0;
      if (m.kind === 'flap') {
        a = angle * DEG;
        back = m.chord * (T.prop ? 0.3 : 0.2) * Math.min(1, angle / 18);
        low = -m.chord * 0.1 * Math.min(1, angle / 18);
      } else if (m.kind === 'slat') {
        const k = Math.min(1, angle / 9);
        a = -20 * k * DEG;
        back = -m.chord * 0.42 * k;
        low = -m.chord * 0.3 * k;
      } else if (m.kind === 'aileron') a = (-roll * m.side * 22 + (T.maker === 'airbus' ? angle * 0.15 : 0)) * DEG + sag;
      else if (m.kind === 'spoiler') a = -((f.spoil ?? 0) * 48 + Math.max(0, roll * m.side * (f.air ?? 0)) * 14) * DEG;
      else if (m.kind === 'elevator') a = -pitch * 20 * DEG + sag;
      else a = (c.yaw ?? 0) * 24 * DEG;
      if (m.kind === 'aileron') a = -a;
      if (m.kind === 'aileron') a = roll * -m.side * -22 * DEG * 1 + 0;
      rot.makeRotationAxis(m.axis, m.kind === 'rudder' ? a : -a);
      M.makeTranslation(m.hinge.x, m.hinge.y + low, m.hinge.z - back).multiply(rot);
      if (!m.offset) M.multiply(new THREE.Matrix4().makeTranslation(-m.hinge.x, -m.hinge.y, -m.hinge.z));
      m.model.multiplyMatrices(B, M);
    }
    const g = f.gear ?? 1,
      spin = -(f.spin ?? 0);
    this.legs.forEach((L, i) => {
      const press = f.press?.[i] ?? (f.onGround ? T.give : 0),
        y = T.groundY + L.R;
      if (L.light) {
        M.makeTranslation(L.x, y + press, L.z);
        if (L.front) M.multiply(rot.makeRotationY(-(f.steerAngle ?? 0)));
        L.fix.model.multiplyMatrices(B, M);
        M.multiply(rot.makeRotationX(-spin));
        L.wheels[0].model.multiplyMatrices(B, M);
        return;
      }
      const up = 1 - g,
        off = g < 0.03;
      for (const q of [L.strut, L.door, ...L.wheels]) {
        q.off = off;
        q.mesh.visible = this.visible && !off;
        if (q.cast) q.cast.visible = q.mesh.visible;
      }
      if (off) return;
      const e = up * up * (3 - 2 * up);
      M.makeTranslation(L.x, L.top, L.z);
      const K = M.clone();
      if (L.front || (T.turbo && T.light)) M.multiply(rot.makeRotationX((L.front ? -1.75 : -1.6) * e));
      else M.multiply(rot.makeRotationZ((L.x > 0 ? -1 : 1) * (T.turbo ? 1.15 : 1.5) * e));
      if (L.front) M.multiply(rot.makeRotationY(-(f.steerAngle ?? 0)));
      L.door.model.multiplyMatrices(B, L.front ? K : M);
      L.strut.model.multiplyMatrices(B, M);
      L.strut.model.multiply(rot.makeTranslation(0, press, 0));
      L.axles.forEach((a: number, k: number) => {
        const W = M.clone()
          .multiply(rot.makeTranslation(0, -L.len + press + (f.onGround ? 0 : a * 0.18), a))
          .multiply(new THREE.Matrix4().makeRotationX(-spin * (T.tyre[0] / L.R)));
        L.wheels[k].model.multiplyMatrices(B, W);
      });
    });
    if (this.spinners) this.turn(B, f);
    this.fans?.forEach((n, i) => {
      const e = f.engines?.[i];
      M.makeTranslation(...(n.at as [any])).multiply(rot.makeRotationZ(e?.spin ?? (f.time ?? 0) * 9 + i));
      n.model.multiplyMatrices(B, M);
    });
    if (this.prop) {
      const e = f.engines[0],
        fast = e.n1 > 0.4;
      M.makeTranslation(...(this.prop.at as [any])).multiply(rot.makeRotationZ(e.spin));
      this.prop.model.multiplyMatrices(B, M);
      this.cone.model.copy(this.prop.model);
      M.makeTranslation(...(this.disc.at as [any])).multiply(rot.makeRotationZ(e.spin * 0.13));
      this.disc.model.multiplyMatrices(B, M);
      this.disc.off = !fast;
      this.prop.off = e.n1 > 0.45;
      this.disc.mesh.visible = this.visible && fast;
      this.prop.mesh.visible = this.visible && !this.prop.off;
    }
  }
  dispose() {
    this.rig?.dispose?.();
    for (const p of this.parts) {
      this.t.scene.remove(p.mesh);
      p.mesh.material.dispose();
      if (p.own) p.mesh.geometry.dispose();
      if (p.cast) {
        this.t.casters.remove(p.cast);
        (p.cast.material as any).dispose();
      }
    }
    this.t.scene.remove(this.lampMesh);
    this.lampMesh.geometry.dispose();
  }
}

/** Whole aircraft in one mesh with wheels down, for traffic and parked aircraft. */
export class Simple {
  full: Aircraft;
  type: any;
  constructor(terrain, type, m, livery) {
    const full = new Aircraft(terrain, type, m, livery);
    this.full = full;
    this.type = type;
  }
  pose(eye, p: Vec, f: Flight, lights) {
    this.full.pose(eye, p, f, lights);
  }
  show(on) {
    this.full.show(on);
  }
  dispose() {
    this.full.dispose();
  }
}
