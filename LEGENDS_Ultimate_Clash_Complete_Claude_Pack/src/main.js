// LEGENDS: ULTIMATE CLASH — app orchestrator.
// One authoritative state, one rAF loop; UI consumes state and emits actions.
import './styles.css';
import * as THREE from 'three';
import { FIGHTERS, getFighter } from './config/fighters.js';
import { ARENAS, DIFFICULTIES, getArena } from './config/arenas.js';
import { createMatch, stepMatch } from './game/rounds.js';
import { createAI } from './game/ai.js';
import { bindInput } from './game/input.js';
import { createLoop } from './game/loop.js';
import { STEP_MS } from './game/combat.js';
import { Stage, webglAvailable } from './render/scene.js';
import { FighterView, TURN } from './render/fighter.js';
import { FxDirector } from './render/director.js';
import { createSelectUI } from './ui/select.js';
import { createHUD } from './ui/battle.js';
import { openModal, closeModal, anyModalOpen, installFocusTrap, setToggle, segmented } from './ui/overlays.js';
import { SoundEngine } from './services/audio.js';
import { createStore, safeLocalStorage } from './services/storage.js';
import { createPlatform } from './services/platform.js';

const $ = (id) => document.getElementById(id);
const app = $('app');
const canvas = $('gl');

const prefersRM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false;
const store = createStore(safeLocalStorage(), prefersRM);
const settings = store.data.settings;
const platform = createPlatform(import.meta.env.VITE_PLATFORM);
const sound = new SoundEngine();
sound.setMuted(settings.muted);
const coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : false;
const mobile = coarse || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));

const state = {
  screen: 'loading',
  paused: false,
  match: null,
  ai: null,
  views: [null, null],
  resolved: null,
  resultTimer: 0,
  slowmo: 0,
  simAcc: 0,
  portraitDismissed: settings.portraitOk,
  lost: false,
  touchSeen: false,
  demo: null,
  preview: null,
};

let stage = null;
let director = null;
let selectUI = null;
const hud = createHUD();
const portraits = {};
const viewCache = new Map();

// ---------------------------------------------------------------- helpers
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
function setProgress(p, text) {
  $('load-fill').style.width = `${p}%`;
  document.querySelector('.load-bar').setAttribute('aria-valuenow', String(Math.round(p)));
  if (text) $('load-status').textContent = text;
}
function fatal(title, msg) {
  $('fatal-title').textContent = title;
  $('fatal-msg').textContent = msg;
  $('fatal').hidden = false;
  $('loading').hidden = true;
}
const reduced = () => settings.reducedMotion;
const playSfx = (name, opt) => sound.play(name, opt);

function getView(id, slot) {
  const key = `${id}#${slot}`;
  let v = viewCache.get(key);
  if (!v) {
    v = new FighterView(getFighter(id), { castShadow: true });
    v.setShadows(stage.shadowsOn);
    viewCache.set(key, v);
  }
  return v;
}

function detachViews() {
  for (const v of viewCache.values()) v.root.removeFromParent();
}

// ---------------------------------------------------------------- thumbnails
function renderPortrait(view) {
  const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
  const s = view.def.body.scale;
  const headY = 1.62 * s;
  cam.position.set(0.55, headY + 0.08, 2.4);
  cam.lookAt(0, headY - 0.12, 0);
  const prevBg = stage.scene.background;
  const prevFog = stage.scene.fog;
  return stage.snapshot(cam, 128, 128, () => {
    stage.arenaRoot.visible = false;
    stage.showcaseRoot.visible = false;
    stage.effects.root.visible = false;
    stage.scene.background = new THREE.Color('#1d2c44');
    stage.scene.fog = null;
    detachViews();
    stage.fighterRoot.add(view.root);
    view.turn.rotation.y = 0.35;
    view.resetPose();
    const pseudo = { x: 0, prevX: 0, facing: 1, state: 'idle', t: 0, move: null, walkDir: 0 };
    view.update(pseudo, 1, 0, 1, { x: 0, mirror: 1 });
  }, () => {
    stage.scene.background = prevBg;
    stage.scene.fog = prevFog;
    stage.arenaRoot.visible = true;
    stage.effects.root.visible = true;
    view.root.removeFromParent();
    view.turn.rotation.y = TURN;
  });
}

function renderArenaThumb(id) {
  const cam = new THREE.PerspectiveCamera(34, 2, 0.1, 220);
  cam.position.set(0, 1.9, 9);
  cam.lookAt(0, 1.6, 0);
  stage.setArena(id);
  return stage.snapshot(cam, 160, 80, () => {
    detachViews();
    stage.showcaseRoot.visible = false;
  }, () => {});
}

// ---------------------------------------------------------------- focus rect
function updateFocus() {
  if (!stage) return;
  const r = canvas.getBoundingClientRect();
  if (state.screen === 'select') {
    const p = $('preview-area').getBoundingClientRect();
    if (p.width > 20 && p.height > 20) {
      stage.setFocus({ cx: p.left + p.width / 2 - r.left, cy: p.top + p.height / 2 - r.top + p.height * 0.04, w: p.width, h: p.height });
    } else stage.setFocus(null);
  } else if (state.screen === 'battle') {
    const hudR = document.querySelector('.hud').getBoundingClientRect();
    const top = Math.max(0, hudR.bottom - r.top + 6);
    const touch = app.dataset.touch === 'on';
    const portrait = r.height > r.width;
    const bottom = touch && portrait ? r.height * 0.26 : 0;
    stage.setFocus({ cx: r.width / 2, cy: top + (r.height - top - bottom) / 2, w: r.width, h: Math.max(80, r.height - top - bottom) });
  }
}

// ---------------------------------------------------------------- touch mode
function applyTouchMode() {
  const mode = settings.touch;
  const on = mode === 'on' || (mode === 'auto' && (coarse || state.touchSeen));
  app.dataset.touch = on ? 'on' : 'off';
  updateFocus();
}

// ---------------------------------------------------------------- input
const input = bindInput({
  pad: $('dpad'),
  buttons: [...document.querySelectorAll('.act')],
  isActive: () => state.screen === 'battle' && !state.paused && !anyModalOpen() && !state.lost,
  onPause: () => pause(),
  onAnyInput: (kind) => {
    if (kind === 'touch' && !state.touchSeen) {
      state.touchSeen = true;
      applyTouchMode();
    }
  },
});

// ---------------------------------------------------------------- selection screen
function enterSelect() {
  state.screen = 'select';
  state.match = null;
  state.paused = false;
  input.clear();
  hud.clearAnnounce();
  app.dataset.screen = 'select';
  $('battle').hidden = true;
  $('select').hidden = false;
  closeModal($('modal-pause'));
  closeModal($('modal-result'));
  platform.gameplayStop();
  stage.setMode('showcase');
  stage.setArena(selectUI.selection.arena);
  showPreview(selectUI.selection.fighter);
  selectUI.setRecord(store.data.record, store.persistent);
  if (!sound.paused) sound.resume();
  requestAnimationFrame(updateFocus);
  checkOrientation();
}

const DEMO = ['victory', 'idle', 'punch', 'idle', 'kick', 'idle', 'special', 'idle'];
function showPreview(id) {
  detachViews();
  const v = getView(id, 0);
  v.turn.rotation.y = 0.5;
  v.resetPose();
  stage.fighterRoot.add(v.root);
  v.root.position.set(0, 0, 0);
  state.preview = v;
  state.demo = { x: 0, prevX: 0, facing: 1, state: 'victory', t: 0, dur: 0, move: null, walkDir: 0, d: v.d, def: v.def, step: 0, left: 1.3 };
  director && director.reset();
}

function updateShowcase(dt, time) {
  const v = state.preview;
  const d = state.demo;
  if (!v || !d) return;
  d.t += dt * 1000;
  d.left -= dt;
  if (d.left <= 0) {
    d.step = (d.step + 1) % DEMO.length;
    const kind = DEMO[d.step];
    d.t = 0;
    if (kind === 'idle') {
      d.state = 'idle';
      d.move = null;
      d.left = 1.4;
    } else if (kind === 'victory') {
      d.state = 'victory';
      d.move = null;
      d.left = 2.4;
    } else {
      d.state = 'attack';
      d.move = { id: kind, m: v.d.moves[kind] };
      d.left = v.d.moves[kind].total / 1000 + 0.25;
    }
  }
  if (d.state === 'attack' && d.t >= d.move.m.total) {
    d.state = 'idle';
    d.move = null;
  }
  v.update(d, dt, time, 1, { x: 0, mirror: 1 });
  director.frame([d, null], [v, null], dt, reduced());
}

// ---------------------------------------------------------------- battle
function startMatch(sel) {
  const p1 = getFighter(sel.fighter);
  const cpuId = sel.cpu === 'random' ? FIGHTERS[Math.floor(Math.random() * FIGHTERS.length)].id : sel.cpu;
  const p2 = getFighter(cpuId);
  state.resolved = { ...sel, cpuId };
  store.setLast({ fighter: sel.fighter, cpu: sel.cpu, arena: sel.arena, difficulty: sel.difficulty });
  closeModal($('modal-pause'));
  closeModal($('modal-result'));
  closeModal($('modal-settings'));
  stage.setMode('battle');
  stage.setArena(sel.arena);
  detachViews();
  const v0 = getView(p1.id, 0);
  const v1 = getView(p2.id, 1);
  for (const v of [v0, v1]) {
    v.turn.rotation.y = TURN;
    v.resetPose();
    stage.fighterRoot.add(v.root);
  }
  state.views = [v0, v1];
  state.match = createMatch({ p1, p2 });
  state.ai = createAI({ difficulty: sel.difficulty, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 });
  state.paused = false;
  state.resultTimer = 0;
  state.slowmo = 0;
  state.simAcc = 0;
  state.screen = 'battle';
  director.reset();
  input.clear();
  hud.setup([p1, p2], portraits);
  hud.update(state.match);
  app.dataset.screen = 'battle';
  $('select').hidden = true;
  $('battle').hidden = false;
  sound.resume();
  loop.resetClock();
  requestAnimationFrame(() => {
    updateFocus();
    const m = state.match;
    stage.frameBattle(m.fighters[0].x, m.fighters[1].x, 1, { snap: true });
  });
  checkOrientation();
}

function simStep() {
  const m = state.match;
  const p0 = input.state.consume();
  const p1 = state.ai.update(m, 1, STEP_MS);
  const events = stepMatch(m, [p0, p1], STEP_MS);
  for (const e of events) onEvent(e, m);
}

const counts = { attack: [0, 0], special: [0, 0], hit: [0, 0], block: [0, 0], matchEnd: 0 };
function onEvent(e, m) {
  const rm = reduced();
  if (e.side !== undefined && counts[e.type]) counts[e.type][e.side]++;
  if (e.type === 'match-end') counts.matchEnd++;
  switch (e.type) {
    case 'round-call': {
      const final = m.wins[0] === 1 && m.wins[1] === 1 && !m.suddenDeath;
      hud.announce(m.suddenDeath ? 'SUDDEN DEATH' : final ? 'FINAL ROUND' : `ROUND ${m.round}`, m.suddenDeath ? 'First hit wins' : '', { ms: 1000 });
      playSfx('round');
      director.reset();
      break;
    }
    case 'fight':
      hud.announce('FIGHT!', '', { ms: 650 });
      playSfx('fight');
      break;
    case 'active-start':
      platform.gameplayStart();
      break;
    case 'attack':
      playSfx('whoosh', { volume: e.move === 'punch' || e.move === 'punch2' ? 0.7 : 1 });
      break;
    case 'special':
      playSfx('special', { pitch: e.side === 0 ? 1 : 0.85 });
      break;
    case 'special-denied':
      if (e.side === 0) {
        playSfx('denied');
        const b = $('btn-special');
        b.animate && b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 160 });
      }
      break;
    case 'dash':
      playSfx('dash');
      director.event(e, m.fighters, state.views, rm);
      break;
    case 'land':
      playSfx('land');
      director.event(e, m.fighters, state.views, rm);
      break;
    case 'knockdown':
      break;
    case 'hit':
    case 'armor':
      if (e.type === 'hit' && e.combo >= 2) hud.showCombo(e.side, e.combo, e.knockdown);
      playSfx(e.move === 'special' ? 'heavy' : e.knockdown ? 'finisher' : e.move === 'kick' || e.move === 'kick2' || e.move === 'pkick' ? 'kick' : 'punch', { volume: 1 + Math.min(0.3, ((e.combo || 1) - 1) * 0.12) });
      if (e.type === 'armor') playSfx('armor');
      director.event(e, m.fighters, state.views, rm);
      if (e.move === 'special' && !rm) flashScreen(0.18);
      break;
    case 'block':
      playSfx('block');
      director.event(e, m.fighters, state.views, rm);
      break;
    case 'round-end': {
      platform.gameplayStop();
      input.clear();
      const youWon = e.winner === 0;
      let big = 'K.O.';
      if (e.reason === 'time') big = 'TIME';
      if (e.winner === null) big = e.reason === 'ko' ? 'DOUBLE K.O.' : 'DRAW';
      const sub = e.winner === null ? (m.endPending ? 'Match drawn' : 'Sudden death next') : youWon ? 'You take the round' : 'CPU takes the round';
      hud.announce(big, sub, { ms: 2000 });
      if (e.reason !== 'time') {
        playSfx('ko');
        if (!rm) {
          state.slowmo = 650;
          flashScreen(0.35);
          stage.shake(0.12);
        }
      } else playSfx('round');
      break;
    }
    case 'victory-pose':
      break;
    case 'match-end': {
      const r = e.result;
      const outcome = r.winner === 0 ? 'win' : r.winner === 1 ? 'loss' : 'draw';
      if (!m.recorded) {
        m.recorded = true; // result recorded exactly once per match
        m.recordAfter = outcome === 'draw' ? store.recordResult('draw') : store.recordResult(outcome);
      }
      playSfx(outcome === 'win' ? 'win' : 'lose');
      state.resultTimer = 1.3;
      break;
    }
    default:
      break;
  }
}

let flashAnim = null;
function flashScreen(strength) {
  const el = $('flash');
  if (!el.animate) return;
  if (flashAnim) flashAnim.cancel();
  flashAnim = el.animate([{ opacity: strength }, { opacity: 0 }], { duration: 220, easing: 'ease-out' });
}

function showResult() {
  const m = state.match;
  const r = m.result;
  const res = state.resolved;
  const title = $('result-title');
  title.classList.remove('is-loss', 'is-draw');
  if (r.winner === 0) title.textContent = 'YOU WIN';
  else if (r.winner === 1) {
    title.textContent = 'YOU LOSE';
    title.classList.add('is-loss');
  } else {
    title.textContent = 'DRAW';
    title.classList.add('is-draw');
  }
  const p1 = getFighter(res.fighter);
  const p2 = getFighter(res.cpuId);
  $('result-kicker').textContent = r.winner === null ? 'NO RESULT RECORDED' : 'MATCH OVER';
  $('result-sub').textContent = `${p1.name} ${r.wins[0]} – ${r.wins[1]} ${p2.name} · ${getArena(res.arena).name} · ${DIFFICULTIES.find((d) => d.id === res.difficulty).name}`;
  const s = r.stats[0];
  $('result-stats').innerHTML = [['Hits', s.hits], ['Damage', s.damage], ['Blocks', s.blocks], ['Specials', s.specialsLanded]].map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
  const rec = store.data.record;
  $('result-record').textContent = `Record: ${rec.wins}W · ${rec.losses}L${rec.draws ? ` · ${rec.draws}D` : ''} · Streak ${rec.streak} (best ${rec.best})${store.persistent ? '' : ' · not saved in this browser mode'}`;
  openModal($('modal-result'), { focus: $('result-rematch') });
}

function pause() {
  if (state.screen !== 'battle' || state.paused || !state.match || state.match.phase === 'matchOver') return;
  state.paused = true;
  input.clear();
  platform.gameplayStop();
  sound.suspend();
  syncMute();
  openModal($('modal-pause'), { focus: $('pause-resume') });
}

function resume() {
  if (!state.paused) return;
  if (!$('rotate-hint').hidden) return; // rotate first or choose portrait play
  closeModal($('modal-pause'));
  state.paused = false;
  input.clear();
  loop.resetClock();
  sound.resume();
  if (state.match && state.match.phase === 'active') platform.gameplayStart();
}

function syncMute() {
  const m = settings.muted;
  const b = $('btn-mute');
  b.setAttribute('aria-pressed', m ? 'true' : 'false');
  b.setAttribute('aria-label', m ? 'Unmute sound' : 'Mute sound');
  b.querySelector('use').setAttribute('href', m ? '#i-mute' : '#i-sound');
  $('pause-mute').textContent = m ? 'Unmute Sound' : 'Mute Sound';
  $('pause-mute').setAttribute('aria-pressed', m ? 'true' : 'false');
  setToggle($('set-sound'), !m);
}

function setMuted(m) {
  settings.muted = m;
  store.setSetting('muted', m);
  sound.setMuted(m);
  syncMute();
  if (!m) playSfx('ui');
}

// ---------------------------------------------------------------- orientation / lifecycle
function checkOrientation() {
  const portrait = window.innerHeight > window.innerWidth * 1.05;
  const show = portrait && !state.portraitDismissed && state.screen !== 'loading';
  const hint = $('rotate-hint');
  if (show && hint.hidden) {
    hint.hidden = false;
    if (state.screen === 'battle') pause();
  } else if (!show && !hint.hidden) {
    hint.hidden = true;
  }
}

let resizeRaf = 0;
function onResize() {
  input.clear();
  cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    if (stage) stage.resize();
    updateFocus();
    checkOrientation();
  });
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => {
  input.clear();
  if (state.screen === 'battle') pause();
  onResize();
});
if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
window.addEventListener('blur', () => {
  input.clear();
  if (state.screen === 'battle') pause();
});
document.addEventListener('visibilitychange', () => {
  input.clear();
  if (document.hidden) {
    if (state.screen === 'battle') pause();
    sound.suspend();
  } else if (!state.paused) {
    sound.resume();
    loop.resetClock();
  }
});
window.addEventListener('pagehide', () => {
  input.clear();
  if (state.screen === 'battle') pause();
});

// Unlock audio on the first user gestures (never autoplay).
const unlock = () => sound.unlock();
for (const ev of ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click']) window.addEventListener(ev, unlock, { passive: true });
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && !state.touchSeen) {
    state.touchSeen = true;
    applyTouchMode();
  }
}, { passive: true });

// Escape handling for modals (battle pause is handled in input binding)
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('modal-settings').hidden) {
    e.preventDefault();
    closeModal($('modal-settings'));
  } else if (!$('modal-pause').hidden) {
    e.preventDefault();
    resume();
  }
});

// ---------------------------------------------------------------- loop
function frame(loopAlpha, dt, now) {
  if (!stage || state.lost) return;
  const time = now / 1000;
  stage.adapt(dt * 1000);
  const animDt = state.paused ? 0 : dt;
  if (state.screen === 'select') {
    updateShowcase(dt, time);
    stage.frameShowcase(time, dt);
  } else if (state.screen === 'battle' && state.match) {
    const m = state.match;
    // Normal speed: the loop accumulator gives the interpolation factor between
    // the last two sim states; during KO slow-mo the sim's own accumulator does.
    const alpha = state.paused ? 1 : state.slowmo > 0 ? Math.min(1, state.simAcc / STEP_MS) : loopAlpha;
    for (let i = 0; i < 2; i++) state.views[i].update(m.fighters[i], animDt, time, alpha);
    if (!state.paused) director.frame(m.fighters, state.views, dt, reduced());
    const x0 = m.fighters[0].prevX + (m.fighters[0].x - m.fighters[0].prevX) * alpha;
    const x1 = m.fighters[1].prevX + (m.fighters[1].x - m.fighters[1].prevX) * alpha;
    stage.frameBattle(x0, x1, animDt, { extraWidth: app.dataset.touch === 'on' ? 1.6 : 0.4, time, reduced: reduced() });
    hud.update(m);
    if (state.resultTimer > 0 && !state.paused) {
      state.resultTimer -= dt;
      if (state.resultTimer <= 0) showResult();
    }
  }
  stage.update(animDt, time);
  stage.render();
}

function step(dt) {
  if (state.screen !== 'battle' || state.paused || !state.match || state.lost) return;
  let scale = 1;
  if (state.slowmo > 0) {
    state.slowmo -= dt;
    scale = 0.35;
  }
  state.simAcc += dt * scale;
  let n = 0;
  while (state.simAcc >= STEP_MS && n < 5) {
    state.simAcc -= STEP_MS;
    simStep();
    n++;
  }
  if (n === 5) state.simAcc = Math.min(state.simAcc, STEP_MS);
}

const loop = createLoop({ step, frame });

// ---------------------------------------------------------------- settings UI
function initSettings() {
  syncMute();
  setToggle($('set-motion'), settings.reducedMotion);
  app.classList.toggle('reduced-motion', settings.reducedMotion);
  $('btn-mute').addEventListener('click', () => setMuted(!settings.muted));
  $('pause-mute').addEventListener('click', () => setMuted(!settings.muted));
  $('set-sound').addEventListener('click', () => setMuted(!settings.muted));
  $('set-motion').addEventListener('click', () => {
    settings.reducedMotion = !settings.reducedMotion;
    store.setSetting('reducedMotion', settings.reducedMotion);
    setToggle($('set-motion'), settings.reducedMotion);
    app.classList.toggle('reduced-motion', settings.reducedMotion);
    playSfx('ui');
  });
  segmented($('set-quality'), [{ id: 'low', name: 'Low' }, { id: 'auto', name: 'Auto' }, { id: 'high', name: 'High' }], settings.quality, (q) => {
    store.setSetting('quality', q);
    stage.setQuality(q);
    for (const v of viewCache.values()) v.setShadows(stage.shadowsOn);
    playSfx('ui');
  });
  segmented($('set-touch'), [{ id: 'auto', name: 'Auto' }, { id: 'on', name: 'Show' }, { id: 'off', name: 'Hide' }], settings.touch, (t) => {
    store.setSetting('touch', t);
    applyTouchMode();
    playSfx('ui');
  });
  const fsOk = platform.allowFullscreenButton && !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  $('fs-row').hidden = !fsOk;
  $('set-fullscreen').addEventListener('click', async () => {
    try {
      const d = document;
      if (d.fullscreenElement || d.webkitFullscreenElement) await (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else await (app.requestFullscreen || app.webkitRequestFullscreen).call(app);
    } catch {
      /* fullscreen refused: game works without it */
    }
  });
  $('set-reset').addEventListener('click', () => {
    store.resetRecord();
    selectUI.setRecord(store.data.record, store.persistent);
    playSfx('ui');
  });
  $('set-close').addEventListener('click', () => closeModal($('modal-settings')));
  $('btn-settings').addEventListener('click', () => {
    playSfx('ui');
    openModal($('modal-settings'));
  });
  $('modal-settings').addEventListener('click', (e) => {
    if (e.target === $('modal-settings')) closeModal($('modal-settings'));
  });
  // pause / result
  $('btn-pause').addEventListener('click', () => pause());
  $('pause-resume').addEventListener('click', () => resume());
  $('pause-restart').addEventListener('click', () => {
    playSfx('confirm');
    startMatch(state.resolved.cpu === 'random' ? { ...state.resolved, cpu: state.resolved.cpuId } : state.resolved);
  });
  $('pause-change').addEventListener('click', () => {
    playSfx('ui');
    enterSelect();
  });
  $('result-rematch').addEventListener('click', () => {
    playSfx('confirm');
    startMatch({ ...state.resolved, cpu: state.resolved.cpuId });
  });
  $('result-change').addEventListener('click', () => {
    playSfx('ui');
    enterSelect();
  });
  $('rotate-continue').addEventListener('click', () => {
    state.portraitDismissed = true;
    $('rotate-hint').hidden = true;
    onResize();
  });
  $('fatal-reload').addEventListener('click', () => location.reload());
  $('fatal-retry').addEventListener('click', () => {
    if (stage && state.lost) {
      try {
        stage.renderer.forceContextRestore();
        return;
      } catch {
        /* fall through */
      }
    }
    location.reload();
  });
}

// ---------------------------------------------------------------- boot
async function boot() {
  platform.loadingStart();
  installFocusTrap();
  setProgress(4, 'Starting renderer…');
  await platform.init();
  if (!webglAvailable()) {
    fatal('3D graphics unavailable', 'This browser or device has WebGL turned off or unsupported. Try an up-to-date Chrome, Safari, Edge or Firefox, or enable hardware acceleration.');
    return;
  }
  stage = new Stage(canvas, {
    quality: settings.quality,
    mobile,
    onContextLost: () => {
      state.lost = true;
      if (state.screen === 'battle') pause();
      fatal('Graphics paused', 'The device reset its graphics. Waiting for it to recover — tap Retry, or Reload if nothing happens.');
    },
    onContextRestored: () => {
      state.lost = false;
      $('fatal').hidden = true;
      stage.resize();
    },
  });
  director = new FxDirector(stage);
  const last = store.data.last;
  selectUI = createSelectUI({
    fighters: FIGHTERS,
    arenas: ARENAS,
    difficulties: DIFFICULTIES,
    selection: { fighter: last.fighter, cpu: last.cpu, arena: last.arena, difficulty: last.difficulty },
    sound: playSfx,
    onChange: (sel, what) => {
      store.setLast(sel);
      if (what === 'fighter') showPreview(sel.fighter);
      if (what === 'arena') stage.setArena(sel.arena);
    },
    onFight: (sel) => {
      sound.unlock();
      playSfx('confirm');
      startMatch(sel);
    },
  });
  initSettings();
  applyTouchMode();
  setProgress(10, 'Building arenas…');
  await nextFrame();
  for (const [i, a] of ARENAS.entries()) {
    selectUI.setArenaThumb(a.id, renderArenaThumb(a.id));
    setProgress(10 + i * 8, 'Building arenas…');
    await nextFrame();
  }
  stage.setArena(last.arena);
  for (const [i, f] of FIGHTERS.entries()) {
    setProgress(28 + (i / FIGHTERS.length) * 66, `Training fighters… ${f.name}`);
    await nextFrame();
    const v = getView(f.id, 0);
    portraits[f.id] = renderPortrait(v);
    selectUI.setPortrait(f.id, portraits[f.id]);
  }
  stage.resize();
  setProgress(100, 'Ready');
  await nextFrame();
  $('loading').hidden = true;
  enterSelect();
  platform.loadingStop();
  loop.start();
  exposeDebug();
}

// Optional read-only debug hook for automated browser tests (?lcdebug)
function exposeDebug() {
  if (!import.meta.env.DEV && !new URLSearchParams(location.search).has('lcdebug')) return;
  window.__LC__ = {
    get state() {
      const m = state.match;
      return {
        screen: state.screen,
        paused: state.paused,
        lost: state.lost,
        phase: m && m.phase,
        round: m && m.round,
        clock: m && m.clock,
        wins: m && [...m.wins],
        fighters: m && m.fighters.map((f) => ({ id: f.def.id, x: f.x, hp: f.hp, meter: f.meter, state: f.state, facing: f.facing })),
        resolved: state.resolved,
        record: { ...store.data.record },
        touch: app.dataset.touch,
        result: m && m.result,
      };
    },
    counts: () => JSON.parse(JSON.stringify(counts)),
    stats: () => (stage ? { ...stage.stats(), dpr: stage.renderer.getPixelRatio(), shadows: stage.shadowsOn, views: viewCache.size } : null),
    setMeter: (side, v) => state.match && (state.match.fighters[side].meter = v),
    setHp: (side, v) => state.match && (state.match.fighters[side].hp = v),
    setX: (side, x) => state.match && (state.match.fighters[side].x = state.match.fighters[side].prevX = x),
    skipCountdown: () => {
      const m = state.match;
      if (m && m.phase === 'countdown') m.phaseTime = 1690;
    },
    freezeAI: (on) => {
      if (!state.ai) return;
      if (on && !state.ai._u) {
        state.ai._u = state.ai.update;
        state.ai.update = () => ({ left: false, right: false, block: false, punch: false, kick: false, special: false });
      } else if (!on && state.ai._u) {
        state.ai.update = state.ai._u;
        state.ai._u = null;
      }
    },
  };
}

window.addEventListener('error', (e) => {
  if (state.screen === 'loading') fatal('Something went wrong', `The game failed to start (${e.message || 'unknown error'}). Tap Retry to try again.`);
});
window.addEventListener('unhandledrejection', (e) => {
  if (state.screen === 'loading') fatal('Something went wrong', `The game failed to start (${(e.reason && e.reason.message) || 'unknown error'}). Tap Retry to try again.`);
});

boot().catch((err) => {
  console.error(err);
  fatal('Something went wrong', `The game failed to start (${err.message}). Tap Retry to try again.`);
});
