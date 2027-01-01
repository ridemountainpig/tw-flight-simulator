// The first code to run: picks the language, shows how the download is going, then loads and starts the program (main.ts).
type Lang = 'zh' | 'en' | 'ja';
const page = window as any;

/**
 * /en/ and /ja/ are always in their own language, so a shared link opens as it was sent. The start page is in Chinese: there it is the
 * language chosen before, or else the browser's, and visitors with another one are sent to its page. #lang=zh keeps them here.
 */
function pick(): Lang {
  const known = (l: unknown): l is Lang => l === 'zh' || l === 'en' || l === 'ja';
  const own = document.documentElement.lang;
  if (known(own)) return own;
  const asked = /lang=(zh|en|ja)/.exec(location.hash)?.[1];
  if (known(asked)) return asked;
  try {
    const saved = JSON.parse(localStorage.getItem('tw-sim-lang'));
    if (known(saved)) return saved;
  } catch {
    // Storage may be closed to this page.
  }
  // Search engines read with an English browser. Sent on, they would never list the Chinese page.
  if (/bot|crawl|spider/i.test(navigator.userAgent)) return 'zh';
  return (navigator.languages ?? [navigator.language ?? 'zh']).map((l) => l.slice(0, 2).toLowerCase()).find(known) ?? 'en';
}
const lang = (page.lang = pick()) as Lang;
/** On the start page, with a visitor who belongs on another one. */
const leaving = lang !== 'zh' && document.documentElement.lang === 'zh-Hant';
if (leaving) location.replace(new URL(`${lang}/${location.search}${location.hash.replace(/^#lang=.*/, '')}`, document.baseURI));

/** The map to fly on: ?map=jp in the address, or else the one chosen before. See src/core/region.ts. */
const region = (page.region = (() => {
  const asked = new URLSearchParams(location.search).get('map');
  if (asked === 'tw' || asked === 'jp') return asked;
  try {
    if (JSON.parse(localStorage.getItem('tw-sim-region')) === 'jp') return 'jp';
  } catch {
    // Storage may be closed to this page.
  }
  return 'tw';
})());
const files = region === 'jp' ? 'data/japan/' : 'data/packs/';

// What is said before lang/en.json and lang/ja.json are here.
const SAY = {
  zh: {
    get: '下載程式',
    start: '啟動中',
    again: '再試一次',
    retry: '連線中斷，正在自動重試',
    slow: '已下載 {0} MB，連線較慢，請稍候',
    got: '已下載 {0} MB',
    fail: '程式下載沒有完成（{0}）。請檢查網路，再按一次。',
  },
  en: {
    get: 'Downloading',
    start: 'Starting',
    again: 'Try again',
    retry: 'Connection lost, trying again',
    slow: '{0} MB downloaded. The connection is slow, please wait',
    got: '{0} MB downloaded',
    fail: 'The download did not finish ({0}). Check your connection and press again.',
  },
  ja: {
    get: 'ダウンロード中',
    start: '起動中',
    again: '再試行',
    retry: '接続が切れました。自動で再試行しています',
    slow: '{0} MB 受信済み。通信が遅いため、しばらくお待ちください',
    got: '{0} MB 受信済み',
    fail: 'ダウンロードが完了しませんでした（{0}）。通信環境を確認して、もう一度押してください。',
  },
}[lang];
if (lang === 'ja') {
  const font = document.createElement('link');
  font.rel = 'stylesheet';
  font.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&display=swap';
  document.head.append(font);
}

/** Bytes so far, and which file is being asked for again. src/core/net.ts goes on counting here. */
const net = (page.net = { bytes: 0, at: performance.now(), again: '' });
// The map's first files are asked for at once, while the program is still on its way.
page.early = {};
for (const file of leaving ? [] : [`${files}list.json`, `${files}base.bin`])
  page.early[file] = fetch(file)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((b) => {
      if (b) net.bytes += b.byteLength;
      return b;
    })
    .catch((): null => null);

const $ = (id: string) => document.getElementById(id);
const [text, more, again] = [$('loadText'), $('loadMore'), $('loadAgain')];
/** Says what went wrong, with a button to go on. */
page.loadFail = (why: string, go: () => void) => {
  text.textContent = why;
  again.hidden = false;
  again.onclick = () => {
    again.hidden = true;
    net.at = performance.now();
    go();
  };
};
text.textContent = SAY.get;
again.textContent = SAY.again;

let last = '';
let since = 0;
setInterval(() => {
  if ($('load').hidden) {
    last = more.textContent = '';
    return;
  }
  const now = performance.now();
  const key = text.textContent + net.bytes;
  if (key !== last) [last, since] = [key, now];
  const say = (what: string) => what.replace('{0}', (net.bytes / 1048576).toFixed(1));
  more.textContent = !again.hidden ? '' : net.again ? SAY.retry : now - since > 6000 ? say(SAY.slow) : net.bytes ? say(SAY.got) : '';
}, 500);

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** The table of translated texts has to be here before the program starts, because texts are looked up while it loads. */
async function words() {
  if (lang === 'zh' || page.words) return;
  const reply = await fetch(`lang/${lang}.json`, { cache: 'no-cache' });
  if (!reply.ok) throw new Error(String(reply.status));
  page.words = await reply.json();
}
/** Loads the words and then main.ts, trying again a few times on a bad connection. */
async function start() {
  let why = '';
  for (let n = 0; n < 4; n++) {
    if (n) {
      net.again = 'main';
      await wait(700 * 2 ** (n - 1));
    }
    try {
      await words();
      await import('./main');
      net.again = '';
      return;
    } catch (e) {
      console.warn('main', e);
      why = String(e.message).replace(/:? *https?:\S+/, ''); // the address of the file says nothing to a visitor
      if (page.booted) return;
    }
  }
  net.again = '';
  // Some browsers remember a module that failed to load, so a fresh page is the way to try again.
  page.loadFail(SAY.fail.replace('{0}', why), () => location.reload());
}
if (!leaving) start();
