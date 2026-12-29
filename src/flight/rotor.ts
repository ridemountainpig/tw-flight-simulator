// Helicopter flight: a lifting rotor with its own inflow, rotor speed and engine governor, a tail rotor, and the ground effect.
// Collective is the throttle control, the cyclic is the stick, the pedals are the rudder. Runs in Node as well.
import type { Autopilot, Flight } from './physics';
const G = 9.80665,
  DEG = Math.PI / 180,
  clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)),
  toward = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by)),
  ang = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** State a rotor starts with. */
export function fresh(f: Flight, running: boolean, speed: number) {
  Object.assign(f, {
    nr: running ? 1 : 0,
    vi: speed > 5 ? 4 : 0,
    blade: 0,
    azimuth: f.azimuth ?? 0,
    torque: 0,
    vrs: 0,
    want: null,
    guide: null,
    lift: 0,
    coning: 0,
  });
  f.controls.flaps = 0;
}

/** One step of helicopter flight. */
export function hover(f: Flight, dt: number, ground: boolean) {
  const T = f.type,
    R = T.rotor,
    c = f.controls,
    m = f.mass,
    up = f.up,
    left = f.left,
    nose = f.fwd,
    a = f.airVel,
    r = f.nr,
    A = Math.PI * R.r ** 2 * (R.discs ?? 1),
    tip = R.speed * r,
    rho = f.rho,
    lapse = Math.pow(rho / 1.225, 0.85);
  const climb = dot(a, up),
    ahead = dot(a, nose),
    aside = dot(a, left),
    flat = Math.hypot(ahead, aside),
    h = f.agl + R.up + f.floor;
  f.flap = 0;
  f.gear = T.fixedGear ? 1 : f.gear;
  f.spoil = f.rev = 0;
  f.air = toward(f.air, ground ? 0 : 1, dt * 3);
  f.steerAngle = 0;
  const cmd = command(f, dt, ground); // what the stick, or the autopilot, asks for
  // ---- main rotor: blade element lift against momentum inflow
  f.blade = toward(f.blade, cmd.pitch, dt * 0.55);
  const sa = (R.solidity * 5.7) / 2,
    mu = tip > 5 ? flat / tip : 0,
    near = 1 - clamp((R.r / (4 * Math.max(h, 2.5))) ** 2, 0, 0.45) * clamp(1 - flat / 20, 0, 1),
    base = rho * A * tip * tip * sa;
  let L = 0;
  for (let i = 0; i < 2; i++) {
    L = base * ((f.blade / 3) * (1 + 1.5 * mu * mu) - (f.vi * near + climb) / Math.max(tip, 1) / 2);
    const want = Math.max(0, L) / (2 * rho * A * Math.max(1.2, Math.hypot(flat, climb + f.vi)));
    f.vi += (Math.min(want, 1.7 * Math.sqrt((m * G) / (2 * rho * A))) - f.vi) * Math.min(1, dt * 7);
  }
  const stallAt = (base / sa) * 0.139 * R.solidity * 1.05;
  if (L > stallAt) L = stallAt + (L - stallAt) * 0.15;
  L = Math.max(L, -0.15 * m * G);
  const down = -climb / Math.max(f.vi, 3),
    ring =
      clamp((down - 0.55) / 0.35, 0, 1) *
      clamp((1.7 - down) / 0.4, 0, 1) *
      clamp((9 - flat) / 5, 0, 1) *
      (f.agl > 4 ? 1 : 0) *
      (f.easy ? 0.35 : 1);
  f.vrs += (ring - f.vrs) * Math.min(1, dt * 1.2);
  L *= 1 - f.vrs * (0.34 + 0.1 * Math.sin(f.time * 9) + 0.06 * Math.sin(f.time * 23));
  f.lift = L;
  // ---- power, governor and rotor speed
  const profile =
      ((R.solidity * 0.0095) / 8) * rho * A * tip ** 3 * (1 + 4.65 * mu * mu) +
      0.6 * rho * A * R.solidity * tip ** 3 * Math.max(0, mu - 0.33) ** 2,
    induced = L * (f.vi * near * 1.15 + climb),
    P = (profile + induced) * (1.1 - 0.05 * clamp(flat / 40, 0, 1));
  const linked = f.clutch === false ? 0 : 1,
    run = linked * f.engines.filter((e, i) => e.run).length,
    avail = linked * f.engines.reduce((q, e) => q + (e.run ? T.power * lapse * clamp((e.n1 - 0.55) / 0.45, 0, 1) : 0), 0),
    J = R.inertia,
    W = R.speed / R.r,
    goal = f.goal ?? 1,
    ask = P + (goal - r) * J * W * W * 1.4;
  const give = clamp(ask, 0, avail),
    dr =
      (give - P * (r > 0.02 ? 1 : 0) - (run ? 0 : (0.004 + 0.02 * (1 - r)) * J * W * W * (r > 0 ? 0.02 : 0))) /
      (J * W * W * Math.max(r, 0.12));
  f.nr = clamp(r + dr * dt, 0, 1.18);
  if (!run && ground && r < 0.9) f.nr = Math.max(0, f.nr - dt * (0.012 + (c.park && r < 0.4 ? 0.05 : 0)));
  if (run && r < goal - 0.02) f.nr = Math.min(f.nr, r + dt * 0.045 * (avail > 1 || r < 0.2 ? 1 : 0));
  if (run && r < 0.25) f.nr = r + dt * 0.03;
  if (f.nr > goal && avail > 0 && P > 0) f.nr = Math.max(goal, f.nr - dt * (goal < 1 ? 0.05 : 0.25));
  f.torque = (give / T.gearbox) * (ground && r < 0.97 ? 0.35 : 1);
  f.engines.forEach((e) => {
    if (f.fuel <= 0) e.run = false;
    const load = e.run ? clamp(ask / Math.max(1, run) / (T.power * lapse), 0, 1.02) : 0,
      want = e.run ? 0.63 + 0.37 * Math.max(load ** 0.8, r < goal - 0.04 ? 0.3 : 0) : 0;
    e.n1 += clamp((want - e.n1) * 2.2, -0.16, e.n1 < 0.6 ? 0.06 : 0.22) * dt;
    e.n2 = e.n1;
    e.torque = e.run ? give / run / (T.gearbox / 2) : 0;
    e.egt += ((e.run ? 480 + 380 * load + (e.fire ? 300 : 0) : 30) - e.egt) * Math.min(1, dt * 0.3);
    e.flow = e.run ? T.burn * (0.22 + 0.78 * load) : 0;
    f.fuel = Math.max(0, f.fuel - e.flow * dt);
    e.spin = ((e.spin ?? 0) + e.n1 * dt * 55) % 628;
  });
  f.azimuth = (f.azimuth + f.nr * W * dt) % (Math.PI * 200);
  f.coning += (clamp(L / (m * G), 0, 2) * 0.05 * Math.min(1, 1 / Math.max(r, 0.3) ** 2) - f.coning) * Math.min(1, dt * 6);
  f.thrust = L;
  // ---- forces: thrust along the mast, tilted by the cyclic, tail rotor thrust and the body's drag
  const auth = clamp(r * r, 0, 1) * clamp((L / (m * G)) * 1.4, 0.25, 1),
    mast = T.mast * DEG,
    fa = -c.pitch * 0.1 * (ground ? 1.4 : 1),
    si = -c.roll * 0.06,
    tail = (P / (R.tail * W * Math.max(r, 0.3))) * 0.55 * (r > 0.3 ? 1 : 0) * (1 - 0.85 * clamp(flat / 45, 0, 1)),
    D = 0.5 * rho * Math.hypot(...a),
    drag = (v: number, s: number) => -D * v * s,
    [flatX, flatY, flatZ] = T.flat ?? [14, 9, 3.2];
  const Fx = L * si - tail + drag(aside, flatX),
    Fy = L + drag(climb, flatY),
    Fz = L * Math.sin(mast + fa) + drag(ahead, flatZ);
  const acc = [0, 1, 2].map((i) => (left[i] * Fx + up[i] * Fy + nose[i] * Fz) / m);
  acc[1] -= G;
  f.nz += (Fy / m / G - f.nz) * Math.min(1, dt * 8);
  f.ny += (Fx / m / G - f.ny) * Math.min(1, dt * 4);
  f.stall = 0;
  f.cl = 0;
  f.buffet = Math.max(
    f.vrs * 1.1,
    clamp((mu - 0.36) * 4, 0, 0.6),
    clamp(1 - Math.abs(flat - 11) / 7, 0, 1) * 0.14 * (ground ? 0 : 1),
    r > 0.08 && r < 0.75 && ground ? 0.1 : 0,
  );
  // ---- attitude: stability system holds what is asked for, as far as the rotor can still pull
  const [wx, wy, wz] = f.w,
    q = -wx,
    p = wz,
    y = -wy;
  let accQ = clamp(5 * (cmd.q - q), -1.5, 1.5) * auth,
    accP = clamp(6 * (cmd.p - p), -3.2, 3.2) * auth,
    accR = clamp(4 * (cmd.r - y), -1.4, 1.4) * clamp(r * r, 0.05, 1) - 0.0009 * D * aside * (1 - f.air * 0.2) + (run && r > 0.3 ? 0 : 0);
  if (ground) {
    const k = clamp(L / (m * G), 0, 1);
    accQ = accQ * k + (1 - k) * 2 * -q;
    accP = accP * k + (1 - k) * (-f.bank * 2 - p * 2);
    const still = clamp(f.gs / 1.5, r > 0.8 ? 0.35 : 0, 1);
    accR = clamp(4 * (cmd.r * still - y), -1.2, 1.2);
  }
  return { acc, accQ, accP, accR };
}

/** Turns stick, pedals and collective into blade pitch and body rates. Easy: the stick asks for a speed and the collective for a climb, and both are held when let go. */
function command(f: Flight, dt: number, ground: boolean) {
  const T = f.type,
    c = f.controls,
    g = f.guide,
    V = Math.max(f.gs, 0.1),
    easy = f.easy || g,
    fwd = f.v[0] * Math.sin(f.heading) - f.v[2] * Math.cos(f.heading),
    side = f.v[0] * Math.cos(f.heading) + f.v[2] * Math.sin(f.heading); // ahead and to the right, over the ground
  const W = (f.want ??= { pitch: f.pitch, bank: f.bank, hdg: f.heading, lift: f.blade || 0.17 }),
    wind = f.windNow ?? [0, 0, 0];
  let pitch, r;
  // ---- collective
  if (g || easy) {
    let vs = g ? g.climb : (c.throttle - 0.5) * (c.throttle < 0.5 ? 12 : 15) * clamp(0.58 + f.agl / 30, 0.58, 1);
    if (!g && Math.abs(c.throttle - 0.5) < 0.03) {
      vs = 0;
      if (!ground) {
        W.alt ??= f.p[1];
        vs = clamp((W.alt - f.p[1]) * 0.5, -2, 2);
      }
    } else W.alt = null;
    if (!g && vs < 0 && f.agl < 14) vs = Math.max(vs, -Math.max(0.7, f.agl * 0.42));
    if (ground && (g ? g.climb <= 0 : c.throttle < 0.5)) {
      W.lift = clamp((g ? 0.0 : c.throttle) * 0.2 + 0.01, 0.01, 0.12);
      pitch = W.lift;
      if (g?.taxi !== undefined) pitch = 0.05;
    } else {
      const e = vs - f.v[1];
      W.lift = clamp(W.lift + clamp(e, -3, 3) * 0.022 * dt * (ground ? 2.6 : 1), 0.0, 0.27);
      pitch = clamp(W.lift + clamp(e, -5, 5) * 0.012, 0.005, 0.275);
      if (f.nr < 0.9) pitch = Math.min(pitch, 0.3 * f.nr ** 2);
      if (f.torque > 1.05) pitch -= (f.torque - 1.05) * 0.2;
      if (f.nr < 0.985 && f.torque > 0.8) pitch -= (0.985 - f.nr) * 0.9;
    }
    if (!f.engines.some((e) => e.run) && f.nr > 0.2 && !ground) {
      const flare = f.agl < 13;
      pitch = clamp(
        flare
          ? 0.035 + clamp((-f.v[1] - 0.7 - f.agl * 0.42) * 0.12, 0, 0.24)
          : 0.035 + (f.nr - (f.agl < 60 && f.gs > 12 ? 1.07 : 1.0)) * 0.5,
        0.0,
        0.27,
      );
      W.lift = pitch;
    } // engine out: low pitch keeps the rotor turning, the last of it cushions the landing
  } else {
    pitch = 0.012 + c.throttle * 0.255;
    W.lift = pitch;
  }
  // ---- cyclic
  const keen = clamp(1.27 - f.mass * 0.000032, 0.72, 1.25),
    kp = 1.9 * keen;
  /* a light helicopter answers quicker than a heavy one */ let wantP, wantB, p, q;
  if (g) {
    W.spd = fwd;
    const top = Math.min(g.spd, T.vmo * 0.46, f.torque > 0.97 ? Math.max(20, (g.air ? f.ias : fwd) - 1) : 999),
      s = top - (g.air ? f.ias : fwd);
    W.sum = clamp((W.sum ?? 0) + clamp(s, -6, 6) * dt * 0.004, -0.16, 0.16);
    wantP = clamp(
      -clamp(s, -14, 14) * 0.016 - W.sum + (g.air ? 0 : 0) + clamp(((f.lastFwd ?? fwd) - fwd) / dt, -3, 3) * -0.03,
      -0.24,
      0.26,
    );
    f.lastFwd = fwd;
    wantB = g.side !== undefined && V < 16 ? clamp((g.side - side) * 0.05 - (W.trimB ?? 0), -0.18, 0.18) : g.bank;
    if (g.side !== undefined && V < 16) W.trimB = clamp((W.trimB ?? 0) + clamp(side - g.side, -3, 3) * dt * 0.008, -0.14, 0.14);
  } else if (easy) {
    // The stick asks for speed, not for an attitude: push to go faster, pull to slow down, let go and it keeps the speed, or stops if it was already slow.
    // Sideways it asks for a drift in the hover and for a bank in forward flight, and levels itself when let go.
    const push = Math.abs(c.pitch) > 0.05 ? -c.pitch : 0,
      roll = Math.abs(c.roll) > 0.05 ? c.roll : 0,
      m = f.mass;
    W.spd ??= fwd;
    if (push) {
      W.spd = clamp(
        W.spd + push * (push > 0 ? 4.4 : 5) * dt,
        Math.max(-7, fwd - 6),
        Math.min(74, T.vmo * 0.49, fwd + (f.torque > 0.96 ? 1 : 6)),
      );
      W.set = true;
    } else {
      if (W.set) {
        W.set = false;
        if (fwd > 11) W.spd = fwd;
      }
      if (W.spd < 11) W.spd = toward(W.spd, 0, dt * 2.8);
    }
    const gap = W.spd - fwd,
      fast = clamp((V - 9) / 7, 0, 1);
    W.sum = clamp((W.sum ?? 0) + clamp(gap, -4, 4) * dt * 0.006, -0.1, 0.1);
    const aimP = clamp(
      T.mast * DEG * 0.9 -
        (((T.flat?.[2] ?? 3.2) / 2) * f.rho * fwd * Math.abs(fwd)) / m / G -
        clamp(gap, -8, 8) * 0.024 -
        W.sum -
        push * 0.055,
      -0.26,
      0.24,
    );
    W.pitch = toward(W.pitch, aimP, dt * 0.34 * keen);
    wantP = W.pitch;
    const drift = roll * 6 - side;
    W.sumB = clamp((W.sumB ?? 0) + (fast < 1 ? clamp(drift, -4, 4) * dt * 0.007 : -(W.sumB ?? 0) * dt), -0.12, 0.12);
    const holdB = clamp(drift * 0.055 + W.sumB, -0.2, 0.2),
      aimB = holdB * (1 - fast) + roll * 32 * DEG * fast;
    W.bank = toward(W.bank, aimB, dt * (roll ? 0.62 : 0.8) * keen);
    wantB = W.bank;
  }
  if (ground && !(g && g.climb > 0)) {
    W.pitch = f.pitch;
    W.bank = 0;
    W.sum = W.sumB = 0;
    W.trimB = 0;
    W.spd = 0;
    W.set = false;
    q = c.pitch * 0.05;
    p =
      easy || g
        ? clamp(-2.5 * f.bank, -0.6, 0.6)
        : 0; /* the pilot keeps the rotor level in a turn on the wheels, or a tall helicopter tips over */
  } else if (wantP !== undefined) {
    q = clamp(kp * (wantP - f.pitch), -0.5, 0.5);
    p = clamp(2.4 * keen * (wantB - f.bank), -1, 1);
  } else {
    q = c.pitch * 30 * DEG;
    p = c.roll * 46 * DEG;
    W.pitch = f.pitch;
    W.bank = f.bank;
  } // hands on: the stick commands a rate and nothing is held for you
  // ---- pedals: heading in the hover, balanced turns with speed
  const turn = (G / Math.max(f.tas, 14)) * Math.tan(clamp(f.bank, -1, 1)) * clamp((V - 12) / 10, 0, 1),
    foot = c.yaw * (36 - 28 * clamp(V / 50, 0, 1)) * DEG;
  if (g?.hdg !== undefined && V < 18) r = clamp(ang(g.hdg - f.heading) * 1.2, -0.45, 0.45);
  else if (Math.abs(c.yaw) > 0.05 || V > 14 || ground || (c.steer && g)) {
    r = foot + turn + (c.steer && g ? c.steer * 0.6 : 0);
    W.hdg = f.heading;
  } else r = easy ? clamp(ang(W.hdg - f.heading) * 1.5, -0.4, 0.4) : 0;
  if (V > 14) r += -clamp(f.beta, -0.4, 0.4) * 0.8;
  if (ground && g?.taxi !== undefined) {
    const e = g.taxi - f.gs * (fwd < 0 ? -1 : 1);
    f.v[0] += Math.sin(f.heading) * clamp(e, -1, 1.2) * dt;
    f.v[2] -= Math.cos(f.heading) * clamp(e, -1, 1.2) * dt;
  } // light forward cyclic, taken as a push
  void wind;
  void T;
  return { pitch, q, p, r };
}

/** Autopilot for a helicopter: speed with the nose, height with the collective, and an approach that ends in a hover over the runway. */
export function land(ap: Autopilot, Autopilot, dt: number) {
  const f = ap.f,
    c = f.controls,
    s = ap.sel,
    b = (ap.beam = ap.ils ? Autopilot.beam(f, ap.ils) : null),
    r = ap.ils;
  let hdg = s.hdg,
    climb,
    spd = ap.managed ? ap.speedPlan() : s.spd,
    side;
  if (ap.loc && b?.valid && Math.abs(b.loc) < 2.2 && Math.abs(ang(f.track - r.h)) < 75 * DEG) {
    ap.lat = 'LOC';
    ap.loc = false;
  }
  if (ap.gs && ap.lat === 'LOC' && b?.valid && b.gs > -0.12 && b.gs < 0.6 && b.along < 0) {
    ap.vert = 'GS';
    ap.gs = false;
  } else if (ap.gs && ap.lat === 'LOC' && b?.valid && b.gs >= 0.6 && b.gs < 6 && b.along < 0 && b.dist < 26000) {
    ap.vert = 'VS';
    s.alt = r.elevation;
    s.vs = -(f.gs * 0.0524 + 2.2);
  }
  if (
    !ap.path &&
    ['CLB', 'DES', 'VS'].includes(ap.vert) &&
    Math.abs(s.alt - f.altitude) < Math.max(10, Math.abs(f.v[1]) * 5) &&
    (s.alt - f.altitude) * f.v[1] >= -1
  )
    ap.vert = 'ALT';
  if (ap.lat === 'NAV' && ap.plan?.active) hdg = ap.plan.steer(f);
  else if (ap.lat === 'NAV') {
    ap.lat = 'HDG';
    s.hdg = hdg = f.track;
  }
  if (ap.lat === 'LOC' && r) {
    const e = clamp(-b.side * (Math.abs(b.side) < 60 ? 0.012 : 0.004), -0.45, 0.45);
    hdg = r.h + e;
  }
  if (ap.appr && r) {
    const aim = 330 - b.along,
      high = f.p[1] - f.floor - r.elevation;
    if (ap.vert !== 'ROLL') {
      spd = Math.min(spd, Math.sqrt(Math.max(0, 2 * 0.75 * Math.max(0, aim - 4))));
      const want = Math.max(4, aim * Math.tan(3 * DEG));
      climb = clamp((want - high) * 0.25, -4, 3) - (aim > 80 ? f.gs * Math.tan(3 * DEG) : 0);
      if ((aim < 14 && f.gs < 2.5) || ap.vert === 'FLARE') {
        ap.vert = 'FLARE';
        spd = clamp(aim * 0.2, -1.5, 1.5);
        climb = -clamp(high * 0.35, 0.6, 1.6);
      }
      if (f.gs < 16) side = clamp(-b.side * 0.3, -2, 2);
    }
    if (f.onGround && f.agl < 2) ap.vert = 'ROLL';
    if (ap.vert === 'ROLL') {
      spd = 0;
      climb = -1;
      side = 0;
      if (ap.thr) {
        c.brake = 1;
        c.throttle = 0;
      }
    }
    ap.flare = ap.vert === 'FLARE';
  } else if (ap.vert === 'ALT') climb = clamp((s.alt - f.altitude) * 0.15, -5, 6);
  else if (ap.vert === 'VS') climb = clamp(s.vs, -9, 9);
  else climb = s.alt > f.altitude ? 6.5 : -5;
  const e = ang(hdg - (f.gs > 8 ? f.track : f.heading)),
    bank = f.gs > 14 ? clamp(e * 1.3, -20 * DEG, 20 * DEG) : 0;
  ap.room = clamp(ap.room + (f.torque > 0.93 || f.nr < 0.985 ? -0.12 : 0.03) * dt, 0.1, 1);
  if (climb > 0) climb *= ap.room;
  if (ap.vert === 'FLARE' || ap.vert === 'ROLL') ap.vc = null;
  else climb = ap.ease(climb, dt, 1.2);
  ap.cue = { pitch: clamp((climb - f.v[1]) / Math.max(f.gs, 20), -0.17, 0.17), bank: bank - f.bank };
  if (!ap.on) return void (f.guide = f.guide?.own ? f.guide : null);
  f.assist = true;
  c.roll = c.pitch = c.yaw = 0;
  f.guide = { climb, spd, bank, side, air: f.gs > 25 && !ap.appr, hdg: f.gs < 18 ? (ap.appr && r ? r.h : hdg) : undefined };
  if (ap.vert !== 'ROLL') c.throttle = clamp(0.5 + climb / 16, 0.05, 0.95);
  void dt;
}
