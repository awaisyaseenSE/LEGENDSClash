#!/usr/bin/env node
// Capture REAL in-game screenshots and cover images from the production build
// (no concept art). Output: release/marketing/
//   npm run build:github && node scripts/capture-marketing.mjs
// Cover sizes follow the CrazyGames docs checked 17 Dec 2026
// (1920x1080, 800x1200, 800x800; no text other than the game title) — re-verify before submitting.
import http from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(root, 'dist/github');
const OUT = path.join(root, 'release/marketing');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const exe = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
if (!exe) {
  console.error('No Chrome found; set CHROME_PATH.');
  process.exit(3);
}
const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DIST, path.normalize(p));
  try {
    if (!f.startsWith(DIST) || !(await stat(f)).isFile()) throw 0;
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    res.end(await readFile(f));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/?lcdebug`;
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: exe });

const TITLE_CSS = `
#mk-title{position:fixed;z-index:99;left:0;right:0;display:flex;justify-content:center;pointer-events:none}
#mk-title .logo-mark{width:var(--s);height:var(--s);font-size:calc(var(--s)*0.62)}
#mk-title .logo-text b{font-size:calc(var(--s)*0.68)}
#mk-title .logo-text small{font-size:calc(var(--s)*0.22)}
#mk-title .logo{filter:drop-shadow(0 4px 10px rgba(0,0,0,.65));gap:calc(var(--s)*0.2)}`;

async function session(viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: opts.dpr || 1, isMobile: !!opts.mobile, hasTouch: !!opts.mobile });
  await ctx.addInitScript(() => localStorage.setItem('legends-clash:v1', JSON.stringify({ version: 1, settings: { muted: true, quality: 'high', portraitOk: true, touch: 'auto', reducedMotion: false } })));
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForFunction(() => window.__LC__ && window.__LC__.state.screen === 'select', null, { timeout: 45000 });
  return { ctx, page };
}

async function battleMoment(page, { p1, p2, arena, wait = 380, x = 0.75, hud = true }) {
  await page.click(`#roster [data-id="${p1}"]`);
  await page.click(`#arena-seg [data-id="${arena}"]`);
  while ((await page.getAttribute('#roster .is-cpu', 'data-id')) !== p2) await page.click('#opp-next');
  await page.click('#btn-fight');
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    window.__LC__.skipCountdown();
    window.__LC__.freezeAI(true);
  });
  await page.waitForTimeout(500);
  await page.evaluate((x) => {
    window.__LC__.setX(0, -x);
    window.__LC__.setX(1, x);
    window.__LC__.setMeter(0, 100);
    window.__LC__.setMeter(1, 64);
    window.__LC__.setHp(0, 72);
    window.__LC__.setHp(1, 58);
  }, x);
  await page.waitForTimeout(700);
  if (!hud) await page.addStyleTag({ content: '#battle{visibility:hidden!important}' });
  await page.keyboard.press('KeyI');
  await page.waitForTimeout(wait);
}

async function addTitle(page, size, top) {
  await page.addStyleTag({ content: TITLE_CSS });
  await page.evaluate(([size, top]) => {
    const d = document.createElement('div');
    d.id = 'mk-title';
    d.style.setProperty('--s', size + 'px');
    d.style.top = top;
    d.innerHTML = document.querySelector('.logo').outerHTML;
    document.body.appendChild(d);
  }, [size, top]);
}

const shots = [];
// 1. Selection screen (real UI)
{
  const { ctx, page } = await session({ width: 1920, height: 1080 });
  await page.click('#roster [data-id="overlord"]');
  await page.waitForTimeout(2600);
  await page.screenshot({ path: path.join(OUT, 'screenshot-1-select-1920x1080.png') });
  shots.push('screenshot-1-select-1920x1080.png');
  await ctx.close();
}
// 2/3. Battles with HUD
for (const [name, cfg] of [
  ['screenshot-2-battle-temple-1920x1080.png', { p1: 'ryuzo', p2: 'titan', arena: 'temple', wait: 360 }],
  ['screenshot-3-battle-rooftop-1920x1080.png', { p1: 'cyberx', p2: 'shadow', arena: 'rooftop', wait: 420, x: 1.0 }],
]) {
  const { ctx, page } = await session({ width: 1920, height: 1080 });
  await battleMoment(page, cfg);
  await page.screenshot({ path: path.join(OUT, name) });
  shots.push(name);
  await ctx.close();
}
// 4. Mobile landscape gameplay (emulated phone viewport, touch controls visible)
{
  const { ctx, page } = await session({ width: 844, height: 390 }, { dpr: 2, mobile: true });
  await battleMoment(page, { p1: 'blaze', p2: 'luna', arena: 'temple', wait: 330 });
  await page.screenshot({ path: path.join(OUT, 'screenshot-4-mobile-844x390@2x.png') });
  shots.push('screenshot-4-mobile-844x390@2x.png');
  await ctx.close();
}
// Covers (title only)
{
  const { ctx, page } = await session({ width: 1920, height: 1080 });
  await battleMoment(page, { p1: 'storm', p2: 'ghost', arena: 'rooftop', wait: 420, hud: false, x: 0.9 });
  await addTitle(page, 110, '6%');
  await page.screenshot({ path: path.join(OUT, 'cover-landscape-1920x1080.png') });
  shots.push('cover-landscape-1920x1080.png');
  await ctx.close();
}
{
  const { ctx, page } = await session({ width: 800, height: 800 });
  await battleMoment(page, { p1: 'brutus', p2: 'blaze', arena: 'temple', wait: 470, hud: false, x: 0.8 });
  await addTitle(page, 62, '5%');
  await page.screenshot({ path: path.join(OUT, 'cover-square-800x800.png') });
  shots.push('cover-square-800x800.png');
  await ctx.close();
}
{
  const { ctx, page } = await session({ width: 800, height: 1200 });
  await page.click('#roster [data-id="overlord"]');
  await page.click('#arena-seg [data-id="rooftop"]');
  await page.addStyleTag({ content: '#select > *:not(.sel-main), .info-panel, .options-panel{visibility:hidden!important} .preview-area{position:fixed!important;left:0;right:0;top:14%;bottom:2%;height:auto!important} #vignette{background:linear-gradient(0deg,rgba(10,15,28,.7),transparent 30%)!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(2700);
  await addTitle(page, 66, '4%');
  await page.screenshot({ path: path.join(OUT, 'cover-portrait-800x1200.png') });
  shots.push('cover-portrait-800x1200.png');
  await ctx.close();
}
await browser.close();
server.close();
console.log('Captured from the real game build:\n' + shots.map((s) => '  release/marketing/' + s).join('\n'));
