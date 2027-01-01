// Flight model for every aircraft in types.js. No dependencies on the page, so it also runs in Node for tests.
// World: x east, y up, z south, metres. Body: x left wing, y up, z nose, origin at the centre of gravity.
import { TYPES } from './types';
import { hover, land, fresh } from './rotor';
import type { AircraftType, Controls, EngineState, Vec, World } from '../core/domain';
import type { Plan } from './nav';
import { tr } from '../core/lang';
export const G = 9.80665,
  DEG = Math.PI / 180,
  KT = 0.514444,
  FT = 0.3048;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)),
  toward = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by)),
  ang = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const cross = (a: Vec, b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const rotate = (q, v) => {
  const [a, b, c, d] = q,
    x = 2 * (b * v[2] - c * v[1]),
    y = 2 * (c * v[0] - a * v[2]),
    z = 2 * (a * v[1] - b * v[0]);
  return [v[0] + d * x + b * z - c * y, v[1] + d * y + c * x - a * z, v[2] + d * z + a * y - b * x];
};
export const unrotate = (q, v: number[]) => rotate([-q[0], -q[1], -q[2], q[3]], v);
const mul = (a: number[], b: number[]) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const turn = (axis: number[], a: number) => [...axis.map((v) => v * Math.sin(a / 2)), Math.cos(a / 2)];
/** Attitude from heading (clockwise from north), pitch up and bank right, in radians. */
export const attitude = (heading: number, pitch, bank: number) =>
  mul(mul(turn([0, 1, 0], Math.PI - heading), turn([1, 0, 0], -pitch)), turn([0, 0, 1], bank));
const at = (list: number[], f) => {
  const i = Math.floor(f),
    t = f - i;
  return list[i] + ((list[i + 1] ?? list[i]) - list[i]) * t;
};

/** Throttle position where the afterburner detent sits. */
export const MIL = 0.8;
const smooth = (t: number) => {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  },
  aLim = 25 * DEG,
  e_ab = (f: Flight) => f.engines[0].ab > 0.05;

/** The state of one aircraft and the forces on it. Every step moves it forward by a small time. */
export class Flight {
  crashed: string;
  powered: any;
  nr: number;
  guide: any;
  torque: number;
  lift: number;
  nz: number;
  rating: any;
  wheelsDown: number[];
  flown: number;
  ny: number;
  assist: boolean;
  press: number[];
  push: { v: any; speed: number; rate: number };
  bounces: number;
  antiIce: any;
  thrustMargin: any;
  azimuth: number;
  blade: number;
  vi: number;
  vrs: number;
  goal: number;
  coning: number;
  clutch?: boolean;
  want: { pitch: number; bank: number; hdg: number; lift: any; alt?: any; sum?: any; trimB?: any; sumB?: any; spd?: number; set?: boolean };
  lastFwd: number;
  canopy: any;
  /** The wheels stay locked up when they are asked for; gravity: let down by the emergency release, which cannot be taken back in the air. */
  gearJam = false;
  gravity = false;
  stabAuto: any;
  world: World;
  type: AircraftType;
  payload: number;
  fuel: number;
  n: number;
  easy: boolean;
  controls: Controls;
  engines: EngineState[];
  p: Vec;
  v: Vec;
  q: Vec;
  w: Vec;
  trimAlpha: number;
  time: number;
  touch: { sink: number; fpm: number; kt: number; x: any; z: any; at: number; pitch: number; bank: number; drift: number; g: number };
  airborne: boolean;
  fwd: number[];
  left: number[];
  up: number[];
  pitch: number;
  heading: number;
  bank: number;
  windNow: Vec;
  temp: number;
  rho: number;
  tas: number;
  ias: number;
  mach: number;
  gs: number;
  alpha: number;
  beta: number;
  track: number;
  path: number;
  agl: number;
  altitude: number;
  airVel: number[];
  rev: number;
  thrust: number;
  flap: number;
  gear: number;
  spoil: number;
  autoBrake: any;
  cl: number;
  stall: number;
  buffet: number;
  air: any;
  holdPath: number;
  steerAngle: number;
  braking: number;
  /** Share of the brake linings used up, 0 to 1. */
  worn = 0;
  skid: number;
  onGround: boolean;
  spun: number;
  spin: number;
  smoke: { at: number; gs: number };
  scraped: boolean;
  maxG: number;
  ice: number;
  lean: number;
  constructor(world, type = TYPES.A320) {
    this.world = world;
    this.load(type);
  } // world: { ground(x,z), wet(x,z), paved(x,z), wind(p), air(p) }
  load(type: AircraftType) {
    this.type = type;
    this.payload = type.load ?? Math.round((type.maxLand - type.empty) * 0.55);
    this.fuel = Math.round(type.fuelMax * (type.small ? 0.7 : 0.3));
    this.n = type.prop ? 1 : type.pods.length;
    this.easy = true;
    this.controls = {
      pitch: 0,
      roll: 0,
      yaw: 0,
      throttle: 0,
      lever: null,
      brake: 0,
      park: false,
      auto: 0,
      reverse: false,
      flaps: 0,
      gear: true,
      spoilers: 0,
      armed: false,
      trim: 0,
      steer: 0,
    };
    this.engines = Array.from({ length: this.n }, () => ({
      run: true,
      n1: type.idle,
      n2: 0.6,
      egt: 420,
      flow: 0,
      fire: false,
      fail: false,
      start: 0,
      lever: null,
    }));
    this.place([0, 100, 0], 0, 0, 0);
  }
  get mass() {
    return this.type.empty + this.payload + this.fuel;
  }
  get floor() {
    return -this.type.groundY;
  }
  place(
    p: Vec,
    heading: number,
    speed: number,
    path = 0,
    {
      flaps = 0,
      gear = true,
      throttle = 0,
      pitch = null,
      running = true,
    }: { throttle?: number; flaps?: number; gear?: boolean; running?: boolean; pitch?: any } = {},
  ) {
    flaps = clamp(flaps, 0, this.type.flapName.length - 1);
    Object.assign(this.controls, {
      pitch: 0,
      roll: 0,
      yaw: 0,
      throttle,
      brake: 0,
      park: false,
      auto: 0,
      reverse: false,
      flaps,
      gear,
      spoilers: 0,
      armed: false,
      trim: 0,
    });
    this.p = [...p];
    const w = speed > 5 ? this.world.wind(p) : [0, 0, 0];
    this.v = [
      Math.sin(heading) * Math.cos(path) * speed + w[0],
      Math.sin(path) * speed,
      -Math.cos(heading) * Math.cos(path) * speed + w[2],
    ];
    this.q = attitude(heading, pitch ?? path + (speed > 5 ? 4 * DEG : 0), 0);
    this.w = [0, 0, 0];
    for (const e of this.engines)
      Object.assign(e, {
        run: running,
        ab: 0,
        n1: running ? this.type.idle + (1 - this.type.idle) * Math.min(1, this.type.burner ? throttle / MIL : throttle) : 0,
        n2: running ? 0.6 : 0,
        egt: running ? 430 : 30,
        flow: 0,
        fire: false,
        fail: false,
        start: 0,
      });
    Object.assign(this, {
      flap: flaps,
      gear: (gear && !(this.gearJam && !this.gravity && speed > 5)) || this.type.fixedGear ? 1 : 0,
      spoil: 0,
      rev: 0,
      onGround: false,
      wheelsDown: this.type.wheels.map(() => 0),
      press: this.type.wheels.map(() => 0),
      spin: 0,
      spun: 0,
      steerAngle: 0,
      air: 1,
      nz: 1,
      ny: 0,
      crashed: null,
      touch: null,
      bounces: 0,
      airborne: speed > 5,
      time: 0,
      push: null,
      ice: 0,
      skid: 0,
      damage: {},
      flown: 0,
      maxG: 1,
      buffet: 0,
      scraped: false,
    });
    if (this.type.heli) fresh(this, running, speed);
    this.measure();
    if (speed > 5) {
      const a = this.alphaFor(this.ias);
      this.q = attitude(heading, pitch ?? path + a, 0);
      this.measure();
      this.controls.trim = 0;
      this.trimAlpha = a;
    }
  }
  /** On its wheels at x, z. */
  park(x: number, z: number, heading: number, running = true) {
    this.place([x, this.world.ground(x, z) + this.floor - this.type.give, z], heading, 0, 0, { running });
    this.controls.park = true;
    this.trimAlpha = 0.02;
    for (let i = 0; i < 240; i++) this.step(1 / 120);
    this.time = 0;
    this.touch = null;
    this.airborne = false;
  }
  alphaFor(ias: number) {
    const T = this.type;
    if (T.heli) return -3 * DEG * clamp((ias - 20) / 50, 0, 1.5);
    return clamp(
      ((2 * this.mass * G) / (1.225 * Math.max(ias, 20) ** 2 * T.wing) - T.cl0 - at(T.flapLift, this.flap)) / T.cla,
      -0.05,
      0.24,
    );
  }
  measure() {
    const q = this.q,
      f = rotate(q, [0, 0, 1]),
      l = rotate(q, [1, 0, 0]),
      u = rotate(q, [0, 1, 0]);
    this.fwd = f;
    this.left = l;
    this.up = u;
    this.pitch = Math.asin(clamp(f[1], -1, 1));
    this.heading = (Math.atan2(f[0], -f[2]) + Math.PI * 2) % (Math.PI * 2);
    this.bank = Math.atan2(l[1], u[1]);
    const wind = (this.windNow = this.world.wind(this.p)),
      a = [this.v[0] - wind[0], this.v[1] - wind[1], this.v[2] - wind[2]],
      b = unrotate(q, a),
      h = this.p[1];
    this.temp = 288.15 + (this.world.warm ?? 7) - 0.0065 * Math.min(h, 11000);
    this.rho = (1.225 * Math.pow(Math.max(0.2, 1 - 2.2558e-5 * h), 5.2559) * 288.15) / this.temp;
    this.tas = Math.hypot(...a);
    this.ias = this.tas * Math.sqrt(this.rho / 1.225);
    this.mach = this.tas / Math.sqrt(401.9 * this.temp);
    this.gs = Math.hypot(this.v[0], this.v[2]);
    this.alpha = this.tas > 3 ? Math.atan2(-b[1], Math.max(b[2], 0.1)) : 0;
    this.beta = this.tas > 3 ? Math.atan2(b[0], Math.max(b[2], 0.1)) : 0;
    this.track = this.gs > 2 ? (Math.atan2(this.v[0], -this.v[2]) + Math.PI * 2) % (Math.PI * 2) : this.heading;
    this.path = Math.atan2(this.v[1], Math.max(this.gs, 1));
    this.agl = h - this.floor - this.world.ground(this.p[0], this.p[2]);
    this.altitude = h - this.floor + this.type.give;
    this.airVel = a;
  }
  get n1() {
    return this.engines.reduce((a, e) => a + e.n1, 0) / this.n;
  }
  /** One turboprop engine with its propeller. The power lever asks for torque, the governor holds propeller speed, and the condition lever feathers it. */
  turbine(e, lever: number, [most, turn], lone: boolean, lapse: number, dt: number, ground: boolean, S: number) {
    const T = this.type,
      take = this.rating === undefined || this.rating === 'TO',
      cap = take && lone && lever > 0.6 ? 1 : most,
      back = this.rev,
      feather = e.held || e.feather || !e.run,
      ask = Math.max(lever ** 1.25, back * 0.45) * cap; // the good engine gives its reserve when the other one stops
    e.n1 +=
      clamp(
        ((e.run ? T.idle + (1 - T.idle) * (0.12 * lapse + 0.88 * ask) : this.tas > 60 ? 0.08 : 0) - e.n1) * 1.6,
        -0.16,
        e.run ? 0.14 : 0.05,
      ) * dt;
    const p = e.run ? clamp((e.n1 - T.idle) / (1 - T.idle) / 0.88 - (0.12 * lapse) / 0.88, 0, 1) : 0;
    e.n2 = Math.max(e.n1, e.start);
    e.p = p;
    const np = e.held
      ? 0
      : e.run
        ? feather
          ? 0.16
          : Math.max(turn * clamp(0.708 + p * 3 + (this.tas - 25) / 90, 0.708, 1), 0)
        : feather
          ? Math.min(0.03, this.tas / 3000)
          : 0.4;
    e.np = toward(e.np ?? (this.airborne ? np : 0), np, dt * (np > (e.np ?? 0) ? 0.13 : 0.1));
    const bite = feather ? 0 : clamp(e.np / 0.7, 0, 1) ** 2;
    e.pitchAt = toward(e.pitchAt ?? 0, feather ? 1 : 0, dt * 0.35);
    const watts = T.power * lapse * p * bite,
      V = Math.max(this.tas, 1),
      st = T.thrust * (watts / T.power + 1e-5) ** (2 / 3) * (this.rho / 1.225) ** (1 / 3),
      pull = Math.pow(Math.pow(st, -3) + Math.pow((watts * 0.86) / V + 1, -3), -1 / 3),
      q = 0.5 * this.rho * V * V;
    e.torque = e.run && e.np > 0.1 ? ((watts / T.power + 0.03) / Math.max(e.np, 0.3)) * bite : 0;
    e.thrust =
      (e.run && !feather ? pull * (1 - back * 1.7) + (T.thrust / 41.7) * bite * (ground ? 1 : 0) * (1 - back) : 0) -
      q * (T.propR / 1.965) ** 2 * (feather ? 0.05 : 1.15 * (1 - p) ** 6 * bite); // flat blades hold the aircraft back
    e.egt += ((e.run ? 480 + 285 * p ** 0.8 + (e.held ? 60 : 0) + (e.fire ? 300 : 0) : 30) - e.egt) * Math.min(1, dt * 0.35);
    e.flow = e.run ? T.burn * lapse * (0.19 + 0.81 * p) : 0;
    this.fuel = Math.max(0, this.fuel - e.flow * dt);
    e.spin = ((e.spin ?? 0) + e.np * (T.light ? 28.3 : 20) * Math.PI * 2 * dt) % (Math.PI * 200);
    return true;
  }
  liftMax() {
    return at(this.type.flapMax, this.flap) * (1 - 0.25 * this.ice);
  }
  /** Lowest speed the wing can hold 1 g at, m/s indicated. */
  stallSpeed(flap = this.flap, mass = this.mass) {
    return this.type.heli ? 0 : Math.sqrt((2 * mass * G) / (1.225 * this.type.wing * at(this.type.flapMax, flap) * (1 - 0.25 * this.ice)));
  }
  /** Reference speeds, m/s indicated. */
  speeds() {
    const T = this.type;
    if (T.heli) return { v1: 0, vr: 0, v2: 31, ref: 31, clean: 31 };
    return this.wingSpeeds();
  }
  wingSpeeds() {
    const T = this.type,
      s = this.stallSpeed(T.flapTake),
      K = T.pace;
    if (K)
      return { v1: 0, vr: s * K.vr, v2: s * K.v2, ref: this.stallSpeed(T.flapMax.length - 1) * K.ref, clean: this.stallSpeed(0) * K.clean };
    const r = T.prop ? 28.3 : s * 1.1;
    return {
      v1: T.prop ? 0 : r - 2.5,
      vr: r,
      v2: T.prop ? 38 : s * 1.18 + 2,
      ref: T.prop ? 33.5 : this.stallSpeed(T.flapMax.length - 1) * 1.23,
      clean: T.prop ? 41 : this.stallSpeed(0) * 1.28,
    };
  }

  step(dt: number) {
    if (this.crashed) return;
    const T = this.type,
      c = this.controls,
      S = T.wing,
      m = this.mass;
    this.time += dt;
    this.measure();
    const mains = T.wheels.length - 1;
    let down = 0;
    for (let i = 0; i < mains; i++) down += this.wheelsDown[i];
    const ground = down > 0;
    this.flown += this.gs * dt;
    let acc, accQ, accP, accR;
    const [wx, wy, wz] = this.w,
      left = this.left,
      nose = this.fwd;
    if (T.heli) ({ acc, accQ, accP, accR } = this.hover(dt, ground));
    else {
      // ---- slow systems
      const flow0 = T.burn;
      const RATE = { TO: [0.9, 1], MCT: [0.91, 1], CLB: [0.797, 0.82], CRZ: [0.775, 0.82] }[this.rating ?? 'TO'],
        lone = T.turbo && this.engines.some((e) => !e.run && !e.held);
      let thrustYaw = 0,
        push = 0;
      const mil = T.mil,
        lapse = T.prop
          ? this.rho / 1.225
          : T.turbo
            ? Math.min(1, (this.rho / 1.225) ** 0.66 * 1.12)
            : mil
              ? Math.pow(this.rho / 1.225, 0.75) * (1 - 0.25 * this.mach + 0.25 * this.mach ** 2)
              : Math.pow(this.rho / 1.225, 0.75) * (1 - 0.45 * clamp(this.mach, 0, 0.85));
      if (T.autoFlap ?? mil) c.flaps = c.gear ? 1 : 0;
      this.rev = toward(this.rev, c.reverse && ground && !T.prop && !T.noRev ? 1 : 0, dt * 0.8);
      this.engines.forEach((e, i) => {
        if (this.fuel <= 0) e.run = false;
        const hand = clamp(e.lever ?? c.throttle, 0, 1),
          lever = T.burner ? Math.min(1, hand / MIL) : hand,
          want = e.run ? T.idle + (1 - T.idle) * Math.max(lever, c.reverse ? this.rev * 0.7 : 0) : this.tas > 60 ? 0.12 : 0;
        if (T.turbo && this.turbine(e, lever, RATE, lone, lapse, dt, ground, S)) {
          thrustYaw += e.thrust * T.pods[i][0];
          push += e.thrust;
          return;
        }
        if (T.prop) e.n1 += clamp((want - e.n1) * 3, -0.5, 0.6) * dt;
        else if (mil) {
          e.n1 += clamp((want - e.n1) * 1.8, -0.35, !e.run ? 0.05 : e.n1 < 0.45 ? 0.16 : 0.32) * dt;
          e.ab = toward(
            e.ab ?? 0,
            e.run && hand > MIL + 0.015 && e.n1 > 0.93 && !(this.spoil > 0.9 && ground) ? clamp((hand - MIL) / (1 - MIL), 0.12, 1) : 0,
            dt * 1.1,
          );
        } else e.n1 += clamp((want - e.n1) * 0.9, -0.14, !e.run ? 0.05 : e.n1 < 0.45 ? 0.07 : 0.17) * dt;
        const p = clamp((e.n1 - T.idle) / (1 - T.idle), 0, 1);
        e.n2 = e.run ? 0.58 + 0.42 * Math.sqrt(p) : Math.max(e.n1, e.start);
        e.egt += ((e.run ? 420 + 480 * p + (e.fire ? 300 : 0) : 30) - e.egt) * Math.min(1, dt * 0.25);
        e.flow = e.run ? (flow0 * (0.09 + 0.91 * p ** 1.2) + (T.burnMax - flow0 || 0) * (e.ab ?? 0)) * lapse : 0;
        this.fuel = Math.max(0, this.fuel - e.flow * dt);
        e.spin = ((e.spin ?? 0) + e.n1 * dt * (T.prop ? 40 : 55)) % (Math.PI * 200);
        let F;
        if (T.prop) {
          const pow = T.power * lapse * (0.02 + 0.98 * p ** 1.4) * 0.79,
            st = T.thrust * lapse * (0.03 + 0.97 * p ** 1.3);
          F = e.run ? Math.pow(Math.pow(st, -3) + Math.pow(pow / Math.max(this.tas, 1), -3), -1 / 3) : -0.004 * this.tas ** 2 * S;
        } else {
          const full =
            T.thrust * lapse +
            (e.ab
              ? (T.burner *
                  Math.pow(this.rho / 1.225, 0.7) *
                  (1 + 0.16 * Math.min(this.mach ** 2, 4)) *
                  (1 - 0.4 * smooth((this.mach - 1.5) / 0.8)) -
                  T.thrust * lapse) *
                e.ab
              : 0);
          F = e.run
            ? full * (0.03 + 0.97 * p ** 1.25) * (1 - this.rev) - this.rev * full * (0.1 + 0.32 * p) * clamp(this.gs / 25, 0.1, 1)
            : -0.0006 * 0.5 * this.rho * this.tas ** 2 * S;
          thrustYaw += F * T.pods[i][0];
        }
        e.thrust = F;
        push += F;
      });
      this.thrust = push;
      c.flaps = Math.min(c.flaps, T.flapMax.length - 1);
      this.flap = toward(this.flap, c.flaps, dt / 4);
      if (!T.fixedGear) {
        const down = this.gravity || (c.gear && !(this.gearJam && this.gear < 0.95));
        if (down || !c.gear) this.gear = toward(this.gear, down ? 1 : 0, dt / ((T.gearTime ?? 9) * (this.gravity ? 1.8 : 1)));
      }
      const firm = ground && this.gs > 18 && c.throttle < 0.08 && (c.armed || c.reverse) && !mil;
      this.spoil = toward(this.spoil, firm ? 1 : c.spoilers * (ground ? 1 : 0.55), dt * 1.6);
      if (T.prop) this.spoil = 0;
      if (T.turbo) this.spoil = Math.min(this.spoil, 0);
      if (firm && c.auto && this.gs > 2) this.autoBrake = Math.min(1, (this.autoBrake ?? 0) + dt);
      else if (!c.auto || this.gs < 2 || c.throttle > 0.1) this.autoBrake = 0;

      // ---- air forces
      const Q = 0.5 * this.rho * this.tas ** 2,
        wash = T.turbo ? 0.12 * clamp(this.thrust / ((Math.max(this.tas, 30) ** 2 * T.wing) / 10), 0, 1.6) : 0,
        max = this.liftMax() + wash,
        fl = at(T.flapLift, this.flap);
      let cl = T.cl0 + T.cla * this.alpha + fl;
      const knee = max - 0.2,
        raw = cl;
      if (cl > knee) {
        const x = cl - knee;
        cl = knee + 0.2 * (1 - Math.exp(-x / 0.2)) - 0.6 * clamp((x - 0.35) * 1.5, 0, 1);
      }
      cl = Math.max(cl, -1) - (mil ? 0 : this.spoil * (ground ? 0.9 : 0.35));
      this.cl = cl;
      this.stall = clamp((raw - knee) / 0.35, 0, 1);
      const near = clamp(this.agl / T.span + 0.05, 0.05, 1),
        ind = T.ind * (1 - 0.45 * (1 - near) ** 2),
        wave =
          T.prop || T.turbo
            ? 0
            : mil
              ? 0.031 * smooth((this.mach - 0.88) / 0.22) - 0.009 * smooth((this.mach - 1.15) / 0.8)
              : 20 * Math.max(0, this.mach - T.mmo + 0.02) ** 2 * 4;
      const cd =
        T.cd0 +
        ind * cl * cl +
        at(T.flapDrag, this.flap) +
        (T.fixedGear ? 0 : 0.018 * this.gear) +
        (mil ? 0.075 : 0.055) * this.spoil +
        0.12 * this.stall +
        0.02 * this.ice +
        wave +
        0.6 * Math.sin(this.beta) ** 2 * 0.3;
      const va = this.airVel,
        V = Math.max(this.tas, 0.1),
        dir = [va[0] / V, va[1] / V, va[2] / V],
        up = this.up,
        ud = dot(up, dir);
      let ld = [up[0] - dir[0] * ud, up[1] - dir[1] * ud, up[2] - dir[2] * ud];
      const ll = Math.hypot(...ld) || 1;
      ld = ld.map((v) => v / ll);
      acc = null;
      const L = (Q * S * cl) / m,
        D = (Q * S * cd) / m,
        Y = (-Q * S * 0.95 * Math.sin(this.beta)) / m,
        P = push / m,
        sum = [0, 1, 2].map((i) => ld[i] * L - dir[i] * D + left[i] * Y + nose[i] * P);
      acc = sum;
      this.nz += (L / G - this.nz) * Math.min(1, dt * 8);
      this.ny += (Y / G - this.ny) * Math.min(1, dt * 4);
      acc[1] -= G;
      this.buffet = Math.max(
        this.stall,
        this.spoil * 0.35 * (ground ? 0 : 1),
        mil
          ? clamp((this.alpha / DEG - 15) / 22, 0, 0.45) + (e_ab(this) ? 0.08 : 0)
          : T.prop || T.turbo
            ? 0
            : 0.5 * clamp((this.mach - T.mmo) / 0.02, 0, 1),
        this.gear * at(T.flapDrag, this.flap) * 1.2,
      );

      // ---- moments. Fly-by-wire aircraft fly load factor and roll rate; the others settle at a trimmed angle of attack.
      const power = clamp(Q / (T.prop ? 900 : 3400), 0, 1.8),
        fbw = T.law === 'fbw' || this.assist;
      this.air = toward(this.air, ground ? 0 : 1, ground ? dt * 4 : dt * 0.8);
      const pitchRate = -wx,
        yawRate = -wy,
        rollRate = wz,
        free_ = mil && !this.assist,
        cb = free_ && !this.easy ? 1 : Math.max(Math.cos(this.bank), this.easy ? 0.6 : 0.838),
        slow = T.wide ? 0.72 : 1;
      const nzWant = free_
        ? clamp(
            Math.cos(this.path) / cb +
              (c.pitch > 0
                ? c.pitch * Math.abs(c.pitch) * (this.easy ? 6 : T.gMax - 1) + c.pitch * 0.4
                : c.pitch * (this.easy ? 2 : 1 - T.gMin)),
            T.gMin,
            T.gMax,
          )
        : Math.cos(this.path) / cb + c.pitch * (c.pitch > 0 ? 1.0 : 0.85);
      let flyQ = (G / Math.max(V, 20)) * (nzWant - Math.cos(this.path) * Math.cos(this.bank)) + 0.1 * (nzWant - this.nz);
      if (this.stallSpeed() * 1.08 > this.ias && c.pitch <= 0) flyQ -= 0.03;
      let gndQ = c.pitch * (T.wide ? 2.8 : T.prop ? 6 : mil ? 7 : 3.4) * DEG - (c.pitch < 0.05 && this.pitch > 0.3 * DEG ? 1.6 * DEG : 0);
      gndQ = Math.min(gndQ, 1.5 * ((T.tailAngle - (T.prop ? 3 : 1.2)) * DEG - this.pitch));
      const ground2 = this.ias < this.stallSpeed() * 0.75 ? Math.min(0, gndQ) : gndQ;
      if (fbw) {
        let want = ground2 + (flyQ - ground2) * this.air;
        const aMax = (max - 0.12 - T.cl0 - fl) / T.cla;
        if (this.air > 0.2)
          want = free_
            ? Math.min(want, 2.2 * (aMax - this.alpha))
            : clamp(Math.min(want, 1.4 * (aMax - this.alpha), 1.2 * (28 * DEG - this.pitch)), 1.2 * (-16 * DEG - this.pitch), 9);
        const quickQ = mil ? 3.2 : 0.55;
        accQ = clamp(4.5 * (want - pitchRate), -quickQ * power, quickQ * power) + (mil && ground && c.pitch > 0.05 ? (this.lean ?? 0) : 0);
        this.trimAlpha = this.alpha;
      } else {
        if (this.easy && !ground && Math.abs(c.pitch) < 0.04 && this.stall < 0.1)
          this.trimAlpha +=
            clamp(
              (Math.cos(this.path) / cb - this.nz) * 0.06 + clamp((this.holdPath ?? this.path) - this.path, -0.05, 0.05) * 0.12,
              -0.03,
              0.03,
            ) *
            dt *
            3;
        if (Math.abs(c.pitch) > 0.04 || ground || !this.easy) this.holdPath = this.path;
        if (this.easy && c.pitch) this.trimAlpha += c.pitch * 0.035 * dt;
        this.trimAlpha = clamp(this.trimAlpha, -0.06, 0.2);
        /* a full pull is worth about so many g, however fast it goes */ const reach = Math.min(
          T.prop ? 0.19 : 0.15,
          ((this.easy ? (c.pitch < 0 ? 0.85 : 1.2) : 2.4) * G * m) / Math.max(Q * S * T.cla, 1),
        );
        const aim =
          this.trimAlpha +
          c.trim * 0.1 +
          c.pitch * (this.air > 0.5 ? reach : T.prop ? 0.19 : 0.15) -
          (this.easy && Math.abs(this.bank) < 1 ? clamp((this.pitch - (T.prop ? 9 : 12) * DEG) * 1.5, 0, 0.4) : 0);
        const free =
          clamp(Q * (T.prop ? 0.0105 : 0.00062) * (aim - this.alpha), -1.2 * power, 1.2 * power) -
          pitchRate * (0.6 + 2.1 * Math.min(1.6, V / (T.prop ? 50 : 90))) +
          yawRate * Math.sin(this.bank) * 1.6 -
          this.stall * 0.5;
        const light = T.prop && ground && c.pitch > 0.05;
        accQ =
          clamp(
            4.5 * (ground2 - pitchRate) + (light ? (this.lean ?? 0) : 0),
            -0.55 * power,
            (light ? 5.5 * Math.min(1, c.pitch * 2) : 0.55) * power,
          ) *
            (1 - this.air) +
          free * this.air; // the propeller's wash lets a light tail lift the nose early
      }
      let pWant = c.roll * (T.prop ? 45 : T.wide ? 13 : 17) * DEG;
      if (free_)
        pWant = c.roll * (this.easy ? 0.5 : 1) * T.rollRate * DEG * clamp(Q / 9000, 0.3, 1) * (1 - 0.6 * clamp(this.alpha / aLim, 0, 1));
      if (free_ && this.easy && Math.abs(this.bank) < 100 * DEG) {
        /* pulling round a turn stops at a steep bank instead of going over; without the pull it rolls all the way */ if (
          c.pitch > 0.3 &&
          this.bank * c.roll > 0
        )
          pWant *= clamp((78 * DEG - Math.abs(this.bank)) / (14 * DEG), -0.3, 1);
        else if (Math.abs(c.roll) < 0.03 && Math.abs(this.bank) > 62 * DEG) pWant = -Math.sign(this.bank) * 14 * DEG;
      }
      if (!free_ && (fbw || this.easy)) {
        const most = fbw ? 66 : 58;
        if (Math.abs(this.bank) > 33 * DEG && Math.abs(c.roll) < 0.05) pWant = -Math.sign(this.bank) * 6 * DEG;
        else if (this.bank * c.roll > 0) pWant *= clamp((most * DEG - Math.abs(this.bank)) / (10 * DEG), -0.6, 1);
      }
      if (!free_ && !fbw)
        pWant +=
          this.beta * 0.35 +
          this.stall * Math.sin(this.time * 1.7) * 0.35 +
          (this.easy && !c.roll && Math.abs(this.bank) < 15 * DEG ? -this.bank * 0.35 : 0);
      if (ground) {
        const light = mil ? clamp((this.ias / this.stallSpeed() - 0.95) / 0.35, 0, 1) : 0;
        /* wings carrying the weight: the wheels no longer hold them level, the flight computer does */ pWant =
          -this.bank * (0.8 + 2.4 * light) + c.roll * (1.5 + 12 * light) * DEG;
      }
      const quickP = mil ? 14 : T.prop ? 3.6 : 1.5,
        stop = Math.abs(pWant) < Math.abs(rollRate) && !ground;
      accP =
        clamp((mil ? 9 : stop ? 7 : 4) * slow * (pWant - rollRate), -quickP * power, quickP * power) -
        (T.prop && !this.easy ? clamp(P * 0.012, 0, 0.03) : 0) * this.air;
      const rudder = clamp(Q / 2500, 0.15, 1),
        swing = thrustYaw / m / T.inertia[1];
      let rWant =
        (G / Math.max(V, 20)) * Math.sin(this.bank) * Math.cos(this.pitch) + c.yaw * (T.prop ? 14 : 6) * DEG * rudder - 0.9 * this.beta;
      accR =
        clamp(2.5 * (rWant - yawRate), -(mil ? 1.6 : 0.35) * power, (mil ? 1.6 : 0.35) * power) +
        (fbw && !ground ? swing * 0.25 : swing) +
        (T.prop && !ground ? -c.roll * 0.05 : 0);
      if (ground) {
        const most = (T.steerMost ?? (T.prop ? 30 : 72)) - (T.steerMost ? T.steerMost - 6 : T.prop ? 22 : 65) * clamp(this.gs / 42, 0, 1),
          want = (c.steer || c.yaw) * most * DEG;
        this.steerAngle = toward(this.steerAngle, want, dt * 0.9);
        const steer = clamp((this.gs * Math.tan(this.steerAngle)) / T.wheelBase, -2.4 / Math.max(this.gs, 2), 2.4 / Math.max(this.gs, 2)),
          slip = Math.atan2(dot(this.v, left), Math.max(dot(this.v, nose), 1)),
          vane = -0.02 * this.beta * power;
        accR =
          clamp(4 * (steer - 0.3 * slip * clamp(this.gs / 20, 0, 1) - yawRate), -0.8, 0.8) +
          vane +
          swing * 0.5 +
          (this.world.slick ? vane : 0);
      } else this.steerAngle = toward(this.steerAngle, 0, dt);
    }

    // ---- wheels
    const twist = [0, 0, 0],
      was = ground,
      slick = this.world.slick ?? 0;
    let hit = 0;
    const brake = Math.max(c.brake, c.park || T.skids ? 1 : 0, this.autoBrake * [0, 0.45, 0.7, 1][c.auto] || 0);
    this.braking = ground ? brake : 0;
    const bite = brake * (1 - 0.5 * smooth((this.worn - 0.85) / 0.15)); // linings near their end no longer hold as well
    this.skid = 0;
    if (this.gear > 0.95)
      for (let i = 0; i < T.wheels.length; i++) {
        const wheel = T.wheels[i],
          r = rotate(this.q, wheel.at),
          x = this.p[0] + r[0],
          z = this.p[2] + r[2],
          g = this.world.ground(x, z),
          depth = g - (this.p[1] + r[1]);
        this.wheelsDown[i] = depth > 0 ? 1 : 0;
        this.press[i] = clamp(depth, 0, 0.6);
        if (depth <= 0) continue;
        const paved = this.world.paved(x, z);
        if (!paved && this.world.wet(x, z)) return this.crash(tr('落入水中'));
        const s = rotate(this.q, cross(this.w, wheel.at)),
          vel = [this.v[0] + s[0], this.v[1] + s[1], this.v[2] + s[2]],
          N = clamp(
            wheel.k * depth -
              wheel.c * vel[1] +
              (paved ? 0 : Math.sin(x * 1.7) * Math.cos(z * 1.3) * Math.min(1, this.gs / 10) * wheel.k * 0.02),
            0,
            25,
          ),
          h = Math.hypot(nose[0], nose[2]) || 1,
          ahead = [nose[0] / h, 0, nose[2] / h],
          side = [ahead[2], 0, -ahead[0]];
        const along = dot(vel, ahead),
          over = dot(vel, side),
          grip = paved ? 0.44 - 0.17 * slick : 0.25,
          roll = (paved ? 0.014 : T.heli ? 0.04 : 0.07) + (wheel.nose ? 0 : bite * grip),
          Fa = this.push ? 0 : -N * roll * clamp(along / 0.4, -1, 1),
          Fs = -N * clamp(over * 0.6, -0.65 + 0.25 * slick, 0.65 - 0.25 * slick),
          F = [ahead[0] * Fa + side[0] * Fs, N, ahead[2] * Fa + side[2] * Fs];
        acc[0] += F[0];
        acc[1] += F[1];
        acc[2] += F[2];
        const t = cross(wheel.at, unrotate(this.q, F));
        twist[0] += t[0];
        twist[2] += t[2] * 0.6;
        hit++;
        if (!wheel.nose) this.skid = Math.max(this.skid, Math.min(1, Math.abs(over) / 5), brake > 0.9 && this.gs > 25 ? 0.4 : 0);
      }
    else {
      this.wheelsDown.fill(0);
      this.press.fill(0);
    }
    this.onGround = hit > 0;
    this.spun = this.onGround ? this.gs : this.spun * (1 - dt * 0.4);
    this.spin = (this.spin + (this.spun / (T.tyre?.[0] ?? 0.22)) * dt) % (Math.PI * 2);
    let nowDown = 0;
    for (let i = 0; i < mains; i++) nowDown += this.wheelsDown[i];
    if (!was && nowDown > 0 && this.airborne) {
      const sink = -this.v[1],
        kt = Math.round(this.ias / KT);
      this.airborne = false;
      this.smoke = { at: this.time, gs: this.gs };
      if (this.touch && this.time - this.touch.at < 12) {
        this.bounces++;
        this.touch.sink = Math.max(this.touch.sink, sink);
        this.touch.fpm = Math.round((this.touch.sink / FT) * 60);
      } else
        this.touch = {
          sink,
          fpm: Math.round((sink / FT) * 60),
          kt,
          x: this.p[0],
          z: this.p[2],
          at: this.time,
          pitch: this.pitch,
          bank: this.bank,
          drift: ang(this.track - this.heading),
          g: 1 + sink * 0.28,
        };
      if (sink > (T.heli ? 4.2 : T.prop ? 4.6 : 5.6)) return this.crash(tr('著陸過重'));
      if (this.gear < 0.95) return this.crash(tr('起落架沒有放下'));
    }
    if (!this.onGround && this.agl > (T.prop ? 1.5 : 3)) this.airborne = true;
    for (const { at: k, why } of T.hard) {
      const r = rotate(this.q, k),
        x = this.p[0] + r[0],
        z = this.p[2] + r[2];
      if (this.p[1] + r[1] < this.world.ground(x, z)) {
        if ((why === tr('機尾觸地') || (T.mil && why === tr('發動機觸地'))) && this.gs < 95 && this.v[1] > -4) {
          this.scraped = true;
          twist[0] += 12;
          continue;
        }
        return this.crash(
          this.world.wet(x, z) && !this.world.paved(x, z)
            ? tr('落入水中')
            : this.agl > 30 || !this.world.paved(x, z)
              ? tr('撞擊地形')
              : why,
        );
      }
    }
    if (this.world.hits?.(this.p, T)) return this.crash(tr('撞上障礙物'));
    if (this.ias > (T.vmo + (T.prop ? 25 : 60)) * KT) return this.crash(tr('超過速度限制，機體解體'));
    if (this.nz > (T.gBreak ?? (T.prop ? 5.5 : 4.2))) return this.crash(tr('負載過大，機體解體'));
    this.maxG = Math.max(this.maxG, this.nz);
    // Icing: in cloud, below freezing, with anti-ice off
    const cold = this.temp < 273 && (this.world.cloud?.(this.p) ?? 0) > 0.3;
    this.ice = clamp(this.ice + dt * (cold && !this.antiIce ? 1 / 90 : -1 / 40), 0, 1);

    const I = T.inertia;
    this.lean = clamp(twist[0] / I[0], 0, 4);
    this.w = [wx + dt * (-accQ + twist[0] / I[0]), wy + dt * -accR, wz + dt * (accP + twist[2] / I[2])];
    if (this.push) {
      const { speed, rate } = this.push;
      this.w[1] = -rate;
      const f = [nose[0], nose[2]],
        h = Math.hypot(...f),
        v = (this.push.v = toward(this.push.v ?? 0, speed, dt * 0.4));
      this.v[0] = (f[0] / h) * v;
      this.v[2] = (f[1] / h) * v;
      acc[0] = acc[2] = 0;
    }
    for (let i = 0; i < 3; i++) {
      this.v[i] += acc[i] * dt;
      this.p[i] += this.v[i] * dt;
    }
    if (!this.push && this.onGround && this.gs < 0.15 && (c.throttle < 0.05 || brake > 0.5)) {
      this.v[0] *= 0.9;
      this.v[2] *= 0.9;
      this.w[1] *= 0.9;
    }
    const rate = Math.hypot(...this.w);
    if (rate > 1e-7)
      this.q = mul(
        this.q,
        turn(
          this.w.map((v) => v / rate),
          rate * dt,
        ),
      );
    const len = Math.hypot(...this.q);
    this.q = this.q.map((v) => v / len);
  }
  hover(dt: number, ground: boolean) {
    return hover(this, dt, ground);
  }
  crash(why: string) {
    this.crashed ??= why;
  }
}

/** Autopilot, autothrust and flight director. Selected values live in `sel`, as on the glareshield panel. */
export class Autopilot {
  ils: any;
  managed: boolean;
  heldHdg: any;
  thr: boolean;
  armedThr: boolean;
  fd: boolean;
  plan: Plan;
  kept: boolean;
  f: Flight;
  sel: { spd: number; hdg: number; alt: number; vs: number };
  on: boolean;
  vert: string;
  flare: boolean;
  beam: { along: number; side: number; dist: number; loc: number; gs: number; valid: boolean };
  lat: string;
  loc: boolean;
  gs: boolean;
  firm = false;
  path = false;
  /* coming down a slope that keeps moving with the aircraft */ vc: number | null = null;
  room = 1; /* how much climb a helicopter has power for */
  cue: { pitch: number; bank: number } | { pitch: number; bank: number };
  trend: any;
  lastV: number;
  sum: any;
  constructor(f: Flight) {
    this.f = f;
    this.reset();
  }
  reset() {
    Object.assign(this, {
      on: false,
      thr: false,
      fd: true,
      lat: 'HDG',
      vert: 'ALT',
      path: false,
      vc: null,
      room: 1,
      loc: false,
      gs: false,
      managed: false,
      flare: false,
      sum: 0,
      vsum: 0,
      ils: null,
      plan: null,
      cue: { pitch: 0, bank: 0 },
    });
    this.sel = { spd: 250 * KT, hdg: 0, alt: 1500, vs: 0 };
  }
  engage() {
    const f = this.f;
    if (this.on) return;
    this.on = true;
    if (this.lat === 'HDG' && !this.kept) this.sel.hdg = f.track;
    if (this.vert === 'ALT' && Math.abs(this.sel.alt - f.altitude) > 60) {
      this.vert = 'VS';
      this.sel.vs = (clamp(Math.round(((f.v[1] / FT) * 60) / 100) * 100, -2500, 2500) * FT) / 60;
      if (Math.abs(this.sel.vs) < 0.6) {
        this.sel.alt = Math.round(f.altitude / FT / 100) * 100 * FT;
        this.vert = 'ALT';
      }
    }
  }
  off() {
    this.on = this.path = false;
    this.vc = null;
    this.f.guide = null;
    this.flare = false;
    this.f.assist = false;
  }
  /** Changes the wanted climb gradually, so that levelling off or starting down is not felt as a jolt. */
  ease(climb: number, dt: number, g: number) {
    const v = this.f.v[1];
    if (!this.on || this.vc === null || Math.abs(this.vc - v) > 6) this.vc = v;
    return (this.vc += clamp(climb - this.vc, -g * dt, g * dt));
  }
  get appr() {
    return this.vert === 'GS' || this.vert === 'FLARE' || this.vert === 'ROLL';
  }
  /** Deviation from a localizer and a 3 degree glide path, in degrees. */
  static beam(f: Flight, r) {
    const dx = f.p[0] - r.x,
      dz = f.p[2] - r.z,
      s = Math.sin(r.h),
      k = -Math.cos(r.h),
      along = dx * s + dz * k,
      side = dx * -k + dz * s,
      back = r.len + 300 - along,
      aim = 330 - along;
    return {
      along,
      side,
      dist: Math.hypot(dx, dz),
      loc: Math.atan2(side, Math.max(back, 50)) / DEG,
      gs: Math.atan2(f.p[1] - f.floor - r.elevation, Math.max(aim, 1)) / DEG - 3,
      valid: along < r.len && back < 46000 && Math.abs(Math.atan2(side, Math.max(back, 50))) < 35 * DEG,
    };
  }
  update(dt: number) {
    if (this.f.type.heli) return this.rotor(dt);
    const f = this.f,
      T = f.type,
      c = f.controls,
      s = this.sel;
    let hdg = s.hdg,
      climb = 0,
      bankMax = (T.prop ? 20 : 25) * DEG;
    const b = (this.beam = this.ils ? Autopilot.beam(f, this.ils) : null),
      r = this.ils;
    // ---- captures
    if (this.loc && b?.valid && Math.abs(b.loc) < 2.2 && Math.abs(ang(f.track - r.h)) < 75 * DEG) {
      this.lat = 'LOC';
      this.loc = false;
    }
    if (this.gs && this.lat === 'LOC' && b?.valid && b.gs > -0.12 && b.gs < 0.6 && b.along < 0) {
      this.vert = 'GS';
      this.gs = false;
    } else if (this.gs && this.lat === 'LOC' && b?.valid && b.gs >= 0.6 && b.gs < 5 && b.along < 0 && b.dist < 26000) {
      this.vert = 'VS';
      s.alt = r.elevation;
      s.vs = -(f.gs * 0.0524 + (T.prop ? 2.6 : 3.2));
    }
    /* above the slope: come down to it */ if (
      !this.path &&
      (this.vert === 'CLB' || this.vert === 'DES' || this.vert === 'VS') &&
      Math.abs(s.alt - f.altitude) < Math.max(12, Math.abs(f.v[1]) * 7) &&
      (s.alt - f.altitude) * f.v[1] >= -1
    )
      this.vert = 'ALT';
    // ---- lateral
    if (this.lat === 'NAV' && this.plan?.active) hdg = this.plan.steer(f);
    else if (this.lat === 'NAV') {
      this.lat = 'HDG';
      s.hdg = f.track;
    }
    if (this.lat === 'LOC' && r) {
      const far = clamp((330 - b.along) * 0.35, 500, 3500);
      hdg = r.h - clamp(Math.atan(b.side / far) * 1.5, -40 * DEG, 40 * DEG);
      if (f.agl < 60) bankMax = 7 * DEG;
    }
    // ---- vertical
    const rate = (T.climb * FT) / 60;
    let useThr = null;
    if (this.vert === 'GS' || this.vert === 'FLARE' || this.vert === 'ROLL') {
      const aim = 330 - b.along,
        want = r.elevation + f.floor + Math.max(0, aim) * Math.tan(3 * DEG);
      climb = clamp((want - f.p[1]) * 0.18, -5, 4) - f.gs * Math.tan(3 * DEG);
      const high = T.prop ? 5 : T.mil ? 9 : T.wide ? 17 : 14;
      if (this.vert === 'GS' && f.agl < high) this.vert = 'FLARE';
      if (this.vert === 'FLARE') climb = -Math.max(T.mil ? 1.5 : 0.65, f.agl * (T.prop ? 0.35 : T.mil ? 0.4 : 0.23));
      if (f.onGround && f.agl < 3) this.vert = 'ROLL';
      this.flare = this.vert === 'FLARE';
      if (this.vert === 'ROLL' && this.on) {
        const e = ang(r.h - f.heading),
          low = T.small ? 5 * DEG : 3 * DEG,
          down = (f.onGround && f.agl < 0.35) || T.mil,
          wing = down ? 0 : clamp(ang(r.h - clamp(Math.atan(b.side / 180) * 1.5, -0.12, 0.12) - f.track) * 1.6, -low, low);
        /* a bounce: the upwind wing goes down so that the wind does not carry it to the edge */ Object.assign(c, {
          roll: down ? 0 : clamp((wing - f.bank) * 3.2, -0.8, 0.8),
          pitch: T.mil ? (f.gs > 50 ? clamp((11 * DEG - f.pitch) * 3 - f.w[0] * 0.5, -0.3, 0.4) : 0) : f.pitch > DEG ? 0.08 : 0,
          yaw: clamp(e * 5 - b.side * 0.02, -1, 1),
        });
        if (this.thr) {
          c.throttle = 0;
          if (!T.prop && !T.noRev) c.reverse = f.gs > 35;
          c.brake = T.mil && f.gs > (this.firm ? 60 : 50) ? 0 : f.gs > 3 ? (this.firm ? 0.85 : 0.4) : 0.9;
          if (f.gs > 25) c.armed = true;
          if (T.mil) c.spoilers = 1;
        }
        this.cue = { pitch: 0, bank: 0 };
        f.assist = true;
        return;
      }
    } else if (this.vert === 'ALT') climb = clamp((s.alt - f.altitude) * 0.12, -rate * 0.8, rate * 0.8);
    else if (this.vert === 'VS') climb = s.vs;
    else {
      const upw = s.alt > f.altitude,
        aimV = this.managed ? this.speedPlan() : s.spd,
        gap = f.ias - aimV;
      climb = upw
        ? clamp(rate * clamp(f.thrustMargin ?? 1, 0.2, 1) + gap * 0.5, 0.5, rate * 1.4)
        : clamp(-rate * 0.75 + Math.min(0, gap) * -0.4, -rate * 1.2, -1);
      if (upw && f.ias < aimV - 4) climb = Math.min(climb, rate * 0.35);
    }
    if (this.appr) this.vc = f.v[1];
    else climb = this.ease(climb, dt, T.mil ? 2.5 : 1.3);
    if (f.ias < f.stallSpeed() * 1.12 && this.vert !== 'FLARE') climb = Math.min(climb, -1.5);
    const e = ang(hdg - f.track),
      bank = clamp(e * 1.4, -bankMax, bankMax),
      kp = this.vert === 'FLARE' ? 0.16 : 0.07,
      pitch = clamp((climb - f.v[1]) * kp, -0.5, 0.6);
    this.cue = { pitch: clamp((climb - f.v[1]) / Math.max(f.gs, 30), -0.17, 0.17), bank: bank - f.bank };
    if (this.on) {
      f.assist = true;
      c.roll = clamp((bank - f.bank) * 3.2, -0.8, 0.8);
      c.yaw = 0;
      if (this.lat === 'LOC' && f.agl < 9) c.yaw = clamp(ang(r.h - f.heading) * 4, -0.6, 0.6);
      c.pitch = pitch;
    }
    if (this.thr && !this.on && f.onGround && f.touch) {
      this.thr = false;
      c.throttle = 0;
      c.reverse = false;
    } // it lets go after landing, or it would speed the aircraft up again on the runway
    if (this.thr) {
      let spd = s.spd;
      if (this.vert === 'FLARE') spd = f.stallSpeed() * 1.15;
      if (this.managed) spd = this.speedPlan();
      const gap = spd - f.ias,
        g = T.prop ? 0.06 : 0.045;
      this.trend = (this.trend ?? 0) + ((f.ias - (this.lastV ?? f.ias)) / dt - (this.trend ?? 0)) * Math.min(1, dt * 0.8);
      this.lastV = f.ias;
      this.sum = clamp(this.sum + gap * dt * 0.012, -0.12, 0.75);
      const top = T.burner ? MIL : 1;
      c.throttle =
        T.prop && this.vert === 'CLB' && spd < 45
          ? Math.min(1, c.throttle + dt * 0.4)
          : this.vert === 'FLARE' && f.agl < (T.prop ? 2 : T.mil ? 2.5 : 8)
            ? Math.max(0, c.throttle - dt * 0.32)
            : clamp(0.16 + this.sum + gap * g - this.trend * 0.12, 0, top);
    }
  }
  rotor(dt: number) {
    return land(this, Autopilot, dt);
  }
  speedPlan() {
    if (this.f.type.heli) {
      const top = this.f.type.vmo * KT * 0.8;
      return Math.min(top, this.appr ? 41 : this.plan?.phase === 'approach' ? 51 : 67);
    }
    const f = this.f,
      T = f.type,
      s = f.speeds();
    if (this.appr) return s.ref + 2.5;
    if (T.prop) return this.plan?.phase === 'approach' ? 40 : this.vert === 'CLB' && this.sel.alt - f.altitude > 30 ? 41 : 54;
    if (T.turbo)
      return this.plan?.phase === 'approach'
        ? f.flap > 0.5
          ? Math.max(s.ref * 1.1, f.stallSpeed() * 1.3)
          : 170 * KT
        : Math.min(
            this.vert === 'CLB' && this.sel.alt - f.altitude > 30 ? (f.agl < 460 ? Math.max(s.v2 + 5, s.clean + 3) : 170 * KT) : 238 * KT,
            (T.flapSpeed[Math.round(Math.max(f.flap, f.controls.flaps))] - 10) * KT,
          );
    const top =
      f.altitude < 3048
        ? 250 * KT
        : Math.min(
            290 * KT,
            T.cruise * Math.sqrt(401.9 * f.temp) * Math.sqrt(f.rho / 1.225),
          ); /* the cruise Mach number, with the speed of sound up there */
    if (this.plan?.phase === 'approach') return f.flap > 0.5 ? Math.max(s.ref * 1.12, f.stallSpeed() * 1.32) : 210 * KT;
    return Math.min(top, (T.flapSpeed[Math.round(Math.max(f.flap, f.controls.flaps))] - 10) * KT);
  }
}
