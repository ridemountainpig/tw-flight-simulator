// Things to do: landing challenges, lessons, jobs, the preflight walk, replay and the logbook.
import { DEG, KT, FT, NM, clamp, angle } from '../core/core';
import { AIRPORTS } from '../world/airport';
import { rotate, type Flight } from '../flight/physics';
import type { AircraftType, AirportInfo } from '../core/domain';
import { seen, type Plane, type Seen } from '../world/traffic';
import type { Sim } from '../main';
import { tr } from '../core/lang';
const hyp = Math.hypot;
export const save = {
  get(k: string, d?) {
    try {
      return JSON.parse(localStorage.getItem('tw-sim-' + k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k: string, v) {
    try {
      localStorage.setItem('tw-sim-' + k, JSON.stringify(v));
    } catch {
      /* private window */
    }
  },
};

// ---------- landing challenges ----------
export const CHALLENGES = [
  {
    id: 'c1',
    group: tr('知名機場'),
    name: tr('桃園午後'),
    text: tr('A320，晴朗微風，最容易上手的一題。'),
    type: 'A320',
    at: 'RCTP',
    end: 0,
    weather: 1,
    wind: 6,
    from: 20,
    gust: 0,
    hour: 15.5,
    dist: 9,
  },
  {
    id: 'c2',
    group: tr('知名機場'),
    name: tr('松山城市進場'),
    text: tr('B737，低空飛越台北市區。'),
    type: 'B737',
    at: 'RCSS',
    end: 0,
    weather: 2,
    wind: 9,
    from: 70,
    gust: 3,
    hour: 9,
    dist: 10,
  },
  {
    id: 'c3',
    group: tr('知名機場'),
    name: tr('花蓮山海之間'),
    text: tr('A320，一邊是中央山脈，一邊是太平洋。'),
    type: 'A320',
    at: 'RCYU',
    end: 1,
    weather: 2,
    wind: 12,
    from: 100,
    gust: 5,
    hour: 7,
    dist: 10,
  },
  {
    id: 'c4',
    group: tr('強風'),
    name: tr('澎湖東北季風'),
    text: tr('B737，側風 28 節加陣風。'),
    type: 'B737',
    at: 'RCQC',
    end: 0,
    weather: 3,
    wind: 28,
    from: 75,
    gust: 10,
    hour: 11,
    dist: 9,
  },
  {
    id: 'c5',
    group: tr('強風'),
    name: tr('台東小飛機'),
    text: tr('賽斯納 172，側風 15 節。'),
    type: 'C172',
    at: 'RCFN',
    end: 0,
    weather: 1,
    wind: 15,
    from: 95,
    gust: 6,
    hour: 16.8,
    dist: 4.5,
  },
  {
    id: 'c6',
    group: tr('強風'),
    name: tr('巨人遇上陣風'),
    text: tr('A380 在桃園，雷雨、陣風、跑道濕滑。'),
    type: 'A380',
    at: 'RCTP',
    end: 1,
    weather: 5,
    wind: 22,
    from: 55,
    gust: 12,
    hour: 17,
    dist: 12,
  },
  {
    id: 'c7',
    group: tr('低能見度'),
    name: tr('高雄夜雨'),
    text: tr('B787，夜間下雨，靠跑道燈光降落。'),
    type: 'B787',
    at: 'RCKH',
    end: 0,
    weather: 4,
    wind: 14,
    from: 60,
    gust: 4,
    hour: 21,
    dist: 11,
  },
  {
    id: 'c8',
    group: tr('低能見度'),
    name: tr('台中濃霧'),
    text: tr('A350，能見度很差，只能相信儀表。'),
    type: 'A350',
    at: 'RCMQ',
    end: 1,
    weather: 6,
    wind: 4,
    from: 350,
    gust: 0,
    hour: 6.4,
    dist: 11,
  },
  {
    id: 'c9',
    group: tr('緊急狀況'),
    name: tr('單發失效'),
    text: tr('A320 左發動機停車，降落台南。'),
    type: 'A320',
    at: 'RCNN',
    end: 0,
    weather: 2,
    wind: 10,
    from: 20,
    gust: 3,
    hour: 14,
    dist: 12,
    fail: ['engine1'],
  },
];
/** Marks a landing out of 100, with the parts it is made of. */
export function grade(f: Flight, end) {
  const t = f.touch,
    dx = t.x - end.x,
    dz = t.z - end.z,
    along = dx * end.f.dx + dz * end.f.dz - end.off /* from the landing threshold */,
    off = Math.abs(-dx * end.f.dz + dz * end.f.dx),
    on = off < end.w / 2 && along > -20 - end.off && along < end.len - end.off,
    ideal = f.type.heli ? clamp(along, 60, 900) : f.type.prop ? 220 : 400,
    stop = (f.p[0] - end.x) * end.f.dx + (f.p[2] - end.z) * end.f.dz,
    best = f.type.prop || f.type.heli ? 60 : 130;
  const parts = [
    [tr('著陸率'), clamp(1.12 - Math.max(0, t.fpm - best) / (f.type.prop ? 420 : 560), 0, 1), 35, tr`${t.fpm} 呎／分`],
    [tr('對準中線'), clamp(1.05 - off / 14, 0, 1), 25, tr`偏 ${off.toFixed(1)} 公尺`],
    [
      tr('著陸點'),
      clamp(1.1 - Math.abs(along - ideal) / 650, 0, 1),
      20,
      along < 0 ? tr`跑道頭前 ${Math.round(-along)} 公尺` : tr`跑道頭後 ${Math.round(along)} 公尺`,
    ],
    [
      tr('姿態'),
      clamp(1.1 - Math.abs(t.bank) / DEG / 7 - Math.abs(t.drift ?? 0) / DEG / 14 - (f.scraped ? 1 : 0), 0, 1),
      10,
      tr`坡度 ${Math.abs(t.bank / DEG).toFixed(1)}°`,
    ],
    [
      f.type.heli || f.bounces ? tr('著地') : tr('跑道餘長'),
      stop < end.len && !f.bounces ? 1 : stop < end.len ? 0.5 : 0,
      10,
      f.bounces ? tr`彈跳 ${f.bounces} 次` : tr`剩 ${Math.max(0, Math.round(end.len - stop))} 公尺`,
    ],
  ];
  const score = f.crashed || !on ? 0 : Math.round(parts.reduce((a, p) => a + (p[1] as any) * (p[2] as any), 0));
  return {
    score,
    parts,
    along,
    off,
    letter: score >= 90 ? 'S' : score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : score > 0 ? 'D' : 'F',
    on,
  };
}

// ---------- lessons ----------
const hold = (m, key: string, ok: boolean, need: number, s: Sim) => {
  m[key] = ok ? (m[key] ?? 0) + s.dt : 0;
  return m[key] > need;
};
export const LESSONS = [
  {
    id: 'l1',
    name: tr('1. 基本操控'),
    type: 'C172',
    at: 'RCKH',
    start: 'air',
    text: tr('認識爬升、下降、轉彎和配平。'),
    steps: [
      [
        tr('推機頭或拉機頭，讓飛機保持在 3,000 呎上下 150 呎，維持 6 秒。'),
        (m, s: Sim) => hold(m, 'a', Math.abs(s.f.altitude / FT - 3000) < 150 && Math.abs(s.f.v[1]) < 2.5, 6, s),
      ],
      [
        tr('向右轉，坡度保持 15 到 30 度，持續 6 秒。按 D 帶坡度，再放開。'),
        (m, s: Sim) => hold(m, 'b', s.f.bank / DEG > 15 && s.f.bank / DEG < 32, 6, s),
      ],
      [
        tr('改平機翼，航向轉到 090 正負 8 度。'),
        (m, s: Sim) => hold(m, 'c', Math.abs(angle(s.f.heading - Math.PI / 2)) < 8 * DEG && Math.abs(s.f.bank) < 6 * DEG, 3, s),
      ],
      [tr('油門推滿，爬升到 3,500 呎。'), (m, s: Sim) => s.f.altitude / FT > 3480],
      [tr('收油門，放一段襟翼（X），減速到 80 節以下。'), (m, s: Sim) => s.f.controls.flaps >= 1 && s.f.ias / KT < 80],
    ],
  },
  {
    id: 'l2',
    name: tr('2. 起飛'),
    type: 'C172',
    at: 'RCFN',
    start: 'runway',
    text: tr('從跑道起飛並保持 70 到 85 節爬升。'),
    begin: (s) => (s.f.controls.flaps = s.f.flap = 0),
    steps: [
      [tr('放一段襟翼（X），放開停機煞車（K）。'), (m, s: Sim) => s.f.controls.flaps === 1 && !s.f.controls.park],
      [tr('油門推滿（Shift），用 Q、E 保持在中線上，加速到 55 節。'), (m, s: Sim) => s.f.ias / KT > 55],
      [tr('輕輕拉機頭（S），離開地面。'), (m, s: Sim) => !s.f.onGround && s.f.agl > 8],
      [tr('保持 65 到 95 節，爬升到離地 1,000 呎。'), (m, s: Sim) => s.f.agl / FT > 1000 && s.f.ias / KT > 60],
      [tr('收起襟翼（Z）。'), (m, s: Sim) => s.f.controls.flaps === 0],
    ],
  },
  {
    id: 'l3',
    name: tr('3. 目視降落'),
    type: 'C172',
    at: 'RCFN',
    start: 'final',
    text: tr('跟著 PAPI 燈，把飛機降在跑道上。'),
    steps: [
      [tr('襟翼放到 30（X），也就是全部放下，速度維持 60 到 75 節。'), (m, s: Sim) => s.f.controls.flaps === 3 && s.f.ias / KT < 78],
      [tr('看跑道左側的 PAPI 燈，保持兩白兩紅，下降到離地 200 呎。'), (m, s: Sim) => s.f.agl / FT < 200],
      [tr('對準跑道，收油門，輕輕拉平，讓主輪先著地。'), (m, s: Sim) => !!s.f.touch],
      [tr('按住空白鍵煞車，停下來。'), (m, s: Sim) => s.f.onGround && s.f.gs < 1.5],
    ],
  },
  {
    id: 'l4',
    name: tr('4. 客機冷艙啟動'),
    type: 'A320',
    at: 'RCSS',
    start: 'cold',
    text: tr('從一片漆黑的駕駛艙開始，發動 A320。'),
    steps: [
      [tr('抬頭看頂板（按 4），打開 BAT 1。'), (m, s: Sim) => s.sys.bat],
      [tr('按下 EXT PWR 接上地面電源。'), (m, s: Sim) => s.sys.ac],
      [tr('把 IR 旋鈕轉到 NAV。'), (m, s: Sim) => s.sys.irsOn],
      [tr('按 APU MASTER SW，再按 START，等到 AVAIL 亮起。'), (m, s: Sim) => s.sys.apu > 0.95],
      [tr('打開 APU BLEED。'), (m, s: Sim) => s.sys.apuBleed],
      [tr('打開所有燃油泵。'), (m, s: Sim) => s.sys.pumps.every(Boolean)],
      [tr('看中央台（按 5），把 ENG MODE 轉到 IGN/START。'), (m, s: Sim) => s.sys.mode === 1],
      [tr('打開 ENG MASTER 1，等 N2 穩定。'), (m, s: Sim) => s.f.engines[0].run],
      [tr('打開 ENG MASTER 2。'), (m, s: Sim) => s.f.engines[1].run],
    ],
  },
  {
    id: 'l5',
    name: tr('5. ILS 自動降落'),
    type: 'A320',
    at: 'RCTP',
    start: 'ils',
    text: tr('用 FCU 攔截左右定位台與下滑道。'),
    steps: [
      [tr('開啟自動駕駛（T）和自動推力。'), (m, s: Sim) => s.ap.on],
      [tr('按 FCU 上的 APPR（鍵盤 L）。'), (m, s: Sim) => s.ap.gs || s.ap.appr],
      [tr('等定位台攔截成功，PFD 上出現 LOC。'), (m, s: Sim) => s.ap.lat === 'LOC'],
      [tr('放起落架（G），襟翼放到 FULL（X）。'), (m, s: Sim) => s.f.gear > 0.95 && s.f.controls.flaps === 4],
      [tr('讓飛機自動降落，速度低於 50 節後解除自動駕駛（T）。'), (m, s: Sim) => !!s.f.touch && s.f.gs < 25 && !s.ap.on],
    ],
  },
  {
    id: 'l6',
    name: tr('6. 發動機失效'),
    type: 'A320',
    at: 'RCKH',
    start: 'ils',
    text: tr('一具發動機停車，保持方向並降落。'),
    begin: (s) => (s.sys.fail.engine1 = true),
    steps: [
      [tr('用方向舵（E）抵銷偏轉，保持機翼水平 6 秒。'), (m, s: Sim) => hold(m, 'a', Math.abs(s.f.bank) < 5 * DEG, 6, s)],
      [tr('把失效發動機的 ENG MASTER 1 關掉。'), (m, s: Sim) => !s.sys.master[0]],
      [tr('保持 160 節以上，飛向跑道並放下起落架。'), (m, s: Sim) => s.f.gear > 0.95 && s.f.ias / KT > 155],
      [
        tr('襟翼一段一段放到 3（X），保持 140 到 150 節，看 PAPI 兩白兩紅。離地 30 呎收油門，輕輕拉平。'),
        (m, s: Sim) => !!s.f.touch && s.f.onGround,
      ],
    ],
  },
];

// ---------- jobs ----------
export const LICENCES = [
  [tr('見習機長'), 0, ['C172']],
  [tr('商用駕駛'), 1200, ['C172', 'ATR72', 'B350', 'CJ4', 'G650', 'A320', 'A321', 'B737']],
  [tr('廣體機長'), 9000, ['C172', 'ATR72', 'B350', 'CJ4', 'G650', 'A320', 'A321', 'B737', 'A350', 'B787', 'B777']],
  [tr('總機師'), 26000, ['C172', 'ATR72', 'B350', 'CJ4', 'G650', 'A320', 'A321', 'B737', 'A350', 'B787', 'B777', 'A380']],
];
export const licence = (credits) => LICENCES.reduce((a, l, i) => (credits >= l[1] ? i : a), 0);
/** The career jobs on offer today for a pilot with these credits. */
export function jobs(credits, day = 0) {
  const L = LICENCES[licence(credits)],
    big = (L[2] as any).filter((t) => t !== 'C172' && !['G650', 'CJ4', 'B350'].includes(t)),
    out = [],
    d = (a: AirportInfo, b: AirportInfo) => hyp(a.x - b.x, a.z - b.z) / NM,
    A = Object.fromEntries(AIRPORTS.map((a) => [a.icao, a])),
    r = (n: number) => {
      const x = Math.sin((day + 1) * 91.7 + n * 47.3) * 43758.5;
      return x - Math.floor(x);
    },
    any = (n: number, list = AIRPORTS) => list[Math.floor(r(n) * list.length)];
  const add = (kind: string, name: string, text: string, type: string, a: AirportInfo, b: AirportInfo, pay: number, o = {}) =>
    out.push({
      id: `${kind}${day}${out.length}`,
      kind,
      name,
      text,
      type,
      from: a.icao,
      to: b.icao,
      pay: Math.round(pay / 10) * 10,
      weather: Math.floor(r(out.length + 40) * 4),
      wind: Math.round(r(out.length + 50) * 14),
      from_: Math.round(r(out.length + 60) * 36) * 10,
      hour: 7 + Math.floor(r(out.length + 70) * 12),
      ...o,
    });
  /** Minutes with a fair margin over what the crew needs, engine start to stand. A light aircraft goes round the mountains between east and west. */
  const east = (a: AirportInfo) => ['RCYU', 'RCFN'].includes(a.icao),
    due = (a: AirportInfo, b: AirportInfo, type: string) =>
      Math.ceil(
        (type === 'C172'
          ? 35 + d(a, b) * 0.75 + (east(a) !== east(b) ? 35 : 0)
          : type === 'ATR72'
            ? 45 + d(a, b) * 0.33
            : 37 + d(a, b) * 0.22) / 5,
      ) * 5;
  const near = (a: AirportInfo) => AIRPORTS.filter((b) => b !== a && d(a, b) < 95),
    a1 = any(1),
    b1 = any(2, near(a1));
  add('sight', tr('觀光飛行'), tr`載三位遊客從${a1.name}出發，飛越市區與海岸後返回。平穩飛行會有小費。`, 'C172', a1, a1, 420, {
    tour: true,
    payload: 240,
  });
  add('mail', tr('急件快遞'), tr`把郵件從${a1.name}送到${b1.name}。`, 'C172', a1, b1, 260 + d(a1, b1) * 9, {
    limit: due(a1, b1, 'C172'),
    payload: 120,
  });
  add('medic', tr('醫療後送'), tr`${A.RCQC.name}的病人要送到${A.RCKH.name}，請在 75 分鐘內抵達。`, 'C172', A.RCQC, A.RCKH, 1100, {
    limit: 75,
    payload: 200,
  });
  if ((L[2] as any).includes('G650')) {
    const g = any(8, [A.RCSS, A.RCTP, A.RCKH, A.RCMQ]),
      h = any(
        9,
        AIRPORTS.filter((q) => q !== g && ['RCSS', 'RCTP', 'RCKH', 'RCMQ', 'RCYU', 'RCNN'].includes(q.icao)),
      );
    add('vip', tr('商務包機'), tr`從${g.name}送一組客人到${h.name}開會，準時和平穩最重要。`, 'G650', g, h, 1500 + d(g, h) * 12, {
      limit: due(g, h, 'G650'),
      payload: 800,
    });
  }
  const need = (t: string) => (big.includes(t) ? t : null),
    t1 = big[Math.floor(r(5) * big.length)];
  if (t1) {
    const c = any(6, [A.RCTP, A.RCKH, A.RCMQ]),
      e = any(
        7,
        AIRPORTS.filter((q) => q !== c && d(c, q) > 45 && !['RCFN'].includes(q.icao)),
      );
    add('pax', tr('客運班機'), tr`${c.name}飛往${e.name}，乘客在意準時和舒適。`, t1 === 'A380' ? 'A350' : t1, c, e, 1900 + d(c, e) * 14, {
      limit: due(c, e, t1),
      payload: 14000,
    });
    add('cargo', tr('夜間貨運'), tr`滿載貨物，從${A.RCTP.name}飛往${A.RCKH.name}。`, need('A350') ?? t1, A.RCTP, A.RCKH, 3800, {
      hour: 22,
      payload: 17000,
    });
    add(
      'storm',
      tr('颱風外圍'),
      tr`大雨和陣風中，把 ${need('B737') ?? t1} 飛回${A.RCSS.name}。`,
      need('B737') ?? t1,
      A.RCKH,
      A.RCSS,
      5200,
      { weather: 5, wind: 24, from_: 80, payload: 9000 },
    );
  }
  if (need('A380'))
    add('heavy', tr('超級空中巨無霸'), tr`駕駛 A380 從${A.RCTP.name}飛往${A.RCKH.name}。`, 'A380', A.RCTP, A.RCKH, 9000, {
      payload: 60000,
    });
  return out;
}
/** What a finished job pays. */
export function settle(job, sim: Sim) {
  const f = sim.f,
    l = sim.score,
    rows = [[tr('基本報酬'), job.pay]];
  const k = l.score;
  rows.push([tr('降落表現'), Math.round((job.pay * (k - 60)) / 160)]);
  const over = Math.max(0, f.maxG - 1.5);
  if (over > 0) rows.push([tr('乘坐不舒適'), -Math.round(job.pay * Math.min(0.3, over * 0.3))]);
  else rows.push([tr('平穩飛行'), Math.round(job.pay * 0.1)]);
  if (job.limit) {
    const m = sim.flightMinutes;
    rows.push(
      m <= job.limit ? [tr('準時抵達'), Math.round(job.pay * 0.25)] : [tr('遲到'), job.kind === 'medic' ? -Math.round(job.pay * 0.4) : 0],
    );
  }
  /* only the patient cannot wait: mail and passengers just cost the bonus */ return {
    rows,
    total: Math.max(
      0,
      rows.reduce((a, r) => a + r[1], 0),
    ),
  };
}

// ---------- preflight walk ----------
/** Things to look at on foot, in the aircraft's frame, with what to check there. */
export function points(T: AircraftType) {
  const g = T.groundY,
    m = T.mains[0],
    n = T.noseZ;
  if (T.skids)
    return [
      [tr('泡泡風擋'), [0, 0.2, T.noseTip + 0.1], tr('玻璃乾淨，沒有裂痕。')],
      [tr('右滑橇'), [-1.15, g + 0.3, 0.4], tr('滑橇平直，底下的耐磨片還很厚。')],
      [tr('發動機艙'), [-0.7, 0, -0.9], tr('打開蓋板看，沒有漏油，風扇皮帶完整。')],
      [tr('主旋翼'), [-1.2, 1.9, 0], tr('兩片葉片沒有裂痕，槳轂的螺栓都鎖緊。')],
      [tr('尾桁'), [-0.4, 0.5, -3.6], tr('蒙皮沒有皺褶，鉚釘沒有鬆動。')],
      [tr('尾旋翼'), [0.5, 0.65, -5.9], tr('兩片尾槳沒有缺口，轉動順暢。')],
      [tr('左滑橇'), [1.15, g + 0.3, 0.4], tr('滑橇平直，沒有卡到東西。')],
    ];
  if (T.twin)
    return [
      [tr('機鼻'), [0, -0.6, T.noseTip + 0.3], tr('兩支空速管的護套已移除，雨刷固定。')],
      [tr('右前輪'), [-2.2, g + 0.6, 3.6], tr('兩個輪胎的胎壓都正常，避震柱沒有漏油。')],
      [tr('右艙門'), [-1.9, -0.4, 5.2], tr('門軌乾淨，把手能扣緊。')],
      [tr('右油箱'), [-2.4, -0.9, 0.5], tr('加油蓋鎖好，底下沒有滴油。')],
      [tr('右發動機'), [-2.4, 1.2, -4], tr('進氣濾網乾淨，排氣管沒有裂痕。')],
      [tr('後旋翼塔'), [-1.4, 2.6, -6], tr('三片葉片完整，槳轂沒有漏油。')],
      [tr('尾門'), [0, -0.6, -7.4], tr('尾門關好，左右的插銷都到位。')],
      [tr('左後輪'), [2.3, g + 0.6, -4.3], tr('輪胎沒有割傷。')],
      [tr('貨鉤'), [0.9, -1.9, 0.3], tr('鉤子能開能關，現在是關著的。')],
      [tr('前旋翼塔'), [1.4, 1.9, 5.9], tr('三片葉片完整，前後旋翼會交錯轉動，不會互相打到。')],
    ];
  if (T.tandem)
    return [
      [tr('感測轉塔'), [0, 0, T.noseTip + 0.2], tr('兩個圓筒和上面的攝影機都乾淨，轉動沒有卡住。')],
      [tr('右主輪'), [-1.4, g + 0.6, 1.1], tr('輪胎沒有割傷，避震柱伸出的長度正常。')],
      [tr('右發動機'), [-1.6, 0.85, -0.6], tr('進氣口沒有異物，後面的排氣罩沒有裂痕。')],
      [tr('主旋翼'), [-1.5, 2.3, 0], tr('四片葉片沒有裂痕，槳轂的疊片都完整。')],
      [tr('尾桁'), [-0.7, 0, -5.5], tr('天線都在，鉚釘沒有鬆動。')],
      [tr('尾旋翼'), [0.8, 2.0, -9.2], tr('四片尾槳交錯排列，沒有缺口。')],
      [tr('左短翼'), [2.9, 0.2, 0], tr('掛架是空的，翼尖的燈沒有破。')],
    ];
  if (T.heli)
    return [
      [tr('風擋與空速管'), [-0.5, 0.5, T.noseTip - 0.4], tr('玻璃乾淨，雨刷固定，空速管護套已移除。')],
      [tr('右主輪'), [-1.5, g + 0.4, m[1]], tr('胎壓正常，減震柱露出正確長度，沒有漏油。')],
      [tr('右艙門與救難絞車'), [-1.4, 0.4, 0.6], tr('門軌乾淨，鋼索沒有斷絲，吊鉤固定。')],
      [tr('右發動機進氣口'), [-0.9, 1.1, 0.8], tr('進氣口沒有雜物，蓋板扣好。')],
      [tr('主旋翼'), [-1.3, 1.6, 0], tr('四片葉片沒有裂痕，槳轂沒有漏油，擺動阻尼器正常。')],
      [tr('尾桁'), [-0.6, 0.2, -5.2], tr('蒙皮沒有皺褶，鉚釘沒有鬆動。')],
      [tr('尾旋翼'), [-0.9, 1.6, -8.9], tr('四片尾槳沒有缺口，會往左傾 20 度是正常的。')],
      [tr('平尾'), [1.8, 0.2, -8.8], tr('能上下活動，兩側固定螺絲完整。')],
      [tr('尾輪'), [0, g + 0.3, n], tr('鎖銷正常，胎壓足夠。')],
      [tr('左主輪'), [1.5, g + 0.4, m[1]], tr('煞車管路沒有漏液壓油。')],
    ];
  const twin = T.id === 'FCK1',
    delta = T.id === 'M2000',
    side = twin ? [-1.3, -0.3, 2.2] : [-1.2, 0.4, 3.4];
  if (T.mil)
    return [
      [tr('雷達罩與空速管'), [0, 0, T.noseTip + 0.3], tr('罩面沒有裂痕，空速管護套已移除。')],
      [twin || delta ? tr('右進氣口') : tr('進氣口'), twin || delta ? side : [0, -0.75, 4.6], tr('往裡面看，沒有工具或小石頭。')],
      [tr('鼻輪'), [0, g + 0.3, n], tr('胎壓正常，插銷已拔除。')],
      [
        tr('右翼與翼尖'),
        [-4.4, 0.1, delta ? -3.4 : -1.6],
        delta ? tr('前緣縫翼平整，翼尖的燈沒有破。') : tr('前緣襟翼平整，翼尖掛架固定。'),
      ],
      [tr('右主輪'), [m[0] * -1, g + 0.4, m[1]], tr('煞車片與胎紋正常。')],
      delta
        ? [tr('右升降副翼'), [-2.6, -0.1, -3.8], tr('三角翼沒有水平尾翼，俯仰和滾轉都靠它。活動順暢，鉸鏈完整。')]
        : [tr('右水平尾翼'), [-2.4, -0.1, -5], tr('整片都會動，轉軸沒有鬆動。')],
      [twin ? tr('左右噴嘴') : tr('噴嘴'), [0, 0.05, T.tailZ - 1], tr('葉片完整，裡面沒有裂痕。')],
      [tr('垂直尾翼與方向舵'), [0.3, 1.8, -4.8], tr('方向舵沒有損傷，編隊燈完整。')],
      [tr('左主輪'), [m[0], g + 0.4, m[1]], tr('沒有漏液壓油。')],
      [
        tr('左翼與翼尖'),
        [4.4, 0.1, delta ? -3.4 : -1.6],
        delta ? tr('前緣縫翼平整，翼尖的燈沒有破。') : tr('前緣襟翼平整，翼尖掛架固定。'),
      ],
    ];
  if (T.prop)
    return [
      [tr('螺旋槳'), [0, 0, T.noseTip + 0.2], tr('葉片沒有缺口，整流罩固定。')],
      [tr('機油與發動機蓋'), [-0.5, 0, 1.2], tr('油量 6 夸脫以上，卡榫扣好。')],
      [tr('鼻輪'), [0, g + 0.4, n], tr('胎壓正常，減震柱露出約 5 公分。')],
      [tr('右翼前緣與油箱'), [-3, 0.9, 0.3], tr('油箱蓋鎖緊，目視油量。')],
      [tr('右副翼'), [-4, 1, -0.9], tr('活動順暢，鉸鏈完整。')],
      [tr('尾翼與方向舵'), [0, 0.4, -5.2], tr('操縱鋼索完整，沒有結冰。')],
      [tr('左襟翼'), [1.6, 0.9, -1], tr('滑軌乾淨。')],
      [tr('皮托管'), [2.6, 0.75, 0.1], tr('護套已移除，開口沒有堵塞。')],
      [tr('左主輪'), [m[0], g + 0.4, m[1]], tr('煞車片與胎紋正常。')],
    ];
  const plain = T.turbo || T.biz,
    apu = !T.turbo && !T.light; /* these wings have no slats, and the small ones no APU */
  return [
    [tr('鼻輪與起落架艙'), [0, g + 1.2, n], tr('胎壓、減震柱與轉向銷正常。')],
    [tr('皮托管與攻角感測器'), [T.wide ? 2.4 : 1.7, 0.4, T.noseTip - 3], tr('護套已移除，沒有堵塞。')],
    [tr('右側艙門與機身'), [T.wide ? -3 : -2.1, 0, T.door?.[2] ?? 10], tr('沒有凹痕，蓋板關閉。')],
    [
      T.turbo ? tr('2 號螺旋槳與進氣口') : T.pods.length > 2 ? tr('3 號發動機進氣口') : tr('2 號發動機進氣口'),
      [-T.pods[0][0], T.pods[0][1], T.pods[0][2] + 1.5],
      T.turbo ? tr('槳葉沒有缺口，進氣口沒有異物。') : tr('風扇葉片沒有損傷，裡面沒有異物。'),
    ],
    [tr('右翼前緣'), [-T.span * 0.32, 0.4, 0], plain ? tr('除冰裝置完整，沒有結冰，也沒有凹痕。') : tr('縫翼收好，沒有結冰。')],
    [tr('右主起落架'), [-m[0], g + 1, m[1]], tr('煞車磨耗指示與胎紋正常，沒有漏油。')],
    apu
      ? [tr('APU 排氣口'), [0, 1, T.tailZ - 3], tr('周圍沒有人員與設備。')]
      : [tr('尾錐與航行燈'), [0, 1, T.tailZ - (T.light ? 0.6 : 3)], tr('蒙皮沒有凹痕，尾燈沒有破。')],
    [tr('尾翼與升降舵'), [T.wide ? 5 : 3, 1.5, T.tailZ - 3], tr('控制面沒有損傷，放電刷完整。')],
    [tr('左主起落架'), [m[0], g + 1, m[1]], tr('煞車磨耗指示與胎紋正常。')],
    [
      T.pods.length > 2 ? tr('2 號發動機') : tr('1 號發動機'),
      [T.pods[0][0], T.pods[0][1], T.pods[0][2] + 1.5],
      tr('整流罩卡榫扣緊，沒有漏油。'),
    ],
  ];
}

// ---------- replay ----------
/** What a replay needs of a Flight besides its place and attitude. All of it changes evenly from one record to the next. */
const EVEN = [
    'gear',
    'flap',
    'spoil',
    'steerAngle',
    'nz',
    'air',
    'rev',
    'ias',
    'tas',
    'gs',
    'agl',
    'temp',
    'alpha',
    'buffet',
    'canopy',
    'nr',
    'coning',
    'torque',
    'lift',
  ],
  HANDS = ['roll', 'pitch', 'yaw', 'trim'],
  ENGINE = ['n1', 'ab', 'np', 'p', 'pitchAt'],
  LAMPS = ['nav', 'strobe', 'beacon', 'landing', 'taxi'],
  /** Engine shafts and rotors count their angle up to here and begin again. */
  TURN = Math.PI * 200;
/** The last minutes of the flight, ten times a second. */
export class Replay {
  f: number[][];
  /** The other aircraft, once a second. */
  others: { t: number; at: Map<Plane, Seen> }[];
  t: number;
  last: number;
  /** How far the wheels have turned since the start. Their own angle goes round more than once between two records. */
  rolled: number;
  constructor() {
    this.clear();
  }
  clear() {
    this.f = [];
    this.others = [];
    this.t = 0;
    this.last = -1;
    this.rolled = 0;
  }
  record(sim: Sim, dt: number) {
    const f = sim.f;
    this.t += dt;
    this.rolled += (f.spun / (f.type.tyre?.[0] ?? 0.22)) * dt;
    if (this.t - this.last < 0.1) return;
    this.last = this.t;
    const L = sim.sys.lights;
    this.f.push([
      this.t,
      ...f.p,
      ...f.q,
      ...f.v,
      this.rolled,
      f.azimuth ?? NaN,
      ...EVEN.map((k) => f[k] ?? NaN),
      ...HANDS.map((k) => f.controls[k] ?? NaN),
      ...f.press,
      ...f.engines.flatMap((e) => [e.spin ?? NaN, ...ENGINE.map((k) => e[k] ?? NaN), +e.run, +e.fire]),
      +f.onGround,
      +(f.powered !== false),
      +(f.stabAuto !== false),
      +!!sim.sys.dc,
      ...LAMPS.map((k) => +!!L[k]),
    ]);
    if (this.f.length > 9000) this.f.splice(0, 600);
    const O = this.others,
      was = O[O.length - 1];
    if (was && this.t - was.t < 1) return;
    while (O.length > 1 && O[1].t < this.start) O.shift();
    O.push({
      t: this.t,
      at: new Map(
        sim.traffic.list.map((q) => {
          const old = was?.at.get(q);
          return [q, q.parked && old && old[0] === q.p[0] && old[2] === q.p[2] ? old : seen(q)];
        }),
      ),
    });
  }
  get start() {
    return this.f[0]?.[0] ?? 0;
  }
  get end() {
    return this.f[this.f.length - 1]?.[0] ?? 0;
  }
  /** An object like a Flight, at a moment. */
  at(t: number, f: Flight) {
    const F = this.f;
    if (F.length < 2) return f;
    const [A, B, k] = between(F, t, (r) => r[0]);
    let n = 1;
    const even = () => {
        const a = A[n],
          b = B[n++];
        return Number.isNaN(a) ? undefined : a + (b - a) * k;
      },
      turn = () => {
        const a = A[n],
          b = B[n++];
        return Number.isNaN(a) ? undefined : a + (b < a - TURN / 2 ? b + TURN - a : b - a) * k;
      },
      flag = () => A[n++] > 0,
      some = (l: string[], read: () => any) => Object.fromEntries(l.map((name) => [name, read()])),
      p = [even(), even(), even()];
    let s = 0;
    for (let i = 4; i < 8; i++) s += A[i] * B[i];
    const r = [4, 5, 6, 7].map((i) => A[i] * (1 - k) + B[i] * k * (s < 0 ? -1 : 1)),
      l = hyp(...r),
      q = r.map((v) => v / l) as Flight['q'];
    n = 8;
    const fwd = rotate(q, [0, 0, 1]);
    return {
      type: f.type,
      mass: f.mass,
      time: t,
      p,
      q,
      fwd,
      heading: (Math.atan2(fwd[0], -fwd[2]) + Math.PI * 2) % (Math.PI * 2),
      v: [even(), even(), even()],
      spin: even() % (Math.PI * 2),
      azimuth: turn(),
      ...some(EVEN, even),
      controls: some(HANDS, even),
      press: f.press.map(even),
      engines: f.engines.map(() => ({ spin: turn(), ...some(ENGINE, even), run: flag(), fire: flag() })),
      onGround: flag(),
      powered: flag(),
      stabAuto: flag(),
      dc: flag(),
      lights: some(LAMPS, flag),
    };
  }
  /** Where one of the other aircraft was at a moment, or nothing if it was not there. */
  seen(q: Plane, t: number): Seen | null {
    const O = this.others;
    if (O.length < 2) return seen(q);
    const [A, B, k] = between(O, t, (r) => r.t),
      a = A.at.get(q),
      b = B.at.get(q);
    if (!a || !b || a === b) return a && (b || k < 0.5) ? a : null;
    return a.map((v, i) => (i === 10 ? v : v + (i === 3 ? angle(b[i] - v) : b[i] - v) * k));
  }
}
/** The two records around a moment, and how far it is from the first to the second. */
function between<R>(L: R[], t: number, when: (r: R) => number): [R, R, number] {
  let a = 0,
    b = L.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (when(L[m]) <= t) a = m;
    else b = m;
  }
  return [L[a], L[b], clamp((t - when(L[a])) / (when(L[b]) - when(L[a]) || 1), 0, 1)];
}
/** One line per flight, kept in the browser. */
export const logbook = {
  all: () => save.get('log', []),
  add(o) {
    const l = [o, ...this.all()].slice(0, 60);
    save.set('log', l);
  },
};
