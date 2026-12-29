// What search engines and link previews say about the site, in each language. tools/pages.ts writes it into the pages.

/**
 * The full address of the site, such as 'https://example.com/'. Link previews and search engines need it.
 * Write it here, or set SITE_URL when building. On Vercel it is found by itself.
 */
const written = '';

const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const address = process.env.SITE_URL || written || (vercel ? `https://${vercel}/` : '');

export const name = 'TW Flight Simulator';

/**
 * folder: where the page is, '' for the start page. description: for search results. share: the shorter text on a shared link, shown
 * with image, a file of 1200 x 630 pixels in public/.
 */
export const pages = {
  zh: {
    folder: '',
    code: 'zh-Hant',
    locale: 'zh_TW',
    title: 'TW Flight Simulator｜台灣飛行模擬器',
    description:
      '在瀏覽器裡飛遍台灣的飛行模擬器，手機和電腦都能玩，不用安裝。真實地形與衛星影像、九座機場、19 種飛機，駕駛艙的開關都能點，還有塔台通話、自動駕駛、教學與降落挑戰。',
    share: '打開瀏覽器就能飛遍台灣。19 種飛機、九座機場，手機和電腦都能玩。',
    image: 'og.jpg',
    imageText: '梅花鹿航空的客機飛過台灣東海岸',
  },
  en: {
    folder: 'en/',
    code: 'en',
    locale: 'en_US',
    title: 'TW Flight Simulator | Fly all over Taiwan in your browser',
    description:
      'A flight simulator covering all of Taiwan that runs in your browser, on a phone or a computer. Real terrain and satellite imagery, nine airports, 19 aircraft with clickable cockpits, air traffic control and flying lessons.',
    share: 'Open your browser and fly all over Taiwan. 19 aircraft and nine airports, on a phone or a computer.',
    image: 'og-en.jpg',
    imageText: 'A Sika Air airliner over the east coast of Taiwan',
  },
  ja: {
    folder: 'ja/',
    code: 'ja',
    locale: 'ja_JP',
    title: 'TW Flight Simulator｜台湾フライトシミュレーター',
    description:
      'ブラウザで台湾全土を飛べるフライトシミュレーター。スマホでもパソコンでも、インストール不要。実際の地形と衛星画像、9 つの空港、19 機種を収録。操作できるコックピット、管制との交信、自動操縦、レッスンも楽しめます。',
    share: 'ブラウザを開くだけで台湾の空へ。19 機種と 9 つの空港、スマホでもパソコンでも遊べます。',
    image: 'og-ja.jpg',
    imageText: '台湾東海岸の上空を飛ぶ旅客機',
  },
};
export type Lang = keyof typeof pages;
