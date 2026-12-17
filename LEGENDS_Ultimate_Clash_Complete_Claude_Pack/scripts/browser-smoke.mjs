#!/usr/bin/env node
// Browser smoke / acceptance checks against the PRODUCTION builds.
// Uses playwright-core with a locally installed Chrome/Chromium (no download).
//   npm run build:all && npm run test:browser
// Env: CHROME_PATH=/path/to/chrome to override browser detection.
// Note: this is desktop Chrome with mobile emulation — NOT real phone hardware.
import http from 'node:http';
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = { github: path.join(root, 'dist/github'), crazygames: path.join(root, 'dist/crazygames') };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon' };

function findChrome() {
  const c = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ].filter(Boolean);
  return c.find((p) => existsSync(p));
}

/** Static server: serves `dir` at "/" and at "/legends-clash/" (GitHub project path). */
function serve(dir) {
  const server = http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.startsWith('/legends-clash/')) p = p.slice('/legends-clash'.length);
    else if (p === '/legends-clash') {
      res.writeHead(301, { Location: '/legends-clash/' });
      return res.end();
    }
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(dir, path.normalize(p));
    if (!file.startsWith(dir)) {
      res.writeHead(403);
      return res.end();
    }
    try {
      const s = await stat(file);
      if (!s.isFile()) throw new Error('nf');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, port: server.address().port })));
}

const results = [];
function record(name, pass, detail = '') {
  results.push({ name, status: pass === null ? 'untested' : pass ? 'pass' : 'fail', detail });
  console.log(`${pass === null ? '–' : pass ? '✔' : '✖'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  for (const k of Object.keys(DIST)) {
    if (!existsSync(path.join(DIST[k], 'index.html'))) {
      console.error(`Missing ${DIST[k]}/index.html — run "npm run build:all" first.`);
      process.exit(2);
    }
  }
  const exe = findChrome();
  if (!exe) {
    console.error('No Chrome/Chromium/Edge found. Set CHROME_PATH. Browser checks skipped (untested).');
    process.exit(3);
  }
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ executablePath: exe });
  const gh = await serve(DIST.github);
  const cg = await serve(DIST.crazygames);
  const base = `http://127.0.0.1:${gh.port}`;

  async function open(url, ctxOpts = {}, init) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...ctxOpts });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    const errors = [];
    const external = [];
    const failed = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('request', (r) => {
      const u = r.url();
      if (!u.startsWith('http://127.0.0.1') && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u);
    });
    page.on('response', (r) => r.status() >= 400 && failed.push(`${r.status()} ${r.url()}`));
    const t0 = Date.now();
    await page.goto(url);
    return { ctx, page, errors, external, failed, t0 };
  }
  const waitSelect = (page, timeout = 45000) => page.waitForFunction(() => window.__LC__ && window.__LC__.state.screen === 'select', null, { timeout });
  const S = (page) => page.evaluate(() => window.__LC__.state);
  const startFight = async (page) => {
    await page.click('#btn-fight');
    await page.waitForFunction(() => window.__LC__.state.screen === 'battle');
  };
  const toActive = (page) => page.waitForFunction(() => window.__LC__.state.phase === 'active', null, { timeout: 8000 });
  const metrics = {};

  // 1/2. Root + nested path load, no errors/missing files/external requests
  for (const [label, url] of [['root /', `${base}/?lcdebug`], ['nested /legends-clash/', `${base}/legends-clash/?lcdebug`]]) {
    const o = await open(url);
    try {
      await waitSelect(o.page);
      const ms = Date.now() - o.t0;
      metrics[`loadToSelectMs_${label}`] = ms;
      record(`Production build loads at ${label}`, o.errors.length === 0 && o.failed.length === 0 && o.external.length === 0, `select screen in ${ms} ms; errors=${o.errors.length} failed=${o.failed.length} external=${o.external.length}`);
    } catch (e) {
      record(`Production build loads at ${label}`, false, e.message);
    }
    await o.ctx.close();
  }

  // Main functional session (desktop keyboard)
  {
    const o = await open(`${base}/legends-clash/?lcdebug`, {}, () => {
      window.__acCount = 0;
      const AC = window.AudioContext;
      if (AC) window.AudioContext = class extends AC { constructor(...a) { super(...a); window.__acCount++; } };
    });
    const { page } = o;
    await waitSelect(page);
    record('No AudioContext before user interaction (no autoplay)', (await page.evaluate(() => window.__acCount)) === 0);

    // 3. All fighters select; name/style/special/stats update
    const ids = await page.$$eval('#roster [role=radio]', (b) => b.map((x) => x.dataset.id));
    let ok = ids.length === 10;
    for (const id of ids) {
      await page.click(`#roster [data-id="${id}"]`);
      const shown = await page.evaluate(() => [document.getElementById('f-name').textContent, document.getElementById('f-special').textContent, document.querySelector('[data-val=power]').textContent]);
      const checked = await page.getAttribute(`#roster [data-id="${id}"]`, 'aria-checked');
      if (checked !== 'true' || !shown[0] || !shown[1]) ok = false;
    }
    record('All 10 fighters selectable with name/special/stats', ok, `${ids.length} tiles`);
    // keyboard roster navigation (no hijack: arrows only move within the focused radiogroup)
    await page.focus('#roster [aria-checked=true]');
    const beforeKb = await page.getAttribute('#roster [aria-checked=true]', 'data-id');
    await page.keyboard.press('ArrowRight');
    const afterKb = await page.getAttribute('#roster [aria-checked=true]', 'data-id');
    await page.keyboard.press('KeyJ');
    record('Keyboard: arrow keys navigate focused roster; game keys inert on menu', beforeKb !== afterKb && (await S(page)).screen === 'select');
    // CPU picker cycles through 10 + Random
    const seen = new Set();
    for (let i = 0; i < 11; i++) {
      await page.click('#opp-next');
      seen.add(await page.textContent('#opp-name'));
    }
    record('CPU picker offers all 10 fighters + Random', seen.size === 11 && seen.has('RANDOM'), [...seen].join(','));
    // Settings modal: toggles, quality, Esc closes
    await page.click('#btn-settings');
    const setOpen = !(await page.isHidden('#modal-settings'));
    await page.click('#set-motion');
    const rmOn = await page.getAttribute('#set-motion', 'aria-checked');
    const rmClass = await page.evaluate(() => document.getElementById('app').classList.contains('reduced-motion'));
    await page.click('#set-quality [data-id="low"]');
    const lowStats = await page.evaluate(() => window.__LC__.stats());
    await page.click('#set-quality [data-id="high"]');
    const highStats = await page.evaluate(() => window.__LC__.stats());
    await page.click('#set-quality [data-id="auto"]');
    await page.click('#set-motion');
    await page.keyboard.press('Escape');
    const setClosed = await page.isHidden('#modal-settings');
    record('Settings: reduced-motion toggle, quality Low/High switch shadows+DPR, Esc closes', setOpen && rmOn === 'true' && rmClass && lowStats.shadows === false && lowStats.dpr === 1 && highStats.shadows === true && setClosed, `low dpr=${lowStats.dpr} shadows=${lowStats.shadows}; high shadows=${highStats.shadows}`);
    // set Random and fight
    while ((await page.textContent('#opp-name')) !== 'RANDOM') await page.click('#opp-next');
    await page.click('#roster [data-id="ryuzo"]');
    await startFight(page);
    let st = await S(page);
    record('Random CPU resolves to a real fighter', !!st.resolved && ids.includes(st.resolved.cpuId), st.resolved && st.resolved.cpuId);
    // 5. countdown before timer
    const c0 = st.clock;
    await page.waitForTimeout(800);
    st = await S(page);
    record('Countdown precedes the clock', st.phase === 'countdown' && st.clock === c0 && c0 === 60, `phase=${st.phase} clock=${st.clock}`);
    await toActive(page);
    await page.waitForTimeout(2100);
    st = await S(page);
    record('Active clock counts down in real time', st.clock < 58.6 && st.clock > 57.2, `clock=${st.clock.toFixed(2)} after ~2.1s`);
    // Pause freezes clock + movement/AI
    await page.keyboard.press('Escape');
    const p1 = await S(page);
    await page.waitForTimeout(1500);
    const p2 = await S(page);
    record('Pause (Esc) freezes clock, fighters and AI', p1.paused && p2.clock === p1.clock && p2.fighters[1].x === p1.fighters[1].x && !(await page.isHidden('#modal-pause')));
    await page.click('#pause-resume');
    await page.waitForTimeout(700);
    const p3 = await S(page);
    record('Resume continues the match', !p3.paused && p3.clock < p2.clock);
    // Blur clears held input and pauses
    await page.evaluate(() => window.__LC__.freezeAI(true));
    await page.waitForTimeout(1200); // let any in-flight CPU move finish
    await page.evaluate(() => {
      window.__LC__.setX(0, -2.5);
      window.__LC__.setX(1, 2.5);
    });
    await page.waitForFunction(() => window.__LC__.state.fighters.every((f) => ['idle', 'walk'].includes(f.state)), null, { timeout: 4000 });
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(150);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    const b1 = await S(page);
    await page.keyboard.up('KeyD');
    await page.click('#pause-resume');
    const x0 = (await S(page)).fighters[0].x;
    await page.waitForTimeout(400);
    const x1 = (await S(page)).fighters[0].x;
    record('Blur pauses and clears held input (no stuck movement)', b1.paused && Math.abs(x1 - x0) < 0.001);
    // Orientation change pauses + clears input
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    record('Orientation change pauses the match safely', (await S(page)).paused);
    await page.click('#pause-resume');
    // Visibility hidden pauses
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    record('Hidden document pauses the game', (await S(page)).paused);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.click('#pause-resume');
    // Special: unavailable below full meter, consumes once when full
    await page.evaluate(() => {
      window.__LC__.setX(0, -0.7);
      window.__LC__.setX(1, 0.7);
      window.__LC__.setMeter(0, 50);
    });
    await page.keyboard.press('KeyI');
    await page.waitForTimeout(100);
    const sp0 = await S(page);
    await page.evaluate(() => window.__LC__.setMeter(0, 100));
    const hpBefore = sp0.fighters[1].hp;
    await page.keyboard.press('KeyI');
    await page.waitForTimeout(80);
    const sp1 = await S(page);
    await page.waitForTimeout(900);
    const sp2 = await S(page);
    record('Special: denied below full meter; full meter consumed once and hits', sp0.fighters[0].meter >= 50 && sp0.fighters[0].state !== 'attack' && sp1.fighters[0].meter < 2 && sp2.fighters[1].hp < hpBefore, `meter ${sp0.fighters[0].meter.toFixed(0)} -> ${sp1.fighters[0].meter.toFixed(1)}; cpu hp ${hpBefore} -> ${sp2.fighters[1].hp}`);
    // Block hold/release via keyboard (CPU frozen and far away so nothing interferes)
    await page.waitForFunction(() => ['idle', 'walk'].includes(window.__LC__.state.fighters[0].state), null, { timeout: 4000 });
    await page.evaluate(() => {
      window.__LC__.setX(0, -2.5);
      window.__LC__.setX(1, 2.5);
    });
    await page.keyboard.down('KeyL');
    await page.waitForTimeout(200);
    const bl1 = await S(page);
    await page.keyboard.up('KeyL');
    await page.waitForTimeout(200);
    const bl2 = await S(page);
    await page.evaluate(() => window.__LC__.freezeAI(false));
    record('Block holds while key held and releases', ['block', 'blockstun'].includes(bl1.fighters[0].state) && !['block', 'blockstun'].includes(bl2.fighters[0].state), `${bl1.fighters[0].state} -> ${bl2.fighters[0].state}`);
    // KO -> 2-0 match, result recorded exactly once
    const rec0 = (await S(page)).record;
    for (let r = 0; r < 2; r++) {
      await toActive(page);
      await page.evaluate(() => window.__LC__.setHp(1, 0));
      await page.waitForFunction(() => ['roundOver', 'matchOver'].includes(window.__LC__.state.phase));
      if (r === 0) await page.waitForFunction(() => window.__LC__.state.phase === 'countdown', null, { timeout: 6000 });
    }
    await page.waitForFunction(() => !document.getElementById('modal-result').hidden, null, { timeout: 8000 });
    const fin = await S(page);
    record('KO resolves rounds; 2-0 match ends with result modal', fin.phase === 'matchOver' && fin.wins[0] === 2, `wins=${fin.wins}`);
    record('Win recorded exactly once; streak increments', fin.record.wins === rec0.wins + 1 && fin.record.streak === rec0.streak + 1);
    await page.waitForTimeout(1500);
    record('Result not re-recorded while idling on result screen', (await S(page)).record.wins === rec0.wins + 1);
    // Rematch resets cleanly
    await page.click('#result-rematch');
    const rm = await S(page);
    record('Rematch resets HP/meter/positions/rounds', rm.phase === 'countdown' && rm.wins[0] === 0 && rm.fighters[0].hp === 100 && rm.fighters[0].meter === 0 && rm.fighters[0].x === -1.5);
    // Repeated matches / stage changes resource check
    // fixed CPU so the bounded model cache (max 2 per fighter) is not what we measure
    await page.keyboard.press('Escape');
    await page.click('#pause-change');
    while ((await page.textContent('#opp-name')) !== 'TITAN') await page.click('#opp-next');
    await startFight(page);
    const arenas = ['temple', 'rooftop'];
    const diffs = ['easy', 'normal', 'hard'];
    const snap = [];
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Escape');
      await page.click('#pause-change');
      await page.click(`#arena-seg [data-id="${arenas[i % 2]}"]`);
      await page.click(`#diff-seg [data-id="${diffs[i % 3]}"]`);
      await page.click(`#roster [data-id="${ids[i % 10]}"]`);
      await startFight(page);
      await toActive(page);
      await page.waitForTimeout(400);
      const s = await page.evaluate(() => ({ ...window.__LC__.stats(), heap: performance.memory ? performance.memory.usedJSHeapSize : 0 }));
      snap.push(s);
    }
    const a = snap[3];
    const z = snap[snap.length - 1];
    metrics.repeatedMatches = { first: snap[0], afterWarmup: a, last: z };
    record('14 repeated matches/arena/difficulty/fighter changes: no geometry/texture/program growth', z.geometries <= a.geometries + 2 && z.textures <= a.textures + 2 && z.programs <= a.programs + 2, `geometries ${a.geometries}->${z.geometries}, textures ${a.textures}->${z.textures}, programs ${a.programs}->${z.programs}, heap ${(a.heap / 1e6).toFixed(1)}MB->${(z.heap / 1e6).toFixed(1)}MB`);
    record('All 3 difficulties x both arenas started', snap.length === 14, `${snap.length} matches cycled`);
    metrics.battleRender1280x720 = z;
    record('Battle draw calls < 100 and triangles < 100k (1280x720)', z.calls < 100 && z.triangles < 100000, `calls=${z.calls} triangles=${z.triangles}`);
    // Mute
    await page.keyboard.press('Escape');
    await page.click('#pause-mute');
    const muted = await page.getAttribute('#pause-mute', 'aria-pressed');
    await page.click('#pause-mute');
    record('Mute toggle works from pause menu', muted === 'true' && (await page.getAttribute('#pause-mute', 'aria-pressed')) === 'false');
    await page.click('#pause-change');
    record('No uncaught errors during functional session', o.errors.length === 0, o.errors.slice(0, 3).join(' | '));
    await o.ctx.close();
  }

  // Multi-touch (mobile emulation, synthetic pointer events with distinct pointerIds)
  {
    const o = await open(`${base}/?lcdebug`, { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const { page } = o;
    await waitSelect(page);
    await page.click('#btn-fight');
    await toActive(page);
    await page.evaluate(() => window.__LC__.freezeAI(true));
    const fire = (sel, type, id, xFrac = 0.75) =>
      page.evaluate(([sel, type, id, xFrac]) => {
        const el = document.querySelector(sel);
        const r = el.getBoundingClientRect();
        el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, bubbles: true, cancelable: true, clientX: r.left + r.width * xFrac, clientY: r.top + r.height / 2 }));
      }, [sel, type, id, xFrac]);
    const x0 = (await S(page)).fighters[0].x;
    await fire('#dpad', 'pointerdown', 11, 0.8); // finger 1: hold right
    await page.waitForTimeout(120);
    await fire('.act--punch', 'pointerdown', 12); // finger 2: punch while moving
    await fire('.act--punch', 'pointerup', 12);
    await page.waitForTimeout(250);
    const s1 = await S(page);
    await page.waitForFunction(() => window.__LC__.state.fighters[0].state === 'walk', null, { timeout: 3000 }).catch(() => {});
    await fire('.act--block', 'pointerdown', 13); // finger 3: hold block
    await page.waitForTimeout(150);
    const s2 = await S(page);
    await fire('#dpad', 'pointerup', 11); // release movement first
    await fire('.act--block', 'pointercancel', 13); // block cancelled (other order)
    await page.waitForTimeout(250);
    const s3 = await S(page);
    await page.waitForTimeout(400);
    const s4 = await S(page);
    record('Multi-touch: move + punch simultaneously', s1.fighters[0].x > x0 + 0.05, `x ${x0.toFixed(2)} -> ${s1.fighters[0].x.toFixed(2)}`);
    record('Multi-touch: hold block while another finger holds move', ['block', 'blockstun'].includes(s2.fighters[0].state), s2.fighters[0].state);
    record('Release/cancel in different order leaves no stuck input', !['block', 'walk'].includes(s4.fighters[0].state) && Math.abs(s4.fighters[0].x - s3.fighters[0].x) < 0.001, `${s3.fighters[0].state}/${s4.fighters[0].state}`);
    // pointer slide across pad changes direction
    await fire('#dpad', 'pointerdown', 21, 0.8);
    await page.waitForTimeout(150);
    await fire('#dpad', 'pointermove', 21, 0.2);
    const xa = (await S(page)).fighters[0].x;
    await page.waitForTimeout(250);
    const xb = (await S(page)).fighters[0].x;
    await fire('#dpad', 'lostpointercapture', 21);
    record('Finger sliding across the pad reverses direction', xb < xa, `${xa.toFixed(2)} -> ${xb.toFixed(2)}`);
    // one tap = one attack (no click duplication)
    await page.evaluate(() => {
      window.__LC__.setX(0, -2);
      window.__LC__.setX(1, 2);
    });
    await page.waitForTimeout(500);
    const a0 = (await page.evaluate(() => window.__LC__.counts())).attack[0];
    await page.tap('.act--kick'); // real touch tap: pointerdown/up + emulated click
    await page.waitForTimeout(900);
    const a1 = (await page.evaluate(() => window.__LC__.counts())).attack[0];
    record('Single tap triggers exactly one attack (no touch+click double fire)', a1 - a0 === 1, `attacks +${a1 - a0}`);
    const ctl = await page.evaluate(() => [...document.querySelectorAll('.act, #dpad, #btn-pause')].map((e) => e.getBoundingClientRect()).every((r) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.width >= 44 && r.height >= 44));
    record('844x390: all touch controls on-screen and >= 44px', ctl);
    record('No uncaught errors (touch session)', o.errors.length === 0, o.errors.slice(0, 3).join(' | '));
    await o.ctx.close();
  }

  // Viewports
  for (const [w, h, touch] of [[360, 800, true], [667, 375, true], [844, 390, true], [1024, 768, true], [1366, 768, false]]) {
    const o = await open(`${base}/?lcdebug`, { viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1 });
    const { page } = o;
    await waitSelect(page);
    const rotate = !(await page.isHidden('#rotate-hint'));
    if (rotate) await page.click('#rotate-continue');
    const selOk = await page.evaluate(() => {
      const bad = [...document.querySelectorAll('#select button')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && (r.left < -1 || r.right > innerWidth + 1);
      });
      return bad.length === 0 && document.documentElement.scrollWidth <= innerWidth;
    });
    await page.click('#btn-fight');
    await page.waitForTimeout(600);
    const batOk = await page.evaluate(() => {
      const els = [...document.querySelectorAll('.hud, #btn-pause' + (document.getElementById('app').dataset.touch === 'on' ? ', .act, #dpad' : ''))];
      const inside = els.every((e) => {
        const r = e.getBoundingClientRect();
        return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
      });
      return inside && document.scrollingElement.scrollHeight <= innerHeight && document.scrollingElement.scrollTop === 0;
    });
    record(`Viewport ${w}x${h}: menu controls not clipped horizontally${h > w ? ' (rotate hint shown)' : ''}; battle HUD/controls inside, no page scroll`, selOk && batOk && (h > w ? rotate : !rotate));
    await o.ctx.close();
  }

  // localStorage disabled / corrupted
  {
    const o = await open(`${base}/?lcdebug`, {}, () => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('SecurityError: storage disabled'); } });
    });
    let ok = false;
    try {
      await waitSelect(o.page);
      await startFight(o.page);
      await toActive(o.page);
      ok = o.errors.length === 0 && (await o.page.textContent('#record')) !== null;
    } catch (e) {
      ok = false;
    }
    record('localStorage disabled: game loads and plays (in-memory fallback)', ok);
    await o.ctx.close();
    const o2 = await open(`${base}/?lcdebug`, {}, () => {
      try {
        localStorage.setItem('legends-clash:v1', '{"version":1,"record":{"wins":"NaN"},"last":{"fighter":"<img>"}}garbage');
      } catch {}
    });
    let ok2 = false;
    try {
      await waitSelect(o2.page);
      ok2 = (await o2.page.textContent('#f-name')) === 'RYUZO' && o2.errors.length === 0;
    } catch {}
    record('Corrupted saved data falls back to defaults', ok2);
    await o2.ctx.close();
  }

  // Settings persist across reload (mute)
  {
    const o = await open(`${base}/?lcdebug`);
    await waitSelect(o.page);
    await o.page.click('#btn-mute');
    await o.page.reload();
    await waitSelect(o.page);
    const pressed = await o.page.getAttribute('#btn-mute', 'aria-pressed');
    await o.page.click('#btn-mute');
    record('Mute setting persists across reload (localStorage legends-clash:v1)', pressed === 'true');
    await o.ctx.close();
  }

  // WebGL unavailable
  {
    const o = await open(`${base}/?lcdebug`, {}, () => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (t, ...a) {
        if (/webgl/i.test(t)) return null;
        return orig.call(this, t, ...a);
      };
    });
    await o.page.waitForTimeout(2500);
    const shown = !(await o.page.isHidden('#fatal'));
    const txt = await o.page.textContent('#fatal-title');
    record('WebGL unavailable -> readable message with Retry/Reload (no blank screen)', shown && /unavailable/i.test(txt), txt);
    await o.ctx.close();
  }

  // WebGL context loss + restore
  {
    const o = await open(`${base}/?lcdebug`);
    await waitSelect(o.page);
    await startFight(o.page);
    await toActive(o.page);
    await o.page.evaluate(() => {
      const gl = document.getElementById('gl').getContext('webgl2') || document.getElementById('gl').getContext('webgl');
      window.__lose = gl.getExtension('WEBGL_lose_context');
      window.__lose.loseContext();
    });
    await o.page.waitForTimeout(500);
    const lostShown = !(await o.page.isHidden('#fatal'));
    const paused = (await S(o.page)).paused;
    await o.page.evaluate(() => window.__lose.restoreContext());
    await o.page.waitForTimeout(1200);
    const hidden = await o.page.isHidden('#fatal');
    await o.page.click('#pause-resume').catch(() => {});
    await o.page.waitForTimeout(600);
    const st = await S(o.page);
    record('WebGL context loss -> recovery message + pause; restore -> continues', lostShown && paused && hidden && !st.paused, `shown=${lostShown} paused=${paused} restoredHidden=${hidden}`);
    await o.ctx.close();
  }

  // CrazyGames build: loads, no fullscreen button, no external requests
  {
    const o = await open(`http://127.0.0.1:${cg.port}/?lcdebug`);
    await waitSelect(o.page);
    await o.page.click('#btn-settings');
    const fsHidden = await o.page.isHidden('#fs-row');
    await o.page.click('#set-close');
    await startFight(o.page);
    await toActive(o.page);
    record('CrazyGames build loads/plays; no custom fullscreen button; no external requests', fsHidden && o.errors.length === 0 && o.external.length === 0 && o.failed.length === 0, `external=${o.external.length}`);
    await o.ctx.close();
  }

  await browser.close();
  gh.server.close();
  cg.server.close();
  const failed = results.filter((r) => r.status === 'fail');
  await mkdir(path.join(root, 'test-results'), { recursive: true });
  await writeFile(path.join(root, 'test-results/browser-smoke.json'), JSON.stringify({ date: new Date().toISOString(), browser: exe, note: 'Desktop Chrome with mobile emulation; not real phone hardware.', results, metrics }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} passed. Report: test-results/browser-smoke.json`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
