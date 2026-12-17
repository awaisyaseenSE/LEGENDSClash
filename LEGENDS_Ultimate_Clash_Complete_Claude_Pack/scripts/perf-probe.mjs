#!/usr/bin/env node
// Measures load time (normal + throttled network) and battle frame rate
// (desktop GPU, and mobile emulation with 4x CPU throttling) using local Chrome.
// These are DESKTOP measurements/emulations — not real phone hardware results.
//   npm run build:github && node scripts/perf-probe.mjs
import http from 'node:http';
import { readFile, stat, mkdir, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(root, 'dist/github');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const exe = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
if (!exe) process.exit(3);

// gzip responses like GitHub Pages does, so transfer sizes are realistic
const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DIST, path.normalize(p));
  try {
    if (!f.startsWith(DIST) || !(await stat(f)).isFile()) throw 0;
    const body = gzipSync(await readFile(f));
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Content-Encoding': 'gzip' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/?lcdebug`;
const browser = await chromium.launch({ executablePath: exe });
const out = { date: new Date().toISOString(), note: 'Desktop Chrome measurements and emulation; not phone hardware.', machine: process.platform + ' ' + process.arch };

let total = 0;
for (const f of await readdir(DIST, { recursive: true })) {
  const p = path.join(DIST, f);
  if ((await stat(p)).isFile()) total += (await stat(p)).size;
}
out.buildBytes = total; // uncompressed; served gzip-compressed by this probe (like GitHub Pages)

async function run(label, { viewport, mobile, cpu = 1, net }) {
  const ctx = await browser.newContext({ viewport, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: mobile ? 2 : 1 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (net) {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, ...net });
  }
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForSelector('#loading', { state: 'visible' });
  const tLoadingVisible = Date.now() - t0;
  await page.waitForFunction(() => window.__LC__ && window.__LC__.state.screen === 'select', null, { timeout: 120000 });
  const tSelect = Date.now() - t0;
  await page.click('#btn-fight');
  await page.waitForFunction(() => window.__LC__.state.phase === 'active', null, { timeout: 20000 });
  const fps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const times = [];
        let last = performance.now();
        const start = last;
        const tick = (t) => {
          times.push(t - last);
          last = t;
          if (t - start < 5000) requestAnimationFrame(tick);
          else {
            times.sort((a, b) => a - b);
            const avg = times.reduce((s, x) => s + x, 0) / times.length;
            resolve({ frames: times.length, avgFps: +(1000 / avg).toFixed(1), p95FrameMs: +times[Math.floor(times.length * 0.95)].toFixed(1) });
          }
        };
        requestAnimationFrame(tick);
      }),
  );
  const stats = await page.evaluate(() => window.__LC__.stats());
  out[label] = { viewport, cpuThrottle: cpu, network: net ? `${net.latency}ms / ${((net.downloadThroughput * 8) / 1e6).toFixed(1)} Mbps` : 'local', loadingIndicatorMs: tLoadingVisible, firstUsableScreenMs: tSelect, battle: { ...fps, ...stats } };
  console.log(label, JSON.stringify(out[label]));
  await ctx.close();
}

await run('desktop_1366x768', { viewport: { width: 1366, height: 768 } });
await run('mobileEmu_844x390_cpu4x', { viewport: { width: 844, height: 390 }, mobile: true, cpu: 4 });
await run('mobileEmu_844x390_slow4G_cpu4x', { viewport: { width: 844, height: 390 }, mobile: true, cpu: 4, net: { latency: 150, downloadThroughput: (1.6 * 1e6) / 8, uploadThroughput: (0.75 * 1e6) / 8 } });
await browser.close();
server.close();
await mkdir(path.join(root, 'test-results'), { recursive: true });
await writeFile(path.join(root, 'test-results/perf-probe.json'), JSON.stringify(out, null, 2));
console.log('Saved test-results/perf-probe.json');
