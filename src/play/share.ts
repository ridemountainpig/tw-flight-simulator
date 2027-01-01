// A link that opens the simulator at the same place: where the aircraft is, which one it is, the time and the weather.
// Everything is in the address, so no server takes part: ?map=tw&fly=B787&x=92299&z=-125899&alt=900&hdg=45&kt=210&sky=1&hour=17.5
import { DEG, FT, KT, angle, clamp, wrap } from '../core/core';
import type { FlightOptions } from '../core/domain';
import { PLACES } from '../core/places';
import { LANG, tr } from '../core/lang';
import { LIVERIES, TYPES } from '../flight/types';
import { WEATHER } from '../render/engine';
import { AIRPORTS } from '../world/airport';
import { mapped } from '../world/terrain';
import type { Sim } from '../main';

/** The map in use. Coordinates only mean something on their own map, so a link names it and is not opened on another one. */
const MAP: string = (window as any).region ?? 'tw';
const KEYS = 'map fly paint x z alt hdg kt flaps gear sky wind from gust hour season stand runway cold view'.split(' ');
const hyp = Math.hypot;
const closest = <T extends { x: number; z: number }>(all: T[], x: number, z: number) =>
  all.map((q) => [hyp(q.x - x, q.z - z), q] as [number, T]).sort((a, b) => a[0] - b[0])[0];

/** The address of this moment of the flight. view: where the player was looking from. */
export function shareLink(sim: Sim, view = sim.cams.view): string {
  const f = sim.f,
    w = sim.weather,
    d = sim.airport?.d,
    [x, , z] = f.p,
    q: Record<string, string | number> = { map: MAP, fly: f.type.id };
  if (sim.opt.livery) q.paint = sim.opt.livery;
  Object.assign(q, { x: Math.round(x), z: Math.round(z), hdg: Math.round(f.heading / DEG) % 360 });
  if (f.onGround) {
    const on = d?.onRunway(x, z),
      s = sim.stand;
    if (s?.ref && hyp(s.p[0] - x, s.p[1] - z) < f.type.noseTip + 15) q.stand = s.ref;
    else if (on)
      q.runway = d.ends
        .filter((e) => e.runway === on.r)
        .sort((a, b) => Math.abs(angle(a.h - f.heading)) - Math.abs(angle(b.h - f.heading)))[0].name;
    if (q.stand && !f.engines.some((e) => e.run)) q.cold = 1;
  } else {
    q.alt = Math.round(f.p[1] - f.floor);
    q.kt = Math.round(f.tas / KT);
    if (f.controls.flaps) q.flaps = f.controls.flaps;
    if (f.controls.gear && !f.type.fixedGear) q.gear = 1;
  }
  Object.assign(q, { sky: w.i, wind: Math.round(w.wind), from: Math.round(wrap(w.from)) });
  if (w.gust >= 1) q.gust = Math.round(w.gust);
  Object.assign(q, { hour: Math.round((sim.minuteOfDay / 60) * 100) / 100, season: sim.season });
  if (view === 'cockpit') q.view = 'cockpit';
  const url = new URL(location.pathname, location.href);
  for (const k in q) url.searchParams.set(k, String(q[k]));
  return url.href;
}

/** The flight that an address asks for, or nothing when it asks for none or makes no sense. */
export function sharedFlight(search: string): FlightOptions | null {
  const q = new URLSearchParams(search),
    T = TYPES[q.get('fly') ?? ''],
    /** A number from the address, kept within its limits. */
    num = (k: string, lo: number, hi: number, or: number) => {
      const t = q.get(k),
        v = t ? Number(t) : NaN;
      return Number.isFinite(v) ? clamp(v, lo, hi) : or;
    },
    whole = (k: string, hi: number, or: number) => Math.round(num(k, 0, hi, or)),
    x = num('x', -1e6, 1e6, NaN),
    z = num('z', -1e6, 1e6, NaN);
  if (!T || !Object.hasOwn(TYPES, T.id) || (q.get('map') ?? MAP) !== MAP || !mapped(x, z)) return null;
  const from = closest(AIRPORTS, x, z)[1].icao,
    air = q.has('alt'),
    stand = q.get('stand'),
    runway = q.get('runway');
  return {
    type: T.id,
    livery: whole('paint', LIVERIES[T.id].length - 1, 0),
    from,
    to: null,
    start: air ? 'spot' : stand ? 'stand' : runway ? 'runway' : 'spot',
    stand: stand ?? '',
    runway: runway ?? '',
    state: q.get('cold') ? 'cold' : 'ready',
    weather: whole('sky', WEATHER.length - 1, 1),
    wind: num('wind', 0, 40, 6),
    from_: num('from', 0, 360, 40),
    gust: num('gust', 0, 20, 0),
    hour: num('hour', 0, 23.99, 10),
    season: q.has('season') ? whole('season', 3, 0) : undefined,
    spot: {
      air,
      x,
      z,
      alt: num('alt', 0, T.ceiling * FT, 600),
      heading: num('hdg', 0, 360, 0) * DEG,
      speed: num('kt', 0, 1500, 0) * KT,
      flaps: whole('flaps', T.flapName.length - 1, 0),
      gear: !!T.fixedGear || !!q.get('gear'),
      view: q.get('view') === 'cockpit' ? 'cockpit' : 'chase',
    },
  };
}

/** Takes the flight out of the address, so that loading the page again opens the menu. */
export function forgetLink() {
  const url = new URL(location.href);
  for (const k of KEYS) url.searchParams.delete(k);
  history.replaceState(null, '', url);
}

/** The best known place nearby, or nothing far out at sea. */
export function placeName(x: number, z: number, ground: boolean): string {
  const [far, port] = closest(AIRPORTS, x, z);
  if (ground && far < 4000) return port.name;
  const [d, p] = closest([...PLACES, ...AIRPORTS] as { name: string; x: number; z: number }[], x, z);
  if (d > 30000) return '';
  // Chinese and Japanese put a space after a name that ends in letters or digits: 台北 101 附近
  return tr`${LANG !== 'en' && /\w$/.test(p.name) ? `${p.name} ` : p.name}附近`;
}
