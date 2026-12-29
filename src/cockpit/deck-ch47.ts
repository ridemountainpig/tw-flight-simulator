// CH-47SD flight deck: round dials with one square display for each pilot, striped fire handles above the engine dials, a canted
// console with the keypad unit, radios between the seats and the engine condition levers overhead. The cabin is open behind.
import { THREE, V, KT, DEG, FT, clamp, mix, Shape } from '../core/core';
import * as P from './apache-pages';
import { cdu, figures } from './hawk-pages';
import { round, pipe, glazing } from './cabin';
import { sheet } from '../aircraft/airframe';
import { on, over, gauge, chrono, WHITE as W, GREEN, AMBER, RED } from './deck';
import { needle, ticks, word, attitude, altimeter } from './deck-c172';
import { SMEAR } from '../aircraft/hawk';
import { bladeOf, smearOf } from '../aircraft/rotorkit';
import { BLADE, BODY, FRONT, PANES, TILT, even, frames, inPane, onPane } from '../aircraft/ch47';
import type { Cockpit } from './cockpit';
const BG = '#34383a',
  BLACK = '#25282a',
  HALF = Math.PI / 2,
  FLOOR = -1.22,
  SEAT = 0.53,
  YELLOW = '#e2a81c';
/** Round dial with up to two needles. from and to are the ends of the scale, step its figures, marks the green and red limits. */
const dial =
  (
    name: string,
    read: (m) => number | number[],
    { to = 100, step = 20, from = 0, div = 1, low = -2.45, high = 2.45, green = null, red = null, unit = '' }: any = {},
  ) =>
  (g: CanvasRenderingContext2D, m) => {
    const at = (v: number) => low + clamp((v - from) / (to - from), -0.02, 1.02) * (high - low),
      arc = (a: number, b: number, c: string) => {
        g.strokeStyle = c;
        g.lineWidth = 9;
        g.beginPath();
        g.arc(128, 128, 118, at(a) - HALF, at(b) - HALF);
        g.stroke();
      };
    if (green) arc(green[0], green[1], '#39c86a');
    if (red) arc(red, red + (to - from) * 0.012, '#ff4a3c');
    const n = Math.round((to - from) / step) * 2;
    ticks(
      g,
      n,
      (i) => low + (i / n) * (high - low),
      (i: number) => i % 2 === 0,
      114,
    );
    for (let v = from; v <= to + 1e-6; v += step)
      word(g, Math.round((v / div) * 10) / 10, 128 + Math.sin(at(v)) * 80, 128 - Math.cos(at(v)) * 80, 25);
    word(g, name, 128, 172, 19);
    if (unit) word(g, unit, 128, 194, 15);
    const v = read(m),
      q = Array.isArray(v) ? v : [v];
    q.forEach((k, i) => needle(g, at(k), 100 - i * 14, 8, i ? '#c9d2d4' : '#f4f5f1'));
    if (q.length > 1) word(g, '1  2', 128, 94, 14);
  };
/** Lays out the Chinook flight deck. */
export function ch47(pit: Cockpit) {
  const { body: B, sim, type } = pit,
    s = sim.sys,
    LT = s.lights,
    ap = sim.ap,
    F = () => sim.f,
    flip = (o, k: string | number) => () => {
      o[k] = !o[k];
    },
    [, EY, EZ] = type.eye,
    y0 = EY + FLOOR,
    E = () => F().engines;
  pit.bg = BG;

  // ---------- shell of the flight deck and the open cabin, in the aircraft's own coordinates
  let last = [0, 0];
  B.push(0, -EY, -EZ);
  for (const k of [1, -1]) {
    B.look('#6f7678', 24);
    for (const [z0, z1, m] of [
      [7.66, 6.2, 64],
      [6.2, 5.45, 6],
    ])
      sheet(
        B,
        m > 9 ? 124 : 40,
        m,
        (u, v) => {
          last = [mix(z0, z1, v), even(k > 0 ? 1 - u : u)];
          const p = BODY.point(last[0], last[1], -0.035);
          return [p[0] * k, p[1], p[2]];
        },
        undefined,
        (p) => inPane(p) || inPane(BODY.point(last[0], last[1])),
      );
    sheet(B.look('#7b8270', 23), 22, 40, (u, v) => {
      const p = BODY.point(mix(5.45, -4.6, v), mix(-HALF, HALF, k > 0 ? 1 - u : u), -0.1);
      return [p[0] * k, p[1], p[2]];
    });
    for (let i = 0; i < 9; i++) {
      const z = 4.8 - i * 1.1,
        q = (a: number) => {
          const p = BODY.point(z, a, -0.115);
          return [p[0] * k, p[1], z];
        };
      pipe(B.look('#474c45', 7), [-0.9, -0.4, 0.1, 0.5, 0.9, 1.3].map(q), 0.028, { sides: 7, steps: 2 });
    }
    for (const z of [3.13, 1.03, -1.11, -3.28])
      B.look('#9fb6c4', 11)
        .push(k * 1.125, -0.1, z, k * -HALF)
        .tube([0, 0, 0], [0, 0, 0.01], 0.2, 0.2, 24)
        .pop();
    for (let i = 0; i < 12; i++) {
      const z = 4.3 - i * 0.72;
      round(B.look('#8c2f26', 8), 0.42, 0.03, 0.62, k * 0.84, y0 + 0.42, z, 0.01, 1);
      round(B, 0.03, 0.55, 0.62, k * 1.07, y0 + 0.46, z, 0.01, 1);
      B.look('#9aa2a5', 1).tube([k * 0.64, y0, z], [k * 0.64, y0 + 0.43, z], 0.012, 0.012, 7);
    }
    // dividing frame behind the seats, with the way through in the middle
    round(B.look('#6b7270', 23), 0.95, 2.05, 0.05, k * 0.8, y0, 5.52, 0.01, 1);
    round(B.look('#2c302f', 0), 0.44, 0.62, 0.05, k * 0.7, y0 + 0.92, 5.56, 0.01, 1);
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 8; c++)
        B.look('#c9cdc8', 0).tube(
          [k * (0.53 + c * 0.05), y0 + 0.98 + r * 0.062, 5.585],
          [k * (0.53 + c * 0.05), y0 + 0.98 + r * 0.062, 5.597],
          0.008,
          0.007,
          6,
        );
  }
  B.look('#50565a', 4).box(2.45, 0.03, 13.0, 0, y0 - 0.03, 1.2);
  B.look('#3c423c', 7).box(2.4, 2.1, 0.03, 0, y0, -4.55);
  round(B.look('#454a49', 7), 0.8, 0.34, 0.05, 0, y0 + 1.6, 5.52, 0.01, 1);
  round(B.look('#a82a20', 0), 0.13, 0.36, 0.13, -0.95, y0 + 0.3, 5.68, 0.05, 3);
  B.look('#383d3f', 7);
  frames(B, -0.045, 0.055, 14);
  for (const k of [1, -1]) {
    const q = (u: number, v: number) => onPane(k, PANES[0], u, v, -0.07);
    pipe(B.look('#22262a', 4), [q(1.045, -0.04), q(1.045, 0.5), q(1.045, 1.04)], 0.026, { sides: 10, steps: 4 });
    pipe(B, [q(1.04, 1.06), q(0.5, 1.07), q(0, 1.07)], 0.02, { sides: 8, steps: 4 });
  }
  {
    const q = (v: number) => {
      const p = onPane(1, PANES[0], 0, v, -0.05);
      return [0, p[1], p[2]];
    };
    pipe(B.look('#22262a', 4), [q(-0.05), q(0.5), q(1.05)], 0.032, { sides: 10, steps: 4 });
  }
  for (const k of [1, -1]) {
    const q = (v: number) => {
      const p = BODY.point(6.2, BODY.angle(6.2, v), -0.07);
      return [k * p[0], p[1], 6.2];
    };
    pipe(B.look('#2b2f31', 4), [q(-1.1), q(-0.5), q(0), q(0.5), q(0.72)], 0.035, { sides: 9, steps: 4 });
  }
  B.pop();
  {
    const panes = [];
    for (const k of [1, -1])
      for (const w of PANES)
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 4; j++) {
            const q = (a: number, b: number) => {
              const p = onPane(k, w, a / 4, b / 4, -0.012);
              return [p[0], p[1] - EY, p[2] - EZ];
            };
            panes.push(k > 0 ? [q(i + 1, j), q(i, j), q(i, j + 1), q(i + 1, j + 1)] : [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)]);
          }
    glazing(pit, panes);
  }

  // ---------- main panel, arched top under a deep hood
  const T0 = 12,
    PW = 1900,
    PH = 440,
    Q = pit.panel(PW, PH, { x: 0, y: -0.612, z: 0.7, t: T0 }, { bg: BG, base: '#0c0d0e', ppm: 1.75, name: '儀表板' });
  Q.bare = true;
  const top = (x: number) => 8 + 118 * Math.abs((x - 950) / 950) ** 2.6,
    OUT: number[][] = [];
  for (let i = 0; i <= 28; i++) {
    const x = 6 + i * (1888 / 28);
    OUT.push([x, top(x)]);
  }
  OUT.push([1880, 360], [1800, 432], [100, 432], [20, 360]);
  Q.unit(OUT as any, { cams: [], z: 0.0012 });
  for (const x of [645, 1255]) Q.rule(x, 24, x, 430);
  {
    const hood = (u: number, v: number) => {
      const x = mix(1, 0, u) * PW,
        X = PW - x,
        p = on(Q, X, top(X) - 6, 0).toArray();
      return [p[0], p[1] + mix(0.014, 0.03, v), p[2] + mix(-0.055, 0.36, v)];
    };
    for (const [c, o, m] of [
      ['#3a3f41', 0, 8],
      ['#17191a', -0.012, 7],
    ] as any[]) {
      B.look(c, m);
      sheet(B, 48, 4, (u, v) => {
        const p = hood(u, v);
        return [p[0], p[1] + o, p[2]];
      });
    }
    pipe(
      B.look('#2a2e30', 8),
      Array.from({ length: 25 }, (_, i) => {
        const p = hood(i / 24, 0);
        return [p[0], p[1] - 0.006, p[2]];
      }),
      0.011,
      { sides: 10, steps: 2 },
    );
  }
  const kias = (m) => m.f.ias / KT,
    fig = (k: string) => (m) => figures(m.f)[k],
    big = 0.082,
    at = (x: number, y: number, d: number, draw, rate = 4) => gauge(pit, Q, x, y, T0, d, draw, { rate, ring: '#121516' });
  const speed = dial('AIRSPEED', kias, { to: 220, step: 40, unit: 'KNOTS', green: [40, 170], red: 170 }),
    torque = dial('TORQUE', fig('trq'), { to: 140, step: 20, unit: '%', green: [0, 100], red: 123 }),
    rpm = dial('ROTOR', (m) => m.f.nr * 100, { to: 120, step: 20, unit: '% RPM', green: [97, 103], red: 106 }),
    radar = dial('RAD ALT', (m) => Math.min(500, m.f.agl / FT), { to: 500, step: 100, unit: 'FEET' }),
    climb = (g: CanvasRenderingContext2D, m) => {
      const a = (v: number) => -HALF + clamp(v / 4000, -1, 1) * 2.7;
      ticks(
        g,
        16,
        (i) => a((i - 8) * 500),
        (i: number) => i % 2 === 0,
      );
      for (let v = -4; v <= 4; v += 1)
        if (Math.abs(v) < 4) word(g, Math.abs(v), 128 + Math.sin(a(v * 1000)) * 80, 128 - Math.cos(a(v * 1000)) * 80, 24);
      word(g, 'VERT SPEED', 144, 128 + 34, 15);
      needle(g, a((m.f.v[1] / FT) * 60), 104);
    },
    guide = (g: CanvasRenderingContext2D, m) => {
      for (const [a, b, c] of [
        [-2.2, 0.9, '#39c86a'],
        [0.9, 1.6, '#ffd83a'],
        [1.6, 2.2, '#ff4a3c'],
      ] as any[]) {
        g.strokeStyle = c;
        g.lineWidth = 16;
        g.beginPath();
        g.arc(128, 128, 100, a - HALF, b - HALF);
        g.stroke();
      }
      word(g, 'CRUISE', 128, 160, 19);
      word(g, 'GUIDE', 128, 182, 19);
      needle(g, -2.2 + clamp((m.f.ias / KT / 170) ** 2 * 0.7 + (m.f.buffet ?? 0) * 0.3 + Math.abs(m.f.nz - 1) * 0.6, 0, 1) * 4.4, 98);
    },
    turn = (g: CanvasRenderingContext2D, m) => {
      g.fillStyle = '#e9eae4';
      g.fillRect(58, 150, 140, 34);
      g.fillStyle = '#16191a';
      g.fillRect(102, 150, 4, 34);
      g.fillRect(150, 150, 4, 34);
      g.beginPath();
      g.arc(128 - clamp((m.f.ny ?? 0) * 260, -58, 58), 167, 15, 0, 7);
      g.fill();
      word(g, 'TURN', 128, 208, 18);
      for (const q of [-0.6, 0, 0.6]) {
        g.save();
        g.translate(128, 128);
        g.rotate(q);
        g.fillStyle = '#f4f5f1';
        g.fillRect(-7, -112, 14, 22);
        g.restore();
      }
      needle(g, clamp(-(m.f.w?.[1] ?? 0) * 11.5, -1.1, 1.1), 84);
    };
  for (const k of [0, 1]) {
    const X = k ? 1480 : 420,
      f = (d: number) => X + d;
    at(f(18), 118, 0.104, attitude, 2);
    at(f(-96), 118, big, k ? speed : speed);
    at(f(-190), 128, 0.07, radar);
    at(f(120), 118, big, altimeter);
    {
      const c = on(Q, f(205), 134, 0.003);
      pit.screen(c.x, c.y, c.z, T0, 0.06, 0.066, 190, chrono, { rate: 15, bezel: '#0f1213' });
    }
    at(f(-172), 235, big, torque);
    at(f(-172), 342, big, rpm);
    at(f(140), 235, big, climb);
    at(f(226), 235, 0.07, turn);
    at(f(140), 342, big, guide);
    // the square display with keys round it
    const x = f(-14),
      y = 302;
    Q.box(x - 100, y - 116, 200, 226, '');
    round(over(pit, Q, x, y).look('#16181a', 0), 0.196, 0.21, 0.012, 0, -0.105, 0.003, 0.006, 2);
    B.pop();
    const R = pit.panel(196, 210, { x: 0, y: 0, z: 0, t: T0 }, { bg: '#1d2022', ppm: 3.4, name: k ? '機長螢幕' : '副駕駛螢幕' });
    R.m.copy(Q.m).multiply(new THREE.Matrix4().makeTranslation((x - PW / 2) / 1000, (PH / 2 - y) / 1000 + 0.0, 0.0103));
    R.inv.copy(R.m).invert();
    R.unit([1, 1, 195, 209], { cams: [], z: 0.0006 });
    const key = (a: number, b: number, i: number, tall = false) =>
      R.key(a, b, '', () => ['', '', ''], i >= 0 ? () => P.press(sim, k, i) : null, {
        w: tall ? 9 : 14,
        h: tall ? 14 : 9,
        face: '#33383b',
        tip: i >= 0 ? P.keyName(i) : '',
      });
    [41, 77, 113, 149].forEach((a, i) => key(a, 14, i));
    for (let i = 0; i < 6; i++) {
      key(98 + (i - 2.5) * 25, 197, -1);
      key(8, 106 + (i - 2.5) * 25, -1, true);
      key(188, 106 + (i - 2.5) * 25, i === 0 ? 4 : i === 1 ? 5 : -1, true);
    }
    R.plate(16, 24, 164, 164, '#000');
    const c = on(R, 98, 106, 0.0012);
    pit.screen(c.x, c.y, c.z, T0, 0.158, 0.158, 600, P.mpd(k), { rate: 3, flat: true });
    // warning lights above, altimeter setting, parking brake
    const lit = (a: string, b: string, g, c: string) => () => (g() ? [a, c, b, c] : [a, '#4b5154', b, '#4b5154']);
    Q.key(
      f(-40),
      44,
      '',
      lit('MASTER', 'CAUTION', () => s.alerts.length > 0 && !s.quiet, AMBER),
      () => (s.quiet = true),
      { w: 44, h: 18, face: '#0b0d0e', tip: '主注意：黃燈亮時按一下可取消' },
    )
      .key(
        f(18),
        44,
        '',
        lit('ROTOR', 'RPM', () => s.dc && F().nr < 0.95, RED),
        null,
        { w: 44, h: 18, face: '#0b0d0e' },
      )
      .key(
        f(76),
        44,
        '',
        lit('ENG', 'OUT', () => s.dc && E().some((e) => !e.run), RED),
        null,
        { w: 44, h: 18, face: '#0b0d0e' },
      );
    if (k)
      Q.knob(f(120), 172, 5, '', {
        turn: (d) => sim.do('baro', -d),
        push: () => sim.do('std'),
        at: () => s.baro * 0.2,
        id: 'baro',
        tip: '氣壓撥定',
      });
    else Q.knob(f(120), 172, 5, '');
    Q.text(f(150), 180, 'BARO', 3.4);
  }
  Q.key(
    1716,
    330,
    'PARKING BRAKE',
    () => (F().controls.park ? ['SET', AMBER] : ['OFF', '#8b9396']),
    () => sim.do('park'),
    { w: 34, h: 22, id: 'park', face: '#121517', tip: '停機煞車' },
  );
  // centre: striped fire handles, mode keys, caution lights, sixteen engine dials
  const stripe = (P0, x0: number, y: number, w: number, h: number) => {
    P0.plate(x0, y, w, h, YELLOW);
    for (let x = x0 + 6; x < x0 + w - h * 0.6 - 4; x += 17)
      P0.unit(
        [
          [x, y + h],
          [x + 8, y + h],
          [x + 8 + h * 0.6, y],
          [x + h * 0.6, y],
        ],
        { cams: [], z: 0.0004, bg: '#15171a' },
      );
  };
  void stripe;
  Q.plate(838, 22, 224, 54, YELLOW);
  for (let i = 0; i < 13; i++) for (let j = 0; j < 9; j++) Q.plate(842 + i * 17 + (8 - j) * 1.2, 22 + j * 6, 8, 6, '#15171a');
  Q.plate(918, 26, 64, 46, '#24282a')
    .text(950, 34, 'FIRE EXT AGENT', 3.6)
    .lamp(950, 47, 52, 9, 'BOTTLE 1  2', () => s.fired.some(Boolean), AMBER)
    .text(950, 62, 'FIRE DETECTOR', 3.6);
  for (const i of [0, 1]) {
    const x = i ? 1028 : 872,
      a = on(Q, x, 62, 0),
      H = new Shape();
    round(H.look('#a59a86', 0), 0.076, 0.022, 0.016, 0, -0.011, 0.024, 0.005, 2);
    round(H, 0.03, 0.014, 0.024, 0, -0.007, 0, 0.004, 1);
    let d = 0;
    pit.lever(
      H,
      [a.x, a.y, a.z - 0.02],
      function (m) {
        d += clamp((s.fired[i] ? 1 : 0) - d, -0.08, 0.08);
        m.copy(Q.m).setPosition(a.x, a.y, a.z - d * 0.028);
      },
      {
        tip: `ENG ${i + 1} 滅火手柄`,
        act: () => {
          s.fired[i] = !s.fired[i];
          if (s.fired[i]) {
            s.master[i] = s.starting[i] = false;
            sim.note(`${i + 1} 號滅火手柄拉出，已切斷燃油並噴出滅火劑`, false, 2600);
          }
        },
        id: 'fire' + i,
        r: 0.036,
      },
    );
    Q.text(x, 82, `NO. ${i + 1} ENGINE`, 4.4).lamp(x, 30, 40, 8, 'FIRE', () => E()[i].fire, RED);
  }
  Q.box(664, 100, 220, 74, 'MODE SELECT');
  {
    const lit = (t: string, g) => () => [t, g() ? GREEN : '#a9b1b4'];
    (
      [
        ['AP', () => ap.on, 'ap', 'ap', '自動駕駛'],
        ['SPD', () => ap.thr, 'athr', 'athr', '速度保持：機頭自動調整，維持選定的速度'],
        ['HDG', () => ap.on && ap.lat === 'HDG', 'hdgMode', 'hdg', '自動駕駛 HDG'],
        ['NAV', () => ap.on && ap.lat === 'NAV', 'navMode', 'lnav', '沿航路飛'],
        ['ALT', () => ap.on && ap.vert === 'ALT', 'level', 'level', '自動駕駛 ALT'],
        ['APPR', () => ap.appr || ap.gs, 'appr', 'appr', '進場'],
        ['HOVER', () => !!sim.hovering, 'hover', 'hover', '自動懸停'],
        ['ILS', () => !!ap.ils, 'ls', undefined, 'ILS：調到最近跑道的儀降頻率'],
      ] as any[]
    ).forEach(([t, g, k, id, tip], i) =>
      Q.key(690 + (i % 4) * 56, 124 + ((i / 4) | 0) * 28, '', lit(t, g), () => sim.do(k), { w: 48, h: 20, face: '#121517', id, tip }),
    );
  }
  const CAUT: [string, () => boolean][] = [
    ['NO.1 ENG OIL', () => s.dc && !E()[0].run],
    ['NO.2 ENG OIL', () => s.dc && !E()[1].run],
    ['NO.1 FUEL LOW', () => F().fuel < 500],
    ['NO.2 FUEL LOW', () => F().fuel < 500],
    ['NO.1 GEN OFF', () => s.dc && (!s.gen[0] || F().nr < 0.85 || (s.fail as any).elec)],
    ['NO.2 GEN OFF', () => s.dc && (!s.gen[1] || F().nr < 0.85 || (s.fail as any).elec)],
    ['NO.1 FUEL PUMP', () => s.dc && !s.pumps[0]],
    ['NO.2 FUEL PUMP', () => s.dc && !s.pumps[1]],
    ['NO.1 HYD FLT', () => (s.fail as any).hyd],
    ['NO.2 HYD FLT', () => F().nr < 0.3],
    ['NO.1 AFCS OFF', () => !F().easy && !ap.on],
    ['NO.2 AFCS OFF', () => !F().easy && !ap.on],
    ['PARK BRAKE', () => F().controls.park],
    ['EXT PWR', () => s.ext && F().onGround],
    ['NO.1 ENG CHIP', () => false],
    ['NO.2 ENG CHIP', () => false],
    ['APU ON', () => s.apu > 0.95],
    ['HEATER HOT', () => false],
    ['WINDSHIELD', () => false],
    ['GND CONTACT', () => F().onGround],
    ['BATT LOW', () => s.dc && !s.ac && s.apu < 0.95],
    ['TRANS CHIP', () => false],
  ];
  Q.plate(664, 190, 220, 230, '#111415');
  CAUT.forEach(([t, g], i) =>
    Q.key(720 + (i % 2) * 108, 202 + ((i / 2) | 0) * 20.4, '', () => [t, s.dc && g() ? AMBER : '#4a5053'], null, {
      w: 103,
      h: 17,
      face: '#1a1d1f',
    }),
  );
  {
    const f = fig,
      G: any[] = [
        ['GAS PROD', (m) => f('ng')(m)[0], { to: 110, step: 20, unit: '% RPM 1', red: 104 }],
        ['GAS PROD', (m) => f('ng')(m)[1], { to: 110, step: 20, unit: '% RPM 2', red: 104 }],
        ['XMSN OIL', (m) => m.f.nr * 52, { to: 100, step: 20, unit: 'PSI', green: [20, 90], red: 95 }],
        ['XMSN OIL', (m) => 25 + m.f.nr * 60, { to: 140, step: 20, unit: '°C', green: [0, 130] }],
        ['PTIT', (m) => f('tgt')(m)[0], { to: 1200, step: 200, div: 100, unit: '°C x100', green: [400, 890], red: 940 }],
        ['PTIT', (m) => f('tgt')(m)[1], { to: 1200, step: 200, div: 100, unit: '°C x100', green: [400, 890], red: 940 }],
        [
          'HYD 1',
          (m) => ((m.sys.fail as any).hyd ? 60 : clamp(m.f.nr * 1.2, 0, 1) * 3000),
          { to: 4000, step: 1000, div: 1000, unit: 'PSI', green: [2500, 3200] },
        ],
        ['HYD 2', (m) => clamp(m.f.nr * 1.2, 0, 1) * 3000, { to: 4000, step: 1000, div: 1000, unit: 'PSI', green: [2500, 3200] }],
        ['OIL TEMP', (m) => f('oilT')(m)[0], { to: 150, step: 50, unit: '°C', green: [40, 140], red: 145 }],
        ['OIL TEMP', (m) => f('oilT')(m)[1], { to: 150, step: 50, unit: '°C', green: [40, 140], red: 145 }],
        ['FUEL FLOW', (m) => m.f.engines.map((e) => e.flow * 7937), { to: 3000, step: 1000, div: 1000, unit: 'PPH' }],
        ['TRIM FWD', (m) => (m.sys.stab ? clamp(m.f.ias / KT, 0, 150) : 60), { to: 150, step: 50, unit: 'KNOTS', green: [0, 150] }],
        ['OIL PRESS', (m) => f('oil')(m)[0], { to: 100, step: 20, unit: 'PSI', green: [20, 90], red: 95 }],
        ['OIL PRESS', (m) => f('oil')(m)[1], { to: 100, step: 20, unit: 'PSI', green: [20, 90], red: 95 }],
        ['FUEL QTY', (m) => m.f.fuel * 2.2046, { to: 14000, step: 2000, div: 1000, unit: 'LB x1000' }],
        ['TRIM AFT', (m) => (m.sys.stab ? clamp(m.f.ias / KT, 0, 150) : 60), { to: 150, step: 50, unit: 'KNOTS', green: [0, 150] }],
      ];
    G.forEach(([t, r, o], i) => at(938 + (i % 4) * 82, 138 + ((i / 4) | 0) * 80, 0.064, dial(t, r, o), 6 + (i % 3)));
    Q.text(938, 434 - 8, 'NO. 1', 4).text(1020, 426, 'NO. 2', 4);
  }

  // ---------- canted console: intercom, keypad unit, flight control panel; then the flat console
  {
    const C = pit.panel(400, 230, { x: 0, y: -0.908, z: 0.562, t: 57 }, { bg: BLACK, ppm: 3, name: '中央斜台' });
    B.look('#2b2f31', 7).box(0.4, 0.23, 0.2, 0, FLOOR, 0.57);
    for (const k of [1, -1]) {
      const q = [
        [k * 0.2, -0.975, 0.462],
        [k * 0.2, -0.99, 0.68],
        [k * 0.2, -0.85, 0.665],
      ];
      B.quad(...([q[0], q[1], q[2], q[0]] as [any, any, any, any]));
    }
    C.box(5, 6, 118, 218, 'HUD CONTROL').box(131, 6, 138, 218, '').box(277, 6, 118, 218, 'AFCS');
    const c = on(C, 200, 54, 0.003);
    pit.screen(c.x, c.y, c.z, 57, 0.112, 0.078, 420, cdu(0), { rate: 6, flat: true });
    [
      ['PLN', () => sim.ui.panel?.('fms'), '飛行計畫：打開飛行計畫'],
      ['MAP', () => sim.key('bigmap'), '地圖：打開大地圖'],
      ['DIR', () => sim.do('navMode'), '直飛'],
      ['PERF', () => sim.ui.panel?.('fuel'), '重量：燃油與載重'],
      ['LSK', () => sim.do('lsk', 0), '直飛：直接飛往第一行的航路點'],
    ].forEach(([t, a, tip]: any, i) => C.key(150 + i * 25, 104, '', () => [t, W], a, { w: 22, h: 11, face: '#141719', tip }));
    'ABCDEF123GHIJKL456MNOPQR789STUVWX.0-YZ/*<>+CE'
      .split('')
      .forEach((t, i) => C.key(144 + (i % 9) * 14, 126 + ((i / 9) | 0) * 19, '', () => [t, W], null, { w: 11.5, h: 13, face: '#141719' }));
    C.knob(38, 50, 9, 'BRT', { at: () => 0.3 })
      .knob(90, 50, 9, 'MODE', { at: () => -0.6 })
      .toggle(38, 108, 'EL', () => false, null)
      .toggle(90, 108, 'AZ', () => false, null);
    for (let i = 0; i < 6; i++) C.dot(26 + i * 15, 160, 3, '#c9cdc8');
    C.knob(38, 194, 7, 'ICS', { at: () => 0.9 }).knob(90, 194, 7, 'VOL', { at: () => 0.1 });
    const kn = (y: number, t: string, turn, a, tip: string, read) =>
      C.knob(300, y, 8, '', { turn, at: a, tip })
        .lcd(352, y, 48, 13, read, { c: GREEN, size: 10 })
        .text(352, y - 12, t, 3.6);
    kn(
      36,
      'SPEED',
      (d) => sim.do('selSpd', -d),
      () => ap.sel.spd * 0.2,
      '速度設定',
      () => String(Math.round(ap.sel.spd / KT)),
    );
    kn(
      72,
      'HEADING',
      (d) => sim.do('selHdg', -d),
      () => ap.sel.hdg,
      '航向設定',
      () => String(Math.round((ap.sel.hdg / DEG + 360) % 360)).padStart(3, '0'),
    );
    kn(
      108,
      'ALTITUDE',
      (d) => sim.do('selAlt', -d),
      () => ap.sel.alt * 0.01,
      '高度設定',
      () => String(Math.round(ap.sel.alt / FT / 100) * 100),
    );
    C.rule(282, 130, 390, 130)
      .toggle(308, 172, 'CYCLIC TRIM', () => s.stab, flip(s, 'stab'), {
        on: 'AUTO',
        off: 'MAN',
        id: 'stab',
        tip: '迴旋桿配平：依速度自動調整前後旋翼的傾斜',
      })
      .knob(358, 172, 11, 'SYS SEL', { at: () => 0 })
      .text(358, 196, 'BOTH', 4);
    round(B.look('#2b2f31', 7), 0.36, 0.25, 0.92, 0, FLOOR, 0.02, 0.012, 1);
    const K = (z: number, h: number, name: string) => pit.panel(340, h, { x: 0, y: FLOOR + 0.254, z, t: 90 }, { bg: BLACK, ppm: 3, name }),
      key = (R, x: number, y: number, t: string, a, tip = '', w = 30) =>
        R.key(x, y, '', () => [t, W], a, { w, h: 14, face: '#141719', tip });
    let R = K(0.365, 210, '中央台前段');
    R.box(5, 5, 162, 96, 'VHF / UHF').box(173, 5, 162, 96, 'IFF').box(5, 109, 162, 96, 'HF / FM').box(173, 109, 162, 96, 'NAV');
    R.lcd(230, 28, 80, 14, () => (s.dc && s.avionics ? String(sim.squawk ?? '2000') : ''), { c: '#ff5a3c', size: 11 });
    for (let i = 0; i < 12; i++)
      R.key(244 + (i % 4) * 19, 48 + ((i / 4) | 0) * 17, '', () => ['123456789C0E'[i], '#22282a'], null, { w: 15, h: 13, face: '#d9d6c8' });
    R.knob(196, 56, 8, 'MODE', { at: () => 0.5 });
    key(R, 196, 86, 'IDENT', () => sim.do('ident'), '應答機識別', 34);
    R.lcd(86, 28, 116, 14, () => (s.dc && s.avionics ? `${sim.atc?.freq ?? '118.100'}  ${sim.atc?.standby ?? '121.500'}` : ''), {
      c: GREEN,
      size: 10,
    }).knob(32, 60, 9, 'TUNE', { turn: (d) => sim.do('tune', d), at: () => (sim.atc?.dial ?? 0) * 0.3, tip: '調整備用頻率' });
    key(R, 86, 58, 'SWAP', () => sim.do('swapFreq'), '交換頻率：主用與備用頻率互換', 34);
    key(R, 136, 58, 'ATC', () => sim.ui.panel?.('atc'), '塔台通話：打開塔台選單', 34);
    for (let i = 0; i < 3; i++) R.knob(64 + i * 36, 86, 6, '', { at: () => i });
    for (let i = 0; i < 4; i++) {
      R.knob(28 + i * 38, 146, 8, ['VOL', 'SQL', 'FREQ', 'MODE'][i], { at: () => i * 0.7 - 1 }).knob(
        196 + i * 38,
        146,
        8,
        ['ADF', 'TCN', 'CH', 'VOL'][i],
        { at: () => 1 - i * 0.6 },
      );
    }
    R.lcd(86, 186, 110, 13, () => (s.dc && s.avionics ? '30.000  FM' : ''), { c: GREEN, size: 9 }).lcd(
      254,
      186,
      110,
      13,
      () => (s.dc && s.avionics ? (ap.ils ? String(ap.ils.freq ?? ap.ils.name) : 'TCN 026X') : ''),
      { c: GREEN, size: 9 },
    );
    R = K(0.135, 230, '中央台中段');
    R.box(5, 5, 162, 104, 'INS / MFD POWER')
      .toggle(46, 58, 'INS', () => s.irsOn, flip(s, 'irsOn'), { on: 'NAV', off: 'OFF', id: 'irs', tip: '慣性導航' })
      .toggle(120, 58, 'MFD', () => s.avionics, flip(s, 'avionics'), { id: 'avionics', tip: '航電總開關' })
      .box(173, 5, 162, 104, 'STEERING CONTROL')
      .toggle(200, 58, 'PWR STEER', () => true, null, { on: 'STEER', off: 'LOCK' })
      .knob(278, 58, 24, 'RIGHT AFT WHEEL', { at: () => (F().controls.yaw ?? 0) * -1.6 })
      .box(5, 117, 162, 108, 'RAMP / HOOK')
      .toggle(40, 172, 'RAMP', () => false, null, { on: 'DOWN', off: 'UP' })
      .toggle(
        86,
        172,
        'CARGO HOOK',
        () => !!s.hook,
        () => {
          s.hook = !s.hook;
          sim.note(s.hook ? '貨鉤通電（只有外觀）' : '貨鉤關閉', false, 1800);
        },
        { on: 'ARM', off: 'OFF', tip: '貨鉤電源' },
      )
      .toggle(132, 172, 'TROOP WARN', () => false, null)
      .box(173, 117, 162, 108, 'LIGHTS')
      .knob(206, 168, 9, 'PANEL', {
        turn: (d) => (LT.panel = clamp(LT.panel - d * 0.1, 0, 1)),
        at: () => LT.panel * 4 - 2,
        tip: '面板亮度',
      })
      .knob(254, 168, 9, 'FLOOD', {
        turn: (d) => (LT.flood = clamp(LT.flood - d * 0.1, 0, 1)),
        at: () => LT.flood * 4 - 2,
        id: 'flood',
        tip: '泛光燈',
      })
      .toggle(304, 172, 'SEARCH LT', () => LT.taxi, flip(LT, 'taxi'), { id: 'taxi', tip: '探照燈' });
    R = K(-0.175, 370, '中央台後段');
    R.box(5, 5, 330, 110, 'MAINTENANCE').box(5, 125, 330, 240, 'MAPS / CHECKLIST');
    for (let i = 0; i < 8; i++) R.dot(36 + i * 38, 60, 6, '#0a0c0d').dot(36 + i * 38, 60, 4, '#c9cdc8');
    round(B.look('#d7d2bd', 0), 0.22, 0.01, 0.17, 0.01, FLOOR + 0.256, -0.235, 0.004, 1);
    B.look('#3b4a34', 0).box(0.22, 0.012, 0.012, 0.01, FLOOR + 0.257, -0.155);
  }

  // ---------- overhead. The top of the drawing is its rear edge, as in the photographs taken from below
  {
    round(B.look('#2b2f31', 7), 0.62, 0.1, 0.74, 0, 0.44, -0.02, 0.02, 1);
    for (const k of [1, -1])
      pipe(
        B.look('#50554c', 9),
        [
          [k * 0.315, 0.435, 0.36],
          [k * 0.318, 0.432, 0.1],
          [k * 0.315, 0.436, -0.38],
        ],
        0.02,
        { sides: 9, steps: 6 },
      );
    pipe(
      B,
      [
        [0.31, 0.435, 0.36],
        [0, 0.43, 0.365],
        [-0.31, 0.435, 0.36],
      ],
      0.02,
      { sides: 9, steps: 5 },
    );
    const O = pit.panel(590, 700, { x: 0, y: 0.434, z: -0.005, t: -87 }, { bg: BLACK, ppm: 2.7, name: '頂板' }),
      tg = (x: number, y: number, t: string, g, a, id?: string, tip?: string, o: any = {}) => O.toggle(x, y, t, g, a, { id, tip, ...o }),
      yes = () => true,
      no = () => false,
      hot = (x: number, y: number, w: number, h: number) => {
        O.plate(x, y, w, h, YELLOW);
        for (let j = 0; j < h / 5; j++)
          for (let i = -1; i * 14 < w; i++) {
            const a = Math.max(0, i * 14 + ((j * 4) % 14)),
              b = Math.min(w, i * 14 + ((j * 4) % 14) + 7);
            if (b > a) O.plate(x + a, y + j * 5, b - a, 5.2, '#15171a');
          }
      };
    // left column
    O.box(6, 6, 180, 78, 'COCKPIT LTS')
      .knob(40, 46, 12, 'OVERHEAD', { at: () => 0.4 })
      .knob(150, 46, 12, 'DOME', {
        turn: (d) => (LT.dome = clamp((LT.dome ?? 0) - d * 0.2, 0, 1)),
        at: () => (LT.dome ?? 0) * 3 - 1.5,
        tip: '艙頂燈',
      })
      .box(6, 92, 180, 92, 'EXTERIOR LIGHTS');
    tg(32, 140, 'POSITION', () => LT.nav, flip(LT, 'nav'), 'nav', '航行燈');
    tg(76, 140, 'ANTI-COLL', () => LT.beacon, flip(LT, 'beacon'), 'beacon', '防撞燈');
    tg(120, 140, 'STROBE', () => LT.strobe, flip(LT, 'strobe'), 'strobe', '頻閃燈');
    tg(164, 140, 'LANDING', () => LT.landing, flip(LT, 'landing'), 'landing', '落地燈');
    O.box(6, 330, 180, 118, 'LIGHTING');
    O.knob(46, 374, 13, 'INST', { at: () => 0.2 }).knob(140, 374, 13, 'FORM', { at: () => -0.5 });
    tg(46, 424, 'EXIT LTS', yes, null, undefined, '', { on: 'ARM', off: 'OFF' });
    tg(140, 424, 'NVG', no, null);
    O.box(6, 456, 180, 96, 'HEATER / TROOP');
    O.knob(40, 498, 12, 'CABIN', { at: () => -0.8 });
    tg(96, 504, 'BLOWER', no, null);
    hot(126, 476, 52, 56);
    tg(152, 504, 'ALARM', no, null);
    O.box(6, 192, 180, 130, 'ELECTRICAL');
    tg(32, 232, 'BATT', () => s.bat, flip(s, 'bat'), 'bat', '電瓶', { dark: true });
    tg(78, 232, 'GEN 1', () => s.gen[0], flip(s.gen, 0), 'gen', 'GEN 1 發電機');
    tg(124, 232, 'GEN 2', () => s.gen[1], flip(s.gen, 1), 'gen', 'GEN 2 發電機');
    tg(
      32,
      294,
      'EXT PWR',
      () => s.ext,
      () => {
        if (F().onGround) s.ext = !s.ext;
      },
      'ext',
      '外部電源',
    );
    tg(78, 294, 'APU GEN', () => s.apuGen, flip(s, 'apuGen'), 'apuGen', 'APU GEN');
    O.lamp(146, 280, 54, 10, 'GEN OUT', () => s.bat && !s.ac, AMBER).lamp(
      146,
      296,
      54,
      10,
      'EXT PWR ON',
      () => s.ext && F().onGround,
      GREEN,
    );
    O.box(6, 560, 180, 134, 'APU');
    tg(
      44,
      616,
      'START',
      () => s.apuMaster,
      () => {
        if (s.apuStart && s.apu < 0.95 && s.dc) return sim.note(`APU 正在啟動 ${Math.round(s.apu * 100)}%`, false, 1600);
        const v = !s.apuMaster;
        s.apuMaster = s.apuStart = s.apuBleed = v;
        sim.note(v ? 'APU 啟動中，大約 22 秒' : 'APU 關閉', false, 2000);
      },
      'apuStart',
      'APU 控制：打開就會自動啟動',
      { on: 'RUN', dark: true },
    );
    tg(96, 616, 'UTIL PRESS', () => s.apuBleed, flip(s, 'apuBleed'), 'apuBleed', 'APU BLEED');
    O.lcd(150, 610, 44, 14, () => `${Math.round(s.apu * 100)}%`, { c: GREEN, size: 10 }).lamp(
      150,
      632,
      50,
      10,
      'APU ON',
      () => s.apu > 0.95,
      GREEN,
    );
    // centre column: fuel dump, pumps, start, condition levers
    O.box(194, 6, 202, 96, 'FUEL JETT');
    for (const x of [222, 322]) hot(x, 28, 46, 62);
    for (const x of [245, 345]) {
      round(over(pit, O, x, 60).look('#8c1d18', 0), 0.02, 0.044, 0.022, 0, -0.022, 0.01, 0.005, 2);
      B.pop();
    }
    O.box(194, 110, 202, 150, 'FUEL');
    for (const [x, i] of [
      [226, 0],
      [364, 1],
    ]) {
      O.box(x - 24, 128, 48, 122, '');
      tg(
        x,
        160,
        'AFT',
        () => s.pumps[i],
        () => {
          const v = !s.pumps[i];
          s.pumps.fill(v);
        },
        i ? undefined : 'pumps',
        '燃油增壓泵',
      );
      tg(
        x,
        220,
        'FWD',
        () => s.pumps[i],
        () => {
          const v = !s.pumps[i];
          s.pumps.fill(v);
        },
        undefined,
        '燃油增壓泵',
      );
    }
    tg(295, 160, 'X FEED', no, null, undefined, '', { on: 'OPEN', off: 'CLOSE' });
    tg(295, 220, 'REFUEL STA', no, null);
    O.box(194, 268, 202, 92, 'ENGINE START');
    for (const i of [0, 1]) {
      const x = i ? 352 : 238;
      O.key(
        x,
        312,
        `ENGINE ${i + 1}`,
        () => [s.starting[i] ? 'MOTOR' : 'START', s.starting[i] ? AMBER : W],
        () => sim.do('starter', i),
        { w: 44, h: 22, id: 'start' + i, face: '#141719', tip: `${i + 1} 號發動機起動鈕：要先有 APU 的壓縮空氣` },
      ).lamp(i ? 312 : 278, 344, 26, 9, 'STARTER', () => s.starting[i], AMBER);
    }
    O.box(194, 368, 202, 326, 'ENG COND');
    [
      ['STOP', 0],
      ['GROUND', 0.5],
      ['FLIGHT', 1],
    ].forEach(([t, v]: any) => {
      const y = 440 + v * 190;
      O.rule(204, y, 226, y).rule(364, y, 386, y).text(295, y, t, 5);
    });
    for (const i of [0, 1]) {
      const x = i ? 342 : 248;
      O.plate(x - 5, 430, 10, 212, '#000').text(x, 412, `ENG ${i + 1}`, 6);
      let q = 0;
      const a = on(O, x, 440, 0),
        b = on(O, x, 632, 0),
        H = new Shape(),
        C = a.clone();
      H.look('#7d8488', 1).box(0.01, 0.07, 0.016, 0, -0.07, 0);
      round(H.look('#8f979b', 1), 0.036, 0.046, 0.052, 0, -0.112, 0, 0.012, 3);
      H.look('#33383a', 0).box(0.037, 0.004, 0.034, 0, -0.09, 0);
      const goal = () => (s.master[i] ? (s.fly[i] ? 1 : 0.5) : 0);
      pit.lever(
        H,
        [a.x, a.y - 0.09, a.z],
        function (m) {
          q += clamp(goal() - q, -0.05, 0.05);
          C.lerpVectors(a, b, q);
          m.makeRotationX(0.35 - q * 0.7).setPosition(C.x, C.y, C.z);
          this.at.set(C.x, C.y - 0.09, C.z + (q - 0.5) * 0.06);
        },
        { tip: `${i + 1} 號發動機狀態桿：STOP、GROUND、FLIGHT 輪流切換`, act: () => sim.do('pcl', i), id: 'master' + i, r: 0.036 },
      );
    }
    // right column
    O.box(404, 6, 180, 96, 'PILOT LIGHTING')
      .knob(440, 50, 13, 'CTR SECT', { at: () => 0.3 })
      .knob(546, 50, 13, 'PLT INST', { at: () => 0.5 })
      .box(404, 110, 180, 84, 'FLOOD LTS');
    ['CONSOLE', 'INST', 'OVHD', 'SLT CONT'].forEach((t, i) => tg(428 + i * 43, 156, t, no, null));
    O.box(404, 202, 180, 84, 'WINDSHIELD WIPER / RAD ALT');
    tg(
      440,
      250,
      'WIPER',
      () => s.wipers > 0,
      () => (s.wipers = s.wipers ? 0 : 1),
      'wiper',
      '雨刷',
      { on: 'SLOW', off: 'PARK' },
    );
    O.knob(540, 246, 13, 'RAD ALT', { at: () => 0.8 });
    O.box(404, 294, 180, 92, 'ANTI ICE');
    tg(424, 342, 'W/S', no, null);
    tg(459, 342, 'PITOT', () => s.probe, flip(s, 'probe'), 'pitot', '空速管加溫');
    tg(494, 342, 'ENG 1', () => s.engIce[0], flip(s.engIce, 0), 'engIce', '發動機防冰');
    tg(529, 342, 'ENG 2', () => s.engIce[1], flip(s.engIce, 1), 'engIce2', '發動機防冰');
    tg(564, 342, 'BLADE', () => s.wingIce, flip(s, 'wingIce'), 'wingIce', '旋翼除冰：在雲裡又冷又濕時打開');
    O.box(404, 394, 180, 90, 'HOIST').knob(490, 436, 13, 'HOIST', { at: () => 0 });
    hot(412, 412, 34, 62);
    round(over(pit, O, 429, 444).look('#8c1d18', 0), 0.016, 0.036, 0.02, 0, -0.018, 0.01, 0.004, 2);
    B.pop();
    tg(556, 444, 'MASTER', no, null);
    O.box(404, 492, 180, 90, 'CARGO HOOK').knob(480, 534, 13, 'HOOK SEL', { at: () => 0.6 });
    tg(428, 542, 'RESET', no, null);
    hot(534, 510, 40, 62);
    round(over(pit, O, 554, 542).look('#8c1d18', 0), 0.018, 0.04, 0.022, 0, -0.02, 0.01, 0.004, 2);
    B.pop();
    O.box(404, 590, 180, 104, 'HYDRAULICS');
    ['PWR XFER 1', 'PWR XFER 2', 'FLT CONTR', 'BRK STEER'].forEach((t, i) => tg(428 + i * 43, 646, t, () => i > 1, null));
  }
  // compass on the hood, mirror, grab handles
  {
    const z = 0.72,
      y = -0.345;
    round(B.look('#141718', 0), 0.075, 0.075, 0.06, 0, y, z, 0.012, 2);
    B.look('#e8e6dc', 0).box(0.048, 0.02, 0.001, 0, y + 0.034, z - 0.0305);
    round(B.look('#1b1e20', 0), 0.2, 0.055, 0.015, -0.21, 0.33, 0.55, 0.008, 2);
    round(B.look('#aebec6', 1), 0.186, 0.043, 0.002, -0.21, 0.336, 0.541, 0.004, 1);
  }

  // ---------- seats and flying controls for both pilots
  for (const k of [1, -1]) {
    const x = k * SEAT,
      mine = k < 0;
    B.look('#3f4547', 0);
    round(B, 0.48, 0.1, 0.48, x, -0.9, -0.02, 0.02, 1);
    round(B, 0.52, 0.86, 0.05, x, -0.9, -0.27, 0.02, 1);
    for (const q of [1, -1]) {
      round(B, 0.03, 0.26, 0.42, x + q * 0.255, -0.88, -0.05, 0.01, 1);
      B.look('#4c5255', 1)
        .tube([x + q * 0.17, FLOOR, -0.28], [x + q * 0.17, -0.06, -0.31], 0.018, 0.018, 9)
        .tube([x + q * 0.19, FLOOR, 0.16], [x + q * 0.19, -0.88, 0.14], 0.016, 0.016, 9);
      B.look('#3f4547', 0);
    }
    round(B.look('#8c2f26', 8), 0.44, 0.09, 0.46, x, -0.81, 0.0, 0.035, 3);
    round(B, 0.43, 0.62, 0.08, x, -0.74, -0.21, 0.03, 3);
    round(B, 0.27, 0.18, 0.07, x, -0.11, -0.25, 0.03, 3);
    B.look('#c9c8bd', 9);
    for (const q of [0.09, -0.09])
      B.quad(
        [x + q - 0.022, -0.7, -0.165],
        [x + q + 0.022, -0.7, -0.165],
        [x + q * 0.8 + 0.022, -0.14, -0.167],
        [x + q * 0.8 - 0.022, -0.14, -0.167],
      );
    // cyclic: a tube that rises beside the leg, bends over and carries the grip
    const C = new Shape(),
      o = k * 0.0;
    pipe(
      C.look('#53595c', 0),
      [
        [k * 0.1, 0, 0.0],
        [k * 0.12, 0.26, 0.03],
        [k * 0.1, 0.45, 0.02],
        [k * 0.03, 0.53, -0.02],
        [o, 0.5, -0.06],
        [o, 0.52, -0.09],
      ],
      0.019,
      { sides: 12, steps: 6 },
    );
    pipe(
      C.look('#1a1d1f', 4),
      [
        [o, 0.5, -0.09],
        [o, 0.56, -0.092],
        [o, 0.62, -0.1],
        [o, 0.665, -0.112],
      ],
      0.024,
      { sides: 16, steps: 5 },
    );
    round(C, 0.052, 0.048, 0.05, o, 0.655, -0.116, 0.014, 3);
    C.look('#8b9396', 0)
      .tube([o, 0.69, -0.138], [o, 0.698, -0.152], 0.009, 0.008, 12)
      .look('#c22a1c', 0)
      .tube([o - 0.017, 0.668, -0.138], [o - 0.018, 0.668, -0.148], 0.006, 0.005, 12)
      .tube([o + 0.017, 0.668, -0.138], [o + 0.018, 0.668, -0.148], 0.006, 0.005, 12);
    round(B.look('#17191b', 8), 0.15, 0.06, 0.17, x + k * 0.1, FLOOR, 0.46, 0.03, 2);
    pit.lever(
      C,
      [x, FLOOR + 0.62, 0.35],
      (m, c) => m.makeRotationFromEuler(new THREE.Euler(-0.02 - c.pitch * 0.11, 0, c.roll * 0.12)).setPosition(x, FLOOR + 0.03, 0.46),
      {
        tip: mine ? '操縱盤：迴旋桿，往哪邊推，旋翼就往哪邊拉。用 WASD 或搖桿操作；紅鈕切斷自動駕駛' : undefined,
        act: mine ? () => sim.do('apOff') : undefined,
        r: 0.07,
      },
    );
    // thrust lever to the left of each seat: polished column with a switch box on top
    const cx = x + 0.285,
      J = new Shape();
    J.look('#a3abae', 1)
      .tube([0, 0, 0], [0, 0.0, 0.3], 0.026, 0.026, 18)
      .look('#1a1d1f', 0)
      .tube([0, 0, 0.28], [0, 0, 0.36], 0.031, 0.031, 18);
    J.push(0, 0.012, 0.4, 0, -0.35);
    round(J.look('#1a1d1f', 4), 0.115, 0.04, 0.075, 0, -0.02, 0, 0.01, 2);
    J.look('#c22a1c', 0)
      .box(0.018, 0.01, 0.014, 0.034, 0.018, -0.01)
      .box(0.018, 0.01, 0.014, 0.01, 0.018, -0.01)
      .look('#6e757a', 0)
      .tube([-0.028, 0.018, 0], [-0.028, 0.03, 0], 0.01, 0.009, 14);
    J.pop();
    round(B.look('#17191b', 8), 0.07, 0.34, 0.12, cx, FLOOR, -0.1, 0.02, 2);
    let v = 0;
    pit.lever(
      J,
      [cx, -0.7, 0.28],
      function (m, c) {
        v += clamp((c.throttle ?? 0) - v, -0.04, 0.04);
        const a = 0.22 + v * 0.38;
        m.makeRotationX(-a).setPosition(cx, FLOOR + 0.36, -0.08);
        this.at.set(cx, FLOOR + 0.36 + Math.sin(a) * 0.4, -0.08 + Math.cos(a) * 0.4);
      },
      mine
        ? {
            tip: '推力桿（集體桿）：上下拖曳，或用 Shift／F。放在中間會保持高度，提起爬升，放下下降',
            drag: (d) => sim.do('thrust', d),
            id: 'throttle',
            r: 0.07,
            grab: 'thrust',
          }
        : {},
    );
    for (const q of [1, -1]) {
      const D = new Shape();
      round(D.look('#3d4447', 0), 0.1, 0.17, 0.014, 0, 0, 0, 0.006, 1);
      for (let i = 0; i < 5; i++) D.look('#6e757a', 1).box(0.085, 0.004, 0.003, 0, 0.03 + i * 0.028, -0.009);
      D.look('#5b6266', 0).tube([0, 0, 0.01], [0, -0.12, 0.05], 0.012, 0.012, 8);
      pit.lever(D, [x + q * 0.105, -1.02, 0.88], (m, c) =>
        m.makeRotationX(0.42).setPosition(x + q * 0.105, FLOOR + 0.16, 0.88 + q * (c.yaw ?? 0) * 0.055),
      );
    }
    round(B.look('#202426', 0), 0.36, 0.05, 0.08, x, FLOOR, 0.96, 0.01, 1);
  }

  // ---------- the front rotor overhead
  const up = [0, FRONT[1] - EY, FRONT[2] - EZ],
    M0 = new THREE.Matrix4(),
    M1 = new THREE.Matrix4(),
    rotor = (shape: Shape, opts, show, put) => {
      const part = new THREE.Matrix4(),
        mesh = pit.mesh(shape, undefined, part, opts);
      mesh.renderOrder = 4;
      mesh.userData.clear = true;
      pit.levers.push({
        part,
        mesh,
        at: V(0, 9, 0),
        r: 0,
        drive: (m) => {
          const q = sim.f,
            y = show(q);
          mesh.visible = y;
          if (y) put(m, q);
        },
      });
    },
    disc = (m, q) =>
      m
        .makeTranslation(up[0], up[1], up[2])
        .multiply(M0.makeRotationX(TILT[0] * DEG))
        .multiply(M1.makeRotationFromEuler(new THREE.Euler(-(q.controls.pitch ?? 0) * 0.055, 0, (q.controls.roll ?? 0) * -0.045))),
    cone = (q) => (q.coning ?? 0) * clamp(q.nr ** 2, 0, 1) - 0.045 * (1 - clamp(q.nr * 1.6, 0, 1));
  rotor(
    smearOf(3, 0.95, 9.144, 0.36, true, { tone: '#1b1e20', kind: 0 }),
    SMEAR(0.12),
    (q) => q.nr > 0.34,
    (m, q) =>
      disc(m, q)
        .multiply(M0.makeRotationY(q.azimuth))
        .multiply(M1.makeScale(1, Math.max(0.02, cone(q) * 9.144), 1)),
  );
  for (let i = 0; i < 3; i++)
    rotor(
      bladeOf(BLADE, (n) => Math.max(3, n >> 1)),
      {},
      (q) => q.nr <= 0.34,
      (m, q) =>
        disc(m, q)
          .multiply(M0.makeRotationY((q.azimuth ?? 0) + (i * Math.PI * 2) / 3))
          .multiply(M1.makeTranslation(0.62, 0, 0))
          .multiply(M0.makeRotationZ(cone(q))),
    );
}
