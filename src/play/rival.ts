// The other fighter in a practice duel: a point mass that can only pull along its own lift, and the pilot who flies it.
import { clamp, angle, DEG } from '../core/core';
import { cross, dot, G } from '../flight/physics';
import type { Vec } from '../core/domain';

const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]),
  add = (a: Vec, b: Vec, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a: Vec, b: Vec) => add(a, b, -1),
  times = (a: Vec, k: number) => [a[0] * k, a[1] * k, a[2] * k],
  unit = (a: Vec) => times(a, 1 / (len(a) || 1)),
  /** What is left of a at right angles to the unit vector d. */
  across = (a: Vec, d: Vec) => add(a, d, -dot(a, d));
export { len, sub, unit, add };

/** Lowest height of the practice area, in metres: 5,000 feet, as in real air combat training. */
export const FLOOR = 1524;
/** No closer than this in a duel, in metres: the 500-foot bubble. */
export const BUBBLE = 152;

/** Where a fighter is, where it goes and where its nose points. */
export interface Body {
  p: Vec;
  v: Vec;
  nose: Vec;
}
/** How well the other pilot flies. */
export interface Skill {
  /** Most load factor used. */ g: number;
  /** Roll rate in degrees per second. */ roll: number;
  /** Seconds before a change is noticed. */ slow: number;
  /** Turns the tables and locks on to the player. */ fights: boolean;
}
export const SKILLS: Skill[] = [
  { g: 3, roll: 90, slow: 1, fights: false },
  { g: 4.6, roll: 130, slow: 0.7, fights: true },
  { g: 6.2, roll: 190, slow: 0.3, fights: true },
];

/** What a seeker on a needs from b: how far off the nose, how far away, and whether it looks at the back half of b. */
export function sight(a: Body, b: Body) {
  const r = sub(b.p, a.p),
    d = len(r) || 1,
    u = times(r, 1 / d);
  return {
    d,
    off: Math.acos(clamp(dot(u, a.nose), -1, 1)) / DEG,
    behind: dot(u, unit(b.v)),
    /** Speed at which they come together. */ closing: -dot(sub(b.v, a.v), u),
  };
}
/** Lock limits: degrees off the nose and metres. */
export const LOCK = { find: 30, keep: 60, far: 18520, aim: 14, near: 250, reach: 3700, rear: 0.25, need: 3 };
/** Why a lock does not count at this moment, or nothing when it does. */
export const lacking = (s: ReturnType<typeof sight>) =>
  s.d > LOCK.reach ? 'far' : s.d < LOCK.near ? 'near' : s.behind < LOCK.rear ? 'rear' : s.off > LOCK.aim ? 'aim' : '';

export type Order = 'join' | 'split' | 'fight' | 'leave';

export class Rival implements Body {
  p: Vec;
  v: Vec;
  nose: Vec = [0, 0, -1];
  /** Direction of lift, and the load factor along it. */
  lift: Vec = [0, 1, 0];
  n = 1;
  burn = 0;
  heading = 0;
  pitch = 0;
  bank = 0;
  order: Order = 'join';
  /** Which side of the player it flies on in formation: 1 right, -1 left. */
  side = 1;
  /** Seconds of wing rocking left. */
  rock = 0;
  mood: 'weave' | 'attack' | 'defend' = 'weave';
  skill: Skill;
  /** Lowest it will fly. Raised over high ground in free flight. */
  floor = FLOOR;
  /** Shot down: no longer flown, only falls. */
  falling = false;
  private aim: Vec = [0, 0, -1];
  private want = 230;
  private t = 0;
  private think = 0;
  constructor(p: Vec, v: Vec, skill: Skill) {
    this.p = [...p];
    this.v = [...v];
    this.skill = skill;
    this.aim = unit(v);
    this.pose();
  }
  /** Flat direction this many radians to the right of where it goes now. */
  private turned(a: number, up = 0): Vec {
    const h = Math.atan2(this.v[0], -this.v[2]) + a;
    return unit([Math.sin(h), up, -Math.cos(h)]);
  }
  /** Gives a new order, and the direction to take for it. */
  tell(o: Order, me?: Body) {
    this.order = o;
    this.think = 0;
    this.t = 0;
    if (o === 'split') this.aim = this.turned(this.side * 50 * DEG);
    if (o === 'leave' && me) {
      // away from the other aircraft, to the side it is already going
      const r = sub(this.p, me.p),
        s = Math.sign(r[0] * -this.v[2] + r[2] * this.v[0]) || 1;
      this.aim = this.turned(s * 35 * DEG, 0.05);
    }
    if (o === 'split' || o === 'leave') this.want = 290;
  }
  /** The pilot: looks a few times a second and decides where to point the lift. */
  private decide(me: Body) {
    const K = this.skill,
      d = unit(this.v),
      r = sub(me.p, this.p),
      far = len(r),
      u = unit(r),
      theirs = sight(me, this),
      hunted = theirs.behind > 0 && theirs.off < 45 && far < 5200;
    this.think = K.slow * (0.7 + Math.random() * 0.6);
    if (!K.fights) {
      // a pupil only turns from side to side, tighter when somebody is close behind
      this.mood = 'weave';
      this.aim = this.turned((Math.floor(this.t / 9) % 2 ? 1 : -1) * (hunted ? 75 : 45) * DEG, 0);
      this.want = 205;
      return;
    }
    if (hunted && dot(d, u) < 0.35) {
      // break towards the attacker, a little nose low to keep the speed
      this.mood = 'defend';
      const s = add(u, d, -dot(u, d));
      this.aim = unit(add(add(unit(s), u, 0.5), [0, this.p[1] > this.floor + 1800 ? -0.18 : 0.12, 0]));
      this.want = 300;
      return;
    }
    this.mood = 'attack';
    const speed = len(me.v),
      lead = far > 1600 ? clamp(far / 420, 0, 6) : far > 800 ? 0.4 : -1.1;
    this.aim = unit(sub(add(me.p, me.v, lead), this.p));
    this.want = dot(d, u) > 0.5 ? clamp(speed + (far - 900) * 0.06, 170, 330) : 260;
  }
  /** One step of flight. me: the player's aircraft. */
  step(dt: number, me: Body) {
    if (this.falling) {
      const d = unit(this.v),
        now = unit(across(this.lift, d));
      this.lift = unit(add(now, cross(d, now), 2.5 * dt));
      this.n = this.burn = 0;
      this.v = add([this.v[0] * (1 - 0.12 * dt), this.v[1], this.v[2] * (1 - 0.12 * dt)], [0, -G * dt, 0]);
      this.p = add(this.p, this.v, dt);
      this.p[1] = Math.max(this.p[1], 0);
      return this.pose();
    }
    const K = this.skill,
      V = Math.max(60, len(this.v)),
      d = times(this.v, 1 / V);
    this.t += dt;
    this.rock = Math.max(0, this.rock - dt);
    let most = K.g;
    const r = sub(me.p, this.p),
      far = len(r);
    if (this.order === 'join') {
      const f = unit([me.v[0], 0, me.v[2]]),
        right = [-f[2], 0, f[0]],
        slot = add(add(me.p, right, this.side * 62), f, -24),
        gap = sub(slot, this.p),
        g = len(gap),
        fast = Math.min(90, g * 0.32);
      const to = add(me.v, unit(gap), fast);
      this.aim = unit(to);
      this.want = clamp(len(to), 130, 360);
      most = Math.max(5, K.g);
    } else if (this.order === 'fight') {
      if ((this.think -= dt) <= 0) this.decide(me);
    } else if (this.order === 'leave' || this.order === 'split') most = Math.max(4, K.g);
    let aim = this.aim;
    // never into each other, never below the floor, never out through the top
    const rel = sub(me.v, this.v),
      close = -dot(rel, r) / (far || 1),
      soon = far / Math.max(close, 1),
      miss = add(r, rel, clamp(-dot(rel, r) / (dot(rel, rel) || 1), 0, 7));
    if (this.order !== 'join' && (soon < 7 || far < 320) && len(miss) < 330) {
      const side = across(times(miss, -1), d);
      aim = unit(add(add(d, unit(len(side) > 5 ? side : [0, 1, 0]), far < 900 ? 0.9 : 0.3), [0, 0.06, 0]));
      most = Math.max(most, 6.5);
    }
    // height lost before a dive is pulled out, with time to roll upright first
    const dive = Math.max(0, -this.v[1]),
      dip = (V * V * (1 - Math.sqrt(Math.max(0, 1 - (dive / V) ** 2)))) / (3.8 * G) + dive * 2.2;
    if (this.p[1] - dip < this.floor + 200) {
      // straight on, not round through the vertical, until the dive is over
      const on = dive > V * 0.2 ? d : aim,
        flat = Math.hypot(on[0], on[2]) > 0.05 ? on : [this.lift[0], 0, this.lift[2]];
      aim = unit([flat[0], Math.hypot(flat[0], flat[2]) * (this.p[1] < this.floor + 200 ? 0.35 : 0.1), flat[2]]);
      most = Math.max(most, 7);
    } else if (this.p[1] + this.v[1] * 7 > 9800) aim = unit([aim[0], Math.min(aim[1], -0.05), aim[2]]);
    // the turn asked for, and the pull that holds the aircraft up at the same time
    const th = Math.acos(clamp(dot(aim, d), -1, 1)),
      e = across(aim, d),
      way = len(e) > 1e-3 ? unit(e) : this.lift,
      turn = Math.min(most * G, V * th * (this.order === 'join' ? 1.1 : 1.5)),
      pull = add(times(way, turn), across([0, G, 0], d)),
      reach = clamp((V / 85) ** 2, 1, 9);
    let to = unit(pull),
      n = clamp(len(pull) / G, 0, Math.min(most, reach));
    if (this.rock > 0) {
      const a = Math.sin((2.4 - this.rock) * 5.24) * 38 * DEG;
      to = unit(add(times(to, Math.cos(a)), cross(d, to), Math.sin(a)));
    }
    // rolls the lift round before it pulls hard
    const now = unit(across(this.lift, d)),
      a = Math.atan2(dot(cross(now, to), d), dot(now, to)),
      by = clamp(a, -K.roll * DEG * dt, K.roll * DEG * dt);
    this.lift = unit(add(times(now, Math.cos(by)), cross(d, now), Math.sin(by)));
    const late = Math.abs(a - by);
    if (late > 0.5) n = Math.min(n, Math.max(0.6, 1.6 * Math.cos(Math.min(1.5, late))));
    this.n += clamp(n - this.n, -9 * dt, 7 * dt);
    const push = clamp((this.want - V) * (this.order === 'join' ? 1.2 : 0.5), -6, 8);
    this.burn += (clamp((push - 3.5) / 4, 0, 1) - this.burn) * Math.min(1, dt * 3);
    const along = push - 0.13 * Math.max(0, this.n * this.n - 1);
    this.v = add(add(add(this.v, this.lift, this.n * G * dt), [0, -G * dt, 0]), d, along * dt);
    this.p = add(this.p, this.v, dt);
    this.pose();
  }
  /** Heading, pitch and bank for the model. */
  private pose() {
    const d = unit(this.v),
      up = unit(across(this.lift, d)),
      a = clamp(this.n * 1.5, -3, 13) * DEG;
    this.nose = unit(add(times(d, Math.cos(a)), up, Math.sin(a)));
    const roof = add(times(up, Math.cos(a)), d, -Math.sin(a)),
      h = Math.atan2(this.nose[0], -this.nose[2]),
      side = [Math.cos(h), 0, Math.sin(h)],
      level = unit(across([0, 1, 0], this.nose));
    this.heading = angle(h);
    this.pitch = Math.asin(clamp(this.nose[1], -1, 1));
    this.bank = Math.atan2(dot(roof, side), dot(roof, level));
  }
}
