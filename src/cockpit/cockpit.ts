// Flight decks. Panels are drawn from a description of their switches, so every switch can be seen, clicked and read back.
// Cockpit frame: x left, y up, z forward, metres, origin on the centreline at the pilot's eye height.
import { THREE, V, DEG, KT, FT, clamp, smooth, mix, wrap, canvas, material, texture, lean, LITE, white, Shape, OVER } from '../core/core';
import * as S from '../render/shaders';
import * as I from './instruments';
import * as instrumentsMap from './instruments-map';
import * as instrumentsSystems from './instruments-systems';
import { filled, GRID, Sunbeam, round, pipe, rim, screw, post, seat, glazing, fittings, tablet } from './cabin';
import { STYLE, tone } from './deck';
import { a320 } from './deck-a320';
import { WINDOWS, DEPTH, ceiling, corner, frames, inward } from './windows';
import { b777 } from './deck-777';
import { g650 } from './deck-g650';
import { cj4 } from './deck-cj4';
import { b350 } from './deck-b350';
import { a350, a380 } from './deck-wide';
import { c172 } from './deck-c172';
import { b787 } from './deck-b787';
import { b737 } from './deck-b737';
import { atr } from './deck-atr';
import { f16 } from './deck-f16';
import { uh60 } from './deck-uh60';
import { r44 } from './deck-r44';
import { ah64 } from './deck-ah64';
import { ch47 } from './deck-ch47';
import type { Terrain } from '../world/terrain';
import type { AircraftType } from '../core/domain';
import type { Sim } from '../main';
import type { Systems } from '../flight/systems';
import type { Windows } from './windows';
import { Panel, CYAN, WHITE, GREEN, RED, AMBER } from './panel';

const DECKS = { A320: a320, A350: a350, A380: a380, B737: b737, B787: b787, B777: b777, G650: g650, CJ4: cj4, B350: b350, ATR72: atr };

/** The flight deck of one aircraft. The deck-*.ts files describe their panels, levers and screens through it. */
export class Cockpit {
  /** Corner and cell counts of the grid that knows what is solid, where it is not the flight deck's own. */
  grid?: [number[], number[]];
  /** Things drawn many times: their shape and every place it stands. */
  solid?: { shape: Shape; at: number[][] }[];
  flood: any;
  beam: any;
  windows: Windows | undefined;
  type: AircraftType;
  sim: Sim;
  panels: any[];
  levers: any[];
  screens: any[];
  scene: THREE.Scene;
  model: { value: THREE.Matrix4 };
  aniso: number;
  fine: number;
  u: {
    uModel: { value: THREE.Matrix4 };
    uView: { value: THREE.Matrix4 };
    uSun: { value: THREE.Vector3 };
    uSunLocal: { value: THREE.Vector3 };
    uLight: { value: THREE.Vector3 };
    uSky: { value: THREE.Vector3 };
    uBelow: { value: THREE.Vector3 };
    uExposure: { value: number };
    uGlow: { value: THREE.Vector4 };
    uHot: { value: number };
    uNoise: { value: THREE.Texture };
    uSunM: { value: THREE.Matrix4 };
    uPass: { value: number };
    uSunMap: { value: any };
    uVox: { value: any };
    uVoxLow: { value: THREE.Vector3 };
    uVoxSize: { value: THREE.Vector3 };
    uDrops: { value: THREE.Vector4 };
    uBehind: { value: any };
    uPixels: { value: THREE.Vector2 };
    uWipe: { value: THREE.Vector4 };
    uHome: { value: THREE.Vector4 };
    uSoft: { value: number };
  };
  body: Shape;
  eye: THREE.Vector3;
  glass:
    | {
        cv: HTMLCanvasElement;
        g: CanvasRenderingContext2D;
        tex: THREE.Texture;
        w: number;
        h: number;
        draw: any;
        rate: number;
        clear: boolean;
      }
    | {
        cv: HTMLCanvasElement;
        g: CanvasRenderingContext2D;
        tex: THREE.Texture;
        w: number;
        h: number;
        draw: (g: any, s: any, w: any, h: any) => void;
        rate: number;
        clear: boolean;
      };
  bg: any;
  wide: number;
  flips: THREE.Mesh<THREE.BufferGeometry<THREE.NormalBufferAttributes>, THREE.RawShaderMaterial, THREE.Object3DEventMap>;
  beat: number;
  glassMesh: any;
  flipSig: any;
  constructor(terrain: Terrain, type: AircraftType, sim: Sim, aniso: number) {
    this.type = type;
    this.sim = sim;
    this.panels = [];
    this.levers = [];
    this.screens = [];
    this.scene = new THREE.Scene();
    this.model = { value: new THREE.Matrix4() };
    const v = () => ({ value: V() });
    this.aniso = Math.max(8, aniso);
    this.fine = sim.small ? 1.2 : 1.45;
    this.u = {
      uModel: this.model,
      uView: { value: new THREE.Matrix4() },
      uSun: terrain.u.uSun,
      uSunLocal: v(),
      uLight: v(),
      uSky: v(),
      uBelow: v(),
      uExposure: { value: 1 },
      uGlow: { value: new THREE.Vector4() },
      uHot: { value: 0 },
      uNoise: terrain.u.uNoise,
      uSunM: { value: new THREE.Matrix4() },
      uPass: { value: 0 },
      uSunMap: { value: null },
      uVox: { value: null },
      uVoxLow: { value: GRID.low },
      uVoxSize: { value: GRID.size },
      uDrops: { value: new THREE.Vector4() },
      uBehind: { value: null },
      uPixels: { value: new THREE.Vector2(1, 1) },
      uWipe: { value: new THREE.Vector4() },
      uHome: { value: new THREE.Vector4() },
      uSoft: { value: WINDOWS[type.base ?? type.id] ? 1 : 0 },
    };
    this.body = new Shape();
    const m = type.maker;
    const liner = m !== 'cessna' && !type.mil && !type.heli;
    this.eye = V(
      type.prop ? 0.27 : type.mil ? 0 : type.heli ? type.eye[0] : type.turbo || type.light ? 0.466 : 0.53,
      liner ? -0.02 : 0,
      liner ? 0.07 : 0,
    );
    this.build(m);
    this.finish();
  }
  build(m: string) {
    if (m === 'cessna') this.cessna();
    else if (this.type.mil) f16(this);
    else if (this.type.id === 'UH60') uh60(this);
    else if (this.type.id === 'R44') r44(this);
    else if (this.type.id === 'AH64') ah64(this);
    else if (this.type.id === 'CH47') ch47(this);
    else this.liner(m);
  }
  /** Combiner of a head-up display: metres, pixels across and what it shows. */
  hudGlass(shape: Shape, w: number, h: number, px: number, draw) {
    const cv = canvas(px, Math.round((px * h) / w)),
      tex = texture(cv, { flipY: true }),
      o: any = { cv, g: cv.getContext('2d'), tex, w, h, draw, rate: 1, clear: true };
    o.mesh = this.mesh(shape, tex, undefined, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.glass = o;
    this.screens.push(o);
    return o;
  }
  /** Window glass, drawn last and left out of the shadows. */
  glassed(G: Shape) {
    const m = this.mesh(G, undefined, undefined, OVER);
    m.renderOrder = 5;
    m.userData.clear = true;
    return m;
  }
  mat(skin: THREE.Texture, part = new THREE.Matrix4(), extra = {}) {
    return material(
      S.cabinVertex,
      S.cabinFragment,
      { ...this.u, uSkin: { value: skin }, uPart: { value: part } },
      { side: THREE.DoubleSide, ...extra },
    );
  }
  mesh(shape: Shape, skin = white, part?: THREE.Matrix4, extra?) {
    const o = new THREE.Mesh(shape.isBufferGeometry ? shape : (lean(shape.geometry()) as any), this.mat(skin, part, extra));
    o.frustumCulled = false;
    this.scene.add(o);
    return o;
  }
  panel(...a) {
    return new Panel(this, ...(a as [any, any, any, any]));
  }
  /** A screen: metres, pixels and what it shows. */
  screen(
    x: number,
    y: number,
    z: number,
    t: number,
    w: number,
    h: number,
    px: number,
    draw,
    { rate = 1, bezel = '#17191b', yaw = 0, flat = false }: { rate?: number; bezel?: string; yaw?: any; flat?: any } = {},
  ) {
    if (px >= 512) px = Math.round((px * (this.sim.small ? 1.25 : 1.6)) / 16) * 16;
    const cv = canvas(px, Math.round((px * h) / w)),
      c = Math.cos(t * DEG),
      s = Math.sin(t * DEG),
      m = new THREE.Matrix4()
        .makeBasis(V(-1, 0, 0), V(0, c, s), V(0, s, -c))
        .premultiply(new THREE.Matrix4().makeRotationY(yaw * DEG))
        .setPosition(x, y, z),
      B = this.body,
      a = w / 2,
      b = h / 2,
      e = 0.012;
    B.push();
    B.m.multiply(m);
    if (flat) {
      /* no frame */
    } else if (w < 0.06) B.look(bezel, 0).box(w + 0.01, h + 0.01, 0.012, 0, -b - 0.005, -0.004);
    else {
      B.look('#0a0b0c', 0).box(w + e * 2, h + e * 2, 0.016, 0, -b - e, -0.006, 1);
      rim(B.look(bezel, 0), w, h, e, -0.012, 0.024, 0.0035);
      for (const i of [1, -1]) for (const j of [1, -1]) screw(B, i * (a + e / 2), j * (b + e / 2), 0.012, 0.0022);
      if (w > 0.12)
        for (const k of [-0.36, -0.12, 0.12, 0.36])
          round(B.look('#3b4145', 0), 0.013, 0.005, 0.005, k * w, -b - e * 0.72, 0.0125, 0.0015, 1);
    }
    B.pop();
    const S1 = new Shape().look('#ffffff', 2);
    S1.m.copy(m);
    S1.quad([-a, -b, 0.0035], [a, -b, 0.0035], [a, b, 0.0035], [-a, b, 0.0035]);
    const tex = texture(cv, { flipY: true, anisotropy: this.aniso });
    const o = { cv, g: cv.getContext('2d'), tex, draw, rate, m, inv: m.clone().invert(), w, h, k: px, mesh: null, off: false };
    o.mesh = this.mesh(S1, tex);
    this.screens.push(o);
    return o;
  }
  /** Moving part with a pivot. drive() gives the transform; act/drag handle the mouse. */
  lever(shape: Shape, at: number[], drive, o: any = {}) {
    const part = new THREE.Matrix4(),
      mesh = this.mesh(shape, white, part);
    this.levers.push({
      part,
      at: V(...at),
      drive,
      mesh,
      r: o.r ?? 0.035,
      tip: o.tip,
      act: o.act,
      turn: o.turn,
      drag: o.drag,
      id: o.id,
      grab: o.grab,
    });
    return part;
  }

  // ---------- airliners ----------
  liner(maker: string) {
    const T = this.type,
      B = this.body,
      sim = this.sim,
      A = maker === 'airbus',
      wide = T.wide ? 1.12 : T.turbo ? 0.88 : T.light ? 0.86 : 1;
    let grey = A ? '#6f7f89' : T.id === 'B787' ? '#5d6166' : '#8b8272',
      wall = A ? '#a9b1b4' : T.id === 'B787' ? '#a6a7a5' : '#a39c8c',
      dark = '#1c1f21',
      bg = A ? '#566976' : T.id === 'B787' ? '#43484d' : '#6d6656';
    this.bg = bg;
    this.wide = wide;
    const X = (v: number) => v * wide,
      deck = DECKS[T.base ?? T.id],
      st = STYLE[T.base ?? T.id];
    if (deck) {
      this.bg = bg = st.bg;
      grey = st.low;
      wall = st.wall;
    }
    const win = (this.windows = WINDOWS[T.base ?? T.id]);
    const sill = (
        win?.sill ?? [
          [0, -0.235, 1.34],
          [0.92, -0.235, 1.0],
          [1.08, -0.245, 0.34],
          [1.12, -0.25, -0.3],
          [1.12, -0.25, -0.75],
          [1.12, -0.25, -1.24],
        ]
      ).map(([x, y, z]) => [X(x), y, z]),
      roof = (
        win?.roof ?? [
          [0, 0.43, 0.86],
          [0.77, 0.415, 0.6],
          [0.9, 0.4, 0.12],
          [0.94, 0.39, -0.34],
          [0.95, 0.38, -0.75],
          [0.95, 0.38, -1.24],
        ]
      ).map(([x, y, z]) => [X(x), y, z]),
      into = win && inward(sill, roof, win.panes),
      brow = win ? roof.map((p, i) => [p[0] + into[i].x * DEPTH, p[1] + into[i].y * DEPTH, p[2] + into[i].z * DEPTH]) : roof,
      PANES = 3,
      big = T.id === 'B787' || !!T.light; // three windows a side, two on the 787; solid wall from there back
    for (const s of [1, -1]) {
      const f = (p: number[]) => [p[0] * s, p[1], p[2]],
        q = (a: number[], b: number[], c: number[], d: number[]) => (s > 0 ? B.quad(a, b, c, d) : B.quad(b, a, d, c));
      const zc = (z: number) => (z > 0 ? z * 0.45 - 0.1 : Math.min(z, -0.17)),
        l = (p: number[], k: number) =>
          win
            ? ceiling(p, k)
            : [
                p[0] * (1 - k),
                p[1] + 0.13 * Math.sin((Math.min(1, k * 1.5) * Math.PI) / 2),
                p[2] + (zc(p[2]) - p[2]) * Math.min(1, k * 1.6),
              ];
      for (let i = 0; i < 5; i++) {
        const a = f(sill[i]),
          b = f(sill[i + 1]),
          c = f(roof[i]),
          d = f(roof[i + 1]);
        B.look(deck ? tone(st.dark ?? '#2d3236', T.id === 'B350' ? 0.8 : 1.5) : wall, 7);
        if (deck) {
          const h = (p: number[]) => [p[0], -0.56, p[2]];
          q([a[0], -1.25, a[2] - (i ? 0 : 0.3)], [b[0], -1.25, b[2]], h(b), h(a));
          if (i) B.look(wall, 7);
          q(h(a), h(b), b, a);
        } else q([a[0], -1.25, a[2] - (i ? 0 : 0.3)], [b[0], -1.25, b[2]], b, a);
        B.look(wall, 7);
        {
          const n = win ? 12 : 6,
            c = f(brow[i]),
            d = f(brow[i + 1]);
          for (let k = 0; k < n; k++) q(l(c, k / n), l(d, k / n), l(d, (k + 1) / n), l(c, (k + 1) / n));
        }
        if (i >= PANES) {
          const M = (p: number[], r: number[], t: number) => [
            p[0] + (r[0] - p[0]) * t + s * Math.sin(t * Math.PI) * 0.045,
            p[1] + (r[1] - p[1]) * t,
            p[2] + (r[2] - p[2]) * t,
          ];
          for (let k = 0; k < 6; k++) q(M(a, c, k / 6), M(b, d, k / 6), M(b, d, (k + 1) / 6), M(a, c, (k + 1) / 6));
          continue;
        }
        if (win) continue;
        B.look('#34393c', 7);
        const w = 0.028;
        q(
          [a[0], a[1] - w, a[2]],
          [b[0], b[1] - w, b[2]],
          [b[0] * 0.965, b[1] + 0.012, b[2] * 0.97],
          [a[0] * 0.965, a[1] + 0.012, a[2] * 0.97],
        );
        q(
          [c[0], c[1] + w, c[2]],
          [d[0], d[1] + w, d[2]],
          [d[0] * 0.95, d[1] - 0.016, d[2] * 0.97],
          [c[0] * 0.95, c[1] - 0.016, c[2] * 0.97],
        );
      }
      if (win) frames(this, win, sill, roof, st.frame ?? tone(wall, 0.72), s);
      else
        for (const [i, w, d] of [
          [1, 0.058, 0.045],
          [2, 0.062, 0.045],
          [3, 0.075, 0.045],
        ])
          if (i !== 2 || !big) this.post(f(sill[i]), f(roof[i]), w, d, wall, s, i === PANES); // window posts
      seat(B, s * X(0.53), -0.27, st.seat, false, { shell: st.shell, fleece: !!st.fleece, head: st.head });
      if (A) this.sidestick(s, X);
      else this.yoke(s, X);
      // Rudder pedals
      for (const k of [-0.1, 0.1]) {
        B.push(s * X(0.53) + k, -0.98, 0.92, 0, 0.5);
        round(B.look('#596267', 1), 0.115, 0.18, 0.018, 0, 0, 0, 0.012, 2);
        for (let i = 0; i < 6; i++) round(B.look('#1a1d1f', 0), 0.09, 0.008, 0.012, 0, 0.03 + i * 0.022, -0.012, 0.003, 1);
        B.look('#3a4146', 1).tube([0, 0.02, 0.01], [0, -0.16, 0.16], 0.014, 0.014, 10).pop();
      }
    }
    if (!win) this.post(sill[0], roof[0], 0.046, 0.05, wall, 1);
    B.look('#5a6164', 8).box(X(2.5), 0.03, 3.0, 0, -1.27, 0.1);
    B.look(wall, 7).box(X(2.6), 2.1, 0.05, 0, -1.25, -1.26);
    // Glareshield: padded top, lip and the hollow underneath
    if (!deck) {
      B.look('#1b1d1e', 4);
      for (const s of [1, -1]) {
        const q = (a: number[], b: number[], c: number[], d: number[]) => (s > 0 ? B.quad(a, b, c, d) : B.quad(b, a, d, c));
        q([0, -0.245, 1.35], [s * X(0.95), -0.245, 1.02], [s * X(0.76), -0.225, 0.8], [0, -0.225, 0.8]);
        q([s * X(0.95), -0.245, 1.02], [s * X(1.05), -0.25, 0.62], [s * X(0.92), -0.23, 0.7], [s * X(0.76), -0.225, 0.8]);
        q([0, -0.225, 0.8], [s * X(0.76), -0.225, 0.8], [s * X(0.76), -0.262, 0.785], [0, -0.262, 0.785]);
        q([s * X(0.76), -0.225, 0.8], [s * X(0.92), -0.23, 0.7], [s * X(0.92), -0.262, 0.69], [s * X(0.76), -0.262, 0.785]);
        q([0, -0.262, 0.785], [s * X(0.92), -0.262, 0.7], [s * X(0.98), -0.33, 0.98], [0, -0.33, 1.0]);
      }
    }
    // Instrument board
    const mz = 0.92,
      tilt = 14;
    B.push(0, -0.51, mz, 0, tilt * DEG);
    B.look(deck ? (st.cheek ?? tone(st.main, 0.86)) : grey, st?.cheek ? 4 : 0)
      .box(X(1.98), 0.4, 0.02, 0, -0.2, 0.02)
      .pop();
    B.look(deck ? '#23272a' : grey, 0).box(X(1.9), 0.55, 0.03, 0, -1.25, 1.06);
    if (deck) deck(this, X);
    else {
      if (A) this.airbus(X, bg, mz, tilt);
      else this.boeing(X, bg, mz, tilt);
      this.board(X, A, grey);
      {
        const W = X(1.98) * 1000,
          D = this.panel(W, 400, { x: 0, y: -0.51, z: mz + 0.004, t: tilt }, { bg: grey, ppm: 2.2, frame: false, name: '儀表板' }),
          mid = 250,
          side = W / 2 - mid - 10;
        D.seam(5, 5, side, 270)
          .seam(5, 280, side, 114)
          .seam(W / 2 - mid, 5, mid * 2, 389)
          .seam(W - 5 - side, 5, side, 270)
          .seam(W - 5 - side, 280, side, 114);
        for (const k of [0, 1]) {
          const o = k ? W - 5 - side : 5;
          (A
            ? ['PFD', 'PFD/ND XFR', 'ND', 'LOUD SPKR', 'CONSOLE/FLOOR']
            : ['UPPER DU', 'LOWER DU', 'MAP LIGHT', 'BACKGROUND', 'AFDS FLOOD']
          ).forEach((t, i) =>
            D.knob(o + side * (0.14 + i * 0.18), 342, i === 1 && A ? 8 : 7.5, t, {
              at: () => i * 0.5 - 0.8,
              legends:
                i === 1 && A
                  ? null
                  : [
                      ['OFF', -62],
                      ['BRT', 62],
                    ],
            }),
          );
          D.text(
            o + side / 2,
            384,
            A
              ? 'MAX SPEED  VLE 280/.67   VFE 1 230  1+F 215  2 200  3 185  FULL 177'
              : 'FLAPS LIMIT (IAS)  1-250K  5-250K  15-200K  25-190K  30-175K  40-162K',
            4,
            '#dfe5e8',
          );
        }
        D.plate(W / 2 - 40, 380, 80, 9, '#101214').text(W / 2, 384.5, 'B-' + T.icao + '08   SELCAL  AF-BK', 4.4);
      }
      if (A)
        for (const s of [1, -1]) {
          round(B.look(grey, 7), X(0.42), 0.022, 0.12, s * X(0.56), -0.735, 0.83, 0.009, 2);
          round(B.look('#22272a', 0), 0.12, 0.012, 0.012, s * X(0.56), -0.722, 0.765, 0.005, 1);
        }
    }
    if (win) corner(this, X, st, T.base ?? T.id);
    this.compass(0, win ? 0.315 : 0.33, win ? 0.83 : 0.86);
    if (!deck) for (const s of [1, -1]) this.dome(s * X(0.34), 0.415, 0.36);
    if (T.id === 'B787')
      for (const s of [1, -1]) {
        B.push(0, -0.02, 0.07);
        this.hud(s * X(0.53));
        B.pop();
      }
    fittings(this, X, { win, brow, sill, roof, wall, grey, A, id: T.base ?? T.id, PANES, deck, st });
    const panes = [],
      tint = [];
    for (const s of [1, -1]) {
      for (let i = 0; i < PANES; i++) {
        const f = (p: number[]) => [p[0] * s, p[1], p[2]],
          q = [f(sill[i]), f(sill[i + 1]), f(roof[i + 1]), f(roof[i])];
        panes.push(q);
      }
      const y = (x: number, v: number) => [s * X(x), 0.4 - v, 0.83 - x * 0.29 + v * 0.55];
      if (win) continue;
      tint.push([y(0.19, 0), y(0.5, 0), y(0.5, 0.075), y(0.19, 0.075)]);
      this.body.look('#9aa1a4', 1).tube(y(0.15, -0.005), y(0.55, -0.005), 0.006, 0.006, 8);
      for (const x of [0.15, 0.55]) this.body.tube(y(x, -0.005), y(x, -0.05), 0.006, 0.006, 8);
      this.body.look('#17191b', 0);
      for (const [a, b] of [
        [y(0.19, 0), y(0.5, 0)],
        [y(0.5, 0), y(0.5, 0.075)],
        [y(0.5, 0.075), y(0.19, 0.075)],
        [y(0.19, 0.075), y(0.19, 0)],
      ])
        this.body.tube(a, b, 0.004, 0.004, 8);
      for (const x of [0.26, 0.43]) this.body.box(0.022, 0.026, 0.014, ...(y(x, 0.008) as [number, number, number]));
    }
    glazing(this, panes, tint);
  }
  post(a: number[], b: number[], w: number, d: number, c: string, s: number, front?: boolean) {
    post(this.body, a, b, w, d, c, front, 0.4);
  }
  seat(x: number, z: number) {
    seat(this.body, x, z, this.type.prop ? '#4a4136' : this.type.maker === 'airbus' ? '#34506a' : '#4d4a45', this.type.prop);
  }
  dome(x: number, y: number, z: number) {
    this.body.look('#e8e2d0', 0).tube([x, y, z], [x, y - 0.02, z], 0.022, 0.016, 12);
  }
  compass(x: number, y: number, z: number) {
    const B = this.body;
    B.look('#1a1c1d', 0).box(0.06, 0.055, 0.06, x, y - 0.03, z);
    (
      this.screen(
        x,
        y - 0.002,
        z - 0.032,
        0,
        0.046,
        0.026,
        128,
        (g, s: Sim, w: number, h: number) => {
          g.fillStyle = '#0b0c0b';
          g.fillRect(0, 0, w, h);
          const a = s.f.heading / DEG;
          g.strokeStyle = g.fillStyle = '#e9ecd9';
          g.lineWidth = 2;
          g.font = '700 22px Arial';
          g.textAlign = 'center';
          for (let t = Math.floor(a / 5) * 5 - 30; t <= a + 30; t += 5) {
            const X = w / 2 + (t - a) * 2.4;
            g.fillRect(X - 0.8, h - 16, 1.6, t % 10 ? 7 : 12);
            if (!(t % 30)) g.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[wrap(t)] ?? wrap(t) / 10, X, 26);
          }
          g.fillStyle = '#ff5a2a';
          g.fillRect(w / 2 - 1, 0, 2, h);
        },
        { rate: 6, bezel: '#1a1c1d' },
      ) as any
    ).always = true;
  }
  sidestick(s: number, X) {
    const B = this.body,
      x = X(0.9),
      z = 0.17;
    for (let i = 0; i < 4; i++)
      round(
        B.look(['#30363b', '#3d464d', '#475159', '#525d66'][i], 0),
        0.165 - i * 0.022,
        0.016,
        0.21 - i * 0.03,
        s * x,
        -0.578 + i * 0.0125,
        z,
        0.006,
        2,
      );
    B.look('#24282b', 0).tube([s * x, -0.56, z], [s * x, -0.535, z], 0.062, 0.045, 18);
    const H = new Shape().look('#17191b', 4);
    H.push(0, 0, 0, s * 0.35)
      .lathe(
        [
          [0, 0.02],
          [0.02, 0.026],
          [0.06, 0.02],
          [0.1, 0.022],
          [0.135, 0.028],
          [0.165, 0.024],
          [0.175, 0.008],
        ].map(([a, r]) => [a, r]),
        14,
      )
      .pop();
    const R = new Shape();
    for (let i = 0; i < H.p.length; i += 3) {
      [H.p[i + 1], H.p[i + 2]] = [H.p[i + 2], -H.p[i + 1]];
      [H.n[i + 1], H.n[i + 2]] = [H.n[i + 2], -H.n[i + 1]];
    }
    H.look('#c22a1c', 0).tube([0.008, 0.155, -0.024], [0.008, 0.158, -0.032], 0.007, 0.006, 10);
    this.lever(
      H,
      [s * x, -0.46, z],
      (m, c) => m.makeRotationFromEuler(new THREE.Euler(-c.pitch * -0.28 * -1, 0, -c.roll * -0.28 * -1 * -1)).setPosition(s * x, -0.535, z),
      { tip: '側桿：用鍵盤 WASD 或搖桿操作；紅鈕切斷自動駕駛', act: () => this.sim.do('apOff'), r: 0.06 },
    );
  }
  /** Control wheel: two horns on a hub, on a painted column that runs into a boot on the floor (from the panel on the King Air). */
  yoke(s: number, X) {
    const y = STYLE[this.type.base ?? this.type.id]?.yoke ?? {},
      shaft = this.type.id === 'B350',
      x = s * X(0.53),
      H = new Shape(),
      W = new Shape(),
      horn = y.horn ?? '#17191b',
      hub = y.hub ?? '#1a1c1e',
      k = y.metal ? 0 : 4,
      grip = y.grip ?? '#101214';
    if (shaft) H.look('#565c60', 0).tube([0, -0.03, 0], [0, -0.17, 0.4], 0.018, 0.018, 18);
    else {
      H.look(y.column ?? '#1c1e20', 0)
        .tube([0, -0.7, 0.05], [0, -0.05, 0], 0.052, 0.038, 22, false)
        .look(hub, k)
        .tube([0, -0.05, 0], [0, 0.004, -0.008], 0.039, 0.034, 22);
      H.look('#101213', 4).lathe(
        [
          [0, 0],
          [0.001, 0.001],
        ],
        6,
      );
      for (let i = 0; i < 4; i++)
        H.tube([0, -0.79 + i * 0.03, 0.055], [0, -0.765 + i * 0.03, 0.053], 0.092 - i * 0.01, 0.086 - i * 0.01, 26);
    }
    this.lever(
      H,
      [x, -0.6, 0.55],
      (m, c) => m.makeRotationX(shaft ? 0 : c.pitch * -0.13).setPosition(x, -0.43, 0.56 + (shaft ? c.pitch * -0.05 : 0)),
      { r: 0.01 },
    );
    for (const q of [1, -1]) {
      pipe(
        W.look(horn, k),
        [
          [q * 0.03, -0.03, -0.004],
          [q * 0.082, -0.05, -0.006],
          [q * 0.13, -0.036, -0.002],
          [q * 0.157, 0.008, 0.002],
          [q * 0.162, 0.06, 0.004],
          [q * 0.153, 0.105, 0.006],
        ],
        0.0195,
        { sides: 16, steps: 6 },
      );
      pipe(
        W.look(grip, 4),
        [
          [q * 0.157, 0.012, 0.002],
          [q * 0.1625, 0.055, 0.004],
          [q * 0.156, 0.095, 0.006],
        ],
        0.0228,
        { sides: 16, steps: 5 },
      );
      round(W.look(horn, k), 0.046, 0.044, 0.046, q * 0.149, 0.098, 0.004, 0.018, 4);
      round(W.look('#23272a', 0), 0.024, 0.03, 0.012, q * 0.146, 0.106, -0.022, 0.005, 2);
      W.look('#b3231a', 0)
        .tube([q * 0.162, 0.118, -0.018], [q * 0.162, 0.118, -0.025], 0.005, 0.0045, 14)
        .look('#cfd4d6', 0)
        .tube([q * 0.146, 0.128, -0.026], [q * 0.146, 0.128, -0.034], 0.0045, 0.004, 10)
        .look('#3a4044', 0)
        .tube([q * 0.146, 0.112, -0.027], [q * 0.146, 0.112, -0.032], 0.0055, 0.0055, 10);
    }
    round(W.look(hub, k), 0.128, 0.105, 0.07, 0, -0.082, -0.012, 0.022, 4, 0.86);
    W.look('#0c0d0e', 0).tube([0, -0.03, -0.045], [0, -0.03, -0.05], 0.024, 0.023, 28);
    if (y.card) {
      round(W.look('#22272b', 0), 0.098, 0.165, 0.008, 0, -0.07, -0.056, 0.003, 1);
      W.look('#e4e6e2', 0).box(0.084, 0.142, 0.002, 0, -0.063, -0.0605);
      W.look('#5b6266', 0);
      for (let i = 0; i < 13; i++)
        W.box(i % 4 === 0 ? 0.04 : 0.066, i % 4 === 0 ? 0.0026 : 0.0014, 0.0006, i % 4 === 0 ? 0.01 : 0, 0.066 - i * 0.0096, -0.0618);
      round(W.look('#8f979b', 1), 0.05, 0.012, 0.012, 0, 0.084, -0.06, 0.004, 2);
    } else if (y.mark) {
      round(W.look('#c9cdcf', 0), 0.066, 0.018, 0.004, 0, -0.002, -0.048, 0.002, 1);
      W.look('#22272b', 0);
      for (let i = 0; i < 3; i++) W.box(0.046 - i * 0.01, 0.0018, 0.0006, 0, 0.011 - i * 0.005, -0.0503);
    }
    this.lever(
      W,
      [x, -0.42, 0.48],
      (m, c) => {
        m.makeRotationX(c.pitch * -0.13)
          .multiply(new THREE.Matrix4().makeRotationZ(c.roll * 1.15))
          .setPosition(x, -0.43, 0.49 - c.pitch * 0.055);
      },
      { tip: '操縱盤：用鍵盤 WASD 或搖桿操作', r: 0.1 },
    );
  }
  hud(x: number) {
    const B = this.body;
    B.push(x, -0.008, 0.405, 0, 0);
    round(B.look('#26292b', 0), 0.275, 0.009, 0.014, 0, -0.104, 0, 0.003, 1);
    for (const s of [1, -1]) round(B, 0.004, 0.19, 0.008, s * 0.134, -0.1, 0, 0.0015, 1);
    B.pop();
    for (const s of [1, -1])
      pipe(
        B.look('#7d8488', 1),
        [
          [x + s * 0.13, 0.086, 0.405],
          [x + s * 0.1, 0.12, 0.4],
          [x + s * 0.045, 0.15, 0.385],
        ],
        0.0035,
      );
    round(B.look('#30353a', 0), 0.1, 0.022, 0.03, x, 0.142, 0.38, 0.008, 2);
    pipe(
      B,
      [
        [x, 0.155, 0.38],
        [x, 0.22, 0.345],
        [x, 0.3, 0.25],
        [x, 0.335, 0.2],
      ],
      0.009,
    );
    round(B.look('#2a2e31', 0), 0.24, 0.09, 0.26, x, 0.32, 0.12, 0.02, 2);
    if (x < 0) return;
    const S1 = new Shape()
        .look('#ffffff', 10)
        .push(x, -0.028, 0.47, 0, 0)
        .quad([0.125, -0.09, 0], [-0.125, -0.09, 0], [-0.125, 0.09, 0], [0.125, 0.09, 0])
        .pop(),
      cv = canvas(512, 370),
      tex = texture(cv, { flipY: true }),
      o: any = {
        cv,
        g: cv.getContext('2d'),
        tex,
        w: 0.25,
        h: 0.18,
        draw: (g: CanvasRenderingContext2D, s: Sim, w: number, h: number) => I.hud(g, s, w, h),
        rate: 1,
        clear: true,
      };
    o.mesh = this.mesh(S1, tex, undefined, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.glass = o;
    this.screens.push(o);
  }

  /** Pedestal with levers, shared layout. */
  board(X, A: boolean, grey: string) {
    const B = this.body,
      T = this.type,
      sim = this.sim,
      s = sim.sys,
      n = T.pods.length,
      y = -0.745;
    round(B.look(grey, 7), 0.452, 0.513, 0.98, 0, -1.26, 0.02, 0.014, 2);
    B.box(0.44, 0.45, 0.5, 0, -1.25, 0.72);
    B.quad([-0.22, -0.75, 0.5], [0.22, -0.75, 0.5], [0.22, -0.715, 0.93], [-0.22, -0.715, 0.93]);
    // Thrust quadrant
    B.look('#24292c', 7).tube([-0.105, y - 0.09, 0.36], [0.105, y - 0.09, 0.36], 0.147, 0.147, 56);
    const arc = (x: number, w2: number, a0: number, a1: number, R: number, c: string, k = 0) => {
      B.look(c, k);
      for (let i = 0; i < 14; i++) {
        const f = (j: number) => a0 + ((a1 - a0) * j) / 14,
          P = (j: number, q: number) => [q, y - 0.09 + Math.cos(f(j)) * R, 0.36 + Math.sin(f(j)) * R];
        B.quad(P(i, x + w2), P(i, x - w2), P(i + 1, x - w2), P(i + 1, x + w2));
      }
    };
    for (const k of [1, -1]) arc(k * 0.098, 0.0012, -0.95, 0.95, 0.1475, '#dfe5e8');
    const w = 0.15 / n;
    for (let i = 0; i < n; i++) {
      const x = (n / 2 - 0.5 - i) * w,
        L = new Shape();
      round(L.look('#aeb5b9', 1), 0.011, 0.075, 0.026, 0, 0.035, 0, 0.004, 1);
      if (A) {
        round(L.look('#dfe2e0', 0), w * 0.86, 0.036, 0.044, 0, 0.1, 0, 0.012, 3);
        round(L.look('#c9cdca', 0), w * 0.5, 0.05, 0.014, 0, 0.075, 0.034, 0.005, 1);
        round(L.look('#b3231a', 0), 0.012, 0.012, 0.006, i ? -w * 0.42 : w * 0.42, 0.112, 0, 0.003, 1);
      } else {
        L.look('#d9d5c4', 0).tube([-w * 0.43, 0.122, 0], [w * 0.43, 0.122, 0], 0.019, 0.019, 22);
        round(L.look('#d9d5c4', 0), 0.02, 0.05, 0.03, 0, 0.075, 0, 0.007, 2);
        round(L.look('#2a2d30', 0), 0.012, 0.07, 0.014, 0, 0.075, 0.034, 0.004, 1);
        L.look('#15181a', 0).tube([0, 0.126, -0.018], [0, 0.128, -0.0215], 0.006, 0.005, 14);
      }
      arc(x, 0.007, -0.95, 0.95, 0.1478, '#030404');
      arc(x, 0.0026, -0.93, 0.93, 0.1482, '#15181a');
      this.lever(
        L,
        [x, y + 0.14, 0.36],
        (m, c) => {
          const v = sim.f.engines[i].lever ?? c.throttle;
          m.makeRotationX(0.72 - v * 1.25 + (c.reverse ? 0.28 : 0)).setPosition(x, y - 0.0, 0.36);
        },
        { tip: `推力桿 ${i + 1}：上下拖曳，或用 Shift／F`, drag: (d) => sim.do('thrust', d), r: 0.045, grab: 'thrust' },
      );
    }
    // Trim wheels, speedbrake, flaps, parking brake
    for (const k of [1, -1]) {
      const W = new Shape()
        .look('#15171a', 0)
        .tube([-0.008, 0, 0], [0.008, 0, 0], 0.103, 0.103, 48)
        .tube([0.008, 0, 0], [0.0095, 0, 0], 0.092, 0.088, 48)
        .tube([-0.0095, 0, 0], [-0.008, 0, 0], 0.088, 0.092, 48);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 6.2832;
        W.look(i % 6 ? '#3a4044' : '#f3f3ec', 0).box(0.018, 0.006, 0.02, 0, Math.cos(a) * 0.106 - 0.003, Math.sin(a) * 0.106);
      }
      this.lever(
        W,
        [k * 0.125, y + 0.06, 0.36],
        (m, c) => m.makeRotationX((c.trim + (sim.f.trimAlpha ?? 0) * 3) * 14).setPosition(k * 0.125, y - 0.01, 0.36),
        { tip: '配平輪：滾輪或 [ ] 鍵', turn: (d) => sim.do('trim', d * 0.02), r: 0.05, id: 'trim' },
      );
    }
    const H = (c: string, wd: number) => {
      const q = new Shape().look('#aeb5b9', 1).box(0.009, 0.08, 0.018);
      round(q.look(c, 0), wd, 0.024, 0.034, 0, 0.076, 0, 0.0095, 3);
      return q;
    };
    B.look('#101213', 0)
      .box(0.014, 0.003, 0.16, 0.165, y + 0.004, 0.02)
      .box(0.014, 0.003, 0.16, -0.165, y + 0.004, 0.02);
    const last = T.flapName.length - 1;
    this.lever(
      H('#dfe3e4', 0.05),
      [0.165, y + 0.08, 0.05],
      (m, c) =>
        m
          .makeRotationX(0.5 - c.spoilers * -1.0 * -1 - (c.armed && !c.spoilers ? -0.12 : 0))
          .setPosition(0.165, y, 0.02 + (c.armed ? 0 : 0)),
      {
        tip: '減速板：點一下預位／解除，滾輪調整角度',
        act: () => sim.do('arm'),
        turn: (d) => sim.do('spoiler', -d * 0.25),
        id: 'spoilers',
        r: 0.045,
      },
    );
    this.lever(
      H('#eceeee', 0.045),
      [-0.165, y + 0.08, 0.02],
      (m) => m.makeRotationX(0.5 - (sim.f.controls.flaps / last) * 1.0).setPosition(-0.165, y, 0.02),
      {
        tip: '襟翼手柄：滾輪或 X／Z 鍵，點一下放下一段',
        act: () => sim.do('flapsDown'),
        turn: (d) => sim.do(d > 0 ? 'flapsUp' : 'flapsDown'),
        id: 'flaps',
        r: 0.045,
      },
    );
    const Q = this.panel(436, 290, { x: 0, y: y + 0.004, z: 0.06, t: 90 }, { bg: this.bg, name: '減速板與襟翼' });
    Q.text(53, 78, 'SPEED BRAKE', 4.6).text(383, 78, 'FLAPS', 4.6);
    ['RET', '1/2', 'FULL'].forEach((t, i) => Q.text(28, 118 + i * 58, t, 5).bar(37, 118 + i * 58, 46, 118 + i * 58));
    T.flapName.forEach((t, i) => Q.text(408, 118 + (i * 116) / last, t, 6).bar(391, 118 + (i * 116) / last, 400, 118 + (i * 116) / last));
    Q.box(96, 96, 244, 70, A ? 'SWITCHING' : 'STAB TRIM / CDU');
    ['ATT HDG', 'AIR DATA', 'EIS DMC', 'ECAM/ND'].forEach((t, i) =>
      Q.knob(128 + i * 60, 136, 10, t, {
        at: () => 0,
        legends: [
          ['CAPT', -52],
          ['F/O', 52],
        ],
      }),
    );
    Q.box(96, 180, 244, 84, 'WX RADAR')
      .knob(136, 224, 11, 'GAIN', { at: () => 0.3 })
      .knob(218, 224, 11, 'MODE', {
        push: () => (s.wxr = !s.wxr),
        at: () => (s.wxr ? 0.7 : -0.7),
        legends: [
          ['OFF', -44],
          ['WX', 44],
        ],
        tip: '氣象雷達',
      })
      .knob(300, 224, 11, 'TILT', { at: () => 0 });
    const P = this.panel(420, 250, { x: 0, y: y + 0.006, z: -0.215, t: 90 }, { bg: this.bg, name: '中央台後段' });
    const onOff = (get) => () => (get() ? ['', '', 'ON', CYAN] : ['', '', '', WHITE]);
    P.box(8, 8, 118, 74, 'RMP 1')
      .lcd(42, 24, 52, 13, () => sim.atc?.freq ?? '118.100')
      .lcd(96, 24, 52, 13, () => sim.atc?.standby ?? '121.500')
      .key(
        68,
        46,
        '',
        () => ['', '', '◄►', WHITE],
        () => sim.do('swapFreq'),
        { w: 14, h: 12, tip: '交換主用與備用頻率' },
      )
      .knob(100, 58, 10, '', { turn: (d) => sim.do('tune', d), at: () => (sim.atc?.dial ?? 0) * 0.3, tip: '調整備用頻率' });
    ['VHF1', 'VHF2', 'VHF3', 'HF1', 'ILS', 'VOR'].forEach((t, i) =>
      P.key(20 + (i % 3) * 17, 62 + ((i / 3) | 0) * 13, '', () => [t, i ? '#9aa4aa' : GREEN], null, { w: 14, h: 9 }),
    );
    P.box(294, 8, 118, 74, 'TRANSPONDER')
      .lcd(353, 24, 60, 13, () => sim.squawk ?? '2000', { c: GREEN })
      .knob(320, 56, 9, 'XPDR', {
        at: () => 0.6,
        legends: [
          ['STBY', -60],
          ['AUTO', 0],
          ['ON', 60],
        ],
      })
      .knob(384, 56, 9, 'TCAS', {
        act: null,
        at: () => (s.tcas ? 0.8 : -0.8),
        push: () => (s.tcas = !s.tcas),
        legends: [
          ['STBY', -60],
          ['TA/RA', 60],
        ],
        tip: 'TCAS 模式',
      })
      .key(
        353,
        56,
        'IDENT',
        () => ['', '', ''],
        () => sim.do('ident'),
        { w: 14, h: 12 },
      );
    P.box(8, 96, 118, 144, A ? 'LIGHTS' : 'AUDIO')
      .knob(34, 122, 9, 'FLOOD LT', {
        turn: (d) => (s.lights.flood = clamp(s.lights.flood - d * 0.1, 0, 1)),
        at: () => s.lights.flood * 4 - 2,
        id: 'flood',
        tip: '泛光燈亮度',
      })
      .knob(66, 122, 9, 'INTEG LT', {
        turn: (d) => (s.lights.panel = clamp(s.lights.panel - d * 0.1, 0, 1)),
        at: () => s.lights.panel * 4 - 2,
        tip: '面板背光亮度',
      });
    for (let i = 0; i < 12; i++)
      P.key(
        22 + (i % 6) * 18,
        160 + ((i / 6) | 0) * 22,
        ['VHF1', 'VHF2', 'VHF3', 'HF1', 'INT', 'CAB', 'VOR1', 'VOR2', 'MKR', 'ILS', 'PA', 'VOICE'][i],
        () => ['', '', ''],
        null,
        { w: 13, h: 9 },
      );
    P.box(294, 96, 118, 144, 'RUDDER TRIM')
      .knob(353, 130, 12, '', {
        at: () => sim.f.controls.yaw * 1.2,
        legends: [
          ['L', -80],
          ['R', 80],
        ],
      })
      .lcd(353, 160, 44, 11, () => `${Math.abs(sim.f.controls.yaw * 5).toFixed(1)} ${sim.f.controls.yaw > 0 ? 'R' : 'L'}`)
      .key(384, 184, 'RESET', () => ['', '', ''], null, { w: 14, h: 11 });
    P.box(140, 96, 140, 144, A ? 'ENG' : 'FUEL CONTROL');
    const fuel = (i: number) => () =>
        sim.f.engines[i].fire ? ['FIRE', RED] : s.master[i] ? ['', '', A ? 'ON' : 'RUN', GREEN] : ['', '', A ? 'OFF' : 'CUTOFF', WHITE],
      g = n === 4 ? 32 : 60;
    for (let i = 0; i < n; i++)
      P.key(210 + (i - (n - 1) / 2) * g, 126, A ? `MASTER ${i + 1}` : `ENG ${i + 1}`, fuel(i), () => sim.do('master', i), {
        id: 'master' + i,
        w: 22,
        h: 20,
        face: '#23282b',
        tip: `發動機 ${i + 1} 燃油開關`,
      });
    P.knob(210, 176, 12, A ? 'ENG MODE' : 'START', {
      push: () => sim.do('mode'),
      turn: () => sim.do('mode'),
      at: () => (s.mode ? 0.9 : 0),
      id: 'mode',
      legends: A
        ? [
            ['CRANK', -52],
            ['NORM', 0],
            ['IGN/START', 56],
          ]
        : [
            ['NORM', 0],
            ['START', 56],
          ],
      tip: '發動機啟動模式',
    });
    P.key(
      210,
      222,
      A ? 'PARK BRK' : 'PARKING BRAKE',
      () => (sim.f.controls.park ? ['', '', 'ON', RED] : ['', '', 'OFF', '#8b969c']),
      () => sim.do('park'),
      { id: 'park', w: 34, h: 15, tip: '停機煞車' },
    );
  }
  fcu(X, A: boolean) {
    // autopilot panel on the glareshield
    const sim = this.sim,
      ap = sim.ap,
      s = sim.sys,
      P = this.panel(
        A ? 340 : 420,
        A ? 62 : 66,
        { x: 0, y: -0.262, z: 0.775, t: 8 },
        {
          bg: A ? '#39444c' : this.type.id === 'B787' ? '#2f3438' : '#5b564a',
          ppm: 4.4,
          name: A ? 'FCU 飛航控制面板' : 'MCP 模式控制面板',
        },
      ),
      on = (f) => () => (f() ? ['', '', '▬▬', GREEN] : ['', '', '', '']),
      spd = () =>
        ap.managed
          ? '---'
          : Math.round(ap.sel.spd / KT)
              .toString()
              .padStart(3, '0'),
      hdg = () =>
        ap.lat === 'HDG' || ap.heldHdg
          ? Math.round(wrap(ap.sel.hdg / DEG))
              .toString()
              .padStart(3, '0')
          : '---',
      alt = () => (Math.round(ap.sel.alt / FT / 100) * 100).toString().padStart(5, '0'),
      vs = () =>
        ap.vert === 'VS'
          ? `${ap.sel.vs < 0 ? '-' : '+'}${Math.abs(Math.round(((ap.sel.vs / FT) * 60) / 100) * 100)
              .toString()
              .padStart(4, '0')}`
          : '-----';
    const K = {
      turn:
        (k: string, m = 1) =>
        (d) =>
          sim.do(k, -d * m),
    };
    if (A) {
      P.text(42, 6, 'SPD', 3.4)
        .lcd(42, 14, 40, 11, () => spd() + (ap.managed ? '●' : ''))
        .knob(42, 40, 9.5, '', {
          turn: K.turn('selSpd'),
          push: () => sim.do('managed'),
          at: () => ap.sel.spd * 0.2,
          tip: '速度：滾輪調整，點一下切換管理速度',
        })
        .text(108, 6, 'HDG', 3.4)
        .lcd(108, 14, 40, 11, () => hdg() + (ap.lat === 'NAV' ? '●' : ''))
        .knob(108, 40, 9.5, '', {
          turn: K.turn('selHdg'),
          push: () => sim.do('navMode'),
          at: () => ap.sel.hdg,
          tip: '航向：滾輪調整，點一下切換 NAV 航路導引',
        })
        .key(
          75,
          52,
          'LOC',
          on(() => ap.loc || ap.lat === 'LOC'),
          () => sim.do('loc'),
          { w: 15, h: 9 },
        )
        .key(
          154,
          26,
          'AP1',
          on(() => ap.on),
          () => sim.do('ap'),
          { w: 15, h: 10, id: 'ap', tip: '自動駕駛' },
        )
        .key(
          178,
          26,
          'AP2',
          on(() => ap.on && ap.appr),
          () => sim.do('ap'),
          { w: 15, h: 10, tip: '自動駕駛' },
        )
        .key(
          166,
          50,
          'A/THR',
          on(() => ap.thr),
          () => sim.do('athr'),
          { w: 15, h: 10, id: 'athr', tip: '自動推力' },
        )
        .text(230, 6, 'ALT', 3.4)
        .lcd(230, 14, 48, 11, () => alt())
        .knob(230, 40, 9.5, '', {
          turn: K.turn('selAlt'),
          push: () => sim.do('altMode'),
          at: () => ap.sel.alt * 0.01,
          tip: '高度：滾輪調整，點一下開始爬升或下降',
        })
        .key(
          264,
          52,
          'EXPED',
          () => ['', '', ''],
          () => sim.do('altMode'),
          { w: 14, h: 9 },
        )
        .text(298, 6, 'V/S', 3.4)
        .lcd(298, 14, 44, 11, () => vs())
        .knob(298, 40, 9.5, '', {
          turn: K.turn('selVs'),
          push: () => sim.do('level'),
          at: () => ap.sel.vs * 0.2,
          tip: '升降率：滾輪調整，點一下改平',
        })
        .key(
          328,
          52,
          'APPR',
          on(() => ap.gs || ap.appr),
          () => sim.do('appr'),
          { w: 15, h: 9, id: 'appr', tip: '進場：攔截左右定位台與下滑道' },
        );
      this.efis(X, P, true);
    } else {
      P.toggle(
        16,
        40,
        'A/T ARM',
        () => ap.thr || ap.armedThr,
        () => sim.do('athr'),
        { id: 'athr' },
      )
        .text(66, 6, 'IAS/MACH', 3.2)
        .lcd(66, 15, 38, 11, () => spd(), { c: '#ffe9c4' })
        .knob(66, 40, 8.5, '', {
          turn: K.turn('selSpd'),
          push: () => sim.do('managed'),
          at: () => ap.sel.spd * 0.2,
          tip: '速度：滾輪調整，點一下切換 VNAV 速度',
        })
        .key(
          38,
          56,
          'N1',
          on(() => ap.vert === 'CLB' && ap.thr),
          () => sim.do('altMode'),
          { w: 13, h: 8 },
        )
        .key(
          94,
          56,
          'LVL CHG',
          on(() => ap.vert === 'CLB' || ap.vert === 'DES'),
          () => sim.do('altMode'),
          { w: 13, h: 8 },
        )
        .key(
          112,
          34,
          'LNAV',
          on(() => ap.lat === 'NAV'),
          () => sim.do('navMode'),
          { w: 13, h: 8, id: 'lnav' },
        )
        .key(
          112,
          54,
          'VNAV',
          on(() => ap.managed),
          () => sim.do('managed'),
          { w: 13, h: 8 },
        )
        .text(158, 6, 'HEADING', 3.2)
        .lcd(
          158,
          15,
          38,
          11,
          () =>
            Math.round(wrap(ap.sel.hdg / DEG))
              .toString()
              .padStart(3, '0'),
          { c: '#ffe9c4' },
        )
        .knob(158, 40, 8.5, '', {
          turn: K.turn('selHdg'),
          push: () => sim.do('hdgMode'),
          at: () => ap.sel.hdg,
          tip: '航向：滾輪調整，點一下使用 HDG SEL',
        })
        .key(
          186,
          56,
          'VOR LOC',
          on(() => ap.loc || ap.lat === 'LOC'),
          () => sim.do('loc'),
          { w: 13, h: 8 },
        )
        .key(
          206,
          56,
          'APP',
          on(() => ap.gs || ap.appr),
          () => sim.do('appr'),
          { w: 13, h: 8, id: 'appr' },
        )
        .text(242, 6, 'ALTITUDE', 3.2)
        .lcd(242, 15, 46, 11, () => alt(), { c: '#ffe9c4' })
        .knob(242, 40, 8.5, '', {
          turn: K.turn('selAlt'),
          push: () => sim.do('altMode'),
          at: () => ap.sel.alt * 0.01,
          tip: '高度：滾輪調整',
        })
        .key(
          270,
          56,
          'ALT HLD',
          on(() => ap.vert === 'ALT' && ap.on),
          () => sim.do('level'),
          { w: 13, h: 8 },
        )
        .text(302, 6, 'VERT SPEED', 3.2)
        .lcd(302, 15, 42, 11, () => vs(), { c: '#ffe9c4' })
        .knob(302, 40, 8.5, '', { turn: K.turn('selVs'), push: () => sim.do('level'), at: () => ap.sel.vs * 0.2, tip: '升降率' })
        .key(
          334,
          56,
          'V/S',
          on(() => ap.vert === 'VS'),
          () => sim.do('selVs', 0),
          { w: 13, h: 8 },
        )
        .text(376, 6, 'A/P ENGAGE', 3.2)
        .key(
          364,
          24,
          'CMD A',
          on(() => ap.on),
          () => sim.do('ap'),
          { w: 17, h: 11, id: 'ap' },
        )
        .key(
          390,
          24,
          'CMD B',
          on(() => ap.on && ap.appr),
          () => sim.do('ap'),
          { w: 17, h: 11 },
        )
        .key(
          377,
          48,
          'DISENGAGE',
          () => ['', '', '▬▬▬', '#8b9094'],
          () => sim.do('apOff'),
          { w: 42, h: 9, tip: '解除自動駕駛' },
        )
        .toggle(
          410,
          42,
          'F/D',
          () => ap.fd,
          () => (ap.fd = !ap.fd),
          { id: 'fd' },
        );
      this.efis(X, P, false);
    }
  }
  efis(X, P0: Panel, A: boolean) {
    const sim = this.sim,
      s = sim.sys,
      b = A ? '#39444c' : P0.bg;
    for (const k of [1, -1]) {
      const P = this.panel(168, 60, { x: k * X(A ? 0.27 : 0.31), y: -0.262, z: 0.772, t: 8 }, { bg: b, ppm: 4.4, name: 'EFIS 顯示控制' }),
        lit = (f) => () => (f() ? ['', '', '▬', GREEN] : ['', '', '', '']),
        R = [5, 10, 20, 40, 80, 160];
      P.lcd(24, 14, 34, 11, () => (s.std ? 'STD' : `${s.baro}`)).knob(24, 40, 9, '', {
        turn: (d) => sim.do('baro', -d),
        push: () => sim.do('std'),
        at: () => s.baro * 0.2,
        id: 'baro',
        tip: '氣壓撥定：滾輪調整，點一下 STD',
      });
      [
        ['CSTR', 'cstr'],
        ['WXR', 'wxr'],
        ['TERR', 'terr'],
        ['TCAS', 'tcas'],
      ].forEach(([t, f], i) =>
        P.key(
          56 + i * 15.5,
          14,
          t,
          lit(() => s[f]),
          () => (s[f] = !s[f]),
          { w: 12, h: 8, tip: `導航顯示器：${t}` },
        ),
      );
      P.knob(72, 42, 8.5, '', {
        push: () => sim.do('ndMode'),
        turn: () => sim.do('ndMode'),
        at: () => (s.ndMode === 'ROSE' ? -0.7 : 0.4),
        legends: [
          ['ROSE', -44],
          ['ARC', 30],
        ],
        tip: '導航顯示模式',
      })
        .knob(112, 42, 8.5, '', {
          turn: (d) => (s.range = R[clamp(R.indexOf(s.range) + (d > 0 ? 1 : -1), 0, 5)]),
          at: () => R.indexOf(s.range) * 0.5 - 1.2,
          legends: [
            ['5', -68],
            ['20', -11],
            ['80', 46],
            ['160', 75],
          ],
          tip: '導航顯示範圍',
        })
        .key(
          140,
          32,
          'FD',
          lit(() => sim.ap.fd),
          () => (sim.ap.fd = !sim.ap.fd),
          { w: 12, h: 8, id: k > 0 ? 'fd' : undefined },
        )
        .key(
          140,
          50,
          A ? 'LS' : 'MINS',
          lit(() => !!sim.ap.ils),
          () => sim.do('ls'),
          { w: 12, h: 8 },
        )
        .key(
          158,
          18,
          '',
          () => (sim.sys.alerts.some((a) => a[0] === 3) && !sim.sys.quiet ? ['MASTER', RED, 'WARN', RED] : ['', '', '', '']),
          () => (sim.sys.quiet = true),
          { w: 15, h: 12, tip: '主警告' },
        )
        .key(
          158,
          42,
          '',
          () => (sim.sys.alerts.some((a) => a[0] === 2) && !sim.sys.quiet ? ['MASTER', AMBER, 'CAUT', AMBER] : ['', '', '', '']),
          () => (sim.sys.quiet = true),
          { w: 15, h: 12, tip: '主注意' },
        );
    }
  }
  gearPanel(x: number, y: number, z: number, t: number, A: boolean) {
    const sim = this.sim,
      f = () => sim.f,
      P = this.panel(A ? 96 : 104, 196, { x, y, z, t }, { bg: this.bg, name: '起落架與自動煞車' }),
      lamp = (i: number) => () => {
        const g = f().gear;
        return g > 0.95 ? ['▼', GREEN] : g < 0.05 ? ['', ''] : ['UNLK', RED];
      };
    P.box(4, 8, 88, 40, 'LDG GEAR');
    [22, 48, 74].forEach((q, i) => P.key(q, 28, '', lamp(i), null, { w: 20, h: 18 }));
    P.box(4, 60, 88, 34, 'AUTO BRK');
    [
      ['LO', 1],
      ['MED', 2],
      ['MAX', 3],
    ].forEach(([n, v], i) =>
      P.key(
        20 + i * 28,
        78,
        '',
        () => (f().controls.auto === v ? [n, WHITE, 'ON', CYAN] : [n, '#8f9aa0']),
        () => sim.do('autobrake', v as any),
        { w: 22, h: 16, id: 'autobrake', tip: '自動煞車 ' + n },
      ),
    );
    P.key(24, 116, 'BRK FAN', () => ['', '', ''], null, { w: 18, h: 14 }).key(70, 116, 'A/SKID', () => ['', '', 'ON', WHITE], null, {
      w: 22,
      h: 14,
    });
    this.screen(
      x + 0.022,
      y - 0.052,
      z - 0.052 * Math.tan(t * DEG) * 0 + 0.0 - 0.016,
      t,
      0.04,
      0.04,
      128,
      (g: CanvasRenderingContext2D, s: Sim) => {
        g.fillStyle = '#05070a';
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = '#e8e8e2';
        g.font = '700 26px "B612 Mono", monospace';
        g.textAlign = 'center';
        const m = s.minuteOfDay;
        g.fillText(`${String(((m / 60) | 0) % 24).padStart(2, '0')}:${String((m % 60) | 0).padStart(2, '0')}`, 64, 46);
        g.fillStyle = '#58d6ff';
        g.fillText(String(s.sys.minutes | 0).padStart(3, '0'), 64, 90);
      },
      { rate: 20 },
    );
    {
      const B = this.body;
      B.look('#050606', 0).box(0.014, 0.085, 0.004, x - 0.026, y - 0.088, z - 0.004);
    }
    const L = new Shape();
    round(L.look('#b7bdc0', 1), 0.012, 0.012, 0.07, 0, -0.006, -0.035, 0.004, 1);
    L.look('#17191a', 0)
      .wheel(0, 0, -0.08, 0.0195, 0.013, 28)
      .look('#c8cdcf', 1)
      .wheel(0, 0, -0.08, 0.0115, 0.0145, 20)
      .look('#b3231a', 0)
      .wheel(0, 0, -0.08, 0.004, 0.0155, 12);
    this.lever(
      L,
      [x - 0.026, y - 0.045, z - 0.06],
      (m, c) => m.makeRotationX(c.gear ? -0.42 : 0.42).setPosition(x - 0.026, y - 0.045, z - 0.005),
      { tip: '起落架手柄（G）', act: () => sim.do('gear'), id: 'gear', r: 0.04 },
    );
  }
  duo(a, b) {
    return (g, s, w: number, h: number) => {
      g.fillStyle = I.C.back;
      g.fillRect(0, 0, w, h);
      const k = w / 1024,
        y = (h - 512 * k) / 2;
      for (const [f, x] of [
        [a, 0],
        [b, w / 2],
      ]) {
        g.save();
        g.beginPath();
        g.rect(x, 0, w / 2, h);
        g.clip();
        g.translate(x, y);
        g.scale(k, k);
        f(g, s);
        g.restore();
      }
      g.fillStyle = '#30383d';
      g.fillRect(w / 2 - 1, 0, 2, h);
    };
  }
  sq(fn) {
    return (g: CanvasRenderingContext2D, s: Sim, w: number, h: number) => {
      g.save();
      g.fillStyle = I.C.back;
      g.fillRect(0, 0, w, h);
      const k = Math.min(w, h) / 512;
      g.translate((w - 512 * k) / 2, (h - 512 * k) / 2);
      g.scale(k, k);
      fn(g, s);
      g.restore();
    };
  }
  mcduUnit(x: number, y: number, z: number, t: number, small = 1) {
    const sim = this.sim,
      s = sim.sys,
      P = this.panel(146, 226, { x, y, z, t }, { bg: '#4a555c', ppm: 3.8, name: '飛行管理電腦' });
    P.plate(12, 8, 122, 96, '#101214');
    instrumentsSystems.MCDU.forEach((n, i) =>
      P.key(
        18 + (i % 5) * 27,
        116 + ((i / 5) | 0) * 13,
        '',
        () => [n, WHITE],
        () => {
          s.mcdu = n;
        },
        { w: 24, h: 10, face: '#23282b', tip: `飛行管理電腦：${n}` },
      ),
    );
    [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].forEach((c, i) =>
      P.key(
        62 + (i % 6) * 14,
        146 + ((i / 6) | 0) * 15,
        '',
        () => [c, WHITE],
        () => sim.do('scratch', c as any),
        { w: 11, h: 11, face: '#23282b', tip: c },
      ),
    );
    [...'1234567890.'].forEach((c, i) =>
      P.key(
        14 + (i % 3) * 14,
        146 + ((i / 3) | 0) * 15,
        '',
        () => [c, WHITE],
        () => sim.do('scratch', c as any),
        { w: 11, h: 11, face: '#23282b', tip: c },
      ),
    );
    P.key(
      48,
      191,
      '',
      () => ['CLR', AMBER],
      () => sim.do('scratch', null),
      { w: 18, h: 11, face: '#23282b', tip: '清除' },
    );
    for (let i = 0; i < 6; i++)
      for (const q of [5.5, 140.5])
        P.key(
          q,
          26 + i * 13,
          '',
          () => ['–', WHITE],
          () => sim.do('lsk', i),
          { w: 7, h: 7, face: '#23282b', tip: s.mcdu === 'F-PLN' ? '直飛這個航點' : '選擇' },
        );
    const c = Math.cos(t * DEG),
      q = Math.sin(t * DEG);
    const off = 0.057;
    this.screen(
      x,
      y + off * c + 0.003 * q,
      z + off * q - 0.003 * c,
      t,
      0.104,
      0.086,
      400,
      (g: CanvasRenderingContext2D, m, w: number, h: number) => {
        g.save();
        g.scale(w / 400, h / 340);
        I.mcdu(g, m);
        if (m.scratch) {
          g.fillStyle = '#fff';
          g.font = '600 18px "B612 Mono", monospace';
          g.textAlign = 'left';
          g.fillText(m.scratch, 12, 330);
        }
        g.restore();
      },
      { rate: 10, bezel: '#101214' },
    );
  }
  airbus(X, bg: string, mz: number, t: number) {
    const sim = this.sim,
      s = sim.sys,
      id = this.type.id,
      y = -0.452,
      dz = (yy: number) => mz + (yy + 0.51) * Math.tan(t * DEG),
      S0 = (x: number, yy: number, w: number, h: number, px: number, f, o: { rate: number; ring?: any }) =>
        this.screen(x, yy, dz(yy) - 0.012, t, w, h, px, f, o),
      pf = this.sq(I.pfdAirbus),
      nd = this.sq((g: CanvasRenderingContext2D, m) => I.navigation(g, m)),
      ew = this.sq(I.ewd),
      sd = this.sq(instrumentsSystems.systemPage);
    this.fcu(X, true);
    if (id === 'A320') {
      for (const k of [1, -1]) {
        S0(k * X(0.655), y, 0.186, 0.186, 512, pf, { rate: k > 0 ? 1 : 3 });
        S0(k * X(0.455), y, 0.186, 0.186, 512, nd, { rate: k > 0 ? 3 : 7 });
      }
      S0(0.085, y, 0.186, 0.186, 512, ew, { rate: 4 });
      S0(0.085, -0.657, 0.186, 0.186, 512, sd, { rate: 6 });
      S0(-0.105, y + 0.03, 0.085, 0.085, 256, (g, m) => I.standby(g, m), { rate: 4 });
      this.gearPanel(-0.225, y - 0.005, dz(y) - 0.012, t, true);
    } else if (id === 'A350') {
      const map = (g, m, w, h) => instrumentsMap.chart(g, m, w, h, { radius: m.sys.range * 926, up: m.f.heading });
      for (const k of [1, -1]) {
        S0(k * X(0.76), y, 0.25, 0.175, 640, map, { rate: 12 });
        S0(
          k * X(0.45),
          y,
          0.33,
          0.185,
          1024,
          this.duo(I.pfdAirbus, (g, m) => I.navigation(g, m)),
          { rate: k > 0 ? 1 : 5 },
        );
      }
      S0(0, y, 0.33, 0.185, 1024, this.duo(I.ewd, instrumentsSystems.systemPage), { rate: 5 });
      S0(
        0,
        -0.655,
        0.33,
        0.185,
        1024,
        this.duo(
          (g, m) => this.page(g, m, 'F-PLN'),
          (g, m) => this.page(g, m, 'PERF'),
        ),
        { rate: 14 },
      );
      this.gearPanel(-0.245, y - 0.2, dz(y - 0.2) - 0.012, t, true);
      S0(0.235, y - 0.2, 0.085, 0.085, 256, (g, m) => I.standby(g, m), { rate: 4 });
    } else {
      for (const k of [1, -1]) {
        S0(k * X(0.66), y, 0.16, 0.2, 512, this.tall(I.pfdAirbus), { rate: k > 0 ? 1 : 3 });
        S0(
          k * X(0.475),
          y,
          0.16,
          0.2,
          512,
          this.tall(
            (g, m) => I.navigation(g, m),
            (g, m, w, h) => this.vsd(g, m, w, h),
          ),
          { rate: k > 0 ? 3 : 7 },
        );
        S0(
          k * 0.185,
          -0.66,
          0.16,
          0.19,
          512,
          this.tall((g, m) => this.page(g, m, k > 0 ? 'F-PLN' : 'PERF')),
          { rate: 14 },
        );
      }
      S0(0.09, y, 0.16, 0.2, 512, this.tall(I.ewd), { rate: 4 });
      S0(0, -0.66, 0.16, 0.19, 512, this.tall(instrumentsSystems.systemPage), { rate: 6 });
      S0(-0.1, y + 0.05, 0.085, 0.085, 256, (g, m) => I.standby(g, m), { rate: 4 });
      this.gearPanel(-0.245, y - 0.01, dz(y) - 0.012, t, true);
    }
    if (id === 'A320') {
      this.mcduUnit(0.108, -0.726, 0.745, 84);
      this.mcduUnit(-0.108, -0.726, 0.745, 84);
    } else this.keyboard();
    this.ecam();
    this.overheadAirbus(X, bg);
  }
  tall(top, extra?) {
    return (g: CanvasRenderingContext2D, s: Sim, w: number, h: number) => {
      g.save();
      g.fillStyle = I.C.back;
      g.fillRect(0, 0, w, h);
      g.save();
      g.scale(w / 512, w / 512);
      top(g, s);
      g.restore();
      if (extra) {
        g.translate(0, w);
        extra(g, s, w, h - w);
      } else {
        g.fillStyle = '#04070a';
      }
      g.restore();
    };
  }
  page(g: CanvasRenderingContext2D, m, p: string) {
    g.save();
    g.fillStyle = I.C.back;
    g.fillRect(0, 0, 512, 512);
    g.translate(20, 40);
    g.scale(1.18, 1.18);
    I.mcdu(g, m, p);
    g.restore();
  }
  /** Vertical profile under the map. */
  vsd(g: CanvasRenderingContext2D, m, w: number, h: number) {
    const { f, plan } = m,
      R = m.sys.range * 1852,
      top = Math.max(1500, f.altitude * 1.5);
    g.fillStyle = '#04070a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#7a5a26';
    g.beginPath();
    g.moveTo(40, h);
    for (let i = 0; i <= 40; i++) {
      const d = (i / 40) * R,
        q = m.terrain.ground(f.p[0] + Math.sin(f.track) * d, f.p[2] - Math.cos(f.track) * d);
      g.lineTo(40 + (i / 40) * (w - 48), h - 6 - (q / top) * (h - 14));
    }
    g.lineTo(w - 8, h);
    g.fill();
    g.strokeStyle = I.C.green;
    g.lineWidth = 2;
    const y = h - 6 - (f.altitude / top) * (h - 14);
    g.beginPath();
    g.moveTo(40, y);
    g.lineTo(w - 8, y - ((Math.tan(f.path) * R) / top) * (h - 14));
    g.stroke();
    g.fillStyle = I.C.yellow;
    g.fillRect(34, y - 3, 12, 6);
  }
  /** Trip, weather and fuel page of the side displays. */
  brief(g: CanvasRenderingContext2D, m, w: number, h: number) {
    tablet(g, m, w, h);
  }
  ecam() {
    const s = this.sim.sys,
      sim = this.sim,
      P = this.panel(300, 66, { x: 0, y: -0.738, z: 0.575, t: 84 }, { bg: this.bg, name: 'ECAM 控制面板' });
    P.key(
      22,
      34,
      'T.O\nCONFIG',
      () => ['', '', ''],
      () => sim.do('toConfig'),
      { w: 18, h: 13 },
    );
    I.PAGES.forEach((n, i) =>
      P.key(
        56 + (i % 6) * 30,
        18 + ((i / 6) | 0) * 24,
        '',
        () => [n, s.page === n && !s.auto ? GREEN : WHITE],
        () => {
          if (s.page === n && !s.auto) s.auto = true;
          else {
            s.auto = false;
            s.page = n;
          }
        },
        { w: 25, h: 15, tip: `系統頁：${n}` },
      ),
    );
    P.key(
      236,
      18,
      '',
      () => ['CLR', WHITE],
      () => (s.quiet = true),
      { w: 20, h: 15 },
    )
      .key(
        264,
        18,
        '',
        () => ['STS', WHITE],
        () => (s.auto = true),
        { w: 20, h: 15, tip: '自動選頁' },
      )
      .key(
        236,
        42,
        '',
        () => ['RCL', WHITE],
        () => (s.quiet = false),
        { w: 20, h: 15 },
      )
      .key(
        264,
        42,
        '',
        () => ['ALL', WHITE],
        () => {
          s.auto = false;
          s.page = I.PAGES[(I.PAGES.indexOf(s.page) + 1) % 12];
        },
        { w: 20, h: 15, tip: '下一頁系統頁' },
      );
  }
  overheadAirbus(X, bg: string) {
    const sim = this.sim,
      s = sim.sys,
      L = s.lights,
      n = this.type.pods.length,
      P = this.panel(660, 760, { x: 0, y: 0.4, z: 0.14, t: -78 }, { bg, ppm: 3.4, name: '頂板' }),
      key = (x: number, y: number, l: string, get, act, o: { off?: boolean; on?: any; c?: any; id?: string } = {}) =>
        P.key(
          x,
          y,
          l,
          () => {
            const v = get();
            return o.off ? (v ? ['', '', ''] : ['', '', 'OFF', WHITE]) : v ? ['', '', o.on ?? 'ON', o.c ?? CYAN] : ['', '', ''];
          },
          act,
          o,
        ),
      flip = (o: Systems, k: string) => () => {
        o[k] = !o[k];
        sim.click?.();
      };
    // Top of the panel is furthest aft. Left column
    P.box(8, 330, 150, 100, 'ADIRS')
      .knob(38, 372, 10, 'IR1', {
        push: flip(s, 'irsOn'),
        at: () => (s.irsOn ? 0 : -0.9),
        legends: [
          ['OFF', -52],
          ['NAV', 0],
          ['ATT', 52],
        ],
        id: 'irs',
        tip: '慣性導航',
      })
      .knob(83, 372, 10, 'IR3', {
        push: flip(s, 'irsOn'),
        at: () => (s.irsOn ? 0 : -0.9),
        legends: [
          ['OFF', -52],
          ['NAV', 0],
          ['ATT', 52],
        ],
        tip: '慣性導航',
      })
      .knob(128, 372, 10, 'IR2', {
        push: flip(s, 'irsOn'),
        at: () => (s.irsOn ? 0 : -0.9),
        legends: [
          ['OFF', -52],
          ['NAV', 0],
          ['ATT', 52],
        ],
        tip: '慣性導航',
      });
    [38, 83, 128].forEach((x, i) =>
      P.key(x, 412, `ADR${[1, 3, 2][i]}`, () => (s.irs < 1 && s.irsOn ? ['ALIGN', WHITE] : ['', '', '']), null, { h: 14 }),
    );
    P.box(8, 440, 150, 42, 'FLT CTL');
    ['ELAC 1', 'SEC 1', 'FAC 1'].forEach((t, i) => key(36 + i * 47, 464, t, () => true, null, { off: true }));
    P.box(8, 492, 70, 42, 'EVAC')
      .key(
        43,
        516,
        'COMMAND',
        () => ['', '', ''],
        () => (sim.sound.alarm('Evacuate, evacuate', 3), sim.note('已發出撤離指令')),
        { guard: true },
      )
      .box(88, 492, 70, 42, 'EMER ELEC')
      .key(123, 516, 'RAT & EMER', () => ['', '', ''], null, { guard: true });
    P.box(8, 544, 150, 42, 'GPWS');
    ['TERR', 'SYS', 'G/S', 'FLAP'].forEach((t, i) => key(28 + i * 36, 568, t, () => true, null, { off: true }));
    P.box(8, 596, 70, 42, 'RCDR')
      .key(43, 620, 'GND CTL', () => ['', '', 'ON', CYAN], null)
      .box(88, 596, 70, 42, 'OXYGEN')
      .key(123, 620, 'MASK MAN ON', () => ['', '', ''], null, { guard: true });
    P.box(8, 648, 150, 42, 'CALLS');
    ['MECH', 'ALL', 'FWD', 'AFT'].forEach((t, i) =>
      P.key(
        28 + i * 36,
        672,
        t,
        () => ['', '', ''],
        () => sim.do('chime'),
        { tip: '呼叫客艙' },
      ),
    );
    P.box(8, 700, 150, 50, 'WIPER')
      .knob(46, 728, 11, '', {
        push: () => (s.wipers = (s.wipers + 1) % 3),
        turn: () => (s.wipers = (s.wipers + 1) % 3),
        at: () => [-0.9, 0, 0.9][s.wipers],
        legends: [
          ['OFF', -52],
          ['SLOW', 0],
          ['FAST', 52],
        ],
        id: 'wiper',
        tip: '雨刷',
      })
      .key(118, 728, 'RAIN RPLNT', () => ['', '', ''], null);
    // Centre column, front (bottom) to back
    P.box(168, 700, 324, 50, 'EXT LT');
    [
      ['STROBE', 'strobe'],
      ['BEACON', 'beacon'],
      ['WING', 'wing'],
      ['NAV & LOGO', 'nav'],
      ['RWY TURN\nOFF', 'taxi'],
      ['LAND', 'landing'],
      ['NOSE', 'taxi'],
    ].forEach(([t, k], i) =>
      P.toggle(192 + i * 46, 730, t, () => L[k], flip(L, k), { id: i === 6 ? 'taxi' : k, tip: t.replace('\n', ' ') }),
    );
    P.box(502, 700, 150, 50, 'INT LT / SIGNS');
    P.toggle(
      526,
      730,
      'DOME',
      () => L.dome,
      () => (L.dome = L.dome ? 0 : 1),
      { tip: '艙頂燈' },
    )
      .toggle(
        560,
        730,
        'SEAT\nBELTS',
        () => s.belts,
        () => {
          s.belts = !s.belts;
          sim.do('chime');
        },
        { id: 'belts', tip: '安全帶指示燈' },
      )
      .toggle(594, 730, 'NO\nSMOKING', () => s.smoke, flip(s, 'smoke'))
      .toggle(630, 730, 'EMER\nEXIT LT', () => true, null);
    P.box(168, 648, 100, 42, 'APU')
      .key(
        196,
        672,
        'MASTER SW',
        () => (s.apuMaster ? ['', '', 'ON', CYAN] : ['', '', '']),
        () => {
          s.apuMaster = !s.apuMaster;
        },
        { id: 'apuMaster' },
      )
      .key(
        240,
        672,
        'START',
        () => [s.apu > 0.95 ? 'AVAIL' : '', GREEN, s.apuStart && s.apu < 0.95 ? 'ON' : '', CYAN],
        () => {
          if (s.apuMaster) s.apuStart = true;
          else sim.note?.('先打開 APU MASTER');
        },
        { id: 'apuStart' },
      );
    P.box(278, 648, 214, 42, 'ANTI ICE').key(304, 672, 'WING', () => (s.wingIce ? ['', '', 'ON', CYAN] : ['', '', '']), flip(s, 'wingIce'));
    for (let i = 0; i < n; i++)
      P.key(
        338 + i * (n === 4 ? 26 : 34),
        672,
        `ENG ${i + 1}`,
        () => (s.engIce[i] ? ['', '', 'ON', CYAN] : ['', '', '']),
        () => (s.engIce[i] = !s.engIce[i]),
        { id: 'engIce' },
      );
    P.key(468, 672, 'PROBE HEAT', () => (s.probe ? ['', '', 'ON', CYAN] : ['', '', 'AUTO', WHITE]), flip(s, 'probe'), { id: 'pitot' });
    P.box(168, 544, 324, 94, 'AIR COND');
    key(
      200,
      572,
      'PACK 1',
      () => s.packs[0],
      () => (s.packs[0] = !s.packs[0]),
      { off: true, id: 'packs' },
    );
    key(
      460,
      572,
      'PACK 2',
      () => s.packs[1],
      () => (s.packs[1] = !s.packs[1]),
      { off: true },
    );
    P.key(330, 572, 'APU BLEED', () => (s.apuBleed ? ['', '', 'ON', CYAN] : ['', '', '']), flip(s, 'apuBleed'), { id: 'apuBleed' });
    for (let i = 0; i < n; i++)
      key(
        330 + (i - (n - 1) / 2) * (n === 4 ? 56 : 180),
        618,
        `ENG ${i + 1} BLEED`,
        () => s.bleed[i],
        () => (s.bleed[i] = !s.bleed[i]),
        { off: true },
      );
    ['COCKPIT', 'FWD CABIN', 'AFT CABIN'].forEach((t, i) =>
      P.knob(255 + i * 0 + (i - 0) * 0 + [0, 40, 150][i], 578, 7.5, t, {
        at: () => 0,
        legends: [
          ['COLD', -58],
          ['HOT', 58],
        ],
      }),
    );
    P.key(330, 618, 'X BLEED', () => ['', '', 'AUTO', WHITE], null);
    P.box(168, 440, 324, 94, 'ELEC')
      .key(200, 468, 'BAT 1', () => (s.bat ? ['', '', ''] : ['', '', 'OFF', WHITE]), flip(s, 'bat'), { id: 'bat' })
      .lcd(240, 468, 26, 10, () => (s.dc ? (s.ac ? '28.0' : '25.6') : ''), { c: '#ffd48a' })
      .key(280, 468, 'BAT 2', () => (s.bat ? ['', '', ''] : ['', '', 'OFF', WHITE]), flip(s, 'bat'));
    key(330, 468, 'AC ESS FEED', () => true, null, { off: true });
    P.key(380, 468, 'GALLEY', () => ['', '', ''], null).key(
      440,
      468,
      'EXT PWR',
      () => (s.ext ? ['', '', 'ON', CYAN] : s.extAvail && sim.f.onGround ? ['AVAIL', GREEN] : ['', '', '']),
      () => {
        if (sim.f.onGround) s.ext = !s.ext;
      },
      { id: 'ext' },
    );
    for (let i = 0; i < n; i++)
      key(
        330 + (i - (n - 1) / 2) * (n === 4 ? 46 : 130) - (n === 4 ? 0 : 0),
        514,
        `GEN ${i + 1}`,
        () => s.gen[i],
        () => (s.gen[i] = !s.gen[i]),
        { off: true, id: 'gen' },
      );
    if (n === 2) key(330, 514, 'APU GEN', () => s.apuGen, flip(s, 'apuGen'), { off: true });
    else key(470, 514, 'APU GEN', () => s.apuGen, flip(s, 'apuGen'), { off: true });
    P.box(168, 388, 324, 42, 'FUEL');
    for (let i = 0; i < 6; i++)
      key(
        196 + i * 53,
        412,
        ['L TK PUMP 1', 'L TK PUMP 2', 'CTR PUMP 1', 'CTR PUMP 2', 'R TK PUMP 1', 'R TK PUMP 2'][i],
        () => s.pumps[i < 3 ? 0 : s.pumps.length - 1],
        () => {
          const v = !s.pumps[0];
          s.pumps.fill(v);
        },
        { off: true, id: i ? undefined : 'pumps' },
      );
    P.box(168, 330, 324, 48, 'HYD');
    ['ENG 1 PUMP', 'ELEC PUMP', 'PTU', 'ELEC PUMP', 'ENG 2 PUMP'].forEach((t, i) =>
      key(
        200 + i * 65,
        358,
        t,
        () => s.hyd[i % 3],
        () => (s.hyd[i % 3] = !s.hyd[i % 3]),
        { off: true },
      ),
    );
    P.box(168, 256, 324, 64, 'ENG FIRE');
    for (let i = 0; i < n; i++) {
      const x = 330 + (i - (n - 1) / 2) * (n === 4 ? 78 : 190);
      P.key(
        x,
        286,
        `ENG ${i + 1}`,
        () => (sim.f.engines[i].fire ? ['FIRE', '#fff'] : ['PUSH', '#e9b3ae']),
        () => {
          s.fired[i] = true;
          s.master[i] = false;
          sim.note?.(`發動機 ${i + 1} 滅火手柄已按下`);
        },
        { w: 30, h: 22, face: sim.f.engines[i]?.fire ? '#ff2a1c' : '#7d1d16', guard: true, tip: `發動機 ${i + 1} 滅火` },
      ).key(
        x,
        311,
        '',
        () => ['AGENT', s.fired[i] ? AMBER : '#5b6468'],
        () => (s.fail['fire' + (i + 1)] = false),
        { w: 22, h: 9 },
      );
    }
    if (n === 2)
      P.key(
        330,
        286,
        'APU',
        () => ['PUSH', '#e9b3ae'],
        () => (s.apuMaster = false),
        { w: 30, h: 22, face: '#7d1d16', guard: true },
      );
    // Right column
    P.box(502, 330, 150, 100, 'CABIN PRESS')
      .knob(540, 380, 11, 'LDG ELEV', {
        at: () => -1.4,
        legends: [
          ['AUTO', -70],
          ['4', 0],
          ['14', 70],
        ],
      })
      .key(616, 368, 'MODE SEL', () => ['', '', 'AUTO', WHITE], null)
      .key(616, 410, 'DITCHING', () => ['', '', ''], null, { guard: true });
    P.box(502, 440, 150, 42, 'CARGO HEAT');
    key(540, 464, 'AFT ISOL', () => true, null, { off: true });
    key(610, 464, 'HOT AIR', () => true, null, { off: true });
    P.box(502, 492, 150, 42, 'VENTILATION');
    ['BLOWER', 'EXTRACT', 'CAB FANS'].forEach((t, i) => key(528 + i * 48, 516, t, () => true, null, { off: true }));
    P.box(502, 544, 150, 42, 'FLT CTL');
    ['ELAC 2', 'SEC 2', 'SEC 3', 'FAC 2'].forEach((t, i) => key(522 + i * 37, 568, t, () => true, null, { off: true }));
    P.box(502, 596, 150, 42, 'CARGO SMOKE');
    ['FWD AGENT', 'AFT AGENT'].forEach((t, i) => P.key(540 + i * 70, 620, t, () => ['', '', ''], null, { guard: true }));
    P.box(502, 648, 150, 42, 'ENG MAN START');
    for (let i = 0; i < 2; i++) P.key(540 + i * 70, 672, `ENG ${i + 1}`, () => ['', '', ''], null, { guard: true });
    // Circuit breakers behind
    P.plate(8, 8, 644, 238, '#2f3b43');
    for (let j = 0; j < 9; j++)
      for (let i = 0; i < 38; i++)
        P.marks.push({ k: 'plate', x: 16 + i * 16.8, y: 18 + j * 25, w: 7, h: 7, c: (i * 7 + j * 3) % 11 ? '#14181a' : '#3a6f4a' });
  }
  boeing(X, bg: string, mz: number, t: number) {
    const sim = this.sim,
      s = sim.sys,
      id = this.type.id,
      y = -0.452,
      dz = (yy: number) => mz + (yy + 0.51) * Math.tan(t * DEG),
      S0 = (x: number, yy: number, w: number, h: number, px: number, f, o: { rate: number; ring?: any }) =>
        this.screen(x, yy, dz(yy) - 0.012, t, w, h, px, f, o);
    this.fcu(X, false);
    const nd = (g: CanvasRenderingContext2D, m) => I.navigation(g, m);
    if (id === 'B787') {
      for (const k of [1, -1]) {
        S0(
          k * 0.605,
          y - 0.005,
          0.33,
          0.21,
          1024,
          this.duo(I.pfdBoeing, (g, m) => this.clockPage(g, m)),
          { rate: k > 0 ? 1 : 5 },
        );
        S0(
          k * 0.255,
          y - 0.005,
          0.33,
          0.21,
          1024,
          k > 0 ? this.duo(nd, instrumentsSystems.eicas) : this.duo(instrumentsSystems.eicas, nd),
          { rate: k > 0 ? 3 : 7 },
        );
      }
      S0(0, y + 0.045, 0.09, 0.09, 256, (g, m) => I.standby(g, m), { rate: 4 });
      this.screen(
        0,
        -0.665,
        0.83,
        42,
        0.33,
        0.2,
        1024,
        this.duo((g, m) => this.page(g, m, m.sys.mcdu ?? 'F-PLN'), instrumentsSystems.systemPage),
        { rate: 10 },
      );
      this.gearPanel(-0.02, y - 0.1, dz(y - 0.1) - 0.012, t, false);
      this.keyboard();
    } else {
      for (const k of [1, -1]) {
        S0(k * X(0.68), y, 0.188, 0.188, 512, this.sq(I.pfdBoeing), { rate: k > 0 ? 1 : 3 });
        S0(k * X(0.475), y, 0.188, 0.188, 512, this.sq(nd), { rate: k > 0 ? 3 : 7 });
      }
      S0(0.16, y, 0.188, 0.188, 512, this.sq(instrumentsSystems.eicas), { rate: 4 });
      this.screen(0, -0.66, 0.885, 34, 0.17, 0.16, 512, this.sq(instrumentsSystems.systemPage), { rate: 6 });
      S0(0.02, y + 0.03, 0.082, 0.082, 256, (g, m) => I.standby(g, m), { rate: 4 });
      this.gearPanel(-0.12, y - 0.005, dz(y) - 0.012, t, false);
      S0(
        -0.245,
        y,
        0.1,
        0.1,
        256,
        (g, m) => {
          g.fillStyle = '#04070a';
          g.fillRect(0, 0, 256, 256);
          const q = m.f,
            c = '#f2f4f5';
          g.strokeStyle = c;
          g.lineWidth = 4;
          g.beginPath();
          g.arc(128, 128, 90, 0, 7);
          g.stroke();
          g.fillStyle = c;
          g.font = '700 20px Arial';
          g.textAlign = 'center';
          q.type.flapName.forEach((n, i) => {
            const a = -2.6 + i * 0.85;
            g.fillText(n, 128 + Math.sin(a) * 66, 134 - Math.cos(a) * 66);
          });
          const a = -2.6 + q.flap * 0.85;
          g.lineWidth = 6;
          g.beginPath();
          g.moveTo(128, 128);
          g.lineTo(128 + Math.sin(a) * 82, 128 - Math.cos(a) * 82);
          g.stroke();
          g.fillText('FLAPS', 128, 170);
        },
        { rate: 5 },
      );
      this.mcduUnit(0.108, -0.726, 0.745, 84);
      this.mcduUnit(-0.108, -0.726, 0.745, 84);
    }
    this.overheadBoeing(X, bg);
  }
  clockPage(g: CanvasRenderingContext2D, m) {
    const { f } = m;
    g.fillStyle = I.C.back;
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = I.C.white;
    g.textAlign = 'left';
    g.font = '600 22px "B612 Mono", monospace';
    [
      ['FLT', m.callsign ?? ''],
      ['TAIL', 'B-' + f.type.icao],
      ['XPDR', m.squawk ?? '2000'],
      ['TIME', instrumentsSystems.clock(m)],
      ['DEST', m.plan ? m.plan.to.icao : '----'],
      ['DIST', m.plan ? `${(m.plan.left(f) / 1852).toFixed(0)} NM` : '---'],
      ['COM', m.atc?.freq ?? '118.100'],
    ].forEach(([a, b], i) => {
      g.fillStyle = I.C.cyan;
      g.fillText(a, 40, 60 + i * 44);
      g.fillStyle = I.C.white;
      g.fillText(b, 170, 60 + i * 44);
    });
    g.fillStyle = I.C.cyan;
    g.fillText('ATC COMM', 40, 390);
    g.fillStyle = I.C.green;
    g.font = '600 17px "B612 Mono", monospace';
    (m.atc?.last ?? 'NO UPLINK')
      .match(/.{1,40}(\s|$)/g)
      ?.slice(0, 4)
      .forEach((l, i: number) => g.fillText(l, 40, 420 + i * 22));
  }
  keyboard() {
    const sim = this.sim,
      s = sim.sys,
      P = this.panel(
        300,
        150,
        { x: 0, y: -0.724, z: this.type.maker === 'airbus' ? 0.72 : 0.62, t: 84 },
        { bg: '#2d3236', name: '多功能鍵盤' },
      );
    instrumentsSystems.MCDU.forEach((n, i) =>
      P.key(
        26 + i * 41,
        18,
        '',
        () => [n, WHITE],
        () => (s.mcdu = n),
        { w: 36, h: 15 },
      ),
    );
    I.PAGES.forEach((n, i) =>
      P.key(
        22 + (i % 6) * 51,
        44 + ((i / 6) | 0) * 20,
        '',
        () => [n, s.page === n && !s.auto ? GREEN : WHITE],
        () => {
          s.auto = false;
          s.page = n;
        },
        { w: 44, h: 14, tip: `系統頁：${n}` },
      ),
    );
    [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].forEach((c, i) =>
      P.key(
        18 + (i % 18) * 15.5,
        90 + ((i / 18) | 0) * 18,
        '',
        () => [c, WHITE],
        () => sim.do('scratch', c as any),
        { w: 12, h: 12, tip: c },
      ),
    );
    P.key(
      150,
      134,
      '',
      () => ['CLR', AMBER],
      () => sim.do('scratch', null),
      { w: 40, h: 12 },
    );
  }
  overheadBoeing(X, bg: string) {
    const sim = this.sim,
      s = sim.sys,
      L = s.lights,
      n = 2,
      new7 = this.type.id === 'B787',
      P = this.panel(660, 760, { x: 0, y: 0.4, z: 0.14, t: -78 }, { bg, ppm: 3.4, name: '頂板' }),
      flip = (o: Systems, k: string) => () => {
        o[k] = !o[k];
      },
      lampRow = (x: number, y: number, list) => list.forEach(([t, f], i: number) => P.lamp(x + i * 32, y, 28, 9, t, f)),
      SW = (x: number, y: number, l: string, get, act, o: any = {}) =>
        new7
          ? P.key(x, y, l, () => (get() ? ['', '', o.on ?? 'ON', WHITE] : ['', '', 'OFF', AMBER]), act, o)
          : P.toggle(x, y, l, get, act, o);
    P.box(8, 256, 150, 94, 'FLT CONTROL');
    lampRow(34, 276, [
      ['LOW PRESS', () => !sim.f.powered],
      ['FEEL DIFF', () => false],
      ['MACH TRIM', () => false],
      ['YAW DAMP', () => false],
    ]);
    SW(40, 318, 'FLT CTL A', () => true, null);
    SW(83, 318, 'FLT CTL B', () => true, null);
    SW(126, 318, 'YAW DAMPER', () => true, null);
    P.box(8, 362, 150, 128, 'FUEL');
    P.lcd(83, 386, 50, 12, () => `${Math.round(sim.f.fuel / 100) * 100}`, { c: '#ffe9c4' }).text(83, 397, 'KG TOTAL', 2.6);
    lampRow(34, 412, [
      ['LOW PRESS', () => !s.pumps[0]],
      ['ENG VLV', () => !s.master[0]],
      ['SPAR VLV', () => !s.master[1]],
      ['LOW PRESS', () => !s.pumps[1]],
    ]);
    ['1 AFT', '1 FWD', 'CTR L', 'CTR R', '2 FWD', '2 AFT'].forEach((t, i) =>
      SW(
        20 + i * 25,
        460,
        t,
        () => s.pumps[i < 3 ? 0 : 1],
        () => s.pumps.fill(!s.pumps[0]),
        { id: i ? undefined : 'pumps', tip: '燃油泵 ' + t, w: 15 },
      ),
    );
    P.box(168, 256, 160, 234, 'ELECTRICAL')
      .lcd(220, 278, 34, 11, () => (s.dc ? (s.ac ? '28' : '25') : ''), { c: GREEN })
      .lcd(276, 278, 34, 11, () => (s.ac ? '115' : s.dc ? '0' : ''), { c: GREEN })
      .text(220, 288, 'DC VOLTS', 2.6)
      .text(276, 288, 'AC VOLTS', 2.6);
    SW(196, 326, 'BAT', () => s.bat, flip(s, 'bat'), { id: 'bat', tip: '電瓶' });
    SW(
      248,
      326,
      'GRD PWR',
      () => s.ext,
      () => {
        if (sim.f.onGround) s.ext = !s.ext;
      },
      { id: 'ext', tip: '地面電源' },
    );
    SW(300, 326, 'CAB/UTIL', () => true, null);
    P.lamp(248, 352, 46, 9, 'GRD POWER AVAILABLE', () => s.extAvail && sim.f.onGround && s.dc, '#6fb7ff');
    lampRow(200, 376, [
      ['SOURCE OFF', () => !s.ac],
      ['GEN OFF', () => !sim.f.engines[0].run],
      ['GEN OFF', () => !sim.f.engines[1].run],
      ['APU GEN', () => s.apu > 0.95 && !s.apuGen],
    ]);
    SW(
      196,
      414,
      'GEN 1',
      () => s.gen[0],
      () => (s.gen[0] = !s.gen[0]),
      { id: 'gen' },
    );
    SW(230, 414, 'APU GEN', () => s.apuGen, flip(s, 'apuGen'));
    SW(265, 414, 'APU GEN', () => s.apuGen, flip(s, 'apuGen'));
    SW(
      300,
      414,
      'GEN 2',
      () => s.gen[1],
      () => (s.gen[1] = !s.gen[1]),
    );
    P.knob(248, 464, 9, 'L WIPER', {
      push: () => (s.wipers = (s.wipers + 1) % 3),
      at: () => [-0.9, 0, 0.9][s.wipers],
      legends: [
        ['PARK', -52],
        ['LOW', 0],
        ['HIGH', 52],
      ],
      id: 'wiper',
      tip: '雨刷',
    });
    P.box(338, 256, 150, 234, 'ANTI-ICE / HYD');
    for (let i = 0; i < 4; i++) SW(358 + i * 36, 288, 'WINDOW\nHEAT', () => true, null);
    SW(364, 334, 'PROBE\nHEAT A', () => s.probe, flip(s, 'probe'), { id: 'pitot' });
    SW(406, 334, 'PROBE\nHEAT B', () => s.probe, flip(s, 'probe'));
    SW(452, 334, 'WING\nANTI-ICE', () => s.wingIce, flip(s, 'wingIce'));
    for (let i = 0; i < n; i++)
      SW(
        376 + i * 74,
        382,
        `ENG ${i + 1}\nANTI-ICE`,
        () => s.engIce[i],
        () => (s.engIce[i] = !s.engIce[i]),
        { id: 'engIce' },
      );
    lampRow(362, 410, [
      ['LOW PRESS', () => !sim.f.engines[0].run],
      ['LOW PRESS', () => !s.hyd[0]],
      ['LOW PRESS', () => !s.hyd[0]],
      ['LOW PRESS', () => !sim.f.engines[1].run],
    ]);
    ['ENG 1', 'ELEC 2', 'ELEC 1', 'ENG 2'].forEach((t, i) =>
      SW(
        358 + i * 36,
        450,
        t,
        () => s.hyd[i % 3],
        () => (s.hyd[i % 3] = !s.hyd[i % 3]),
        { tip: '液壓泵 ' + t },
      ),
    );
    P.box(498, 256, 154, 234, 'AIR CONDITIONING')
      .knob(524, 290, 8, 'CONT CAB', { at: () => 0 })
      .knob(575, 290, 8, 'FWD CAB', { at: () => 0 })
      .knob(626, 290, 8, 'AFT CAB', { at: () => 0 });
    SW(
      524,
      340,
      'L PACK',
      () => s.packs[0],
      () => (s.packs[0] = !s.packs[0]),
      { id: 'packs' },
    );
    SW(575, 340, 'ISOLATION\nVALVE', () => true, null);
    SW(
      626,
      340,
      'R PACK',
      () => s.packs[1],
      () => (s.packs[1] = !s.packs[1]),
    );
    SW(
      524,
      392,
      'BLEED 1',
      () => s.bleed[0],
      () => (s.bleed[0] = !s.bleed[0]),
    );
    SW(575, 392, 'APU BLEED', () => s.apuBleed, flip(s, 'apuBleed'), { id: 'apuBleed' });
    SW(
      626,
      392,
      'BLEED 2',
      () => s.bleed[1],
      () => (s.bleed[1] = !s.bleed[1]),
    );
    P.lcd(545, 440, 48, 11, () => `${Math.round(sim.plan?.cruise / FT / 100 || 0) * 100}`, { c: '#ffe9c4' })
      .lcd(612, 440, 40, 11, () => '00050', { c: '#ffe9c4' })
      .text(545, 450, 'FLT ALT', 2.6)
      .text(612, 450, 'LAND ALT', 2.6)
      .knob(575, 472, 8, '', {
        at: () => 0,
        legends: [
          ['AUTO', -40],
          ['MAN', 40],
        ],
      });
    P.box(8, 502, 320, 74, 'IRS');
    SW(60, 540, 'IRS L', () => s.irsOn, flip(s, 'irsOn'), { id: 'irs', on: 'NAV' });
    SW(120, 540, 'IRS R', () => s.irsOn, flip(s, 'irsOn'), { on: 'NAV' });
    P.lamp(200, 526, 40, 11, 'ALIGN', () => s.irsOn && s.irs < 1, '#ffffff').lcd(
      260,
      540,
      90,
      14,
      () => (s.irs >= 1 ? 'ALIGNED' : s.irsOn ? `${Math.ceil((1 - s.irs) * 7)} MIN` : ''),
      { c: GREEN },
    );
    P.box(338, 502, 314, 74, 'ENGINE FIRE');
    for (let i = 0; i < n; i++)
      P.key(
        420 + i * 150,
        540,
        `ENG ${i + 1}`,
        () => (sim.f.engines[i].fire ? ['FIRE', '#fff'] : ['PULL', '#e9b3ae']),
        () => {
          s.fired[i] = true;
          s.master[i] = false;
          s.fail['fire' + (i + 1)] = false;
        },
        { w: 40, h: 24, face: '#7d1d16', guard: true, tip: `發動機 ${i + 1} 滅火手柄` },
      );
    P.box(8, 588, 320, 74, 'APU / SIGNS');
    SW(
      44,
      626,
      'APU',
      () => s.apuMaster,
      () => {
        s.apuMaster = !s.apuMaster;
        if (s.apuMaster) s.apuStart = true;
      },
      { id: 'apuMaster', tip: 'APU 開關' },
    );
    P.key(
      94,
      626,
      'APU START',
      () => [s.apu > 0.95 ? 'RUN' : '', GREEN, s.apuStart && s.apu < 0.95 ? 'START' : '', CYAN],
      () => {
        s.apuMaster = s.apuStart = true;
      },
      { id: 'apuStart' },
    ).lcd(142, 626, 34, 12, () => `${Math.round(s.apu * 100)}%`, { c: GREEN });
    SW(200, 626, 'NO\nSMOKING', () => s.smoke, flip(s, 'smoke'));
    SW(
      244,
      626,
      'FASTEN\nBELTS',
      () => s.belts,
      () => {
        s.belts = !s.belts;
        sim.do('chime');
      },
      { id: 'belts' },
    );
    P.key(
      296,
      626,
      'ATTEND',
      () => ['', '', ''],
      () => sim.do('chime'),
    );
    P.box(338, 588, 314, 74, 'ENGINE START');
    for (let i = 0; i < n; i++)
      P.knob(400 + i * 190, 630, 13, `ENG ${i + 1}`, {
        push: () => {
          s.mode = 1;
          if (!sim.f.engines[i].run) {
            s.starting[i] = !s.starting[i];
          }
        },
        at: () => (s.starting[i] ? -0.9 : 0),
        legends: [
          ['GRD', -52],
          ['OFF', 0],
          ['FLT', 52],
        ],
        id: i ? undefined : 'mode',
        tip: `發動機 ${i + 1} 起動機`,
      });
    P.text(495, 622, 'IGNITION\nBOTH', 3);
    P.box(8, 674, 644, 76, 'LIGHTS');
    [
      ['LANDING L', 'landing'],
      ['LANDING R', 'landing'],
      ['RUNWAY\nTURNOFF', 'taxi'],
      ['TAXI', 'taxi'],
      ['LOGO', 'logo'],
      ['POSITION', 'nav'],
      ['STROBE', 'strobe'],
      ['ANTI\nCOLLISION', 'beacon'],
      ['WING', 'wing'],
      ['WHEEL\nWELL', 'wing'],
    ].forEach(([t, k], i) =>
      SW(46 + i * 58, 716, t, () => L[k], flip(L, k), { id: i === 1 || i === 2 || i === 9 ? undefined : k, tip: t.replace('\n', ' ') }),
    );
    SW(
      626,
      716,
      'DOME',
      () => L.dome,
      () => (L.dome = L.dome ? 0 : 1),
    );
    P.plate(8, 8, 644, 236, '#39352c');
    for (let j = 0; j < 9; j++)
      for (let i = 0; i < 38; i++) P.marks.push({ k: 'plate', x: 16 + i * 16.8, y: 18 + j * 25, w: 7, h: 7, c: '#141414' });
  }

  // ---------- light aircraft ----------
  cessna() {
    const B = this.body,
      sim = this.sim,
      s = sim.sys,
      L = s.lights,
      grey = '#24272a',
      tan = '#8f8878',
      POST = '#6c6b66',
      SILL = '#54534f';
    this.bg = '#2f3336';
    this.wide = 1;
    const sill = [
        [0, -0.17, 0.92],
        [0.42, -0.17, 0.72],
        [0.53, -0.17, 0.42],
        [0.54, -0.17, -0.6],
        [0.5, -0.17, -1.4],
      ],
      roof = [
        [0, 0.32, 0.18],
        [0.36, 0.32, 0.12],
        [0.47, 0.32, 0.03],
        [0.47, 0.33, -0.55],
        [0.42, 0.29, -1.28],
      ];
    for (const k of [1, -1]) {
      const f = (p: number[]) => [p[0] * k, p[1], p[2]],
        q = (a: number[], b: number[], c: number[], d: number[]) => (k > 0 ? B.quad(a, b, c, d) : B.quad(b, a, d, c));
      B.look(tan, 7);
      for (let i = 1; i < 4; i++)
        q([sill[i][0] * k, -1.1, sill[i][2]], [sill[i + 1][0] * k, -1.1, sill[i + 1][2]], f(sill[i + 1]), f(sill[i]));
      for (let i = 0; i < 4; i++) q(f(roof[i]), f(roof[i + 1]), [0, 0.36, roof[i + 1][2] - 0.05], [0, 0.36, roof[i][2] - 0.05]);
      this.post(f(sill[2]), f(roof[2]), 0.022, 0.035, POST, k);
      this.post(f(sill[3]), f(roof[3]), 0.04, 0.03, POST, k);
      B.look(SILL, 4)
        .tube(f(sill[2]), f(sill[3]), 0.02, 0.02, 14)
        .look('#a9a79f', 7)
        .tube(f(roof[2]), f(roof[3]), 0.022, 0.022, 10)
        .look('#2a2d2f', 0)
        .box(0.05, 0.03, 0.2, k * 0.5, -0.36, 0.05)
        .tube([k * 0.5, -0.3, 0.3], [k * 0.44, -0.3, 0.3], 0.01, 0.01, 8);
      this.seat(k * 0.27, -0.42);
      const Y = new Shape().look('#8b9296', 1).tube([0, 0, 0.2], [0, 0, 0.01], 0.012, 0.012, 14);
      Y.look('#17191b', 4);
      for (const e of [1, -1])
        pipe(
          Y,
          [
            [0, -0.004, 0],
            [e * 0.055, -0.006, 0],
            [e * 0.105, 0.004, 0],
            [e * 0.128, 0.045, -0.004],
            [e * 0.13, 0.095, -0.008],
          ],
          0.0135,
          { sides: 14, steps: 5 },
        );
      round(Y, 0.085, 0.06, 0.036, 0, -0.034, -0.004, 0.013, 3);
      Y.look('#b3231a', 0).tube([-0.13, 0.1, -0.014], [-0.13, 0.1, -0.024], 0.006, 0.005, 12);
      Y.look('#dfe3e4', 0).box(0.045, 0.012, 0.001, 0, -0.01, -0.0225);
      this.lever(Y, [k * 0.27, -0.44, 0.3], (m, c) => m.makeRotationZ(c.roll * 1.1).setPosition(k * 0.27, -0.455, 0.42 - c.pitch * 0.07), {
        tip: '操縱盤：用鍵盤 WASD 或搖桿操作',
        r: 0.08,
      });
      for (const e of [-0.08, 0.08]) B.look('#4a5054', 1).box(0.07, 0.12, 0.015, k * 0.27 + e, -0.95, 0.72);
    }
    B.look('#1d2022', 4)
      .quad([0.42, -0.175, 0.74], [-0.42, -0.175, 0.74], [-0.46, -0.155, 0.53], [0.46, -0.155, 0.53])
      .quad([0.46, -0.155, 0.53], [-0.46, -0.155, 0.53], [-0.46, -0.18, 0.525], [0.46, -0.18, 0.525])
      .look(grey, 0)
      .box(1.02, 0.42, 0.02, 0, -0.6, 0.6)
      .box(0.18, 0.5, 0.12, 0, -1.1, 0.52)
      .look('#24282a', 4)
      .box(1.08, 0.03, 2.2, 0, -1.12, -0.3)
      .look(tan, 7)
      .box(1.04, 0.94, 0.04, 0, -1.1, -1.41);
    for (const k of [1, -1]) this.post([k * 0.5, -0.17, -1.4], [k * 0.42, 0.29, -1.28], 0.045, 0.03, POST, k);
    B.look('#a9a79f', 7)
      .tube([0.5, -0.165, -1.4], [-0.5, -0.165, -1.4], 0.024, 0.024, 10)
      .tube([0.43, 0.3, -1.28], [0, 0.345, -1.33], 0.032, 0.032, 10)
      .tube([-0.43, 0.3, -1.28], [0, 0.345, -1.33], 0.032, 0.032, 10);
    this.compass(0, -0.125, 0.575);
    B.look('#2b2f31', 4).box(1.1, 0.92, 0.03, 0, -1.12, 0.98).look('#24282a', 4).box(1.08, 0.03, 1.3, 0, -1.13, 0.4);
    for (const k of [1, -1])
      B.look(tan, 7)
        .quad([k * 0.42, -1.1, 0.72], [k * 0.53, -1.1, 0.42], [k * 0.53, -0.17, 0.42], [k * 0.42, -0.17, 0.72])
        .quad([k * 0.42, -1.1, 0.98], [k * 0.42, -1.1, 0.72], [k * 0.42, -0.17, 0.72], [k * 0.42, -0.17, 0.98]);
    // Padded coaming, door furniture, air vents, visors and the lining overhead
    {
      const lip = [
        [0.5, -0.17, 0.5],
        [0.44, -0.158, 0.527],
        [0, -0.155, 0.53],
        [-0.44, -0.158, 0.527],
        [-0.5, -0.17, 0.5],
      ];
      for (let i = 0; i < 4; i++) B.look('#17191a', 4).tube(lip[i], lip[i + 1], 0.016, 0.016, 14);
      const panes = [],
        tint = [];
      for (const k of [1, -1]) {
        const f = (p: number[]) => [p[0] * k, p[1], p[2]];
        for (let i = 0; i < 4; i++) {
          if (i !== 1) panes.push([f(sill[i]), f(sill[i + 1]), f(roof[i + 1]), f(roof[i])]);
          B.look('#101213', 0)
            .tube(f(sill[i]), f(sill[i + 1]), 0.009, 0.009, 8)
            .tube(f(roof[i]), f(roof[i + 1]), 0.009, 0.009, 8);
        }
        tint.push([
          [k * 0.1, 0.31, 0.14],
          [k * 0.36, 0.31, 0.08],
          [k * 0.36, 0.2, 0.13],
          [k * 0.1, 0.2, 0.19],
        ]);
        B.look('#9aa1a4', 1).tube([k * 0.08, 0.312, 0.142], [k * 0.38, 0.312, 0.078], 0.004, 0.004, 8);
        round(B.look('#2b2f31', 4), 0.04, 0.045, 0.34, k * 0.505, -0.44, 0.0, 0.015, 2);
        pipe(
          B.look('#c3c8ca', 1),
          [
            [k * 0.52, -0.3, 0.12],
            [k * 0.485, -0.3, 0.1],
            [k * 0.485, -0.3, 0.0],
            [k * 0.52, -0.3, -0.02],
          ],
          0.007,
        );
        round(B.look(tan, 7), 0.016, 0.3, 0.6, k * 0.532, -0.92, -0.05, 0.008, 1);
        round(B.look('#2b2f31', 4), 0.03, 0.17, 0.42, k * 0.522, -0.93, -0.05, 0.012, 2);
        B.push(k * 0.455, 0.262, 0.1, -k * 0.5, -0.3);
        B.look('#23272a', 0)
          .lathe(
            [
              [0, 0.026],
              [-0.014, 0.026],
              [-0.018, 0.02],
              [-0.004, 0.015],
            ],
            18,
          )
          .look('#08090a', 0)
          .tube([0, 0, -0.002], [0, 0, -0.004], 0.018, 0.018, 16)
          .pop();
        round(B.look('#17191b', 0), 0.03, 0.03, 0.02, k * 0.1, 0.33, -0.12, 0.008, 1);
      }
      glazing(this, panes, tint);
      round(B.look('#d8d4c6', 7), 0.24, 0.02, 0.5, 0, 0.335, -0.2, 0.009, 1);
      round(B.look('#efe9d2', 0), 0.05, 0.012, 0.05, 0, 0.326, -0.1, 0.006, 1);
    }
    const cowl = [
        [0.7, 0.475, -0.168],
        [0.98, 0.472, -0.138],
        [1.3, 0.46, -0.145],
        [1.75, 0.43, -0.18],
        [1.98, 0.36, -0.25],
      ],
      arc = 28,
      C = (c: number[], q: number) => {
        const a = (Math.PI * q) / arc;
        return [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6 * c[1], c[2] - 0.12 + Math.sin(a) ** 0.6 * 0.12, c[0]];
      },
      N = (i, q) => {
        const o = V(...C(cowl[i], Math.min(arc, q + 0.5))).sub(V(...C(cowl[i], Math.max(0, q - 0.5)))),
          l = V(...C(cowl[Math.min(4, i + 1)], q)).sub(V(...C(cowl[Math.max(0, i - 1)], q)));
        return l.cross(o).normalize().multiplyScalar(1).toArray();
      };
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < arc; j++) {
        B.look('#90918e', 0);
        const f = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ];
        for (const k of [0, 1, 2, 0, 2, 3]) {
          const n = N(...(f[k] as [any, any])),
            up = n[1] < 0 ? -1 : 1;
          B.v(...(C(cowl[f[k][0]], f[k][1]) as [any, any, any, any, any]), n[0] * up, n[1] * up, n[2] * up);
        }
      }
    for (const q of [6, 14, 22])
      for (let i = 0; i < 4; i++) {
        const p = C(cowl[i], q),
          e = C(cowl[i + 1], q);
        B.look('#6f7270', 0).tube(p, e, 0.0022, 0.0022, 6);
        if (q !== 14)
          for (let j = 0; j < 3; j++) {
            const t = (j + 0.5) / 3,
              x = mix(p[0], e[0], t) * 0.95,
              y = mix(p[1], e[1], t) + 0.002,
              z = mix(p[2], e[2], t);
            B.look('#8a8e90', 1).tube([x, y, z], [x, y + 0.004, z], 0.007, 0.005, 10);
          }
      }
    for (const k of [1, -1]) this.highWing(k);
    this.trim172(sill, roof);
    c172(this);
  }

  /** Screws down the posts, a lined sill with its lock pin, and the seams and fasteners of the cowl. */
  trim172(sill: number[][], roof: number[][]) {
    const B = this.body;
    for (const k of [1, -1]) {
      for (const [i, n, d] of [
        [2, 6, 0.024],
        [3, 6, 0.032],
      ])
        for (let j = 0; j < n; j++) {
          const t = (j + 0.7) / (n + 0.4),
            a = sill[i],
            b = roof[i],
            x = mix(a[0], b[0], t) - d,
            z = mix(a[2], b[2], t);
          B.look('#5d5f60', 1).tube([k * x, mix(a[1], b[1], t), z], [k * (x - 0.003), mix(a[1], b[1], t), z], 0.0036, 0.003, 10);
        }
      // Arm rest ledge under the window, then the pull-up lock pin
      round(B.look('#6d6b65', 4), 0.034, 0.022, 0.86, k * 0.512, -0.212, -0.1, 0.008, 2);
      B.look('#c3c8ca', 1).tube([k * 0.512, -0.19, -0.42], [k * 0.512, -0.158, -0.42], 0.005, 0.006, 12);
      B.look('#2a2d2f', 0).tube([k * 0.5, -0.172, 0.38], [k * 0.5, -0.172, -0.56], 0.004, 0.004, 6);
      // Shoulder belt from the door post
      pipe(
        B.look('#1c1e20', 4),
        [
          [k * 0.455, 0.27, -0.55],
          [k * 0.44, 0.05, -0.56],
          [k * 0.45, -0.3, -0.58],
          [k * 0.47, -0.62, -0.5],
        ],
        0.007,
        { sides: 8 },
      );
      round(B.look('#aab0b3', 1), 0.03, 0.045, 0.014, k * 0.45, 0.25, -0.55, 0.005, 1);
    }
  }
  /** Strut-braced wing as seen from the seats: ribs, control gaps, corrugated flap and aileron, plates and strut cuffs. */
  highWing(k: number) {
    const B = this.body,
      W = '#e6e6e1',
      lead = (x: number) => 0.12 - (x - 0.5) * 0.0245,
      rear = (x: number) => -1.45 + (x - 0.5) * 0.082,
      lift = (x: number) => (x - 0.5) * 0.0163;
    const low = (x: number, c: number): number[] => [
        k * x,
        0.38 + lift(x) + 0.06 * Math.max(0, 1 - c / 0.09) ** 2.2 + 0.055 * c ** 2,
        mix(lead(x), rear(x), c),
      ],
      top = (x: number, c: number): number[] => [
        k * x,
        0.44 + lift(x) + 0.075 * Math.min(1, Math.sqrt(c / 0.22)) * (1 - 0.95 * Math.max(0, (c - 0.3) / 0.7) ** 1.4),
        mix(lead(x), rear(x), c),
      ];
    const patch = (f: (x: number, c: number) => number[], x0: number, x1: number, c0: number, c1: number) =>
      k > 0 ? B.quad(f(x0, c0), f(x1, c0), f(x1, c1), f(x0, c1)) : B.quad(f(x1, c0), f(x0, c0), f(x0, c1), f(x1, c1));
    const C = [0, 0.012, 0.03, 0.055, 0.09, 0.2, 0.4, 0.6, 0.715];
    B.look(W, 0);
    for (let i = 0; i < C.length - 1; i++) {
      patch(low, 0.5, 5.4, C[i], C[i + 1]);
      patch(top, 0.5, 5.4, C[i], C[i + 1]);
    }
    patch(top, 0.5, 5.4, 0.715, 1);
    const under = (x: number, c: number, d = 0.0012) => {
        const p = low(x, c);
        p[1] -= d;
        return p;
      },
      seam = (x0: number, c0: number, x1: number, c1: number, c = '#9c9d9a', r = 0.0016) => {
        const n = Math.abs(c1 - c0) > 0.1 ? 4 : 1;
        for (let i = 0; i < n; i++)
          B.look(c, 0).tube(
            under(mix(x0, x1, i / n), mix(c0, c1, i / n), 0),
            under(mix(x0, x1, (i + 1) / n), mix(c0, c1, (i + 1) / n), 0),
            r,
            r,
            5,
          );
      };
    // Flap inboard, aileron outboard, each behind a dark gap
    for (const [x0, x1] of [
      [0.56, 2.72],
      [2.75, 5.2],
    ]) {
      B.look('#1f2224', 0);
      patch(low, x0 - 0.02, x1 + 0.02, 0.715, 0.727);
      B.look(W, 0);
      patch(low, x0, x1, 0.727, 0.8);
      patch(low, x0, x1, 0.8, 0.9);
      patch(low, x0, x1, 0.9, 1);
      for (let x = x0 + 0.06; x < x1 - 0.03; x += 0.082)
        B.look('#d9d9d4', 0).tube(under(x, 0.745, -0.002), under(x, 0.985, -0.002), 0.0075, 0.005, 7);
    }
    for (const x of [0.62, 1.05, 1.5, 1.95, 2.35, 2.8, 3.25, 3.7, 4.15, 4.6, 5.05]) seam(x, 0.05, x, 0.71);
    for (const c of [0.1, 0.34]) seam(0.5, c, 5.4, c);
    for (let x = 0.66; x < 5.3; x += 0.09)
      for (const c of [0.106, 0.346]) B.look('#c4c5c1', 0).tube(under(x, c, 0), under(x, c, 0.0014), 0.0035, 0.002, 6);
    for (const x of [1.28, 2.1, 3.0, 3.95, 4.8]) {
      B.look('#cfcfca', 0).tube(under(x, 0.53, 0), under(x, 0.53, 0.003), 0.066, 0.064, 24);
      for (let a = 0; a < 6; a++) {
        const p = under(x + Math.cos(a * 1.047) * 0.054, 0.53, 0.003);
        p[2] += Math.sin(a * 1.047) * 0.054;
        B.look('#83878a', 1).tube(p, [p[0], p[1] - 0.0015, p[2]], 0.004, 0.003, 8);
      }
    }
    // Flap tracks, tie-down ring, tank vent
    for (const x of [0.95, 2.35]) round(B.look('#d5d5d0', 0), 0.03, 0.05, 0.3, k * x, low(x, 0.72)[1] - 0.045, low(x, 0.72)[2], 0.01, 1);
    B.look('#8f969a', 1).tube(under(2.72, 0.3, 0), under(2.72, 0.3, 0.05), 0.006, 0.006, 8);
    if (k > 0)
      pipe(
        B.look('#a9afb2', 1),
        [under(2.45, 0.3, 0), under(2.45, 0.3, 0.05), [2.45, under(2.45, 0.3, 0.07)[1], low(2.45, 0.3)[2] + 0.05]],
        0.008,
        { sides: 10 },
      );
    // Streamlined strut with cuffs at both ends
    const a = V(k * 0.56, -0.95, -0.1),
      b = V(...(under(2.5, 0.37, -0.01) as [number, number, number])),
      at = (t: number, u: number, s = 1) => {
        const p = a.clone().lerp(b, t),
          q = u * 2 * Math.PI,
          z = Math.cos(q) * 0.066 * s - 0.012 * s,
          y = Math.sin(q) * 0.021 * s * (1 + 0.45 * Math.cos(q)),
          n = V(-(b.y - a.y) * k, (b.x - a.x) * k, 0).normalize();
        return [p.x + n.x * y, p.y + n.y * y, p.z + z];
      };
    const tube = (t0: number, t1: number, s0: number, s1: number, c: string) => {
      B.look(c, 0);
      for (let i = 0; i < 20; i++) B.quad(at(t0, i / 20, s0), at(t0, (i + 1) / 20, s0), at(t1, (i + 1) / 20, s1), at(t1, i / 20, s1));
    };
    tube(0, 1, 1, 1, W);
    tube(0.0, 0.05, 1.45, 1.35, '#d9d9d4');
    tube(0.05, 0.065, 1.35, 1.02, '#d9d9d4');
    tube(0.925, 0.94, 1.02, 1.3, '#d9d9d4');
    tube(0.94, 1.0, 1.3, 1.6, '#d9d9d4');
  }

  // ---------- running ----------
  finish() {
    const cells = [this.body];
    this.mesh(this.body);
    this.body = null;
    for (const p of this.panels) {
      p.draw();
      p.sig = p.signature();
      p.tex = texture(p.cv, { flipY: true, anisotropy: this.aniso });
      const B = new Shape();
      p.shape(B);
      cells.push(B);
      p.mesh = this.mesh(B, p.tex);
    }
    this.flips = this.mesh(this.toggles());
    this.beat = 0;
    this.u.uVox.value = filled(cells, this.solid, ...(this.grid ?? []));
    this.glassMesh = null;
  }
  /** Toggle bats and selector grips, rebuilt when one of them moves. */
  toggles() {
    const B = new Shape();
    for (const p of this.panels)
      for (const o of p.items) {
        const x = (o.x - p.w / 2) / 1000,
          y = (p.h / 2 - o.y) / 1000;
        if (o.k === 'toggle') {
          B.push(0, 0, 0);
          B.m.multiply(p.m);
          const a = o.get() ? 0.42 : -0.42,
            z = (o.z ?? 0) + 0.003,
            L = (t: number) => [x, y + Math.sin(a) * t, z + Math.cos(a) * t];
          if (o.dark) {
            B.look('#4a4f52', 1)
              .tube(L(0), L(0.011), 0.0019, 0.0021, 10)
              .look('#26292b', 1)
              .tube(L(0.011), L(0.019), 0.0028, 0.0034, 12)
              .tube(L(0.019), L(0.0205), 0.0034, 0.002, 12);
            if (o.grip) round(B.look('#2c2f31', 0), 0.014, 0.009, 0.006, x, L(0.018)[1] - 0.0045, L(0.018)[2], 0.002, 1);
          } else
            B.look('#d5d9db', 1)
              .tube(L(0), L(0.0135), 0.0018, 0.0027, 12)
              .tube(L(0.0135), L(0.0175), 0.0027, 0.0031, 12)
              .tube(L(0.0175), L(0.0192), 0.0031, 0.0018, 12);
          B.pop();
        } else if (o.k === 'knob' && o.bar) {
          const r = o.r / 1000,
            c = o.c ?? '#2c3134',
            h = Math.min(0.018, r * 1.7) + (o.z ?? 0);
          B.push(0, 0, 0);
          B.m
            .multiply(p.m)
            .multiply(new THREE.Matrix4().makeTranslation(x, y, h))
            .multiply(new THREE.Matrix4().makeRotationZ(-o.at()));
          round(B.look(c, 0), r * 0.62, r * (o.bar === 2 ? 2.35 : 2.05), 0.011, 0, -r * 1.02, 0.004, 0.0022, 2);
          B.look(o.c ? '#15181a' : '#f3f3ec', 0).box(0.0012, r * 0.95, 0.0004, 0, r * 0.05, 0.0096);
          B.pop();
        }
      }
    if (B.empty) B.look('#000000').quad([0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]);
    return B;
  }
  /** Transform from cockpit to world directions around the camera. head: extra eye movement. */
  pose(q, eyeAt) {
    this.model.value
      .makeRotationFromQuaternion(new THREE.Quaternion(...q))
      .multiply(new THREE.Matrix4().makeTranslation(-eyeAt.x, -eyeAt.y, -eyeAt.z));
  }
  refresh(everything = false) {
    const sim = this.sim,
      s = sim.sys,
      on = s.displays;
    this.beat++;
    const c = sim.f.controls;
    for (const l of this.levers) l.drive(l.part, c);
    let budget = everything ? 99 : 2;
    const due = this.screens
      .filter((o) => everything || this.beat - (o.last ?? -99) >= o.rate * 2)
      .sort((a, b) => (this.beat - (b.last ?? -99)) / b.rate - (this.beat - (a.last ?? -99)) / a.rate);
    for (const o of due) {
      if (budget-- <= 0) break;
      o.last = this.beat;
      if (!on && !o.always) {
        if (!o.dark) {
          o.g.setTransform(1, 0, 0, 1, 0, 0);
          o.clear
            ? o.g.clearRect(0, 0, o.cv.width, o.cv.height)
            : ((o.g.fillStyle = '#020303'), o.g.fillRect(0, 0, o.cv.width, o.cv.height));
          o.tex.needsUpdate = true;
          o.dark = true;
        }
        continue;
      }
      o.dark = false;
      o.g.setTransform(1, 0, 0, 1, 0, 0);
      o.draw(o.g, sim, o.cv.width, o.cv.height);
      o.tex.needsUpdate = true;
    }
    if (everything || this.beat % 6 === 0) {
      let flip = '';
      for (const p of this.panels) {
        const k = p.signature();
        for (const o of p.items)
          if (o.k === 'toggle') flip += +!!o.get();
          else if (o.bar) flip += Math.round(o.at() * 30) + ',';
        if (k !== p.sig || everything) {
          p.sig = k;
          p.at = this.beat;
          p.draw();
          p.tex.needsUpdate = true;
        } else if (LITE && this.beat - p.at > 90) p.rest();
      }
      if (flip !== this.flipSig) {
        this.flipSig = flip;
        this.flips.geometry.dispose();
        this.flips.geometry = this.toggles().geometry();
      }
    }
  }
  wetAt?: number;
  ran?: number;
  pivot?: number;
  light(near, exposure, day, sunlit, r) {
    const u = this.u,
      L = this.sim.sys.lights,
      night = this.sim.terrain.u.uNight.value,
      live = this.sim.sys.dc ? 1 : 0;
    u.uView.value.multiplyMatrices(near.projectionMatrix, near.matrixWorldInverse);
    const m = new THREE.Matrix4().copy(this.model.value).setPosition(0, 0, 0).transpose();
    u.uSunLocal.value.copy(u.uSun.value).transformDirection(m);
    u.uLight.value.set(...(day.light as [any, any, any])).multiplyScalar(sunlit);
    u.uSky.value.set(...(day.sky as [any, any, any]));
    u.uBelow.value.set(...(day.below as [any, any, any]));
    u.uExposure.value = exposure;
    u.uGlow.value.set(
      (this.flood ? this.flood * (this.sim.sys.dc ? 1 : 0) : 0) +
        (this.flood ? 0 : 1) * (L.dome * 0.35 + L.flood * 0.26) * (0.15 + night) * live,
      L.panel * (0.05 + 0.55 * night) * live,
      1 - 0.35 * night,
      (this.sim.sys.displays ? 0.022 : 0) * night,
    );
    const E = this.sim.E.fu;
    {
      const air = this.sim.f.tas ?? this.sim.f.gs ?? 0,
        t = this.sim.time,
        dt = clamp(t - (this.wetAt ?? t), 0, 0.2),
        drag = smooth(16, 42, air);
      this.wetAt = t;
      this.ran = ((this.ran ?? 0) + dt * mix(0.07, 0.5 + Math.min(air, 140) * 0.012, drag)) % 1000;
      u.uDrops.value.set(E.uRain.value, t % 1000, drag, this.ran);
      u.uBehind.value = this.sim.E.mid.texture;
      r.getDrawingBufferSize(u.uPixels.value);
      u.uPixels.value.set(1 / u.uPixels.value.x, 1 / u.uPixels.value.y);
      const w = this.sim.sys.wipers;
      u.uWipe.value.set(this.pivot ?? 0, (t * (w === 2 ? 6.4 : 3.6)) % (2 * Math.PI), w && this.sim.sys.ac !== false ? 1 : 0, 0);
    }
    this.beam ??= this.sim.beam ??= new Sunbeam(r, this.sim.E.small ? 1024 : 2048);
    this.beam.draw(this.scene, u, near);
  }
  /** What a ray from the eye (cockpit frame) points at. */
  pick(o, d) {
    let best = null;
    for (const p of this.panels) {
      const h = p.hit(o, d);
      if (h && (!best || h.t < best.t)) best = h;
    }
    for (const l of this.levers) {
      if (!l.act && !l.turn && !l.drag && (!l.tip || best?.item)) continue;
      const at = l.at,
        t = at.clone().sub(o).dot(d);
      if (t < 0.1) continue;
      const gap = o.clone().addScaledVector(d, t).distanceTo(at);
      if (
        gap < l.r * (best && !best.lever && best.item && (best.item.act || best.item.turn) ? 0.62 : 1) &&
        (!best || (best.lever ? gap / l.r < best.near : t < best.t + 0.03) || !best.item)
      )
        best = { t, item: l, lever: true, near: gap / l.r };
    }
    return best;
  }
  find(id: string) {
    for (const p of this.panels)
      for (const o of p.items) if (o.id === id) return { p, o, at: V((o.x - p.w / 2) / 1000, (p.h / 2 - o.y) / 1000, 0).applyMatrix4(p.m) };
    const l = this.levers.find((k) => k.id === id);
    return l ? { l, at: l.at } : null;
  }
  mark(id: string) {
    for (const p of this.panels)
      if (p.hot) {
        p.hot = null;
      }
    if (!id) return null;
    const f = this.find(id);
    if (f?.p) f.p.hot = f.o;
    return f;
  }
  dispose() {
    this.scene.traverse((m) => {
      if ((m as any).isMesh) {
        (m as any).geometry.dispose();
        (m as any).material.dispose();
      }
    });
    for (const p of this.panels) p.tex.dispose();
    this.u.uVox.value?.dispose();
    for (const o of this.screens) o.tex.dispose();
  }
}
