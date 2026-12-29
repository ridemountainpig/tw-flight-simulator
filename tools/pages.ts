// A Vite plugin that makes one page per language from index.html: /, /en/ and /ja/. Each has its own title, description and link preview,
// because search engines and link previews read the page as it is sent, before any program runs. The texts are in site.config.ts.
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { address, name, pages, type Lang } from '../site.config.ts';

const SLOT = '<!-- page-info -->';
const LANGS = Object.keys(pages) as Lang[];
const HAN = /[\u4e00-\u9fff]/;
const safe = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

if (address && !/^https?:\/\/[^/]/.test(address)) throw new Error(`The site address has to start with https://, but it is "${address}"`);
/** The full address of something on the site. */
const full = (file: string) => new URL(file, address.replace(/\/*$/, '/')).href;

function info(lang: Lang): string {
  const page = pages[lang];
  const meta = (key: string, text: string) => `<meta ${/^og:/.test(key) ? 'property' : 'name'}="${key}" content="${safe(text)}">`;
  const link = (rel: string, folder: string, code = '') =>
    `<link rel="${rel}"${code && ` hreflang="${code}"`} href="${safe(full(folder))}">`;
  return [
    `<title>${safe(page.title)}</title>`,
    meta('description', page.description),
    ...(address
      ? [
          link('canonical', page.folder),
          ...LANGS.map((l) => link('alternate', pages[l].folder, pages[l].code)),
          link('alternate', '', 'x-default'), // the start page sends visitors on to their own language
          meta('og:url', full(page.folder)),
        ]
      : []),
    meta('og:type', 'website'),
    meta('og:site_name', name),
    meta('og:locale', page.locale),
    ...LANGS.filter((l) => l !== lang).map((l) => meta('og:locale:alternate', pages[l].locale)),
    meta('og:title', page.title),
    meta('og:description', page.share),
    meta('og:image', address ? full(page.image) : page.image),
    meta('og:image:width', '1200'),
    meta('og:image:height', '630'),
    meta('og:image:alt', page.imageText),
    meta('twitter:card', 'summary_large_image'),
    meta('twitter:title', page.title),
    meta('twitter:description', page.share),
    meta('twitter:image', address ? full(page.image) : page.image),
  ].join('\n');
}

/** index.html in one language. */
function write(html: string, lang: Lang, root: string): string {
  if (!html.includes(SLOT)) throw new Error(`index.html has lost its ${SLOT}`);
  if (lang !== 'zh') {
    const words = JSON.parse(fs.readFileSync(path.join(root, `public/lang/${lang}.json`), 'utf8'));
    // The few texts without a translation belong to the loading screen, and src/boot.ts writes them.
    const say = (s: string) => (HAN.test(s) ? safe(words[s] ?? '') : s);
    html = html
      .replace(/>([^<>]+)</g, (_, s) => `>${say(s)}<`)
      .replace(/ (aria-label|title)="([^"]+)"/g, (_, key, s) => ` ${key}="${say(s)}"`)
      // The page is one folder down, and every relative address in it and in the program is meant from the top.
      .replace('<head>', '<head>\n<base href="../">');
  }
  return html.replace(/<html lang="[^"]*">/, `<html lang="${pages[lang].code}">`).replace(SLOT, () => info(lang));
}

export function languagePages(): Plugin {
  let root = '';
  return {
    name: 'language-pages',
    configResolved(config) {
      root = config.root;
      if (config.command === 'build' && !address)
        config.logger.warn('No site address: shared links will have no picture. Set it in site.config.ts or in SITE_URL.');
    },
    // pnpm dev
    transformIndexHtml: { order: 'pre', handler: (html, { server }) => (server && html.includes(SLOT) ? write(html, 'zh', root) : html) },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const at = new URL(request.url ?? '/', 'http://localhost').pathname;
        const lang = LANGS.find((l) => pages[l].folder && at === `/${pages[l].folder}`);
        if (!lang) return next();
        try {
          const html = write(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), lang, root);
          response.setHeader('Content-Type', 'text/html');
          response.end(await server.transformIndexHtml('/index.html', html));
        } catch (error) {
          next(error);
        }
      });
    },
    // pnpm build
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        // The licences ask for their text to go along with every copy, and the built site is one. The mark at the start tells browsers it is UTF-8.
        const notices = fs.readFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8');
        this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: `\uFEFF${notices}` });
        const made = bundle['index.html'];
        if (made?.type !== 'asset') throw new Error('Vite made no index.html');
        const html = String(made.source);
        for (const lang of LANGS) {
          const source = write(html, lang, root);
          if (pages[lang].folder) this.emitFile({ type: 'asset', fileName: `${pages[lang].folder}index.html`, source });
          else made.source = source;
        }
      },
    },
  };
}
