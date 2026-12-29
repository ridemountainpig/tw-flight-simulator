// Turns radio text into the short recorded phrases it is made of.
const D = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'],
  TEENS = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'],
  TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const ALPHA =
  'alfa bravo charlie delta echo foxtrot golf hotel india juliett kilo lima mike november oscar papa quebec romeo sierra tango uniform victor whiskey x-ray yankee zulu'.split(
    ' ',
  );
/** Radio call signs of the airlines, by the three letters of their flight numbers. AF is the air force. */
export const LINES: Record<string, string> = {
  CAL: 'dynasty',
  EVA: 'eva',
  MDA: 'mandarin',
  UIA: 'glory',
  SJX: 'starwalker',
  TTW: 'smart cat',
  CPA: 'cathay',
  HKE: 'hongkong shuttle',
  CRK: 'bauhinia',
  AMU: 'air macao',
  JAL: 'japan air',
  ANA: 'all nippon',
  APJ: 'air peach',
  KAL: 'korean air',
  AAR: 'asiana',
  JJA: 'jeju air',
  JNA: 'jin air',
  ESR: 'eastar',
  SIA: 'singapore',
  TGW: 'scooter',
  THA: 'thai',
  AIQ: 'thai asia',
  HVN: 'vietnam airlines',
  VJC: 'vietjet',
  PAL: 'philippine',
  CEB: 'cebu',
  MAS: 'malaysian',
  UAL: 'united',
  DAL: 'delta',
  UAE: 'emirates',
  THY: 'turkish',
  KLM: 'k l m',
  CCA: 'air china',
  CES: 'china eastern',
  CSN: 'china southern',
  CXA: 'xiamen air',
  SKA: 'sika',
  AF: 'air force',
};
/** What the controllers call the aircraft types. */
export const KINDS: Record<string, string> = {
  A320: 'Airbus 320',
  A321: 'Airbus 321',
  A350: 'Airbus 350',
  A380: 'Airbus 380',
  B737: 'Boeing 737',
  B777: 'Boeing 777',
  B787: 'Boeing 787',
  ATR72: 'ATR 72',
  G650: 'Gulfstream',
  CJ4: 'Citation',
  B350: 'King Air',
  C172: 'Cessna',
};
const SAID: [RegExp, string][] = [
  [/Airbus 320/g, 'airbus three twenty'],
  [/Airbus 321/g, 'airbus three twenty one'],
  [/Airbus 350/g, 'airbus three fifty'],
  [/Airbus 380/g, 'airbus three eighty'],
  [/Boeing 737/g, 'boeing seven thirty seven'],
  [/Boeing 777/g, 'boeing triple seven'],
  [/Boeing 787/g, 'boeing seven eighty seven'],
  [/ATR 72/g, 'atr seventy two'],
];
const CALL = new RegExp(`\\b(${Object.keys(LINES).join('|')})(\\d+)\\b`, 'g');
/** Flight numbers recorded in one breath; the others are said in pairs of figures. */
export const FLIGHTS = [103, 118, 127, 152, 164, 189, 206, 231, 275, 309, 327, 368, 412, 456, 517, 562, 608, 641, 731, 782, 825, 867];
const count = (n: number) =>
    n < 10
      ? ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n]
      : n < 20
        ? TEENS[n - 10]
        : TENS[(n / 10) | 0] + (n % 10 ? ' ' + count(n % 10) : ''),
  feet = (n: number) => {
    const k = Math.floor(n / 1000),
      h = Math.round((n % 1000) / 100);
    return ([k ? `${count(k)} thousand` : '', h ? `${count(h)} hundred` : ''].filter(Boolean).join(' ') || 'zero') + ' feet';
  };
const each = (t: string) =>
  t
    .split('')
    .map((c) => (/\d/.test(c) ? D[+c] : ALPHA[c.toUpperCase().charCodeAt(0) - 65]))
    .join(' ');
/** Turns numbers, callsigns and shorthand in a radio message into the words that were recorded. */
export function spoken(en: string) {
  for (const [re, t] of SAID) en = en.replace(re, t);
  return en
    .replace(CALL, (_, a, n) => `${LINES[a]} ${each(n)}`)
    .replace(/\b(\d{3})\.(\d{1,3})\b/g, (_, a, b) => `${each(a)} decimal ${each(b)}`)
    .replace(/\bQNH (\d+)/g, (_, n) => `qnh ${each(n)}`)
    .replace(/(\d+) o'clock/g, (_, n) => `${count(+n)} oclock`)
    .replace(/(\d+) (miles?)\b/g, (_, n, m) => `${count(+n)} ${m}`)
    .replace(/\bB(\d{4,5})\b/g, (_, n) => `bravo ${each(n)}`)
    .replace(/flight level (\d+)/g, (_, n) => `flight level ${each(n)}`)
    .replace(/(\d+) feet/g, (_, n) => feet(+n))
    .replace(/(\d+) knots/g, (_, n) => `${+n < 100 ? count(+n) : each(n)} knots`)
    .replace(/\brunway (\d+)([LRC]?)\b/g, (_, n, s) => `runway ${each(n)}${s ? ' ' + { L: 'left', R: 'right', C: 'center' }[s] : ''}`)
    .replace(/\b(ILS|IFR|ATIS)\b/g, (s) => s.toLowerCase())
    .replace(/\b([A-Z]{1,2})(?= |,|\.|$)/g, (s) => (s === 'I' ? 'india' : each(s)))
    .replace(/\b[A-Z]?\d+[A-Z]?\b/g, (s) => each(s))
    .toLowerCase()
    .replace(/take-off/g, 'takeoff');
}
/** Longest known phrases first. null when a word is missing. */
export function phrases(en: string, has) {
  const out = [];
  for (const part of spoken(en).split(/[,.?!]+/)) {
    const w = part.trim().split(/\s+/).filter(Boolean);
    let i = 0;
    while (i < w.length) {
      let n = w.length - i;
      while (n > 0 && !has(w.slice(i, i + n).join(' '))) n--;
      if (!n) return null;
      out.push(w.slice(i, i + n).join(' '));
      i += n;
    }
    if (w.length && out.length) out.push(',');
  }
  out.pop();
  return out;
}
