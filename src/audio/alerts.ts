// When the flight deck speaks up: which tone each maker uses, and what sets it off.
import { FT } from '../core/core';
import type { Sim } from '../main';
import type { AircraftType } from '../core/domain';
import type { CueName } from './cues';

type Family = 'airbus' | 'boeing' | 'business' | 'light';
export const family = (T: AircraftType): Family =>
  T.heli || T.prop || T.mil ? 'light' : T.maker === 'airbus' || T.maker === 'atr' ? 'airbus' : T.maker === 'boeing' ? 'boeing' : 'business';
const OFF: Record<Family, CueName> = { airbus: 'charge', boeing: 'wail', business: 'warble', light: 'warble' };

/** Watches the flight and rings what a real flight deck would ring. */
export class Alerts {
  sim: Sim;
  /** The flight being watched; a new one starts from a clean slate. */
  f: Sim['f'];
  heard: unknown;
  thr = false;
  dc = true;
  /** Selected altitude, how far away it was, and whether it has been reached. */
  sel = 0;
  gap = 0;
  held = false;
  /** Seconds the present warning has been ringing, and until its next stroke. */
  rung = 0;
  next = 0;
  constructor(sim: Sim) {
    this.sim = sim;
  }
  /** The autopilot let go. forced: by a push on the controls and not by its button, which rings twice as long. */
  disconnect(forced = false) {
    const S = this.sim.sound,
      T = this.sim.f.type,
      c = OFF[family(T)];
    S.cue(c);
    if (forced && family(T) !== 'light') S.cue(c, { after: 1.5 });
    if (this.sim.ap.appr && family(T) === 'airbus') S.cue('clicks', { after: forced ? 3.1 : 1.6 });
  }
  update(dt: number) {
    const { sim } = this,
      { f, ap, sys, sound: S } = sim,
      kind = family(f.type);
    if (this.f !== f) {
      Object.assign(this, { f, heard: sys.newest, thr: ap.thr, dc: !!sys.dc, sel: ap.sel.alt, held: false, rung: 99 });
      this.gap = Math.abs(f.altitude - ap.sel.alt);
    }
    if (!!sys.dc !== this.dc) {
      this.dc = !!sys.dc;
      if (this.dc && !f.type.prop) S.cue('relay');
    }
    // thrust given back to the pilot in the air; after landing the levers do it quietly
    if (this.thr && !ap.thr && !f.onGround && !sim.pilot.full && kind !== 'light') S.cue(kind === 'boeing' ? 'beeper' : 'chime');
    this.thr = ap.thr;
    this.warnings(dt, kind);
    if (kind !== 'light') this.altitude(kind);
  }
  warnings(dt: number, kind: Family) {
    const { sim } = this,
      { f, sys, sound: S } = sim;
    if (sys.newest !== this.heard) {
      const [level, name] = (this.heard = sys.newest) ? (sys.newest as [number, string]) : [0, ''];
      this.rung = this.next = 0;
      if (level && f.type.mil && S.cx && !S.off) S.betty(name.startsWith('FUEL') ? 'b.bingo' : level > 2 ? 'b.warning' : 'b.caution');
      else if (level && kind === 'light') S.chimes(level);
      else if (level === 2) S.cue(kind === 'boeing' ? 'beeper' : 'chime');
    }
    if (kind === 'light') return;
    // a red warning rings until it is cancelled with the master warning light, or for a while; shorter when a lesson has to be heard over it
    this.rung += dt;
    this.next -= dt;
    if (sys.quiet || this.next > 0 || this.rung > (sim.drill.on ? 4 : 12)) return;
    const red = sys.alerts.filter((a) => a[0] === 3).map((a) => String(a[1])),
      any = (t: string) => red.some((r) => r.includes(t)),
      ring = (c: CueName, every: number) => {
        S.cue(c);
        this.next = every;
      };
    if (!red.length) return;
    if (any('STALL')) kind === 'airbus' && ring('cricket', 0.5);
    else if (any('OVERSPEED') && f.type.maker !== 'airbus') ring('clack', 0.6);
    else if (kind === 'boeing') ring(any('FIRE') ? 'fire' : any('GEAR') ? 'horn' : 'siren', any('FIRE') ? 1.25 : 1);
    else ring('ding', 0.5);
  }
  /** Coming up to the altitude in the window, or drifting away from it. */
  altitude(kind: Family) {
    const { f, ap, sound: S } = this.sim,
      gap = Math.abs(f.altitude - ap.sel.alt),
      near = (kind === 'airbus' ? 750 : 900) * FT,
      drift = (kind === 'airbus' ? 250 : 300) * FT,
      landing = ap.gs || ap.appr || f.gear > 0.5;
    if (ap.sel.alt !== this.sel || f.onGround || landing || Math.abs(gap - this.gap) > 300 * FT /* moved to another place */) {
      this.sel = ap.sel.alt;
      this.held = false;
    } else {
      if (this.gap > near && gap <= near) S.cue(kind === 'airbus' ? 'chord' : 'tone');
      if (gap < 60 * FT) this.held = true;
      else if (this.held && gap > drift) {
        this.held = false;
        S.cue(kind === 'airbus' ? 'chord' : 'tone');
      }
    }
    this.gap = gap;
  }
}
