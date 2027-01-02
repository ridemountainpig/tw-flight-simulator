// The head-up displays of the 787: the projector in the ceiling, the glass that swings down in front of each pilot, and what is drawn on it.
import { THREE, V, DEG, KT, FT, NM, OVER, Shape, clamp, clear, wrap, angle, smooth, windFrom } from '../core/core';
import { round, screw } from './cabin';
import { altText, font, line, mode, pad } from './instruments';
import type { Cockpit } from './cockpit';
import type { Sim } from '../main';

// ---------------------------------------------------------------- the hardware

/** The glass, in metres: its plane, half width, foot and head. The eye sits on the centre line of its own glass. */
const Z = 0.47,
  HALF = 0.125,
  FOOT = -0.118,
  HEAD = 0.066;
/** The symbols are laid out on a sheet 1000 wide, so this many units make one unit of slope seen from the eye. */
const W = 1000,
  H = Math.round((W * (HEAD - FOOT)) / (HALF * 2));

/** Outline of the glass, counter-clockwise from the lower right as the pilot sees it: square at the holder, well rounded at the foot. */
const outline = (inset = 0) => {
  const out: number[][] = [];
  for (const [sx, y, r, from] of [
    [-1, FOOT, 0.024, 1.5],
    [-1, HEAD, 0.005, 0],
    [1, HEAD, 0.005, 0.5],
    [1, FOOT, 0.024, 1],
  ]) {
    const cx = sx * (HALF - r),
      cy = y + (y === FOOT ? r : -r);
    for (let i = 0; i <= 8; i++) {
      const a = (from + i / 16) * Math.PI;
      out.push([cx - Math.cos(a) * (r - inset), cy + Math.sin(a) * (r - inset)]);
    }
  }
  return out;
};

/** A bar with chamfered corners along a curve that stays in one upright plane. */
function bar(B: Shape, x: number, pts: number[][], w: number, d: number) {
  const q = new THREE.CatmullRomCurve3(pts.map(([y, z]) => V(x, y, z))).getPoints(18),
    c = Math.min(w, d) * 0.28,
    a = w / 2,
    b = d / 2,
    ring = [
      [a, -b + c],
      [a, b - c],
      [a - c, b],
      [c - a, b],
      [-a, b - c],
      [-a, c - b],
      [c - a, -b],
      [a - c, -b],
    ],
    at = (i: number, k: number) => {
      const t = q[Math.min(i + 1, q.length - 1)]
          .clone()
          .sub(q[Math.max(i - 1, 0)])
          .normalize(),
        [u, v] = ring[k % 8];
      return [q[i].x + u, q[i].y - t.z * v, q[i].z + t.y * v];
    };
  for (let i = 0; i < q.length - 1; i++) for (let k = 0; k < 8; k++) B.quad(at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k));
  return B;
}

/** Where the arms turn in the ceiling and where the holder turns on the arms: height and distance ahead. */
const SHOULDER = [0.43, 0.335],
  HINGE = [HEAD + 0.044, Z + 0.004];
/** Turned about a point of the upright plane. */
const about = ([y, z]: number[], a: number) =>
  new THREE.Matrix4()
    .makeTranslation(0, y, z)
    .multiply(new THREE.Matrix4().makeRotationX(a))
    .multiply(new THREE.Matrix4().makeTranslation(0, -y, -z));

/** Both head-up displays. x: how far from the centre line each pilot sits. They fold up under the ceiling when switched off. */
export function headUp(pit: Cockpit, x: number) {
  const sim = pit.sim,
    L = sim.sys.lights as any,
    on = () => sim.set.headUp !== false,
    holder = new THREE.Matrix4(),
    arms = new THREE.Matrix4();
  let down = on() ? 1 : 0, // 1 in front of the eyes, 0 folded away
    then = performance.now();
  const move = () => {
    const now = performance.now(),
      step = Math.min(0.1, (now - then) / 1000) / 0.9;
    then = now;
    down = on() ? Math.min(1, down + step) : Math.max(0, down - step);
    const k = 1 - smooth(0, 1, down);
    arms.copy(about(SHOULDER, k * -36 * DEG));
    holder.copy(arms).multiply(about(HINGE, k * 149 * DEG));
  };
  move();
  const draw = symbols(L);
  for (const s of [1, -1]) {
    const [A, R] = mount(pit, s * x, s),
      G = pane(s * x),
      at = V(s * x, HEAD + 0.02, Z);
    pit.lever(A, [s * x, ...SHOULDER], (m: THREE.Matrix4) => m.copy(arms));
    pit.lever(R, at.toArray(), (m: THREE.Matrix4) => m.copy(holder), {
      id: 'headUp',
      tip: '抬頭顯示器：點一下收起或放下',
      r: 0.05,
      act: () => sim.key('headUp'),
    });
    const l = pit.levers[pit.levers.length - 1];
    l.drive = (m: THREE.Matrix4) => {
      if (s > 0) move();
      m.copy(holder);
      l.at.copy(at).applyMatrix4(holder);
    };
    // the picture can only be seen from the seat behind the glass, so the other pilot's looks empty from here
    const mesh =
      s < 0
        ? pit.mesh(G, clear, holder, GLASS)
        : pit.hudGlass(
            G,
            HALF * 2,
            HEAD - FOOT,
            sim.small ? 1024 : 1280,
            (g: CanvasRenderingContext2D, m: Sim, w: number) => {
              if (down === 1) return draw(g, m, w);
              g.clearRect(0, 0, g.canvas.width, g.canvas.height);
            },
            GLASS,
            holder,
          ).mesh;
    mesh.renderOrder = 6;
    mesh.userData.clear = true;
  }
  // brightness, on the pilot's side of the holder
  const K = new Shape();
  K.look('#1a1c1e', 0).tube([0, 0, 0], [0, 0, -0.004], 0.0085, 0.0085, 24);
  K.look('#34383b', 1).tube([0, 0, -0.004], [0, 0, -0.013], 0.0068, 0.0062, 18);
  K.look('#e8ebe6', 0).box(0.0011, 0.0045, 0.0004, 0, 0.001, -0.0133);
  const at = V(x - 0.031, HEAD + 0.024, Z - 0.0125),
    turnedBy = new THREE.Matrix4();
  pit.lever(K, at.toArray(), () => {}, {
    tip: '抬頭顯示器亮度',
    r: 0.013,
    turn: (d: number) => (L.sym = clamp((L.sym ?? 1) - d * 0.1, 0.15, 1)),
  });
  const knob = pit.levers[pit.levers.length - 1];
  knob.drive = (m: THREE.Matrix4) => {
    m.copy(holder).multiply(turnedBy.makeRotationZ(((L.sym ?? 1) - 0.575) * 4.6).setPosition(at));
    knob.at.copy(at).applyMatrix4(holder);
  };
}

/** Lies over the view: the symbols cover a little of what is behind them, so they stay green in front of a bright sky. */
const GLASS = { ...OVER, blendSrc: THREE.OneFactor };

/** The glass and its polished edge. Kind 25, white for the face and black for the edge. */
function pane(x: number) {
  const G = new Shape(),
    edge = outline(),
    face = outline(0.0013),
    uv = ([u, v]: number[]) => [0.5 - u / (HALF * 2), (v - FOOT) / (HEAD - FOOT)] as const,
    mid = [0, (HEAD + FOOT) / 2];
  G.push(x, 0, Z);
  G.look('#ffffff', 25);
  edge.forEach((p, i) => {
    for (const q of [mid, p, edge[(i + 1) % edge.length]]) G.v(q[0], q[1], 0, 0, 0, -1, ...uv(q));
  });
  G.look('#000000', 25);
  edge.forEach((p, i) => {
    const j = (i + 1) % edge.length,
      q = edge[j];
    if (p[1] > HEAD - 0.004 && q[1] > HEAD - 0.004) return; // inside the holder
    G.quad([p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], 0.006], [p[0], p[1], 0.006]);
    G.quad([p[0], p[1], -0.0002], [q[0], q[1], -0.0002], [face[j][0], face[j][1], -0.0002], [face[i][0], face[i][1], -0.0002]);
  });
  return G.pop();
}

/** One side, s: 1 captain, -1 first officer. The projector goes into the flight deck itself; the arms and the holder, which move, are handed back. */
function mount(pit: Cockpit, x: number, s: number) {
  const A = new Shape(),
    R = new Shape(),
    SHELL = '#2b2e31',
    DARK = '#17191b',
    PART = '#3a3f43';
  let B = pit.body;
  for (const q of [B, A, R]) q.push(x, 0, 0);
  // Projector: a shell let into the ceiling, a chin below it, cooling slots and the lens that looks at the glass
  round(B.look(SHELL, 0), 0.216, 0.17, 0.31, 0, 0.392, 0.165, 0.022, 4, 1.08);
  round(B.look(PART, 0), 0.172, 0.012, 0.2, 0, 0.383, 0.125, 0.005, 2);
  B.look(DARK, 0);
  for (let i = 0; i < 9; i++) round(B, 0.098, 0.002, 0.0055, 0, 0.3822, 0.055 + i * 0.0125, 0.001, 1);
  for (const i of [1, -1]) {
    B.look(DARK, 0).box(0.0012, 0.11, 0.24, i * 0.1112, 0.41, 0.165);
    for (const z of [0.036, 0.214]) {
      B.push(i * 0.076, 0.383, z, 0, Math.PI / 2);
      screw(B, 0, 0, 0, 0.0032);
      B.pop();
    }
  }
  {
    const a = V(0, 0.402, 0.292),
      d = V(0, (HEAD + FOOT) / 2, Z)
        .sub(a)
        .normalize(),
      p = (k: number) => a.clone().addScaledVector(d, k).toArray();
    B.look(DARK, 0).tube(p(-0.03), p(0.022), 0.047, 0.043, 40);
    B.look(PART, 1).tube(p(0.022), p(0.0245), 0.043, 0.041, 40);
    B.look('#0a0c0d', 0).tube(p(0.0245), p(0.025), 0.037, 0.037, 40);
    B.look('#16302c', 1).tube(p(0.025), p(0.0275), 0.034, 0.024, 40);
  }
  // Two arms down to the hinge, tied together, with the cable of the glass along the inner one
  B = A;
  const run = [SHOULDER, [0.34, 0.405], [0.23, 0.452], HINGE];
  for (const i of [1, -1]) {
    bar(B.look(SHELL, 0), i * 0.043, run, 0.0105, 0.021);
    B.look(PART, 1).tube([i * 0.0365, HEAD + 0.044, Z + 0.004], [i * 0.0515, HEAD + 0.044, Z + 0.004], 0.0125, 0.0125, 28);
    B.look('#8d9498', 1).tube([i * 0.0515, HEAD + 0.044, Z + 0.004], [i * 0.053, HEAD + 0.044, Z + 0.004], 0.006, 0.005, 20);
    round(pit.body.look(DARK, 0), 0.026, 0.02, 0.05, i * 0.043, 0.416, 0.338, 0.006, 2);
  }
  round(B.look(SHELL, 0), 0.08, 0.011, 0.01, 0, 0.27, 0.437, 0.003, 2);
  bar(
    B.look(DARK, 0),
    s * -0.0345,
    run.map(([y, z]) => [y, z - 0.002]),
    0.0042,
    0.0042,
  );
  // Hinge and the holder that grips the head of the glass
  B.look(PART, 1).tube([-0.0365, HEAD + 0.044, Z + 0.004], [0.0365, HEAD + 0.044, Z + 0.004], 0.0072, 0.0072, 24);
  B = R;
  round(B.look(SHELL, 0), 0.104, 0.034, 0.021, 0, HEAD + 0.006, Z + 0.002, 0.006, 3, 0.94);
  round(B, HALF * 2 + 0.007, 0.0125, 0.0165, 0, HEAD - 0.0035, Z + 0.003, 0.0045, 3);
  for (const i of [1, -1]) round(B, 0.0062, 0.032, 0.0135, i * (HALF + 0.0008), HEAD - 0.031, Z + 0.003, 0.0025, 2);
  // Release latch in the middle, the sensor that sets the brightness, screws
  round(B.look(DARK, 0), 0.03, 0.013, 0.004, 0, HEAD + 0.0165, Z - 0.0092, 0.002, 2);
  round(B.look('#596066', 1), 0.024, 0.006, 0.004, 0, HEAD + 0.02, Z - 0.0112, 0.0018, 2);
  B.look(DARK, 0).tube([s * -0.031, HEAD + 0.024, Z - 0.008], [s * -0.031, HEAD + 0.024, Z - 0.0112], 0.0055, 0.005, 22);
  B.look('#3d4a55', 1).tube([s * -0.031, HEAD + 0.024, Z - 0.0112], [s * -0.031, HEAD + 0.024, Z - 0.0122], 0.0036, 0.0024, 20);
  for (const i of [-0.112, -0.07, 0.07, 0.112]) {
    B.push(i, HEAD + 0.0028, Z - 0.0052, Math.PI);
    screw(B, 0, 0, 0, 0.0021);
    B.pop();
  }
  for (const q of [pit.body, A, R]) q.pop();
  return [A, R];
}

// ---------------------------------------------------------------- the picture

const INK = '#ffffff', // the glass gives the colour
  CX = W / 2,
  CY = ((HEAD + 0.02) / (HEAD - FOOT)) * H, // level with the eye: straight ahead of the aircraft
  SLOPE = ((Z - 0.07) / (HALF * 2)) * W,
  LEFT = 176,
  RIGHT = W - LEFT,
  LOW = 566; // the ladder ends here, above the compass

/** Draws the symbols. Everything that stands for a direction outside is put where the pilot sees it: horizon, ladder, flight path and runway. */
function symbols(lights: { sym?: number }) {
  let last = { t: 0, v: 0, a: 0 };
  return (g: CanvasRenderingContext2D, sim: Sim, w: number) => {
    const { f, ap, sys } = sim,
      T = f.type,
      kt = f.ias / KT,
      alt = altText(sim),
      heading = f.heading / DEG,
      sp = Math.sin(f.pitch),
      cp = Math.cos(f.pitch),
      sb = Math.sin(f.bank),
      cb = Math.cos(f.bank),
      landing = f.gear > 0.5 && !f.onGround && !!ap.beam?.valid;
    /** Where a direction shows on the glass. az from the nose, el from level, radians. Null: behind the aircraft. */
    const see = (az: number, el: number) => {
      const X = Math.sin(az) * Math.cos(el),
        z = Math.cos(az) * Math.cos(el),
        y = Math.sin(el) * cp - z * sp,
        d = z * cp + Math.sin(el) * sp;
      if (d < 0.05) return null;
      const a = (X / d) * SLOPE,
        b = (-y / d) * SLOPE;
      return [CX + a * cb + b * sb, CY - a * sb + b * cb];
    };
    const t = (s: string | number, x: number, y: number, n = 25, a: CanvasTextAlign = 'center') => {
        g.font = font(n, 700);
        g.textAlign = a;
        g.fillText(String(s), x, y);
      },
      join = (...p: (number[] | null)[]) => {
        if (p.every(Boolean)) line(g, ...p.flat());
      },
      ringAt = (x: number, y: number, r: number) => {
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.stroke();
      },
      shape = (...p: number[]) => {
        g.beginPath();
        g.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
        g.closePath();
      };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    g.save();
    g.scale(w / W, w / W);
    g.strokeStyle = g.fillStyle = INK;
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 3;

    // ---- outside: horizon, ladder, runway
    const moving = f.gs > 15,
      drift = moving ? angle(f.track - f.heading) : 0,
      side = clamp(drift, -7 * DEG, 7 * DEG);
    g.save();
    g.beginPath();
    g.rect(LEFT, 118, RIGHT - LEFT, LOW - 118);
    g.clip();
    const near = Math.round(f.pitch / DEG / 5) * 5;
    for (let p = Math.max(-85, near - 15); p <= Math.min(85, near + 15); p += 5) {
      const el = p * DEG;
      if (!p) {
        join(see(side - 26 * DEG, 0), see(side - 2.6 * DEG, 0));
        join(see(side + 2.6 * DEG, 0), see(side + 26 * DEG, 0));
        for (let q = Math.ceil((heading - 14) / 5) * 5; q <= heading + 14; q += 5) {
          const az = (q - heading) * DEG;
          if (Math.abs(az - side) < 2.4 * DEG) continue;
          join(see(az, 0), see(az, 0.42 * DEG));
          const m = see(az, 1.15 * DEG);
          if (m && !(q % 10) && Math.abs(m[0] - CX) < 262) turned(g, m, f.bank, () => t(pad(wrap(q) / 10, 2), 0, 0, 21));
        }
        continue;
      }
      for (const k of [1, -1]) {
        const a = see(side + k * 2.6 * DEG, el),
          b = see(side + k * 5.6 * DEG, el);
        if (!a || !b) continue;
        if (p < 0) g.setLineDash([13, 9]);
        join(a, b);
        g.setLineDash([]);
        join(a, see(side + k * 2.6 * DEG, el - Math.sign(p) * 0.45 * DEG)); // the tips point to the horizon
        const m = see(side + k * 6.7 * DEG, el);
        if (m) turned(g, m, f.bank, () => t(Math.abs(p), 0, 0, 25));
      }
    }
    if (landing || (sim.ap.ils && f.gear > 0.5 && !f.onGround)) {
      // the slope to fly, three degrees below the horizon
      g.setLineDash([9, 8]);
      for (const k of [1, -1]) join(see(side + k * 2.6 * DEG, -3 * DEG), see(side + k * 4.6 * DEG, -3 * DEG));
      g.setLineDash([]);
      const m = see(side + 5.6 * DEG, -3 * DEG);
      if (m) turned(g, m, f.bank, () => t('3.00', 8, 0, 18));
    }
    const r = ap.ils;
    if (landing && r && ap.beam.along < 0 && ap.beam.dist < 16000 && f.agl > 12) {
      const e = T.eye,
        sh = Math.sin(f.heading),
        ch = Math.cos(f.heading),
        fore = e[2] * cp - e[1] * sp,
        eye = [f.p[0] + sh * fore - ch * e[0], f.p[1] + e[1] * cp + e[2] * sp, f.p[2] - ch * fore - sh * e[0]],
        corner = (along: number, across: number) => {
          const dx = r.x + Math.sin(r.h) * along + Math.cos(r.h) * across - eye[0],
            dz = r.z - Math.cos(r.h) * along + Math.sin(r.h) * across - eye[2],
            d = Math.hypot(dx, dz);
          return see(angle(Math.atan2(dx, -dz) - f.heading), Math.atan2(r.elevation - eye[1] - (d * d) / 1.2742e7, d));
        },
        c = [corner(r.off, -r.w / 2), corner(r.off, r.w / 2), corner(r.len, r.w / 2), corner(r.len, -r.w / 2)];
      g.lineWidth = 2.4;
      if (c.every(Boolean)) {
        shape(...c.flat());
        g.stroke();
      }
      g.lineWidth = 3;
    }
    g.restore();

    // ---- straight ahead: the nose of the aircraft
    line(g, CX - 46, CY, CX - 20, CY, CX - 10, CY + 11, CX, CY, CX + 10, CY + 11, CX + 20, CY, CX + 46, CY);

    // ---- flight path, with speed error on its left wing, acceleration beside it and the guidance cue inside
    const dt = sim.time - last.t;
    if (dt > 0.02) last = { t: sim.time, v: f.ias, a: dt > 1 ? 0 : last.a + ((f.ias - last.v) / dt - last.a) * Math.min(1, dt * 1.6) };
    const aim = ap.managed ? ap.speedPlan() : ap.sel.spd;
    if (moving) {
      const q = see(drift, f.path) ?? [CX, CY],
        x = clamp(q[0], LEFT + 60, RIGHT - 60),
        y = clamp(q[1], 160, LOW - 40),
        held = x !== q[0] || y !== q[1];
      if (held) g.setLineDash([7, 5]);
      ringAt(x, y, 13);
      g.setLineDash([]);
      line(g, x - 46, y, x - 13, y);
      line(g, x + 13, y, x + 46, y);
      line(g, x, y - 13, x, y - 27);
      if (!f.onGround) {
        const e = clamp((f.ias - aim) / KT, -15, 15) * 3.2;
        if (Math.abs(e) > 2) g.fillRect(x - 43, Math.min(y, y - e), 6, Math.abs(e));
      }
      const c = y - clamp(last.a / 9.81, -0.12, 0.12) * SLOPE;
      line(g, x - 70, c - 9, x - 58, c, x - 70, c + 9);
      if (ap.fd && !f.onGround) ringAt(x + clamp(ap.cue.bank / DEG, -30, 30) * 2.2, y - clamp(ap.cue.pitch / DEG, -5, 5) * 27.9, 6);
      if (f.agl < 762 && !f.onGround) {
        const ft = Math.max(0, f.agl / FT);
        t(Math.round(ft > 100 ? ft / 10 : ft / 2) * (ft > 100 ? 10 : 2), x, y + 38, 29);
      }
      if (ap.vert === 'FLARE') t('FLARE', x, y - 46, 23);
    }

    // ---- bank scale
    g.save();
    g.translate(CX, CY);
    for (const a of [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60]) {
      const q = a * DEG,
        l = a % 30 ? 10 : 18;
      line(g, Math.sin(q) * 236, -Math.cos(q) * 236, Math.sin(q) * (236 + l), -Math.cos(q) * (236 + l));
    }
    shape(0, -236, -9, -251, 9, -251);
    g.stroke();
    g.rotate(-clamp(f.bank, -65 * DEG, 65 * DEG));
    shape(0, -233, -10, -216, 10, -216);
    Math.abs(f.bank) > 35 * DEG ? g.fill() : g.stroke();
    const slip = clamp(f.beta / DEG, -5, 5) * 5;
    g.strokeRect(slip - 11, -212, 22, 5);
    g.restore();

    // ---- modes
    const m = mode(sim);
    [m.thr, m.lat ?? '', m.vert ?? ''].forEach((s, i) => s && t(s, CX + (i - 1) * 164, 47, 28));
    for (const i of [-82, 82]) line(g, CX + i, 33, CX + i, 60);
    if (m.arm2) t(m.arm2, CX, 77, 21);
    if (m.arm1) t(m.arm1, CX + 164, 77, 21);
    if (m.ap) t('A/P', CX - 164, 77, 21);

    // ---- speed and height
    const TOP = 176,
      END = 512;
    const tape = (
      x: number,
      out: number,
      v: number,
      step: number,
      big: number,
      k: number,
      name: (q: number) => string,
      more: (y) => void,
    ) => {
      const y = (q: number) => CY - (q - v) * k;
      g.save();
      g.beginPath();
      g.rect(out < 0 ? 0 : x - 40, TOP, out < 0 ? x + 60 : W, END - TOP);
      g.clip();
      line(g, x, TOP, x, END);
      for (let q = Math.floor((v - 180 / k) / step) * step; q <= v + 180 / k; q += step) {
        if (q < 0 && out < 0) continue;
        const h = !(Math.round(q) % big);
        line(g, x, y(q), x + out * (h ? 15 : 8), y(q));
        if (h && Math.abs(y(q) - CY) > 34) t(name(q), x + out * 21, y(q), 25, out < 0 ? 'right' : 'left');
      }
      more(y);
      g.restore();
    };
    const bug = (x: number, y: number, out: number) => {
      const c = clamp(y, TOP + 12, END - 12);
      shape(x, c, x - out * 10, c - 11, x - out * 19, c - 11, x - out * 19, c + 11, x - out * 10, c + 11);
      g.stroke();
    };
    tape(
      120,
      -1,
      kt,
      10,
      20,
      2.9,
      (q) => String(q),
      (y) => {
        const s = f.speeds(),
          marks: [string, number][] =
            f.onGround || (f.agl < 300 && !ap.appr)
              ? [
                  ['V1', s.v1],
                  ['VR', s.vr],
                  ['V2', s.v2],
                ]
              : ap.appr || f.flap > 2
                ? [['REF', s.ref]]
                : [['UP', s.clean]];
        for (const [n, v] of marks) {
          line(g, 120, y(v / KT), 142, y(v / KT));
          t(n, 147, y(v / KT), 20, 'left');
        }
        // too slow and too fast: a ladder of blocks
        const max = Math.min(T.vmo, T.flapSpeed[Math.round(f.flap)] ?? 999);
        for (let i = 0; i < 24; i++) {
          if (!f.onGround) g.fillRect(121, y((f.stallSpeed() / KT) * 1.06) + i * 15, 7, 9);
          g.fillRect(121, y(max) - 9 - i * 15, 7, 9);
        }
        bug(121, y(aim / KT), -1);
      },
    );
    tape(
      W - 120,
      1,
      alt,
      100,
      500,
      0.26,
      (q) => String(q),
      (y) => {
        if (f.agl < 500)
          for (let i = 0; i < 9; i++) line(g, W - 120 + i * 13, y(alt - f.agl / FT) + 11, W - 109 + i * 13, y(alt - f.agl / FT));
        bug(W - 121, y(ap.sel.alt / FT), 1);
      },
    );
    const box = (x: number, out: number, wide: number, s: number) => {
      const a = x + out * 9,
        b = x + out * wide;
      g.clearRect(Math.min(a, b) - 2, CY - 28, Math.abs(b - a) + 4, 56);
      shape(x, CY, a, CY - 9, a, CY - 26, b, CY - 26, b, CY + 26, a, CY + 26, a, CY + 9);
      g.stroke();
      t(s, out < 0 ? a - 7 : b - 7, CY + 2, wide > 100 ? 37 : 42, 'right');
    };
    box(120, -1, 96, f.onGround && kt < 20 ? 0 : Math.round(kt));
    box(W - 120, 1, 112, Math.round(alt / 10) * 10);
    t(Math.round(aim / KT), 76, TOP - 24, 29);
    t(Math.round(ap.sel.alt / FT / 100) * 100, W - 72, TOP - 24, 29);
    const vs = Math.round(((f.v[1] / FT) * 60) / 50) * 50;
    t(`${vs > 0 ? '+' : ''}${vs}`, W - 24, END + 28, 31, 'right');
    t(sys.std ? 'STD' : `${(sys.baro / 33.864).toFixed(2)}`, W - 24, END + 62, 24, 'right');
    t(`GS ${Math.round(f.gs / KT)}`, 26, END + 28, 28, 'left');
    if (f.mach > 0.4) t(`M ${f.mach.toFixed(3).slice(1)}`, 26, END + 62, 24, 'left');

    // ---- wind: the arrow shows where it blows, seen from the nose
    const n = f.windNow,
      v = n ? Math.hypot(n[0], n[2]) / KT : 0;
    if (v >= 1.5) {
      const from = windFrom(n);
      g.save();
      g.translate(66, 646);
      g.rotate((from - heading + 180) * DEG);
      line(g, 0, 19, 0, -19);
      line(g, -8, -9, 0, -19, 8, -9);
      g.restore();
      t(`${pad(from)}°/${Math.round(v)}`, 96, 648, 24, 'left');
    }

    // ---- compass, with the course and how far off it the aircraft is
    const R = 178,
      cy = 838;
    g.save();
    g.beginPath();
    g.rect(CX - 170, 580, 340, H - 580);
    g.clip();
    g.beginPath();
    g.arc(CX, cy, R, -Math.PI, 0);
    g.stroke();
    for (let q = Math.ceil((heading - 65) / 5) * 5; q <= heading + 65; q += 5) {
      const a = (q - heading) * DEG,
        l = q % 10 ? 7 : 14;
      line(g, CX + Math.sin(a) * R, cy - Math.cos(a) * R, CX + Math.sin(a) * (R - l), cy - Math.cos(a) * (R - l));
      if (!(q % 30)) turned(g, [CX + Math.sin(a) * (R - 28), cy - Math.cos(a) * (R - 28)], -a, () => t(pad(wrap(q) / 10, 2), 0, 0, 20));
    }
    const pin = (a: number, draw: () => void) => {
      if (Math.abs(a) < 65 * DEG) turned(g, [CX + Math.sin(a) * R, cy - Math.cos(a) * R], -a, draw);
    };
    pin(angle(ap.sel.hdg - f.heading), () => (shape(-13, -2, -13, -12, -6, -12, 0, -4, 6, -12, 13, -12, 13, -2), g.stroke()));
    if (moving) pin(drift, () => (shape(0, 2, -7, 14, 7, 14), g.stroke()));
    g.restore();
    g.clearRect(CX - 37, 600, 74, 38);
    g.strokeRect(CX - 37, 600, 74, 38);
    t(pad(wrap(Math.round(heading)) % 360), CX, 620, 29);

    // ---- landing aid: deviation from the centre line and the slope, name and distance
    const b = ap.beam;
    if (b?.valid && ap.ils) {
      const dot4 = (at: (k: number) => [number, number]) => [-2, -1, 1, 2].forEach((k) => ringAt(...at(k), 4)),
        lx = CX - clamp(b.loc / 0.8, -2.4, 2.4) * 34,
        gy = CY + clamp(b.gs / 0.4, -2.4, 2.4) * 52,
        gx = RIGHT + 4;
      dot4((k) => [CX + k * 34, 712]);
      line(g, CX, 702, CX, 722);
      shape(lx - 11, 712, lx, 704, lx + 11, 712, lx, 720);
      Math.abs(b.loc) < 2 ? g.fill() : g.stroke();
      if (b.along < 0) {
        dot4((k) => [gx, CY + k * 52]);
        line(g, gx - 9, CY, gx + 9, CY);
        shape(gx - 8, gy, gx, gy - 11, gx + 8, gy, gx, gy + 11);
        Math.abs(b.gs) < 1 ? g.fill() : g.stroke();
      }
      t(`ILS ${ap.ils.name}`, W - 34, 630, 24, 'right');
      t(`DME ${(b.dist / NM).toFixed(1)}`, W - 34, 661, 24, 'right');
    }

    // ---- warnings
    if (sim.warn === 'PULL UP' || (!f.onGround && f.ias < f.stallSpeed() * 1.05)) {
      g.lineWidth = 5;
      const s = sim.warn === 'PULL UP' ? 'PULL UP' : 'STALL';
      g.font = font(44, 700);
      const a = g.measureText(s).width / 2 + 18;
      g.clearRect(CX - a, 204, a * 2, 62);
      g.strokeRect(CX - a, 204, a * 2, 62);
      t(s, CX, 237, 44);
    }
    g.restore();
    const dim = lights.sym ?? 1;
    if (dim < 1) {
      g.save();
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = `rgba(0,0,0,${dim})`;
      g.fillRect(0, 0, g.canvas.width, g.canvas.height);
      g.restore();
    }
  };
}

/** Draws about a point, leaning with the horizon. */
function turned(g: CanvasRenderingContext2D, at: number[], bank: number, draw: () => void) {
  g.save();
  g.translate(at[0], at[1]);
  g.rotate(-bank);
  draw();
  g.restore();
}
