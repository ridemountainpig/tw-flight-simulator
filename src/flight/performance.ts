// How much runway a take-off or a landing needs, worked out from the same figures the flight model uses.
import { KT, clamp } from '../core/core';
import type { Flight } from './physics';
import type { RunwayEnd } from '../core/domain';
const G = 9.81,
  at = (a: number[], v: number) => {
    const i = Math.min(a.length - 1, Math.max(0, Math.floor(v)));
    return a[i] + ((a[Math.min(i + 1, a.length - 1)] ?? a[i]) - a[i]) * (v - i);
  };

export interface Performance {
  /** Metres from the start of the roll, or from the threshold, with a safety margin. */
  need: number;
  /** Metres to stop again after giving up at V1; 0 where that does not apply. */
  stop: number;
  have: number;
  /** Knots along the runway against the nose, and across it from the right. */
  head: number;
  cross: number;
  wet: boolean;
}
/** Wind along and across a runway, knots. */
export function winds(end: RunwayEnd, w: { wind: number; from: number }) {
  const a = (w.from * Math.PI) / 180 - end.h;
  return { head: w.wind * Math.cos(a), cross: w.wind * Math.sin(a) };
}
/** Only half of a headwind may be counted on, and more than all of a tailwind; m/s. */
const counted = (head: number) => head * KT * (head > 0 ? 0.5 : 1.5);
const surface = (slick: number) => 0.44 - 0.17 * slick;

export function takeoff(f: Flight, end: RunwayEnd, w: { wind: number; from: number }, slick = 0): Performance {
  const T = f.type,
    m = f.mass,
    v = f.speeds(),
    { head, cross } = winds(end, w),
    hw = counted(head),
    rho = f.onGround ? f.rho : 1.196,
    lapse = T.prop ? rho / 1.225 : T.turbo ? Math.min(1, (rho / 1.225) ** 0.66 * 1.12) : Math.pow(rho / 1.225, 0.75),
    cd = T.cd0 + at(T.flapDrag, T.flapTake) + (T.fixedGear ? 0 : 0.018) + T.ind * 0.3;
  const pull = (tas: number) => {
    if (T.prop || T.turbo) {
      const n = T.prop ? 1 : T.pods.length,
        st = T.thrust * (T.prop ? lapse : 0.93 * Math.cbrt(rho / 1.225)),
        pow = T.power * lapse * (T.prop ? 0.79 : 0.77);
      return n * Math.pow(Math.pow(st, -3) + Math.pow(pow / Math.max(tas, 1), -3), -1 / 3);
    }
    return T.pods.length * (T.burner ?? T.thrust) * lapse * (1 - 0.45 * Math.min(0.85, tas / 340));
  };
  let x = 0,
    s = 0,
    at1 = 0;
  const lift = v.vr * Math.sqrt(1.225 / rho) - hw,
    d = 0.1;
  // The engines take a few seconds to spool up.
  for (let t = 0; s < lift && t < 120; t += d) {
    const tas = Math.max(0, s + hw),
      q = 0.5 * rho * tas * tas,
      a = (pull(tas) * clamp(t / (T.prop ? 2 : 6), 0.2, 1) - q * T.wing * cd) / m - 0.016 * G;
    if (a < 0.05) return { need: 99999, stop: 0, have: end.len, head, cross, wet: slick > 0.3 };
    s += a * d;
    x += Math.max(0, s) * d;
    if (v.v1 && !at1 && s >= v.v1 * Math.sqrt(1.225 / rho) - hw) at1 = x;
  }
  const over = (v.v2 - hw) * (T.prop ? 5 : T.mil ? 6 : 8), // rotation and climb to 35 ft, as long as it takes here with an ordinary pull
    go = (x + over) * 1.1,
    v1 = v.v1 - hw,
    hold = surface(slick) * G * 0.75;
  return { need: go, stop: at1 ? (at1 + v1 * 2 + (v1 * v1) / (2 * hold)) * 1.05 : 0, have: end.len, head, cross, wet: slick > 0.3 };
}

export function landing(f: Flight, end: RunwayEnd, w: { wind: number; from: number }, slick = 0): Performance {
  const T = f.type,
    { head, cross } = winds(end, w),
    hw = counted(head),
    v = Math.max(10, f.speeds().ref * 1.02 - hw),
    a = surface(slick) * G * (T.prop ? 0.6 : 0.62) + 0.35;
  return {
    need: ((T.prop ? 220 : 400) + v * 2 + (v * v) / (2 * a)) * 1.15,
    stop: 0,
    have: end.len - end.off,
    head,
    cross,
    wet: slick > 0.3,
  };
}
