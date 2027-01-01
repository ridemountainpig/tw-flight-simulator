// A cockpit panel, drawn from a description of its switches, so every switch can be seen, clicked and read back.

import { THREE } from '../core/core';
import { round } from './cabin';
import type { Cockpit } from './cockpit';
import { DEG, V, LITE, canvas } from '../core/core';
import type { Vec } from '../core/domain';

export const SCREW = '#2b3034',
  AMBER = '#ffab24',
  CYAN = '#58d6ff',
  GREEN = '#45ee7b',
  WHITE = '#f3f3ec',
  RED = '#ff4034';
/** The smallest print of the drawings cannot be read from the seat; it is set a little larger, as the engraving of a real panel is. */
const print = (n: number) => (n < 3.4 ? Math.min(3.4, n * 1.3) : n);
const FONT = '"Arial Narrow", "Roboto Condensed", Arial, sans-serif';
const shade = (c, k: number) => {
  const n = parseInt(c.slice(1), 16);
  return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.min(255, Math.round(v * k))).join()})`;
};
const shade2 = (c, k: number) => {
  const n = parseInt(c.slice(1), 16);
  return (
    '#' +
    [n >> 16, (n >> 8) & 255, n & 255]
      .map((v) =>
        Math.min(255, Math.round(v * k))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};
const face = (m) => [m.x - 3.4, m.y - 4.2, m.w + 6.8, m.h + 7.6]; // the plate that carries a boxed group
const fastener = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  g.fillStyle = 'rgba(0,0,0,.45)';
  g.beginPath();
  g.arc(x + 0.25, y + 0.35, r * 1.2, 0, 7);
  g.fill();
  g.fillStyle = '#7f868a';
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  g.strokeStyle = '#1c1f21';
  g.lineWidth = r * 0.34;
  const a = x * 1.7 + y;
  g.beginPath();
  g.moveTo(x - Math.cos(a) * r * 0.75, y - Math.sin(a) * r * 0.75);
  g.lineTo(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75);
  g.stroke();
};
/** Drawn face of an instrument board: plates with joints and quarter-turn fasteners. */
export class Panel {
  bare: boolean;
  /* only the outline of its plates, no backing board */ view: any;
  ink: string;
  items: any[];
  units: any[];
  bg: string;
  marks: any[];
  hot: any;
  w: any;
  h: any;
  frame: boolean;
  base: string;
  m: THREE.Matrix4;
  inv: THREE.Matrix4;
  ppm: number;
  cw: number;
  ch: number;
  /** Beat of the last drawing. */ at = 0;
  cv: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  constructor(
    pit: Cockpit,
    w: number,
    h: number,
    place,
    { bg = '#59666f', ppm = 3.6, frame = true, name = '', view = null, base = '#0b0e10' } = {},
  ) {
    Object.assign(this, { pit, w, h, bg, ppm, frame, name, base, view, items: [], marks: [], units: [] });
    const { x, y, z, t, yaw = 0 } = place;
    const c = Math.cos(t * DEG),
      s = Math.sin(t * DEG);
    this.m = new THREE.Matrix4()
      .makeBasis(V(-1, 0, 0), V(0, c, s), V(0, s, -c))
      .premultiply(new THREE.Matrix4().makeRotationY(yaw * DEG))
      .setPosition(x, y, z);
    this.inv = this.m.clone().invert();
    ppm = this.ppm = Math.min(ppm * pit.fine, Math.sqrt((LITE ? 3.6e6 : 1.3e7) / (w * h)));
    this.cw = Math.round(w * ppm);
    this.ch = Math.round(h * ppm);
    this.cv = canvas(this.cw, this.ch);
    this.g = this.cv.getContext('2d');
    pit.panels.push(this);
  }
  /** With a view, places are given on the layout drawing: [left, top, millimetres per unit]. */
  X(x: number) {
    return this.view ? (x - this.view[0]) * this.view[2] : x;
  }
  Y(y: number) {
    return this.view ? (y - this.view[1]) * this.view[2] : y;
  }
  add(o) {
    o.x = this.X(o.x);
    o.y = this.Y(o.y);
    if (this.ink) o.ink = this.ink;
    this.items.push(o);
    return this;
  }
  /** A separate plate of the panel: a rectangle [x0, y0, x1, y1] or an outline, with its quarter-turn fasteners. */
  unit(r: number[], { bg, cams = null, z = 0.0022, plain = false }: any = {}) {
    const q = (
        typeof r[0] === 'number'
          ? [
              [r[0], r[1]],
              [r[2], r[1]],
              [r[2], r[3]],
              [r[0], r[3]],
            ]
          : (r as any)
      ).map(([x, y]: Vec) => [this.X(x), this.Y(y)]),
      xs = q.map((p: Vec) => p[0]),
      ys = q.map((p: Vec) => p[1]);
    this.units.push({
      q,
      x0: Math.min(...xs),
      x1: Math.max(...xs),
      y0: Math.min(...ys),
      y1: Math.max(...ys),
      bg: bg ?? this.bg,
      z,
      plain,
      cams: cams?.map((y: number) => this.Y(y)),
    });
    return this;
  }
  rule(...p) {
    this.marks.push({ k: 'rule', c: this.ink, p: p.map((v, i) => (i % 2 ? this.Y(v) : this.X(v))) });
    return this;
  }
  flow(p, heads = [], c = '#7fe0a4') {
    this.marks.push({
      k: 'flow',
      p: p.map(([x, y]) => [this.X(x), this.Y(y)]),
      heads: heads.map(([x, y, a]) => [this.X(x), this.Y(y), a]),
      c,
    });
    return this;
  }
  tag(x, y, t, size = 2.5) {
    this.marks.push({ k: 'tag', x: this.X(x), y: this.Y(y), t, size });
    return this;
  }
  tall(x, y, t, size = 3.6, gap = 1.22) {
    this.marks.push({ k: 'tall', x: this.X(x), y: this.Y(y), t, size, gap });
    return this;
  }
  dot(x: number, y: number, r: number, c = '#0c0e0f') {
    this.marks.push({ k: 'dot', x: this.X(x), y: this.Y(y), r, c });
    return this;
  }
  arc(x: number, y: number, r: number, a0, a1, c = WHITE, w = 0.5) {
    this.marks.push({ k: 'arc', x: this.X(x), y: this.Y(y), r, a0, a1, c, w });
    return this;
  }
  text(x: number, y: number, t: string, size = 3.1, c = this.ink ?? WHITE, align = 'center') {
    this.marks.push({ k: 'text', x: this.X(x), y: this.Y(y), t, size, c, align });
    return this;
  }
  box(x: number, y: number, w: number, h: number, title: string, c = '#cfd6da') {
    this.marks.push({ k: 'box', x, y, w, h, title, c });
    return this;
  }
  plate(x: number, y: number, w: number, h: number, c: string) {
    this.marks.push({ k: 'plate', x: this.X(x), y: this.Y(y), w, h, c });
    return this;
  }
  seam(x: number, y: number, w: number, h: number) {
    this.marks.push({ k: 'seam', x, y, w, h });
    return this;
  }
  bar(...p) {
    this.marks.push({ k: 'line', p });
    return this;
  }
  /** Square push button with two lines of legend. state() → [top, colour, bottom, colour] */
  key(
    x: number,
    y: number,
    label: string,
    state,
    act,
    { id, w = 17, h = 16, guard = false, face = '#0d1012', tip, dim, ring, cover, round = false, ls }: any = {},
  ) {
    return this.add({ k: 'key', x, y, w, h, label, state, act, id, guard, face, dim, ring, cover, round, ls, tip: tip ?? label });
  }
  knob(
    x: number,
    y: number,
    r: number,
    label: string,
    { turn, push, at = () => 0, id, tip, legends, dark = false, bar, c, ls, sweep, gap = 0, collar }: any = {},
  ) {
    return this.add({
      k: 'knob',
      x,
      y,
      r,
      w: r * 2,
      h: r * 2,
      label,
      turn,
      act: push,
      at,
      id,
      tip: tip ?? label,
      legends,
      dark,
      bar,
      c,
      ls,
      sweep,
      gap,
      collar /* toothed ring under the knob */,
    });
  }
  toggle(
    x: number,
    y: number,
    label: string,
    get,
    act,
    { id, tip, on = 'ON', off = 'OFF', three = false, dark = false, ls, grip }: any = {},
  ) {
    return this.add({ k: 'toggle', x, y, w: 10, h: 17, label, get, act, id, tip: tip ?? label, on, off, three, dark, ls, grip });
  }
  lcd(
    x: number,
    y: number,
    w: number,
    h: number,
    read,
    { c = AMBER, size = h * 0.72, align = 'center' }: { c?: string; size?: any; align?: any } = {},
  ) {
    return this.add({ k: 'lcd', x, y, w, h, read, c, size, align });
  }
  lamp(x: number, y: number, w: number, h: number, t: string, on, c = AMBER) {
    return this.add({ k: 'lamp', x, y, w, h, t, on, c });
  }
  signature() {
    let s = '';
    for (const o of this.items) {
      if (o.k === 'key') s += o.state?.().join('') + '|';
      else if (o.k === 'lcd') s += o.read() + '|';
      else if (o.k === 'toggle') s += +o.get();
      else if (o.k === 'lamp') s += +!!o.on();
      else if (o.k === 'knob') s += Math.round(o.at() * 60) + ',';
    }
    return s + (this.hot ? this.hot.x : '');
  }
  /** A panel that has been still for a while gives its canvas back; draw() paints all of it again when something moves. */
  rest() {
    if (this.cv.width) this.cv.width = this.cv.height = 0;
  }
  draw() {
    if (!this.cv.width) {
      this.cv.width = this.cw;
      this.cv.height = this.ch;
    }
    const g = this.g,
      P = this.ppm;
    g.setTransform(P, 0, 0, P, 0, 0);
    const boxes = this.marks.filter((m) => m.k === 'box');
    if (this.units.length) this.plates(g);
    else {
      g.fillStyle = boxes.length > 1 ? shade(this.bg, 0.42) : this.bg;
      g.fillRect(0, 0, this.w, this.h);
      for (const m of boxes.length > 1 ? boxes : []) {
        const [x, y, w, h] = face(m);
        g.fillStyle = this.bg;
        g.fillRect(x, y, w, h);
        const q = g.createLinearGradient(0, y, 0, y + h);
        q.addColorStop(0, 'rgba(255,255,255,.05)');
        q.addColorStop(1, 'rgba(0,0,0,.08)');
        g.fillStyle = q;
        g.fillRect(x, y, w, h);
        if (w > 40 && h > 30) for (const u of [x + 3.2, x + w - 3.2]) for (const v of [y + 3.4, y + h - 3.2]) fastener(g, u, v, 1.7);
      }
    }
    const T = (t: number, x: number, y: number, size: number, c: string, a = 'center', w = 700) => {
      g.font = `${w} ${size}px ${FONT}`;
      g.textAlign = a as any;
      g.textBaseline = 'middle';
      g.fillStyle = c;
      String(t)
        .split('\n')
        .forEach((l, i, q) => g.fillText(l, x, y + (i - (q.length - 1) / 2) * size * 1.08));
    };
    if (this.frame && !this.units.length) {
      g.strokeStyle = 'rgba(0,0,0,.35)';
      g.lineWidth = 0.8;
      g.strokeRect(0.6, 0.6, this.w - 1.2, this.h - 1.2);
      for (const x of [4, this.w - 4]) for (const y of [4, this.h - 4]) fastener(g, x, y, 1.9);
    }
    for (const m of this.marks) {
      if (m.k === 'text') T(m.t, m.x, m.y, print(m.size), m.c, m.align);
      else if (m.k === 'plate') {
        g.fillStyle = m.c;
        g.beginPath();
        g.roundRect(m.x, m.y, m.w, m.h, 1.5);
        g.fill();
      } else if (m.k === 'seam') {
        g.strokeStyle = 'rgba(0,0,0,.62)';
        g.lineWidth = 1.1;
        g.strokeRect(m.x, m.y, m.w, m.h);
        g.strokeStyle = 'rgba(255,255,255,.16)';
        g.lineWidth = 0.5;
        g.strokeRect(m.x + 0.9, m.y + 0.9, m.w - 1.8, m.h - 1.8);
        const nx = Math.max(1, Math.round(m.w / 130)),
          ny = Math.max(1, Math.round(m.h / 130));
        for (let i = 0; i <= nx; i++)
          for (let j = 0; j <= ny; j++)
            if (!i || !j || i === nx || j === ny) fastener(g, m.x + 6 + ((m.w - 12) * i) / nx, m.y + 6 + ((m.h - 12) * j) / ny, 2.1);
      } else if (m.k === 'rule') {
        g.strokeStyle = m.c ?? '#e9edec';
        g.lineWidth = 0.75;
        g.beginPath();
        g.moveTo(m.p[0], m.p[1]);
        for (let i = 2; i < m.p.length; i += 2) g.lineTo(m.p[i], m.p[i + 1]);
        g.stroke();
      } else if (m.k === 'flow') {
        g.strokeStyle = g.fillStyle = m.c;
        g.lineWidth = 0.75;
        g.beginPath();
        m.p.forEach(([x, y], i: number) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
        for (const [x, y, a] of m.heads) {
          g.save();
          g.translate(x, y);
          g.rotate(a * DEG);
          g.beginPath();
          g.moveTo(0, -2.2);
          g.lineTo(1.5, 1.4);
          g.lineTo(-1.5, 1.4);
          g.fill();
          g.restore();
        }
      } else if (m.k === 'tag') {
        g.font = `700 ${m.size}px ${FONT}`;
        const w = g.measureText(m.t).width + 2.4;
        g.fillStyle = this.bg;
        g.fillRect(m.x - w / 2, m.y - m.size * 0.8, w, m.size * 1.6);
        g.strokeStyle = '#e9edec';
        g.lineWidth = 0.4;
        g.strokeRect(m.x - w / 2, m.y - m.size * 0.8, w, m.size * 1.6);
        T(m.t, m.x, m.y + 0.2, m.size, WHITE);
      } else if (m.k === 'tall') {
        [...m.t].forEach((c, i, q) => T(c, m.x, m.y + (i - (q.length - 1) / 2) * m.size * m.gap, m.size, WHITE));
      } else if (m.k === 'dot') {
        g.fillStyle = m.c;
        g.beginPath();
        g.arc(m.x, m.y, m.r, 0, 7);
        g.fill();
      } else if (m.k === 'arc') {
        g.strokeStyle = m.c;
        g.lineWidth = m.w;
        g.beginPath();
        g.arc(m.x, m.y, m.r, (m.a0 - 90) * DEG, (m.a1 - 90) * DEG);
        g.stroke();
      } else if (m.k === 'line') {
        g.strokeStyle = '#dfe5e8';
        g.lineWidth = 0.55;
        g.beginPath();
        g.moveTo(m.p[0], m.p[1]);
        for (let i = 2; i < m.p.length; i += 2) g.lineTo(m.p[i], m.p[i + 1]);
        g.stroke();
      } else {
        g.strokeStyle = m.c;
        g.lineWidth = 0.5;
        g.strokeRect(m.x, m.y, m.w, m.h);
        if (m.title) {
          g.font = `700 3.7px ${FONT}`;
          const w = g.measureText(m.title).width + 3;
          g.fillStyle = this.bg;
          g.fillRect(m.x + m.w / 2 - w / 2, m.y - 2.4, w, 4.8);
          T(m.title, m.x + m.w / 2, m.y, 3.7, WHITE);
        }
      }
    }
    for (const o of this.items) this.settle(g, o);
    for (const o of this.items) {
      const { x, y, w, h } = o;
      if (o.k === 'key') this.face(g, T, o);
      else if (o.k === 'lcd') {
        g.fillStyle = '#050606';
        g.fillRect(x - w / 2, y - h / 2, w, h);
        g.strokeStyle = '#23282b';
        g.lineWidth = 0.8;
        g.strokeRect(x - w / 2, y - h / 2, w, h);
        g.font = `700 ${o.size}px "B612 Mono", monospace`;
        g.textAlign = o.align;
        g.textBaseline = 'middle';
        g.fillStyle = o.c;
        g.fillText(o.read(), o.align === 'center' ? x : x - w / 2 + 1.5, y + 0.4, w - 1.5);
      } else if (o.k === 'lamp') {
        const on = o.on();
        g.fillStyle = on ? o.c : '#1b1d1e';
        g.fillRect(x - w / 2, y - h / 2, w, h);
        const q = String(o.t).split('\n');
        T(
          o.t,
          x,
          y,
          Math.min(3.9, (h * 0.8) / q.length / 1.05, ((w - 1.5) / Math.max(...q.map((l) => l.length))) * 1.75),
          on ? '#160d00' : '#5a6063',
        );
      } else if (o.k === 'knob') this.dial(g, T, o);
      else if (o.k === 'toggle') {
        if (o.label) T(o.label, x, y - 12.5 - (String(o.label).split('\n').length - 1) * 1.6, print(o.ls ?? 2.7), o.ink ?? WHITE);
        T(o.on, x, y - 8.6, print(2.2), o.ink ?? '#eceeea');
        T(o.off, x, y + 8.8, print(2.2), o.ink ?? '#eceeea');
        if (o.dark) {
          g.strokeStyle = '#e9e4dc';
          g.lineWidth = 0.7;
          g.beginPath();
          g.arc(x, y, 6.2, 0, 7);
          g.stroke();
          g.fillStyle = '#121517';
          g.beginPath();
          g.arc(x, y, 5.7, 0, 7);
          g.fill();
        }
        g.fillStyle = '#16191b';
        g.beginPath();
        g.arc(x, y, 3.6, 0, 7);
        g.fill();
        g.strokeStyle = '#8f979b';
        g.lineWidth = 0.7;
        g.beginPath();
        g.arc(x, y, 3.2, 0, 7);
        g.stroke();
      }
      if (this.hot === o) {
        g.strokeStyle = '#39c2ff';
        g.lineWidth = 1.6;
        g.strokeRect(x - w / 2 - 3, y - h / 2 - 3, w + 6, h + 6);
      }
    }
  }
  /** Plates with worn edges, joints between them and the fasteners along both sides. */
  plates(g: CanvasRenderingContext2D) {
    g.fillStyle = this.base;
    g.fillRect(0, 0, this.w, this.h);
    const seed = (i: number) => {
      const v = Math.sin(i * 91.7 + this.w) * 43758.5;
      return v - Math.floor(v);
    };
    for (const u of this.units) {
      const w = u.x1 - u.x0,
        h = u.y1 - u.y0,
        way = () => {
          g.beginPath();
          u.q.forEach(([x, y], i: number) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
          g.closePath();
        };
      g.save();
      way();
      g.clip();
      g.fillStyle = u.bg;
      g.fillRect(u.x0, u.y0, w, h);
      const q = g.createLinearGradient(u.x0, u.y0, u.x0 + w * 0.25, u.y1);
      q.addColorStop(0, 'rgba(255,255,255,.09)');
      q.addColorStop(0.45, 'rgba(255,255,255,0)');
      q.addColorStop(1, 'rgba(0,0,0,.11)');
      g.fillStyle = q;
      g.fillRect(u.x0, u.y0, w, h);
      const n = Math.min(260, Math.round((w * h) / 90));
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)';
        g.fillRect(u.x0 + seed(i) * w, u.y0 + seed(i + 0.37) * h, 0.4 + seed(i + 0.7) * 5, 0.25);
      }
      way();
      g.strokeStyle = 'rgba(0,0,0,.55)';
      g.lineWidth = 1.5;
      g.stroke();
      way();
      g.strokeStyle = 'rgba(255,255,255,.16)';
      g.lineWidth = 0.55;
      g.stroke();
      g.restore();
      if (u.plain) continue;
      const ys = u.cams ?? (h > 34 ? [u.y0 + 8.5, u.y1 - 8.5] : [(u.y0 + u.y1) / 2]);
      for (const y of ys)
        for (const [x, s] of [
          [u.x0, 1],
          [u.x1, -1],
        ]) {
          g.fillStyle = '#0a0d0f';
          g.beginPath();
          g.arc(x + s * 4.2, y, 4.5, 0, 7);
          g.rect(Math.min(x, x + s * 4.2), y - 4.5, 4.2, 9);
          g.fill();
          fastener(g, x + s * 4.4, y, 3.1);
        }
    }
  }
  /** The soft dark edge where a control stands on its plate, and the grime that gathers there. */
  settle(g: CanvasRenderingContext2D, o) {
    if (o.k === 'lamp') return;
    const { x, y, w, h } = o,
      disc = o.k === 'knob' || o.k === 'toggle' || o.round,
      r = o.k === 'toggle' ? 4.6 : w / 2;
    g.save();
    if (disc) {
      const R = r + Math.min(5, 1.6 + r * 0.32),
        q = g.createRadialGradient(x, y + 0.5, r * 0.9, x, y + 0.7, R);
      q.addColorStop(0, 'rgba(0,0,0,.5)');
      q.addColorStop(0.45, 'rgba(0,0,0,.2)');
      q.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = q;
      g.beginPath();
      g.arc(x, y + 0.7, R, 0, 7);
      g.fill();
    } else
      for (const [e, a] of [
        [2.4, 0.08],
        [1.7, 0.12],
        [1.1, 0.2],
      ]) {
        g.fillStyle = `rgba(0,0,0,${a})`;
        g.beginPath();
        g.roundRect(x - w / 2 - e, y - h / 2 - e + 0.35, w + e * 2, h + e * 2, e);
        g.fill();
      }
    g.restore();
  }
  /** Push button switch: black cap with two rows of legend that glow when lit. */
  face(g: CanvasRenderingContext2D, T, o) {
    const { x, y, w, h } = o,
      s = o.state?.() ?? [],
      fit = (t) => Math.min(4.4, (w - 2.4) / (String(t).length * 0.56));
    if (o.label)
      T(o.label, x, y - h / 2 - (o.ring ? 3.5 : 2.7) - (String(o.label).split('\n').length - 1) * 1.5, print(o.ls ?? 2.8), o.ink ?? WHITE);
    if (o.round) {
      g.fillStyle = '#e4e0d8';
      g.beginPath();
      g.arc(x, y, w / 2 + 1, 0, 7);
      g.fill();
      g.fillStyle = '#0c0e10';
      g.beginPath();
      g.arc(x, y, w / 2 + 0.3, 0, 7);
      g.fill();
      g.strokeStyle = '#30363a';
      g.lineWidth = 0.8;
      for (const r of [0.4, 0.27]) {
        g.beginPath();
        g.arc(x, y, w * r, 0, 7);
        g.stroke();
      }
      if (s[0] || s[2]) T(s[0] || s[2], x, y, fit(s[0] || s[2]), s[0] ? s[1] : s[3]);
      return;
    }
    if (o.ring) {
      g.strokeStyle = o.ring === true ? '#e6ddd2' : o.ring;
      g.lineWidth = 0.8;
      g.strokeRect(x - w / 2 - 1.3, y - h / 2 - 1.3, w + 2.6, h + 2.6);
    }
    g.fillStyle = '#121517';
    g.fillRect(x - w / 2 - 0.8, y - h / 2 - 0.8, w + 1.6, h + 1.6);
    g.fillStyle = o.face;
    g.fillRect(x - w / 2, y - h / 2, w, h);
    {
      const q = g.createLinearGradient(0, y - h / 2, 0, y + h / 2);
      q.addColorStop(0, 'rgba(255,255,255,.13)');
      q.addColorStop(0.5, 'rgba(255,255,255,.03)');
      q.addColorStop(1, 'rgba(0,0,0,.25)');
      g.fillStyle = q;
      g.fillRect(x - w / 2, y - h / 2, w, h);
    }
    g.strokeStyle = 'rgba(255,255,255,.10)';
    g.lineWidth = 0.4;
    g.strokeRect(x - w / 2 + 0.6, y - h / 2 + 0.6, w - 1.2, h - 1.2);
    const lit = (c) => {
      g.shadowColor = c;
      g.shadowBlur = this.ppm * 1.6;
    };
    if (/^▬+$/.test(s[0] ?? '')) {
      // the light bar of an Airbus key: a green strip behind frosted plastic
      const c = s[1] ?? GREEN,
        a = Math.min(w * 0.6, 9.5),
        b = Math.min(1.9, h * 0.17),
        v = y - (s[2] ? h * 0.24 : 0);
      lit(c);
      g.fillStyle = c;
      g.beginPath();
      g.roundRect(x - a / 2, v - b / 2, a, b, 0.4);
      g.fill();
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.fillRect(x - a / 2 + 0.6, v - b * 0.22, a - 1.2, b * 0.36);
    } else if (s[0]) {
      lit(s[1] ?? AMBER);
      T(s[0], x, y - (s[2] || o.dim ? h * 0.22 : 0), fit(s[0]), s[1] ?? AMBER);
    }
    if (s[2]) {
      lit(s[3] ?? WHITE);
      T(s[2], x, y + (s[0] || s[4] || o.dim ? h * 0.22 : 0), fit(s[2]), s[3] ?? WHITE);
      if (o.dim) {
        g.strokeStyle = s[3] ?? WHITE;
        g.lineWidth = 0.5;
        g.strokeRect(x - w * 0.34, y + h * 0.05, w * 0.68, h * 0.35);
      } else if (s[4]) {
        g.strokeStyle = s[3];
        g.strokeRect(x - w / 2 + 2, y + 0.6, w - 4, h * 0.42);
      }
    } else if (o.dim) {
      T(o.dim, x, y + h * 0.22, fit(o.dim) * 0.9, '#3a4145');
      g.strokeStyle = '#2b3135';
      g.lineWidth = 0.4;
      g.strokeRect(x - w * 0.34, y + h * 0.05, w * 0.68, h * 0.35);
    }
    g.shadowBlur = 0;
    if (o.guard && !o.cover) {
      g.strokeStyle = '#d23a2c';
      g.lineWidth = 1.1;
      g.strokeRect(x - w / 2 - 1.4, y - h / 2 - 1.4, w + 2.8, h + 2.8);
    }
  }
  /** Rotary control with its scale. bar: a selector with a grip across; otherwise a fluted round knob. */
  dial(g: CanvasRenderingContext2D, T, o) {
    const { x, y, r } = o,
      k = print(o.ls ?? 2.5);
    if (o.label)
      T(
        o.label,
        x,
        y - r - 3.4 - (o.legends ? 4.6 : 0) - o.gap - (String(o.label).split('\n').length - 1) * 1.4,
        print(o.ls ?? 2.8),
        o.ink ?? WHITE,
      );
    g.strokeStyle = o.ink ?? '#ece8e0';
    g.lineWidth = 0.55;
    if (o.sweep) {
      g.beginPath();
      g.arc(x, y, r + 1.9, (o.sweep[0] - 90) * DEG, (o.sweep[1] - 90) * DEG);
      g.stroke();
    }
    o.legends?.forEach(([t, a]) => {
      const q = a * DEG,
        c = Math.sin(q),
        d = Math.cos(q);
      if (o.bar) {
        g.beginPath();
        g.moveTo(x + c * (r + 0.6), y - d * (r + 0.6));
        g.lineTo(x + c * (r + 2.4), y - d * (r + 2.4));
        g.stroke();
      }
      T(t, x + c * (r + 4.6), y - d * (r + 3.9), k, o.ink ?? WHITE, c > 0.35 ? 'left' : c < -0.35 ? 'right' : 'center');
    });
    const c = o.c ?? (o.dark ? '#17191b' : '#2c3134');
    g.save();
    g.translate(x, y);
    g.rotate(o.at());
    g.fillStyle = c;
    g.beginPath();
    g.arc(0, 0, o.r, 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,.35)';
    g.lineWidth = 0.35;
    for (let i = 0; i < 18; i++) {
      g.rotate(Math.PI / 9);
      g.beginPath();
      g.moveTo(0, -o.r);
      g.lineTo(0, -o.r * 0.8);
      g.stroke();
    }
    const q = g.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
    q.addColorStop(0, 'rgba(255,255,255,.2)');
    q.addColorStop(1, 'rgba(0,0,0,.18)');
    g.fillStyle = q;
    g.beginPath();
    g.arc(0, 0, r * 0.78, 0, 7);
    g.fill();
    if (!o.bar) {
      g.fillStyle = o.c ? '#15181a' : WHITE;
      g.fillRect(-0.55, -o.r * 0.95, 1.1, o.r * 0.6);
    }
    g.restore();
  }
  /** Raised plates, keys and knobs; the plate itself carries the drawing. */
  shape(B) {
    const w = this.w / 2000,
      h = this.h / 2000,
      U = (x: number) => x / this.w,
      W = (y: number) => 1 - y / this.h,
      X = (x: number) => (x - this.w / 2) / 1000,
      Y = (y: number) => (this.h / 2 - y) / 1000,
      boxes = this.marks.filter((m) => m.k === 'box'),
      up = 0.0024,
      many = boxes.length > 1;
    B.push(0, 0, 0);
    B.m.multiply(this.m);
    if (!this.bare) B.look('#ffffff', 3).quad([-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0]);
    /** Printed top with a sloping edge that catches the light. */
    const slab = (x: number, y: number, a: number, b: number, z0: number, z1: number, e: number, edge: string, uv = true) => {
      const T0 = [
          [x - a + e, y - b + e, z1],
          [x + a - e, y - b + e, z1],
          [x + a - e, y + b - e, z1],
          [x - a + e, y + b - e, z1],
        ],
        L = [
          [x - a, y - b, z0],
          [x + a, y - b, z0],
          [x + a, y + b, z0],
          [x - a, y + b, z0],
        ],
        M = L.map(([p, q], i) => [p, q, z1 - e]),
        u = (p) => [(p[0] * 1000 + this.w / 2) / this.w, 1 - (this.h / 2 - p[1] * 1000) / this.h];
      if (uv) B.look('#ffffff', 3).quad(...T0, T0.flatMap(u));
      B.look(edge, 0);
      for (let i = 0; i < 4; i++) {
        const k = (i + 1) % 4;
        B.quad(L[i], L[k], M[k], M[i]).quad(M[i], M[k], T0[k], T0[i]);
      }
    };
    for (const u of this.units) {
      const a = u.q.map(([x, y]) => [X(x), Y(y)]),
        cx = X((u.x0 + u.x1) / 2),
        cy = Y((u.y0 + u.y1) / 2),
        k = (e: number) => a.map(([x, y]) => [x + Math.sign(cx - x) * e, y + Math.sign(cy - y) * e, u.z]),
        top = k(0.0008),
        uv = (p: Vec) => [(p[0] * 1000 + this.w / 2) / this.w, 1 - (this.h / 2 - p[1] * 1000) / this.h];
      B.look('#ffffff', 3);
      for (let i = 1; i < top.length - 1; i++) for (const p of [top[0], top[i + 1], top[i]]) B.v(...p, 0, 0, 1, ...uv(p));
      B.look(shade2(u.bg, 0.8), 0);
      for (let i = 0; i < a.length; i++) {
        const j = (i + 1) % a.length;
        B.quad([...a[j], 0], [...a[i], 0], top[i], top[j]);
      }
    }
    if (many && !this.units.length)
      for (const m of boxes) {
        const [x, y, q, r] = face(m);
        slab(X(x + q / 2), Y(y + r / 2), q / 2000, r / 2000, 0, up, 0.0009, shade2(this.bg, 0.9));
      }
    for (const o of this.items) {
      const x = X(o.x),
        y = Y(o.y),
        z = this.units.length
          ? (this.units.find((m) => o.x >= m.x0 && o.x <= m.x1 && o.y >= m.y0 && o.y <= m.y1)?.z ?? 0)
          : many && boxes.some((m) => o.x > m.x - 3 && o.x < m.x + m.w + 3 && o.y > m.y - 4 && o.y < m.y + m.h + 3)
            ? up
            : 0;
      o.z = z;
      if (o.k === 'key' && o.round) {
        const R = o.w / 2000;
        B.look('#1a1d20', 0)
          .tube([x, y, z], [x, y, z + 0.006], R * 1.02, R, 20)
          .look('#0b0d0e', 0)
          .tube([x, y, z + 0.006], [x, y, z + 0.0088], R * 0.7, R * 0.62, 18);
      } else if (o.k === 'key') {
        const a = o.w / 2000,
          b = o.h / 2000;
        if (o.cover) {
          const c = o.cover === 'red' ? '#93211a' : '#16191b';
          round(B.look(c, 1), a * 2 + 0.004, b * 2 + 0.007, 0.013, x, y - b - 0.0045, z + 0.0085, 0.003, 1);
          round(B.look(c, 1), a * 1.1, 0.006, 0.005, x, y - b - 0.0085, z + 0.013, 0.002, 1);
          continue;
        }
        slab(x, y, a + 0.0009, b + 0.0009, z, z + 0.0016, 0.0004, '#0c0e0f', false);
        slab(x, y, a, b, z, z + 0.0056, 0.001, '#202528');
        if (o.guard && !o.cover) {
          B.look('#b8281b', 1);
          for (const s of [1, -1]) B.box(0.0016, b * 2 + 0.004, 0.009, x + s * (a + 0.002), y - b - 0.002, z + 0.0045);
          B.box(a * 2 + 0.005, 0.0016, 0.009, x, y + b + 0.0014, z + 0.0045);
        }
      }
      if (o.k === 'lcd' && o.w > 20) {
        const a = o.w / 2000 + 0.0009,
          b = o.h / 2000 + 0.0009;
        B.look('#111416', 0);
        for (const s of [1, -1])
          B.box(0.0014, b * 2, 0.0024, x + s * a, y - b, z + 0.0012).box(a * 2 + 0.0014, 0.0014, 0.0024, x, y + s * b - 0.0007, z + 0.0012);
      }
      if (o.k === 'toggle') {
        B.look(o.dark ? '#1b1e21' : '#8d9599', 1)
          .tube([x, y, z], [x, y, z + 0.0028], 0.0046, 0.0042, 6)
          .tube([x, y, z + 0.0028], [x, y, z + 0.0048], 0.0032, 0.0028, 14);
      }
      if (o.k === 'knob') {
        const r = o.r / 1000,
          d = Math.min(0.0155, r * 1.6),
          n = o.r >= 6 && !o.bar && !LITE ? 56 : 32,
          c0 = o.c ?? (o.dark ? '#15171a' : '#30363a'),
          p = (q: number, k: number) => [U(o.x + Math.cos(q) * o.r * k), W(o.y - Math.sin(q) * o.r * k)],
          ring = (i: number, R: number, Z: number) => {
            const a = (i / n) * 6.28319;
            return [x + Math.cos(a) * R, y + Math.sin(a) * R, z + Z];
          },
          band = (R0: number, Z0: number, R1: number, Z1: number, flute = 0) => {
            const sl = (R0 - R1) / Math.max(1e-6, Math.hypot(R0 - R1, Z1 - Z0)),
              up2 = Math.sqrt(1 - sl * sl);
            for (let i = 0; i < n; i++) {
              const f = (j: number) => 1 - (flute && j % 2 ? flute : 0),
                P = [ring(i, R0 * f(i), Z0), ring(i + 1, R0 * f(i + 1), Z0), ring(i + 1, R1 * f(i + 1), Z1), ring(i, R1 * f(i), Z1)],
                N = [i, i + 1, i + 1, i].map((j) => {
                  const a = (j / n) * 6.28319;
                  return [Math.cos(a) * up2, Math.sin(a) * up2, sl];
                });
              for (const k of [0, 1, 2, 0, 2, 3]) B.v(...P[k], ...N[k], 0, 0);
            }
          };
        B.look(shade2(c0, 0.7), 0);
        band(r * 1.16, 0, r * 1.12, 0.0022);
        band(r * 1.12, 0.0022, r, 0.003);
        if (o.collar) {
          // the outer ring of a double knob: low, wide and toothed
          const R = r * 1.3,
            teeth = 18;
          B.look(shade2(c0, 0.82), 0);
          for (let i = 0; i < teeth * 4; i++) {
            const e = (j: number) => (j % 4 < 2 ? R : R * 0.91),
              q = (j: number, k: number, Z: number) => {
                const a = (j / (teeth * 4)) * 6.28319;
                return [x + Math.cos(a) * e(j) * k, y + Math.sin(a) * e(j) * k, z + Z];
              };
            B.quad(q(i, 1, 0.0005), q(i + 1, 1, 0.0005), q(i + 1, 1, d * 0.3), q(i, 1, d * 0.3));
            B.quad(q(i, 1, d * 0.3), q(i + 1, 1, d * 0.3), q(i + 1, 0.72, d * 0.36), q(i, 0.72, d * 0.36));
          }
        }
        B.look(c0, 0);
        band(r, 0.003, r * 0.965, d * 0.86, 0.045);
        band(r * 0.965, d * 0.86, r * 0.93, d * 0.95, 0.02);
        band(r * 0.93, d * 0.95, r * 0.88, d);
        B.look('#ffffff', 3);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.28319,
            c = ((i + 1) / n) * 6.28319;
          B.v(x, y, z + d, 0, 0, 1, ...p(0, 0));
          B.v(...ring(i, r * 0.88, d), 0, 0, 1, ...p(a, 0.88));
          B.v(...ring(i + 1, r * 0.88, d), 0, 0, 1, ...p(c, 0.88));
        }
      }
    }
    B.pop();
  }
  hit(o, d) {
    const O = o.clone().applyMatrix4(this.inv),
      D = d.clone().transformDirection(this.inv);
    if (D.z >= 0) return null;
    const t = -O.z / D.z,
      x = (O.x + D.x * t) * 1000 + this.w / 2,
      y = this.h / 2 - (O.y + D.y * t) * 1000;
    if (t < 0 || x < 0 || y < 0 || x > this.w || y > this.h) return null;
    let best = null,
      m = 1e9;
    for (const i of this.items) {
      if (!i.act && !i.turn) continue;
      const ax = Math.max(0, Math.abs(x - i.x) - i.w / 2),
        ay = Math.max(0, Math.abs(y - i.y) - i.h / 2),
        q = Math.hypot(ax, ay);
      if (q < 4 && q < m) {
        m = q;
        best = i;
      }
    }
    return { t, item: best, panel: this, right: best ? x > best.x : false };
  }
}
