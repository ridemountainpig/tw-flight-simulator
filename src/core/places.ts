// Landmarks: names on the outside view and the map, sights for tours, and the two towers that need their own shape.
import { Shape, KIND } from './core';
import { tr } from './lang';
export const PLACES = [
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
].map(([name, x, z]) => ({ name, x, z }));
/** The ends of Taiwan that have no airport here, named on the large map. */
export const ISLES = PLACES.filter((p) =>
  [tr('小琉球'), tr('綠島'), tr('蘭嶼'), tr('墾丁'), tr('金門'), tr('馬祖南竿'), tr('馬祖東引'), tr('彭佳嶼')].includes(p.name as string),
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
