// Opens the built page (dist/) in Chrome and flies every aircraft for a few seconds. Any page error, missing file or broken number fails the run.
// Usage: node tests/smoke.mjs [type ...]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { preview } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const problems = [];
if (!fs.existsSync(path.join(root, 'dist/index.html'))) throw new Error('nothing to test yet: run pnpm build first');
const server = await preview({ root, logLevel: 'warn', preview: { port: 0, host: 'localhost' } });
const address = `http://localhost:${server.httpServer.address().port}/`;

const executablePath = process.env.CHROME_PATH;
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : { channel: 'chrome' }),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 400 }, locale: 'en-US' });
page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error' && !/Failed to load resource|ERR_/.test(message.text()))
    problems.push(`console: ${message.text().slice(0, 300)}`);
});
page.on('response', (response) => {
  if (response.status() >= 400 && response.url().startsWith(address)) problems.push(`missing file ${response.url()}`);
});
await page.route(/fonts\.g/, (route) => route.abort());
// Each language page has to start in its own language. The start page sends this English browser on to /en/.
for (const [at, end, lang] of [
  ['ja/', 'ja/', 'ja'],
  ['#lang=zh', '#lang=zh', 'zh'],
  ['#hold', 'en/#hold', 'en'],
]) {
  await page.goto('about:blank');
  await page.goto(address + at);
  await page.waitForFunction(() => window.sim?.ui, null, { timeout: 90000 });
  const now = await page.evaluate(() => [window.lang, location.href]);
  if (now[0] !== lang || now[1] !== address + end) problems.push(`/${at}: opened ${now[1]} in ${now[0]}`);
}

// A shared link opens the same flight, waits for a press, and the link made from it says the same again. One that makes no sense opens the menu.
const shared = {
  fly: 'B787',
  x: '90300',
  z: '-124500',
  hdg: '45',
  alt: '700',
  kt: '230',
  sky: '2',
  wind: '6',
  from: '40',
  hour: '17.1',
  season: '3',
};
await page.goto(`${address}en/?${new URLSearchParams({ map: 'tw', ...shared })}#hold`);
await page.waitForFunction(() => document.querySelector('#sheet.guest:not([hidden])'), null, { timeout: 90000 });
await page.evaluate(() => window.sim.ui.share());
const link = new URL(await page.inputValue('#shareUrl')).searchParams;
for (const key in shared)
  if (Math.abs(link.get(key) - shared[key]) > 1 || (key === 'fly' && link.get(key) !== shared[key]))
    problems.push(`shared link: ${key} was ${shared[key]} and came back as ${link.get(key)}`);
if (new URL(page.url()).search) problems.push('shared link: still in the address after it was opened');
await page.goto(`${address}en/?fly=NONE&x=1&z=1&alt=900#hold`);
await page.waitForFunction(() => window.sim?.ui, null, { timeout: 90000 });
if (await page.evaluate(() => window.sim.mode !== 'menu' && window.sim.mode !== 'load'))
  problems.push('a broken shared link started a flight');

const every = fs.readdirSync(path.join(root, 'public/img')).flatMap((name) => /^p_(\w+)_0\.webp$/.exec(name)?.[1] ?? []);
const types = process.argv.length > 2 ? process.argv.slice(2) : every;
if (!types.length) problems.push('no aircraft pictures found in public/img/');

for (const type of types) {
  const before = problems.length;
  const state = await page.evaluate(async (type) => {
    const { sim } = window;
    await sim.begin({ type, from: 'RCSS', to: 'RCKH', start: 'final', weather: 1, hour: 10 });
    sim.set.sound = false;
    for (const view of ['cockpit', 'chase']) {
      sim.cams.set(view);
      for (let i = 0; i < 40; i++) sim.advance(0.05);
      sim.render(0.05);
    }
    return { mode: sim.mode, type: sim.f.type.id, position: [...sim.f.p], speed: sim.f.ias };
  }, type);
  if (state.mode !== 'fly' || state.type !== type) problems.push(`${type}: did not start (${JSON.stringify(state)})`);
  if (![...state.position, state.speed].every(Number.isFinite)) problems.push(`${type}: position or speed is not a number`);
  console.log(problems.length > before ? 'FAIL' : 'ok  ', type);
}

await browser.close();
await server.close();
for (const problem of problems) console.error(problem);
console.log(problems.length ? `${problems.length} problems` : `${types.length} aircraft passed`);
process.exit(problems.length ? 1 : 0);
