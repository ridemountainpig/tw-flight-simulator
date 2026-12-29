// Airlines seen over Taiwan: what they are called on the radio, what they fly here, and where from. Only the names, call signs and main colours are theirs; the paint schemes are not copied.
import { FLIGHTS, LINES } from '../audio/words';
import type { Vec } from '../core/domain';
import { tr } from '../core/lang';

export interface Airline {
  id: string;
  name: string;
  tone: Vec;
  fleet: string[];
  ports: string[];
  via: string;
  nums: number[];
}
const HOME = ['RCTP', 'RCKH', 'RCMQ', 'RCSS'],
  TPE = ['RCTP'],
  BOTH = ['RCTP', 'RCKH'],
  LINK = ['RCSS', 'RCKH', 'RCQC', 'RCYU', 'RCFN', 'RCMQ', 'RCNN', 'RCKU'];
const line = (id: string, name: string, tone: Vec, fleet: string, ports: string[], via: string, nums: number[]): Airline => ({
  id,
  name,
  tone,
  fleet: fleet.split(' '),
  ports,
  via,
  nums,
});
/** via: the side of the island its flights come from; HOME for flights inside Taiwan. */
export const AIRLINES: Airline[] = [
  line(
    'CAL',
    tr('中華航空'),
    [0.42, 0.1, 0.36],
    'A321 B737 A350 B777',
    HOME,
    'JP HK SE US EU',
    [6, 8, 31, 100, 104, 120, 130, 156, 160, 172, 190, 220, 601, 641, 701, 751, 761, 791, 833, 903, 915, 927],
  ),
  line(
    'EVA',
    tr('長榮航空'),
    [0.02, 0.34, 0.2],
    'A321 B787 B777',
    HOME,
    'JP HK SE US EU',
    [12, 18, 28, 67, 87, 108, 112, 132, 160, 178, 184, 190, 192, 198, 205, 211, 225, 237, 265, 271, 281, 857, 867, 871, 891],
  ),
  line(
    'SJX',
    tr('星宇航空'),
    [0.42, 0.3, 0.2],
    'A321 A350',
    ['RCTP', 'RCMQ', 'RCKH'],
    'JP HK SE US',
    [2, 12, 203, 205, 221, 233, 311, 705, 713, 725, 741, 745, 783, 791, 800, 804, 820, 822, 840, 850, 870],
  ),
  line(
    'TTW',
    tr('台灣虎航'),
    [0.95, 0.42, 0.05],
    'A320 A321',
    BOTH.concat('RCMQ'),
    'JP KR SE',
    [200, 202, 210, 212, 216, 230, 234, 240, 254, 280, 288, 321, 505, 600, 606, 654, 720],
  ),
  line('MDA', tr('華信航空'), [0.05, 0.22, 0.5], 'ATR72', LINK, 'HOME', [301, 303, 333, 341, 363, 369, 383, 391, 395, 785, 787, 791]),
  line(
    'UIA',
    tr('立榮航空'),
    [0.03, 0.42, 0.27],
    'ATR72',
    LINK,
    'HOME',
    [8601, 8611, 8615, 8625, 8653, 8659, 8691, 8695, 8713, 8723, 8921, 9027, 9091],
  ),
  line(
    'CPA',
    tr('國泰航空'),
    [0.0, 0.3, 0.3],
    'A321 A350 B777',
    BOTH,
    'HK',
    [400, 402, 408, 420, 430, 450, 464, 466, 472, 474, 488, 494, 530, 564],
  ),
  line('HKE', tr('香港快運'), [0.4, 0.08, 0.5], 'A320 A321', ['RCTP', 'RCMQ', 'RCKH'], 'HK', [110, 112, 116, 118, 122, 170, 192]),
  line('CRK', tr('香港航空'), [0.72, 0.05, 0.1], 'A320', TPE, 'HK', [252, 260, 264, 274, 276]),
  line('AMU', tr('澳門航空'), [0.05, 0.22, 0.45], 'A320 A321', BOTH, 'HK', [606, 616, 618, 622, 626, 632]),
  line('JAL', tr('日本航空'), [0.72, 0.04, 0.08], 'B737 B787', ['RCSS', 'RCTP', 'RCKH'], 'JP', [96, 97, 98, 99, 802, 809, 811, 813]),
  line('ANA', tr('全日空'), [0.04, 0.16, 0.5], 'B787', ['RCSS', 'RCTP'], 'JP', [823, 824, 851, 852, 853, 854]),
  line('APJ', tr('樂桃航空'), [0.66, 0.05, 0.48], 'A320 A321', BOTH, 'JP', [23, 27, 31, 859, 921, 923]),
  line('KAL', tr('大韓航空'), [0.22, 0.58, 0.74], 'B737 A321 B787 B777', TPE, 'KR', [185, 186, 187, 188, 189, 2027]),
  line('AAR', tr('韓亞航空'), [0.52, 0.3, 0.14], 'A321 A350', BOTH, 'KR', [711, 712, 713, 717, 718]),
  line('JJA', tr('濟州航空'), [0.95, 0.36, 0.02], 'B737', BOTH, 'KR', [2601, 2603, 2605, 2653]),
  line('JNA', tr('真航空'), [0.5, 0.62, 0.05], 'B737', TPE, 'KR', [81, 83, 85, 735]),
  line('ESR', tr('易斯達航空'), [0.75, 0.05, 0.1], 'B737', ['RCSS', 'RCTP'], 'KR', [887, 888, 889, 6601]),
  line('SIA', tr('新加坡航空'), [0.05, 0.12, 0.32], 'A350 B787', TPE, 'SE', [876, 877, 878, 879]),
  line('TGW', tr('酷航'), [0.95, 0.78, 0.02], 'A320 A321 B787', BOTH, 'SE', [868, 874, 892, 898, 899, 996]),
  line('THA', tr('泰國航空'), [0.32, 0.08, 0.42], 'A350 B787 B777', TPE, 'SE', [632, 633, 634, 635, 636, 637]),
  line('AIQ', tr('泰國亞洲航空'), [0.8, 0.04, 0.08], 'A320 A321', BOTH, 'SE', [230, 236, 242, 268]),
  line('HVN', tr('越南航空'), [0.02, 0.28, 0.4], 'A321 A350 B787', BOTH, 'SE', [570, 571, 572, 576, 578, 586]),
  line('VJC', tr('越捷航空'), [0.85, 0.06, 0.08], 'A320 A321', ['RCTP', 'RCMQ', 'RCKH', 'RCNN'], 'SE', [840, 842, 850, 858, 886, 942, 948]),
  line('PAL', tr('菲律賓航空'), [0.08, 0.14, 0.45], 'A321', TPE, 'PH', [890, 891, 894, 895, 896]),
  line('CEB', tr('宿霧太平洋航空'), [0.95, 0.6, 0.04], 'A320 A321', TPE, 'PH', [310, 311, 312, 313]),
  line('MAS', tr('馬來西亞航空'), [0.05, 0.12, 0.4], 'B737', TPE, 'SE', [366, 367, 368, 369]),
  line('UAL', tr('聯合航空'), [0.02, 0.18, 0.5], 'B777 B787', TPE, 'US', [852, 853, 871, 872]),
  line('DAL', tr('達美航空'), [0.55, 0.04, 0.1], 'A350', TPE, 'US', [68, 69]),
  line('UAE', tr('阿聯酋航空'), [0.75, 0.05, 0.08], 'A380 B777', TPE, 'EU', [366, 367]),
  line('THY', tr('土耳其航空'), [0.75, 0.04, 0.08], 'A350 B777', TPE, 'EU', [24, 25]),
  line('KLM', tr('荷蘭皇家航空'), [0.1, 0.52, 0.8], 'B777 B787', TPE, 'EU', [807, 808]),
  line('CCA', tr('中國國際航空'), [0.7, 0.04, 0.08], 'A321 B737', ['RCSS', 'RCTP'], 'CN', [149, 185, 189, 417, 421]),
  line('CES', tr('中國東方航空'), [0.05, 0.16, 0.42], 'A320 A321', ['RCSS', 'RCTP'], 'CN', [2001, 2075, 5005, 5007, 5097]),
  line('CSN', tr('中國南方航空'), [0.02, 0.4, 0.62], 'A320 A321 B737', ['RCTP', 'RCSS'], 'CN', [3021, 3095, 3097, 8301]),
  line('CXA', tr('廈門航空'), [0.12, 0.4, 0.66], 'B737', ['RCSS', 'RCTP'], 'CN', [881, 883, 887, 893]),
];
const BY = new Map(AIRLINES.map((a) => [a.id, a])),
  any = <T>(l: T[], rnd = Math.random): T => l[Math.floor(rnd() * l.length)];
/** The airline of a call sign such as EVA198, or undefined for a registration. */
export const airlineOf = (callsign: string): Airline | undefined => BY.get(/^[A-Z]{3}(?=\d)/.exec(callsign ?? '')?.[0]);
/** Taiwan's own airlines are seen most. */
const share = (a: Airline) => ({ CAL: 7, EVA: 7, SJX: 4, TTW: 3, MDA: 4, UIA: 5, CPA: 2.5 })[a.id] ?? 1;
const recent: string[] = [];
export interface Flying {
  callsign: string;
  line?: Airline;
}
/** Someone who would fly this type to this airport (or anywhere here), with a call sign not heard lately. */
export function flightFor(type: string, port?: string, via?: string, rnd = Math.random): Flying {
  let l = AIRLINES.filter((a) => a.fleet.includes(type) && (!via || a.via.split(' ').includes(via)));
  const here = l.filter((a) => a.ports.includes(port));
  if (here.length) l = here;
  if (!l.length) l = AIRLINES.filter((a) => a.fleet.includes(type));
  if (!l.length) {
    const n = 10000 + Math.floor(rnd() * 89999);
    return { callsign: `B${n}` };
  }
  for (let i = 0; ; i++) {
    let k = rnd() * l.reduce((s, a) => s + share(a), 0);
    const a = l.find((q) => (k -= share(q)) < 0) ?? l[0],
      callsign = a.id + any(a.nums, rnd);
    if (recent.includes(callsign) && i < 9) continue;
    recent.push(callsign);
    if (recent.length > 40) recent.shift();
    return { callsign, line: a };
  }
}
/** Sika Air, the made-up airline that the person flies for. Its three letters belong to no real airline, and none of the traffic uses them. */
const SIKA = 'SKA';
/** The call sign of the person's own flight: airliners fly for Sika Air. Fighters and military helicopters are not airliners, and light aircraft use their registration. */
export function ownCallsign(T: { mil?: boolean; heli?: boolean; prop?: boolean; biz?: boolean; light?: boolean }): string {
  if (T.mil || (T.heli && !T.light)) return `AF${1000 + Math.floor(Math.random() * 8999)}`;
  if (T.prop || T.heli || T.biz) return `B${12000 + Math.floor(Math.random() * 90)}`;
  return SIKA + FLIGHTS[Math.floor(Math.random() * FLIGHTS.length)];
}
for (const a of AIRLINES) if (!LINES[a.id]) console.warn('no call sign for', a.id);
