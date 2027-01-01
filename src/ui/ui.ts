// Menus, toolbar and panels.
import { KT, FT, NM, DEG, V, clamp } from '../core/core';
import { AIRPORTS, codes, airportData } from '../world/airport';
import { TYPES, LIVERIES } from '../flight/types';
import { SKIES, WEATHER } from '../render/engine';
import * as instrumentsMap from '../cockpit/instruments-map';
import { VIEWS, quick } from '../render/cameras';
import { RACES, PHOTOS, clock } from '../play/events';
import { hangar } from '../play/hangar';
import { CHALLENGES, LESSONS, LICENCES, licence, jobs, save, logbook, openMap } from '../play/play';
import { faults } from '../play/faults';
import { PLACES } from '../core/places';
import { rotate } from '../flight/physics';
import { mapped } from '../world/terrain';
import { COURSES, phrase } from '../play/tutor';
import { crashText } from './advice';
import { airlineOf } from '../world/airlines';
import { index, viewKey } from './names';
import { readMarks, reaches } from '../flight/waypoints';
import type { AircraftType, FlightOptions, Vec } from '../core/domain';
import type { Sim } from '../main';
import type { Mission } from '../play/events';
import { COMMA, GUIDE, LANG, LOCALE, label, tr } from '../core/lang';
import { filled, slide } from './controls';
import { pick, picking, close as unpick, type Choice } from './pick';
import { CHOICES, OVERSEAS, REGION, overseas, own } from '../core/region';
const $ = (id: string): any => document.getElementById(id),
  hyp = Math.hypot,
  esc = (t: string) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
  hm = (h: number) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60 + 0.01)).padStart(2, '0')}`,
  num = (n: number) => Math.round(n).toLocaleString('en-US');
/** The airport where an aircraft of this type is based, when that is on this map. */
const baseOf = (type: string) => AIRPORTS.find((a) => a.icao === TYPES[type].home)?.icao;
/** The airports on other maps that this aircraft can fly to. */
const abroad = (type: string, from: string) => {
  const a = AIRPORTS.find((q) => q.icao === from);
  return OVERSEAS.filter((p) => reaches(TYPES[type], hyp(p.x - a.x, p.z - a.z)));
};
/** Where to fly to: nowhere, the other airports here, then those on other maps. */
const goals = (type: string, from: string, ports: Choice[]): Choice[] => [
  ['', tr('本場飛行')],
  ...ports.filter((q) => q[0] !== from),
  ...abroad(type, from).map((p) => [p.icao, `${p.region.land}${LANG === 'en' ? ', ' : ' '}${p.short}`, p.iata] as Choice),
];
const TABS = [
  ['free', tr('自由飛行')],
  ['challenge', tr('降落挑戰')],
  ['event', tr('活動')],
  ['lesson', tr('教學')],
  ['career', tr('生涯')],
  ['more', tr('說明')],
].filter(([k]) => REGION.games || k === 'free' || k === 'more');
/** Every page of the panel beside the view: name and icon. */
const PAGE = {
  check: [
    tr('檢查表'),
    '<path d="M9 4.5H6.5A1.5 1.5 0 0 0 5 6v13a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V6a1.5 1.5 0 0 0-1.5-1.5H15"/><rect x="9" y="3" width="6" height="3.5" rx="1"/><path d="m8.8 13.4 2.3 2.3 4.2-4.6"/>',
  ],
  atc: [tr('塔台'), '<path d="M7 4.5h10l1.2 5.5H5.8Z"/><path d="M8.5 10 9.5 20.5h5L15.5 10M12 4.5V2M7.8 20.5h8.4"/>'],
  crew: [
    tr('自動操作'),
    '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2"/><path d="M3.7 10.5 9.9 11.5M20.3 10.5l-6.2 1M12 14.2v6.3"/>',
  ],
  travel: [tr('跳段'), '<path d="M5 6v12l7.5-6ZM12.5 6v12L20 12Z"/>'],
  map: [tr('地圖'), '<path d="m3.5 6.5 5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2ZM9 4.5v13M15 6.5v13"/>'],
  nav: [
    tr('航路'),
    '<circle cx="5.5" cy="18" r="2.2"/><circle cx="18.5" cy="6" r="2.2"/><path d="M7.7 18H14a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6.3"/>',
  ],
  weather: [
    tr('天氣'),
    '<path d="M8 8.2a4 4 0 0 1 7-1.7"/><path d="M11.5 2v1.3M5.5 4.5l1 1M3.5 10.3h1.3"/><path d="M8.5 19.5a3.7 3.7 0 0 1-.2-7.4 5 5 0 0 1 9.6 1.1 3.2 3.2 0 0 1-.4 6.3Z"/>',
  ],
  fuel: [
    tr('重量'),
    '<path d="M5 20.5V5a1.5 1.5 0 0 1 1.5-1.5h6A1.5 1.5 0 0 1 14 5v15.5M3.5 20.5h12M7.5 7h4v3.5h-4ZM14 12h1.5a1.5 1.5 0 0 1 1.5 1.5V17a1.5 1.5 0 0 0 3 0V9l-3-3"/>',
  ],
  ground: [
    tr('地勤'),
    '<path d="M2.5 16.5v-5h11v5M13.5 7.5H17l3.5 4.5v4.5h-7ZM2.5 11.5l8-4.5"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/>',
  ],
  fail: [tr('故障'), '<path d="M12 4 21 19.5H3Z"/><path d="M12 10v4.5M12 17v.1"/>'],
  camera: [
    tr('鏡頭'),
    '<path d="M4.5 7.5h3L9 5.5h6l1.5 2h3A1.5 1.5 0 0 1 21 9v8.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5V9a1.5 1.5 0 0 1 1.5-1.5Z"/><circle cx="12" cy="13" r="3.4"/>',
  ],
  find: [tr('找按鈕'), '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5.5 5.5"/>'],
  settings: [tr('設定'), '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'],
};
const PLANE =
    '<path d="M12 2.5c.9 0 1.4 1.2 1.4 2.7v3.9l7.1 4.3v1.9l-7.1-2v4l2 1.6v1.5L12 19.5l-3.4.9v-1.5l2-1.6v-4l-7.1 2v-1.9l7.1-4.3V5.2c0-1.5.5-2.7 1.4-2.7Z"/>',
  EXIT = '<path d="M10 4.5H6A1.5 1.5 0 0 0 4.5 6v12A1.5 1.5 0 0 0 6 19.5h4M9.5 12h11M16.5 8l4 4-4 4"/>';
/** The bar while flying. A computer shows five groups; the pages of a group are tabs at the head of the panel. */
const GROUPS = [
  ['fly', tr('飛行'), PAGE.check[1], ['check', 'atc', 'crew', 'travel']],
  ['route', tr('地圖'), PAGE.map[1], ['map', 'nav']],
  ['weather', tr('天氣'), PAGE.weather[1], ['weather']],
  ['plane', tr('飛機'), PLANE, ['fuel', 'ground', 'fail']],
  ['camera', tr('鏡頭'), PAGE.camera[1], ['camera']],
];
/** A phone shows every page at once, under three headings. */
const SHEET = [
  [tr('飛行'), ['check', 'atc', 'crew', 'travel']],
  [tr('環境'), ['map', 'nav', 'weather', 'camera']],
  [tr('飛機'), ['fuel', 'ground', 'fail', 'find']],
];
const groupOf = (k: string) => GROUPS.find((g) => g[3].includes(k));
const GLOBE =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.6 2.5 3.8 5.400 3.8 8.600s-1.200 6.100-3.800 8.600c-2.600-2.500-3.800-5.400-3.800-8.600S9.400 5.900 12 3.400Z"/></svg>',
  ASK = '<path d="M9 9.200a3 3 0 1 1 4.300 2.700c-.900.500-1.300 1-1.300 2.100M12 17v.1"/><circle cx="12" cy="12" r="9"/>';
const RATE = tr(
  `<div class="rate" role="group" aria-label="時間快慢"><button data-ui="key" data-v="slower" title="時間變慢　−" aria-label="時間變慢">−</button><output id="rate">1×</output><button data-ui="key" data-v="faster" title="時間變快　＋" aria-label="時間變快">＋</button></div>`,
);
const barHtml = (coarse: boolean) => {
  const b = (
    ui: string,
    v: string | string | string[],
    icon: string | string | string[],
    name: string | string | string[],
    tip = name,
    text = true,
  ) =>
    `<button data-ui="${ui}" data-v="${v}" title="${tip}"${text ? '' : ` aria-label="${name}"`}>${svg(icon as any)}${text ? `<span>${name}</span>` : ''}</button>`;
  if (coarse)
    return (
      SHEET.map(([n, l]) => `<h3>${n}</h3><div>${(l as any).map((k) => b('panel', k, PAGE[k][1], PAGE[k][0])).join('')}</div>`).join('') +
      `<footer>${RATE}${b('panel', 'settings', PAGE.settings[1], tr('設定'))}${b('quit', 'menu', EXIT, tr('離開'))}</footer>`
    );
  return `<div>${b('key', 'pause', '<path class="a" d="M8.5 5.5v13M15.5 5.5v13"/><path class="b" d="M8 5.5v13l10.5-6.5Z"/>', tr('暫停'), tr('暫停　P'), false)}${RATE}</div><div class="mid">${GROUPS.map(([k, n, i, l]) => b('group', k, i, n, l.length > 1 ? (l as any).map((p) => PAGE[p][0]).join(COMMA) : n)).join('')}</div><div>${b('keys', '', ASK, tr('鍵盤按鍵'), tr('鍵盤按鍵一覽　?'), false)}${b('panel', 'find', PAGE.find[1], tr('找按鈕'), tr('找按鈕：輸入名稱，轉頭看向它'), false)}${b('panel', 'settings', PAGE.settings[1], tr('設定'), tr('設定：飛行資訊、按鈕名稱、聲音、畫質'), false)}${b('quit', 'menu', EXIT, tr('離開'), tr('離開這趟飛行　Esc'), false)}</div>`;
};
/** One radio call: in the chosen language, with the English that is spoken below it. */
const both = (q) => (q.zh && LANG !== 'en' ? `${esc(q.zh)}<small>${esc(q.en)}</small>` : esc(q.en));
/** The keyboard, by what it is for, for one aircraft. */
const keyList = (T: AircraftType): [string, [string, string][]][] => {
  const jet = !T.prop && !T.turbo && !T.heli,
    all = (l: any[]) => l.filter(Boolean) as [string, string][],
    space = tr('空白鍵');
  return [
    [
      tr('操縱'),
      all(
        T.heli
          ? [
              ['W S', tr('迴旋桿往前、往後')],
              ['A D', tr('迴旋桿往左、往右')],
              ['Q E', tr('踏板：原地轉向')],
              ['Shift F', tr('集體桿提起、放下')],
              ['V', tr('自動懸停')],
              [space, tr('煞車')],
              ['K', T.skids ? tr('旋翼煞車') : tr('停機煞車')],
            ]
          : [
              ['W S', tr('推桿、拉桿')],
              ['A D', tr('左右滾轉')],
              ['Q E', tr('方向舵，地面轉向')],
              ['Shift F', T.burner ? tr('油門加、減，超過 80% 點燃後燃器') : tr('油門加、減')],
              ['[ ]', tr('配平')],
              [space, tr('煞車')],
              ['K', tr('停機煞車')],
              (jet || T.turbo) && !T.noRev && ['V', tr('反推力（落地後按住）')],
            ],
      ),
    ],
    !T.heli && [
      tr('起降'),
      all([
        !T.fixedGear && ['G', tr('起落架')],
        !T.autoFlap && ['X Z', tr('襟翼放、收')],
        jet && ['B', tr('減速板')],
        jet && !T.mil && ['I', tr('擾流板預位')],
      ]),
    ],
    [
      tr('自動駕駛'),
      all([
        ['T', tr('自動駕駛')],
        ['Y', T.heli ? tr('速度保持') : tr('自動推力')],
        ['L', tr('ILS 進場')],
        ['N', tr('沿航路飛')],
      ]),
    ],
    [
      tr('視角'),
      all([
        ['1 … 8', tr('看駕駛艙各區')],
        ['9', tr('視線回正')],
        ['C', tr('換鏡頭')],
        ['`', tr('切換駕駛艙與機外')],
        ['O', tr('拍照模式')],
      ]),
    ],
    [
      tr('畫面與時間'),
      all([
        ['?', tr('鍵盤按鍵')],
        ['0', tr('放大地圖')],
        ['H', tr('飛行資訊')],
        ['J', tr('標出按鈕名稱')],
        ['U', tr('隱藏介面')],
        ['P', tr('暫停')],
        ['+ −', tr('時間變快、變慢')],
        ['M', tr('聲音開關')],
        ['Esc', tr('關閉面板、離開')],
      ]),
    ],
  ].filter(Boolean) as any;
};
const btn = (label: string | string | number, ui: string, v = '', o = '') =>
    `<button data-ui="${ui}" data-v="${esc(v)}" ${o}>${label}</button>`,
  press = (on: boolean) => `aria-pressed="${!!on}"`;
const range = (id: string, label: string, v: number, min: number, max: number, step: number, out: string) =>
  `<label class="field"><span>${label}<output id="${id}Out">${out}</output></span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}" style="${filled(v, min, max)}"></label>`;
const toggle = (label: string, ui: string, v: string, on: boolean, small = '') =>
  `<div class="switch"><span>${label}${small ? `<br><small>${small}</small>` : ''}</span>${btn(on ? tr('開') : tr('關'), ui, v, press(on))}</div>`;
const CREDITS = tr(
  `<footer id="credits">衛星影像 © ESA WorldCover，含修改過的 Copernicus Sentinel-2 資料（2021 年）。地表分類 © ESA WorldCover 2021（CC BY 4.0）。地形：<a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a>。機場：<a href="https://ourairports.com/" target="_blank" rel="noopener">OurAirports</a>。建築、滑行道與道路：<a href="https://overturemaps.org/" target="_blank" rel="noopener">Overture Maps</a>、© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> 貢獻者（ODbL）。客機外型：<a href="https://github.com/amvlab/aircraft-models" target="_blank" rel="noopener">amvlab</a>（CC BY 4.0，已修改）。僅供娛樂，不可用於真實飛行。本作品與 Microsoft、Airbus、Boeing、Textron 無關。 語音以 <a href="https://huggingface.co/hexgrad/Kokoro-82M" target="_blank" rel="noopener">Kokoro</a> 模型（Apache 2.0）經 sherpa-onnx 產生。<a href="licenses.txt" target="_blank" rel="noopener">完整來源與授權</a></footer>`,
);

/** What a text says about the keyboard, and the same on a touch screen: [words, instead, only in a helicopter]. */
const TOUCH: Record<string, [string | RegExp, string, boolean?][]> = {
  zh: [
    ['按住 Shift 慢慢提起集體桿離地，放開後停在空中；W 壓低機頭往前飛', '按住「集體 +」離地，放開後停在空中；搖桿往上推就往前飛', true],
    ['按住 Shift ', '按住「集體 +」', true],
    ['（Shift）', '（推力 +）'],
    ['按住 S 拉起機頭', '搖桿往下拉起機頭'],
    ['（按住 S）', '（搖桿往下拉）'],
    ['按 D 帶坡度', '搖桿往右帶坡度'],
    ['用 Q、E ', '用左右舵'],
    ['按住空白鍵煞車', '按住「煞車」'],
    ['按 U 顯示介面', ''],
  ],
  en: [
    ['Hold Shift', 'Hold “Collective +”', true],
    ['(Shift)', '(Power +)'],
    ['hold S to raise the nose', 'pull the stick down to raise the nose'],
    ['(hold S)', '(pull the stick down)'],
    ['press D to bank', 'push the stick right to bank'],
    ['use Q and E', 'use the rudder buttons'],
    ['hold Space to brake', 'hold “Brake”'],
    ['Press U to show the interface', ''],
  ],
  ja: [
    ['Shift を押し続け', '「コレクティブ +」を押し続け', true],
    ['（Shift）', '（推力 +）'],
    ['S を押し続けて機首を上げ', 'スティックを下に引いて機首を上げ'],
    ['（S を押し続ける）', '（スティックを下に引く）'],
    ['D を押してバンク', 'スティックを右に倒してバンク'],
    ['Q・E で', '左右ラダーで'],
    ['スペースキーを押し続けてブレーキ', '「ブレーキ」を押し続けてブレーキ'],
    ['U で画面表示を戻す', ''],
  ],
};

/** Ways to begin. */
const MODES = [
  ['stand', tr('停機位')],
  ['runway', tr('跑道起飛')],
  ['final', tr('目視降落')],
  ['ils', tr('ILS 進場')],
];
const svg = (p: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ICON = {
  swap: svg('<path d="M7 4v15M3.5 15.5 7 19l3.5-3.5M17 20V5M13.5 8.5 17 5l3.5 3.5"/>'),
  sound: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z"/><path class="wave" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'),
  full: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  sky: svg('<path d="M12.5 5.2A3.6 3.6 0 0 0 6 7.6M7 18.5h9.5a3.7 3.7 0 0 0 .5-7.4 5.2 5.2 0 0 0-9.9.9A3.3 3.3 0 0 0 7 18.5Z"/>'),
  way: svg(PAGE.nav[1]),
  dials: svg('<path d="M4 8h9M19 8h1M4 16h2M12 16h8"/><circle cx="16" cy="8" r="2.6"/><circle cx="9" cy="16" r="2.6"/>'),
};
/** Paint of each aircraft's first livery, for the colour buttons. */
const FIRST = {
  A320: '#1fb1e4',
  A321: '#3d266b',
  B777: '#0d295c',
  B737: '#17452d',
  A350: '#1a2b5c',
  B787: '#14513d',
  A380: '#2380c6',
  G650: '#0d2461',
  CJ4: '#7a1220',
  B350: '#0e7f9c',
  R44: '#0b2157',
  AH64: '#45483d',
  CH47: '#3f443a',
  C172: '#b81f1f',
  F16: '#8b939a',
  FCK1: '#5d6b7a',
  M2000: '#a3abb0',
  ATR72: '#0f7c69',
  UH60: '#c4231c',
};
const dye = (T: AircraftType, i: number) => {
  const c = LIVERIES[T.id][i][1];
  return c ? `rgb(${c.map((v) => Math.round(v * 255))})` : FIRST[T.id];
};
/** Every aircraft from above: outlines traced from the simulator's own models, nose up, in a 48 by 48 box. */
const SHAPE: Record<string, string> = {
  A320: 'M23.9 5.9L24.3 6L24.7 6.4L25.5 8.2L25.8 9.2L26 11.4L26 17.8L26.1 18.2L27.5 18.9L27.8 19L28.1 18.7L28 17.3L28.2 16.6L28.8 16.4L29.9 16.4L30.2 16.5L30.5 16.8L30.6 17.6L30.5 18.9L30.1 20.2L30.2 20.5L41.1 26.4L41.8 26.9L41.9 27.3L41.9 27.5L41.6 27.7L40.8 27.7L36.5 26.4L35.8 26.3L35 25.9L33.6 25.6L31.9 25L31.2 25L30.8 24.7L30.2 24.6L28.5 24.6L28 24.7L26.6 24.5L26.2 24.6L26 25L25.9 32.9L25.7 35L25.4 37.2L25.9 37.7L30 40.6L30.3 41L30.3 41.6L30 42L29.2 42.1L24.8 41L24.6 41.1L24.4 41.9L24.1 42.1L23.7 41.9L23.4 41.1L23.2 41L18.8 42.1L18 42L17.7 41.6L17.7 41L18 40.6L22.1 37.7L22.6 37.2L22.3 35L22.1 32.9L22 25L21.8 24.6L21.4 24.5L20 24.7L19.5 24.6L17.8 24.6L17.2 24.7L16.8 25L16.1 25L14.4 25.6L13 25.9L12.2 26.3L11.5 26.4L7.2 27.7L6.4 27.7L6.1 27.5L6.1 27.3L6.2 26.9L6.9 26.4L17.8 20.5L17.9 20.2L17.5 18.9L17.4 17.7L17.5 16.8L17.8 16.5L18.1 16.4L19.2 16.4L19.8 16.6L20 17.3L19.9 18.7L20.2 19L20.5 18.9L21.9 18.2L22 17.8L22 11.4L22.2 9.6L22.5 8.3L22.7 7.7L23.4 6.4Z',
  B737: 'M23.9 6.4L24.3 6.5L24.6 7.1L25.1 8.5L25.6 11L25.8 12.8L25.8 19.4L25.9 19.8L26.8 20.5L27.4 20.7L27.6 20.5L27.7 19.8L27.9 19.5L29.2 19.5L29.5 19.5L29.7 19.9L29.7 21.3L29.6 22L29.7 22.2L39.9 28.3L40.5 28.8L40.7 29.3L40.7 29.6L40.4 29.7L39.7 29.7L35.7 28.1L35.1 28L33.8 27.4L33 27.2L32.4 26.8L31.3 26.4L30.8 26.4L30.4 26.1L28.7 25.5L27.8 25.5L27.1 25.4L25.9 25.5L25.8 25.8L25.8 32.3L25.5 36L25.8 36.4L30.5 40.4L30.8 40.8L30.8 41.2L30.8 41.5L30.5 41.6L29.3 41.7L26.3 40.8L24.8 40.7L24.6 40.7L24.3 41.1L24.1 41.2L23.7 41.2L23.5 40.8L23.2 40.7L21.7 40.8L18.7 41.7L17.5 41.6L17.2 41.5L17.2 41.2L17.2 40.8L17.5 40.4L22.2 36.4L22.5 36L22.2 32.3L22.2 25.8L22.1 25.5L20.9 25.4L20.2 25.5L19.3 25.5L17.6 26.1L17.2 26.4L16.7 26.4L15.6 26.8L15 27.2L14.2 27.4L12.9 28L12.3 28.1L8.3 29.7L7.6 29.7L7.3 29.6L7.3 29.3L7.5 28.8L8.1 28.3L18.3 22.2L18.4 22L18.3 21.3L18.3 19.9L18.5 19.5L18.8 19.5L20.1 19.5L20.3 19.8L20.4 20.5L20.6 20.7L21.2 20.5L22.1 19.8L22.2 19.4L22.2 12.8L22.4 11L22.9 8.6L23.2 7.6L23.6 6.6Z',
  A350: 'M23.8 3L24.4 3.1L24.8 3.8L25.3 5.2L25.6 6.7L25.9 8.5L25.9 16.5L26 16.9L28.8 19L29.2 19.1L29.4 18.8L29.4 17.3L29.6 16.9L30.1 16.7L31.5 16.8L31.7 17.2L31.8 18.5L31.6 19.6L31.2 20.3L31.3 20.7L43.5 29.3L44.2 30L44.5 30.6L44.4 30.9L44.1 31.2L42.7 31L38 29.1L37.3 28.9L35.8 28.2L35.2 28.1L34.5 27.6L32.8 27L30.8 26.1L30.1 26.2L28.7 26L27.7 26.2L27.1 26L26 26.1L25.9 26.6L25.8 35.1L25.2 39.9L25.7 40.4L29.7 43.8L29.9 44L30 44.5L29.7 44.9L29.2 45L26.1 43.9L24.9 43.8L24.2 44.1L23.8 44.1L23.1 43.8L21.9 43.9L18.8 45L18.3 44.9L18 44.5L18.1 44L18.3 43.8L22.3 40.4L22.8 39.9L22.2 35.1L22.1 26.6L22 26.1L20.9 26L20.3 26.2L19.3 26L17.9 26.2L17.1 26.1L15.2 27L13.5 27.6L12.8 28.1L12.2 28.2L10.7 28.9L10 29.1L5.3 31L3.9 31.2L3.7 31L3.5 30.7L3.6 30.2L4.4 29.5L16.7 20.7L16.8 20.3L16.4 19.6L16.2 18.5L16.2 17.3L16.5 16.8L16.8 16.7L17.7 16.7L18.4 16.9L18.6 17.3L18.6 18.8L18.7 19L18.9 19.1L22 16.9L22.1 16.5L22.1 8.7L22.2 7.8L22.8 4.8L23.3 3.5Z',
  B787: 'M23.8 4.4L24.2 4.4L24.6 4.8L25.3 6.2L25.7 7.5L26 10.5L26.1 17.1L26.2 17.5L28.9 19.4L29.3 19.6L29.6 19.3L29.6 17.6L29.7 17.2L30 17L30.5 16.9L31.3 16.9L31.8 17L32 17.4L32.1 18.3L31.9 20L31.4 20.8L31.6 21.3L42.5 29L43.8 30.1L44.2 30.8L43.9 31.2L43.5 31.2L38.1 28.8L37.1 28.5L36 27.9L35.1 27.7L34.6 27.3L33.4 26.8L32.6 26.6L32 26.2L30.6 26.2L30 26.3L28.2 26.2L27.7 26.3L27 26.1L26.3 26.2L26.1 26.6L26.1 29.7L25.9 33.9L25.4 37.6L26.2 38.6L30 42.4L30.2 42.7L30.3 43.1L30 43.6L29.5 43.6L26.6 42L25.1 41.6L24.7 41.7L24.5 42.3L24.2 42.5L23.7 42.4L23.3 41.7L22.9 41.6L21.4 42L18.5 43.6L18 43.6L17.7 43.1L17.8 42.7L18 42.4L21.8 38.6L22.6 37.6L22.1 33.9L21.9 29.7L21.9 26.6L21.7 26.2L21 26.1L20.3 26.3L19.8 26.2L18 26.3L17.4 26.2L16 26.2L15.4 26.6L14.6 26.8L13.4 27.3L12.9 27.7L12 27.9L10.9 28.5L9.9 28.8L4.5 31.2L4.1 31.2L3.8 30.8L4.2 30.1L5.5 29L16.4 21.3L16.6 20.8L16.1 20L15.9 18.3L16 17.4L16.2 17L16.7 16.9L17.5 16.9L18 17L18.3 17.2L18.4 17.6L18.4 19.3L18.7 19.6L19.1 19.4L21.8 17.5L21.9 17.1L21.9 11.8L22.2 8.4L22.7 6.1L23.4 4.7Z',
  A380: 'M23.8 2.6L24.3 2.7L24.7 3.1L25.2 4.1L25.7 5.5L26.1 8.6L26.1 13.9L26.3 14.4L32 18.9L32.4 18.8L32.6 18.1L32.9 17.8L33.7 17.8L34.1 17.9L34.4 18.5L34.2 20.4L34.3 20.7L37.8 23.4L38.3 23.5L38.6 22.8L38.9 22.6L39.7 22.6L40.1 22.7L40.3 23.3L40.2 25L40.3 25.4L47.2 30.8L47.5 31.3L47.6 32.6L47.5 33L47.3 33.3L47 33.4L46.5 33.4L37.9 30L36.2 29.6L27.2 26.5L26.4 26.4L26.1 26.8L26.1 33.2L25.7 38L26.6 38.9L32.5 43.6L32.9 44.2L32.9 44.8L32.7 45.3L32.2 45.4L27.2 43.6L25.1 43.1L24.8 43.1L24.2 43.8L23.7 43.8L23.2 43.2L22.9 43.1L20.8 43.6L15.8 45.4L15.3 45.3L15.1 44.8L15.1 44.2L15.5 43.6L21.4 38.9L22.3 38L21.9 33.2L21.9 26.8L21.6 26.4L20.8 26.5L11.8 29.6L10.1 30L1.6 33.3L0.8 33.4L0.5 33.1L0.4 32.7L0.5 31.3L0.8 30.9L7.7 25.4L7.8 25L7.7 23.3L7.9 22.7L8.3 22.6L9.1 22.6L9.4 22.8L9.7 23.5L10.2 23.4L13.7 20.7L13.8 20.4L13.6 18.5L13.9 17.9L14.3 17.8L15.1 17.8L15.4 18.1L15.6 18.8L16 18.9L21.7 14.4L21.9 13.9L21.9 8.6L22.1 6.2L22.8 3.9L23.4 2.9Z',
  C172: 'M23.9 14L24.1 14L24.5 14.5L26.2 14.6L26.4 14.7L26.5 14.8L26.5 14.9L26.4 15L25.5 15.1L25.3 15.2L25.3 15.7L25.4 18.7L25.6 19L28.6 19L29.1 18.9L29.5 19L31.7 19L37.8 19.3L38 19.4L38.1 19.6L38.3 20.5L38.2 21.6L38 22.1L37.8 22.3L31 23.3L25.7 23.3L25.4 23.3L25.3 23.5L25 25.9L24.6 29.1L24.4 31.1L24.5 31.2L24.8 31.3L28.3 31.8L28.4 32.1L28.4 33.5L28.3 33.8L27.7 33.9L24.1 34L20.3 33.9L19.7 33.8L19.6 33.5L19.6 32.1L19.7 31.8L23.2 31.3L23.5 31.2L23.6 31.1L23.4 29.1L23 25.9L22.7 23.5L22.6 23.3L22.3 23.3L17 23.3L10.2 22.3L10 22L9.7 20.7L9.9 19.6L10 19.4L10.2 19.3L16.3 19L18.5 19L18.9 18.9L19.4 19L22.4 19L22.6 18.7L22.7 15.7L22.7 15.2L22.5 15.1L21.6 15L21.5 14.9L21.5 14.8L21.6 14.7L21.8 14.6L23.5 14.5Z',
  ATR72:
    'M24 7.7L24.3 7.8L24.7 8.3L25.2 9.4L25.5 10.5L25.7 12.4L25.7 16.3L25.9 16.9L25.9 19.3L26.2 20.2L26.2 21L26.4 21.3L26.6 21.4L28.1 21.4L28.3 21.3L28.4 21L28.3 20.2L28.3 18.9L27.8 18.9L27.4 18.7L26.7 18.8L26.5 18.6L26.6 18.4L26.8 18.2L27.3 18L28.6 17.9L29.1 17.8L29.5 17.9L30.5 18L31.1 18.1L31.5 18.3L31.7 18.5L31.6 18.7L31.4 18.8L30.6 18.7L29.8 18.9L29.8 20.2L29.7 21L29.7 21.3L29.9 21.4L40.3 22L40.7 22.2L40.8 22.8L40.7 23.7L40.5 23.9L40.3 24.1L38.6 24.2L38.3 24.2L29.9 24.6L29.6 24.8L29.4 25.6L29.1 25.8L28.8 25.6L28.6 24.8L28.4 24.6L26.7 24.6L26.4 24.7L26.1 26.1L25.7 27L25.7 30.9L25.6 32.8L25.2 35.4L24.6 38.1L24.7 38.3L24.9 38.4L28.5 39.3L28.7 39.5L28.8 40L28.6 40.3L28.3 40.3L24.1 40.4L19.7 40.3L19.4 40.3L19.2 40L19.3 39.5L19.5 39.3L23.1 38.4L23.3 38.3L23.4 38.1L22.8 35.4L22.4 32.8L22.3 30.9L22.3 27L21.9 26.1L21.6 24.7L21.3 24.6L19.6 24.6L19.4 24.8L19.2 25.6L18.9 25.8L18.6 25.6L18.4 24.8L18.2 24.6L7.8 24.1L7.5 24L7.4 23.8L7.2 22.9L7.3 22.3L7.7 22L18.1 21.4L18.3 21.3L18.3 21L18.2 20.2L18.2 18.9L17.4 18.7L16.6 18.8L16.4 18.7L16.3 18.5L16.5 18.3L16.9 18.1L17.5 18L18.5 17.9L18.9 17.8L19.4 17.9L20.7 18L21.2 18.2L21.4 18.4L21.5 18.6L21.3 18.8L20.6 18.7L20.2 18.9L19.7 18.9L19.7 20.2L19.6 21L19.7 21.3L19.9 21.4L21.4 21.4L21.7 21.3L21.9 20.7L21.8 20.2L22.1 19.3L22.1 16.9L22.3 16.3L22.3 12.4L22.5 10.5L22.8 9.4L23.3 8.5L23.6 7.9Z',
  F16: 'M23.9 8.1L24.1 8.1L24.1 8.1L24.5 9.1L24.5 9.3L24.7 10.1L25.1 13.1L25.1 14.5L25.3 16.5L25.7 19.2L26.5 22.8L33.8 28.9L34 29L34.1 28.9L34.2 28L34.2 27.9L34.3 27.9L34.4 28L34.5 28.4L34.5 32.3L34.4 32.4L34.3 32.5L34.2 32.5L34.2 32.4L34.1 32L34.1 31.8L33.6 31.7L32 31.7L31.7 31.8L31.2 31.7L30.1 31.7L29.5 31.8L29.3 31.7L27.7 31.7L27.2 31.8L26.9 31.7L26.6 31.7L26.5 31.8L26.3 32.8L26.2 33.9L26.3 34.9L30.1 38.1L30.2 38.3L30.2 38.5L30.1 39.2L29 39.4L26.4 40L26.3 39.9L26.2 39.5L26.2 38.3L26 38.1L25.4 38.1L25.3 38.2L25.1 38.6L24.4 38.7L24.2 39.3L24.1 39.4L23.9 39.4L23.8 39.3L23.6 38.7L22.9 38.6L22.7 38.2L22.6 38.1L22 38.1L21.8 38.3L21.8 39.5L21.7 39.9L21.6 40L18.4 39.3L18 39.2L17.9 39.1L17.8 38.4L17.9 38.1L21.7 34.9L21.8 33.9L21.7 32.8L21.6 32.4L21.4 31.8L21.1 31.7L20.8 31.8L20.3 31.7L18.7 31.7L18.5 31.8L17.9 31.7L16.8 31.7L16.3 31.8L16 31.7L14.4 31.7L14 31.7L13.9 31.8L13.8 32.4L13.8 32.5L13.6 32.5L13.5 32.2L13.5 28.4L13.7 27.9L13.8 27.9L13.8 28L13.9 28.9L14 29L14.2 28.9L21.5 22.7L22.3 19.2L22.7 16.5L22.9 14.5L22.9 13.1L23.3 10.1L23.5 9.3L23.5 9.1Z',
  FCK1: 'M23.9 8.3L24.1 8.3L24.2 8.5L24.6 10L24.8 11.5L25 11.8L25 12.1L24.9 12.4L25.1 13.8L25.2 16.1L25.5 18L25.9 19.8L26.4 21.2L26.7 21.6L26.8 21.8L26.9 23.7L33.4 27.1L33.5 27.1L33.6 27L33.6 24.8L33.8 24.7L33.9 24.8L33.9 25.5L33.9 29.4L33.8 30L33.7 30L33.7 29.9L33.6 29.6L33.4 29.5L31.1 30L30.8 30.1L30.6 30.1L30.4 30.1L28.6 30.5L28.3 30.6L28 30.6L27.1 30.8L26.9 30.8L26.8 31L26.6 32.1L26.6 33L26.9 33.3L29.7 35.5L29.8 35.7L29.8 36.7L29.7 36.9L29.6 37L26.6 37.2L26.5 37.1L26.4 36.1L26.3 36L25.9 36L25.8 36.1L25.8 36.3L25.8 37.3L25.7 37.5L25.5 37.5L24.4 37.5L24.3 37.6L24.2 38.2L24.1 38.5L24.1 39.6L24.1 39.7L24 39.7L23.9 39.6L23.9 38.5L23.8 38.2L23.7 37.6L23.6 37.5L22.5 37.5L22.3 37.5L22.2 37.3L22.2 36.3L22.2 36.1L22.1 36L21.7 36L21.6 36.1L21.5 37.1L21.4 37.2L18.4 37L18.2 36.8L18.2 35.7L18.3 35.5L21.1 33.3L21.4 33L21.3 31.8L21.2 31.1L21.1 30.9L20.9 30.8L20 30.6L19.7 30.6L19.4 30.5L17.7 30.1L17.4 30.1L17.2 30.1L16.9 30L14.6 29.5L14.4 29.6L14.4 29.9L14.2 30L14.1 29.9L14.1 29.4L14.1 25.5L14.2 24.7L14.3 24.7L14.4 24.9L14.4 26.9L14.4 27.1L14.6 27.1L20.7 24L21.1 23.7L21.2 21.8L21.3 21.6L21.6 21.3L21.8 20.8L22.3 19.1L22.5 18L22.8 15.8L22.9 14.6L23.1 12.4L23 12.1L23 11.8L23.2 11.5L23.5 9.3L23.8 8.5Z',
  M2000:
    'M23.9 8.3L24.1 8.3L24.2 8.5L24.5 9.6L24.7 10.8L24.8 11.8L24.9 12.1L24.9 12.4L25 12.8L25.3 16.7L25.8 17.9L25.9 18L26.2 18L26.3 18.1L26.4 19.4L26.6 20.3L26.6 21.1L33.7 32.5L34 32.7L34.1 33L34 33.5L33.9 33.6L33.7 33.7L26 34.4L25.7 34.5L25.6 34.7L25.6 35.4L25.5 35.7L25.3 39.6L25.1 39.8L24.1 39.8L23 39.8L22.8 39.7L22.7 39.6L22.5 35.7L22.4 35.4L22.4 34.7L22.3 34.5L22 34.4L14.3 33.7L14.1 33.6L14 33.5L13.9 33L14 32.7L14.3 32.5L21.4 21.1L21.4 20.3L21.6 19.4L21.7 18.1L21.8 18L22.1 18L22.2 17.9L22.7 16.7L23 12.8L23.1 12.4L23.1 12.1L23.2 11.8L23.3 10.8L23.5 9.6L23.8 8.4Z',
  UH60: 'M37.2 5.1L37.4 5.1L37.7 5.3L37.8 5.5L37.7 5.7L36.9 6.3L35.4 8.1L35.2 8.5L35 8.8L34 10L33.6 10.3L32.8 11.2L28 16.8L27.4 17.7L26.9 18L26.9 18.4L27 18.8L26.9 19.3L26.9 22.1L27 22.3L38.9 32.2L39.1 32.5L39.2 33.4L39.2 33.7L39.1 33.9L38.8 34.1L38.6 34L38.2 33.4L37.9 33.1L36.2 31.7L35.5 31.3L34.3 30.3L34 29.9L33.2 29.2L27.6 24.5L27.2 24.2L27 24.1L26.9 24.2L26.8 24.4L27.2 26.5L27.1 27.3L26.8 27.7L26 27.8L25.8 27.9L25.1 30.4L25.1 31.1L25.3 31.4L25.3 31.6L25 37L24.9 37.2L24.7 37.6L24.5 40.8L24.5 41L24.7 41L29 41.1L29.1 41.2L29.2 41.3L29.2 42.5L29 42.7L28.9 42.7L26.4 42.8L26 42.9L25 42.8L24.7 42.9L24.3 42.8L23.8 42.9L22.1 42.8L18.7 42.6L18.5 42.4L18.5 41.4L18.5 41.1L18.7 41L23 41L23.2 40.9L23.2 40.8L23.1 37.6L22.8 37.2L22.7 36.9L22.5 32.3L22.5 31.5L22.7 31L22.6 30.2L22.2 28.3L22 27.9L21.8 27.7L21 27.7L20.7 27.3L20.7 26.3L20.8 25.8L20.9 24.9L20.8 24.7L20.6 24.8L11.9 35.2L11.6 35.3L10.6 35.5L10.4 35.4L10.1 35.2L10 35L10.1 34.8L10.9 34.3L12.5 32.4L12.7 31.9L13.4 31.1L13.9 30.5L14.3 30.2L19.9 23.6L20.7 22.7L20.9 22.5L21.1 18.7L21 18.2L20.9 18.1L20.4 17.7L9.1 8.3L8.9 8L8.8 7.5L8.8 6.9L8.9 6.7L9.2 6.5L9.4 6.5L9.8 7.1L10.2 7.4L11.7 8.7L12.2 9L13.1 9.7L13.7 10.2L14.1 10.7L20.5 16.1L20.8 16.2L21 16.1L21.1 15.9L20.7 15.1L20.8 14L20.9 13.8L21.2 13.8L21.3 13.6L22 10.9L22.4 10.1L22.8 9.7L23.3 9.4L24.1 9.3L25 9.6L25.5 9.9L25.8 10.4L26.1 11L26.4 12.4L26.7 13.6L26.8 13.8L27.1 13.9L27.2 14L27.3 15.1L27.1 15.5L27.1 15.6L27.2 15.6L28.9 13.7L35.9 5.4L36.3 5.2Z',
  A321: 'M24 4.7L24.3 4.8L24.8 5.5L25.3 6.6L25.6 7.8L25.8 10.8L25.8 18.8L25.8 19.2L27.1 19.9L27.4 19.9L27.6 19.7L27.5 18L27.7 17.3L28.6 17.2L29.7 17.3L29.9 17.6L30 18.8L29.8 20.5L29.4 21L29.5 21.2L39.2 26.6L39.6 26.9L39.8 27.5L39.7 27.7L39.5 27.8L34.9 26.5L34.3 26.5L34 26.2L33 25.9L32.7 25.9L32.3 26.1L32.1 25.7L31.9 25.6L30.8 25.3L30.3 25.4L30 25.1L29.5 25L28 24.9L27.5 25.1L27.1 24.9L26.1 24.9L25.8 25L25.8 25.3L25.8 31.9L25.7 34.7L25.2 38.2L25.5 38.5L29.3 41.1L29.4 41.4L29.4 42.3L29.4 42.5L29.1 42.5L24.7 41.4L24.5 41.6L24.2 43L24.1 43.3L23.9 43.3L23.8 43.2L23.5 41.7L23.3 41.4L18.9 42.5L18.6 42.5L18.6 42.3L18.6 41.4L18.7 41.1L22.5 38.5L22.8 38.2L22.3 34.7L22.2 31.9L22.2 25.3L22.1 24.9L21.8 24.9L20.9 24.9L20.5 25.1L20 24.9L18.5 25L18 25.1L17.7 25.4L17.2 25.3L16.1 25.6L15.9 25.7L15.7 26.1L15.3 25.9L15 25.9L14 26.2L13.7 26.5L13.1 26.5L8.5 27.8L8.3 27.7L8.2 27.5L8.4 26.9L8.8 26.6L18.5 21.2L18.6 21L18.2 20.5L18 18.8L18.1 17.6L18.3 17.3L19.4 17.2L20.3 17.3L20.5 18L20.4 19.7L20.6 19.9L20.9 19.9L22.2 19.2L22.2 18.8L22.2 10.8L22.4 7.8L22.7 6.6L23.4 5.2L23.7 4.8Z',
  B777: 'M23.9 3L24.2 3.1L24.8 3.7L25.3 4.9L25.5 5.7L25.8 9.2L25.8 17.7L25.9 18.2L27.6 19.4L28 19.5L28.3 19.3L28.3 18.1L28.4 17.7L29.4 17.6L30.4 17.7L30.6 18L30.6 18.8L30.4 21L30.5 21.3L41.4 28.5L42 29.2L42.5 30L42.4 30.2L42.2 30.2L37.8 28.5L36.7 28.2L36.3 28.2L35.7 27.8L34.8 27.5L34.3 27.5L34 27.2L32.6 26.7L32.1 26.7L31.6 26.3L30.4 25.9L29.7 26L29.3 25.7L29.1 25.6L27.9 25.7L27.4 25.8L27 25.7L26 25.7L25.8 26.1L25.7 35.4L25.3 39.7L25.5 40.1L26.4 40.9L30 43.7L30.1 43.9L30.1 44.7L30 44.9L29.7 45L26.8 43.9L24.9 43.4L24.4 43.5L24.1 44.1L23.8 44.1L23.5 43.5L23.1 43.4L21.2 43.9L18.3 45L18 44.9L17.9 44.7L17.9 43.9L18 43.7L21.6 40.9L22.5 40.1L22.7 39.7L22.3 35.4L22.2 26.1L22 25.7L21 25.7L20.6 25.8L20.1 25.7L18.9 25.6L18.7 25.7L18.3 26L17.6 25.9L16.4 26.3L15.9 26.7L15.4 26.7L14 27.2L13.7 27.5L13.2 27.5L12.3 27.8L11.7 28.2L11.3 28.2L10.2 28.5L5.8 30.2L5.6 30.2L5.5 30L6 29.2L6.6 28.5L17.5 21.3L17.6 21L17.4 18.8L17.4 18L17.6 17.7L18.6 17.6L19.6 17.7L19.7 18.1L19.7 19.3L20 19.5L20.4 19.4L22.1 18.2L22.2 17.8L22.2 9.3L22.3 7.2L22.5 5.5L22.9 4.4L23.3 3.5Z',
  CH47: 'M22.3 3L23.2 3L23.4 3.1L23.6 3.4L23.8 4.7L24 4.9L24.1 4.9L24.2 4.7L24.4 3.4L24.6 3.1L24.8 3L25.6 3L25.8 3.1L25 9.8L24.7 11.7L24.5 12.4L24.7 12.7L25.6 12.8L26 13L26.2 13.6L26.2 15.3L26.3 15.5L27 15.7L27.2 16.3L27.4 16.4L28 16.5L37.8 20.6L38.4 20.9L38.5 21.1L38.2 22L38 22.1L37.9 22.1L32 19.7L31.6 19.6L31.4 19.7L31.4 19.8L31.6 20L36 23.4L36.6 24L36.6 24.1L36.6 24.3L36.1 24.9L35.8 25L34.8 24.3L27.8 18.9L27.6 18.8L27.5 18.9L27.4 19.4L27 20.2L27.1 23L27.2 31.6L27.1 32.2L26.9 32.7L26.3 33.2L26.2 33.4L26.3 34.1L26.2 34.6L26.3 35.1L26.2 35.8L26.3 36.2L26.1 36.6L26.1 36.7L26.3 36.9L26.5 36.8L26.5 36.7L26.5 36.4L26.7 36.3L27.5 36.3L28 36.4L38.4 40.2L38.5 40.4L38.4 40.8L38.1 41.3L37.9 41.4L30.2 38.7L29.9 38.6L29.7 38.7L29.7 38.9L29.9 39.1L35.9 43.9L36 44.1L35.9 44.4L35.4 45L35.1 44.9L26 37.7L25.6 37.7L25 38.4L24.9 38.9L24.6 39L24.3 38.8L24 38.7L23.7 38.8L23.5 39L23.2 39L23 38.8L23 38.4L22.4 37.7L22.2 37.7L21.9 37.7L21.4 38.2L18.1 40.8L12.8 45L12.5 44.9L12 44.3L12 44.1L12 44L18.1 39.1L18.3 38.9L18.3 38.7L18.1 38.6L17.8 38.7L10.1 41.4L9.9 41.4L9.8 41.3L9.5 40.4L9.6 40.2L10.1 40L20 36.4L20.5 36.3L21.3 36.3L21.5 36.4L21.5 36.7L21.5 36.8L21.7 36.9L21.9 36.7L21.9 36.6L21.7 36.2L21.8 35.8L21.7 35.1L21.8 34.6L21.7 34.1L21.8 33.3L21.7 33.2L21.1 32.7L20.9 32.2L20.8 31.6L20.9 23L21 20.3L21 20L20.6 19.4L20.5 18.9L20.4 18.8L20.2 18.9L13.2 24.3L12.2 25L11.9 24.9L11.4 24.3L11.4 24.1L11.4 24L12 23.4L16.4 20L16.6 19.8L16.6 19.7L16.4 19.6L16 19.7L10.1 22.1L10 22.1L9.8 22L9.5 21.1L9.6 20.9L10.2 20.6L20 16.5L20.6 16.4L20.8 16.3L21 15.7L21.6 15.6L21.8 15.5L21.8 13.6L22 13L22.4 12.8L23.3 12.7L23.5 12.4L23.2 11.5L22.3 4.7L22.2 3.3L22.2 3.1Z',
  AH64: 'M23.9 6L24.1 6L24.3 6.4L24.4 6.5L24.9 6.4L26 6.6L27.4 6.6L27.6 6.6L27.6 6.9L27.6 8.2L27.6 8.4L27.3 8.5L25.2 8.9L25 9L25 9.2L24.9 10L24.8 10.5L24.9 11.1L24.9 13.4L24.9 13.9L24.9 14.8L25.1 19.2L25.2 20.2L25.6 20.3L25.9 20L28.5 13.1L28.8 12L29 11.9L29.4 12.1L29.6 12.3L29.7 12.6L29.7 13.5L27 20.3L27.1 21.7L27.1 25L27.2 25.3L27.5 25.4L27.9 25.2L37.6 21.5L38.8 21.5L39 21.7L39.1 22.1L38.9 22.4L37.9 22.6L29.8 25.8L29.7 26.1L29.7 27.4L29.5 27.6L29 27.6L28.8 27.8L28.9 28.1L29.7 28.4L38 31.6L38.9 31.8L39.1 32L38.9 32.5L38.2 32.7L37.6 32.7L27.3 28.7L26.7 28.5L26.5 28.5L26.4 28.7L26.4 29.9L26.2 30.4L26.2 31.8L29.5 40.4L29.6 40.9L29.5 41.6L29.4 41.8L29.2 42L28.9 42L28.7 41.9L28.4 40.8L26 34.8L25.8 34.7L25.7 34.8L25.4 36L25 36.4L25.2 37.2L25.1 37.8L25 37.9L24.6 37.9L24.1 37.8L23.4 37.9L23 37.9L22.9 37.8L22.8 37.2L23 36.4L22.6 36L22.3 34.8L22.2 34.7L22 34.8L21.9 35L19.6 40.8L19.3 41.9L19.2 42L19 42L18.6 41.9L18.5 41.7L18.4 41L18.5 40.4L21.8 31.8L21.8 30.4L21.6 29.9L21.6 28.7L21.5 28.5L21.3 28.5L20.7 28.7L10.4 32.7L9.8 32.7L9.2 32.6L9 32.4L8.9 32L9.1 31.8L10 31.6L19 28.1L19.2 28L19.2 27.8L19 27.6L18.5 27.6L18.3 27.4L18.3 26.1L18.2 25.8L10.1 22.6L9.1 22.3L8.9 22.1L9.2 21.5L9.6 21.4L10.4 21.5L20.1 25.3L20.6 25.4L20.9 25.2L20.9 21.6L21 20.3L18.3 13.5L18.3 12.6L18.4 12.3L18.6 12.1L19 11.9L19.2 12L19.5 13.1L22.1 20L22.4 20.3L22.8 20.2L22.9 19.2L23.1 14.8L23.1 13.9L23.1 13.4L23.1 11.1L23.2 10.5L23.1 10L23 9.2L23 9L22.8 8.9L20.7 8.5L20.4 8.4L20.4 8.2L20.4 6.9L20.4 6.7L20.6 6.6L22 6.6L23.1 6.4L23.6 6.5L23.7 6.4Z',
  R44: 'M14.7 8.9L14.9 8.9L15.1 9.1L20.5 15.9L20.7 15.9L20.8 15.9L20.8 15L20.9 14.9L21.1 15L21.1 15.1L21.1 16.6L21.7 17.3L21.9 17.3L22.1 17.3L22.1 17.2L22.2 16.4L22.3 15.7L22.4 14.9L22.7 14.2L23 13.8L23.2 13.5L23.5 13.3L24 13.2L24.4 13.3L24.6 13.4L25 13.7L25.2 14L25.6 14.9L25.6 15.2L25.8 16.4L25.9 17.2L26 17.3L26.3 17.3L26.7 16.8L26.9 16.5L26.9 15.1L26.9 15L27.1 14.9L27.2 15L27.2 15.9L27.3 15.9L27.5 15.9L33 9.1L33.1 8.9L33.2 8.9L33.7 9.2L33.7 9.4L33.6 9.5L27.2 17.4L27.1 18.3L27.2 22.2L27.1 23L27 23.3L27.1 23.4L27.6 24L33.6 31.4L33.7 31.6L33.7 31.8L33.2 32.1L33.1 32.1L32.9 31.9L25.9 23.2L25.6 23L25.5 23.1L25 24.6L24.6 25.6L24.5 28.5L24.4 35.2L24.4 35.4L24.6 35.6L24.7 35.6L24.6 35.7L24.4 35.8L24.3 35.9L24.3 37.3L24.4 37.4L24.7 37.4L25.1 37.5L25.8 37.5L26.7 37.6L26.8 37.8L26.8 38.3L26.8 38.4L26.6 38.5L25.2 38.5L24.7 38.6L24.4 38.5L24.3 38.6L24.2 39.1L23.9 39.1L23.7 39L23.7 38.6L23.6 38.5L23.3 38.6L22.8 38.5L21.4 38.5L21.2 38.3L21.2 37.8L21.3 37.6L22.2 37.5L22.9 37.5L23.3 37.4L23.6 37.4L23.7 37.3L23.7 35.9L23.6 35.8L23.4 35.7L23.3 35.6L23.4 35.6L23.6 35.4L23.6 35.2L23.5 28.5L23.4 25.6L23 24.6L22.5 23.1L22.4 23L22.3 23L22.1 23.2L15.1 31.9L14.9 32.1L14.8 32.1L14.3 31.8L14.3 31.6L14.4 31.4L20.4 24L20.9 23.4L21 23.3L20.9 23L20.8 22.2L20.9 18.3L20.8 17.5L14.4 9.5L14.3 9.4L14.3 9.2Z',
  B350: 'M23.9 11.9L24.1 11.9L24.4 12.3L24.9 14L25.3 15.8L25.4 16.9L25.4 18.3L25.5 18.6L26.3 18.7L27.2 18.7L27.6 18.6L27.7 16.9L27.6 16.7L27.3 16.5L27.2 16.2L27.4 15.8L27.9 15.3L27.9 15L27.7 14.8L26.9 14.8L26.8 14.5L27.2 14.4L28 14.4L28.4 13.9L28.6 13.9L29 14.4L29.9 14.4L30.3 14.5L30.2 14.8L29.4 14.8L29.1 15L29.2 15.3L29.7 15.8L29.9 16.3L29.8 16.5L29.4 16.7L29.3 16.9L29.4 18.6L29.5 18.9L32.4 19.6L38.6 20.7L39.1 21.1L39.4 21.4L40 23L39.9 23.2L39.7 23.2L39.2 22.5L38.6 22.3L37.9 22.4L36.7 22.3L35.3 22.4L33 22.4L29.1 22.5L28.9 22.6L28.7 23L28.6 23.1L28.4 23L28.2 22.7L28 22.6L25.6 22.6L25.5 22.8L25.4 23.7L25.4 25.8L25.3 27.1L24.4 32.2L24.6 32.4L26.8 33.3L28.9 34.4L29.1 34.7L29.1 36L29 36.1L28.8 36.2L24.9 35.1L24.5 35.1L24.1 35.2L23.5 35.1L23.1 35.1L19.2 36.2L19 36.1L18.9 36L18.9 34.7L19.1 34.4L21.2 33.3L23.4 32.4L23.6 32.2L22.7 27.1L22.6 25.8L22.6 23.7L22.5 22.8L22.4 22.6L20 22.6L19.8 22.7L19.6 23L19.4 23.1L19.3 23L19.1 22.6L18.9 22.5L15 22.4L12.7 22.4L11.3 22.3L10.1 22.4L9.4 22.3L8.8 22.5L8.3 23.2L8.1 23.2L8 23L8.6 21.4L8.9 21.1L9.4 20.7L15.6 19.6L18.5 18.9L18.6 18.6L18.7 16.9L18.6 16.7L18.2 16.5L18.1 16.3L18.3 15.8L18.8 15.3L18.9 15L18.6 14.8L17.8 14.8L17.7 14.5L18.1 14.4L19 14.4L19.4 13.9L19.6 13.9L20 14.4L20.8 14.4L21.2 14.5L21.1 14.8L20.3 14.8L20.1 15L20.1 15.3L20.6 15.8L20.8 16.2L20.7 16.5L20.4 16.7L20.3 16.9L20.4 18.6L20.8 18.7L21.7 18.7L22.5 18.6L22.6 18.3L22.6 16.9L22.7 15.9L23.1 14.1L23.4 12.8Z',
  CJ4: 'M23.9 8.9L24.1 8.9L24.2 9L24.7 9.8L25.3 12.6L25.5 15.1L25.6 19.9L25.7 20.5L26.1 20.7L27.4 21L37.8 23.3L38.1 23.5L38.2 24.1L38.2 24.4L38 24.8L37.8 25.2L37.6 25.3L28.8 25.7L27.7 25.9L27.6 26.1L27.6 28.7L27.3 30.6L27.1 30.8L26.3 30.9L25.9 31.1L25.2 31.1L25 31.2L24.2 34L24.4 34.2L26.3 35.1L29.9 37.2L30 37.4L30 39L29.8 39.1L29.7 39.1L26.1 37.4L24.8 37L24.1 36.9L23.2 37L22.3 37.3L20.5 38L18.4 39.1L18.2 39.1L18 39L18 37.4L18.1 37.2L21.7 35.1L23.6 34.2L23.8 34L23 31.2L22.8 31.1L22.1 31.1L21.7 30.9L20.9 30.8L20.7 30.6L20.4 28.7L20.4 26.1L20.3 25.9L19.2 25.7L10.4 25.3L10.2 25.2L10.1 24.9L9.8 24.2L9.9 23.6L10.2 23.3L20.6 21L21.9 20.7L22.3 20.5L22.4 19.9L22.4 16.4L22.6 13.5L23.3 9.9L23.5 9.4Z',
  G650: 'M23.9 6.7L24.1 6.7L24.5 7.2L25.2 9.1L25.5 11.3L25.6 13.6L25.6 17.2L25.7 17.6L38.4 27.7L41 29.6L41.4 30.1L41.7 31.1L41.6 31.3L41.4 31.4L40.7 31.1L40.2 31.1L39 30.6L38.2 30.2L37.8 30.2L37.4 29.8L30.1 26.6L26.4 25.7L25.9 25.7L25.7 26L25.6 27.1L25.7 27.4L27.5 27.3L27.9 27.4L28 27.6L28.1 28L28.1 30.4L27.7 32.4L27.5 32.5L26.6 32.6L26.2 32.8L25.2 32.9L25 33.4L24.8 34.7L24.9 34.9L26.7 36.4L30.2 39.6L30.4 39.9L30.4 41L30.2 41.3L30 41.3L26.4 38.9L24.9 38.2L24.4 38.1L24.1 38.1L23.6 38.1L22.2 38.6L18 41.3L17.8 41.3L17.6 41L17.6 39.9L17.8 39.6L21.3 36.4L23.1 34.9L23.2 34.7L23 33.4L22.8 32.9L21.8 32.8L21.4 32.6L20.5 32.5L20.3 32.4L19.9 30.4L19.9 28L20 27.6L20.1 27.4L20.5 27.3L22.3 27.4L22.4 27.1L22.3 26L22.1 25.7L21.6 25.7L17.9 26.6L10.6 29.8L10.2 30.2L9.8 30.2L9 30.6L7.8 31.1L7.3 31.1L6.6 31.4L6.4 31.3L6.3 31.1L6.6 30.1L7 29.6L9.6 27.7L22.3 17.6L22.4 17.2L22.4 13.6L22.6 10.6L22.8 9L23.5 7.3Z',
};
const shape = (id: string) =>
  `<svg class="craft" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true"><path d="${SHAPE[id]}"/></svg>`;
/** The aircraft in its first livery, cut out. */
const photo = (id: string) => `<img class="photo" src="img/p_${id}_0.webp" alt="" loading="lazy">`;

/** Draws the menus, the toolbar and the panels, and handles what is pressed in them. */
export class UI {
  crafts: { el: HTMLSpanElement; text: string }[];
  marks: number[][] = [];
  panel: any;
  pages: Record<string, string>;
  sim: Sim;
  tab: string;
  o: FlightOptions;
  slow: number;
  checked: number;
  last: {};
  places: { el: HTMLSpanElement; y: any; name: string | number; x: string | number; z: string | number }[];
  ports: { el: HTMLSpanElement; y: any; icao: string; iata: string; code: string; short: string; name: string; x: number; z: number }[];
  isBusy: boolean;
  replaying: boolean;
  photoOpen: boolean;
  pt: number;
  form: boolean;
  hangar: boolean;
  isleKey: string;
  jobs: any[];
  shownKey: string;
  jump: boolean;
  inspectEl: HTMLButtonElement[];
  bn: any;
  taken: number[][];
  nt: number;
  vt: any;
  held_: boolean;
  k: any;
  kt: number;
  rt: number;
  held: any;
  found: any;
  open: any;
  m: any;
  end: string;
  auto: boolean;
  rolling: any;
  query: any;
  tipAt: any;
  replayAt: any;
  was: string;
  mapAt: any;
  sized: boolean;
  lid: any;
  constructor(sim: Sim) {
    this.sim = sim;
    this.tab = 'free';
    this.o = {
      type: 'A320',
      livery: 0,
      from: REGION.home,
      runway: '',
      stand: '',
      start: 'stand',
      state: 'ready',
      to: REGION.away,
      arrive: '',
      weather: 1,
      wind: 8,
      from_: 40,
      gust: 0,
      hour: 17,
      traffic: true,
      ...save.get(own('last'), {}),
    };
    this.o.via = readMarks(this.o.via);
    if (!save.get('dusk')) {
      save.set('dusk', true);
      this.o.hour = 17;
    }
    this.slow = 0;
    this.checked = 0;
    if (sim.coarse) document.body.classList.add('touch');
    $('tabs').innerHTML = TABS.map(([k, n]) => `<button role="tab" data-ui="tab" data-v="${k}">${n}</button>`).join('');
    $('bar').innerHTML = barHtml(sim.coarse);
    this.pages = {};
    if (!sim.coarse) {
      let t;
      const wake = () => {
        document.body.classList.remove('idle');
        clearTimeout(t);
        t = setTimeout(() => {
          if (sim.mode === 'fly' && !this.open && !sim.paused && !sim.f.onGround) document.body.classList.add('idle');
        }, 5000);
      };
      addEventListener('pointermove', wake);
      addEventListener('focusin', wake);
    }
    $('top').innerHTML =
      `<label class="lang region" title="${tr('地圖')}">${pick({ id: 'region', label: tr('地圖') }, CHOICES, REGION.id)}</label>` +
      `<label class="lang" title="Language">${GLOBE}${pick(
        { id: 'lang', label: 'Language' },
        [
          ['zh', '繁體中文'],
          ['en', 'English'],
          ['ja', '日本語'],
        ],
        LANG,
      )}</label>` +
      tr`<button data-ui="mute" aria-label="聲音">${ICON.sound}</button>${document.fullscreenEnabled ? tr`<button data-ui="full" aria-label="全螢幕">${ICON.full}</button>` : ''}`;
    document.addEventListener('click', (e) => {
      const b = (e.target as any).closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.key) return sim.key(b.dataset.key);
      if (b.dataset.ui) {
        this.on(b.dataset.ui, b.dataset.v, b);
        if (b.closest('#bar') && !b.closest('.rate')) document.body.classList.remove('nav');
        if (b.closest('#bar')) $('view').focus({ preventScroll: true });
      }
    });
    document.addEventListener('input', (e) => this.input(e));
    document.addEventListener('change', (e) => this.change(e));
    const h = $('panel').querySelector('header');
    let d = null;
    h.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const r = $('panel').getBoundingClientRect();
      d = [e.clientX - r.left, e.clientY - r.top];
      h.setPointerCapture(e.pointerId);
    });
    h.addEventListener('pointermove', (e) => {
      if (!d) return;
      Object.assign($('panel').style, {
        left: clamp(e.clientX - d[0], 0, innerWidth - 120) + 'px',
        top: clamp(e.clientY - d[1], 0, innerHeight - 60) + 'px',
        right: 'auto',
        bottom: 'auto',
      });
    });
    h.addEventListener('pointerup', () => (d = null));
    this.places = PLACES.map((p) => {
      const s = document.createElement('span');
      s.textContent = p.name as any;
      s.hidden = true;
      $('labels').append(s);
      return { ...p, el: s, y: null };
    });
    this.ports = AIRPORTS.map((p) => {
      const s = document.createElement('span');
      s.textContent = `${p.name} ${p.code}`;
      s.hidden = true;
      $('labels').append(s);
      return { ...p, el: s, y: null };
    });
  }
  progress(t: string, k: number) {
    $('loadText').textContent = t;
    $('load').querySelector('b').style.width = `${k * 100}%`;
  }
  loading(t: string, k?: number) {
    const q = this.sim.opt;
    if (q) $('loadPic').src = `img/p_${q.type}_${q.livery ?? 0}.webp`;
    $('loadPic').hidden = !q;
    $('load').hidden = false;
    $('menu').hidden = true;
    this.progress(t, k ?? 0.05);
    this.closeSheet();
    $('goal').hidden = true;
  }
  /** The first download failed: say why, and wait for a press on 再試一次. */
  failed(e) {
    return new Promise((r) => (window as any).loadFail(tr`地形下載沒有完成（${e.message}）。請檢查網路，再按一次。`, r));
  }
  ready() {
    new ResizeObserver(() => document.body.style.setProperty('--card', $('goal').offsetHeight + 'px')).observe($('goal'));
    /* phone held upright: the radio line sits on top of the lesson card */ this.menu();
    setInterval(() => this.hush(), 300);
  }
  /** The aircraft and the airport behind the menu are on their way. The first time a picture of the aircraft stands in for them, later a line at the top says so. */
  busy(on: boolean, bad = '') {
    this.isBusy = on;
    const v = $('veil'),
      first = !v.hidden && !v.classList.contains('gone'),
      o = this.o;
    clearTimeout(this.vt);
    if (on) {
      this.arrive(0.04);
      if (first) $('veilPic').src = `img/p_${o.type}_${o.livery}.webp`;
      else this.vt = setTimeout(() => ($('wait').hidden = false), 350);
      return;
    }
    $('wait').hidden = true;
    if (!first) return;
    if (bad) {
      v.classList.add('bad');
      $('veilText').textContent = bad;
      return;
    }
    this.arrive(1);
    let n = 3;
    const go = () => {
      if (n--) requestAnimationFrame(go);
      else {
        v.classList.add('gone');
        this.vt = setTimeout(() => (v.hidden = true), 1000);
      }
    };
    go(); // the first pictures take a moment to draw
  }
  /** How far the scene behind the menu is, 0 to 1. */
  arrive(k: number) {
    const t = tr`正在準備${AIRPORTS.find((a) => a.icao === this.o.from)?.name ?? ''}`;
    $('veil').classList.remove('bad');
    $('veilText').textContent = $('waitText').textContent = t;
    $('veil').querySelector('b').style.width = `${k * 100}%`;
  }

  // ---------- menu ----------
  menu() {
    unpick();
    const s = this.sim;
    $('load').hidden = true;
    if (!s.shown) {
      $('veilPic').src = `img/p_${this.o.type}_${this.o.livery}.webp`;
      $('veil').hidden = false;
      this.arrive(0.02);
    }
    $('menu').hidden = false;
    $('bar').hidden = $('panel').hidden = $('touch').hidden = $('goal').hidden = $('film').hidden = $('shutter').hidden = true;
    this.replaying = this.photoOpen = false;
    document.body.classList.remove('bare', 'nav');
    this.closeSheet();
    s.live = false;
    s.mode = 'menu';
    s.guide.set(null);
    s.ground.clear();
    this.tip(null);
    this.show(this.tab);
    this.preview();
  }
  preview() {
    clearTimeout(this.pt);
    this.pt = setTimeout(() => {
      if (this.sim.mode === 'menu') this.sim.preview({ ...this.o });
    }, 120);
  }
  show(tab: string) {
    this.tab = tab;
    for (const b of $('tabs').children) {
      const on = b.dataset.v === tab;
      b.setAttribute('aria-selected', on);
      if (on) $('tabs').scrollLeft = b.offsetLeft - $('tabs').offsetLeft - ($('tabs').clientWidth - b.offsetWidth) / 2;
    }
    const o = this.o,
      P = $('page');
    this.form = false;
    $('menu').dataset.tab = tab;
    $('menu').classList.remove('form');
    $('hero').hidden = $('isle').hidden = tab !== 'free';
    P.hidden = tab === 'free';
    P.scrollTop = 0;
    if (tab === 'free') this.free(P);
    if (tab === 'more') P.innerHTML = this.help() + this.log() + CREDITS;
    if (tab === 'challenge') {
      const best = save.get('best', {});
      let g = '';
      P.innerHTML =
        CHALLENGES.map(
          (c) =>
            `${c.group !== g ? `<h3>${(g = c.group)}</h3>` : ''}<button class="card" data-ui="challenge" data-v="${c.id}">${photo(c.type)}<b>${c.name}</b><small>${c.text}</small><span class="score">${best[c.id] ?? ''}</span></button>`,
        ).join('') + tr('<p><small>滿分 100：著陸率 35、中線 25、著陸點 20、姿態 10、停在跑道上 10。</small></p>');
    }
    if (tab === 'event') {
      const r = save.get('races', {}),
        p = save.get('photos', {}),
        card = (e, n: string) =>
          `<button class="card" data-ui="event" data-v="${e.id}">${photo(e.type)}<b>${e.name}</b><small>${e.text}</small><span class="score">${n ?? ''}</span></button>`;
      P.innerHTML = tr`<h3>穿環競速</h3>${RACES.map((e) => card(e, r[e.id] && clock(r[e.id]))).join('')}<p><small>依序穿過空中的圈，漏掉一個加 8 秒。</small></p><h3>地標攝影</h3>${PHOTOS.map((e) => card(e, p[e.id])).join('')}<p><small>滿分 100：構圖 40、距離 30、光線 20、能見度 10。</small></p>`;
    }
    if (tab === 'lesson') {
      const d = save.get('lessons', []),
        card = (l) =>
          `<button class="card" data-ui="lesson" data-v="${l.id}">${photo(l.type)}<b>${l.name}</b><small>${l.text}${l.mins ? tr`<br>${TYPES[l.type].name}，大約 ${l.mins} 分鐘` : ''}</small><span class="score">${d.includes(l.id) ? tr('完成') : ''}</span></button>`;
      P.innerHTML = tr`<h2>從零開始</h2>${COURSES.map(card).join('')}<h3>單項練習</h3>${LESSONS.map(card).join('')}`;
    }
    if (tab === 'career') {
      const c = save.get('career', { credits: 0, done: 0 }),
        n = licence(c.credits),
        next = LICENCES[n + 1];
      this.jobs = jobs(c.credits, c.done);
      P.innerHTML =
        tr`<h2>${LICENCES[n][0]}</h2><p>累積 <span class="n">${num(c.credits)}</span> 點，完成 ${c.done} 件任務。${
          next
            ? tr`再賺 <span class="n">${num((next[1] as any) - c.credits)}</span> 點可以升為${next[0]}，駕駛 ${(next[2] as any)
                .filter((t: number) => !(LICENCES[n][2] as any).includes(t))
                .map((t: number) => TYPES[t].short)
                .join(COMMA)}。`
            : ''
        }</p>` +
        this.jobs
          .map(
            (j, i) =>
              tr`<button class="card" data-ui="job" data-v="${i}">${photo(j.type)}<b>${j.name}</b><small>${j.text}<br>${codes(j.from)}${j.to === j.from ? '' : tr` 到 ${codes(j.to)}`}<br>${TYPES[j.type].short}，${WEATHER[j.weather][0]}，${hm(j.hour)}</small><span class="score">${num(j.pay)}</span></button>`,
          )
          .join('');
    }
  }
  /** What makes the chosen flight the continuation of the last one with this aircraft. */
  mark() {
    const o = this.o;
    return [o.type, o.livery, o.from, o.stand, o.start].join();
  }
  /** Where this aircraft was left, as a button that goes on from there. */
  left() {
    const o = this.o,
      k = hangar.get(o.type, o.livery),
      A = k && AIRPORTS.find((a) => a.icao === k.icao);
    if (!A) return '';
    const on = !!o.kept && o.kept === this.mark(),
      at = k.stand ? tr`${A.short} ${k.stand} 停機位` : A.short,
      t = tr`油量 ${num(k.fuel)} 公斤，煞車片剩 ${Math.round((1 - k.brake) * 100)}%，已飛 ${(k.min / 60).toFixed(1)} 小時`;
    return `<button class="resume" data-ui="resume" data-v="" ${press(on)}><b>${on ? tr`從${at}接續` : tr`上次停在${at}，按這裡接續`}</b><small>${t}</small></button>`;
  }
  /** The opening screen: a chart to pick a route on, the aircraft waiting at the airport, and under it a flight progress strip with one cell for each thing there is to choose. */
  hero() {
    const o = this.o,
      T = TYPES[o.type],
      A = AIRPORTS.find((a) => a.icao === o.from),
      B = AIRPORTS.find((a) => a.icao === o.to) ?? overseas(o.to),
      H = $('hero'),
      arrive = o.start === 'final' || o.start === 'ils',
      was = document.activeElement as HTMLElement,
      held = H.contains(was)
        ? was.dataset.k
          ? `[data-k="${was.dataset.k}"]`
          : `[data-ui="${was.dataset.ui}"][data-v="${was.dataset.v ?? ''}"]`
        : '';
    const port = (k: string, name: string, code: string, list: Choice[], v: string) =>
        `<label class="cell ${k}"><small>${name}<span class="n">${code}</span></small>${pick({ k, note: false, label: name }, list, v)}</label>`,
      ports = AIRPORTS.map((a) => [a.icao, a.short, a.iata] as Choice);
    H.innerHTML =
      (arrive || overseas(o.to)
        ? ''
        : tr`<button class="plan" data-ui="plan">${ICON.way}<span>${o.via?.length ? tr`${o.via.length} 個航點` : tr('規劃航點')}</span></button>`) +
      this.left() +
      tr`<div class="slip${arrive ? ' arrive' : ''}"><div class="cell craftCell"><small>機型</small><div class="step" role="group" aria-label="機型"><button data-ui="step" data-v="-1" aria-label="上一架">${svg('<path d="m14.5 5-7 7 7 7"/>')}</button><button class="name" data-ui="form" data-v="fleet" title="所有機型">${T.short}</button><button data-ui="step" data-v="1" aria-label="下一架">${svg('<path d="m9.5 5 7 7-7 7"/>')}</button></div>
      <div class="paint" role="group" aria-label="塗裝">${LIVERIES[T.id].map((l, i) => `<button data-ui="livery" data-v="${i}" ${press(i === o.livery)} aria-label="${l[0]}" title="${l[0]}"><i style="background:${dye(T, i)}"></i></button>`).join('')}</div></div>
      ${port('from', arrive ? tr('降落機場') : tr('起飛機場'), A.iata, ports, o.from)}${arrive ? '' : `<button class="swap" data-ui="swap" data-v="" aria-label="${tr('對調起飛與目的地')}" title="${tr('對調')}" ${B ? '' : 'disabled'}>${ICON.swap}</button>${port('to', tr('目的地'), B?.iata ?? '', goals(o.type, o.from, ports), o.to ?? '')}`}
      <div class="modes" role="group" aria-label="從哪裡開始">${MODES.map((q) => `<button data-ui="from" data-v="${q[0]}" ${press(q[0] === o.start)}>${q[1]}</button>`).join('')}</div>
      <div class="more"><button data-ui="form" data-v="sky">${ICON.sky}<span>${hm(o.hour)} ${WEATHER[o.weather][0]}</span></button><button data-ui="form" data-v="" title="設定" aria-label="設定">${ICON.dials}<span>設定</span></button></div>
      <button class="main" data-ui="start" data-v="">${arrive ? tr('開始進場') : tr('起飛')}</button></div>`;
    if (held) (H.querySelector(held) as HTMLElement)?.focus({ preventScroll: true });
    this.isle();
  }
  /** The chart beside the menu. It fills its column, whatever the shape of that is, and always holds all the airports. */
  isle() {
    const m = $('isleMap'),
      w = m.clientWidth,
      h = m.clientHeight;
    this.sim.cams.side = w ? m.getBoundingClientRect().right / innerWidth : 0;
    if (!w || !h) return;
    const { x, z, rx, rz } = this.span(REGION.chart),
      half = Math.max(rx, (rz * w) / h),
      tall = (half * h) / w;
    this.satellite(m, x, z, half);
    const t = this.route(x, z, half, tall);
    if (this.isleKey !== t) {
      const at = (document.activeElement as HTMLElement)?.closest?.('#islePins') ? (document.activeElement as HTMLElement).dataset.v : '';
      $('islePins').innerHTML = this.isleKey = t;
      if (at) ($('islePins').querySelector(`[data-v="${at}"]`) as HTMLElement)?.focus({ preventScroll: true });
    }
  }
  /** A chart widened to hold the destination too, when that is on another map. */
  span(c: { x: number; z: number; rx: number; rz: number }) {
    const o = this.o,
      far = o.start === 'final' || o.start === 'ils' ? null : overseas(o.to);
    if (!far) return c;
    instrumentsMap.askWide();
    const a = AIRPORTS.find((q) => q.icao === o.from) ?? c;
    return { x: (a.x + far.x) / 2, z: (a.z + far.z) / 2, rx: Math.abs(a.x - far.x) * 0.62, rz: Math.abs(a.z - far.z) * 0.68 };
  }
  /** The airports, and the chosen route with an aircraft on it, for a chart around (x, z) that reaches rx and rz metres to its sides. */
  route(x: number, z: number, rx: number, rz: number) {
    const o = this.o,
      at = (i: string) => {
        const a = AIRPORTS.find((q) => q.icao === i);
        return a && [a.x - x, a.z - z];
      },
      a = at(o.from),
      arrive = o.start === 'final' || o.start === 'ils',
      far = arrive ? null : overseas(o.to),
      b = arrive ? null : far ? [far.x - x, far.z - z] : at(o.to),
      via = arrive || far ? [] : (o.via ?? []).map((p) => [p.x - x, p.z - z]);
    let line = '';
    if (via.length)
      line = `<svg class="way" viewBox="${-rx} ${-rz} ${rx * 2} ${rz * 2}" preserveAspectRatio="none" aria-hidden="true"><path d="M${[a, ...via, b ?? a].join('L')}"/>${via.map((p) => `<path class="stop" d="M${p}h1"/>`).join('')}</svg>`;
    else if (b) {
      const c = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * 0.14, (a[1] + b[1]) / 2 + (b[0] - a[0]) * 0.14],
        n = [0, 1].map((i) => (a[i] + 2 * c[i] + b[i]) / 4);
      line = `<svg class="way" viewBox="${-rx} ${-rz} ${rx * 2} ${rz * 2}" preserveAspectRatio="none" aria-hidden="true"><path d="M${a}Q${c} ${b}"/></svg><span class="along" style="left:${50 + (n[0] / rx) * 50}%;top:${50 + (n[1] / rz) * 50}%;transform:translate(-50%,-50%) rotate(${Math.atan2(b[1] - a[1], b[0] - a[0]) / DEG + 90}deg)"><svg viewBox="-16 -16 32 34"><path d="M0-14 2.2-9V-3L14 5V8L2.2 4.5 1.6 11 5.500 14V16L0 14.6-5.500 16V14L-1.6 11-2.2 4.500-14 8V5L-2.2-3V-9Z"/></svg></span>`;
    }
    return (
      line +
      (far ? AIRPORTS.filter((q) => q.icao === o.from) : AIRPORTS)
        .map(
          (q) =>
            tr`<button class="pin${q.icao === 'RCQC' ? ' over' : (far ? q.x < far.x : !['RCTP', 'RJAA'].includes(q.icao) && q.x > 40000) ? ' east' : ''}" data-ui="pin" data-v="${q.icao}" ${press(q.icao === o.from || (b && q.icao === o.to))} title="飛往${q.name}" style="left:${50 + ((q.x - x) / rx) * 50}%;top:${50 + ((q.z - z) / rz) * 50}%"><i></i><span>${q.short}</span></button>`,
        )
        .join('') +
      (far
        ? `<button class="pin${far.x > a[0] + x ? '' : ' east'}" data-ui="pin" data-v="${far.icao}" ${press(true)} style="left:${50 + (b[0] / rx) * 50}%;top:${50 + (b[1] / rz) * 50}%"><i></i><span>${far.short}</span></button>`
        : '')
    );
  }
  /** Every aircraft, with its picture. */
  fleet() {
    const o = this.o;
    return tr`<header class="bar"><h2>選擇機型</h2>${btn(tr('完成'), 'form', '', 'class="main"')}</header><div class="fleet">${Object.values(
      TYPES,
    )
      .map(
        (t) =>
          `<button data-ui="type" data-v="${t.id}" ${press(t.id === o.type)}><img src="img/p_${t.id}_${t.id === o.type ? o.livery : 0}.webp" alt="" loading="lazy"><span>${t.short}</span></button>`,
      )
      .join('')}</div>`;
  }
  /** Arrow keys and Enter on the opening screen. */
  menuKey(e: KeyboardEvent) {
    if (this.tab !== 'free' || this.form || e.metaKey || e.altKey || e.ctrlKey || (e.target as any).matches?.('input,.choice')) {
      if (e.code === 'Escape' && this.form) this.on('form');
      return;
    }
    const o = this.o,
      step = (l: string[], v, d) => l[(l.indexOf(v) + d + l.length) % l.length],
      K = { ArrowLeft: ['type', -1], ArrowRight: ['type', 1], ArrowUp: ['from', -1], ArrowDown: ['from', 1] }[e.code];
    if (K) {
      e.preventDefault();
      this.on(
        K[0] as any,
        K[0] === 'type'
          ? step(Object.keys(TYPES), o.type, K[1])
          : step(
              MODES.map((m) => m[0]),
              o.start,
              K[1],
            ),
      );
    } else if (e.code === 'Enter' && !(e.target as any).closest?.('button')) this.on('start');
  }
  async free(P: HTMLElement) {
    this.hero();
    $('menu').classList.toggle('form', !!this.form);
    P.hidden = !this.form;
    $('isle').inert = !!this.form;
    if (!this.form) {
      P.innerHTML = '';
      return;
    }
    if (this.hangar) {
      const y = P.scrollTop;
      P.innerHTML = this.fleet();
      P.scrollTop = y;
      return;
    }
    const o = this.o,
      sel = (id: string, label: string, list, v) => `<label><span>${label}</span>${pick({ id, label }, list, v)}</label>`,
      ports = AIRPORTS.map((a) => [a.icao, a.short, a.iata]);
    let d = null,
      e = null;
    try {
      d = await airportData(o.from);
      e = o.to ? await airportData(o.to) : null;
    } catch {
      /* shown as empty lists */
    }
    if (this.tab !== 'free') return;
    const ends = (q) => [
        ['', tr('自動（逆風）')],
        ...(q?.ends ?? []).map((r) => [r.name, r.name, tr`${r.name}　${num(r.len)} 公尺`.slice(r.name.length).trim()]),
      ],
      T = TYPES[o.type],
      y = P.scrollTop,
      arrive = o.start === 'final' || o.start === 'ils';
    P.innerHTML = tr`<header class="bar"><h2>飛行設定</h2>${btn(tr('完成'), 'form', '', 'class="main"')}</header>
      <div class="ends">${sel('from', arrive ? tr('降落機場') : tr('起飛機場'), ports, o.from)}<button class="swap" data-ui="swap" aria-label="對調起飛與目的地" title="對調" ${o.to ? '' : 'disabled'}>${ICON.swap}</button>${sel('to', tr('目的地'), goals(o.type, o.from, ports as Choice[]), o.to)}</div>
      <div class="sea"><canvas id="map"></canvas>${this.route(...this.square())}</div>
      <div class="two">${o.start === 'stand' ? sel('stand', tr('停機位'), [['', tr('自動')], ...(d?.stands ?? []).map((s) => [s.ref, s.ref])], o.stand) : ''}${sel('runway', arrive ? tr('降落跑道') : tr('起飛跑道'), ends(d), o.runway)}${o.to && !arrive ? sel('arrive', tr('降落跑道'), ends(e), o.arrive) : ''}</div>
      ${arrive || overseas(o.to) ? '' : tr`<div class="field"><span>航點</span><div class="row">${btn(o.via?.length ? tr`規劃航點（${o.via.length}）` : tr('規劃航點'), 'plan')}</div></div>`}
      ${o.start === 'stand' ? tr`<div class="field"><span>飛機狀態</span><div class="row">${btn(T.small || T.remote ? tr('已經發動') : tr('準備好後推'), 'state', 'ready', press(o.state !== 'cold'))}${btn(tr('冷艙，從頭啟動'), 'state', 'cold', press(o.state === 'cold'))}</div></div>` : ''}
      <h3 id="skyAt">天氣</h3><div class="row">${SKIES.map((i) => btn(WEATHER[i][0], 'sky', i as any, press(i === o.weather))).join('')}</div>
      <div class="two">${range('hour', tr('當地時間'), o.hour, 0, 23.75, 0.25, hm(o.hour))}${range('wind', tr('風速'), o.wind, 0, 40, 1, tr`${o.wind} 節`)}${range('from_', tr('風向'), o.from_, 0, 350, 10, `${String(o.from_).padStart(3, '0')}°`)}${range('gust', tr('陣風'), o.gust, 0, 20, 1, tr`+${o.gust} 節`)}</div>
      ${toggle(tr('其他航機'), 'traffic', '', o.traffic)}`;
    P.scrollTop = y;
    if (this.jump) {
      this.jump = false;
      const k = $('skyAt');
      P.scrollTop += k.getBoundingClientRect().top - P.getBoundingClientRect().top - 70;
    }
    this.drawMap();
  }
  drawMap() {
    const m = $('map');
    if (m?.clientWidth) this.satellite(m, ...(this.square().slice(0, 3) as [number, number, number]));
  }
  /** The square chart of the flight settings: middle, and how far it reaches. */
  square(): [number, number, number, number] {
    const q = this.span({ x: 0, z: 2000, rx: 163000, rz: 163000 }),
      r = Math.max(q.rx, q.rz);
    return [q.x, q.z, r, r];
  }
  /** Draws the satellite pictures that are loaded. Only draws again when there is something new to show. */
  satellite(m: HTMLCanvasElement, x: number, z: number, half: number) {
    const dpr = Math.min(2, devicePixelRatio || 1),
      W = Math.round(m.clientWidth * dpr),
      H = Math.round(m.clientHeight * dpr),
      T = this.sim.terrain,
      key = [
        W,
        H,
        Math.round(x),
        Math.round(half),
        instrumentsMap.wideReady(),
        [...T.tiles.values()].filter((t) => t.ready && t.map && t.l <= 2).length,
      ].join();
    if (m.dataset.key === key) return;
    m.dataset.key = key;
    m.width = W;
    m.height = H;
    const g = m.getContext('2d');
    instrumentsMap.photoMap(g, { terrain: T, f: { p: [0, 0, 0] } }, x, z, W > H ? (half * H) / W : half, W, H).end();
  }
  help() {
    const heli = this.sim.f?.type.heli && this.sim.mode === 'fly',
      k = heli
        ? this.sim.coarse
          ? [
              [tr('集體 + −'), tr('按住升降，也可以在上面往上往下滑。放開後保持高度')],
              [tr('圓形搖桿'), tr('往哪邊推就往哪邊飛，放開會慢慢停在空中')],
              [tr('左舵、右舵'), tr('原地轉向')],
              [tr('懸停'), tr('不管現在多快，自動減速並停在空中')],
              [tr('動力桿'), tr('在地面切換慢車與飛行轉速')],
              [tr('自動駕駛、沿航路、進場'), tr('離地 200 呎後可用，進場會自動停到跑道上空')],
              [tr('眼睛'), tr('選駕駛艙各區或機外鏡頭')],
              [tr('點螢幕'), tr('靠近看儀表，再點一下退回')],
            ]
          : [
              [tr('Shift、F'), tr('集體桿：提起上升、放下下降，放開後保持高度')],
              ['W S A D', tr('迴旋桿：往哪邊推就往哪邊飛，放開會慢慢停在空中')],
              ['Q E', tr('踏板：原地轉向')],
              ['V', tr('自動懸停')],
              [tr('空白鍵、K'), tr('煞車、停機煞車')],
              [tr('T、Y'), tr('自動駕駛、速度保持')],
              [tr('L、N'), tr('自動進場、沿航路飛')],
              [tr('1 到 8'), tr('看駕駛艙各區')],
              [tr('0、9'), tr('放大地圖、視線回正')],
              [tr('C、`'), tr('換相機、切換駕駛艙與機外')],
              [tr('H、J'), tr('顯示飛行資訊、標出按鈕名稱')],
              [tr('O、U'), tr('拍照模式、隱藏介面')],
              [tr('+ −、P'), tr('時間快慢、暫停')],
            ]
        : this.sim.coarse
          ? [
              [tr('圓形搖桿'), tr('往下拉抬機頭，左右帶坡度')],
              [tr('推力 + −'), tr('按住加減，或在上面往上往下滑，像推油門桿。右邊黃線是目前推力')],
              [tr('小地圖'), tr('點一下放大，再點一下收起')],
              [tr('眼睛'), tr('選駕駛艙各區或機外鏡頭')],
              [tr('左舵、右舵'), tr('地面轉向，空中修正偏側')],
              [tr('襟翼 + −'), tr('放一段、收一段')],
              [tr('煞車、反推'), tr('落地後出現；反推再按一次收起')],
              [tr('起落架'), tr('離地後出現在右上格')],
              [tr('擾流板、減速板'), tr('地面預位，空中放出')],
              [tr('自動駕駛'), tr('離地 200 呎後可開')],
              [tr('畫面拖曳'), tr('轉頭，兩指縮放')],
              [tr('點螢幕'), tr('靠近看儀表，再點一下退回')],
              [tr('右上圖示'), tr('精簡畫面、鏡頭、聲音、暫停、選單')],
            ]
          : [
              ['W S', tr('推桿、拉桿')],
              ['A D', tr('左右滾轉')],
              ['Q E', tr('方向舵，地面轉向')],
              [tr('Shift、F'), tr('油門加、減')],
              [tr('空白鍵'), tr('煞車')],
              ['K', tr('停機煞車')],
              ['G', tr('起落架')],
              [tr('X、Z'), tr('襟翼放、收')],
              [tr('B、I'), tr('減速板、擾流板預位')],
              ['V', tr('反推力（落地後按住）')],
              ['[ ]', tr('配平')],
              [tr('T、Y'), tr('自動駕駛、自動推力')],
              [tr('L、N'), tr('ILS 進場、沿航路飛')],
              [tr('1 到 8'), tr('看駕駛艙各區')],
              [tr('0、9'), tr('放大地圖、視線回正')],
              [tr('C、`'), tr('換相機、切換駕駛艙與機外')],
              [tr('H、J'), tr('顯示飛行資訊、標出按鈕名稱')],
              [tr('O、U'), tr('拍照模式、隱藏介面')],
              [tr('+ −、P'), tr('時間快慢、暫停')],
            ];
    return tr`<h2>操作方式　${LANG === 'zh' && !heli && !this.sim.coarse ? btn(tr('朗讀'), 'read') : ''}</h2><p>駕駛艙裡的按鈕都可以直接點。滑鼠移到旋鈕上轉滾輪就能調整，拖曳可以轉頭。手機點旋鈕會出現加減按鈕。也支援遊戲搖桿。</p><dl style="display:grid;grid-template-columns:auto 1fr;gap:5px 16px;margin:0">${k.map(([a, b]) => `<dt class="n">${a}</dt><dd style="margin:0">${b}</dd>`).join('')}</dl>`;
  }
  log() {
    const l = logbook.all();
    return tr`<h3>飛行日誌</h3>${
      l.length
        ? `<table style="width:100%;font-size:14px">${l
            .slice(0, 20)
            .map(
              (e) =>
                tr`<tr><td>${new Date(e.at).toLocaleDateString(LOCALE)}</td><td>${esc(e.type)}</td><td class="n">${esc(codes(e.from))}<br>${esc(codes(e.to))}</td><td>${e.min} 分</td><td>${esc(e.grade)}</td></tr>`,
            )
            .join('')}</table>`
        : tr('<p><small>完成一趟飛行後會記錄在這裡，只存在這個瀏覽器。</small></p>')
    }`;
  }
  begin(o) {
    save.set(own('last'), this.o);
    this.last = o;
    this.sim.begin(o);
  }

  // ---------- in flight ----------
  fly(keep?: boolean) {
    unpick();
    $('load').hidden = true;
    $('menu').hidden = true;
    $('bar').hidden = false;
    $('touch').hidden = !this.sim.coarse;
    if (!keep) {
      this.closePanel();
      $('radio').hidden = true;
    }
    this.view(this.sim.cams.view);
    this.objective();
    this.sync();
    $('view').focus({ preventScroll: true });
  }
  view(v: string) {
    if (v === 'tower') this.note(this.sim.coarse ? tr('拖動畫面四處看，兩指縮放') : tr('拖動畫面四處看，滾輪縮放'), false, 3200);
    const seat = v === 'wing' && !this.sim.f.type.small;
    document.body.classList.toggle('seated', seat);
    document.body.classList.toggle('out', v !== 'cockpit');
    this.tip(null);
    $('knob').hidden = true;
    if (this.open === 'camera') this.draw();
    if (this.inspectEl && v !== 'walk') {
      this.inspectEl.forEach((e) => e.remove());
      this.inspectEl = null;
    }
  }
  /** On a touch screen the words name the buttons there, not the keys. */
  say(t) {
    return phrase(t, this.sim.coarse, this.sim.f?.type.heli);
  }
  /** Places on the screen already taken, for the name tags to stay clear of. */
  boxes() {
    if ((this.bn = (this.bn ?? 0) + 1) % 10 === 1)
      this.taken = ['bar', 'panel', 'goal', 'advice', 'state', 'mini', 'hud', 'stick', 'pad', 'icons', 'knob']
        .map($)
        .filter((e) => (e && !e.hidden && e.offsetParent !== null) || (e && !e.hidden && getComputedStyle(e).position === 'fixed'))
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width && r.height)
        .map((r) => [r.left - 3, r.top - 3, r.right + 3, r.bottom + 3]);
    return [...this.taken];
  }
  words(t: string) {
    if (!this.sim.coarse || !t) return t;
    for (const [a, b, heli] of TOUCH[LANG]) if (!heli || this.sim.f?.type.heli) t = t.replace(a, b);
    return t.replace(/ ?[（(](鍵盤 |按 |key |press )?[A-Z0-9]( キー)?[）)]/g, '');
  }
  note(t: string, alarm = false, ms = 2600) {
    t = this.words(label(t));
    const n = $('note');
    if (n.textContent !== t) n.textContent = t;
    n.classList.toggle('alarm', !!alarm);
    n.classList.add('on');
    clearTimeout(this.nt);
    this.nt = setTimeout(() => n.classList.remove('on'), ms);
  }
  tip(t, x?: number, y?: number) {
    const e = $('tip');
    this.tipAt = t ? [this.sim.cams.yaw, this.sim.cams.tilt] : null;
    if (!t) {
      e.hidden = true;
      return;
    }
    e.hidden = false;
    e.textContent = label(t);
    e.style.left = clamp(x + 16, 4, innerWidth - 270) + 'px';
    e.style.top = clamp(y + 20, 4, innerHeight - 60) + 'px';
  }
  knob(i, name: string) {
    this.k = i;
    $('knob').hidden = false;
    $('knob').firstElementChild.textContent = label(name);
    $('knob').querySelector('[data-ui=press]').hidden = !i.act;
    clearTimeout(this.kt);
    this.kt = setTimeout(() => ($('knob').hidden = true), 6000);
  }
  radio(q) {
    const r = $('radio'),
      s0 = this.sim,
      who = s0.atc.station,
      W = { atc: who, me: this.sim.callsign, other: who, pilot: tr('其他航機'), ground: tr('地勤') };
    if (q.zh || this.open === 'atc') {
      r.hidden = false;
      r.innerHTML = tr`${W[q.who]}：${both(q)}`;
      clearTimeout(this.rt);
      this.rt = setTimeout(() => (r.hidden = true), 7500);
    }
    if (this.open === 'atc') this.draw();
  }
  /** Says so when the device is holding the sound back, with a button that a tap can use. */
  hush() {
    const s = this.sim.sound,
      k = s.state(),
      el = $('soundOn'),
      t = $('soundState');
    const held = this.sim.mode === 'fly' && k !== 'on' && k !== 'off';
    this.held = held ? (this.held ?? 0) + 1 : 0;
    el.hidden = this.held < 4;
    if (t)
      t.textContent =
        k === 'off'
          ? tr('聲音已關閉。')
          : k === 'error'
            ? tr`這台裝置無法啟動聲音（${s.error}）。`
            : k === 'wait'
              ? tr('聲音被瀏覽器擋住，按「播放測試音」就會打開。')
              : s.peak > 0.004
                ? tr`正在輸出聲音，音量 ${Math.round(Math.min(1, s.peak) * 100)}%。聽不到的話，請調高手機音量，並確認沒有連到藍牙耳機。`
                : tr('聲音已啟動，目前沒有東西在發聲。');
  }
  sync() {
    const s = this.sim;
    const bar = $('bar'),
      group = groupOf(this.open)?.[0];
    for (const b of bar.querySelectorAll('[data-v]')) {
      const { ui, v } = b.dataset;
      if (ui === 'quit' || v === 'slower' || v === 'faster') continue;
      b.setAttribute('aria-pressed', ui === 'group' ? v === group : v === 'pause' ? !!s.paused : v === this.open);
    }
    $('rate').textContent = `${s.rate}×`;
    $('rate').parentElement.classList.toggle('on', s.rate !== 1);
    if (this.open && this.open !== 'map' && !$('panel').contains(document.activeElement)) this.draw();
  }
  /** Every usable control by area; a press turns the head to it. */
  finder() {
    const L = (this.found = index(this.sim.pit)),
      q = (this.query ?? '').trim().toLowerCase(),
      G = new Map();
    L.forEach((o, i: number) => {
      if (q && !`${o.n}${o.s}${o.d}${o.o?.label ?? ''}${o.o?.tip ?? ''}`.toLowerCase().includes(q)) return;
      const g = G.get(o.area) ?? G.set(o.area, new Map()).get(o.area);
      if (!g.has(o.n)) g.set(o.n, [o, i]);
    });
    return (
      [...G]
        .map(
          ([a, m]) =>
            `<h3>${label(a)}${viewKey(a) && !this.sim.coarse ? tr`　<kbd>${viewKey(a)}</kbd>` : ''}</h3><ul class="find">${[...m.values()].map(([o, i]) => `<li><button data-ui="find" data-v="${i}"><b>${o.s}</b><small>${o.d}</small></button></li>`).join('')}</ul>`,
        )
        .join('') || tr('<p>找不到這個名稱。</p>')
    );
  }
  hide() {
    document.body.classList.toggle('bare');
    if (document.body.classList.contains('bare')) this.note(tr('按 U 顯示介面'), false, 1500);
  }
  /** Every key that does something in this aircraft. Time stands still while it is read. */
  keys() {
    if (this.sheetOpen) {
      if ($('sheet').classList.contains('keys')) this.closeSheet();
      return;
    }
    const s = this.sim,
      T = s.f.type;
    this.held_ = !s.paused;
    if (this.held_) s.pause(true);
    $('note').classList.remove('on');
    this.sheet(
      tr`<header><h2>鍵盤按鍵　<small>${T.name}</small></h2>${btn(tr('關閉'), 'keys', '', 'class="main"')}</header><div>${keyList(T)
        .map(
          ([n, l]) =>
            `<section><h3>${n}</h3><dl>${l
              .map(
                ([k, t]) =>
                  `<dt>${k
                    .split(' ')
                    .map((c) => `<kbd>${c}</kbd>`)
                    .join('')}</dt><dd>${t}</dd>`,
              )
              .join('')}</dl></section>`,
        )
        .join('')}</div><p><small>駕駛艙裡的按鈕都可以直接用滑鼠點。滑鼠移到旋鈕上轉滾輪就能調整，按住拖曳可以轉頭。</small></p>`,
    );
    $('sheet').classList.add('keys');
  }
  escape() {
    if (this.sheetOpen) return this.closeSheet();
    if (this.photoOpen) return this.photoEnd();
    if (this.replaying) return this.filmEnd();
    if (document.body.classList.contains('nav')) return document.body.classList.remove('nav');
    if (this.open) return this.closePanel();
    this.quit();
  }
  get sheetOpen() {
    return !$('sheet').hidden;
  }
  sheet(html: string) {
    const e = $('sheet');
    e.innerHTML = html;
    e.hidden = false;
    e.querySelector('button')?.focus({ preventScroll: true });
  }
  closeSheet() {
    const e = $('sheet');
    e.hidden = true;
    if (e.classList.contains('keys')) {
      e.classList.remove('keys');
      if (this.held_) {
        this.held_ = false;
        this.sim.pause(false);
        $('note').classList.remove('on');
      }
    }
  }
  quit() {
    this.sim.pause(true);
    $('note').classList.remove('on');
    this.sheet(
      tr`<h2>暫停</h2><div class="row">${btn(tr('繼續飛行'), 'resume', '', 'class="main"')}${btn(tr('重新開始'), 'again')}${this.sim.replay.f.length > 50 ? btn(tr('看重播'), 'film') : ''}${btn(tr('回主選單'), 'home')}</div><div style="margin-top:18px">${this.help()}</div>`,
    );
  }
  objective() {
    const s = this.sim,
      g = $('goal');
    let h = '';
    const T = s.teacher;
    if (s.drill.on) h = this.lessonCard();
    else if (s.mission) h = s.mission.text();
    else if (s.lesson) h = this.lessonCard();
    else if (s.quiet) h = '';
    else if (s.challenge) h = tr`<h2>${s.challenge.name}</h2><p>降落在 ${s.arr.name} 跑道，盡量輕、對準中線，並停在跑道上。</p>`;
    else if (s.job)
      h = `<h2>${s.job.name}</h2><p>${s.tour ? tr`依序飛越${s.tour.map((p) => (p.seen ? `<s>${p.name}</s>` : p.name)).join(COMMA)}，再回到${s.airport?.d.short ?? ''}降落並停好。` : tr`飛往${AIRPORTS.find((a) => a.icao === s.job.to).name} ${codes(s.job.to)}，降落並滑行到停機位。`}${s.job.limit ? (s.flightMinutes > s.job.limit ? tr('<br>已經超過準時的時間') : tr`<br>時限 <span class="n">${Math.ceil(s.job.limit - s.flightMinutes)}</span> 分鐘`) : ''}</p>`;
    h = this.words(h);
    g.hidden = !h || s.mode !== 'fly';
    g.classList.toggle('teach', !!T && (s.drill.on || !s.mission));
    if (g.html !== h) g.innerHTML = g.html = h;
  }
  /** One step of a lesson: what, how, why, and the instructor's buttons. */
  lessonCard() {
    const s = this.sim,
      T = s.teacher,
      L = T?.L,
      q = T?.step;
    if (!q) return '';
    const n = L.l.steps.length,
      how = typeof q.how === 'function' ? q.how(s) : q.how,
      id = T.id(q),
      reason = typeof q.why === 'function' ? q.why(s) : q.why,
      why = reason ? tr`<b>原因</b>${this.say(reason)}` : '';
    return `<div class="count"><span>${L.l.name.replace(/^\d\. /, '')}</span><span class="n">${L.i + 1}／${n}</span>${T === s.drill ? tr('<button class="x" data-ui="tutorQuit" aria-label="結束引導">✕</button>') : ''}</div><i class="done" style="--v:${L.i / n}"></i>${q.t ? `<h2>${q.t}</h2>` : ''}<p>${this.say(how)}</p><p id="live"></p>${why ? (s.coarse ? tr`<details><summary>原因</summary><p>${this.say(reason)}</p></details>` : `<p class="why">${why}</p>`) : ''}<div class="row">${q.ok ? btn(q.ok, 'tutorOk', '', 'class="main"') : ''}${q.extra ? btn(q.extra[0], 'tutorExtra', '', 'class="main"') : ''}${id ? btn(tr('在哪裡'), 'tutorWhere') : ''}${q.help && !q.ok ? btn(tr('幫我做'), 'tutorHelp') : ''}${q.ok ? '' : btn(tr('跳過'), 'tutorSkip')}</div>`;
  }
  raceDone(m: Mission, t: number, old, grade: string) {
    this.sim.pause(true);
    this.sheet(
      tr`<div class="grade">${grade}</div><h2>${m.e.name}</h2><dl><dt>飛行時間</dt><dd class="n">${clock(m.time)}</dd><dt>漏掉 ${m.missed} 個圈</dt><dd class="n">+${m.late}.0</dd><dt>成績</dt><dd class="n">${clock(t)}</dd><dt>目標</dt><dd class="n">${clock(m.e.par)}</dd>${old ? tr`<dt>先前最佳</dt><dd class="n">${clock(old)}</dd>` : ''}</dl><div class="row">${btn(tr('再飛一次'), 'again', '', 'class="main"')}${btn(tr('繼續飛'), 'resume')}${btn(tr('看重播'), 'film')}${btn(tr('回主選單'), 'home')}</div>`,
    );
  }
  /** A fault dealt with to the end. */
  fixed(L) {
    this.sim.pause(true);
    this.sheet(
      tr`<h2>處理完成：${L.l.name}</h2><p>${L.end}</p><div class="row">${btn(tr('修好飛機，從跑道再出發'), 'mend', '', 'class="main"')}${btn(tr('留在這裡'), 'resume')}${btn(tr('回主選單'), 'home')}</div>`,
    );
  }
  passed(l) {
    this.sim.pause(true);
    const A = [...COURSES, ...LESSONS],
      n = l.id === 't2' ? null : A[A.indexOf(l) + 1];
    this.sheet(
      tr`<h2>完成：${l.name.replace(/^\d\. /, '')}</h2><p>${l.id === 't1' ? tr('你已經自己起飛、轉彎並降落了。接下來可以學開客機，或回主選單自由飛行。') : l.id === 't2' ? tr('你已經把一架客機從漆黑叫醒，並讓它自動降落。現在可以選自由飛行，自己飛一整趟。') : tr('你已經通過這堂課的所有步驟。')}</p><div class="row">${n ? btn(tr('下一堂課'), 'lesson', n.id, 'class="main"') : ''}${btn(tr('繼續飛'), 'resume')}${btn(tr('回主選單'), 'home')}</div>`,
    );
    this.sim.lesson = null;
    this.sim.target = null;
    $('goal').hidden = true;
  }
  report({ crashed, score, challenge, job, pay, best }) {
    const s = this.sim,
      f = s.f;
    if (this.sheetOpen) return;
    s.pause(true);
    $('note').classList.remove('on');
    let h = '';
    if (crashed) {
      const [why, next] = crashText(f.crashed);
      h = tr`<h2>${f.crashed}</h2><p>最後的狀態：${Math.round(f.ias / KT)} 節，${f.v[1] > 0 ? tr('每分鐘上升') : tr('每分鐘下降')} ${num((Math.abs(f.v[1]) / FT) * 60)} 呎，坡度 ${Math.round(Math.abs(f.bank) * 57.3)} 度。</p>${why ? tr`<h3>為什麼會這樣</h3><p>${why}</p><h3>下次怎麼做</h3><p>${next}</p>` : ''}`;
    } else if (score)
      h = `<div class="grade">${score.letter}</div><h2>${challenge ? challenge.name : pay ? (job?.name ?? tr('任務完成')) : tr('抵達')}</h2><p>${score.on ? tr`總分 <span class="n">${score.score}</span>${challenge && best ? tr`，過去最佳 <span class="n">${best}</span>` : ''}。` : tr('沒有降落在跑道上。')}</p><div class="bars">${score.parts.map((p: Vec) => `<span>${p[0]}</span><i><b style="width:${p[1] * 100}%"></b></i><span class="n">${p[3]}</span>`).join('')}</div>`;
    else
      h =
        challenge || job
          ? `<div class="grade">F</div><h2>${(challenge ?? job).name}</h2><p>${challenge ? tr`沒有降落在 ${s.arr?.name ?? ''} 跑道上，這次不計分。` : tr('沒有降落在跑道上。')}</p>`
          : tr('<h2>飛行結束</h2>');
    if (pay)
      h += tr`<h3>任務報酬</h3><dl>${pay.rows.map((r: number) => `<dt>${r[0]}</dt><dd class="n">${r[1] > 0 ? '+' : ''}${num(r[1])}</dd>`).join('')}<dt>合計</dt><dd class="n">${num(pay.total)}</dd></dl>`;
    else if (this.sim.job && !crashed) h += tr('<p>任務還沒完成：請確認已飛越所有景點，並停在目的地機場。</p>');
    this.sheet(
      h +
        `<div class="row">${crashed && s.lesson && s.tutor.checkpoint() ? btn(tr('從這一段再試一次'), 'tutorAgain', '', 'class="main"') + btn(tr('整堂重來'), 'again') : crashed && !s.challenge && !s.mission && s.airport && !s.lesson ? (s.abroad ? '' : btn(tr('從降落前再試'), 'retry', 'final', 'class="main"')) + btn(tr('從跑道再試'), 'retry', 'runway') + btn(tr('整趟重飛'), 'again') : btn(tr('再飛一次'), 'again', '', 'class="main"')}${s.replay.f.length > 50 ? btn(tr('看重播'), 'film') : ''}${crashed ? '' : btn(tr('繼續'), 'resume')}${btn(tr('回主選單'), 'home')}</div>`,
    );
  }

  // ---------- panels ----------
  closePanel() {
    this.open = null;
    $('panel').hidden = true;
    this.sync();
  }
  draw() {
    if (picking() && $('panel').querySelector('#picks')) return; // a list is open on it
    const s = this.sim,
      f = s.f,
      k = this.open,
      P = $('panel'),
      B = P.lastElementChild;
    if (!k) return;
    P.hidden = false;
    const G = groupOf(k),
      tabs = $('pages'),
      many = G?.[3].length > 1;
    P.querySelector('h2').textContent = PAGE[k]?.[0] ?? '';
    P.querySelector('h2').hidden = many;
    tabs.hidden = !many;
    if (many) {
      const t = (G[3] as any)
        .map((p) => `<button role="tab" data-ui="page" data-v="${p}" aria-selected="${p === k}">${PAGE[p][0]}</button>`)
        .join('');
      if (tabs.html !== t) tabs.innerHTML = tabs.html = t;
    }
    const T = f.type,
      y = B.scrollTop;
    let h = '';
    if (k === 'atc') {
      h = tr`<div id="talk">${
        s.atc.log
          .slice(-14)
          .map((q) => `<p class="${q.who}">${both(q)}</p>`)
          .join('') || tr('<p><small>還沒有通話。</small></p>')
      }</div><p class="n">${s.atc.freq} MHz　應答機 ${s.squawk}</p><div class="stack">${s.atc
        .options()
        .map((o, i) => btn(o.label, 'ask', i as any))
        .join('')}</div>${toggle(tr('副駕駛自動通話'), 'opt', 'radio', s.set.radio)}`;
    }
    if (k === 'check') {
      const L = s.sys.checklists();
      let n = this.checked;
      if (this.auto !== false) {
        n = this.phaseList(L);
        this.checked = n;
      }
      const l = L[n],
        nx = l.items.findIndex((i) => !i.done());
      h = tr`<div class="row">${pick(
        { id: 'lists', label: tr('檢查表') },
        L.map((c, i) => [`${i}`, c.name, c.items.every((q) => q.done()) ? tr('完成') : '']),
        `${n}`,
      )}</div><ul class="list" style="margin-top:8px">${l.items.map((i, m) => `<li class="${i.done() ? 'done' : m === nx ? 'next' : ''}"><button data-ui="item" data-v="${m}"><span>${i.t}</span><span class="n">${i.v}</span></button></li>`).join('')}</ul><div class="row">${btn(tr('一步一步帶我做'), 'leadList', '', 'class="main"')}${btn(tr('自動完成這張'), 'runList')}${btn(tr('看下一項在哪裡'), 'where', '', nx < 0 ? 'disabled' : '')}</div><p style="margin-top:10px"><small>點項目會轉頭看向那個開關並亮框。完成後會自動打勾。</small></p>`;
    }
    if (k === 'nav') {
      const p = s.plan;
      const edit = s.fixedRoute ? '' : `<div class="row" style="margin-top:12px">${btn(tr('編輯航點'), 'plan')}</div>`;
      if (!p) h = tr('<p>這趟是本場飛行，還沒有航路。加上航點就會產生航路，飛完回到出發的機場。</p>') + edit;
      else {
        let d = 0;
        h = tr`<p>${p.from?.short ?? ''} ${p.from ? codes(p.from.icao) : ''} 到 ${p.to.short} ${codes(p.to.icao)}　${p.arr.name} 跑道<br><small>巡航 ${num(p.cruise / FT)} 呎，剩 ${(p.left(f) / NM).toFixed(0)} 浬，${this.eta(p.left(f))}</small></p><table><tr><th>航點</th><th>距離</th><th>高度</th><th></th></tr>${p.points
          .map((q, i) => {
            if (i === p.i) d = hyp(q.x - f.p[0], q.z - f.p[2]);
            return `<tr class="${i === p.i ? 'now' : ''}"><td class="n">${q.name}</td><td class="n">${(i === p.i ? d / NM : (q as any).leg / NM).toFixed(1)}</td><td class="n">${q.alt != null ? num(q.alt / FT) : num(p.cruise / FT)}</td><td>${i >= p.i && !f.onGround ? btn(tr('直飛'), 'direct', i as any) : ''}</td></tr>`;
          })
          .join(
            '',
          )}</table><div class="row" style="margin-top:12px">${btn(tr('沿航路飛'), 'cmd', 'navMode', press(s.ap.lat === 'NAV' && s.ap.on))}${btn(tr('巡航高度 +1,000'), 'cruise', 1 as any)}${btn('−1,000', 'cruise', -1 as any)}</div>${edit}`;
      }
    }
    if (k === 'map') {
      h = tr`<canvas class="chart" id="chart" width="680" height="${s.coarse && innerWidth < innerHeight ? Math.max(300, Math.min(760, Math.round(((innerHeight * 0.62 - 190) * 680) / Math.min(338, innerWidth - 48)))) : innerHeight < 520 ? Math.max(300, Math.round((innerHeight - 200) * 2)) : 760}" role="img" aria-label="地圖"></canvas><div class="row" style="margin-top:10px">${btn(tr('放大'), 'zoom', -1 as any)}${btn(tr('縮小'), 'zoom', 1 as any)}${btn(tr('回到飛機'), 'centre')}${btn(tr('傳送到地圖中央'), 'warp')}</div>`;
    }
    if (k === 'weather') {
      const w = s.weather;
      h = tr`<div class="row">${SKIES.map((i) => btn(WEATHER[i][0], 'wx', i as any, press(i === w.i))).join('')}${btn(tr('天氣自己變化'), 'wxAuto', '', press(!!w.auto))}</div>${range('wxHour', tr('時間'), s.minuteOfDay / 60, 0, 23.9, 0.1, hm(s.minuteOfDay / 60))}${range('wxWind', tr('風速'), w.wind, 0, 40, 1, tr`${w.wind} 節`)}${range('wxFrom', tr('風向'), w.from, 0, 359, 1, `${String(Math.round(w.from)).padStart(3, '0')}°`)}${range('wxGust', tr('陣風'), w.gust, 0, 20, 1, tr`+${w.gust} 節`)}<div class="field"><span>季節</span><div class="row">${[tr('春'), tr('夏'), tr('秋'), tr('冬')].map((n, i) => btn(n, 'season', i as any, press(s.set.season === i))).join('')}</div></div><p style="margin-top:10px"><small>秋冬中海拔的樹會變色，冬天高山會積雪。換天氣時雲會先聚集，接著才下雨，大約要四十秒；雨停後地面會慢慢乾。打開「天氣自己變化」，每隔幾分鐘會自己轉變。目前氣溫 ${Math.round(f.temp - 273)}°C。</small></p>`;
    }
    if (k === 'fuel') {
      const m = f.mass;
      h = tr`${range('fuelKg', tr('燃油'), f.fuel, 0, T.fuelMax, T.small ? 1 : 100, tr`${num(f.fuel)} 公斤`)}${range('loadKg', T.mil ? tr('飛行員與裝備') : T.heli ? tr('機組、乘客與裝備') : T.prop ? tr('乘客與行李') : tr('乘客與貨物'), f.payload, 0, T.mil ? 600 : T.maxTake - T.empty, T.small ? 5 : 100, tr`${num(f.payload)} 公斤`)}<p style="margin-top:14px">總重 <span class="n" id="gross">${num(m)}</span>／${num(T.maxTake)} 公斤<br><span id="over">${m > T.maxTake ? tr('超過最大起飛重量') : m > T.maxLand ? tr('高於最大落地重量') : tr('在限制內')}</span></p><dl style="display:grid;grid-template-columns:auto 1fr;gap:4px 16px">${(T.heli
        ? [
            [tr('懸停需要的扭力'), `${Math.round((0.19 + 0.56 * (m / 9000) ** 1.5) * 100)}%`],
            [tr('最省力的速度'), tr('70 節')],
            [tr('最大速度'), tr`${T.vmo} 節`],
          ]
        : [
            ['VR', f.speeds().vr],
            ['V2', f.speeds().v2],
            [tr('進場速度'), f.speeds().ref],
          ].map(([a, v]) => [a, tr`${Math.round((v as any) / KT)} 節`])
      )
        .map(([a, v]) => `<dt>${a}</dt><dd class="n" style="margin:0">${v}</dd>`)
        .join(
          '',
        )}</dl>${f.onGround && !T.prop ? `<div class="row">${btn(s.ground.has('fuel') ? tr('請加油車離開') : tr('叫加油車'), 'crew', 'fuel')}</div>` : ''}`;
    }
    if (k === 'ground') {
      const G = s.ground,
        still = f.onGround && f.gs < 1,
        C = [
          ['gpu', tr('地面電源車')],
          ['fuel', tr('加油車')],
          ['catering', tr('空廚車')],
          ['loader', tr('行李輸送帶')],
          ['stairs', tr('登機梯')],
          ['bus', tr('接駁巴士')],
        ].filter((c) => !T.small || ['fuel', 'gpu'].includes(c[0]));
      if (!still) h = tr('<p>停妥後才能呼叫地勤。</p>');
      else {
        const b = s.airport?.bridges.some((q) => q.s === s.stand);
        h =
          (s.rollsOut
            ? ''
            : tr`<h3 style="margin-top:0">後推</h3><div class="row">${G.push ? btn(tr('停止後推'), 'push', 'stop', 'class="main"') : btn(tr('直接後推'), 'push', 0 as any, 'class="main"') + btn(tr('機頭朝左'), 'push', -1 as any) + btn(tr('機頭朝右'), 'push', 1 as any)}</div>`) +
          (b ? toggle(tr('空橋'), 'bridge', '', s.ground.docked > 0.5) : '') +
          C.map(([c, n]) => toggle(n, 'crew', c, G.has(c))).join('') +
          `<p style="margin-top:12px">${btn(tr('下機走動檢查'), 'cam', 'walk')}</p>`;
      }
    }
    if (k === 'camera') {
      h = tr`<div class="pick">${VIEWS.map(([v, n]) => btn(n, 'cam', v, press(v === s.cams.view))).join('')}</div>${
        s.cams.view === 'cockpit'
          ? tr`<h3>駕駛艙視角</h3><div class="pick">${Object.entries(quick(T))
              .map(([n, q]) => btn(`${n} ${q[0]}`, 'look', n))
              .join('')}</div>`
          : ''
      }<h3>記錄</h3><div class="row">${btn(tr('拍照模式'), 'photo')}${btn(tr('看重播'), 'film', '', s.replay.f.length > 50 ? '' : 'disabled')}</div>`;
    }
    if (k === 'travel')
      h = tr`<p><small>直接跳到飛行的某一段，油量不變。</small></p><div class="stack">${[['runway', tr`${s.dep?.name ?? ''} 跑道頭，準備起飛`], ...(s.abroad ? [['sea', tr`${s.abroad.short}近海，準備下降（會扣掉途中的油量）`]] : [...(s.plan?.points.length > 2 ? [['cruise', tr('巡航高度')]] : []), ['approach', tr`${codes((s.arr ?? s.dep).airport)} ${(s.arr ?? s.dep).name} 跑道，攔截 ILS 前`], ['final', tr('降落前最後階段')]])].map(([v, n]) => btn(n, 'travel', v)).join('')}</div>`;
    if (k === 'crew')
      h = tr`<div class="stack">${s.pilot.full ? btn(tr('我來飛'), 'auto', 0 as any, 'class="main"') : btn(tr('自動飛完這一趟'), 'auto', 1 as any, `class="main" ${s.flyable ? '' : 'disabled'}`)}</div><p style="margin-top:8px"><small>自動操作會做檢查表、後推、滑行、起飛、沿航路飛、降落，再滑到停機位。你一動操縱桿就會交還給你。</small></p>${toggle(tr('自動駕駛時協助'), 'opt', 'copilot', s.set.copilot, tr('沿航路飛時代為調高度、收放襟翼與起落架'))}${toggle(tr('負責塔台通話'), 'opt', 'radio', s.set.radio)}${T.heli ? toggle(tr('穩定系統'), 'opt', 'easy', s.set.easy, tr('放開桿子會自己停在空中並保持高度。關掉就要全程手動平衡，非常難')) : toggle(tr('輔助配平'), 'opt', 'easy', s.set.easy, tr('放開操縱桿時，傳統操縱盤的飛機也會保持姿態'))}${toggle(tr('滑行箭頭'), 'opt', 'guide', s.set.guide)}`;
    if (k === 'fail') {
      const F = faults(f);
      h = tr`<p><small>選擇要發生的故障，再照警告畫面處理。</small></p>${F.map(([a, b]) => toggle(b, 'fail', a, s.sys.fail[a])).join('')}${s.sys.fail.gear && !f.onGround && f.gear < 0.95 ? `<div class="row" style="margin-top:12px">${btn(tr('重力放輪'), 'gearAlt', '', 'class="main"')}</div>` : ''}<div class="row" style="margin-top:12px">${btn(tr('鳥擊'), 'birds')}${btn(tr('60 秒內隨機故障'), 'surprise')}${btn(tr('全部修好'), 'repair')}</div>`;
    }
    if (k === 'find')
      h = tr`${toggle(tr('在駕駛艙標出名稱'), 'key', 'names', s.set.names, s.coarse ? tr('兩指拉近會顯示更多') : tr('快速鍵 J，滾輪拉近會顯示更多'))}<label class="field"><span>找按鈕</span><input id="query" type="search" placeholder="例如 襟翼、APU、落地燈" value="${esc(this.query ?? '')}"></label><p><small>點一個名稱，會轉頭看向它並亮黃框。</small></p><div id="found">${this.finder()}</div>`;
    if (k === 'settings')
      h = tr`${toggle(tr('飛行資訊'), 'key', 'hud', s.set.hud !== false, tr('畫面上方、左邊和右邊的速度、高度、地圖與飛機狀態'))}${s.pit?.glass ? toggle(tr('抬頭顯示器'), 'key', 'headUp', s.set.headUp !== false, T.mil ? tr('駕駛艙正前方玻璃上的飛行資料') : tr('駕駛艙正前方玻璃上的飛行資料，關閉時玻璃會收到天花板')) : ''}${toggle(tr('按鈕名稱'), 'key', 'names', s.set.names, tr('標出駕駛艙裡所有可以使用的開關'))}${toggle(tr('聲音'), 'key', 'sound', s.set.sound)}${toggle(tr('塔台與機組語音'), 'opt', 'speech', s.set.speech)}${toggle(tr('操作說明旁白'), 'opt', GUIDE, s.coach.on)}${[
        ['engine', tr('引擎與環境')],
        ['radio', tr('塔台與機組')],
        ['guide', tr('旁白與廣播')],
      ]
        .map(
          ([v, n]) =>
            tr`<label class="field"><span>${n}音量</span><input type="range" min="0" max="1.5" step="0.05" value="${s.set.vol?.[v] ?? 1}" style="${filled(s.set.vol?.[v] ?? 1, 0, 1.5)}" data-vol="${v}"></label>`,
        )
        .join(
          '',
        )}<div class="field"><span>聲音測試</span><div class="row">${btn(tr('播放測試音'), 'soundTest', '')}</div><small id="soundState"></small></div>${toggle(tr('地名標籤'), 'opt', 'labels', s.set.labels)}${toggle(tr('附近飛機標籤'), 'opt', 'planes', s.set.planes, tr('標出空中其他飛機的航空公司、班號、距離和高度'))}<div class="field"><span>畫質</span><div class="row">${[
        ['auto', tr('自動')],
        ['high', tr('高')],
        ['low', tr('省電')],
      ]
        .map(([v, n]) => btn(n, 'quality', v, press(s.set.quality === v)))
        .join(
          '',
        )}</div></div><p style="margin-top:12px"><small>自動會依照每秒張數調整解析度，目前 ${Math.round(s.E.scale * 100)}%，每秒約 ${Math.round(1000 / Math.max(1, s.ms ?? 16))} 張。</small></p>`;
    if (B.dataset.k !== k || B.html !== h) {
      B.innerHTML = B.html = h;
      B.dataset.k = k;
      B.scrollTop = y;
      if (k === 'atc') $('talk').scrollTop = 1e6;
      if (k === 'map') this.bindMap();
    }
  }
  eta(m: number) {
    const v = this.sim.f.gs;
    return v < 30 ? tr('尚未起飛') : tr`約 ${Math.max(1, Math.round(m / v / 60))} 分鐘`;
  }
  phaseList(L) {
    const s = this.sim,
      f = s.f,
      by = (n: string) =>
        Math.max(
          0,
          L.findIndex((l) => l.name === n),
        ),
      a = s.atc.state,
      run = f.engines.every((e) => e.run);
    if (f.onGround) {
      if (a === 'landed' || a === 'taxiin')
        return by(f.type.prop ? tr('關車') : s.goalStand && f.gs < 0.5 && f.controls.park ? tr('停機') : tr('落地後'));
      if (!run) {
        for (const n of [tr('駕駛艙準備'), tr('啟動前')]) {
          const i = L.findIndex((l) => l.name === n);
          if (i >= 0 && !L[i].items.every((q) => q.done())) return i;
        }
        return by(
          f.type.turbo && !f.type.light
            ? f.engines[1].run && s.sys.fly[1]
              ? tr('啟動 1 號發動機')
              : tr('啟動 2 號發動機')
            : tr('啟動發動機'),
        );
      }
      if (a === 'lineup' || s.atc.atHold) return by(tr('起飛前'));
      return by(
        f.type.prop
          ? tr('滑行前')
          : f.type.turbo && !f.type.light
            ? L[by(tr('滑行前'))].items.every((q) => q.done())
              ? tr('滑行')
              : tr('滑行前')
            : L[by(tr('啟動後'))].items.every((q) => q.done())
              ? tr('滑行')
              : tr('啟動後'),
      );
    }
    if (s.plan?.phase === 'approach' || (f.agl < 900 && f.v[1] < -1)) return by(tr('落地前'));
    return f.agl < 3000 && f.v[1] > 0 ? by(tr('起飛後')) : by(f.type.prop ? tr('落地前') : tr('進場'));
  }
  bindMap() {
    const c = $('chart');
    this.m = this.m ?? { r: 9000, x: null, z: null };
    const D = new Map();
    c.onpointerdown = (e) => {
      D.set(e.pointerId, [e.clientX, e.clientY]);
      c.setPointerCapture(e.pointerId);
    };
    c.onpointermove = (e) => {
      const d = D.get(e.pointerId);
      if (!d) return;
      const k = (this.m.r * 2) / Math.min(c.clientWidth, c.clientHeight),
        f = this.sim.f;
      this.m.x ??= f.p[0];
      this.m.z ??= f.p[2];
      if (D.size > 1) {
        const o = [...D.entries()].find(([q]) => q !== e.pointerId)[1],
          a = hyp(d[0] - o[0], d[1] - o[1]),
          b = hyp(e.clientX - o[0], e.clientY - o[1]);
        this.m.r = clamp((this.m.r * a) / Math.max(b, 10), 500, this.sim.abroad ? 1500000 : 260000);
      } else {
        this.m.x -= (e.clientX - d[0]) * k;
        this.m.z -= (e.clientY - d[1]) * k;
      }
      D.set(e.pointerId, [e.clientX, e.clientY]);
      this.chart();
    };
    c.onpointerup = c.onpointercancel = (e) => D.delete(e.pointerId);
    c.onwheel = (e) => {
      e.preventDefault();
      this.m.r = clamp(this.m.r * Math.exp(e.deltaY * 0.0014), 500, this.sim.abroad ? 1500000 : 260000);
      this.chart();
    };
    this.chart();
  }
  chart() {
    const c = $('chart');
    if (!c) return;
    const g = c.getContext('2d'),
      f = this.sim.f;
    instrumentsMap.chart(g, this.sim, c.width, c.height, { radius: this.m.r, x: this.m.x ?? f.p[0], z: this.m.z ?? f.p[2] });
    if (this.m.x !== null) {
      g.strokeStyle = '#ffcf1a';
      g.lineWidth = 3;
      g.beginPath();
      g.openMap(c.width / 2 - 14, c.height / 2);
      g.lineTo(c.width / 2 + 14, c.height / 2);
      g.openMap(c.width / 2, c.height / 2 - 14);
      g.lineTo(c.width / 2, c.height / 2 + 14);
      g.stroke();
    }
  }

  // ---------- actions ----------
  on(a: string, v?: string, b?) {
    const s = this.sim,
      o = this.o,
      f = s.f;
    if (a === 'tab') return this.show(v);
    if (a === 'form') {
      this.form = v === undefined ? false : b?.closest('#page') ? false : true;
      this.jump = v === 'sky';
      this.hangar = v === 'fleet';
      $('page').scrollTop = 0;
      return this.free($('page'));
    }
    if (a === 'step') {
      const l = Object.keys(TYPES);
      return this.on('type', l[(l.indexOf(o.type) + +v + l.length) % l.length]);
    }
    if (a === 'from') {
      o.start = v;
      return this.free($('page'));
    }
    if (a === 'mute') {
      s.key('sound');
      b.classList.toggle('cut', !s.set.sound);
      return;
    }
    if (a === 'full') {
      document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {});
      return;
    }
    if (a === 'plan') return s.mode === 'fly' ? s.planner.fly() : s.planner.menu();
    if (a === 'resume') {
      const k = hangar.get(o.type, o.livery);
      if (!k) return;
      Object.assign(o, { from: k.icao, stand: k.stand, start: 'stand', state: 'cold', runway: '', arrive: '', home: false });
      if (o.to === o.from) o.to = '';
      o.kept = this.mark();
      this.free($('page'));
      this.preview();
      return;
    }
    if (a === 'start') {
      const arrive = ['final', 'ils'].includes(o.start),
        go = () =>
          this.begin({
            ...o,
            fuel: o.kept && o.kept === this.mark() ? hangar.get(o.type, o.livery)?.fuel : undefined,
            to: arrive ? null /* the airport shown is where it lands */ : o.to || null,
            via: overseas(o.to) ? [] : o.via,
            state: o.start === 'stand' ? o.state : 'ready',
          });
      return !arrive && o.via?.length && !overseas(o.to) ? s.planner.menu(go) : go();
    }
    if (a === 'swap') {
      const there = overseas(o.to);
      if (there) {
        // the other airport is on its own map: the same flight back starts there
        const key = own('last', there.region.id);
        save.set(own('last'), { ...o });
        save.set(key, {
          ...save.get(key, {}),
          ...o,
          from: o.to,
          to: o.from,
          via: [],
          runway: '',
          arrive: '',
          stand: '',
          home: false,
          kept: '',
        });
        return openMap(there.region.id);
      }
      if (o.to) {
        [o.from, o.to] = [o.to, o.from];
        o.via = [...(o.via ?? [])].reverse();
      }
    }
    if (a === 'pin') {
      if (v === o.from || v === o.to) return;
      o.to = v;
    }
    if (a === 'swap' || a === 'pin') {
      o.runway = o.arrive = o.stand = '';
      o.home = false;
      this.free($('page'));
      this.preview();
      return;
    }
    if (a === 'state') o.state = v;
    if (a === 'type') {
      if (b?.closest('.fleet') && !$('isleMap').clientWidth) this.form = false;
      const was = TYPES[o.type];
      o.type = v;
      o.livery = 0;
      o.stand = '';
      if (baseOf(v) && !baseOf(was.id) && o.from === REGION.home) {
        o.from = baseOf(v);
        o.home = true;
        o.runway = o.arrive = '';
        if (o.to === o.from) o.to = REGION.home;
      } else if (o.home && !baseOf(v)) {
        o.from = REGION.home;
        o.home = false;
        o.runway = o.arrive = '';
        if (o.to === o.from) o.to = REGION.away;
      }
    }
    if (a === 'type' && overseas(o.to) && !abroad(o.type, o.from).some((p) => p.icao === o.to)) {
      o.to = [REGION.away, REGION.home].find((i) => i !== o.from);
      o.arrive = '';
    }
    if (a === 'livery') o.livery = +v;
    if (a === 'traffic') o.traffic = !o.traffic;
    if (a === 'sky') {
      o.weather = +v;
      s.weather.i = +v;
    }
    if (['state', 'type', 'livery', 'traffic', 'sky'].includes(a)) {
      this.free($('page'));
      if (a === 'type' || a === 'livery') this.preview();
      return;
    }
    if (a === 'challenge') {
      const c = CHALLENGES.find((q) => q.id === v),
        end = c.end;
      return airportData(c.at).then((d) =>
        this.begin({
          type: c.type,
          from: c.at,
          runway: d.ends[end].name,
          start: 'final',
          dist: c.dist,
          weather: c.weather,
          wind: c.wind,
          gust: c.gust,
          hour: c.hour,
          fail: c.fail,
          challenge: c,
        }),
      );
    }
    if (a === 'event') {
      const e = [...RACES, ...PHOTOS].find((q) => q.id === v);
      return this.begin({
        type: e.type,
        from: e.from,
        start: 'air',
        weather: 0,
        wind: 3,
        from_: 40,
        hour: e.hour,
        event: e,
        traffic: false,
      });
    }
    if (a === 'lesson') {
      const l = [...COURSES, ...LESSONS].find((q) => q.id === v),
        st = { cold: ['stand', 'cold'], runway: ['runway'], final: ['final'], ils: ['ils'], air: ['air'] }[l.start];
      return this.begin({
        type: l.type,
        from: l.at,
        start: st[0],
        state: st[1] ?? 'ready',
        weather: 1,
        wind: 3,
        from_: 40,
        hour: 10,
        lesson: l,
        to: (l as any).to ?? null,
        traffic: false,
        dist: l.start === 'final' ? 5 : undefined,
      });
    }
    if (a === 'job') {
      const j = this.jobs[+v];
      return this.begin({
        type: j.type,
        from: j.from,
        to: j.tour ? null : j.to,
        start: 'stand',
        state: 'ready',
        weather: j.weather,
        wind: j.wind,
        from_: j.from_,
        gust: j.weather === 5 ? 10 : 0,
        hour: j.hour,
        payload: j.payload,
        job: j,
      });
    }
    if (a === 'gaze') {
      if (!s.gazeAt(v) && v === 'wind') this.on('panel', 'weather');
      $('view').focus({ preventScroll: true });
      return;
    }
    if (a === 'adviceHelp') {
      s.advice.help();
      return $('view').focus({ preventScroll: true });
    }
    if (a === 'adviceWhere') {
      s.gazeAt(s.advice.now?.id);
      return $('view').focus({ preventScroll: true });
    }
    if (a === 'adviceHide') {
      s.advice.hide();
      return $('view').focus({ preventScroll: true });
    }
    if (a.startsWith('tutor')) {
      if (a === 'tutorAgain') {
        this.closeSheet();
        return s.tutor.again();
      }
      const t = s.teacher;
      if (!t) return;
      if (a === 'tutorQuit') return (t as any).quit();
      if (a === 'tutorOk') t.ok();
      else if (a === 'tutorHelp') t.help();
      else if (a === 'tutorSkip') t.skip();
      else if (a === 'tutorWhere') t.point(t.step, true);
      else if (a === 'tutorExtra') t.step?.extra?.[1](s);
      $('view').focus({ preventScroll: true });
      return;
    }
    if (a === 'mend') {
      this.closeSheet();
      for (const k in s.sys.fail) this.repair(k);
      s.sys.reset(true);
      s.drill.reset();
      if (s.arr && s.arr.airport === s.airport?.d.icao) s.dep = s.arr;
      s.dest = null;
      s.plan = null;
      return s.travel('runway').then(() => {
        s.live = true;
        s.pause(false);
      });
    }
    if (a === 'retry') {
      s.drill.reset();
      this.closeSheet();
      return s.travel(v).then(() => {
        s.live = true;
        s.pause(false);
      });
    }
    if (a === 'find') {
      s.gazeAt(this.found[+v].id ?? null) ||
        (s.cams.view !== 'cockpit' && s.view('cockpit'),
        s.cams.gaze(this.found[+v].at),
        ((s.target as any) = { id: '@' + v, q: this.found[+v] }),
        setTimeout(() => {
          if (s.target?.id === '@' + v) s.target = null;
        }, 5000));
      return;
    }
    if (a === 'soundOn' || a === 'soundTest') {
      if (!s.set.sound) {
        s.set.sound = true;
        s.sound.mute(false);
        s.store();
      }
      s.sound.start();
      s.sound.unlock();
      setTimeout(() => {
        s.sound.chime();
        if (a === 'soundTest') s.sound.voice.speak('twr', s.sound.voice.split('twr', 'runway 10, cleared for take-off.') ?? [], 'radio');
      }, 150);
      return this.hush();
    }
    if (a === 'group') {
      const g = GROUPS.find((q) => q[0] === v);
      return g[3].includes(this.open) ? this.closePanel() : this.on('panel', this.pages[v] ?? g[3][0]);
    }
    if (a === 'page') {
      if (this.open === v) return;
      a = 'panel';
    }
    if (a === 'panel') {
      if (this.open === v) return this.closePanel();
      const moved = this.open && $('panel').getAttribute('style');
      this.open = v;
      const g = groupOf(v);
      if (g) this.pages[g[0] as any] = v;
      this.auto = undefined;
      if (!moved) $('panel').removeAttribute('style');
      this.draw();
      $('panel').lastElementChild.scrollTop = 0;
      /* a new page starts at its top */ return this.sync();
    }
    if (a === 'closePanel') return this.closePanel();
    if (a === 'quit') return this.quit();
    if (a === 'key') return s.key(v);
    if (a === 'keys') return this.keys();
    if (a === 'resume') {
      this.closeSheet();
      s.pause(false);
      return;
    }
    if (a === 'again') {
      this.closeSheet();
      return s.begin(this.last as any);
    }
    if (a === 'home') {
      this.closeSheet();
      return this.menu();
    }
    if (a === 'less') {
      this.k?.turn?.(1);
      return this.knob(this.k, $('knob').firstElementChild.textContent);
    }
    if (a === 'more') {
      this.k?.turn?.(-1);
      return this.knob(this.k, $('knob').firstElementChild.textContent);
    }
    if (a === 'press') {
      this.k?.act?.();
      return this.sync();
    }
    if (a === 'read') {
      s.sound.start();
      s.coach.help();
    }
    if (a === 'ask') s.atc.options()[+v]?.run();
    if (a === 'opt') {
      s.set[v] = !s.set[v];
      if (v === 'easy') f.easy = s.set.easy;
      if (v === 'speech' && !s.set.speech) {
        globalThis.speechSynthesis?.cancel?.();
        s.sound.voice.stop('radio');
      }
      if (v === GUIDE) {
        if (!s.set[GUIDE]) s.coach.hush();
      }
      s.store();
    }
    if (a === 'season') {
      s.set.season = +v;
      s.store();
    }
    if (a === 'quality') {
      s.terrain.tier = v === 'low' ? 1 : 0;
      s.set.quality = v;
      s.light();
      s.tuneAt = 0;
      s.store();
    }
    if (a === 'leadList') {
      const l = s.sys.checklists()[this.checked];
      this.closePanel();
      return s.drill.lead(l.name);
    }
    if (a === 'item' || a === 'where' || a === 'runList') {
      const l = s.sys.checklists()[this.checked];
      if (a === 'runList') s.pilot.runList(l.name);
      else {
        const i = a === 'item' ? l.items[+v] : l.items.find((q) => !q.done());
        if (i) {
          if (s.gazeAt(i.id)) this.note(tr`${i.t}：${i.v}`, false, 1800);
          else if (!i.done()) {
            i.run();
            this.note(tr`${i.t}：已請組員處理`, false, 2200);
          }
        }
      }
    }
    if (a === 'direct') {
      s.plan.direct(+v, f);
      s.ap.lat = 'NAV';
    }
    if (a === 'cruise') {
      s.plan.cruise = clamp(s.plan.cruise + (v as any) * 304.8, 610, f.type.ceiling * FT);
    }
    if (a === 'cmd') s.do(v);
    if (a === 'zoom') {
      this.m.r = clamp(this.m.r * ((v as any) > 0 ? 1.6 : 0.625), 500, this.sim.abroad ? 1500000 : 260000);
      return this.chart();
    }
    if (a === 'centre') {
      this.m.x = this.m.z = null;
      return this.chart();
    }
    if (a === 'warp') {
      const x = this.m.x ?? f.p[0],
        z = this.m.z ?? f.p[2];
      if (!mapped(x, z, 9000)) return this.note(tr('地圖中央超出範圍'));
      return s.travel([x, z]);
    }
    if (a === 'wx') s.weather.i = +v;
    if (a === 'wxAuto') {
      s.weather.auto = !s.weather.auto;
      s.sky.left = 45;
    }
    if (a === 'push') {
      if (v === 'stop') s.ground.stopPush();
      else {
        if (s.sys.lights) s.sys.lights.beacon = true;
        s.ground.startPush(-v || 0 ? +v : 0);
      }
    }
    if (a === 'bridge') {
      const on = s.ground.docked > 0.5 || s.airport.bridges.find((q) => q.s === s.stand)?.want;
      s.ground.bridge(!on);
      this.note(on ? tr('空橋撤離') : tr('空橋靠接'));
    }
    if (a === 'crew') {
      const on = s.ground.call(v);
      if (v === 'gpu') s.sys.ext = on && s.sys.ext;
      if (v === 'fuel' && on) this.note(tr('加油車抵達後，用油量滑桿設定油量'), false, 3500);
    }
    if (a === 'cam') {
      s.view(v);
    }
    if (a === 'look') {
      s.cams.look(+v);
      return;
    }
    if (a === 'photo') return this.photo();
    if (a === 'film') return this.film();
    if (a === 'travel') {
      this.closePanel();
      return s.travel(v);
    }
    if (a === 'auto') {
      if (+v) {
        if (!s.flyable) return;
        s.pilot.begin();
        this.note(tr('自動操作接手飛行'));
      } else {
        s.pilot.stop();
        this.note(tr('改由你操控'));
      }
    }
    if (a === 'fail') {
      s.sys.fail[v] = !s.sys.fail[v];
      if (v === 'press' && s.sys.fail[v] && s.f.altitude < 3100) s.note(tr('爬到 10,000 呎以上，客艙氣壓才會掉到危險的程度'), false, 3500);
      if (v === 'gear' && s.sys.fail[v] && s.f.gear > 0.95) s.note(tr('收起起落架以後，下次就放不下來'), false, 3500);
      if (!s.sys.fail[v]) this.repair(v);
    }
    if (a === 'repair') {
      for (const k in s.sys.fail) this.repair(k);
      s.sys.fail = {};
      s.sys.hurt = 0;
      s.f.gravity = false;
      s.sys.fired.fill(false);
      s.surprise = 0;
    }
    if (a === 'birds') s.birds();
    if (a === 'gearAlt') s.do('gearAlt');
    if (a === 'surprise') {
      s.surprise = 8 + Math.random() * 50;
      this.note(tr('60 秒內會發生一個故障'));
    }
    if (a === 'follow') {
      s.cams.free = null;
      $('back').hidden = true;
      return;
    }
    if (a === 'filmPlay') {
      this.rolling = !this.rolling;
      b.textContent = this.rolling ? tr('暫停') : tr('播放');
      return;
    }
    if (a === 'filmView') {
      const l = ['chase', 'flyby', 'tower', 'wing', 'tail', 'gear', 'show'],
        n = l[(l.indexOf(s.cams.view) + 1) % l.length];
      return s.cams.set(n);
    }
    if (a === 'filmEnd') return this.filmEnd();
    if (a === 'snap') return this.snap();
    if (a === 'photoEnd') return this.photoEnd();
    this.sync();
    this.draw();
  }
  repair(k: string) {
    const s = this.sim,
      m = /(engine|fire)(\d)/.exec(k);
    if (m) {
      const e = s.f.engines[(m[2] as any) - 1];
      if (e) {
        e.fail = false;
        e.fire = false;
        s.sys.fired[(m[2] as any) - 1] = false;
        if (!s.f.onGround && m[1] === 'engine') {
          s.sys.master[(m[2] as any) - 1] = true;
          e.run = true;
        }
      }
    }
    s.sys.fail[k] = false;
    s.drill.mended();
  }
  input(e: Event) {
    const s = this.sim,
      i = e.target,
      v = +(i as any).value;
    if ((i as any).id === 'query') {
      this.query = (i as any).value;
      $('found').innerHTML = this.finder();
      return;
    }
    if ((i as any).dataset.vol) {
      s.set.vol = { ...s.set.vol, [(i as any).dataset.vol]: v };
      s.volumes();
      s.store();
      return;
    }
    const set = (t: string) => {
      const q = $((i as any).id + 'Out');
      if (q) q.textContent = t;
    };
    const o = this.o;
    if ((i as any).id === 'hour') {
      o.hour = v;
      s.minuteOfDay = v * 60;
      s.applyWeather(1);
      set(hm(v));
    }
    if ((i as any).id === 'wind') {
      o.wind = v;
      set(tr`${v} 節`);
    }
    if ((i as any).id === 'from_') {
      o.from_ = v;
      set(`${String(v).padStart(3, '0')}°`);
    }
    if ((i as any).id === 'gust') {
      o.gust = v;
      set(tr`+${v} 節`);
    }
    if ((i as any).id === 'wxHour') {
      s.minuteOfDay = v * 60;
      set(hm(v));
    }
    if ((i as any).id === 'wxWind') {
      s.weather.wind = v;
      set(tr`${v} 節`);
    }
    if ((i as any).id === 'wxFrom') {
      s.weather.from = v;
      set(`${String(v).padStart(3, '0')}°`);
    }
    if ((i as any).id === 'wxGust') {
      s.weather.gust = v;
      set(tr`+${v} 節`);
    }
    if ((i as any).id === 'fuelKg' || (i as any).id === 'loadKg') {
      const f = s.f;
      f[(i as any).id === 'fuelKg' ? 'fuel' : 'payload'] = v;
      set(tr`${num(v)} 公斤`);
      $('gross').textContent = num(f.mass);
      $('over').textContent =
        f.mass > f.type.maxTake ? tr('超過最大起飛重量') : f.mass > f.type.maxLand ? tr('高於最大落地重量') : tr('在限制內');
    }
    if ((i as any).id === 'filmAt') {
      const r = s.replay;
      this.replayAt = r.start + ((r.end - r.start) * v) / 1000;
      s.cams.trail = null;
    }
    if ((i as any).id === 'photoFov') s.cams.drone.fov = v;
    if ((i as any).id === 'photoHour') {
      s.minuteOfDay = v * 60;
      s.applyWeather(1);
    }
  }
  change(e: Event) {
    const i = e.target,
      o = this.o,
      k = (i as any).dataset.k ?? (i as any).id;
    if ((i as any).id === 'lang') {
      save.set('lang', (i as any).value);
      save.set(own('last'), { ...o });
      // Each language has its own page. The address carries the choice where nothing can be kept.
      const to = (i as any).value;
      location.href = new URL((to === 'zh' ? './' : `${to}/`) + (save.get('lang') === to ? '' : `#lang=${to}`), document.baseURI).href;
      return;
    }
    if ((i as any).id === 'region') {
      save.set(own('last'), { ...o });
      return openMap((i as any).value);
    }
    if ((i as any).id === 'lists') {
      this.checked = +(i as any).value;
      this.auto = false;
      (i as any).blur();
      return this.draw();
    }
    if (!['from', 'to', 'start', 'stand', 'runway', 'arrive'].includes(k)) return;
    o[k] = (i as any).value;
    if (k === 'from') {
      o.stand = o.runway = '';
      if (o.to === o.from) {
        o.to = '';
        o.arrive = '';
      }
    }
    if (k === 'to') o.arrive = '';
    this.free($('page'));
    if (k === 'from' || k === 'stand') this.preview();
  }

  // ---------- replay and photographs ----------
  film() {
    const s = this.sim,
      r = s.replay;
    if (r.f.length < 20) return;
    this.closeSheet();
    this.closePanel();
    s.pause(true);
    $('note').classList.remove('on');
    this.was = s.cams.view;
    this.replaying = true;
    this.rolling = true;
    this.replayAt = Math.max(r.start, r.end - 45);
    $('film').hidden = false;
    $('film').querySelector('button').textContent = tr('暫停');
    $('bar').hidden = true;
    s.cams.set('chase');
  }
  filmEnd() {
    this.replaying = false;
    $('film').hidden = true;
    $('bar').hidden = false;
    this.sim.view(this.was ?? 'cockpit');
    this.quit();
  }
  photo() {
    const s = this.sim;
    if (this.photoOpen) return this.photoEnd();
    this.closePanel();
    this.was = s.cams.view;
    const c = s.cams.get(s.f, 0),
      D = s.cams.drone;
    if (this.was === 'cockpit') s.cams.set('drone');
    else {
      s.cams.view = 'drone';
      D.p.copy(c.eye);
      const F = c.F.clone().normalize();
      D.yaw = Math.atan2(F.x, -F.z);
      D.tilt = Math.asin(F.y);
      D.fov = c.fov;
    }
    this.photoOpen = true;
    if (s.mission?.p) s.mission.compose(D);
    slide($('photoFov'), D.fov);
    slide($('photoHour'), s.minuteOfDay / 60);
    $('shutter').hidden = false;
    $('bar').hidden = $('touch').hidden = $('goal').hidden = true;
    this.note(s.coarse ? tr('拖動畫面四處看，兩指縮放') : tr('拖曳轉動、WASD 移動、Q E 升降'), false, 3000);
  }
  photoEnd() {
    this.photoOpen = false;
    $('shutter').hidden = true;
    $('bar').hidden = false;
    $('touch').hidden = !this.sim.coarse;
    this.objective();
    this.sim.view(this.was ?? 'cockpit');
  }
  snap() {
    const s = this.sim;
    s.render(0);
    const url = $('view').toDataURL('image/jpeg', 0.92);
    const j = s.mission?.e.kind === 'photo' && !s.ui.replaying ? s.mission.judge() : null;
    this.sheet(
      tr`<img src="${url}" alt="拍下的畫面">${!j ? '' : j.ok ? tr`<h2>${s.mission.e.name}　${j.score} 分</h2><dl>${j.rows.map((r) => tr`<dt>${r[0]}　${r[3]}</dt><dd class="n">${Math.round((r[1] as any) * (r[2] as any))}</dd>`).join('')}</dl>${j.old ? tr`<p><small>先前最佳 ${j.old} 分。</small></p>` : ''}` : tr`<h2>還沒拍到</h2><p>${j.why}</p>`}<div class="row">${!j ? '' : `<button data-ui="aimPhoto"${j.ok ? '' : ' class="main"'}>${j.ok ? tr('再拍一張') : tr('幫我對準，再拍一次')}</button>`}<button data-ui="keepPhoto"${j && !j.ok ? '' : ' class="main"'}>下載照片</button>${j ? tr('<button data-ui="flyOn">繼續飛</button>') : ''}${j?.ok ? btn(tr('回主選單'), 'menu') : ''}${j ? '' : btn(tr('關閉'), 'closeSheet')}</div>`,
    );
    const on = (k: string, fn) => {
      const b = $('sheet').querySelector(`[data-ui=${k}]`);
      if (b)
        b.onclick = (e) => {
          e.stopPropagation();
          fn();
        };
    };
    on('aimPhoto', () => {
      this.closeSheet();
      s.mission.compose(s.cams.drone);
    });
    on('flyOn', () => {
      this.closeSheet();
      if (this.photoOpen) this.photoEnd();
    });
    $('sheet').querySelector('[data-ui=keepPhoto]').onclick = () => {
      const a = document.createElement('a');
      a.href = url;
      a.download = tr('台灣飛行模擬.jpg');
      a.click();
    };
    on('closeSheet', () => this.closeSheet());
  }

  // ---------- every frame ----------
  update(dt: number, f, cam) {
    const s = this.sim;
    if (this.replaying) {
      const r = s.replay;
      if (this.rolling) {
        this.replayAt += dt;
        if (this.replayAt >= r.end) {
          this.replayAt = Math.max(r.start, r.end - 45);
          s.cams.trail = null;
        }
        slide($('filmAt'), ((this.replayAt - r.start) / (r.end - r.start || 1)) * 1000);
      }
    }
    if (s.mode === 'menu') {
      if (this.tab === 'free' && (this.mapAt = (this.mapAt ?? 0) + dt) > 1.5) {
        this.mapAt = 0;
        if (this.form) this.drawMap();
        this.isle();
      }
      for (const p of [...this.places, ...this.ports]) p.el.hidden = true;
      return;
    }
    {
      const b = $('back'),
        off = !(s.cams.fixed && s.cams.free);
      if (b.hidden !== off) b.hidden = off;
    }
    this.slow += dt;
    if (this.slow > 0.5) {
      this.slow = 0;
      if (this.open === 'map') this.chart();
      else if (
        this.open &&
        !$('panel').contains(document.activeElement?.matches?.('input,.choice') ? document.activeElement : null) &&
        !$('panel').matches(':active')
      )
        this.draw();
      if (s.job) this.objective();
      if (s.teacher) {
        const e = $('live'),
          t = s.teacher.step?.live?.(s) ?? '';
        if (e && e.textContent !== t) e.textContent = t;
        if (s.drill.on || this.lid !== s.teacher.id()) {
          this.lid = s.teacher.id();
          this.objective();
          const q = $('live');
          if (q && q.textContent !== t) q.textContent = t;
        }
      }
    }
    this.planes(cam);
    this.names(cam);
    this.inspect(cam);
  }
  project(p: number[], w: number, h: number) {
    const v = V(p[0], p[1], p[2]).applyMatrix4(this.sim.E.camera.matrixWorldInverse);
    if (v.z > -1) return null;
    v.applyMatrix4(this.sim.E.camera.projectionMatrix);
    return Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1 ? null : [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
  }
  /** Behind a mountain. Looked up twice a second. */
  hidden(e: { x: number; y: number; z: number }, q) {
    const now = performance.now();
    if (now - (q.hidAt ?? -1e9) < 500) return q.hid;
    q.hidAt = now;
    q.hid = false;
    for (let k = 1; k < 24 && !q.hid; k++) {
      const t = k / 24;
      q.hid = this.sim.terrain.ground(e.x + (q.p[0] - e.x) * t, e.z + (q.p[2] - e.z) * t) > e.y + (q.p[1] - e.y) * t;
    }
    return q.hid;
  }
  /** Name, distance and height of the nearest aircraft in the air. */
  planes(cam) {
    this.crafts ??= Array.from({ length: 6 }, () => {
      const el = document.createElement('span');
      el.className = 'craft';
      el.hidden = true;
      $('labels').append(el);
      return { el, text: '' };
    });
    const s = this.sim,
      f = s.f,
      inside = cam.cabin,
      on =
        s.set.planes !== false &&
        s.mode === 'fly' &&
        !cam.window &&
        !['walk', 'gear'].includes(s.cams.view) &&
        !this.photoOpen &&
        !this.replaying,
      e = cam.eye,
      w = innerWidth,
      h = innerHeight,
      used = (this.marks = []);
    if (!on && this.crafts.every((c) => c.el.hidden)) return;
    const L = on
      ? s.traffic.list
          .filter((q) => !q.onGround)
          .map((q) => ({ q, d: hyp(q.p[0] - e.x, q.p[1] - e.y, q.p[2] - e.z) }))
          .filter((k) => k.d < 34000 && k.d > 120)
          .sort((a, b) => a.d - b.d)
      : [];
    let n = 0;
    const top = s.coarse ? (h > w ? 188 : 130) : 92,
      sh = Math.sin(f.heading),
      ch = Math.cos(f.heading);
    for (const { q, d } of L) {
      if (n >= (s.coarse ? 3 : 6)) break;
      const x = q.p[0] - e.x,
        y = q.p[1] - e.y - (d * d) / 12742000,
        z = q.p[2] - e.z;
      if (inside) {
        /* only what shows through the windshield */ const a = x * sh - z * ch,
          b = x * ch + z * sh,
          up = Math.atan2(y, hyp(a, b)) - f.pitch;
        if ((a < 0 && Math.abs(b) < -a * 0.3) || up < -0.16 || up > 0.42) continue;
      }
      const at = this.project([x, y, z], w, h);
      if (
        !at ||
        at[0] < 60 ||
        at[0] > w - 60 ||
        at[1] < top - 32 ||
        at[1] > h - 90 ||
        used.some((u) => Math.abs(u[0] - at[0]) < 150 && Math.abs(u[1] - at[1]) < 46)
      )
        continue;
      if (!inside && d > 800 && this.hidden(e, q)) continue;
      used.push(at);
      const c = this.crafts[n++],
        who = airlineOf(q.callsign),
        text = `${who ? who.name + ' ' : ''}${q.callsign}　${q.type.short}|${tr`${(d / NM).toFixed(d < 18520 ? 1 : 0)} 浬　${(Math.round(q.p[1] / FT / 100) * 100).toLocaleString('en-US')} 呎`} ${q.vy > 2 ? '↑' : q.vy < -2 || q.state === 'final' ? '↓' : ''}`;
      if (text !== c.text) {
        c.text = text;
        const [a, b] = text.split('|');
        c.el.innerHTML = `<b>${a}</b><small>${b}</small>`;
      }
      c.el.classList.toggle('near', q.alert > 0);
      const under = at[1] < top;
      /* no room above it: the name hangs below */ c.el.classList.toggle('under', under);
      c.el.style.transform = `translate(${at[0]}px,${at[1] + (under ? 22 : -22)}px) translate(-50%,${under ? 0 : -100}%)`;
      c.el.hidden = false;
    }
    for (; n < 6; n++) this.crafts[n].el.hidden = true;
  }
  names(cam) {
    const s = this.sim;
    if (this.tipAt && Math.abs(s.cams.yaw - this.tipAt[0]) + Math.abs(s.cams.tilt - this.tipAt[1]) > 2) this.tip(null);
    const own = this.project([s.f.p[0] - cam.eye.x, s.f.p[1] - cam.eye.y, s.f.p[2] - cam.eye.z], innerWidth, innerHeight),
      wide = own
        ? (((s.f.type.span * 0.62) / Math.max(5, hyp(s.f.p[0] - cam.eye.x, s.f.p[1] - cam.eye.y, s.f.p[2] - cam.eye.z))) * innerHeight) /
          2 /
          Math.tan((cam.fov * Math.PI) / 360)
        : 0;
    const on = s.set.labels && !cam.cabin && !cam.window && !['walk', 'gear'].includes(s.cams.view) && !this.photoOpen && !this.replaying,
      e = cam.eye,
      w = innerWidth,
      h = innerHeight,
      used = [];
    for (const p of [...this.ports, ...this.places]) {
      const x = (p.x as any) - e.x,
        z = (p.z as any) - e.z,
        d = hyp(x, z);
      let q = null;
      if (on && d < 60000 && d > 2500) {
        p.y ??= s.terrain.ground(p.x as any, p.z as any);
        q = this.project([x, p.y + 60 + ((p.name as any).includes('101') ? 480 : 0) - e.y - (d * d) / 12742000, z], w, h);
      }
      if (q && q[1] < (s.coarse ? (h > w ? 188 : 130) : 78)) q = null;
      if (q && !s.coarse && (q[0] < 50 || (q[0] > w - 230 && q[1] < 440))) q = null;
      if (q && own && Math.abs(q[0] - own[0]) < wide + 60 && Math.abs(q[1] - 30 - own[1]) < wide * 0.28 + 22) q = null;
      if (q && this.marks.some((u) => Math.abs(u[0] - q[0]) < 190 && Math.abs(u[1] - q[1]) < 46)) q = null;
      if (q && used.some((u) => Math.abs(u[0] - q[0]) < 90 && Math.abs(u[1] - q[1]) < 34)) q = null;
      p.el.hidden = !q;
      if (q) {
        used.push(q);
        p.el.style.transform = `translate(${q[0]}px,${q[1] - 22}px) translate(-50%,-100%)`;
      }
    }
  }
  inspect(cam) {
    const s = this.sim,
      P = s.inspecting;
    if (!P) return;
    if (!this.inspectEl) {
      s.walk = {};
      this.inspectEl = P.map(([n], i) => {
        const b = document.createElement('button');
        b.textContent = n as any;
        b.onclick = () => {
          const p = P[i],
            r = rotate(s.f.q, p[1]),
            d = hyp(s.f.p[0] + r[0] - s.cams.foot.p.x, s.f.p[2] + r[2] - s.cams.foot.p.z);
          if (d > 9) return s.note(tr('再走近一點'));
          s.walk[i] = true;
          b.classList.add('done');
          s.note(tr`${n}：${p[2]}`, false, 4200);
          s.sound.click();
          if (Object.keys(s.walk).length === P.length) setTimeout(() => s.note(tr('外部檢查完成，飛機狀況良好'), false, 4000), 3000);
        };
        $('labels').append(b);
        return b;
      });
    }
    const far = P.map(([, a], i) => {
      const r = rotate(s.f.q, a);
      return [hyp(s.f.p[0] + r[0] - cam.eye.x, s.f.p[2] + r[2] - cam.eye.z) + (s.walk[i] ? 30 : 0), i];
    })
      .sort((a, b) => a[0] - b[0])
      .slice(0, 3)
      .map((v) => v[1]);
    P.forEach(([, at_], i) => {
      const r = rotate(s.f.q, at_),
        q = !far.includes(i)
          ? null
          : this.project([s.f.p[0] + r[0] - cam.eye.x, s.f.p[1] + r[1] - cam.eye.y, s.f.p[2] + r[2] - cam.eye.z], innerWidth, innerHeight),
        b = this.inspectEl[i];
      b.hidden = !q;
      if (q) b.style.transform = `translate(${q[0]}px,${q[1]}px) translate(-50%,-50%)`;
    });
  }
}
