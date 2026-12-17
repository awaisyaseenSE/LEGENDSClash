import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, sanitize, STORAGE_KEY } from '../src/services/storage.js';
import { createPlatform } from '../src/services/platform.js';

function memBackend(initial) {
  const m = new Map(initial ? [[STORAGE_KEY, initial]] : []);
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

test('storage: defaults, persist, reload', () => {
  const be = memBackend();
  const s = createStore(be);
  assert.equal(s.data.record.wins, 0);
  s.recordResult('win');
  s.recordResult('win');
  s.recordResult('loss');
  s.recordResult('win');
  assert.deepEqual(s.data.record, { wins: 3, losses: 1, draws: 0, streak: 1, best: 2 });
  const s2 = createStore(be);
  assert.equal(s2.data.record.wins, 3);
  assert.equal(s2.data.record.best, 2);
});

test('storage: draw does not touch W/L or streak', () => {
  const s = createStore(memBackend());
  s.recordResult('win');
  s.recordResult('draw');
  assert.equal(s.data.record.streak, 1);
  assert.equal(s.data.record.wins, 1);
  assert.equal(s.data.record.losses, 0);
});

test('storage: corrupt / hostile JSON falls back to defaults', () => {
  for (const bad of ['{not json', '"str"', 'null', '{"version":2}', JSON.stringify({ version: 1, record: { wins: -5, losses: 'x' }, settings: { quality: 'ultra' }, last: { fighter: '<script>' } })]) {
    const s = createStore(memBackend(bad));
    assert.ok(s.data.record.wins >= 0);
    assert.equal(s.data.settings.quality, 'auto');
    assert.equal(s.data.last.fighter, 'ryuzo');
  }
});

test('storage: throwing backend (private mode / quota) keeps working in memory', () => {
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  const s = createStore(throwing);
  s.recordResult('win');
  assert.equal(s.data.record.wins, 1);
  assert.equal(s.persistent, false);
  const none = createStore(null);
  none.setSetting('muted', true);
  assert.equal(none.data.settings.muted, true);
});

test('storage: sanitize keeps valid values', () => {
  const d = sanitize({ version: 1, record: { wins: 4, losses: 2, draws: 1, streak: 2, best: 3 }, settings: { muted: true, reducedMotion: true, quality: 'low', touch: 'on', portraitOk: true }, last: { fighter: 'luna', cpu: 'random', arena: 'rooftop', difficulty: 'hard' } });
  assert.equal(d.last.cpu, 'random');
  assert.equal(d.settings.quality, 'low');
  assert.equal(d.record.best, 3);
});

test('platform: no-op adapters, paired start/stop deduplicated', () => {
  for (const target of ['github', 'crazygames', undefined]) {
    const p = createPlatform(target);
    assert.equal(p.gameplayStart(), true);
    assert.equal(p.gameplayStart(), false, 'duplicate start ignored');
    assert.equal(p.gameplayStop(), true);
    assert.equal(p.gameplayStop(), false, 'duplicate stop ignored');
  }
  assert.equal(createPlatform('crazygames').allowFullscreenButton, false);
  assert.equal(createPlatform('github').allowFullscreenButton, true);
});
