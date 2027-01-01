// The moving maps.

import { AIRPORTS } from '../world/airport';
import { REGION } from '../core/region';
import { clamp } from '../core/core';
import type { Vec } from '../core/domain';
import { C } from './instruments';
import { SANS } from '../core/lang';
import { ISLES } from '../core/places';
import type { Terrain } from '../world/terrain';

/** The lands between the maps, for charts that reach beyond this one. Asked for when the first of those is drawn. */
let wide: HTMLImageElement = null;
export const wideReady = () => !!wide?.complete && wide.naturalWidth > 0;
export function askWide() {
  if (wide) return;
  wide = new Image();
  wide.src = `data/wide-${REGION.id}.webp`;
}
function beyond(x: number, z: number, r: number) {
  const a = REGION.mapped[0];
  if (x - r > a[0] && z - r > a[1] && x + r < a[2] && z + r < a[3]) return false;
  askWide();
  return wideReady();
}
/** Moving map made of the satellite tiles that are loaded. Used by the light aircraft and the hand-held map. */

export function photoMap(
  g: CanvasRenderingContext2D,
  sim: { terrain: Terrain; f: { p: number[] } },
  x: number,
  z: number,
  radius: number,
  w: number,
  h: number,
  up = 0,
) {
  g.fillStyle = 'rgb(25,45,62)';
  g.fillRect(0, 0, w, h);
  const k = Math.min(w, h) / 2 / radius;
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  g.translate(w / 2, h / 2);
  g.rotate(-up);
  g.scale(k, k);
  g.translate(-x, -z);
  const L = radius > 60000 ? 2 : radius > 28000 ? 3 : radius > 12000 ? 4 : 5,
    all = [...sim.terrain.tiles.values()]
      .filter(
        (t) =>
          t.ready &&
          t.photo &&
          t.l <= L &&
          Math.abs(t.x0 + t.size / 2 - x) < t.size / 2 + radius * 2.2 &&
          Math.abs(t.z0 + t.size / 2 - z) < t.size / 2 + radius * 2.2,
      )
      .sort((a, b) => a.l - b.l);
  if (beyond(x, z, (radius * Math.hypot(w, h)) / Math.min(w, h))) {
    const [a, b, c, d] = REGION.wide;
    g.drawImage(wide, a, b, c - a, d - b);
  }
  for (const t of all)
    try {
      g.drawImage(t.photo, t.x0, t.z0, t.size + 1 / k, t.size + 1 / k);
    } catch {
      /* evicted while drawing */
    }
  return { k, end: () => g.restore() };
}
/** A word on the map, in screen pixels: its anchor, and the places around it where it may stand, best first. */
export interface Tag {
  x: number;
  y: number;
  t: string;
  c: string;
  n: number;
  at: [number, number][];
}
type Box = [number, number, number, number];
const NAMES = `${SANS}, sans-serif`;
export const round = (d: number): [number, number][] => [
  [0, d],
  [0, -d],
  [d, 0],
  [-d, 0],
  [d, -d],
  [d, d],
  [-d, -d],
  [-d, d],
];
/** Writes the tags in order of importance. One that finds no free place is left out, and shows once the map is zoomed in. */
export function tagsOut(g: CanvasRenderingContext2D, w: number, h: number, tags: Tag[], used: Box[]) {
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(0,0,0,.72)';
  for (const q of tags) {
    if (q.x < 0 || q.y < 0 || q.x > w || q.y > h) continue;
    g.font = `700 ${q.n}px ${NAMES}`;
    const a = g.measureText(q.t).width / 2 + 2,
      b = q.n * 0.6 + 1;
    for (const [dx, dy] of q.at) {
      const x = clamp(q.x + dx + Math.sign(dx) * a, a + 3, w - a - 3),
        y = q.y + dy + Math.sign(dy) * b;
      if (y < b + 2 || y > h - b - 2 || (dx && !dy && Math.abs(x - q.x) < a)) continue;
      if (used.some((u) => x + a > u[0] && x - a < u[2] && y + b > u[1] && y - b < u[3])) continue;
      used.push([x - a, y - b, x + a, y + b]);
      g.strokeText(q.t, x, y);
      g.fillStyle = q.c;
      g.fillText(q.t, x, y);
      break;
    }
  }
  g.restore();
}
/** Other aircraft are open diamonds, as on a real traffic display, so that the only arrow on the map is the player's own. */
export function diamond(g: CanvasRenderingContext2D, x: number, y: number, n = 6) {
  g.beginPath();
  g.moveTo(x, y - n);
  g.lineTo(x + n, y);
  g.lineTo(x, y + n);
  g.lineTo(x - n, y);
  g.closePath();
  g.lineJoin = 'miter';
  g.strokeStyle = 'rgba(0,0,0,.75)';
  g.lineWidth = 4.5;
  g.stroke();
  g.strokeStyle = TRAFFIC;
  g.lineWidth = 2;
  g.stroke();
}
export const TRAFFIC = '#7fe6ff';
/** Draws the moving map: satellite picture, airports, route and traffic. */
export function chart(
  g: CanvasRenderingContext2D,
  sim,
  w: number,
  h: number,
  { radius, x = sim.f.p[0], z = sim.f.p[2], up = 0, names = true, calls = false, keep = [] }: any = {},
) {
  const { f, plan } = sim,
    m = photoMap(g, sim, x, z, radius, w, h, up),
    px = 1 / m.k,
    spot = (X: number, Z: number): [number, number] => {
      const a = (X - x) * m.k,
        b = (Z - z) * m.k;
      return [w / 2 + a * Math.cos(up) + b * Math.sin(up), h / 2 - a * Math.sin(up) + b * Math.cos(up)];
    },
    used: Box[] = [...keep],
    ends: Tag[] = [],
    stands: Tag[] = [],
    tag = (X: number, Z: number, t: string, c: string, n: number, at: [number, number][]): Tag => {
      const [a, b] = spot(X, Z);
      return { x: a, y: b, t, c, n, at };
    },
    hold = (X: number, Z: number, n: number) => {
      const [a, b] = spot(X, Z);
      used.push([a - n, b - n, a + n, b + n]);
    };
  const flat = (X: number, Z: number, fn) => {
    g.save();
    g.translate(X, Z);
    g.scale(px, px);
    g.rotate(up);
    fn();
    g.restore();
  };
  g.fillStyle = 'rgba(8,16,24,.16)';
  g.fillRect(x - radius * 3, z - radius * 3, radius * 6, radius * 6);
  if (sim.airport) {
    const d = sim.airport.d;
    g.lineCap = 'round';
    if (radius < 9000) {
      g.strokeStyle = 'rgba(230,190,60,.85)';
      g.lineWidth = 1.5 * px;
      for (const t of d.taxiways) {
        g.beginPath();
        t.p.forEach((p: Vec, i: number) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
        g.stroke();
      }
    }
    g.strokeStyle = '#fff';
    for (const r of d.runways) {
      g.lineWidth = Math.max(3 * px, r.w);
      g.beginPath();
      g.moveTo(...(r.a.slice(0, 2) as [any, any]));
      g.lineTo(...(r.b.slice(0, 2) as [any, any]));
      g.stroke();
    }
    if (names && radius < 5000) {
      const used = [];
      for (const s of d.stands) {
        if (used.some((q) => Math.abs(q[0] - s.p[0]) + Math.abs(q[1] - s.p[1]) < 38 * px)) continue;
        used.push(s.p);
        stands.push(tag(s.p[0], s.p[1], s.ref, '#fff', 11, [[0, 0]]));
      }
    }
    for (const e of d.ends)
      if (radius < 12000) ends.push(tag(e.x - Math.sin(e.h) * 260, e.z + Math.cos(e.h) * 260, e.name, '#fff', 14, [[0, 0], ...round(9)]));
    if (sim.taxi?.path && radius < 9000) {
      g.strokeStyle = '#39c2ff';
      g.lineWidth = 4 * px;
      g.beginPath();
      sim.taxi.path.forEach((p: Vec, i: number) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
      g.stroke();
    }
  }
  if (plan?.active) {
    g.strokeStyle = C.magenta;
    g.lineWidth = 3 * px;
    g.beginPath();
    g.moveTo(...((plan.dep ? [plan.dep.x, plan.dep.z] : plan.origin) as [any, any]));
    for (const p of plan.points) g.lineTo(p.x, p.z);
    g.stroke();
    plan.points.forEach((p, i) =>
      flat(p.x, p.z, () => {
        g.fillStyle = i === plan.i ? '#fff' : C.magenta;
        g.beginPath();
        g.arc(0, 0, p.auto ? 2.5 : 4, 0, 7);
        g.fill();
      }),
    );
  }
  const air = (sim.traffic?.list ?? []).filter((t) => !t.parked);
  for (const t of air) flat(t.p[0], t.p[2], () => diamond(g, 0, 0, names ? 6 : 5));
  const far = sim.abroad && radius > 60000 ? sim.abroad : null,
    fields = [...(names ? AIRPORTS : []), ...(far ? [far] : [])];
  if (fields.length)
    for (const a of fields)
      flat(a.x, a.z, () => {
        g.strokeStyle = '#fff';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(0, 0, 6, 0, 7);
        g.stroke();
      });
  flat(f.p[0], f.p[2], () => {
    g.rotate(f.heading - up);
    g.fillStyle = '#fff';
    g.strokeStyle = '#000';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, -13);
    g.lineTo(9, 10);
    g.lineTo(0, 5);
    g.lineTo(-9, 10);
    g.closePath();
    g.fill();
    g.stroke();
  });
  m.end();
  // the words last, over everything: the next point, airports, runway ends, the rest of the route, other aircraft, stands
  const P = plan?.active && !(far && !names) ? plan.points.map((p) => tag(p.x, p.z, p.name, '#fff', 12, round(8))) : [],
    next: Tag[] = P.length ? P.splice(plan.i, 1) : [];
  hold(f.p[0], f.p[2], 13);
  if (plan?.active) for (const p of plan.points) hold(p.x, p.z, 4);
  for (const t of air) hold(t.p[0], t.p[2], 6);
  tagsOut(
    g,
    w,
    h,
    [
      ...next,
      ...[...fields].reverse().map((a) => {
        hold(a.x, a.z, 6);
        return tag(a.x, a.z, `${a.short} ${a.code ?? `${a.iata} / ${a.icao}`}`, '#fff', 13, [...round(10), [0, -26], [0, 26]]);
      }),
      ...ends,
      ...P,
      ...(calls && radius > 20000
        ? ISLES.map((q) => tag(q.x as number, q.z as number, q.name as string, '#cfe6d8', 12, [[0, 0], ...round(9)]))
        : []),
      ...(calls ? air.map((t) => tag(t.p[0], t.p[2], t.callsign ?? '', TRAFFIC, 11, round(9))) : []),
      ...stands,
    ],
    used,
  );
}
