// The part of the world that is loaded. Each region has a map of its own, and changing it loads the page again, like the language.
// Japan is cut into one grid for the whole country (tools/data/japan/grid.py): a region there is one square of it, so that more can be added beside it.
import { tr } from './lang';

export type RegionId = 'tw' | 'jp';
export interface Port {
  icao: string;
  iata: string;
  /** Name on buttons, and in full. */
  short: string;
  name: string;
  /** Name on the radio, and that of its approach control. */
  radio: string;
  app: string;
  appName: string;
  /** Ground, tower and approach. */
  freq: [string, string, string];
  x: number;
  z: number;
}
export interface Region {
  id: RegionId;
  /** Folder of the map files. */
  files: string;
  /** Column and row of the largest tile. Its middle is the middle of the map, x = z = 0. */
  square: [number, number];
  /** Whether the finest tiles, which hold the houses, are in files of their own. */
  split: boolean;
  /** Coarse tiles of places outside the first square, in far.bin. */
  far: boolean;
  /** Where there is a map, in metres: west, north, east, south. */
  mapped: number[][];
  /** Longitude and latitude for the sun, and hours ahead of UTC. */
  sun: [number, number];
  zone: number;
  /** Height of the snow line in metres and how white it is, for spring, summer, autumn and winter. */
  snow: [number, number][];
  ports: Port[];
  /** Airports chosen at first, and for aircraft without a base here. */
  home: string;
  away: string;
  /** Area control: name on the radio, name in the subtitles, frequency. */
  control: [string, string, string];
  /** The chart on the opening screen: middle, and how far it reaches at least to the side and up. */
  chart: { x: number; z: number; rx: number; rz: number };
  /** What the whole map view of the route planner shows at least, and how far waypoints may lie: west, east, north, south. */
  frame: [number, number, number, number];
  inside: [number, number, number, number];
  loading: string;
  name: string;
  edge: [string, string];
  /** Whether the challenges, events, lessons and career are made for this map. */
  games: boolean;
}

const HALF = 163840;
const port = (
  icao: string,
  iata: string,
  short: string,
  name: string,
  radio: string,
  [app, appName]: [string, string],
  freq: [string, string, string],
  x: number,
  z: number,
): Port => ({ icao, iata, short, name, radio, app, appName, freq, x, z });
const NORTH: [string, string] = ['Taipei', tr('台北近場台')],
  SOUTH: [string, string] = ['Kaohsiung', tr('高雄近場台')],
  TOKYO: [string, string] = ['Tokyo', tr('東京近場台')];

const REGIONS: Record<RegionId, Region> = {
  tw: {
    id: 'tw',
    files: 'data/packs/',
    square: [0, 0],
    split: false,
    far: true,
    // the first square with southern Taiwan below it, then the sea and coast around Kinmen, Matsu and Pengjia
    mapped: [
      [-HALF, -HALF, HALF, HALF * 1.5],
      [-HALF * 2, -HALF, -HALF, 0],
      [-HALF, -HALF * 2, 0, -HALF],
      [0, -HALF * 1.5, HALF, -HALF],
    ],
    sun: [121, 23.8],
    zone: 8,
    snow: [
      [3650, 0.15],
      [9e3, 0],
      [9e3, 0.75],
      [3200, 0.55],
    ],
    ports: [
      port('RCTP', 'TPE', tr('桃園'), tr('桃園國際機場'), 'Taoyuan', NORTH, ['121.7', '118.7', '125.1'], 58821, -130571.5),
      port('RCSS', 'TSA', tr('松山'), tr('台北松山機場'), 'Songshan', NORTH, ['121.9', '118.1', '119.7'], 91095.9, -129585.3),
      port('RCMQ', 'RMQ', tr('台中'), tr('台中國際機場'), 'Taichung', NORTH, ['120.25', '118.75', '130.1'], -2944.6, -40394.3),
      port('RCKH', 'KHH', tr('高雄'), tr('高雄國際機場'), 'Kaohsiung', SOUTH, ['121.9', '118.7', '124.7'], -30854.6, 146475.5),
      port('RCYU', 'HUN', tr('花蓮'), tr('花蓮機場'), 'Hualien', NORTH, ['121.9', '118.1', '119.1'], 98476.5, -13978.8),
      port('RCFN', 'TTT', tr('台東'), tr('台東豐年機場'), 'Fengnian', SOUTH, ['121.9', '118.1', '119.4'], 46405.3, 126750.1),
      port('RCNN', 'TNN', tr('台南'), tr('台南機場'), 'Tainan', SOUTH, ['121.6', '118.4', '128.1'], -45538.5, 105097.7),
      port('RCQC', 'MZG', tr('澎湖'), tr('澎湖馬公機場'), 'Magong', SOUTH, ['121.9', '118.3', '128.1'], -104333.8, 36317.5),
      port('RCKU', 'CYI', tr('嘉義'), tr('嘉義機場'), 'Chiayi', SOUTH, ['121.7', '118.6', '124.7'], -26508.8, 48422),
    ],
    home: 'RCTP',
    away: 'RCKH',
    control: ['Taipei Control', tr('台北區管中心'), '126.7'],
    chart: { x: 4000, z: 38000, rx: 142000, rz: 206000 },
    frame: [-60000, 125000, -148000, 222000],
    inside: [-148000, 148000, -148000, 228000],
    loading: tr('載入台灣地形'),
    name: tr('台灣'),
    edge: [tr('這裡只有台灣和周圍海面，再過去沒有地形。'), tr('轉回台灣的方向。')],
    games: true,
  },
  jp: {
    id: 'jp',
    files: 'data/japan/',
    square: [5, 4],
    split: true,
    far: false,
    mapped: [[-HALF, -HALF, HALF, HALF]],
    sun: [139.5, 35.6],
    zone: 9,
    snow: [
      [2000, 0.5],
      [3600, 0.1],
      [2700, 0.5],
      [1300, 0.7],
    ],
    ports: [
      port('RJTT', 'HND', tr('羽田'), tr('東京羽田機場'), 'Tokyo', TOKYO, ['121.7', '118.1', '119.1'], 44126.6, 5581.5),
      port('RJAA', 'NRT', tr('成田'), tr('成田國際機場'), 'Narita', TOKYO, ['121.95', '118.2', '124.4'], 98655.8, -18724.2),
    ],
    home: 'RJTT',
    away: 'RJAA',
    control: ['Tokyo Control', tr('東京區管中心'), '132.1'],
    chart: { x: 25000, z: -3000, rx: 78000, rz: 80000 },
    frame: [-70000, 125000, -60000, 70000],
    inside: [-148000, 148000, -148000, 148000],
    loading: tr('載入關東地形'),
    name: tr('關東'),
    edge: [tr('這裡只有關東和周圍海面，再過去沒有地形。'), tr('轉回東京的方向。')],
    games: false,
  },
};
export const REGION: Region = REGIONS[(window as any).region as RegionId] ?? REGIONS.tw;
/** The regions to choose from. */
export const CHOICES: [RegionId, string][] = [
  ['tw', tr('台灣')],
  ['jp', tr('關東試飛')],
];
/** Settings that only make sense on one map are kept under their own name. Those of Taiwan keep the name they always had. */
export const own = (key: string) => (REGION.id === 'tw' ? key : `${key}-${REGION.id}`);
