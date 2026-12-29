// Paint of the fighters, drawn once for each colour scheme: panel lines, fasteners, access doors, markings and wear.
// One sheet holds four views to the same scale: left side, right side, from above and from below.
import { canvas, once, texture, mix } from '../core/core';

const LONG = 15.5,
  HIGH = 4.95,
  small = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches;
type P2 = [number, number];
export type Tone = [number, number, number];
const css = (c: Tone, a = 1) => `rgba(${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')},${a})`;
export const LEFT = 0,
  RIGHT = 1,
  TOP = 2,
  UNDER = 3;

/** Draws in metres: z forward, and height (sides) or distance from the centre line (above and below). */
export class Skin {
  c: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  S: number;
  H: number;
  row = 0;
  seed = 7;
  constructor(
    public front: number,
    public low: number,
    lite = small,
  ) {
    const W = lite ? 2048 : 3072;
    this.S = W / LONG;
    this.H = Math.round(HIGH * this.S);
    this.c = canvas(W, this.H * 4);
    this.g = this.c.getContext('2d');
    this.g.lineJoin = 'round';
  }
  rnd() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  x(z: number) {
    return (this.front - z) * this.S;
  }
  y(v: number) {
    return (this.row + 1) * this.H - (v - (this.row < 2 ? this.low : 0)) * this.S;
  }
  /** Works on one view, or on several with the same drawing. */
  on(rows: number | number[], f: () => void) {
    for (const r of [rows].flat()) {
      this.row = r;
      this.g.save();
      this.g.beginPath();
      this.g.rect(0, r * this.H, this.c.width, this.H);
      this.g.clip();
      f();
      this.g.restore();
    }
    return this;
  }
  path(p: P2[], close = true) {
    const g = this.g;
    g.beginPath();
    p.forEach(([z, v], i) => (i ? g.lineTo(this.x(z), this.y(v)) : g.moveTo(this.x(z), this.y(v))));
    if (close) g.closePath();
  }
  /** A flowing outline through the points. */
  blob(p: P2[]) {
    const g = this.g,
      n = p.length,
      m = (i: number) => {
        const a = p[(i + n) % n],
          b = p[(i + 1 + n) % n];
        return [this.x((a[0] + b[0]) / 2), this.y((a[1] + b[1]) / 2)];
      };
    g.beginPath();
    g.moveTo(...(m(-1) as P2));
    for (let i = 0; i < n; i++) {
      const e = m(i);
      g.quadraticCurveTo(this.x(p[i][0]), this.y(p[i][1]), e[0], e[1]);
    }
    g.closePath();
  }
  base(c: Tone) {
    this.g.fillStyle = css(c);
    this.g.fillRect(0, this.row * this.H, this.c.width, this.H);
  }
  /** From one colour to another between two heights. */
  shade(v0: number, a: Tone, v1: number, b: Tone) {
    const q = this.g.createLinearGradient(0, this.y(v0), 0, this.y(v1));
    q.addColorStop(0, css(a));
    q.addColorStop(1, css(b));
    this.g.fillStyle = q;
    this.g.fillRect(0, this.row * this.H, this.c.width, this.H);
  }
  fill(p: P2[], c: Tone, a = 1) {
    this.path(p);
    this.g.fillStyle = css(c, a);
    this.g.fill();
  }
  /** Sprayed patch of camouflage with a slightly soft edge. */
  patch(p: P2[], c: Tone) {
    const g = this.g;
    this.blob(p);
    g.strokeStyle = css(c, 0.22);
    for (const w of [0.11, 0.07, 0.035]) {
      g.lineWidth = w * this.S;
      g.stroke();
    }
    g.fillStyle = css(c);
    g.fill();
  }
  line(p: P2[], c: Tone = [0, 0, 0], a = 0.42, w = 0.006, close = false) {
    this.path(p, close);
    this.g.strokeStyle = css(c, a);
    this.g.lineWidth = Math.max(1, w * this.S);
    this.g.stroke();
  }
  /** Row of fasteners. */
  rivets(p: P2[], a = 0.24, step = 0.042) {
    const g = this.g,
      d = Math.max(1, 0.0055 * this.S);
    this.path(p, false);
    g.setLineDash([d, step * this.S - d]);
    g.lineWidth = d;
    g.strokeStyle = css([0, 0, 0], a);
    g.stroke();
    g.setLineDash([]);
  }
  /** Joint between two panels with its fasteners on both sides. */
  seam(p: P2[], a = 0.42) {
    this.line(p, [0, 0, 0], a);
    this.line(
      p.map(([z, v]) => [z - 0.008, v - 0.008]),
      [1, 1, 1],
      a * 0.28,
      0.005,
    );
    const [q, r] = [p[0], p[p.length - 1]],
      l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1,
      n: P2 = [((q[1] - r[1]) / l) * 0.02, ((r[0] - q[0]) / l) * 0.02];
    for (const s of [1, -1]) this.rivets(p.map(([z, v]) => [z + n[0] * s, v + n[1] * s]));
  }
  /** Access door: rounded outline with screws. */
  door(z: number, v: number, l: number, h: number, a = 0.38, r = 0.03) {
    const g = this.g,
      S = this.S,
      box = (o: number) => {
        const L = (l - o * 2) * S,
          H = (h - o * 2) * S,
          x = this.x(z) - L / 2,
          y = this.y(v) - H / 2,
          R = Math.min(r * S, L / 2, H / 2);
        g.beginPath();
        g.moveTo(x + R, y);
        g.arcTo(x + L, y, x + L, y + H, R);
        g.arcTo(x + L, y + H, x, y + H, R);
        g.arcTo(x, y + H, x, y, R);
        g.arcTo(x, y, x + L, y, R);
        g.closePath();
      };
    box(0);
    g.fillStyle = css(this.rnd() > 0.5 ? [1, 1, 1] : [0, 0, 0], 0.025);
    g.fill();
    g.strokeStyle = css([0, 0, 0], a);
    g.lineWidth = Math.max(1, 0.005 * S);
    g.stroke();
    const d = Math.max(1, 0.0055 * S);
    box(0.018);
    g.setLineDash([d, 0.05 * S - d]);
    g.strokeStyle = css([0, 0, 0], 0.26);
    g.lineWidth = d;
    g.stroke();
    g.setLineDash([]);
  }
  /** Splits an area into plates of uneven size, the way a real skin is laid out. */
  plates(z0: number, z1: number, v0: number, v1: number, big = 1.1, doors = 0.5, skew = 0) {
    const cut = (a: number, b: number, c: number, d: number, deep: number) => {
      const L = a - b,
        H = d - c,
        k = (v: number) => (v - v0) * skew;
      if (deep > 6 || (L < big && H < big * 0.55) || (deep > 2 && this.rnd() < 0.1)) {
        const t = this.rnd() - 0.5;
        this.fill(
          [
            [a + k(c), c],
            [b + k(c), c],
            [b + k(d), d],
            [a + k(d), d],
          ],
          t > 0 ? [1, 1, 1] : [0, 0, 0],
          Math.abs(t) * 0.055,
        );
        if (this.rnd() < doors && L > 0.35 && H > 0.24)
          this.door(
            mix(a, b, 0.35 + this.rnd() * 0.3) + k((c + d) / 2),
            mix(c, d, 0.4 + this.rnd() * 0.2),
            Math.min(L * 0.62, 0.16 + this.rnd() * 0.42),
            Math.min(H * 0.6, 0.12 + this.rnd() * 0.2),
          );
        return;
      }
      if (L > H * 1.5) {
        const m = mix(a, b, 0.32 + this.rnd() * 0.36);
        this.seam([
          [m + k(c), c],
          [m + k(d), d],
        ]);
        cut(a, m, c, d, deep + 1);
        cut(m, b, c, d, deep + 1);
      } else {
        const m = mix(c, d, 0.34 + this.rnd() * 0.32);
        this.seam([
          [a + k(m), m],
          [b + k(m), m],
        ]);
        cut(a, b, c, m, deep + 1);
        cut(a, b, m, d, deep + 1);
      }
    };
    cut(z0, z1, v0, v1, 0);
  }
  /** Only inside this outline. */
  inside(p: P2[], f: () => void) {
    this.g.save();
    this.path(p);
    this.g.clip();
    f();
    this.g.restore();
  }
  /** Dirt carried back by the airflow, and patches rubbed clean or touched up. */
  wear(n = 260, z0 = 8, z1 = -6, v0 = this.row < 2 ? this.low : 0, v1 = v0 + HIGH, k = 1) {
    const g = this.g;
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const z = mix(z0, z1, this.rnd()),
        v = mix(v0, v1, this.rnd()),
        l = 0.12 + this.rnd() ** 2 * 0.9,
        dark = this.rnd() > 0.35,
        q = g.createLinearGradient(this.x(z), 0, this.x(z - l), 0),
        c: Tone = dark ? [0.06, 0.055, 0.05] : [0.9, 0.92, 0.94],
        a = (0.03 + 0.06 * this.rnd()) * k;
      q.addColorStop(0, css(c, a));
      q.addColorStop(1, css(c, 0));
      g.strokeStyle = q;
      g.lineWidth = (0.008 + this.rnd() ** 2 * 0.05) * this.S;
      g.beginPath();
      g.moveTo(this.x(z), this.y(v));
      g.lineTo(this.x(z - l), this.y(v));
      g.stroke();
    }
    for (let i = 0; i < n / 5; i++) {
      const z = mix(z0, z1, this.rnd()),
        v = mix(v0, v1, this.rnd()),
        r = (0.12 + this.rnd() * 0.5) * this.S,
        q = g.createRadialGradient(this.x(z), this.y(v), 0, this.x(z), this.y(v), r),
        d = this.rnd() > 0.5 ? 0 : 1;
      q.addColorStop(0, css([d, d, d], 0.035 * k));
      q.addColorStop(1, css([d, d, d], 0));
      g.fillStyle = q;
      g.fillRect(this.x(z) - r, this.y(v) - r, r * 2, r * 2);
    }
  }
  /** Lettering that reads the right way round on both sides. */
  text(t: string, z: number, v: number, h: number, c: Tone, a = 0.9, font = '700', lean = 0) {
    const g = this.g;
    g.save();
    g.translate(this.x(z), this.y(v));
    if (this.row === RIGHT) g.scale(-1, 1);
    if (lean) g.rotate(lean);
    g.font = `${font} ${h * this.S * 1.36}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = css(c, a);
    g.fillText(t, 0, 0);
    g.restore();
  }
  /** White sun on a disc: in full colour, or as a grey outline. */
  sun(z: number, v: number, r: number, blue: Tone | null, pale: Tone = [0.92, 0.93, 0.94], a = 1) {
    const g = this.g,
      X = this.x(z),
      Y = this.y(v),
      R = r * this.S;
    g.save();
    g.globalAlpha = a;
    g.beginPath();
    g.arc(X, Y, R, 0, 7);
    if (blue) {
      g.fillStyle = css(blue);
      g.fill();
    } else {
      g.strokeStyle = css(pale);
      g.lineWidth = R * 0.11;
      g.stroke();
    }
    g.fillStyle = css(pale);
    for (let i = 0; i < 12; i++) {
      const t = (i * Math.PI) / 6;
      g.beginPath();
      g.moveTo(X + Math.cos(t) * R * 0.88, Y + Math.sin(t) * R * 0.88);
      for (const s of [-1, 1]) g.lineTo(X + Math.cos(t + s * 0.23) * R * 0.52, Y + Math.sin(t + s * 0.23) * R * 0.52);
      g.fill();
    }
    g.beginPath();
    g.arc(X, Y, R * 0.46, 0, 7);
    g.fill();
    g.restore();
  }
  /** Red warning triangle or arrow of the ejection seat and canopy. */
  warn(z: number, v: number, r: number, c: Tone = [0.62, 0.12, 0.1]) {
    this.path([
      [z, v - r],
      [z + r * 0.95, v + r * 0.7],
      [z - r * 0.95, v + r * 0.7],
    ]);
    this.g.strokeStyle = css(c, 0.9);
    this.g.lineWidth = r * 0.28 * this.S;
    this.g.stroke();
  }
  /** Blocks of small print. */
  notes(z: number, v: number, n = 3, c: Tone = [0.1, 0.1, 0.11], a = 0.55) {
    for (let i = 0; i < n; i++)
      this.line(
        [
          [z, v - i * 0.03],
          [z - 0.1 - this.rnd() * 0.12, v - i * 0.03],
        ],
        c,
        a,
        0.011,
      );
  }
  map() {
    return once(texture(this.c, { anisotropy: 8 }));
  }
}
const lift = (c: Tone, k: number): Tone => c.map((v) => Math.min(1, v * k)) as Tone,
  blend = (a: Tone, b: Tone, k: number): Tone => a.map((v, i) => mix(v, b[i], k)) as Tone;
const STRIP: Tone = [0.6, 0.63, 0.45],
  INK: Tone = [0.15, 0.16, 0.18],
  RED: Tone = [0.58, 0.12, 0.1],
  BLUE: Tone = [0.04, 0.12, 0.4],
  WHITE: Tone = [0.92, 0.93, 0.94];

/** F-16V: dark grey on top, mid grey around the nose and tail, light grey below. */
export function viperSkin(main: Tone | null) {
  const k = new Skin(8.6, -1.32),
    show = !!main && main[2] - main[0] > 0.2,
    plain = !!main && !show,
    D: Tone = show ? main : plain ? main : [0.262, 0.288, 0.318],
    M: Tone = show ? [0.8, 0.82, 0.85] : plain ? lift(main, 1.08) : [0.415, 0.445, 0.478],
    L: Tone = show ? [0.86, 0.87, 0.89] : plain ? lift(main, 1.2) : [0.53, 0.565, 0.595],
    pale = lift(M, plain ? 1.5 : 1.22),
    number = show ? WHITE : INK;
  const FIN: P2[] = [
    [-2.0, 0.7],
    [-2.35, 0.78],
    [-4.98, 3.06],
    [-6.08, 3.06],
    [-5.0, 0.98],
    [-5.6, 0.98],
    [-5.6, 0.66],
  ];
  k.on([LEFT, RIGHT], () => {
    k.shade(-0.25, L, -0.52, L);
    {
      const g = k.g,
        q = g.createLinearGradient(0, k.y(-0.6), 0, k.y(-0.3));
      q.addColorStop(0, css(L));
      q.addColorStop(1, css(M));
      g.fillStyle = q;
      g.fillRect(0, k.row * k.H, k.c.width, k.H);
    }
    k.patch(
      [
        [9.5, 2],
        [6.3, 1.2],
        [6.2, 0.36],
        [5.2, 0.24],
        [4.0, 0.27],
        [2.7, 0.1],
        [1.4, 0.04],
        [0, 0.1],
        [-1.2, 0.02],
        [-2.4, 0.12],
        [-3.5, 0.3],
        [-4.1, 0.62],
        [-5.2, 0.8],
        [-7, 1.2],
        [-7, 6],
        [9.5, 6],
      ],
      D,
    );
    if (show) {
      k.patch(
        [
          [8.8, -0.2],
          [6.5, -0.12],
          [3.2, -0.3],
          [0, -0.36],
          [-3.6, -0.18],
          [-6, 0.1],
          [-6, -0.02],
          [-3.6, -0.32],
          [0, -0.52],
          [3.2, -0.44],
          [6.5, -0.22],
        ],
        RED,
      );
    }
    k.inside(
      [
        [8.6, 0.9],
        [-4.6, 0.9],
        [-4.6, -1.3],
        [8.6, -1.3],
      ],
      () => {
        k.seed = 41 + k.row * 9;
        k.plates(6.96, 3.95, -0.58, 0.55, 0.95, 0.6);
        k.plates(3.95, 0.9, -0.6, 0.8, 1.05, 0.55);
        k.plates(0.9, -4.5, -0.55, 0.85, 1.15, 0.5);
        k.plates(3.9, -3.5, -1.1, -0.6, 0.95, 0.75);
        for (const z of [3.95, 0.9, -2.45, -3.62])
          k.seam(
            [
              [z, -1.2],
              [z, 0.9],
            ],
            0.5,
          );
        k.seam(
          [
            [6.96, 0.02],
            [3.95, 0.02],
            [1.9, 0.12],
          ],
          0.5,
        );
      },
    );
    // radome: smooth, a little darker, with lightning strips
    k.fill(
      [
        [8.6, 1],
        [7.02, 1],
        [7.02, -1],
        [8.6, -1],
      ],
      show ? D : blend(M, [0.27, 0.29, 0.31], 0.6),
    );
    k.line(
      [
        [7.02, -0.6],
        [7.02, 0.6],
      ],
      [0, 0, 0],
      0.62,
      0.01,
    );
    for (const [a, b] of [
      [0.1, 0.2],
      [-0.16, -0.3],
    ])
      k.line(
        [
          [8.25, a * 0.3 - 0.07],
          [7.05, b],
        ],
        [0.78, 0.78, 0.74],
        0.26,
        0.012,
      );
    // fin
    k.inside(FIN, () => {
      k.base(show ? D : M);
      if (show) {
        k.patch(
          [
            [-3.2, 1.7],
            [-5.8, 2.9],
            [-5.8, 2.6],
            [-4.4, 1.3],
          ],
          RED,
        );
        k.patch(
          [
            [-3.0, 1.35],
            [-4.4, 1.25],
            [-5.8, 2.5],
            [-5.8, 1.9],
            [-4.4, 0.9],
          ],
          WHITE,
        );
      }
      k.seed = 77;
      k.plates(-2, -6.1, 0.72, 3.06, 1.0, 0.3, -0.86);
      k.seam(
        [
          [-2.45, 0.99],
          [-5.55, 0.99],
        ],
        0.55,
      );
      k.seam(
        [
          [-4.36, 0.99],
          [-5.66, 2.95],
        ],
        0.7,
      );
      k.seam(
        [
          [-4.72, 2.74],
          [-6.0, 2.74],
        ],
        0.6,
      );
      k.line(
        [
          [-2.5, 0.88],
          [-5.05, 3.06],
        ],
        [0, 0, 0],
        0.25,
        0.01,
      );
      k.wear(60, -2, -6, 0.7, 3.0, 1.2);
    });
    if (!show) {
      k.inside(FIN, () =>
        k.fill(
          [
            [-4, 2.8],
            [-6.2, 2.8],
            [-6.2, 2.98],
            [-4, 2.98],
          ],
          D,
        ),
      );
      k.text('21 FW', -5.42, 2.89, 0.12, pale, 0.85);
      k.sun(-4.86, 2.33, 0.19, null, D, 0.75);
    }
    k.text('ROCAF', -4.16, 1.68, 0.135, number, 0.82);
    k.text('6708', -4.16, 1.46, 0.175, number, 0.88);
    k.fill(
      [
        [-3.55, 1.3],
        [-4.1, 1.3],
        [-4.14, 1.23],
        [-3.55, 1.23],
      ],
      STRIP,
      0.75,
    );
    // nose, canopy sill, trunk
    k.fill(
      [
        [6.35, -0.1],
        [5.75, -0.1],
        [5.75, -0.18],
        [6.35, -0.18],
      ],
      STRIP,
      0.75,
    );
    k.fill(
      [
        [-2.75, 0.18],
        [-3.35, 0.18],
        [-3.35, 0.1],
        [-2.75, 0.1],
      ],
      STRIP,
      0.75,
    );
    k.text('708', 6.62, -0.2, 0.1, number, 0.75);
    k.warn(4.95, 0.2, 0.052);
    k.text('RESCUE', 5.35, 0.13, 0.055, [0.72, 0.6, 0.14], 0.85);
    k.line(
      [
        [5.6, 0.05],
        [5.1, 0.05],
      ],
      [0.72, 0.6, 0.14],
      0.8,
      0.018,
    );
    k.warn(4.68, 0.2, 0.052);
    k.sun(show ? -1.55 : 2.6, show ? 0.28 : -0.28, show ? 0.27 : 0.2, show ? BLUE : null, show ? WHITE : D, show ? 1 : 0.8);
    k.text('DANGER', 3.42, -0.86, 0.055, RED, 0.8);
    k.path([
      [3.65, -0.72],
      [3.18, -0.86],
      [3.65, -1.0],
    ]);
    k.g.strokeStyle = css(RED, 0.8);
    k.g.lineWidth = 0.022 * k.S;
    k.g.stroke();
    for (const [z, v] of [
      [4.3, -0.36],
      [2.0, -0.86],
      [0.2, -0.5],
      [-1.9, -0.2],
      [-3.1, -0.42],
      [5.9, 0.1],
    ] as P2[])
      k.notes(z, v, 2 + ((k.rnd() * 3) | 0), number);
    for (const [z, v] of [
      [1.55, -0.8],
      [-0.6, -0.72],
      [-2.7, -0.52],
    ] as P2[]) {
      k.g.beginPath();
      k.g.arc(k.x(z), k.y(v), 0.04 * k.S, 0, 7);
      k.g.strokeStyle = css([0, 0, 0], 0.5);
      k.g.lineWidth = 0.008 * k.S;
      k.g.stroke();
    }
    k.wear(300, 6.9, -4.6, -1.3, 0.9);
    k.fill(
      [
        [-4.05, 0.9],
        [-4.6, 0.9],
        [-4.6, -0.9],
        [-4.05, -0.9],
      ],
      [0.12, 0.11, 0.1],
      0.16,
    );
  });
  const WING: P2[] = [
    [1.9, 1.1],
    [-1.14, 4.62],
    [-2.24, 4.62],
    [-2.24, 1.1],
  ];
  k.on([TOP, UNDER], () => {
    const up = k.row === TOP;
    k.base(up ? D : L);
    if (up) {
      k.patch(
        [
          [9, 0.9],
          [9, -0.4],
          [6.05, -0.4],
          [6.05, 0.42],
          [5.3, 0.66],
          [5.1, 1.3],
          [7, 2.2],
        ],
        M,
      );
      k.patch(
        [
          [1.2, 4.3],
          [-0.9, 3.62],
          [-2.7, 3.9],
          [-3.2, 5.6],
          [1, 5.6],
        ],
        blend(D, M, 0.55),
      );
      k.patch(
        [
          [-3.35, 0.95],
          [-4.6, 1.55],
          [-6.4, 1.3],
          [-6.4, 3.6],
          [-3, 3.6],
        ],
        blend(D, M, 0.8),
      );
      if (show) {
        k.patch(
          [
            [2.5, 3.1],
            [-2.6, 3.1],
            [-2.6, 2.6],
            [2.5, 2.1],
          ],
          WHITE,
        );
        k.patch(
          [
            [2.5, 3.6],
            [-2.6, 3.6],
            [-2.6, 3.2],
            [2.5, 3.1],
          ],
          RED,
        );
      }
    }
    k.seed = up ? 191 : 311;
    k.inside(
      [
        [7.0, -0.1],
        [7.0, 0.5],
        [5.5, 0.52],
        [1.9, 1.1],
        [-4.4, 1.05],
        [-4.4, -0.1],
      ],
      () => {
        k.plates(7, 2.0, 0.0, 1.05, 0.95, 0.5);
        k.plates(2.0, -4.4, 0.0, 1.05, 1.1, 0.5);
        if (up) {
          k.line(
            [
              [2.2, 0.98],
              [-2.2, 0.98],
            ],
            INK,
            0.55,
            0.018,
          );
          k.line(
            [
              [2.2, 0.5],
              [-2.2, 0.5],
            ],
            INK,
            0.35,
            0.012,
          );
          k.notes(1.0, 0.9, 3, INK);
        }
      },
    );
    k.fill(
      [
        [8.6, 1],
        [7.02, 1],
        [7.02, -1],
        [8.6, -1],
      ],
      show ? D : blend(up ? M : L, [0.27, 0.29, 0.31], 0.6),
    );
    k.line(
      [
        [7.02, -0.1],
        [7.02, 0.6],
      ],
      [0, 0, 0],
      0.62,
      0.01,
    );
    k.inside(WING, () => {
      k.plates(1.9, -2.3, 1.1, 4.62, 1.15, up ? 0.35 : 0.75, -0.42);
      k.seam(
        [
          [1.36, 1.1],
          [-1.02, 4.62],
        ],
        0.6,
      );
      k.seam(
        [
          [-1.36, 1.1],
          [-1.8, 3.62],
        ],
        0.7,
      );
      k.seam(
        [
          [0.3, 1.1],
          [-1.42, 4.62],
        ],
        0.45,
      );
      k.seam(
        [
          [-0.55, 1.1],
          [-1.62, 4.62],
        ],
        0.4,
      );
      k.seam(
        [
          [1.6, 3.62],
          [-2.3, 3.62],
        ],
        0.55,
      );
      if (up) {
        k.line(
          [
            [-1.22, 1.2],
            [-1.66, 3.55],
          ],
          INK,
          0.5,
          0.012,
        );
        for (const x of [1.5, 2.4, 3.2]) k.text('NO STEP', -1.7, x, 0.05, INK, 0.6, '700');
      } else
        for (const x of [1.45, 2.5, 3.5]) {
          k.fill(
            [
              [0.3, x - 0.07],
              [-1.6, x - 0.07],
              [-1.6, x + 0.07],
              [0.3, x + 0.07],
            ],
            [0, 0, 0],
            0.07,
          );
          k.door(-0.6, x, 0.5, 0.1);
        }
    });
    k.sun(
      -0.72,
      3.15,
      0.36,
      show || (up && k.row === TOP && plain) ? BLUE : null,
      show ? WHITE : up ? M : blend(L, D, 0.6),
      show ? 1 : 0.85,
    );
    k.inside(
      [
        [-3.6, 1.0],
        [-5.2, 2.82],
        [-6.05, 2.82],
        [-6.05, 1.0],
      ],
      () => {
        k.plates(-3.6, -6.1, 1.0, 2.82, 0.8, 0.2, -0.5);
        k.line(
          [
            [-3.8, 1.0],
            [-5.3, 2.75],
          ],
          [0, 0, 0],
          0.2,
          0.014,
        );
      },
    );
    k.fill(
      [
        [-3.2, 1.1],
        [-3.65, 1.1],
        [-3.65, 1.02],
        [-3.2, 1.02],
      ],
      STRIP,
      0.6,
    );
    if (!up)
      for (const [z, v, l, h] of [
        [3.35, 0.16, 1.1, 0.3],
        [-0.4, 0.45, 1.9, 0.62],
      ]) {
        k.door(z, v, l, h, 0.75);
        k.notes(z, v, 3, INK);
      }
    k.wear(420, 7, -6, 0, 4.7, up ? 1 : 1.3);
  });
  return k;
}
export { STRIP, INK, RED, BLUE, WHITE, lift, blend };

/** F-CK-1: two greys in large soft patches, dark radome, name in brush script by the nose. */
export function kingSkin(main: Tone | null) {
  const k = new Skin(8.6, -1.32),
    show = !!main && main[0] - main[2] > 0.2,
    pale = !!main && !show,
    D: Tone = pale ? [0.46, 0.5, 0.54] : [0.265, 0.31, 0.355],
    M: Tone = pale ? [0.6, 0.635, 0.665] : [0.505, 0.54, 0.56],
    L: Tone = pale ? [0.69, 0.72, 0.74] : [0.64, 0.655, 0.645],
    cone: Tone = [0.255, 0.272, 0.29],
    num: Tone = [0.76, 0.79, 0.8];
  const FIN: P2[] = [
    [-1.6, 0.5],
    [-2.35, 0.72],
    [-4.95, 2.95],
    [-5.95, 2.95],
    [-5.45, 0.5],
  ];
  k.on([LEFT, RIGHT], () => {
    k.base(M);
    k.patch(
      [
        [9, -0.25],
        [6, -0.32],
        [4.8, -0.46],
        [3.4, -0.36],
        [2.1, -0.52],
        [0.4, -0.42],
        [-1.5, -0.46],
        [-3.3, -0.3],
        [-6, -0.2],
        [-6, -3],
        [9, -3],
      ],
      L,
    );
    k.patch(
      [
        [6.55, 0.05],
        [6.7, -0.6],
        [5.7, -0.6],
        [5.5, -0.1],
        [5.9, 0.3],
        [6.55, 0.6],
      ],
      L,
    );
    k.patch(
      [
        [5.2, 0.95],
        [5.0, 0.36],
        [4.1, 0.24],
        [3.2, 0.36],
        [2.5, 0.2],
        [1.5, 0.12],
        [0.8, 0.28],
        [-0.2, 0.18],
        [-0.9, -0.05],
        [-1.9, 0.02],
        [-2.6, 0.3],
        [-3.4, 0.2],
        [-4.2, 0.02],
        [-5.6, 0.16],
        [-6, 1.4],
        [0, 1.5],
      ],
      D,
    );
    k.inside(
      [
        [6.6, 1],
        [-4.7, 1],
        [-4.7, -1.3],
        [6.6, -1.3],
      ],
      () => {
        k.seed = 53 + k.row * 7;
        k.plates(6.5, 3.6, -0.5, 0.62, 0.95, 0.65);
        k.plates(3.6, 1.0, -0.6, 0.9, 1.0, 0.5);
        k.plates(1.0, -4.55, -0.7, 0.85, 1.1, 0.55);
        for (const z of [5.35, 3.6, 1.0, -1.25, -3.05])
          k.seam(
            [
              [z, -1],
              [z, 1],
            ],
            0.5,
          );
        k.seam(
          [
            [6.5, 0.05],
            [2.4, 0.05],
          ],
          0.45,
        );
      },
    );
    k.fill(
      [
        [8.6, 1],
        [6.55, 1],
        [6.55, -1],
        [8.6, -1],
      ],
      cone,
    );
    k.line(
      [
        [6.55, -0.5],
        [6.55, 0.6],
      ],
      [0, 0, 0],
      0.6,
      0.01,
    );
    k.inside(FIN, () => {
      k.base(show ? RED : M);
      if (show) {
        k.patch(
          [
            [-1, 0.4],
            [-3.0, 0.98],
            [-4.3, 1.05],
            [-5.9, 1.55],
            [-5.9, 0.3],
          ],
          WHITE,
        );
        k.patch(
          [
            [-1, 0.4],
            [-2.7, 0.88],
            [-4.3, 0.9],
            [-5.9, 1.36],
            [-5.9, 0.3],
          ],
          BLUE,
        );
        k.line(
          [
            [-3.6, 1.55],
            [-5.7, 2.35],
          ],
          WHITE,
          1,
          0.05,
        );
        k.line(
          [
            [-3.9, 1.88],
            [-5.7, 2.56],
          ],
          WHITE,
          1,
          0.03,
        );
      } else {
        k.patch(
          [
            [-3.0, 1.9],
            [-4.4, 1.75],
            [-4.75, 1.3],
            [-5.7, 1.25],
            [-6.2, 1.9],
            [-6.2, 3.4],
            [-3, 3.4],
          ],
          D,
        );
        k.patch(
          [
            [-1, 0.3],
            [-2.2, 0.85],
            [-3.0, 0.95],
            [-3.5, 0.62],
            [-3.4, 0.3],
          ],
          D,
        );
      }
      k.seed = 91;
      k.plates(-1.8, -6, 0.72, 2.95, 1.05, 0.25, -0.86);
      k.seam(
        [
          [-4.52, 0.8],
          [-5.56, 2.7],
        ],
        0.7,
      );
      k.seam(
        [
          [-4.9, 2.7],
          [-5.9, 2.7],
        ],
        0.6,
      );
      k.line(
        [
          [-2.35, 0.86],
          [-4.95, 2.92],
        ],
        [0, 0, 0],
        0.25,
        0.01,
      );
      k.wear(60, -1.5, -6, 0.6, 2.9, 1.2);
    });
    if (!show) k.sun(-4.92, 2.18, 0.2, null, num, 0.6);
    else k.sun(-3.35, 0.98, 0.17, null, WHITE, 1);
    k.text('1428', -4.1, show ? 1.3 : 1.22, 0.2, show ? WHITE : num, 0.92);
    k.text('84-8046', -4.06, show ? 1.08 : 1.01, 0.115, show ? WHITE : num, 0.85);
    k.fill(
      [
        [-3.72, 1.62],
        [-4.05, 1.86],
        [-4.05, 1.78],
        [-3.72, 1.54],
      ],
      STRIP,
      0.6,
    );
    // nose lettering, roundel, warnings
    k.text('經國', 5.98, 0.02, 0.17, INK, 0.72, '500');
    k.sun(2.95, -0.1, 0.165, BLUE, WHITE, 0.95);
    k.fill(
      [
        [4.95, 0.16],
        [4.5, 0.16],
        [4.5, 0.1],
        [4.95, 0.1],
      ],
      STRIP,
      0.75,
    );
    k.fill(
      [
        [-2.2, 0.4],
        [-2.8, 0.4],
        [-2.8, 0.32],
        [-2.2, 0.32],
      ],
      STRIP,
      0.6,
    );
    k.fill(
      [
        [4.24, 0.1],
        [4.12, 0.1],
        [4.12, -0.05],
        [4.24, -0.05],
      ],
      [0.8, 0.52, 0.08],
    );
    k.line(
      [
        [4.06, 0.03],
        [3.86, 0.03],
      ],
      [0.8, 0.52, 0.08],
      0.9,
      0.03,
    );
    k.warn(3.42, 0.34, 0.055);
    k.warn(3.98, 0.38, 0.05);
    {
      const g = k.g;
      k.path(
        [
          [2.24, 0.02],
          [2.58, -0.16],
          [2.36, -0.5],
        ],
        false,
      );
      g.strokeStyle = css(RED, 0.95);
      g.lineWidth = 0.055 * k.S;
      g.lineJoin = 'miter';
      g.stroke();
      g.strokeStyle = css(WHITE, 0.8);
      g.lineWidth = 0.012 * k.S;
      g.setLineDash([0.02 * k.S, 0.02 * k.S]);
      g.stroke();
      g.setLineDash([]);
      g.lineJoin = 'round';
    }
    k.fill(
      [
        [6.15, 0.3],
        [5.95, 0.3],
        [5.95, 0.2],
        [6.15, 0.2],
      ],
      [0.42, 0.45, 0.47],
    );
    for (const [z, v] of [
      [5.3, -0.2],
      [4.6, -0.3],
      [1.3, -0.5],
      [-0.4, -0.35],
      [-2.2, -0.25],
      [-3.6, 0.0],
    ] as P2[])
      k.notes(z, v, 2 + ((k.rnd() * 3) | 0));
    k.wear(320, 6.4, -4.6, -1.0, 0.95, 1.15);
    k.fill(
      [
        [-4.1, 1],
        [-4.6, 1],
        [-4.6, -1],
        [-4.1, -1],
      ],
      [0.12, 0.11, 0.1],
      0.18,
    );
  });
  k.on([TOP, UNDER], () => {
    const up = k.row === TOP;
    k.base(up ? D : L);
    if (up) {
      k.patch(
        [
          [8, 0.9],
          [6.5, 0.6],
          [5.4, 0.3],
          [4.7, 0.45],
          [4.6, 1],
          [7, 1.6],
        ],
        M,
      );
      k.patch(
        [
          [1.0, 2.0],
          [0.4, 3.0],
          [-0.4, 3.2],
          [-1.0, 2.75],
          [-1.4, 3.2],
          [-2.6, 3.1],
          [-2.6, 1.9],
          [-1.5, 1.6],
          [-0.4, 2.0],
        ],
        M,
      );
      k.patch(
        [
          [0.6, 4.1],
          [-0.6, 3.95],
          [-2.2, 4.2],
          [-2.2, 5],
          [0.6, 5],
        ],
        M,
      );
      k.patch(
        [
          [-2.9, 0.75],
          [-4.1, 1.25],
          [-5.2, 1.6],
          [-5.2, 0.8],
          [-4.0, 0.4],
        ],
        M,
      );
      k.patch(
        [
          [2.4, 0.5],
          [1.4, 0.72],
          [0.2, 0.5],
          [0.3, -0.3],
          [2.2, -0.3],
        ],
        blend(D, M, 0.45),
      );
      if (show)
        k.patch(
          [
            [1.2, 3.35],
            [-2.4, 3.35],
            [-2.4, 3.05],
            [1.2, 2.75],
          ],
          RED,
        );
    } else {
      k.patch(
        [
          [1.0, 2.2],
          [0.2, 3.2],
          [-1.0, 3.0],
          [-2.4, 3.6],
          [-2.4, 2.4],
          [-0.8, 1.9],
        ],
        M,
      );
      k.patch(
        [
          [-3, 1.4],
          [-4.0, 2.1],
          [-5.2, 2.8],
          [-5.2, 1.6],
        ],
        M,
      );
    }
    k.seed = up ? 211 : 331;
    k.inside(
      [
        [6.5, -0.1],
        [6.5, 0.4],
        [4.7, 0.55],
        [1.8, 1.26],
        [-4.6, 1.2],
        [-4.6, -0.1],
      ],
      () => {
        k.plates(6.5, 1.6, 0, 1.2, 0.95, 0.5);
        k.plates(1.6, -4.6, 0, 1.25, 1.05, 0.55);
        if (up) {
          for (const z of [1.0, -0.8])
            for (let i = 0; i < 5; i++)
              k.line(
                [
                  [z - i * 0.035, 0.36],
                  [z - i * 0.035, 0.52],
                ],
                INK,
                0.8,
                0.018,
              );
          k.line(
            [
              [1.6, 1.12],
              [-2.0, 1.12],
            ],
            INK,
            0.45,
            0.016,
          );
          k.line(
            [
              [-2.9, 0.0],
              [-2.9, 1.2],
            ],
            RED,
            0.75,
            0.035,
          );
        }
      },
    );
    k.fill(
      [
        [8.6, 1],
        [6.55, 1],
        [6.55, -1],
        [8.6, -1],
      ],
      cone,
    );
    k.line(
      [
        [6.55, -0.1],
        [6.55, 0.6],
      ],
      [0, 0, 0],
      0.6,
      0.01,
    );
    k.inside(
      [
        [1.25, 1.24],
        [-0.5, 4.45],
        [-1.5, 4.45],
        [-2.1, 1.24],
      ],
      () => {
        k.plates(1.3, -2.1, 1.24, 4.4, 1.1, up ? 0.35 : 0.7, -0.3);
        k.seam(
          [
            [0.74, 1.3],
            [-0.6, 4.36],
          ],
          0.65,
        );
        k.seam(
          [
            [-1.3, 1.3],
            [-1.24, 4.12],
          ],
          0.7,
        );
        k.seam(
          [
            [0.0, 1.3],
            [-0.85, 4.36],
          ],
          0.4,
        );
        if (up) {
          k.line(
            [
              [-1.16, 1.4],
              [-1.12, 4.0],
            ],
            INK,
            0.5,
            0.012,
          );
          for (const x of [1.8, 3.0]) k.text('NO STEP', -1.62, x, 0.05, INK, 0.6);
        }
      },
    );
    k.sun(-0.45, 2.55, 0.3, show ? BLUE : null, show ? WHITE : up ? L : D, 0.8);
    k.inside(
      [
        [-3.0, 1.1],
        [-4.2, 2.66],
        [-4.9, 2.66],
        [-5.0, 1.1],
      ],
      () => k.plates(-3.0, -5.0, 1.1, 2.62, 0.8, 0.2, -0.5),
    );
    if (!up)
      for (const [z, v, l, h] of [
        [4.4, 0.0, 1.7, 0.3],
        [-0.2, 0.92, 1.5, 0.46],
      ]) {
        k.door(z, v, l, h, 0.75);
        k.notes(z, v + 0.05, 3);
      }
    k.wear(420, 6.5, -5, 0, 4.5, up ? 1 : 1.3);
  });
  return k;
}

/** Mirage 2000-5: pale and mid grey in wide waves, grey radome, small black lettering. */
export function mirageSkin(main: Tone | null) {
  const k = new Skin(8.45, -1.02),
    show = !!main && main[2] - main[0] > 0.3,
    navy = !!main && !show,
    L: Tone = navy ? [0.42, 0.52, 0.61] : [0.655, 0.68, 0.69],
    D: Tone = navy ? [0.22, 0.3, 0.39] : [0.48, 0.515, 0.54],
    U: Tone = navy ? [0.5, 0.58, 0.65] : [0.6, 0.63, 0.645],
    cone: Tone = navy ? [0.16, 0.2, 0.25] : [0.335, 0.36, 0.385],
    AMBER: Tone = [0.82, 0.55, 0.08];
  const FIN: P2[] = [
    [-0.3, 0.95],
    [-1.5, 1.28],
    [-4.65, 3.22],
    [-5.4, 3.7],
    [-6.0, 3.7],
    [-5.75, 3.1],
    [-5.2, 0.95],
  ];
  k.on([LEFT, RIGHT], () => {
    k.base(L);
    k.patch(
      [
        [5.3, 1.0],
        [5.0, 0.42],
        [4.4, 0.05],
        [3.7, 0.02],
        [3.1, 0.24],
        [2.9, 0.62],
        [2.4, 0.86],
        [1.7, 0.9],
        [1.2, 1.5],
        [5, 1.7],
      ],
      D,
    );
    k.patch(
      [
        [1.3, 0.25],
        [0.7, 0.6],
        [0.1, 0.98],
        [-0.9, 1.02],
        [-1.7, 0.78],
        [-1.9, 0.42],
        [-2.6, 0.25],
        [-3.0, -0.2],
        [-1.5, -0.3],
        [0.4, -0.12],
      ],
      D,
    );
    k.patch(
      [
        [-3.6, 1.4],
        [-3.5, 0.86],
        [-4.0, 0.55],
        [-4.7, 0.5],
        [-5.6, 0.7],
        [-5.6, 1.5],
      ],
      D,
    );
    k.inside(
      [
        [6.35, 1.4],
        [-5.5, 1.4],
        [-5.5, -0.6],
        [6.35, -0.6],
      ],
      () => {
        k.seed = 67 + k.row * 7;
        k.plates(6.3, 3.4, -0.4, 0.95, 0.95, 0.7);
        k.plates(3.4, 0.6, -0.4, 1.25, 1.05, 0.5);
        k.plates(0.6, -5.4, -0.4, 1.25, 1.1, 0.5);
        for (const z of [5.45, 3.4, 1.9, -0.6, -2.7, -4.35])
          k.seam(
            [
              [z, -0.5],
              [z, 1.3],
            ],
            0.5,
          );
        k.seam(
          [
            [6.3, 0.16],
            [3.4, 0.2],
          ],
          0.45,
        );
      },
    );
    k.fill(
      [
        [8.45, 1],
        [6.32, 1],
        [6.32, -1],
        [8.45, -1],
      ],
      cone,
    );
    k.line(
      [
        [6.32, -0.4],
        [6.32, 0.6],
      ],
      [0, 0, 0],
      0.6,
      0.01,
    );
    for (const v of [0.18, -0.04])
      k.line(
        [
          [7.9, 0.03],
          [6.4, v],
        ],
        [0.7, 0.7, 0.66],
        0.22,
        0.01,
      );
    k.inside(FIN, () => {
      k.base(show ? BLUE : L);
      if (show) {
        k.patch(
          [
            [-2, 1.7],
            [-6, 3.1],
            [-6, 2.75],
            [-3, 1.5],
          ],
          WHITE,
        );
        k.patch(
          [
            [-2, 1.4],
            [-6, 2.7],
            [-6, 2.0],
            [-3, 1.2],
          ],
          RED,
        );
      } else {
        k.patch(
          [
            [-2.4, 1.6],
            [-3.4, 1.85],
            [-4.0, 1.52],
            [-4.7, 1.62],
            [-5.1, 2.15],
            [-5.9, 2.3],
            [-6.2, 0.6],
            [-2, 0.6],
          ],
          D,
        );
        k.patch(
          [
            [-4.3, 3.0],
            [-5.2, 2.86],
            [-6.2, 3.05],
            [-6.2, 4],
            [-4, 4],
          ],
          blend(L, D, 0.35),
        );
      }
      k.seed = 95;
      k.plates(-0.8, -6, 1.2, 3.2, 1.05, 0.25, -1.2);
      k.seam(
        [
          [-4.42, 1.32],
          [-5.48, 3.12],
        ],
        0.7,
      );
      k.seam(
        [
          [-4.6, 3.18],
          [-5.8, 3.18],
        ],
        0.6,
      );
      k.line(
        [
          [-1.62, 1.4],
          [-4.62, 3.12],
        ],
        [0, 0, 0],
        0.25,
        0.01,
      );
      k.wear(60, -1, -6, 1.1, 3.5, 1.2);
    });
    k.text('2037', -4.3, 2.22, 0.2, show ? WHITE : INK, 0.8);
    k.text('EI37', -4.3, 2.0, 0.11, show ? WHITE : INK, 0.7);
    k.text('Mirage 2000-5', 4.6, 0.02, 0.135, INK, 0.75, 'italic 600');
    k.sun(-4.05, 0.62, 0.2, show ? BLUE : null, show ? WHITE : navy ? L : INK, show ? 1 : 0.55);
    k.warn(3.62, 0.62, 0.07);
    k.warn(3.05, 0.55, 0.075);
    k.fill(
      [
        [2.62, 1.09],
        [2.0, 1.09],
        [2.0, 1.02],
        [2.62, 1.02],
      ],
      AMBER,
      0.9,
    );
    k.text('RESCUE', 2.3, 1.055, 0.045, INK, 0.9);
    k.line(
      [
        [2.75, 1.055],
        [2.6, 1.055],
      ],
      AMBER,
      0.9,
      0.05,
    );
    k.fill(
      [
        [4.85, 0.36],
        [4.35, 0.36],
        [4.35, 0.29],
        [4.85, 0.29],
      ],
      STRIP,
      0.6,
    );
    k.fill(
      [
        [-1.9, 0.98],
        [-2.6, 0.98],
        [-2.6, 0.9],
        [-1.9, 0.9],
      ],
      STRIP,
      0.6,
    );
    for (const [z, v] of [
      [5.9, 0.0],
      [5.1, -0.15],
      [2.6, 0.2],
      [1.1, 0.75],
      [-0.9, 0.45],
      [-2.4, 0.7],
      [-3.3, 0.15],
    ] as P2[])
      k.notes(z, v, 2 + ((k.rnd() * 3) | 0));
    k.wear(340, 6.2, -5.3, -0.45, 1.3, 1.15);
    k.fill(
      [
        [-4.95, 1.3],
        [-5.5, 1.3],
        [-5.5, -0.5],
        [-4.95, -0.5],
      ],
      [0.12, 0.11, 0.1],
      0.15,
    );
  });
  k.on([TOP, UNDER], () => {
    const up = k.row === TOP;
    k.base(up ? L : U);
    if (up) {
      k.patch(
        [
          [4.6, -0.4],
          [4.5, 0.6],
          [3.2, 0.9],
          [2.4, 0.62],
          [1.6, 0.9],
          [1.0, 0.3],
          [1.4, -0.4],
        ],
        D,
      );
      k.patch(
        [
          [1.4, 0.7],
          [0.7, 1.5],
          [0.2, 2.2],
          [-0.6, 2.4],
          [-1.2, 1.9],
          [-1.0, 1.1],
          [-0.2, 0.6],
        ],
        D,
      );
      k.patch(
        [
          [-1.5, 2.6],
          [-2.1, 3.3],
          [-2.8, 3.7],
          [-4.4, 3.7],
          [-4.4, 2.5],
          [-3.0, 2.2],
        ],
        D,
      );
      k.patch(
        [
          [-2.0, 0.2],
          [-2.4, 1.0],
          [-3.2, 1.3],
          [-4.6, 1.1],
          [-4.6, 0.3],
        ],
        D,
      );
      if (show)
        k.patch(
          [
            [0.4, 2.9],
            [-4.2, 3.1],
            [-4.2, 2.6],
            [0.8, 2.5],
          ],
          RED,
        );
    }
    k.seed = up ? 223 : 341;
    k.inside(
      [
        [6.3, -0.1],
        [6.3, 0.35],
        [3.4, 0.65],
        [-5.4, 0.8],
        [-5.4, -0.1],
      ],
      () => {
        k.plates(6.3, 1.6, 0, 0.8, 0.95, 0.45);
        k.plates(1.6, -5.4, 0, 0.8, 1.1, 0.5);
      },
    );
    k.fill(
      [
        [8.45, 1],
        [6.32, 1],
        [6.32, -1],
        [8.45, -1],
      ],
      cone,
    );
    k.line(
      [
        [6.32, -0.1],
        [6.32, 0.6],
      ],
      [0, 0, 0],
      0.6,
      0.01,
    );
    k.inside(
      [
        [2.95, 0.62],
        [-3.4, 4.52],
        [-3.6, 4.52],
        [-3.95, 0.62],
      ],
      () => {
        k.plates(2.6, -4.0, 0.75, 4.5, 1.15, up ? 0.35 : 0.7, 0);
        k.seam(
          [
            [1.05, 1.62],
            [-3.52, 4.5],
          ],
          0.65,
        );
        k.seam(
          [
            [-3.3, 0.8],
            [-3.1, 4.5],
          ],
          0.7,
        );
        k.seam(
          [
            [-3.2, 2.61],
            [-4.0, 2.61],
          ],
          0.7,
        );
        for (const z of [0.2, -1.1, -2.2])
          k.seam(
            [
              [z, 0.8],
              [z - 0.02, 0.62 + (2.65 - z) / 1.6],
            ],
            0.45,
          );
        if (up) {
          k.line(
            [
              [-3.18, 0.9],
              [-2.98, 4.4],
            ],
            INK,
            0.5,
            0.012,
          );
          for (const x of [1.4, 2.2, 3.4]) k.text('NO STEP', -3.62, x, 0.05, INK, 0.6);
        }
      },
    );
    k.sun(-2.1, 2.75, 0.36, show ? BLUE : null, show ? WHITE : navy ? U : blend(L, INK, 0.45), show ? 1 : 0.75);
    if (!up)
      for (const [z, v, l, h] of [
        [4.35, 0.0, 1.0, 0.24],
        [-0.1, 0.95, 1.6, 0.6],
      ]) {
        k.door(z, v, l, h, 0.75);
        k.notes(z, v + 0.05, 3);
      }
    k.wear(420, 6.3, -5.3, 0, 4.5, up ? 1 : 1.3);
  });
  return k;
}
