// What each aircraft keeps from one flight to the next: where it was left, its fuel, its brakes and its hours. Kept in this browser only.
import { save } from './play';
import { clamp } from '../core/core';
import type { Sim } from '../main';
import { own } from '../core/region';

export interface Kept {
  /** Airport and stand where it was last left; the stand is empty when it stopped somewhere else. */
  icao: string;
  stand: string;
  fuel: number;
  /** Share of the brake linings used up, 0 to 1. */
  brake: number;
  /** Minutes flown. */
  min: number;
}
const all = (): Record<string, Kept> => save.get(own('hangar'), {}),
  key = (type: string, livery: number) => `${type}-${livery}`,
  /** Metres of full braking that a set of linings lasts. */
  LIFE = 70000;

export const hangar = {
  get: (type: string, livery: number): Kept | null => all()[key(type, livery)] ?? null,
  put(type: string, livery: number, k: Kept | null) {
    const a = all();
    if (k) a[key(type, livery)] = k;
    else delete a[key(type, livery)];
    save.set(own('hangar'), a);
  },
};

/** Follows the aircraft being flown and writes down its state whenever it stands still. */
export class Keeper {
  sim: Sim;
  /** Off in lessons, challenges and events, which bring an aircraft of their own. */
  on = false;
  type = '';
  livery = 0;
  base = 0;
  wait = 0;
  constructor(sim: Sim) {
    this.sim = sim;
  }
  begin(type: string, livery: number, on: boolean) {
    const k = on ? hangar.get(type, livery) : null,
      f = this.sim.f;
    Object.assign(this, { on, type, livery, base: k?.min ?? 0, wait: 0 });
    f.worn = k?.brake ?? 0;
    this.look();
  }
  get minutes() {
    return this.base + this.sim.flightMinutes;
  }
  /** Hours show on the paint. */
  look() {
    const u = this.sim.plane?.shared.uWear;
    if (u) u.value = 0.4 + 0.6 * clamp(this.minutes / 900, 0, 1);
  }
  update(dt: number) {
    const s = this.sim,
      f = s.f;
    if (f.braking > 0.02 && f.gs > 1.5)
      f.worn = Math.min(1, f.worn + (f.braking * f.gs * dt * (1 + Math.max(0, s.sys.brakeTemp - 300) / 300)) / LIFE);
    // held by its brakes with the engines at idle it still shows a small speed
    if (!this.on || !f.onGround || f.gs > (f.controls.park ? 1 : 0.4) || f.crashed) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 3;
    this.keep();
  }
  keep() {
    const s = this.sim,
      f = s.f,
      d = s.airport?.d;
    if (!d) return;
    const near = d.stands
      .map((q) => [Math.hypot(q.p[0] - f.p[0], q.p[1] - f.p[2]), q.ref] as [number, string])
      .sort((a, b) => a[0] - b[0])[0];
    hangar.put(this.type, this.livery, {
      icao: d.icao,
      stand: near && near[0] < f.type.noseTip + 12 ? (near[1] ?? '') : '',
      fuel: Math.round(f.fuel),
      brake: Math.round(f.worn * 1e4) / 1e4,
      min: Math.round(this.minutes),
    });
    this.look();
  }
  /** After a crash the next one is a new aircraft. */
  lost() {
    if (this.on) hangar.put(this.type, this.livery, null);
    this.on = false;
  }
}
