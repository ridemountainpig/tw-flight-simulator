// The languages of the interface. Every text in the program is written in Traditional Chinese; lang/en.json and lang/ja.json hold the same text in English and Japanese.
// index.html picks the language and loads its table before the program starts, so changing the language loads the page again.
export type Lang = 'zh' | 'en' | 'ja';
export const LANG: Lang = (window as any).lang ?? 'zh';
const WORDS: Record<string, string> | null = LANG === 'zh' ? null : ((window as any).words ?? null);
export const LOCALE = { zh: 'zh-TW', en: 'en-GB', ja: 'ja-JP' }[LANG];
/** The face for text drawn on a canvas. */
export const SANS =
  LANG === 'ja' ? '"Noto Sans JP","Hiragino Sans","Yu Gothic",Meiryo' : '"Noto Sans TC","PingFang TC","Microsoft JhengHei"';
/** Between the items of a list. */
export const COMMA = LANG === 'en' ? ', ' : '、';
/** The setting that turns the narration on. */
export const GUIDE = LANG === 'zh' ? 'guideVoice' : 'guideAbroad';
const HAN = /[\u4e00-\u9fff]/,
  MARKS =
    LANG === 'en'
      ? {
          '、': ', ',
          '，': ', ',
          '。': '. ',
          '：': ': ',
          '；': '; ',
          '（': ' (',
          '）': ')',
          '「': '“',
          '」': '”',
          '！': '! ',
          '？': '? ',
          '　': '  ',
        }
      : { '，': '、' };
/** Texts that have no entry in the table, for the tests. */
export const missing = new Set<string>();
if (WORDS) (window as any).missing = missing;
const marks = (s: string) => s.replace(/[、，。：；（）「」！？　]/g, (c) => MARKS[c] ?? c);
/** One run of text, without the space around it. */
const piece = (s: string) => {
  const t = s.trim();
  if (!t) return s;
  if (!HAN.test(t)) return marks(s);
  const w = WORDS[t];
  if (w === undefined) {
    missing.add(t);
    return s;
  }
  const i = s.indexOf(t);
  return s.slice(0, i) + w + s.slice(i + t.length);
};
/** A text with tags in it: what stands between them, and what a tag says in its attributes. */
const whole = (s: string) =>
  WORDS[s] ??
  s
    .split(/(<[^>]*>)/)
    .map((p, i) => (i % 2 ? p.replace(/="([^"]*)"/g, (m, v) => (HAN.test(v) ? `="${piece(v)}"` : m)) : piece(p)))
    .join('');
const made = new WeakMap<TemplateStringsArray, string[]>();
/** The text in the chosen language: tr('起飛'), or tr`離地 ${n} 呎` with {0} for the first value in the table. */
export function tr(s: TemplateStringsArray | string, ...v: any[]): string {
  if (typeof s === 'string') return WORDS ? whole(s) : s;
  if (!WORDS) {
    let o = s[0];
    for (let i = 0; i < v.length; i++) o += v[i] + s[i + 1];
    return o;
  }
  let p = made.get(s);
  if (!p) {
    p = whole(s.reduce((a, b, i) => `${a}{${i - 1}}${b}`)).split(/\{(\d+)\}/);
    made.set(s, p);
  }
  let o = p[0];
  for (let i = 1; i < p.length; i += 2) o += v[+p[i]] + p[i + 1];
  return o;
}
/** The texts of index.html, once. */
if (WORDS) {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n: any = w.currentNode; n; n = w.nextNode()) {
    if (n.nodeType === 3) {
      if (HAN.test(n.data) && !/^(SCRIPT|OPTION)$/.test(n.parentNode.tagName)) n.data = piece(n.data);
    } else
      for (const a of ['aria-label', 'title']) {
        const v = n.getAttribute(a);
        if (v && HAN.test(v)) n.setAttribute(a, piece(v));
      }
  }
}
/** Labels made of a fixed text and the name of a page or a place. */
const SLOTS: [RegExp, string][] = [
  [/^螢幕頁面 (.+)$/, '螢幕頁面 {0}'],
  [/^把這個螢幕換成(.+)$/, '把這個螢幕換成{0}'],
  [/^(.+)多功能螢幕$/, '{0}多功能螢幕'],
];
const known = new Map<string, string>();
/** The words on a control. The cockpits keep them in Chinese, because the glossary finds a control by them, so they are changed only when shown. A label is an entry, an entry with numbers in it, or parts of those: 燃油泵 L TK 1, 導航圖：CSTR. */
export function label(s: any): string {
  const t = String(s ?? '');
  if (!WORDS || !HAN.test(t)) return t;
  let k = known.get(t);
  if (k === undefined) {
    k = find(t) ?? (missing.add(t), t);
    if (known.size > 2000) known.clear();
    known.set(t, k);
  }
  return k;
}
/** Looks a text up in the table, also with its numbers taken out or cut at punctuation. */
function find(t: string): string | null {
  if (!HAN.test(t)) return t;
  if (WORDS[t] !== undefined) return WORDS[t];
  const n: string[] = [],
    w = WORDS[t.replace(/\d+/g, (d) => `{${n.push(d) - 1}}`)];
  if (w !== undefined) return w.replace(/\{(\d)\}/g, (_, i) => n[+i]);
  for (const [cut, join] of [
    ['：', LANG === 'en' ? ': ' : '：'],
    ['｜', ' | '],
  ]) {
    const i = t.indexOf(cut);
    if (i >= 0) {
      const a = find(t.slice(0, i)),
        b = find(t.slice(i + 1));
      return a === null || b === null ? null : a + join + b;
    }
  }
  for (const [re, key] of SLOTS) {
    const m = re.exec(t),
      a = m && find(m[1]);
    if (a != null && WORDS[key]) return WORDS[key].replace('{0}', a);
  }
  const m = /^(\S*[\u4e00-\u9fff]\S*) (.+)$/.exec(t);
  if (m) {
    const a = find(m[1]),
      b = find(m[2]);
    if (a !== null && b !== null) return `${a} ${b}`;
  }
  return null;
}
