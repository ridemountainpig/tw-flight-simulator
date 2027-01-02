// The electronic flight bag beside the pilot, and the trip page the seats in the cabin show as well.
import { KT, clamp } from '../core/core';
import { tr } from '../core/lang';
import { faults } from '../play/faults';
import { landing, takeoff } from '../flight/performance';

type G2 = CanvasRenderingContext2D;
type Write = (t: string, x: number, y: number, s: number, c?: string, a?: CanvasTextAlign, b?: number) => void;
/** A place on the display that can be pressed, in pixels of its canvas. */
export interface Hot {
  x: number;
  y: number;
  w: number;
  h: number;
  /** k: how far along the place it was pressed, 0 to 1. */
  run: (k: number) => void;
}
type Zone = (x: number, y: number, w: number, h: number, run: Hot['run']) => void;
interface Page {
  g: G2;
  /** The simulator. */
  m;
  H: number;
  T: Write;
  zone: Zone;
}
const FACE = '"B612", Arial, sans-serif',
  W = 640,
  TOP = 104,
  INK = '#e9eef2',
  SOFT = '#8fa9bd',
  CARD = '#152230',
  LINE = '#4fc3ff',
  GOOD = '#4fd18b',
  WARN = '#ffb545',
  BAD = '#ff6b5e';
const hot = new WeakMap<object, Hot[]>();
/** What there is to press at a point of a display, given as a share of its width and height from the top left. */
export function touch(cv: HTMLCanvasElement, u: number, v: number): Hot & { k: number } {
  const x = u * cv.width,
    y = v * cv.height,
    z = hot.get(cv)?.find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
  return z ? { ...z, k: (x - z.x) / z.w } : null;
}
const clockText = (m) => `${String(((m.minuteOfDay / 60) | 0) % 24).padStart(2, '0')}:${String((m.minuteOfDay % 60) | 0).padStart(2, '0')}`,
  num = (v: number) => Math.round(v).toLocaleString('en-US');

/** The electronic flight bag beside the pilot; with `seat`, the trip page of a screen in the cabin. */
export function tablet(g: G2, m, w: number, h: number, seat?: boolean) {
  const k = w / W;
  g.save();
  g.scale(k, k);
  const H = h / k,
    T: Write = (t, x, y, s, c = INK, a = 'left', b = 600) => {
      g.font = `${b} ${s}px ${FACE}`;
      g.textAlign = a;
      g.textBaseline = 'middle';
      g.fillStyle = c;
      g.fillText(t, x, y);
    };
  g.fillStyle = '#0e1620';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#16344f';
  g.fillRect(0, 0, W, 50);
  T(seat ? tr('航程') : 'EFB', 16, 26, 22, '#7fd0ff', 'left', 700);
  T(m.callsign ?? '', 90, 26, 22);
  T(clockText(m), W - 16, 26, 22, '#cfe9ff', 'right');
  if (seat) trip(g, m, T, H);
  else {
    const list: Hot[] = [],
      o = g.getTransform();
    hot.set(g.canvas, list);
    const p: Page = {
        g,
        m,
        H,
        T,
        zone: (x, y, w, h, run) => list.push({ x: o.a * x + o.e, y: o.d * y + o.f, w: o.a * w, h: o.d * h, run }),
      },
      now = (m.efb ??= { page: 'trip' });
    PAGES().forEach(([id, name], i) => {
      const on = now.page === id;
      g.fillStyle = on ? '#0e1620' : '#122a40';
      g.fillRect(i * 128, 50, 128, 42);
      if (on) {
        g.fillStyle = LINE;
        g.fillRect(i * 128, 50, 128, 4);
      }
      fit(p, name, i * 128 + 64, 72, 20, 116, on ? '#fff' : SOFT);
      p.zone(i * 128, 46, 128, 48, () => (now.page = id));
    });
    if (now.page === 'trip') {
      g.save();
      g.translate(0, 42);
      trip(g, m, T, H - 42);
      g.restore();
    } else ({ speed, ground, load, fault })[now.page as string](p);
  }
  g.restore();
}
const PAGES = () => [
  ['trip', tr('航程')],
  ['speed', tr('性能')],
  ['ground', tr('地勤')],
  ['load', tr('載重')],
  ['fault', tr('故障')],
];

/** Text made smaller until it fits. */
function fit({ g, T }: Page, t: string, x: number, y: number, s: number, room: number, c = INK, a: CanvasTextAlign = 'center') {
  g.font = `600 ${s}px ${FACE}`;
  const w = g.measureText(t).width;
  T(t, x, y, w > room ? Math.max(10, (s * room) / w) : s, c, a);
}
function card(p: Page, x: number, y: number, w: number, h: number, c = CARD) {
  p.g.fillStyle = c;
  p.g.beginPath();
  p.g.roundRect(x, y, w, h, 8);
  p.g.fill();
}
function key(
  p: Page,
  x: number,
  y: number,
  w: number,
  h: number,
  t: string,
  run: Hot['run'],
  o: { on?: boolean; c?: string; note?: string } = {},
) {
  card(p, x, y, w, h, o.on ? (o.c ?? '#1f6f9f') : '#24394c');
  fit(p, t, x + w / 2, y + h / 2 - (o.note ? 9 : 0), 20, w - 16, '#fff');
  if (o.note) fit(p, o.note, x + w / 2, y + h - 15, 14, w - 16, o.on ? '#d7f0ff' : SOFT);
  if (run) p.zone(x, y, w, h, run);
}
function value(p: Page, x: number, y: number, name: string, v: string, c = INK, w = 190) {
  card(p, x, y, w, 66);
  fit(p, name, x + 12, y + 17, 15, w - 24, SOFT, 'left');
  fit(p, v, x + 12, y + 45, 25, w - 24, c, 'left');
}
/** One bar against a limit, with ticks. */
function bar(p: Page, x: number, y: number, w: number, k: number, c: string, h = 14) {
  card(p, x, y, w, h, '#0a141d');
  if (k > 0) card(p, x, y, Math.max(h, w * Math.min(1, k)), h, c);
}
const say = (p: Page, t: string, y: number, c = SOFT) => fit(p, t, 22, y, 18, 594, c, 'left');

/** Speeds and the runway needed, for the runway in use or any other of that airport. */
function speed(p: Page) {
  const { m, T } = p,
    f = m.f,
    q = m.efb,
    land = q.land ?? !f.onGround,
    own = land ? (m.arr ?? m.dep) : m.dep,
    data = [m.airport?.d, m.dest].find((d) => d && d.icao === own?.airport),
    ends = data?.ends ?? (own ? [own] : []),
    end = ends.find((e) => e.name === q.end && e.airport === own?.airport) ?? own;
  key(p, 22, TOP, 120, 44, tr('起飛'), () => ((q.land = false), (q.end = null)), { on: !land });
  key(p, 150, TOP, 120, 44, tr('降落'), () => ((q.land = true), (q.end = null)), { on: land });
  if (!end) return say(p, tr('還沒有選跑道'), 190);
  key(p, 286, TOP, 330, 44, `${end.airport} ${tr('跑道')} ${end.name}  ›`, () => {
    q.end = ends[(ends.indexOf(end) + 1) % ends.length].name;
  });
  const slick = m.world.slick ?? 0,
    r = (land ? landing : takeoff)(f, end, m.weather, slick),
    v = f.speeds(),
    kt = (a: number) => (a ? `${Math.round(a / KT)} kt` : '--'),
    over = f.mass > (land ? f.type.maxLand : f.type.maxTake),
    H = Math.round(r.head),
    X = Math.round(Math.abs(r.cross));
  value(p, 22, 156, tr('總重'), `${num(f.mass)} kg`, over ? BAD : INK);
  value(p, 224, 156, H < 0 ? tr('順風、側風') : tr('頂風、側風'), `${Math.abs(H)} / ${X} kt`, H < -10 || X > 30 ? WARN : INK);
  value(p, 426, 156, tr('道面'), r.wet ? tr('濕') : tr('乾'), r.wet ? WARN : INK);
  if (land) {
    value(p, 22, 230, 'VREF', kt(v.ref));
    value(p, 224, 230, tr('進場速度'), kt(v.ref + 5 * KT));
    value(p, 426, 230, tr('襟翼'), f.type.flapName.at(-1) ?? '--');
  } else {
    value(p, 22, 230, v.v1 ? 'V1' : tr('襟翼'), v.v1 ? kt(v.v1) : (f.type.flapName[f.type.flapTake] ?? '--'));
    value(p, 224, 230, 'VR', kt(v.vr));
    value(p, 426, 230, 'V2', kt(v.v2));
  }
  const line = (y: number, name: string, need: number) => {
    const k = need / r.have,
      c = k > 1 ? BAD : k > 0.85 ? WARN : GOOD;
    fit(p, name, 22, y, 18, 330, INK, 'left');
    T(need > 9e4 ? '--' : `${num(need)} m`, 616, y, 20, c, 'right');
    bar(p, 22, y + 14, 594, k, c);
  };
  line(320, land ? tr('從跑道頭到停住') : tr('全部發動機起飛到離地 35 呎'), r.need);
  if (r.stop) line(368, tr('到 V1 放棄起飛，停住'), r.stop);
  const need = Math.max(r.need, r.stop);
  T(tr`跑道 ${num(r.have)} 公尺`, 22, 424, 18, SOFT);
  fit(
    p,
    over ? tr('超過重量限制') : need > r.have ? tr('跑道不夠長') : tr`還剩 ${num(r.have - need)} 公尺`,
    616,
    424,
    22,
    340,
    over || need > r.have ? BAD : GOOD,
    'right',
  );
  if (p.H > 500) say(p, tr('模擬器估算，不能用於真實飛行'), 458);
}

function ground(p: Page) {
  const s = p.m,
    f = s.f,
    q = s.ground;
  if (!f.onGround || f.gs > 1) return say(p, tr('停妥後才能呼叫地勤。'), 130);
  const C: [string, string][] = [
      ['gpu', tr('地面電源車')],
      ['fuel', tr('加油車')],
      ['catering', tr('空廚車')],
      ['loader', tr('行李輸送帶')],
      ['stairs', tr('登機梯')],
      ['bus', tr('接駁巴士')],
    ],
    L = C.map(([k, n]) => ({
      n,
      on: q.has(k),
      note: q.ready(k) ? tr('已就位') : q.has(k) ? tr('正在過來') : tr('呼叫'),
      run: () => s.ui.on('crew', k),
    }));
  if (s.airport?.bridges.some((b) => b.s === s.stand)) {
    const on = q.docked > 0.5;
    L.push({ n: tr('空橋'), on, note: on ? tr('已靠接') : tr('呼叫'), run: () => s.ui.on('bridge') });
  }
  L.forEach((a, i) => key(p, 22 + (i % 2) * 302, TOP + ((i / 2) | 0) * 62, 292, 54, a.n, a.run, a));
  if (s.rollsOut) return;
  const y = TOP + 4 * 62 + 14;
  T0(p, tr('後推'), y);
  if (q.push) key(p, 22, y + 16, 594, 54, tr('停止後推'), () => s.ui.on('push', 'stop'), { on: true });
  else
    (
      [
        [tr('機頭朝左'), -1],
        [tr('直接後推'), 0],
        [tr('機頭朝右'), 1],
      ] as [string, number][]
    ).forEach(([n, v], i) => key(p, 22 + i * 202, y + 16, 190, 54, n, () => s.ui.on('push', v)));
}
const T0 = (p: Page, t: string, y: number) => fit(p, t, 22, y, 16, 594, SOFT, 'left');

function load(p: Page) {
  const f = p.m.f,
    A = f.type,
    still = f.onGround && f.gs < 1,
    nice = (v: number) => {
      const e = 10 ** Math.floor(Math.log10(v));
      return Math.max(1, Math.round(v / e) * e);
    };
  const row = (y: number, name: string, id: 'fuel' | 'payload', most: number) => {
    const d = nice(most / 40),
      set = (v: number) => (f[id] = clamp(Math.round(v / d) * d, 0, most));
    fit(p, name, 22, y, 18, 300, INK, 'left');
    p.T(`${num(f[id])} kg`, 616, y, 24, INK, 'right');
    const x = still ? 92 : 22,
      w = still ? 454 : 594;
    bar(p, x, y + 30, w, f[id] / most, LINE, 18);
    if (!still) return;
    key(p, 22, y + 16, 58, 46, '−', () => set(f[id] - d));
    key(p, 558, y + 16, 58, 46, '+', () => set(f[id] + d));
    p.zone(x, y + 16, w, 46, (k) => set(k * most));
  };
  row(120, tr('燃油'), 'fuel', A.fuelMax);
  row(208, tr('乘客與貨物'), 'payload', A.maxTake - A.empty);
  const c = f.mass > A.maxTake ? BAD : f.mass > A.maxLand ? WARN : GOOD,
    x = (v: number) => 22 + (594 * v) / (A.maxTake * 1.08);
  fit(p, tr('總重'), 22, 304, 18, 300, INK, 'left');
  p.T(`${num(f.mass)} kg`, 616, 304, 24, c, 'right');
  bar(p, 22, 326, 594, f.mass / (A.maxTake * 1.08), c, 22);
  for (const [v, n, y] of [
    [A.maxLand, tr('最大落地'), 366],
    [A.maxTake, tr('最大起飛'), 390],
  ] as [number, string, number][]) {
    p.g.fillStyle = '#fff';
    p.g.fillRect(x(v) - 1, 320, 2, 34);
    fit(p, `${n} ${num(v)}`, x(v), y, 15, 230, SOFT, 'right');
  }
  fit(
    p,
    f.mass > A.maxTake ? tr('超過最大起飛重量') : f.mass > A.maxLand ? tr('高於最大落地重量') : tr('在限制內'),
    22,
    424,
    18,
    246,
    c,
    'left',
  );
  const worn = f.worn ?? 0,
    c1 = worn > 0.85 ? BAD : worn > 0.6 ? WARN : GOOD;
  if (!f.type.skids && !f.type.heli) {
    fit(p, tr`煞車片剩 ${Math.round((1 - worn) * 100)}%`, 280, 424, 18, 190, c1, 'left');
    if (still && worn > 0.02) key(p, 486, 406, 130, 40, tr('更換煞車'), () => ((f.worn = 0), p.m.keeper.keep()));
  }
  if (!still) say(p, tr('停妥後才能調整'), 452);
}

function fault(p: Page) {
  const s = p.m,
    f = s.f,
    F = faults(f),
    n = F.length > 8 ? 3 : 2,
    w = n > 2 ? 190 : 292,
    rows = Math.ceil(F.length / n),
    h = Math.min(54, 250 / rows - 8);
  F.forEach(([k, name], i) =>
    key(p, 22 + (i % n) * (w + (n > 2 ? 12 : 10)), TOP + ((i / n) | 0) * (h + 8), w, h, name, () => s.ui.on('fail', k), {
      on: s.sys.fail[k],
      c: '#a33a32',
    }),
  );
  const y = TOP + rows * (h + 8) + 14,
    L: [string, string][] = [
      ['birds', tr('鳥擊')],
      ['surprise', tr('60 秒內隨機故障')],
      ['repair', tr('全部修好')],
    ];
  if (s.sys.fail.gear && !f.onGround && f.gear < 0.95) L.unshift(['gearAlt', tr('重力放輪')]);
  const q = (594 - (L.length - 1) * 10) / L.length;
  L.forEach(([a, t], i) =>
    key(p, 22 + i * (q + 10), y, q, 50, t, () => s.ui.on(a), { on: a === 'gearAlt' || (a === 'surprise' && s.surprise > 0) }),
  );
}

/** Where the aircraft is on its way, the weather and the route. */
function trip(g: G2, m, T: Write, H: number) {
  const { f, plan } = m;
  const from = plan?.from?.icao ?? '----',
    to = plan?.to?.icao ?? '----';
  T(from, 22, 92, 44, '#ffffff', 'left', 700);
  T(to, W - 22, 92, 44, '#ffffff', 'right', 700);
  const left = plan ? plan.left(f) : 0,
    all = Math.max(1, plan?.length ?? 1),
    t = Math.min(1, Math.max(0, 1 - left / all));
  g.strokeStyle = '#365a78';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(170, 92);
  g.lineTo(W - 170, 92);
  g.stroke();
  g.strokeStyle = '#4fc3ff';
  g.beginPath();
  g.moveTo(170, 92);
  g.lineTo(170 + (W - 340) * t, 92);
  g.stroke();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(170 + (W - 340) * t, 92, 9, 0, 7);
  g.fill();
  const cell = (x: number, y: number, n: string, v: string) => {
    g.fillStyle = '#152230';
    g.beginPath();
    g.roundRect(x, y, 190, 66, 8);
    g.fill();
    T(n, x + 12, y + 17, 15, '#8fa9bd');
    T(v, x + 12, y + 45, 25);
  };
  const gs = Math.max(f.gs, 60),
    min = left / gs / 60;
  cell(22, 130, tr('剩餘距離'), `${(left / 1852).toFixed(0)} NM`);
  cell(224, 130, tr('預計剩餘'), `${Math.floor(min / 60)}:${String(Math.floor(min % 60)).padStart(2, '0')}`);
  cell(426, 130, tr('油量'), `${Math.round(f.fuel).toLocaleString()} kg`);
  const wx = m.weather;
  cell(22, 206, tr('風'), `${String(Math.round(wx.from)).padStart(3, '0')}° / ${Math.round(wx.wind)} kt`);
  cell(224, 206, tr('氣壓'), `${m.sys.baro} hPa`);
  cell(426, 206, tr('目的地跑道'), m.arr?.name ?? '--');
  g.save();
  g.beginPath();
  g.roundRect(22, 284, 594, H - 300, 8);
  g.clip();
  g.fillStyle = '#0a1a26';
  g.fillRect(22, 284, 594, H - 300);
  if (plan?.points?.length) {
    const q = [plan.origin, ...plan.points.map((p) => [p.x, p.z]), [f.p[0], f.p[2]]],
      xs = q.map((p) => p[0]),
      zs = q.map((p) => p[1]),
      x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      z0 = Math.min(...zs),
      z1 = Math.max(...zs),
      s = Math.min(540 / Math.max(1, x1 - x0), (H - 344) / Math.max(1, z1 - z0)),
      X = (x: number) => 319 + (x - (x0 + x1) / 2) * s,
      Y = (z: number) => 284 + (H - 300) / 2 + (z - (z0 + z1) / 2) * s;
    g.strokeStyle = '#ff70f0';
    g.lineWidth = 3;
    g.beginPath();
    q.slice(0, -1).forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, X(p[0]), Y(p[1])));
    g.stroke();
    for (const p of plan.points) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(X(p.x), Y(p.z), 3.5, 0, 7);
      g.fill();
    }
    g.save();
    g.translate(X(f.p[0]), Y(f.p[2]));
    g.rotate(f.heading);
    g.fillStyle = '#ffd23a';
    g.beginPath();
    g.moveTo(0, -13);
    g.lineTo(9, 10);
    g.lineTo(0, 5);
    g.lineTo(-9, 10);
    g.fill();
    g.restore();
  }
  g.restore();
}
