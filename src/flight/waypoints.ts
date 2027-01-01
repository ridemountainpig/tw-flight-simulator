// Waypoints that the player chooses, before the flight or during it.
import { PLACES } from '../core/places';
import { AIRPORTS } from '../world/airport';
import type { AircraftType } from '../core/domain';
import { tr } from '../core/lang';
import { REGION } from '../core/region';
/** A point of the route chosen by the player. A point that is not at a known place has a number instead of its name. */
export interface Waypoint {
  x: number;
  z: number;
  n?: number;
  name: string;
  /** Short name for the cockpit displays. */ code: string;
}
/** What is kept between visits. The names are left out, because the language can change. */
export type Mark = { x: number; z: number; n?: number };
export const MOST = 10;
const [W, E, N, S] = REGION.inside;
/** The part of the map with ground under it that a route can use. */
export const inside = (x: number, z: number) => x >= W && x <= E && z >= N && z <= S;
/** Places with a name, which a tap on the map snaps to. */
export const SPOTS: { name: string; x: number; z: number }[] = [
  ...AIRPORTS.map((a) => ({ name: a.short, x: a.x, z: a.z })),
  ...PLACES.map((p) => ({ name: p.name as string, x: p.x as number, z: p.z as number })),
].filter((p) => inside(p.x, p.z));
/** Turns kept or new points into waypoints with names. Points that already have one stay the same objects. */
export function named(list: (Mark | Waypoint)[]): Waypoint[] {
  const free = (used: (number | undefined)[]) => {
      let n = 1;
      while (used.includes(n)) n++;
      return n;
    },
    numbers = list.map((p) => p.n),
    codes = list.map((p) => ('code' in p ? +p.code.slice(3) : undefined));
  return list.map((p, i) => {
    if ('code' in p) return p;
    const spot = SPOTS.find((q) => Math.abs(q.x - p.x) < 1 && Math.abs(q.z - p.z) < 1),
      n = spot ? undefined : (p.n ?? (numbers[i] = free(numbers))),
      c = (codes[i] = free(codes));
    return { x: p.x, z: p.z, n, name: spot?.name ?? tr`自訂 ${n}`, code: `USR${c}` };
  });
}
export const marks = (list: Waypoint[]): Mark[] => list.map(({ x, z, n }) => (n ? { x, z, n } : { x, z }));
/** Kept points as they come from the browser: anything that is not a usable point is left out. */
export const readMarks = (list: any): Mark[] =>
  (Array.isArray(list) ? list : [])
    .filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.z) && inside(p.x, p.z))
    .slice(0, MOST)
    .map((p) => (Number.isInteger(p.n) && p.n > 0 ? { x: p.x, z: p.z, n: p.n } : { x: p.x, z: p.z }));
/** Fuel for a route of this length, kg, from a mean burn and speed. */
export const fuelFor = (T: AircraftType, metres: number) =>
  (metres / (T.heli ? 55 : T.prop ? 52 : T.turbo ? 115 : T.mil ? 210 : 180)) * T.burn * (T.heli || T.prop ? 0.8 : 0.65);
/** Whether an aircraft can be sent to an airport on another map, this many metres away, with a quarter more fuel than it needs. */
export const reaches = (T: AircraftType, metres: number) =>
  !T.small && !T.prop && !T.heli && !T.mil && fuelFor(T, metres) * 1.25 <= T.fuelMax;
