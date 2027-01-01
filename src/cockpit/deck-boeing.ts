// Boeing flight decks: the 737-800 with its square displays and switch panels, the 787 with four wide displays.
import { DEG, clamp, canvas, texture, Shape } from '../core/core';
import * as I from './instruments';
import * as instrumentsSystems from './instruments-systems';
import { round } from './cabin';
import { GREEN, WHITE, tone, on, over, pilot, range, RANGE, trimWheel } from './deck';

export const T14 = Math.tan(14 * DEG),
  MZ = 0.92,
  zAt = (y: number) => MZ + (y + 0.51) * T14 - 0.012,
  PALE = '#cfd2cf',
  INK = '#15181a',
  NEUTRAL = '#6d7b8c';
/** Flat text or scale wrapped round a drum. a grows forwards. */
export function curved(pit, x: number, w: number, a0: number, a1: number, R: number, hub: number[], draw) {
  const cv = canvas(128, Math.round((128 * (a1 - a0) * R) / w)),
    g = cv.getContext('2d'),
    n = 20,
    S = new Shape();
  draw(g, cv.width, cv.height);
  const tex = texture(cv, { flipY: true, anisotropy: pit.aniso }),
    P = (i: number, u: number) => {
      const a = a0 + ((a1 - a0) * i) / n;
      return [x - (u * w) / 2, hub[0] + Math.cos(a) * R, hub[1] + Math.sin(a) * R];
    };
  S.look('#ffffff', 3);
  for (let i = 0; i < n; i++) S.quad(P(i, -1), P(i, 1), P(i + 1, 1), P(i + 1, -1), [0, i / n, 1, i / n, 1, (i + 1) / n, 0, (i + 1) / n]);
  pit.mesh(S, tex);
  return tex;
}
export const scale =
  (list: (string | number)[][], side = 1, bg = '#111416') =>
  (g, w, h: number) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = g.strokeStyle = '#f3f3ec';
    g.lineWidth = 5;
    g.textBaseline = 'middle';
    g.textAlign = side > 0 ? 'right' : 'left';
    g.font = '700 34px "Arial Narrow", "Roboto Condensed", Arial';
    for (const [t, y] of list) {
      const q = 20 + (y as any) * (h - 40);
      g.beginPath();
      g.moveTo(side > 0 ? w : 0, q);
      g.lineTo(side > 0 ? w - 22 : 22, q);
      g.stroke();
      g.fillText(t, side > 0 ? w - 30 : 30, q, w - 34);
    }
  };

/** Centre stand: two thrust levers with reversers, speed brake, flap lever, fuel levers, trim wheels. */
export function quadrant(
  pit,
  y: number,
  z: number,
  {
    wide = false,
    c = '#7c8790',
    grip = '#d5d6d0',
    R = 0.135,
    flap = wide ? '#1a1d1f' : '#e2e3de',
    brake = '#1a1d1f',
    cut = true,
  }: { cut?: boolean; c?: string; wide?: boolean; grip?: string; R?: number; flap?: string; brake?: string } = {},
) {
  const sim = pit.sim,
    s = sim.sys,
    B = pit.body,
    hub = [y - R + 0.032, z],
    X = wide ? [0.028, 0.092, 0.075] : [0.024, 0.078, 0.064],
    half = X[1] + 0.03,
    last = pit.type.flapName.length - 1,
    slot = (x: number, w: number, a0: number, a1: number) => {
      B.look('#040505', 0);
      for (let i = 0; i < 20; i++) {
        const Q = (j: number, q: number) => {
          const a = a0 + ((a1 - a0) * j) / 20;
          return [q, hub[0] + Math.cos(a) * (R + 0.0007), hub[1] + Math.sin(a) * (R + 0.0007)];
        };
        B.quad(Q(i, x + w), Q(i, x - w), Q(i + 1, x - w), Q(i + 1, x + w));
      }
    };
  B.look(c, 7).tube([-half, ...hub], [half, ...hub], R, R, 72);
  for (const e of [1, -1]) B.look(tone(c, 0.75), 7).tube([e * half, ...hub], [e * (half + 0.004), ...hub], R * 0.985, R * 0.97, 60);
  [X[0], -X[0]].forEach((x, i) => {
    slot(x, 0.006, -0.62, 0.62);
    const L = new Shape();
    round(L.look('#9ba2a5', 1), 0.014, 0.085, 0.03, 0, R - 0.03, 0, 0.005, 2);
    round(L.look(grip, 0), 0.02, 0.05, 0.034, 0, R + 0.04, 0, 0.008, 2);
    L.look(grip, 0).tube([-0.0215, R + 0.094, -0.002], [0.0215, R + 0.094, -0.002], 0.0175, 0.0175, 26);
    round(L, 0.043, 0.024, 0.03, 0, R + 0.076, 0.003, 0.009, 2);
    const o = i ? -1 : 1;
    L.look('#1c1f21', 0)
      .tube([o * 0.0215, R + 0.094, -0.002], [o * 0.0235, R + 0.094, -0.002], 0.0085, 0.008, 16)
      .tube([0, R + 0.094, -0.0195], [0, R + 0.094, -0.0215], 0.0055, 0.005, 14);
    round(L.look('#3a3f42', 0), 0.012, 0.075, 0.012, 0, R + 0.01, 0.03, 0.004, 1);
    round(L.look(tone('#c9cac4', 0.95), 0), 0.036, 0.013, 0.03, 0, R + 0.074, 0.044, 0.005, 2);
    pit.lever(
      L,
      [x, hub[0] + R + 0.09, hub[1]],
      (m, c2) => {
        const v = sim.f.engines[i].lever ?? c2.throttle;
        m.makeRotationX(-0.42 + v * 0.95 - (c2.reverse ? 0.05 : 0)).setPosition(x, hub[0], hub[1]);
      },
      { tip: `推力桿 ${i + 1}：上下拖曳，或用 Shift／F`, drag: (d) => sim.do('thrust', d), r: 0.05, grab: 'thrust' },
    );
  });
  slot(X[1], 0.0045, -0.7, 0.68);
  {
    const L = new Shape();
    round(L.look('#a7adaf', 1), 0.007, 0.075, 0.018, 0, R - 0.02, 0, 0.003, 1);
    round(L.look(brake, 0), 0.024, 0.026, 0.034, -0.002, R + 0.048, 0, 0.009, 3);
    pit.lever(
      L,
      [X[1], hub[0] + R + 0.06, hub[1]],
      (m, k) => m.makeRotationX(0.58 - k.spoilers * 1.15 - (k.armed && !k.spoilers ? 0.13 : 0)).setPosition(X[1], ...hub),
      {
        tip: '減速板：點一下預位／解除，滾輪調整角度',
        act: () => sim.do('arm'),
        turn: (d) => sim.do('spoiler', -d * 0.25),
        id: 'spoilers',
        r: 0.045,
      },
    );
  }
  slot(-X[1], 0.0045, -0.7, 0.68);
  {
    const L = new Shape();
    round(L.look('#a7adaf', 1), 0.007, 0.075, 0.018, 0, R - 0.02, 0, 0.003, 1);
    round(L.look(flap, 0), 0.034, 0.018, 0.03, 0, R + 0.05, 0, 0.007, 3);
    pit.lever(
      L,
      [-X[1], hub[0] + R + 0.06, hub[1]],
      (m) => m.makeRotationX(0.58 - (sim.f.controls.flaps / last) * 1.15).setPosition(-X[1], ...hub),
      {
        tip: '襟翼手柄：滾輪或 X／Z 鍵，點一下放下一段',
        act: () => sim.do('flapsDown'),
        turn: (d) => sim.do(d > 0 ? 'flapsUp' : 'flapsDown'),
        id: 'flaps',
        r: 0.045,
      },
    );
  }
  curved(
    pit,
    -X[2] + 0.004,
    0.018,
    -0.68,
    0.66,
    R + 0.0009,
    hub,
    scale(
      pit.type.flapName.map((n, i) => [n, 0.04 + (i / last) * 0.92]),
      -1,
    ),
  );
  curved(
    pit,
    X[2] - 0.004,
    0.018,
    -0.68,
    0.66,
    R + 0.0009,
    hub,
    scale(
      [
        ['DOWN', 0.04],
        ['ARM', 0.15],
        ['FLT', 0.72],
        ['UP', 0.96],
      ],
      1,
    ),
  );
  if (!wide) {
    for (const e of [1, -1]) trimWheel(pit, e * (half + 0.017), hub[0] + 0.006, hub[1], R + 0.006, 0.01);
    for (const e of [1, -1])
      curved(pit, e * (half - 0.0085), 0.014, -0.1, 0.72, R + 0.0009, hub, (g, w, h) => {
        scale(
          Array.from({ length: 9 }, (_, i) => [i % 2 ? '' : String(i * 2), i / 8]),
          e,
        )(g, w, h);
        g.fillStyle = '#24a154';
        g.fillRect(e > 0 ? 0 : w - 34, h * 0.22, 34, h * 0.3);
      });
  }
  if (!cut) return; // fuel and parking brake are somewhere else
  // Fuel levers at the foot of the thrust levers
  [X[0], -X[0]].forEach((x, i) => {
    const L = new Shape();
    round(L.look('#8f979b', 1), 0.008, 0.05, 0.012, 0, 0.0, 0, 0.003, 1);
    round(L.look(wide ? '#17191b' : '#e2e3de', 0), 0.022, 0.018, 0.024, 0, 0.042, 0, 0.006, 2);
    const py = hub[0] + Math.cos(-0.92) * R,
      pz = hub[1] + Math.sin(-0.92) * R;
    pit.lever(L, [x, py + 0.045, pz - 0.02], (m) => m.makeRotationX(s.master[i] ? -0.45 : -1.05).setPosition(x, py, pz), {
      tip: `發動機 ${i + 1} 燃油開關`,
      act: () => sim.do('master', i),
      id: 'master' + i,
      r: 0.026,
    });
  });
  {
    const L = new Shape(),
      x = wide ? 0.06 : 0.058,
      py = hub[0] + Math.cos(-0.95) * R,
      pz = hub[1] + Math.sin(-0.95) * R;
    round(L.look('#8f979b', 1), 0.007, 0.03, 0.01, 0, 0, 0, 0.003, 1);
    round(L.look('#1a1d1f', 0), 0.03, 0.014, 0.016, 0, 0.026, 0, 0.005, 2);
    pit.lever(L, [x, py + 0.03, pz - 0.015], (m, c2) => m.makeRotationX(c2.park ? -1.35 : -0.7).setPosition(x, py, pz), {
      tip: '停機煞車',
      act: () => sim.do('park'),
      id: 'park',
      r: 0.024,
    });
  }
}
const DB = (P, x: number, y: number, w: number, get, c: string, a = {}) => P.lcd(x, y, w, 10.5, get, { c, size: 9, ...a });

/** Mode control panel; the 787 puts more keys and white figures on it. */
export function mcp(pit, P, big: boolean, knob = big ? '#5a6064' : '#b9bdbd') {
  const { sim, ap, turn, spd, hdg0, alt, vs } = pilot(pit),
    C = big ? '#f4f4ee' : '#ffb27a',
    bar = (f) => () => (f() ? ['▬▬', GREEN, '', ''] : ['', '', '', '']),
    K = (x: number, y: number, t: string, f, act, o?) =>
      P.key(x, y, big ? '' : t, big ? () => [f() ? '▬▬' : '', GREEN, t, WHITE] : bar(f), act, {
        w: big ? 17 : 13,
        h: big ? 15 : 9,
        ls: 2.5,
        ...o,
      }),
    kn = { c: knob };
  const course = (x: number) =>
    P.text(x, 7, 'COURSE', 2.7)
      .lcd(x, 16, 21, 10, () => String(Math.round((sim.arr?.hdg ?? sim.ap.ils?.hdg ?? 0) / DEG) || 53).padStart(3, '0'), { c: C, size: 9 })
      .knob(x, 44, 7.4, '', { ...kn, at: () => 0 });
  if (!big) {
    course(17);
    course(429);
  }
  if (!big) {
    P.toggle(
      45,
      40,
      'A/T ARM',
      () => ap.thr || ap.armedThr,
      () => sim.do('athr'),
      { id: 'athr', on: 'ARM', tip: '自動推力' },
    ).toggle(28, 57, '', () => true, null, { on: '', off: '' });
    K(
      66,
      55,
      'N1',
      () => ap.vert === 'CLB' && ap.thr,
      () => sim.do('altMode'),
    );
    K(
      87,
      55,
      'SPEED',
      () => ap.thr && ap.vert !== 'CLB',
      () => sim.do('athr'),
    );
    P.text(88, 7, 'IAS/MACH', 2.7);
    DB(P, 88, 16, 32, spd, C);
    P.knob(110, 38, 8.4, '', {
      ...kn,
      turn: turn('selSpd'),
      push: () => sim.do('managed'),
      at: () => ap.sel.spd * 0.2,
      tip: '速度：滾輪調整，點一下切換 VNAV 速度',
    });
    K(
      132,
      22,
      'VNAV',
      () => ap.managed,
      () => sim.do('managed'),
      { tip: 'VNAV' },
    );
    K(
      132,
      55,
      'LVL CHG',
      () => ap.vert === 'CLB' || ap.vert === 'DES',
      () => sim.do('altMode'),
      { id: undefined },
    );
    P.text(168, 7, 'HEADING', 2.7);
    DB(P, 168, 16, 25, hdg0, C);
    P.knob(168, 38, 8.4, '', {
      ...kn,
      turn: turn('selHdg'),
      push: () => sim.do('hdgMode'),
      at: () => ap.sel.hdg,
      sweep: [-60, 60],
      tip: '航向：滾輪調整，點一下使用 HDG SEL',
    });
    K(
      168,
      57,
      'HDG SEL',
      () => ap.lat === 'HDG',
      () => sim.do('hdgMode'),
    );
    K(
      197,
      18,
      'LNAV',
      () => ap.lat === 'NAV',
      () => sim.do('navMode'),
      { id: 'lnav' },
    );
    K(
      197,
      37,
      'VOR LOC',
      () => ap.loc || ap.lat === 'LOC',
      () => sim.do('loc'),
    );
    K(
      197,
      57,
      'APP',
      () => ap.gs || ap.appr,
      () => sim.do('appr'),
      { id: 'appr', tip: '進場：攔截左右定位台與下滑道' },
    );
    P.text(238, 7, 'ALTITUDE', 2.7);
    DB(P, 238, 16, 39, alt, C);
    P.knob(238, 38, 8.4, '', {
      ...kn,
      turn: turn('selAlt'),
      push: () => sim.do('altMode'),
      at: () => ap.sel.alt * 0.01,
      tip: '高度：滾輪調整',
    });
    K(
      225,
      57,
      'ALT HLD',
      () => ap.vert === 'ALT' && ap.on,
      () => sim.do('level'),
    );
    K(
      252,
      57,
      'V/S',
      () => ap.vert === 'VS',
      () => sim.do('selVs', 0),
    );
    P.text(292, 7, 'VERT SPEED', 2.7);
    DB(P, 292, 16, 39, vs, C);
    P.knob(292, 42, 8, '', {
      ...kn,
      dark: true,
      turn: turn('selVs'),
      push: () => sim.do('level'),
      at: () => ap.sel.vs * 0.2,
      tip: '升降率：滾輪調整，點一下改平',
    })
      .text(308, 32, 'DN', 2.4)
      .text(308, 53, 'UP', 2.4)
      .rule(322, 4, 322, 62);
    P.text(357, 6, 'A/P ENGAGE', 2.6);
    K(
      343,
      18,
      'CMD A',
      () => ap.on,
      () => sim.do('ap'),
      { id: 'ap', tip: '自動駕駛' },
    );
    K(
      371,
      18,
      'CMD B',
      () => ap.on && ap.appr,
      () => sim.do('ap'),
      { tip: '自動駕駛' },
    );
    K(343, 38, 'CWS A', () => false, null);
    K(371, 38, 'CWS B', () => false, null);
    P.key(
      357,
      57,
      '',
      () => ['', '', 'DISENGAGE', '#c9ccca'],
      () => sim.do('apOff'),
      { w: 48, h: 9, tip: '解除自動駕駛' },
    ).toggle(
      398,
      42,
      'F/D',
      () => ap.fd,
      () => (ap.fd = !ap.fd),
      { id: 'fd', tip: '飛行導引' },
    );
  } else {
    K(
      20,
      24,
      'A/P',
      () => ap.on,
      () => sim.do('ap'),
      { id: 'ap', tip: '自動駕駛' },
    );
    P.toggle(
      20,
      58,
      'F/D',
      () => ap.fd,
      () => (ap.fd = !ap.fd),
      { id: 'fd', tip: '飛行導引' },
    ).toggle(
      48,
      17,
      'A/T ARM',
      () => ap.thr || ap.armedThr,
      () => sim.do('athr'),
      { id: 'athr', on: '', off: '', tip: '自動推力' },
    );
    K(
      48,
      40,
      'CLB\nCON',
      () => ap.vert === 'CLB',
      () => sim.do('altMode'),
    );
    K(
      48,
      60,
      'A/T',
      () => ap.thr,
      () => sim.do('athr'),
    );
    P.text(82, 8, 'IAS ○ MACH', 2.7);
    DB(P, 82, 19, 32, spd, C);
    P.knob(82, 50, 10.5, '', {
      ...kn,
      turn: turn('selSpd'),
      push: () => sim.do('managed'),
      at: () => ap.sel.spd * 0.2,
      tip: '速度：滾輪調整，點一下切換 VNAV 速度',
    });
    K(
      114,
      18,
      'LNAV',
      () => ap.lat === 'NAV',
      () => sim.do('navMode'),
      { id: 'lnav' },
    );
    K(
      114,
      39,
      'VNAV',
      () => ap.managed,
      () => sim.do('managed'),
    );
    K(
      114,
      60,
      'FLCH',
      () => ap.vert === 'CLB' || ap.vert === 'DES',
      () => sim.do('altMode'),
    );
    P.text(156, 8, 'HDG ○ TRK', 2.7);
    DB(P, 156, 19, 32, hdg0, C);
    P.knob(156, 42, 9.4, '', {
      ...kn,
      turn: turn('selHdg'),
      push: () => sim.do('hdgMode'),
      at: () => ap.sel.hdg,
      sweep: [-60, 60],
      tip: '航向：滾輪調整，點一下使用 HDG SEL',
    });
    K(
      156,
      61,
      'HOLD',
      () => ap.lat === 'HDG',
      () => sim.do('hdgMode'),
      { h: 11 },
    );
    P.text(204, 8, 'V/S ○ FPA', 2.7);
    DB(P, 204, 19, 36, vs, C);
    P.knob(196, 45, 7.4, '', {
      ...kn,
      turn: turn('selVs'),
      push: () => sim.do('level'),
      at: () => ap.sel.vs * 0.2,
      tip: '升降率：滾輪調整，點一下改平',
    })
      .text(196, 33, 'DN', 2.3)
      .text(196, 57, 'UP', 2.3);
    K(
      219,
      58,
      'V/S',
      () => ap.vert === 'VS',
      () => sim.do('selVs', 0),
    );
    P.text(256, 8, 'ALTITUDE', 2.7);
    DB(P, 256, 19, 40, alt, C);
    P.knob(256, 42, 9.4, '', {
      ...kn,
      turn: turn('selAlt'),
      push: () => sim.do('altMode'),
      at: () => ap.sel.alt * 0.01,
      tip: '高度：滾輪調整',
    });
    K(
      256,
      61,
      'HOLD',
      () => ap.vert === 'ALT' && ap.on,
      () => sim.do('level'),
      { h: 11 },
    );
    K(
      292,
      24,
      'LOC',
      () => ap.loc || ap.lat === 'LOC',
      () => sim.do('loc'),
    );
    K(
      292,
      50,
      'APP',
      () => ap.gs || ap.appr,
      () => sim.do('appr'),
      { id: 'appr', tip: '進場：攔截左右定位台與下滑道' },
    );
    K(
      320,
      24,
      'A/P',
      () => ap.on && ap.appr,
      () => sim.do('ap'),
    );
    P.key(
      320,
      58,
      '',
      () => ['', '', 'DISENG', '#c9ccca'],
      () => sim.do('apOff'),
      { w: 19, h: 9, tip: '解除自動駕駛' },
    );
  }
}
/** The Boeing display control panel: minimums, altimeter setting, map mode and range. */
export function efis(pit, P, k: number, big: boolean, knob = big ? '#5a6064' : '#b9bdbd') {
  const { sim, ap, s } = pilot(pit),
    kn = { c: knob },
    lit = (f) => () => (f() ? ['▬▬', GREEN, '', ''] : ['', '', '', '']);
  P.text(26, 7, 'MINS', 2.7)
    .knob(26, 22, 7.6, '', {
      ...kn,
      at: () => 0,
      legends: [
        ['RADIO', -60],
        ['BARO', 60],
      ],
      ls: 2.2,
    })
    .key(54, 12, 'FPV', W0, null, { w: 10, h: 7, ls: 2.2 })
    .key(76, 12, 'MTRS', W0, null, { w: 10, h: 7, ls: 2.2 })
    .text(104, 7, 'BARO', 2.7)
    .knob(104, 22, 7.6, '', {
      ...kn,
      turn: (d) => sim.do('baro', -d),
      push: () => sim.do('std'),
      at: () => s.baro * 0.2,
      id: k > 0 ? 'baro' : undefined,
      legends: [
        ['IN', -60],
        ['HPA', 60],
      ],
      ls: 2.2,
      tip: '氣壓撥定：滾輪調整，點一下 STD',
    });
  P.knob(48, 43, 7.6, '', {
    ...kn,
    push: () => sim.do('ndMode'),
    turn: () => sim.do('ndMode'),
    at: () => (s.ndMode === 'ROSE' ? -0.7 : 0.35),
    legends: [
      ['APP', -70],
      ['VOR', -30],
      ['MAP', 20],
      ['PLN', 66],
    ],
    ls: 2.2,
    tip: '導航顯示模式',
  })
    .knob(84, 43, 7.6, '', {
      ...kn,
      turn: (d) => range(s, d),
      push: () => range(s, s.range >= 320 ? -9 : 1),
      at: () => (RANGE.indexOf(s.range) * 36 - 90) * DEG,
      legends: [
        ['10', -90],
        ['20', -54],
        ['40', -18],
        ['80', 18],
        ['160', 54],
        ['320', 90],
      ],
      ls: 2.2,
      tip: '導航顯示範圍',
    })
    .toggle(14, 45, 'VOR 1', () => true, null, { on: '', off: 'ADF 1' })
    .toggle(117, 45, 'VOR 2', () => true, null, { on: '', off: 'ADF 2' });
  [
    ['WXR', 'wxr'],
    ['STA', 'vor'],
    ['WPT', 'wpt'],
    ['ARPT', 'arpt'],
    ['DATA', 'cstr'],
    ['POS', 'ndb'],
    ['TERR', 'terr'],
  ].forEach(([t, f], i) =>
    P.key(
      14 + i * 17.2,
      64,
      t,
      lit(() => s[f]),
      () => (s[f] = !s[f]),
      { w: 11, h: 6, ls: 2.2, tip: `導航顯示器：${t}` },
    ),
  );
}
export const W0 = () => ['', '', '', ''];
export const clockFace = (g, m) => {
  const c = m.minuteOfDay,
    p = (n: number) => String(n | 0).padStart(2, '0');
  g.strokeStyle = g.fillStyle = '#f0f1ea';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 20px Arial';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * 6.2832;
    g.lineWidth = i % 5 ? 2 : 4;
    g.beginPath();
    g.moveTo(128 + Math.sin(a) * 118, 128 - Math.cos(a) * 118);
    g.lineTo(128 + Math.sin(a) * (i % 5 ? 111 : 106), 128 - Math.cos(a) * (i % 5 ? 111 : 106));
    g.stroke();
    if (!(i % 10)) g.fillText(i || 60, 128 + Math.sin(a) * 88, 128 - Math.cos(a) * 88);
  }
  g.fillStyle = '#ff9a62';
  g.font = '700 32px "B612 Mono", monospace';
  g.fillText(`${p((c / 60) % 24)}:${p(c % 60)}`, 128, 104);
  g.fillText(m.lap ? m.elapsed() : p(m.sys.minutes ?? 0), 128, 164);
  g.fillStyle = '#f0f1ea';
  g.font = '700 13px Arial';
  g.fillText('TIME', 128, 80);
  g.fillText(m.lap ? 'CHR' : 'ELAPSED', 128, 140);
  const a = ((m.time ?? 0) / 60) * 6.2832;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(128, 128);
  g.lineTo(128 + Math.sin(a) * 104, 128 - Math.cos(a) * 104);
  g.stroke();
};
export const flapFace = (g: CanvasRenderingContext2D, m) => {
  const q = m.f,
    n = q.type.flapName,
    ang = (i: number) => -2.75 + (i / (n.length - 1)) * 4.4;
  g.strokeStyle = g.fillStyle = '#f2f4f5';
  g.font = '700 25px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  n.forEach((t, i: number) => {
    const a = ang(i);
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(128 + Math.sin(a) * 118, 128 - Math.cos(a) * 118);
    g.lineTo(128 + Math.sin(a) * 102, 128 - Math.cos(a) * 102);
    g.stroke();
    g.fillText(t, 128 + Math.sin(a) * 80, 128 - Math.cos(a) * 80);
  });
  const a = ang(q.flap);
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(128, 128);
  g.lineTo(128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92);
  g.stroke();
  g.beginPath();
  g.arc(128, 128, 15, 0, 7);
  g.fill();
  g.font = '700 17px Arial';
  g.fillText('FLAPS', 60, 176);
};
export const dialFace =
  (marks: string[], get, unit: string, a0 = -2.4, a1 = 2.4) =>
  (g: CanvasRenderingContext2D, m) => {
    g.strokeStyle = g.fillStyle = '#f2f4f5';
    g.font = '700 24px Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const n = marks.length;
    marks.forEach((t, i) => {
      const a = a0 + ((a1 - a0) * i) / (n - 1);
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(128 + Math.sin(a) * 118, 128 - Math.cos(a) * 118);
      g.lineTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100);
      g.stroke();
      g.fillText(t, 128 + Math.sin(a) * 80, 128 - Math.cos(a) * 80);
    });
    g.font = '700 16px Arial';
    unit.split('\n').forEach((l, i) => g.fillText(l, 128, 166 + i * 18));
    const a = a0 + (a1 - a0) * clamp(get(m), 0, 1);
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(128 - Math.sin(a) * 20, 128 + Math.cos(a) * 20);
    g.lineTo(128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96);
    g.stroke();
  };
export const rmiFace = (g, m) => {
  const h = m.f.heading;
  g.save();
  g.translate(128, 128);
  g.rotate(-h);
  g.strokeStyle = g.fillStyle = '#f2f4f5';
  g.font = '700 22px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < 36; i++) {
    g.lineWidth = i % 3 ? 2.5 : 4;
    g.beginPath();
    g.moveTo(0, -112);
    g.lineTo(0, i % 3 ? -102 : -96);
    g.stroke();
    if (!(i % 3)) g.fillText({ 0: 'N', 9: 'E', 18: 'S', 27: 'W' }[i] ?? i, 0, -80);
    g.rotate(Math.PI / 18);
  }
  const a = m.ap.ils?.hdg ?? 0.9;
  g.rotate(a);
  g.lineWidth = 5;
  g.strokeStyle = '#ffd34a';
  g.beginPath();
  g.moveTo(0, 92);
  g.lineTo(0, -92);
  g.moveTo(-10, -72);
  g.lineTo(0, -92);
  g.lineTo(10, -72);
  g.stroke();
  g.restore();
  g.fillStyle = '#ff9a3a';
  g.beginPath();
  g.moveTo(128, 18);
  g.lineTo(120, 4);
  g.lineTo(136, 4);
  g.fill();
};

/** Control display unit with its keys. */
export function cdu(pit, P, x: number, y: number) {
  const sim = pit.sim,
    s = sim.sys,
    K = (
      a: number | string | number,
      b: number,
      t: string | string | number,
      act,
      o?: { w: number; h: number; tip: string; c?: any } | { w: number; h: number } | { w: number; h: number; tip: string | number },
    ) =>
      P.key(x + (a as any), y + b, '', () => [t, WHITE], act, {
        w: 15,
        h: 9.4,
        face: '#1a1d1f',
        tip: `飛行管理電腦：${(t as any).replace('\n', ' ')}`,
        ...o,
      });
  {
    const b = over(pit, P, x + 73, y + 62, 0.002);
    round(b.look('#4d5254', 0), 0.13, 0.108, 0.008, 0, -0.054, 0.002, 0.005, 2);
    b.pop();
  }
  const c = on(P, x + 73, y + 60);
  pit.screen(
    c.x,
    c.y + 0.004,
    c.z - 0.004,
    P.tilt,
    0.098,
    0.084,
    448,
    (g: CanvasRenderingContext2D, m, w: number, h: number) => {
      g.save();
      g.scale(w / 400, h / 340);
      I.mcdu(g, m);
      if (m.scratch) {
        g.fillStyle = '#fff';
        g.font = '600 18px "B612 Mono", monospace';
        g.textAlign = 'left';
        g.fillText(m.scratch, 12, 330);
      }
      g.restore();
    },
    { rate: 10, bezel: '#2a2e30' },
  );
  for (let i = 0; i < 6; i++)
    for (const a of [7, 139])
      K(a, 32 + i * 11.4, '–', () => sim.do('lsk', i), { w: 8, h: 6.4, tip: s.mcdu === 'F-PLN' ? '直飛這個航點' : '選擇' });
  const go = (p: string) => () => (s.mcdu = p),
    step = (d: number) => () =>
      (s.mcdu =
        instrumentsSystems.MCDU[
          (instrumentsSystems.MCDU.indexOf(s.mcdu ?? 'F-PLN') + d + instrumentsSystems.MCDU.length) % instrumentsSystems.MCDU.length
        ]);
  [
    ['INIT\nREF', 'INIT'],
    ['RTE', 'F-PLN'],
    ['CLB', 'PERF'],
    ['CRZ', 'PERF'],
    ['DES', 'PERF'],
  ].forEach(([t, p], i) => K(19 + i * 19.6, 124, t, go(p)));
  [
    ['MENU', 'DATA'],
    ['LEGS', 'F-PLN'],
    ['DEP\nARR', 'F-PLN'],
    ['HOLD', 'RAD'],
    ['PROG', 'PROG'],
  ].forEach(([t, p], i) => K(19 + i * 19.6, 137, t, go(p)));
  K(132, 137, 'EXEC', () => sim.do('lsk', 0), { w: 16, h: 9 });
  K(19, 150, 'N1\nLIMIT', go('PERF'));
  K(38.6, 150, 'FIX', go('RAD'));
  K(19, 163, 'PREV\nPAGE', step(-1));
  K(38.6, 163, 'NEXT\nPAGE', step(1));
  [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].forEach((t, i) =>
    K(63 + (i % 5) * 16.6, 151 + ((i / 5) | 0) * 13.2, t, () => sim.do('scratch', t), { w: 11, h: 10, tip: t }),
  );
  [
    ['SP', 79.6, ' '],
    ['DEL', 96.2, null],
    ['/', 112.8, '/'],
    ['CLR', 129.4, null],
  ].forEach(([t, a, q]) => K(a, 217, t, () => sim.do('scratch', q), { w: 12.5, h: 10, tip: t === 'CLR' ? '清除' : t }));
  [...'123456789.0'].concat('±').forEach((t, i) =>
    P.key(
      x + 13 + (i % 3) * 14.4,
      y + 177 + ((i / 3) | 0) * 13.2,
      '',
      () => ['', '', t, WHITE],
      () => sim.do('scratch', t),
      { round: true, w: 10.5, h: 10.5, tip: t },
    ),
  );
}
