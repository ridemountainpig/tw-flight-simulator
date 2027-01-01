// Landmarks: names on the outside view and the map, sights for tours, and the two towers that need their own shape.
import { Shape, KIND } from './core';
import { tr } from './lang';
import { REGION } from './region';
const TAIWAN = (): [string, number, number][] => [
  [tr('台北 101'), 92299, -125899],
  [tr('淡水河口'), 76618, -141547],
  [tr('陽明山'), 90428, -141851],
  [tr('基隆港'), 110418, -138338],
  [tr('九份'), 120435, -134510],
  [tr('龜山島'), 131507, -104952],
  [tr('石門水庫'), 60159, -101144],
  [tr('新竹'), 32356, -100167],
  [tr('雪山'), 59043, -53619],
  [tr('太魯閣峽谷'), 85357, -30492],
  [tr('清水斷崖'), 105641, -35833],
  [tr('花蓮市'), 97291, -8857],
  [tr('合歡山'), 63219, -27054],
  [tr('高美濕地'), -10151, -45637],
  [tr('台中市'), 2439, -27468],
  [tr('日月潭'), 27096, 4737],
  [tr('玉山'), 31365, 47590],
  [tr('阿里山'), 15627, 43186],
  [tr('嘉義市'), -20534, 46502],
  [tr('台南市'), -45627, 100490],
  [tr('曾文水庫'), -11256, 70877],
  [tr('高雄 85 大樓'), -35957, 142632],
  [tr('旗津'), -37332, 145586],
  [tr('大武山'), 11412, 140977],
  [tr('台東市'), 51357, 126718],
  [tr('三仙台'), 78667, 85732],
  [tr('綠島'), 86339, 137075],
  [tr('小琉球'), -28847, 172735],
  [tr('澎湖跨海大橋'), -112331, 27585],
  [tr('虎頭埤'), -31776, 96319],
  [tr('恆春'), 9811, 210077],
  [tr('墾丁'), 15188, 216384],
  [tr('鵝鑾鼻'), 20877, 221249],
  [tr('蘭嶼'), 92714, 204921],
  [tr('金門'), -231174, -62796],
  [tr('馬祖南竿'), -72008, -249983],
  [tr('馬祖北竿'), -65971, -257376],
  [tr('馬祖東引'), -15974, -273180],
  [tr('馬祖莒光'), -71120, -228927],
  [tr('彭佳嶼'), 142831, -192255],
];
const KANTO = (): [string, number, number][] => [
  [tr('富士山'), -51887, 26522],
  [tr('江之島'), 16347, 33256],
  [tr('鎌倉'), 22355, 31100],
  [tr('橫濱港未來'), 30058, 16107],
  [tr('東京鐵塔'), 40361, -6504],
  [tr('東京晴空塔'), 46278, -12224],
  [tr('新宿'), 35495, -9947],
  [tr('皇居'), 41031, -9458],
  [tr('彩虹大橋'), 42010, -4062],
  [tr('東京迪士尼'), 52594, -3651],
  [tr('東京灣海螢'), 52141, 15121],
  [tr('筑波山'), 72521, -69665],
  [tr('霞浦'), 97866, -48955],
  [tr('犬吠埼'), 142151, -11969],
  [tr('幕張'), 66558, -5372],
  [tr('九十九里濱'), 104209, 7763],
  [tr('高尾山'), -5111, -2785],
  [tr('蘆之湖'), -27185, 43729],
  [tr('伊豆大島'), 8609, 95238],
  [tr('房總半島野島埼'), 53310, 77140],
  [tr('川越'), 16574, -36089],
];
export const PLACES = (REGION.id === 'jp' ? KANTO() : TAIWAN()).map(([name, x, z]) => ({ name, x, z }));
/** Towers with a shape of their own, and where they stand. */
export const TOWERS: [() => Shape, number, number][] =
  REGION.id === 'jp'
    ? [
        [skytree, 46278, -12224],
        [tokyoTower, 40361, -6504],
      ]
    : [
        [taipei101, 92299, -125899],
        [sky85, -35957, 142632],
      ];
/** Places away from every airport, named on the large map. */
export const ISLES = PLACES.filter((p) =>
  [
    tr('小琉球'),
    tr('綠島'),
    tr('蘭嶼'),
    tr('墾丁'),
    tr('金門'),
    tr('馬祖南竿'),
    tr('馬祖東引'),
    tr('彭佳嶼'),
    tr('富士山'),
    tr('伊豆大島'),
    tr('筑波山'),
  ].includes(p.name),
);
/** Taipei 101: eight flared tiers on a tapering base, 508 m. */
export function taipei101() {
  const B = new Shape(),
    glass = '#5f8f86',
    q = (w0: number, w1: number, y0: number, y1: number, c: string, k: number) => {
      const a = w0 / 2,
        b = w1 / 2,
        r = (w: number, y: number) => [
          [-w, y, w],
          [w, y, w],
          [w, y, -w],
          [-w, y, -w],
        ],
        L = r(a, y0),
        H = r(b, y1);
      B.look(c, k);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        B.quad(L[i], L[j], H[j], H[i], [0, y0, w0, y0, w0, y1, 0, y1]);
      }
      B.look('#4c5a57', 0).quad(H[0], H[1], H[2], H[3]);
    };
  q(120, 120, -10, 28, '#b9b7ad', KIND.concrete);
  q(62, 48, 0, 118, glass, KIND.glass);
  let y = 118;
  for (let i = 0; i < 8; i++) {
    q(44, 53, y, y + 33.6, glass, KIND.glass);
    B.look('#cdd2cd', 0).box(55, 1.4, 55, 0, y + 32.6, 0);
    for (let f = 1; f < 8; f++) {
      const w = 44 + (9 * f) / 8 + 0.3;
      B.look('#8fb0a6', 0).box(w, 0.5, w, 0, y + f * 4.2, 0);
    }
    y += 33.6;
  }
  q(36, 30, y, y + 26, glass, KIND.glass);
  q(22, 20, y + 26, y + 46, '#9fb3ac', 0);
  q(14, 10, y + 46, y + 62, '#9fb3ac', 0);
  B.look('#d8dcdc', 0)
    .tube([0, y + 62, 0], [0, 500, 0], 2.6, 1, 10)
    .look('#ff3b2a', KIND.light)
    .tube([0, 500, 0], [0, 508, 0], 1, 0.4, 8);
  return B;
}
/** Kaohsiung 85 Sky Tower: two legs joined above an opening, 378 m. */
export function sky85() {
  const B = new Shape(),
    g = '#7f97a8';
  for (const k of [1, -1]) B.look(g, KIND.glass).box(26, 175, 44, k * 27, 0, 0);
  B.look(g, KIND.glass)
    .box(80, 60, 44, 0, 120, 0)
    .box(44, 165, 44, 0, 180, 0)
    .look('#b9c3ca', 0)
    .box(47, 2, 47, 0, 240, 0)
    .box(47, 2, 47, 0, 300, 0)
    .look(g, KIND.glass)
    .box(26, 22, 26, 0, 345, 0, 0.7)
    .look('#d8dcdc', 0)
    .tube([0, 366, 0], [0, 378, 0], 1.4, 0.4, 8);
  return B;
}
/** A lattice mast: four or three legs that lean in, with rings and crossed bars. */
function lattice(B: Shape, legs: number, turn: number, r: (y: number) => number, ys: number[], thick: number, tone: (y: number) => string) {
  const p = (i: number, y: number) => [
    Math.cos(turn + (i / legs) * 2 * Math.PI) * r(y),
    y,
    Math.sin(turn + (i / legs) * 2 * Math.PI) * r(y),
  ];
  for (let n = 0; n < ys.length - 1; n++) {
    const a = ys[n],
      b = ys[n + 1],
      w = thick * (0.45 + 0.55 * (1 - a / ys[ys.length - 1]));
    B.look(tone(a), 0);
    for (let i = 0; i < legs; i++) {
      B.tube(p(i, a), p(i, b), w, w, 5);
      B.tube(p(i, a), p(i + 1, b), w * 0.5, w * 0.5, 4);
      B.tube(p(i + 1, a), p(i, b), w * 0.5, w * 0.5, 4);
      B.tube(p(i, b), p(i + 1, b), w * 0.6, w * 0.6, 4);
    }
  }
}
/** Tokyo Skytree, 634 m: a mast that turns from a triangle into a round one, with two decks. */
export function skytree() {
  const B = new Shape(),
    white = '#dfe6ea',
    r = (y: number) => 34 * (1 - y / 497) ** 1.5 + 8.5;
  const ys = [];
  for (let y = 0; y <= 340; y += 20) ys.push(y);
  lattice(B, 3, 0.5, r, ys, 1.9, () => white);
  lattice(
    B,
    12,
    0.2,
    (y) => 8.6 + 5 * Math.min(1, y / 160),
    ys,
    0.8,
    () => white,
  );
  const deck = (y: number, low: number, high: number, h: number) =>
    B.look('#c9d3d9', 0)
      .tube([0, y - 9, 0], [0, y, 0], 9, low, 24)
      .look('#54707f', KIND.glass)
      .tube([0, y, 0], [0, y + h, 0], low, high, 24)
      .look('#d5dde2', 0)
      .tube([0, y + h, 0], [0, y + h + 2.5, 0], high + 0.8, high - 2, 24);
  deck(340, 15.5, 20, 20);
  B.look(white, 0).tube([0, 362, 0], [0, 445, 0], 9, 8, 16);
  deck(445, 11, 14, 11);
  B.look(white, 0)
    .tube([0, 458, 0], [0, 497, 0], 7.5, 6, 14)
    .tube([0, 497, 0], [0, 560, 0], 3.6, 3.2, 12)
    .tube([0, 560, 0], [0, 628, 0], 2.6, 1.6, 10)
    .look('#ff3b2a', KIND.light)
    .tube([0, 628, 0], [0, 634, 0], 1, 0.5, 8);
  return B;
}
/** Tokyo Tower, 333 m, orange and white. */
export function tokyoTower() {
  const B = new Shape(),
    tone = (y: number) => (y < 130 ? '#d8401c' : Math.floor((y - 130) / 29) % 2 ? '#e9e6e0' : '#d8401c'),
    r = (y: number) => 62 * Math.exp(-y / 78) + 4.5 * (1 - y / 420);
  const ys = [0, 18, 36, 54, 72, 90, 106, 120, 134, 146, 159, 174, 188, 203, 217, 232, 246];
  lattice(B, 4, Math.PI / 4, r, ys, 2.1, tone);
  B.look('#ece9e2', 0)
    .box(32, 11, 32, 0, 145, 0)
    .look('#4d6573', KIND.glass)
    .box(32.6, 4, 32.6, 0, 148, 0)
    .look('#ece9e2', 0)
    .box(13, 7, 13, 0, 249, 0)
    .look('#d8401c', 0)
    .tube([0, 255, 0], [0, 290, 0], 2, 1.6, 8)
    .look('#e9e6e0', 0)
    .tube([0, 290, 0], [0, 326, 0], 1.4, 0.8, 8)
    .look('#ff3b2a', KIND.light)
    .tube([0, 326, 0], [0, 333, 0], 0.8, 0.4, 8);
  return B;
}
