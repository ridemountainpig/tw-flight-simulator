// Flight data under the outside views: attitude in the middle with the compass around it, speed at its left, height at its right.
import { wrap, clamp, DEG, KT, FT, NM, windFrom } from '../core/core';
import type { Sim } from '../main';
import { SANS, tr } from '../core/lang';
type G = CanvasRenderingContext2D;
const FONT = `"Roboto Condensed","Arial Narrow",${SANS},Arial,sans-serif`,
  WHITE = '#fff',
  SOFT = 'rgba(255,255,255,.76)',
  FAINT = 'rgba(255,255,255,.26)',
  YELLOW = '#ffcf1a',
  RED = '#ff5a48',
  PI = Math.PI;

/** What both layouts read from the aircraft. */
function read(s: Sim) {
  const f = s.f,
    T = f.type,
    c = f.controls,
    kt = f.ias / KT,
    stall = f.onGround ? 0 : f.stallSpeed() / KT,
    lim = Math.min(T.vmo, T.flapSpeed[Math.round(f.flap)] ?? 999),
    ab = f.engines[0].ab ?? 0,
    next = s.plan?.active && s.plan.next;
  return {
    f,
    T,
    c,
    kt: f.onGround && kt < 20 ? 0 : Math.round(kt),
    stall,
    lim,
    slow: !T.heli && f.agl > 15 && kt < stall * 1.1,
    fast: kt > lim,
    alt: Math.round(f.altitude / FT / 10) * 10,
    vs: Math.round(((f.v[1] / FT) * 60) / 50) * 50,
    agl: Math.max(0, Math.round(f.agl / FT)),
    hdg: Math.round(wrap(f.heading / DEG)) % 360,
    ab,
    power: T.heli ? c.throttle : c.reverse ? f.rev : c.throttle,
    next: next ? tr`${next.name}　${(Math.hypot(next.x - f.p[0], next.z - f.p[2]) / NM).toFixed(1)} 海里` : '',
  };
}
/** Height over the ground, beside the height over the sea, on the ground and low in the air. */
const above = (q: ReturnType<typeof read>) =>
  q.f.onGround ? tr('　離地 0') : q.agl < 2500 ? tr`　離地 ${q.agl.toLocaleString('en')}` : '';
const text = (g: G, t: string, x: number, y: number, z: number, c = WHITE, a: CanvasTextAlign = 'center', w = 700) => {
  g.font = `${w} ${z}px ${FONT}`;
  g.textAlign = a;
  g.fillStyle = c;
  g.fillText(t, x, y);
  return g.measureText(t).width;
};
const arc = (g: G, r: number, a: number, b: number, c: string, w: number) => {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.beginPath();
  g.arc(0, 0, r, Math.min(a, b), Math.max(a, b));
  g.stroke();
};

/** Artificial horizon in a circle around the origin. */
function ball(g: G, s: Sim, r: number, fine: boolean) {
  const f = s.f,
    p = clamp(f.pitch / DEG, -85, 85),
    u = r / 26;
  g.save();
  g.beginPath();
  g.arc(0, 0, r, 0, 7);
  g.clip();
  g.save();
  g.rotate(-f.bank);
  g.translate(0, p * u);
  const sky = g.createLinearGradient(0, -r * 1.6, 0, 0);
  sky.addColorStop(0, '#1b5f9e');
  sky.addColorStop(1, '#5da7dc');
  const land = g.createLinearGradient(0, 0, 0, r * 1.6);
  land.addColorStop(0, '#8a6238');
  land.addColorStop(1, '#4a321c');
  g.fillStyle = '#1b5f9e';
  g.fillRect(-r * 2, -r * 9, r * 4, r * 9);
  g.fillStyle = sky;
  g.fillRect(-r * 2, -r * 1.6, r * 4, r * 1.6);
  g.fillStyle = '#4a321c';
  g.fillRect(-r * 2, 0, r * 4, r * 9);
  g.fillStyle = land;
  g.fillRect(-r * 2, 0, r * 4, r * 1.6);
  g.fillStyle = WHITE;
  g.fillRect(-r * 2, -0.8, r * 4, 1.6);
  g.globalAlpha = 0.9;
  for (let a = -80; a <= 80; a += fine ? 5 : 10) {
    if (!a || Math.abs(a - p) > 24) continue;
    const w = a % 10 ? r * 0.13 : r * 0.25;
    g.fillRect(-w, -a * u - 0.6, w * 2, 1.2);
    if (fine && a % 10 === 0) {
      text(g, String(Math.abs(a)), w + 10, -a * u + 0.5, 11);
      text(g, String(Math.abs(a)), -w - 10, -a * u + 0.5, 11);
    }
  }
  g.restore();
  if (fine) {
    g.fillStyle = WHITE;
    for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      g.save();
      g.rotate(a * DEG);
      g.fillRect(-0.7, -r, 1.4, a % 30 ? 5 : 8);
      g.restore();
    }
    g.save();
    g.rotate(-f.bank);
    g.fillStyle = YELLOW;
    g.beginPath();
    g.moveTo(0, -r + 9);
    g.lineTo(-5, -r + 17);
    g.lineTo(5, -r + 17);
    g.fill();
    g.restore();
  }
  const shade = g.createRadialGradient(0, 0, r * 0.7, 0, 0, r);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,.34)');
  g.fillStyle = shade;
  g.fillRect(-r, -r, r * 2, r * 2);
  g.restore();
  for (const [c, w] of [
    ['rgba(0,0,0,.55)', fine ? 5 : 4],
    [YELLOW, fine ? 2.6 : 2.2],
  ] as [string, number][]) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    for (const q of [1, -1]) {
      g.moveTo(q * r * 0.52, 0);
      g.lineTo(q * r * 0.24, 0);
      g.lineTo(q * r * 0.12, r * 0.1);
    }
    g.moveTo(0, 0);
    g.lineTo(0, 0.01);
    g.stroke();
  }
}

/** Computer: a strip along the bottom edge. */
export function strip(g: G, w: number, h: number, s: Sim) {
  const q = read(s),
    { f, T, c } = q,
    m = w / 2,
    y = 104,
    wide = w > 710;
  g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,.6)';
  g.shadowBlur = 4;
  g.save();
  g.translate(m, y);
  g.save();
  g.shadowBlur = 0;
  // compass ring
  const R = 56,
    C = 76;
  g.fillStyle = 'rgba(8,14,18,.58)';
  g.beginPath();
  g.arc(0, 0, C, 0, 7);
  g.fill();
  ball(g, s, R, true);
  for (let a = 0; a < 360; a += 10) {
    g.save();
    g.rotate(a * DEG - f.heading);
    const n = a % 90 === 0,
      t = a % 30 === 0;
    if (n) text(g, 'NESW'[a / 90], 0, -C + 10, 13, a ? WHITE : YELLOW);
    else {
      g.fillStyle = t ? SOFT : FAINT;
      g.fillRect(-0.7, -C + (t ? 4 : 5), 1.4, t ? 8 : 5);
    }
    g.restore();
  }
  // speed at the left, climb at the right
  const top = Math.max(T.vmo * 1.04, 60),
    at = C + 8,
    line = (a: number, r0: number, r1: number, col: string, lw: number) => {
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      g.stroke();
    };
  const S = (v: number) => PI + 0.95 * (1 - 2 * clamp(v / top, 0, 1));
  arc(g, at, S(0), S(top), 'rgba(8,14,18,.58)', 8);
  arc(g, at, S(0), S(top), FAINT, 4);
  if (!f.onGround && !T.heli) arc(g, at, S(0), S(q.stall), RED, 4);
  if (q.lim < top) arc(g, at, S(q.lim), S(top), RED, 4);
  arc(g, at, S(f.onGround || T.heli ? 0 : Math.min(q.kt, q.stall)), S(q.kt), q.slow || q.fast ? RED : WHITE, 4);
  line(S(q.kt), at - 5, at + 6, q.slow || q.fast ? RED : WHITE, 3);
  const most = T.climb ? Math.max(3000, T.climb) : 6000,
    V = (v: number) => -0.95 * Math.sign(v) * Math.sqrt(Math.min(1, Math.abs(v) / most));
  arc(g, at, -0.95, 0.95, 'rgba(8,14,18,.58)', 8);
  arc(g, at, -0.95, 0.95, FAINT, 4);
  line(0, at - 4, at + 4, SOFT, 1.6);
  if (q.vs) arc(g, at, 0, V(q.vs), WHITE, 4);
  line(V(q.vs), at - 5, at + 6, WHITE, 3);
  // heading box above the ring, clear of its letters
  g.fillStyle = '#0c1317';
  g.beginPath();
  g.roundRect(-21, -C - 26, 42, 22, 4);
  g.moveTo(-5, -C - 5);
  g.lineTo(5, -C - 5);
  g.lineTo(0, -C + 1);
  g.fill();
  text(g, String(q.hdg).padStart(3, '0'), 0, -C - 14.5, 17, YELLOW);
  g.restore();
  g.restore();
  const L = m - 100,
    Q = m + 100,
    unit = (t: string, x: number, a: CanvasTextAlign) => text(g, t, x, y - 32, 13, SOFT, a, 500);
  unit(tr('空速　節'), L, 'right');
  text(g, String(q.kt), L, y - 3, 46, q.slow || q.fast ? RED : WHITE, 'right');
  text(
    g,
    q.slow
      ? tr('速度太低')
      : q.fast
        ? tr('超過速限')
        : tr`地速 ${Math.round(f.gs / KT)}${f.mach > 0.4 ? tr`　M ${f.mach.toFixed(2)}` : ''}`,
    L,
    y + 30,
    14,
    q.slow || q.fast ? RED : SOFT,
    'right',
    500,
  );
  unit(tr('海拔高度　呎'), Q, 'left');
  text(g, q.alt.toLocaleString('en'), Q, y - 3, 46, WHITE, 'left');
  text(
    g,
    `${f.onGround ? tr('在地面') : q.vs ? `${q.vs > 0 ? tr('爬升') : tr('下降')} ${Math.abs(q.vs).toLocaleString('en')}` : tr('平飛')}${above(q)}`,
    Q,
    y + 30,
    14,
    SOFT,
    'left',
    500,
  );
  if (T.mil && !f.onGround) text(g, `${f.nz.toFixed(1)} G`, L, y + 49, 14, Math.abs(f.nz) > 6 ? YELLOW : SOFT, 'right', 500);
  if (q.next || s.ap.on)
    text(g, s.ap.on ? tr`自動駕駛　${s.ap.lat} ${s.ap.vert}` : q.next, Q, y + 49, 14, s.ap.on ? YELLOW : SOFT, 'left', 500);
  if (!wide) return;
  // outer columns: power and fuel, then what is extended
  const bar = (x: number, Y: number, name: string, v: string, k: number, col: string, mark?: number) => {
    const B = 118;
    text(g, name, x, Y - 11, 13, SOFT, 'left', 500);
    text(g, v, x + B, Y - 11, 15, col, 'right');
    g.save();
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(8,14,18,.58)';
    g.beginPath();
    g.roundRect(x - 1, Y, B + 2, 7, 3.5);
    g.fill();
    g.fillStyle = FAINT;
    g.beginPath();
    g.roundRect(x, Y + 1, B, 5, 2.5);
    g.fill();
    g.fillStyle = col;
    g.beginPath();
    g.roundRect(x, Y + 1, Math.max(5, B * clamp(k, 0, 1)), 5, 2.5);
    g.fill();
    if (mark) {
      g.fillStyle = WHITE;
      g.fillRect(x + B * mark - 0.8, Y - 1, 1.6, 9);
    }
    g.restore();
  };
  const x0 = Math.max(8, m - 360),
    low_ = f.fuel < T.fuelMax * 0.06,
    tq = T.heli ? f.torque : 0;
  bar(
    x0,
    y - 22,
    T.heli ? tr('集體桿') : c.reverse ? tr('反推力') : q.ab > 0.05 ? tr('後燃器') : tr('推力'),
    `${Math.round(q.power * 100)}%`,
    q.power,
    q.ab > 0.05 || c.reverse ? YELLOW : WHITE,
    T.burner ? 0.8 : undefined,
  );
  if (T.heli) bar(x0, y + 14, tr('扭力'), `${Math.round(tq * 100)}%`, tq, tq > 1 ? RED : WHITE);
  else
    bar(
      x0,
      y + 14,
      tr('燃油'),
      T.small ? `${Math.round(f.fuel).toLocaleString('en')} kg` : `${(f.fuel / 1000).toFixed(1)} t`,
      f.fuel / T.fuelMax,
      low_ ? RED : WHITE,
    );
  const flow = f.engines.reduce((a: number, e) => a + (e.flow || 0), 0),
    left = flow > 0 ? f.fuel / flow / 60 : 0;
  if (left > 0 && left < 1800)
    text(
      g,
      tr`還能飛 ${left >= 60 ? tr`${(left / 60).toFixed(1)} 小時` : tr`${Math.round(left)} 分鐘`}`,
      x0,
      y + 34,
      13,
      left < 15 ? YELLOW : SOFT,
      'left',
      500,
    );
  const rows: [string, string, string][] = [];
  if (T.flapName.length > 1) rows.push([tr('襟翼'), T.flapName[c.flaps], Math.abs(f.flap - c.flaps) > 0.05 ? YELLOW : WHITE]);
  if (!T.fixedGear)
    rows.push([
      tr('起落架'),
      f.gear > 0.95 ? tr('放下') : f.gear < 0.05 ? tr('收起') : tr('移動中'),
      f.gear > 0.05 && f.gear < 0.95 ? YELLOW : WHITE,
    ]);
  if (f.spoil > 0.05 || c.armed) rows.push([tr('減速板'), f.spoil > 0.05 ? `${Math.round(f.spoil * 100)}%` : tr('預位'), YELLOW]);
  if (c.park || (f.onGround && c.brake > 0.05)) if (!T.skids) rows.push([tr('煞車'), c.park ? tr('停機煞車') : tr('煞車中'), YELLOW]);
  const n = f.windNow;
  if (n && rows.length < 4)
    rows.push([
      tr('風'),
      Math.hypot(n[0], n[2]) / KT < 0.8
        ? tr('無風')
        : tr`${String(Math.round(windFrom(n))).padStart(3, '0')}°　${Math.round(Math.hypot(n[0], n[2]) / KT)} 節`,
      WHITE,
    ]);
  const x1 = Math.min(w - 8, m + 360);
  rows.forEach(([a, b, col], i) => {
    const Y = y - 33 + i * 22;
    text(g, a, x1 - 118, Y, 13, SOFT, 'left', 500);
    text(g, b, x1, Y, 15, col, 'right');
  });
}

/** Phone and tablet: the same three readings in one line at the top. */
export function compact(g: G, w: number, h: number, s: Sim) {
  const q = read(s),
    { f, T } = q,
    m = w / 2,
    r = 30,
    y = 33,
    bad = q.slow || q.fast;
  g.textBaseline = 'middle';
  g.save();
  g.translate(m, y);
  g.fillStyle = 'rgba(8,14,18,.55)';
  g.beginPath();
  g.arc(0, 0, r + 2.5, 0, 7);
  g.fill();
  ball(g, s, r, false);
  g.restore();
  g.fillStyle = '#0c1317';
  g.beginPath();
  g.roundRect(m - 17, y + r - 9, 34, 18, 4);
  g.fill();
  text(g, String(q.hdg).padStart(3, '0'), m, y + r + 0.5, 14, YELLOW);
  g.shadowColor = 'rgba(0,0,0,.75)';
  g.shadowBlur = 4;
  const L = m - 44,
    R = m + 44;
  let u = text(g, String(q.kt), L, y - 10, 29, bad ? RED : WHITE, 'right');
  text(g, tr('節'), L - u - 4, y - 6, 12, SOFT, 'right', 500);
  text(
    g,
    q.slow ? tr('速度太低') : q.fast ? tr('超過速限') : tr`地速 ${Math.round(f.gs / KT)}`,
    L,
    y + 14,
    13,
    bad ? RED : SOFT,
    'right',
    500,
  );
  u = text(g, q.alt.toLocaleString('en'), R, y - 10, 29, WHITE, 'left');
  text(g, q.alt < 10000 ? tr('呎 海拔') : tr('呎'), R + u + 4, y - 6, 12, SOFT, 'left', 500);
  text(
    g,
    `${f.onGround ? tr('在地面') : `${q.vs > 0 ? '+' : q.vs < 0 ? '−' : ''}${Math.abs(q.vs).toLocaleString('en')}`}${above(q)}`,
    R,
    y + 14,
    13,
    SOFT,
    'left',
    500,
  );
  if (T.mil && !f.onGround) text(g, `${f.nz.toFixed(1)} G`, L, y + 31, 13, SOFT, 'right', 500);
  else if (T.heli) text(g, tr`扭力 ${Math.round(f.torque * 100)}%`, L, y + 31, 13, f.torque > 1 ? RED : SOFT, 'right', 500);
  if (s.ap.on) text(g, tr`自動駕駛 ${s.ap.lat}`, R, y + 31, 13, YELLOW, 'left', 500);
}
